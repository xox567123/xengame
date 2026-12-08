/* ==========================================================================
   TANK SIEGE — extras.js
   Support systems: repair kits scattered over the battlefield, the synthesized
   sound effects, the mouse-to-ground aim point, the shell-type table with its
   ammo costs, and the campaign score bookkeeping.
   ========================================================================== */

/* ---------------- repair kits ---------------- */
TS.Repairs = function (scene) {
  this.scene = scene;
  this.list = [];
  this.geo = new THREE.BoxGeometry(1.1, 0.5, 1.1);
  this.mat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x1f7a3a, emissiveIntensity: 0.6 });
  this.cross = new THREE.MeshStandardMaterial({ color: 0xe53935, emissive: 0x5a0a0a, emissiveIntensity: 0.4 });
};

TS.Repairs.prototype.spawn = function (x, z) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(this.geo, this.mat);
  g.add(box);
  const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.55, 0.7), this.cross);
  g.add(bar1);
  const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.56, 0.2), this.cross);
  g.add(bar2);
  g.position.set(x, 0.6, z);
  this.scene.add(g);
  this.list.push({ x: x, z: z, mesh: g, t: Math.random() * 6 });
};

// Walking over a kit repairs the hull. Returns the list of kits picked up this frame.
TS.Repairs.prototype.update = function (dt, player) {
  const picked = [];
  for (let k = this.list.length - 1; k >= 0; k--) {
    const r = this.list[k];
    r.t += dt;
    r.mesh.rotation.y += dt * 1.4;
    r.mesh.position.y = 0.6 + Math.sin(r.t * 2) * 0.12;
    if (player.alive && Math.hypot(r.x - player.x, r.z - player.z) < 2.4) {
      picked.push(r);
      this.scene.remove(r.mesh);
      this.list.splice(k, 1);
    }
  }
  return picked;
};

TS.Repairs.prototype.clear = function () {
  for (const r of this.list) this.scene.remove(r.mesh);
  this.list = [];
};

/* ---------------- sound ---------------- */
// Named sound effects, synthesized. Unknown names are silent.
TS.sfx = function (name) {
  const A = G3.audio;
  switch (name) {
    case 'fire': A.noise(0.45, 260, 0.7, 0.45, 'lowpass'); A.tone(110, 0.35, 0.22, 'sawtooth', 55); break;
    case 'boom': A.noise(0.6, 180, 0.6, 0.4, 'lowpass'); A.tone(70, 0.5, 0.25, 'sine', 30); break;
    case 'shell': A.noise(0.7, 130, 0.5, 0.35, 'lowpass'); break;
    case 'hit': A.noise(0.25, 900, 1.2, 0.3); A.tone(180, 0.2, 0.2, 'square', 70); break;
    case 'track': A.noise(0.12, 500, 0.9, 0.12, 'bandpass'); break;
    case 'mg': A.noise(0.03, 3000, 2, 0.12, 'highpass'); break;
    case 'enemyFire': A.noise(0.35, 320, 0.8, 0.25, 'lowpass'); A.tone(95, 0.3, 0.16, 'sawtooth', 50, 0.02); break;
    case 'alarm': A.tone(660, 0.18, 0.14, 'square', 880); A.tone(660, 0.18, 0.14, 'square', 880, 0.22); break;
    case 'smoke': A.noise(0.5, 1200, 0.6, 0.2, 'bandpass'); break;
    case 'kill': A.tone(260, 0.25, 0.2, 'triangle', 90); break;
    case 'repair': A.tone(520, 0.12, 0.14, 'sine', 780); A.tone(780, 0.14, 0.12, 'sine', 1040, 0.1); break;
    case 'win': A.tone(523, 0.18, 0.2, 'square', null, 0); A.tone(659, 0.18, 0.2, 'square', null, 0.16); A.tone(784, 0.35, 0.2, 'square', null, 0.32); break;
    case 'lose': A.tone(220, 0.5, 0.25, 'sawtooth', 110); A.tone(165, 0.7, 0.25, 'sawtooth', 70, 0.4); break;
  }
};

/* ---------------- aiming ---------------- */
// Maps the mouse position to the ground. Returns a world point, or null if the ray points at the sky.
TS.groundAim = function (camera, ray, mx, my, W, H, maxDist) {
  const ndc = new THREE.Vector2((mx / W) * 2 - 1, -(my / H) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const o = ray.ray.origin, d = ray.ray.direction;
  if (d.y > -0.02) return null;
  const t = -o.y / d.y;
  let x = o.x + d.x * t, z = o.z + d.z * t;
  const dist = Math.hypot(x - camera.position.x, z - camera.position.z);
  if (dist > (maxDist || 200)) return null;
  return { x: x, z: z };
};

/* ---------------- shell table ---------------- */
// Ammo kinds: damage to tanks, splash radius, armour-piercing walls, and the cost per round.
TS.SHELLS = {
  he: { name: 'HE', dmg: 60, splash: 3.6, pen: 0, spread: 0.5, key: '1' },
  ap: { name: 'AP', dmg: 95, splash: 1.1, pen: 1, spread: 0.2, key: '2' },
  smoke: { name: 'SMOKE', dmg: 0, splash: 0, pen: 0, spread: 1.0, key: '3' }
};

/* ---------------- campaign scores ---------------- */
TS.BEST_KEY = 'g3_tank_best';
TS.bestScore = function () {
  try { return +localStorage.getItem(TS.BEST_KEY) || 0; } catch (e) { return 0; }
};
TS.saveBest = function (score) {
  if (score > TS.bestScore()) { try { localStorage.setItem(TS.BEST_KEY, String(Math.round(score))); } catch (e) {} }
  return TS.bestScore();
};

// Points for a destroyed enemy tank, by kind.
TS.KILL_POINTS = { light: 300, heavy: 650, turret: 200, boss: 3000 };
TS.BUILD_POINTS = { 2: 40, 3: 90, 4: 500, 9: 400 };
TS.INFANTRY_POINTS = 15;
