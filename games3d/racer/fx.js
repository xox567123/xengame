/* ==========================================================================
   PIT STOP RACER — fx.js
   Visual feedback: a pooled particle system (tyre smoke, sparks, dust),
   skid marks that lay down on the road while a car slides, and the sound
   cues for tyre squeal, wall crashes and boost. Everything is pooled so the
   game never allocates while racing.
   ========================================================================== */

RACE.FX = function (scene) {
  this.scene = scene;
  // Particles: one Points object, colours and sizes per particle.
  const N = 420;
  this.N = N;
  this.pos = new Float32Array(N * 3);
  this.col = new Float32Array(N * 3);
  this.p = [];
  for (let i = 0; i < N; i++) this.p.push({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, g: 0, r: 1, gr: 1, b: 1, size: 1, drag: 0 });
  this.next = 0;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
  const mat = new THREE.PointsMaterial({ size: 1.6, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, sizeAttenuation: true });
  this.points = new THREE.Points(geo, mat);
  this.points.frustumCulled = false;
  scene.add(this.points);
  // Skid marks: a ring of quads laid down on the road, oldest overwritten first.
  this.SK = 2400;
  this.skPos = new Float32Array(this.SK * 6 * 3);
  this.skCol = new Float32Array(this.SK * 6 * 3);
  this.skNext = 0;
  this.skCount = 0;
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(this.skPos, 3));
  sg.setAttribute('color', new THREE.BufferAttribute(this.skCol, 3));
  this.skid = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false }));
  this.skid.frustumCulled = false;
  scene.add(this.skid);
  this.skLast = new Map();      // car -> last rear-wheel points
  this.squealT = 0;
};

RACE.FX.prototype.spawn = function (x, y, z, vx, vy, vz, life, size, r, g, b, grav, drag) {
  const i = this.next;
  this.next = (this.next + 1) % this.N;
  const q = this.p[i];
  q.life = life; q.max = life;
  q.vx = vx; q.vy = vy; q.vz = vz;
  q.g = grav || 0; q.drag = drag || 0;
  q.r = r; q.gr = g; q.b = b; q.size = size;
  this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
};

// Tyre smoke from the rear wheels of a sliding car.
RACE.FX.prototype.smoke = function (car, dt) {
  const k = car.skid || 0;
  if (k < 0.3) return;
  const rx = Math.cos(car.h), rz = -Math.sin(car.h), fx = Math.sin(car.h), fz = Math.cos(car.h);
  for (const side of [-1, 1]) {
    if (Math.random() > 0.6) continue;
    const x = car.x - fx * 1.4 + rx * side * 0.95, z = car.z - fz * 1.4 + rz * side * 0.95;
    this.spawn(x, 0.4, z, (Math.random() - 0.5) * 1.5 - fx * 2, 1 + Math.random(), (Math.random() - 0.5) * 1.5 - fz * 2, 0.9 + Math.random() * 0.5, 2.4, 0.85, 0.85, 0.85, -0.6, 1.2);
  }
};

RACE.FX.prototype.sparks = function (x, y, z, n) {
  for (let i = 0; i < (n || 14); i++) {
    this.spawn(x, y, z, (Math.random() - 0.5) * 9, 2 + Math.random() * 6, (Math.random() - 0.5) * 9, 0.4 + Math.random() * 0.3, 0.7, 1, 0.8, 0.3, 14, 0.1);
  }
};

RACE.FX.prototype.dust = function (x, z) {
  for (let i = 0; i < 6; i++) this.spawn(x + (Math.random() - 0.5) * 3, 0.5, z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2, 1 + Math.random(), (Math.random() - 0.5) * 2, 1.0, 2.0, 0.72, 0.62, 0.45, -0.5, 1);
};

// Lays a skid mark quad from the previous rear-wheel point to the current one.
RACE.FX.prototype.skidMark = function (car) {
  const k = car.skid || 0;
  const last = this.skLast.get(car);
  const rx = Math.cos(car.h), rz = -Math.sin(car.h), fx = Math.sin(car.h), fz = Math.cos(car.h);
  const pts = [];
  for (const side of [-1, 1]) pts.push({ x: car.x - fx * 1.4 + rx * side * 0.95, z: car.z - fz * 1.4 + rz * side * 0.95 });
  if (k > 0.35 && last) {
    const sh = 0.13;
    for (let s = 0; s < 2; s++) {
      const a = last[s], b = pts[s];
      const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
      const px = -dz / L * sh, pz = dx / L * sh;
      const v = [a.x + px, 0.04, a.z + pz, a.x - px, 0.04, a.z - pz, b.x + px, 0.04, b.z + pz, b.x - px, 0.04, b.z - pz];
      const base = this.skNext * 18;
      const tri = [0, 1, 2, 1, 3, 2];
      for (let t = 0; t < 6; t++) for (let c = 0; c < 3; c++) this.skPos[base + t * 3 + c] = v[tri[t] * 3 + c];
      for (let t = 0; t < 6; t++) { this.skCol[base + t * 3] = 0.08; this.skCol[base + t * 3 + 1] = 0.08; this.skCol[base + t * 3 + 2] = 0.09; }
      this.skNext = (this.skNext + 1) % this.SK;
      this.skCount = Math.min(this.SK, this.skCount + 1);
    }
    this.skid.geometry.attributes.position.needsUpdate = true;
    this.skid.geometry.attributes.color.needsUpdate = true;
  }
  this.skLast.set(car, pts);
};

RACE.FX.prototype.update = function (dt, cars) {
  // Particles.
  for (let i = 0; i < this.N; i++) {
    const q = this.p[i];
    if (q.life <= 0) { this.col[i * 3] = this.col[i * 3 + 1] = this.col[i * 3 + 2] = 0; this.pos[i * 3 + 1] = -999; continue; }
    q.life -= dt;
    q.vy -= q.g * dt;
    if (q.drag) { const k = Math.exp(-q.drag * dt); q.vx *= k; q.vz *= k; }
    this.pos[i * 3] += q.vx * dt;
    this.pos[i * 3 + 1] += q.vy * dt;
    this.pos[i * 3 + 2] += q.vz * dt;
    if (this.pos[i * 3 + 1] < 0.05) this.pos[i * 3 + 1] = 0.05;
    const f = Math.max(0, q.life / q.max);
    this.col[i * 3] = q.r * f; this.col[i * 3 + 1] = q.gr * f; this.col[i * 3 + 2] = q.b * f;
  }
  this.points.geometry.attributes.position.needsUpdate = true;
  this.points.geometry.attributes.color.needsUpdate = true;
  this.points.material.size = 1.6;
  // Skid marks and smoke for every car that is sliding.
  for (const c of cars) {
    if (c.skid > 0.3) { this.skidMark(c); this.smoke(c, dt); }
    else this.skLast.delete(c);
  }
  // Tyre squeal for the player.
  const p = cars[0];
  this.squealT -= dt;
  if (p && p.isPlayer && p.skid > 0.5 && this.squealT <= 0) { this.squealT = 0.35; G3.audio.noise(0.3, 2600, 3, 0.12, 'bandpass'); }
};

// Lays fade-out for skid marks by darkening old quads over time: call occasionally.
RACE.FX.prototype.fadeMarks = function () {
  for (let i = 0; i < this.SK * 18; i += 3) {
    this.skCol[i] *= 0.985; this.skCol[i + 1] *= 0.985; this.skCol[i + 2] *= 0.985;
  }
  this.skid.geometry.attributes.color.needsUpdate = true;
};

RACE.FX.prototype.clear = function () {
  this.skPos.fill(0); this.skCol.fill(0); this.skNext = 0; this.skCount = 0; this.skLast.clear();
  this.skid.geometry.attributes.position.needsUpdate = true;
  this.skid.geometry.attributes.color.needsUpdate = true;
  for (let i = 0; i < this.N; i++) this.p[i].life = 0;
};
