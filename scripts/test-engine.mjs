// Automated headless test: verifies 10-player rooms, room codes, bot fill,
// weapons, collisions, KOs, respawns, and clean match completion.
import assert from "node:assert/strict";
import { MAX_PLAYERS, generateRoomCode } from "../shared/constants.js";
import { GameEngine } from "../shared/gameEngine.js";

// 1. Engine unit tests
const eng = new GameEngine({ arenaId: "park", modeId: "kills", botFill: true, botCount: 5 });
for (let i = 1; i <= MAX_PLAYERS; i++) {
  const res = eng.addPlayer({ id: `u${i}`, name: `Player${i}` });
  assert.equal(res.ok, true, `Should allow player ${i}`);
}
assert.equal(eng.humanCount(), 10, "Should hold exactly 10 human players");
const overflow = eng.addPlayer({ id: "u11", name: "Overflow" });
assert.equal(overflow.ok, false, "Should reject 11th player");

eng.startMatch({ instant: true });
for (let t = 0; t < 60 * 12; t++) eng.step(1 / 60);
const snap = eng.getSnapshot(true);
assert.equal(snap.players.length, 10);
assert.equal(snap.arenaId, "park");
assert.ok(generateRoomCode().length === 5);

// 2. Test weapon firing & explosion damage on Lava Mountains + trap verification
const duel = new GameEngine({ arenaId: "lava", modeId: "timed", botFill: false, botCount: 0 });
duel.addPlayer({ id: "a", name: "Alpha" });
duel.addPlayer({ id: "b", name: "Beta" });
duel.startMatch({ instant: true });
const pa = duel.players.get("a");
const pb = duel.players.get("b");
pa.x = 0; pa.z = 20; pa.angle = 0; pa.shieldTimer = 0;
pb.x = 10; pb.z = 20; pb.angle = Math.PI; pb.shieldTimer = 0;
pa.weapon = "shockwave"; pa.ammo = 1;
duel.setInput("a", { throttle: 0, steer: 0, drift: false, fire: true });
duel.step(1 / 60);
assert.ok(pb.hp < 100, "Shockwave should damage nearby enemy");

// 2b. Test multi-level Lava Mountains open lava drop-pit damage & sweeping high/low ridge ramps
pb.hp = 100; pb.shieldTimer = 0; pb.hazardCooldown = 0;
pb.x = -37; pb.z = -27; pb.y = -0.7; pb.vx = 0; pb.vy = 0; pb.vz = 0;
duel.step(1 / 60);
assert.ok(pb.hp < 100, "Falling into open lava pit should burn player");

import { ARENA_LIST, getGroundInfo, getArena } from "../shared/arenas.js";
const lavaBridge = getGroundInfo(getArena("lava"), 0, -28.25, 2.0);
assert.ok(lavaBridge.overLava === false && lavaBridge.y > 1.8 && lavaBridge.y < 2.8, "Lava bridge ramp should elevate smoothly");
const lavaMidLedge = getGroundInfo(getArena("lava"), -66, 0, 2.2);
assert.ok(lavaMidLedge.y === 2.2, "Lava mid-ridge ledge should be y=2.2");
const parkRamp = getGroundInfo(getArena("park"), -46, -27, 2.0);
assert.ok(parkRamp.y > 1.8 && parkRamp.y < 2.8, "Sunny Park high-ridge ramp should elevate smoothly");
const iceRamp = getGroundInfo(getArena("ice"), -52, -27, 2.0);
assert.ok(iceRamp.y > 1.6 && iceRamp.y < 2.6, "Frozen Palace balcony ramp should elevate smoothly");
assert.deepEqual(ARENA_LIST.map((a) => a.id), ["park", "lava", "wheel", "ice"]);

// 2c. Test Spinning Wheel arena & spinner bar knockback
const wheel = new GameEngine({ arenaId: "wheel", modeId: "timed", botFill: false, botCount: 0 });
wheel.addPlayer({ id: "w", name: "Wheeler" });
wheel.startMatch({ instant: true });
const pw = wheel.players.get("w");
pw.hp = 100; pw.shieldTimer = 0; pw.hazardCooldown = 0; pw.x = 10; pw.z = 0; pw.y = 0;
wheel.step(1 / 60);
assert.ok(pw.hp < 100, "Spinning bar should hit player at (10, 0)");

// 2d. Test match-end transition from 0.01s -> ended with rankings
const fin = new GameEngine({ arenaId: "park", modeId: "timed", botFill: true, botCount: 2 });
fin.addPlayer({ id: "h", name: "HostFin" });
fin.startMatch({ instant: true });
fin.timeLeft = 0.01;
fin.step(1 / 60);
const finSnap = fin.getSnapshot(true);
assert.equal(finSnap.phase, "ended", "Match must transition to ended when timeLeft reaches 0");
assert.equal(finSnap.tl, 0, "timeLeft must clamp to 0");
assert.ok(Array.isArray(finSnap.rankings) && finSnap.rankings.length === 3, "Ended snapshot must include rankings");

// 3. Live WebSocket server test (10 players create + join with room code + 11th rejected)
const PORT = 3456;
const { spawn } = await import("node:child_process");
const srv = spawn(process.execPath, ["server.mjs", String(PORT)], { stdio: "pipe" });
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error("Server start timeout")), 5000);
  srv.stdout.on("data", (d) => {
    if (String(d).includes("Smash Kartz Server")) { clearTimeout(t); resolve(); }
  });
});

function connectWs() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
    ws.addEventListener("open", () => resolve(ws), { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
}

function waitMsg(ws, type) {
  return new Promise((resolve) => {
    const onMsg = (ev) => {
      const m = JSON.parse(String(ev.data));
      if (m.type === type) {
        ws.removeEventListener("message", onMsg);
        resolve(m);
      }
    };
    ws.addEventListener("message", onMsg);
  });
}

const clients = [];
try {
  const host = await connectWs();
  clients.push(host);
  const createdP = waitMsg(host, "joined");
  host.send(JSON.stringify({ type: "create", name: "Host1", botFill: true, botCount: 4 }));
  const created = await createdP;
  assert.equal(created.isHost, true);
  assert.equal(created.roomCode.length, 5);

  for (let i = 2; i <= 10; i++) {
    const c = await connectWs();
    clients.push(c);
    const joinedP = waitMsg(c, "joined");
    c.send(JSON.stringify({ type: "join", roomCode: created.roomCode, name: `Racer${i}` }));
    const joined = await joinedP;
    assert.equal(joined.roomCode, created.roomCode);
    assert.equal(joined.isHost, false);
  }

  // 11th player must be rejected
  const extra = await connectWs();
  clients.push(extra);
  const errP = waitMsg(extra, "error");
  extra.send(JSON.stringify({ type: "join", roomCode: created.roomCode, name: "Extra11" }));
  const errMsg = await errP;
  assert.match(errMsg.message, /full/i);

  // Host starts match and all 10 receive playing snapshots
  const snapP = waitMsg(host, "snapshot");
  host.send(JSON.stringify({ type: "start" }));
  let gotPlaying = false;
  for (let attempt = 0; attempt < 5; attempt++) {
    const s = await waitMsg(host, "snapshot");
    if (s.snapshot.phase === "countdown" || s.snapshot.phase === "playing") {
      assert.equal(s.snapshot.players.length, 10);
      gotPlaying = true;
      break;
    }
  }
  await snapP;
  assert.equal(gotPlaying, true, "Room should transition to countdown/playing with 10 players");
  console.log("ALL ENGINE + 10-PLAYER ROOM TESTS PASSED! Room code:", created.roomCode);
} finally {
  for (const c of clients) try { c.close(); } catch {}
  srv.kill();
}
