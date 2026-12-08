/* ==========================================================================
   VICE STREETS — core.js
   Shared namespace, constants, math helpers, seeded randomness, keyboard and
   mouse input, a small event bus and a WebAudio synthesizer for sound effects.
   Every other vs/*.js file attaches its own pieces to the global VS object.
   ========================================================================== */

var VS = window.VS = {};

VS.TAU = Math.PI * 2;

// World layout (meters). Roads are 14 m wide, blocks are 70 m square, and the
// city is an 8 x 8 grid of blocks. Road centre lines sit at multiples of P.
VS.CFG = {
  P: 84,            // road pitch: block (70) + road (14)
  ROAD_W: 14,
  HALF_ROAD: 7,
  SIDEWALK: 3,
  BLOCKS: 8,        // blocks per side
  LANE: 3.5,        // lane centre offset from the road centre line
  GRAVITY: 18,
  DAY_LENGTH: 24 * 60 // real seconds for one full in-game day (1 hour = 60 s)
};
VS.CFG.SIZE = VS.CFG.BLOCKS * VS.CFG.P;

VS.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
VS.lerp = (a, b, t) => a + (b - a) * t;
// Frame-rate independent smoothing toward b.
VS.damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
VS.wrapAngle = a => {
  a = (a + Math.PI) % VS.TAU;
  if (a < 0) a += VS.TAU;
  return a - Math.PI;
};
// Shortest signed difference from angle a to angle b.
VS.angleDiff = (a, b) => VS.wrapAngle(b - a);
VS.dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
VS.smooth = t => t * t * (3 - 2 * t);

// Deterministic random so the city layout is identical on every run.
VS.makeRng = function (seed) {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
VS.R = VS.makeRng(20260607);
VS.rand = (a, b) => a + (b - a) * VS.R();
VS.randInt = (a, b) => Math.floor(VS.rand(a, b + 1));
VS.pick = arr => arr[Math.floor(VS.R() * arr.length)];
// Non-deterministic random for gameplay events (spawns, shots, etc.).
VS.rnd = Math.random;

/* -------------------------------------------------------------------------
   Event bus: lets systems talk without importing each other.
   ------------------------------------------------------------------------- */
VS.bus = {
  handlers: {},
  on(name, fn) { (this.handlers[name] = this.handlers[name] || []).push(fn); },
  emit(name, data) { const list = this.handlers[name]; if (list) for (const f of list) f(data); }
};

VS.toast = (text, ms) => VS.bus.emit('toast', { text: text, ms: ms || 3000 });
VS.notify = (text, color) => VS.bus.emit('notify', { text: text, color: color || '#fff' });

/* -------------------------------------------------------------------------
   Input. Keys are stored lowercase. "pressed" and "released" hold edges for
   exactly one frame and are cleared by VS.input.endFrame().
   ------------------------------------------------------------------------- */
VS.input = {
  down: {},
  pressed: {},
  released: {},
  mouseX: 0, mouseY: 0,
  dragDX: 0, dragDY: 0,   // accumulated mouse movement while a button is held
  lmb: false, rmb: false,
  wheel: 0,
  endFrame() {
    this.pressed = {};
    this.released = {};
    this.dragDX = 0;
    this.dragDY = 0;
    this.wheel = 0;
  },
  isDown(k) { return !!this.down[k]; },
  wasPressed(k) { return !!this.pressed[k]; }
};

addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (!VS.input.down[k]) VS.input.pressed[k] = true;
  VS.input.down[k] = true;
  if (e.key === ' ' || e.key.indexOf('Arrow') === 0 || e.key === 'Tab') e.preventDefault();
});
addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  VS.input.down[k] = false;
  VS.input.released[k] = true;
});
addEventListener('blur', () => {
  VS.input.down = {};
  VS.input.lmb = VS.input.rmb = false;
});
addEventListener('mousedown', e => {
  if (e.button === 0) VS.input.lmb = true;
  if (e.button === 2) VS.input.rmb = true;
  VS.audio.init();
});
addEventListener('mouseup', e => {
  if (e.button === 0) VS.input.lmb = false;
  if (e.button === 2) VS.input.rmb = false;
});
addEventListener('mousemove', e => {
  VS.input.mouseX = e.clientX;
  VS.input.mouseY = e.clientY;
  // Look around while a button is held, or freely while the pointer is locked (first person).
  if (VS.input.lmb || VS.input.rmb || document.pointerLockElement) {
    VS.input.dragDX += e.movementX || 0;
    VS.input.dragDY += e.movementY || 0;
  }
});
addEventListener('wheel', e => { VS.input.wheel += Math.sign(e.deltaY); }, { passive: true });
addEventListener('contextmenu', e => e.preventDefault());

/* -------------------------------------------------------------------------
   Audio. All sound is synthesized so the game ships no audio files.
   Created lazily on the first click or key press (browser autoplay rules).
   ------------------------------------------------------------------------- */
VS.audio = {
  ctx: null,
  ok: false,
  master: null,
  noiseBuf: null,
  engineOsc: null,
  engineGain: null,
  engineFilter: null,
  sirenOsc: null,
  sirenGain: null,
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
      this.noiseBuf = this.makeNoise();
      this.ok = true;
      this.startEngine();
      this.startSiren();
      this.startAmbience();
    } catch (err) {
      this.ok = false;
    }
  },
  makeNoise() {
    const len = Math.floor(this.ctx.sampleRate * 1.5);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  },
  noise(dur, freq, q, vol, type) {
    if (!this.ok) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type || 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q || 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  },
  tone(freq, dur, vol, type, sweepTo) {
    if (!this.ok) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (sweepTo) o.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  },
  gunshot(kind) {
    if (kind === 'shotgun') {
      this.noise(0.45, 900, 0.6, 1.4, 'lowpass');
      this.tone(120, 0.25, 0.5, 'sine', 40);
    } else if (kind === 'rifle') {
      this.noise(0.22, 2200, 0.9, 1.0);
      this.tone(160, 0.12, 0.35, 'square', 70);
    } else if (kind === 'smg') {
      this.noise(0.1, 2600, 1.2, 0.7);
      this.tone(210, 0.05, 0.2, 'square', 90);
    } else {
      this.noise(0.18, 1800, 0.8, 0.9);
      this.tone(180, 0.12, 0.3, 'square', 60);
    }
  },
  explosion() {
    this.noise(1.4, 320, 0.5, 1.6, 'lowpass');
    this.tone(55, 0.9, 0.9, 'sine', 22);
  },
  impact() { this.noise(0.08, 3800, 1.5, 0.3); },
  crash(power) {
    this.noise(0.35, 600, 0.7, Math.min(1.2, 0.2 + power * 0.04), 'lowpass');
    this.tone(90, 0.2, Math.min(0.5, 0.1 + power * 0.02), 'triangle', 40);
  },
  cash() { this.tone(1320, 0.08, 0.18, 'sine'); setTimeout(() => this.tone(1760, 0.12, 0.18, 'sine'), 70); },
  hurt() { this.tone(260, 0.12, 0.25, 'sawtooth', 140); },
  horn() { this.tone(392, 0.45, 0.18, 'square'); this.tone(494, 0.45, 0.12, 'square'); },
  click() { this.tone(900, 0.03, 0.12, 'square'); },
  reload() { this.tone(1400, 0.05, 0.12, 'square'); setTimeout(() => this.tone(700, 0.08, 0.14, 'square'), 260); },
  startEngine() {
    const ctx = this.ctx;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 40;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 500;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
  },
  // rpm01: 0..1 engine speed; load: 0..1 throttle. Called once per frame.
  setEngine(on, rpm01, load) {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(35 + rpm01 * 110, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(260 + rpm01 * 900 + load * 400, t, 0.05);
    this.engineGain.gain.setTargetAtTime(on ? (0.05 + load * 0.08 + rpm01 * 0.04) : 0, t, 0.08);
  },
  startSiren() {
    const ctx = this.ctx;
    this.sirenOsc = ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.value = 700;
    this.sirenGain = ctx.createGain();
    this.sirenGain.gain.value = 0;
    this.sirenOsc.connect(this.sirenGain);
    this.sirenGain.connect(this.master);
    this.sirenOsc.start();
  },
  // amount: 0..1 loudness, t: time in seconds for the wail sweep.
  setSiren(amount, t) {
    if (!this.ok) return;
    const now = this.ctx.currentTime;
    const f = 650 + 450 * (0.5 + 0.5 * Math.sin(t * 3.2));
    this.sirenOsc.frequency.setTargetAtTime(f, now, 0.03);
    this.sirenGain.gain.setTargetAtTime(amount * 0.08, now, 0.1);
  },
  startAmbience() {
    if (!this.ok) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 220;
    const g = ctx.createGain();
    g.gain.value = 0.05;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start();
  }
};
