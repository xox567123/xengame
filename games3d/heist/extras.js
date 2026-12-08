/* ==========================================================================
   HEIST NIGHT — extras.js
   Stealth tools and hazards: laser tripwires across corridors, light
   switches that darken a room, silent takedowns from behind, a distraction
   bottle that makes guards investigate a sound, reinforcements that arrive
   when the alarm has been on for a while, and the stealth grade shown on the
   results screen.
   ========================================================================== */

// Laser tripwires: thin red beams across corridors. Touching one sets off the alarm.
HEIST.Lasers = function (level, scene) {
  this.items = [];
  const S = level.S;
  for (let y = 1; y < level.h - 1; y++) for (let x = 1; x < level.w - 1; x++) {
    if (level.at(x, y) !== 0 || level.lightMap[level.idx(x, y)] === undefined) continue;
    // Corridor cells: walls on both sides in one direction, open in the other.
    const horiz = level.at(x - 1, y) === 0 && level.at(x + 1, y) === 0 && level.at(x, y - 1) === 1 && level.at(x, y + 1) === 1;
    const vert = level.at(x, y - 1) === 0 && level.at(x, y + 1) === 0 && level.at(x - 1, y) === 1 && level.at(x + 1, y) === 1;
    if (!horiz && !vert) continue;
    if (this.items.length >= 6) break;
    if (level.rng() > 0.12) continue;
    const cx = (x + 0.5) * S, cz = (y + 0.5) * S;
    // Beam spans the corridor, between the two walls.
    const half = S * 0.5;
    const a = horiz ? { x: cx, z: cz - half } : { x: cx - half, z: cz };
    const b = horiz ? { x: cx, z: cz + half } : { x: cx + half, z: cz };
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(horiz ? 0.05 : len, 0.05, horiz ? len : 0.05), new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0.85 }));
    mesh.position.set(cx, 0.9, cz);
    scene.add(mesh);
    // Emitter posts on both ends.
    for (const p of [a, b]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.1, 0.2), new THREE.MeshStandardMaterial({ color: 0x222831 }));
      post.position.set(p.x, 0.55, p.z);
      scene.add(post);
    }
    this.items.push({ a: a, b: b, mesh: mesh, t: level.rng() * 6, on: true });
  }
};

HEIST.Lasers.prototype.update = function (dt, player, disabled) {
  for (const L of this.items) {
    L.t += dt;
    const flick = 0.75 + Math.sin(L.t * 9) * 0.25;
    L.mesh.material.opacity = disabled ? 0.05 : flick * 0.85;
    L.mesh.material.color.setHex(disabled ? 0x555555 : 0xff2020);
    if (disabled) continue;
    // Distance from the player's body to the beam segment.
    const ax = L.a.x, az = L.a.z, bx = L.b.x, bz = L.b.z;
    const dx = bx - ax, dz = bz - az;
    const t = G3.clamp(((player.x - ax) * dx + (player.z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    const px = ax + dx * t, pz = az + dz * t;
    if (G3.dist2(px, pz, player.x, player.z) < 0.4) return true;
  }
  return false;
};

// Light switches on the wall of lit rooms. Turning a room dark makes you harder to see there.
HEIST.buildSwitches = function (level, scene) {
  const list = [];
  for (const r of level.rooms) {
    if (r.kind === 'entrance' || r.kind === 'vault') continue;
    if (list.length >= 4) break;
    const cx = r.x0, cy = Math.floor((r.y0 + r.y1) / 2);
    const p = level.centre(cx, cy);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.05), new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.6 }));
    plate.position.set(p.x - 0.9, 1.3, p.z);
    scene.add(plate);
    list.push({ x: p.x - 0.9, z: p.z, room: r, on: r.lit, plate: plate, lamp: r.lampMat });
  }
  return list;
};

HEIST.toggleSwitch = function (level, sw) {
  sw.on = !sw.on;
  const r = sw.room;
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
    level.lightMap[level.idx(x, y)] = sw.on ? 0.9 : 0.15;
  }
  if (sw.lamp) sw.lamp.emissiveIntensity = sw.on ? 0.9 : 0.05;
  sw.plate.material.color.setHex(sw.on ? 0xe8e4da : 0x555555);
};

// Silent takedown from behind: guard must not be alert and must be facing away.
HEIST.canTakedown = function (guard, player) {
  if (!guard.alive || guard.state === HEIST.STATE.ALERT || guard.state === HEIST.STATE.SUSPICIOUS) return false;
  if (G3.dist2(guard.x, guard.z, player.x, player.z) > 1.7) return false;
  // Behind the guard: the player is within 120 degrees of the guard's back.
  const toP = Math.atan2(player.x - guard.x, player.z - guard.z);
  return Math.abs(G3.angDiff(guard.h, toP)) > 1.9;
};

HEIST.knockOut = function (guard) {
  guard.alive = false;
  guard.knocked = true;
  guard.mesh.rotation.x = -Math.PI / 2;
  guard.mesh.position.y = 0.22;
  guard.cone.mesh.visible = false;
};

// A thrown bottle: arcs forward, lands, and makes a noise that draws guards in.
HEIST.Decoy = function (scene, x, z, dirX, dirZ, level) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.32, 7), new THREE.MeshStandardMaterial({ color: 0x3d7a4a, roughness: 0.3, transparent: true, opacity: 0.9 }));
  scene.add(mesh);
  this.mesh = mesh;
  this.x = x; this.y = 1.5; this.z = z;
  const sp = 11;
  this.vx = dirX * sp; this.vz = dirZ * sp; this.vy = 4.5;
  this.level = level;
  this.landed = false;
  this.t = 0;
  this.lifeT = 2.4;     // how long the noise lasts once it lands
};

// Returns a noise object once the bottle lands (and each frame it is still making noise).
HEIST.Decoy.prototype.update = function (dt) {
  this.t += dt;
  if (!this.landed) {
    this.vy -= 14 * dt;
    const nx = this.x + this.vx * dt, nz = this.z + this.vz * dt;
    if (this.level.solid(nx, nz)) { this.vx *= -0.2; this.vz *= -0.2; }
    else { this.x = nx; this.z = nz; }
    this.y += this.vy * dt;
    if (this.y <= 0.16) { this.y = 0.16; this.landed = true; this.vx = this.vz = 0; this.landT = this.t; }
    this.mesh.position.set(this.x, this.y, this.z);
    this.mesh.rotation.x += dt * 9;
    return null;
  }
  this.lifeT -= dt;
  this.mesh.material.opacity = Math.max(0, this.lifeT / 2.4);
  if (this.lifeT <= 0) return { dead: true };
  return { x: this.x, z: this.z, r: 16, t: 0.25, decoy: true };
};

// Reinforcements: when the alarm has run for a while, more guards come in from the entrance.
HEIST.reinforce = function (level, scene, count, target) {
  const out = [];
  for (let k = 0; k < count; k++) {
    const e = level.entrance;
    const route = [target];
    const g = new HEIST.Guard(level, scene, { x: e.x + (k - count / 2) * 1.2, z: e.z, h: 0, route: route, id: 'R' + k });
    g.state = HEIST.STATE.ALERT;
    g.suspicion = 1;
    g.lastSeen = { x: target.x, z: target.z };
    g.speed = 2.1;
    g.range = 16;
    out.push(g);
  }
  return out;
};

// Stealth grade from alarms, takedowns and loot taken.
HEIST.grade = function (alarms, takedowns) {
  const score = 3 - alarms * 1.2 + Math.min(1, takedowns * 0.15);
  if (alarms === 0 && takedowns === 0) return 'S';
  if (score >= 2.4) return 'A';
  if (score >= 1.6) return 'B';
  return 'C';
};
