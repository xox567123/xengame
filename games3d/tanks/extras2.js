/* ==========================================================================
   TANK SIEGE — extras2.js
   More battlefield life: track marks left behind moving tanks, engine smoke
   from a badly damaged hull, ammunition crates dropped by destroyed tanks,
   the hints shown at the start of each mission, and the campaign-complete
   card.
   ========================================================================== */

/* ---------------- track marks ---------------- */
// Dark tread decals laid behind a tank as it moves. Fade and are recycled.
TS.TrackMarks = function (scene) {
  this.scene = scene;
  this.marks = [];
  this.max = 260;
  this.geo = new THREE.PlaneGeometry(0.5, 0.9);
  this.mat = new THREE.MeshBasicMaterial({ color: 0x14110e, transparent: true, opacity: 0.45, depthWrite: false });
};

TS.TrackMarks.prototype.lay = function (tank) {
  if (!tank.alive) return;
  const dist = Math.hypot(tank.x - (tank.lastMarkX || 0), tank.z - (tank.lastMarkZ || 0));
  if (dist < 1.6) return;
  tank.lastMarkX = tank.x; tank.lastMarkZ = tank.z;
  const f = tank.forward();
  const r = { x: Math.cos(tank.yaw), z: -Math.sin(tank.yaw) };
  for (const side of [-1, 1]) {
    const m = new THREE.Mesh(this.geo, this.mat.clone());
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = tank.yaw;
    m.position.set(tank.x - f.x * 0.3 + r.x * side * 1.45 * tank.def.scale, 0.04, tank.z - f.z * 0.3 + r.z * side * 1.45 * tank.def.scale);
    this.scene.add(m);
    this.marks.push({ m: m, life: 20 });
  }
  while (this.marks.length > this.max) {
    const old = this.marks.shift();
    this.scene.remove(old.m);
    old.m.material.dispose();
  }
};

TS.TrackMarks.prototype.update = function (dt) {
  for (let k = this.marks.length - 1; k >= 0; k--) {
    const t = this.marks[k];
    t.life -= dt;
    t.m.material.opacity = Math.max(0, Math.min(0.45, t.life * 0.1));
    if (t.life <= 0) { this.scene.remove(t.m); t.m.material.dispose(); this.marks.splice(k, 1); }
  }
};

TS.TrackMarks.prototype.clear = function () {
  for (const t of this.marks) this.scene.remove(t.m);
  this.marks = [];
};

/* ---------------- damage smoke ---------------- */
// Smoke puffs rising from a tank under half health; heavier as it nears death.
TS.DamageSmoke = function (scene) {
  this.scene = scene;
  this.puffs = [];
  this.geo = new THREE.SphereGeometry(0.6, 8, 6);
  this.mat = new THREE.MeshBasicMaterial({ color: 0x2b2b2b, transparent: true, opacity: 0.5, depthWrite: false });
};

TS.DamageSmoke.prototype.update = function (dt, tanks) {
  for (const t of tanks) {
    if (!t.alive || t.hp > t.maxHp * 0.5) continue;
    t.smokeT = (t.smokeT || 0) - dt;
    const rate = t.hp < t.maxHp * 0.25 ? 0.07 : 0.14;
    if (t.smokeT <= 0) {
      t.smokeT = rate;
      const m = new THREE.Mesh(this.geo, this.mat.clone());
      m.position.set(t.x + (Math.random() - 0.5) * 0.8, 3.0 * t.def.scale, t.z + (Math.random() - 0.5) * 0.8);
      this.scene.add(m);
      this.puffs.push({ m: m, life: 2.4, vy: 1.4 + Math.random() });
    }
  }
  for (let k = this.puffs.length - 1; k >= 0; k--) {
    const p = this.puffs[k];
    p.life -= dt;
    p.m.position.y += p.vy * dt;
    p.m.position.x += dt * 0.4;
    const f = 1 + (2.4 - p.life) * 0.7;
    p.m.scale.setScalar(f);
    p.m.material.opacity = Math.max(0, Math.min(0.5, p.life * 0.25));
    if (p.life <= 0) { this.scene.remove(p.m); this.puffs.splice(k, 1); }
  }
};

TS.DamageSmoke.prototype.clear = function () {
  for (const p of this.puffs) this.scene.remove(p.m);
  this.puffs = [];
};

/* ---------------- ammunition crates ---------------- */
// Crates that restock armour-piercing or smoke rounds when driven over.
TS.AmmoCrates = function (scene) {
  this.scene = scene;
  this.list = [];
  this.geo = new THREE.BoxGeometry(1.2, 0.9, 1.2);
  this.mats = {
    ap: new THREE.MeshStandardMaterial({ color: 0x8a7a3a, emissive: 0x3a3010, emissiveIntensity: 0.5, roughness: 0.6 }),
    smoke: new THREE.MeshStandardMaterial({ color: 0x9aa7b5, emissive: 0x2a3040, emissiveIntensity: 0.4, roughness: 0.6 })
  };
};

TS.AmmoCrates.prototype.spawn = function (x, z, kind) {
  const m = new THREE.Mesh(this.geo, this.mats[kind]);
  m.position.set(x, 0.5, z);
  m.rotation.y = Math.random() * 3;
  this.scene.add(m);
  this.list.push({ x: x, z: z, kind: kind, mesh: m, t: Math.random() * 5 });
};

// Returns the crates a tank drove over this frame.
TS.AmmoCrates.prototype.update = function (dt, player) {
  const got = [];
  for (let k = this.list.length - 1; k >= 0; k--) {
    const c = this.list[k];
    c.t += dt;
    c.mesh.position.y = 0.5 + Math.sin(c.t * 2) * 0.08;
    if (player.alive && Math.hypot(c.x - player.x, c.z - player.z) < 2.2) {
      got.push(c);
      this.scene.remove(c.mesh);
      this.list.splice(k, 1);
    }
  }
  return got;
};

TS.AmmoCrates.prototype.clear = function () {
  for (const c of this.list) this.scene.remove(c.mesh);
  this.list = [];
};

/* ---------------- hints and summary ---------------- */
// Short hint for each mission, shown as the mission starts.
TS.MISSION_HINTS = [
  'Use the mouse to aim the turret and left click to fire. Steer with A and D.',
  'Depots have red beacons. Two HE hits level a house; depots need more.',
  'Red rings show where artillery will land. Move off the ring before it falls.',
  'Keep moving. Standing still lets the enemy line up a shot.',
  'Heavy tanks are slow. Circle them and fire on the side armour.',
  'The warlord keeps its distance. Smoke blinds it while you close in.'
];

// Campaign complete card text: the total score and a rating.
TS.campaignRating = function (score) {
  if (score >= 9000) return 'Supreme Commander';
  if (score >= 6000) return 'Armoured Hero';
  if (score >= 3000) return 'Veteran Driver';
  return 'Recruit';
};

// Ammo crate drop chance for a destroyed tank of a kind.
TS.crateChance = function (kind) {
  return kind === 'heavy' || kind === 'boss' ? 0.8 : kind === 'light' ? 0.35 : 0.2;
};

/* ---------------- shell trajectory preview ---------------- */
// Dashed arc from the muzzle to the aim point, so the player can judge the drop.
TS.Trajectory = function (scene) {
  this.n = 28;
  this.pos = new Float32Array(this.n * 3);
  this.geo = new THREE.BufferGeometry();
  this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
  this.line = new THREE.Line(this.geo, new THREE.LineDashedMaterial({ color: 0xffe08a, dashSize: 0.9, gapSize: 0.6, transparent: true, opacity: 0.75, depthWrite: false }));
  this.line.frustumCulled = false;
  this.line.visible = false;
  scene.add(this.line);
};

TS.Trajectory.prototype.show = function (from, to) {
  const b = TS.ballistic(from.x, from.y, from.z, to.x, to.z);
  const g = TS.G;
  // Time to reach the ground from the muzzle height.
  const T = (b.vy + Math.sqrt(Math.max(0, b.vy * b.vy + 2 * g * from.y))) / g;
  for (let i = 0; i < this.n; i++) {
    const t = T * i / (this.n - 1);
    this.pos[i * 3] = from.x + b.vx * t;
    this.pos[i * 3 + 1] = Math.max(0.1, from.y + b.vy * t - 0.5 * g * t * t);
    this.pos[i * 3 + 2] = from.z + b.vz * t;
  }
  this.geo.attributes.position.needsUpdate = true;
  this.line.computeLineDistances();
  this.line.visible = true;
};

TS.Trajectory.prototype.hide = function () { this.line.visible = false; };
