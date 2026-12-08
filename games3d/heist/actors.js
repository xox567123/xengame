/* ==========================================================================
   HEIST NIGHT — actors.js
   Guards and security cameras. Guards patrol routes, look around, hear
   noises, search where they lost you, chase you, and shoot. Each one draws a
   vision cone that changes colour with its state. Cameras sweep a fixed arc
   and can be disabled from a terminal. Detection depends on light, distance,
   the angle you are in, and whether you are sneaking.
   ========================================================================== */

HEIST.STATE = { PATROL: 'patrol', SUSPICIOUS: 'suspicious', ALERT: 'alert', SEARCH: 'search', RETURN: 'return' };

// A vision cone: a translucent fan that follows a heading.
HEIST.makeCone = function (scene, range, angle, color) {
  const seg = 18;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array((seg + 2) * 3);
  const idx = [];
  for (let i = 0; i < seg; i++) idx.push(0, i + 1, i + 2);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { mesh: mesh, pos: pos, seg: seg, range: range, angle: angle, mat: mat };
};

// Updates a cone's vertices for a position, heading and range. Uses the grid for walls.
HEIST.updateCone = function (cone, x, z, h, level) {
  const p = cone.pos;
  p[0] = x; p[1] = 0.06; p[2] = z;
  for (let i = 0; i <= cone.seg; i++) {
    const a = h - cone.angle + (2 * cone.angle) * (i / cone.seg);
    // Trim the fan where walls block the view, so the cone shows what is really visible.
    let r = cone.range;
    for (let s = 1; s <= 24; s++) {
      const d = cone.range * s / 24;
      const px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
      if (level.solid(px, pz)) { r = Math.max(0.5, d - 0.4); break; }
    }
    p[(i + 1) * 3] = x + Math.sin(a) * r;
    p[(i + 1) * 3 + 1] = 0.06;
    p[(i + 1) * 3 + 2] = z + Math.cos(a) * r;
  }
  cone.mesh.geometry.attributes.position.needsUpdate = true;
};

/* -------------------------------------------------------------------------
   Guard
   ------------------------------------------------------------------------- */
HEIST.Guard = function (level, scene, opts) {
  this.level = level;
  this.x = opts.x; this.z = opts.z; this.h = opts.h || 0;
  this.route = opts.route || [];
  this.ri = 0;
  this.state = HEIST.STATE.PATROL;
  this.speed = 1.7;
  this.range = 14;
  this.angle = 0.95;             // half-angle of the vision cone (rad)
  this.suspicion = 0;
  this.pauseT = 0;
  this.lookT = 0;
  this.lastSeen = null;
  this.lostT = 0;
  this.searchT = 0;
  this.path = null;
  this.pathT = 0;
  this.shootT = 0;
  this.alive = true;
  this.hasKey = !!opts.key;
  this.stunT = 0;
  this.id = opts.id || 'G';
  // Body.
  const g = new THREE.Group();
  const suit = new THREE.MeshStandardMaterial({ color: 0x1e2a3d, roughness: 0.8 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xc69a74, roughness: 0.9 });
  const cap = new THREE.MeshStandardMaterial({ color: 0x0d1220, roughness: 0.7 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.85, 0.3), suit); body.position.y = 1.2; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), skin); head.position.y = 1.82; g.add(head);
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 10), cap); hat.position.y = 1.99; g.add(hat);
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.8, 0.2), suit); legL.position.set(-0.13, 0.4, 0); g.add(legL);
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.8, 0.2), suit); legR.position.set(0.13, 0.4, 0); g.add(legR);
  const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.4, 6), new THREE.MeshStandardMaterial({ color: 0x222, roughness: 0.5 }));
  torch.position.set(0.3, 1.2, 0.1);
  torch.rotation.x = Math.PI / 2;
  g.add(torch);
  if (this.hasKey) {
    const card = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.3), new THREE.MeshStandardMaterial({ color: 0xffd23a, emissive: 0x665200 }));
    card.position.set(-0.28, 1.05, 0.12);
    g.add(card);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  scene.add(g);
  this.mesh = g;
  this.legL = legL; this.legR = legR;
  this.phase = Math.random() * 6;
  this.cone = HEIST.makeCone(scene, this.range, this.angle, 0x39e6c3);
  this.syncMesh();
};

HEIST.Guard.prototype.syncMesh = function () {
  this.mesh.position.set(this.x, 0, this.z);
  this.mesh.rotation.y = this.h;
};

HEIST.Guard.prototype.colorFor = function () {
  switch (this.state) {
    case HEIST.STATE.SUSPICIOUS: return 0xffd23a;
    case HEIST.STATE.ALERT: return 0xff3b3b;
    case HEIST.STATE.SEARCH: case HEIST.STATE.RETURN: return 0xff9a3a;
    default: return 0x39e6c3;
  }
};

// Walks toward (tx, tz). Returns true when it arrives.
HEIST.Guard.prototype.walkTo = function (tx, tz, speed, dt) {
  const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
  if (d < 0.3) return true;
  this.h = G3.damp(this.h, Math.atan2(dx, dz), 8, dt);
  const sp = Math.min(d, speed * dt);
  const m = this.level.move(this.x, this.z, dx / d * sp, dz / d * sp, 0.35);
  const moved = Math.hypot(m.x - this.x, m.z - this.z) > 0.001;
  this.x = m.x; this.z = m.z;
  this.phase += dt * 8;
  if (!moved) { this.path = null; }     // blocked: recompute next time
  return false;
};

// Can this guard see a point? Uses distance, cone angle, light and the walls.
HEIST.Guard.prototype.sees = function (px, pz, exposure) {
  const dx = px - this.x, dz = pz - this.z, d = Math.hypot(dx, dz);
  if (d > this.range * exposure) return false;
  const a = Math.atan2(dx, dz);
  if (Math.abs(G3.angDiff(this.h, a)) > this.angle) return false;
  return this.level.los(this.x, this.z, px, pz);
};

HEIST.Guard.prototype.heard = function (nx, nz, radius) {
  return G3.dist2(this.x, this.z, nx, nz) < radius;
};

// Main update. ctx = { player: {x,z,exposure,moving,sneak}, level, noises:[{x,z,r}], raiseAlarm(), shoot(), alarm }
HEIST.Guard.prototype.update = function (dt, ctx) {
  if (!this.alive) { this.cone.mesh.visible = false; return; }
  this.stunT = Math.max(0, this.stunT - dt);
  this.cone.mesh.visible = true;
  this.cone.mat.color.setHex(this.colorFor());
  const P = ctx.player;
  const seesP = this.stunT <= 0 && this.sees(P.x, P.z, P.exposure);
  // Suspicion grows faster when close or when the player moves quickly.
  const dP = G3.dist2(this.x, this.z, P.x, P.z);
  if (seesP) {
    const rate = (dP < 5 ? 1.6 : 0.5) * (P.moving ? 1.3 : 0.7) * (P.sneak ? 0.6 : 1);
    this.suspicion = Math.min(1, this.suspicion + dt * rate);
    this.lastSeen = { x: P.x, z: P.z };
    this.lostT = 0;
    if (this.suspicion >= 1 && this.state !== HEIST.STATE.ALERT) { this.state = HEIST.STATE.ALERT; ctx.raiseAlarm(this); }
    else if (this.suspicion > 0.3 && this.state === HEIST.STATE.PATROL) { this.state = HEIST.STATE.SUSPICIOUS; this.pauseT = 0; }
  } else {
    this.suspicion = Math.max(0, this.suspicion - dt * 0.25);
    if (this.state === HEIST.STATE.SUSPICIOUS && this.suspicion <= 0.05) { this.state = HEIST.STATE.PATROL; this.path = null; }
  }
  // Noises: investigate sounds unless already alert.
  if (this.state === HEIST.STATE.PATROL || this.state === HEIST.STATE.RETURN) {
    for (const n of ctx.noises) if (this.heard(n.x, n.z, n.r)) { this.state = HEIST.STATE.SEARCH; this.searchT = 7; this.lastSeen = { x: n.x, z: n.z }; this.path = null; break; }
  }
  // Behaviour by state.
  switch (this.state) {
    case HEIST.STATE.PATROL: this.patrol(dt); break;
    case HEIST.STATE.SUSPICIOUS:
      // Freeze and turn toward the player to get a better look.
      this.h = G3.damp(this.h, Math.atan2(P.x - this.x, P.z - this.z), 4, dt);
      this.lookT += dt;
      if (seesP) this.suspicion = Math.min(1, this.suspicion + 0 * dt);
      break;
    case HEIST.STATE.ALERT: this.chase(dt, ctx, seesP); break;
    case HEIST.STATE.SEARCH: this.search(dt); break;
    case HEIST.STATE.RETURN: this.returnToRoute(dt); break;
  }
  this.legL.rotation.x = Math.sin(this.phase) * 0.6;
  this.legR.rotation.x = -Math.sin(this.phase) * 0.6;
  this.syncMesh();
  HEIST.updateCone(this.cone, this.x, this.z, this.h, this.level);
  this.cone.range = this.range;
};

HEIST.Guard.prototype.patrol = function (dt) {
  if (this.route.length === 0) return;
  if (this.pauseT > 0) { this.pauseT -= dt; this.h += Math.sin(this.pauseT * 1.3) * dt * 0.8; return; }
  const t = this.route[this.ri];
  if (this.walkTo(t.x, t.z, this.speed, dt)) {
    this.ri = (this.ri + 1) % this.route.length;
    this.pauseT = 1.5 + Math.random() * 2.5;
  }
};

HEIST.Guard.prototype.chase = function (dt, ctx, seesP) {
  const P = ctx.player;
  if (seesP) this.lostT = 0; else this.lostT += dt;
  // Shoot when in sight and close enough.
  this.shootT -= dt;
  if (seesP && G3.dist2(this.x, this.z, P.x, P.z) < 15 && this.shootT <= 0) {
    this.shootT = 1.1;
    ctx.shoot(this);
  }
  if (G3.dist2(this.x, this.z, P.x, P.z) < 1.1) { ctx.caught(this); return; }
  this.pathT -= dt;
  if (seesP) {
    // Run straight at the player when there is a clear line.
    this.walkTo(P.x, P.z, this.speed * 1.9, dt);
  } else {
    if (!this.path || this.pathT <= 0) {
      this.path = this.level.path(this.x, this.z, this.lastSeen ? this.lastSeen.x : P.x, this.lastSeen ? this.lastSeen.z : P.z, 900);
      this.pathT = 0.8;
    }
    if (this.path && this.path.length) {
      if (this.walkTo(this.path[0].x, this.path[0].z, this.speed * 1.9, dt)) this.path.shift();
    } else if (this.lastSeen) {
      if (this.walkTo(this.lastSeen.x, this.lastSeen.z, this.speed * 1.9, dt)) { this.state = HEIST.STATE.SEARCH; this.searchT = 8; this.path = null; }
    }
    if (this.lostT > 12) { this.state = HEIST.STATE.SEARCH; this.searchT = 8; this.path = null; this.suspicion = 0.2; }
  }
};

HEIST.Guard.prototype.search = function (dt) {
  this.searchT -= dt;
  const target = this.lastSeen || { x: this.x, z: this.z };
  if (G3.dist2(this.x, this.z, target.x, target.z) > 1.2) {
    if (!this.path || this.pathT <= 0) { this.path = this.level.path(this.x, this.z, target.x, target.z, 700); this.pathT = 1.2; }
    this.pathT -= dt;
    if (this.path && this.path.length) { if (this.walkTo(this.path[0].x, this.path[0].z, this.speed, dt)) this.path.shift(); }
    else this.walkTo(target.x, target.z, this.speed, dt);
  } else {
    // Look around at the spot where we lost the player.
    this.h += Math.sin(this.searchT * 2.2) * dt * 1.6;
  }
  if (this.searchT <= 0) { this.state = HEIST.STATE.RETURN; this.path = null; this.suspicion = 0; }
};

HEIST.Guard.prototype.returnToRoute = function (dt) {
  if (this.route.length === 0) { this.state = HEIST.STATE.PATROL; return; }
  const t = this.route[this.ri];
  if (!this.path || this.pathT <= 0) { this.path = this.level.path(this.x, this.z, t.x, t.z, 700); this.pathT = 1.5; }
  this.pathT -= dt;
  if (this.path && this.path.length) { if (this.walkTo(this.path[0].x, this.path[0].z, this.speed, dt)) this.path.shift(); }
  else if (this.walkTo(t.x, t.z, this.speed, dt)) this.state = HEIST.STATE.PATROL;
};

HEIST.Guard.prototype.stun = function (t) { this.stunT = t; this.suspicion = 0; };

HEIST.Guard.prototype.kill = function () {
  this.alive = false;
  this.mesh.rotation.x = -Math.PI / 2;
  this.mesh.position.y = 0.2;
  this.cone.mesh.visible = false;
};

HEIST.Guard.prototype.dispose = function (scene) {
  scene.remove(this.mesh);
  scene.remove(this.cone.mesh);
};

/* -------------------------------------------------------------------------
   Security camera: fixed to a wall, sweeping an arc. Disabled by a terminal.
   ------------------------------------------------------------------------- */
HEIST.Camera = function (level, scene, opts) {
  this.level = level;
  this.x = opts.x; this.z = opts.z;
  this.base = opts.base;           // centre angle
  this.sweep = opts.sweep || 0.9;  // half-width of the sweep
  this.speed = opts.speed || 0.5;
  this.phase = Math.random() * 6;
  this.range = 16;
  this.angle = 0.5;
  this.on = true;
  this.suspicion = 0;
  this.h = this.base;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.3, 0.5), new THREE.MeshStandardMaterial({ color: 0x222831, roughness: 0.6 }));
  body.position.set(this.x, 2.6, this.z);
  body.rotation.y = this.base;
  scene.add(body);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3b3b }));
  led.position.set(this.x + Math.sin(this.base) * 0.26, 2.6, this.z + Math.cos(this.base) * 0.26);
  scene.add(led);
  this.body = body; this.led = led;
  this.cone = HEIST.makeCone(scene, this.range, this.angle, 0xff3b3b);
  this.cone.mesh.position.y = 0;
};

HEIST.Camera.prototype.update = function (dt, ctx) {
  if (!this.on) {
    this.cone.mesh.visible = false;
    this.led.material.color.setHex(0x555555);
    this.suspicion = Math.max(0, this.suspicion - dt);
    return;
  }
  this.cone.mesh.visible = true;
  this.phase += dt * this.speed;
  this.h = this.base + Math.sin(this.phase) * this.sweep;
  const looped = this.looped > 0;          // replaying old footage: sees nothing
  if (looped) this.looped -= dt;
  this.body.rotation.y = this.h;
  HEIST.updateCone(this.cone, this.x, this.z, this.h, this.level);
  this.led.material.color.setHex(0xff3b3b);
  const P = ctx.player;
  const dx = P.x - this.x, dz = P.z - this.z, d = Math.hypot(dx, dz);
  let seen = false;
  if (!looped && d < this.range * P.exposure && Math.abs(G3.angDiff(this.h, Math.atan2(dx, dz))) < this.angle) {
    seen = this.level.los(this.x, this.z, P.x, P.z);
  }
  if (seen) this.suspicion = Math.min(1, this.suspicion + dt * (P.moving ? 0.9 : 0.5) * (P.sneak ? 0.6 : 1));
  else this.suspicion = Math.max(0, this.suspicion - dt * 0.3);
  this.cone.mat.color.setHex(this.suspicion > 0.5 ? 0xff3b3b : 0xffd23a);
  if (this.suspicion >= 1 && !this.tripped) { this.tripped = true; ctx.raiseAlarm(this); }
  if (this.suspicion < 0.1) this.tripped = false;
};

HEIST.Camera.prototype.disable = function () {
  this.on = false;
  this.cone.mesh.visible = false;
};
