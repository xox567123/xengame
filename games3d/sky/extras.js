/* ==========================================================================
   SKY PATROL — extras.js
   Systems around the dogfight:
     - flares that pull homing missiles off target
     - friendly wingmen that form up and fight beside you
     - bombers that fly to the cities and drop bombs
     - anti-aircraft turrets on the islands
     - drifting clouds, a radar minimap, sound cues, and ranks and medals
   ========================================================================== */

var SKYX = window.SKYX = {};

/* -------------------------------------------------------------------------
   Flares: decoys that missiles can lock onto instead of the aircraft.
   ------------------------------------------------------------------------- */
SKYX.Flares = function (scene) {
  this.scene = scene;
  this.items = [];
  this.geo = new THREE.SphereGeometry(0.9, 8, 6);
  this.mat = new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.95 });
};
SKYX.Flares.prototype.drop = function (plane) {
  const m = new THREE.Mesh(this.geo, this.mat.clone());
  m.position.copy(plane.pos).addScaledVector(plane.up(), -2);
  this.scene.add(m);
  const vel = plane.vel.clone().multiplyScalar(0.6).add(new THREE.Vector3(0, -8, 0));
  this.items.push({ pos: m.position, vel: vel, mesh: m, life: 3.2, team: 'flare', dead: false, damage: function () {} });
  this.lastDrop = plane;
};
SKYX.Flares.prototype.update = function (dt) {
  for (let i = this.items.length - 1; i >= 0; i--) {
    const f = this.items[i];
    f.life -= dt;
    f.vel.y -= 6 * dt;
    f.vel.multiplyScalar(Math.exp(-0.4 * dt));
    f.pos.addScaledVector(f.vel, dt);
    f.mesh.material.opacity = Math.max(0, f.life / 3.2);
    if (f.life <= 0) { this.scene.remove(f.mesh); this.items.splice(i, 1); }
  }
};
SKYX.Flares.prototype.nearest = function (pos, maxD) {
  let best = null, bd = maxD;
  for (const f of this.items) { const d = f.pos.distanceTo(pos); if (d < bd) { bd = d; best = f; } }
  return best;
};

/* -------------------------------------------------------------------------
   Wingmen: friendly jets that hold a loose formation and attack the nearest
   enemy when there is one.
   ------------------------------------------------------------------------- */
SKYX.Wingmen = function (scene, terrain) {
  this.scene = scene;
  this.terrain = terrain;
  this.list = [];
};
SKYX.Wingmen.prototype.add = function (leader, index) {
  const off = index === 0 ? -1 : 1;
  const start = leader.pos.clone().addScaledVector(leader.right(), off * 80).addScaledVector(leader.forward(), -60);
  const p = new SKYP.Plane({ team: 'player', pos: start, vel: leader.vel.clone(), q: leader.q.clone(), throttle: 0.8, hp: 80, color: 0x5ea0ff, scene: this.scene, scale: 0.9 });
  p.wingman = true;
  p.slot = off;
  this.list.push(p);
  return p;
};
SKYX.Wingmen.prototype.update = function (dt, leader, enemies, combat) {
  for (let i = this.list.length - 1; i >= 0; i--) {
    const w = this.list[i];
    if (w.dead) { if (!w.dismissed) { w.dismissed = true; } continue; }
    // Nearest live enemy within a sensible range becomes the target.
    let tgt = null, bd = 1600;
    for (const e of enemies) { if (e.dead) continue; const d = e.pos.distanceTo(w.pos); if (d < bd) { bd = d; tgt = e; } }
    let c;
    if (tgt) {
      c = SKYP.aiControl(w.ai || (w.ai = { gunT: 0, missileT: 99, evadeT: 0 }), w, tgt, dt);
      c.missile = false;
    } else {
      // Formation point: behind and beside the leader.
      const point = leader.pos.clone().addScaledVector(leader.right(), w.slot * 80).addScaledVector(leader.forward(), -60).addScaledVector(leader.up(), 10);
      c = SKYP.aiControl(w.ai || (w.ai = { gunT: 0, missileT: 99, evadeT: 0 }), w, { pos: point, vel: leader.vel }, dt);
      c.fire = false; c.missile = false;
      c.afterburner = w.pos.distanceTo(point) > 300;
    }
    if (c.fire) combat.fireGun(w);
    w.step(dt, c, this.terrain);
    if (w.crashed && !w.dead) { w.damage(999); combat.explode(w.pos.clone(), 30, 0, null); }
  }
  this.list = this.list.filter(w => {
    if (w.dead && !w.removeT) w.removeT = 3;
    if (w.dead) { w.removeT -= 1 / 60; if (w.removeT <= 0) { w.dispose(); return false; } }
    return true;
  });
};

/* -------------------------------------------------------------------------
   Bombers: slow, tough, and they carry bombs for the cities.
   ------------------------------------------------------------------------- */
SKYX.Bomber = function (scene, terrain, cityTarget, pos) {
  const q = new THREE.Quaternion().setFromUnitVectors(SKYP.FWD, cityTarget.clone().sub(pos).normalize());
  this.plane = new SKYP.Plane({ team: 'enemy', pos: pos, vel: cityTarget.clone().sub(pos).normalize().multiplyScalar(120), q: q, throttle: 0.7, hp: 320, color: 0x4b5361, scene: scene, scale: 1.9 });
  this.plane.bomber = true;
  this.target = cityTarget.clone();
  this.cooldown = 4;
  this.bombs = 4;
  this.terrain = terrain;
  this.scene = scene;
};
SKYX.Bomber.prototype.update = function (dt, combat, bombs) {
  const p = this.plane;
  if (p.dead) return;
  const to = this.target.clone().sub(p.pos);
  const flat = Math.hypot(to.x, to.z);
  // Once over the target, start a new run on a fresh city.
  if (flat < 120 && this.bombs > 0 && this.cooldown <= 0) {
    bombs.drop(p, combat);
    this.bombs--;
    this.cooldown = 1.1;
  }
  if (flat < 180 && this.bombs <= 0) this.target = this.target.clone().add(new THREE.Vector3(900 * (Math.random() - 0.5), 0, 900 * (Math.random() - 0.5)));
  this.cooldown -= dt;
  const dir = to.normalize();
  const fake = { pos: p.pos.clone().add(dir.clone().multiplyScalar(400)), vel: new THREE.Vector3() };
  const c = SKYP.aiControl({ gunT: 9, missileT: 9, evadeT: 0 }, p, fake, dt);
  c.fire = false; c.missile = false; c.throttleTarget = 0.7;
  p.step(dt, c, this.terrain);
  if (p.crashed && !p.dead) { p.damage(999); }
  if (this.target.y === undefined) this.target.y = 0;
};

// Falling bombs. A bomb explodes when it reaches the ground or the aircraft is in its radius.
SKYX.Bombs = function (scene, terrain) {
  this.scene = scene;
  this.terrain = terrain;
  this.items = [];
  this.geo = new THREE.CylinderGeometry(0.5, 0.5, 2.6, 8);
  this.geo.rotateX(Math.PI / 2);
  this.mat = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, metalness: 0.4, roughness: 0.6 });
};
SKYX.Bombs.prototype.drop = function (plane, combat) {
  const m = new THREE.Mesh(this.geo, this.mat);
  m.position.copy(plane.pos).addScaledVector(plane.up(), -3);
  this.scene.add(m);
  this.items.push({ pos: m.position, vel: plane.vel.clone(), mesh: m });
};
SKYX.Bombs.prototype.update = function (dt, combat, players) {
  for (let i = this.items.length - 1; i >= 0; i--) {
    const b = this.items[i];
    b.vel.y -= 9.8 * dt;
    b.pos.addScaledVector(b.vel, dt);
    b.mesh.quaternion.setFromUnitVectors(SKYP.FWD, b.vel.clone().normalize());
    const gh = this.terrain.heightAt(b.pos.x, b.pos.z);
    if (b.pos.y <= gh + 1) {
      combat.explode(b.pos.clone(), 34, 60, null);
      this.scene.remove(b.mesh); this.items.splice(i, 1);
      continue;
    }
    for (const p of players) if (!p.dead && p.pos.distanceTo(b.pos) < 12) { p.damage(45); combat.explode(b.pos.clone(), 26, 0, null); this.scene.remove(b.mesh); this.items.splice(i, 1); break; }
  }
};

/* -------------------------------------------------------------------------
   Anti-aircraft turrets: fire flak at aircraft inside their range.
   ------------------------------------------------------------------------- */
SKYX.Turrets = function (scene, terrain, spots) {
  this.scene = scene;
  this.list = [];
  const base = new THREE.MeshStandardMaterial({ color: 0x4a4f58, roughness: 0.7 });
  const gun = new THREE.MeshStandardMaterial({ color: 0x23262d, roughness: 0.5, metalness: 0.5 });
  for (const s of spots) {
    for (let k = 0; k < 2; k++) {
      const x = s.x + (k ? 40 : -40), z = s.z + (k ? -30 : 30);
      const y = terrain.heightAt(x, z);
      const g = new THREE.Group();
      const b = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.6, 2.2, 10), base); b.position.y = 1.1; g.add(b);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 5, 6), gun); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 2.8, 1.5); g.add(barrel);
      g.position.set(x, y, z);
      scene.add(g);
      this.list.push({ x: x, y: y + 2.5, z: z, mesh: g, cd: 1 + Math.random(), team: 'ground', pos: new THREE.Vector3(x, y + 2.5, z), hp: 120, dead: false, kind: 'flak' });
    }
  }
};
SKYX.Turrets.prototype.update = function (dt, planes, combat) {
  for (const t of this.list) {
    if (t.dead) { t.mesh.rotation.x = G3.damp(t.mesh.rotation.x, 0.4, 3, dt); continue; }
    t.cd -= dt;
    let best = null, bd = 1000;
    for (const p of planes) {
      if (p.dead || p.team !== 'player') continue;
      const d = p.pos.distanceTo(t.pos);
      if (d < bd) { bd = d; best = p; }
    }
    if (!best) continue;
    // Turn the gun toward the target.
    t.mesh.rotation.y = Math.atan2(best.pos.x - t.x, best.pos.z - t.z);
    if (t.cd <= 0) {
      t.cd = 0.55;
      const dir = best.pos.clone().sub(t.pos).normalize().add(new THREE.Vector3((Math.random() - 0.5) * 0.05, (Math.random() - 0.5) * 0.05, (Math.random() - 0.5) * 0.05)).normalize();
      combat.fireBullet(t.pos.clone().addScaledVector(dir, 6), dir, 'ground', t, 9, 380);
    }
  }
};

/* -------------------------------------------------------------------------
   Clouds: fluffy banks drifting at altitude. Purely visual.
   ------------------------------------------------------------------------- */
SKYX.Clouds = function (scene, seed) {
  const R = G3.makeRng(seed);
  const geo = new THREE.SphereGeometry(1, 8, 6);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.92 });
  const items = [];
  for (let k = 0; k < 90; k++) {
    const x = (R() - 0.5) * 3600, z = (R() - 0.5) * 3600, y = 260 + R() * 220;
    for (let j = 0; j < 4; j++) items.push({ x: x + (R() - 0.5) * 80, y: y + (R() - 0.5) * 16, z: z + (R() - 0.5) * 80, s: 18 + R() * 22 });
  }
  const im = new THREE.InstancedMesh(geo, mat, items.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  items.forEach((c, i) => { p.set(c.x, c.y, c.z); s.set(c.s, c.s * 0.5, c.s); m.compose(p, q, s); im.setMatrixAt(i, m); });
  scene.add(im);
  this.mesh = im;
  this.items = items;
};
SKYX.Clouds.prototype.update = function (dt) {
  this.mesh.position.x = (this.mesh.position.x + dt * 6) % 60;
};

/* -------------------------------------------------------------------------
   Radar: a top-down minimap of the islands with aircraft and cities.
   ------------------------------------------------------------------------- */
SKYX.Radar = function (terrain) {
  this.terrain = terrain;
  this.size = 190;
  this.cv = document.createElement('canvas');
  this.cv.width = this.size; this.cv.height = this.size;
  this.g = this.cv.getContext('2d');
  this.base = document.createElement('canvas');
  this.base.width = this.size; this.base.height = this.size;
  const bg = this.base.getContext('2d');
  const N = SKY.N, S = this.size;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const wx = (x / S - 0.5) * SKY.WORLD, wz = (y / S - 0.5) * SKY.WORLD;
    const h = terrain.heightAt(wx, wz);
    let c;
    if (h < 0.5) c = '#1d4f7d';
    else if (h < 60) c = '#4f8a3d';
    else if (h < 150) c = '#7a756e';
    else c = '#e6ecf2';
    bg.fillStyle = c;
    bg.fillRect(x, y, 1, 1);
  }
  this.wrap = document.createElement('div');
  this.wrap.id = 'sRadar';
  this.wrap.className = 'g3-hud';
  this.wrap.style.cssText = 'right:16px;bottom:16px;width:190px;height:190px;border:2px solid #fff8;border-radius:8px;overflow:hidden;background:#000;box-shadow:0 6px 16px #000a';
  this.wrap.appendChild(this.cv);
  document.body.appendChild(this.wrap);
};
SKYX.Radar.prototype.draw = function (player, planes, cities) {
  const g = this.g, S = this.size, k = S / SKY.WORLD;
  g.clearRect(0, 0, S, S);
  g.drawImage(this.base, 0, 0);
  const pt = v => [(v.x / SKY.WORLD + 0.5) * S, (v.z / SKY.WORLD + 0.5) * S];
  g.fillStyle = '#fff';
  for (const c of cities) { const [x, y] = pt(c); g.fillRect(x - 2, y - 2, 4, 4); }
  for (const p of planes) {
    if (p.dead) continue;
    const [x, y] = pt(p.pos);
    g.fillStyle = p.team === 'player' ? '#5ea0ff' : (p.bomber ? '#ffd23a' : '#ff4d4d');
    g.beginPath(); g.arc(x, y, p.bomber ? 4 : 3, 0, Math.PI * 2); g.fill();
  }
  const [px, py] = pt(player.pos);
  const hd = SKYP.headingOf(player.q) * Math.PI / 180;
  g.save();
  g.translate(px, py);
  g.rotate(hd);
  g.fillStyle = '#fff';
  g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 5); g.lineTo(-5, 5); g.closePath(); g.fill();
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 1;
  g.beginPath(); g.arc(px, py, 26, 0, Math.PI * 2); g.stroke();
};

/* -------------------------------------------------------------------------
   Ranks and medals from a run.
   ------------------------------------------------------------------------- */
SKYX.rankFor = function (kills) {
  if (kills >= 30) return 'LEGEND';
  if (kills >= 15) return 'ACE';
  if (kills >= 5) return 'PILOT';
  return 'CADET';
};
SKYX.medalsFor = function (run) {
  const out = [];
  if (run.kills >= 10) out.push('10 KILLS');
  if (run.missileKills >= 1) out.push('MISSILE KILL');
  if (run.bomberKills >= 1) out.push('BOMBER DOWN');
  if (run.wave >= 5) out.push('SURVIVED 5 WAVES');
  if (run.flaresUsed === 0 && run.missiles >= 2) out.push('NO FLARES');
  return out;
};

/* -------------------------------------------------------------------------
   Sound: engine roar follows throttle; guns and missiles have their own sounds.
   ------------------------------------------------------------------------- */
SKYX.Sound = function () {
  this.engine = null;
};
SKYX.Sound.prototype.update = function (player) {
  if (!this.engine) this.engine = G3.audio.engine(70);
  const thr = player.throttle;
  const rpm = isFinite(player.speed) ? G3.clamp(player.speed / 200, 0, 1) : 0;
  this.engine.setRpm(!player.dead, rpm, isFinite(thr) ? thr : 0);
};
SKYX.Sound.prototype.gun = function () { G3.audio.noise(0.05, 2200, 1.2, 0.12); };
SKYX.Sound.prototype.missile = function () { G3.audio.noise(0.9, 900, 0.8, 0.22, 'bandpass'); };
SKYX.Sound.prototype.boom = function () { G3.audio.noise(1.2, 380, 0.6, 0.6, 'lowpass'); };
