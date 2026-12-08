/* ==========================================================================
   TANK SIEGE — weapons.js
   Shells in flight (HE, armour-piercing, smoke and enemy rounds), splash
   damage to buildings, tanks and infantry, the machine gun's hitscan
   tracers, and the visual effects: sparks, shock rings and dust.
   ========================================================================== */

// Pooled sparks, drawn as soft points.
TS.Sparks = function (scene) {
  this.n = 260;
  this.pos = new Float32Array(this.n * 3);
  this.col = new Float32Array(this.n * 3);
  this.vel = new Float32Array(this.n * 3);
  this.life = new Float32Array(this.n);
  this.next = 0;
  for (let i = 0; i < this.n; i++) this.pos[i * 3 + 1] = -500;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
  const dot = document.createElement('canvas');
  dot.width = dot.height = 32;
  const dx = dot.getContext('2d');
  const grd = dx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.5, 'rgba(255,255,255,0.7)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  dx.fillStyle = grd; dx.fillRect(0, 0, 32, 32);
  const mat = new THREE.PointsMaterial({ size: 0.55, map: new THREE.CanvasTexture(dot), vertexColors: true, transparent: true, depthWrite: false });
  this.points = new THREE.Points(geo, mat);
  this.points.frustumCulled = false;
  scene.add(this.points);
  this.tmp = new THREE.Color();
};

TS.Sparks.prototype.burst = function (x, y, z, color, count, speed, up) {
  this.tmp.set(color);
  for (let k = 0; k < (count || 16); k++) {
    const i = this.next; this.next = (this.next + 1) % this.n;
    const a = Math.random() * Math.PI * 2, e = Math.random() * (up || 1.2);
    const s = (speed || 6) * (0.3 + Math.random());
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = Math.cos(a) * s * 0.8;
    this.vel[i * 3 + 1] = e * s;
    this.vel[i * 3 + 2] = Math.sin(a) * s * 0.8;
    this.col[i * 3] = this.tmp.r; this.col[i * 3 + 1] = this.tmp.g; this.col[i * 3 + 2] = this.tmp.b;
    this.life[i] = 0.45 + Math.random() * 0.5;
  }
};

TS.Sparks.prototype.update = function (dt) {
  for (let i = 0; i < this.n; i++) {
    if (this.life[i] <= 0) continue;
    this.life[i] -= dt;
    if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -500; continue; }
    this.vel[i * 3 + 1] -= 14 * dt;
    this.pos[i * 3] += this.vel[i * 3] * dt;
    this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
    this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
    if (this.pos[i * 3 + 1] < 0.1) { this.pos[i * 3 + 1] = 0.1; this.vel[i * 3 + 1] *= -0.3; }
  }
  this.points.geometry.attributes.position.needsUpdate = true;
  this.points.geometry.attributes.color.needsUpdate = true;
};

/* ---------------- weapons manager ---------------- */
TS.Weapons = function (scene, world, game) {
  this.scene = scene;
  this.world = world;
  this.g = game;
  this.shells = [];
  this.rings = [];
  this.tracers = [];
  this.sparks = new TS.Sparks(scene);
  this.shellGeo = new THREE.SphereGeometry(0.28, 8, 6);
  this.colors = { he: 0xffa23a, ap: 0xdfe6ee, smoke: 0xbfc7d0, enemy: 0xff4a4a, arty: 0xff3b3b };
};

TS.Weapons.prototype.clear = function () {
  for (const s of this.shells) this.scene.remove(s.mesh);
  for (const r of this.rings) this.scene.remove(r.mesh);
  for (const t of this.tracers) this.scene.remove(t.line);
  this.shells = []; this.rings = []; this.tracers = [];
};

TS.Weapons.prototype.addShell = function (s) {
  s.mesh = new THREE.Mesh(this.shellGeo, new THREE.MeshBasicMaterial({ color: this.colors[s.kind] || 0xffffff }));
  s.mesh.position.set(s.x, s.y, s.z);
  this.scene.add(s.mesh);
  this.shells.push(s);
  return s;
};

// Moves shells in small steps so they cannot tunnel through thin walls or tanks.
TS.Weapons.prototype.update = function (dt) {
  const g = this.g, world = this.world;
  for (let k = this.shells.length - 1; k >= 0; k--) {
    const s = this.shells[k];
    let removed = false;
    const steps = Math.max(1, Math.ceil(dt / 0.02));
    const h = dt / steps;
    for (let n = 0; n < steps && !removed; n++) {
      s.vy -= TS.G * h;
      s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h;
      s.life -= h;
      if (s.life <= 0) { this.impact(s, s.x, s.z, 'expire'); removed = true; break; }
      if (s.y <= 0) { this.impact(s, s.x, s.z, 'ground'); removed = true; break; }
      // Buildings and rock: armour-piercing rounds may punch through one wall.
      if (world.shellSolid(s.x, s.y, s.z)) {
        const c = world.cellAt(s.x, s.z);
        if (s.kind === 'ap' && s.pen > 0 && c) {
          s.pen--;
          const killed = world.damageCell(c.i, c.j, s.dmg * 0.9);
          if (killed) g.onBuildingsDestroyed([killed], s.owner);
          this.sparks.burst(s.x, s.y, s.z, 0xfff0b0, 8, 4);
          s.vx *= 0.8; s.vz *= 0.8;
        } else {
          this.impact(s, s.x, s.z, 'wall');
          removed = true; break;
        }
      }
      // Direct hits on tanks.
      const targets = s.owner === 'player' ? g.enemyTanks() : [g.player];
      for (const t of targets) {
        if (!t.alive || t === s.src) continue;
        if (Math.hypot(t.x - s.x, t.z - s.z) < t.radius + 0.4 && s.y < 2.6) {
          this.impact(s, s.x, s.z, 'tank', t);
          removed = true; break;
        }
      }
    }
    if (removed) {
      this.scene.remove(s.mesh);
      this.shells.splice(k, 1);
    } else {
      s.mesh.position.set(s.x, s.y, s.z);
    }
  }
  for (let k = this.rings.length - 1; k >= 0; k--) {
    const r = this.rings[k];
    r.t += dt;
    const f = Math.min(1, r.t / r.life);
    r.mesh.scale.setScalar(0.2 + f * r.r);
    r.mesh.material.opacity = 0.8 * (1 - f);
    if (f >= 1) { this.scene.remove(r.mesh); this.rings.splice(k, 1); }
  }
  for (let k = this.tracers.length - 1; k >= 0; k--) {
    const t = this.tracers[k];
    t.life -= dt;
    t.line.material.opacity = Math.max(0, t.life * 12);
    if (t.life <= 0) { this.scene.remove(t.line); this.tracers.splice(k, 1); }
  }
  this.sparks.update(dt);
};

// What a shell does when it stops. Splash for HE, bursts for others, smoke for smoke rounds.
TS.Weapons.prototype.impact = function (s, x, z, why, tank) {
  const g = this.g;
  if (s.kind === 'smoke') {
    this.world.addSmoke(x, z, 5.5, 10);
    this.sparks.burst(x, 1.0, z, 0xdfe4ea, 24, 3, 0.4);
    g.sound('smoke');
    return;
  }
  if (tank) {
    this.explode(x, z, s.splash * 0.5, s.dmg, s, tank);
    return;
  }
  if (s.kind === 'ap') this.explode(x, z, 1.2, s.dmg * 0.35, s, null);
  else this.explode(x, z, s.splash, s.dmg, s, null);
};

// Area damage: buildings take a share, tanks and infantry in the radius take falloff damage.
TS.Weapons.prototype.explode = function (x, z, radius, dmg, shell, directTank) {
  const g = this.g, world = this.world;
  const owner = shell ? shell.owner : 'player';
  const kinds = world.splashBuildings(x, z, radius, dmg * 1.6);
  if (kinds.length) g.onBuildingsDestroyed(kinds, owner);
  const tanks = owner === 'player' ? g.enemyTanks() : [g.player];
  for (const t of tanks) {
    if (!t.alive) continue;
    const d = Math.hypot(t.x - x, t.z - z);
    if (d > radius + t.radius && t !== directTank) continue;
    const f = t === directTank ? 1 : Math.max(0.25, 1 - d / (radius + 0.01));
    const hitDmg = (t === directTank ? dmg : dmg * f * 0.8);
    if (t.damage(hitDmg)) g.onTankDestroyed(t, owner);
    else g.onTankHit(t, owner);
  }
  for (const inf of g.infantry) {
    if (!inf.alive) continue;
    if (Math.hypot(inf.x - x, inf.z - z) < radius + 0.5) inf.kill(g, owner);
  }
  world.addCrater(x, z, Math.max(1.2, radius * 0.7));
  this.sparks.burst(x, 1.2, z, 0xffb070, 34, 7, 1.4);
  this.sparks.burst(x, 0.6, z, 0x9a8a7a, 16, 3, 0.4);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 28), new THREE.MeshBasicMaterial({ color: 0xffd08a, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, 0.12, z);
  this.scene.add(ring);
  this.rings.push({ mesh: ring, t: 0, life: 0.55, r: Math.max(2, radius * 1.6) });
  g.onExplosion(x, z, radius);
  g.sound(shell && shell.kind === 'arty' ? 'shell' : 'boom');
};

// Machine gun: hitscan along a direction with a small cone. Stops at the first solid thing.
TS.Weapons.prototype.machineGun = function (ox, oz, dx, dz, range, dmg, owner) {
  const g = this.g, world = this.world;
  const len = Math.hypot(dx, dz) || 1;
  dx /= len; dz /= len;
  let end = range, hitTarget = null;
  for (let s = 1; s <= range; s += 0.5) {
    const x = ox + dx * s, z = oz + dz * s;
    if (world.shellSolid(x, 1.0, z)) { end = s; break; }
    if (owner === 'player') {
      for (const inf of g.infantry) {
        if (inf.alive && Math.hypot(inf.x - x, inf.z - z) < 0.9) { hitTarget = inf; end = s; break; }
      }
      if (hitTarget) break;
      for (const t of g.enemyTanks()) {
        if (t.alive && Math.hypot(t.x - x, t.z - z) < t.radius + 0.2) { hitTarget = t; end = s; break; }
      }
      if (hitTarget) break;
    }
  }
  if (hitTarget) {
    if (hitTarget.kill) hitTarget.kill(g, owner);
    else if (hitTarget.damage(dmg)) g.onTankDestroyed(hitTarget, owner);
    else g.onTankHit(hitTarget, owner);
    this.sparks.burst(ox + dx * end, 1.0, oz + dz * end, 0xffe08a, 6, 4, 0.6);
  }
  // Tracer line from the muzzle to where it ended.
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(ox, 1.8, oz), new THREE.Vector3(ox + dx * end, 1.6, oz + dz * end)]);
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 1 }));
  this.scene.add(line);
  this.tracers.push({ line: line, life: 0.08 });
  return { hit: !!hitTarget, end: end };
};
