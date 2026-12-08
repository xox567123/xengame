/* ==========================================================================
   SKY PATROL — combat.js
   Guns (fast bullets with tracers), homing missiles with a lock-on tone,
   explosions with debris, and the AI pilots. Enemy jets pursue the player
   with lead, fire when the nose is on target, launch missiles at range, and
   break hard when they are hit. Waves spawn around the player and grow
   harder every round.
   ========================================================================== */

SKYP.Combat = function (scene, terrain) {
  this.scene = scene;
  this.terrain = terrain;
  this.bullets = [];
  this.missiles = [];
  this.blasts = [];          // {mesh, t, max, r}
  this.debris = [];          // {mesh, v, t}
  this.tracerGeo = new THREE.CylinderGeometry(0.12, 0.12, 6, 5);
  this.tracerGeo.rotateX(Math.PI / 2);
  this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xffe27a });
  this.tracerMatE = new THREE.MeshBasicMaterial({ color: 0xff6a6a });
  this.missileGeo = new THREE.CylinderGeometry(0.35, 0.25, 3.2, 8);
  this.missileGeo.rotateX(Math.PI / 2);
  this.missileMat = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, emissive: 0x332200 });
  this.smokeGeo = new THREE.SphereGeometry(1, 8, 6);
  this.smokeMat = new THREE.MeshBasicMaterial({ color: 0xdedede, transparent: true, opacity: 0.5, depthWrite: false });
  this.debrisGeo = new THREE.BoxGeometry(0.6, 0.6, 0.6);
  this.debrisMat = new THREE.MeshStandardMaterial({ color: 0x555a66 });
  this.fireMat = new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.85, depthWrite: false });
  this.kills = 0;
  this.flares = null;
  this.groundTargets = null;
};

// Fires a gun burst from a plane: a bullet travelling forward at high speed.
SKYP.Combat.prototype.fireGun = function (plane) {
  const f = plane.forward();
  const r = plane.right();
  const u = plane.up();
  const start = plane.pos.clone().addScaledVector(f, 9).addScaledVector(r, plane.team === 'player' ? 1.2 : 0).addScaledVector(u, -0.4);
  const spread = 0.004;
  const dir = f.clone().addScaledVector(r, (Math.random() - 0.5) * spread).addScaledVector(u, (Math.random() - 0.5) * spread).normalize();
  const vel = dir.multiplyScalar(900).add(plane.vel);
  const mesh = new THREE.Mesh(this.tracerGeo, plane.team === 'player' ? this.tracerMat : this.tracerMatE);
  mesh.position.copy(start);
  mesh.quaternion.setFromUnitVectors(SKYP.FWD, vel.clone().normalize());
  this.scene.add(mesh);
  this.bullets.push({ pos: start, vel: vel, life: 1.6, owner: plane, mesh: mesh, dmg: 6 });
};

// Generic bullet: used by turrets, bombers and anything else that is not a plane's gun.
SKYP.Combat.prototype.fireBullet = function (origin, dir, team, owner, dmg, range) {
  const vel = dir.clone().normalize().multiplyScalar(900);
  const mesh = new THREE.Mesh(this.tracerGeo, team === 'ground' ? this.tracerMatE : this.tracerMat);
  mesh.position.copy(origin);
  mesh.quaternion.setFromUnitVectors(SKYP.FWD, vel.clone().normalize());
  this.scene.add(mesh);
  this.bullets.push({ pos: origin.clone(), vel: vel, life: (range || 400) / 900, owner: owner || { team: team }, mesh: mesh, dmg: dmg || 6 });
};

// Locks a homing missile on a target and launches it from the plane.
SKYP.Combat.prototype.fireMissile = function (plane, target) {
  const f = plane.forward();
  const start = plane.pos.clone().addScaledVector(f, 6).addScaledVector(plane.up(), -1);
  const mesh = new THREE.Mesh(this.missileGeo, this.missileMat);
  mesh.position.copy(start);
  this.scene.add(mesh);
  const smoke = [];
  this.missiles.push({ pos: start, vel: f.clone().multiplyScalar(120).add(plane.vel), target: target, life: 9, owner: plane, mesh: mesh, smokeT: 0, smoke: smoke, speed: 150 });
};

SKYP.Combat.prototype.explode = function (pos, radius, damage, cause) {
  const m = new THREE.Mesh(this.smokeGeo, this.fireMat.clone());
  m.position.copy(pos);
  this.scene.add(m);
  this.blasts.push({ mesh: m, t: 0, max: 0.9, r: radius });
  for (let i = 0; i < 10; i++) {
    const d = new THREE.Mesh(this.debrisGeo, this.debrisMat);
    d.position.copy(pos);
    this.scene.add(d);
    this.debris.push({ mesh: d, v: new THREE.Vector3((Math.random() - 0.5) * 60, Math.random() * 40, (Math.random() - 0.5) * 60), t: 2.5 });
  }
  if (this.onBlast) this.onBlast(pos, radius, damage, cause);
};

// Advances bullets, missiles, explosions and debris. Calls back on hits.
SKYP.Combat.prototype.update = function (dt, planes) {
  // Bullets: test against planes and terrain along each step.
  for (let i = this.bullets.length - 1; i >= 0; i--) {
    const b = this.bullets[i];
    const prev = b.pos.clone();
    b.pos.addScaledVector(b.vel, dt);
    b.life -= dt;
    b.mesh.position.copy(b.pos);
    let hit = false;
    // Ground targets (radar towers) take hits from player bullets.
    if (b.owner.team === 'player' && this.groundTargets) {
      for (const g of this.groundTargets) {
        if (g.dead) continue;
        if (segPointDist(prev, b.pos, g.pos) < 18) { g.hp -= b.dmg; if (g.hp <= 0) { g.dead = true; if (this.onHit) this.onHit(b.owner, g, false); this.explode(g.pos.clone(), 30, 0, b.owner); } hit = true; break; }
      }
      if (hit) { this.scene.remove(b.mesh); this.bullets.splice(i, 1); continue; }
    }
    for (const p of planes) {
      if (p.dead || p === b.owner || p.team === b.owner.team) continue;
      const d = segPointDist(prev, b.pos, p.pos);
      if (d < 5.5) { p.damage(b.dmg); if (p.dead) this.explode(p.pos.clone(), 26, 0, b.owner); if (this.onHit) this.onHit(b.owner, p, false); hit = true; break; }
    }
    if (!hit && (b.life <= 0 || b.pos.y < this.terrain.heightAt(b.pos.x, b.pos.z) || this.terrain.inTower(b.pos.x, b.pos.y, b.pos.z))) {
      if (b.pos.y < this.terrain.heightAt(b.pos.x, b.pos.z) + 1 || this.terrain.inTower(b.pos.x, b.pos.y, b.pos.z)) this.sparks(b.pos);
      hit = true;
    }
    if (hit) { this.scene.remove(b.mesh); this.bullets.splice(i, 1); }
  }
  // Missiles: steer toward the target, leave smoke, and burst near it.
  for (let i = this.missiles.length - 1; i >= 0; i--) {
    const m = this.missiles[i];
    m.life -= dt;
    // Flares pull a missile off the aircraft it was aimed at.
    if (this.flares && m.target && m.target.team !== 'flare' && m.target.team !== m.owner.team && Math.random() < dt * 3) {
      const f = this.flares.nearest(m.pos, 260);
      if (f) m.target = f;
    }
    const tgt = m.target;
    if (tgt && !tgt.dead) {
      const toT = tgt.pos.clone().sub(m.pos);
      const dist = toT.length();
      const want = toT.normalize();
      const cur = m.vel.clone().normalize();
      const turn = Math.min(1, dt * 3.2);
      m.vel.copy(cur.lerp(want, turn).normalize().multiplyScalar(m.speed));
      if (dist < 16) { this.explode(m.pos.clone(), 26, 70, m.owner); if (tgt.team !== m.owner.team) { tgt.damage(70); if (this.onHit) this.onHit(m.owner, tgt, true); } this.scene.remove(m.mesh); this.missiles.splice(i, 1); continue; }
    }
    m.speed = Math.min(300, m.speed + 90 * dt);
    m.pos.addScaledVector(m.vel, dt);
    m.mesh.position.copy(m.pos);
    m.mesh.quaternion.setFromUnitVectors(SKYP.FWD, m.vel.clone().normalize());
    m.smokeT -= dt;
    if (m.smokeT <= 0) { m.smokeT = 0.05; this.puff(m.pos, 1.2, 0.8); }
    if (m.life <= 0 || m.pos.y < this.terrain.heightAt(m.pos.x, m.pos.z) + 1) {
      this.explode(m.pos.clone(), 20, 0, m.owner);
      this.scene.remove(m.mesh); this.missiles.splice(i, 1);
    }
  }
  // Explosions grow and fade.
  for (let i = this.blasts.length - 1; i >= 0; i--) {
    const b = this.blasts[i];
    b.t += dt;
    const k = b.t / b.max;
    b.mesh.scale.setScalar(2 + k * b.r * 0.5);
    b.mesh.material.opacity = Math.max(0, 0.85 * (1 - k));
    if (b.t >= b.max) { this.scene.remove(b.mesh); this.blasts.splice(i, 1); }
  }
  // Debris falls and bounces, then fades out.
  for (let i = this.debris.length - 1; i >= 0; i--) {
    const d = this.debris[i];
    d.t -= dt;
    d.v.y -= 22 * dt;
    d.mesh.position.addScaledVector(d.v, dt);
    const gh = this.terrain.heightAt(d.mesh.position.x, d.mesh.position.z);
    if (d.mesh.position.y < gh + 0.3) { d.mesh.position.y = gh + 0.3; d.v.multiplyScalar(0.4); }
    d.mesh.rotation.x += dt * 5;
    if (d.t <= 0) { this.scene.remove(d.mesh); this.debris.splice(i, 1); }
  }
  // Lingering smoke puffs.
  for (let i = (this.puffs || []).length - 1; i >= 0; i--) {
    const p = this.puffs[i];
    p.t -= dt;
    p.mesh.position.y += dt * 6;
    p.mesh.scale.multiplyScalar(1 + dt * 0.8);
    p.mesh.material.opacity = Math.max(0, p.t / p.max) * 0.5;
    if (p.t <= 0) { this.scene.remove(p.mesh); this.puffs.splice(i, 1); }
  }
};

SKYP.Combat.prototype.puff = function (pos, life, size) {
  if (!this.puffs) this.puffs = [];
  if (this.puffs.length > 260) return;
  const m = new THREE.Mesh(this.smokeGeo, this.smokeMat.clone());
  m.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2));
  m.scale.setScalar(size);
  this.scene.add(m);
  this.puffs.push({ mesh: m, t: life, max: life });
};

SKYP.Combat.prototype.sparks = function (pos) {
  for (let i = 0; i < 6; i++) this.puff(pos, 0.6, 0.4);
};

SKYP.Combat.prototype.clear = function () {
  for (const b of this.bullets) this.scene.remove(b.mesh);
  for (const m of this.missiles) this.scene.remove(m.mesh);
  for (const b of this.blasts) this.scene.remove(b.mesh);
  for (const d of this.debris) this.scene.remove(d.mesh);
  for (const p of this.puffs || []) this.scene.remove(p.mesh);
  this.bullets = []; this.missiles = []; this.blasts = []; this.debris = []; this.puffs = [];
};

// Distance from point p to the segment a-b.
function segPointDist(a, b, p) {
  const ab = b.clone().sub(a);
  const L2 = ab.lengthSq();
  const t = L2 > 0 ? G3.clamp(p.clone().sub(a).dot(ab) / L2, 0, 1) : 0;
  return a.clone().addScaledVector(ab, t).distanceTo(p);
}
SKYP.segPointDist = segPointDist;

/* -------------------------------------------------------------------------
   AI pilot: turns a plane toward its target using the difference between
   its nose and the lead point, and decides when to shoot and launch missiles.
   ------------------------------------------------------------------------- */
SKYP.aiControl = function (ai, plane, target, dt) {
  const toT = target.pos.clone().sub(plane.pos);
  const dist = toT.length();
  // Lead: aim where the target will be, a little ahead of it.
  const lead = dist / 300;
  const aim = target.pos.clone().addScaledVector(target.vel, lead * 0.6);
  const dir = aim.sub(plane.pos).normalize();
  const f = plane.forward(), r = plane.right(), u = plane.up();
  const pitchErr = dir.dot(u);        // positive: the target is above the nose
  const yawErr = dir.dot(r);          // positive: the target is to the right
  const inFront = dir.dot(f);
  // Pitch and roll toward the target, with a little damping from the turn state.
  let pitch = G3.clamp(pitchErr * 3.2, -1, 1);
  let roll = G3.clamp(yawErr * 3.4, -1, 1);
  let yaw = G3.clamp(yawErr * 0.8, -0.6, 0.6);
  let throttle = dist > 500 ? 1 : dist < 180 ? 0.4 : 0.8;
  // Evasive: after being hit, break hard and dive for speed.
  if (ai.evadeT > 0) { ai.evadeT -= dt; roll = Math.sign(roll || 1); pitch = -0.6; throttle = 1; }
  // Too close: pull up and away.
  if (dist < 120 && inFront > 0.2) { pitch = 1; throttle = 1; }
  // Shooting: guns when on target and close; missiles at range with a cone.
  ai.gunT -= dt; ai.missileT -= dt;
  let fire = false, missile = false;
  if (inFront > 0.965 && dist < 520 && ai.gunT <= 0) { ai.gunT = 0.14; fire = true; }
  if (inFront > 0.985 && dist > 260 && dist < 900 && ai.missileT <= 0 && Math.random() < dt * 0.25) { ai.missileT = 9; missile = true; }
  return { pitch: pitch, roll: roll, yaw: yaw, throttleTarget: throttle, afterburner: dist > 700 && throttle > 0.9, fire: fire, missile: missile };
};
