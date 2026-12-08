/* ==========================================================================
   HEIST NIGHT — extras2.js
   More ways in and more threats:
     - a keypad minigame for the vault (watch the sequence, then repeat it)
     - a lockpick minigame (press E when the pin is in the sweet spot)
     - a guard dog that tracks by smell and wakes the whole floor when it barks
     - radio chatter from guards who notice something
     - a camera loop at the terminals (the cameras replay old footage instead)
   ========================================================================== */

/* -------------------------------------------------------------------------
   Keypad minigame: the game pauses while the sequence is shown and entered.
   ------------------------------------------------------------------------- */
HEIST.Keypad = function (onDone) {
  this.onDone = onDone;
  this.len = 4;
  this.seq = [];
  for (let i = 0; i < this.len; i++) this.seq.push(1 + Math.floor(Math.random() * 4));
  this.input = [];
  this.stage = 'show';       // show | input | done
  this.showT = 0;
  this.tries = 0;
  this.el = document.createElement('div');
  this.el.className = 'g3-screen';
  this.el.style.display = 'flex';
  this.el.innerHTML = '<h2>VAULT KEYPAD</h2><p id="kpMsg">Watch the sequence.</p><div id="kpSeq" style="font:900 64px Impact,Arial,sans-serif;letter-spacing:12px;color:#7dff8a;height:80px"></div><div id="kpPad" style="display:grid;grid-template-columns:repeat(4,70px);gap:10px;margin-top:10px"></div><p style="font-size:14px;color:#cfd8e6">Press the number keys 1-4.</p>';
  document.body.appendChild(this.el);
  const pad = this.el.querySelector('#kpPad');
  ['1', '2', '3', '4'].forEach(k => {
    const b = document.createElement('button');
    b.className = 'g3-btn'; b.style.margin = '0'; b.style.padding = '14px 0'; b.textContent = k;
    b.onclick = e => { e.stopPropagation(); this.press(parseInt(k, 10)); };
    pad.appendChild(b);
  });
  this.step = 0;
};

HEIST.Keypad.prototype.update = function (dt) {
  if (this.stage === 'show') {
    this.showT += dt;
    const k = Math.floor(this.showT / 0.7);
    const seqEl = this.el.querySelector('#kpSeq');
    if (k < this.seq.length) seqEl.textContent = this.seq[k];
    else { seqEl.textContent = ''; this.stage = 'input'; this.el.querySelector('#kpMsg').textContent = 'Repeat the sequence.'; }
  }
};

HEIST.Keypad.prototype.press = function (n) {
  if (this.stage !== 'input') return;
  if (n !== this.seq[this.input.length]) {
    this.tries++;
    this.input = [];
    G3.audio.tone(180, 0.25, 0.3, 'sawtooth');
    if (this.tries >= 2) return this.finish(false);
    this.el.querySelector('#kpMsg').textContent = 'Wrong. One more try.';
    return;
  }
  this.input.push(n);
  G3.audio.tone(660 + n * 90, 0.08, 0.2, 'square');
  if (this.input.length === this.seq.length) this.finish(true);
};

HEIST.Keypad.prototype.finish = function (ok) {
  this.stage = 'done';
  this.el.remove();
  this.onDone(ok);
};

/* -------------------------------------------------------------------------
   Lockpick minigame: a pin sweeps across a bar. Press E in the green zone.
   Three good hits open the lock; a miss makes noise and costs time.
   ------------------------------------------------------------------------- */
HEIST.Lockpick = function (onDone) {
  this.onDone = onDone;
  this.t = 0;
  this.hits = 0;
  this.need = 3;
  this.misses = 0;
  this.zone = 0.5;
  this.el = document.createElement('div');
  this.el.className = 'g3-screen';
  this.el.style.display = 'flex';
  this.el.innerHTML = '<h2>PICK THE LOCK</h2><p>Press E when the pin is in the green zone. Three clean picks opens it.</p><canvas id="lpCv" width="520" height="80" style="background:#0b0f18;border-radius:8px;border:2px solid #fff4;max-width:90vw"></canvas><p id="lpTxt" style="font:900 26px Impact,Arial,sans-serif;color:#7dff8a"></p>';
  document.body.appendChild(this.el);
  this.cv = this.el.querySelector('#lpCv');
  this.g = this.cv.getContext('2d');
  this.done = false;
};

HEIST.Lockpick.prototype.update = function (dt, pressed) {
  if (this.done) return;
  this.t += dt;
  // The pin swings left and right; the zone gets a little narrower after each miss.
  const speed = 1.2 + this.misses * 0.25 + this.hits * 0.15;
  const pos = 0.5 + Math.sin(this.t * speed * 2.2) * 0.5;
  const w = Math.max(0.05, 0.16 - this.hits * 0.02);
  if (pressed) {
    if (Math.abs(pos - this.zone) < w) {
      this.hits++;
      this.zone = 0.15 + Math.random() * 0.7;
      G3.audio.tone(880, 0.08, 0.2, 'sine');
      if (this.hits >= this.need) return this.finish(true);
    } else {
      this.misses++;
      G3.audio.noise(0.12, 1400, 2, 0.3, 'bandpass');
      if (this.misses >= 3) return this.finish(false);
    }
  }
  const g = this.g, W = 520, H = 80;
  g.clearRect(0, 0, W, H);
  g.fillStyle = '#18202e'; g.fillRect(20, 30, W - 40, 20);
  g.fillStyle = 'rgba(125,255,138,0.6)'; g.fillRect(20 + (this.zone - w) * (W - 40), 30, w * 2 * (W - 40), 20);
  g.fillStyle = '#ffd23a'; g.fillRect(20 + pos * (W - 40) - 4, 12, 8, 56);
  document.getElementById('lpTxt').textContent = 'Picks ' + this.hits + '/' + this.need + '   Misses ' + this.misses + '/3';
};

HEIST.Lockpick.prototype.finish = function (ok) {
  this.done = true;
  this.el.remove();
  this.onDone(ok);
};

/* -------------------------------------------------------------------------
   Guard dog: patrols a route, follows its nose toward the player when close,
   and barks when it notices you (a noise that wakes the guards).
   ------------------------------------------------------------------------- */
HEIST.Dog = function (level, scene, route) {
  this.level = level;
  this.route = route;
  this.ri = 0;
  this.x = route[0].x; this.z = route[0].z; this.h = 0;
  this.state = 'patrol';
  this.barkT = 0;
  this.phase = 0;
  this.nose = 0;          // 0..1 how sure the dog is about the player
  const g = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color: 0x2a2219, roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.86), fur); body.position.y = 0.5; g.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.3), fur); head.position.set(0, 0.7, 0.5); g.add(head);
  const ear = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.06), fur); ear.position.set(0.08, 0.9, 0.48); g.add(ear);
  this.legs = [];
  for (const [x, z] of [[-0.12, 0.3], [0.12, 0.3], [-0.12, -0.3], [0.12, -0.3]]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.36, 0.1), fur); l.position.set(x, 0.18, z); g.add(l); this.legs.push(l);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  scene.add(g);
  this.mesh = g;
  this.sync();
};

HEIST.Dog.prototype.sync = function () {
  this.mesh.position.set(this.x, 0, this.z);
  this.mesh.rotation.y = this.h;
};

HEIST.Dog.prototype.update = function (dt, player, noises) {
  this.phase += dt * (this.state === 'chase' ? 14 : 6);
  for (let i = 0; i < this.legs.length; i++) this.legs[i].rotation.x = Math.sin(this.phase + i * Math.PI / 2) * 0.5;
  this.barkT -= dt;
  const dist = G3.dist2(this.x, this.z, player.x, player.z);
  // The dog sniffs: close range and moving players are easy to smell.
  const smell = dist < 9 && (player.moving || dist < 3);
  this.nose = smell ? Math.min(1, this.nose + dt * 0.9) : Math.max(0, this.nose - dt * 0.4);
  let sound = null;
  if (this.nose >= 1 && this.state !== 'chase') {
    this.state = 'chase';
    if (this.barkT <= 0) { this.barkT = 3; G3.audio.tone(260, 0.15, 0.4, 'sawtooth', 120); sound = { x: this.x, z: this.z, r: 26, t: 0.6 }; }
  }
  if (this.state === 'chase' && !smell && dist > 12) this.state = 'patrol';
  const speed = this.state === 'chase' ? 4.6 : 1.9;
  let tx, tz;
  if (this.state === 'chase') { tx = player.x; tz = player.z; }
  else { const t = this.route[this.ri]; tx = t.x; tz = t.z; if (G3.dist2(this.x, this.z, tx, tz) < 0.8) this.ri = (this.ri + 1) % this.route.length; }
  const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz) || 1;
  this.h = G3.damp(this.h, Math.atan2(dx, dz), 7, dt);
  const m = this.level.move(this.x, this.z, dx / d * speed * dt, dz / d * speed * dt, 0.3);
  this.x = m.x; this.z = m.z;
  this.sync();
  return { caught: this.state === 'chase' && dist < 0.9, sound: sound };
};

/* -------------------------------------------------------------------------
   Radio chatter: short subtitles when guards notice something.
   ------------------------------------------------------------------------- */
HEIST.LINES = [
  'Guard: Did you hear that?', 'Guard: Check the east wing.', 'Guard: Something tripped the sensor!',
  'Guard: Keep your eyes open.', 'Guard: Dispatch, we have movement.', 'Guard: Bring a torch to the vault.',
  'Guard: The lights just went out!', 'Guard: Who cut the power?', 'Guard: Stay on the radio, I am coming to you.',
  'Guard: Hear the dog? Something is in the east hall.', 'Guard: Check the vents, they are open.', 'Guard: Do not let them reach the vault.'
];
HEIST.radioLine = function () { return HEIST.LINES[Math.floor(Math.random() * HEIST.LINES.length)]; };

/* -------------------------------------------------------------------------
   Camera loop: a terminal option that replays old footage for 25 seconds.
   The cameras stay on, but they see an empty corridor, so they can't trip.
   ------------------------------------------------------------------------- */
HEIST.loopCameras = function (cams, seconds) {
  for (const c of cams) { c.looped = seconds; c.suspicion = 0; c.tripped = false; }
};
