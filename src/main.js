import { ARENA_LIST } from "../shared/arenas.js";
import {
  KART_COLORS,
  KART_HATS,
  MATCH_MODES,
  MAX_PLAYERS,
  WEAPONS,
  sanitizeRoomCode,
} from "../shared/constants.js";
import { GameEngine } from "../shared/gameEngine.js";
import { SoundEngine } from "./audio.js";
import { NetClient } from "./net.js";
import { ArenaRenderer } from "./renderer.js";

// Clean up any stale service worker / caches from the previous app on this origin
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.getRegistrations?.().then((regs) => {
    for (const r of regs) r.unregister().catch(() => {});
  }).catch(() => {});
}
if ("caches" in window) {
  caches.keys?.().then((keys) => {
    for (const k of keys) {
      if (k.startsWith("vc-")) caches.delete(k).catch(() => {});
    }
  }).catch(() => {});
}

// ─── DOM helpers ──────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);

const screenHome = $("screen-home");
const screenLobby = $("screen-lobby");
const screenEnd = $("screen-end");
const hud = $("hud");
const touchUI = $("touch-ui");

const inputName = $("input-name");
const selectHat = $("select-hat");
const selectQuality = $("select-quality");
const colorPicker = $("color-picker");
const inputRoomCode = $("input-room-code");
const homeError = $("home-error");
const homeStatus = $("home-status");

const lobbyCode = $("lobby-code");
const lobbyCount = $("lobby-count");
const lobbyTransport = $("lobby-transport");
const lobbyPlayerList = $("lobby-player-list");
const lobbyArena = $("lobby-arena");
const lobbyMode = $("lobby-mode");
const lobbyBotFill = $("lobby-bot-fill");
const lobbyBotCount = $("lobby-bot-count");
const lobbyBotCountVal = $("lobby-bot-count-val");
const lobbyHostNote = $("lobby-host-note");
const btnStartMatch = $("btn-start-match");

const hudHpVal = $("hud-hp-val");
const hudHpFill = $("hud-hp-fill");
const hudKills = $("hud-kills");
const hudDeaths = $("hud-deaths");
const hudRoomTag = $("hud-room-tag");
const hudPing = $("hud-ping");
const hudTimer = $("hud-timer");
const hudWeapon = $("hud-weapon");
const hudWeaponIcon = $("hud-weapon-icon");
const hudWeaponName = $("hud-weapon-name");
const hudWeaponAmmo = $("hud-weapon-ammo");
const killFeedEl = $("kill-feed");
const countdownBanner = $("countdown-banner");
const koBanner = $("ko-banner");
const respawnBanner = $("respawn-banner");
const scoreboard = $("scoreboard");
const scoreboardBody = $("scoreboard-body");
const tFireIcon = $("t-fire-icon");

// ─── Saved Profile ────────────────────────────────────────────────
const readLS = (k, d) => {
  try { return localStorage.getItem(k) ?? d; } catch { return d; }
};
const writeLS = (k, v) => {
  try { localStorage.setItem(k, String(v)); } catch {}
};

let selectedColor = readLS("sk.color", "");
if (!KART_COLORS.some((c) => c.hex === selectedColor)) {
  selectedColor = KART_COLORS[Math.floor(Math.random() * KART_COLORS.length)].hex;
}
inputName.value = readLS("sk.name", `Racer${Math.floor(10 + Math.random() * 89)}`);

for (const h of KART_HATS) selectHat.add(new Option(h.label, h.id));
selectHat.value = KART_HATS.some((h) => h.id === readLS("sk.hat", "helmet")) ? readLS("sk.hat", "helmet") : "helmet";

for (const a of ARENA_LIST) lobbyArena.add(new Option(a.name, a.id));
for (const m of Object.values(MATCH_MODES)) lobbyMode.add(new Option(m.label, m.id));

selectQuality.value = ["auto", "smooth", "balanced", "high"].includes(readLS("sk.quality", "auto"))
  ? readLS("sk.quality", "auto")
  : "auto";

function renderColorPicker() {
  colorPicker.replaceChildren(
    ...KART_COLORS.map((c) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `color-swatch${c.hex === selectedColor ? " selected" : ""}`;
      b.style.background = c.hex;
      b.title = c.name;
      b.addEventListener("click", () => {
        selectedColor = c.hex;
        writeLS("sk.color", selectedColor);
        renderColorPicker();
        net.updateProfile(getProfile());
      });
      return b;
    }),
  );
}
renderColorPicker();

function getProfile() {
  const name = inputName.value.trim() || "Racer";
  return { name, color: selectedColor, hat: selectHat.value };
}

inputName.addEventListener("input", () => writeLS("sk.name", inputName.value));
selectHat.addEventListener("change", () => {
  writeLS("sk.hat", selectHat.value);
  net.updateProfile(getProfile());
});

// ─── Engines ──────────────────────────────────────────────────────
const sound = new SoundEngine();
const renderer = new ArenaRenderer($("game-canvas"), $("minimap"));
renderer.applyQuality(selectQuality.value);
selectQuality.addEventListener("change", () => {
  writeLS("sk.quality", selectQuality.value);
  renderer.applyQuality(selectQuality.value);
});

const isTouchDevice =
  /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ||
  window.matchMedia?.("(pointer: coarse)")?.matches;

// Background live demo arena for home screen
const demoEngine = new GameEngine({ arenaId: "park", modeId: "timed", botFill: true, botCount: 6 });
demoEngine.syncBots();
demoEngine.startMatch({ instant: true });

let currentView = "home"; // home | lobby | game | end
let lastSnapshot = null;
let koBannerTimer = null;
let lastPhase = null;
let scoreboardPinned = false;

function showHomeError(msg) {
  homeStatus.hidden = true;
  homeError.textContent = msg;
  homeError.hidden = false;
  $("btn-create").disabled = false;
  $("btn-join").disabled = false;
}

function showHomeStatus(msg) {
  homeError.hidden = true;
  homeStatus.textContent = msg;
  homeStatus.hidden = false;
}

function setView(v) {
  currentView = v;
  screenHome.hidden = v !== "home";
  screenLobby.hidden = v !== "lobby";
  hud.hidden = v !== "game";
  screenEnd.hidden = v !== "end";
  document.body.classList.toggle("in-game", v === "game");
  touchUI.hidden = !(v === "game" && isTouchDevice);
  if (v !== "game") {
    scoreboard.hidden = true;
    scoreboardPinned = false;
    sound.updateEngine(0, false);
  }
}

const net = new NetClient({
  onJoined(msg) {
    homeStatus.hidden = true;
    homeError.hidden = true;
    $("btn-create").disabled = false;
    $("btn-join").disabled = false;
    lobbyCode.textContent = msg.roomCode;
    lobbyTransport.textContent = msg.mode === "ws" ? "SERVER" : "P2P";
    hudRoomTag.textContent = `#${msg.roomCode}`;
    lastSnapshot = msg.snapshot;
    lastPhase = msg.snapshot.phase;
    updateFromSnapshot(msg.snapshot);
    const url = new URL(location.href);
    url.searchParams.set("room", msg.roomCode);
    history.replaceState(null, "", url);
    sound.unlock();
  },
  onSnapshot(snap) {
    lastSnapshot = snap;
    updateFromSnapshot(snap);
  },
  onError(message) {
    showHomeError(message);
  },
  onDisconnect(reason) {
    lastSnapshot = null;
    setView("home");
    showHomeError(reason || "Disconnected.");
  },
});

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function showKoBanner(htmlContent) {
  koBanner.innerHTML = htmlContent;
  koBanner.hidden = false;
  clearTimeout(koBannerTimer);
  koBannerTimer = setTimeout(() => { koBanner.hidden = true; }, 2600);
}

function updateFromSnapshot(snap) {
  if (!snap) return;

  // Handle view transitions
  if (snap.phase === "lobby" && currentView !== "lobby") {
    hudCache.lobbyKey = "";
    setView("lobby");
  } else if ((snap.phase === "countdown" || snap.phase === "playing") && currentView !== "game") {
    hudCache.cd = -1;
    hudCache.timer = "";
    hudCache.hp = -1;
    hudCache.k = -1;
    hudCache.d = -1;
    hudCache.wKey = "";
    hudCache.feedKey = "__init__";
    setView("game");
  } else if (snap.phase === "ended" && currentView !== "end") {
    setView("end");
    renderEndScreen(snap);
    if (lastPhase !== "ended") sound.victory();
  }
  lastPhase = snap.phase;

  if (snap.phase === "lobby") {
    // Pre-build the selected arena while still in lobby so START MATCH has zero hitch!
    if (snap.arenaId && renderer.arenaId !== snap.arenaId) {
      renderer.buildArena(snap.arenaId);
    }
    renderLobby(snap);
    return;
  }

  // Handle audio + VFX events
  if (snap.events?.length) {
    renderer.handleEvents(snap.events, net.playerId);
    const me = snap.players.find((p) => p.id === net.playerId);
    for (const ev of snap.events) {
      if (ev.type === "pickup" && ev.id === net.playerId) sound.pickup();
      else if (ev.type === "boost" && ev.id === net.playerId) sound.boost();
      else if (ev.type === "jump" && ev.id === net.playerId) sound.jump();
      else if (ev.type === "fire" && ev.id === net.playerId) sound.fire(ev.kind);
      else if (ev.type === "shieldPop" && ev.id === net.playerId) sound.shieldPop();
      else if (ev.type === "countdown") sound.countdown(ev.value);
      else if (ev.type === "go") sound.countdown(0);
      else if (ev.type === "shockwave") sound.fire("shockwave");
      else if (ev.type === "explosion") {
        const dist = me ? Math.hypot(ev.x - me.x, ev.z - me.z) : 10;
        sound.explosion(1 - dist / 65);
      } else if (ev.type === "hit" && (ev.victimId === net.playerId || ev.attackerId === net.playerId)) {
        sound.hit();
      } else if (ev.type === "ko") {
        const meKill = ev.killerId === net.playerId;
        const meDie = ev.victimId === net.playerId;
        sound.ko(meKill, meDie);
        if (meKill) {
          const streakText = ev.streak >= 3 ? ` · ${ev.streak} STREAK!` : ev.streak === 2 ? " · DOUBLE KO!" : "";
          showKoBanner(`You smashed <span class="ko-name">${escapeHtml(ev.victimName)}</span>!${streakText}`);
        } else if (meDie) {
          const wName = WEAPONS[ev.kind]?.name || (ev.kind === "lava" ? "lava" : ev.kind === "geyser" ? "fire geyser" : ev.kind === "spinner" ? "spinner" : ev.kind === "spikes" ? "ice spikes" : ev.kind || "attack");
          showKoBanner(
            ev.killerName
              ? `You were smashed by <span class="ko-name">${escapeHtml(ev.killerName)}</span>'s ${escapeHtml(wName.toLowerCase())}`
              : `You were wrecked by ${escapeHtml(wName)}!`,
          );
        }
      }
    }
  }

  // Update HUD (only touch DOM nodes when values actually change — zero 20Hz layout thrash)
  const cdVal = snap.phase === "countdown" ? Math.max(1, Math.ceil(snap.cd)) : 0;
  if (cdVal !== hudCache.cd) {
    hudCache.cd = cdVal;
    countdownBanner.hidden = cdVal === 0;
    if (cdVal > 0) countdownBanner.textContent = cdVal;
  }

  const timerText =
    snap.modeId === "kills"
      ? `First to ${MATCH_MODES.kills.targetKills}`
      : formatTime(snap.tl);
  if (timerText !== hudCache.timer) {
    hudCache.timer = timerText;
    hudTimer.textContent = timerText;
  }
  const pingText = net.pingMs ? `${net.pingMs}ms` : "";
  if (pingText !== hudCache.ping) {
    hudCache.ping = pingText;
    hudPing.textContent = pingText;
  }

  const me = snap.players.find((p) => p.id === net.playerId);
  if (me) {
    if (me.hp !== hudCache.hp) {
      hudCache.hp = me.hp;
      hudHpVal.textContent = me.hp;
      hudHpFill.style.width = `${Math.max(0, Math.min(100, me.hp))}%`;
      hudHpFill.style.background =
        me.hp > 55
          ? "linear-gradient(90deg, #22c55e, #86efac)"
          : me.hp > 25
            ? "linear-gradient(90deg, #f59e0b, #fde047)"
            : "linear-gradient(90deg, #ef4444, #f87171)";
    }
    if (me.k !== hudCache.k) {
      hudCache.k = me.k;
      hudKills.textContent = me.k;
    }
    if (me.d !== hudCache.d) {
      hudCache.d = me.d;
      hudDeaths.textContent = me.d;
    }
    const respKey = me.al === 1 ? "alive" : Math.max(0, me.rt).toFixed(1);
    if (respKey !== hudCache.resp) {
      hudCache.resp = respKey;
      respawnBanner.hidden = me.al === 1;
      if (me.al === 0) respawnBanner.textContent = `Respawning in ${respKey}s`;
    }

    const wKey = `${me.w || ""}|${me.am || 0}`;
    if (wKey !== hudCache.wKey) {
      hudCache.wKey = wKey;
      if (me.w && WEAPONS[me.w]) {
        const def = WEAPONS[me.w];
        hudWeapon.classList.remove("empty");
        hudWeapon.style.borderColor = def.color;
        hudWeaponIcon.textContent = def.icon;
        hudWeaponName.textContent = def.name;
        hudWeaponAmmo.textContent = `x${me.am}`;
        hudWeaponAmmo.hidden = false;
        tFireIcon.textContent = def.icon;
      } else {
        hudWeapon.classList.add("empty");
        hudWeapon.style.borderColor = "";
        hudWeaponIcon.textContent = "?";
        hudWeaponName.textContent = "Pickup Box";
        hudWeaponAmmo.hidden = true;
        tFireIcon.textContent = "?";
      }
    }
  }

  // Kill feed (only rebuild DOM when newest feed entry changes)
  const feedKey = (snap.killFeed || []).map((f) => f.id).join(",");
  if (feedKey !== hudCache.feedKey) {
    hudCache.feedKey = feedKey;
    const HAZARD_LABELS = { lava: "🔥 Lava", geyser: "🌋 Geyser", spinner: "🎡 Spinner", spikes: "❄️ Ice Spikes", bumper: "⚡ Bumper" };
    killFeedEl.replaceChildren(
      ...(snap.killFeed || []).slice(0, 4).map((f) => {
        const div = document.createElement("div");
        div.className = "feed-item";
        const kSpan = document.createElement("span");
        kSpan.style.color = f.killerColor;
        kSpan.textContent = f.killer || HAZARD_LABELS[f.kind] || "Arena";
        const mid = document.createTextNode(" 💥 ");
        const vSpan = document.createElement("span");
        vSpan.style.color = f.victimColor;
        vSpan.textContent = f.victim;
        div.append(kSpan, mid, vSpan);
        return div;
      }),
    );
  }

  if (!scoreboard.hidden) renderScoreboard(snap.players);
}

const hudCache = { cd: -1, timer: "", ping: "", hp: -1, k: -1, d: -1, resp: "", wKey: "", feedKey: "__init__", lobbyKey: "" };

function renderLobby(snap) {
  const lobbyKey = `${snap.arenaId}|${snap.modeId}|${snap.botFill}|${snap.botCount}|${snap.hostId}|${net.isHost}|${snap.players.map((p) => `${p.id}:${p.name}:${p.color}:${p.isBot ? 1 : 0}`).join(",")}`;
  if (lobbyKey === hudCache.lobbyKey) return;
  hudCache.lobbyKey = lobbyKey;
  const humans = snap.players.filter((p) => !p.isBot).length;
  lobbyCount.textContent = `${humans} / ${MAX_PLAYERS} (${snap.players.length} total)`;
  lobbyArena.value = snap.arenaId;
  lobbyMode.value = snap.modeId;
  lobbyBotFill.checked = Boolean(snap.botFill);
  lobbyBotCount.value = String(snap.botCount ?? 5);
  lobbyBotCountVal.textContent = String(snap.botCount ?? 5);

  const isHost = net.isHost;
  lobbyArena.disabled = !isHost;
  lobbyMode.disabled = !isHost;
  lobbyBotFill.disabled = !isHost;
  lobbyBotCount.disabled = !isHost || !snap.botFill;
  btnStartMatch.disabled = !isHost;
  lobbyHostNote.textContent = isHost
    ? "You are the host. Share the room code with up to 9 friends!"
    : "Waiting for the host to start the match...";

  const rows = [];
  for (let i = 0; i < MAX_PLAYERS; i++) {
    const p = snap.players[i];
    const li = document.createElement("li");
    if (p) {
      li.className = `player-row${p.id === net.playerId ? " me" : ""}`;
      const dot = document.createElement("span");
      dot.className = "player-dot";
      dot.style.background = p.color;
      const nm = document.createElement("span");
      nm.className = "player-name";
      nm.textContent = p.name;
      li.append(dot, nm);
      if (p.id === snap.hostId) {
        const tag = document.createElement("span");
        tag.className = "player-tag";
        tag.textContent = "👑 Host";
        li.append(tag);
      } else if (p.isBot) {
        const tag = document.createElement("span");
        tag.className = "player-tag";
        tag.textContent = "BOT";
        li.append(tag);
      }
    } else {
      li.className = "player-row empty";
      li.textContent = `Open Slot ${i + 1}`;
    }
    rows.push(li);
  }
  lobbyPlayerList.replaceChildren(...rows);
}

function renderScoreboard(players) {
  const sorted = [...players].sort((a, b) => b.k - a.k || a.d - b.d || b.dmg - a.dmg);
  scoreboardBody.replaceChildren(
    ...sorted.map((p, idx) => {
      const tr = document.createElement("tr");
      if (p.id === net.playerId) tr.className = "me";
      tr.innerHTML = `<td>${idx + 1}</td><td><span style="color:${p.color}">●</span> ${escapeHtml(p.name)}</td><td>${p.k}</td><td>${p.d}</td><td>${p.dmg}</td>`;
      return tr;
    }),
  );
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

function renderEndScreen(snap) {
  const ranks =
    snap.rankings && snap.rankings.length
      ? snap.rankings
      : [...(snap.players || [])]
          .map((p) => ({
            id: p.id,
            name: p.name,
            color: p.color,
            kills: p.k ?? 0,
            deaths: p.d ?? 0,
            bestStreak: p.sk ?? 0,
            damageDealt: p.dmg ?? 0,
          }))
          .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || b.damageDealt - a.damageDealt);
  const winner = ranks[0];
  $("end-winner").textContent = winner ? `🏆 ${winner.name} Wins!` : "Match Complete!";

  const medals = ["🥇", "🥈", "🥉"];
  $("podium").replaceChildren(
    ...ranks.slice(0, 3).map((r, i) => {
      const d = document.createElement("div");
      d.className = `podium-slot p${i + 1}`;
      d.innerHTML = `<div class="podium-rank">${medals[i]}</div><div class="podium-name" style="color:${r.color}">${escapeHtml(r.name)}</div><div class="podium-stat">${r.kills} KOs · ${r.damageDealt} DMG</div>`;
      return d;
    }),
  );

  $("end-table-body").replaceChildren(
    ...ranks.map((r, i) => {
      const tr = document.createElement("tr");
      if (r.id === net.playerId) tr.className = "me";
      tr.innerHTML = `<td>${i + 1}</td><td><span style="color:${r.color}">●</span> ${escapeHtml(r.name)}</td><td>${r.kills}</td><td>${r.deaths}</td><td>${r.bestStreak}</td><td>${r.damageDealt}</td>`;
      return tr;
    }),
  );

  $("btn-rematch").disabled = !net.isHost;
  $("btn-back-lobby").disabled = !net.isHost;
}

// ─── UI Event Bindings ────────────────────────────────────────────
$("btn-create").addEventListener("click", () => {
  sound.unlock();
  $("btn-create").disabled = true;
  $("btn-join").disabled = true;
  showHomeStatus("Creating room...");
  net.createRoom({ ...getProfile(), arenaId: "park", modeId: "timed", botFill: true, botCount: 5 });
});

function handleJoin() {
  const code = sanitizeRoomCode(inputRoomCode.value);
  inputRoomCode.value = code;
  if (code.length < 4) {
    showHomeError("Please enter a valid room code.");
    return;
  }
  sound.unlock();
  $("btn-create").disabled = true;
  $("btn-join").disabled = true;
  showHomeStatus(`Joining room ${code}...`);
  net.joinRoom(code, getProfile());
}

$("btn-join").addEventListener("click", handleJoin);
inputRoomCode.addEventListener("input", () => {
  inputRoomCode.value = sanitizeRoomCode(inputRoomCode.value);
});
inputRoomCode.addEventListener("keydown", (e) => {
  if (e.key === "Enter") handleJoin();
});

$("btn-copy-code").addEventListener("click", async () => {
  if (!net.roomCode) return;
  try {
    await navigator.clipboard.writeText(net.roomCode);
    $("btn-copy-code").textContent = "Copied!";
    setTimeout(() => { $("btn-copy-code").textContent = "Copy Code"; }, 1400);
  } catch {}
});

$("btn-copy-link").addEventListener("click", async () => {
  if (!net.roomCode) return;
  const url = new URL(location.href);
  url.searchParams.set("room", net.roomCode);
  try {
    await navigator.clipboard.writeText(url.toString());
    $("btn-copy-link").textContent = "Copied!";
    setTimeout(() => { $("btn-copy-link").textContent = "Copy Link"; }, 1400);
  } catch {}
});

function pushLobbySettings() {
  lobbyBotCountVal.textContent = lobbyBotCount.value;
  net.updateSettings({
    arenaId: lobbyArena.value,
    modeId: lobbyMode.value,
    botFill: lobbyBotFill.checked,
    botCount: Number(lobbyBotCount.value),
  });
}

lobbyArena.addEventListener("change", pushLobbySettings);
lobbyMode.addEventListener("change", pushLobbySettings);
lobbyBotFill.addEventListener("change", pushLobbySettings);
lobbyBotCount.addEventListener("input", pushLobbySettings);

btnStartMatch.addEventListener("click", () => {
  sound.unlock();
  net.startMatch();
});

function leaveToHome() {
  net.disconnect();
  lastSnapshot = null;
  const url = new URL(location.href);
  url.searchParams.delete("room");
  history.replaceState(null, "", url);
  setView("home");
}

$("btn-leave-lobby").addEventListener("click", leaveToHome);
$("btn-hud-leave").addEventListener("click", leaveToHome);
$("btn-end-home").addEventListener("click", leaveToHome);
$("btn-rematch").addEventListener("click", () => net.startMatch());
$("btn-back-lobby").addEventListener("click", () => net.returnToLobby());

const syncMuteIcon = () => {
  $("btn-hud-mute").textContent = sound.muted ? "🔇" : "🔊";
};
syncMuteIcon();
$("btn-hud-mute").addEventListener("click", () => {
  sound.toggleMute();
  syncMuteIcon();
});

$("btn-hud-scores").addEventListener("click", () => {
  scoreboardPinned = !scoreboardPinned;
  scoreboard.hidden = !scoreboardPinned;
  if (scoreboardPinned && lastSnapshot) renderScoreboard(lastSnapshot.players);
});

$("btn-hud-fs").addEventListener("click", async () => {
  const el = document.documentElement;
  const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
  try {
    if (fsEl) await (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
    else {
      await (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
      if (isTouchDevice) screen.orientation?.lock?.("landscape")?.catch?.(() => {});
    }
  } catch {}
});

// Auto-fill room code from ?room=XXXXX invite URL
const inviteCode = sanitizeRoomCode(new URLSearchParams(location.search).get("room"));
if (inviteCode) inputRoomCode.value = inviteCode;

// ─── Inputs (Keyboard + Mouse + Touch + Gamepad) ─────────────────
const keys = new Set();
let mouseFire = false;
const touchState = { left: false, right: false, gas: false, rev: false, drift: false, fire: false };

window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
  sound.unlock();
  keys.add(e.code);
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab"].includes(e.code)) {
    e.preventDefault();
  }
  if (e.code === "Tab" && currentView === "game") {
    scoreboard.hidden = false;
    if (lastSnapshot) renderScoreboard(lastSnapshot.players);
  }
  if (e.code === "KeyM") {
    sound.toggleMute();
    syncMuteIcon();
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.code);
  if (e.code === "Tab" && !scoreboardPinned) scoreboard.hidden = true;
});

window.addEventListener("blur", () => {
  keys.clear();
  mouseFire = false;
  for (const k of Object.keys(touchState)) touchState[k] = false;
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    keys.clear();
    mouseFire = false;
    for (const k of Object.keys(touchState)) touchState[k] = false;
  } else {
    sound.unlock();
  }
});

$("game-canvas").addEventListener("pointerdown", () => {
  sound.unlock();
  if (currentView === "game" && !isTouchDevice) mouseFire = true;
});
window.addEventListener("pointerup", () => { mouseFire = false; });

function bindTouchBtn(id, field) {
  const btn = $(id);
  const on = (e) => {
    e.preventDefault();
    sound.unlock();
    touchState[field] = true;
    btn.classList.add("active");
  };
  const off = (e) => {
    e.preventDefault();
    touchState[field] = false;
    btn.classList.remove("active");
  };
  btn.addEventListener("pointerdown", on);
  btn.addEventListener("pointerup", off);
  btn.addEventListener("pointercancel", off);
  btn.addEventListener("pointerleave", off);
}
bindTouchBtn("t-left", "left");
bindTouchBtn("t-right", "right");
bindTouchBtn("t-gas", "gas");
bindTouchBtn("t-rev", "rev");
bindTouchBtn("t-drift", "drift");
bindTouchBtn("t-fire", "fire");

function sampleInput() {
  let throttle = 0;
  let steer = 0;
  let drift = false;
  let fire = false;

  if (keys.has("KeyW") || keys.has("ArrowUp") || touchState.gas) throttle += 1;
  if (keys.has("KeyS") || keys.has("ArrowDown") || touchState.rev) throttle -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight") || touchState.right) steer += 1;
  if (keys.has("KeyA") || keys.has("ArrowLeft") || touchState.left) steer -= 1;
  drift = keys.has("ShiftLeft") || keys.has("ShiftRight") || touchState.drift;
  fire = keys.has("Space") || keys.has("KeyE") || mouseFire || touchState.fire;

  // Gamepad API
  const pads = navigator.getGamepads?.() || [];
  const pad = pads.find((p) => p && p.connected);
  if (pad) {
    const ax = Math.abs(pad.axes[0] || 0) > 0.14 ? pad.axes[0] : 0;
    if (ax) steer = ax;
    const rt = pad.buttons[7]?.value || 0;
    const lt = pad.buttons[6]?.value || 0;
    if (rt > 0.15 || pad.buttons[0]?.pressed) throttle = Math.max(throttle, rt || 1);
    if (lt > 0.15 || pad.buttons[1]?.pressed) throttle = -1;
    if (pad.buttons[5]?.pressed || pad.buttons[4]?.pressed) drift = true;
    if (pad.buttons[2]?.pressed || pad.buttons[3]?.pressed) fire = true;
  }

  return { throttle, steer, drift, fire };
}

// ─── Main Loop ────────────────────────────────────────────────────
let lastTime = performance.now();
let inputTimer = 0;
let keepaliveTimer = 0;
let demoAccum = 0;
let lastDemoSnap = null;
let demoSnapTimer = 0;

function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  if (currentView === "home") {
    demoAccum += dt;
    let steps = 0;
    // Cap demo catch-up so landing page stays silky even on slower CPUs
    while (demoAccum >= 1 / 60 && steps < 2) {
      demoEngine.step(1 / 60);
      demoAccum -= 1 / 60;
      steps++;
    }
    if (steps >= 2) demoAccum = 0;
    demoSnapTimer += dt;
    if (!lastDemoSnap || demoSnapTimer >= 0.05) {
      demoSnapTimer = 0;
      lastDemoSnap = demoEngine.getSnapshot(true);
    }
    renderer.render(lastDemoSnap, null, dt, now / 1000, true);
  } else if (lastSnapshot) {
    if (currentView === "game") {
      inputTimer += dt;
      keepaliveTimer += dt;
      // Send immediately on state change (sampled ~30Hz), keepalive every 180ms
      if (inputTimer >= 0.03) {
        inputTimer = 0;
        const force = keepaliveTimer >= 0.18;
        if (force) keepaliveTimer = 0;
        net.sendInput(sampleInput(), force);
      }
      const me = lastSnapshot.players.find((p) => p.id === net.playerId);
      sound.updateEngine(me?.sp || 0, Boolean(me && me.al && lastSnapshot.phase === "playing"), me?.ni === 1, me?.dr > 0);
    }
    renderer.render(lastSnapshot, net.playerId, dt, now / 1000, currentView !== "game");
  }

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
