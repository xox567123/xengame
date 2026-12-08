/* ==========================================================================
   DUNGEON DESCENT 3D — items.js
   Loot: weapons, armour, rings, potions, scrolls and gold. Rarity rolls
   add bonuses and prefixes. Item tables scale with floor depth.
   ========================================================================== */

DUN.RARITY = [
  { id: 'common', name: 'Common', col: '#d8d8d8', weight: 60, bonus: 0 },
  { id: 'uncommon', name: 'Uncommon', col: '#7dff8a', weight: 25, bonus: 1 },
  { id: 'rare', name: 'Rare', col: '#5ab8ff', weight: 12, bonus: 2 },
  { id: 'legend', name: 'Legendary', col: '#ffb13b', weight: 3, bonus: 4 }
];

DUN.WEAPONS = [
  { name: 'Dagger', dmg: [3, 6], reach: 1.7, speed: 0.8, col: '#cfd6df' },
  { name: 'Short Sword', dmg: [5, 9], reach: 2.0, speed: 1.0, col: '#b8c2cc' },
  { name: 'Mace', dmg: [7, 12], reach: 1.9, speed: 1.25, col: '#9aa3ad' },
  { name: 'Axe', dmg: [8, 14], reach: 2.1, speed: 1.3, col: '#c1a06a' },
  { name: 'Spear', dmg: [6, 11], reach: 2.8, speed: 1.1, col: '#8fa0b8' },
  { name: 'Greatsword', dmg: [12, 20], reach: 2.6, speed: 1.5, col: '#e0e6ee' }
];

DUN.ARMORS = [
  { name: 'Robes', def: 1, col: '#7a5ab0' },
  { name: 'Leather', def: 3, col: '#8a5d32' },
  { name: 'Chain Mail', def: 6, col: '#9aa7b5' },
  { name: 'Plate', def: 10, col: '#c8d0da' }
];

DUN.RINGS = [
  { name: 'Ring of Vigor', eff: 'hp', val: 12, col: '#ff6b6b' },
  { name: 'Ring of Focus', eff: 'mp', val: 8, col: '#6bb6ff' },
  { name: 'Ring of Swiftness', eff: 'dex', val: 2, col: '#7dff8a' }
];

DUN.POTIONS = [
  { name: 'Potion of Healing', eff: 'heal', col: '#ff4d4d' },
  { name: 'Potion of Mana', eff: 'mana', col: '#4da6ff' },
  { name: 'Potion of Strength', eff: 'str', col: '#ffb13b' }
];

DUN.SCROLLS = [
  { name: 'Scroll of Mapping', eff: 'map', col: '#f2e6b3' },
  { name: 'Scroll of Teleport', eff: 'teleport', col: '#c69bff' }
];

// Picks a rarity by weight. Deeper floors shift the odds toward the rarer ones.
DUN.rollRarity = function (rng, depth) {
  const boost = Math.min(0.5, depth * 0.02);
  let total = 0;
  const w = DUN.RARITY.map((r, i) => {
    const v = r.weight * (i === 0 ? 1 - boost : 1 + boost * i * 2);
    total += v; return v;
  });
  let roll = rng() * total;
  for (let i = 0; i < w.length; i++) { roll -= w[i]; if (roll <= 0) return DUN.RARITY[i]; }
  return DUN.RARITY[0];
};

DUN.makeItem = function (rng, depth, forceCat) {
  const pick = arr => arr[Math.floor(rng() * arr.length)];
  const roll = rng();
  let cat = forceCat;
  if (!cat) {
    if (roll < 0.28) cat = 'weapon';
    else if (roll < 0.46) cat = 'armor';
    else if (roll < 0.56) cat = 'ring';
    else if (roll < 0.82) cat = 'potion';
    else cat = 'scroll';
  }
  const rar = DUN.rollRarity(rng, depth);
  const lvl = Math.min(depth, 20);
  const tier = Math.min(DUN.WEAPONS.length - 1, Math.floor(rng() * 2 + depth / 4));
  if (cat === 'weapon') {
    const b = DUN.WEAPONS[Math.min(DUN.WEAPONS.length - 1, Math.max(0, tier + Math.floor(rng() * 3) - 1))];
    const bonus = rar.bonus * 2 + Math.floor(rng() * (lvl / 3 + 1));
    return { cat: 'weapon', name: rar.name === 'Common' ? b.name : rar.name + ' ' + b.name, base: b.name, rar: rar, dmg: b.dmg.slice(), reach: b.reach, speed: b.speed, bonus: bonus, col: rar.col, tint: b.col, value: Math.round(b.dmg[1] * 6 + bonus * 10) };
  }
  if (cat === 'armor') {
    const a = DUN.ARMORS[Math.min(DUN.ARMORS.length - 1, Math.max(0, Math.floor(rng() * 2 + depth / 5)))];
    const def = a.def + rar.bonus + Math.floor(rng() * (lvl / 4 + 1));
    return { cat: 'armor', name: rar.name === 'Common' ? a.name : rar.name + ' ' + a.name, base: a.name, rar: rar, def: def, col: rar.col, tint: a.col, value: def * 9 };
  }
  if (cat === 'ring') {
    const r = pick(DUN.RINGS);
    const val = r.val + rar.bonus * (r.eff === 'dex' ? 1 : 4);
    return { cat: 'ring', name: r.name, rar: rar, eff: r.eff, val: val, col: rar.col, tint: r.col, value: 40 + val * 6 };
  }
  if (cat === 'potion') {
    const p = pick(DUN.POTIONS);
    let val = p.eff === 'heal' ? 20 + depth * 3 : p.eff === 'mana' ? 12 + depth * 2 : 1;
    return { cat: 'potion', name: p.name, rar: rar, eff: p.eff, val: val, col: p.col, value: 15 + depth * 2 };
  }
  const s = pick(DUN.SCROLLS);
  return { cat: 'scroll', name: s.name, rar: rar, eff: s.eff, col: s.col, value: 30 + depth * 3 };
};

// Gold piles scale with depth.
DUN.goldAmount = function (rng, depth) {
  return Math.round((8 + depth * 6) * (0.6 + rng() * 0.8));
};

// Short description for the inventory panel.
DUN.describe = function (it) {
  if (!it) return '';
  if (it.cat === 'weapon') return 'Damage ' + it.dmg[0] + '-' + it.dmg[1] + (it.bonus ? ' +' + it.bonus : '') + ' · reach ' + it.reach.toFixed(1) + ' · speed ' + (1 / it.speed).toFixed(2) + 'x';
  if (it.cat === 'armor') return 'Defence +' + it.def;
  if (it.cat === 'ring') return '+' + it.val + ' ' + (it.eff === 'hp' ? 'max health' : it.eff === 'mp' ? 'max mana' : 'dexterity');
  if (it.cat === 'potion') return it.eff === 'heal' ? 'Restores ' + it.val + ' health' : it.eff === 'mana' ? 'Restores ' + it.val + ' mana' : 'Permanently +1 strength';
  if (it.cat === 'scroll') return it.eff === 'map' ? 'Reveals the whole floor' : 'Teleports you to a far corner';
  return '';
};

// Items in the rarity colour, for the inventory and the pickup label.
DUN.itemLabel = function (it) {
  return '<span style="color:' + it.col + '">' + it.name + '</span>';
};
