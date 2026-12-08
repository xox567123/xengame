/* ==========================================================================
   PIT STOP RACER — car.js
   Arcade car physics in the car's own frame (forward speed vf, sideways speed
   vr, yaw rate). Turning rotates the frame, which pushes the car sideways and
   produces real drifts; grip drops on grass, under the handbrake, and while
   sliding. Also: the car models (body, glass, wheels, lights, number plate),
   walls and car-to-car bumps, nitro and boost pads, and the AI driver that
   follows a lane on the track, slows for corners, and picks its own pace.
   ========================================================================== */

RACE.PAINTS = [0xe53935, 0x1e88e5, 0x43a047, 0xfdd835, 0x8e24aa, 0xff7043, 0x00acc1, 0xf5f5f5];

RACE.buildCarMesh = function (color) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const paint = new THREE.MeshStandardMaterial({ color: color, metalness: 0.55, roughness: 0.32 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x14202c, metalness: 0.9, roughness: 0.06 });
  const black = new THREE.MeshStandardMaterial({ color: 0x111316, roughness: 0.9 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd8dde4, metalness: 0.9, roughness: 0.2 });
  const lightW = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3d0, emissiveIntensity: 0.2 });
  const lightR = new THREE.MeshStandardMaterial({ color: 0x500000, emissive: 0xff2020, emissiveIntensity: 0.1 });
  const add = (geo, mat, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz; m.castShadow = true; body.add(m); return m; };
  // Lower body with a sloped nose and a rear wing.
  add(new THREE.BoxGeometry(2.0, 0.55, 4.4), paint, 0, 0.5, 0);
  add(new THREE.BoxGeometry(1.7, 0.3, 1.4), paint, 0, 0.6, 2.5);
  add(new THREE.BoxGeometry(1.6, 0.55, 2.0), paint, 0, 0.95, -0.2);
  add(new THREE.BoxGeometry(1.5, 0.45, 1.2), glass, 0, 1.12, 0.2);
  add(new THREE.BoxGeometry(2.1, 0.1, 0.7), black, 0, 0.28, 2.1);
  add(new THREE.BoxGeometry(2.4, 0.08, 0.5), black, 0, 1.12, -2.25);
  add(new THREE.BoxGeometry(0.1, 0.5, 0.1), black, 0.9, 0.85, -2.2);
  add(new THREE.BoxGeometry(0.1, 0.5, 0.1), black, -0.9, 0.85, -2.2);
  add(new THREE.BoxGeometry(0.5, 0.2, 0.05), chrome, 0, 0.5, 2.22);
  // Stripes down the bonnet.
  add(new THREE.BoxGeometry(0.25, 0.02, 4.2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }), 0.25, 0.8, 0);
  add(new THREE.BoxGeometry(0.25, 0.02, 4.2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }), -0.25, 0.8, 0);
  // Lights.
  for (const sx of [-0.7, 0.7]) {
    add(new THREE.BoxGeometry(0.4, 0.15, 0.05), lightW, sx, 0.7, 2.23);
    add(new THREE.BoxGeometry(0.4, 0.15, 0.05), lightR, sx, 0.7, -2.23);
  }
  // Wheels, with a rim each.
  const wheels = [];
  const tyre = new THREE.CylinderGeometry(0.45, 0.45, 0.38, 16);
  const rim = new THREE.CylinderGeometry(0.26, 0.26, 0.4, 10);
  for (const [sx, sz] of [[-1.05, 1.4], [1.05, 1.4], [-1.05, -1.35], [1.05, -1.35]]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 0.45, sz);
    g.add(pivot);
    const spin = new THREE.Group();
    pivot.add(spin);
    const t = new THREE.Mesh(tyre, black); t.rotation.z = Math.PI / 2; t.castShadow = true; spin.add(t);
    const r = new THREE.Mesh(rim, chrome); r.rotation.z = Math.PI / 2; spin.add(r);
    wheels.push({ pivot: pivot, spin: spin, front: sz > 0 });
  }
  // Number plate panel for a little detail.
  const pc = document.createElement('canvas'); pc.width = 128; pc.height = 64;
  const pg = pc.getContext('2d');
  pg.fillStyle = '#f4f1e0'; pg.fillRect(0, 0, 128, 64);
  pg.fillStyle = '#111'; pg.font = 'bold 40px Arial'; pg.textAlign = 'center'; pg.fillText('PIT', 64, 46);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.25), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pc) }));
  plate.position.set(0, 0.55, -2.3); plate.rotation.y = Math.PI;
  body.add(plate);
  // Nitro flame (hidden until boosting).
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.6, 8), new THREE.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0.8 }));
  flame.rotation.x = -Math.PI / 2;
  flame.position.set(0, 0.6, -3.1);
  flame.visible = false;
  g.add(flame);
  return { root: g, body: body, wheels: wheels, flame: flame };
};

RACE.Car = function (opts) {
  this.track = opts.track;
  this.color = opts.color || 0xe53935;
  this.name = opts.name || 'Driver';
  this.isPlayer = !!opts.player;
  this.ai = opts.ai || null;           // { lane, pace }
  this.x = opts.x || 0; this.z = opts.z || 0; this.h = opts.h || 0;
  this.vf = 0;                         // forward speed (m/s)
  this.vr = 0;                         // sideways speed, right positive
  this.yaw = 0;                        // yaw rate (rad/s), right positive
  this.steerNow = 0;
  this.hint = -1;
  this.lastS = 0; this.laps = -1; this.prog = 0; this.s = 0; this.off = 0;   // grid starts at laps -1 (behind the line)
  this.lap = 0; this.lapStart = 0; this.lapTimes = []; this.bestLap = 0; this.totalLaps = 3; this.clock = 0; this.nitroOn = false;
  this.finished = false; this.finishT = 0; this.place = 1;
  this.nitro = 1;                      // 0..1 nitro tank
  this.boostT = 0;                     // seconds of pad boost left
  this.wallHits = 0; this.bumpT = 0; this.tyre = 1;
  this.spin = 0;
  this.onRoad = true;
  this.sumDrift = 0;
  this.mesh = RACE.buildCarMesh(this.color);
  this.mesh.root.userData.car = this;
  opts.scene.add(this.mesh.root);
  this.sync();
};

// Runs one physics step. input = { throttle, brake, steer, hb, nitro } for the player; AI computes its own.
RACE.Car.prototype.step = function (dt, input) {
  const T = this.track, W2 = T.width / 2;
  // Track position and progress.
  const q = T.query(this.x, this.z, this.hint);
  this.hint = q.i;
  this.s = q.s; this.off = q.off;
  let d = this.s - this.lastS;
  if (d < -T.length / 2) { this.laps++; this.onLap(); }
  else if (d > T.length / 2) { this.laps--; }
  this.lastS = this.s;
  this.prog = this.laps * T.length + this.s;
  const absOff = Math.abs(this.off);
  this.onRoad = absOff < W2 + 1.6;
  const grass = absOff > W2 + 1.6;

  // Controls.
  let thr = 0, brk = 0, st = 0, hb = false, nit = false;
  if (input) { thr = input.throttle || 0; brk = input.brake || 0; st = input.steer || 0; hb = !!input.hb; nit = !!input.nitro; }
  if (this.ai) { const c = this.aiControls(dt); thr = c.throttle; brk = c.brake; st = c.steer; }

  // Engine and drive force.
  const pad = this.boostT > 0 ? 1.18 : 1;
  const vmax = (this.topSpeed || (this.isPlayer ? 74 : 70)) * pad * (grass ? 0.78 : 1) * (this.dmgF || 1);
  let acc = 0;
  if (thr > 0 && this.vf < vmax) acc += thr * (this.vf < 12 ? 9.5 : 7.2) * (this.accK || 1) * (1 - Math.max(0, this.vf) / (vmax + 4)) * pad;
  if (nit && this.nitro > 0 && this.isPlayer && thr > 0) { acc += 9; this.nitro = Math.max(0, this.nitro - dt * 0.22); }
  if (brk > 0) {
    if (this.vf > 1) acc -= brk * 16;
    else acc -= brk * 5;      // reverse
  }
  acc -= 0.0009 * this.vf * Math.abs(this.vf) + (grass ? 2.5 : 0.25) * Math.sign(this.vf) * Math.min(1, Math.abs(this.vf) / 2);
  // Steering: the wheel turns faster at low speed, less at high speed.
  const maxTurn = (2.25 / (1 + Math.abs(this.vf) / 32) + 0.45) * (this.turnK || 1);
  const wantYaw = st * maxTurn * Math.sign(this.vf || 1) * Math.min(1, 0.35 + Math.abs(this.vf) / 9);
  this.yaw += (wantYaw - this.yaw) * Math.min(1, dt * (st === 0 ? 5 : 7));
  // Grip. Handbrake and grass break traction, so the car slides.
  let grip = this.gripBase || 7.5;
  if (hb) grip = 2.1;
  if (grass) grip = Math.min(grip, 3.6);
  grip *= (this.gripMul || 1);   // rain lowers grip
  if (absOff > W2 + 1.6) grip *= 0.7;
  // Rotating-frame dynamics: turning pushes the car sideways, and grip pulls it back.
  this.vf += (acc + this.yaw * this.vr) * dt;
  this.vr += (-this.yaw * this.vf - grip * this.vr) * dt;
  if (hb && this.vf > 0) this.vf -= 6 * dt;
  this.sumDrift = Math.abs(this.vr) * (Math.abs(this.vf) > 12 ? 1 : 0);
  this.h += this.yaw * dt;
  const fx = Math.sin(this.h), fz = Math.cos(this.h), rx = Math.cos(this.h), rz = -Math.sin(this.h);
  this.x += (fx * this.vf + rx * this.vr) * dt;
  this.z += (fz * this.vf + rz * this.vr) * dt;

  // Walls: the barrier pushes back and bleeds speed.
  const wallLim = RACE.WALL_OFF - 1.2;
  if (absOff > wallLim) {
    const sgn = Math.sign(this.off);
    const n = T.nrm[q.i];
    const back = absOff - wallLim;
    this.x -= n.x * sgn * back;
    this.z -= n.z * sgn * back;
    const vn = this.vr;
    if (Math.abs(vn) > 1 || Math.abs(this.vf) > 8) {
      this.vr = -vn * 0.35;
      this.vf *= 0.82;
      this.wallHits++;
      this.bumpT = 0.25;
      if (this.isPlayer) { VS_RACE_EVENTS.wall && VS_RACE_EVENTS.wall(Math.abs(vn)); }
    }
  }
  // Boost pads.
  for (const p of T.pads) {
    if (G3.dist2(this.x, this.z, p.x, p.z) < 9) { if (this.boostT <= 0) { this.boostT = 1.6; if (this.isPlayer) VS_RACE_EVENTS.pad && VS_RACE_EVENTS.pad(); } }
  }
  if (this.boostT > 0) this.boostT -= dt;
  if (this.bumpT > 0) this.bumpT -= dt;
  this.sync(dt, thr, grass);
};

// Called when the car crosses the start line going forward. The first crossing
// (from the grid, which sits behind the line) starts lap 1 without recording a time.
RACE.Car.prototype.onLap = function () {
  const now = this.clock || 0;
  if (this.laps === 0) { this.lapStart = now; this.lap = 1; return; }
  const lt = now - this.lapStart;
  this.lapTimes.push(lt);
  if (!this.bestLap || lt < this.bestLap) this.bestLap = lt;
  this.lapStart = now;
  this.lap = Math.min(this.totalLaps || 3, this.laps + 1);
  if (this.laps >= (this.totalLaps || 3) && !this.finished) { this.finished = true; this.finishT = now; }
};

// AI: follow a lane ahead, slow for corners, and steer toward the target point.
RACE.Car.prototype.aiControls = function (dt) {
  const T = this.track;
  const look = 12 + Math.max(0, this.vf) * 0.8;
  // Overtaking: if a slower car is close ahead, shift the lane toward the side with more room.
  const fx = Math.sin(this.h), fz = Math.cos(this.h);
  let blockedBy = null;
  for (const o of this.others || []) {
    if (o === this || o.finished) continue;
    const dx = o.x - this.x, dz = o.z - this.z;
    const along = dx * fx + dz * fz;
    if (along < 1 || along > 16) continue;
    if (Math.abs(-dx * fz + dz * fx) > 3.2) continue;
    blockedBy = o;
    break;
  }
  if (blockedBy && this.vf > blockedBy.vf + 1) {
    const side = blockedBy.off > 0 ? -1 : 1;
    this.ai.laneWant = G3.clamp((this.ai.laneBase || 0) + side * 3.2, -5.2, 5.2);
  } else if (this.ai.laneWant !== undefined) {
    this.ai.laneWant = this.ai.lane;
  }
  if (this.ai.laneWant !== undefined && this.ai.laneWant !== this.ai.lane) this.ai.lane += (this.ai.laneWant - this.ai.lane) * Math.min(1, dt * 1.2);
  if (this.ai.laneBase === undefined) this.ai.laneBase = this.ai.lane;
  const tgt = T.at(this.s + look, this.ai.lane);
  const desired = Math.atan2(tgt.x - this.x, tgt.z - this.z);
  const err = G3.angDiff(this.h, desired);
  const steer = G3.clamp(err * 2.6, -1, 1);
  // Corner speed: look ahead along the lap for the sharpest bend.
  let maxC = 0;
  const idx = this.hint < 0 ? 0 : this.hint;
  for (let k = 0; k < 30; k += 3) maxC = Math.max(maxC, T.curv[(idx + k) % T.n]);
  // Rubber-banding: AI cars behind the player push a little harder, cars ahead ease off.
  let rb = 1;
  const pl = (this.others || []).find(c => c.isPlayer);
  if (pl && this.prog !== undefined) rb = G3.clamp(1 + (pl.prog - this.prog) * 0.00005, 0.97, 1.05);
  // Small human-like mistakes: a slow wobble in the steering, and slightly slower on a bad line.
  const wob = Math.sin(this.clock * 0.9 + (this.ai.phase || 0)) * 0.035;
  const cap = (82 / (1 + maxC * 2.6)) * this.ai.pace * rb * (this.bumpT > 0 ? 0.6 : 1);
  const err2 = cap - this.vf;
  let thr = 0, brk = 0;
  if (err2 > 0.5) thr = G3.clamp(err2 * 0.25, 0.2, 1);
  else if (err2 < -1) brk = G3.clamp(-err2 * 0.22, 0, 1);
  if (Math.abs(err) > 1.2 && this.vf > 14) brk = Math.max(brk, 0.3);
  return { throttle: thr, brake: brk, steer: G3.clamp(steer + wob, -1, 1) };
};

RACE.Car.prototype.sync = function (dt, thr, grass) {
  const m = this.mesh;
  m.root.position.set(this.x, 0, this.z);
  m.root.rotation.set(0, this.h, 0);
  // Body roll and pitch from sideways and forward acceleration.
  const roll = G3.clamp(-this.yaw * this.vf * 0.012, -0.12, 0.12);
  const pitch = G3.clamp(-(thr || 0) * 0.03 + (this.vf > 0 ? 0 : 0), -0.05, 0.05);
  m.body.rotation.set(pitch, 0, roll);
  const spinStep = this.vf * (dt || 0.016) / 0.45;
  for (const w of m.wheels) { w.spin.rotation.x += spinStep; if (w.front) w.pivot.rotation.y = this.steerNow * 0.4; }
  m.flame.visible = this.boostT > 0 || (this.isPlayer && this.nitroOn);
  m.flame.material.opacity = 0.5 + Math.random() * 0.4;
  if (this.bumpT > 0) m.body.position.y = Math.sin(this.bumpT * 60) * 0.05; else m.body.position.y = 0;
  this.steerNow = G3.clamp(this.yaw / 2.2, -1, 1);
};

// Race-level events (sound and feedback). Filled in by race.js.
var VS_RACE_EVENTS = window.VS_RACE_EVENTS = {};

// Simple round-body collision between two cars.
RACE.bump = function (a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
  const min = 2.6;
  if (d <= 0.001 || d >= min) return false;
  const nx = dx / d, nz = dz / d, push = (min - d) * 0.5;
  a.x -= nx * push; a.z -= nz * push;
  b.x += nx * push; b.z += nz * push;
  // Exchange a little speed along the normal.
  const va = a.vf, vb = b.vf;
  const rel = (vb - va);
  const k = 0.25;
  a.vf += rel * k; b.vf -= rel * k;
  a.bumpT = b.bumpT = 0.18;
  return Math.abs(rel) > 3;
};
