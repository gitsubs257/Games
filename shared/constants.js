export const MAX_PLAYERS = 10;
export const ROOM_CODE_LENGTH = 5;
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I confusion
export const PEER_PREFIX = "smashkartz-10p-";

export const TICK_RATE = 60;
export const TICK_DT = 1 / TICK_RATE;
export const BROADCAST_RATE = 25;

export const KART_RADIUS = 1.65;
export const KART_MAX_HP = 100;
export const RESPAWN_TIME = 2.4;
export const SPAWN_SHIELD_TIME = 2.0;

export const MATCH_MODES = {
  timed: { id: "timed", label: "3 Min Royale", duration: 180, targetKills: 0 },
  short: { id: "short", label: "90s Blitz", duration: 90, targetKills: 0 },
  kills: { id: "kills", label: "First to 15 KOs", duration: 600, targetKills: 15 },
};

export const KART_COLORS = [
  { id: "crimson", name: "Crimson", hex: "#ff3b5c", accent: "#ffd166" },
  { id: "cyan", name: "Turbo Cyan", hex: "#00d4ff", accent: "#ffffff" },
  { id: "lime", name: "Acid Lime", hex: "#38e54d", accent: "#122620" },
  { id: "orange", name: "Blaze", hex: "#ff7a00", accent: "#fff3b0" },
  { id: "violet", name: "Hyper Violet", hex: "#a855f7", accent: "#38bdf8" },
  { id: "gold", name: "Sunburst", hex: "#facc15", accent: "#1e293b" },
  { id: "pink", name: "Bubblegum", hex: "#ff4db8", accent: "#fef08a" },
  { id: "emerald", name: "Mint", hex: "#10b981", accent: "#ecfdf5" },
  { id: "cobalt", name: "Cobalt", hex: "#3b82f6", accent: "#93c5fd" },
  { id: "pearl", name: "Ghost", hex: "#e2e8f0", accent: "#ef4444" },
];

export const KART_HATS = [
  { id: "helmet", label: "Helmet" },
  { id: "crown", label: "Crown" },
  { id: "mohawk", label: "Mohawk" },
  { id: "cap", label: "Cap" },
  { id: "horns", label: "Horns" },
  { id: "antenna", label: "Antenna" },
];

export const WEAPONS = {
  rocket: {
    id: "rocket",
    name: "Homing Rocket",
    icon: "🚀",
    color: "#ff4757",
    ammo: 1,
    cooldown: 0.45,
    weight: 22,
  },
  grenade: {
    id: "grenade",
    name: "Triple Bombs",
    icon: "💣",
    color: "#ff9f1a",
    ammo: 3,
    cooldown: 0.34,
    weight: 18,
  },
  minigun: {
    id: "minigun",
    name: "Blaster",
    icon: "🔥",
    color: "#facc15",
    ammo: 10,
    cooldown: 0.14,
    weight: 20,
  },
  mine: {
    id: "mine",
    name: "Spike Mine",
    icon: "✴️",
    color: "#a855f7",
    ammo: 2,
    cooldown: 0.55,
    weight: 12,
  },
  shield: {
    id: "shield",
    name: "Smash Shield",
    icon: "🛡️",
    color: "#00d4ff",
    ammo: 1,
    cooldown: 0.4,
    weight: 10,
  },
  nitro: {
    id: "nitro",
    name: "Mega Nitro",
    icon: "⚡",
    color: "#22c55e",
    ammo: 1,
    cooldown: 0.4,
    weight: 10,
  },
  shockwave: {
    id: "shockwave",
    name: "Shockwave",
    icon: "💥",
    color: "#ff4db8",
    ammo: 1,
    cooldown: 0.5,
    weight: 8,
  },
};

export const WEAPON_LIST = Object.values(WEAPONS);

export function rollWeapon(rng = Math.random) {
  let total = 0;
  for (const w of WEAPON_LIST) total += w.weight;
  let r = rng() * total;
  for (const w of WEAPON_LIST) {
    r -= w.weight;
    if (r <= 0) return w.id;
  }
  return "rocket";
}

export function generateRoomCode(rng = Math.random) {
  let out = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    out += ROOM_CODE_ALPHABET[Math.floor(rng() * ROOM_CODE_ALPHABET.length)];
  }
  return out;
}

export function sanitizeRoomCode(raw) {
  return String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, ROOM_CODE_LENGTH);
}

export function sanitizeName(raw, fallback = "Racer") {
  const clean = String(raw || "")
    .replace(/[\u0000-\u001f\u007f<>]/g, "")
    .trim()
    .slice(0, 16);
  return clean || fallback;
}

export const BOT_NAMES = [
  "TurboFox",
  "NitroMax",
  "DriftKing",
  "BlazeBot",
  "Vortex",
  "PixelV",
  "Comet99",
  "ApexAce",
  "Zippy",
  "CrushX",
];
