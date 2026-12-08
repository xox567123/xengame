/* ==========================================================================
   VICE STREETS — combat.js
   Weapons (pistol, SMG, shotgun, rifle), hitscan bullets against buildings,
   cars, pedestrians, officers and the player, grenades with arc physics,
   explosions with falloff, and a pooled particle system for dust, blood,
   sparks, smoke, fire, tracers and explosions.
   ========================================================================== */

VS.fx = (function () {
  const POOL = 320;
  const parts = [];
  const tracers = [];
  const fireballs = [];
  const lights = [];
  let idx = 0;

  const geoCube = new THREE.BoxGeometry(1, 1, 1);
  const geoSphere = new THREE.SphereGeometry(1, 10, 8);
  const mats = {
    dust: new THREE.MeshBasicMaterial({ color: 0xb9b2a6 }),
    blood: new THREE.MeshBasicMaterial({ color: 0x8a0d0d }),
    spark: new THREE.MeshBasicMaterial({ color: 0xffd36b }),
    smoke: new THREE.MeshBasicMaterial({ color: 0x555a63, transparent: true, opacity: 0.6 }),
    fire: new THREE.MeshBasicMaterial({ color: 0xff7a1a }),
    debris: new THREE.MeshStandardMaterial({ color: 0x3a3d44, roughness: 0.8 }),
    tracer: new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.9 }),
    tracerEnemy: new THREE.MeshBasicMaterial({ color: 0xff9a9a, transparent: true, opacity: 0.8 }),
    flash: new THREE.MeshBasicMaterial({ color: 0xfff1b8, transparent: true, opacity: 0.95 }),
    fireball: new THREE.MeshBasicMaterial({ color: 0xffa640, transparent: true, opacity: 0.9 }),
    grenade: new THREE.MeshStandardMaterial({ color: 0x3f5a2a, roughness: 0.6, metalness: 0.4 })
  };

  const F = {};
  F.init = function (scene) {
    for (let i = 0; i < POOL; i++) {
      const m = new THREE.Mesh(geoCube, mats.dust);
      m.visible = false;
      scene.add(m);
      parts.push({ m: m, life: 0, max: 1, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, grow: 0, scale: 0.1, kind: 'dust' });
    }
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(geoCube, mats.tracer);
      m.visible = false;
      scene.add(m);
      tracers.push({ m: m, life: 0 });
    }
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(geoSphere, mats.fireball);
      m.visible = false;
      scene.add(m);
      fireballs.push({ m: m, life: 0, max: 1 });
    }
    for (let i = 0; i < 2; i++) {
      const l = new THREE.PointLight(0xff9a3a, 0, 36);
      scene.add(l);
      lights.push({ l: l, life: 0, max: 1, peak: 0 });
    }
  };

  function spawn(kind, x, y, z, vx, vy, vz, life, size, g, drag) {
    const p = parts[idx];
    idx = (idx + 1) % parts.length;
    p.kind = kind;
    p.m.material = mats[kind] || mats.dust;
    p.m.visible = true;
    p.m.position.set(x, y, z);
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.life = life; p.max = life;
    p.g = g === undefined ? 9 : g;
    p.drag = drag || 0;
    p.scale = size || 0.1;
    p.grow = 0;
    p.m.scale.setScalar(p.scale);
  }

  F.dust = function (x, y, z) {
    for (let i = 0; i < 6; i++) spawn('dust', x, y, z, VS.rand(-1.5, 1.5), VS.rand(0.5, 2.5), VS.rand(-1.5, 1.5), 0.6, 0.08, 9);
  };
  F.blood = function (x, y, z) {
    for (let i = 0; i < 12; i++) spawn('blood', x, y, z, VS.rand(-2.2, 2.2), VS.rand(0.5, 3), VS.rand(-2.2, 2.2), 1.0, 0.07, 10);
  };
  F.sparks = function (x, y, z) {
    for (let i = 0; i < 14; i++) spawn('spark', x, y, z, VS.rand(-5, 5), VS.rand(2, 7), VS.rand(-5, 5), 0.5, 0.06, 14);
  };
  F.smoke = function (x, y, z) {
    spawn('smoke', x + VS.rand(-0.3, 0.3), y, z + VS.rand(-0.3, 0.3), VS.rand(-0.2, 0.2), VS.rand(1, 2), VS.rand(-0.2, 0.2), VS.rand(2.5, 4), VS.rand(0.25, 0.4), 0, 0.3);
  };
  F.fire = function (x, y, z) {
    spawn('fire', x + VS.rand(-0.4, 0.4), y, z + VS.rand(-0.4, 0.4), VS.rand(-0.4, 0.4), VS.rand(2, 4), VS.rand(-0.4, 0.4), VS.rand(0.4, 0.7), VS.rand(0.12, 0.2), 0, 0.2);
  };
  F.debris = function (x, y, z) {
    for (let i = 0; i < 8; i++) spawn('debris', x, y, z, VS.rand(-7, 7), VS.rand(4, 12), VS.rand(-7, 7), 1.6, 0.25, 18);
  };
  F.impact = function (x, y, z) {
    for (let i = 0; i < 5; i++) spawn('dust', x, y, z, VS.rand(-1.2, 1.2), VS.rand(0.5, 2), VS.rand(-1.2, 1.2), 0.45, 0.07, 9);
  };

  // Tracer from a to b (world points). enemy = true tints it red.
  F.tracer = function (ax, ay, az, bx, by, bz, enemy) {
    const t = tracers.find(q => q.life <= 0);
    if (!t) return;
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz) || 0.01;
    t.m.visible = true;
    t.m.material = enemy ? mats.tracerEnemy : mats.tracer;
    t.m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    t.m.scale.set(0.035, 0.035, Math.min(len, 60));
    t.m.lookAt(bx, by, bz);
    t.life = 0.05;
  };

  // Muzzle flash as a short-lived billboard.
  F.flash = function (x, y, z) {
    const t = tracers.find(q => q.life <= 0);
    if (!t) return;
    t.m.visible = true;
    t.m.material = mats.flash;
    t.m.position.set(x, y, z);
    t.m.scale.set(0.22, 0.22, 0.22);
    t.m.rotation.set(0, 0, 0);
    t.life = 0.04;
  };

  // Big explosion: fireball, debris, dust and a brief light.
  F.explosion = function (x, y, z, radius, big) {
    const fb = fireballs.find(q => q.life <= 0);
    if (fb) {
      fb.m.visible = true;
      fb.m.position.set(x, y, z);
      fb.life = big ? 0.9 : 0.55;
      fb.max = fb.life;
      fb.m.scale.setScalar(1);
      fb.radius = radius * 0.9;
    }
    const L = lights.find(q => q.life <= 0);
    if (L) {
      L.l.position.set(x, y + 1, z);
      L.life = 0.6; L.max = 0.6; L.peak = big ? 9 : 6;
    }
    F.debris(x, y + 0.6, z);
    for (let i = 0; i < 16; i++) spawn('fire', x, y, z, VS.rand(-6, 6), VS.rand(2, 8), VS.rand(-6, 6), VS.rand(0.5, 1.0), 0.25, 3);
    for (let i = 0; i < 10; i++) spawn('smoke', x, y + 0.5, z, VS.rand(-2, 2), VS.rand(2, 4), VS.rand(-2, 2), VS.rand(2.5, 4), 0.6, 0, 0.5);
    VS.audio.explosion();
    VS.shake(big ? 1.2 : 0.6);
  };

  F.update = function (dt) {
    for (const p of parts) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.m.visible = false; continue; }
      if (p.drag) {
        const k = Math.exp(-p.drag * dt);
        p.vx *= k; p.vz *= k;
      }
      p.vy -= p.g * dt;
      p.m.position.x += p.vx * dt;
      p.m.position.y += p.vy * dt;
      p.m.position.z += p.vz * dt;
      if (p.m.position.y < 0.02 && p.kind !== 'smoke') { p.m.position.y = 0.02; p.vy = -p.vy * 0.3; p.vx *= 0.6; p.vz *= 0.6; }
      const t = 1 - p.life / p.max;
      if (p.kind === 'smoke') p.m.scale.setScalar(p.scale * (1 + t * 4));
      else if (p.kind === 'fire') p.m.scale.setScalar(p.scale * (1 - t * 0.6));
      else p.m.scale.setScalar(p.scale);
    }
    for (const t of tracers) {
      if (t.life <= 0) continue;
      t.life -= dt;
      if (t.life <= 0) t.m.visible = false;
    }
    for (const f of fireballs) {
      if (f.life <= 0) continue;
      f.life -= dt;
      const t = 1 - f.life / f.max;
      if (f.life <= 0) { f.m.visible = false; continue; }
      f.m.scale.setScalar(1 + t * (f.radius * 0.3));
      f.m.material.opacity = (1 - t) * 0.9;
      f.m.material.transparent = true;
    }
    for (const L of lights) {
      if (L.life <= 0) { L.l.intensity = 0; continue; }
      L.life -= dt;
      L.l.intensity = L.peak * Math.max(0, L.life / L.max);
    }
  };

  return F;
})();

VS.combat = (function () {
  const W = VS.world;
  const CM = {};

  // Gun stats from Dead Wave. The models and animations live in guns.js.
  const WEAPONS = {
    pistol: { name: 'PISTOL', cd: 0.16, dmg: 22, spread: 0.004, mag: 12, reserve: 88, reload: 2.0, auto: true, pellets: 1, range: 220, sound: 'pistol' },
    rifle: { name: 'RIFLE', cd: 0.092, dmg: 19, spread: 0.005, mag: 30, reserve: 120, reload: 2.4, auto: true, pellets: 1, range: 400, sound: 'rifle' },
    shotgun: { name: 'SHOTGUN', cd: 0.2, dmg: 13, spread: 0.085, mag: 7, reserve: 28, reload: 3.6, auto: true, pellets: 9, range: 60, sound: 'shotgun' }
  };
  CM.WEAPONS = WEAPONS;
  const ORDER = ['pistol', 'rifle', 'shotgun'];

  // Ammo state for the player.
  const ammo = {};
  for (const k of ORDER) ammo[k] = { mag: WEAPONS[k].mag, reserve: WEAPONS[k].reserve };
  let current = 'pistol', cool = 0;
  CM.current = () => current;
  CM.ammo = () => ammo[current];
  CM.reset = function () {
    for (const k of ORDER) { ammo[k].mag = WEAPONS[k].mag; ammo[k].reserve = WEAPONS[k].reserve; }
    current = 'pistol'; cool = 0;
    grenades.length = 0;
    CM.grenadeCount = 3;
  };
  // Weapons must be bought at the gun shop before they can be selected.
  const unlocked = { pistol: true };
  CM.unlock = function (name) { unlocked[name] = true; };
  CM.resetUnlocks = function () { for (const k in unlocked) unlocked[k] = k === 'pistol'; };
  CM.ammoOf = function (k) { return ammo[k]; };
  CM.currentInfo = function () { return { name: WEAPONS[current].name, mag: ammo[current].mag, reserve: ammo[current].reserve }; };
  CM.select = function (name) {
    if (!WEAPONS[name] || !unlocked[name]) return;
    current = name;
    VS.human.setGun(VS.player.human.parts, name);
    if (VS.guns) VS.guns.select(name);
    VS.bus.emit('weapon', { name: WEAPONS[name].name, mag: ammo[name].mag, reserve: ammo[name].reserve });
  };
  CM.grenadeCount = 3;
  const grenades = [];
  CM.grenades = grenades;

  /* ---------------- hitscan ---------------- */
  // Ray vs every bullet-blocking collider (buildings and the city edges).
  function rayWorld(ox, oy, oz, dx, dy, dz, maxT) {
    let best = maxT, hitKind = null, hitObj = null;
    for (const c of W.colliders) {
      if (!(c.mask & VS.M_BULLET)) continue;
      const t = W.rayBox(ox, oy, oz, dx, dy, dz, { x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1, h: c.h || 1000 });
      if (t >= 0 && t < best) { best = t; hitKind = 'building'; hitObj = c; }
    }
    if (dy < -1e-6) {
      const t = -oy / dy;
      if (t >= 0 && t < best) { best = t; hitKind = 'ground'; hitObj = null; }
    }
    return { t: best, kind: hitKind, obj: hitObj };
  }
  CM.rayWorld = rayWorld;

  // Ray vs a sphere. Returns distance or -1.
  function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
    const lx = cx - ox, ly = cy - oy, lz = cz - oz;
    const tca = lx * dx + ly * dy + lz * dz;
    const d2 = lx * lx + ly * ly + lz * lz - tca * tca;
    const r2 = r * r;
    if (d2 > r2) return -1;
    const thc = Math.sqrt(r2 - d2);
    let t = tca - thc;
    if (t < 0) t = tca + thc;
    return t < 0 ? -1 : t;
  }

  // Ray vs a standing human (head and torso spheres). Returns {t, head} or null.
  function rayHuman(h, ox, oy, oz, dx, dy, dz) {
    const th = raySphere(ox, oy, oz, dx, dy, dz, h.x, 1.66, h.z, 0.2);
    const tt = raySphere(ox, oy, oz, dx, dy, dz, h.x, 1.15, h.z, 0.42);
    const tl = raySphere(ox, oy, oz, dx, dy, dz, h.x, 0.5, h.z, 0.35);
    let best = -1, head = false;
    if (th >= 0 && (best < 0 || th < best)) { best = th; head = true; }
    if (tt >= 0 && (best < 0 || tt < best)) { best = tt; head = false; }
    if (tl >= 0 && (best < 0 || tl < best)) { best = tl; head = false; }
    return best >= 0 ? { t: best, head: head } : null;
  }

  // Fires a single ray from origin in direction dir (normalized). Applies damage.
  // shooter: 'player' or a Human/Car that is the source. Returns the impact point.
  function trace(ox, oy, oz, dx, dy, dz, maxRange, dmg, shooter, spreadNote) {
    let best = { t: maxRange, kind: null, obj: null, head: false };
    const wr = rayWorld(ox, oy, oz, dx, dy, dz, maxRange);
    if (wr.kind) best = { t: wr.t, kind: wr.kind, obj: wr.obj, head: false };
    const cr = VS.vehicles.raycast(ox, oy, oz, dx, dy, dz, best.t);
    if (cr && cr.t < best.t) best = { t: cr.t, kind: 'car', obj: cr.car, head: false };
    // Humans: pedestrians, officers, and the player when not the shooter.
    const humans = VS.human.allAlive();
    if (VS.player.human && !VS.player.dead && shooter !== 'player') humans.push(VS.player.human);
    for (const h of humans) {
      if (h === shooter) continue;
      const hh = rayHuman(h, ox, oy, oz, dx, dy, dz);
      if (hh && hh.t < best.t) best = { t: hh.t, kind: 'human', obj: h, head: hh.head };
    }
    const px = ox + dx * best.t, py = oy + dy * best.t, pz = oz + dz * best.t;
    if (best.kind === 'human') {
      const h = best.obj;
      const amount = dmg * (best.head ? 2.2 : 1);
      if (h === VS.player.human) {
        VS.player.damage(amount, 'gunfire', { x: ox, z: oz });
      } else {
        const wasDead = h.dead;
        h.damage(amount, shooter === 'player' ? 'player' : 'cop');
        if (h.kind === 'ped' && !wasDead && h.dead && shooter === 'player') VS.wanted.report('killPed', h.x, h.z);
        if (h.kind === 'ped' && !wasDead && !h.dead && shooter === 'player') VS.wanted.report('shootPed', h.x, h.z);
        if (h.kind === 'cop' && !wasDead && h.dead && shooter === 'player') VS.wanted.report('killCop', h.x, h.z);
        if (h.kind === 'cop' && !wasDead && !h.dead && shooter === 'player') VS.wanted.report('shootCop', h.x, h.z);
        VS.fx.blood(px, py, pz);
        VS.bus.emit('hitmark', { head: best.head, kill: h.dead && !wasDead });
      }
    } else if (best.kind === 'car') {
      const c = best.obj;
      c.damage(dmg * 1.4, 'gunfire');
      VS.fx.sparks(px, py, pz);
      if (shooter === 'player' && c.kind !== 'parked') VS.wanted.report('shootCar', c.x, c.z);
    } else if (best.kind === 'building' || best.kind === 'ground') {
      VS.fx.impact(px, py + 0.05, pz);
    }
    return { x: px, y: py, z: pz, t: best.t, kind: best.kind };
  }

  // What the camera is pointing at (used to aim the gun at the crosshair).
  CM.aimPoint = function (ox, oy, oz, dx, dy, dz, maxRange) {
    let best = maxRange;
    const wr = rayWorld(ox, oy, oz, dx, dy, dz, maxRange);
    if (wr.kind) best = wr.t;
    const cr = VS.vehicles.raycast(ox, oy, oz, dx, dy, dz, best);
    if (cr && cr.t < best) best = cr.t;
    for (const h of VS.human.allAlive()) {
      const hh = rayHuman(h, ox, oy, oz, dx, dy, dz);
      if (hh && hh.t < best) best = hh.t;
    }
    return { x: ox + dx * best, y: oy + dy * best, z: oz + dz * best };
  };

  // True when nothing solid stands between two points.
  CM.clearLine = function (ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz) || 1;
    const ux = dx / len, uy = dy / len, uz = dz / len;
    const wr = rayWorld(ax, ay, az, ux, uy, uz, len);
    if (wr.kind) return false;
    const cr = VS.vehicles.raycast(ax, ay, az, ux, uy, uz, len);
    if (cr && cr.t < len - 0.5) return false;
    return true;
  };

  /* ---------------- player firing ---------------- */
  // One shot from the viewmodel (guns.js): traces every pellet and applies damage.
  // The ammo, cadence, recoil and animation are handled in guns.js.
  CM.fireGun = function (s) {
    const P = VS.player;
    if (P.dead) return;
    const aim = CM.aimPoint(s.origin.x, s.origin.y, s.origin.z, s.base.x, s.base.y, s.base.z, 300);
    let bx = aim.x - s.muzzle.x, by = aim.y - s.muzzle.y, bz = aim.z - s.muzzle.z;
    const L = Math.hypot(bx, by, bz) || 1;
    bx /= L; by /= L; bz /= L;
    const w = WEAPONS[s.name];
    for (let p = 0; p < s.pellets; p++) {
      let dx = bx + (VS.rnd() - 0.5) * s.spread;
      let dy = by + (VS.rnd() - 0.5) * s.spread;
      let dz = bz + (VS.rnd() - 0.5) * s.spread;
      const DL = Math.hypot(dx, dy, dz) || 1;
      dx /= DL; dy /= DL; dz /= DL;
      const hit = trace(s.muzzle.x, s.muzzle.y, s.muzzle.z, dx, dy, dz, w.range, s.dmg, 'player');
      VS.fx.tracer(s.muzzle.x, s.muzzle.y, s.muzzle.z, hit.x, hit.y, hit.z, false);
    }
    // Gunfire is heard: nearby pedestrians panic and witnesses report it.
    for (const pd of VS.human.peds) {
      if (!pd.dead && VS.dist(pd.x, pd.z, P.x, P.z) < 30) { pd.state = 'flee'; pd.fleeT = 6; }
    }
    VS.wanted.report('gunfire', P.x, P.z);
  };

  // Reloading is driven by guns.js (it owns the reload animation and timing).
  CM.reload = function () { if (VS.guns) VS.guns.reload(); };

  CM.throwGrenade = function (cam) {
    const P = VS.player;
    if (P.dead || CM.grenadeCount <= 0) return;
    CM.grenadeCount--;
    const ox = P.car ? P.car.x : P.x, oy = (P.car ? 1.2 : 1.5), oz = P.car ? P.car.z : P.z;
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), mats_grenade());
    VS.scene.add(mesh);
    grenades.push({
      m: mesh, x: ox, y: oy, z: oz,
      vx: cam.dir.x * 15, vy: cam.dir.y * 15 + 5, vz: cam.dir.z * 15,
      life: 2.2
    });
    VS.bus.emit('grenades', { count: CM.grenadeCount });
  };
  function mats_grenade() { return VS.fx.grenadeMat || (VS.fx.grenadeMat = new THREE.MeshStandardMaterial({ color: 0x3f5a2a, roughness: 0.6 })); }

  // Radial damage to people and vehicles around a point. Source: the thing that caused it.
  CM.blast = function (x, y, z, radius, dmg, source) {
    VS.fx.explosion(x, y, z, radius, dmg > 120);
    for (const h of VS.human.allAlive()) {
      const d = VS.dist(h.x, h.z, x, z);
      if (d > radius) continue;
      const amt = dmg * (1 - d / radius);
      if (h.kind === 'cop' && source === 'player') VS.wanted.report('killCop', h.x, h.z);
      if (h.kind === 'ped' && source === 'player') VS.wanted.report('killPed', h.x, h.z);
      h.damage(amt, 'explosion');
    }
    if (VS.player.human && !VS.player.dead) {
      const d = VS.dist(VS.player.x, VS.player.z, x, z);
      if (d < radius) VS.player.damage(dmg * 0.7 * (1 - d / radius), 'explosion', { x: x, z: z });
    }
    for (const c of VS.vehicles.list) {
      if (c.dead || c === source) continue;
      const d = VS.dist(c.x, c.z, x, z);
      if (d > radius * 1.2) continue;
      c.damage(dmg * 0.6 * (1 - d / (radius * 1.2)), 'explosion');
      const nx = (c.x - x) / (d || 1), nz = (c.z - z) / (d || 1);
      const v = c.worldVel();
      c.setWorldVel(v.x + nx * 6, v.z + nz * 6);
    }
  };

  /* ---------------- cop firing ---------------- */
  CM.copShoot = function (cop, player) {
    const ox = cop.x, oy = 1.45, oz = cop.z;
    const tx = player.x, ty = player.inCar ? 1.1 : 1.3, tz = player.z;
    const d = VS.dist(ox, oz, tx, tz);
    const w = cop.weapon;
    const acc = VS.clamp(0.7 - d / 70, 0.15, 0.7) * (player.aiming ? 0.8 : 1);
    const spread = (1 - acc) * (w === 'shotgun' ? 0.3 : 0.12);
    const pellets = w === 'shotgun' ? 6 : 1;
    VS.audio.gunshot(w === 'shotgun' ? 'shotgun' : w === 'smg' ? 'smg' : 'pistol');
    for (let i = 0; i < pellets; i++) {
      let dx = tx - ox + (VS.rnd() - 0.5) * spread * d;
      let dy = ty - oy + (VS.rnd() - 0.5) * spread * d * 0.5;
      let dz = tz - oz + (VS.rnd() - 0.5) * spread * d;
      const L = Math.hypot(dx, dy, dz) || 1;
      dx /= L; dy /= L; dz /= L;
      // Shots at the player: the first solid thing wins.
      const wr = rayWorld(ox, oy, oz, dx, dy, dz, d + 2);
      const dmgBase = w === 'shotgun' ? 16 : w === 'smg' ? 6 : 9;
      if (!wr.kind && !player.dead) {
        const cr = VS.vehicles.raycast(ox, oy, oz, dx, dy, dz, d + 2);
        if (!cr && VS.rnd() < acc) {
          const dmg = dmgBase * (1 - Math.min(0.5, d / 120));
          player.damage(dmg / pellets * 1.8 + 1, 'gunfire', { x: ox, z: oz });
          VS.fx.blood(tx, 1.2, tz);
        }
      }
      const endT = wr.kind ? wr.t : d;
      VS.fx.tracer(ox, oy, oz, ox + dx * endT, oy + dy * endT, oz + dz * endT, true);
    }
  };

  // Police squad: two officers beside a stopped police car.
  CM.deployOfficers = function (car) {
    const side = VS.rnd() < 0.5 ? 1 : -1;
    for (let i = 0; i < 2; i++) {
      const sx = Math.cos(car.h) * (2.2 * side) + Math.sin(car.h) * (i * 1.4 - 0.7);
      const sz = -Math.sin(car.h) * (2.2 * side) + Math.cos(car.h) * (i * 1.4 - 0.7);
      VS.human.spawnCop(car.x + sx, car.z + sz, VS.R() < 0.35 ? 'shotgun' : (VS.R() < 0.5 ? 'smg' : 'pistol'));
    }
    VS.bus.emit('squad', { car: car });
  };

  /* ---------------- per-frame ---------------- */
  CM.update = function (dt, cam, input) {
    cool -= dt;
    if (input.wasPressed('g') && !VS.player.dead) CM.throwGrenade(cam);
    // Grenades in flight.
    for (let i = grenades.length - 1; i >= 0; i--) {
      const g = grenades[i];
      g.life -= dt;
      g.vy -= VS.CFG.GRAVITY * dt;
      g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
      if (g.y < 0.12) {
        g.y = 0.12; g.vy = -g.vy * 0.4; g.vx *= 0.6; g.vz *= 0.6;
      }
      g.m.position.set(g.x, g.y, g.z);
      if (g.life <= 0 || Math.hypot(g.vx, g.vz) < 0.2 && g.y < 0.2 && g.life < 0.6) {
        CM.blast(g.x, g.y + 0.3, g.z, 7, 160, 'player');
        VS.scene.remove(g.m);
        grenades.splice(i, 1);
      }
    }
  };

  CM.WEAPON_LIST = ORDER;

  return CM;
})();

// Camera shake helper used by explosions and gunfire (applied in main.js).
VS.shake = function (amount) {
  if (VS.player) VS.player.shake = Math.min(1.5, (VS.player.shake || 0) + amount);
};
