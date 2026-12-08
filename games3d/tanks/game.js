/* ==========================================================================
   TANK SIEGE — game.js
   The campaign controller. Builds each mission's battlefield, reads the
   keyboard and mouse, drives the player's tank, fires the main gun at the
   mouse aim point (only once the turret is aligned and reloaded), runs the
   machine gun, updates every enemy, and checks the mission objective. A
   finished mission grades a medal; the campaign total goes to the arcade.
   ========================================================================== */

TS.Game = function (app) {
  this.app = app;
  this.scene = app.scene;
  this.camera = app.camera;
  this.ray = new THREE.Raycaster();
  this.hud = new TS.HUD(this);
  this.state = 'title';
  this.missionIdx = 0;
  this.campaignScore = 0;
  this.campaignSeed = 1;
  this.root = null; this.world = null; this.weapons = null; this.player = null;
  this.enemyList = []; this.infantry = []; this.batteries = []; this.repairs = null; this.mission = null;
  this.time = 0; this.elapsed = 0;
  this.kills = 0; this.bldgCount = 0; this.infCount = 0; this.missionScore = 0;
  this.mgHeat = 0; this.mgCool = 0; this.hitFlash = 0; this.shake = 0;
  this.ammo = { he: Infinity, ap: 0, smoke: 0 };
  this.ammoSel = 'he';
  this.aimPt = null; this.aimBlocked = false;
  this.camPos = null;
  this.prevLmb = false;
  this.engineT = 0;
  this.hud.showTitle(TS.bestScore());
  this.setState('title');
  window.addEventListener('keydown', e => this.onKey(e));
};

TS.Game.boot = function () {
  const app = G3.app.init({ sky: 0xbcd6e8, fogNear: 150, fogFar: 520, fov: 58, far: 700, exposure: 1.0 });
  // Daylight: a sky and ground hemisphere light, and a low sun that casts shadows.
  app.scene.add(new THREE.HemisphereLight(0xdfeeff, 0x4a5a2e, 0.9));
  const sun = new THREE.DirectionalLight(0xfff1d6, 0.95);
  sun.position.set(-60, 110, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -90; sun.shadow.camera.right = 90;
  sun.shadow.camera.top = 90; sun.shadow.camera.bottom = -90;
  sun.shadow.camera.far = 320;
  app.scene.add(sun);
  app.scene.add(sun.target);
  const g = new TS.Game(app);
  TS.game = g;
  G3.quitScore = () => ((g.state === 'play' || g.state === 'pause') ? g.campaignScore + g.missionScore : g.campaignScore);
  app.start(dt => g.update(dt), dt => g.render(dt));
  return g;
};

TS.Game.prototype.setState = function (s) {
  this.state = s;
  this.app.state = s === 'play' ? 'play' : 'stop';
};

TS.Game.prototype.sound = function (name) { TS.sfx(name); };

TS.Game.prototype.enemyTanks = function () { return this.enemyList; };
TS.Game.prototype.aliveEnemies = function () {
  return { tanks: this.enemyList.filter(t => t.alive).length };
};

/* ---------------- campaign flow ---------------- */
TS.Game.prototype.startCampaign = function () {
  this.campaignDone = false;
  this.missionIdx = 0;
  this.campaignScore = 0;
  this.campaignSeed = (Math.random() * 1e9) | 0;
  this.showBrief();
};

TS.Game.prototype.showBrief = function () {
  this.setState('brief');
  this.hud.showBrief(TS.MISSIONS[this.missionIdx], this.missionIdx, TS.MISSIONS.length, this.campaignScore);
};

TS.Game.prototype.clearMission = function () {
  if (this.root) this.scene.remove(this.root);
  this.root = null;
  this.enemyList = []; this.infantry = []; this.batteries = [];
};

TS.Game.prototype.startMission = function () {
  const def = TS.MISSIONS[this.missionIdx];
  this.clearMission();
  this.root = new THREE.Group();
  this.scene.add(this.root);
  const rng = G3.makeRng(this.campaignSeed + this.missionIdx * 977);
  this.rng = rng;
  this.world = new TS.World(this.root, def, rng);
  this.weapons = new TS.Weapons(this.root, this.world, this);
  this.repairs = new TS.Repairs(this.root);
  this.tracks = new TS.TrackMarks(this.root);
  this.smoke = new TS.DamageSmoke(this.root);
  this.crates = new TS.AmmoCrates(this.root);
  this.traj = new TS.Trajectory(this.root);
  this.warnedHull = false;
  this.spotted = false;
  const N = def.size;
  const spot = this.world.openSpot(2, 5, Math.floor(N / 2) - 3, Math.floor(N / 2) + 3, 300) || { x: -30, z: 0 };
  this.player = new TS.Tank(this.root, { team: 'player', kind: 'player', x: spot.x, z: spot.z, yaw: Math.PI / 2 });
  this.player.vx = 0; this.player.vz = 0;
  const zone = { i0: N - 12, i1: N - 4, j0: 3, j1: N - 4 };
  const spawnEnemy = (kind) => {
    const s = this.world.openSpot(zone.i0, zone.i1, zone.j0, zone.j1, 200);
    if (!s) return;
    const t = new TS.Tank(this.root, { team: 'enemy', kind: kind, x: s.x, z: s.z, yaw: -Math.PI / 2 });
    t.ai = new TS.TankAI(t, { x: s.x, z: s.z });
    this.enemyList.push(t);
  };
  for (let k = 0; k < def.enemies.light; k++) spawnEnemy('light');
  for (let k = 0; k < def.enemies.heavy; k++) spawnEnemy('heavy');
  for (let k = 0; k < def.enemies.turret; k++) spawnEnemy('turret');
  for (let k = 0; k < def.enemies.boss; k++) spawnEnemy('boss');
  for (let k = 0; k < def.infantry; k++) {
    const s = this.world.openSpot(zone.i0, zone.i1, zone.j0, zone.j1, 200);
    if (s) this.infantry.push(new TS.Infantry(this.root, s.x, s.z, rng));
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const cell = this.world.cell(i, j);
    if (cell.t === TS.T.BATTERY) this.batteries.push(new TS.Battery(this.root, cell, i, j, rng));
  }
  for (let k = 0; k < (def.repairs || 0); k++) {
    const s = this.world.openSpot(Math.floor(N * 0.35), Math.floor(N * 0.65), 3, N - 4, 200);
    if (s) this.repairs.spawn(s.x, s.z);
  }
  this.mission = new TS.Mission(def);
  this.elapsed = 0; this.kills = 0; this.bldgCount = 0; this.infCount = 0; this.missionScore = 0;
  this.mgHeat = 0; this.mgCool = 0; this.hitFlash = 0; this.shake = 0;
  this.ammo = { he: Infinity, ap: def.ammo.ap, smoke: def.ammo.smoke };
  this.ammoSel = 'he';
  this.camPos = null;
  this.prevLmb = false;
  this.hud.showPlay();
  this.hud.addFeed(def.name + ' — ' + this.mission.objectiveText(this.aliveEnemies()), '#ffd23a');
  if (TS.MISSION_HINTS[this.missionIdx]) this.hud.addFeed(TS.MISSION_HINTS[this.missionIdx], '#9bffb0');
  if (def.enemies.boss) this.hud.addFeed('Warlord tank in the square. Escorts first, then the boss.', '#ff8a8a');
  this.setState('play');
};

TS.Game.prototype.nextMission = function () {
  this.missionIdx++;
  this.showBrief();
};

TS.Game.prototype.retryMission = function () {
  this.startMission();
};

// Ends the current mission and grades it. Won missions add their score to the campaign total.
TS.Game.prototype.endMission = function (won) {
  if (this.state !== 'play') return;
  const p = this.player;
  const hpFrac = Math.max(0, p.hp / p.maxHp);
  let bonus = 0;
  if (won) bonus = 1000 + Math.max(0, Math.round((this.mission.def.medal.A * 1.5 - this.elapsed) * 2));
  this.missionScore += bonus;
  const medal = won ? this.mission.medalFor(this.elapsed, hpFrac) : 'F';
  if (won) this.campaignScore += this.missionScore;
  const last = won && this.missionIdx === TS.MISSIONS.length - 1;
  this.campaignDone = last;
  const best = TS.saveBest(this.campaignScore);
  if (won) G3.score(this.campaignScore);
  this.sound(won ? 'win' : 'lose');
  this.setState('result');
  this.hud.showResult({
    name: this.mission.def.name, won: won, last: last, medal: medal,
    time: Math.floor(this.elapsed), kills: this.kills, buildings: this.bldgCount, infantry: this.infCount,
    hpFrac: hpFrac, missionScore: this.missionScore, total: this.campaignScore, best: best
  });
};

// Leaves the campaign and sends the campaign total to the arcade.
TS.Game.prototype.endCampaign = function () {
  const best = TS.saveBest(this.campaignScore);
  G3.score(this.campaignScore);
  this.clearMission();
  this.player = null;
  this.setState('title');
  this.hud.setPlayUI(false);
  G3.ui.show(this.hud.pause, false);
  G3.ui.show(this.hud.result, false);
  this.hud.showTitle(best);
  if (this.campaignDone) G3.ui.toast('Campaign complete: ' + TS.campaignRating(this.campaignScore), 3200);
};

TS.Game.prototype.pause = function () {
  this.setState('pause');
  this.hud.showPause(true);
};
TS.Game.prototype.resume = function () {
  this.hud.showPause(false);
  this.setState('play');
};

TS.Game.prototype.onKey = function (e) {
  const k = e.key.toLowerCase();
  if (this.state === 'pause' && k === 'escape') this.resume();
};

/* ---------------- callbacks from weapons and enemies ---------------- */
TS.Game.prototype.onTankHit = function (t, owner) {
  if (t === this.player) { this.hitFlash = 1; this.shake = Math.max(this.shake, 0.45); }
  TS.sfx('hit');
};

TS.Game.prototype.onTankDestroyed = function (t, owner) {
  if (t === this.player) {
    if (this.state === 'play') {
      this.hitFlash = 1;
      this.hud.addFeed('Your tank is destroyed', '#ff8a8a');
      this.endMission(false);
    }
    return;
  }
  const names = { light: 'Light tank', heavy: 'Heavy tank', turret: 'Emplacement', boss: 'Warlord tank' };
  if (owner === 'player') {
    this.kills++;
    const pts = TS.KILL_POINTS[t.kind] || 200;
    this.missionScore += pts;
    this.hud.addFeed(names[t.kind] + ' destroyed +' + pts, '#ffd23a');
    if (t.kind === 'boss') this.mission.bossDown = true;
  }
  if (t.kind !== 'turret' && t.kind !== 'boss' && Math.random() < 0.3) this.repairs.spawn(t.x + 1.5, t.z + 1.5);
  if (owner === 'player' && Math.random() < TS.crateChance(t.kind)) {
    this.crates.spawn(t.x + 2.5, t.z - 1.5, Math.random() < 0.6 ? 'ap' : 'smoke');
  }
  this.weapons.sparks.burst(t.x, 1.5, t.z, 0xffa040, 30, 6, 1.5);
  this.sound('kill');
  this.onExplosion(t.x, t.z, 3);
};

TS.Game.prototype.onBuildingsDestroyed = function (kinds, owner) {
  if (owner !== 'player') return;
  for (const kind of kinds) {
    const pts = TS.BUILD_POINTS[kind] || 40;
    this.missionScore += pts;
    this.bldgCount++;
    if (kind === TS.T.DEPOT) { this.mission.depotsDown++; this.hud.addFeed('Depot destroyed +' + pts, '#ff8a8a'); }
    else if (kind === TS.T.BATTERY) { this.mission.batteriesDown++; this.hud.addFeed('Battery silenced +' + pts, '#ffb13b'); }
  }
};

TS.Game.prototype.onInfantryKilled = function (owner) {
  if (owner !== 'player') return;
  this.infCount++;
  this.missionScore += TS.INFANTRY_POINTS;
};

TS.Game.prototype.onExplosion = function (x, z, radius) {
  const p = this.player;
  if (!p) return;
  const d = Math.hypot(p.x - x, p.z - z);
  if (d < 32) this.shake = Math.max(this.shake, (1 - d / 32) * 0.7);
};

/* ---------------- per-frame update ---------------- */
TS.Game.prototype.update = function (dt) {
  const I = G3.input, p = this.player;
  if (!p || !this.mission) return;
  this.time += dt;
  this.elapsed += dt;
  this.mgCool = Math.max(0, this.mgCool - dt);
  this.mgHeat = Math.max(0, this.mgHeat - dt * 0.3);
  this.hitFlash = Math.max(0, this.hitFlash - dt * 1.8);
  this.shake = Math.max(0, this.shake - dt * 2.2);
  p.reload = Math.max(0, p.reload - dt);

  if (I.wasPressed('escape') || I.wasPressed('p')) { this.pause(); return; }
  if (I.wasPressed('1')) this.ammoSel = 'he';
  if (I.wasPressed('2')) this.ammoSel = 'ap';
  if (I.wasPressed('3')) this.ammoSel = 'smoke';

  // Drive: W/S throttle, A/D steer (A = left).
  const throttle = (I.isDown('w') || I.isDown('arrowup') ? 1 : 0) - (I.isDown('s') || I.isDown('arrowdown') ? 1 : 0);
  const steer = (I.isDown('a') || I.isDown('arrowleft') ? 1 : 0) - (I.isDown('d') || I.isDown('arrowright') ? 1 : 0);
  const px0 = p.x, pz0 = p.z;
  p.drive(dt, throttle, steer, this.world);
  if (Math.abs(p.v) > 1) {
    this.engineT -= dt;
    if (this.engineT <= 0) { this.engineT = 0.25; this.sound('track'); }
  }
  const k = Math.min(1, dt * 8);
  p.vx = (p.vx || 0) + ((p.x - px0) / dt - (p.vx || 0)) * k;
  p.vz = (p.vz || 0) + ((p.z - pz0) / dt - (p.vz || 0)) * k;

  // Aim: the mouse ray meets the ground. The turret turns toward it.
  const aim = TS.groundAim(this.camera, this.ray, I.mx, I.my, innerWidth, innerHeight, 170);
  this.aimPt = aim;
  this.aimBlocked = !aim;
  let aligned = false;
  if (aim) {
    const want = TS.angTo(aim.x - p.x, aim.z - p.z);
    const err = p.aimTurret(want, dt);
    aligned = Math.abs(err) < 0.12;
  } else {
    p.aimTurret(p.yaw, dt);
  }

  // Main gun: left button (held), needs a clear aim point, an aligned turret and a loaded gun.
  const lmb = I.lmb;
  const sel = TS.SHELLS[this.ammoSel];
  if (lmb && aim && aligned && p.reload <= 0 && this.ammo[this.ammoSel] > 0) {
    if (this.ammo[this.ammoSel] !== Infinity) this.ammo[this.ammoSel]--;
    p.fireAt(this.weapons, aim.x, aim.z, this.ammoSel, 'player', sel.dmg, sel.splash, sel.pen, sel.spread);
    this.sound('fire');
  }
  this.prevLmb = lmb;

  // Machine gun: right button, hold to fire. It overheats if held too long.
  if (I.rmb && this.mgCool <= 0 && this.mgHeat < 0.95) {
    const d = p.aimDir();
    this.weapons.machineGun(p.x, p.z, d.x, d.z, 42, 6, 'player');
    this.mgCool = 0.09;
    this.mgHeat += 0.045;
    this.sound('mg');
  }

  // Repair kits.
  for (const r of this.repairs.update(dt, p)) {
    const h = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + 35);
    this.hud.addFeed('Repair kit +' + Math.round(p.hp - h) + ' hull', '#7dff8a');
    this.sound('repair');
  }

  // Tracks, damage smoke and ammunition crates.
  if (Math.abs(p.v) > 0.5) this.tracks.lay(p);
  for (const t of this.enemyList) if (Math.abs(t.v) > 0.5) this.tracks.lay(t);
  this.tracks.update(dt);
  this.smoke.update(dt, [p].concat(this.enemyList));
  for (const c of this.crates.update(dt, p)) {
    if (c.kind === 'ap') { this.ammo.ap += 3; this.hud.addFeed('Armour-piercing +3', '#ffe08a'); }
    else { this.ammo.smoke += 1; this.hud.addFeed('Smoke shell +1', '#dfe6ee'); }
    this.sound('repair');
  }

  // Enemies, infantry, batteries, shells and effects.
  for (const t of this.enemyList) if (t.alive && t.ai) t.ai.update(dt, this);
  for (const t of this.enemyList) t.sync();
  for (const f of this.infantry) f.update(dt, this);
  for (const b of this.batteries) b.update(dt, this);
  if (this.mission.goal.type === 'survive') this.mission.timeLeft -= dt;
  this.weapons.update(dt);
  this.world.updateDebris(dt);
  p.sync();

  // Radio: first contact and a critical hull, once each per mission.
  if (!this.spotted && this.enemyList.some(t => t.alive && t.ai && t.ai.state === 'engage')) {
    this.spotted = true;
    this.hud.addFeed('Enemy armour has spotted you', '#ff8a8a');
  }
  if (!this.warnedHull && p.hp < p.maxHp * 0.3) {
    this.warnedHull = true;
    this.hud.addFeed('Hull critical: find a repair kit', '#ff8a8a');
  }

  // Objectives.
  if (this.state !== 'play') return;
  const left = this.aliveEnemies();
  if (this.mission.won(left, this.world)) this.endMission(true);
};

TS.Game.prototype.render = function (dt) {
  const p = this.player;
  if (!p || !this.root) return;
  const fwd = { x: Math.sin(p.yaw), z: Math.cos(p.yaw) };
  const tx = p.x - fwd.x * 13, ty = 6.2, tz = p.z - fwd.z * 13;
  if (!this.camPos) this.camPos = { x: tx, y: ty, z: tz };
  const kk = 1 - Math.exp(-dt * 6);
  this.camPos.x += (tx - this.camPos.x) * kk;
  this.camPos.y += (ty - this.camPos.y) * kk;
  this.camPos.z += (tz - this.camPos.z) * kk;
  const sh = this.shake * 0.5;
  this.camera.position.set(this.camPos.x + (Math.random() - 0.5) * sh, this.camPos.y + (Math.random() - 0.5) * sh, this.camPos.z + (Math.random() - 0.5) * sh);
  this.camera.lookAt(p.x + fwd.x * 6, 1.6, p.z + fwd.z * 6);

  const left = this.aliveEnemies();
  const reloadFrac = p.reload / p.def.reload;
  const aim = this.aimPt;
  if (aim && this.state === 'play') this.traj.show(p.muzzle(), { x: aim.x, y: 0, z: aim.z });
  else this.traj.hide();
  const aimDist = aim ? Math.hypot(aim.x - p.x, aim.z - p.z) : null;
  const ammoText = ['he', 'ap', 'smoke'].map(key => {
    const s = TS.SHELLS[key];
    const n = this.ammo[key] === Infinity ? '∞' : this.ammo[key];
    const cls = (key === this.ammoSel ? 'on' : '') + (this.ammo[key] <= 0 ? ' empty' : '');
    return '<div class="' + cls + '">' + s.key + ' · ' + s.name + ' ' + n + '</div>';
  }).join('');
  const reloadSec = Math.max(0, p.reload);
  this.hud.frame(dt, {
    player: p,
    reloadFrac: reloadFrac,
    reloadSec: reloadSec,
    mgHeat: this.mgHeat,
    ammoText: ammoText,
    hitFlash: this.hitFlash,
    aimBlocked: this.aimBlocked,
    aimDist: aimDist,
    missionName: this.mission.def.name,
    objective: this.mission.objectiveText(left),
    elapsed: this.elapsed,
    score: this.missionScore,
    campaignScore: this.campaignScore,
    kills: this.kills,
    buildings: this.bldgCount,
    infantry: this.infCount,
    world: this.world,
    minimap: {
      player: p,
      enemies: this.enemyList.filter(t => t.alive),
      infantry: this.infantry.filter(f => f.alive),
      pickups: this.repairs.list
    }
  });
};
