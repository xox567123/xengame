/* ==========================================================================
   PIT STOP RACER — extras.js
   Rain on the coastal circuit (streaks, lower grip, a wet-track warning),
   the pit crew who work on the car during a stop, engine sound for AI cars
   near you, race statistics, and the jump-start check.
   ========================================================================== */

// ---------- Rain ----------
RACE.Rain = function (scene) {
  this.scene = scene;
  const N = 900, BOX = 60;
  this.N = N; this.BOX = BOX;
  this.seed = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    this.seed[i * 3] = Math.random() * BOX;
    this.seed[i * 3 + 1] = Math.random() * 30;
    this.seed[i * 3 + 2] = Math.random() * BOX;
  }
  this.pos = new Float32Array(N * 6);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
  this.lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xbfd8ff, transparent: true, opacity: 0.4, depthWrite: false }));
  this.lines.frustumCulled = false;
  this.lines.visible = false;
  scene.add(this.lines);
  this.amount = 0;      // 0..1, smoothed
  this.target = 0;
  this.t = 0;
  this.sheen = 0;
};

RACE.Rain.prototype.update = function (dt, cx, cz) {
  this.amount = VS_DAMP(this.amount, this.target, 0.6, dt);
  this.lines.visible = this.amount > 0.03;
  if (!this.lines.visible) return;
  this.t += dt;
  const n = Math.floor(this.N * G3.clamp(this.amount, 0.1, 1));
  const speed = 26 + this.amount * 12;
  for (let i = 0; i < this.N; i++) {
    const o = i * 6;
    if (i >= n) { this.pos[o + 1] = this.pos[o + 4] = -999; continue; }
    let y = this.seed[i * 3 + 1] - speed * this.t * (0.85 + (i % 5) * 0.04);
    y = ((y % 30) + 30) % 30;
    const x = cx + ((this.seed[i * 3] + this.BOX / 2) % this.BOX) - this.BOX / 2;
    const z = cz + ((this.seed[i * 3 + 2] + this.BOX / 2) % this.BOX) - this.BOX / 2;
    this.pos[o] = x; this.pos[o + 1] = y + 0.5; this.pos[o + 2] = z;
    this.pos[o + 3] = x - 0.35; this.pos[o + 4] = y + 1.4; this.pos[o + 5] = z - 0.35;
  }
  this.lines.geometry.attributes.position.needsUpdate = true;
  this.lines.material.opacity = 0.2 + this.amount * 0.3;
};

function VS_DAMP(a, b, k, dt) { return b + (a - b) * Math.exp(-k * dt); }

// ---------- Pit crew ----------
RACE.Crew = function (scene, box) {
  this.members = [];
  const off = [-3.2, -1.1, 1.0, 3.1];
  const rx = Math.cos(box.h), rz = -Math.sin(box.h);
  const fx = Math.sin(box.h), fz = Math.cos(box.h);
  const suits = [0xff7a1a, 0x1e88e5, 0xffd23a, 0xffffff];
  for (let k = 0; k < off.length; k++) {
    const g = new THREE.Group();
    const suit = new THREE.MeshStandardMaterial({ color: suits[k % suits.length], roughness: 0.8 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xd9a77e, roughness: 0.9 });
    const helmet = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.5 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.8, 0.3), suit); body.position.y = 1.2; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), skin); head.position.y = 1.85; g.add(head);
    const hat = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), helmet); hat.position.y = 1.9; g.add(hat);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.7, 0.14), suit); armL.position.set(-0.36, 1.2, 0); g.add(armL);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.7, 0.14), suit); armR.position.set(0.36, 1.2, 0); g.add(armR);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.8, 0.18), new THREE.MeshStandardMaterial({ color: 0x222 })); legL.position.set(-0.13, 0.4, 0); g.add(legL);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.8, 0.18), new THREE.MeshStandardMaterial({ color: 0x222 })); legR.position.set(0.13, 0.4, 0); g.add(legR);
    const side = k < 2 ? -1 : 1;
    const cross = Math.abs(off[k]);
    g.position.set(box.x + rx * off[k] * 0.9 + fx * (side * 0), 0, box.z + rz * off[k] * 0.9);
    g.position.x += fx * 3 * (k % 2 ? 1 : -1);
    g.position.z += fz * 3 * (k % 2 ? 1 : -1);
    g.rotation.y = box.h + (k % 2 ? 0 : Math.PI);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    scene.add(g);
    this.members.push({ g: g, armL: armL, armR: armR, legL: legL, legR: legR, phase: k * 0.7, base: g.position.clone(), cross: cross });
  }
};

// active: a car is in the box; t: time for animation.
RACE.Crew.prototype.update = function (dt, active, t) {
  for (const m of this.members) {
    if (active) {
      const w = Math.sin(t * 9 + m.phase);
      m.armR.rotation.x = -1.6 + w * 0.7;     // waving the tools
      m.armL.rotation.x = -0.6 + Math.cos(t * 7 + m.phase) * 0.4;
      m.g.position.y = Math.abs(Math.sin(t * 9 + m.phase)) * 0.08;
    } else {
      m.armR.rotation.x = G3.damp(m.armR.rotation.x, 0, 6, dt);
      m.armL.rotation.x = G3.damp(m.armL.rotation.x, 0, 6, dt);
      m.g.position.y = G3.damp(m.g.position.y, 0, 6, dt);
    }
  }
};

// ---------- AI engine sound: nearby AI cars are heard quietly ----------
RACE.EngineBank = function () {
  this.handles = new Map();
};
RACE.EngineBank.prototype.update = function (cars, player) {
  for (const c of cars) {
    if (c.isPlayer) continue;
    let h = this.handles.get(c);
    if (!h) { h = G3.audio.engine(38); this.handles.set(c, h); }
    const d = G3.dist2(c.x, c.z, player.x, player.z);
    const near = d < 120 && !c.finished;
    h.setRpm(near, G3.clamp(Math.abs(c.vf) / 80, 0, 1), near ? 0.5 : 0);
  }
};

// ---------- Race statistics ----------
RACE.Stats = function () {
  this.topSpeed = 0; this.sumSpeed = 0; this.samples = 0; this.driftT = 0; this.jumps = 0;
};
RACE.Stats.prototype.update = function (dt, car) {
  this.topSpeed = Math.max(this.topSpeed, car.vf);
  this.sumSpeed += Math.max(0, car.vf); this.samples++;
  if (car.skid > 0.5) this.driftT += dt;
};
RACE.Stats.prototype.avg = function () { return this.samples ? this.sumSpeed / this.samples : 0; };

// ---------- Oil spills: drive through one and the grip drops for two seconds ----------
RACE.Hazards = function (scene, track, seed) {
  this.items = [];
  const R = G3.makeRng(seed + 5);
  const L = track.length;
  const count = 5;
  for (let k = 0; k < count; k++) {
    const s = (0.18 + (k / count) * 0.72) * L + R() * 40;
    if (track.pit && Math.abs(s - track.pit.s) < 40) continue;
    const off = (R() * 2 - 1) * (track.width / 2 - 3.2);
    const p = track.at(s, off);
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(3.2, 22), new THREE.MeshBasicMaterial({ color: 0x0c0c10, transparent: true, opacity: 0.7, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = R() * 3;
    mesh.position.set(p.x, 0.045, p.z);
    scene.add(mesh);
    this.items.push({ x: p.x, z: p.z, mesh: mesh, hit: new Set() });
  }
};

RACE.Hazards.prototype.update = function (dt, cars, fx, onHit) {
  for (const c of cars) {
    c.hazT = Math.max(0, (c.hazT || 0) - dt);
  }
  for (const h of this.items) {
    for (const c of cars) {
      const inside = G3.dist2(c.x, c.z, h.x, h.z) < 3.2;
      if (inside && !h.hit.has(c)) {
        h.hit.add(c);
        c.hazT = 2.0;
        fx.dust(c.x, c.z);
        if (onHit && c.isPlayer) onHit();
      } else if (!inside && h.hit.has(c) && G3.dist2(c.x, c.z, h.x, h.z) > 6) {
        h.hit.delete(c);
      }
    }
  }
};
