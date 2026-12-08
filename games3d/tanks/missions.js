/* ==========================================================================
   TANK SIEGE — missions.js
   The six-mission campaign: map size and density, the enemy force, ammo,
   and the objective. Objectives: clear all enemy tanks, destroy depots,
   destroy artillery batteries, survive a timer, or kill the warlord.
   Each mission grades a medal from its clear time and the hull left.
   ========================================================================== */

TS.MISSIONS = [
  {
    name: 'First Contact',
    brief: 'A patrol has dug in across the river road. Clear the four light tanks and the riflemen guarding them.',
    size: 40, buildings: 26, rocks: 4, lakes: 1, trees: 0.05,
    enemies: { light: 4, turret: 0, heavy: 0, boss: 0 }, infantry: 6, batteries: 0, depots: 0,
    ammo: { ap: 6, smoke: 3 }, repairs: 1,
    goal: { type: 'clear' },
    medal: { S: 150, A: 240 }
  },
  {
    name: 'Depot Raid',
    brief: 'Three fuel depots feed the front. Level them. Red beacons mark each depot. Light armour and a heavy will try to stop you.',
    size: 44, buildings: 34, rocks: 6, lakes: 1, trees: 0.06, roadExtra: true,
    enemies: { light: 3, turret: 2, heavy: 1, boss: 0 }, infantry: 10, batteries: 0, depots: 3,
    ammo: { ap: 8, smoke: 3 }, repairs: 2,
    goal: { type: 'depots', count: 3 },
    medal: { S: 200, A: 320 }
  },
  {
    name: 'Artillery Wall',
    brief: 'Three artillery batteries are shelling our lines. Find them and silence them. Watch the red rings: they mark where a shell will land.',
    size: 46, buildings: 36, rocks: 5, lakes: 2, trees: 0.07,
    enemies: { light: 3, turret: 3, heavy: 0, boss: 0 }, infantry: 8, batteries: 3, depots: 0,
    ammo: { ap: 8, smoke: 4 }, repairs: 2,
    goal: { type: 'batteries', count: 3 },
    medal: { S: 220, A: 340 }
  },
  {
    name: 'Hold the Ridge',
    brief: 'Enemy armour is coming up the road. Hold the ridge for two minutes. Do not let the column past.',
    size: 44, buildings: 30, rocks: 6, lakes: 1, trees: 0.06,
    enemies: { light: 4, turret: 2, heavy: 2, boss: 0 }, infantry: 8, batteries: 1, depots: 0,
    ammo: { ap: 10, smoke: 4 }, repairs: 2,
    goal: { type: 'survive', time: 120 },
    medal: { S: 140, A: 160 }
  },
  {
    name: 'Armoured Column',
    brief: 'A full armoured column is advancing. Heavy tanks carry thick plate: aim for the tracks and the rear.',
    size: 48, buildings: 40, rocks: 7, lakes: 2, trees: 0.07,
    enemies: { light: 4, turret: 2, heavy: 4, boss: 0 }, infantry: 10, batteries: 0, depots: 0,
    ammo: { ap: 10, smoke: 4 }, repairs: 3,
    goal: { type: 'clear' },
    medal: { S: 300, A: 430 }
  },
  {
    name: 'Warlord',
    brief: 'The warlord’s command tank is holding the square with its escort. Destroy the boss to end the war.',
    size: 48, buildings: 38, rocks: 6, lakes: 2, trees: 0.06, roadExtra: true,
    enemies: { light: 3, turret: 2, heavy: 2, boss: 1 }, infantry: 8, batteries: 2, depots: 1,
    ammo: { ap: 12, smoke: 4 }, repairs: 3,
    goal: { type: 'boss' },
    medal: { S: 360, A: 480 }
  }
];

// Tracks one mission's progress against its objective.
TS.Mission = function (def) {
  this.def = def;
  this.goal = def.goal;
  this.kills = 0;
  this.depotsDown = 0;
  this.batteriesDown = 0;
  this.bossDown = false;
  this.timeLeft = def.goal.time || 0;
};

TS.Mission.prototype.won = function (enemiesLeft, world) {
  const g = this.goal;
  if (g.type === 'clear') return enemiesLeft.tanks === 0;
  if (g.type === 'depots') return this.depotsDown >= g.count;
  if (g.type === 'batteries') return this.batteriesDown >= g.count;
  if (g.type === 'survive') return this.timeLeft <= 0;
  if (g.type === 'boss') return this.bossDown;
  return false;
};

TS.Mission.prototype.objectiveText = function (enemiesLeft) {
  const g = this.goal;
  if (g.type === 'clear') return 'Destroy all enemy tanks (' + enemiesLeft.tanks + ' left)';
  if (g.type === 'depots') return 'Destroy depots (' + this.depotsDown + '/' + g.count + ')';
  if (g.type === 'batteries') return 'Silence batteries (' + this.batteriesDown + '/' + g.count + ')';
  if (g.type === 'survive') return 'Hold the ridge: ' + Math.ceil(Math.max(0, this.timeLeft)) + 's';
  if (g.type === 'boss') return this.bossDown ? 'The warlord is down' : 'Destroy the warlord tank';
  return '';
};

// Medal from clear time and hull remaining. Survive missions grade on hull alone.
TS.Mission.prototype.medalFor = function (elapsed, hpFrac) {
  const m = this.def.medal;
  if (hpFrac < 0.15) return 'B';
  if (this.goal.type === 'survive') return hpFrac > 0.6 ? 'S' : hpFrac > 0.3 ? 'A' : 'B';
  if (elapsed <= m.S && hpFrac > 0.5) return 'S';
  if (elapsed <= m.A) return 'A';
  return 'B';
};
