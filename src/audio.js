// Synthesized Web Audio SFX engine (0 MB downloads, works on every device).
// Includes iOS Safari "interrupted" AudioContext recovery.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.muted = this._readMute();
    this.unlocked = false;
  }

  _readMute() {
    try {
      return localStorage.getItem("sk.muted") === "1";
    } catch {
      return false;
    }
  }

  setMuted(m) {
    this.muted = Boolean(m);
    try {
      localStorage.setItem("sk.muted", this.muted ? "1" : "0");
    } catch {}
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC({ latencyHint: "interactive" });
      } catch {
        try {
          this.ctx = new AC();
        } catch {
          return;
        }
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.42;
      this.master.connect(this.ctx.destination);

      // Persistent soft arcade engine hum
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = "sawtooth";
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 260;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.engineOsc.start();
    }
    if (this.ctx.state === "suspended" || this.ctx.state === "interrupted") {
      try {
        this.ctx.resume().catch(() => {});
      } catch {}
    }
    this.unlocked = true;
  }

  updateEngine(speed, active, boosted = false, drifting = false) {
    if (!this.ctx || !this.engineGain || !this.engineOsc) return;
    if (!active || this.muted || this.ctx.state !== "running") {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      return;
    }
    const spd = Math.min(55, Math.abs(speed));
    const baseFreq = 58 + spd * (boosted ? 2.45 : 1.95) + (drifting ? 18 : 0);
    const vol = Math.min(0.11, 0.025 + spd * 0.0018);
    this.engineOsc.frequency.setTargetAtTime(baseFreq, this.ctx.currentTime, 0.05);
    this.engineGain.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.06);
  }

  _tone(freq, endFreq, dur, type = "sine", vol = 0.25, delay = 0) {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    }
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _noise(dur = 0.25, vol = 0.28, cutoff = 900) {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const sr = this.ctx.sampleRate;
    const len = Math.max(1, Math.floor(sr * dur));
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    const g = this.ctx.createGain();
    const t = this.ctx.currentTime;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  pickup() {
    this._tone(520, 780, 0.09, "triangle", 0.22, 0);
    this._tone(780, 1080, 0.12, "triangle", 0.22, 0.07);
  }

  boost() {
    this._tone(180, 620, 0.28, "sawtooth", 0.18, 0);
    this._noise(0.22, 0.12, 1800);
  }

  jump() {
    this._tone(220, 640, 0.22, "sine", 0.22, 0);
  }

  fire(kind) {
    if (kind === "rocket") {
      this._tone(280, 90, 0.28, "sawtooth", 0.22);
      this._noise(0.25, 0.18, 1600);
    } else if (kind === "grenade") {
      this._tone(260, 110, 0.16, "triangle", 0.24);
    } else if (kind === "minigun") {
      this._tone(720, 220, 0.07, "square", 0.14);
    } else if (kind === "mine") {
      this._tone(440, 280, 0.12, "triangle", 0.2);
    } else if (kind === "shield") {
      this._tone(340, 720, 0.35, "sine", 0.22);
      this._tone(510, 1020, 0.3, "triangle", 0.12, 0.05);
    } else if (kind === "nitro") {
      this._tone(140, 920, 0.4, "sawtooth", 0.22);
      this._noise(0.35, 0.2, 2200);
    } else if (kind === "shockwave") {
      this._tone(160, 42, 0.48, "sawtooth", 0.3);
      this._noise(0.4, 0.3, 850);
    }
  }

  explosion(distFactor = 1) {
    const k = Math.max(0.18, Math.min(1, distFactor));
    this._tone(125, 28, 0.42, "sawtooth", 0.32 * k);
    this._noise(0.45, 0.34 * k, 680);
  }

  hit() {
    this._tone(320, 140, 0.09, "square", 0.16);
  }

  shieldPop() {
    this._tone(900, 260, 0.22, "sine", 0.22);
  }

  ko(isMeKiller, isMeVictim) {
    if (isMeKiller) {
      this._tone(523, 523, 0.1, "triangle", 0.28, 0);
      this._tone(659, 659, 0.1, "triangle", 0.28, 0.09);
      this._tone(784, 784, 0.18, "triangle", 0.3, 0.18);
      this._tone(1046, 1046, 0.28, "sine", 0.3, 0.27);
    } else if (isMeVictim) {
      this._tone(240, 90, 0.4, "sawtooth", 0.24, 0);
    }
  }

  countdown(val) {
    this._tone(val > 0 ? 440 : 880, val > 0 ? 440 : 880, val > 0 ? 0.14 : 0.32, "triangle", 0.26);
  }

  victory() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, i) => this._tone(f, f, 0.22, "triangle", 0.26, i * 0.12));
  }
}
