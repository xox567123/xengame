/* ==========================================================================
   SKY PATROL — plane.js
   Arcade flight model shared by the player and the enemy jets. The body is
   a quaternion; pitch, roll and yaw are rates applied in the body frame.
   Thrust, drag, lift and gravity move the aircraft; lift falls away at low
   speed, so a slow nose-high plane stalls and drops. Terrain, towers and
   the sea crash it. Also builds the jet model and its afterburner.
   ========================================================================== */

var SKYP = window.SKYP = {};

SKYP.FWD = new THREE.Vector3(0, 0, 1);    // body forward (+Z)
SKYP.UP = new THREE.Vector3(0, 1, 0);     // body up (+Y)
SKYP.RIGHT = new THREE.Vector3(-1, 0, 0); // body right: with forward +Z and up +Y, right is -X
SKYP.G = 9.8;

SKYP.buildJet = function (color, scale) {
  const g = new THREE.Group();
  const s = scale || 1;
  const paint = new THREE.MeshStandardMaterial({ color: color, metalness: 0.5, roughness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1a2b3c, metalness: 0.9, roughness: 0.05 });
  const body = new THREE.Group();
  g.add(body);
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.55 * s, 0.45 * s, 9 * s, 12), paint);
  fus.rotation.x = Math.PI / 2;
  fus.castShadow = true;
  body.add(fus);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.55 * s, 12, 8), paint);
  nose.position.z = 4.5 * s; nose.scale.set(1, 1, 1.6);
  body.add(nose);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.6 * s, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), glass);
  canopy.position.set(0, 0.45 * s, 1.6 * s); canopy.scale.set(0.8, 0.7, 1.9);
  body.add(canopy);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(12 * s, 0.14 * s, 3.2 * s), paint);
  wing.position.set(0, 0, 0.6 * s);
  wing.castShadow = true;
  body.add(wing);
  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(4.8 * s, 0.12 * s, 1.6 * s), paint);
  tailWing.position.set(0, 0, -3.8 * s);
  body.add(tailWing);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14 * s, 2.6 * s, 2.2 * s), dark);
  fin.position.set(0, 1.2 * s, -3.8 * s);
  body.add(fin);
  // Lights on the wingtips.
  for (const sx of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.16 * s, 6, 5), new THREE.MeshBasicMaterial({ color: sx < 0 ? 0xff3333 : 0x33ff66 }));
    tip.position.set(sx * 6 * s, 0, 0.6 * s);
    body.add(tip);
  }
  // Afterburner flame at the tail.
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.55 * s, 3.2 * s, 10), new THREE.MeshBasicMaterial({ color: 0x7fd6ff, transparent: true, opacity: 0.85 }));
  flame.rotation.x = -Math.PI / 2;
  flame.position.z = -6.2 * s;
  flame.visible = false;
  body.add(flame);
  g.userData = { body: body, flame: flame };
  return g;
};

// A flying aircraft with position, velocity and body orientation.
SKYP.Plane = function (opts) {
  this.team = opts.team || 'enemy';
  this.pos = (opts.pos || new THREE.Vector3()).clone();
  this.vel = (opts.vel || new THREE.Vector3(0, 0, 0)).clone();
  this.q = (opts.q || new THREE.Quaternion());
  this.throttle = opts.throttle === undefined ? 0.7 : opts.throttle;
  this.hp = opts.hp || 100;
  this.maxHp = this.hp;
  this.dead = false;
  this.afterburner = 0;          // seconds of afterburner left
  this.fuel = 1;                 // 0..1
  this.stall = 0;
  this.g = 1;
  this.speed = this.vel.length();
  this.mesh = SKYP.buildJet(opts.color || 0x9aa3b2, opts.scale || 1);
  this.mesh.userData.owner = this;
  opts.scene.add(this.mesh);
  this.scene = opts.scene;
  this.sync();
};

SKYP.Plane.prototype.forward = function (out) { return (out || new THREE.Vector3()).copy(SKYP.FWD).applyQuaternion(this.q); };
SKYP.Plane.prototype.up = function (out) { return (out || new THREE.Vector3()).copy(SKYP.UP).applyQuaternion(this.q); };
SKYP.Plane.prototype.right = function (out) { return (out || new THREE.Vector3()).copy(SKYP.RIGHT).applyQuaternion(this.q); };

// Advances the flight model one step.
// input: { pitch, roll, yaw (-1..1), throttleTarget (0..1), afterburner (bool) }
SKYP.Plane.prototype.step = function (dt, input, terrain) {
  if (this.dead) { this.pos.addScaledVector(this.vel, dt); this.vel.y -= SKYP.G * dt; this.sync(); return; }
  const sp = this.vel.length();
  this.speed = sp;
  // Throttle slides toward its target.
  const tt = input.throttleTarget === undefined ? this.throttle : input.throttleTarget;
  this.throttle = G3.damp(this.throttle, tt, 2.2, dt);
  // Stall: below about 55 m/s the wings stop lifting well and the nose drops.
  const stallF = G3.clamp((sp - 42) / 22, 0, 1);
  this.stall = 1 - stallF;
  // Control rates grow with speed, so the jet is sluggish when slow.
  const ctl = G3.clamp(0.35 + sp / 140, 0.35, 1.6);
  const pitch = (input.pitch || 0) * 1.5 * ctl - this.stall * 0.9;
  const roll = (input.roll || 0) * 2.8 * ctl;
  const yaw = (input.yaw || 0) * 0.55 * ctl + (input.roll || 0) * 0.12 * ctl;
  const qp = new THREE.Quaternion().setFromAxisAngle(SKYP.RIGHT, pitch * dt);
  // Positive roll banks right (right wing down); positive yaw turns right.
  const qr = new THREE.Quaternion().setFromAxisAngle(SKYP.FWD, roll * dt);
  const qy = new THREE.Quaternion().setFromAxisAngle(SKYP.UP, -yaw * dt);
  this.q.multiply(qp).multiply(qr).multiply(qy).normalize();
  const fwd = this.forward();
  const up = this.up();
  // Afterburner: extra thrust while fuel lasts.
  let thrust = this.throttle * 24 * (this.thrustK === undefined ? 1 : this.thrustK);
  this.flameOn = false;
  if (input.afterburner && this.fuel > 0.01 && this.throttle > 0.6) {
    thrust += 30;
    this.fuel = Math.max(0, this.fuel - dt * 0.12);
    this.flameOn = true;
  } else this.fuel = Math.min(1, this.fuel + dt * 0.03);
  // Thrust, drag and gravity set the speed.
  const drag = 0.00022 * sp * sp;
  this.vel.addScaledVector(fwd, thrust * dt);
  this.vel.y -= SKYP.G * dt;
  if (sp > 0.1) this.vel.addScaledVector(this.vel.clone().normalize(), -drag * dt);
  // Lift turns the flight path toward the wings' up direction and keeps the speed.
  const mag = this.vel.length();
  const lift = 0.00028 * mag * mag * stallF * (0.6 + 0.4 * this.g);
  if (mag > 0.1) {
    this.vel.addScaledVector(up, lift * dt);
    this.vel.normalize().multiplyScalar(mag);
  }
  // The flight path follows the nose gradually, so turns carry some momentum.
  const blend = Math.min(1, dt * (0.9 * stallF + 0.25));
  this.vel.lerp(fwd.clone().multiplyScalar(mag), blend);
  if (this.vel.lengthSq() < 1e-6) this.vel.copy(fwd).multiplyScalar(1);
  // Turning load factor for the HUD.
  this.g = G3.clamp(1 + Math.abs(pitch) * 0.6, 1, 9);
  this.pos.addScaledVector(this.vel, dt);
  // Collisions with the ground, the sea and towers.
  if (terrain) {
    const gh = terrain.heightAt(this.pos.x, this.pos.z);
    if (this.pos.y < gh + 2.2) { this.pos.y = gh + 2.2; this.crashed = true; }
    if (terrain.inTower(this.pos.x, this.pos.y, this.pos.z)) this.crashed = true;
  }
  this.sync();
};

SKYP.Plane.prototype.sync = function () {
  this.mesh.position.copy(this.pos);
  this.mesh.quaternion.copy(this.q);
  const b = this.mesh.userData.body;
  b.rotation.set(0, 0, 0);
  this.mesh.userData.flame.visible = !!this.flameOn;
  this.mesh.userData.flame.material.opacity = 0.6 + Math.random() * 0.35;
  this.mesh.userData.flame.scale.setScalar(0.8 + Math.random() * 0.4);
};

SKYP.Plane.prototype.damage = function (amount) {
  if (this.dead) return;
  this.hp -= amount;
  if (this.hp <= 0) { this.hp = 0; this.dead = true; this.crashed = true; }
};

SKYP.Plane.prototype.dispose = function () {
  this.scene.remove(this.mesh);
};

// Heading (degrees, 0 = north / -Z) and pitch (degrees) of a plane, for the HUD.
SKYP.headingOf = function (q) {
  const f = SKYP.FWD.clone().applyQuaternion(q);
  return (Math.atan2(f.x, -f.z) * 180 / Math.PI + 360) % 360;
};
SKYP.pitchOf = function (q) {
  const f = SKYP.FWD.clone().applyQuaternion(q);
  return Math.asin(G3.clamp(f.y, -1, 1)) * 180 / Math.PI;
};
