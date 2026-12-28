import * as THREE from "three";
import { getArena } from "../shared/arenas.js";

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
    ctx.strokeStyle = "rgba(0, 240, 255, 0.25)";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, size - 4, size - 4);
    ctx.beginPath();
    ctx.moveTo(step, 0); ctx.lineTo(step, size);
    ctx.moveTo(0, step); ctx.lineTo(size, step);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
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
  grad.addColorStop(0, "#ffd166");
  grad.addColorStop(0.5, "#ff4db8");
  grad.addColorStop(1, "#00d4ff");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, 116, 116);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 84px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0,0,0,0.4)";
  ctx.shadowBlur = 8;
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
  ctx.fillStyle = "#0b1220";
  ctx.fillRect(0, 0, 128, 128);
  const colors = ["#00f0ff", "#38e54d", "#facc15"];
  for (let i = 0; i < 3; i++) {
    const x = 18 + i * 34;
    ctx.strokeStyle = colors[i];
    ctx.lineWidth = 14;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, 22);
    ctx.lineTo(x + 26, 64);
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
      ctx.fillStyle = "rgba(8, 12, 24, 0.72)";
      ctx.beginPath();
      ctx.roundRect(128 - w / 2, 6, w, 36, 10);
      ctx.fill();
      ctx.fillStyle = lead ? "#fde047" : "#ffffff";
      ctx.fillText(label, 128, 25);

      const pct = Math.max(0, Math.min(1, h / 100));
      ctx.fillStyle = "rgba(0,0,0,0.65)";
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

function buildHatMesh(hatId, colorHex) {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });
  const accentMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.65, roughness: 0.25 });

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
    const mat = new THREE.MeshStandardMaterial({ color: 0xff2e93, roughness: 0.4 });
    for (let i = -2; i <= 2; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.38 - Math.abs(i) * 0.05, 0.12), mat);
      fin.position.set(i * 0.18, 0.48, 0);
      g.add(fin);
    }
  } else if (hatId === "cap") {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), accentMat);
    dome.position.y = 0.16;
    g.add(dome);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.56), darkMat);
    brim.position.set(0.32, 0.18, 0);
    g.add(brim);
  } else if (hatId === "horns") {
    const hMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4 });
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.52, 6), hMat);
      horn.position.set(0, 0.48, s * 0.36);
      horn.rotation.x = s * 0.45;
      g.add(horn);
    }
  } else if (hatId === "antenna") {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.65, 6), darkMat);
    rod.position.y = 0.58;
    g.add(rod);
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff }),
    );
    ball.position.y = 0.92;
    g.add(ball);
  }
  return g;
}

function buildKartMesh(colorHex, hatId, name, isMe) {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const mainMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.32, metalness: 0.18 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75, roughness: 0.2 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.5, roughness: 0.3 });

  // Chassis base (forward = +X)
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.55, 1.9), darkMat);
  chassis.position.y = 0.55;
  bodyGroup.add(chassis);

  // Colored side pods & hood
  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.45, 2.05), mainMat);
  hood.position.set(0.05, 0.85, 0);
  bodyGroup.add(hood);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.34, 1.45), mainMat);
  nose.position.set(1.45, 0.7, 0);
  bodyGroup.add(nose);

  // Front bumper
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 2.15), chromeMat);
  bumper.position.set(1.75, 0.58, 0);
  bodyGroup.add(bumper);

  // Rear spoiler
  for (const s of [-0.65, 0.65]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.12), darkMat);
    strut.position.set(-1.3, 1.25, s);
    bodyGroup.add(strut);
  }
  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 2.1), mainMat);
  wing.position.set(-1.38, 1.62, 0);
  wing.rotation.z = -0.18;
  bodyGroup.add(wing);

  // Exhaust pipes + flame cones
  const flames = [];
  for (const s of [-0.45, 0.45]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.6, 8), chromeMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(-1.55, 0.86, s);
    bodyGroup.add(pipe);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 1.15, 7),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.9 }),
    );
    flame.rotation.z = Math.PI / 2;
    flame.position.set(-2.3, 0.86, s);
    flame.visible = false;
    bodyGroup.add(flame);
    flames.push(flame);
  }

  // Wheels (4)
  const wheels = [];
  const frontPivots = [];
  const wheelCoords = [
    [1.05, 0.52, 1.12, true],
    [1.05, 0.52, -1.12, true],
    [-1.02, 0.58, 1.16, false],
    [-1.02, 0.58, -1.16, false],
  ];
  for (const [wx, wy, wz, isFront] of wheelCoords) {
    const r = isFront ? 0.5 : 0.58;
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.44, 12), tireMat);
    tire.rotation.x = Math.PI / 2;
    pivot.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.52, r * 0.52, 0.46, 8), rimMat);
    rim.rotation.x = Math.PI / 2;
    pivot.add(rim);
    bodyGroup.add(pivot);
    wheels.push(tire);
    if (isFront) frontPivots.push(pivot);
  }

  // Driver torso + helmet + visor + hat
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, 0.65, 8), mainMat);
  torso.position.set(-0.22, 1.38, 0);
  bodyGroup.add(torso);

  const head = new THREE.Group();
  head.position.set(-0.2, 1.98, 0);
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.44, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 }),
  );
  head.add(helmet);
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.22, 0.62),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.15 }),
  );
  visor.position.set(0.28, 0.03, 0);
  head.add(visor);
  head.add(buildHatMesh(hatId, colorHex));
  bodyGroup.add(head);

  // Shield bubble
  const shield = new THREE.Mesh(
    new THREE.SphereGeometry(2.35, 16, 12),
    new THREE.MeshBasicMaterial({
      color: 0x00d4ff,
      transparent: true,
      opacity: 0.28,
      wireframe: false,
      depthWrite: false,
    }),
  );
  shield.position.y = 1.0;
  shield.visible = false;
  root.add(shield);

  // Shadow blob (cheap & gorgeous on mobile)
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(1.9, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.04;
  root.add(blob);

  const label = makeNameSprite(name, 100, false, isMe);
  label.position.set(0, 3.6, 0);
  root.add(label);

  root.userData = {
    bodyGroup,
    mainMat,
    wheels,
    frontPivots,
    flames,
    shield,
    label,
    blob,
    colorHex,
    hatId,
    targetX: 0,
    targetY: 0,
    targetZ: 0,
    targetA: 0,
    inited: false,
  };
  return root;
}

export class ArenaRenderer {
  constructor(canvas, minimapCanvas) {
    this.canvas = canvas;
    this.minimapCanvas = minimapCanvas;
    this.minimapCtx = minimapCanvas ? minimapCanvas.getContext("2d") : null;
    this.quality = "auto";
    this.arenaId = null;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / Math.max(1, window.innerHeight), 0.5, 280);
    this.camPos = new THREE.Vector3(0, 26, 38);
    this.camLook = new THREE.Vector3(0, 0, 0);
    this.shake = 0;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.applyQuality("auto");

    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
    });

    this.arenaGroup = new THREE.Group();
    this.scene.add(this.arenaGroup);
    this.karts = new Map();
    this.boxMeshes = [];
    this.projectileMeshes = new Map();
    this.mineMeshes = new Map();
    this.particles = [];
    this.rings = [];
    this.questionTex = makeQuestionTexture();
    this.boostTex = makeBoostTexture();

    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.72);
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x334155, 0.45);
    this.sunLight = new THREE.DirectionalLight(0xfff8e7, 0.95);
    this.sunLight.position.set(40, 70, 30);
    this.scene.add(this.ambientLight, this.hemiLight, this.sunLight);

    this.buildArena("park");
    this._onResize = () => this.resize();
    window.addEventListener("resize", this._onResize);
    window.visualViewport?.addEventListener("resize", this._onResize);
    this.resize();
  }

  applyQuality(q) {
    this.quality = q || "auto";
    const nativeDpr = Math.max(1, window.devicePixelRatio || 1);
    const isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    let dpr = 1;
    if (this.quality === "smooth") dpr = 1;
    else if (this.quality === "balanced") dpr = Math.min(nativeDpr, 1.5);
    else if (this.quality === "high") dpr = Math.min(nativeDpr, 2);
    else dpr = Math.min(nativeDpr, isMobile ? 1.35 : 1.75);
    this.renderer.setPixelRatio(dpr);
    this.maxParticles = this.quality === "smooth" ? 60 : this.quality === "high" ? 180 : 120;
    this.resize();
  }

  resize() {
    const w = Math.max(1, window.visualViewport?.width || window.innerWidth);
    const h = Math.max(1, window.visualViewport?.height || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  buildArena(arenaId) {
    if (this.arenaId === arenaId) return;
    this.arenaId = arenaId;
    const arena = getArena(arenaId);
    const th = arena.theme;

    while (this.arenaGroup.children.length) {
      this.arenaGroup.remove(this.arenaGroup.children[0]);
    }
    this.boxMeshes = [];

    this.scene.background = new THREE.Color(th.fog);
    this.scene.fog = new THREE.Fog(th.fog, 75, 195);
    this.ambientLight.intensity = th.ambient;
    this.sunLight.intensity = th.sun;
    this.sunLight.color.set(th.sunColor);

    // Ground plane
    const groundTex = makeCheckerTexture(th.ground, th.groundAlt, 10, Boolean(th.isNight));
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(arena.halfW * 2 + 120, arena.halfH * 2 + 120),
      new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.92 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.05;
    this.arenaGroup.add(ground);

    // Inner track deck
    const deck = new THREE.Mesh(
      new THREE.PlaneGeometry(arena.halfW * 2, arena.halfH * 2),
      new THREE.MeshStandardMaterial({
        map: makeCheckerTexture(th.track, th.isNight ? "#1c1836" : "#4f5864", 8, Boolean(th.isNight)),
        roughness: 0.85,
      }),
    );
    deck.rotation.x = -Math.PI / 2;
    this.arenaGroup.add(deck);

    // Perimeter striped walls
    const wallMatA = new THREE.MeshStandardMaterial({
      color: th.wall,
      emissive: th.isNight ? th.wall : 0x000000,
      emissiveIntensity: th.isNight ? 0.35 : 0,
      roughness: 0.45,
    });
    const wallMatB = new THREE.MeshStandardMaterial({
      color: th.wallAlt,
      emissive: th.isNight ? th.wallAlt : 0x000000,
      emissiveIntensity: th.isNight ? 0.3 : 0,
      roughness: 0.45,
    });

    const addSegWall = (x1, z1, x2, z2, count) => {
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        const px = x1 + (x2 - x1) * t;
        const pz = z1 + (z2 - z1) * t;
        const segW = Math.hypot(x2 - x1, z2 - z1) / count;
        const isX = Math.abs(x2 - x1) > Math.abs(z2 - z1);
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(isX ? segW : 2.0, 2.5, isX ? 2.0 : segW),
          i % 2 === 0 ? wallMatA : wallMatB,
        );
        m.position.set(px, 1.25, pz);
        this.arenaGroup.add(m);
      }
    };
    addSegWall(-arena.halfW, -arena.halfH - 1, arena.halfW, -arena.halfH - 1, 18);
    addSegWall(-arena.halfW, arena.halfH + 1, arena.halfW, arena.halfH + 1, 18);
    addSegWall(-arena.halfW - 1, -arena.halfH, -arena.halfW - 1, arena.halfH, 14);
    addSegWall(arena.halfW + 1, -arena.halfH, arena.halfW + 1, arena.halfH, 14);

    // Arena obstacles
    for (const obs of arena.obstacles) {
      const mat = new THREE.MeshStandardMaterial({
        color: obs.kind === "tower" ? th.pillar : th.wall,
        emissive: th.isNight ? th.pillar : 0x000000,
        emissiveIntensity: th.isNight ? 0.25 : 0,
        roughness: 0.5,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(obs.hw * 2, obs.h, obs.hh * 2), mat);
      mesh.position.set(obs.cx, obs.h / 2, obs.cz);
      this.arenaGroup.add(mesh);

      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(obs.hw * 2 + 0.35, 0.45, obs.hh * 2 + 0.35),
        new THREE.MeshStandardMaterial({
          color: th.pillarTop,
          emissive: th.isNight ? th.pillarTop : 0x000000,
          emissiveIntensity: th.isNight ? 0.55 : 0,
          roughness: 0.35,
        }),
      );
      cap.position.set(obs.cx, obs.h + 0.2, obs.cz);
      this.arenaGroup.add(cap);
    }

    // Boost pads
    for (const pad of arena.boostPads) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(5.6, 3.8),
        new THREE.MeshBasicMaterial({ map: this.boostTex }),
      );
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = -pad.angle;
      m.position.set(pad.x, 0.05, pad.z);
      this.arenaGroup.add(m);
    }

    // Jump pads
    for (const pad of arena.jumpPads) {
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(pad.r, pad.r * 1.12, 0.35, 16),
        new THREE.MeshStandardMaterial({
          color: 0x00f0ff,
          emissive: 0x00b4d8,
          emissiveIntensity: 0.55,
          roughness: 0.3,
        }),
      );
      ring.position.set(pad.x, 0.17, pad.z);
      this.arenaGroup.add(ring);
    }

    // Item mystery boxes
    const boxGeo = new THREE.BoxGeometry(2.15, 2.15, 2.15);
    const boxMat = new THREE.MeshStandardMaterial({
      map: this.questionTex,
      emissive: 0x331144,
      emissiveIntensity: 0.3,
      roughness: 0.25,
    });
    for (const b of arena.itemBoxes) {
      const mesh = new THREE.Mesh(boxGeo, boxMat);
      mesh.position.set(b.x, 1.85, b.z);
      this.arenaGroup.add(mesh);
      this.boxMeshes.push(mesh);
    }

    // Decorative background trees/rocks/towers outside perimeter
    for (let i = 0; i < 20; i++) {
      const ang = (i / 20) * Math.PI * 2;
      const rx = Math.cos(ang) * (arena.halfW + 18 + (i % 3) * 8);
      const rz = Math.sin(ang) * (arena.halfH + 16 + (i % 2) * 8);
      if (arenaId === "park") {
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.6, 0.85, 3.2, 6),
          new THREE.MeshStandardMaterial({ color: 0x7c4a1d }),
        );
        trunk.position.set(rx, 1.6, rz);
        const crown = new THREE.Mesh(
          new THREE.ConeGeometry(3.2, 6.5, 7),
          new THREE.MeshStandardMaterial({ color: i % 2 ? 0x15803d : 0x16a34a }),
        );
        crown.position.set(rx, 5.5, rz);
        this.arenaGroup.add(trunk, crown);
      } else if (arenaId === "canyon") {
        const h = 6 + (i % 4) * 4;
        const spire = new THREE.Mesh(
          new THREE.CylinderGeometry(2.2, 4.4, h, 7),
          new THREE.MeshStandardMaterial({ color: i % 2 ? 0xb45309 : 0xc2410c }),
        );
        spire.position.set(rx, h / 2, rz);
        this.arenaGroup.add(spire);
      } else {
        const h = 8 + (i % 5) * 5;
        const tower = new THREE.Mesh(
          new THREE.BoxGeometry(4.5, h, 4.5),
          new THREE.MeshStandardMaterial({
            color: 0x1e1b4b,
            emissive: i % 2 ? 0xff2e93 : 0x00f0ff,
            emissiveIntensity: 0.35,
          }),
        );
        tower.position.set(rx, h / 2, rz);
        this.arenaGroup.add(tower);
      }
    }
  }

  addShake(amount) {
    this.shake = Math.min(2.2, Math.max(this.shake, amount));
  }

  spawnBurst(x, y, z, color, count = 14, speed = 16) {
    const budget = Math.min(count, Math.max(0, this.maxParticles - this.particles.length));
    const geo = new THREE.BoxGeometry(0.45, 0.45, 0.45);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < budget; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: 5 + Math.random() * speed * 0.7,
        vz: Math.sin(a) * spd,
        life: 0.35 + Math.random() * 0.4,
        maxLife: 0.75,
      });
    }
  }

  spawnRing(x, z, radius, color) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 1.4, 24),
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.45, z);
    this.scene.add(ring);
    this.rings.push({ mesh: ring, r: radius, life: 0.42, maxLife: 0.42 });
  }

  handleEvents(events, myId) {
    const me = this.karts.get(myId);
    for (const ev of events) {
      if (ev.type === "explosion") {
        this.spawnBurst(ev.x, 1.2, ev.z, 0xff6b00, 18, 22);
        this.spawnBurst(ev.x, 1.2, ev.z, 0xfacc15, 10, 16);
        this.spawnRing(ev.x, ev.z, ev.r || 9, 0xff9f1a);
        if (me) {
          const d = Math.hypot(ev.x - me.position.x, ev.z - me.position.z);
          if (d < 28) this.addShake((1 - d / 28) * 1.4);
        }
      } else if (ev.type === "shockwave") {
        this.spawnRing(ev.x, ev.z, ev.r || 15, 0xff4db8);
        this.spawnBurst(ev.x, 1.0, ev.z, 0x00f0ff, 16, 20);
        this.addShake(1.0);
      } else if (ev.type === "spark") {
        this.spawnBurst(ev.x, 1.0, ev.z, 0xfacc15, 5, 10);
      } else if (ev.type === "pickup") {
        this.spawnRing(ev.x, ev.z, 4.5, 0xfde047);
      } else if (ev.type === "shieldPop") {
        this.spawnRing(ev.x, ev.z, 5.2, 0x00d4ff);
        this.spawnBurst(ev.x, 1.2, ev.z, 0x00d4ff, 12, 14);
      } else if (ev.type === "ko") {
        this.spawnBurst(ev.x, 1.8, ev.z, 0xff3b5c, 22, 24);
        if (ev.killerId === myId || ev.victimId === myId) this.addShake(1.6);
      } else if (ev.type === "boost") {
        this.spawnBurst(ev.x, 0.5, ev.z, ev.tier === 2 ? 0xa855f7 : 0x00d4ff, 6, 9);
      }
    }
  }

  render(snapshot, myId, dt, nowSec, orbitDemo = false) {
    if (!snapshot) return;
    if (snapshot.arenaId && snapshot.arenaId !== this.arenaId) {
      this.buildArena(snapshot.arenaId);
    }

    // Rotate & bob item boxes
    for (let i = 0; i < this.boxMeshes.length; i++) {
      const m = this.boxMeshes[i];
      const active = snapshot.boxes ? snapshot.boxes[i] === 1 : true;
      m.visible = active;
      if (active) {
        m.rotation.y = nowSec * 1.9 + i;
        m.rotation.x = Math.sin(nowSec * 1.5 + i) * 0.2;
        m.position.y = 1.75 + Math.sin(nowSec * 3.0 + i) * 0.28;
      }
    }

    // Leader for crown
    let leaderId = null;
    let bestK = 0;
    for (const p of snapshot.players) {
      if (p.k > bestK) {
        bestK = p.k;
        leaderId = p.id;
      }
    }

    // Sync karts
    const aliveIds = new Set();
    for (const p of snapshot.players) {
      aliveIds.add(p.id);
      let kart = this.karts.get(p.id);
      if (!kart || kart.userData.colorHex !== p.color || kart.userData.hatId !== p.hat) {
        if (kart) this.scene.remove(kart);
        kart = buildKartMesh(p.color, p.hat, p.name, p.id === myId);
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
        const lerp = Math.min(1, dt * 16);
        kart.position.x += (p.x - kart.position.x) * lerp;
        kart.position.y += (p.y - kart.position.y) * lerp;
        kart.position.z += (p.z - kart.position.z) * lerp;
        let da = -p.a - kart.rotation.y;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        kart.rotation.y += da * lerp;
      }

      // Wheel spin & steering
      for (const w of ud.wheels) w.rotation.y = -p.ws;
      for (const fp of ud.frontPivots) fp.rotation.y = -p.st * 0.45;

      // Subtle tilt during drift
      ud.bodyGroup.rotation.x += ((p.dr ? p.st * 0.14 : 0) - ud.bodyGroup.rotation.x) * Math.min(1, dt * 10);

      // Exhaust boost flames
      for (const fl of ud.flames) {
        fl.visible = p.ni === 1 && p.al === 1;
        if (fl.visible) {
          fl.scale.set(1, 0.8 + Math.random() * 0.65, 1);
          fl.material.color.setHex(p.dr === 2 ? 0xc084fc : 0x00f0ff);
        }
      }

      // Drift sparks
      if (p.al === 1 && p.dr > 0 && Math.random() < 0.45) {
        const col = p.dr === 2 ? 0xc084fc : p.dr === 1 ? 0xff9f1a : 0x38bdf8;
        this.spawnBurst(p.x - Math.cos(p.a) * 1.3, 0.3, p.z - Math.sin(p.a) * 1.3, col, 1, 6);
      }

      // Shield bubble
      ud.shield.visible = p.al === 1 && p.sh === 1;
      if (ud.shield.visible) {
        ud.shield.material.color.setHex(p.ss ? 0xfacc15 : 0x00d4ff);
        ud.shield.material.opacity = 0.24 + Math.sin(nowSec * 10) * 0.08;
      }

      // Hit flash
      if (p.hf === 1) {
        ud.mainMat.emissive.setHex(0xffffff);
        ud.mainMat.emissiveIntensity = 0.65;
      } else {
        ud.mainMat.emissive.setHex(0x000000);
        ud.mainMat.emissiveIntensity = 0;
      }

      // Shadow stays on ground
      ud.blob.position.y = -p.y + 0.05;

      // Update label sprite only when changed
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
          const body = new THREE.Mesh(
            new THREE.CylinderGeometry(0.28, 0.34, 1.8, 8),
            new THREE.MeshStandardMaterial({ color: 0xff3b5c, emissive: 0x991b1b, emissiveIntensity: 0.4 }),
          );
          body.rotation.z = Math.PI / 2;
          const tip = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.6, 8), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
          tip.rotation.z = -Math.PI / 2;
          tip.position.x = 1.1;
          m.add(body, tip);
        } else if (pr.k === "grenade") {
          m = new THREE.Mesh(
            new THREE.SphereGeometry(0.55, 10, 10),
            new THREE.MeshStandardMaterial({ color: 0xff7a00, emissive: 0x7c2d12, emissiveIntensity: 0.45 }),
          );
        } else {
          m = new THREE.Mesh(
            new THREE.SphereGeometry(0.28, 6, 6),
            new THREE.MeshBasicMaterial({ color: 0xfef08a }),
          );
        }
        this.projectileMeshes.set(pr.id, m);
        this.scene.add(m);
      }
      m.position.set(pr.x, pr.y, pr.z);
      m.rotation.y = -pr.a;
      if (pr.k === "rocket" && Math.random() < 0.4) {
        this.spawnBurst(pr.x, pr.y, pr.z, 0xe2e8f0, 1, 2);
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
        m = new THREE.Mesh(
          new THREE.CylinderGeometry(1.05, 1.25, 0.45, 10),
          new THREE.MeshStandardMaterial({ color: 0x1e1b4b, emissive: 0xa855f7, emissiveIntensity: 0.6 }),
        );
        const core = new THREE.Mesh(
          new THREE.SphereGeometry(0.35, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xff3b5c }),
        );
        core.position.y = 0.35;
        m.add(core);
        this.mineMeshes.set(mn.id, m);
        this.scene.add(m);
      }
      m.position.set(mn.x, 0.22, mn.z);
      const blink = mn.armed && Math.sin(nowSec * 12) > 0;
      m.children[0].material.color.setHex(blink ? 0xfacc15 : 0xff3b5c);
    }
    for (const [id, m] of this.mineMeshes.entries()) {
      if (!mineIds.has(id)) {
        this.scene.remove(m);
        this.mineMeshes.delete(id);
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy -= 28 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y = Math.max(0.1, pt.mesh.position.y + pt.vy * dt);
      pt.mesh.position.z += pt.vz * dt;
      const s = pt.life / pt.maxLife;
      pt.mesh.scale.setScalar(s);
    }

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
      rg.mesh.material.opacity = (1 - p) * 0.8;
    }

    // Camera tracking
    const myKart = myId ? this.karts.get(myId) : null;
    if (orbitDemo || !myKart) {
      const a = nowSec * 0.22;
      this.camPos.set(Math.cos(a) * 58, 30, Math.sin(a) * 48);
      this.camLook.set(0, 1, 0);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
    } else {
      const myState = snapshot.players.find((p) => p.id === myId);
      const ang = myState ? myState.a : 0;
      const boosted = myState?.ni === 1;
      const dist = boosted ? 17.5 : 15.2;
      const height = boosted ? 8.8 : 8.2;
      const desiredPos = new THREE.Vector3(
        myKart.position.x - Math.cos(ang) * dist,
        myKart.position.y + height,
        myKart.position.z - Math.sin(ang) * dist,
      );
      const curArena = getArena(snapshot.arenaId);
      const camPad = 2.0;
      desiredPos.x = Math.max(-curArena.halfW + camPad, Math.min(curArena.halfW - camPad, desiredPos.x));
      desiredPos.z = Math.max(-curArena.halfH + camPad, Math.min(curArena.halfH - camPad, desiredPos.z));
      const desiredLook = new THREE.Vector3(
        myKart.position.x + Math.cos(ang) * 7.5,
        myKart.position.y + 1.4,
        myKart.position.z + Math.sin(ang) * 7.5,
      );
      const k = Math.min(1, dt * 8.5);
      this.camPos.lerp(desiredPos, k);
      this.camLook.lerp(desiredLook, k);

      this.camera.position.copy(this.camPos);
      if (this.shake > 0.01) {
        this.camera.position.x += (Math.random() - 0.5) * this.shake;
        this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.7;
        this.shake = Math.max(0, this.shake - dt * 4.5);
      }
      this.camera.lookAt(this.camLook);

      const targetFov = boosted ? 72 : 62;
      if (Math.abs(this.camera.fov - targetFov) > 0.2) {
        this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 7);
        this.camera.updateProjectionMatrix();
      }
    }

    this.renderer.render(this.scene, this.camera);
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

    // Obstacles
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    for (const o of arena.obstacles) {
      ctx.fillRect(mx(o.cx - o.hw), mz(o.cz - o.hh), o.hw * 2 * sx, o.hh * 2 * sz);
    }

    // Active item boxes
    ctx.fillStyle = "#facc15";
    arena.itemBoxes.forEach((b, i) => {
      if (snapshot.boxes && snapshot.boxes[i] === 1) {
        ctx.fillRect(mx(b.x) - 1.5, mz(b.z) - 1.5, 3, 3);
      }
    });

    // Mines
    ctx.fillStyle = "#c084fc";
    for (const m of snapshot.mines || []) {
      ctx.beginPath();
      ctx.arc(mx(m.x), mz(m.z), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Players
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
    this.renderer.dispose();
  }
}
