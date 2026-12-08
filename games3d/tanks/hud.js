/* ==========================================================================
   TANK SIEGE — hud.js
   Everything drawn over the 3D view: hull and ammo bars, the main gun
   reload gauge, the objective, the minimap of the battlefield, the kill
   feed, the mouse crosshair, and the title, briefing, result and campaign
   screens.
   ========================================================================== */

TS.HUD = function (game) {
  this.g = game;
  this.mapCanvas = null;
  this.feedLines = [];
  G3.ui.base();
  G3.ui.css(`
    .ts-hud{left:14px;top:12px;font:800 15px Arial,sans-serif;color:#f4f7ff;line-height:1.5;width:300px}
    .ts-hud .mission{font:900 22px Impact,Arial,sans-serif;color:#ffd23a;letter-spacing:1px}
    .ts-hud .obj{background:#0008;padding:6px 9px;border-radius:6px;margin-top:6px;font-size:14px;color:#e6eaf2}
    #tsBottom{left:50%;bottom:14px;transform:translateX(-50%);width:min(560px,92vw);font:700 13px Arial,sans-serif}
    #tsBottom .row{display:flex;align-items:center;gap:8px;margin:4px 0}
    #tsBottom .l{width:70px;color:#cfd8e6}
    #tsBottom .g3-bar{flex:1}
    #tsAmmo{display:flex;gap:6px;justify-content:center;margin-top:6px;flex-wrap:wrap}
    #tsAmmo div{background:#0008;border:1px solid #fff4;border-radius:6px;padding:4px 9px;font:700 12px Arial,sans-serif;color:#e6eaf2;min-width:90px;text-align:center}
    #tsAmmo div.on{border-color:#ffd23a;color:#ffd23a}
    #tsAmmo div.empty{opacity:.4}
    #tsMap{position:fixed;right:12px;top:12px;background:#000a;border:2px solid #fff3;border-radius:8px;z-index:9;pointer-events:none}
    #tsFeed{right:12px;top:200px;width:230px;text-align:right;font:700 13px Arial,sans-serif;color:#f4f7ff}
    #tsFeed div{background:#0007;padding:2px 7px;margin:2px 0;border-radius:4px;display:inline-block;transition:opacity .4s}
    #tsCross{position:fixed;width:34px;height:34px;margin:-17px 0 0 -17px;border:2px solid #7dff8a;border-radius:50%;pointer-events:none;z-index:8;box-shadow:0 0 6px #000}
    #tsCross:after{content:'';position:absolute;left:14px;top:14px;width:4px;height:4px;background:#7dff8a;border-radius:50%}
    #tsCross.bad{border-color:#ff8a8a}
    #tsCross.bad:after{background:#ff8a8a}
    #tsFlash{position:fixed;inset:0;background:radial-gradient(ellipse at center,rgba(255,80,40,0) 45%,rgba(255,60,30,.75) 100%);pointer-events:none;opacity:0;z-index:7}
    .ts-card{max-width:620px;width:100%;background:#11151f;border:2px solid #ffd23a;border-radius:14px;padding:16px 20px;box-sizing:border-box;text-align:center}
    .ts-card h2{margin:0 0 6px;font:900 34px Impact,Arial,sans-serif;color:#ffd23a}
    .ts-card p{color:#cfd8e6;font-size:16px;margin:8px 0}
    .ts-stats{display:grid;grid-template-columns:1fr 1fr;gap:4px 18px;font-size:16px;color:#e6eaf2;text-align:left;margin:10px auto;max-width:360px}
    .ts-medal{font:900 84px Impact,Arial,sans-serif;margin:4px 0}
  `);
  this.root = G3.ui.hud('tsRoot', '', '');
  this.root.id = 'tsRoot';
  this.root.className = 'g3-hud ts-hud';
  this.root.style.display = 'none';
  this.bottom = G3.ui.hud('tsBottom', '', `
    <div class="row"><span class="l">HULL</span><div class="g3-bar" style="border-color:#7dff8a88"><div id="tsHpF" style="width:100%;background:linear-gradient(90deg,#3bd45a,#7dff8a)"></div></div><span id="tsHpT" style="min-width:58px;text-align:right">0/0</span></div>
    <div class="row"><span class="l">MAIN GUN</span><div class="g3-bar" style="border-color:#ffd23a88"><div id="tsRelF" style="width:100%;background:linear-gradient(90deg,#ffb13b,#ffd23a)"></div></div><span id="tsRelT" style="min-width:58px;text-align:right">READY</span></div>
    <div class="row"><span class="l">MACHINE GUN</span><div class="g3-bar" style="border-color:#9ac8ff88"><div id="tsMgF" style="width:100%;background:linear-gradient(90deg,#4d8bff,#9ac8ff)"></div></div><span id="tsMgT" style="min-width:58px;text-align:right">HOLD RMB</span></div>
    <div id="tsAmmo"></div>`);
  this.bottom.style.display = 'none';
  this.flash = document.createElement('div');
  this.flash.id = 'tsFlash';
  document.body.appendChild(this.flash);
  this.feed = G3.ui.hud('tsFeed', '', '');
  this.feed.id = 'tsFeed';
  this.feed.className = 'g3-hud';
  this.feed.style.display = 'none';
  this.cross = document.createElement('div');
  this.cross.id = 'tsCross';
  document.body.appendChild(this.cross);
  this.cross.style.display = 'none';
  this.canvas = document.createElement('canvas');
  this.canvas.id = 'tsMap';
  this.canvas.width = 190; this.canvas.height = 190;
  this.canvas.style.display = 'none';
  document.body.appendChild(this.canvas);
  this.mctx = this.canvas.getContext('2d');
  this.buildScreens();
};

TS.HUD.prototype.buildScreens = function () {
  const g = this.g;
  this.title = G3.ui.screen('tsTitle', `
    <h1>TANK SIEGE</h1>
    <p>Command a main battle tank through six campaign missions. Level the enemy's buildings, silence artillery, and break the warlord's column.</p>
    <div class="keys">
      <b>W / S</b><span>Drive forward and reverse</span>
      <b>A / D</b><span>Steer left and right</span>
      <b>Mouse</b><span>Aim the turret. The crosshair is the aim point</span>
      <b>Left click</b><span>Fire the main gun</span>
      <b>Right button (hold)</b><span>Machine gun for infantry and light armour</span>
      <b>1 / 2 / 3</b><span>Shell: HE (splash), AP (pierces one wall), Smoke (blocks sight)</span>
    </div>
    <div class="stat" id="tsBestLine"></div>
    <button class="g3-btn" id="tsStart">START CAMPAIGN</button>`);
  document.getElementById('tsStart').onclick = () => g.startCampaign();
  this.brief = G3.ui.screen('tsBrief', '<div class="ts-card" id="tsBriefBody"></div>');
  this.result = G3.ui.screen('tsResult', '<div class="ts-card" id="tsResultBody"></div>');
  this.pause = G3.ui.screen('tsPause', `
    <h2>PAUSED</h2>
    <button class="g3-btn" id="tsResume">RESUME</button>
    <button class="g3-btn" style="background:#ff8a4d;box-shadow:0 6px 0 #b0543a" id="tsQuit">END CAMPAIGN</button>`);
  document.getElementById('tsResume').onclick = () => g.resume();
  document.getElementById('tsQuit').onclick = () => g.endCampaign();
};

TS.HUD.prototype.showTitle = function (best) {
  document.getElementById('tsBestLine').textContent = 'BEST CAMPAIGN SCORE ' + (best || 0);
  G3.ui.show(this.title, true);
  G3.ui.show(this.brief, false);
  G3.ui.show(this.result, false);
  G3.ui.show(this.pause, false);
  this.setPlayUI(false);
};

TS.HUD.prototype.setPlayUI = function (on) {
  const d = on ? '' : 'none';
  this.root.style.display = d;
  this.bottom.style.display = d;
  this.feed.style.display = d;
  this.cross.style.display = d;
  this.canvas.style.display = d;
};

// Briefing card before a mission. onStart begins it.
TS.HUD.prototype.showBrief = function (def, idx, total, score) {
  const body = document.getElementById('tsBriefBody');
  body.innerHTML = '<h2>MISSION ' + (idx + 1) + ' / ' + total + '</h2>' +
    '<h2 style="font-size:28px;color:#fff;margin-top:0">' + def.name.toUpperCase() + '</h2>' +
    '<p>' + def.brief + '</p>' +
    '<p style="color:#9aa6b8">Campaign score so far: ' + score + '</p>' +
    '<button class="g3-btn" id="tsGo">DEPLOY</button>';
  document.getElementById('tsGo').onclick = () => this.g.startMission();
  G3.ui.show(this.title, false);
  G3.ui.show(this.brief, true);
  G3.ui.show(this.result, false);
  this.setPlayUI(false);
};

// Result card after a mission. buttons come from the game.
TS.HUD.prototype.showResult = function (r) {
  const body = document.getElementById('tsResultBody');
  const medalCol = r.medal === 'S' ? '#ffd23a' : r.medal === 'A' ? '#7dff8a' : '#9ac8ff';
  let buttons = '';
  if (r.won && r.last) buttons = '<button class="g3-btn" id="tsFinish">FINISH CAMPAIGN</button>';
  else if (r.won) buttons = '<button class="g3-btn" id="tsNext">NEXT MISSION</button>';
  else buttons = '<button class="g3-btn" id="tsRetry">RETRY MISSION</button><button class="g3-btn" style="background:#ff8a4d;box-shadow:0 6px 0 #b0543a" id="tsGiveUp">GIVE UP</button>';
  body.innerHTML = '<h2 style="color:' + (r.won ? '#ffd23a' : '#ff8a4d') + '">' + (r.won ? 'MISSION COMPLETE' : 'MISSION FAILED') + '</h2>' +
    '<p>' + r.name + '</p>' +
    (r.won ? '<div class="ts-medal" style="color:' + medalCol + '">' + r.medal + '</div>' : '') +
    '<div class="ts-stats">' +
    '<div>Time</div><div>' + r.time + 's</div>' +
    '<div>Enemy tanks</div><div>' + r.kills + '</div>' +
    '<div>Buildings</div><div>' + r.buildings + '</div>' +
    '<div>Infantry</div><div>' + r.infantry + '</div>' +
    '<div>Hull</div><div>' + Math.round(r.hpFrac * 100) + '%</div>' +
    '<div>Mission score</div><div>' + r.missionScore + '</div>' +
    '<div>Campaign</div><div>' + r.total + '</div>' +
    '</div>' + buttons;
  const b = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  b('tsNext', () => this.g.nextMission());
  b('tsFinish', () => this.g.endCampaign());
  b('tsRetry', () => this.g.retryMission());
  b('tsGiveUp', () => this.g.endCampaign());
  G3.ui.show(this.result, true);
  this.setPlayUI(false);
};

TS.HUD.prototype.showPause = function (on) { G3.ui.show(this.pause, on); };

TS.HUD.prototype.showPlay = function () {
  G3.ui.show(this.title, false);
  G3.ui.show(this.brief, false);
  G3.ui.show(this.result, false);
  this.setPlayUI(true);
  this.feedLines = [];
  this.feed.innerHTML = '';
};

// Kill feed line. Fades out over a few seconds.
TS.HUD.prototype.addFeed = function (text, col) {
  this.feedLines.push({ t: text, c: col || '#f4f7ff', life: 5 });
  if (this.feedLines.length > 5) this.feedLines.shift();
  this.renderFeed();
};
TS.HUD.prototype.renderFeed = function () {
  this.feed.innerHTML = this.feedLines.map(l => '<div style="color:' + l.c + ';opacity:' + Math.min(1, l.life) + '">' + l.t + '</div>').join('');
};

// Per-frame HUD: bars, ammo, objective and the minimap.
TS.HUD.prototype.frame = function (dt, data) {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  const bar = (id, f) => { const el = document.getElementById(id); if (el) el.style.width = G3.clamp(f, 0, 1) * 100 + '%'; };
  const g = this.g, p = data.player;
  if (p) {
    bar('tsHpF', p.hp / p.maxHp); set('tsHpT', Math.ceil(Math.max(0, p.hp)) + '/' + p.maxHp);
  }
  if (p) {
    const rel = data.reloadFrac;
    bar('tsRelF', 1 - rel); set('tsRelT', rel <= 0 ? 'READY' : data.reloadSec.toFixed(1) + 's');
    bar('tsMgF', 1 - data.mgHeat);
    set('tsMgT', data.mgHeat > 0.95 ? 'COOLING' : 'HOLD RMB');
  }
  const amm = document.getElementById('tsAmmo');
  if (amm && data.ammoText !== this.lastAmmo) {
    this.lastAmmo = data.ammoText;
    amm.innerHTML = data.ammoText;
  }
  const flashOp = Math.min(0.9, (data.hitFlash || 0) * 1.4);
  this.flash.style.opacity = String(flashOp);
  const cross = this.cross;
  cross.style.left = G3.input.mx + 'px';
  cross.style.top = G3.input.my + 'px';
  cross.className = data.aimBlocked ? 'bad' : '';
  // Feed fade.
  let changed = false;
  for (const l of this.feedLines) l.life -= dt;
  if (this.feedLines.some(l => l.life <= 0)) { this.feedLines = this.feedLines.filter(l => l.life > 0); changed = true; }
  if (changed || this.feedLines.length) this.renderFeed();
  // Root panel: mission name, objective, time.
  this.root.innerHTML = '<div class="mission">' + data.missionName + '</div>' +
    '<div class="obj">' + data.objective + '</div>' +
    '<div style="margin-top:6px">Time ' + Math.floor(data.elapsed) + 's · Score ' + data.score + ' · Campaign ' + data.campaignScore + '</div>' +
    '<div>Kills ' + data.kills + ' · Buildings ' + data.buildings + ' · Infantry ' + data.infantry + '</div>' +
    '<div style="color:#9aa6b8">' + (data.aimDist !== null && data.aimDist !== undefined ? 'Range ' + Math.round(data.aimDist) + 'm' : 'No aim point') + '</div>';
  this.mapT = (this.mapT || 0) - dt;
  if (this.mapT <= 0) { this.mapT = 0.12; this.drawMinimap(data.world, data.minimap); }
};

// Minimap: tiles, objectives, enemies, pickups, the player with its turret direction.
TS.HUD.prototype.drawMinimap = function (world, m) {
  if (!world || !m) return;
  const c = this.mctx, W = this.canvas.width, H = this.canvas.height;
  const cell = W / world.N;
  c.fillStyle = '#243018'; c.fillRect(0, 0, W, H);
  const cols = { 0: '#3d5a2c', 1: '#2a2b2f', 2: '#b8a682', 3: '#7d8da0', 4: '#8f8a7c', 5: '#6a625a', 6: '#2a6f9c', 7: '#2f5526', 8: '#4a4540', 9: '#5a6a48' };
  for (let j = 0; j < world.N; j++) for (let i = 0; i < world.N; i++) {
    const cellObj = world.cells[world.idx(i, j)];
    c.fillStyle = cols[cellObj.t] || '#333';
    c.fillRect(i * cell, j * cell, cell + 0.5, cell + 0.5);
    if (cellObj.t === TS.T.DEPOT) { c.fillStyle = '#ff3b3b'; c.fillRect(i * cell + cell / 2 - 1.5, j * cell + cell / 2 - 1.5, 3, 3); }
    if (cellObj.t === TS.T.BATTERY) { c.fillStyle = '#ffb13b'; c.fillRect(i * cell + cell / 2 - 1.5, j * cell + cell / 2 - 1.5, 3, 3); }
  }
  const at = (x, z) => {
    const cc = world.cellAt(x, z);
    if (!cc) return null;
    return [(x / TS.TILE + world.N / 2) * cell, (z / TS.TILE + world.N / 2) * cell];
  };
  for (const pk of m.pickups) { const q = at(pk.x, pk.z); if (q) { c.fillStyle = '#7dd3ff'; c.fillRect(q[0] - 2, q[1] - 2, 4, 4); } }
  for (const e of m.enemies) {
    const q = at(e.x, e.z); if (!q) continue;
    c.fillStyle = e.kind === 'boss' ? '#ff2b2b' : '#ff7a7a';
    c.beginPath(); c.arc(q[0], q[1], e.kind === 'boss' ? 4 : 2.8, 0, Math.PI * 2); c.fill();
  }
  for (const inf of m.infantry) { const q = at(inf.x, inf.z); if (!q) continue; c.fillStyle = '#ffd6a0'; c.fillRect(q[0] - 1, q[1] - 1, 2, 2); }
  if (m.player) {
    const q = at(m.player.x, m.player.z);
    if (q) {
      c.fillStyle = '#7dff8a';
      c.beginPath(); c.arc(q[0], q[1], 3.6, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#7dff8a'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(q[0] + Math.sin(m.player.turYaw) * 12, q[1] + Math.cos(m.player.turYaw) * 12); c.stroke();
    }
  }
};
