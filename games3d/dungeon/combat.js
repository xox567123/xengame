/* ==========================================================================
   DUNGEON DESCENT 3D — combat.js
   Melee swings, spells and arrows, monster strikes and defence, kills and
   loot drops, plus the particle burst pool and the floating damage numbers.
   ========================================================================== */

// Pooled particles drawn as points. Dead particles are parked far below.
DUN.Fx = function (scene) {
  this.n = 320;
  this.pos = new Float32Array(this.n * 3);
  this.col = new Float32Array(this.n * 3);
  this.vel = new Float32Array(this.n * 3);
  this.life = new Float32Array(this.n);
  this.next = 0;
  for (let i = 0; i < this.n; i++) this.pos[i * 3 + 1] = -500;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
  // Soft round dot texture, so particles read as sparks rather than squares.
  const dot = document.createElement('canvas');
  dot.width = dot.height = 32;
  const dx = dot.getContext('2d');
  const grd = dx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.5, 'rgba(255,255,255,0.8)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  dx.fillStyle = grd; dx.fillRect(0, 0, 32, 32);
  const mat = new THREE.PointsMaterial({ size: 0.16, map: new THREE.CanvasTexture(dot), vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, sizeAttenuation: true });
  this.points = new THREE.Points(geo, mat);
  this.points.frustumCulled = false;
  scene.add(this.points);
  this.tmp = new THREE.Color();
};

DUN.Fx.prototype.burst = function (x, y, z, color, count, speed) {
  this.tmp.set(color || '#ffffff');
  for (let k = 0; k < (count || 14); k++) {
    const i = this.next; this.next = (this.next + 1) % this.n;
    const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.3) * Math.PI * 0.5, s = (speed || 3) * (0.4 + Math.random() * 0.8);
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = Math.cos(a) * Math.cos(e) * s;
    this.vel[i * 3 + 1] = Math.sin(e) * s + 1;
    this.vel[i * 3 + 2] = Math.sin(a) * Math.cos(e) * s;
    this.col[i * 3] = this.tmp.r; this.col[i * 3 + 1] = this.tmp.g; this.col[i * 3 + 2] = this.tmp.b;
    this.life[i] = 0.5 + Math.random() * 0.4;
  }
};

DUN.Fx.prototype.update = function (dt) {
  for (let i = 0; i < this.n; i++) {
    if (this.life[i] <= 0) continue;
    this.life[i] -= dt;
    if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -500; continue; }
    this.vel[i * 3 + 1] -= 9 * dt;
    this.pos[i * 3] += this.vel[i * 3] * dt;
    this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
    this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
    if (this.pos[i * 3 + 1] < 0.05) this.pos[i * 3 + 1] = 0.05;
  }
  this.points.geometry.attributes.position.needsUpdate = true;
  this.points.geometry.attributes.color.needsUpdate = true;
};

/* ---------------- combat controller ---------------- */
DUN.Combat = function (game, group, fx) {
  this.g = game;
  this.group = group;
  this.fx = fx;
  this.proj = [];
  this.floats = [];
  this.floatBox = document.getElementById('dunFloats');
  if (!this.floatBox) {
    this.floatBox = document.createElement('div');
    this.floatBox.id = 'dunFloats';
    this.floatBox.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:8';
    document.body.appendChild(this.floatBox);
  }
};

DUN.Combat.prototype.clearFloor = function () {
  for (const p of this.proj) if (p.mesh) this.group.remove(p.mesh);
  this.proj = [];
};

// Projectile from a position in a direction. Arrows and bolts fly flat at eye height.
DUN.Combat.prototype.shoot = function (x, z, dirX, dirZ, speed, dmg, owner, kind, color) {
  const len = Math.hypot(dirX, dirZ) || 1;
  const dx = dirX / len, dz = dirZ / len;
  const geo = kind === 'arrow' ? new THREE.BoxGeometry(0.05, 0.05, 0.6) : new THREE.SphereGeometry(kind === 'fire' ? 0.2 : 0.14, 8, 6);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: color || (kind === 'fire' ? 0xff8a2a : 0xb07aff) }));
  const y = 1.2;
  mesh.position.set(x + dx * 0.9, y, z + dz * 0.9);
  mesh.rotation.y = Math.atan2(dx, dz);
  if (this.group) this.group.add(mesh);
  this.proj.push({ x: x + dx * 0.9, y: y, z: z + dz * 0.9, dx: dx, dz: dz, speed: speed, life: 2.2, dmg: dmg, owner: owner, kind: kind, mesh: mesh });
};

DUN.Combat.prototype.monsterShoots = function (m, angle, r) {
  const dmg = r.dmg[0] + Math.floor(Math.random() * (r.dmg[1] - r.dmg[0] + 1));
  const k = 1 + (this.g.depth - 1) * 0.07;
  this.shoot(m.x, m.z, Math.sin(angle), Math.cos(angle), r.speed, Math.round(dmg * k), 'monster', r.kind, r.kind === 'arrow' ? 0xffe2a0 : 0xb07aff);
  this.g.sound('bolt');
};

// Melee strike from a monster that is adjacent to the player.
DUN.Combat.prototype.monsterStrikes = function (m) {
  const p = this.g.player;
  const def = this.defenceNow();
  const chance = G3.clamp(m.def.acc - def * 0.015, 0.2, 0.92);
  if (Math.random() < chance) {
    const dmg = Math.max(1, Math.round((m.dmgRoll() - Math.round(def * 0.3)) * this.g.dmgTakenMul()));
    this.damagePlayer(dmg, m.def.name);
    this.g.sound('hurt');
    if (m.def.poison) this.g.poisonPlayer(m.def.poison.dur, m.def.poison.dps + Math.floor(this.g.depth / 4));
  } else {
    this.float(p.x, 1.6, p.z, 'miss', '#cfd6df');
  }
};

DUN.Combat.prototype.defenceNow = function () { return this.g.player.defence(); };

DUN.Combat.prototype.damagePlayer = function (dmg, source) {
  const p = this.g.player;
  if (p.dead) return;
  p.hp -= dmg;
  this.g.shake = Math.min(0.6, this.g.shake + 0.25);
  this.g.flash = 0.45;
  this.float(p.x, 1.6, p.z, '-' + dmg, '#ff5c5c');
  this.g.log(source + ' hits you for ' + dmg + '.', '#ff8a8a');
  if (p.hp <= 0) { p.hp = 0; this.g.die(source); }
};

// Melee swing: hits every awake monster inside the weapon reach and a forward cone.
DUN.Combat.prototype.swing = function () {
  const p = this.g.player;
  if (p.atkCd > 0) return;
  p.atkCd = p.attackCooldown();
  const f = p.fwd();
  const reach = p.reach() + 0.25;
  let hits = 0;
  for (const m of this.g.monsters) {
    if (!m.alive) continue;
    const dx = m.x - p.x, dz = m.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d > reach) continue;
    if (d > 0.01 && (dx * f.x + dz * f.z) / d < 0.45) continue;
    hits++;
    if (Math.random() > p.hitChance()) { this.float(m.x, 1.2, m.z, 'miss', '#cfd6df'); continue; }
    this.damageMonster(m, p.attackRoll() + (this.g.hasBuff('might') ? 4 : 0), false);
  }
  this.g.sound(hits ? 'hit' : 'swing');
  this.g.swingT = 0.18;
};

DUN.Combat.prototype.damageMonster = function (m, dmg, magic) {
  if (!m.alive) return;
  m.hp -= dmg;
  m.flash = 1;
  m.wake();
  this.float(m.x, 1.3, m.z, String(dmg), magic ? '#c69bff' : '#ffffff');
  this.fx.burst(m.x, 1.2, m.z, magic ? '#c69bff' : m.def.col, 8, 2.5);
  if (m.hp <= 0) this.killMonster(m);
};

DUN.Combat.prototype.killMonster = function (m) {
  const g = this.g;
  m.alive = false;
  g.player.kills++;
  g.log('You slay the ' + m.def.name + '.', '#ffd23a');
  this.fx.burst(m.x, 1.0, m.z, m.def.col, 22, 4);
  g.sound(m.def.boss ? 'boss' : 'kill');
  g.player.gainXp(m.xp, g);
  if (m.def.boss) g.log('The demon falls. The way down opens.', '#ffb13b');
  // Gold and loot drops.
  if (Math.random() < 0.55) g.dropGold(m.x, m.z);
  if (Math.random() < (m.def.boss ? 1 : 0.3)) g.dropItem(m.x, m.z, m.def.boss ? 'rare' : null);
};

// Projectiles: move, hit walls, monsters or the player, then expire.
DUN.Combat.prototype.update = function (dt) {
  const g = this.g, map = g.map, p = g.player;
  for (let i = this.proj.length - 1; i >= 0; i--) {
    const pr = this.proj[i];
    pr.life -= dt;
    const step = pr.speed * dt;
    pr.x += pr.dx * step; pr.z += pr.dz * step;
    pr.mesh.position.set(pr.x, pr.y, pr.z);
    let gone = pr.life <= 0;
    if (!gone && map.solidAt(pr.x, pr.z)) gone = true;
    if (!gone && pr.owner === 'player') {
      for (const m of g.monsters) {
        if (!m.alive) continue;
        if (Math.hypot(m.x - pr.x, m.z - pr.z) < 0.7) {
          if (pr.kind !== 'fire') this.damageMonster(m, pr.dmg, false);
          gone = true; break;
        }
      }
    } else if (!gone && pr.owner === 'monster' && !p.dead) {
      if (Math.hypot(p.x - pr.x, p.z - pr.z) < 0.5) {
        const def = this.defenceNow();
        const dmg = Math.max(1, Math.round((pr.dmg - Math.round(def * 0.3)) * this.g.dmgTakenMul()));
        this.damagePlayer(dmg, pr.kind === 'arrow' ? 'An arrow' : 'A dark bolt');
        gone = true;
      }
    }
    if (gone) {
      // Fireballs burst wherever they stop: on a monster, a wall or the end of their life.
      if (pr.kind === 'fire') this.explode(pr.x, pr.z, 2.6, pr.dmg);
      this.fx.burst(pr.x, pr.y, pr.z, pr.kind === 'fire' ? '#ff9a3a' : '#b07aff', 6, 1.5);
      if (pr.mesh) this.group.remove(pr.mesh);
      this.proj.splice(i, 1);
    }
  }
};

// Area damage with falloff from the centre.
DUN.Combat.prototype.explode = function (x, z, radius, dmg) {
  this.fx.burst(x, 1.0, z, '#ff8a2a', 40, 5);
  this.g.sound('boom');
  for (const m of this.g.monsters) {
    if (!m.alive) continue;
    const d = Math.hypot(m.x - x, m.z - z);
    if (d > radius) continue;
    const f = 1 - (d / radius) * 0.5;
    this.damageMonster(m, Math.max(1, Math.round(dmg * f)), true);
  }
};

// Floating numbers above a world point. They drift up and fade.
DUN.Combat.prototype.float = function (x, y, z, text, color) {
  const el = document.createElement('div');
  el.className = 'dun-float';
  el.textContent = text;
  el.style.color = color;
  this.floatBox.appendChild(el);
  this.floats.push({ el: el, x: x, y: y, z: z, t: 0.9 });
  if (this.floats.length > 40) { const old = this.floats.shift(); old.el.remove(); }
};

DUN.Combat.prototype.updateFloats = function (dt, cam, W, H) {
  const v = new THREE.Vector3();
  for (let i = this.floats.length - 1; i >= 0; i--) {
    const f = this.floats[i];
    f.t -= dt;
    f.y += dt * 0.9;
    if (f.t <= 0) { f.el.remove(); this.floats.splice(i, 1); continue; }
    v.set(f.x, f.y, f.z).project(cam);
    if (v.z > 1) { f.el.style.display = 'none'; continue; }
    f.el.style.display = 'block';
    f.el.style.left = ((v.x * 0.5 + 0.5) * W) + 'px';
    f.el.style.top = ((-v.y * 0.5 + 0.5) * H) + 'px';
    f.el.style.opacity = String(Math.min(1, f.t * 2));
  }
};

// Spells. Fireball flies forward and bursts; heal restores; blink moves a few cells.
DUN.Combat.prototype.fireball = function () {
  const p = this.g.player;
  const f = p.fwd();
  const dmg = 8 + Math.round(p.int * 1.5);
  this.shoot(p.x, p.z, f.x, f.z, 14, dmg, 'player', 'fire', 0xff8a2a);
  this.g.sound('spell');
};

DUN.Combat.prototype.blink = function () {
  const p = this.g.player, map = this.g.map;
  const f = p.fwd();
  for (let d = 4; d >= 1; d--) {
    const nx = p.x + f.x * d * map.S * 0.5, nz = p.z + f.z * d * map.S * 0.5;
    if (map.free(nx, nz, 0.3)) {
      this.fx.burst(p.x, 1.2, p.z, '#7fd6ff', 16, 3);
      p.x = nx; p.z = nz;
      this.fx.burst(p.x, 1.2, p.z, '#7fd6ff', 16, 3);
      this.g.sound('spell');
      return true;
    }
  }
  return false;
};
