import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  BROADCAST_RATE,
  MAX_PLAYERS,
  TICK_DT,
  TICK_RATE,
  generateRoomCode,
  sanitizeRoomCode,
} from "./shared/constants.js";
import { GameEngine } from "./shared/gameEngine.js";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(rootDir, "dist");
const PORT = Number(process.env.PORT || process.argv[2] || 3000);
const HOST = process.env.HOST || "0.0.0.0";

const MIME_TYPES = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "application/javascript; charset=utf-8"],
  [".mjs", "application/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".ico", "image/x-icon"],
  [".woff2", "font/woff2"],
  [".glb", "model/gltf-binary"],
  [".gltf", "model/gltf+json"],
]);

// ─── Minimal zero-dependency RFC 6455 WebSocket helper ────────────
const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

function encodeWsFrame(text, opcode = 0x01) {
  const payload = Buffer.from(text, "utf8");
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function attachWsClient(socket, onMessage, onClose) {
  const client = {
    open: true,
    _room: null,
    _playerId: null,
    send(text) {
      if (!client.open || socket.destroyed) return;
      try {
        socket.write(encodeWsFrame(text, 0x01));
      } catch {
        client.open = false;
      }
    },
    close() {
      if (!client.open) return;
      client.open = false;
      try {
        socket.write(Buffer.from([0x88, 0x00]));
        socket.end();
      } catch {}
    },
  };

  let buf = Buffer.alloc(0);
  let closed = false;
  const finish = () => {
    if (closed) return;
    closed = true;
    client.open = false;
    onClose(client);
  };

  socket.on("data", (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const b0 = buf[0];
      const b1 = buf[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let offset = 2;

      if (len === 126) {
        if (buf.length < 4) return;
        len = buf.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (buf.length < 10) return;
        len = Number(buf.readBigUInt64BE(2));
        offset = 10;
      }

      if (len > 256 * 1024) {
        socket.destroy();
        finish();
        return;
      }

      const maskLen = masked ? 4 : 0;
      if (buf.length < offset + maskLen + len) return;

      const mask = masked ? buf.subarray(offset, offset + 4) : null;
      const payload = Buffer.from(buf.subarray(offset + maskLen, offset + maskLen + len));
      buf = buf.subarray(offset + maskLen + len);

      if (masked && mask) {
        for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      }

      if (opcode === 0x08) {
        client.close();
        finish();
        return;
      } else if (opcode === 0x09) {
        if (client.open && !socket.destroyed) {
          socket.write(encodeWsFrame(payload.toString("utf8"), 0x0a));
        }
      } else if (opcode === 0x01) {
        onMessage(client, payload.toString("utf8"));
      }
    }
  });

  socket.on("close", finish);
  socket.on("error", finish);
  socket.on("end", finish);
  return client;
}

// ─── Room Management ──────────────────────────────────────────────
const rooms = new Map();
let nextClientSeq = 1;

function sendJson(client, payload) {
  client?.send(JSON.stringify(payload));
}

function broadcastRoom(room, payload) {
  const msg = JSON.stringify(payload);
  for (const c of room.clients.values()) c.send(msg);
}

function createUniqueRoomCode() {
  for (let i = 0; i < 40; i++) {
    const code = generateRoomCode();
    if (!rooms.has(code)) return code;
  }
  return `${generateRoomCode()}${Math.floor(Math.random() * 9)}`;
}

function leaveCurrentRoom(client) {
  const room = client._room;
  const pid = client._playerId;
  if (!room || !pid) return;
  client._room = null;
  client._playerId = null;
  room.clients.delete(pid);
  room.engine.removePlayer(pid);
  if (room.clients.size === 0) {
    rooms.delete(room.code);
    return;
  }
  room.lastActive = Date.now();
  broadcastRoom(room, { type: "snapshot", snapshot: room.engine.getSnapshot(false), roomCode: room.code });
}

// Authoritative fixed-timestep simulation loop
let accum = 0;
let lastTick = performance.now();
let bcastAccum = 0;
const BCAST_INTERVAL = 1 / BROADCAST_RATE;

setInterval(() => {
  const now = performance.now();
  const dt = Math.min(0.06, (now - lastTick) / 1000);
  lastTick = now;
  accum += dt;
  bcastAccum += dt;

  // Cap catch-up steps so a GC/startup hitch never spirals into frame lag
  let steps = 0;
  while (accum >= TICK_DT && steps < 3) {
    for (const room of rooms.values()) {
      room.engine.step(TICK_DT);
    }
    accum -= TICK_DT;
    steps++;
  }
  if (steps >= 3) accum = 0;

  // Always flush phase transitions (e.g. playing -> ended at 0:00) immediately!
  const shouldBcast = bcastAccum >= BCAST_INTERVAL;
  if (shouldBcast) bcastAccum = 0;

  for (const room of rooms.values()) {
    if (room.clients.size === 0) continue;
    const phase = room.engine.phase;
    const phaseChanged = room._lastBroadcastPhase !== phase;
    if (!phaseChanged && (!shouldBcast || phase === "lobby" || phase === "ended")) continue;
    room._lastBroadcastPhase = phase;
    const snapshot = room.engine.getSnapshot(true);
    broadcastRoom(room, { type: "snapshot", roomCode: room.code, snapshot });
  }
}, Math.floor(1000 / TICK_RATE));

// Periodic idle cleanup
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (room.clients.size === 0 && now - room.lastActive > 60_000) {
      rooms.delete(code);
    }
  }
}, 30_000);

function handleWsMessage(client, raw) {
  let msg;
  try {
    msg = JSON.parse(raw);
  } catch {
    return;
  }
  if (!msg || typeof msg.type !== "string") return;

  if (msg.type === "create") {
    leaveCurrentRoom(client);
    const code = createUniqueRoomCode();
    const engine = new GameEngine({
      arenaId: msg.arenaId || "park",
      modeId: msg.modeId || "timed",
      botFill: msg.botFill !== undefined ? Boolean(msg.botFill) : true,
      botCount: msg.botCount !== undefined ? Number(msg.botCount) : 5,
    });
    const pid = `p-${nextClientSeq++}`;
    const res = engine.addPlayer({
      id: pid,
      name: msg.name,
      color: msg.color,
      hat: msg.hat,
      isHost: true,
    });
    if (!res.ok) {
      sendJson(client, { type: "error", message: res.error });
      return;
    }
    const room = {
      code,
      engine,
      clients: new Map([[pid, client]]),
      createdAt: Date.now(),
      lastActive: Date.now(),
    };
    rooms.set(code, room);
    client._room = room;
    client._playerId = pid;
    sendJson(client, {
      type: "joined",
      mode: "ws",
      roomCode: code,
      playerId: pid,
      isHost: true,
      snapshot: engine.getSnapshot(false),
    });
    return;
  }

  if (msg.type === "join") {
    const code = sanitizeRoomCode(msg.roomCode);
    const room = rooms.get(code);
    if (!room) {
      sendJson(client, { type: "error", message: `Room "${code}" not found.` });
      return;
    }
    leaveCurrentRoom(client);
    const pid = `p-${nextClientSeq++}`;
    const res = room.engine.addPlayer({
      id: pid,
      name: msg.name,
      color: msg.color,
      hat: msg.hat,
      isHost: false,
    });
    if (!res.ok) {
      sendJson(client, { type: "error", message: res.error });
      return;
    }
    room.clients.set(pid, client);
    room.lastActive = Date.now();
    client._room = room;
    client._playerId = pid;
    sendJson(client, {
      type: "joined",
      mode: "ws",
      roomCode: code,
      playerId: pid,
      isHost: room.engine.hostId === pid,
      snapshot: room.engine.getSnapshot(false),
    });
    broadcastRoom(room, { type: "snapshot", roomCode: code, snapshot: room.engine.getSnapshot(false) });
    return;
  }

  const room = client._room;
  const pid = client._playerId;
  if (!room || !pid) return;
  room.lastActive = Date.now();

  if (msg.type === "input") {
    room.engine.setInput(pid, msg.input);
  } else if (msg.type === "profile") {
    room.engine.updatePlayerProfile(pid, msg);
    broadcastRoom(room, { type: "snapshot", roomCode: room.code, snapshot: room.engine.getSnapshot(false) });
  } else if (msg.type === "settings" && room.engine.hostId === pid) {
    room.engine.setSettings(msg);
    broadcastRoom(room, { type: "snapshot", roomCode: room.code, snapshot: room.engine.getSnapshot(false) });
  } else if (msg.type === "start" && room.engine.hostId === pid) {
    room.engine.startMatch();
    broadcastRoom(room, { type: "snapshot", roomCode: room.code, snapshot: room.engine.getSnapshot(true) });
  } else if (msg.type === "lobby" && room.engine.hostId === pid) {
    room.engine.returnToLobby();
    broadcastRoom(room, { type: "snapshot", roomCode: room.code, snapshot: room.engine.getSnapshot(false) });
  } else if (msg.type === "leave") {
    leaveCurrentRoom(client);
  } else if (msg.type === "ping") {
    sendJson(client, { type: "pong", ts: msg.ts });
  }
}

// ─── HTTP + WebSocket Upgrade Server ──────────────────────────────
const server = http.createServer(async (req, res) => {
  try {
    const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
    if (urlPath === "/health") {
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(
        JSON.stringify({
          ok: true,
          ws: true,
          rooms: rooms.size,
          maxPlayers: MAX_PLAYERS,
        }),
      );
      return;
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405);
      res.end("Method Not Allowed");
      return;
    }

    const clean = urlPath.replace(/^\/+/, "") || "index.html";
    let target = path.resolve(distDir, clean);
    if (!target.startsWith(distDir + path.sep) && target !== distDir) {
      res.writeHead(404);
      res.end("Not Found");
      return;
    }
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      target = path.join(distDir, "index.html");
    }

    const ext = path.extname(target).toLowerCase();
    const mime = MIME_TYPES.get(ext) || "application/octet-stream";
    const data = await fsp.readFile(target);
    res.writeHead(200, {
      "Content-Type": mime,
      "Content-Length": String(data.byteLength),
      "Cache-Control": urlPath.startsWith("/vendor/")
        ? "public, max-age=31536000, immutable"
        : "no-cache",
    });
    if (req.method === "HEAD") res.end();
    else res.end(data);
  } catch (err) {
    console.error("[server error]", err);
    if (!res.headersSent) {
      res.writeHead(500);
      res.end("Internal Server Error");
    }
  }
});

server.on("upgrade", (req, socket) => {
  const urlPath = (req.url || "/").split("?")[0];
  const key = req.headers["sec-websocket-key"];
  if (urlPath !== "/ws" || !key) {
    socket.destroy();
    return;
  }
  const accept = crypto.createHash("sha1").update(key + WS_GUID).digest("base64");
  socket.write(
    [
      "HTTP/1.1 101 Switching Protocols",
      "Upgrade: websocket",
      "Connection: Upgrade",
      `Sec-WebSocket-Accept: ${accept}`,
      "\r\n",
    ].join("\r\n"),
  );
  attachWsClient(socket, handleWsMessage, leaveCurrentRoom);
});

server.listen(PORT, HOST, () => {
  console.log(`Smash Kartz Server running at http://localhost:${PORT}`);
  console.log(`  WebSocket endpoint: ws://localhost:${PORT}/ws`);
  console.log(`  Max players/room:   ${MAX_PLAYERS}`);
});
