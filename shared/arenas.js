// Four large Smash Karts-inspired 3D battle arenas with sweeping high/low ridges,
// multi-level decks, drive-up ramps, grate bridges, and interactive traps.
// Coordinates live on XZ plane centered at (0, 0).

export const ARENAS = {
  park: {
    id: "park",
    name: "Sunny Park",
    halfW: 78,
    halfH: 60,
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
    // Multi-level sweeping purple/pink high & low ridge stunt decks!
    platforms: [
      // West HIGH ridge overlook (y = 4.6)
      { cx: -46, cz: -4, hw: 10.5, hh: 15, y: 4.6, color: "#9333ea", topColor: "#f472b6" },
      // East MID/LOW sweeping ridge deck (y = 3.0)
      { cx: 46, cz: 4, hw: 10.5, hh: 15, y: 3.0, color: "#7e22ce", topColor: "#e879f9" },
      // North low sweeping viewing ridge (y = 2.4)
      { cx: 0, cz: -44, hw: 16, hh: 6.5, y: 2.4, color: "#c026d3", topColor: "#f472b6" },
    ],
    ramps: [
      // West high ridge sweeping ramps (from north & south low floor up to y = 4.6!)
      { cx: -46, cz: -27, hw: 10.5, hh: 8.0, dir: "+z", yLow: 0, yHigh: 4.6, color: "#9333ea", topColor: "#f472b6" },
      { cx: -46, cz: 19, hw: 10.5, hh: 8.0, dir: "-z", yLow: 0, yHigh: 4.6, color: "#9333ea", topColor: "#f472b6" },
      // East mid ridge sweeping ramps (up to y = 3.0!)
      { cx: 46, cz: -19, hw: 10.5, hh: 8.0, dir: "+z", yLow: 0, yHigh: 3.0, color: "#7e22ce", topColor: "#e879f9" },
      { cx: 46, cz: 27, hw: 10.5, hh: 8.0, dir: "-z", yLow: 0, yHigh: 3.0, color: "#7e22ce", topColor: "#e879f9" },
      // North low ridge sweep ramps (west & east!)
      { cx: -22.5, cz: -44, hw: 6.5, hh: 6.5, dir: "+x", yLow: 0, yHigh: 2.4, color: "#c026d3", topColor: "#f472b6" },
      { cx: 22.5, cz: -44, hw: 6.5, hh: 6.5, dir: "-x", yLow: 0, yHigh: 2.4, color: "#c026d3", topColor: "#f472b6" },
    ],
    obstacles: [
      { cx: 0, cz: -17, hw: 13.0, hh: 2.0, h: 2.5, kind: "orangeWall" },
      { cx: 0, cz: 17, hw: 13.0, hh: 2.0, h: 2.5, kind: "orangeWall" },
    ],
    tireStacks: [
      ...Array.from({ length: 8 }, (_, i) => {
        const a = Math.PI * 0.5 + (i / 7) * Math.PI;
        return { x: -14 + Math.cos(a) * 8.0, z: -17 + Math.sin(a) * 7.2, r: 1.75, h: 2.25 };
      }),
      ...Array.from({ length: 8 }, (_, i) => {
        const a = -Math.PI * 0.5 + (i / 7) * Math.PI;
        return { x: 14 + Math.cos(a) * 8.0, z: 17 + Math.sin(a) * 7.2, r: 1.75, h: 2.25 };
      }),
    ],
    hazards: [
      { id: "pb1", type: "bumper", x: 0, z: 0, r: 3.1, knock: 24, dmg: 0 },
    ],
    boostPads: [
      { x: 0, z: -31, angle: 0, r: 3.4 },
      { x: 0, z: 31, angle: Math.PI, r: 3.4 },
      { x: -24, z: 0, angle: Math.PI / 2, r: 3.2 },
      { x: 24, z: 0, angle: -Math.PI / 2, r: 3.2 },
      { x: 0, z: 48, angle: 0, r: 3.2 },
    ],
    jumpPads: [
      { x: -46, z: -4, r: 2.8, onY: 4.6 },
      { x: 46, z: 4, r: 2.8, onY: 3.0 },
      { x: -28, z: 42, r: 2.8, onY: 0 },
      { x: 28, z: 42, r: 2.8, onY: 0 },
    ],
    itemBoxes: [
      { x: 0, z: -44, y: 2.4 },
      { x: 0, z: -26, y: 0 },
      { x: 0, z: 26, y: 0 },
      { x: -46, z: -10, y: 4.6 },
      { x: -46, z: 3, y: 4.6 },
      { x: 46, z: -3, y: 3.0 },
      { x: 46, z: 11, y: 3.0 },
      { x: -24, z: -34, y: 0 },
      { x: 24, z: -34, y: 0 },
      { x: -24, z: 34, y: 0 },
      { x: 24, z: 34, y: 0 },
      { x: -66, z: 0, y: 0 },
      { x: 66, z: 0, y: 0 },
      { x: 0, z: 44, y: 0 },
    ],
    spawns: [
      { x: -66, z: -44, angle: 0.45 },
      { x: 66, z: -44, angle: 2.7 },
      { x: -66, z: 44, angle: -0.45 },
      { x: 66, z: 44, angle: -2.7 },
      { x: -16, z: -53, angle: 0 },
      { x: 16, z: 53, angle: Math.PI },
      { x: -34, z: 51, angle: 0 },
      { x: 34, z: 51, angle: Math.PI },
      { x: -68, z: -14, angle: 0 },
      { x: 68, z: 14, angle: Math.PI },
    ],
  },

  lava: {
    id: "lava",
    name: "Lava Mountains",
    halfW: 82,
    halfH: 64,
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
    // Multi-level volcanic caldera: LOW outer ridge ring (0) -> MID ridges (2.2) -> HIGH central hex fortress (4.6)!
    platforms: [
      // Central HIGH ridge hexagonal fortress
      { cx: 0, cz: 0, hw: 24, hh: 19, y: 4.6, kind: "hexCenter" },
      // Two MID-ridge side ledges overlooking the lava ocean!
      { cx: -66, cz: 0, hw: 16.0, hh: 14.0, y: 2.2, kind: "hexDeck" },
      { cx: 66, cz: 0, hw: 16.0, hh: 14.0, y: 2.2, kind: "hexDeck" },
      // LOW outer ridge road ring suspended flush over glowing lava!
      { cx: 0, cz: -51, hw: 82, hh: 13.5, y: 0, kind: "hexDeck" },
      { cx: 0, cz: 51, hw: 82, hh: 13.5, y: 0, kind: "hexDeck" },
      { cx: -68, cz: -29.5, hw: 14.0, hh: 7.9, y: 0, kind: "hexDeck" },
      { cx: -68, cz: 29.5, hw: 14.0, hh: 7.9, y: 0, kind: "hexDeck" },
      { cx: 68, cz: -29.5, hw: 14.0, hh: 7.9, y: 0, kind: "hexDeck" },
      { cx: 68, cz: 29.5, hw: 14.0, hh: 7.9, y: 0, kind: "hexDeck" },
    ],
    ramps: [
      // North & South long sweeping grate bridges: LOW outer ring (0) -> HIGH central fortress (4.6)
      { cx: 0, cz: -28.25, hw: 6.5, hh: 9.25, dir: "+z", yLow: 0, yHigh: 4.6, kind: "bridge" },
      { cx: 0, cz: 28.25, hw: 6.5, hh: 9.25, dir: "-z", yLow: 0, yHigh: 4.6, kind: "bridge" },
      // West & East grate bridges: MID side ledges (2.2) -> HIGH central fortress (4.6)
      { cx: -37, cz: 0, hw: 13.0, hh: 6.0, dir: "+x", yLow: 2.2, yHigh: 4.6, kind: "bridge" },
      { cx: 37, cz: 0, hw: 13.0, hh: 6.0, dir: "-x", yLow: 2.2, yHigh: 4.6, kind: "bridge" },
      // Sweeping ramps from LOW corner ring (0) up to MID side ledges (2.2)
      { cx: -66, cz: -17.8, hw: 12.0, hh: 3.8, dir: "+z", yLow: 0, yHigh: 2.2, kind: "bridge" },
      { cx: -66, cz: 17.8, hw: 12.0, hh: 3.8, dir: "-z", yLow: 0, yHigh: 2.2, kind: "bridge" },
      { cx: 66, cz: -17.8, hw: 12.0, hh: 3.8, dir: "+z", yLow: 0, yHigh: 2.2, kind: "bridge" },
      { cx: 66, cz: 17.8, hw: 12.0, hh: 3.8, dir: "-z", yLow: 0, yHigh: 2.2, kind: "bridge" },
    ],
    obstacles: [
      { cx: 0, cz: 0, hw: 4.8, hh: 4.8, h: 4.9, kind: "hexPitRim" },
      { cx: -34, cz: -51, hw: 5.5, hh: 2.4, h: 3.0, kind: "wall" },
      { cx: 34, cz: -51, hw: 5.5, hh: 2.4, h: 3.0, kind: "wall" },
      { cx: -34, cz: 51, hw: 5.5, hh: 2.4, h: 3.0, kind: "wall" },
      { cx: 34, cz: 51, hw: 5.5, hh: 2.4, h: 3.0, kind: "wall" },
    ],
    hazards: [
      // Erupting magma geysers strictly in the 4 wide-open molten lava gaps!
      { id: "gy1", type: "geyser", x: -37, z: -27, r: 5.2, period: 4.4, warnDur: 0.95, activeDur: 1.35, phase: 0.0, dmg: 24, onY: -1.8 },
      { id: "gy2", type: "geyser", x: 37, z: -27, r: 5.2, period: 4.4, warnDur: 0.95, activeDur: 1.35, phase: 2.2, dmg: 24, onY: -1.8 },
      { id: "gy3", type: "geyser", x: -37, z: 27, r: 5.2, period: 4.8, warnDur: 0.95, activeDur: 1.35, phase: 1.1, dmg: 24, onY: -1.8 },
      { id: "gy4", type: "geyser", x: 37, z: 27, r: 5.2, period: 4.8, warnDur: 0.95, activeDur: 1.35, phase: 3.3, dmg: 24, onY: -1.8 },
      // Magma bumpers on outer ring corners
      { id: "mb1", type: "bumper", x: -66, z: -51, r: 2.8, knock: 26, dmg: 8 },
      { id: "mb2", type: "bumper", x: 66, z: 51, r: 2.8, knock: 26, dmg: 8 },
    ],
    boostPads: [
      { x: -18, z: -51, angle: 0, r: 3.3 },
      { x: 18, z: 51, angle: Math.PI, r: 3.3 },
      { x: 18, z: -51, angle: 0, r: 3.3 },
      { x: -18, z: 51, angle: Math.PI, r: 3.3 },
    ],
    jumpPads: [
      { x: -66, z: 0, r: 3.0, onY: 2.2 },
      { x: 66, z: 0, r: 3.0, onY: 2.2 },
    ],
    itemBoxes: [
      { x: 0, z: -28.25, y: 2.3 },
      { x: 0, z: 28.25, y: 2.3 },
      { x: -37, z: 0, y: 3.4 },
      { x: 37, z: 0, y: 3.4 },
      { x: -14, z: 0, y: 4.6 },
      { x: 14, z: 0, y: 4.6 },
      { x: 0, z: -12, y: 4.6 },
      { x: 0, z: 12, y: 4.6 },
      { x: -50, z: -51, y: 0 },
      { x: 50, z: -51, y: 0 },
      { x: -50, z: 51, y: 0 },
      { x: 50, z: 51, y: 0 },
      { x: -68, z: -8, y: 2.2 },
      { x: 68, z: 8, y: 2.2 },
    ],
    spawns: [
      { x: -56, z: -51, angle: 0 },
      { x: 56, z: -51, angle: Math.PI },
      { x: -56, z: 51, angle: 0 },
      { x: 56, z: 51, angle: Math.PI },
      { x: -14, z: -51, angle: 0 },
      { x: 14, z: 51, angle: Math.PI },
      { x: -68, z: -30, angle: Math.PI / 2 },
      { x: 68, z: 30, angle: -Math.PI / 2 },
      { x: -68, z: 30, angle: -Math.PI / 2 },
      { x: 68, z: -30, angle: Math.PI / 2 },
    ],
  },

  wheel: {
    id: "wheel",
    name: "Spinning Wheel",
    halfW: 72,
    halfH: 72,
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
    // Sweeping carnival HIGH ridge balconies overlooking the giant spinning wheel below!
    platforms: [
      { cx: 0, cz: -55, hw: 24, hh: 9.0, y: 3.8, color: "#4c1d95", topColor: "#f59e0b" },
      { cx: 0, cz: 55, hw: 24, hh: 9.0, y: 3.8, color: "#4c1d95", topColor: "#ec4899" },
    ],
    ramps: [
      { cx: -33, cz: -55, hw: 9.0, hh: 9.0, dir: "+x", yLow: 0, yHigh: 3.8, color: "#4c1d95", topColor: "#f59e0b" },
      { cx: 33, cz: -55, hw: 9.0, hh: 9.0, dir: "-x", yLow: 0, yHigh: 3.8, color: "#4c1d95", topColor: "#f59e0b" },
      { cx: -33, cz: 55, hw: 9.0, hh: 9.0, dir: "+x", yLow: 0, yHigh: 3.8, color: "#4c1d95", topColor: "#ec4899" },
      { cx: 33, cz: 55, hw: 9.0, hh: 9.0, dir: "-x", yLow: 0, yHigh: 3.8, color: "#4c1d95", topColor: "#ec4899" },
    ],
    obstacles: [
      { cx: 0, cz: 0, hw: 4.0, hh: 4.0, h: 5.2, kind: "hub" },
      { cx: -40, cz: -30, hw: 3.0, hh: 3.0, h: 4.2, kind: "hub" },
      { cx: 40, cz: 30, hw: 3.0, hh: 3.0, h: 4.2, kind: "hub" },
      { cx: -42, cz: 30, hw: 3.2, hh: 3.2, h: 3.6, kind: "tower" },
      { cx: 42, cz: -30, hw: 3.2, hh: 3.2, h: 3.6, kind: "tower" },
    ],
    hazards: [
      { id: "tt1", type: "turntable", cx: 0, cz: 0, r: 29, speed: 0.45 },
      { id: "sp0", type: "spinner", cx: 0, cz: 0, inner: 4.4, len: 27.5, arms: 4, width: 1.25, speed: 0.62, knock: 28, dmg: 16 },
      { id: "sp1", type: "spinner", cx: -40, cz: -30, inner: 3.4, len: 14.5, arms: 2, width: 1.05, speed: -1.05, knock: 24, dmg: 14 },
      { id: "sp2", type: "spinner", cx: 40, cz: 30, inner: 3.4, len: 14.5, arms: 2, width: 1.05, speed: -1.05, knock: 24, dmg: 14 },
      { id: "bm1", type: "bumper", x: -22, z: 32, r: 3.4, knock: 34, dmg: 0 },
      { id: "bm2", type: "bumper", x: 22, z: -32, r: 3.4, knock: 34, dmg: 0 },
      { id: "bm3", type: "bumper", x: 34, z: 14, r: 3.2, knock: 32, dmg: 0 },
      { id: "bm4", type: "bumper", x: -34, z: -14, r: 3.2, knock: 32, dmg: 0 },
    ],
    boostPads: [
      { x: -56, z: 0, angle: -Math.PI / 2, r: 3.3 },
      { x: 56, z: 0, angle: Math.PI / 2, r: 3.3 },
      { x: 0, z: -38, angle: 0, r: 3.3 },
      { x: 0, z: 38, angle: Math.PI, r: 3.3 },
    ],
    jumpPads: [
      { x: 0, z: -55, r: 3.0, onY: 3.8 },
      { x: 0, z: 55, r: 3.0, onY: 3.8 },
      { x: -58, z: 22, r: 2.9, onY: 0 },
      { x: 58, z: -22, r: 2.9, onY: 0 },
    ],
    itemBoxes: [
      { x: 0, z: -16 },
      { x: 0, z: 16 },
      { x: -16, z: 0 },
      { x: 16, z: 0 },
      { x: -16, z: -55, y: 3.8 },
      { x: 16, z: -55, y: 3.8 },
      { x: -16, z: 55, y: 3.8 },
      { x: 16, z: 55, y: 3.8 },
      { x: -58, z: -55 },
      { x: 58, z: -55 },
      { x: -58, z: 55 },
      { x: 58, z: 55 },
      { x: -58, z: -12 },
      { x: 58, z: 12 },
    ],
    spawns: [
      { x: -60, z: -18, angle: 0 },
      { x: 60, z: 18, angle: Math.PI },
      { x: -60, z: 18, angle: -0.3 },
      { x: 60, z: -18, angle: 2.8 },
      { x: -56, z: -56, angle: 0.7 },
      { x: 56, z: -56, angle: 2.4 },
      { x: -56, z: 56, angle: -0.7 },
      { x: 56, z: 56, angle: -2.4 },
      { x: 0, z: -40, angle: Math.PI / 2 },
      { x: 0, z: 40, angle: -Math.PI / 2 },
    ],
  },

  ice: {
    id: "ice",
    name: "Frozen Palace",
    halfW: 80,
    halfH: 58,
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
    // Twin sweeping frosted HIGH-ridge palace balconies flanking the LOW mirror-ice rink!
    platforms: [
      { cx: -52, cz: 0, hw: 12.0, hh: 18.0, y: 4.2, color: "#0284c7", topColor: "#bae6fd" },
      { cx: 52, cz: 0, hw: 12.0, hh: 18.0, y: 4.2, color: "#0284c7", topColor: "#bae6fd" },
    ],
    ramps: [
      { cx: -52, cz: -27, hw: 12.0, hh: 9.0, dir: "+z", yLow: 0, yHigh: 4.2, color: "#0284c7", topColor: "#e0f2fe" },
      { cx: -52, cz: 27, hw: 12.0, hh: 9.0, dir: "-z", yLow: 0, yHigh: 4.2, color: "#0284c7", topColor: "#e0f2fe" },
      { cx: 52, cz: -27, hw: 12.0, hh: 9.0, dir: "+z", yLow: 0, yHigh: 4.2, color: "#0284c7", topColor: "#e0f2fe" },
      { cx: 52, cz: 27, hw: 12.0, hh: 9.0, dir: "-z", yLow: 0, yHigh: 4.2, color: "#0284c7", topColor: "#e0f2fe" },
    ],
    obstacles: [
      { cx: -24, cz: -19, hw: 3.2, hh: 3.2, h: 6.2, kind: "crystal" },
      { cx: 24, cz: -19, hw: 3.2, hh: 3.2, h: 6.2, kind: "crystal" },
      { cx: -24, cz: 19, hw: 3.2, hh: 3.2, h: 6.2, kind: "crystal" },
      { cx: 24, cz: 19, hw: 3.2, hh: 3.2, h: 6.2, kind: "crystal" },
      { cx: 0, cz: -41, hw: 12.0, hh: 2.5, h: 4.4, kind: "wall" },
      { cx: 0, cz: 41, hw: 12.0, hh: 2.5, h: 4.4, kind: "wall" },
    ],
    hazards: [
      { id: "ic0", type: "icePatch", x: 0, z: 0, r: 22.0 },
      { id: "ic1", type: "icePatch", x: -30, z: -34, r: 9.5 },
      { id: "ic2", type: "icePatch", x: 30, z: -34, r: 9.5 },
      { id: "ic3", type: "icePatch", x: -30, z: 34, r: 9.5 },
      { id: "ic4", type: "icePatch", x: 30, z: 34, r: 9.5 },
      { id: "sk1", type: "spikes", x: 0, z: -20, r: 4.6, period: 4.0, warnDur: 0.95, activeDur: 1.45, phase: 0.0, dmg: 22 },
      { id: "sk2", type: "spikes", x: 0, z: 20, r: 4.6, period: 4.0, warnDur: 0.95, activeDur: 1.45, phase: 2.0, dmg: 22 },
      { id: "sk3", type: "spikes", x: -28, z: 0, r: 4.4, period: 4.4, warnDur: 0.95, activeDur: 1.4, phase: 1.0, dmg: 20 },
      { id: "sk4", type: "spikes", x: 28, z: 0, r: 4.4, period: 4.4, warnDur: 0.95, activeDur: 1.4, phase: 3.1, dmg: 20 },
      { id: "cb1", type: "bumper", x: 0, z: 0, r: 3.2, knock: 28, dmg: 8 },
    ],
    boostPads: [
      { x: -16, z: -32, angle: 0, r: 3.2 },
      { x: 16, z: 32, angle: Math.PI, r: 3.2 },
      { x: -70, z: 0, angle: -Math.PI / 2, r: 3.0 },
      { x: 70, z: 0, angle: Math.PI / 2, r: 3.0 },
    ],
    jumpPads: [
      { x: -52, z: 0, r: 3.0, onY: 4.2 },
      { x: 52, z: 0, r: 3.0, onY: 4.2 },
      { x: -28, z: -48, r: 2.8, onY: 0 },
      { x: 28, z: 48, r: 2.8, onY: 0 },
    ],
    itemBoxes: [
      { x: -12, z: -10 },
      { x: 12, z: -10 },
      { x: -12, z: 10 },
      { x: 12, z: 10 },
      { x: -52, z: -10, y: 4.2 },
      { x: -52, z: 10, y: 4.2 },
      { x: 52, z: -10, y: 4.2 },
      { x: 52, z: 10, y: 4.2 },
      { x: -70, z: -40 },
      { x: 70, z: -40 },
      { x: -70, z: 40 },
      { x: 70, z: 40 },
      { x: 0, z: -49 },
      { x: 0, z: 49 },
    ],
    spawns: [
      { x: -70, z: -46, angle: 0.6 },
      { x: 70, z: -46, angle: 2.5 },
      { x: -70, z: 46, angle: -0.6 },
      { x: 70, z: 46, angle: -2.5 },
      { x: -70, z: -18, angle: 0 },
      { x: 70, z: -18, angle: Math.PI },
      { x: -70, z: 18, angle: 0 },
      { x: 70, z: 18, angle: Math.PI },
      { x: 0, z: -50, angle: Math.PI / 2 },
      { x: 0, z: 50, angle: -Math.PI / 2 },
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
// Returns { y, overLava }.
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
        if (pl.y <= curY + 1.65 || !foundDeck) {
          if (bestY === null || (pl.y > bestY && pl.y <= curY + 1.65)) {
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
