import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { getArena, getCyclicHazardState } from "../shared/arenas.js";

// ─── Procedural PBR Textures (Paint Flakes, Carbon Twill, Tire Rubber) ──

function makePaintFlakeTextures() {
  const size = 128;
  const roughCv = document.createElement("canvas");
  roughCv.width = size;
  roughCv.height = size;
  const rctx = roughCv.getContext("2d");
  const bumpCv = document.createElement("canvas");
  bumpCv.width = size;
  bumpCv.height = size;
  const bctx = bumpCv.getContext("2d");

  rctx.fillStyle = "#363636";
  rctx.fillRect(0, 0, size, size);
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rv = 35 + Math.floor(Math.random() * 55);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(x, y, 2, 2);
    const bv = 100 + Math.floor(Math.random() * 60);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 1.5, 1.5);
  }
  const roughnessMap = new THREE.CanvasTexture(roughCv);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 3);
  const bumpMap = new THREE.CanvasTexture(bumpCv);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);
  return { roughnessMap, bumpMap };
}

function makeCarbonTextures() {
  const size = 64;
  const colCv = document.createElement("canvas");
  colCv.width = size;
  colCv.height = size;
  const cctx = colCv.getContext("2d");
  const bumpCv = document.createElement("canvas");
  bumpCv.width = size;
  bumpCv.height = size;
  const bctx = bumpCv.getContext("2d");

  const cell = 8;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const i = (x / cell + y / cell) & 3;
      const diag = i === 0 || i === 1;
      const g = cctx.createLinearGradient(x, y, x + cell, y + cell);
      if (diag) {
        g.addColorStop(0, "#12151c");
        g.addColorStop(0.5, "#343a47");
        g.addColorStop(1, "#101319");
      } else {
        g.addColorStop(0, "#0b0d12");
        g.addColorStop(0.5, "#232833");
        g.addColorStop(1, "#0d1016");
      }
      cctx.fillStyle = g;
      cctx.fillRect(x, y, cell, cell);

      bctx.fillStyle = diag ? "#c8c8c8" : "#585858";
      bctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  }
  const map = new THREE.CanvasTexture(colCv);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 4);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCv);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 4);
  return { map, bumpMap };
}

function makeRubberTextures() {
  const size = 128;
  const colCv = document.createElement("canvas");
  colCv.width = size;
  colCv.height = size;
  const cctx = colCv.getContext("2d");
  const bumpCv = document.createElement("canvas");
  bumpCv.width = size;
  bumpCv.height = size;
  const bctx = bumpCv.getContext("2d");

  cctx.fillStyle = "#181a1f";
  cctx.fillRect(0, 0, size, size);
  bctx.fillStyle = "#909090";
  bctx.fillRect(0, 0, size, size);

  // Subtle racing chevron treads
  cctx.strokeStyle = "#0e1014";
  cctx.lineWidth = 6;
  bctx.strokeStyle = "#282828";
  bctx.lineWidth = 6;
  for (let y = -16; y < size + 16; y += 22) {
    for (const ctx of [cctx, bctx]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size * 0.5, y + 12);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
  }
  // Micro rubber grain
  for (let i = 0; i < 600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    cctx.fillStyle = i % 2 ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.08)";
    cctx.fillRect(x, y, 2, 2);
  }
  const map = new THREE.CanvasTexture(colCv);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 1);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCv);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 1);
  return { map, bumpMap };
}

function makeHexMagmaTexture(tilesX = 4, tilesY = 4) {
  const size = 256;
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext("2d");
  // Dark slate-teal hexagonal tile surface with glowing orange magma seams!
  ctx.fillStyle = "#f97316";
  ctx.fillRect(0, 0, size, size);
  const r = 42;
  const h = Math.sqrt(3) * r;
  const drawHex = (cx, cy) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      const px = cx + Math.cos(a) * (r - 3.2);
      const py = cy + Math.sin(a) * (r - 3.2);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = "#2d5857";
    ctx.fill();
    ctx.strokeStyle = "#3f7472";
    ctx.lineWidth = 2;
    ctx.stroke();
  };
  for (let row = -1; row < size / (h * 0.5) + 2; row++) {
    for (let col = -1; col < size / (r * 3) + 2; col++) {
      const ox = col * r * 3 + (row % 2 ? r * 1.5 : 0);
      const oy = row * (h * 0.5);
      drawHex(ox, oy);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(tilesX, tilesY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMoltenLavaTexture() {
  const size = 256;
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext("2d");
  const g = ctx.createRadialGradient(size * 0.5, size * 0.5, 18, size * 0.5, size * 0.5, size * 0.72);
  g.addColorStop(0, "#ffe066");
  g.addColorStop(0.45, "#ff7700");
  g.addColorStop(1, "#e63900");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 18; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rad = 14 + Math.random() * 28;
    const bg = ctx.createRadialGradient(x, y, 2, x, y, rad);
    bg.addColorStop(0, "rgba(255, 238, 120, 0.55)");
    bg.addColorStop(1, "rgba(255, 90, 0, 0)");
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGrateBridgeTexture() {
  const size = 128;
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#525864";
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = "#363c46";
  ctx.lineWidth = 4;
  for (let i = -size; i < size * 2; i += 20) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + size, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i + size, 0); ctx.lineTo(i, size); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRaceTrackTexture() {
  const w = 1024;
  const h = 768;
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#9aa2aa";
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "rgba(255,255,255,0.88)";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(62, 58, w - 124, h - 116, 120);
  ctx.stroke();

  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(220, 195, w - 440, h - 390, 95);
  ctx.stroke();

  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#ef4444" : "#ffffff";
    ctx.fillRect(360 + i * 26, 200, 26, 16);
    ctx.fillRect(360 + i * 26, h - 216, 26, 16);
  }

  ctx.strokeStyle = "rgba(255,255,255,0.92)";
  ctx.lineWidth = 5;
  for (let i = 0; i < 4; i++) {
    const gx = 795 + (i % 2) * 58;
    const gy = 250 + i * 74;
    ctx.beginPath();
    ctx.moveTo(gx - 22, gy + 18);
    ctx.lineTo(gx - 22, gy - 18);
    ctx.lineTo(gx + 18, gy - 18);
    ctx.stroke();
  }

  ctx.strokeStyle = "#39c93c";
  ctx.lineWidth = 28;
  ctx.strokeRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCheckerTexture(c1, c2, tiles = 8, isNeon = false) {
  const size = 256;
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext("2d");
  const step = size / 2;
  ctx.fillStyle = c1;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = c2;
  ctx.fillRect(0, 0, step, step);
  ctx.fillRect(step, step, step, step);
  if (isNeon) {
    ctx.strokeStyle = "rgba(0, 240, 255, 0.35)";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, size - 4, size - 4);
    ctx.beginPath();
    ctx.moveTo(step, 0); ctx.lineTo(step, size);
    ctx.moveTo(0, step); ctx.lineTo(size, step);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(tiles, tiles);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeQuestionTexture() {
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 128, 128);
  grad.addColorStop(0, "#ffe066");
  grad.addColorStop(0.5, "#ff3b9a");
  grad.addColorStop(1, "#00e5ff");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, 116, 116);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 84px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 10;
  ctx.fillText("?", 64, 70);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBoostTexture() {
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#080f1d";
  ctx.fillRect(0, 0, 128, 128);
  const colors = ["#00f5ff", "#39ff88", "#ffe600"];
  for (let i = 0; i < 3; i++) {
    const x = 16 + i * 34;
    ctx.strokeStyle = colors[i];
    ctx.lineWidth = 14;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, 22);
    ctx.lineTo(x + 28, 64);
    ctx.lineTo(x, 106);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeNameSprite(name, hp = 100, isLeader = false, isMe = false) {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 72;
  const ctx = cv.getContext("2d");
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(5.2, 1.46, 1);
  sprite.renderOrder = 10;

  const draw = (n, h, lead) => {
    ctx.clearRect(0, 0, 256, 72);
    if (!isMe) {
      ctx.font = "800 26px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const label = lead ? `👑 ${n}` : n;
      const w = Math.min(244, Math.max(84, ctx.measureText(label).width + 26));
      ctx.fillStyle = "rgba(8, 12, 24, 0.78)";
      ctx.beginPath();
      ctx.roundRect(128 - w / 2, 6, w, 36, 10);
      ctx.fill();
      ctx.fillStyle = lead ? "#fde047" : "#ffffff";
      ctx.fillText(label, 128, 25);

      const pct = Math.max(0, Math.min(1, h / 100));
      ctx.fillStyle = "rgba(0,0,0,0.7)";
      ctx.fillRect(58, 48, 140, 12);
      ctx.fillStyle = pct > 0.55 ? "#22c55e" : pct > 0.25 ? "#facc15" : "#ef4444";
      ctx.fillRect(60, 50, 136 * pct, 8);
    } else if (lead) {
      ctx.font = "800 32px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("👑", 128, 34);
    }
    tex.needsUpdate = true;
  };
  draw(name, hp, isLeader);
  sprite._draw = draw;
  sprite._last = `${name}|${hp}|${isLeader ? 1 : 0}`;
  return sprite;
}

// ─── Sculpted PBR Kart Builder (with optional Blender GLB auto-bind) ──

function makeExtrudedSidepod() {
  const s = new THREE.Shape();
  s.moveTo(-1.15, 0);
  s.lineTo(1.12, 0);
  s.quadraticCurveTo(1.38, 0.08, 1.32, 0.36);
  s.lineTo(0.85, 0.54);
  s.lineTo(-1.05, 0.54);
  s.quadraticCurveTo(-1.3, 0.48, -1.25, 0.14);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function makeExtrudedNose() {
  const s = new THREE.Shape();
  s.moveTo(-0.55, 0);
  s.lineTo(0.75, 0);
  s.quadraticCurveTo(0.95, 0.1, 0.8, 0.26);
  s.lineTo(-0.5, 0.46);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.92,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function buildHatMesh(hatId, paintMat, carbonMat, chromeMat) {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.82, roughness: 0.2 });

  if (hatId === "crown") {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.25, 8), goldMat);
    base.position.y = 0.42;
    g.add(base);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 4), goldMat);
      tip.position.set(Math.cos(a) * 0.32, 0.62, Math.sin(a) * 0.32);
      g.add(tip);
    }
  } else if (hatId === "mohawk") {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xff2e93,
      emissive: 0xff2e93,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    for (let i = -2; i <= 2; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.38 - Math.abs(i) * 0.05, 0.12), mat);
      fin.position.set(i * 0.18, 0.48, 0);
      g.add(fin);
    }
  } else if (hatId === "cap") {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), paintMat);
    dome.position.y = 0.16;
    g.add(dome);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.56), carbonMat);
    brim.position.set(0.32, 0.18, 0);
    g.add(brim);
  } else if (hatId === "horns") {
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.52, 8), chromeMat);
      horn.position.set(0, 0.48, s * 0.36);
      horn.rotation.x = s * 0.45;
      g.add(horn);
    }
  } else if (hatId === "antenna") {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.68, 6), carbonMat);
    rod.position.y = 0.58;
    g.add(rod);
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 10, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 2.2, 2.6), toneMapped: false }),
    );
    ball.position.y = 0.94;
    g.add(ball);
  }
  return g;
}

// ─── Instanced High-Visibility Particle System ─────────────────────
class ParticleSystem {
  constructor(scene, maxCount = 380) {
    this.maxCount = maxCount;
    this.items = [];
    this.dummy = new THREE.Object3D();
    this.tmpColor = new THREE.Color();

    // Rounded cartoon puff-cloud / HDR spark pool — 1 draw call total!
    const geo = new THREE.SphereGeometry(0.28, 7, 5);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, maxCount);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  emit({ x, y, z, vx, vy, vz, color, size = 1, life = 0.55, gravity = 24, hdr = 1.6 }) {
    if (this.items.length >= this.maxCount) {
      // Recycle oldest particle so explosions/boosts never drop visually
      this.items.shift();
    }
    this.items.push({ x, y, z, vx, vy, vz, color, size, life, maxLife: life, gravity, hdr });
  }

  burst(x, y, z, color, count = 18, speed = 18, size = 1.1, hdr = 1.8, gravity = 24) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.3 + Math.random() * 0.9);
      this.emit({
        x: x + (Math.random() - 0.5) * 0.5,
        y: y + Math.random() * 0.4,
        z: z + (Math.random() - 0.5) * 0.5,
        vx: Math.cos(a) * spd,
        vy: speed * (0.28 + Math.random() * 0.65),
        vz: Math.sin(a) * spd,
        color,
        size: size * (0.65 + Math.random() * 0.7),
        life: 0.35 + Math.random() * 0.48,
        gravity,
        hdr,
      });
    }
  }

  update(dt, limit) {
    const cap = Math.min(this.maxCount, limit);
    if (this.items.length > cap) this.items.length = cap;

    let alive = 0;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.life -= dt;
      if (p.life <= 0) {
        // O(1) swap-and-pop avoids shifting the whole array every expired particle
        const last = this.items.length - 1;
        this.items[i] = this.items[last];
        this.items.pop();
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.12, p.y + p.vy * dt);
      p.z += p.vz * dt;
      if (p.y <= 0.12 && p.vy < 0) {
        p.vy = -p.vy * 0.35;
        p.vx *= 0.75;
        p.vz *= 0.75;
      }

      const t = p.life / p.maxLife;
      const s = p.size * (0.2 + t * 0.8);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(t * 6, t * 4, 0);
      this.dummy.scale.setScalar(s);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(alive, this.dummy.matrix);

      this.tmpColor.set(p.color).multiplyScalar(p.hdr * (0.3 + t * 0.72));
      this.mesh.setColorAt(alive, this.tmpColor);
      alive++;
    }

    this.mesh.count = alive;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

export class ArenaRenderer {
  constructor(canvas, minimapCanvas) {
    this.canvas = canvas;
    this.minimapCanvas = minimapCanvas;
    this.minimapCtx = minimapCanvas ? minimapCanvas.getContext("2d") : null;
    this.quality = "auto";
    this.arenaId = null;
    this.blenderKartTemplate = null;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / Math.max(1, window.innerHeight), 0.5, 380);
    this.camPos = new THREE.Vector3(0, 26, 38);
    this.camLook = new THREE.Vector3(0, 0, 0);
    this.shake = 0;
    // Adaptive FPS governor for Auto quality mode (prevents sustained lag on any device)
    this._perfFrames = 0;
    this._perfTime = 0;
    this._autoDowngraded = false;
    // Reusable scratch objects (zero per-frame GC allocations)
    this._colFlameCyan = new THREE.Color(0.2, 2.5, 3.2);
    this._colFlamePurple = new THREE.Color(2.4, 0.8, 3.2);
    this._colShieldNorm = new THREE.Color(0.2, 1.6, 2.2);
    this._colShieldSmash = new THREE.Color(2.4, 1.8, 0.2);
    this._colMineWarn = new THREE.Color(3.0, 2.5, 0.2);
    this._colMineIdle = new THREE.Color(2.4, 0.2, 0.35);
    this._tmpDesiredPos = new THREE.Vector3();
    this._tmpDesiredLook = new THREE.Vector3();

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Live PBR IBL Reflections via RoomEnvironment (balanced so highlights stay crisp)
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = 0.42;
      pmrem.dispose();
    } catch {}

    // Selective HDR Bloom composer (HalfFloatType RT — only >threshold HDR blooms)
    this.composer = null;
    this.bloomPass = null;
    this.useBloom = true;
    try {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        // Half-resolution bloom target — identical soft glow at ~4x lower GPU fillrate!
        new THREE.Vector2(Math.max(1, window.innerWidth >> 1), Math.max(1, window.innerHeight >> 1)),
        0.24,  // strength — punchy selective glow without washout
        0.38,  // radius
        1.22,  // threshold — only HDR emissive lights/flames/sparks bloom!
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    } catch (err) {
      console.warn("[renderer] Bloom fallback:", err);
      this.composer = null;
    }

    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());

    // Shared procedural PBR maps & geometries
    this.paintTex = makePaintFlakeTextures();
    this.carbonTex = makeCarbonTextures();
    this.rubberTex = makeRubberTextures();
    this.questionTex = makeQuestionTexture();
    this.boostTex = makeBoostTexture();

    this.sharedGeos = {
      sidepod: makeExtrudedSidepod(),
      nose: makeExtrudedNose(),
      floor: new THREE.BoxGeometry(3.25, 0.24, 1.95),
      splitter: new THREE.BoxGeometry(0.72, 0.1, 2.18),
      diffuser: new THREE.BoxGeometry(0.56, 0.22, 1.88),
      skirt: new THREE.BoxGeometry(2.22, 0.1, 0.18),
      headlight: new THREE.BoxGeometry(0.14, 0.13, 0.32),
      strut: new THREE.BoxGeometry(0.28, 0.76, 0.09),
      endplate: new THREE.BoxGeometry(0.68, 0.42, 0.07),
      exhaust: new THREE.CylinderGeometry(0.13, 0.15, 0.7, 8),
      flame: new THREE.ConeGeometry(0.26, 1.55, 7),
      body: new THREE.BoxGeometry(2.35, 0.42, 1.12),
      bumper: new THREE.CylinderGeometry(0.08, 0.08, 2.16, 8),
      wing: new THREE.BoxGeometry(0.58, 0.09, 2.2),
      tailbar: new THREE.BoxGeometry(0.12, 0.14, 1.52),
      seat: new THREE.BoxGeometry(0.22, 0.82, 0.78),
      steerCol: new THREE.CylinderGeometry(0.045, 0.045, 0.55, 6),
      steerWheel: new THREE.TorusGeometry(0.21, 0.04, 6, 12),
      tireF: new THREE.CylinderGeometry(0.48, 0.48, 0.44, 16),
      tireR: new THREE.CylinderGeometry(0.56, 0.56, 0.56, 16),
      discF: new THREE.CylinderGeometry(0.48 * 0.45, 0.48 * 0.45, 0.44 * 0.4, 10),
      discR: new THREE.CylinderGeometry(0.56 * 0.45, 0.56 * 0.45, 0.56 * 0.4, 10),
      calF: new THREE.BoxGeometry(0.48 * 0.3, 0.48 * 0.35, 0.44 * 0.62),
      calR: new THREE.BoxGeometry(0.56 * 0.3, 0.56 * 0.35, 0.56 * 0.62),
      rimF: new THREE.TorusGeometry(0.48 * 0.58, 0.045, 5, 12),
      rimR: new THREE.TorusGeometry(0.56 * 0.58, 0.045, 5, 12),
      spokeF: new THREE.BoxGeometry(0.48 * 1.08, 0.07, 0.04),
      spokeR: new THREE.BoxGeometry(0.56 * 1.08, 0.07, 0.04),
      torso: new THREE.CylinderGeometry(0.35, 0.45, 0.62, 8),
      helmet: new THREE.SphereGeometry(0.43, 14, 10),
      visor: new THREE.BoxGeometry(0.34, 0.21, 0.6),
      shield: new THREE.SphereGeometry(2.4, 16, 12),
      rocketBody: new THREE.CylinderGeometry(0.28, 0.34, 1.85, 8),
      rocketTip: new THREE.ConeGeometry(0.32, 0.65, 8),
      grenade: new THREE.SphereGeometry(0.56, 10, 10),
      bullet: new THREE.SphereGeometry(0.3, 6, 6),
      mineBody: new THREE.CylinderGeometry(1.05, 1.25, 0.45, 10),
      mineCore: new THREE.SphereGeometry(0.38, 8, 8),
      ring: new THREE.RingGeometry(0.84, 1.08, 28),
    };
    this.sharedMats = {
      carbon: new THREE.MeshPhysicalMaterial({
        color: 0x3b4252,
        map: this.carbonTex.map,
        bumpMap: this.carbonTex.bumpMap,
        bumpScale: 0.045,
        metalness: 0.35,
        roughness: 0.34,
        clearcoat: 0.72,
        clearcoatRoughness: 0.14,
      }),
      rubber: new THREE.MeshStandardMaterial({
        color: 0x1a1d24,
        map: this.rubberTex.map,
        bumpMap: this.rubberTex.bumpMap,
        bumpScale: 0.08,
        metalness: 0.04,
        roughness: 0.9,
      }),
      chrome: new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.94,
        roughness: 0.14,
      }),
      brakeDisc: new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        metalness: 0.85,
        roughness: 0.32,
      }),
      caliper: new THREE.MeshStandardMaterial({
        color: 0xff2244,
        metalness: 0.3,
        roughness: 0.35,
      }),
      visor: new THREE.MeshPhysicalMaterial({
        color: 0x0b1220,
        metalness: 0.92,
        roughness: 0.06,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
      }),
      headlight: new THREE.MeshBasicMaterial({
        color: new THREE.Color(2.2, 2.5, 3.0),
        toneMapped: false,
      }),
    };

    this.arenaGroup = new THREE.Group();
    this.scene.add(this.arenaGroup);
    this.karts = new Map();
    this.boxMeshes = [];
    this.projectileMeshes = new Map();
    this.mineMeshes = new Map();
    this.rings = [];
    this.particleSys = new ParticleSystem(this.scene, 400);
    this.ambientMotes = [];

    // Lights with real PCFSoftShadowMap (balanced contrast so shadows pop!)
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.25);
    this.hemiLight = new THREE.HemisphereLight(0xdceeff, 0x232938, 0.30);
    this.sunLight = new THREE.DirectionalLight(0xfff4df, 1.15);
    this.sunLight.position.set(42, 72, 34);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 15;
    this.sunLight.shadow.camera.far = 240;
    this.sunLight.shadow.camera.left = -94;
    this.sunLight.shadow.camera.right = 94;
    this.sunLight.shadow.camera.top = 78;
    this.sunLight.shadow.camera.bottom = -78;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.ambientLight, this.hemiLight, this.sunLight);

    this.buildArena("park");
    this._tryLoadBlenderKart();

    this._onResize = () => this.resize();
    window.addEventListener("resize", this._onResize);
    window.visualViewport?.addEventListener("resize", this._onResize);
    this.applyQuality("auto");
  }

  _tryLoadBlenderKart() {
    // Automatically binds a Blender-exported public/models/kart.glb if present.
    // Guard against SPA fallbacks (200 OK text/html) and verify GLB magic header "glTF".
    fetch("/models/kart.glb", { method: "HEAD" })
      .then((res) => {
        if (!res.ok) return null;
        const ct = (res.headers.get("content-type") || "").toLowerCase();
        if (ct.includes("text/html") || ct.includes("text/plain")) return null;
        if (ct && !ct.includes("gltf") && !ct.includes("octet-stream")) return null;
        return fetch("/models/kart.glb");
      })
      .then((res) => (res && res.ok ? res.arrayBuffer() : null))
      .then((buf) => {
        if (!buf || buf.byteLength < 12) return;
        const magic = new TextDecoder().decode(new Uint8Array(buf, 0, 4));
        if (magic !== "glTF") return;
        const loader = new GLTFLoader();
        loader.parse(
          buf,
          "/models/",
          (gltf) => {
            this.blenderKartTemplate = gltf.scene;
            for (const [, m] of this.karts) this.scene.remove(m);
            this.karts.clear();
            console.log("[renderer] Loaded Blender kart GLB.");
          },
          () => {},
        );
      })
      .catch(() => {});
  }

  applyQuality(q) {
    this.quality = q || "auto";
    this._perfFrames = 0;
    this._perfTime = 0;
    this._autoDowngraded = false;
    const nativeDpr = Math.max(1, window.devicePixelRatio || 1);
    const isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    let dpr = 1;
    let shadowSize = 1024;
    if (this.quality === "smooth") {
      dpr = 1;
      this.renderer.shadowMap.enabled = false;
      this.useBloom = false;
      this.maxParticles = 90;
    } else if (this.quality === "balanced") {
      dpr = Math.min(nativeDpr, 1.25);
      this.renderer.shadowMap.enabled = true;
      shadowSize = 1024;
      this.useBloom = Boolean(this.composer);
      this.maxParticles = 200;
    } else if (this.quality === "high") {
      dpr = Math.min(nativeDpr, 1.75);
      this.renderer.shadowMap.enabled = true;
      shadowSize = 2048;
      this.useBloom = Boolean(this.composer);
      this.maxParticles = 380;
    } else {
      // Auto: fast smooth defaults (1024 shadow, capped DPR, half-res bloom)
      dpr = Math.min(nativeDpr, isMobile ? 1.0 : 1.25);
      this.renderer.shadowMap.enabled = !isMobile;
      shadowSize = 1024;
      this.useBloom = Boolean(this.composer) && !isMobile;
      this.maxParticles = isMobile ? 150 : 260;
    }
    this.renderer.setPixelRatio(dpr);
    if (this.sunLight.shadow.mapSize.x !== shadowSize) {
      this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    this.resize();
  }

  resize() {
    const w = Math.max(1, window.visualViewport?.width || window.innerWidth);
    const h = Math.max(1, window.visualViewport?.height || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setSize(w, h);
      this.bloomPass?.resolution.set(Math.max(1, w >> 1), Math.max(1, h >> 1));
    }
  }

  buildKart(colorHex, hatId, name, isMe) {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    // Authentic automotive PBR Clearcoat Metallic Paint
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: colorHex,
      metalness: 0.54,
      roughness: 0.28,
      roughnessMap: this.paintTex.roughnessMap,
      bumpMap: this.paintTex.bumpMap,
      bumpScale: 0.015,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
      envMapIntensity: 0.72,
    });
    const tailLightMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.2, 0.14, 0.22),
      toneMapped: false,
    });

    const wheels = [];
    const frontPivots = [];
    const flames = [];

    if (this.blenderKartTemplate) {
      // Use Blender-sculpted GLB with live PBR material replacement
      const model = this.blenderKartTemplate.clone(true);
      model.traverse((child) => {
        if (!child.isMesh) return;
        child.castShadow = true;
        child.receiveShadow = true;
        const mName = (child.material?.name || "").toLowerCase();
        if (mName.includes("paint")) child.material = paintMat;
        else if (mName.includes("carbon")) child.material = this.sharedMats.carbon;
        else if (mName.includes("rubber")) child.material = this.sharedMats.rubber;
        else if (mName.includes("chrome")) child.material = this.sharedMats.chrome;
        else if (mName.includes("glass")) child.material = this.sharedMats.visor;
        else if (mName.includes("headlight")) child.material = this.sharedMats.headlight;
        else if (mName.includes("taillight")) child.material = tailLightMat;
      });
      bodyGroup.add(model);
    } else {
      // High-detail sculpted procedural kart matching our Blender script
      const addShadowMesh = (geo, mat, pos, rot = null) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(pos[0], pos[1], pos[2]);
        if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
        m.castShadow = true;
        m.receiveShadow = true;
        bodyGroup.add(m);
        return m;
      };

      // Carbon floor pan, splitter & rear diffuser (shared geometries!)
      addShadowMesh(this.sharedGeos.floor, this.sharedMats.carbon, [0, 0.42, 0]);
      addShadowMesh(this.sharedGeos.splitter, this.sharedMats.carbon, [1.72, 0.34, 0]);
      addShadowMesh(this.sharedGeos.diffuser, this.sharedMats.carbon, [-1.58, 0.38, 0]);

      // Sculpted extruded aerodynamic sidepods & nose fairing (PBR Paint!)
      for (const s of [-1, 1]) {
        addShadowMesh(this.sharedGeos.sidepod, paintMat, [-0.08, 0.72, s * 0.88]);
        // Carbon side skirts
        addShadowMesh(this.sharedGeos.skirt, this.sharedMats.carbon, [-0.08, 0.36, s * 1.1]);
        // Front twin LED headlights (HDR Bloom!)
        const hl = new THREE.Mesh(this.sharedGeos.headlight, this.sharedMats.headlight);
        hl.position.set(1.86, 0.66, s * 0.36);
        bodyGroup.add(hl);
        // Carbon rear wing struts
        addShadowMesh(this.sharedGeos.strut, this.sharedMats.carbon, [-1.32, 1.18, s * 0.62], [0, 0, -0.22]);
        // Painted wing endplates
        addShadowMesh(this.sharedGeos.endplate, paintMat, [-1.48, 1.58, s * 1.08]);
        // Dual chrome titanium exhausts
        addShadowMesh(this.sharedGeos.exhaust, this.sharedMats.chrome, [-1.62, 0.82, s * 0.46], [0, 0, Math.PI / 2 - 0.12]);
        // HDR boost flame cone
        const flame = new THREE.Mesh(
          this.sharedGeos.flame,
          new THREE.MeshBasicMaterial({
            color: this._colFlameCyan,
            transparent: true,
            opacity: 0.92,
            toneMapped: false,
          }),
        );
        flame.rotation.z = Math.PI / 2;
        flame.position.set(-2.55, 0.88, s * 0.46);
        flame.visible = false;
        bodyGroup.add(flame);
        flames.push(flame);
      }

      // Main center body & curved nose cone
      addShadowMesh(this.sharedGeos.body, paintMat, [0.02, 0.76, 0]);
      addShadowMesh(this.sharedGeos.nose, paintMat, [1.26, 0.72, 0]);
      // Chrome front crash bar
      addShadowMesh(this.sharedGeos.bumper, this.sharedMats.chrome, [2.04, 0.48, 0], [Math.PI / 2, 0, 0]);

      // Carbon fiber rear airfoil wing
      addShadowMesh(this.sharedGeos.wing, this.sharedMats.carbon, [-1.48, 1.62, 0], [0, 0, -0.18]);
      // Full-width HDR rear brake/tail light bar
      const tailBar = new THREE.Mesh(this.sharedGeos.tailbar, tailLightMat);
      tailBar.position.set(-1.62, 0.82, 0);
      bodyGroup.add(tailBar);

      // Bucket seat & carbon steering wheel
      addShadowMesh(this.sharedGeos.seat, this.sharedMats.carbon, [-0.68, 1.12, 0], [0, 0, -0.24]);
      addShadowMesh(this.sharedGeos.steerCol, this.sharedMats.carbon, [0.38, 1.12, 0], [0, 0, 0.82]);
      addShadowMesh(this.sharedGeos.steerWheel, this.sharedMats.rubber, [0.16, 1.32, 0], [0, Math.PI / 2, 0.65]);

      // 4 PBR Rubber treaded wheels with 5-spoke Chrome alloy rims & red brake calipers (shared geometries!)
      const wheelSpecs = [
        [1.12, 0.48, 1.14, 0.44, true],
        [1.12, 0.48, -1.14, 0.44, true],
        [-1.06, 0.56, 1.18, 0.56, false],
        [-1.06, 0.56, -1.18, 0.56, false],
      ];
      for (const [wx, wy, wz, width, isFront] of wheelSpecs) {
        const pivot = new THREE.Group();
        pivot.position.set(wx, wy, wz);
        const spinGroup = new THREE.Group();

        const tire = new THREE.Mesh(isFront ? this.sharedGeos.tireF : this.sharedGeos.tireR, this.sharedMats.rubber);
        tire.rotation.x = Math.PI / 2;
        tire.castShadow = true;
        tire.receiveShadow = true;
        spinGroup.add(tire);

        // Vented brake disc & red caliper inside rim
        const disc = new THREE.Mesh(isFront ? this.sharedGeos.discF : this.sharedGeos.discR, this.sharedMats.brakeDisc);
        disc.rotation.x = Math.PI / 2;
        spinGroup.add(disc);
        const cal = new THREE.Mesh(isFront ? this.sharedGeos.calF : this.sharedGeos.calR, this.sharedMats.caliper);
        const r = isFront ? 0.48 : 0.56;
        cal.position.set(-r * 0.25, r * 0.2, 0);
        pivot.add(cal);

        // 5-spoke alloy rim
        const rimRing = new THREE.Mesh(isFront ? this.sharedGeos.rimF : this.sharedGeos.rimR, this.sharedMats.chrome);
        rimRing.position.z = (wz > 0 ? 1 : -1) * (width * 0.46);
        spinGroup.add(rimRing);
        const spGeo = isFront ? this.sharedGeos.spokeF : this.sharedGeos.spokeR;
        for (let k = 0; k < 5; k++) {
          const sp = new THREE.Mesh(spGeo, this.sharedMats.chrome);
          sp.rotation.z = (k / 5) * Math.PI;
          sp.position.z = (wz > 0 ? 1 : -1) * (width * 0.47);
          spinGroup.add(sp);
        }

        pivot.add(spinGroup);
        bodyGroup.add(pivot);
        wheels.push(spinGroup);
        if (isFront) frontPivots.push(pivot);
      }

      // Driver torso + glossy PBR helmet + tinted glass visor + hat
      const torso = addShadowMesh(this.sharedGeos.torso, paintMat, [-0.24, 1.32, 0]);
      torso.rotation.z = 0.08;
      const head = new THREE.Group();
      head.position.set(-0.22, 1.94, 0);
      const helmet = new THREE.Mesh(this.sharedGeos.helmet, paintMat);
      helmet.castShadow = true;
      head.add(helmet);
      const visor = new THREE.Mesh(this.sharedGeos.visor, this.sharedMats.visor);
      visor.position.set(0.28, 0.03, 0);
      head.add(visor);
      head.add(buildHatMesh(hatId, paintMat, this.sharedMats.carbon, this.sharedMats.chrome));
      bodyGroup.add(head);
    }

    // Shield bubble
    const shield = new THREE.Mesh(
      this.sharedGeos.shield,
      new THREE.MeshBasicMaterial({
        color: this._colShieldNorm,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    shield.position.y = 1.0;
    shield.visible = false;
    root.add(shield);

    const label = makeNameSprite(name, 100, false, isMe);
    label.position.set(0, 3.65, 0);
    root.add(label);

    root.userData = {
      bodyGroup,
      paintMat,
      tailLightMat,
      wheels,
      frontPivots,
      flames,
      shield,
      label,
      colorHex,
      hatId,
      prevSpeed: 0,
      targetX: 0,
      targetY: 0,
      targetZ: 0,
      targetA: 0,
      inited: false,
    };
    return root;
  }

  buildArena(arenaId) {
    if (this.arenaId === arenaId) return;
    this.arenaId = arenaId;
    const arena = getArena(arenaId);
    const th = arena.theme;

    while (this.arenaGroup.children.length) {
      const child = this.arenaGroup.children[0];
      child.traverse?.((obj) => {
        if (obj.isMesh || obj.isInstancedMesh) {
          obj.geometry?.dispose?.();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose?.());
          else if (obj.material) {
            if (obj.material.map && obj.material.map !== this.boostTex && obj.material.map !== this.questionTex) {
              obj.material.map.dispose?.();
            }
            obj.material.dispose?.();
          }
        }
      });
      this.arenaGroup.remove(child);
    }
    this.boxMeshes = [];
    this.hazardVisuals = [];
    this.ambientMotes = [];

    this.scene.background = new THREE.Color(th.fog);
    this.scene.fog = new THREE.Fog(th.fog, 108, 305);
    this.scene.environmentIntensity = th.envIntensity ?? 0.4;
    this.ambientLight.intensity = th.ambient ?? 0.25;
    this.hemiLight.intensity = th.hemi ?? 0.3;
    this.sunLight.intensity = th.sun ?? 1.15;
    this.sunLight.color.set(th.sunColor);

    if (this.bloomPass) {
      this.bloomPass.strength = th.bloomStrength ?? 0.24;
      this.bloomPass.threshold = th.bloomThreshold ?? 1.22;
    }

    // Ground plane (molten lava sea / grass meadow / sky floor / snowfield)
    const groundMat = th.isVolcanic
      ? new THREE.MeshBasicMaterial({
          map: makeMoltenLavaTexture(),
          color: new THREE.Color(1.22, 0.95, 0.78),
          toneMapped: false,
        })
      : new THREE.MeshStandardMaterial({
          map: makeCheckerTexture(th.ground, th.groundAlt, 12, Boolean(th.isCarnival)),
          roughness: th.isIce ? 0.55 : 0.94,
          metalness: th.isIce ? 0.1 : 0.0,
          envMapIntensity: th.isIce ? 0.55 : 0.25,
        });
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(arena.halfW * 2 + 180, arena.halfH * 2 + 180),
      groundMat,
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = th.isVolcanic ? -1.8 : -0.15;
    if (!th.isVolcanic) ground.receiveShadow = true;
    this.arenaGroup.add(ground);

    // Track deck (skip flat deck on Lava Mountains — multi-level floating hex islands!)
    if (!arena.hasLavaPit) {
      const deckTex = th.isRacePark
        ? makeRaceTrackTexture()
        : makeCheckerTexture(th.track, th.trackAlt || "#434b57", 8, Boolean(th.isCarnival));
      const deck = new THREE.Mesh(
        new THREE.PlaneGeometry(arena.halfW * 2, arena.halfH * 2),
        new THREE.MeshStandardMaterial({
          map: deckTex,
          roughness: th.isIce ? 0.38 : th.isRacePark ? 0.82 : 0.88,
          metalness: th.isCarnival ? 0.18 : th.isIce ? 0.12 : 0.04,
          envMapIntensity: th.isIce ? 0.5 : 0.24,
        }),
      );
      deck.rotation.x = -Math.PI / 2;
      deck.receiveShadow = true;
      this.arenaGroup.add(deck);
    }

    // Multi-level elevated decks / floating volcanic hex islands (world-scaled regular hexagons!)
    if (arena.platforms) {
      for (const pl of arena.platforms) {
        if (pl.kind === "hexCenter" || pl.kind === "hexDeck") {
          const deckH = pl.kind === "hexCenter" ? 3.8 : 2.2;
          const platTex = makeHexMagmaTexture(Math.max(1, (pl.hw * 2) / 14), Math.max(1, (pl.hh * 2) / 14));
          const topHexMat = new THREE.MeshStandardMaterial({
            map: platTex,
            roughness: 0.72,
            metalness: 0.1,
          });
          const sideBasaltMat = new THREE.MeshStandardMaterial({
            color: 0x1d3a39,
            roughness: 0.86,
            metalness: 0.08,
          });
          // Crisp hexagons on top only; clean slate basalt walls on sides (no stretching!)
          const platMesh = new THREE.Mesh(
            new THREE.BoxGeometry(pl.hw * 2, deckH, pl.hh * 2),
            [sideBasaltMat, sideBasaltMat, topHexMat, sideBasaltMat, sideBasaltMat, sideBasaltMat],
          );
          platMesh.position.set(pl.cx, pl.y - deckH / 2, pl.cz);
          platMesh.receiveShadow = true;
          platMesh.castShadow = true;
          this.arenaGroup.add(platMesh);
          const rim = new THREE.Mesh(
            new THREE.BoxGeometry(pl.hw * 2 + 0.45, 0.35, pl.hh * 2 + 0.45),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.55, 0.08), toneMapped: false }),
          );
          rim.position.set(pl.cx, pl.y - 0.18, pl.cz);
          this.arenaGroup.add(rim);
        } else {
          const body = new THREE.Mesh(
            new THREE.BoxGeometry(pl.hw * 2, pl.y, pl.hh * 2),
            new THREE.MeshStandardMaterial({ color: pl.color || "#c026d3", roughness: 0.4 }),
          );
          body.position.set(pl.cx, pl.y / 2, pl.cz);
          body.castShadow = body.receiveShadow = true;
          this.arenaGroup.add(body);
          const top = new THREE.Mesh(
            new THREE.BoxGeometry(pl.hw * 2 + 0.18, 0.24, pl.hh * 2 + 0.18),
            new THREE.MeshStandardMaterial({ color: pl.topColor || "#f472b6", roughness: 0.3 }),
          );
          top.position.set(pl.cx, pl.y - 0.1, pl.cz);
          top.receiveShadow = true;
          this.arenaGroup.add(top);
        }
      }
    }

    // Sloped drive-up stunt ramps & red-framed metal-grate lava bridges!
    const grateTex = arena.hasLavaPit ? makeGrateBridgeTexture() : null;
    if (arena.ramps) {
      for (const r of arena.ramps) {
        const isBridge = r.kind === "bridge";
        const spanZ = r.dir === "+z" || r.dir === "-z";
        const run = spanZ ? r.hh * 2 : r.hw * 2;
        const width = spanZ ? r.hw * 2 : r.hh * 2;
        const rise = r.yHigh - r.yLow;
        const hyp = Math.hypot(run, rise);
        const pitch = Math.atan2(rise, run);
        const group = new THREE.Group();
        group.position.set(r.cx, (r.yLow + r.yHigh) / 2, r.cz);

        if (r.dir === "+z") group.rotation.x = -pitch;
        else if (r.dir === "-z") group.rotation.x = pitch;
        else if (r.dir === "+x") group.rotation.z = pitch;
        else if (r.dir === "-x") group.rotation.z = -pitch;

        const deckGeo = spanZ
          ? new THREE.BoxGeometry(width, 0.45, hyp)
          : new THREE.BoxGeometry(hyp, 0.45, width);
        const deckMat = isBridge
          ? new THREE.MeshStandardMaterial({ map: grateTex, roughness: 0.6, metalness: 0.35 })
          : new THREE.MeshStandardMaterial({ color: r.topColor || "#f472b6", roughness: 0.32 });
        const slopeMesh = new THREE.Mesh(deckGeo, deckMat);
        slopeMesh.position.y = -0.22;
        slopeMesh.receiveShadow = slopeMesh.castShadow = true;
        group.add(slopeMesh);

        if (isBridge) {
          const railGeo = spanZ
            ? new THREE.BoxGeometry(0.55, 0.85, hyp)
            : new THREE.BoxGeometry(hyp, 0.85, 0.55);
          const railMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
          for (const s of [-1, 1]) {
            const rail = new THREE.Mesh(railGeo, railMat);
            if (spanZ) rail.position.set(s * (width / 2 - 0.15), 0.12, 0);
            else rail.position.set(0, 0.12, s * (width / 2 - 0.15));
            group.add(rail);
          }
          const pillar = new THREE.Mesh(
            new THREE.BoxGeometry(2.2, 6, 2.2),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.42, 0.05), toneMapped: false }),
          );
          pillar.position.set(0, -3.2, 0);
          group.add(pillar);
        } else {
          const base = new THREE.Mesh(
            spanZ ? new THREE.BoxGeometry(width - 0.1, rise * 0.55, run * 0.9) : new THREE.BoxGeometry(run * 0.9, rise * 0.55, width - 0.1),
            new THREE.MeshStandardMaterial({ color: r.color || "#c026d3", roughness: 0.4 }),
          );
          base.position.y = -rise * 0.45;
          group.add(base);
        }
        this.arenaGroup.add(group);
      }
    }

    // Instanced curved red cylinder tire-stack barriers (Sunny Park!)
    if (arena.tireStacks && arena.tireStacks.length) {
      const tireGeo = new THREE.CylinderGeometry(1.6, 1.68, 2.15, 14);
      const tireMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.42 });
      const inst = new THREE.InstancedMesh(tireGeo, tireMat, arena.tireStacks.length);
      inst.castShadow = inst.receiveShadow = true;
      const d = new THREE.Object3D();
      arena.tireStacks.forEach((t, i) => {
        d.position.set(t.x, t.h / 2, t.z);
        d.scale.set(t.r / 1.6, t.h / 2.15, t.r / 1.6);
        d.updateMatrix();
        inst.setMatrixAt(i, d.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      this.arenaGroup.add(inst);
    }

    // ─── INSTANCED Perimeter Barrier Blocks (2 draw calls instead of 64!) ───
    const segs = [];
    const pushEdge = (x1, z1, x2, z2, count) => {
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        const px = x1 + (x2 - x1) * t;
        const pz = z1 + (z2 - z1) * t;
        const segW = Math.hypot(x2 - x1, z2 - z1) / count;
        const isX = Math.abs(x2 - x1) > Math.abs(z2 - z1);
        segs.push({ px, pz, sx: isX ? segW : 2.2, sz: isX ? 2.2 : segW, odd: i % 2 === 1 });
      }
    };
    pushEdge(-arena.halfW, -arena.halfH - 1, arena.halfW, -arena.halfH - 1, 24);
    pushEdge(-arena.halfW, arena.halfH + 1, arena.halfW, arena.halfH + 1, 24);
    pushEdge(-arena.halfW - 1, -arena.halfH, -arena.halfW - 1, arena.halfH, 20);
    pushEdge(arena.halfW + 1, -arena.halfH, arena.halfW + 1, arena.halfH, 20);

    const wallGeo = new THREE.BoxGeometry(1, th.isVolcanic ? 3.1 : 2.6, 1);
    const matA = new THREE.MeshStandardMaterial({
      color: th.wall,
      roughness: th.isIce ? 0.28 : 0.68,
      metalness: th.isCarnival ? 0.35 : th.isIce ? 0.15 : 0.05,
      envMapIntensity: th.isIce ? 0.65 : 0.3,
    });
    const matB = new THREE.MeshStandardMaterial({
      color: th.isVolcanic ? 0x2e2324 : th.wallAlt,
      roughness: th.isIce ? 0.25 : 0.72,
      metalness: th.isCarnival ? 0.35 : th.isIce ? 0.1 : 0.05,
      envMapIntensity: th.isIce ? 0.65 : 0.25,
    });

    const evenSegs = segs.filter((s) => !s.odd);
    const oddSegs = segs.filter((s) => s.odd);
    const instA = new THREE.InstancedMesh(wallGeo, matA, evenSegs.length);
    const instB = new THREE.InstancedMesh(wallGeo, matB, oddSegs.length);
    instA.castShadow = instB.castShadow = true;
    instA.receiveShadow = instB.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const wallY = th.isVolcanic ? 1.55 : 1.3;
    evenSegs.forEach((s, idx) => {
      dummy.position.set(s.px, wallY, s.pz);
      dummy.scale.set(s.sx, 1, s.sz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      instA.setMatrixAt(idx, dummy.matrix);
    });
    oddSegs.forEach((s, idx) => {
      dummy.position.set(s.px, wallY, s.pz);
      dummy.scale.set(s.sx, 1, s.sz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      instB.setMatrixAt(idx, dummy.matrix);
    });
    instA.instanceMatrix.needsUpdate = true;
    instB.instanceMatrix.needsUpdate = true;
    this.arenaGroup.add(instA, instB);

    // Glowing HDR rim caps on lava & carnival walls
    if (th.isVolcanic || th.isCarnival) {
      const stripGeo = new THREE.BoxGeometry(1, 0.22, 1);
      const stripMatA = new THREE.MeshBasicMaterial({
        color: new THREE.Color(th.isVolcanic ? "#ff6d1f" : "#facc15").multiplyScalar(1.38),
        toneMapped: false,
      });
      const stripMatB = new THREE.MeshBasicMaterial({
        color: new THREE.Color(th.isVolcanic ? "#ff2e00" : "#ff2e93").multiplyScalar(1.35),
        toneMapped: false,
      });
      const stripA = new THREE.InstancedMesh(stripGeo, stripMatA, evenSegs.length);
      const stripB = new THREE.InstancedMesh(stripGeo, stripMatB, oddSegs.length);
      const capY = th.isVolcanic ? 3.2 : 2.7;
      evenSegs.forEach((s, idx) => {
        dummy.position.set(s.px, capY, s.pz);
        dummy.scale.set(s.sx, 1, s.sz);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        stripA.setMatrixAt(idx, dummy.matrix);
      });
      oddSegs.forEach((s, idx) => {
        dummy.position.set(s.px, capY, s.pz);
        dummy.scale.set(s.sx, 1, s.sz);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        stripB.setMatrixAt(idx, dummy.matrix);
      });
      stripA.instanceMatrix.needsUpdate = true;
      stripB.instanceMatrix.needsUpdate = true;
      this.arenaGroup.add(stripA, stripB);
    }

    // Arena obstacles (distinct architectural shapes per location!)
    for (const obs of arena.obstacles) {
      if (obs.kind === "volcano") {
        const cone = new THREE.Mesh(
          new THREE.CylinderGeometry(obs.hw * 0.72, obs.hw * 1.18, obs.h, 8),
          new THREE.MeshStandardMaterial({ color: 0x3b2c2a, roughness: 0.92 }),
        );
        cone.position.set(obs.cx, obs.h / 2, obs.cz);
        cone.castShadow = cone.receiveShadow = true;
        this.arenaGroup.add(cone);
        const magmaCap = new THREE.Mesh(
          new THREE.CylinderGeometry(obs.hw * 0.52, obs.hw * 0.65, 0.45, 8),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.62, 0.08), toneMapped: false }),
        );
        magmaCap.position.set(obs.cx, obs.h + 0.08, obs.cz);
        this.arenaGroup.add(magmaCap);
      } else if (obs.kind === "crystal") {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(obs.hw * 0.78, obs.hw * 0.96, obs.h, 6),
          new THREE.MeshPhysicalMaterial({
            color: 0x7dd3fc,
            roughness: 0.14,
            metalness: 0.1,
            clearcoat: 1.0,
            clearcoatRoughness: 0.08,
            transparent: true,
            opacity: 0.88,
          }),
        );
        pillar.position.set(obs.cx, obs.h / 2, obs.cz);
        pillar.castShadow = pillar.receiveShadow = true;
        this.arenaGroup.add(pillar);
        const spire = new THREE.Mesh(
          new THREE.ConeGeometry(obs.hw * 0.78, 2.2, 6),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 1.35, 1.55), toneMapped: false }),
        );
        spire.position.set(obs.cx, obs.h + 1.1, obs.cz);
        this.arenaGroup.add(spire);
      } else if (obs.kind === "hub") {
        const hub = new THREE.Mesh(
          new THREE.CylinderGeometry(obs.hw * 0.95, obs.hw * 1.05, obs.h, 16),
          new THREE.MeshStandardMaterial({ color: 0x1e1b4b, metalness: 0.55, roughness: 0.35 }),
        );
        hub.position.set(obs.cx, obs.h / 2, obs.cz);
        hub.castShadow = hub.receiveShadow = true;
        this.arenaGroup.add(hub);
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(obs.hw * 0.72, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 1.15, 0.2), toneMapped: false }),
        );
        dome.position.set(obs.cx, obs.h, obs.cz);
        this.arenaGroup.add(dome);
      } else if (obs.kind === "hexPitRim") {
        const pit = new THREE.Mesh(
          new THREE.CylinderGeometry(obs.hw * 0.92, obs.hw * 1.05, obs.h, 8),
          new THREE.MeshStandardMaterial({ color: 0x22403e, roughness: 0.72 }),
        );
        pit.position.set(obs.cx, obs.h / 2 + 2.3, obs.cz);
        pit.castShadow = pit.receiveShadow = true;
        this.arenaGroup.add(pit);
        const magmaWell = new THREE.Mesh(
          new THREE.CylinderGeometry(obs.hw * 0.72, obs.hw * 0.72, 0.35, 8),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.75, 0.08), toneMapped: false }),
        );
        magmaWell.position.set(obs.cx, obs.h + 2.35, obs.cz);
        this.arenaGroup.add(magmaWell);
      } else if (obs.kind === "orangeWall") {
        const ow = new THREE.Mesh(
          new THREE.BoxGeometry(obs.hw * 2, obs.h, obs.hh * 2),
          new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.42 }),
        );
        ow.position.set(obs.cx, obs.h / 2, obs.cz);
        ow.castShadow = ow.receiveShadow = true;
        this.arenaGroup.add(ow);
        const cap = new THREE.Mesh(
          new THREE.BoxGeometry(obs.hw * 2 - 0.15, 0.25, obs.hh * 2 - 0.15),
          new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.35 }),
        );
        cap.position.set(obs.cx, obs.h + 0.08, obs.cz);
        this.arenaGroup.add(cap);
      } else {
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(obs.hw * 2, obs.h, obs.hh * 2),
          new THREE.MeshStandardMaterial({
            color: obs.kind === "tower" ? th.pillar : th.wall,
            roughness: th.isIce ? 0.3 : 0.56,
            metalness: th.isCarnival ? 0.25 : 0.05,
          }),
        );
        m.position.set(obs.cx, obs.h / 2, obs.cz);
        m.castShadow = true;
        m.receiveShadow = true;
        this.arenaGroup.add(m);

        const cap = new THREE.Mesh(
          new THREE.BoxGeometry(obs.hw * 2 + 0.36, 0.42, obs.hh * 2 + 0.36),
          new THREE.MeshStandardMaterial({
            color: th.pillarTop,
            emissive: th.isVolcanic ? th.pillarTop : 0x000000,
            emissiveIntensity: th.isVolcanic ? 0.55 : 0,
            roughness: th.isIce ? 0.2 : 0.38,
          }),
        );
        cap.position.set(obs.cx, obs.h + 0.2, obs.cz);
        cap.castShadow = true;
        cap.receiveShadow = true;
        this.arenaGroup.add(cap);
      }
    }

    // Build interactive 3D traps & animated hazards
    this.buildArenaHazards(arena);

    // HDR Glowing Boost pads
    for (const pad of arena.boostPads) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(5.6, 3.8),
        new THREE.MeshBasicMaterial({
          map: this.boostTex,
          color: th.isVolcanic || th.isCarnival ? new THREE.Color(1.38, 1.38, 1.38) : new THREE.Color(1.15, 1.15, 1.15),
          toneMapped: false,
        }),
      );
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = -pad.angle;
      m.position.set(pad.x, 0.07, pad.z);
      this.arenaGroup.add(m);
    }

    // HDR Glowing Jump pads (placed at exact deck height pad.onY!)
    for (const pad of arena.jumpPads) {
      const py = pad.onY || 0;
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(pad.r, pad.r * 1.15, 0.36, 20),
        new THREE.MeshStandardMaterial({
          color: 0x00d9f5,
          emissive: 0x00c8e6,
          emissiveIntensity: th.isVolcanic || th.isCarnival ? 1.2 : 0.72,
          roughness: 0.25,
        }),
      );
      ring.position.set(pad.x, py + 0.18, pad.z);
      ring.receiveShadow = true;
      this.arenaGroup.add(ring);
    }

    // Glowing Mystery `?` boxes (placed at exact deck/bridge elevation b.y!)
    const boxGeo = new THREE.BoxGeometry(2.15, 2.15, 2.15);
    const boxMat = new THREE.MeshStandardMaterial({
      map: this.questionTex,
      emissive: 0xaa33cc,
      emissiveIntensity: 0.52,
      roughness: 0.22,
      metalness: 0.25,
    });
    for (const b of arena.itemBoxes) {
      const mesh = new THREE.Mesh(boxGeo, boxMat);
      mesh.userData.baseY = (b.y || 0) + 1.85;
      mesh.position.set(b.x, mesh.userData.baseY, b.z);
      mesh.castShadow = true;
      this.arenaGroup.add(mesh);
      this.boxMeshes.push(mesh);
    }

    // ─── INSTANCED Location-Specific Scenery Props ───
    this.buildArenaScenery(arenaId, arena, dummy);

    // Pre-compile WebGL shaders now (in lobby/startup) instead of stuttering on frame 1!
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch {}
  }

  buildArenaHazards(arena) {
    for (const hz of arena.hazards || []) {
      if (hz.type === "lava") {
        // Glowing bubbling lava pit + rocky rim
        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(hz.r, 0.55, 8, 28),
          new THREE.MeshStandardMaterial({ color: 0x2c2020, roughness: 0.92 }),
        );
        rim.rotation.x = Math.PI / 2;
        rim.position.set(hz.x, 0.16, hz.z);
        this.arenaGroup.add(rim);
        const pool = new THREE.Mesh(
          new THREE.CircleGeometry(hz.r, 28),
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(2.0, 0.58, 0.06),
            toneMapped: false,
          }),
        );
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(hz.x, 0.09, hz.z);
        this.arenaGroup.add(pool);
        this.hazardVisuals.push({ hz, mesh: pool });
      } else if (hz.type === "geyser") {
        // Volcanic vent grate + warning ring + erupting HDR fire column seated at exact hz.onY!
        const gyY = hz.onY !== undefined ? hz.onY : 0;
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(hz.r * 0.92, hz.r * 1.12, 0.34, 20),
          new THREE.MeshStandardMaterial({ color: 0x261a19, roughness: 0.88 }),
        );
        base.position.set(hz.x, gyY + 0.17, hz.z);
        this.arenaGroup.add(base);
        const warnRing = new THREE.Mesh(
          new THREE.RingGeometry(hz.r * 0.55, hz.r * 0.96, 24),
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(2.1, 0.72, 0.08),
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.4,
            toneMapped: false,
          }),
        );
        warnRing.rotation.x = -Math.PI / 2;
        warnRing.position.set(hz.x, gyY + 0.36, hz.z);
        this.arenaGroup.add(warnRing);
        const plume = new THREE.Mesh(
          new THREE.CylinderGeometry(hz.r * 0.42, hz.r * 0.82, 13, 14),
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(2.2, 0.62, 0.1),
            transparent: true,
            opacity: 0.86,
            toneMapped: false,
          }),
        );
        plume.position.set(hz.x, gyY + 6.5, hz.z);
        plume.visible = false;
        this.arenaGroup.add(plume);
        this.hazardVisuals.push({ hz, warnRing, plume });
      } else if (hz.type === "icePatch") {
        // Gleaming mirror-ice skating zone
        const sheet = new THREE.Mesh(
          new THREE.CircleGeometry(hz.r, 32),
          new THREE.MeshPhysicalMaterial({
            color: 0xbbeeff,
            metalness: 0.12,
            roughness: 0.05,
            clearcoat: 1.0,
            clearcoatRoughness: 0.03,
            transparent: true,
            opacity: 0.84,
            envMapIntensity: 0.85,
          }),
        );
        sheet.rotation.x = -Math.PI / 2;
        sheet.position.set(hz.x, 0.05, hz.z);
        sheet.receiveShadow = true;
        this.arenaGroup.add(sheet);
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(hz.r - 0.35, hz.r, 32),
          new THREE.MeshBasicMaterial({ color: 0xe0f2fe, side: THREE.DoubleSide }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(hz.x, 0.06, hz.z);
        this.arenaGroup.add(ring);
      } else if (hz.type === "spikes") {
        // Crystal floor grate + 7 pop-up frost spikes!
        const plate = new THREE.Mesh(
          new THREE.CylinderGeometry(hz.r, hz.r, 0.16, 18),
          new THREE.MeshStandardMaterial({ color: 0x0c4a6e, roughness: 0.45, metalness: 0.3 }),
        );
        plate.position.set(hz.x, 0.08, hz.z);
        plate.receiveShadow = true;
        this.arenaGroup.add(plate);
        const warnRing = new THREE.Mesh(
          new THREE.RingGeometry(hz.r * 0.72, hz.r * 0.98, 22),
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(0.3, 1.5, 2.0),
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.35,
            toneMapped: false,
          }),
        );
        warnRing.rotation.x = -Math.PI / 2;
        warnRing.position.set(hz.x, 0.19, hz.z);
        this.arenaGroup.add(warnRing);

        const spikesGroup = new THREE.Group();
        spikesGroup.position.set(hz.x, -1.6, hz.z);
        const spikeMat = new THREE.MeshPhysicalMaterial({
          color: 0x7dd3fc,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.5,
          roughness: 0.12,
          clearcoat: 1.0,
        });
        const centerSpike = new THREE.Mesh(new THREE.ConeGeometry(0.75, 3.0, 6), spikeMat);
        centerSpike.position.y = 1.5;
        centerSpike.castShadow = true;
        spikesGroup.add(centerSpike);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const sp = new THREE.Mesh(new THREE.ConeGeometry(0.58, 2.4, 6), spikeMat);
          sp.position.set(Math.cos(a) * hz.r * 0.56, 1.2, Math.sin(a) * hz.r * 0.56);
          sp.castShadow = true;
          spikesGroup.add(sp);
        }
        this.arenaGroup.add(spikesGroup);
        this.hazardVisuals.push({ hz, warnRing, spikesGroup });
      } else if (hz.type === "turntable") {
        // Painted spinning carnival wheel deck!
        const wheelGroup = new THREE.Group();
        wheelGroup.position.set(hz.cx, 0.04, hz.cz);
        const segments = 12;
        for (let i = 0; i < segments; i++) {
          const segGeo = new THREE.CircleGeometry(hz.r, 4, (i / segments) * Math.PI * 2, (Math.PI * 2) / segments);
          const segMat = new THREE.MeshStandardMaterial({
            color: i % 2 === 0 ? 0xfacc15 : 0xec4899,
            roughness: 0.62,
            metalness: 0.18,
          });
          const slice = new THREE.Mesh(segGeo, segMat);
          slice.rotation.x = -Math.PI / 2;
          slice.receiveShadow = true;
          wheelGroup.add(slice);
        }
        const rim = new THREE.Mesh(
          new THREE.RingGeometry(hz.r - 0.6, hz.r + 0.25, 36),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.3, 0.3), side: THREE.DoubleSide, toneMapped: false }),
        );
        rim.rotation.x = -Math.PI / 2;
        rim.position.y = 0.03;
        wheelGroup.add(rim);
        this.arenaGroup.add(wheelGroup);
        this.hazardVisuals.push({ hz, wheelGroup });
      } else if (hz.type === "spinner") {
        // Sweeping candy-striped hazard spinner bars!
        const spinGroup = new THREE.Group();
        spinGroup.position.set(hz.cx, 0, hz.cz);
        const arms = hz.arms || 2;
        const barLen = (hz.len || 18) - (hz.inner || 3.2);
        const midR = (hz.inner || 3.2) + barLen / 2;
        for (let k = 0; k < arms; k++) {
          const armPivot = new THREE.Group();
          armPivot.rotation.y = -(k / arms) * Math.PI * 2;
          const bar = new THREE.Mesh(
            new THREE.BoxGeometry(barLen, 1.15, (hz.width || 1.0) * 1.65),
            new THREE.MeshStandardMaterial({ color: k % 2 ? 0xff2e93 : 0xfacc15, roughness: 0.3, metalness: 0.35 }),
          );
          bar.position.set(midR, 1.15, 0);
          bar.castShadow = true;
          armPivot.add(bar);
          const tip = new THREE.Mesh(
            new THREE.CylinderGeometry(hz.width * 1.15, hz.width * 1.15, 1.45, 12),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 0.3, 0.7), toneMapped: false }),
          );
          tip.position.set(hz.len, 1.15, 0);
          armPivot.add(tip);
          spinGroup.add(armPivot);
        }
        this.arenaGroup.add(spinGroup);
        this.hazardVisuals.push({ hz, spinGroup });
      } else if (hz.type === "bumper") {
        // Glowing spring pinball bumper / magma rock / ice prism!
        const isLava = this.arenaId === "lava";
        const isIce = this.arenaId === "ice";
        const g = new THREE.Group();
        g.position.set(hz.x, 0, hz.z);
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(hz.r * 0.92, hz.r, 1.8, isIce ? 6 : 18),
          new THREE.MeshStandardMaterial({
            color: isLava ? 0x3b2828 : isIce ? 0x38bdf8 : 0xff2e93,
            roughness: isIce ? 0.16 : 0.42,
            metalness: isLava ? 0.1 : 0.3,
          }),
        );
        base.position.y = 0.9;
        base.castShadow = base.receiveShadow = true;
        g.add(base);
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(hz.r * 0.96, 0.28, 8, isIce ? 6 : 20),
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(isLava ? "#ff6d1f" : isIce ? "#7dd3fc" : "#ffe600").multiplyScalar(1.45),
            toneMapped: false,
          }),
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 1.6;
        g.add(ring);
        this.arenaGroup.add(g);
        this.hazardVisuals.push({ hz, mesh: g });
      }
    }
  }

  buildArenaScenery(arenaId, arena, dummy) {
    const PROP_COUNT = 36;
    const col = new THREE.Color();

    if (arenaId === "park") {
      const trunks = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.6, 0.9, 3.4, 7),
        new THREE.MeshStandardMaterial({ color: 0x7c4a1d, roughness: 0.9 }),
        PROP_COUNT,
      );
      const crowns = new THREE.InstancedMesh(
        new THREE.ConeGeometry(3.4, 6.8, 8),
        new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8 }),
        PROP_COUNT,
      );
      trunks.castShadow = crowns.castShadow = true;
      for (let i = 0; i < PROP_COUNT; i++) {
        const ang = (i / PROP_COUNT) * Math.PI * 2;
        const rx = Math.cos(ang) * (arena.halfW + 16 + (i % 3) * 10);
        const rz = Math.sin(ang) * (arena.halfH + 15 + (i % 2) * 9);
        const sc = 0.85 + (i % 4) * 0.16;
        dummy.position.set(rx, 1.7 * sc, rz);
        dummy.scale.setScalar(sc);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        dummy.position.set(rx, 5.7 * sc, rz);
        dummy.updateMatrix();
        crowns.setMatrixAt(i, dummy.matrix);
        col.setHex(i % 2 ? 0x15803d : 0x22c55e);
        crowns.setColorAt(i, col);
      }
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
      this.arenaGroup.add(trunks, crowns);
    } else if (arenaId === "lava") {
      // Towering truncated volcanic mountains with recessed glowing lava crater rims!
      const peaks = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(2.6, 11.2, 1, 7),
        new THREE.MeshStandardMaterial({ color: 0x2b1c1b, roughness: 0.94 }),
        PROP_COUNT,
      );
      const lavaTips = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(2.1, 2.5, 0.9, 7),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 0.45, 0.05), toneMapped: false }),
        PROP_COUNT,
      );
      peaks.castShadow = true;
      for (let i = 0; i < PROP_COUNT; i++) {
        const ang = (i / PROP_COUNT) * Math.PI * 2;
        const rx = Math.cos(ang) * (arena.halfW + 19 + (i % 3) * 12);
        const rz = Math.sin(ang) * (arena.halfH + 17 + (i % 2) * 11);
        const h = 16 + (i % 5) * 7;
        const sx = 0.85 + (i % 3) * 0.25;
        const sz = 0.85 + (i % 2) * 0.2;
        dummy.position.set(rx, h / 2, rz);
        dummy.scale.set(sx, h, sz);
        dummy.rotation.set(0, i * 0.7, 0);
        dummy.updateMatrix();
        peaks.setMatrixAt(i, dummy.matrix);
        col.setHex(i % 2 ? 0x231716 : 0x3b2420);
        peaks.setColorAt(i, col);

        dummy.position.set(rx, h - 0.1, rz);
        dummy.scale.set(sx, 1, sz);
        dummy.rotation.set(0, i * 0.7, 0);
        dummy.updateMatrix();
        lavaTips.setMatrixAt(i, dummy.matrix);
      }
      peaks.instanceMatrix.needsUpdate = true;
      lavaTips.instanceMatrix.needsUpdate = true;
      if (peaks.instanceColor) peaks.instanceColor.needsUpdate = true;
      this.arenaGroup.add(peaks, lavaTips);
    } else if (arenaId === "wheel") {
      // Carnival light pylons + floating glowing sky orbs!
      const poles = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.65, 1.0, 1, 8),
        new THREE.MeshStandardMaterial({ color: 0x312e81, metalness: 0.55, roughness: 0.35 }),
        PROP_COUNT,
      );
      const bulbs = new THREE.InstancedMesh(
        new THREE.SphereGeometry(2.8, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
        PROP_COUNT,
      );
      for (let i = 0; i < PROP_COUNT; i++) {
        const ang = (i / PROP_COUNT) * Math.PI * 2;
        const rx = Math.cos(ang) * (arena.halfW + 14 + (i % 3) * 9);
        const rz = Math.sin(ang) * (arena.halfH + 14 + (i % 2) * 9);
        const h = 11 + (i % 4) * 5;
        dummy.position.set(rx, h / 2, rz);
        dummy.scale.set(1, h, 1);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        poles.setMatrixAt(i, dummy.matrix);
        dummy.position.set(rx, h + 1.8, rz);
        dummy.scale.setScalar(0.85 + (i % 3) * 0.25);
        dummy.updateMatrix();
        bulbs.setMatrixAt(i, dummy.matrix);
        col.setHex(i % 3 === 0 ? 0xfacc15 : i % 3 === 1 ? 0xff2e93 : 0x38bdf8).multiplyScalar(1.35);
        bulbs.setColorAt(i, col);
      }
      poles.instanceMatrix.needsUpdate = true;
      bulbs.instanceMatrix.needsUpdate = true;
      if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
      this.arenaGroup.add(poles, bulbs);
    } else {
      // Frozen Palace towering translucent crystal spires & castle turrets!
      const spires = new THREE.InstancedMesh(
        new THREE.ConeGeometry(4.2, 1, 6),
        new THREE.MeshPhysicalMaterial({
          color: 0x7dd3fc,
          roughness: 0.14,
          clearcoat: 1.0,
          transparent: true,
          opacity: 0.88,
        }),
        PROP_COUNT,
      );
      const auroraCaps = new THREE.InstancedMesh(
        new THREE.OctahedronGeometry(1.8, 0),
        new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
        PROP_COUNT,
      );
      spires.castShadow = true;
      for (let i = 0; i < PROP_COUNT; i++) {
        const ang = (i / PROP_COUNT) * Math.PI * 2;
        const rx = Math.cos(ang) * (arena.halfW + 14 + (i % 3) * 10);
        const rz = Math.sin(ang) * (arena.halfH + 14 + (i % 2) * 9);
        const h = 14 + (i % 5) * 6;
        dummy.position.set(rx, h / 2, rz);
        dummy.scale.set(0.9 + (i % 2) * 0.35, h, 0.9 + (i % 2) * 0.35);
        dummy.rotation.set(0, i * 0.5, 0);
        dummy.updateMatrix();
        spires.setMatrixAt(i, dummy.matrix);
        col.setHex(i % 2 ? 0xbae6fd : 0x38bdf8);
        spires.setColorAt(i, col);

        dummy.position.set(rx, h + 1.8, rz);
        dummy.scale.setScalar(i % 3 === 0 ? 1.0 : 0.01);
        dummy.updateMatrix();
        auroraCaps.setMatrixAt(i, dummy.matrix);
        col.setHex(i % 2 ? 0x67e8f9 : 0xa78bfa).multiplyScalar(1.3);
        auroraCaps.setColorAt(i, col);
      }
      spires.instanceMatrix.needsUpdate = true;
      auroraCaps.instanceMatrix.needsUpdate = true;
      if (spires.instanceColor) spires.instanceColor.needsUpdate = true;
      if (auroraCaps.instanceColor) auroraCaps.instanceColor.needsUpdate = true;
      this.arenaGroup.add(spires, auroraCaps);
    }
  }

  addShake(amount) {
    this.shake = Math.min(2.4, Math.max(this.shake, amount));
  }

  spawnRing(x, z, radius, color) {
    const ring = new THREE.Mesh(
      this.sharedGeos.ring,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(this.arenaId === "lava" || this.arenaId === "wheel" ? 1.5 : 1.15),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.42, z);
    this.scene.add(ring);
    this.rings.push({ mesh: ring, r: radius, life: 0.45, maxLife: 0.45 });
  }

  handleEvents(events, myId) {
    const me = this.karts.get(myId);
    for (const ev of events) {
      if (ev.type === "explosion") {
        this.particleSys.burst(ev.x, 1.4, ev.z, "#ff6600", 26, 26, 1.5, 2.2, 22);
        this.particleSys.burst(ev.x, 1.8, ev.z, "#fff3a0", 16, 20, 1.25, 2.6, 12);
        this.spawnRing(ev.x, ev.z, ev.r || 9.5, "#ff9f1a");
        if (me) {
          const d = Math.hypot(ev.x - me.position.x, ev.z - me.position.z);
          if (d < 32) this.addShake((1 - d / 32) * 1.55);
        }
      } else if (ev.type === "shockwave") {
        this.spawnRing(ev.x, ev.z, ev.r || 15, "#ff4db8");
        this.spawnRing(ev.x, ev.z, (ev.r || 15) * 0.72, "#00f0ff");
        this.particleSys.burst(ev.x, 1.2, ev.z, "#00f5ff", 24, 24, 1.2, 2.2, 10);
        this.addShake(1.1);
      } else if (ev.type === "spark") {
        this.particleSys.burst(ev.x, 1.1, ev.z, "#ffe066", 10, 14, 0.75, 2.2, 26);
      } else if (ev.type === "pickup") {
        this.spawnRing(ev.x, ev.z, 4.2, "#facc15");
        this.particleSys.burst(ev.x, 1.6, ev.z, "#facc15", 14, 13, 0.65, 1.45, -4);
      } else if (ev.type === "shieldPop") {
        this.spawnRing(ev.x, ev.z, 5.8, "#00f0ff");
        this.particleSys.burst(ev.x, 1.5, ev.z, "#38bdf8", 20, 18, 1.0, 2.3, 14);
      } else if (ev.type === "ko") {
        this.particleSys.burst(ev.x, 2.0, ev.z, "#ff2e63", 32, 28, 1.5, 2.3, 20);
        this.particleSys.burst(ev.x, 2.2, ev.z, "#ffe066", 18, 22, 1.2, 2.5, 16);
        this.spawnRing(ev.x, ev.z, 11, "#ff2e63");
        if (ev.killerId === myId || ev.victimId === myId) this.addShake(1.8);
      } else if (ev.type === "boost") {
        this.particleSys.burst(ev.x, 0.7, ev.z, ev.tier === 2 ? "#c084fc" : "#00f0ff", 12, 12, 0.95, 2.2, 6);
      } else if (ev.type === "jump") {
        this.spawnRing(ev.x, ev.z, 4.5, "#00f0ff");
      }
    }
  }

  render(snapshot, myId, dt, nowSec, orbitDemo = false) {
    if (!snapshot) return;
    if (snapshot.arenaId && snapshot.arenaId !== this.arenaId) {
      this.buildArena(snapshot.arenaId);
    }

    // Rotate & bob `?` boxes
    for (let i = 0; i < this.boxMeshes.length; i++) {
      const m = this.boxMeshes[i];
      const active = snapshot.boxes ? snapshot.boxes[i] === 1 : true;
      m.visible = active;
      if (active) {
        m.rotation.y = nowSec * 1.9 + i;
        m.rotation.x = Math.sin(nowSec * 1.5 + i) * 0.22;
        m.position.y = (m.userData.baseY ?? 1.85) + Math.sin(nowSec * 3.0 + i) * 0.3;
      }
    }

    // Leader crown
    let leaderId = null;
    let bestK = 0;
    for (const p of snapshot.players) {
      if (p.k > bestK) {
        bestK = p.k;
        leaderId = p.id;
      }
    }

    // Ambient living arena motes (subtle drifting sparkles)
    if (Math.random() < 0.35) {
      const ar = getArena(snapshot.arenaId);
      const col = snapshot.arenaId === "lava" ? (Math.random() > 0.35 ? "#ff6d1f" : "#ffe066")
        : snapshot.arenaId === "wheel" ? (Math.random() > 0.5 ? "#facc15" : "#ff2e93")
        : snapshot.arenaId === "ice" ? "#e0f2fe"
        : "#fff9c4";
      this.particleSys.emit({
        x: (Math.random() - 0.5) * ar.halfW * 2,
        y: snapshot.arenaId === "lava" ? 0.8 + Math.random() * 6 : 1.5 + Math.random() * 8,
        z: (Math.random() - 0.5) * ar.halfH * 2,
        vx: (Math.random() - 0.5) * 2.4,
        vy: snapshot.arenaId === "lava" ? 1.8 + Math.random() * 2.2 : 0.4 + Math.random() * 1.2,
        vz: (Math.random() - 0.5) * 2.4,
        color: col,
        size: snapshot.arenaId === "ice" ? 0.42 : 0.38,
        life: 1.8 + Math.random() * 1.4,
        gravity: snapshot.arenaId === "ice" ? 1.2 : -0.4,
        hdr: snapshot.arenaId === "lava" || snapshot.arenaId === "wheel" ? 1.55 : 1.15,
      });
    }

    // Animate deterministic arena traps & hazards synced to match elapsed time
    const simElapsed = snapshot.el !== undefined ? snapshot.el : nowSec;
    for (const v of this.hazardVisuals) {
      const hz = v.hz;
      if (hz.type === "turntable") {
        v.wheelGroup.rotation.y = -simElapsed * hz.speed;
      } else if (hz.type === "spinner") {
        v.spinGroup.rotation.y = -simElapsed * hz.speed;
      } else if (hz.type === "lava") {
        const pulse = 0.9 + Math.sin(nowSec * 3.5 + hz.x) * 0.14;
        v.mesh.material.color.setRGB(2.0 * pulse, 0.56 * pulse, 0.06 * pulse);
        if (Math.random() < 0.08) {
          this.particleSys.emit({
            x: hz.x + (Math.random() - 0.5) * hz.r * 1.3,
            y: 0.3,
            z: hz.z + (Math.random() - 0.5) * hz.r * 1.3,
            vx: (Math.random() - 0.5) * 1.5,
            vy: 3.5 + Math.random() * 3.5,
            vz: (Math.random() - 0.5) * 1.5,
            color: Math.random() > 0.4 ? "#ff6d1f" : "#ffe066",
            size: 0.52,
            life: 0.65,
            gravity: 4,
            hdr: 1.85,
          });
        }
      } else if (hz.type === "geyser") {
        const st = getCyclicHazardState(hz, simElapsed);
        if (st.state === "active") {
          v.plume.visible = true;
          const sc = 0.75 + Math.sin(nowSec * 28) * 0.2;
          v.plume.scale.set(sc, 0.85 + st.t * 0.3, sc);
          v.warnRing.material.opacity = 0.95;
          if (Math.random() < 0.5) {
            this.particleSys.emit({
              x: hz.x + (Math.random() - 0.5) * hz.r * 0.8,
              y: (hz.onY ?? 0) + 1.0 + Math.random() * 6,
              z: hz.z + (Math.random() - 0.5) * hz.r * 0.8,
              vx: (Math.random() - 0.5) * 4,
              vy: 12 + Math.random() * 6,
              vz: (Math.random() - 0.5) * 4,
              color: "#ff9f1a",
              size: 0.85,
              life: 0.45,
              gravity: 10,
              hdr: 2.0,
            });
          }
        } else if (st.state === "warn") {
          v.plume.visible = false;
          v.warnRing.material.opacity = 0.4 + Math.abs(Math.sin(nowSec * 14)) * 0.55;
        } else {
          v.plume.visible = false;
          v.warnRing.material.opacity = 0.18;
        }
      } else if (hz.type === "spikes") {
        const st = getCyclicHazardState(hz, simElapsed);
        if (st.state === "active") {
          const rise = Math.min(1, st.t * 6) * Math.min(1, (1 - st.t) * 6);
          v.spikesGroup.position.y = -2.2 + rise * 2.25;
          v.warnRing.material.opacity = 0.92;
        } else if (st.state === "warn") {
          v.spikesGroup.position.y = -1.9 + Math.sin(nowSec * 22) * 0.12;
          v.warnRing.material.opacity = 0.45 + Math.abs(Math.sin(nowSec * 16)) * 0.5;
        } else {
          v.spikesGroup.position.y = -2.4;
          v.warnRing.material.opacity = 0.16;
        }
      } else if (hz.type === "bumper") {
        v.mesh.scale.setScalar(1 + Math.sin(nowSec * 4 + hz.x) * 0.03);
      }
    }

    // Sync karts
    const aliveIds = new Set();
    for (const p of snapshot.players) {
      aliveIds.add(p.id);
      let kart = this.karts.get(p.id);
      if (!kart || kart.userData.colorHex !== p.color || kart.userData.hatId !== p.hat) {
        if (kart) this.scene.remove(kart);
        kart = this.buildKart(p.color, p.hat, p.name, p.id === myId);
        this.karts.set(p.id, kart);
        this.scene.add(kart);
      }

      const ud = kart.userData;
      kart.visible = p.al === 1;
      if (!ud.inited) {
        kart.position.set(p.x, p.y, p.z);
        kart.rotation.y = -p.a;
        ud.inited = true;
      } else {
        // Exponential frame-rate independent smoothing (silky at 30 / 60 / 120Hz!)
        const lerp = 1 - Math.exp(-15 * dt);
        kart.position.x += (p.x - kart.position.x) * lerp;
        kart.position.y += (p.y - kart.position.y) * lerp;
        kart.position.z += (p.z - kart.position.z) * lerp;
        let da = -p.a - kart.rotation.y;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        kart.rotation.y += da * lerp;
      }

      // Wheels spin & front wheels steer
      for (const w of ud.wheels) w.rotation.z = -p.ws;
      for (const fp of ud.frontPivots) fp.rotation.y = -p.st * 0.42;

      // Dynamic body roll during drift
      ud.bodyGroup.rotation.x += ((p.dr ? p.st * 0.14 : 0) - ud.bodyGroup.rotation.x) * (1 - Math.exp(-10 * dt));

      // Flare HDR brake lights when decelerating
      const braking = p.sp < ud.prevSpeed - 0.15;
      ud.prevSpeed = p.sp;
      ud.tailLightMat.color.setRGB(braking ? 3.8 : 2.1, braking ? 0.18 : 0.1, braking ? 0.25 : 0.15);

      // Exhaust boost flames + vivid particle trail (zero per-frame Color alloc)
      for (const fl of ud.flames) {
        fl.visible = p.ni === 1 && p.al === 1;
        if (fl.visible) {
          fl.scale.set(1, 0.8 + Math.random() * 0.75, 1);
          fl.material.color.copy(p.dr === 2 ? this._colFlamePurple : this._colFlameCyan);
        }
      }
      if (p.al === 1 && p.ni === 1 && Math.random() < 0.7) {
        this.particleSys.emit({
          x: p.x - Math.cos(p.a) * 2.1 + (Math.random() - 0.5) * 0.6,
          y: p.y + 0.8,
          z: p.z - Math.sin(p.a) * 2.1 + (Math.random() - 0.5) * 0.6,
          vx: -Math.cos(p.a) * 6 + (Math.random() - 0.5) * 3,
          vy: 1.5 + Math.random() * 2,
          vz: -Math.sin(p.a) * 6 + (Math.random() - 0.5) * 3,
          color: p.dr === 2 ? "#c084fc" : "#00f5ff",
          size: 0.75,
          life: 0.26,
          gravity: 2,
          hdr: 2.2,
        });
      }

      // High-visibility drift spark fountains!
      if (p.al === 1 && p.dr > 0 && Math.random() < 0.85) {
        const col = p.dr === 2 ? "#d946ef" : p.dr === 1 ? "#ff8c00" : "#38bdf8";
        for (const s of [-1.05, 1.05]) {
          const sx = p.x - Math.cos(p.a) * 1.15 - Math.sin(p.a) * s;
          const sz = p.z - Math.sin(p.a) * 1.15 + Math.cos(p.a) * s;
          this.particleSys.emit({
            x: sx, y: 0.35, z: sz,
            vx: (Math.random() - 0.5) * 8 - Math.cos(p.a) * 7,
            vy: 3.5 + Math.random() * 4.5,
            vz: (Math.random() - 0.5) * 8 - Math.sin(p.a) * 7,
            color: col,
            size: p.dr === 2 ? 0.8 : 0.6,
            life: 0.28,
            gravity: 18,
            hdr: 2.4,
          });
        }
      }

      // Shield bubble (zero per-frame Color alloc)
      ud.shield.visible = p.al === 1 && p.sh === 1;
      if (ud.shield.visible) {
        ud.shield.material.color.copy(p.ss ? this._colShieldSmash : this._colShieldNorm);
        ud.shield.material.opacity = 0.22 + Math.sin(nowSec * 10) * 0.08;
      }

      // Hit flash
      if (p.hf === 1) {
        ud.paintMat.emissive.setHex(0xffffff);
        ud.paintMat.emissiveIntensity = 1.6;
      } else {
        ud.paintMat.emissive.setHex(0x000000);
        ud.paintMat.emissiveIntensity = 0;
      }

      // Name label sprite
      const isLead = p.id === leaderId && bestK > 0;
      const key = `${p.name}|${p.hp}|${isLead ? 1 : 0}`;
      if (ud.label._last !== key) {
        ud.label._last = key;
        ud.label._draw(p.name, p.hp, isLead);
      }
    }

    for (const [id, mesh] of this.karts.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(mesh);
        this.karts.delete(id);
      }
    }

    // Sync projectiles
    const projIds = new Set();
    for (const pr of snapshot.projectiles || []) {
      projIds.add(pr.id);
      let m = this.projectileMeshes.get(pr.id);
      if (!m) {
        if (pr.k === "rocket") {
          m = new THREE.Group();
          const body = new THREE.Mesh(this.sharedGeos.rocketBody, this.sharedMats.chrome);
          body.rotation.z = Math.PI / 2;
          const tip = new THREE.Mesh(
            this.sharedGeos.rocketTip,
            new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.4, 0.4), toneMapped: false }),
          );
          tip.rotation.z = -Math.PI / 2;
          tip.position.x = 1.15;
          m.add(body, tip);
        } else if (pr.k === "grenade") {
          m = new THREE.Mesh(
            this.sharedGeos.grenade,
            new THREE.MeshStandardMaterial({
              color: 0xff7a00,
              emissive: 0xff5500,
              emissiveIntensity: 1.4,
              roughness: 0.3,
              toneMapped: false,
            }),
          );
          m.castShadow = true;
        } else {
          m = new THREE.Mesh(
            this.sharedGeos.bullet,
            new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 2.4, 0.4), toneMapped: false }),
          );
        }
        this.projectileMeshes.set(pr.id, m);
        this.scene.add(m);
      }
      m.position.set(pr.x, pr.y, pr.z);
      m.rotation.y = -pr.a;
      if (pr.k === "rocket") {
        this.particleSys.emit({
          x: pr.x, y: pr.y, z: pr.z,
          vx: (Math.random() - 0.5) * 2.5,
          vy: 1 + Math.random() * 1.5,
          vz: (Math.random() - 0.5) * 2.5,
          color: Math.random() > 0.35 ? "#ff9f1a" : "#e2e8f0",
          size: 0.85,
          life: 0.32,
          gravity: -1.5,
          hdr: 1.9,
        });
      }
    }
    for (const [id, m] of this.projectileMeshes.entries()) {
      if (!projIds.has(id)) {
        this.scene.remove(m);
        this.projectileMeshes.delete(id);
      }
    }

    // Sync mines
    const mineIds = new Set();
    for (const mn of snapshot.mines || []) {
      mineIds.add(mn.id);
      let m = this.mineMeshes.get(mn.id);
      if (!m) {
        m = new THREE.Mesh(this.sharedGeos.mineBody, this.sharedMats.carbon);
        const core = new THREE.Mesh(
          this.sharedGeos.mineCore,
          new THREE.MeshBasicMaterial({ color: this._colMineIdle.clone(), toneMapped: false }),
        );
        core.position.y = 0.35;
        m.add(core);
        m.castShadow = true;
        this.mineMeshes.set(mn.id, m);
        this.scene.add(m);
      }
      m.position.set(mn.x, 0.22, mn.z);
      const blink = mn.armed && Math.sin(nowSec * 12) > 0;
      m.children[0].material.color.copy(blink ? this._colMineWarn : this._colMineIdle);
    }
    for (const [id, m] of this.mineMeshes.entries()) {
      if (!mineIds.has(id)) {
        this.scene.remove(m);
        this.mineMeshes.delete(id);
      }
    }

    // Update GPU-instanced particle pool
    this.particleSys.update(dt, this.maxParticles);

    // Update expanding shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const rg = this.rings[i];
      rg.life -= dt;
      if (rg.life <= 0) {
        this.scene.remove(rg.mesh);
        this.rings.splice(i, 1);
        continue;
      }
      const p = 1 - rg.life / rg.maxLife;
      rg.mesh.scale.setScalar(0.5 + p * rg.r * 0.72);
      rg.mesh.material.opacity = (1 - p) * 0.88;
    }

    // Camera tracking (clamped safely inside arena perimeter walls)
    const myKart = myId ? this.karts.get(myId) : null;
    if (orbitDemo || !myKart) {
      const a = nowSec * 0.18;
      this.camPos.set(Math.cos(a) * 76, 38, Math.sin(a) * 62);
      this.camLook.set(0, 1.5, 0);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
    } else {
      const myState = snapshot.players.find((p) => p.id === myId);
      const ang = myState ? myState.a : 0;
      const boosted = myState?.ni === 1;
      const dist = boosted ? 17.5 : 14.8;
      const height = boosted ? 8.6 : 7.8;
      const curArena = getArena(snapshot.arenaId);
      const camPad = 2.2;
      this._tmpDesiredPos.set(
        Math.max(-curArena.halfW + camPad, Math.min(curArena.halfW - camPad, myKart.position.x - Math.cos(ang) * dist)),
        myKart.position.y + height,
        Math.max(-curArena.halfH + camPad, Math.min(curArena.halfH - camPad, myKart.position.z - Math.sin(ang) * dist)),
      );
      this._tmpDesiredLook.set(
        myKart.position.x + Math.cos(ang) * 7.5,
        myKart.position.y + 1.4,
        myKart.position.z + Math.sin(ang) * 7.5,
      );
      const k = 1 - Math.exp(-8.5 * dt);
      this.camPos.lerp(this._tmpDesiredPos, k);
      this.camLook.lerp(this._tmpDesiredLook, k);

      this.camera.position.copy(this.camPos);
      if (this.shake > 0.01) {
        this.camera.position.x += (Math.random() - 0.5) * this.shake;
        this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.7;
        this.shake = Math.max(0, this.shake - dt * 4.5);
      }
      this.camera.lookAt(this.camLook);

      const targetFov = boosted ? 68 : 60;
      if (Math.abs(this.camera.fov - targetFov) > 0.2) {
        this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-7 * dt));
        this.camera.updateProjectionMatrix();
      }
    }

    // Adaptive FPS governor (Auto mode only): if sustained FPS < ~30, drop bloom & DPR
    if (this.quality === "auto" && !this._autoDowngraded && !orbitDemo) {
      this._perfFrames++;
      this._perfTime += dt;
      if (this._perfFrames >= 45) {
        const avgMs = (this._perfTime / this._perfFrames) * 1000;
        if (avgMs > 34) {
          this._autoDowngraded = true;
          this.useBloom = false;
          this.renderer.setPixelRatio(1);
          this.maxParticles = Math.min(this.maxParticles, 140);
          this.resize();
        }
        this._perfFrames = 0;
        this._perfTime = 0;
      }
    }

    if (this.useBloom && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.drawMinimap(snapshot, myId);
  }

  drawMinimap(snapshot, myId) {
    const ctx = this.minimapCtx;
    const cv = this.minimapCanvas;
    if (!ctx || !cv || !snapshot) return;
    const arena = getArena(snapshot.arenaId);
    const w = cv.width;
    const h = cv.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(9, 13, 24, 0.78)";
    ctx.fillRect(0, 0, w, h);

    const sx = w / (arena.halfW * 2);
    const sz = h / (arena.halfH * 2);
    const mx = (x) => (x + arena.halfW) * sx;
    const mz = (z) => (z + arena.halfH) * sz;

    // Draw multi-level ridge decks & ramps on minimap
    for (const pl of arena.platforms || []) {
      ctx.fillStyle = pl.y >= 3.8 ? "rgba(244, 114, 182, 0.34)" : pl.y > 0 ? "rgba(56, 189, 248, 0.25)" : "rgba(47, 87, 86, 0.45)";
      ctx.fillRect(mx(pl.cx - pl.hw), mz(pl.cz - pl.hh), pl.hw * 2 * sx, pl.hh * 2 * sz);
    }
    for (const r of arena.ramps || []) {
      ctx.fillStyle = r.kind === "bridge" ? "rgba(239, 68, 68, 0.45)" : "rgba(232, 121, 249, 0.35)";
      ctx.fillRect(mx(r.cx - r.hw), mz(r.cz - r.hh), r.hw * 2 * sx, r.hh * 2 * sz);
    }

    ctx.fillStyle = "rgba(255,255,255,0.28)";
    for (const o of arena.obstacles) {
      ctx.fillRect(mx(o.cx - o.hw), mz(o.cz - o.hh), o.hw * 2 * sx, o.hh * 2 * sz);
    }

    // Draw arena traps on minimap
    const simEl = snapshot.el || 0;
    for (const hz of arena.hazards || []) {
      if (hz.type === "lava") {
        ctx.fillStyle = "rgba(255, 90, 20, 0.72)";
        ctx.beginPath();
        ctx.arc(mx(hz.x), mz(hz.z), hz.r * sx, 0, Math.PI * 2);
        ctx.fill();
      } else if (hz.type === "icePatch") {
        ctx.fillStyle = "rgba(125, 211, 252, 0.38)";
        ctx.beginPath();
        ctx.arc(mx(hz.x), mz(hz.z), hz.r * sx, 0, Math.PI * 2);
        ctx.fill();
      } else if (hz.type === "turntable") {
        ctx.strokeStyle = "rgba(250, 204, 21, 0.45)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(mx(hz.cx), mz(hz.cz), hz.r * sx, 0, Math.PI * 2);
        ctx.stroke();
      } else if (hz.type === "spinner") {
        const baseAng = simEl * hz.speed;
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 2;
        for (let k = 0; k < (hz.arms || 2); k++) {
          const a = baseAng + (k / (hz.arms || 2)) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(mx(hz.cx + Math.cos(a) * hz.inner), mz(hz.cz + Math.sin(a) * hz.inner));
          ctx.lineTo(mx(hz.cx + Math.cos(a) * hz.len), mz(hz.cz + Math.sin(a) * hz.len));
          ctx.stroke();
        }
      } else if (hz.type === "geyser" || hz.type === "spikes") {
        ctx.fillStyle = hz.type === "geyser" ? "#ff9f1a" : "#38bdf8";
        ctx.beginPath();
        ctx.arc(mx(hz.x), mz(hz.z), 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = "#facc15";
    arena.itemBoxes.forEach((b, i) => {
      if (snapshot.boxes && snapshot.boxes[i] === 1) {
        ctx.fillRect(mx(b.x) - 1.5, mz(b.z) - 1.5, 3, 3);
      }
    });

    ctx.fillStyle = "#c084fc";
    for (const m of snapshot.mines || []) {
      ctx.beginPath();
      ctx.arc(mx(m.x), mz(m.z), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const p of snapshot.players) {
      if (!p.al) continue;
      const px = mx(p.x);
      const pz = mz(p.z);
      if (p.id === myId) {
        ctx.save();
        ctx.translate(px, pz);
        ctx.rotate(p.a);
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.lineTo(-4, -4);
        ctx.lineTo(-4, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(px, pz, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  dispose() {
    window.removeEventListener("resize", this._onResize);
    window.visualViewport?.removeEventListener("resize", this._onResize);
    this.envRT?.dispose();
    this.renderer.dispose();
  }
}
