/* ==========================================================================
   G3 — shared helpers for the 3D arcade games (Pit Stop Racer, Sky Patrol,
   Heist Night, Dungeon Descent, Tank Siege, Skate Park).
   Provides: math and seeded random, keyboard and mouse input, synthesized
   audio, the renderer and main loop, overlays and HUD helpers, score posting
   to the XEN GAMES arcade, and the premium gate.
   ========================================================================== */

var G3 = window.G3 = {};

/* ---------------- math and random ---------------- */
G3.TAU = Math.PI * 2;
G3.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
G3.lerp = (a, b, t) => a + (b - a) * t;
G3.damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
G3.wrap = a => { a = (a + Math.PI) % G3.TAU; if (a < 0) a += G3.TAU; return a - Math.PI; };
G3.angDiff = (a, b) => G3.wrap(b - a);
G3.dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
G3.smooth = t => t * t * (3 - 2 * t);
G3.makeRng = function (seed) {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
G3.rng = G3.makeRng(1);            // reseed per game with G3.seed(n)
G3.seed = n => { G3.rng = G3.makeRng(n); };
G3.rand = (a, b) => a + (b - a) * G3.rng();
G3.randInt = (a, b) => Math.floor(G3.rand(a, b + 1));
G3.pick = arr => arr[Math.floor(G3.rng() * arr.length)];

/* ---------------- input ---------------- */
G3.input = {
  down: {}, pressed: {}, released: {},
  mx: 0, my: 0, dragDX: 0, dragDY: 0, lmb: false, rmb: false, wheel: 0,
  locked: false,
  endFrame() { this.pressed = {}; this.released = {}; this.dragDX = 0; this.dragDY = 0; this.wheel = 0; },
  isDown(k) { return !!this.down[k]; },
  wasPressed(k) { return !!this.pressed[k]; }
};
(function () {
  const I = G3.input;
  addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (!I.down[k]) I.pressed[k] = true;
    I.down[k] = true;
    if (e.key === ' ' || e.key.indexOf('Arrow') === 0 || e.key === 'Tab') e.preventDefault();
  });
  addEventListener('keyup', e => { const k = e.key.toLowerCase(); I.down[k] = false; I.released[k] = true; });
  addEventListener('blur', () => { I.down = {}; I.lmb = I.rmb = false; });
  addEventListener('mousedown', e => { if (e.button === 0) I.lmb = true; if (e.button === 2) I.rmb = true; G3.audio.init(); });
  addEventListener('mouseup', e => { if (e.button === 0) I.lmb = false; if (e.button === 2) I.rmb = false; });
  addEventListener('mousemove', e => {
    I.mx = e.clientX; I.my = e.clientY;
    if (I.lmb || I.rmb || document.pointerLockElement) { I.dragDX += e.movementX || 0; I.dragDY += e.movementY || 0; }
  });
  addEventListener('wheel', e => { I.wheel += Math.sign(e.deltaY); }, { passive: true });
  addEventListener('contextmenu', e => e.preventDefault());
})();

/* ---------------- audio (synthesized, no files) ---------------- */
G3.audio = {
  ctx: null, ok: false, master: null, noiseBuf: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 1.5);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.ok = true;
    } catch (e) { this.ok = false; }
  },
  tone(freq, dur, vol, type, sweepTo, delay) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime + (delay || 0);
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (sweepTo) o.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, freq, q, vol, type) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.05);
  },
  // Looping engine: call setRpm(rpm01, load01) every frame. Returns the handle.
  engine(base) {
    const h = { osc: null, gain: null, filter: null };
    // setRpm is always defined, so callers never need to check whether audio is available.
    h.setRpm = () => {};
    if (!this.ok) return h;
    const c = this.ctx;
    h.osc = c.createOscillator(); h.osc.type = 'sawtooth'; h.osc.frequency.value = base || 40;
    h.filter = c.createBiquadFilter(); h.filter.type = 'lowpass'; h.filter.frequency.value = 500;
    h.gain = c.createGain(); h.gain.gain.value = 0;
    h.osc.connect(h.filter); h.filter.connect(h.gain); h.gain.connect(this.master);
    h.osc.start();
    h.setRpm = (on, rpm, load) => {
      const t = c.currentTime;
      h.osc.frequency.setTargetAtTime((base || 40) + rpm * 110, t, 0.05);
      h.filter.frequency.setTargetAtTime(260 + rpm * 900 + load * 400, t, 0.05);
      h.gain.gain.setTargetAtTime(on ? 0.05 + load * 0.07 + rpm * 0.04 : 0, t, 0.08);
    };
    return h;
  },
  // Repeating siren or alarm: amount 0..1 loudness, rate in Hz for the sweep.
  wail(amount, t, lo, hi) {
    if (!this.ok) return;
    if (!this.sirenOsc) {
      const c = this.ctx;
      this.sirenOsc = c.createOscillator(); this.sirenOsc.type = 'triangle';
      this.sirenGain = c.createGain(); this.sirenGain.gain.value = 0;
      this.sirenOsc.connect(this.sirenGain); this.sirenGain.connect(this.master); this.sirenOsc.start();
    }
    const f = (lo || 650) + ((hi || 1100) - (lo || 650)) * (0.5 + 0.5 * Math.sin(t * 3.2));
    this.sirenOsc.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.03);
    this.sirenGain.gain.setTargetAtTime(amount * 0.07, this.ctx.currentTime, 0.1);
  }
};

/* ---------------- renderer, scene, camera, loop ---------------- */
G3.app = {
  renderer: null, scene: null, camera: null, state: 'title',
  onUpdate: null, onRender: null, last: 0, time: 0,
  init(opts) {
    opts = opts || {};
    const r = new THREE.WebGLRenderer({ antialias: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.setSize(innerWidth, innerHeight);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.outputEncoding = THREE.sRGBEncoding;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = opts.exposure || 0.95;
    const host = document.getElementById('app') || document.body;
    host.appendChild(r.domElement);
    // Soft vignette: darkens the edges so the centre of the picture draws the eye
    if (!document.getElementById('g3-vignette')) {
      const v = document.createElement('div');
      v.id = 'g3-vignette';
      v.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5;' +
        'background:radial-gradient(ellipse at 50% 45%,rgba(0,0,0,0) 55%,rgba(0,0,0,.35) 100%)';
      document.body.appendChild(v);
    }
    this.renderer = r;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(opts.sky || 0x9cc9ee);
    this.scene.fog = new THREE.Fog(opts.sky || 0x9cc9ee, opts.fogNear || 120, opts.fogFar || 700);
    this.camera = new THREE.PerspectiveCamera(opts.fov || 70, innerWidth / innerHeight, 0.1, opts.far || 1200);
    addEventListener('resize', () => {
      r.setSize(innerWidth, innerHeight);
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
    });
    return this;
  },
  start(update, render) {
    this.onUpdate = update; this.onRender = render;
    this.last = performance.now();
    requestAnimationFrame(t => this.frame(t));
  },
  frame(now) {
    requestAnimationFrame(t => this.frame(t));
    const dt = Math.min(0.05, (now - this.last) / 1000 || 0);
    this.last = now;
    if (this.state === 'play') { this.time += dt; if (this.onUpdate) this.onUpdate(dt); }
    else if (this.onUpdate && this.updateWhenPaused) this.onUpdate(dt * 0.2);
    if (this.onRender) this.onRender(dt);
    if (this.renderer && this.scene && this.camera) this.renderer.render(this.scene, this.camera);
    G3.input.endFrame();
  }
};

/* ---------------- UI: style, overlays, toasts ---------------- */
G3.ui = {
  css(text) {
    const st = document.createElement('style');
    st.textContent = text;
    document.head.appendChild(st);
  },
  base() {
    this.css(`
      html,body{margin:0;height:100%;overflow:hidden;background:#000;font-family:Arial,system-ui,sans-serif;color:#fff;user-select:none}
      #app{position:fixed;inset:0}#app canvas{display:block}
      .g3-hud{position:fixed;pointer-events:none;text-shadow:0 2px 6px #000}
      .g3-screen{position:fixed;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;text-align:center;background:rgba(4,6,12,.84);z-index:30;pointer-events:auto;padding:20px;box-sizing:border-box}
      .g3-screen h1{font:900 64px Impact,'Arial Narrow',Arial,sans-serif;margin:0 0 10px;letter-spacing:3px;background:linear-gradient(90deg,#7dff8a,#39e6c3,#ffd23a);-webkit-background-clip:text;background-clip:text;color:transparent}
      .g3-screen h2{font:900 44px Impact,Arial,sans-serif;margin:0 0 8px;color:#ff8a4d}
      .g3-screen p{font-size:17px;color:#cfd8e6;max-width:640px;line-height:1.5;margin:6px 16px}
      .g3-screen .keys{display:grid;grid-template-columns:auto auto;gap:4px 22px;text-align:left;margin:14px 0;font-size:15px}
      .g3-screen .keys b{color:#ffd23a}
      .g3-screen .stat{font:900 32px Impact,Arial,sans-serif;color:#7dff8a;margin:8px 0}
      .g3-btn{margin:8px;padding:12px 30px;font:900 19px Impact,Arial,sans-serif;letter-spacing:1px;background:#39e6c3;color:#06201a;border:0;border-radius:10px;cursor:pointer;box-shadow:0 6px 0 #1a8f7a}
      .g3-btn:active{transform:translateY(3px);box-shadow:0 3px 0 #1a8f7a}
      .g3-toast{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#000c;padding:9px 18px;border-radius:8px;font-size:19px;white-space:nowrap;display:none;pointer-events:none;z-index:20}
      .g3-bar{height:14px;background:#0009;border:2px solid #fff8;border-radius:8px;overflow:hidden}
      .g3-bar>div{height:100%;transition:width .15s}
    `);
  },
  // Full-screen panel. html = inner markup. Returns the element.
  screen(id, html) {
    const el = document.createElement('div');
    el.className = 'g3-screen';
    el.id = id;
    el.innerHTML = html;
    document.body.appendChild(el);
    return el;
  },
  show(el, on) { if (el) el.style.display = on ? 'flex' : 'none'; },
  hud(id, css, html) {
    const el = document.createElement('div');
    el.id = id;
    el.className = 'g3-hud';
    if (css) el.style.cssText = css;
    el.innerHTML = html || '';
    document.body.appendChild(el);
    return el;
  },
  toast(text, ms) {
    let el = document.getElementById('g3Toast');
    if (!el) { el = document.createElement('div'); el.id = 'g3Toast'; el.className = 'g3-toast'; document.body.appendChild(el); }
    el.textContent = text;
    el.style.display = 'block';
    clearTimeout(this.t);
    this.t = setTimeout(() => { el.style.display = 'none'; }, ms || 2200);
  }
};

/* ---------------- arcade integration ---------------- */
G3.score = function (n) {
  try { parent.postMessage({ xenScore: Math.floor(n) }, '*'); } catch (e) {}
};
// The arcade sends {xenQuit} when the player leaves. A game sets G3.quitScore to return its
// current score, and the library sends it so every game submits something before it closes.
addEventListener('message', e => {
  if (e.data && e.data.xenQuit && typeof G3.quitScore === 'function') {
    try { G3.score(G3.quitScore()); } catch (err) {}
  }
});
G3.premiumOk = function (gameId) {
  let u = 0;
  try { u = +localStorage.getItem('xen_premium_until') || 0; } catch (e) {}
  return u > Date.now();
};
// Shows the premium gate and stops loading the game.
G3.gate = function (title) {
  document.body.innerHTML = '<div style="position:fixed;inset:0;background:#0b0f18;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font:18px system-ui;text-align:center;padding:20px"><h1 style="font:900 40px Impact,Arial">' + title + '</h1><p>This game is premium. Redeem a code on the XEN GAMES arcade to play.</p></div>';
};
// Loads scripts one after another, then calls done().
G3.loadScripts = function (files, done) {
  let i = 0;
  const next = () => {
    if (i >= files.length) { done(); return; }
    const s = document.createElement('script');
    s.src = files[i++];
    s.onload = next;
    s.onerror = () => { const el = document.getElementById('g3Loading'); if (el) el.textContent = 'Could not load ' + s.src; };
    document.body.appendChild(s);
  };
  next();
};
// Standard page boot: premium gate, then load three.js and the game scripts.
// Call after three.js and lib.js are loaded: checks premium, then loads the game files.
G3.bootPage = function (title, gameFiles, go) {
  if (!G3.premiumOk()) { G3.gate(title); return; }
  G3.loadScripts(gameFiles, go);
};
