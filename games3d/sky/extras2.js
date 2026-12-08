/* ==========================================================================
   SKY PATROL — extras2.js
   More of the battle: radar towers on the islands to destroy for bonus
   points, repair crates floating over the sea, interceptor and ace enemy
   types, a damage-direction indicator, smoke from damaged aircraft, best
   scores, and the hints shown in the first flights.
   ========================================================================== */

var SKYY = window.SKYY = {};

/* -------------------------------------------------------------------------
   Radar towers: ground objectives. Shoot them down for a bonus; they fire
   back at the player with flak when he flies close.
   ------------------------------------------------------------------------- */
SKYY.Radar = function (scene, terrain, spots) {
  this.scene = scene;
  this.list = [];
  const mast = new THREE.MeshStandardMaterial({ color: 0xc8ccd3, metalness: 0.5, roughness: 0.4 });
  const dish = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.6 });
  for (const s of spots) {
    const x = s.x + 90, z = s.z + 90;
    const y = terrain.heightAt(x, z);
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.6, 42, 8), mast); m.position.y = 21; m.castShadow = true; g.add(m);
    const d = new THREE.Mesh(new THREE.SphereGeometry(7, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), dish); d.position.y = 44; d.rotation.x = Math.PI / 2; g.add(d);
    g.position.set(x, y, z);
    scene.add(g);
    this.list.push({ x: x, z: z, y: y, mesh: g, hp: 220, maxHp: 220, dead: false, team: 'ground', pos: new THREE.Vector3(x, y + 30, z), cd: 0.8 });
  }
};
SKYY.Radar.prototype.alive = function () { return this.list.filter(r => !r.dead).length; };
SKYY.Radar.prototype.hit = function (target, dmg, combat) {
  if (target.dead) return false;
  target.hp -= dmg;
  if (target.hp <= 0) {
    target.dead = true;
    target.mesh.rotation.z = 0.25;
    combat.explode(new THREE.Vector3(target.x, target.y + 40, target.z), 36, 0, null);
    return true;
  }
  return false;
};
SKYY.Radar.prototype.update = function (dt, planes, combat) {
  for (const r of this.list) {
    if (r.dead) continue;
    r.cd -= dt;
    let best = null, bd = 900;
    for (const p of planes) {
      if (p.dead || p.team !== 'player') continue;
      const d = p.pos.distanceTo(r.pos);
      if (d < bd) { bd = d; best = p; }
    }
    if (!best || r.cd > 0) continue;
    r.cd = 0.7;
    const dir = best.pos.clone().sub(r.pos).normalize();
    combat.fireBullet(r.pos.clone().addScaledVector(dir, 8), dir, 'ground', r, 7, 900);
  }
};

/* -------------------------------------------------------------------------
   Repair crates: floating over the sea. Fly through one to repair the hull
   and restock flares.
   ------------------------------------------------------------------------- */
SKYY.Crates = function (scene, terrain) {
  this.scene = scene;
  this.terrain = terrain;
  this.items = [];
  this.geo = new THREE.BoxGeometry(6, 6, 6);
  this.mat = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, emissive: 0x22aa44, emissiveIntensity: 0.6 });
  this.cross = new THREE.MeshBasicMaterial({ color: 0xe53935 });
};
SKYY.Crates.prototype.spawn = function (center, count) {
  for (let k = 0; k < count; k++) {
    const a = Math.random() * Math.PI * 2, d = 600 + Math.random() * 700;
    const x = center.x + Math.cos(a) * d, z = center.z + Math.sin(a) * d;
    const y = 120 + Math.random() * 120;
    const m = new THREE.Mesh(this.geo, this.mat);
    m.position.set(x, y, z);
    this.scene.add(m);
    this.items.push({ pos: m.position, mesh: m, t: Math.random() * 6 });
  }
};
SKYY.Crates.prototype.update = function (dt, player) {
  for (let i = this.items.length - 1; i >= 0; i--) {
    const c = this.items[i];
    c.t += dt;
    c.mesh.rotation.y += dt;
    c.mesh.position.y += Math.sin(c.t * 2) * 0.05;
    if (!player.dead && c.pos.distanceTo(player.pos) < 14) {
      player.hp = Math.min(player.maxHp, player.hp + 40);
      player.flaresRestock = (player.flaresRestock || 0) + 2;
      this.scene.remove(c.mesh);
      this.items.splice(i, 1);
      return { picked: true };
    }
  }
  return null;
};
SKYY.Crates.prototype.clear = function () {
  for (const c of this.items) this.scene.remove(c.mesh);
  this.items = [];
};

/* -------------------------------------------------------------------------
   Enemy types. The base jet is in game.js; these change its speed, armour,
   and how it flies.
   ------------------------------------------------------------------------- */
SKYY.kinds = {
  jet: { color: 0x7a2f2f, hp: 1, speed: 190, scale: 1, missileT: [4, 7], gun: 0.14 },
  interceptor: { color: 0xb8322a, hp: 0.7, speed: 260, scale: 0.9, missileT: [3, 5], gun: 0.11 },
  ace: { color: 0x2b2b2b, hp: 1.4, speed: 200, scale: 1.05, missileT: [2.5, 4], gun: 0.12 }
};
SKYY.pickKind = function (wave) {
  const r = Math.random();
  if (wave >= 6 && r < 0.25) return 'ace';
  if (wave >= 3 && r < 0.5) return 'interceptor';
  return 'jet';
};

/* -------------------------------------------------------------------------
   Damage direction and smoke for the player's HUD and the aircraft.
   ------------------------------------------------------------------------- */
SKYY.Indicator = function () {
  this.el = document.createElement('div');
  this.el.style.cssText = 'position:fixed;left:50%;top:50%;width:0;height:0;pointer-events:none;z-index:6';
  this.el.innerHTML = '<div style="position:absolute;left:-90px;top:-90px;width:180px;height:180px"><div style="position:absolute;left:78px;top:-4px;width:24px;height:9px;background:#ff3b3b;border-radius:4px;opacity:0;box-shadow:0 0 8px #f00"></div></div>';
  document.body.appendChild(this.el);
  this.ring = this.el.firstElementChild;
  this.bar = this.ring.firstElementChild;
  this.t = 0;
};
SKYY.Indicator.prototype.show = function (player, src) {
  const toSrc = Math.atan2(src.x - player.pos.x, src.z - player.pos.z);
  const f = player.forward();
  const viewH = Math.atan2(f.x, f.z);
  const rel = G3.angDiff(viewH, toSrc);
  this.ring.style.transform = 'rotate(' + rel + 'rad)';
  this.t = 1.1;
};
SKYY.Indicator.prototype.update = function (dt) {
  this.t = Math.max(0, this.t - dt);
  this.bar.style.opacity = String(Math.min(1, this.t * 2));
};

// Smoke from a damaged aircraft; heavier the lower its hull.
SKYY.smokeTrail = function (combat, plane, dt) {
  if (plane.dead || plane.hp > plane.maxHp * 0.5) return;
  plane.smokeT = (plane.smokeT || 0) - dt;
  if (plane.smokeT <= 0) {
    plane.smokeT = 0.08;
    combat.puff(plane.pos.clone().addScaledVector(plane.forward(), -8), 2.2, 1.6);
  }
};

/* -------------------------------------------------------------------------
   Best scores and hints.
   ------------------------------------------------------------------------- */
SKYY.bestScore = function (mode) {
  try { return +localStorage.getItem('g3_sky_best_' + mode) || 0; } catch (e) { return 0; }
};
SKYY.saveBest = function (mode, score) {
  try { if (score > SKYY.bestScore(mode)) localStorage.setItem('g3_sky_best_' + mode, String(Math.round(score))); } catch (e) {}
};
SKYY.hints = [
  { t: 3, text: 'A and D bank, W and S pitch, Q and E rudder. Hold Space to shoot.' },
  { t: 20, text: 'Hold M near a target to lock a missile. Release to fire.' },
  { t: 40, text: 'Press F to drop flares. They pull missiles off target.' },
  { t: 65, text: 'Radar towers on the islands are worth bonus points. Watch out for flak.' },
  { t: 90, text: 'Fly through repair crates over the sea to patch the hull.' },
  { t: 120, text: 'Storms cut visibility and push you around. Keep the wings level.' },
  { t: 150, text: 'Guns overheat when you hold fire. Let them cool before the next burst.' }
];
