// Dual-mode 10-player networking client:
// 1. Authoritative Node.js WebSocket server (`server.mjs`) when `/health` reports `ws: true`.
// 2. Automatic WebRTC P2P Star Topology via PeerJS when hosted statically (e.g., Vercel)!
//    Room host runs the exact same shared GameEngine (1 host + up to 9 guests = 10 players).

import {
  BROADCAST_RATE,
  MAX_PLAYERS,
  PEER_PREFIX,
  TICK_DT,
  TICK_RATE,
  generateRoomCode,
  sanitizeRoomCode,
} from "../shared/constants.js";
import { GameEngine } from "../shared/gameEngine.js";

const getPeerCtor = () => globalThis.Peer;

const ICE_CONFIG = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
  ],
};

export class NetClient {
  constructor({ onJoined, onSnapshot, onError, onDisconnect }) {
    this.onJoined = onJoined;
    this.onSnapshot = onSnapshot;
    this.onError = onError;
    this.onDisconnect = onDisconnect;

    this.transport = null; // "ws" | "p2p" | null
    this.roomCode = null;
    this.playerId = null;
    this.isHost = false;

    // WS state
    this.ws = null;
    this.pingMs = 0;
    this._pingTimer = null;

    // P2P state
    this.peer = null;
    this.hostConn = null;
    this.guestConns = new Map(); // playerId -> DataConnection
    this.hostEngine = null;
    this._hostLoop = null;
    this._nextGuestSeq = 2;
  }

  async detectServerMode() {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 900);
      const res = await fetch("/health", { cache: "no-store", signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) return false;
      const json = await res.json();
      return Boolean(json && json.ws === true);
    } catch {
      return false;
    }
  }

  async createRoom(opts) {
    this.disconnect();
    const hasWs = await this.detectServerMode();
    if (hasWs) {
      return this._createViaWs(opts);
    }
    return this._createViaP2P(opts);
  }

  async joinRoom(code, opts) {
    const cleanCode = sanitizeRoomCode(code);
    if (cleanCode.length < 4) {
      this.onError?.("Enter a valid 5-character room code.");
      return;
    }
    this.disconnect();
    const hasWs = await this.detectServerMode();
    if (hasWs) {
      return this._joinViaWs(cleanCode, opts);
    }
    return this._joinViaP2P(cleanCode, opts);
  }

  // ─── WebSocket Mode ─────────────────────────────────────────────
  _openWs() {
    return new Promise((resolve, reject) => {
      const proto = location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${proto}//${location.host}/ws`);
      this.ws = ws;
      ws.addEventListener("open", () => resolve(ws), { once: true });
      ws.addEventListener("error", () => reject(new Error("Could not reach game server.")), { once: true });
      ws.addEventListener("message", (ev) => {
        let msg;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (msg.type === "joined") {
          this.transport = "ws";
          this.roomCode = msg.roomCode;
          this.playerId = msg.playerId;
          this.isHost = Boolean(msg.isHost);
          this._startPing();
          this.onJoined?.(msg);
        } else if (msg.type === "snapshot") {
          this.isHost = msg.snapshot?.hostId === this.playerId;
          this.onSnapshot?.(msg.snapshot);
        } else if (msg.type === "error") {
          this.onError?.(msg.message);
        } else if (msg.type === "pong") {
          this.pingMs = Math.max(1, Math.round(performance.now() - msg.ts));
        }
      });
      ws.addEventListener("close", () => {
        if (this.ws === ws) {
          this._stopPing();
          this.onDisconnect?.("Disconnected from server.");
        }
      });
    });
  }

  _startPing() {
    this._stopPing();
    this._pingTimer = setInterval(() => {
      if (this.ws?.readyState === 1) {
        this.ws.send(JSON.stringify({ type: "ping", ts: performance.now() }));
      }
    }, 3000);
  }

  _stopPing() {
    if (this._pingTimer) {
      clearInterval(this._pingTimer);
      this._pingTimer = null;
    }
  }

  async _createViaWs(opts) {
    try {
      const ws = await this._openWs();
      ws.send(JSON.stringify({ type: "create", ...opts }));
    } catch (err) {
      this.onError?.(err.message);
    }
  }

  async _joinViaWs(roomCode, opts) {
    try {
      const ws = await this._openWs();
      ws.send(JSON.stringify({ type: "join", roomCode, ...opts }));
    } catch (err) {
      this.onError?.(err.message);
    }
  }

  // ─── P2P WebRTC Mode (Works 100% on Vercel Static Hosting!) ─────
  _createViaP2P(opts, attempt = 0) {
    const PeerCtor = getPeerCtor();
    if (!PeerCtor) {
      this.onError?.("Multiplayer P2P library failed to load. Please refresh.");
      return;
    }
    const code = generateRoomCode();
    const peerId = `${PEER_PREFIX}${code}`;
    const peer = new PeerCtor(peerId, { config: ICE_CONFIG, debug: 0 });
    this.peer = peer;

    peer.on("open", () => {
      this.transport = "p2p";
      this.roomCode = code;
      this.playerId = "p-host";
      this.isHost = true;

      const engine = new GameEngine({
        arenaId: opts.arenaId || "park",
        modeId: opts.modeId || "timed",
        botFill: opts.botFill !== undefined ? Boolean(opts.botFill) : true,
        botCount: opts.botCount !== undefined ? Number(opts.botCount) : 5,
      });
      engine.addPlayer({
        id: "p-host",
        name: opts.name,
        color: opts.color,
        hat: opts.hat,
        isHost: true,
      });
      this.hostEngine = engine;
      this._startP2PHostLoop();

      this.onJoined?.({
        mode: "p2p",
        roomCode: code,
        playerId: "p-host",
        isHost: true,
        snapshot: engine.getSnapshot(false),
      });
    });

    peer.on("connection", (conn) => this._handleGuestConn(conn));

    peer.on("error", (err) => {
      if (err.type === "unavailable-id" && attempt < 5) {
        try { peer.destroy(); } catch {}
        this._createViaP2P(opts, attempt + 1);
        return;
      }
      this.onError?.(
        err.type === "network" || err.type === "server-error"
          ? "P2P signaling unavailable. Check your internet connection or try again."
          : `Room error: ${err.message || err.type}`,
      );
    });
  }

  _handleGuestConn(conn) {
    let assignedId = null;

    conn.on("data", (msg) => {
      if (!msg || typeof msg.type !== "string" || !this.hostEngine) return;

      if (msg.type === "join") {
        if (this.hostEngine.humanCount() >= MAX_PLAYERS) {
          conn.send({ type: "error", message: "Room is full (10/10 players)." });
          setTimeout(() => conn.close(), 120);
          return;
        }
        const pid = `p-${this._nextGuestSeq++}`;
        const res = this.hostEngine.addPlayer({
          id: pid,
          name: msg.name,
          color: msg.color,
          hat: msg.hat,
          isHost: false,
        });
        if (!res.ok) {
          conn.send({ type: "error", message: res.error });
          setTimeout(() => conn.close(), 120);
          return;
        }
        assignedId = pid;
        this.guestConns.set(pid, conn);
        const snap = this.hostEngine.getSnapshot(false);
        conn.send({
          type: "joined",
          mode: "p2p",
          roomCode: this.roomCode,
          playerId: pid,
          isHost: false,
          snapshot: snap,
        });
        this._broadcastP2PSnapshot(snap);
        return;
      }

      if (!assignedId) return;
      if (msg.type === "input") {
        this.hostEngine.setInput(assignedId, msg.input);
      } else if (msg.type === "profile") {
        this.hostEngine.updatePlayerProfile(assignedId, msg);
        this._broadcastP2PSnapshot(this.hostEngine.getSnapshot(false));
      } else if (msg.type === "ping") {
        conn.send({ type: "pong", ts: msg.ts });
      }
    });

    const cleanup = () => {
      if (assignedId && this.guestConns.has(assignedId)) {
        this.guestConns.delete(assignedId);
        this.hostEngine?.removePlayer(assignedId);
        if (this.hostEngine) {
          this._broadcastP2PSnapshot(this.hostEngine.getSnapshot(false));
        }
      }
    };
    conn.on("close", cleanup);
    conn.on("error", cleanup);
  }

  _startP2PHostLoop() {
    this._stopP2PHostLoop();
    let last = performance.now();
    let accum = 0;
    let bcast = 0;
    this._lastP2PBroadcastPhase = null;
    // 20Hz smooth snapshots reduce WebRTC DataChannel load & host serialization overhead
    const bcastInterval = 1 / 20;
    this._hostLoop = setInterval(() => {
      if (!this.hostEngine) return;
      const now = performance.now();
      const dt = Math.min(0.06, (now - last) / 1000);
      last = now;
      accum += dt;
      bcast += dt;
      let steps = 0;
      while (accum >= TICK_DT && steps < 3) {
        this.hostEngine.step(TICK_DT);
        accum -= TICK_DT;
        steps++;
      }
      if (steps >= 3) accum = 0;

      const phase = this.hostEngine.phase;
      const phaseChanged = this._lastP2PBroadcastPhase !== phase;
      const shouldBcast = bcast >= bcastInterval;
      if (shouldBcast) bcast = 0;
      // Always flush phase transitions immediately so match end (0:00) NEVER gets dropped!
      if (!phaseChanged && (!shouldBcast || phase === "lobby" || phase === "ended")) return;
      this._lastP2PBroadcastPhase = phase;
      this._broadcastP2PSnapshot(this.hostEngine.getSnapshot(true));
    }, Math.floor(1000 / TICK_RATE));
  }

  _stopP2PHostLoop() {
    if (this._hostLoop) {
      clearInterval(this._hostLoop);
      this._hostLoop = null;
    }
  }

  _broadcastP2PSnapshot(snapshot) {
    this.onSnapshot?.(snapshot);
    const payload = { type: "snapshot", roomCode: this.roomCode, snapshot };
    for (const conn of this.guestConns.values()) {
      if (conn.open) {
        try { conn.send(payload); } catch {}
      }
    }
  }

  _joinViaP2P(roomCode, opts) {
    const PeerCtor = getPeerCtor();
    if (!PeerCtor) {
      this.onError?.("Multiplayer P2P library failed to load. Please refresh.");
      return;
    }
    const peer = new PeerCtor(undefined, { config: ICE_CONFIG, debug: 0 });
    this.peer = peer;
    let joined = false;
    const timeout = setTimeout(() => {
      if (!joined) {
        this.onError?.(`Room "${roomCode}" not found or host is unreachable.`);
        this.disconnect();
      }
    }, 10_000);

    peer.on("open", () => {
      const conn = peer.connect(`${PEER_PREFIX}${roomCode}`, { reliable: true });
      this.hostConn = conn;

      conn.on("open", () => {
        conn.send({ type: "join", ...opts });
      });

      conn.on("data", (msg) => {
        if (!msg || typeof msg.type !== "string") return;
        if (msg.type === "joined") {
          joined = true;
          clearTimeout(timeout);
          this.transport = "p2p";
          this.roomCode = msg.roomCode;
          this.playerId = msg.playerId;
          this.isHost = false;
          this._startP2PPing();
          this.onJoined?.(msg);
        } else if (msg.type === "snapshot") {
          this.onSnapshot?.(msg.snapshot);
        } else if (msg.type === "error") {
          clearTimeout(timeout);
          this.onError?.(msg.message);
        } else if (msg.type === "pong") {
          this.pingMs = Math.max(1, Math.round(performance.now() - msg.ts));
        }
      });

      conn.on("close", () => {
        clearTimeout(timeout);
        if (joined) this.onDisconnect?.("Host closed the room.");
      });
      conn.on("error", () => {
        clearTimeout(timeout);
        if (!joined) this.onError?.(`Could not connect to room "${roomCode}".`);
      });
    });

    peer.on("error", (err) => {
      clearTimeout(timeout);
      this.onError?.(
        err.type === "peer-unavailable"
          ? `Room "${roomCode}" not found.`
          : `Connection error: ${err.message || err.type}`,
      );
    });
  }

  _startP2PPing() {
    this._stopPing();
    this._pingTimer = setInterval(() => {
      if (this.hostConn?.open) {
        try { this.hostConn.send({ type: "ping", ts: performance.now() }); } catch {}
      }
    }, 3000);
  }

  // ─── Unified Send API ───────────────────────────────────────────
  sendInput(input, force = false) {
    // Deduplicate identical input frames (still allow keepalive force sends)
    const key = `${input.throttle.toFixed(2)}|${input.steer.toFixed(2)}|${input.drift ? 1 : 0}|${input.fire ? 1 : 0}`;
    if (!force && this._lastInputKey === key && this.transport !== "p2p") return;
    this._lastInputKey = key;

    if (this.transport === "ws" && this.ws?.readyState === 1) {
      this.ws.send(JSON.stringify({ type: "input", input }));
    } else if (this.transport === "p2p") {
      if (this.isHost && this.hostEngine) {
        this.hostEngine.setInput(this.playerId, input);
      } else if (this.hostConn?.open && (force || this._lastP2PInputKey !== key)) {
        this._lastP2PInputKey = key;
        try { this.hostConn.send({ type: "input", input }); } catch {}
      }
    }
  }

  updateProfile(profile) {
    if (this.transport === "ws" && this.ws?.readyState === 1) {
      this.ws.send(JSON.stringify({ type: "profile", ...profile }));
    } else if (this.transport === "p2p") {
      if (this.isHost && this.hostEngine) {
        this.hostEngine.updatePlayerProfile(this.playerId, profile);
        this._broadcastP2PSnapshot(this.hostEngine.getSnapshot(false));
      } else if (this.hostConn?.open) {
        try { this.hostConn.send({ type: "profile", ...profile }); } catch {}
      }
    }
  }

  updateSettings(settings) {
    if (!this.isHost) return;
    if (this.transport === "ws" && this.ws?.readyState === 1) {
      this.ws.send(JSON.stringify({ type: "settings", ...settings }));
    } else if (this.transport === "p2p" && this.hostEngine) {
      this.hostEngine.setSettings(settings);
      this._broadcastP2PSnapshot(this.hostEngine.getSnapshot(false));
    }
  }

  startMatch() {
    if (!this.isHost) return;
    if (this.transport === "ws" && this.ws?.readyState === 1) {
      this.ws.send(JSON.stringify({ type: "start" }));
    } else if (this.transport === "p2p" && this.hostEngine) {
      this.hostEngine.startMatch();
      this._broadcastP2PSnapshot(this.hostEngine.getSnapshot(true));
    }
  }

  returnToLobby() {
    if (!this.isHost) return;
    if (this.transport === "ws" && this.ws?.readyState === 1) {
      this.ws.send(JSON.stringify({ type: "lobby" }));
    } else if (this.transport === "p2p" && this.hostEngine) {
      this.hostEngine.returnToLobby();
      this._broadcastP2PSnapshot(this.hostEngine.getSnapshot(false));
    }
  }

  disconnect() {
    this._stopPing();
    this._stopP2PHostLoop();
    if (this.ws) {
      const w = this.ws;
      this.ws = null;
      try { w.send(JSON.stringify({ type: "leave" })); } catch {}
      try { w.close(); } catch {}
    }
    if (this.hostConn) {
      try { this.hostConn.close(); } catch {}
      this.hostConn = null;
    }
    for (const c of this.guestConns.values()) {
      try { c.close(); } catch {}
    }
    this.guestConns.clear();
    if (this.peer) {
      try { this.peer.destroy(); } catch {}
      this.peer = null;
    }
    this.hostEngine = null;
    this.transport = null;
    this.roomCode = null;
    this.playerId = null;
    this.isHost = false;
  }
}
