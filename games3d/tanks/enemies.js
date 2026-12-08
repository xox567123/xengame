/* ==========================================================================
   TANK SIEGE — enemies.js
   Enemy behaviour. Enemy tanks patrol near their base, spot the player
   with a line-of-sight test, keep a preferred range and fire at a point the
   player will probably reach (leading the target). Artillery batteries mark
   a telegraph ring and then drop a barrage. Static turrets track the player
   and fire. Infantry wander and shoot at close range.
   ========================================================================== */

// Enemy tank brain: patrol until the player is seen, then engage.
TS.TankAI = function (tank, home) {
  this.tank = tank;
  this.home = home;
  this.state = 'patrol';
  this.goal = null;
  this.goalT = 0;
  this.lastSeen = -99;
};

TS.TankAI.dmgFor = { light: 14, heavy: 22, boss: 30, turret: 12 };

TS.TankAI.prototype.update = function (dt, g) {
  const t = this.tank, p = g.player, world = g.world;
  if (!t.alive) return;
  t.reload -= dt;
  const dist = Math.hypot(p.x - t.x, p.z - t.z);
  const seen = p.alive && dist < 96 && world.los(t.x, t.z, p.x, p.z, 1.5);
  if (seen) { this.lastSeen = g.time; this.state = 'engage'; }
  else if (g.time - this.lastSeen > 5) this.state = 'patrol';
  const dmg = TS.TankAI.dmgFor[t.kind] || 14;

  // Static emplacement: track and shoot, never drive.
  if (t.def.fixed) {
    if (this.state !== 'engage' || dist > 78) { t.aimTurret(t.yaw, dt); return; }
    const err = t.aimTurret(TS.angTo(p.x - t.x, p.z - t.z), dt);
    if (t.reload <= 0 && Math.abs(err) < 0.05) {
      t.fireAt(g.weapons, p.x, p.z, 'enemy', 'enemy', dmg, 3.0, 0, 2.0 + dist * 0.03);
      g.sound('enemyFire');
    }
    return;
  }

  if (this.state === 'engage') {
    // Lead the target by the shell's flight time, with a damped velocity estimate.
    const flight = dist / TS.SHELL_SPEED;
    const lead = { x: p.x + (p.vx || 0) * flight * 0.8, z: p.z + (p.vz || 0) * flight * 0.8 };
    const desired = t.kind === 'heavy' || t.kind === 'boss' ? 58 : 42;
    const st = t.steerToward(p.x, p.z);
    if (dist > desired + 6) t.drive(dt, st.throttle, st.steer, world);
    else if (dist < desired - 8) t.drive(dt, -0.6, -st.steer * 0.5, world);
    else t.drive(dt, 0.15, st.steer * 0.9, world);
    const err = t.aimTurret(TS.angTo(lead.x - t.x, lead.z - t.z), dt);
    if (t.reload <= 0 && Math.abs(err) < 0.06 && dist < 90) {
      const spread = 1.2 + dist * 0.035;
      t.fireAt(g.weapons, lead.x, lead.z, 'enemy', 'enemy', dmg, 3.2, 0, spread);
      g.sound('enemyFire');
      t.reload = t.def.reload * (0.8 + Math.random() * 0.5);
    }
    return;
  }

  // Patrol: wander to random goals near home, with the turret following the hull.
  this.goalT -= dt;
  if (!this.goal || this.goalT <= 0 || Math.hypot(this.goal.x - t.x, this.goal.z - t.z) < 3) {
    const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 12;
    this.goal = { x: this.home.x + Math.cos(a) * r, z: this.home.z + Math.sin(a) * r };
    this.goalT = 8;
  }
  const st = t.steerToward(this.goal.x, this.goal.z);
  t.drive(dt, st.throttle * 0.6, st.steer, world);
  t.aimTurret(t.yaw, dt);
};

// Infantry: a few soldiers per base. They shoot at the player when close and in sight.
TS.Infantry = function (scene, x, z, rng) {
  this.x = x; this.z = z;
  this.home = { x: x, z: z };
  this.alive = true;
  this.cd = rng() * 1.5;
  this.goal = null;
  this.goalT = 0;
  const g = new THREE.Group();
  const coat = new THREE.MeshStandardMaterial({ color: rng() < 0.5 ? 0x4f5b3a : 0x6b5a3a, roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.0, 0.4), coat);
  body.position.y = 0.6;
  g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshStandardMaterial({ color: 0xd9b08a, roughness: 0.8 }));
  head.position.y = 1.35;
  g.add(head);
  g.position.set(x, 0, z);
  scene.add(g);
  this.mesh = g;
  this.scene = scene;
};

TS.Infantry.prototype.update = function (dt, g) {
  if (!this.alive) return;
  const p = g.player, world = g.world;
  const dist = Math.hypot(p.x - this.x, p.z - this.z);
  this.cd -= dt;
  if (p.alive && dist < 24 && world.los(this.x, this.z, p.x, p.z, 1.0)) {
    if (this.cd <= 0) {
      this.cd = 1.3 + Math.random() * 0.6;
      if (p.damage(2 + Math.random() * 2)) g.onTankDestroyed(p, 'infantry');
      else g.onTankHit(p, 'infantry');
    }
    this.mesh.rotation.y = Math.atan2(p.x - this.x, p.z - this.z);
    return;
  }
  // Idle wander near the base.
  this.goalT -= dt;
  if (!this.goal || this.goalT <= 0) {
    const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 6;
    this.goal = { x: this.home.x + Math.cos(a) * r, z: this.home.z + Math.sin(a) * r };
    this.goalT = 3 + Math.random() * 3;
  }
  const dx = this.goal.x - this.x, dz = this.goal.z - this.z, d = Math.hypot(dx, dz);
  if (d > 0.2) {
    const s = Math.min(d, 1.1 * dt);
    const nx = this.x + dx / d * s, nz = this.z + dz / d * s;
    if (!world.shellSolid(nx, 1.0, nz)) { this.x = nx; this.z = nz; }
    this.mesh.rotation.y = Math.atan2(dx, dz);
  }
  this.mesh.position.set(this.x, 0, this.z);
};

TS.Infantry.prototype.kill = function (g, owner) {
  if (!this.alive) return;
  this.alive = false;
  this.mesh.rotation.x = Math.PI / 2;
  this.mesh.position.y = 0.2;
  g.onInfantryKilled(owner, this);
};

// Artillery battery: a building that fires telegraphed barrages at the player.
TS.Battery = function (scene, cell, i, j, rng) {
  this.scene = scene;
  this.i = i; this.j = j;
  this.cell = cell;
  this.reload = 4 + rng() * 2;
  this.warnings = [];
  this.dead = false;
};

TS.Battery.prototype.update = function (dt, g) {
  if (this.dead) return;
  if (this.cell.t !== TS.T.BATTERY) {
    this.dead = true;
    for (const w of this.warnings) this.scene.remove(w.ring);
    this.warnings = [];
    return;
  }
  const p = g.player;
  this.reload -= dt;
  if (this.reload <= 0) {
    this.reload = 6 + Math.random() * 3;
    const c = g.world.centre(this.i, this.j);
    const dist = Math.hypot(p.x - c.x, p.z - c.z);
    if (dist < 150 && p.alive) {
      const tx = p.x + (p.vx || 0) * 1.6 + (Math.random() - 0.5) * 4;
      const tz = p.z + (p.vz || 0) * 1.6 + (Math.random() - 0.5) * 4;
      const ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 4.0, 28), new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(tx, 0.15, tz);
      this.scene.add(ring);
      this.warnings.push({ x: tx, z: tz, t: 2.2, ring: ring });
      g.sound('alarm');
    }
  }
  for (let k = this.warnings.length - 1; k >= 0; k--) {
    const w = this.warnings[k];
    w.t -= dt;
    w.ring.material.opacity = 0.4 + 0.45 * Math.abs(Math.sin(w.t * 9));
    if (w.t <= 0) {
      this.scene.remove(w.ring);
      this.warnings.splice(k, 1);
      g.weapons.explode(w.x, w.z, 4.5, 42, { owner: 'enemy', kind: 'arty', splash: 4.5 }, null);
    }
  }
};

TS.Battery.prototype.clear = function () {
  for (const w of this.warnings) this.scene.remove(w.ring);
  this.warnings = [];
};
