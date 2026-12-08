/* ==========================================================================
   PIT STOP RACER — race.js
   Game controller: title and track choice, race or time-trial modes, AI
   difficulty, the grid and countdown, lap counting and positions, damage from
   walls and bumps, the pit box (repair and nitro refill), camera, HUD and
   minimap, results and score reporting to the arcade.
   ========================================================================== */

RACE.Game = (function () {
  const G = {
    app: null, track: null, scene: null, scenery: null,
    cars: [], player: null, mode: 'race', diff: 'normal', trackIndex: 0,
    phase: 'title',        // title | countdown | race | results
    carIndex: 0, camMode: 'chase', orbitA: 0, lights: null, ghost: null, fx: null, lapsSeen: 0,
    countT: 0, clock: 0, pitT: 0, pitDone: 0,
    camPos: null, camLook: null, shake: 0,
    engine: null, lastBump: 0,
    els: {}, mini: null
  };
  const DIFF = { easy: 0.86, normal: 0.95, hard: 1.03 };
  // Tyre compounds: soft grips more but wears faster; hard is the reverse.
  const COMPOUNDS = {
    soft: { name: 'SOFT', grip: 1.12, wear: 1.8, color: 0xff3b3b },
    medium: { name: 'MEDIUM', grip: 1.0, wear: 1.0, color: 0xffd23a },
    hard: { name: 'HARD', grip: 0.9, wear: 0.6, color: 0xf5f5f5 }
  };
  // Garage: three car types with different handling.
  RACE.CARS = [
    { id: 'sprinter', name: 'SPRINTER', topSpeed: 78, accK: 1.06, gripBase: 6.9, turnK: 0.94, color: 0xffd23a, desc: 'fastest on the straights' },
    { id: 'gripper', name: 'GRIPPER', topSpeed: 70, accK: 1.0, gripBase: 9.4, turnK: 1.1, color: 0x39e6c3, desc: 'planted through corners' },
    { id: 'drifter', name: 'DRIFTER', topSpeed: 74, accK: 1.0, gripBase: 5.3, turnK: 1.25, color: 0xff5ad6, desc: 'loose and slidey, great for style' }
  ];
  const LANES = [-4.6, -1.5, 1.5, 4.6, 0, -3.1, 3.1];

  /* ---------------- screens and HUD ---------------- */
  function buildUI() {
    G3.ui.base();
    G3.ui.css(`
      .racer-track button{margin:6px}
      #rTop{left:16px;top:14px;font-size:22px;line-height:1.35;text-shadow:0 2px 6px #000}
      #rTop b{font:900 42px Impact,Arial,sans-serif;color:#ffd23a}
      #rSpeed{right:16px;bottom:16px;text-align:right;font:900 56px Impact,Arial,sans-serif}
      #rSpeed small{display:block;font:600 16px Arial,sans-serif;color:#cfd8e6}
      #rBars{left:16px;bottom:16px;width:260px}
      #rBars div.lbl{font-size:13px;color:#cfd8e6;margin-top:6px}
      #rCount{left:50%;top:38%;transform:translate(-50%,-50%);font:900 120px Impact,Arial,sans-serif;color:#fff;display:none}
      #rMsg{left:50%;top:18%;transform:translateX(-50%);font:900 30px Impact,Arial,sans-serif;color:#7dff8a;display:none;white-space:nowrap}
      #rMini{right:16px;top:14px;border:2px solid #fff8;border-radius:8px;background:#0008}
    `);
    const sel = G.track ? '' : '';
    G.els.title = G3.ui.screen('rTitle', `
      <h1>PIT STOP RACER</h1>
      <p>Three laps of arcade racing. Drift the corners, use the nitro on the straights, and pull into the pit box to repair damage and refill your nitro.</p>
      <div class="keys"><div><b>W / S</b></div><div>Throttle / brake or reverse</div>
        <div><b>A / D</b></div><div>Steer</div><div><b>Space</b></div><div>Handbrake (drift)</div>
        <div><b>Shift</b></div><div>Nitro</div><div><b>Esc</b></div><div>Pause</div></div>
      <div class="racer-track" id="rTracks"></div>
      <div class="racer-track" id="rCars"></div>
      <div class="racer-track" id="rPaint" style="margin-top:4px"></div>
      <div class="racer-track" id="rTyres" style="margin-top:4px"></div>
      <div id="rInfo" style="font-size:14px;color:#cfd8e6;margin-top:6px"></div>
      <div class="racer-track" id="rModes"></div>
      <div id="rBests" style="margin-top:10px;font-size:15px;color:#cfd8e6;line-height:1.6"></div>
      <button class="g3-btn" id="rReset" style="font-size:13px;padding:6px 14px;box-shadow:none;background:#5b6573;color:#fff">RESET BEST TIMES</button>
      <div class="racer-track" id="rDiffs"></div>
      <button class="g3-btn" id="rStart">START</button>`);
    G.els.title.style.overflowY = 'auto';
    G.els.title.style.justifyContent = 'flex-start';
    G.els.title.style.paddingTop = '14px';
    G.els.pause = G3.ui.screen('rPause', `<h1 style="font-size:54px">PAUSED</h1><button class="g3-btn" id="rResume">RESUME</button><button class="g3-btn" id="rSnd">SOUND: ON</button><button class="g3-btn" id="rAssist">ASSIST: OFF</button><button class="g3-btn" id="rQuit">BACK TO MENU</button><p style="font-size:14px">C switches the camera between chase and close.</p>`);
    G.els.results = G3.ui.screen('rResults', `<h2>RESULTS</h2><div class="stat" id="rResPos"></div><p id="rResText"></p><p id="rResList" style="font-size:14px"></p><div class="stat" id="rResScore"></div><button class="g3-btn" id="rAgain">RACE AGAIN</button><button class="g3-btn" id="rMenu">MENU</button>`);
    G.els.top = G3.ui.hud('rTop', null, '<div>POSITION <b id="rPos">-</b></div><div>LAP <b id="rLap">-</b></div><div>TIME <span id="rTime">0:00.00</span></div><div>BEST LAP <span id="rBest">-</span></div><div id="rSplit" style="font-size:17px;color:#cfd8e6"></div><div id="rDelta" style="font-size:19px;font-weight:900"></div>');
    G.els.speed = G3.ui.hud('rSpeed', null, '<span id="rKmh">0</span><small>km/h</small>');
    G.els.bars = G3.ui.hud('rBars', null, '<div class="lbl">NITRO</div><div class="g3-bar"><div id="rNitro" style="width:100%;background:linear-gradient(90deg,#1ab4ff,#7fe0ff)"></div></div><div class="lbl">DAMAGE</div><div class="g3-bar"><div id="rDmg" style="width:0%;background:linear-gradient(90deg,#ffd23a,#ff5b2e)"></div></div><div class="lbl">TYRES</div><div class="g3-bar"><div id="rTyre" style="width:100%;background:linear-gradient(90deg,#8c8c8c,#e8e8e8)"></div></div><div class="lbl" id="rPitTxt"></div>');
    G.els.rank = G3.ui.hud('rRank', 'right:16px;top:232px;font-size:15px;line-height:1.7;text-align:right;text-shadow:0 2px 6px #000', '');
    G.els.count = G3.ui.hud('rCount', null, '');
    G.els.count.id = 'rCount';
    G.els.msg = G3.ui.hud('rMsg', null, '');
    G.els.msg.id = 'rMsg';
    const mc = document.createElement('canvas');
    mc.id = 'rMini'; mc.width = 200; mc.height = 200; mc.style.width = '200px'; mc.style.height = '200px';
    mc.className = 'g3-hud';
    document.body.appendChild(mc);
    G.mini = mc.getContext('2d');
    G.els.miniCv = mc;
    // Title choices.
    const tr = document.getElementById('rTracks');
    RACE.TRACKS.forEach((t, i) => {
      const b = document.createElement('button');
      b.className = 'g3-btn'; b.style.fontSize = '15px'; b.style.padding = '9px 16px';
      b.textContent = t.name;
      b.onclick = e => { e.stopPropagation(); G.trackIndex = i; mark(tr, b); G.showInfo(); };
      tr.appendChild(b);
      if (i === 0) mark(tr, b);
    });
    const tyr = document.getElementById('rTyres');
    ['soft', 'medium', 'hard'].forEach(k => {
      const b = document.createElement('button');
      b.className = 'g3-btn'; b.style.fontSize = '14px'; b.style.padding = '8px 14px';
      b.textContent = COMPOUNDS[k].name + ' TYRES';
      b.onclick = e => { e.stopPropagation(); G.compound = k; mark(tyr, b); };
      tyr.appendChild(b);
      if (k === 'medium') mark(tyr, b);
    });
    G.compound = 'medium';
    const pr = document.getElementById('rPaint');
    [0xffd23a, 0xe53935, 0x1e88e5, 0x43a047, 0xf5f5f5, 0x8e24aa].forEach(col => {
      const b = document.createElement('button');
      b.className = 'g3-btn'; b.style.width = '46px'; b.style.height = '34px'; b.style.padding = '0'; b.style.margin = '4px';
      b.style.background = '#' + new THREE.Color(col).getHexString();
      b.style.boxShadow = '0 4px 0 #0008';
      b.onclick = e => { e.stopPropagation(); G.paint = col; };
      pr.appendChild(b);
    });
    const info = document.getElementById('rInfo');
    const cr = document.getElementById('rCars');
    RACE.CARS.forEach((cd, i) => {
      const b = document.createElement('button');
      b.className = 'g3-btn'; b.style.fontSize = '15px'; b.style.padding = '9px 16px';
      b.textContent = cd.name + ' · ' + cd.desc;
      b.onclick = e => { e.stopPropagation(); G.carIndex = i; mark(cr, b); };
      cr.appendChild(b);
      if (i === 0) mark(cr, b);
    });
    const md = document.getElementById('rModes');
    [['race', 'RACE vs 5 AI'], ['trial', 'TIME TRIAL']].forEach(([k, label]) => {
      const b = document.createElement('button');
      b.className = 'g3-btn'; b.style.fontSize = '15px'; b.style.padding = '9px 16px'; b.textContent = label;
      b.onclick = e => { e.stopPropagation(); G.mode = k; mark(md, b); };
      md.appendChild(b);
      if (k === 'race') mark(md, b);
    });
    const df = document.getElementById('rDiffs');
    [['easy', 'EASY AI'], ['normal', 'NORMAL AI'], ['hard', 'HARD AI']].forEach(([k, label]) => {
      const b = document.createElement('button');
      b.className = 'g3-btn'; b.style.fontSize = '15px'; b.style.padding = '9px 16px'; b.textContent = label;
      b.onclick = e => { e.stopPropagation(); G.diff = k; mark(df, b); };
      df.appendChild(b);
      if (k === 'normal') mark(df, b);
    });
    document.getElementById('rStart').onclick = e => { e.stopPropagation(); G.startRace(); };
    document.getElementById('rReset').onclick = e => {
      e.stopPropagation();
      try {
        for (const t of RACE.TRACKS) for (const m of ['race', 'trial']) localStorage.removeItem('g3_racer_best_' + t.id + '_' + m);
        for (const t of RACE.TRACKS) for (const cd of RACE.CARS) for (const m of ['race', 'trial']) localStorage.removeItem('g3_ghost_' + t.id + '_' + m + '_' + cd.id);
      } catch (err) {}
      G.refreshBests();
    };
    document.getElementById('rResume').onclick = e => { e.stopPropagation(); G.resume(); };
    document.getElementById('rQuit').onclick = e => { e.stopPropagation(); G.toMenu(); };
    document.getElementById('rAssist').onclick = e => {
      e.stopPropagation();
      G.assist = !G.assist;
      e.target.textContent = 'ASSIST: ' + (G.assist ? 'ON' : 'OFF');
    };
    document.getElementById('rSnd').onclick = e => {
      e.stopPropagation();
      G.soundOn = !G.soundOn;
      if (G3.audio.master) G3.audio.master.gain.value = G.soundOn ? 0.55 : 0;
      e.target.textContent = 'SOUND: ' + (G.soundOn ? 'ON' : 'OFF');
    };
    G.soundOn = true;
    document.getElementById('rAgain').onclick = e => { e.stopPropagation(); G.startRace(); };
    document.getElementById('rMenu').onclick = e => { e.stopPropagation(); G.toMenu(); };
  }
  function mark(group, btn) {
    for (const c of group.children) c.style.background = '#39e6c3';
    btn.style.background = '#ffd23a';
  }
  const hudShow = (el, on) => { if (el) el.style.display = on ? 'block' : 'none'; };

  /* ---------------- track and cars ---------------- */
  function clearScene() {
    const s = G.app.scene;
    for (let i = s.children.length - 1; i >= 0; i--) {
      const c = s.children[i];
      s.remove(c);
    }
  }
  function loadTrack() {
    const def = RACE.TRACKS[G.trackIndex];
    clearScene();
    G.track = new RACE.Track(def);
    G.track.build(G.app.scene);
    G.scenery = new RACE.Scenery(G.track, G.app.scene);
    G.fx = new RACE.FX(G.app.scene);
    G.rain = new RACE.Rain(G.app.scene);
    G.hazards = new RACE.Hazards(G.app.scene, G.track, def.seed);
    G.crew = new RACE.Crew(G.app.scene, G.scenery.pit);
    buildLights();
    G.track.minimapPath(200, 14);
    // Pre-render the track outline on the minimap.
    const oc = document.createElement('canvas'); oc.width = oc.height = 200;
    const og = oc.getContext('2d');
    og.strokeStyle = '#ffffff'; og.lineWidth = 6; og.lineJoin = 'round';
    og.beginPath();
    G.track.pts.forEach((p, i) => { const q = G.track.toMini(p.x, p.z); if (i === 0) og.moveTo(q.x, q.y); else og.lineTo(q.x, q.y); });
    og.closePath(); og.stroke();
    og.strokeStyle = '#ff7a1a'; og.lineWidth = 2; og.stroke();
    G.miniBase = oc;
  }
  // Start lights on the gantry: five lamps that light up one by one, then go green.
  function buildLights() {
    const t = G.track, st = t.start;
    const g = new THREE.Group();
    const rx = Math.cos(st.h), rz = -Math.sin(st.h);
    G.lights = [];
    for (let k = 0; k < 5; k++) {
      const off = (k - 2) * 1.5;
      const m = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff1a1a, emissiveIntensity: 0 });
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), m);
      lamp.position.set(st.x + rx * off, 7.4, st.z + rz * off);
      g.add(lamp);
      G.lights.push(m);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(t.width * 0.75, 0.9, 0.4), new THREE.MeshStandardMaterial({ color: 0x15171b }));
    bar.position.set(st.x, 7.4, st.z);
    bar.rotation.y = st.h;
    g.add(bar);
    G.app.scene.add(g);
    G.lightGroup = g;
  }
  function setLights(stage) {
    if (!G.lights) return;
    G.lights.forEach((m, k) => {
      const on = stage === 'go' ? false : k < stage;
      m.emissiveIntensity = on ? 2.2 : 0;
      m.color.setHex(on ? 0xff3030 : 0x330000);
    });
    if (stage === 'go' && G.lightGroup) {
      G.lights.forEach(m => { m.emissive.setHex(0x20ff60); m.color.setHex(0x20ff60); m.emissiveIntensity = 2.0; });
    }
  }

  function spawnCars() {
    for (const old of G.cars || []) G.app.scene.remove(old.mesh.root);
    G.cars = [];
    const t = G.track;
    const raceMode = G.mode === 'race';
    const count = raceMode ? 6 : 1;
    const pace = DIFF[G.diff] || 0.95;
    for (let k = 0; k < count; k++) {
      const gap = 7 + k * 8.5;
      const lane = k === 0 ? 0 : LANES[k % LANES.length];
      const p = t.at(-gap, lane);
      const player = k === 0;
      const cd = RACE.CARS[G.carIndex] || RACE.CARS[0];
      const car = new RACE.Car({
        track: t, scene: G.app.scene, player: player, name: player ? 'YOU' : 'AI ' + k,
        color: player ? (G.paint || cd.color) : RACE.PAINTS[k % RACE.PAINTS.length],
        ai: player ? null : { lane: lane, pace: pace * (0.97 + Math.random() * 0.06), phase: Math.random() * 6 },
        x: p.x, z: p.z, h: p.h
      });
      const q = t.query(car.x, car.z);
      car.lastS = q.s; car.hint = q.i; car.laps = -1; car.s = q.s; car.off = q.off;
      car.totalLaps = 3;
      car.damage = 0; car.dmgF = 1; car.pitStops = 0;
      car.others = G.cars;
      if (player) {
        const comp = COMPOUNDS[G.compound] || COMPOUNDS.medium;
        car.topSpeed = cd.topSpeed; car.accK = cd.accK; car.gripBase = cd.gripBase * comp.grip; car.turnK = cd.turnK;
        car.wearK = comp.wear;
      }
      G.cars.push(car);
    }
    G.player = G.cars[0];
    G.camPos = null;
  }

  /* ---------------- flow ---------------- */
  G.startRace = function () {
    G3.audio.init();
    if (!G.track || G.loadedIndex !== G.trackIndex) { loadTrack(); G.loadedIndex = G.trackIndex; }
    spawnCars();
    G.fx.clear();
    G.ghost = new RACE.Ghost(G.app.scene, RACE.TRACKS[G.trackIndex].id + '_' + G.mode + '_' + (RACE.CARS[G.carIndex] || RACE.CARS[0]).id);
    G.lapsSeen = 0;
    G.lastSec = 0; G.secT1 = 0; G.secT2 = 0;
    try {
      if (!localStorage.getItem('g3_racer_seen')) {
        localStorage.setItem('g3_racer_seen', '1');
        setTimeout(() => G3.ui.toast('Hold Space to drift through corners. Pull into the pit box when damaged.', 5000), 4000);
      }
    } catch (e) {}
    G.rainOn = RACE.TRACKS[G.trackIndex].id === 'coast';
    G.stats = new RACE.Stats();
    G.engines = new RACE.EngineBank();
    G.bestBefore = G.loadBest();
    G.jumpWarn = false;
    setLights(0);
    if (G.rainOn) msg('RAIN - grip is low');
    G.phase = 'countdown';
    G.countT = 3.6;
    G.clock = 0;
    G.pitDone = 0;
    G.pitT = 0;
    G.shake = 0;
    G3.app.state = 'play';
    G3.ui.show(G.els.title, false);
    G3.ui.show(G.els.pause, false);
    G3.ui.show(G.els.results, false);
    hudShow(G.els.top, true); hudShow(G.els.speed, true); hudShow(G.els.bars, true); hudShow(G.els.miniCv, true); hudShow(G.els.rank, G.mode === 'race');
    if (!G.engine) G.engine = G3.audio.engine(42);
    G3.audio.init();
    G.bestBefore = G.loadBest();
    G.msgT = 0;
    G.pitSpeedWarn = false;
  };
  G.resume = function () { G3.app.state = 'play'; G3.ui.show(G.els.pause, false); };
  G.pause = function () { if (G.phase === 'countdown' || G.phase === 'race') { G3.app.state = 'paused'; G3.ui.show(G.els.pause, true); } };
  // Best times for every track in the current mode, shown on the title screen.
  G.showInfo = function () {
    const el = document.getElementById('rInfo');
    if (!el) return;
    const t = RACE.TRACKS[G.trackIndex];
    const len = G.track && G.loadedIndex === G.trackIndex ? G.track.length : 0;
    el.textContent = t.name + (len ? ' · ' + (len / 1000).toFixed(2) + ' km' : '') + ' · ' + (G.track && G.loadedIndex === G.trackIndex ? G.track.corners + ' corners' : '') + ' · 3 laps';
  };
  G.refreshBests = function () {
    const el = document.getElementById('rBests');
    if (!el) return;
    const rows = RACE.TRACKS.map(t => {
      let v = 0;
      try { v = +localStorage.getItem('g3_racer_best_' + t.id + '_' + G.mode) || 0; } catch (e) {}
      return t.name + ': ' + (v ? fmt(v) : 'no time yet');
    });
    let earned = [];
    try { earned = JSON.parse(localStorage.getItem('g3_racer_badges') || '[]'); } catch (e) {}
    el.textContent = 'Best race times (' + (G.mode === 'race' ? 'race' : 'time trial') + ') — ' + rows.join('   ·   ') + (earned.length ? '   ·   Badges: ' + earned.join(', ') : '');
  };
  G.toMenu = function () {
    G.phase = 'title'; G3.app.state = 'title';
    G3.ui.show(G.els.pause, false); G3.ui.show(G.els.results, false); G3.ui.show(G.els.title, true);
    hudShow(G.els.top, false); hudShow(G.els.speed, false); hudShow(G.els.bars, false); hudShow(G.els.miniCv, false); hudShow(G.els.rank, false);
    G.refreshBests();
    hudShow(G.els.count, false); hudShow(G.els.msg, false);
  };

  G.loadBest = function () {
    try { return +localStorage.getItem('g3_racer_best_' + RACE.TRACKS[G.trackIndex].id + '_' + G.mode) || 0; } catch (e) { return 0; }
  };
  G.saveBest = function (t) {
    try { const k = 'g3_racer_best_' + RACE.TRACKS[G.trackIndex].id + '_' + G.mode; const b = +localStorage.getItem(k) || 0; if (!b || t < b) localStorage.setItem(k, String(t)); } catch (e) {}
  };

  // Positions: cars sorted by progress around the lap count.
  function computePositions() {
    const sorted = G.cars.slice().sort((a, b) => b.prog - a.prog);
    sorted.forEach((c, i) => { c.place = i + 1; });
    return sorted;
  }

  // Badges: earned on a finished race, kept per browser.
  function badgesFor(p, stats, pos, total) {
    const out = [];
    if (p.wallHits === 0) out.push('CLEAN RACE');
    if (pos === 1) out.push('WINNER');
    if (stats && stats.driftT >= 8) out.push('DRIFT KING');
    if (stats && stats.topSpeed * 3.6 >= 250) out.push('SPEED DEMON');
    if (G.bestBefore && total < G.bestBefore) out.push('NEW BEST');
    if (p.pitStops === 0 && G.mode === 'race') out.push('NO PIT STOP');
    try {
      const all = JSON.parse(localStorage.getItem('g3_racer_badges') || '[]');
      for (const b of out) if (all.indexOf(b) < 0) all.push(b);
      localStorage.setItem('g3_racer_badges', JSON.stringify(all));
    } catch (e) {}
    return out;
  }

  function finishRace() {
    G.phase = 'results';
    const p = G.player;
    const total = p.finishT || G.clock;
    const pos = p.place;
    const pts = [1000, 750, 550, 400, 250, 150];
    let score = 0;
    if (G.mode === 'race') score = (pts[Math.min(5, pos - 1)] || 80) + Math.max(0, 300 - total) * 12;
    else score = Math.max(0, 400 - total) * 15;
    score = Math.round(score);
    if (G.mode === 'race' || total < 1e8) G.saveBest(total);
    G.badges = badgesFor(p, G.stats, pos, total);
    G.lastScore = score;
    G.lastPos = pos;
    G.lastTotal = total;
    G.resultsT = 1.2;
    G.orbitA = 0;
    // Victory: confetti over the car and a short fanfare when you finish first.
    if (pos === 1 && G.mode === 'race') {
      const cols = [0xff3b3b, 0xffd23a, 0x39e6c3, 0x1e88e5, 0xff5ad6, 0xffffff];
      for (let i = 0; i < 90; i++) {
        const c = new THREE.Color(cols[i % cols.length]);
        G.fx.spawn(p.x + (Math.random() - 0.5) * 6, 8 + Math.random() * 6, p.z + (Math.random() - 0.5) * 6,
          (Math.random() - 0.5) * 5, -1 - Math.random() * 2, (Math.random() - 0.5) * 5, 3.5 + Math.random(), 1.4,
          c.r, c.g, c.b, 2.5, 0.8);
      }
      [523, 659, 784, 1046].forEach((f, i) => G3.audio.tone(f, 0.35, 0.22, 'square', null, i * 0.16));
    }
    if (G.ghost) G.ghost.mesh.visible = false;
  }
  function showResults() {
    const p = G.player;
    G3.app.state = 'results';
    document.getElementById('rResPos').textContent = G.mode === 'race' ? 'POSITION ' + G.lastPos + ' / ' + G.cars.length : 'TIME TRIAL';
    document.getElementById('rResText').textContent = 'Race time ' + fmt(G.lastTotal) + '  ·  best lap ' + (p.bestLap ? fmt(p.bestLap) : '-') + '  ·  wall hits ' + p.wallHits + '  ·  pit stops ' + p.pitStops;
    const st = G.stats;
    const stats = st ? ' · top ' + Math.round(st.topSpeed * 3.6) + ' km/h · average ' + Math.round(st.avg() * 3.6) + ' km/h · drifting ' + st.driftT.toFixed(1) + ' s' : '';
    document.getElementById('rResText').textContent += stats;
    document.getElementById('rResText').textContent += G.badges && G.badges.length ? '  ·  Badges: ' + G.badges.join(', ') : '';
    const laps = (p.lapTimes || []).map((t, i) => 'L' + (i + 1) + ' ' + fmt(t)).join('   ');
    document.getElementById('rResText').textContent += laps ? '\n' + laps : '';
    const list = (G.standings || []).map((c, i) => (i + 1) + '. ' + c.name + (c.finished ? ' (finished)' : '')).join('   ');
    document.getElementById('rResList').textContent = G.mode === 'race' ? list : '';
    document.getElementById('rResScore').textContent = 'Score ' + G.lastScore.toLocaleString();
    G3.ui.show(G.els.results, true);
    G3.score(G.lastScore);
    hudShow(G.els.count, false);
  }

  function fmt(t) {
    if (!t && t !== 0) return '-';
    const m = Math.floor(t / 60), s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2);
  }

  /* ---------------- update ---------------- */
  G.update = function (dt) {
    if (!G.track || !G.cars.length) return;
    const I = G3.input;
    if (I.wasPressed('escape') && G.phase !== 'results') { G.pause(); return; }
    if (G.phase === 'results') {
      G.resultsT -= dt;
      if (G.resultsT <= 0 && G3.app.state !== 'results') showResults();
      return;
    }
    if (G.phase === 'countdown') {
      const before = Math.ceil(G.countT);
      G.countT -= dt;
      const now = Math.ceil(G.countT);
      if (now !== before && now > 0) G3.audio.tone(520, 0.12, 0.25, 'square');
      const elapsed = 3.6 - G.countT;
      setLights(G.countT > 0 ? Math.min(5, Math.floor(elapsed / 0.6)) : 'go');
      hudShow(G.els.count, false);
      if (G.countT <= 0 && !G.goDone) { G.goDone = true; G3.audio.tone(980, 0.3, 0.3, 'square'); }
      if (G.countT <= -1.2) {
        G.phase = 'race'; G.goDone = false;
        if (G.jumpWarn) { G.clock += 3; msg('JUMP START  +3s'); } else msg('GO!');
      }
      if (I.isDown('w') || I.isDown('arrowup')) G.jumpWarn = G.jumpWarn || G.countT > 0.05;
    }
    if (I.wasPressed('c') && G.phase !== 'results') G.camMode = G.camMode === 'chase' ? 'close' : 'chase';
    if (G.phase === 'race') G.clock += dt;
    // Inputs.
    const frozen = G.phase === 'countdown';
    const thr = !frozen && (I.isDown('w') || I.isDown('arrowup')) ? 1 : 0;
    const brk = I.isDown('s') || I.isDown('arrowdown') ? 1 : 0;
    // Positive steer turns the car to its left (the physics convention), so A steers left and D steers right.
    let steer = (I.isDown('a') || I.isDown('arrowleft') ? 1 : 0) - (I.isDown('d') || I.isDown('arrowright') ? 1 : 0);
    // Steering assist: with no steer input, gently turn the car back toward the racing line.
    if (G.assist && steer === 0 && G.player && G.player.off !== undefined && Math.abs(G.player.off) > G.track.width / 2 - 1) {
      const ahead = G.track.at(G.player.s + 18, 0);
      const err = G3.angDiff(G.player.h, Math.atan2(ahead.x - G.player.x, ahead.z - G.player.z));
      steer = G3.clamp(err * 1.4, -0.6, 0.6);
    }
    const hb = I.isDown(' ');
    const nitro = I.isDown('shift') && G.player.nitro > 0 && !frozen;
    // Step all cars.
    for (const c of G.cars) {
      c.clock = G.clock;
      c.dmgF = 1 - Math.min(0.55, c.damage / 200);
      if (c.isPlayer) {
        c.nitroOn = nitro;
        c.step(dt, { throttle: thr, brake: brk, steer: steer, hb: hb, nitro: nitro });
        c.steerNow = steer;
        if (!G.player.nitroOn && G.player.nitro < 1) G.player.nitro = Math.min(1, G.player.nitro + dt * 0.02);
      } else {
        if (frozen) { c.vf = 0; c.vr = 0; c.sync(dt, 0, false); }
        else c.step(dt, null);
      }
    }
    if (G.phase === 'race' || G.phase === 'countdown') G.fx.update(dt, G.cars);
    // Weather, pit crew, AI engines and statistics.
    G.rain.target = G.rainOn ? 0.85 : 0;
    // Tyres wear with sliding and speed; worn tyres grip less until the next pit stop.
    const pt = G.player;
    if (G.phase === 'race' && pt) pt.tyre = Math.max(0.2, pt.tyre - dt * (0.0009 * Math.abs(pt.vf) + 0.02 * (pt.skid || 0)) * (pt.wearK || 1));
    for (const c of G.cars) c.tyreK = c.isPlayer ? (0.7 + 0.3 * pt.tyre) : 1;
    for (const c of G.cars) c.gripMul = (G.rainOn ? 0.74 : 1) * (c.hazT > 0 ? 0.4 : 1) * (c.tyreK || 1);
    if (G.phase !== 'title' && G.hazards) G.hazards.update(dt, G.cars, G.fx, () => msg('OIL! grip gone'));
    G.rain.update(dt, G.player.x, G.player.z);
    G.crew.update(dt, G.pitT > 0, G.clock);
    if (G.phase === 'race') { G.engines.update(G.cars, G.player); G.stats.update(dt, G.player); }
    // Collisions between cars.
    for (let i = 0; i < G.cars.length; i++) for (let j = i + 1; j < G.cars.length; j++) {
      const a = G.cars[i], b = G.cars[j];
      if (RACE.bump(a, b)) {
        if (a.isPlayer || b.isPlayer) { G.shake = Math.max(G.shake, 0.4); const p = a.isPlayer ? a : b; p.damage = Math.min(100, p.damage + 2); G3.audio.noise(0.2, 900, 0.8, 0.5); }
      }
    }
    // Damage from wall hits.
    for (const c of G.cars) {
      if (c.wallHits !== c.lastWallHits) {
        const n = c.wallHits - (c.lastWallHits || 0);
        c.damage = Math.min(100, c.damage + 4 * n);
        c.lastWallHits = c.wallHits;
        G.fx.sparks(c.x, 0.9, c.z, 16);
        if (c.isPlayer) { G.shake = Math.max(G.shake, 0.6); G3.audio.noise(0.25, 700, 0.6, 0.7, 'lowpass'); }
      }
    }
    // Pit box: slow down inside the zone to repair and refill.
    const pit = G.scenery.pit;   // pit box position on the track
    const ds = Math.abs(G.player.s - pit.s);
    const dsWrap = Math.min(ds, G.track.length - ds);
    if (G.phase === 'race' && dsWrap < 9 && G.player.laps >= 0 && G.player.vf < 14 && G.pitT <= 0 && G.player.pitLapDone !== G.player.laps) {
      G.pitT = 2.2;
      G.player.pitLapDone = G.player.laps;
      G.player.pitStops++;
      G.clock += 3;
      msg('PIT STOP  +3s');
    }
    if (G.pitT > 0) {
      G.pitT -= dt;
      if (G.pitT <= 0) {
        G.player.damage = 0; G.player.nitro = 1; G.player.tyre = 1;
        G3.audio.tone(660, 0.12, 0.2, 'sine'); G3.audio.tone(990, 0.2, 0.2, 'sine', null, 0.12);
        msg('REPAIRED');
      }
    }
    // Ghost: record the lap in progress, replay the best lap, and keep the best one.
    if (G.phase === 'race' && G.ghost) {
      const lapT = G.clock - G.player.lapStart;
      G.ghost.record(dt, lapT, G.player);
      G.ghost.playback(lapT);
      if (G.player.lapTimes.length > G.lapsSeen) {
        G.lapsSeen = G.player.lapTimes.length;
        const lt = G.player.lapTimes[G.lapsSeen - 1];
        G.ghost.lapDone(lt);
        const ghostBest = G.ghost.bestTime;
        msg('LAP ' + G.lapsSeen + '  ' + fmt(lt) + (ghostBest && lt <= ghostBest ? '  (best)' : ''));
      }
    }
    // Track limits: staying off the road for more than 2.5 s costs 2 seconds.
    if (G.phase === 'race' && G.player) {
      const pl = G.player;
      if (!pl.onRoad && !pl.finished) {
        G.offT = (G.offT || 0) + dt;
        if (G.offT > 2.5 && !G.offWarned) { G.offWarned = true; G.clock += 2; msg('TRACK LIMITS  +2s'); }
      } else { G.offT = 0; G.offWarned = false; }
    }
    // Race positions and finish.
    const sorted = computePositions();
    G.standings = sorted;
    // Speeding through the pit lane costs two seconds.
    if (G.phase === 'race' && dsWrap < 9 && G.player.vf > 25 && !G.pitSpeedWarn) { G.pitSpeedWarn = true; G.clock += 2; msg('PIT LANE SPEEDING  +2s'); }
    if (dsWrap > 30) G.pitSpeedWarn = false;
    if (G.phase === 'race' && G.player.finished) finishRace();
    if (G.phase === 'race' && G.mode === 'trial' && G.player.finished) finishRace();
    // Results when everyone who matters is done.
    G.updateHud(dt, sorted);
    // Engine sound for the player.
    G.engine.setRpm(true, G.player.vf / 80, thr);
    if (G.player.boostT > 0 && !G.boostSnd) { G3.audio.noise(0.4, 1500, 1, 0.25, 'bandpass'); G.boostSnd = true; }
    if (G.player.boostT <= 0) G.boostSnd = false;
    G.msgT -= dt;
    if (G.msgT <= 0) hudShow(G.els.msg, false);
  };

  function msg(text) {
    G.els.msg.textContent = text;
    hudShow(G.els.msg, true);
    G.msgT = 1.6;
  }

  G.updateHud = function (dt, sorted) {
    const p = G.player;
    const pos = p.place;
    document.getElementById('rPos').textContent = G.mode === 'race' ? pos + ' / ' + G.cars.length : '-';
    // Sector splits: the lap is cut into thirds of its distance.
    if (G.phase === 'race') {
      const L = G.track.length, sec = Math.floor(p.s / (L / 3));
      const since = G.clock - p.lapStart;
      if (sec !== G.lastSec && p.laps >= 0) {
        if (sec === 1 && G.lastSec === 0) G.secT1 = since;
        if (sec === 2 && G.lastSec === 1) G.secT2 = since;
        G.lastSec = sec;
      }
      if (sec === 0 && G.lastSec === 2) G.lastSec = 0;
      G.splitText = G.lastSec >= 1 && G.secT1 ? 'S1 ' + G.secT1.toFixed(1) : '';
      if (G.lastSec >= 2 && G.secT2) G.splitText += '  S2 ' + G.secT2.toFixed(1);
      const gt = G.ghost && G.ghost.bestTime ? G.ghost.timeAtS(p.s) : null;
      G.deltaText = gt === null ? '' : (since - gt >= 0 ? '+' : '') + (since - gt).toFixed(2) + ' vs ghost';
      G.deltaCol = gt !== null && since - gt <= 0 ? '#7dff8a' : '#ff8a8a';
    }
    document.getElementById('rSplit').textContent = G.splitText || '';
    document.getElementById('rDelta').textContent = G.deltaText || '';
    document.getElementById('rDelta').style.color = G.deltaCol || '#fff';
    const lap = Math.max(1, Math.min(3, p.lap || 1));
    document.getElementById('rLap').textContent = lap + ' / 3';
    // Flash the lap counter whenever a new lap starts.
    if (G.lastLapShown !== undefined && lap !== G.lastLapShown) G.lapFlash = 0.9;
    G.lastLapShown = lap;
    G.lapFlash = Math.max(0, (G.lapFlash || 0) - dt);
    document.getElementById('rLap').style.color = G.lapFlash > 0 ? '#7dff8a' : '#fff';
    document.getElementById('rLap').style.transform = G.lapFlash > 0 ? 'scale(1.25)' : 'scale(1)';
    document.getElementById('rLap').style.display = 'inline-block';
    document.getElementById('rTime').textContent = fmt(G.clock);
    document.getElementById('rBest').textContent = p.bestLap ? fmt(p.bestLap) : '-';
    document.getElementById('rKmh').textContent = Math.max(0, Math.round(p.vf * 3.6));
    document.getElementById('rNitro').style.width = Math.round(p.nitro * 100) + '%';
    document.getElementById('rDmg').style.width = Math.round(p.damage) + '%';
    document.getElementById('rTyre').style.width = Math.round(p.tyre * 100) + '%';
    const pitS = G.scenery && G.scenery.pit ? G.scenery.pit.s : 0;
    let aheadPit = (pitS - p.s + G.track.length) % G.track.length;
    document.getElementById('rPitTxt').textContent = G.pitT > 0 ? 'IN THE PIT BOX...' : (p.damage > 60 ? (aheadPit < 400 ? 'Damaged: pit box in ' + Math.round(aheadPit) + ' m' : 'Damaged: head for the pit box') : (p.onRoad ? '' : 'OFF TRACK'));
    // Standings panel.
    if (G.mode === 'race' && G.els.rank) {
      G.els.rank.innerHTML = sorted.map((c, i) => `<div style="color:${c.isPlayer ? '#ffd23a' : '#fff'};font-weight:${c.isPlayer ? 900 : 400}">${i + 1}. ${c.name}</div>`).join('');
    }
    // Minimap.
    const m = G.mini;
    m.clearRect(0, 0, 200, 200);
    m.fillStyle = 'rgba(0,0,0,0.45)'; m.fillRect(0, 0, 200, 200);
    if (G.miniBase) m.drawImage(G.miniBase, 0, 0);
    for (const c of G.cars) {
      const q = G.track.toMini(c.x, c.z);
      m.fillStyle = c.isPlayer ? '#ffd23a' : '#' + new THREE.Color(c.color).getHexString();
      m.beginPath(); m.arc(q.x, q.y, c.isPlayer ? 5 : 4, 0, G3.TAU); m.fill();
      if (c.isPlayer) { m.strokeStyle = '#000'; m.lineWidth = 2; m.stroke(); }
    }
    // Camera.
    updateCamera(dt);
  };

  function updateCamera(dt) {
    const p = G.player;
    const sp = Math.abs(p.vf);
    const close = G.camMode === 'close';
    const back = close ? 5.4 + Math.min(2, sp * 0.03) : 8.5 + Math.min(3, sp * 0.05);
    const hgt = close ? 2.2 : 3.3;
    const fx = Math.sin(p.h), fz = Math.cos(p.h);
    let tx = p.x - fx * back, tz = p.z - fz * back, ty = hgt;
    if (G.phase === 'results') {
      // After the finish the camera circles the car.
      G.orbitA += dt * 0.5;
      tx = p.x + Math.cos(G.orbitA) * 11; tz = p.z + Math.sin(G.orbitA) * 11; ty = 3.2;
    }
    if (!G.camPos) { G.camPos = new THREE.Vector3(tx, ty, tz); G.camLook = new THREE.Vector3(p.x, 1, p.z); }
    const k = 1 - Math.exp(-7 * dt);
    G.camPos.x += (tx - G.camPos.x) * k;
    G.camPos.y += (ty - G.camPos.y) * k;
    G.camPos.z += (tz - G.camPos.z) * k;
    G.camLook.x += (p.x + fx * 6 - G.camLook.x) * k;
    G.camLook.z += (p.z + fz * 6 - G.camLook.z) * k;
    G.camLook.y = 1.2;
    G.shake = Math.max(0, G.shake - dt * 2.2);
    const cam = G.app.camera;
    cam.position.copy(G.camPos);
    if (G.shake > 0) cam.position.add(new THREE.Vector3((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake, 0));
    cam.lookAt(G.camLook);
    const fov = (close ? 74 : 66) + Math.min(16, sp * 0.14) + (p.boostT > 0 ? 6 : 0);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = G3.damp(cam.fov, fov, 4, dt); cam.updateProjectionMatrix(); }
    // Keep the sun following the car so shadows stay near the action.
    if (G.scenery) { G.scenery.sun.position.set(p.x + 180, 260, p.z + 120); G.scenery.sun.target.position.set(p.x, 0, p.z); G.scenery.sun.target.updateMatrixWorld(); }
  }

  /* ---------------- boot ---------------- */
  G.boot = function () {
    G.app = G3.app.init({ sky: 0xbfe0f5, fog: 0xbfe0f5, fov: 66, far: 1400, fogNear: 380, fogFar: 1100 });
    buildUI();
    VS_RACE_EVENTS.wall = v => { G3.audio.noise(0.18, 800, 0.8, Math.min(0.6, 0.15 + v * 0.02), 'lowpass'); };
    VS_RACE_EVENTS.pad = () => { G3.audio.tone(300, 0.5, 0.2, 'sawtooth', 1200); };
    // Initial scene so the title screen has a backdrop.
    loadTrack();
    G.loadedIndex = G.trackIndex;
    spawnCars();
    G.app.state = 'title';
    G.phase = 'title';
    G.app.onUpdate = G.update;
    G.app.onRender = () => {};
    G.app.updateWhenPaused = false;
    G.app.start(G.update, () => {});
    // Title camera: orbit the track.
    G.orbit = 0;
    const orbitTick = (dt) => {
      if (G.phase !== 'title') return;
      G.orbit += dt * 0.08;
      const r = G.track.def.radius * 0.6;
      const cam = G.app.camera;
      cam.position.set(Math.cos(G.orbit) * r, 60, Math.sin(G.orbit) * r);
      cam.lookAt(0, 0, 0);
    };
    G.app.onRender = dt => { orbitTick(dt); if (G.phase === 'title') hudShow(G.els.miniCv, false); };
    G.toMenu();
  };

  return G;
})();
