/* ==========================================================================
   DUNGEON DESCENT 3D — monsters.js
   Monster roster, depth-scaled stats, population of each floor, and the AI:
   sleep and wake on sight, wander, hunt along a breadth-first path, keep
   distance and shoot when they have a ranged attack, and strike in melee.
   ========================================================================== */

DUN.MONSTERS = {
  rat: { name: 'Giant Rat', hp: 6, dmg: [1, 3], speed: 2.6, sight: 7, xp: 4, minD: 1, maxD: 5, col: '#8a6a4a', size: 0.9, acc: 0.7, cool: 1.0 },
  spider: { name: 'Cave Spider', hp: 9, dmg: [2, 4], speed: 2.8, sight: 8, xp: 8, minD: 2, maxD: 10, col: '#4a3a5a', size: 0.9, acc: 0.7, cool: 0.9, poison: { dur: 4, dps: 2 } },
  skel: { name: 'Skeleton', hp: 14, dmg: [2, 5], speed: 1.9, sight: 8, xp: 9, minD: 2, maxD: 9, col: '#e8e2cf', size: 1.1, acc: 0.65, cool: 1.1 },
  archer: { name: 'Goblin Archer', hp: 11, dmg: [3, 6], speed: 2.0, sight: 10, xp: 12, minD: 3, maxD: 12, col: '#7aa04a', size: 1.0, acc: 0.6, cool: 1.2, ranged: { kind: 'arrow', speed: 14, dmg: [3, 6], cool: [1.6, 2.6], range: 9 } },
  orc: { name: 'Orc Brute', hp: 26, dmg: [4, 9], speed: 1.6, sight: 7, xp: 16, minD: 4, maxD: 14, col: '#5f8a3a', size: 1.3, acc: 0.6, cool: 1.4 },
  mage: { name: 'Dark Mage', hp: 18, dmg: [5, 9], speed: 1.5, sight: 10, xp: 22, minD: 6, maxD: 16, col: '#7a4ad0', size: 1.2, acc: 0.6, cool: 1.5, ranged: { kind: 'bolt', speed: 11, dmg: [6, 10], cool: [2.2, 3.2], range: 10 } },
  wraith: { name: 'Wraith', hp: 30, dmg: [6, 11], speed: 2.4, sight: 9, xp: 30, minD: 8, maxD: 20, col: '#8fd6e8', size: 1.3, acc: 0.7, cool: 1.0 },
  demon: { name: 'Pit Demon', hp: 70, dmg: [9, 16], speed: 1.8, sight: 11, xp: 90, minD: 5, maxD: 99, col: '#c2352b', size: 1.8, acc: 0.72, cool: 1.1, boss: true, ranged: { kind: 'bolt', speed: 12, dmg: [8, 13], cool: [2.5, 3.5], range: 11 } }
};

// Sprite texture for a monster kind, drawn once on a canvas.
DUN.spriteTex = {};
DUN.monsterTexture = function (kind) {
  if (DUN.spriteTex[kind]) return DUN.spriteTex[kind];
  const def = DUN.MONSTERS[kind];
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const x = c.getContext('2d');
  const cx = 48;
  // Silhouette: a rounded body, two legs, and a head with glowing eyes.
  x.fillStyle = 'rgba(0,0,0,0.35)';
  x.beginPath(); x.ellipse(cx, 86, 26, 6, 0, 0, Math.PI * 2); x.fill();
  x.fillStyle = def.col;
  x.beginPath(); x.ellipse(cx, 56, 24, 26, 0, 0, Math.PI * 2); x.fill();
  x.beginPath(); x.arc(cx, 26, 16, 0, Math.PI * 2); x.fill();
  x.fillStyle = 'rgba(0,0,0,0.45)';
  x.fillRect(cx - 14, 74, 8, 16); x.fillRect(cx + 6, 74, 8, 16);
  x.fillStyle = kind === 'wraith' || kind === 'skel' ? '#222' : '#ff3b30';
  x.beginPath(); x.arc(cx - 6, 24, 3, 0, Math.PI * 2); x.arc(cx + 6, 24, 3, 0, Math.PI * 2); x.fill();
  if (def.ranged) {
    x.strokeStyle = '#ffe9b0'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(cx + 22, 46); x.lineTo(cx + 36, 30); x.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  DUN.spriteTex[kind] = tex;
  return tex;
};

// Monster instance. Position is world space; the sprite is created by the view.
DUN.Monster = function (kind, x, z, depth) {
  const def = DUN.MONSTERS[kind];
  const k = 1 + (depth - 1) * 0.07;
  this.kind = kind;
  this.def = def;
  this.x = x; this.z = z;
  this.home = { x: x, z: z };
  this.maxHp = Math.round(def.hp * k * (def.boss ? 1.1 : 1));
  this.hp = this.maxHp;
  this.dmgLo = Math.max(1, Math.round(def.dmg[0] * k));
  this.dmgHi = Math.max(this.dmgLo, Math.round(def.dmg[1] * k));
  this.xp = Math.round(def.xp * (1 + (depth - 1) * 0.1));
  this.state = 'sleep';
  this.alert = 0;
  this.lost = 0;
  this.alive = true;
  this.cd = Math.random() * 0.8;
  this.flash = 0;
  this.path = [];
  this.pathT = 0;
  this.wanderT = Math.random() * 2;
  this.wander = { x: x, z: z };
  this.view = null;
};

DUN.Monster.prototype.dmgRoll = function (rng) {
  return this.dmgLo + Math.floor(Math.random() * (this.dmgHi - this.dmgLo + 1));
};

// Moves toward a world point. Returns true when it is close enough.
DUN.Monster.prototype.moveTo = function (map, tx, tz, speed, dt) {
  const dx = tx - this.x, dz = tz - this.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.05) return true;
  const step = Math.min(d, speed * dt);
  const r = map.move(this.x, this.z, dx / d * step, dz / d * step, 0.3);
  this.x = r.x; this.z = r.z;
  return d < 0.35;
};

// Breadth-first route toward the player, refreshed twice a second.
DUN.Monster.prototype.routeTo = function (map, px, pz, dt) {
  this.pathT -= dt;
  if (this.pathT <= 0 || this.path.length === 0) {
    this.pathT = 0.5;
    const mc = map.cellOf(this.x, this.z), pc = map.cellOf(px, pz);
    this.path = map.path(mc[0], mc[1], pc[0], pc[1], 900) || [];
  }
  if (this.path.length) {
    const n = this.path[0];
    if (this.moveTo(map, n.x, n.z, this.def.speed, dt)) this.path.shift();
  }
};

// Per-frame AI. g: { map, player, combat, rng }.
DUN.Monster.prototype.update = function (dt, g) {
  if (!this.alive) return;
  const p = g.player, map = g.map, def = this.def;
  this.cd -= dt;
  this.flash = Math.max(0, this.flash - dt * 4);
  const dx = p.x - this.x, dz = p.z - this.z;
  const dist = Math.hypot(dx, dz);
  const mc = map.cellOf(this.x, this.z), pc = map.cellOf(p.x, p.z);
  const sees = dist < def.sight && map.los(mc[0], mc[1], pc[0], pc[1]);

  if (this.state === 'sleep') {
    if (sees) this.alert += dt;
    if (this.alert > 0.8 || (dist < 2.2 && !p.dead)) this.wake();
    return;
  }
  if (this.state === 'wander') {
    if (sees) { this.alert += dt * 2; if (this.alert > 0.5) this.wake(); }
    this.wanderT -= dt;
    if (this.wanderT <= 0) {
      this.wanderT = 2 + Math.random() * 2.5;
      this.wander = { x: this.home.x + (Math.random() - 0.5) * 8, z: this.home.z + (Math.random() - 0.5) * 8 };
    }
    this.moveTo(map, this.wander.x, this.wander.z, def.speed * 0.4, dt);
    return;
  }
  // Hunting.
  if (sees) this.lost = 0; else this.lost += dt;
  if (this.lost > 5) { this.state = 'wander'; this.alert = 0; this.path = []; return; }
  if (def.ranged && sees && dist < def.ranged.range) {
    if (dist < 2.6) {
      // Keep distance: step away from the player.
      this.moveTo(map, this.x - dx * 2, this.z - dz * 2, def.speed, dt);
    }
    if (this.cd <= 0) {
      this.cd = def.ranged.cool[0] + Math.random() * (def.ranged.cool[1] - def.ranged.cool[0]);
      const dir = Math.atan2(dx, dz);
      g.combat.monsterShoots(this, dir, def.ranged);
    }
    return;
  }
  if (dist < 1.45) {
    if (this.cd <= 0 && !p.dead) {
      this.cd = def.cool;
      g.combat.monsterStrikes(this);
    }
    return;
  }
  if (sees && dist < 4) this.moveTo(map, p.x, p.z, def.speed, dt);
  else this.routeTo(map, p.x, p.z, dt);
};

DUN.Monster.prototype.wake = function () {
  if (this.state === 'hunt') return;
  this.state = 'hunt';
  this.alert = 0;
  this.lost = 0;
  this.path = [];
  this.pathT = 0;
};

// Populates a floor with monsters. Returns the list.
DUN.populate = function (map, depth, rng) {
  const list = [];
  const eligible = Object.keys(DUN.MONSTERS).filter(k => !DUN.MONSTERS[k].boss && DUN.MONSTERS[k].minD <= depth && DUN.MONSTERS[k].maxD >= depth);
  const pool = eligible.length ? eligible : ['rat'];
  const count = Math.min(26, 5 + Math.floor(depth * 1.3));
  const rooms = map.rooms.slice(1);
  for (let i = 0; i < count && rooms.length; i++) {
    const r = rooms[Math.floor(rng() * rooms.length)];
    const c = map.randomFloorIn(r);
    if (map.at(c.x, c.y) !== DUN.T.FLOOR) continue;
    const kind = pool[Math.floor(rng() * pool.length)];
    const w = map.centre(c.x, c.y);
    const m = new DUN.Monster(kind, w.x, w.z, depth);
    m.state = rng() < 0.7 ? 'sleep' : 'wander';
    list.push(m);
  }
  if (depth % 5 === 0) {
    // The demon waits in the stairs room, on a floor cell.
    const last = map.rooms[map.rooms.length - 1];
    let c = map.randomFloorIn(last);
    for (let t = 0; t < 30 && map.at(c.x, c.y) !== DUN.T.FLOOR; t++) c = map.randomFloorIn(last);
    const w = map.centre(c.x, c.y);
    const boss = new DUN.Monster('demon', w.x, w.z, depth);
    boss.state = 'wander';
    list.push(boss);
  }
  return list;
};
