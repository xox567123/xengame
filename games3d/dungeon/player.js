/* ==========================================================================
   DUNGEON DESCENT 3D — player.js
   The adventurer: position and turning, base stats, levelling, inventory
   and equipment, and the derived numbers for attacks and defence.
   ========================================================================== */

DUN.Player = function () {
  this.x = 0; this.z = 0;
  this.yaw = 0;            // current view angle
  this.yawT = 0;           // target angle for turns
  this.lvl = 1;
  this.xp = 0;
  this.str = 5; this.dex = 5; this.int = 5;
  this.hp = 0; this.maxHp = 0;
  this.mp = 0; this.maxMp = 0;
  this.gold = 0;
  this.inv = [];
  this.eq = { weapon: null, armor: null, ring: null };
  this.atkCd = 0;
  this.castCd = 0;
  this.spellCd = { fire: 0, heal: 0, blink: 0 };
  this.dead = false;
  this.kills = 0;
  this.bob = 0;
  this.recalc(true);
  // A starter dagger and a robe, so the first floor is playable.
  this.eq.weapon = { cat: 'weapon', name: 'Dagger', base: 'Dagger', rar: DUN.RARITY[0], dmg: [3, 6], reach: 1.7, speed: 0.8, bonus: 0, col: '#d8d8d8', tint: '#cfd6df', value: 20 };
  this.eq.armor = { cat: 'armor', name: 'Robes', base: 'Robes', rar: DUN.RARITY[0], def: 1, col: '#d8d8d8', tint: '#7a5ab0', value: 9 };
  this.recalc(true);
};

// Derived maximums and stats. keepRatio keeps the current hp and mp proportion.
DUN.Player.prototype.recalc = function (fill) {
  const oldHp = this.hp, oldMp = this.maxMp ? this.mp / this.maxMp : 1;
  const ring = this.eq.ring;
  const hpBonus = ring && ring.eff === 'hp' ? ring.val : 0;
  const mpBonus = ring && ring.eff === 'mp' ? ring.val : 0;
  const dexBonus = ring && ring.eff === 'dex' ? ring.val : 0;
  this.maxHp = 30 + this.lvl * 8 + this.str * 2 + hpBonus;
  this.maxMp = 15 + this.lvl * 3 + this.int * 2 + mpBonus;
  this.dexTotal = this.dex + dexBonus;
  if (fill) { this.hp = this.maxHp; this.mp = this.maxMp; }
  else { this.hp = Math.min(this.maxHp, oldHp); this.mp = Math.min(this.maxMp, oldMp * this.maxMp); }
};

// Attack roll: the weapon's damage range plus strength and the weapon bonus.
DUN.Player.prototype.attackRoll = function (rng) {
  const w = this.eq.weapon;
  const lo = (w ? w.dmg[0] : 2) + this.str * 0.4;
  const hi = (w ? w.dmg[1] : 4) + this.str * 0.6 + (w ? w.bonus : 0);
  return Math.round(lo + Math.random() * (hi - lo));
};
DUN.Player.prototype.reach = function () { return this.eq.weapon ? this.eq.weapon.reach : 1.5; };
DUN.Player.prototype.attackCooldown = function () { return 0.45 * (this.eq.weapon ? this.eq.weapon.speed : 1); };
DUN.Player.prototype.defence = function () { return (this.eq.armor ? this.eq.armor.def : 0) + this.dexTotal * 0.25; };
DUN.Player.prototype.hitChance = function () { return G3.clamp(0.7 + this.dexTotal * 0.012, 0.5, 0.97); };

// Forward and right vectors in world space. The camera looks down -Z at yaw 0.
DUN.Player.prototype.fwd = function () { return { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) }; };
DUN.Player.prototype.right = function () { return { x: Math.cos(this.yaw), z: -Math.sin(this.yaw) }; };

DUN.Player.prototype.gainXp = function (n, game) {
  this.xp += n;
  let need = this.xpNeed();
  while (this.xp >= need) {
    this.xp -= need;
    this.lvl++;
    const grow = ['str', 'dex', 'int'][this.lvl % 3];
    this[grow]++;
    this.recalc(false);
    this.hp = this.maxHp; this.mp = this.maxMp;
    if (game) game.log('Level ' + this.lvl + '! Health and mana restored.', '#ffd23a');
    if (game) game.sound('level');
    need = this.xpNeed();
  }
};
DUN.Player.prototype.xpNeed = function () { return Math.round(24 * Math.pow(this.lvl, 1.45)); };

DUN.Player.prototype.addItem = function (it) {
  if (it.cat === 'potion' && it.eff === 'str') { this.str++; this.recalc(false); return true; }
  if (this.inv.length >= 18) return false;
  this.inv.push(it);
  return true;
};

// Equips a weapon, armour or ring, putting the old one in the pack.
DUN.Player.prototype.equip = function (it, game) {
  const slot = it.cat;
  const old = this.eq[slot];
  this.eq[slot] = it;
  this.inv.splice(this.inv.indexOf(it), 1);
  if (old) this.inv.push(old);
  this.recalc(false);
  if (game) game.log('Equipped ' + it.name + '.', it.col);
};

DUN.Player.prototype.unequip = function (slot) {
  const it = this.eq[slot];
  if (!it || this.inv.length >= 18) return false;
  this.eq[slot] = null;
  this.inv.push(it);
  this.recalc(false);
  return true;
};

DUN.Player.prototype.heal = function (n) {
  const before = this.hp;
  this.hp = Math.min(this.maxHp, this.hp + n);
  return this.hp - before;
};
