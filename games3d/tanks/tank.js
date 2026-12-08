/* ==========================================================================
   TANK SIEGE — tank.js
   Tank model and drive physics, shared by the player, enemy tanks, heavy
   and boss tanks, and static turrets. The hull steers and drives with
   acceleration and a turning rate that depends on speed. The turret turns
   independently toward an aim angle. Shells follow a ballistic arc.
   Forward is (sin yaw, cos yaw); increasing yaw turns the tank to the left.
   ========================================================================== */

TS.G = 18;                       // gravity for shells
TS.SHELL_SPEED = 62;             // muzzle speed for shells

TS.TANKS = {
  player: { hp: 130, maxV: 14, accel: 16, turn: 1.9, turretRate: 2.6, reload: 2.2, radius: 1.3, scale: 1, col: 0x5c7a3a, armor: 1 },
  light: { hp: 90, maxV: 12, accel: 14, turn: 1.8, turretRate: 2.0, reload: 3.0, radius: 1.2, scale: 0.95, col: 0x8a3b2e, armor: 1 },
  heavy: { hp: 230, maxV: 7, accel: 8, turn: 1.1, turretRate: 1.2, reload: 4.2, radius: 1.5, scale: 1.2, col: 0x4a4f5c, armor: 0.7 },
  boss: { hp: 560, maxV: 8, accel: 9, turn: 1.2, turretRate: 1.4, reload: 3.4, radius: 1.8, scale: 1.45, col: 0x2a1a1a, armor: 0.6 },
  turret: { hp: 90, maxV: 0, accel: 0, turn: 0, turretRate: 2.4, reload: 2.6, radius: 0.9, scale: 0.7, col: 0x5a5f4c, armor: 1, fixed: true }
};

TS.wrap = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
TS.angTo = (dx, dz) => Math.atan2(dx, dz);

// Tank: hull, turret and drive state.
TS.Tank = function (scene, opts) {
  const def = TS.TANKS[opts.kind];
  this.scene = scene;
  this.team = opts.team;
  this.kind = opts.kind;
  this.def = def;
  this.x = opts.x; this.z = opts.z;
  this.yaw = opts.yaw || 0;
  this.turYaw = this.yaw;
  this.v = 0;
  this.maxHp = def.hp;
  this.hp = def.hp;
  this.alive = true;
  this.reload = def.reload * 0.5;
  this.radius = def.radius;
  this.flash = 0;
  this.hitWall = false;
  this.buildMesh(def);
  this.sync();
};

TS.Tank.prototype.buildMesh = function (def) {
  const g = new THREE.Group();
  const s = def.scale;
  const paint = new THREE.MeshStandardMaterial({ color: def.col, roughness: 0.7, metalness: 0.15 });
  const track = new THREE.MeshStandardMaterial({ color: 0x1c1f24, roughness: 0.95 });
  this.paint = paint;
  const hull = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.4 * s, 0.9 * s, 3.4 * s), paint);
  body.position.y = 0.7 * s; body.castShadow = true;
  hull.add(body);
  for (const sx of [-1, 1]) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.55 * s, 0.9 * s, 3.7 * s), track);
    t.position.set(sx * 1.45 * s, 0.45 * s, 0);
    hull.add(t);
  }
  const front = new THREE.Mesh(new THREE.BoxGeometry(2.0 * s, 0.4 * s, 0.5 * s), paint);
  front.position.set(0, 0.55 * s, 1.85 * s);
  front.rotation.x = -0.25;
  hull.add(front);
  g.add(hull);
  const turret = new THREE.Group();
  turret.position.y = 1.35 * s;
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.95 * s, 1.1 * s, 0.7 * s, 14), paint);
  dome.position.y = 0.2 * s;
  turret.add(dome);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.2 * s, 2.6 * s, 8), new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.5, metalness: 0.5 }));
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.25 * s, 1.7 * s);
  turret.add(barrel);
  g.add(turret);
  this.mesh = g;
  this.hull = hull;
  this.turret = turret;
  this.scene.add(g);
  this.muzzleLen = 3.1 * s;
};

TS.Tank.prototype.forward = function () { return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }; };
TS.Tank.prototype.aimDir = function () { return { x: Math.sin(this.turYaw), z: Math.cos(this.turYaw) }; };

// Where a shell leaves the barrel.
TS.Tank.prototype.muzzle = function () {
  const d = this.aimDir();
  return { x: this.x + d.x * this.muzzleLen, y: 1.9 * this.def.scale, z: this.z + d.z * this.muzzleLen };
};

// Drive: throttle -1..1 (forward positive), steer -1..1 (left positive).
TS.Tank.prototype.drive = function (dt, throttle, steer, world) {
  const d = this.def;
  if (d.fixed) return;
  const target = throttle >= 0 ? throttle * d.maxV : throttle * d.maxV * 0.5;
  const dv = target - this.v;
  this.v += G3.clamp(dv, -d.accel * dt, d.accel * dt);
  const speedF = G3.clamp(0.35 + Math.abs(this.v) / d.maxV, 0.35, 1);
  const dir = this.v < -0.2 ? -1 : 1;
  this.yaw += steer * d.turn * speedF * dir * dt;
  const fwd = this.forward();
  this.hitWall = false;
  world.moveTank(this, fwd.x * this.v * dt, fwd.z * this.v * dt);
  if (this.hitWall) this.v *= 0.4;
};

// Turns the turret toward a world angle at the turret's rate. Returns the remaining error.
TS.Tank.prototype.aimTurret = function (angle, dt) {
  const err = TS.wrap(angle - this.turYaw);
  const step = this.def.turretRate * dt;
  this.turYaw += G3.clamp(err, -step, step);
  this.turYaw = TS.wrap(this.turYaw);
  return err;
};

// Steering helper: returns { steer, throttle } to drive toward a point.
TS.Tank.prototype.steerToward = function (tx, tz) {
  const dx = tx - this.x, dz = tz - this.z;
  const want = TS.angTo(dx, dz);
  const err = TS.wrap(want - this.yaw);
  const steer = G3.clamp(err * 2.2, -1, 1);
  const throttle = Math.abs(err) > 1.2 ? 0.25 : 1;
  return { steer: steer, throttle: throttle, dist: Math.hypot(dx, dz) };
};

TS.Tank.prototype.damage = function (amount) {
  if (!this.alive) return false;
  this.hp -= amount * this.def.armor;
  this.flash = 1;
  if (this.hp <= 0) { this.hp = 0; this.alive = false; return true; }
  return false;
};

// Visual update and the hit flash.
TS.Tank.prototype.sync = function () {
  this.mesh.position.set(this.x, 0, this.z);
  this.hull.rotation.y = this.yaw;
  this.turret.rotation.y = this.turYaw - this.yaw;
  this.flash = Math.max(0, this.flash - 0.05);
  const k = this.alive ? 1 : 0.3;
  this.paint.color.setHex(this.def.col).multiplyScalar(k);
  if (this.flash > 0) this.paint.emissive.setRGB(this.flash * 0.6, this.flash * 0.25, 0);
  else this.paint.emissive.setRGB(0, 0, 0);
  if (!this.alive) this.mesh.rotation.z = 0.12;
};

// Ballistic launch: returns a velocity that lands at a ground point (tx, tz).
// Uses the low arc, clamped to the shell's maximum range.
TS.ballistic = function (x0, y0, z0, tx, tz) {
  const dx = tx - x0, dz = tz - z0;
  const R = Math.max(1, Math.hypot(dx, dz));
  const v = TS.SHELL_SPEED, g = TS.G;
  const s = G3.clamp(g * R / (v * v), 0, 0.999);
  const alpha = 0.5 * Math.asin(s);
  const hx = dx / R, hz = dz / R;
  return { vx: hx * v * Math.cos(alpha), vy: v * Math.sin(alpha) + (y0 < 0 ? 0 : 0), vz: hz * v * Math.cos(alpha) };
};

// Fires a ballistic shell at a ground point from a tank's muzzle. Returns the shell's launch info.
TS.Tank.prototype.fireAt = function (weapons, tx, tz, kind, owner, dmg, splash, pen, spread) {
  const m = this.muzzle();
  const jitter = spread || 0;
  const ax = tx + (Math.random() - 0.5) * jitter, az = tz + (Math.random() - 0.5) * jitter;
  const b = TS.ballistic(m.x, m.y, m.z, ax, az);
  weapons.addShell({ x: m.x, y: m.y, z: m.z, vx: b.vx, vy: b.vy, vz: b.vz, kind: kind, owner: owner, dmg: dmg, splash: splash, pen: pen || 0, life: 6, src: this });
  this.reload = this.def.reload;
  return b;
};
