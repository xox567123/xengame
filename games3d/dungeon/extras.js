/* ==========================================================================
   DUNGEON DESCENT 3D — extras.js
   Floor features and timed effects. Fountains either heal, bless, curse or
   do nothing. Chests hold a few items and gold. Blessings (Might, Haste,
   Ward) and curses (Doom) run on timers and show in the HUD. Features are
   placed in rooms like the monsters and loot.
   ========================================================================== */

// Timed effects that the player can gain or suffer.
DUN.BUFFS = {
  might: { name: 'Might', col: '#ffb13b', dur: 60, good: true },
  haste: { name: 'Haste', col: '#7fd6ff', dur: 45, good: true },
  ward: { name: 'Ward', col: '#9bffb0', dur: 60, good: true },
  doom: { name: 'Doom', col: '#ff5c5c', dur: 40, good: false }
};

// Places fountains and chests in rooms. Fountains come about every other floor; chests about one per floor.
DUN.makeFeatures = function (map, depth, rng) {
  const out = [];
  const rooms = map.rooms.slice(1);
  if (!rooms.length) return out;
  const place = (type) => {
    for (let t = 0; t < 20; t++) {
      const r = rooms[Math.floor(rng() * rooms.length)];
      const c = map.randomFloorIn(r);
      if (map.at(c.x, c.y) !== DUN.T.FLOOR) continue;
      if (out.some(f => f.cx === c.x && f.cy === c.y)) continue;
      const w = map.centre(c.x, c.y);
      out.push({ type: type, cx: c.x, cy: c.y, x: w.x, z: w.z, used: false, mesh: null });
      return;
    }
  };
  if (depth % 2 === 0 || rng() < 0.4) place('fountain');
  place('chest');
  if (rng() < 0.4) place('chest');
  return out;
};

DUN.View.prototype.addFeature = function (f) {
  const g = new THREE.Group();
  if (f.type === 'fountain') {
    const stone = new THREE.MeshStandardMaterial({ color: 0x77736c, roughness: 0.9 });
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.45, 14), stone);
    basin.position.y = 0.22;
    g.add(basin);
    const water = new THREE.MeshStandardMaterial({ color: 0x3aa8ff, emissive: 0x1a5f9a, emissiveIntensity: 0.8, roughness: 0.2, transparent: true, opacity: 0.85 });
    f.waterMat = water;
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.05, 14), water);
    pool.position.y = 0.44;
    g.add(pool);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.1, 8), stone);
    spire.position.y = 0.95;
    g.add(spire);
  } else {
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a4a24, roughness: 0.8 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.75), wood);
    box.position.y = 0.35;
    g.add(box);
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.12, 0.8), new THREE.MeshStandardMaterial({ color: 0xc8a13a, metalness: 0.7, roughness: 0.4 }));
    band.position.y = 0.42;
    g.add(band);
    f.lidMat = wood;
  }
  g.position.set(f.x, 0, f.z);
  g.rotation.y = Math.random() * Math.PI;
  g.visible = false;
  this.group.add(g);
  f.mesh = g;
};

// Shows features only once their cell is seen. Used fountains dim.
DUN.View.prototype.updateFeatures = function (features, map, time) {
  for (const f of features) {
    if (!f.mesh) continue;
    f.mesh.visible = !!map.seen[map.idx(f.cx, f.cy)];
    if (f.waterMat) {
      const k = f.used ? 0.05 : 0.8 + Math.sin(time * 3 + f.x) * 0.2;
      f.waterMat.emissiveIntensity = k;
      f.waterMat.color.setRGB(f.used ? 0.3 : 0.23, f.used ? 0.35 : 0.66, f.used ? 0.4 : 1);
    }
    if (f.type === 'chest' && f.used && f.lidMat) f.lidMat.color.setRGB(0.25, 0.16, 0.08);
  }
};

// The fountain outcome: heal, bless, curse, or nothing.
DUN.fountainOutcome = function (rng) {
  const r = rng();
  if (r < 0.4) return { kind: 'heal' };
  if (r < 0.7) return { kind: 'buff', buff: ['might', 'haste', 'ward'][Math.floor(rng() * 3)] };
  if (r < 0.85) return { kind: 'curse' };
  return { kind: 'nothing' };
};

// Game-side handling for the features and effects. Installed onto DUN.Game.
DUN.Game.prototype.applyBuff = function (key) {
  const b = DUN.BUFFS[key];
  if (!b) return;
  const p = this.player;
  p.buffs = p.buffs || {};
  p.buffs[key] = b.dur;
  this.log(b.name + ' for ' + b.dur + ' seconds.', b.col);
};

DUN.Game.prototype.buffTick = function (dt) {
  const p = this.player;
  if (!p || !p.buffs) return;
  for (const k of Object.keys(p.buffs)) {
    p.buffs[k] -= dt;
    if (p.buffs[k] <= 0) { delete p.buffs[k]; this.log(DUN.BUFFS[k].name + ' fades.', '#9aa6b8'); }
  }
};

DUN.Game.prototype.hasBuff = function (key) {
  return !!(this.player && this.player.buffs && this.player.buffs[key]);
};

// Multiplier on damage the player takes: Doom raises it, Ward lowers it.
DUN.Game.prototype.dmgTakenMul = function () {
  let m = 1;
  if (this.hasBuff('doom')) m *= 1.35;
  if (this.hasBuff('ward')) m *= 0.7;
  return m;
};

// Interact with the nearest feature inside reach.
DUN.Game.prototype.interact = function () {
  const p = this.player;
  let best = null, bd = 1.5;
  for (const f of this.features || []) {
    const d = Math.hypot(f.x - p.x, f.z - p.z);
    if (d < bd) { bd = d; best = f; }
  }
  if (!best) { this.log('Nothing to use here.', '#9aa6b8'); return; }
  if (best.used) { this.log(best.type === 'chest' ? 'The chest is empty.' : 'The fountain has gone dry.', '#9aa6b8'); return; }
  best.used = true;
  if (best.type === 'chest') {
    const rng = this.map.rng;
    const n = 2 + Math.floor(rng() * 2);
    this.log('You open the chest.', '#ffd23a');
    for (let i = 0; i < n; i++) {
      const it = DUN.makeItem(Math.random, this.depth + 1);
      if (p.addItem(it)) this.log('Found ' + DUN.itemLabel(it) + '.');
      else this.placeFloorItem(p.x, p.z, it).ignore = true;
    }
    const gold = DUN.goldAmount(Math.random, this.depth) * 2;
    p.gold += gold;
    this.log('+' + gold + ' gold.', '#ffd23a');
    this.fx.burst(best.x, 1.0, best.z, '#ffd23a', 20, 3);
    this.sound('pickup');
    return;
  }
  const out = DUN.fountainOutcome(Math.random);
  this.fx.burst(best.x, 1.2, best.z, out.kind === 'curse' ? '#ff5c5c' : '#6bd0ff', 24, 2.5);
  if (out.kind === 'heal') {
    const h = p.heal(p.maxHp);
    this.log('The waters restore you (+' + h + ' health).', '#7dff8a');
  } else if (out.kind === 'buff') {
    this.applyBuff(out.buff);
  } else if (out.kind === 'curse') {
    this.applyBuff('doom');
  } else {
    this.log('The waters are still.', '#9aa6b8');
  }
  this.sound('spell');
};

// Mid-run hint lines, shown once per run on early floors.
DUN.hintFor = function (depth, kills) {
  if (depth === 1 && kills === 0) return 'Space strikes. Q and E turn. Watch the fog: unexplored rooms stay dark.';
  if (depth === 2) return 'Fountains and chests are marked on the floor. Press G to use one.';
  if (depth === 3) return 'Press F for a fireball, or R to heal. Keep mana for emergencies.';
  if (depth === 5) return 'A demon guards the stairs on floor 5. Bring potions.';
  return '';
};
