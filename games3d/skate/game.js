/* ==========================================================================
   SKATE PARK — game.js
   The session controller. Reads the keys, steps the skater and turns its
   events into score: landings (with the trick book), rail links, grinds,
   manuals, combos and challenge bonuses. Modes set the length and whether
   the score goes to the arcade. Big landings slow time briefly and shake
   the camera; the crowd cheers. P opens a photo mode with a free orbit.
   At the end: trophies, the score history and lifetime totals update.
   ========================================================================== */

SK.BEST_KEY = 'g3_skate_best';

SK.Game = function (app) {
  this.app = app;
  this.scene = app.scene;
  this.camera = app.camera;
  this.park = SK.buildPark(this.scene);
  this.skater = new SK.Skater(this.scene, 0, -64, 0);
  this.puffs = new SK.Puffs(this.scene);
  this.crowd = new SK.Crowd(this.scene);
  this.mode = 'freestyle';
  this.boardIdx = SK.boardIndex();
  this.skater.setBoard(this.boardIdx);
  this.opts = SK.Options.get();
  this.camIdx = 0;
  this.camPos = null;
  this.wheelT = 0;
  this.shake = 0;
  this.slowT = 0;
  this.orbit = { yaw: 0, pitch: 0.25, dist: 9 };
  this.hud = new SK.HUD(this);
  this.minimap = new SK.Minimap(this.hud.mapCanvas);
  this.rumble = null;
  this.skids = new SK.Skids(this.scene);
  this.ribbon = new SK.Ribbon(this.scene);
  this.decor = SK.buildDecor(this.scene);
  this.props = SK.buildProps(this.scene);
  this.speedLines = new SK.SpeedLines(this.scene);
  this.state = 'title';
  this.resetStats();
  this.applySound();
  if (!this.opts.welcomed) this.showWelcome();
  else this.toMenu();
};

SK.Game.boot = function () {
  const app = G3.app.init({ sky: 0xbcd9ef, fogNear: 120, fogFar: 420, fov: 62, far: 600, exposure: 1.0 });
  // Daylight with a low sun for shadows over the concrete.
  app.scene.add(new THREE.HemisphereLight(0xe9f4ff, 0x6a6a5c, 0.9));
  const sun = new THREE.DirectionalLight(0xfff3dc, 0.95);
  sun.position.set(50, 90, -30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -80; sun.shadow.camera.right = 80;
  sun.shadow.camera.top = 80; sun.shadow.camera.bottom = -80;
  sun.shadow.camera.far = 300;
  app.scene.add(sun);
  app.scene.add(sun.target);
  const g = new SK.Game(app);
  SK.game = g;
  G3.quitScore = () => ((g.state === 'play' || g.state === 'paused') && SK.MODES[g.mode].score ? Math.round(g.score) : 0);
  app.start(dt => g.update(dt), dt => g.render(dt));
  return g;
};

SK.bestScore = function () {
  try { return +localStorage.getItem(SK.BEST_KEY) || 0; } catch (e) { return 0; }
};
SK.saveBest = function (score) {
  if (score > SK.bestScore()) { try { localStorage.setItem(SK.BEST_KEY, String(Math.round(score))); } catch (e) {} }
  return SK.bestScore();
};

SK.Game.prototype.setState = function (s) {
  this.state = s;
  this.app.state = s === 'play' ? 'play' : 'stop';
};

SK.Game.prototype.resetStats = function () {
  this.timeLeft = SK.MODES[this.mode].time;
  this.elapsed = 0;
  this.score = 0;
  this.combo = 0;
  this.bestCombo = 0;
  this.clean = 0;
  this.bails = 0;
  this.grindT = 0;
  this.manualT = 0;
  this.manualBest = 0;
  this.longAir = 0;
  this.flips = 0;
  this.bestSpin = 0;
  this.bestTrick = '—';
  this.bestTrickPts = 0;
  this.lastGrindAt = -99;
  this.sinceLanded = 0;
  this.decayAcc = 0;
  this.grinding = false;
  this.challenges = SK.newChallengeState();
  this.book = new SK.TrickBook();
  this.coach = new SK.Coach();
};

/* ---------------- screens ---------------- */
SK.Game.prototype.titleInfo = function () {
  return {
    best: SK.bestScore(), mode: this.mode, boardIdx: this.boardIdx,
    trophies: SK.Trophies.count(), totalTrophies: SK.TROPHIES.length,
    life: SK.Lifetime.get(), history: SK.History.get(), opts: this.opts, have: SK.Trophies.get()
  };
};

SK.Game.prototype.toMenu = function () {
  this.setState('title');
  this.hud.showTitle(this.titleInfo());
};

SK.Game.prototype.showWelcome = function () {
  this.setState('title');
  this.hud.showWelcome();
};

SK.Game.prototype.welcomed = function () {
  this.opts.welcomed = true;
  SK.Options.set(this.opts);
  this.toMenu();
};

SK.Game.prototype.pickMode = function (key) {
  this.mode = key;
  this.hud.renderPickers(this.titleInfo());
};
SK.Game.prototype.pickBoard = function (i) {
  this.boardIdx = i;
  SK.saveBoard(i);
  this.skater.setBoard(i);
  this.hud.renderPickers(this.titleInfo());
};
SK.Game.prototype.toggleOption = function (key) {
  this.opts[key] = !this.opts[key];
  SK.Options.set(this.opts);
  if (key === 'sound') this.applySound();
  this.hud.renderPickers(this.titleInfo());
};
// Mutes or restores the synthesized output through the shared master gain.
SK.Game.prototype.applySound = function () {
  const A = G3.audio;
  if (A.master) A.master.gain.value = this.opts.sound ? 0.55 : 0;
};

/* ---------------- sessions ---------------- */
SK.Game.prototype.startRun = function () {
  this.resetStats();
  this.skater.reset(0, -64, 0);
  this.puffs.clear();
  this.camPos = null;
  this.wheelT = 0;
  this.shake = 0;
  this.slowT = 0;
  this.skids.clear();
  this.ribbon.clear();
  this.speedLines.clear();
  this.hud.showPlay();
  this.hud.popup(SK.MODES[this.mode].name.toUpperCase() + '!', '#7dff8a');
  this.setState('play');
};

// Ends the session: scores, trophies, history and lifetime totals update here.
SK.Game.prototype.endRun = function () {
  if (this.state !== 'play') return;
  this.setState('over');
  const mode = SK.MODES[this.mode];
  const score = Math.round(this.score);
  const best = mode.score ? SK.saveBest(score) : SK.bestScore();
  if (mode.score) G3.score(score);
  const stats = {
    finished: true, mode: this.mode, score: score, clean: this.clean, bails: this.bails,
    grindT: this.grindT, manualBest: this.manualBest, bestCombo: this.bestCombo,
    bestSpin: this.bestSpin, flips: this.flips, longAir: this.longAir
  };
  const unlocked = SK.Trophies.check(stats);
  if (mode.score) SK.History.push(score, this.mode);
  const life = SK.Lifetime.add({ clean: this.clean, bails: this.bails, grindT: this.grindT, manualT: this.manualT, bestTrick: this.bestTrick, bestTrickPts: this.bestTrickPts });
  this.hud.showResult({
    score: score, modeName: mode.name, scored: mode.score,
    bestTrick: this.bestTrick + (this.bestTrickPts ? ' (' + this.bestTrickPts + ')' : ''),
    bestCombo: this.bestCombo, clean: this.clean, bails: this.bails,
    grindT: this.grindT, manualT: this.manualT, longAir: this.longAir,
    challenges: this.challenges, book: this.book.top(6), best: best,
    unlocked: unlocked, life: life, history: SK.History.get()
  });
};

// Reads the keys into the skater's input for this frame.
SK.Game.prototype.readInput = function () {
  const I = G3.input;
  const throttle = (I.isDown('w') || I.isDown('arrowup') ? 1 : 0) - (I.isDown('s') || I.isDown('arrowdown') ? 1 : 0);
  const steer = (I.isDown('a') || I.isDown('arrowleft') ? 1 : 0) - (I.isDown('d') || I.isDown('arrowright') ? 1 : 0);
  const roll = (I.isDown('e') ? 1 : 0) - (I.isDown('q') ? 1 : 0);
  const jump = I.wasPressed(' ');
  const manual = I.isDown('s') || I.isDown('arrowdown');
  return { throttle: throttle, steer: steer, roll: roll, jump: jump, manual: manual };
};

/* ---------------- per-frame ---------------- */
SK.Game.prototype.update = function (dt) {
  if (this.state !== 'play') return;
  const mode = SK.MODES[this.mode];
  // Slow motion after a big landing: half speed for a moment (real time).
  let step = dt;
  if (this.slowT > 0) { this.slowT -= dt; step = dt * 0.5; }
  this.timeLeft -= dt;
  this.elapsed += dt;
  if (this.timeLeft <= 0) { this.timeLeft = 0; this.endRun(); return; }
  if (mode.score === false && this.opts.hints) {
    const tip = this.coach.update(this.elapsed);
    if (tip) this.hud.setHint(tip);
  }
  const inp = this.readInput();
  const events = [];
  const sk = this.skater;
  sk.step(step, inp, events);
  for (const ev of events) this.handleEvent(ev, step);
  this.puffs.update(step);
  // Skid marks while braking hard or manualling, and the ribbon at speed.
  const sliding = sk.grounded && !sk.grinding && (inp.manual || (inp.throttle < 0 && Math.abs(sk.spd) > 4));
  this.skids.lay(sk, sliding);
  this.skids.update(step);
  this.speedLines.update(step, sk, this.camera, Math.abs(sk.spd) / SK.MAX_SPD);
  this.ribbon.update(step, sk, Math.abs(sk.spd) > 8);
  // The combo drains after eight seconds without a landed trick or grind.
  this.sinceLanded += step;
  if (this.combo > 0 && this.sinceLanded > 8) {
    this.decayAcc += step * 1.5;
    while (this.decayAcc >= 1 && this.combo > 0) { this.combo--; this.decayAcc -= 1; }
  }
  // Wheel dust while riding fast on the ground.
  if (sk.grounded && !sk.grinding && Math.abs(sk.spd) > 12) {
    this.wheelT -= step;
    if (this.wheelT <= 0) {
      this.wheelT = 0.12;
      const f = sk.fwd();
      this.puffs.dust(sk.x - f.x * 0.7, sk.y - SK.BOARD_H + 0.05, sk.z - f.z * 0.7, 1, 0xcfc8b8);
    }
  }
  // Challenges: check after the events have changed the stats.
  const stats = {
    clean: this.clean, grindT: this.grindT, bestSpin: this.bestSpin, flips: this.flips,
    bestCombo: this.bestCombo, score: this.score
  };
  for (const c of SK.checkChallenges(this.challenges, stats)) {
    this.score += c.bonus;
    this.hud.popup('CHALLENGE: ' + c.text + ' +' + c.bonus, '#ffd23a');
    this.sound('challenge');
  }
  this.grinding = sk.grinding;
};

// Turns the skater's events into score, the trick book, popups and effects.
SK.Game.prototype.handleEvent = function (ev, dt) {
  const sk = this.skater;
  if (ev.type === 'land') {
    if (ev.fakie) ev.name = 'Fakie ' + ev.name;
    if (ev.clean) {
      this.combo++;
      this.sinceLanded = 0;
      this.decayAcc = 0;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.clean++;
      this.longAir = Math.max(this.longAir, ev.airT);
      const value = Math.max(40, ev.value);
      const pts = SK.trickScore(value, this.combo - 1);
      this.score += pts;
      this.book.record(ev.name, pts, true);
      if (ev.value >= 100 && ev.value > this.bestTrickPts) { this.bestTrick = ev.name; this.bestTrickPts = ev.value; }
      if (ev.name.indexOf('Flip') >= 0) this.flips++;
      this.bestSpin = Math.max(this.bestSpin, sk.spinAcc);
      this.hud.popup(ev.name + ' +' + pts + (this.combo > 1 ? '  x' + SK.comboMult(this.combo - 1) : ''), '#ffd23a');
      // A grind straight into a trick is a rail link.
      if (this.elapsed - this.lastGrindAt < 1.6) {
        this.score += 60;
        this.hud.popup('Rail link +60', '#9bd8ff');
        this.lastGrindAt = -99;
      }
      if (this.combo >= 5) this.slowT = 0.45;
      if (this.combo === 5 || this.combo === 10 || this.combo === 15) this.hud.popup('ON FIRE x' + this.combo + '!', '#ff8a4d');
      if (this.combo >= 3) this.crowd.cheer(1.6);
      this.puffs.dust(sk.x, sk.y - SK.BOARD_H, sk.z, 6);
      this.sound('land', Math.min(2, 1 + ev.value / 200));
    } else {
      this.book.record(ev.name, 0, false);
      const why = ev.reason ? ' (' + ev.reason + ')' : '';
      this.hud.popup((this.combo > 0 ? 'BAIL' + why + ' · combo lost' : 'BAIL' + why), '#ff8a8a');
      this.combo = 0;
      this.bails++;
      this.shake = 0.5;
      this.puffs.dust(sk.x, sk.y - SK.BOARD_H, sk.z, 14, 0xb9a98a);
      this.sound('bail');
    }
  } else if (ev.type === 'grindTick') {
    this.grindT += dt;
    this.score += 25 * dt;
    if (Math.random() < 0.6) this.puffs.spark(sk.x, sk.y + 0.1, sk.z, 2);
  } else if (ev.type === 'grindEnd') {
    const g = sk.grindFinished || { t: ev.t, spins: 0 };
    const pts = SK.grindPoints(g.t, g.spins || 0);
    this.score += pts;
    this.combo++;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.lastGrindAt = this.elapsed;
    this.sinceLanded = 0;
    this.decayAcc = 0;
    this.book.record('Grind: ' + ev.rail, pts, true);
    this.hud.popup(ev.rail + ' grind +' + pts, '#9bd8ff');
    this.sound('grind');
  } else if (ev.type === 'manualTick') {
    this.manualT += dt;
    this.score += 14 * dt;
  } else if (ev.type === 'manualEnd') {
    this.manualBest = Math.max(this.manualBest, ev.t);
    if (ev.t > 0.4) {
      this.book.record('Manual', 0, true);
      this.hud.popup('Manual ' + ev.t.toFixed(1) + 's', '#9bd8ff');
    }
  } else if (ev.type === 'manualFall') {
    this.manualBest = Math.max(this.manualBest, ev.t);
    this.book.record('Manual', 0, false);
    this.combo = 0;
    this.bails++;
    this.shake = 0.4;
    this.hud.popup('MANUAL BAIL', '#ff8a8a');
    this.puffs.dust(sk.x, sk.y - SK.BOARD_H, sk.z, 10, 0xb9a98a);
    this.sound('bail');
  } else if (ev.type === 'bump') {
    this.sound('bump');
  } else if (ev.type === 'ollie') {
    this.sound('ollie');
  }
};

SK.Game.prototype.sound = function (name, k) {
  const A = G3.audio;
  k = k || 1;
  switch (name) {
    case 'land': A.noise(0.18, 700, 1, 0.2); A.tone(220 * k, 0.1, 0.12, 'triangle', 120 * k); break;
    case 'bail': A.noise(0.5, 300, 0.6, 0.35, 'lowpass'); A.tone(140, 0.4, 0.2, 'sawtooth', 60); break;
    case 'grind': A.noise(0.3, 2600, 3, 0.18, 'bandpass'); break;
    case 'ollie': A.tone(330, 0.12, 0.15, 'sine', 520); break;
    case 'bump': A.noise(0.1, 240, 1, 0.2, 'lowpass'); break;
    case 'challenge': A.tone(523, 0.14, 0.18, 'square', null, 0); A.tone(784, 0.22, 0.18, 'square', null, 0.14); break;
  }
};

/* ---------------- pause and guide ---------------- */
SK.Game.prototype.pauseSession = function () {
  this.setState('paused');
  this.hud.showPause(true);
};
SK.Game.prototype.resumeSession = function () {
  this.setState('play');
  this.hud.showPause(false);
};
// Opens the trick guide from the title screen.
SK.Game.prototype.openGuide = function () { this.hud.showGuide(true); };

/* ---------------- photo mode ---------------- */
SK.Game.prototype.togglePhoto = function () {
  if (this.state === 'play') {
    this.setState('photo');
    this.hud.showPhoto(true);
  } else if (this.state === 'photo') {
    this.setState('play');
    this.hud.showPhoto(false);
  }
};

// Free orbit around the skater while the world is frozen: drag to orbit, wheel to zoom.
SK.Game.prototype.orbitCamera = function (dt) {
  const I = G3.input, o = this.orbit, sk = this.skater;
  if (I.lmb || I.rmb) { o.yaw -= I.dragDX * 0.006; o.pitch = G3.clamp(o.pitch + I.dragDY * 0.004, -0.2, 1.3); }
  if (I.wheel) o.dist = G3.clamp(o.dist + I.wheel * 0.8, 3, 30);
  const cx = sk.x, cy = sk.y + 0.9, cz = sk.z;
  this.camera.position.set(cx + Math.sin(o.yaw) * Math.cos(o.pitch) * o.dist, cy + Math.sin(o.pitch) * o.dist, cz + Math.cos(o.yaw) * Math.cos(o.pitch) * o.dist);
  this.camera.lookAt(cx, cy, cz);
};

/* ---------------- drawing ---------------- */
SK.Game.prototype.render = function (dt) {
  const I = G3.input;
  if (I.wasPressed('escape') && this.state === 'play') this.pauseSession();
  else if (I.wasPressed('escape') && this.state === 'paused') this.resumeSession();
  // The audio context is created on the first click; apply the sound option once it exists.
  if (G3.audio.master && !this.soundApplied) { this.soundApplied = true; this.applySound(); }
  if (I.wasPressed('p') && (this.state === 'play' || this.state === 'photo')) this.togglePhoto();
  if (I.wasPressed('c') && this.state === 'play') this.camIdx = (this.camIdx + 1) % SK.CAMS.length;
  this.crowd.update(dt);
  const sk = this.skater;
  if (!sk) return;
  if (this.state === 'photo') { this.orbitCamera(dt); return; }
  const cam = SK.CAMS[this.camIdx];
  const f = sk.fwd();
  const tx = sk.x - f.x * cam.back, ty = sk.y + cam.up, tz = sk.z - f.z * cam.back;
  if (!this.camPos) this.camPos = { x: tx, y: ty, z: tz };
  const k = 1 - Math.exp(-dt * cam.k);
  this.camPos.x += (tx - this.camPos.x) * k;
  this.camPos.y += (ty - this.camPos.y) * k;
  this.camPos.z += (tz - this.camPos.z) * k;
  this.shake = Math.max(0, this.shake - dt * 2.5);
  const sh = this.shake * 0.25;
  this.camera.position.set(this.camPos.x + (Math.random() - 0.5) * sh, this.camPos.y + (Math.random() - 0.5) * sh, this.camPos.z + (Math.random() - 0.5) * sh);
  this.camera.lookAt(sk.x + f.x * 3, sk.y + cam.look, sk.z + f.z * 3);
  // Rumble: a low engine-like tone while riding on the ground, louder with speed.
  if (!this.rumble && G3.audio.ok) this.rumble = G3.audio.engine(48);
  if (this.rumble) {
    const riding = this.state === 'play' && sk.grounded && !sk.grinding && Math.abs(sk.spd) > 0.5;
    this.rumble.setRpm(riding, G3.clamp(Math.abs(sk.spd) / SK.MAX_SPD, 0, 1), 0.4);
  }
  if (this.state === 'play') {
    this.minimap.draw(dt, sk, this.crowd);
    this.hud.frame(dt, {
      mode: this.mode,
      timeLeft: this.timeLeft, score: Math.round(this.score), combo: this.combo, best: SK.bestScore(),
      clean: this.clean, bails: this.bails, grinding: this.grinding, airborne: !sk.grounded,
      airT: sk.airT, speed: sk.spd, challenges: this.challenges,
      manualOn: sk.manual, manualT: sk.manualT, bal: sk.bal, camName: cam.name
    });
  }
};
