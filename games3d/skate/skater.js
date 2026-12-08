/* ==========================================================================
   SKATE PARK — skater.js
   The skater: riding on the ground (speed along the heading, pushed by
   slopes, slowed by friction), jumping, flying (spin with A and D, flip with
   W and S, roll with Q and E), grinding rails, and landing. A landing is
   judged by the board's pitch and roll: close to level is clean, otherwise
   it is a bail. Every landing emits an event with the trick name, value and
   the combo, which the game turns into score.
   ========================================================================== */

SK.Skater = function (scene, x, z, heading) {
  this.scene = scene;
  this.x = x; this.z = z;
  this.y = SK.heightAt(x, z) + SK.BOARD_H;
  this.heading = heading;
  this.spd = 0;
  this.vx = 0; this.vy = 0; this.vz = 0;
  this.grounded = true;
  this.pitch = 0;        // degrees, flips about the board's sideways axis
  this.roll = 0;         // degrees, kickflips and heelflips
  this.pitchAcc = 0;     // total flip rotation in the air
  this.rollAcc = 0;      // total roll rotation in the air
  this.spinAcc = 0;      // total spin rotation in the air
  this.airT = 0;
  this.grinding = false;
  this.rail = null;
  this.railT = 0;
  this.railDir = 1;
  this.grindT = 0;
  this.crashT = 0;
  this.wheelSpin = 0;
  this.lean = 0;
  this.manual = false;
  this.manualT = 0;
  this.bal = 0;
  this.manualTilt = 0;
  this.buildMesh();
  this.sync();
};

SK.BOARD_H = 0.16;
SK.MAX_SPD = 19;

SK.Skater.prototype.fwd = function () { return { x: Math.sin(this.heading), z: Math.cos(this.heading) }; };

SK.Skater.prototype.buildMesh = function () {
  const root = new THREE.Group();
  const deck = new THREE.MeshStandardMaterial({ color: 0xf4a02a, roughness: 0.6 });
  const grip = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.9 });
  const wheel = new THREE.MeshStandardMaterial({ color: 0xe8f2ff, roughness: 0.5 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0x2b6cc4, roughness: 0.8 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.9 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xe0b08a, roughness: 0.8 });
  const board = new THREE.Group();
  this.deckMat = deck;
  this.gripMat = grip;
  const d = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 1.5), deck);
  d.position.y = 0.1;
  board.add(d);
  const g = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.02, 1.52), grip);
  g.position.y = 0.13;
  board.add(g);
  for (const sz of [-0.5, 0.5]) for (const sx of [-0.2, 0.2]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 10), wheel);
    w.rotation.z = Math.PI / 2;
    w.position.set(sx, 0, sz);
    board.add(w);
    this.wheels = this.wheels || [];
    this.wheels.push(w);
  }
  root.add(board);
  const body = new THREE.Group();
  body.position.y = 0.18;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.7, 0.28), shirt);
  torso.position.y = 0.95;
  body.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), skin);
  head.position.y = 1.5;
  body.add(head);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd9472b }));
  cap.position.y = 1.55;
  body.add(cap);
  for (const sx of [-0.13, 0.13]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.7, 0.19), pants);
    leg.position.set(sx, 0.35, 0);
    leg.userData.side = sx;
    body.add(leg);
    this.legs = this.legs || [];
    this.legs.push(leg);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.6, 0.13), shirt);
    arm.position.set(sx * 2.4, 0.95, 0);
    body.add(arm);
    this.arms = this.arms || [];
    this.arms.push(arm);
  }
  root.add(body);
  this.board = board;
  this.body = body;
  this.root = root;
  this.scene.add(root);
};

// Applies the state to the mesh.
SK.Skater.prototype.sync = function (dt) {
  const r = this.root;
  r.position.set(this.x, this.y - SK.BOARD_H, this.z);
  r.rotation.set(0, this.heading, 0, 'YXZ');
  this.board.rotation.set((this.pitch + this.manualTilt) * Math.PI / 180, 0, this.roll * Math.PI / 180, 'XYZ');
  // Knees bend when grounded and crouch on landing; arms fling out when crashing.
  const bend = this.grounded ? 0.12 + Math.min(0.2, Math.abs(this.spd) * 0.01) : 0;
  this.body.rotation.z = this.lean;
  this.body.rotation.x = this.crashT > 0 ? -0.5 : -bend;
  // Arms: out for balance in the air, tucked while grinding, low on the ground.
  const k = Math.min(1, (dt || 0.016) * 10);
  const air = !this.grounded && !this.grinding;
  const armTarget = this.crashT > 0 ? -2.8 : air ? -2.2 : this.grinding ? -1.1 : -0.35;
  for (const a of this.arms || []) {
    a.rotation.x += (armTarget - a.rotation.x) * k;
    a.rotation.z += ((this.grinding ? 0.3 : air ? 0.4 : 0.1) * (a.position.x > 0 ? 1 : -1) - a.rotation.z) * k;
  }
  // Legs: tuck when airborne, bend when riding.
  const legTarget = air ? -0.9 : this.grinding ? -0.5 : -0.35 - Math.min(0.2, Math.abs(this.spd) * 0.01);
  for (const l of this.legs || []) l.rotation.x += (legTarget - l.rotation.x) * k;
  if (this.wheels) for (const w of this.wheels) w.rotation.x += (dt || 0) * this.spd * 4;
};

// Input: { throttle (W/S), steer (A/D: left positive), jump, roll (Q/E: -1 Q, +1 E), flip (W/S is throttle) }
SK.Skater.prototype.step = function (dt, inp, events) {
  this.crashT = Math.max(0, this.crashT - dt);
  this.lean += ((inp.steer || 0) * 0.35 - this.lean) * Math.min(1, dt * 6);
  if (this.grinding) { this.grind(dt, inp, events); this.sync(dt); return; }
  if (this.grounded) this.ground(dt, inp, events);
  else this.air(dt, inp, events);
  this.sync(dt);
};

// On the ground: slope and throttle set the speed, the heading steers.
SK.Skater.prototype.ground = function (dt, inp, events) {
  const f = this.fwd();
  // Manual: hold S at speed to lift the front wheels. Steering and time push the balance around.
  const wantManual = !!inp.manual && Math.abs(this.spd) > 3;
  if (wantManual && !this.manual) { this.manual = true; this.manualT = 0; this.bal = 0; if (events) events.push({ type: 'manualStart' }); }
  if (!wantManual && this.manual) { this.manual = false; if (events) events.push({ type: 'manualEnd', t: this.manualT }); }
  if (this.manual) {
    this.manualT += dt;
    this.bal += (Math.sin(this.manualT * 2.7) * 0.9 - (inp.steer || 0) * 0.9) * dt;
    this.bal *= 1 - Math.min(1, dt * 0.4);
    if (Math.abs(this.bal) > 1) {
      this.manual = false;
      this.crashT = 0.9;
      this.spd *= 0.3;
      if (events) events.push({ type: 'manualFall', t: this.manualT });
      this.manualT = 0;
    } else if (events) {
      events.push({ type: 'manualTick', dt: dt });
    }
  }
  this.manualTilt += ((this.manual ? -9 : 0) - this.manualTilt) * Math.min(1, dt * 8);
  const slope = SK.slopeAlong(this.x, this.z, f.x, f.z);
  this.spd -= slope * SK.GRAVITY * 0.75 * dt;
  if (inp.throttle > 0) this.spd += 8.5 * dt;
  else if (inp.throttle < 0 && !wantManual) this.spd -= (this.spd > 0 ? 13 : 4) * dt;
  this.spd -= this.spd * 0.18 * dt;           // rolling friction
  if (Math.abs(this.spd) < 0.02 && !inp.throttle) this.spd = 0;
  this.spd = G3.clamp(this.spd, -6, SK.MAX_SPD);
  const turn = (inp.steer || 0) * 1.9 * G3.clamp(Math.abs(this.spd) / 6, 0.25, 1) * (this.spd < 0 ? -1 : 1);
  this.heading += turn * dt;
  const g = this.fwd();
  const nx = this.x + g.x * this.spd * dt, nz = this.z + g.z * this.spd * dt;
  const surfaceNow = this.y - SK.BOARD_H;
  if (SK.blockedStep(nx, nz, surfaceNow, 0.9)) {
    this.spd *= -0.35;
    if (Math.abs(this.spd) > 3 && events) events.push({ type: 'bump' });
  } else {
    this.x = nx; this.z = nz;
  }
  // Keep inside the park.
  this.x = G3.clamp(this.x, -SK.HALF + 1, SK.HALF - 1);
  this.z = G3.clamp(this.z, -SK.HALF + 1, SK.HALF - 1);
  const gh = SK.heightAt(this.x, this.z) + SK.BOARD_H;
  if (this.y - gh > 0.35) {
    // The surface fell away: go airborne with the current speed.
    this.grounded = false;
    this.vx = g.x * this.spd; this.vz = g.z * this.spd; this.vy = -0.5;
    this.startAir();
    return;
  }
  this.y = gh;
  if (inp.jump) this.jump(events);
};

SK.Skater.prototype.jump = function (events) {
  if (this.manual) {
    this.manual = false;
    if (events) events.push({ type: 'manualEnd', t: this.manualT });
  }
  const g = this.fwd();
  this.grounded = false;
  this.vy = 9.4;
  this.vx = g.x * this.spd * 0.95; this.vz = g.z * this.spd * 0.95;
  this.startAir();
  if (events) events.push({ type: 'ollie' });
};

SK.Skater.prototype.startAir = function () {
  this.airT = 0;
  this.pitchAcc = 0; this.rollAcc = 0; this.spinAcc = 0;
  this.pitch = 0; this.roll = 0;
  this.airStartSpd = Math.abs(this.spd);
};

// In the air: spin with A and D, flip with W and S, roll with Q and E. Rails can catch the board.
SK.Skater.prototype.air = function (dt, inp, events) {
  this.airT += dt;
  this.manualTilt *= 1 - Math.min(1, dt * 8);
  this.vy -= SK.GRAVITY * dt;
  const spin = (inp.steer || 0) * 420 * dt;
  this.heading += spin * Math.PI / 180;
  this.spinAcc += Math.abs(spin);
  const flip = (inp.throttle || 0) * 520 * dt;
  this.pitch += flip;
  this.pitchAcc += Math.abs(flip);
  const rollStep = (inp.roll || 0) * 540 * dt;
  this.roll += rollStep;
  this.rollAcc += Math.abs(rollStep);
  // Keep the flight path a little bit under control.
  this.vx *= 1 - 0.02 * dt; this.vz *= 1 - 0.02 * dt;
  const nx = this.x + this.vx * dt, nz = this.z + this.vz * dt;
  if (SK.blockedStep(nx, nz, this.y, 3)) { this.vx *= -0.3; this.vz *= -0.3; }
  else { this.x = nx; this.z = nz; }
  this.x = G3.clamp(this.x, -SK.HALF + 1, SK.HALF - 1);
  this.z = G3.clamp(this.z, -SK.HALF + 1, SK.HALF - 1);
  this.y += this.vy * dt;
  // Grinding: falling onto a rail, heading along it.
  if (this.vy < 0) {
    const r = this.tryRail();
    if (r) return;
  }
  const gh = SK.heightAt(this.x, this.z) + SK.BOARD_H;
  if (this.vy < 0 && this.y <= gh) {
    this.y = gh;
    this.land(events);
  }
};

// Looks for a rail under the board that is aligned with the heading.
SK.Skater.prototype.tryRail = function () {
  const f = this.fwd();
  for (const r of SK.RAILS) {
    const p = SK.railProject(r, this.x, this.z);
    if (p.d > 0.6) continue;
    if (Math.abs(this.y - (r.h + 0.22)) > 0.8) continue;
    const ux = (r.x2 - r.x1) / p.len, uz = (r.z2 - r.z1) / p.len;
    const dot = f.x * ux + f.z * uz;
    if (Math.abs(dot) < 0.55) continue;
    this.grinding = true;
    this.rail = r;
    this.railLen = p.len;
    this.railDir = dot > 0 ? 1 : -1;
    this.railT = p.t;
    this.grindT = 0;
    this.grounded = false;
    this.vy = 0;
    this.spd = Math.max(5, Math.abs(this.spd) * 0.7 + Math.abs(this.vx) * 0.2 + Math.abs(this.vz) * 0.2);
    this.railStartSpin = this.spinAcc;
    return true;
  }
  return false;
};

// Grinding: follow the rail until its end or until the player jumps off.
SK.Skater.prototype.grind = function (dt, inp, events) {
  const r = this.rail;
  this.grindT += dt;
  this.spd = Math.max(0, this.spd - 0.6 * dt);
  this.railT += this.railDir * (this.spd * dt) / this.railLen;
  const done = this.railT <= 0 || this.railT >= 1;
  this.railT = G3.clamp(this.railT, 0, 1);
  this.x = r.x1 + (r.x2 - r.x1) * this.railT;
  this.z = r.z1 + (r.z2 - r.z1) * this.railT;
  this.y = r.h + SK.BOARD_H + 0.02;
  const ux = (r.x2 - r.x1) / this.railLen, uz = (r.z2 - r.z1) / this.railLen;
  this.heading = Math.atan2(ux * this.railDir, uz * this.railDir);
  if (events) events.push({ type: 'grindTick', dt: dt, rail: r.name });
  if (done || inp.jump || this.spd < 0.5) {
    this.grinding = false;
    this.rail = null;
    const jumped = !done && (inp.jump || this.spd < 0.5);
    this.grounded = false;
    this.vy = jumped ? 6.5 : 2.2;
    const f = { x: Math.sin(this.heading), z: Math.cos(this.heading) };
    this.vx = f.x * this.spd; this.vz = f.z * this.spd;
    this.startAir();
    this.grindFinished = { t: this.grindT, rail: r.name, spins: this.spinAcc - this.railStartSpin };
    if (events) events.push({ type: 'grindEnd', t: this.grindT, rail: r.name });
  }
};

// Landing: the board must be close to level for a clean trick.
SK.Skater.prototype.land = function (events) {
  const wrap = a => { let m = ((a + 180) % 360 + 360) % 360 - 180; return m; };
  const pRes = Math.abs(wrap(this.pitch));
  const rRes = Math.abs(wrap(this.roll));
  const clean = pRes < 38 && rRes < 38;
  const info = SK.describeAir({ spin: this.spinAcc, flip: this.pitchAcc, roll: this.rollAcc, airT: this.airT, flipSign: this.pitch, rollSign: this.roll });
  this.grounded = true;
  this.vy = 0;
  // Carry the landing speed along the heading.
  const f = this.fwd();
  this.spd = G3.clamp(this.vx * f.x + this.vz * f.z, -6, SK.MAX_SPD);
  this.pitch = 0; this.roll = 0;
  if (!clean) this.crashT = 0.9;
  if (!clean) this.spd *= 0.45;
  // Why a landing failed: landed on its side, or not level front to back.
  const reason = rRes >= 38 ? 'on its side' : pRes >= 38 ? 'not level' : '';
  if (events) events.push({ type: 'land', clean: clean, name: info.name, value: info.value, airT: this.airT, pRes: pRes, rRes: rRes, fakie: this.spd < -0.5, reason: reason });
  this.airT = 0;
};

// Name and base value of an airborne trick from its rotation totals.
SK.describeAir = function (a) {
  const parts = [];
  let value = 0;
  const spins = Math.floor(a.spin / 180);
  if (spins >= 1) { parts.push(spins >= 2 ? 'Shuvit 360' : 'Shuvit 180'); value += spins * 100; }
  const flips = Math.floor(a.flip / 360);
  if (flips >= 1) { parts.push((a.flipSign >= 0 ? 'Front ' : 'Back ') + 'Flip'); value += flips * 250; }
  const rolls = Math.floor(a.roll / 180);
  if (rolls >= 1) { parts.push(a.rollSign >= 0 ? 'Heelflip' : 'Kickflip'); value += rolls * 120; }
  value += Math.round(a.airT * 12);
  const name = parts.length ? parts.join(' + ') : (a.airT > 0.6 ? 'Big air' : 'Ollie');
  return { name: name, value: Math.max(10, value) };
};

// Places the skater on the start point, facing the given heading.
SK.Skater.prototype.reset = function (x, z, heading) {
  this.x = x; this.z = z; this.heading = heading;
  this.y = SK.heightAt(x, z) + SK.BOARD_H;
  this.spd = 0; this.vx = 0; this.vy = 0; this.vz = 0;
  this.grounded = true; this.grinding = false; this.rail = null;
  this.pitch = 0; this.roll = 0; this.pitchAcc = 0; this.rollAcc = 0; this.spinAcc = 0; this.airT = 0;
  this.crashT = 0; this.lean = 0;
  this.manual = false; this.manualT = 0; this.bal = 0; this.manualTilt = 0;
  this.sync(0);
};

SK.Skater.prototype.dispose = function () { this.scene.remove(this.root); };

// Changes the deck and grip colours to one of SK.BOARDS.
SK.Skater.prototype.setBoard = function (i) {
  const b = SK.BOARDS[i] || SK.BOARDS[0];
  this.deckMat.color.setHex(b.deck);
  this.gripMat.color.setHex(b.grip);
};
