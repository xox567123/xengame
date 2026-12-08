/* ==========================================================================
   DUNGEON DESCENT 3D — game.js
   The run controller. Owns the player, the current floor, the monsters and
   loot, and the state machine (title, play, menu, pause, dead). Each frame
   it reads input, moves the player, spells, pickups, traps and stairs, then
   updates the monsters and the projectiles. The score is depth-based and is
   sent to the arcade when the run ends.
   ========================================================================== */

DUN.BEST_KEY = 'g3_dun_best';

DUN.Game = function (app) {
  this.app = app;
  this.scene = app.scene;
  this.camera = app.camera;
  this.state = 'title';
  this.fx = new DUN.Fx(this.scene);
  this.combat = new DUN.Combat(this, null, this.fx);
  this.ui = new DUN.UI(this);
  this.view = new DUN.View(this, this.scene, this.camera);
  this.player = null;
  this.map = null;
  this.group = null;
  this.monsters = [];
  this.floorItems = [];
  this.depth = 0;
  this.seed = 1;
  this.time = 0;
  this.shake = 0;
  this.flash = 0;
  this.swingT = 0;
  this.moving = false;
  this.lastCell = '';
  this.prevLmb = false;
  this.stairsMesh = null;
  this.features = [];
  this.floorStats = null;
  this.ui.showTitle(this.getBest());
  this.setState('title');
  window.addEventListener('keydown', e => this.onKey(e));
  window.addEventListener('resize', () => {});
};

DUN.Game.boot = function () {
  const app = G3.app.init({ sky: 0x050608, fogNear: 5, fogFar: 24, fov: 72, far: 90, exposure: 1.0 });
  app.scene.fog = new THREE.Fog(0x08090c, 5, 22);
  app.scene.background = new THREE.Color(0x050608);
  const g = new DUN.Game(app);
  DUN.game = g;
  G3.quitScore = () => ((g.state === 'play' || g.state === 'pause' || g.state === 'menu') ? g.score() : 0);
  app.start(dt => g.update(dt), dt => g.render(dt));
  return g;
};

DUN.Game.prototype.setState = function (s) {
  this.state = s;
  this.app.state = s === 'play' ? 'play' : 'stop';
};

DUN.Game.prototype.getBest = function () {
  try { return +localStorage.getItem(DUN.BEST_KEY) || 0; } catch (e) { return 0; }
};
DUN.Game.prototype.saveBest = function (depth) {
  const best = this.getBest();
  if (depth > best) { try { localStorage.setItem(DUN.BEST_KEY, String(depth)); } catch (e) {} return depth; }
  return best;
};

DUN.Game.prototype.score = function () {
  const p = this.player;
  return this.depth * 100 + p.lvl * 40 + p.kills * 5 + p.gold;
};

DUN.Game.prototype.log = function (text, col) { this.ui.addLog(text, col); };

DUN.Game.prototype.sound = function (name) {
  const A = G3.audio;
  switch (name) {
    case 'swing': A.noise(0.1, 2400, 1, 0.1, 'highpass'); break;
    case 'hit': A.tone(170, 0.12, 0.2, 'square', 90); A.noise(0.08, 800, 1, 0.14); break;
    case 'kill': A.tone(300, 0.25, 0.2, 'triangle', 80); break;
    case 'hurt': A.tone(140, 0.22, 0.25, 'sawtooth', 70); break;
    case 'spell': A.tone(520, 0.3, 0.15, 'sine', 1040); break;
    case 'boom': A.noise(0.5, 200, 0.7, 0.35, 'lowpass'); break;
    case 'bolt': A.tone(900, 0.15, 0.1, 'sine', 400); break;
    case 'pickup': A.tone(880, 0.1, 0.12, 'sine', 1320); break;
    case 'level':
      A.tone(523, 0.15, 0.18, 'square', null, 0);
      A.tone(659, 0.15, 0.18, 'square', null, 0.12);
      A.tone(784, 0.25, 0.18, 'square', null, 0.24);
      break;
    case 'boss': A.tone(90, 0.9, 0.3, 'sawtooth', 45); break;
    case 'death': A.tone(200, 1.2, 0.3, 'sawtooth', 40); break;
    case 'stairs': A.tone(330, 0.2, 0.15, 'triangle', 660); break;
    case 'trap': A.noise(0.15, 1200, 1, 0.2); break;
  }
};

/* ---------------- runs and floors ---------------- */
DUN.Game.prototype.newRun = function () {
  this.seed = (Math.random() * 1e9) | 0;
  this.player = new DUN.Player();
  this.time = 0; this.shake = 0; this.flash = 0;
  this.ui.showPlay();
  this.combat.clearFloor();
  this.startFloor(1);
  this.log('You step into the dungeon. Descend as far as you can.', '#7dff8a');
  this.setState('play');
};

DUN.Game.prototype.disposeGroup = function (group) {
  if (!group) return;
  group.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
      else o.material.dispose();
    }
  });
  this.scene.remove(group);
};

DUN.Game.prototype.startFloor = function (d) {
  this.depth = d;
  this.disposeGroup(this.group);
  this.group = new THREE.Group();
  this.scene.add(this.group);
  this.combat.group = this.group;
  this.combat.clearFloor();
  this.map = new DUN.Map(d, this.seed + d * 7919);
  this.map.build(this.group);
  this.stairsMesh = this.map.stairMesh;
  const rng = this.map.rng;
  this.monsters = DUN.populate(this.map, d, rng);
  // Loot: a few items and several gold piles, each in a random room.
  this.floorItems = [];
  const rooms = this.map.rooms;
  const itemCount = 3 + Math.floor(d / 3);
  for (let i = 0; i < itemCount + 4; i++) {
    const room = rooms[1 + Math.floor(rng() * Math.max(1, rooms.length - 1))];
    const c = this.map.randomFloorIn(room);
    if (this.map.at(c.x, c.y) !== DUN.T.FLOOR) continue;
    const w = this.map.centre(c.x, c.y);
    const it = i < itemCount ? DUN.makeItem(rng, d) : { cat: 'gold', amount: DUN.goldAmount(rng, d) };
    this.floorItems.push({ x: w.x, z: w.z, it: it, taken: false, mesh: null, ignore: false });
  }
  this.view.buildFloor(this.group, this.monsters, this.floorItems);
  this.features = DUN.makeFeatures(this.map, d, rng);
  for (const f of this.features) this.view.addFeature(f);
  const st = this.map.start;
  const p = this.player;
  p.x = st.x; p.z = st.z;
  this.lastCell = '';
  this.map.reveal(this.map.cellOf(p.x, p.z)[0], this.map.cellOf(p.x, p.z)[1], 8);
  this.map.fogDirty = true;
  this.map.refreshFog();
  if (d > 1) {
    p.heal(Math.round(p.maxHp * 0.25));
    p.mp = Math.min(p.maxMp, p.mp + Math.round(p.maxMp * 0.25));
  }
  this.saveBest(d);
  this.floorStats = { kills: p.kills, gold: p.gold, time: this.time };
  const hint = DUN.hintFor(d, p.kills);
  if (hint) this.log(hint, '#9bffb0');
  this.log('Floor ' + d + (d % 5 === 0 ? ' — a demon guards the stairs.' : '.'), '#ffb13b');
};

DUN.Game.prototype.nextFloor = function () {
  this.sound('stairs');
  this.startFloor(this.depth + 1);
  this.setState('play');
};

// Between floors: a summary of the floor just cleared, then the way down.
DUN.Game.prototype.showSummary = function () {
  const p = this.player, s = this.floorStats || { kills: 0, gold: 0, time: this.time };
  this.setState('menu');
  this.sound('stairs');
  this.ui.showSummary({
    floor: this.depth,
    kills: p.kills - s.kills,
    gold: p.gold - s.gold,
    time: Math.round(this.time - s.time),
    hp: Math.ceil(p.hp) + '/' + p.maxHp,
    next: this.depth + 1
  });
};

DUN.Game.prototype.poisonPlayer = function (dur, dps) {
  const p = this.player;
  if (p.dead) return;
  p.poison = { t: Math.max(dur, p.poison ? p.poison.t : 0), dps: Math.max(dps, p.poison ? p.poison.dps : 0) };
  this.log('You are poisoned!', '#9bff6b');
};

// Poison ticks away health until it wears off. Healing potions cure it.
DUN.Game.prototype.poisonTick = function (dt) {
  const p = this.player;
  if (!p.poison) return;
  p.poison.t -= dt;
  p.hp -= p.poison.dps * dt;
  if (p.poison.t <= 0) { p.poison = null; this.log('The poison wears off.', '#9aa6b8'); }
  if (p.hp <= 0) { p.hp = 0; this.die('poison'); }
};

// Ends the run. The score is sent to the arcade and the dead screen shows it.
DUN.Game.prototype.endRun = function (reason) {
  if (this.state === 'dead' || this.state === 'title') return;
  const score = this.score();
  const best = this.saveBest(this.depth);
  this.setState('dead');
  this.ui.showDead(reason, score, best);
  G3.score(score);
};

DUN.Game.prototype.die = function (source) {
  if (this.player.dead) return;
  this.player.dead = true;
  this.sound('death');
  this.endRun('Slain by ' + source + ' on floor ' + this.depth + '.');
};

/* ---------------- menus ---------------- */
DUN.Game.prototype.openInventory = function () {
  if (this.state !== 'play' && this.state !== 'pause') return;
  this.setState('menu');
  G3.ui.show(this.ui.pause, false);
  G3.ui.show(this.ui.inv, true);
  this.ui.renderInventory();
};
DUN.Game.prototype.closeInventory = function () {
  G3.ui.show(this.ui.inv, false);
  this.setState('play');
};
DUN.Game.prototype.pauseGame = function () {
  this.setState('pause');
  this.ui.showPause('Floor ' + this.depth + ' · Level ' + this.player.lvl + ' · Score ' + this.score());
};
DUN.Game.prototype.resume = function () {
  G3.ui.show(this.ui.pause, false);
  this.setState('play');
};

DUN.Game.prototype.onKey = function (e) {
  const k = e.key.toLowerCase();
  if (this.state === 'menu' && (k === 'i' || k === 'escape')) this.closeInventory();
  else if (this.state === 'pause' && k === 'escape') this.resume();
  else if (this.state === 'menu' && k === 'escape') this.closeInventory();
};

/* ---------------- items ---------------- */
DUN.Game.prototype.countPotions = function (eff) {
  return this.player ? this.player.inv.filter(i => i.cat === 'potion' && i.eff === eff).length : 0;
};

DUN.Game.prototype.placeFloorItem = function (x, z, it) {
  const f = { x: x, z: z, it: it, taken: false, mesh: null, ignore: false };
  this.floorItems.push(f);
  this.view.addItem(f);
  return f;
};
DUN.Game.prototype.dropGold = function (x, z) {
  this.placeFloorItem(x + (Math.random() - 0.5) * 0.6, z + (Math.random() - 0.5) * 0.6, { cat: 'gold', amount: DUN.goldAmount(Math.random, this.depth) });
};
DUN.Game.prototype.dropItem = function (x, z, boost) {
  this.placeFloorItem(x + (Math.random() - 0.5) * 0.6, z + (Math.random() - 0.5) * 0.6, DUN.makeItem(Math.random, this.depth + (boost ? 3 : 0)));
};

DUN.Game.prototype.dropFromPack = function (i) {
  const p = this.player;
  const it = p.inv.splice(i, 1)[0];
  if (!it) return;
  const f = this.placeFloorItem(p.x, p.z, it);
  f.ignore = true;
  this.log('Dropped ' + DUN.itemLabel(it) + '.');
  this.ui.renderInventory();
};

DUN.Game.prototype.equipItem = function (i) {
  const it = this.player.inv[i];
  if (!it) return;
  this.player.equip(it, this);
  this.ui.renderInventory();
};

DUN.Game.prototype.unequipSlot = function (slot) {
  if (!this.player.unequip(slot)) { this.log('Your pack is full.', '#ff8a8a'); return; }
  this.log('Unequipped.');
  this.ui.renderInventory();
};

DUN.Game.prototype.useItem = function (i) {
  const p = this.player;
  const it = p.inv[i];
  if (!it) return;
  if (it.cat === 'potion') {
    if (it.eff === 'heal') {
      if (p.poison) { p.poison = null; this.log('The potion cures your poison.', '#9bff6b'); }
      const h = p.heal(it.val);
      this.log('You drink a ' + it.name.replace('Potion of ', '') + ' potion (+' + h + ' health).', '#ff8a8a');
    } else if (it.eff === 'mana') {
      const before = p.mp;
      p.mp = Math.min(p.maxMp, p.mp + it.val);
      this.log('You drink a mana potion (+' + Math.round(p.mp - before) + ' mana).', '#6bb6ff');
    } else if (it.eff === 'str') {
      p.str++; p.recalc(false);
      this.log('Your muscles swell. Strength +1.', '#ffb13b');
    }
    this.sound('pickup');
  } else if (it.cat === 'scroll') {
    if (it.eff === 'map') {
      const m = this.map;
      for (let k = 0; k < m.seen.length; k++) m.seen[k] = 1;
      m.fogDirty = true;
      this.log('The floor is revealed around you.', '#f2e6b3');
    } else if (it.eff === 'teleport') {
      const m = this.map;
      let placed = false;
      for (let t = 0; t < 400 && !placed; t++) {
        const x = Math.floor(Math.random() * m.w), y = Math.floor(Math.random() * m.h);
        if (m.at(x, y) !== DUN.T.FLOOR) continue;
        const c = m.centre(x, y);
        if (Math.hypot(c.x - p.x, c.z - p.z) < 12) continue;
        p.x = c.x; p.z = c.z; placed = true;
      }
      this.log('You blink across the floor.', '#c69bff');
    }
    this.sound('spell');
  }
  p.inv.splice(i, 1);
  if (this.state === 'menu') this.ui.renderInventory();
};

DUN.Game.prototype.usePotionKey = function (eff) {
  const i = this.player.inv.findIndex(it => it.cat === 'potion' && it.eff === eff);
  if (i < 0) { this.log(eff === 'heal' ? 'No health potions.' : 'No mana potions.', '#9aa6b8'); return; }
  this.useItem(i);
};

// Walk over loot to pick it up. Dropped items wait until you step away.
DUN.Game.prototype.checkPickups = function () {
  const p = this.player;
  for (const f of this.floorItems) {
    if (f.taken) continue;
    const d = Math.hypot(f.x - p.x, f.z - p.z);
    if (f.ignore) { if (d > 1.2) f.ignore = false; continue; }
    if (d > 0.9) continue;
    if (f.it.cat === 'gold') {
      p.gold += f.it.amount;
      this.log('You collect ' + f.it.amount + ' gold.', '#ffd23a');
    } else if (p.addItem(f.it)) {
      this.log('You pick up ' + DUN.itemLabel(f.it) + '.');
      if (f.it.cat === 'potion' && f.it.eff === 'str') this.log('Strength +1.', '#ffb13b');
    } else {
      this.log('Your pack is full.', '#ff8a8a');
      continue;
    }
    f.taken = true;
    this.view.removeItem(f);
    this.sound('pickup');
  }
};

/* ---------------- per-frame update ---------------- */
DUN.Game.prototype.update = function (dt) {
  const I = G3.input, p = this.player, map = this.map;
  if (!p || !map) return;
  this.time += dt;
  this.shake = Math.max(0, this.shake - dt * 1.6);
  this.flash = Math.max(0, this.flash - dt * 2.2);
  this.swingT = Math.max(0, this.swingT - dt);
  p.atkCd = Math.max(0, p.atkCd - dt);
  for (const k of ['fire', 'heal', 'blink']) p.spellCd[k] = Math.max(0, p.spellCd[k] - dt);

  if (I.wasPressed('escape')) { this.pauseGame(); return; }
  if (I.wasPressed('i')) { this.openInventory(); return; }
  if (I.wasPressed('m')) this.ui.mapBig = !this.ui.mapBig;

  // Turning: Q and E (or the arrow keys) turn in 90 degree steps. Right-drag looks freely.
  if (I.wasPressed('q') || I.wasPressed('arrowleft')) p.yawT += Math.PI / 2;
  if (I.wasPressed('e') || I.wasPressed('arrowright')) p.yawT -= Math.PI / 2;
  if (I.rmb && I.dragDX) p.yawT -= I.dragDX * 0.006;
  p.yaw += G3.angDiff(p.yaw, p.yawT) * Math.min(1, dt * 12);

  // Walking and strafing, relative to the view.
  const fwdIn = (I.isDown('w') || I.isDown('arrowup') ? 1 : 0) - (I.isDown('s') || I.isDown('arrowdown') ? 1 : 0);
  const strafeIn = (I.isDown('d') ? 1 : 0) - (I.isDown('a') ? 1 : 0);
  const fw = p.fwd(), rt = p.right();
  let mx = fw.x * fwdIn + rt.x * strafeIn, mz = fw.z * fwdIn + rt.z * strafeIn;
  const L = Math.hypot(mx, mz);
  this.moving = L > 0;
  if (L > 0) {
    const sp = 3.6 * (this.hasBuff('haste') ? 1.5 : 1) * dt / L;
    const r = map.move(p.x, p.z, mx * sp, mz * sp, 0.3);
    p.x = r.x; p.z = r.z;
  }

  // Strike: Space held or left mouse button.
  const lmb = I.lmb;
  if ((I.isDown(' ') || (lmb && !this.prevLmb) || (lmb && p.atkCd <= 0)) && !p.dead) {
    if (p.atkCd <= 0) this.combat.swing();
  }
  this.prevLmb = lmb;

  // Spells and potions.
  if (I.wasPressed('f')) {
    if (p.mp < 6) this.log('Not enough mana for a fireball.', '#9aa6b8');
    else if (p.spellCd.fire > 0) { /* still recharging */ }
    else { p.mp -= 6; p.spellCd.fire = 0.8; this.combat.fireball(); }
  }
  if (I.wasPressed('r')) {
    if (p.mp < 8) this.log('Not enough mana to heal.', '#9aa6b8');
    else if (p.spellCd.heal <= 0) {
      p.mp -= 8; p.spellCd.heal = 2;
      const h = p.heal(15 + p.int * 2);
      this.fx.burst(p.x, 1.2, p.z, '#7dff8a', 22, 2.5);
      this.log('You mend your wounds (+' + h + ').', '#7dff8a');
      this.sound('spell');
    }
  }
  if (I.wasPressed('t')) {
    if (p.mp < 5) this.log('Not enough mana to blink.', '#9aa6b8');
    else if (p.spellCd.blink <= 0) {
      if (this.combat.blink()) { p.mp -= 5; p.spellCd.blink = 1.2; }
      else this.log('Something blocks the blink.', '#9aa6b8');
    }
  }
  if (I.wasPressed('z')) this.usePotionKey('heal');
  if (I.wasPressed('x')) this.usePotionKey('mana');

  // Current cell: reveal the fog, trigger traps, take the stairs.
  const pc = map.cellOf(p.x, p.z);
  const cellKey = pc[0] + ',' + pc[1];
  if (cellKey !== this.lastCell) {
    this.lastCell = cellKey;
    map.reveal(pc[0], pc[1], 8);
  }
  for (const t of map.traps) {
    if (t.cool > 0) t.cool -= dt;
    if (t.cool <= 0 && t.x === pc[0] && t.y === pc[1]) {
      t.cool = 1.5;
      const dmg = 4 + Math.round(this.depth * 0.8);
      this.sound('trap');
      this.log('You trigger a spike trap.', '#ff8a8a');
      this.combat.damagePlayer(dmg, 'spikes');
      if (this.state !== 'play') return;
    }
  }
  if (pc[0] === map.stairs.x && pc[1] === map.stairs.y) {
    this.showSummary();
    return;
  }
  this.checkPickups();
  this.buffTick(dt);
  this.poisonTick(dt);
  if (p.dead) return;
  if (I.wasPressed('g')) this.interact();

  // Monsters, projectiles, particles.
  for (const m of this.monsters) {
    if (!m.alive) continue;
    m.update(dt, this);
    if (p.dead) break;
  }
  this.combat.update(dt);
  this.fx.update(dt);
  if (p.dead) this.die(this.lastSource || 'the dungeon');
};

DUN.Game.prototype.render = function (dt) {
  if (!this.map || !this.player) return;
  this.view.update(dt);
  this.combat.updateFloats(dt, this.camera, innerWidth, innerHeight);
  this.ui.frame(dt);
};
