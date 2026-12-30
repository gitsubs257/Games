// Four distinct Smash Karts-inspired 3D battle arenas with multi-level decks,
// drive-up ramps, grate bridges, unique locations, and interactive traps.
// Coordinates live on XZ plane centered at (0, 0).

export const ARENAS = {
  park: {
    id: "park",
    name: "Sunny Park",
    halfW: 54,
    halfH: 42,
    theme: {
      skyTop: "#7dd3fc",
      skyBottom: "#e0f2fe",
      fog: "#c8ebff",
      ground: "#39c93c",
      groundAlt: "#31b834",
      track: "#9ba3ab",
      trackAlt: "#8f98a1",
      wall: "#9333ea",
      wallAlt: "#a855f7",
      pillar: "#f97316",
      pillarTop: "#fb923c",
      sunColor: "#fffaf0",
      isRacePark: true,
      bloomStrength: 0.16,
      bloomThreshold: 1.32,
      ambient: 0.34,
      hemi: 0.38,
      sun: 1.12,
      envIntensity: 0.35,
    },
    // Multi-level glossy purple/pink elevated stunt decks + drive-up ramps!
    platforms: [
      { cx: -32, cz: -4, hw: 8.5, hh: 10, y: 3.4, color: "#c026d3", topColor: "#f472b6" },
      { cx: 32, cz: 4, hw: 8.5, hh: 10, y: 3.4, color: "#9333ea", topColor: "#e879f9" },
    ],
    ramps: [
      // West purple stunt deck ramps (drive up from north or south!)
      { cx: -32, cz: -19.5, hw: 8.5, hh: 5.5, dir: "+z", yLow: 0, yHigh: 3.4, color: "#c026d3", topColor: "#f472b6" },
      { cx: -32, cz: 11.5, hw: 8.5, hh: 5.5, dir: "-z", yLow: 0, yHigh: 3.4, color: "#c026d3", topColor: "#f472b6" },
      // East purple stunt deck ramps
      { cx: 32, cz: -11.5, hw: 8.5, hh: 5.5, dir: "+z", yLow: 0, yHigh: 3.4, color: "#9333ea", topColor: "#e879f9" },
      { cx: 32, cz: 19.5, hw: 8.5, hh: 5.5, dir: "-z", yLow: 0, yHigh: 3.4, color: "#9333ea", topColor: "#e879f9" },
    ],
    // Orange foam track walls (center curve + chicane)
    obstacles: [
      { cx: 0, cz: -13, hw: 9.5, hh: 1.8, h: 2.3, kind: "orangeWall" },
      { cx: 0, cz: 13, hw: 9.5, hh: 1.8, h: 2.3, kind: "orangeWall" },
    ],
    // Curved red cylinder tire-stack barriers around inner track turns!
    tireStacks: [
      ...Array.from({ length: 7 }, (_, i) => {
        const a = Math.PI * 0.5 + (i / 6) * Math.PI;
        return { x: -10.5 + Math.cos(a) * 6.5, z: -13 + Math.sin(a) * 5.8, r: 1.65, h: 2.2 };
      }),
      ...Array.from({ length: 7 }, (_, i) => {
        const a = -Math.PI * 0.5 + (i / 6) * Math.PI;
        return { x: 10.5 + Math.cos(a) * 6.5, z: 13 + Math.sin(a) * 5.8, r: 1.65, h: 2.2 };
      }),
    ],
    hazards: [
      // Gentle playful bumper tire clusters
      { id: "pb1", type: "bumper", x: 0, z: 0, r: 2.6, knock: 22, dmg: 0 },
    ],
    boostPads: [
      { x: 0, z: -26, angle: 0, r: 3.2 },
      { x: 0, z: 26, angle: Math.PI, r: 3.2 },
      { x: -16, z: 0, angle: Math.PI / 2, r: 3.0 },
      { x: 16, z: 0, angle: -Math.PI / 2, r: 3.0 },
    ],
    jumpPads: [
      { x: -32, cz: -4, x2: -32, z: -4, r: 2.6, onY: 3.4 },
      { x: 32, z: 4, r: 2.6, onY: 3.4 },
    ],
    itemBoxes: [
      { x: 0, z: -20 },
      { x: 0, z: 20 },
      { x: -32, z: -9, y: 3.4 },
      { x: -32, z: 1, y: 3.4 },
      { x: 32, z: -1, y: 3.4 },
      { x: 32, z: 9, y: 3.4 },
      { x: -18, z: -28 },
      { x: 18, z: -28 },
      { x: -18, z: 28 },
      { x: 18, z: 28 },
      { x: -46, z: 0 },
      { x: 46, z: 0 },
    ],
    spawns: [
      { x: -45, z: -28, angle: 0.45 },
      { x: 45, z: -28, angle: 2.7 },
      { x: -45, z: 28, angle: -0.45 },
      { x: 45, z: 28, angle: -2.7 },
      { x: 0, z: -34, angle: 0 },
      { x: 0, z: 34, angle: Math.PI },
      { x: -14, z: -34, angle: 0 },
      { x: 14, z: 34, angle: Math.PI },
      { x: -47, z: -10, angle: 0 },
      { x: 47, z: 10, angle: Math.PI },
    ],
  },

  lava: {
    id: "lava",
    name: "Lava Mountains",
    halfW: 60,
    halfH: 46,
    hasLavaPit: true,
    theme: {
      skyTop: "#7a1d06",
      skyBottom: "#ff5a08",
      fog: "#b83607",
      ground: "#ff6600",
      groundAlt: "#ff9900",
      track: "#2f5756",
      trackAlt: "#264948",
      wall: "#20403f",
      wallAlt: "#f97316",
      pillar: "#21403f",
      pillarTop: "#f97316",
      sunColor: "#ffe0b2",
      isVolcanic: true,
      bloomStrength: 0.36,
      bloomThreshold: 1.08,
      ambient: 0.34,
      hemi: 0.36,
      sun: 1.05,
      envIntensity: 0.35,
    },
    // Multi-level slate-teal hexagonal tile islands above glowing orange lava ocean!
    platforms: [
      // Elevated central battle platform (drive up any of the 4 red-railed grate bridges!)
      { cx: 0, cz: 0, hw: 18, hh: 15, y: 3.4, kind: "hexCenter" },
      // Outer ring road decks (north, south, west, east) suspended flush over molten lava!
      { cx: 0, cz: -36, hw: 60, hh: 10.5, y: 0, kind: "hexDeck" },
      { cx: 0, cz: 36, hw: 60, hh: 10.5, y: 0, kind: "hexDeck" },
      { cx: -48, cz: 0, hw: 12.0, hh: 25.4, y: 0, kind: "hexDeck" },
      { cx: 48, cz: 0, hw: 12.0, hh: 25.4, y: 0, kind: "hexDeck" },
    ],
    // Red-framed metal-grate sloped bridges linking outer ring to elevated central island!
    ramps: [
      { cx: 0, cz: -20.5, hw: 5.5, hh: 5.5, dir: "+z", yLow: 0, yHigh: 3.4, kind: "bridge" },
      { cx: 0, cz: 20.5, hw: 5.5, hh: 5.5, dir: "-z", yLow: 0, yHigh: 3.4, kind: "bridge" },
      { cx: -27, cz: 0, hw: 9.2, hh: 5.2, dir: "+x", yLow: 0, yHigh: 3.4, kind: "bridge" },
      { cx: 27, cz: 0, hw: 9.2, hh: 5.2, dir: "-x", yLow: 0, yHigh: 3.4, kind: "bridge" },
    ],
    // Corner low basalt islands connected diagonally? Keep clean lava pits between bridges!
    obstacles: [
      // Central volcano ring pillar (around a glowing lava drop hole!)
      { cx: 0, cz: 0, hw: 3.8, hh: 3.8, h: 3.9, kind: "hexPitRim" },
      // Outer ring cover blocks
      { cx: -26, cz: -36, hw: 4.2, hh: 2.0, h: 2.8, kind: "wall" },
      { cx: 26, cz: -36, hw: 4.2, hh: 2.0, h: 2.8, kind: "wall" },
      { cx: -26, cz: 36, hw: 4.2, hh: 2.0, h: 2.8, kind: "wall" },
      { cx: 26, cz: 36, hw: 4.2, hh: 2.0, h: 2.8, kind: "wall" },
    ],
    hazards: [
      // Central molten drop-hole lava splash (right around the center ring rim)
      { id: "gy1", type: "geyser", x: -11, z: -8, r: 3.4, period: 4.8, warnDur: 1.0, activeDur: 1.3, phase: 0.0, dmg: 22, onY: 3.4 },
      { id: "gy2", type: "geyser", x: 11, z: 8, r: 3.4, period: 4.8, warnDur: 1.0, activeDur: 1.3, phase: 2.4, dmg: 22, onY: 3.4 },
      // Erupting geysers in the outer lava gap visible from the bridges!
      { id: "gy3", type: "geyser", x: -25, z: -17, r: 4.2, period: 4.2, warnDur: 0.9, activeDur: 1.4, phase: 0.8, dmg: 24 },
      { id: "gy4", type: "geyser", x: 25, z: 17, r: 4.2, period: 4.2, warnDur: 0.9, activeDur: 1.4, phase: 2.9, dmg: 24 },
      // Magma bumpers on outer ring corners
      { id: "mb1", type: "bumper", x: -48, z: -26, r: 2.6, knock: 24, dmg: 8 },
      { id: "mb2", type: "bumper", x: 48, z: 26, r: 2.6, knock: 24, dmg: 8 },
    ],
    boostPads: [
      { x: -14, z: -36, angle: 0, r: 3.0 },
      { x: 14, z: 36, angle: Math.PI, r: 3.0 },
      { x: -48, z: -12, angle: Math.PI / 2, r: 3.0 },
      { x: 48, z: 12, angle: -Math.PI / 2, r: 3.0 },
    ],
    jumpPads: [
      { x: -48, z: 18, r: 2.8 },
      { x: 48, z: -18, r: 2.8 },
    ],
    itemBoxes: [
      { x: 0, z: -20.5, y: 1.7 },
      { x: 0, z: 20.5, y: 1.7 },
      { x: -27, z: 0, y: 1.7 },
      { x: 27, z: 0, y: 1.7 },
      { x: -10, z: 0, y: 3.4 },
      { x: 10, z: 0, y: 3.4 },
      { x: 0, z: -10, y: 3.4 },
      { x: 0, z: 10, y: 3.4 },
      { x: -38, z: -36, y: 0 },
      { x: 38, z: -36, y: 0 },
      { x: -38, z: 36, y: 0 },
      { x: 38, z: 36, y: 0 },
    ],
    spawns: [
      { x: -44, z: -36, angle: 0 },
      { x: 44, z: -36, angle: Math.PI },
      { x: -44, z: 36, angle: 0 },
      { x: 44, z: 36, angle: Math.PI },
      { x: -12, z: -36, angle: 0 },
      { x: 12, z: 36, angle: Math.PI },
      { x: -48, z: -12, angle: Math.PI / 2 },
      { x: 48, z: 12, angle: -Math.PI / 2 },
      { x: -48, z: 12, angle: -Math.PI / 2 },
      { x: 48, z: -12, angle: Math.PI / 2 },
    ],
  },

  wheel: {
    id: "wheel",
    name: "Spinning Wheel",
    halfW: 50,
    halfH: 50,
    theme: {
      skyTop: "#1e1b4b",
      skyBottom: "#7e22ce",
      fog: "#3f2469",
      ground: "#1d4ed8",
      groundAlt: "#2563eb",
      track: "#2b2152",
      trackAlt: "#3b2b6e",
      wall: "#f59e0b",
      wallAlt: "#ec4899",
      pillar: "#facc15",
      pillarTop: "#ff2e93",
      sunColor: "#ffe4b5",
      isCarnival: true,
      bloomStrength: 0.34,
      bloomThreshold: 1.08,
      ambient: 0.28,
      hemi: 0.34,
      sun: 1.02,
      envIntensity: 0.48,
    },
    obstacles: [
      { cx: 0, cz: 0, hw: 3.4, hh: 3.4, h: 4.8, kind: "hub" },
      { cx: -28, cz: -28, hw: 2.6, hh: 2.6, h: 3.8, kind: "hub" },
      { cx: 28, cz: 28, hw: 2.6, hh: 2.6, h: 3.8, kind: "hub" },
      { cx: -28, cz: 28, hw: 2.8, hh: 2.8, h: 3.2, kind: "tower" },
      { cx: 28, cz: -28, hw: 2.8, hh: 2.8, h: 3.2, kind: "tower" },
    ],
    hazards: [
      { id: "tt1", type: "turntable", cx: 0, cz: 0, r: 22, speed: 0.48 },
      { id: "sp0", type: "spinner", cx: 0, cz: 0, inner: 3.8, len: 20.5, arms: 4, width: 1.1, speed: 0.66, knock: 28, dmg: 16 },
      { id: "sp1", type: "spinner", cx: -28, cz: -28, inner: 3.0, len: 12.0, arms: 2, width: 0.95, speed: -1.1, knock: 24, dmg: 14 },
      { id: "sp2", type: "spinner", cx: 28, cz: 28, inner: 3.0, len: 12.0, arms: 2, width: 0.95, speed: -1.1, knock: 24, dmg: 14 },
      { id: "bm1", type: "bumper", x: -16, z: 22, r: 3.1, knock: 34, dmg: 0 },
      { id: "bm2", type: "bumper", x: 16, z: -22, r: 3.1, knock: 34, dmg: 0 },
      { id: "bm3", type: "bumper", x: 24, z: 12, r: 2.9, knock: 32, dmg: 0 },
      { id: "bm4", type: "bumper", x: -24, z: -12, r: 2.9, knock: 32, dmg: 0 },
    ],
    boostPads: [
      { x: 0, z: -34, angle: 0, r: 3.1 },
      { x: 0, z: 34, angle: Math.PI, r: 3.1 },
      { x: -34, z: 0, angle: -Math.PI / 2, r: 3.1 },
      { x: 34, z: 0, angle: Math.PI / 2, r: 3.1 },
    ],
    jumpPads: [
      { x: -14, z: -38, r: 2.8 },
      { x: 14, z: 38, r: 2.8 },
      { x: -38, z: 14, r: 2.8 },
      { x: 38, z: -14, r: 2.8 },
    ],
    itemBoxes: [
      { x: 0, z: -12 },
      { x: 0, z: 12 },
      { x: -12, z: 0 },
      { x: 12, z: 0 },
      { x: -14, z: -14 },
      { x: 14, z: -14 },
      { x: -14, z: 14 },
      { x: 14, z: 14 },
      { x: -41, z: -41 },
      { x: 41, z: -41 },
      { x: -41, z: 41 },
      { x: 41, z: 41 },
    ],
    spawns: [
      { x: -42, z: -12, angle: 0 },
      { x: 42, z: 12, angle: Math.PI },
      { x: -12, z: 42, angle: -Math.PI / 2 },
      { x: 12, z: -42, angle: Math.PI / 2 },
      { x: -42, z: 22, angle: -0.4 },
      { x: 42, z: -22, angle: 2.7 },
      { x: -42, z: -40, angle: 0.7 },
      { x: 42, z: 40, angle: -2.4 },
      { x: -42, z: 40, angle: -0.7 },
      { x: 42, z: -40, angle: 2.4 },
    ],
  },

  ice: {
    id: "ice",
    name: "Frozen Palace",
    halfW: 58,
    halfH: 40,
    theme: {
      skyTop: "#0c4a6e",
      skyBottom: "#bae6fd",
      fog: "#a5d8f3",
      ground: "#e2f1ff",
      groundAlt: "#cce5fa",
      track: "#c7e6fb",
      trackAlt: "#9ccff0",
      wall: "#38bdf8",
      wallAlt: "#f0f9ff",
      pillar: "#0284c7",
      pillarTop: "#e0f2fe",
      sunColor: "#e6f4ff",
      isIce: true,
      bloomStrength: 0.26,
      bloomThreshold: 1.2,
      ambient: 0.28,
      hemi: 0.35,
      sun: 1.08,
      envIntensity: 0.5,
    },
    obstacles: [
      { cx: -18, cz: -14, hw: 2.8, hh: 2.8, h: 5.5, kind: "crystal" },
      { cx: 18, cz: -14, hw: 2.8, hh: 2.8, h: 5.5, kind: "crystal" },
      { cx: -18, cz: 14, hw: 2.8, hh: 2.8, h: 5.5, kind: "crystal" },
      { cx: 18, cz: 14, hw: 2.8, hh: 2.8, h: 5.5, kind: "crystal" },
      { cx: -38, cz: 0, hw: 2.4, hh: 9.0, h: 4.0, kind: "wall" },
      { cx: 38, cz: 0, hw: 2.4, hh: 9.0, h: 4.0, kind: "wall" },
      { cx: 0, cz: -28, hw: 9.0, hh: 2.2, h: 4.2, kind: "wall" },
      { cx: 0, cz: 28, hw: 9.0, hh: 2.2, h: 4.2, kind: "wall" },
    ],
    hazards: [
      { id: "ic0", type: "icePatch", x: 0, z: 0, r: 16.0 },
      { id: "ic1", type: "icePatch", x: -29, z: -22, r: 8.5 },
      { id: "ic2", type: "icePatch", x: 29, z: -22, r: 8.5 },
      { id: "ic3", type: "icePatch", x: -29, z: 22, r: 8.5 },
      { id: "ic4", type: "icePatch", x: 29, z: 22, r: 8.5 },
      { id: "sk1", type: "spikes", x: 0, z: -14, r: 4.2, period: 4.0, warnDur: 0.95, activeDur: 1.45, phase: 0.0, dmg: 22 },
      { id: "sk2", type: "spikes", x: 0, z: 14, r: 4.2, period: 4.0, warnDur: 0.95, activeDur: 1.45, phase: 2.0, dmg: 22 },
      { id: "sk3", type: "spikes", x: -26, z: 0, r: 4.0, period: 4.4, warnDur: 0.95, activeDur: 1.4, phase: 1.0, dmg: 20 },
      { id: "sk4", type: "spikes", x: 26, z: 0, r: 4.0, period: 4.4, warnDur: 0.95, activeDur: 1.4, phase: 3.1, dmg: 20 },
      { id: "cb1", type: "bumper", x: 0, z: 0, r: 2.9, knock: 28, dmg: 8 },
    ],
    boostPads: [
      { x: -12, z: -24, angle: 0, r: 3.0 },
      { x: 12, z: 24, angle: Math.PI, r: 3.0 },
      { x: -46, z: 0, angle: -Math.PI / 2, r: 3.0 },
      { x: 46, z: 0, angle: Math.PI / 2, r: 3.0 },
    ],
    jumpPads: [
      { x: -28, z: -12, r: 2.7 },
      { x: 28, z: -12, r: 2.7 },
      { x: -28, z: 12, r: 2.7 },
      { x: 28, z: 12, r: 2.7 },
    ],
    itemBoxes: [
      { x: -10, z: -6 },
      { x: 10, z: -6 },
      { x: -10, z: 6 },
      { x: 10, z: 6 },
      { x: -48, z: -26 },
      { x: 48, z: -26 },
      { x: -48, z: 26 },
      { x: 48, z: 26 },
      { x: -18, z: -31 },
      { x: 18, z: -31 },
      { x: -18, z: 31 },
      { x: 18, z: 31 },
    ],
    spawns: [
      { x: -49, z: -31, angle: 0.6 },
      { x: 49, z: -31, angle: 2.5 },
      { x: -49, z: 31, angle: -0.6 },
      { x: 49, z: 31, angle: -2.5 },
      { x: -49, z: -12, angle: 0 },
      { x: 49, z: -12, angle: Math.PI },
      { x: -49, z: 12, angle: 0 },
      { x: 49, z: 12, angle: Math.PI },
      { x: 0, z: -35, angle: Math.PI / 2 },
      { x: 0, z: 35, angle: -Math.PI / 2 },
    ],
  },
};

export const ARENA_LIST = Object.values(ARENAS);
export function getArena(id) {
  return ARENAS[id] || ARENAS.park;
}

// Deterministic cyclic trap phase helper (shared between simulation & renderer!)
export function getCyclicHazardState(hz, elapsed) {
  const period = hz.period || 4.5;
  const phase = ((elapsed + (hz.phase || 0)) % period + period) % period;
  const activeStart = period - (hz.activeDur || 1.4);
  const warnStart = activeStart - (hz.warnDur || 1.0);
  if (phase >= activeStart) {
    return { state: "active", t: (phase - activeStart) / (hz.activeDur || 1.4) };
  }
  if (phase >= warnStart) {
    return { state: "warn", t: (phase - warnStart) / (hz.warnDur || 1.0) };
  }
  return { state: "idle", t: 0 };
}

// Multi-level ground surface elevation query (shared by server, P2P host, and bot AI).
// Returns { y, overLava } — null y means open lava pit drop!
export function getGroundInfo(arena, x, z, curY = 0) {
  let bestY = null;
  let foundDeck = false;

  if (arena.ramps) {
    for (const r of arena.ramps) {
      if (Math.abs(x - r.cx) <= r.hw && Math.abs(z - r.cz) <= r.hh) {
        let t = 0;
        if (r.dir === "+z") t = (z - (r.cz - r.hh)) / (r.hh * 2);
        else if (r.dir === "-z") t = ((r.cz + r.hh) - z) / (r.hh * 2);
        else if (r.dir === "+x") t = (x - (r.cx - r.hw)) / (r.hw * 2);
        else if (r.dir === "-x") t = ((r.cx + r.hw) - x) / (r.hw * 2);
        const ry = r.yLow + Math.max(0, Math.min(1, t)) * (r.yHigh - r.yLow);
        if (bestY === null || ry > bestY) {
          bestY = ry;
          foundDeck = true;
        }
      }
    }
  }

  if (arena.platforms) {
    for (const pl of arena.platforms) {
      if (Math.abs(x - pl.cx) <= pl.hw && Math.abs(z - pl.cz) <= pl.hh) {
        // Only land on elevated platform if driving from ramp or airborne above it
        if (pl.y <= curY + 1.45 || !foundDeck) {
          if (bestY === null || (pl.y > bestY && pl.y <= curY + 1.45)) {
            bestY = pl.y;
            foundDeck = true;
          }
        }
      }
    }
  }

  if (arena.hasLavaPit) {
    return foundDeck ? { y: bestY, overLava: false } : { y: -1.8, overLava: true };
  }
  return { y: bestY !== null ? bestY : 0, overLava: false };
}
