// Shared headless 60Hz Smash Karts-style simulation.
// Runs identically in Node.js (server.mjs), P2P host browser (net.js),
// and the landing screen live demo arena.

import { getArena, getCyclicHazardState, getGroundInfo } from "./arenas.js";
import {
  BOT_NAMES,
  KART_COLORS,
  KART_HATS,
  KART_MAX_HP,
  KART_RADIUS,
  MATCH_MODES,
  MAX_PLAYERS,
  RESPAWN_TIME,
  SPAWN_SHIELD_TIME,
  WEAPONS,
  rollWeapon,
  sanitizeName,
} from "./constants.js";

const BOX_RESPAWN_TIME = 6.0;
const BOX_RADIUS = 2.0;
const MAX_SPEED = 20;
const BOOST_SPEED = 30;
const REVERSE_SPEED = 10;
const ACCEL = 24;
const BRAKE_DECEL = 36;
const COAST_DRAG = 14;
const TURN_RATE = 2.05;
const DRIFT_TURN_BONUS = 1.28;
const GRAVITY = 42;

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function distSq(ax, az, bx, bz) {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz;
}

function circleRectPush(cx, cz, cr, rx, rz, hw, hh) {
  const nearX = clamp(cx, rx - hw, rx + hw);
  const nearZ = clamp(cz, rz - hh, rz + hh);
  const dx = cx - nearX;
  const dz = cz - nearZ;
  const d2 = dx * dx + dz * dz;
  if (d2 >= cr * cr) return null;
  if (d2 > 1e-6) {
    const d = Math.sqrt(d2);
    return { nx: dx / d, nz: dz / d, overlap: cr - d };
  }
  // Center inside rect: push out along shallowest axis
  const penX = hw - Math.abs(cx - rx) + cr;
  const penZ = hh - Math.abs(cz - rz) + cr;
  if (penX < penZ) {
    return { nx: cx >= rx ? 1 : -1, nz: 0, overlap: penX };
  }
  return { nx: 0, nz: cz >= rz ? 1 : -1, overlap: penZ };
}

function segmentHitsRect(x1, z1, x2, z2, rx, rz, hw, hh) {
  // Check endpoint inside or simple sampling
  const dx = x2 - x1;
  const dz = z2 - z1;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 2.2));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = x1 + dx * t;
    const pz = z1 + dz * t;
    if (Math.abs(px - rx) <= hw && Math.abs(pz - rz) <= hh) return true;
  }
  return false;
}

export class GameEngine {
  constructor({ arenaId = "park", modeId = "timed", botFill = true, botCount = 6 } = {}) {
    this.arena = getArena(arenaId);
    this.modeId = MATCH_MODES[modeId] ? modeId : "timed";
    this.botFill = Boolean(botFill);
    this.botCount = clamp(Number(botCount) || 0, 0, MAX_PLAYERS - 1);

    this.phase = "lobby"; // lobby | countdown | playing | ended
    this.countdown = 0;
    this.timeLeft = MATCH_MODES[this.modeId].duration;
    this.elapsed = 0;
    this.tickCount = 0;

    this.players = new Map(); // id -> PlayerState
    this.projectiles = [];
    this.mines = [];
    this.itemBoxes = [];
    this.events = []; // drained each broadcast
    this.nextEntityId = 1;
    this.nextBotSeq = 1;
    this.hostId = null;

    this.killFeed = []; // last 6 entries
    this.resetArenaEntities();
  }

  resetArenaEntities() {
    this.projectiles = [];
    this.mines = [];
    this.itemBoxes = this.arena.itemBoxes.map((b, i) => ({
      id: i,
      x: b.x,
      y: b.y || 0,
      z: b.z,
      respawn: 0,
    }));
  }

  setSettings({ arenaId, modeId, botFill, botCount }) {
    if (arenaId && getArena(arenaId).id !== this.arena.id) {
      this.arena = getArena(arenaId);
      this.resetArenaEntities();
    }
    if (modeId && MATCH_MODES[modeId]) {
      this.modeId = modeId;
    }
    if (typeof botFill === "boolean") {
      this.botFill = botFill;
    }
    if (typeof botCount === "number" && Number.isFinite(botCount)) {
      this.botCount = clamp(Math.round(botCount), 0, MAX_PLAYERS - 1);
    }
    if (this.phase === "lobby") {
      this.syncBots();
    }
  }

  humanCount() {
    let n = 0;
    for (const p of this.players.values()) if (!p.isBot) n++;
    return n;
  }

  botCountNow() {
    let n = 0;
    for (const p of this.players.values()) if (p.isBot) n++;
    return n;
  }

  pickSpawn(avoidId = null) {
    const spawns = this.arena.spawns;
    let best = spawns[0];
    let bestScore = -Infinity;
    for (const s of spawns) {
      let minD2 = Infinity;
      for (const p of this.players.values()) {
        if (p.id === avoidId || !p.alive) continue;
        const d2 = distSq(s.x, s.z, p.x, p.z);
        if (d2 < minD2) minD2 = d2;
      }
      const jitter = Math.random() * 6;
      const score = (minD2 === Infinity ? 10000 : minD2) + jitter;
      if (score > bestScore) {
        bestScore = score;
        best = s;
      }
    }
    return best;
  }

  addPlayer({ id, name, color, hat, isBot = false, isHost = false }) {
    if (!isBot && this.humanCount() >= MAX_PLAYERS) {
      return { ok: false, error: "Room is full (10/10 players)." };
    }
    // If human joins and room is at 10 because of bots, remove one bot first.
    if (!isBot && this.players.size >= MAX_PLAYERS) {
      this.removeOneBot();
    }
    if (this.players.size >= MAX_PLAYERS) {
      return { ok: false, error: "Room is full (10/10 players)." };
    }

    const usedColors = new Set([...this.players.values()].map((p) => p.color));
    const chosenColor =
      KART_COLORS.find((c) => c.id === color || c.hex === color)?.hex ||
      KART_COLORS.find((c) => !usedColors.has(c.hex))?.hex ||
      KART_COLORS[this.players.size % KART_COLORS.length].hex;
    const chosenHat = KART_HATS.some((h) => h.id === hat) ? hat : KART_HATS[0].id;
    const spawn = this.pickSpawn(id);

    const player = {
      id,
      name: sanitizeName(name, isBot ? "Bot" : `Racer${this.players.size + 1}`),
      color: chosenColor,
      hat: chosenHat,
      isBot,
      x: spawn.x,
      y: 0,
      z: spawn.z,
      vx: 0,
      vy: 0,
      vz: 0,
      angle: spawn.angle,
      speed: 0,
      steerVisual: 0,
      wheelSpin: 0,
      hp: KART_MAX_HP,
      alive: true,
      respawnTimer: 0,
      shieldTimer: SPAWN_SHIELD_TIME,
      smashShield: false,
      nitroTimer: 0,
      padBoostTimer: 0,
      drifting: false,
      driftDir: 0,
      driftCharge: 0,
      weapon: null,
      ammo: 0,
      fireCooldown: 0,
      hitFlash: 0,
      hazardCooldown: 0,
      lastHitBy: null,
      lastHitAt: 0,
      kills: 0,
      deaths: 0,
      streak: 0,
      bestStreak: 0,
      damageDealt: 0,
      input: {
        throttle: 0,
        steer: 0,
        drift: false,
        fire: false,
        fireJustPressed: false,
      },
      ai: {
        stuckTimer: 0,
        reverseTimer: 0,
        wanderAngle: Math.random() * Math.PI * 2,
        decisionTimer: 0,
        targetX: 0,
        targetZ: 0,
        lastX: spawn.x,
        lastZ: spawn.z,
      },
    };

    this.players.set(id, player);
    if (isHost || !this.hostId) {
      this.hostId = id;
    }
    if (!isBot && this.phase === "lobby") {
      this.syncBots();
    }
    return { ok: true, player };
  }

  updatePlayerProfile(id, { name, color, hat }) {
    const p = this.players.get(id);
    if (!p || p.isBot) return false;
    if (name !== undefined) p.name = sanitizeName(name, p.name);
    if (color !== undefined) {
      const c = KART_COLORS.find((k) => k.id === color || k.hex === color);
      if (c) p.color = c.hex;
    }
    if (hat !== undefined && KART_HATS.some((h) => h.id === hat)) p.hat = hat;
    return true;
  }

  removeOneBot() {
    for (const [id, p] of this.players.entries()) {
      if (p.isBot) {
        this.players.delete(id);
        return true;
      }
    }
    return false;
  }

  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return null;
    this.players.delete(id);
    // Clean up their mines
    this.mines = this.mines.filter((m) => m.ownerId !== id);
    if (this.hostId === id) {
      this.hostId = null;
      for (const candidate of this.players.values()) {
        if (!candidate.isBot) {
          this.hostId = candidate.id;
          break;
        }
      }
    }
    if (!p.isBot && this.phase === "lobby") {
      this.syncBots();
    }
    return p;
  }

  syncBots() {
    const humans = this.humanCount();
    const desiredTotal = this.botFill ? Math.min(MAX_PLAYERS, humans + this.botCount) : humans;
    const maxAllowedTotal = MAX_PLAYERS;
    const targetBots = Math.max(0, Math.min(desiredTotal, maxAllowedTotal) - humans);

    while (this.botCountNow() > targetBots) {
      if (!this.removeOneBot()) break;
    }
    while (this.botCountNow() < targetBots) {
      const seq = this.nextBotSeq++;
      const name = BOT_NAMES[(seq - 1) % BOT_NAMES.length] + (seq > BOT_NAMES.length ? seq : "");
      const hat = KART_HATS[seq % KART_HATS.length].id;
      this.addPlayer({
        id: `bot-${seq}`,
        name,
        hat,
        isBot: true,
      });
    }
  }

  setInput(id, input) {
    const p = this.players.get(id);
    if (!p || p.isBot || !input) return;
    const throttle = clamp(Number(input.throttle) || 0, -1, 1);
    const steer = clamp(Number(input.steer) || 0, -1, 1);
    const drift = Boolean(input.drift);
    const fire = Boolean(input.fire);
    if (fire && !p.input.fire) p.input.fireJustPressed = true;
    p.input.throttle = throttle;
    p.input.steer = steer;
    p.input.drift = drift;
    p.input.fire = fire;
  }

  startMatch({ instant = false } = {}) {
    this.syncBots();
    this.resetArenaEntities();
    this.killFeed = [];
    this.events = [];
    this.elapsed = 0;
    this.timeLeft = MATCH_MODES[this.modeId].duration;

    let idx = 0;
    const spawns = this.arena.spawns;
    for (const p of this.players.values()) {
      const s = spawns[idx % spawns.length];
      idx++;
      p.x = s.x;
      p.y = 0;
      p.z = s.z;
      p.vx = 0;
      p.vy = 0;
      p.vz = 0;
      p.angle = s.angle;
      p.speed = 0;
      p.hp = KART_MAX_HP;
      p.alive = true;
      p.respawnTimer = 0;
      p.shieldTimer = SPAWN_SHIELD_TIME;
      p.smashShield = false;
      p.nitroTimer = 0;
      p.padBoostTimer = 0;
      p.drifting = false;
      p.driftDir = 0;
      p.driftCharge = 0;
      p.weapon = null;
      p.ammo = 0;
      p.fireCooldown = 0;
      p.hitFlash = 0;
      p.hazardCooldown = 0;
      p.lastHitBy = null;
      p.lastHitAt = 0;
      p.kills = 0;
      p.deaths = 0;
      p.streak = 0;
      p.bestStreak = 0;
      p.damageDealt = 0;
    }

    if (instant) {
      this.phase = "playing";
      this.countdown = 0;
    } else {
      this.phase = "countdown";
      this.countdown = 3.0;
    }
    this.pushEvent({ type: "matchStart", arenaId: this.arena.id, modeId: this.modeId });
  }

  returnToLobby() {
    this.phase = "lobby";
    this.countdown = 0;
    this.resetArenaEntities();
    this.syncBots();
  }

  pushEvent(ev) {
    this.events.push(ev);
    if (this.events.length > 80) this.events.shift();
  }

  drainEvents() {
    if (!this.events.length) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  step(dt) {
    this.tickCount++;
    if (this.phase === "lobby" || this.phase === "ended") {
      return;
    }

    if (this.phase === "countdown") {
      const prevSec = Math.ceil(this.countdown);
      this.countdown -= dt;
      const nextSec = Math.ceil(this.countdown);
      if (nextSec !== prevSec && nextSec > 0) {
        this.pushEvent({ type: "countdown", value: nextSec });
      }
      if (this.countdown <= 0) {
        this.phase = "playing";
        this.countdown = 0;
        this.pushEvent({ type: "go" });
      }
      return;
    }

    this.elapsed += dt;
    this.timeLeft = Math.max(0, this.timeLeft - dt);

    // Update item box respawn timers
    for (const box of this.itemBoxes) {
      if (box.respawn > 0) box.respawn = Math.max(0, box.respawn - dt);
    }

    // Update players
    for (const p of this.players.values()) {
      if (p.isBot && p.alive) {
        this.updateBotAI(p, dt);
      }
      this.updatePlayer(p, dt);
    }

    // Kart-to-kart collisions & ramming
    this.resolveKartCollisions();

    // Update projectiles & mines
    this.updateProjectiles(dt);
    this.updateMines(dt);

    // Check match end conditions
    const mode = MATCH_MODES[this.modeId];
    if (this.timeLeft <= 0) {
      this.endMatch();
    } else if (mode.targetKills > 0) {
      for (const p of this.players.values()) {
        if (p.kills >= mode.targetKills) {
          this.endMatch();
          break;
        }
      }
    }
  }

  endMatch() {
    if (this.phase === "ended") return;
    this.phase = "ended";
    const rankings = this.getRankings();
    this.pushEvent({ type: "matchEnd", winner: rankings[0] || null });
  }

  getRankings() {
    return [...this.players.values()]
      .map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        hat: p.hat,
        isBot: p.isBot,
        kills: p.kills,
        deaths: p.deaths,
        bestStreak: p.bestStreak,
        damageDealt: Math.round(p.damageDealt),
      }))
      .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || b.damageDealt - a.damageDealt);
  }

  updateBotAI(p, dt) {
    const ai = p.ai;
    ai.decisionTimer -= dt;

    // Detect if stuck against a wall
    const moved = Math.hypot(p.x - ai.lastX, p.z - ai.lastZ);
    ai.lastX = p.x;
    ai.lastZ = p.z;
    if (moved < 0.08) {
      ai.stuckTimer += dt;
      if (ai.stuckTimer > 0.65) {
        ai.reverseTimer = 0.55;
        ai.stuckTimer = 0;
        ai.wanderAngle = p.angle + (Math.random() > 0.5 ? 2.2 : -2.2);
      }
    } else {
      ai.stuckTimer = Math.max(0, ai.stuckTimer - dt * 2);
    }

    if (ai.reverseTimer > 0) {
      ai.reverseTimer -= dt;
      p.input.throttle = -1;
      p.input.steer = Math.sin(ai.wanderAngle) >= 0 ? 1 : -1;
      p.input.drift = false;
      p.input.fire = false;
      return;
    }

    // Find closest alive enemy
    let nearestEnemy = null;
    let nearestEnemyD2 = Infinity;
    for (const o of this.players.values()) {
      if (o.id === p.id || !o.alive) continue;
      const d2 = distSq(p.x, p.z, o.x, o.z);
      if (d2 < nearestEnemyD2) {
        nearestEnemyD2 = d2;
        nearestEnemy = o;
      }
    }

    // Decide goal: get item box if unarmed, otherwise hunt enemy
    let tx = ai.targetX;
    let tz = ai.targetZ;
    let wantFire = false;

    if (!p.weapon) {
      let bestBox = null;
      let bestD2 = Infinity;
      for (const b of this.itemBoxes) {
        if (b.respawn > 0) continue;
        const d2 = distSq(p.x, p.z, b.x, b.z);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestBox = b;
        }
      }
      if (bestBox) {
        tx = bestBox.x;
        tz = bestBox.z;
      } else if (nearestEnemy) {
        tx = nearestEnemy.x;
        tz = nearestEnemy.z;
      }
    } else if (nearestEnemy) {
      const d = Math.sqrt(nearestEnemyD2);
      tx = nearestEnemy.x;
      tz = nearestEnemy.z;
      const aimAngle = Math.atan2(nearestEnemy.z - p.z, nearestEnemy.x - p.x);
      const aimDiff = Math.abs(wrapAngle(aimAngle - p.angle));

      if (p.weapon === "shield") {
        wantFire = d < 22 || p.hp < 65;
      } else if (p.weapon === "nitro") {
        wantFire = d > 10 && d < 42;
      } else if (p.weapon === "shockwave") {
        wantFire = d < 12;
      } else if (p.weapon === "mine") {
        wantFire = d < 16;
      } else if (p.weapon === "rocket") {
        wantFire = d < 48 && aimDiff < 0.7;
      } else if (p.weapon === "grenade") {
        wantFire = d < 32 && aimDiff < 0.65;
      } else if (p.weapon === "minigun") {
        wantFire = d < 44 && aimDiff < 0.38;
      }
    }

    // Simple obstacle avoidance repulsion
    let desiredX = tx - p.x;
    let desiredZ = tz - p.z;
    const desiredLen = Math.hypot(desiredX, desiredZ) || 1;
    desiredX /= desiredLen;
    desiredZ /= desiredLen;

    for (const obs of this.arena.obstacles) {
      const dx = p.x - obs.cx;
      const dz = p.z - obs.cz;
      const clearX = obs.hw + 6.5;
      const clearZ = obs.hh + 6.5;
      if (Math.abs(dx) < clearX && Math.abs(dz) < clearZ) {
        const d = Math.hypot(dx, dz) || 1;
        desiredX += (dx / d) * 2.2;
        desiredZ += (dz / d) * 2.2;
      }
    }

    // Dodge hazardous arena traps (lava pools, active/warning geysers & spikes, bumpers)
    for (const hz of this.arena.hazards || []) {
      if (hz.type === "lava" || hz.type === "bumper") {
        const dx = p.x - hz.x;
        const dz = p.z - hz.z;
        const avoidR = hz.r + 6.2;
        const d = Math.hypot(dx, dz);
        if (d < avoidR && d > 0.01) {
          const w = hz.type === "lava" ? 3.2 : 1.8;
          desiredX += (dx / d) * w;
          desiredZ += (dz / d) * w;
        }
      } else if (hz.type === "geyser" || hz.type === "spikes") {
        const st = getCyclicHazardState(hz, this.elapsed);
        if (st.state !== "idle") {
          const dx = p.x - hz.x;
          const dz = p.z - hz.z;
          const d = Math.hypot(dx, dz);
          if (d < hz.r + 6.0 && d > 0.01) {
            desiredX += (dx / d) * 2.8;
            desiredZ += (dz / d) * 2.8;
          }
        }
      }
    }

    // Avoid driving off decks into open molten lava!
    if (this.arena.hasLavaPit) {
      const lookX = p.x + Math.cos(p.angle) * 6;
      const lookZ = p.z + Math.sin(p.angle) * 6;
      const gi = getGroundInfo(this.arena, lookX, lookZ, p.y);
      if (gi.overLava) {
        const toCX = -p.x;
        const toCZ = -p.z;
        const d = Math.hypot(toCX, toCZ) || 1;
        desiredX += (toCX / d) * 3.5;
        desiredZ += (toCZ / d) * 3.5;
      }
    }

    // Keep away from arena boundary walls
    const margin = 8;
    if (p.x > this.arena.halfW - margin) desiredX -= 2.4;
    if (p.x < -this.arena.halfW + margin) desiredX += 2.4;
    if (p.z > this.arena.halfH - margin) desiredZ -= 2.4;
    if (p.z < -this.arena.halfH + margin) desiredZ += 2.4;

    const targetAngle = Math.atan2(desiredZ, desiredX);
    const diff = wrapAngle(targetAngle - p.angle);

    p.input.throttle = Math.abs(diff) > 1.8 ? 0.5 : 1;
    p.input.steer = clamp(diff * 1.65, -1, 1);
    p.input.drift = Math.abs(diff) > 0.78 && p.speed > 12;
    if (wantFire && p.fireCooldown <= 0) {
      p.input.fire = true;
      p.input.fireJustPressed = true;
    } else {
      p.input.fire = false;
    }
  }

  updatePlayer(p, dt) {
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
    if (p.hazardCooldown > 0) p.hazardCooldown = Math.max(0, p.hazardCooldown - dt);
    if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - dt);
    if (p.nitroTimer > 0) p.nitroTimer = Math.max(0, p.nitroTimer - dt);
    if (p.padBoostTimer > 0) p.padBoostTimer = Math.max(0, p.padBoostTimer - dt);
    if (p.fireCooldown > 0) p.fireCooldown = Math.max(0, p.fireCooldown - dt);

    if (!p.alive) {
      p.respawnTimer -= dt;
      if (p.respawnTimer <= 0) {
        this.respawnPlayer(p);
      }
      return;
    }

    const input = p.input;
    const isBoosted = p.nitroTimer > 0 || p.padBoostTimer > 0;
    const topSpeed = isBoosted ? BOOST_SPEED : MAX_SPEED;

    // Acceleration / braking / coasting
    if (input.throttle > 0.05) {
      const accelBoost = isBoosted ? 1.85 : 1;
      p.speed += ACCEL * accelBoost * input.throttle * dt;
    } else if (input.throttle < -0.05) {
      if (p.speed > 1) p.speed -= BRAKE_DECEL * dt;
      else p.speed += ACCEL * 0.7 * input.throttle * dt;
    } else {
      if (p.speed > 0) p.speed = Math.max(0, p.speed - COAST_DRAG * dt);
      else if (p.speed < 0) p.speed = Math.min(0, p.speed + COAST_DRAG * dt);
    }
    p.speed = clamp(p.speed, -REVERSE_SPEED, topSpeed);
    if (p.nitroTimer > 0 && p.speed < BOOST_SPEED * 0.88) {
      p.speed = Math.min(BOOST_SPEED, p.speed + 38 * dt);
    }

    // Drift & mini-turbo charge
    const wantDrift = input.drift && p.speed > 8 && p.y <= 0.1;
    if (wantDrift && !p.drifting && Math.abs(input.steer) > 0.15) {
      p.drifting = true;
      p.driftDir = input.steer > 0 ? 1 : -1;
      p.driftCharge = 0;
      p.vy = Math.max(p.vy, 7.5); // fun arcade hop
    } else if (p.drifting) {
      if (!wantDrift) {
        // Release mini-turbo if charged!
        if (p.driftCharge >= 1.35) {
          p.padBoostTimer = Math.max(p.padBoostTimer, 1.3);
          p.speed = Math.max(p.speed, BOOST_SPEED * 0.96);
          this.pushEvent({ type: "boost", id: p.id, x: p.x, z: p.z, tier: 2 });
        } else if (p.driftCharge >= 0.55) {
          p.padBoostTimer = Math.max(p.padBoostTimer, 0.75);
          p.speed = Math.max(p.speed, BOOST_SPEED * 0.86);
          this.pushEvent({ type: "boost", id: p.id, x: p.x, z: p.z, tier: 1 });
        }
        p.drifting = false;
        p.driftDir = 0;
        p.driftCharge = 0;
      } else {
        p.driftCharge = Math.min(2.0, p.driftCharge + dt);
      }
    }

    // Steering
    const speedFactor = clamp(Math.abs(p.speed) / 7, 0, 1);
    const reverseSign = p.speed >= -0.2 ? 1 : -1;
    let effectiveSteer = input.steer;
    if (p.drifting) {
      effectiveSteer = p.driftDir * 0.62 + input.steer * 0.48;
      p.angle = wrapAngle(p.angle + effectiveSteer * TURN_RATE * DRIFT_TURN_BONUS * speedFactor * dt);
    } else {
      p.angle = wrapAngle(p.angle + effectiveSteer * TURN_RATE * speedFactor * reverseSign * dt);
    }
    p.steerVisual = input.steer;
    p.wheelSpin += p.speed * dt * 0.9;

    // Velocity blending for smooth, controllable grip (slippery on mirror ice patches!)
    let onIce = false;
    if (p.y <= 0.35 && this.arena.hazards) {
      for (const hz of this.arena.hazards) {
        if (hz.type === "icePatch" && distSq(p.x, p.z, hz.x, hz.z) < hz.r * hz.r) {
          onIce = true;
          break;
        }
      }
    }
    const targetVx = Math.cos(p.angle) * p.speed;
    const targetVz = Math.sin(p.angle) * p.speed;
    const grip = onIce ? (p.drifting ? 2.0 : 2.9) : (p.drifting ? 5.8 : 13.0);
    p.vx += (targetVx - p.vx) * Math.min(1, grip * dt);
    p.vz += (targetVz - p.vz) * Math.min(1, grip * dt);

    p.x += p.vx * dt;
    p.z += p.vz * dt;

    // Multi-level ramp / bridge / elevated platform ground height physics
    const groundInfo = getGroundInfo(this.arena, p.x, p.z, p.y);
    const groundY = groundInfo.y;
    if (p.y > groundY + 0.05 || p.vy > 0) {
      p.vy -= GRAVITY * dt;
      p.y += p.vy * dt;
      if (p.y <= groundY) {
        p.y = groundY;
        p.vy = 0;
      }
    } else {
      // Smoothly hug slopes going up & down ramps/bridges
      p.y = groundY;
    }

    // Falling into open molten lava pit below bridges/islands!
    if (groundInfo.overLava && p.y <= -0.6 && p.hazardCooldown <= 0) {
      p.hazardCooldown = 0.9;
      this.pushEvent({ type: "explosion", x: p.x, z: p.z, r: 6.5 });
      this.damagePlayer(p, 52, null, "lava");
      if (p.alive) {
        const sp = this.pickSpawn(p.id);
        p.x = sp.x;
        p.z = sp.z;
        p.y = 1.6;
        p.vx = 0;
        p.vz = 0;
        p.vy = 0;
        p.speed = 0;
      }
      return;
    }

    // Solid side-wall collision for elevated decks (Sunny Park ramps lead onto top!)
    if (this.arena.platforms) {
      for (const pl of this.arena.platforms) {
        if (pl.y <= 0.1 || p.y >= pl.y - 1.15) continue;
        // Skip side block when kart is on a connected ramp entrance
        let onRamp = false;
        if (this.arena.ramps) {
          for (const r of this.arena.ramps) {
            if (Math.abs(p.x - r.cx) <= r.hw + 0.6 && Math.abs(p.z - r.cz) <= r.hh + 0.6) {
              onRamp = true;
              break;
            }
          }
        }
        if (onRamp) continue;
        const push = circleRectPush(p.x, p.z, KART_RADIUS, pl.cx, pl.cz, pl.hw, pl.hh);
        if (push) {
          p.x += push.nx * push.overlap;
          p.z += push.nz * push.overlap;
          const vn = p.vx * push.nx + p.vz * push.nz;
          if (vn < 0) {
            p.vx -= 1.3 * vn * push.nx;
            p.vz -= 1.3 * vn * push.nz;
            p.speed *= 0.85;
          }
        }
      }
    }

    // Curved red tire-stack barriers collision (Sunny Park)
    if (this.arena.tireStacks && p.y < 2.2) {
      for (const t of this.arena.tireStacks) {
        const dx = p.x - t.x;
        const dz = p.z - t.z;
        const minD = t.r + KART_RADIUS * 0.9;
        const d2 = dx * dx + dz * dz;
        if (d2 < minD * minD && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const nz = dz / d;
          p.x = t.x + nx * minD;
          p.z = t.z + nz * minD;
          const vn = p.vx * nx + p.vz * nz;
          if (vn < 0) {
            p.vx -= 1.55 * vn * nx;
            p.vz -= 1.55 * vn * nz;
            p.speed *= 0.86;
          }
        }
      }
    }

    // Arena wall collision
    const maxW = this.arena.halfW - KART_RADIUS;
    const maxH = this.arena.halfH - KART_RADIUS;
    if (p.x < -maxW) {
      p.x = -maxW;
      p.vx = Math.abs(p.vx) * 0.45;
      p.speed *= 0.86;
    } else if (p.x > maxW) {
      p.x = maxW;
      p.vx = -Math.abs(p.vx) * 0.45;
      p.speed *= 0.86;
    }
    if (p.z < -maxH) {
      p.z = -maxH;
      p.vz = Math.abs(p.vz) * 0.45;
      p.speed *= 0.86;
    } else if (p.z > maxH) {
      p.z = maxH;
      p.vz = -Math.abs(p.vz) * 0.45;
      p.speed *= 0.86;
    }

    // Obstacles (skip if jumping high over low walls)
    for (const obs of this.arena.obstacles) {
      if (p.y > obs.h + 0.5) continue;
      const push = circleRectPush(p.x, p.z, KART_RADIUS, obs.cx, obs.cz, obs.hw, obs.hh);
      if (push) {
        p.x += push.nx * push.overlap;
        p.z += push.nz * push.overlap;
        const vn = p.vx * push.nx + p.vz * push.nz;
        if (vn < 0) {
          p.vx -= 1.35 * vn * push.nx;
          p.vz -= 1.35 * vn * push.nz;
          p.speed *= 0.84;
        }
      }
    }

    // Arena-specific interactive traps & hazards
    this.applyHazards(p, dt);

    // Boost pads
    const nearFloor = p.y - groundY;
    if (nearFloor <= 0.6) {
      for (const pad of this.arena.boostPads) {
        if (distSq(p.x, p.z, pad.x, pad.z) < (pad.r + KART_RADIUS * 0.4) ** 2) {
          if (p.padBoostTimer < 0.7) {
            p.padBoostTimer = 1.05;
            p.speed = Math.max(p.speed, BOOST_SPEED * 0.94);
            this.pushEvent({ type: "boost", id: p.id, x: p.x, z: p.z, tier: 1 });
          }
        }
      }
      // Jump pads (work on ground AND elevated stunt decks!)
      for (const pad of this.arena.jumpPads) {
        const padY = pad.onY || 0;
        if (Math.abs(p.y - padY) <= 0.65 && distSq(p.x, p.z, pad.x, pad.z) < (pad.r + KART_RADIUS * 0.35) ** 2) {
          p.vy = 20.5;
          p.y = padY + 0.14;
          p.speed = Math.max(p.speed, MAX_SPEED * 0.9);
          this.pushEvent({ type: "jump", id: p.id, x: p.x, z: p.z });
        }
      }
    }

    // Mystery item boxes
    if (!p.weapon) {
      for (const box of this.itemBoxes) {
        if (box.respawn > 0) continue;
        if (distSq(p.x, p.z, box.x, box.z) < (BOX_RADIUS + KART_RADIUS) ** 2 && Math.abs(p.y - (box.y || 0)) < 3.6) {
          box.respawn = BOX_RESPAWN_TIME;
          const wid = rollWeapon();
          p.weapon = wid;
          p.ammo = WEAPONS[wid].ammo;
          this.pushEvent({ type: "pickup", id: p.id, weapon: wid, x: box.x, z: box.z });
          break;
        }
      }
    }

    // Fire weapon
    const triggerFire = p.input.fireJustPressed || (p.weapon === "minigun" && p.input.fire);
    p.input.fireJustPressed = false;
    if (triggerFire && p.weapon && p.fireCooldown <= 0) {
      this.fireWeapon(p);
    }
  }

  fireWeapon(p) {
    const def = WEAPONS[p.weapon];
    if (!def) return;
    p.fireCooldown = def.cooldown;
    p.ammo -= 1;

    const fx = Math.cos(p.angle);
    const fz = Math.sin(p.angle);

    if (p.weapon === "rocket") {
      const targetId = this.findHomingTarget(p);
      this.projectiles.push({
        id: this.nextEntityId++,
        kind: "rocket",
        ownerId: p.id,
        x: p.x + fx * 2.5,
        y: p.y + 1.0,
        z: p.z + fz * 2.5,
        vx: fx * 54,
        vy: 0,
        vz: fz * 54,
        angle: p.angle,
        life: 3.4,
        targetId,
        r: 0.9,
      });
      this.pushEvent({ type: "fire", kind: "rocket", id: p.id, x: p.x, z: p.z });
    } else if (p.weapon === "grenade") {
      this.projectiles.push({
        id: this.nextEntityId++,
        kind: "grenade",
        ownerId: p.id,
        x: p.x + fx * 2.2,
        y: p.y + 1.4,
        z: p.z + fz * 2.2,
        vx: fx * (28 + Math.max(0, p.speed * 0.45)),
        vy: 13.5,
        vz: fz * (28 + Math.max(0, p.speed * 0.45)),
        angle: p.angle,
        life: 2.0,
        bounces: 0,
        r: 0.8,
      });
      this.pushEvent({ type: "fire", kind: "grenade", id: p.id, x: p.x, z: p.z });
    } else if (p.weapon === "minigun") {
      const spread = (Math.random() - 0.5) * 0.08;
      const ang = p.angle + spread;
      this.projectiles.push({
        id: this.nextEntityId++,
        kind: "bullet",
        ownerId: p.id,
        x: p.x + Math.cos(ang) * 2.3,
        y: p.y + 1.0,
        z: p.z + Math.sin(ang) * 2.3,
        vx: Math.cos(ang) * 76,
        vy: 0,
        vz: Math.sin(ang) * 76,
        angle: ang,
        life: 1.05,
        r: 0.55,
      });
      this.pushEvent({ type: "fire", kind: "minigun", id: p.id, x: p.x, z: p.z });
    } else if (p.weapon === "mine") {
      this.mines.push({
        id: this.nextEntityId++,
        ownerId: p.id,
        x: p.x - fx * 2.8,
        z: p.z - fz * 2.8,
        armTimer: 0.65,
        life: 28,
        r: 1.6,
      });
      this.pushEvent({ type: "fire", kind: "mine", id: p.id, x: p.x, z: p.z });
    } else if (p.weapon === "shield") {
      p.smashShield = true;
      p.shieldTimer = Math.max(p.shieldTimer, 7.0);
      this.pushEvent({ type: "fire", kind: "shield", id: p.id, x: p.x, z: p.z });
    } else if (p.weapon === "nitro") {
      p.nitroTimer = 3.2;
      p.speed = BOOST_SPEED;
      this.pushEvent({ type: "fire", kind: "nitro", id: p.id, x: p.x, z: p.z });
    } else if (p.weapon === "shockwave") {
      const blastR = 15;
      this.pushEvent({ type: "shockwave", id: p.id, x: p.x, z: p.z, r: blastR });
      for (const o of this.players.values()) {
        if (o.id === p.id || !o.alive) continue;
        const d = Math.hypot(o.x - p.x, o.z - p.z);
        if (d <= blastR) {
          const nx = d > 0.01 ? (o.x - p.x) / d : 1;
          const nz = d > 0.01 ? (o.z - p.z) / d : 0;
          o.vx += nx * 42;
          o.vz += nz * 42;
          o.vy = Math.max(o.vy, 14);
          o.y = Math.max(o.y, 0.2);
          this.damagePlayer(o, 58, p.id, "shockwave");
        }
      }
      // Also clear enemy mines inside shockwave
      this.mines = this.mines.filter((m) => distSq(m.x, m.z, p.x, p.z) > blastR * blastR);
    }

    if (p.ammo <= 0) {
      p.weapon = null;
      p.ammo = 0;
    }
  }

  findHomingTarget(shooter) {
    let bestId = null;
    let bestScore = Infinity;
    for (const o of this.players.values()) {
      if (o.id === shooter.id || !o.alive) continue;
      const d = Math.hypot(o.x - shooter.x, o.z - shooter.z);
      if (d > 62) continue;
      const ang = Math.atan2(o.z - shooter.z, o.x - shooter.x);
      const diff = Math.abs(wrapAngle(ang - shooter.angle));
      if (diff > 1.25) continue;
      let blocked = false;
      for (const obs of this.arena.obstacles) {
        if (segmentHitsRect(shooter.x, shooter.z, o.x, o.z, obs.cx, obs.cz, obs.hw, obs.hh)) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
      const score = d + diff * 18;
      if (score < bestScore) {
        bestScore = score;
        bestId = o.id;
      }
    }
    return bestId;
  }

  applyHazards(p, dt) {
    const hazards = this.arena.hazards;
    if (!hazards || !hazards.length || !p.alive) return;
    const elapsed = this.elapsed;

    for (const hz of hazards) {
      if (hz.type === "turntable" && p.y <= 0.35) {
        const dx = p.x - hz.cx;
        const dz = p.z - hz.cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < hz.r * hz.r) {
          const da = hz.speed * dt;
          const cos = Math.cos(da);
          const sin = Math.sin(da);
          p.x = hz.cx + dx * cos - dz * sin;
          p.z = hz.cz + dx * sin + dz * cos;
          p.angle = wrapAngle(p.angle + da * 0.55);
        }
      } else if (hz.type === "bumper") {
        if (p.y > 2.8) continue;
        const dx = p.x - hz.x;
        const dz = p.z - hz.z;
        const minD = hz.r + KART_RADIUS;
        const d2 = dx * dx + dz * dz;
        if (d2 < minD * minD && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const nz = dz / d;
          p.x = hz.x + nx * minD;
          p.z = hz.z + nz * minD;
          const knock = hz.knock || 28;
          p.vx = nx * knock;
          p.vz = nz * knock;
          p.speed = Math.max(Math.abs(p.speed) * 0.55, 8);
          p.vy = Math.max(p.vy, 6.5);
          if (p.hazardCooldown <= 0) {
            p.hazardCooldown = 0.45;
            this.pushEvent({ type: "spark", x: hz.x + nx * hz.r, z: hz.z + nz * hz.r });
            if (hz.dmg > 0) this.damagePlayer(p, hz.dmg, null, "bumper");
          }
        }
      } else if (hz.type === "lava" && p.y <= 0.45) {
        const dx = p.x - hz.x;
        const dz = p.z - hz.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < hz.r * hz.r && p.hazardCooldown <= 0) {
          p.hazardCooldown = 0.65;
          const d = Math.hypot(dx, dz) || 1;
          // Pop kart upward & gently outward so you feel the lava sizzle & can escape!
          p.vx += (dx / d) * 14;
          p.vz += (dz / d) * 14;
          p.vy = Math.max(p.vy, 11.5);
          p.y = Math.max(p.y, 0.15);
          this.pushEvent({ type: "explosion", x: p.x, z: p.z, r: 4.5 });
          this.damagePlayer(p, hz.dmg || 22, null, "lava");
        }
      } else if (hz.type === "geyser") {
        const st = getCyclicHazardState(hz, elapsed);
        if (st.state === "active" && p.y <= 6.5) {
          if (distSq(p.x, p.z, hz.x, hz.z) < (hz.r + KART_RADIUS * 0.4) ** 2 && p.hazardCooldown <= 0) {
            p.hazardCooldown = 0.85;
            p.vy = 24;
            p.y = Math.max(p.y, 0.25);
            const ang = Math.atan2(p.z - hz.z, p.x - hz.x);
            p.vx += Math.cos(ang) * 12;
            p.vz += Math.sin(ang) * 12;
            this.pushEvent({ type: "explosion", x: hz.x, z: hz.z, r: hz.r * 1.4 });
            this.damagePlayer(p, hz.dmg || 24, null, "geyser");
          }
        }
      } else if (hz.type === "spikes") {
        const st = getCyclicHazardState(hz, elapsed);
        if (st.state === "active" && p.y <= 2.4) {
          if (distSq(p.x, p.z, hz.x, hz.z) < (hz.r + KART_RADIUS * 0.35) ** 2 && p.hazardCooldown <= 0) {
            p.hazardCooldown = 0.8;
            p.vy = Math.max(p.vy, 12.5);
            p.y = Math.max(p.y, 0.2);
            this.pushEvent({ type: "spark", x: p.x, z: p.z });
            this.damagePlayer(p, hz.dmg || 22, null, "spikes");
          }
        }
      } else if (hz.type === "spinner" && p.y <= 2.8) {
        const baseAng = elapsed * hz.speed;
        const arms = hz.arms || 2;
        const rMin = hz.inner || 3.2;
        const rMax = hz.len || 18;
        const hitDist = (hz.width || 1.0) + KART_RADIUS * 0.85;
        for (let k = 0; k < arms; k++) {
          const ang = baseAng + (k / arms) * Math.PI * 2;
          const ax = Math.cos(ang);
          const az = Math.sin(ang);
          const relX = p.x - hz.cx;
          const relZ = p.z - hz.cz;
          const proj = clamp(relX * ax + relZ * az, rMin, rMax);
          const cx = hz.cx + ax * proj;
          const cz = hz.cz + az * proj;
          const dx = p.x - cx;
          const dz = p.z - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 < hitDist * hitDist) {
            const d = Math.sqrt(d2) || 0.001;
            const nx = dx / d;
            const nz = dz / d;
            // Push cleanly out of the spinning bar
            p.x = cx + nx * hitDist;
            p.z = cz + nz * hitDist;
            // Impart tangential sweep impulse in direction of bar spin!
            const sign = hz.speed >= 0 ? 1 : -1;
            const tx = -az * sign;
            const tz = ax * sign;
            const knock = hz.knock || 26;
            p.vx = tx * knock + nx * 10;
            p.vz = tz * knock + nz * 10;
            p.vy = Math.max(p.vy, 7.5);
            if (p.hazardCooldown <= 0) {
              p.hazardCooldown = 0.65;
              this.pushEvent({ type: "spark", x: cx, z: cz });
              if (hz.dmg > 0) this.damagePlayer(p, hz.dmg, null, "spinner");
            }
            break;
          }
        }
      }
    }
  }

  resolveKartCollisions() {
    const list = [...this.players.values()];
    const minD = KART_RADIUS * 2;
    const minD2 = minD * minD;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (!b.alive) continue;
        if (Math.abs(a.y - b.y) > 2.2) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 >= minD2 || d2 < 1e-6) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const nz = dz / d;
        const overlap = (minD - d) * 0.5;
        a.x -= nx * overlap;
        a.z -= nz * overlap;
        b.x += nx * overlap;
        b.z += nz * overlap;

        // Ramming impulse & smash damage
        const aBoost = a.nitroTimer > 0 || a.smashShield;
        const bBoost = b.nitroTimer > 0 || b.smashShield;
        const relV = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        const bounce = Math.max(8, Math.abs(relV) * 0.65);
        a.vx -= nx * bounce * (bBoost ? 1.5 : 0.7);
        a.vz -= nz * bounce * (bBoost ? 1.5 : 0.7);
        b.vx += nx * bounce * (aBoost ? 1.5 : 0.7);
        b.vz += nz * bounce * (aBoost ? 1.5 : 0.7);

        if (aBoost && !bBoost && a.hitFlash <= 0.1) {
          b.vy = Math.max(b.vy, 11);
          this.damagePlayer(b, 55, a.id, "ram");
        } else if (bBoost && !aBoost && b.hitFlash <= 0.1) {
          a.vy = Math.max(a.vy, 11);
          this.damagePlayer(a, 55, b.id, "ram");
        }
      }
    }
  }

  updateProjectiles(dt) {
    const keep = [];
    for (const pr of this.projectiles) {
      pr.life -= dt;
      if (pr.life <= 0) {
        if (pr.kind === "grenade" || pr.kind === "rocket") {
          this.explode(pr.x, pr.z, pr.kind === "grenade" ? 9.5 : 8.5, pr.kind === "grenade" ? 72 : 66, pr.ownerId, pr.kind);
        }
        continue;
      }

      // Rocket homing steering
      if (pr.kind === "rocket" && pr.targetId) {
        const tgt = this.players.get(pr.targetId);
        if (tgt && tgt.alive) {
          const desired = Math.atan2(tgt.z - pr.z, tgt.x - pr.x);
          const diff = wrapAngle(desired - pr.angle);
          pr.angle = wrapAngle(pr.angle + clamp(diff, -3.2 * dt, 3.2 * dt));
          const spd = Math.hypot(pr.vx, pr.vz) || 54;
          pr.vx = Math.cos(pr.angle) * spd;
          pr.vz = Math.sin(pr.angle) * spd;
        }
      }

      pr.x += pr.vx * dt;
      pr.z += pr.vz * dt;

      if (pr.kind === "grenade") {
        pr.vy -= 30 * dt;
        pr.y += pr.vy * dt;
        if (pr.y <= 0.5) {
          pr.y = 0.5;
          pr.vy = Math.abs(pr.vy) * 0.56;
          pr.vx *= 0.85;
          pr.vz *= 0.85;
          pr.bounces++;
        }
      }

      // Arena bounds
      let hitWall = false;
      if (Math.abs(pr.x) >= this.arena.halfW - 0.8) {
        if (pr.kind === "grenade") {
          pr.vx *= -0.8;
          pr.x = clamp(pr.x, -(this.arena.halfW - 0.9), this.arena.halfW - 0.9);
        } else {
          hitWall = true;
        }
      }
      if (Math.abs(pr.z) >= this.arena.halfH - 0.8) {
        if (pr.kind === "grenade") {
          pr.vz *= -0.8;
          pr.z = clamp(pr.z, -(this.arena.halfH - 0.9), this.arena.halfH - 0.9);
        } else {
          hitWall = true;
        }
      }

      // Obstacle hit
      for (const obs of this.arena.obstacles) {
        const push = circleRectPush(pr.x, pr.z, pr.r, obs.cx, obs.cz, obs.hw, obs.hh);
        if (push && pr.y < obs.h + 0.5) {
          if (pr.kind === "grenade") {
            pr.x += push.nx * push.overlap;
            pr.z += push.nz * push.overlap;
            const vn = pr.vx * push.nx + pr.vz * push.nz;
            if (vn < 0) {
              pr.vx -= 1.7 * vn * push.nx;
              pr.vz -= 1.7 * vn * push.nz;
            }
          } else {
            hitWall = true;
            break;
          }
        }
      }

      if (hitWall) {
        if (pr.kind === "rocket") this.explode(pr.x, pr.z, 8.5, 66, pr.ownerId, "rocket");
        else this.pushEvent({ type: "spark", x: pr.x, z: pr.z });
        continue;
      }

      // Direct hit on enemy kart
      let hitPlayer = false;
      for (const p of this.players.values()) {
        if (!p.alive || p.id === pr.ownerId) continue;
        if (Math.abs(p.y - pr.y) > 2.5) continue;
        const rr = KART_RADIUS + pr.r;
        if (distSq(p.x, p.z, pr.x, pr.z) <= rr * rr) {
          if (pr.kind === "bullet") {
            this.damagePlayer(p, 20, pr.ownerId, "minigun");
            this.pushEvent({ type: "spark", x: pr.x, z: pr.z });
          } else {
            this.explode(pr.x, pr.z, pr.kind === "grenade" ? 9.5 : 8.5, pr.kind === "grenade" ? 72 : 68, pr.ownerId, pr.kind);
          }
          hitPlayer = true;
          break;
        }
      }
      if (!hitPlayer) keep.push(pr);
    }
    this.projectiles = keep;
  }

  updateMines(dt) {
    const keep = [];
    for (const m of this.mines) {
      m.life -= dt;
      if (m.armTimer > 0) m.armTimer = Math.max(0, m.armTimer - dt);
      if (m.life <= 0) continue;
      let triggered = false;
      if (m.armTimer <= 0) {
        for (const p of this.players.values()) {
          if (!p.alive || p.y > 2.2) continue;
          if (p.id === m.ownerId && m.life > 25) continue;
          if (distSq(p.x, p.z, m.x, m.z) <= (KART_RADIUS + m.r) ** 2) {
            this.explode(m.x, m.z, 9.8, 86, m.ownerId, "mine");
            triggered = true;
            break;
          }
        }
      }
      if (!triggered) keep.push(m);
    }
    this.mines = keep;
  }

  explode(x, z, radius, damage, ownerId, kind) {
    this.pushEvent({ type: "explosion", x, z, r: radius, kind });
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d > radius) continue;
      const falloff = 1 - (d / radius) * 0.45;
      const nx = d > 0.01 ? (p.x - x) / d : 0;
      const nz = d > 0.01 ? (p.z - z) / d : 1;
      const push = (p.id === ownerId ? 0.35 : 1) * 34 * falloff;
      p.vx += nx * push;
      p.vz += nz * push;
      p.vy = Math.max(p.vy, 11 * falloff);
      p.y = Math.max(p.y, 0.15);
      const dmg = p.id === ownerId ? damage * 0.2 : damage * falloff;
      this.damagePlayer(p, dmg, ownerId, kind);
    }
  }

  damagePlayer(victim, amount, attackerId, kind) {
    if (!victim.alive || amount <= 0) return;
    if (victim.shieldTimer > 0) {
      if (victim.smashShield && attackerId && attackerId !== victim.id) {
        // Smash shield blocks the hit and pops off
        victim.smashShield = false;
        victim.shieldTimer = 0.6;
        this.pushEvent({ type: "shieldPop", id: victim.id, x: victim.x, z: victim.z });
      }
      return;
    }

    victim.hp = Math.max(0, victim.hp - amount);
    victim.hitFlash = 0.28;
    const attacker = attackerId ? this.players.get(attackerId) : null;
    if (attacker && attacker.id !== victim.id) {
      attacker.damageDealt += amount;
      victim.lastHitBy = attacker.id;
      victim.lastHitAt = this.elapsed;
    }
    this.pushEvent({ type: "hit", victimId: victim.id, attackerId, amount: Math.round(amount), x: victim.x, z: victim.z });

    if (victim.hp <= 0) {
      victim.alive = false;
      victim.respawnTimer = RESPAWN_TIME;
      victim.deaths += 1;
      victim.streak = 0;
      victim.weapon = null;
      victim.ammo = 0;
      victim.drifting = false;
      victim.nitroTimer = 0;

      const killer =
        attacker && attacker.id !== victim.id
          ? attacker
          : victim.lastHitBy && this.elapsed - victim.lastHitAt < 5
            ? this.players.get(victim.lastHitBy)
            : null;
      if (killer && killer.id !== victim.id) {
        killer.kills += 1;
        killer.streak += 1;
        killer.bestStreak = Math.max(killer.bestStreak, killer.streak);
      }

      const feed = {
        id: this.nextEntityId++,
        killer: killer?.name || null,
        killerColor: killer?.color || "#94a3b8",
        victim: victim.name,
        victimColor: victim.color,
        kind,
        streak: killer?.streak || 0,
      };
      this.killFeed.unshift(feed);
      if (this.killFeed.length > 5) this.killFeed.pop();

      this.pushEvent({
        type: "ko",
        killerId: killer?.id || null,
        victimId: victim.id,
        killerName: killer?.name || null,
        victimName: victim.name,
        kind,
        streak: killer?.streak || 0,
        x: victim.x,
        z: victim.z,
      });
    }
  }

  respawnPlayer(p) {
    const s = this.pickSpawn(p.id);
    p.x = s.x;
    p.y = 1.6;
    p.z = s.z;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.angle = s.angle;
    p.speed = 0;
    p.hp = KART_MAX_HP;
    p.alive = true;
    p.shieldTimer = SPAWN_SHIELD_TIME;
    p.smashShield = false;
    p.nitroTimer = 0;
    p.padBoostTimer = 0;
    p.weapon = null;
    p.ammo = 0;
    p.drifting = false;
    p.driftCharge = 0;
    p.lastHitBy = null;
    this.pushEvent({ type: "respawn", id: p.id, x: p.x, z: p.z });
  }

  getSnapshot(includeEvents = true) {
    const round2 = (n) => Math.round(n * 100) / 100;
    const players = [];
    for (const p of this.players.values()) {
      players.push({
        id: p.id,
        name: p.name,
        color: p.color,
        hat: p.hat,
        isBot: p.isBot,
        x: round2(p.x),
        y: round2(p.y),
        z: round2(p.z),
        a: round2(p.angle),
        sp: round2(p.speed),
        st: round2(p.steerVisual),
        ws: round2(p.wheelSpin),
        hp: Math.round(p.hp),
        al: p.alive ? 1 : 0,
        rt: round2(p.respawnTimer),
        sh: p.shieldTimer > 0 ? 1 : 0,
        ss: p.smashShield ? 1 : 0,
        ni: p.nitroTimer > 0 || p.padBoostTimer > 0 ? 1 : 0,
        dr: p.drifting ? (p.driftCharge >= 1.35 ? 2 : p.driftCharge >= 0.55 ? 1 : 3) : 0,
        w: p.weapon,
        am: p.ammo,
        hf: p.hitFlash > 0 ? 1 : 0,
        k: p.kills,
        d: p.deaths,
        sk: p.streak,
        dmg: Math.round(p.damageDealt),
      });
    }

    const projectiles = this.projectiles.map((pr) => ({
      id: pr.id,
      k: pr.kind,
      x: round2(pr.x),
      y: round2(pr.y),
      z: round2(pr.z),
      a: round2(pr.angle),
    }));

    const mines = this.mines.map((m) => ({
      id: m.id,
      x: round2(m.x),
      z: round2(m.z),
      armed: m.armTimer <= 0 ? 1 : 0,
      ownerId: m.ownerId,
    }));

    const boxes = this.itemBoxes.map((b) => (b.respawn <= 0 ? 1 : 0));

    return {
      t: this.tickCount,
      el: round2(this.elapsed),
      phase: this.phase,
      arenaId: this.arena.id,
      modeId: this.modeId,
      botFill: this.botFill,
      botCount: this.botCount,
      hostId: this.hostId,
      cd: round2(this.countdown),
      tl: round2(this.timeLeft),
      players,
      projectiles,
      mines,
      boxes,
      killFeed: this.killFeed,
      rankings: this.phase === "ended" ? this.getRankings() : null,
      events: includeEvents ? this.drainEvents() : [],
    };
  }
}
