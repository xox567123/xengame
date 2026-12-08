/* ==========================================================================
   DUNGEON DESCENT 3D — ui.js
   Everything drawn over the 3D view: the HUD bars and spell keys, the
   message log, the minimap, the inventory and character panel, and the
   title, pause and death screens. The UI reads from the game and sends
   button presses back to it.
   ========================================================================== */

DUN.UI = function (game) {
  this.g = game;
  this.logLines = [];
  this.mapBig = false;
  this.invOpen = false;
  this.mapT = 0;
  G3.ui.base();
  G3.ui.css(`
    .dun-float{position:absolute;transform:translate(-50%,-50%);font:900 22px Impact,Arial,sans-serif;text-shadow:0 2px 0 #000,0 0 8px #000;white-space:nowrap}
    #dunFlash{position:fixed;inset:0;background:radial-gradient(ellipse at center,rgba(255,0,0,0) 40%,rgba(200,0,0,.8) 100%);pointer-events:none;opacity:0;z-index:7}
    #dunHud{left:14px;top:12px;font:800 15px Arial,sans-serif;color:#f4f7ff;line-height:1.5}
    #dunHud .big{font:900 26px Impact,Arial,sans-serif;color:#ffd23a;letter-spacing:1px}
    #dunBars{left:50%;bottom:14px;transform:translateX(-50%);width:min(560px,92vw);font:700 13px Arial,sans-serif}
    #dunBars .row{display:flex;align-items:center;gap:8px;margin:4px 0}
    #dunBars .row span.l{width:34px;color:#cfd8e6}
    #dunBars .row .g3-bar{flex:1}
    #dunSpells{display:flex;gap:6px;justify-content:center;margin-top:6px;flex-wrap:wrap}
    #dunSpells div{background:#0008;border:1px solid #fff4;border-radius:6px;padding:4px 8px;font:700 12px Arial,sans-serif;color:#e6eaf2;min-width:64px;text-align:center}
    #dunSpells div.cd{opacity:.45}
    #dunLog{left:14px;bottom:170px;width:min(420px,50vw);font:600 14px Arial,sans-serif;color:#e6eaf2}
    #dunLog div{background:#0007;padding:3px 8px;margin:2px 0;border-radius:4px;transition:opacity .4s}
    #dunMap{position:fixed;right:12px;top:12px;background:#000a;border:2px solid #fff3;border-radius:8px;z-index:9;pointer-events:none}
    .dun-inv{max-width:640px;width:100%;max-height:88vh;overflow-y:auto;text-align:left;background:#11151f;border:2px solid #39e6c3;border-radius:14px;padding:16px 18px;box-sizing:border-box}
    .dun-inv h2{margin:0 0 6px;font:900 30px Impact,Arial,sans-serif;color:#39e6c3}
    .dun-inv .slot{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid #fff2;font-size:14px}
    .dun-inv .slot small{color:#9aa6b8;display:block}
    .dun-inv button{background:#39e6c3;color:#06201a;border:0;border-radius:7px;padding:6px 10px;font:800 13px Arial,sans-serif;cursor:pointer;margin-left:4px}
    .dun-inv button.dr{background:#b0543a;color:#fff}
    .dun-inv button:disabled{opacity:.4;cursor:default}
    .dun-stats{display:grid;grid-template-columns:1fr 1fr;gap:4px 16px;font-size:14px;margin:8px 0 10px;color:#cfd8e6}
  `);
  const hud = G3.ui.hud('dunHud', '', '');
  this.hud = hud;
  this.bars = G3.ui.hud('dunBars', '', `
    <div class="row"><span class="l">HP</span><div class="g3-bar" style="border-color:#ff7a7a88"><div id="dunHpF" style="width:100%;background:linear-gradient(90deg,#ff4d4d,#ff8a8a)"></div></div><span id="dunHpT" style="min-width:64px;text-align:right">0/0</span></div>
    <div class="row"><span class="l">MP</span><div class="g3-bar" style="border-color:#6bb6ff88"><div id="dunMpF" style="width:100%;background:linear-gradient(90deg,#3b7cff,#6bb6ff)"></div></div><span id="dunMpT" style="min-width:64px;text-align:right">0/0</span></div>
    <div class="row"><span class="l">XP</span><div class="g3-bar" style="border-color:#ffd23a88"><div id="dunXpF" style="width:0%;background:linear-gradient(90deg,#ffb13b,#ffd23a)"></div></div><span id="dunXpT" style="min-width:64px;text-align:right">0/0</span></div>
    <div id="dunSpells">
      <div id="spF">F · Fireball</div><div id="spR">R · Heal</div><div id="spT">T · Blink</div><div id="spZ">Z · Potion</div><div id="spX">X · Mana</div><div>Space · Strike</div>
    </div>`);
  this.log = G3.ui.hud('dunLogBox', '', '');
  this.log.id = 'dunLog';
  this.log.className = 'g3-hud';
  this.flashEl = document.createElement('div');
  this.flashEl.id = 'dunFlash';
  document.body.appendChild(this.flashEl);
  this.canvas = document.createElement('canvas');
  this.canvas.id = 'dunMap';
  this.canvas.width = 170; this.canvas.height = 170;
  document.body.appendChild(this.canvas);
  this.mctx = this.canvas.getContext('2d');
  this.buildScreens();
};

DUN.UI.prototype.buildScreens = function () {
  const g = this.g;
  this.title = G3.ui.screen('dunTitle', `
    <h1>DUNGEON DESCENT</h1>
    <p>Fight your way down through procedurally built floors. Death is permanent: your run ends and your score is kept. Every fifth floor guards a demon.</p>
    <div class="keys">
      <b>W / S</b><span>Walk forward and back</span>
      <b>A / D</b><span>Strafe left and right</span>
      <b>Q / E</b><span>Turn (also Arrow keys, or right-drag to look)</span>
      <b>Space / Click</b><span>Strike with your weapon</span>
      <b>F</b><span>Fireball (6 mana)</span>
      <b>R</b><span>Heal (8 mana)</span>
      <b>T</b><span>Blink forward (5 mana)</span>
      <b>Z / X</b><span>Drink health / mana potion</span>
      <b>G</b><span>Use a fountain or open a chest</span>
      <b>I</b><span>Inventory and equipment</span>
      <b>M</b><span>Toggle the large map</span>
      <b>Esc</b><span>Pause and leave</span>
    </div>
    <div class="stat" id="dunBestLine"></div>
    <button class="g3-btn" id="dunStart">ENTER THE DUNGEON</button>`);
  document.getElementById('dunStart').onclick = () => g.newRun();
  this.pause = G3.ui.screen('dunPause', `
    <h2>PAUSED</h2>
    <p id="dunPauseInfo"></p>
    <button class="g3-btn" id="dunResume">RESUME</button>
    <button class="g3-btn" id="dunInvBtn">INVENTORY</button>
    <button class="g3-btn" style="background:#ff8a4d;box-shadow:0 6px 0 #b0543a" id="dunLeave">LEAVE DUNGEON</button>`);
  document.getElementById('dunResume').onclick = () => g.resume();
  document.getElementById('dunInvBtn').onclick = () => g.openInventory();
  document.getElementById('dunLeave').onclick = () => g.endRun('You left the dungeon.');
  this.dead = G3.ui.screen('dunDead', `
    <h2>YOU HAVE FALLEN</h2>
    <p id="dunDeadText"></p>
    <div class="stat" id="dunDeadScore"></div>
    <button class="g3-btn" id="dunAgain">NEW RUN</button>`);
  document.getElementById('dunAgain').onclick = () => g.newRun();
  this.inv = G3.ui.screen('dunInv', '<div class="dun-inv" id="dunInvBody"></div>');
  this.summary = G3.ui.screen('dunSummary', `
    <h2>FLOOR CLEARED</h2>
    <div class="dun-stats" id="dunSumStats"></div>
    <button class="g3-btn" id="dunDescend">DESCEND</button>`);
  document.getElementById('dunDescend').onclick = () => { G3.ui.show(this.summary, false); g.nextFloor(); };
};

DUN.UI.prototype.showSummary = function (s) {
  document.getElementById('dunSumStats').innerHTML =
    '<div>Floor ' + s.floor + '</div><div>Time ' + s.time + 's</div>' +
    '<div>Kills ' + s.kills + '</div><div>Gold +' + s.gold + '</div>' +
    '<div>Health ' + s.hp + '</div><div>Next: floor ' + s.next + '</div>';
  G3.ui.show(this.summary, true);
  G3.ui.show(this.pause, false);
  G3.ui.show(this.inv, false);
};

DUN.UI.prototype.showTitle = function (best) {
  document.getElementById('dunBestLine').textContent = 'BEST DEPTH ' + (best || 0);
  G3.ui.show(this.title, true);
  G3.ui.show(this.pause, false);
  G3.ui.show(this.dead, false);
  G3.ui.show(this.inv, false);
  this.hud.style.display = 'none'; this.bars.style.display = 'none'; this.log.style.display = 'none'; this.canvas.style.display = 'none';
};

DUN.UI.prototype.showPlay = function () {
  G3.ui.show(this.title, false);
  G3.ui.show(this.pause, false);
  G3.ui.show(this.dead, false);
  G3.ui.show(this.inv, false);
  this.hud.style.display = ''; this.bars.style.display = ''; this.log.style.display = ''; this.canvas.style.display = '';
  this.logLines = [];
  this.log.innerHTML = '';
};

DUN.UI.prototype.showPause = function (info) {
  document.getElementById('dunPauseInfo').textContent = info || '';
  G3.ui.show(this.pause, true);
};

DUN.UI.prototype.showDead = function (text, score, best) {
  document.getElementById('dunDeadText').textContent = text;
  document.getElementById('dunDeadScore').textContent = 'SCORE ' + score + (best ? '  ·  BEST ' + best : '');
  G3.ui.show(this.dead, true);
  G3.ui.show(this.pause, false);
  G3.ui.show(this.inv, false);
  this.hud.style.display = 'none'; this.bars.style.display = 'none'; this.log.style.display = 'none'; this.canvas.style.display = 'none';
};

DUN.UI.prototype.addLog = function (text, col) {
  this.logLines.push({ t: text, c: col || '#e6eaf2', life: 6 });
  if (this.logLines.length > 5) this.logLines.shift();
  this.log.innerHTML = this.logLines.map(l => '<div style="color:' + l.c + '">' + l.t + '</div>').join('');
};

// Each frame: decay the log and damage flash, refresh the bars and spells, and redraw the minimap.
DUN.UI.prototype.frame = function (dt) {
  const g = this.g, p = g.player;
  if (!p || g.state === 'title') return;
  // Log lines age out.
  let changed = false;
  for (const l of this.logLines) l.life -= dt;
  if (this.logLines.some(l => l.life <= 0)) {
    this.logLines = this.logLines.filter(l => l.life > 0);
    changed = true;
  }
  if (changed) this.log.innerHTML = this.logLines.map(l => '<div style="color:' + l.c + ';opacity:' + Math.min(1, l.life) + '">' + l.t + '</div>').join('');
  this.flashEl.style.opacity = String(Math.min(1, g.flash * 1.5));
  this.mapT -= dt;
  if (this.mapT > 0 && !changed) return;
  this.mapT = 0.1;
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  const bar = (id, f) => { const el = document.getElementById(id); if (el) el.style.width = G3.clamp(f, 0, 1) * 100 + '%'; };
  bar('dunHpF', p.hp / p.maxHp); set('dunHpT', Math.ceil(p.hp) + '/' + p.maxHp);
  bar('dunMpF', p.mp / Math.max(1, p.maxMp)); set('dunMpT', Math.floor(p.mp) + '/' + p.maxMp);
  const need = p.xpNeed();
  bar('dunXpF', p.xp / need); set('dunXpT', 'LV ' + p.lvl);
  const cd = (id, v, label) => { const el = document.getElementById(id); if (el) el.className = v > 0 ? 'cd' : ''; };
  cd('spF', p.mp < 6 || g.player.spellCd.fire > 0 ? 1 : 0);
  cd('spR', p.mp < 8 || g.player.spellCd.heal > 0 ? 1 : 0);
  cd('spT', p.mp < 5 || g.player.spellCd.blink > 0 ? 1 : 0);
  const wname = p.eq.weapon ? p.eq.weapon.name : 'Fists';
  const aname = p.eq.armor ? p.eq.armor.name : 'None';
  this.hud.innerHTML = '<div class="big">FLOOR ' + g.depth + '</div>' +
    '<div>Level ' + p.lvl + ' · Gold ' + p.gold + ' · Kills ' + p.kills + '</div>' +
    '<div>Weapon: ' + (p.eq.weapon ? DUN.itemLabel(p.eq.weapon) : wname) + '</div>' +
    '<div>Armour: ' + (p.eq.armor ? DUN.itemLabel(p.eq.armor) : aname) + ' · Defence ' + Math.round(p.defence()) + '</div>' +
    '<div>Potions: ' + g.countPotions('heal') + ' health · ' + g.countPotions('mana') + ' mana</div>' +
    this.buffLine(p);
  this.drawMinimap();
};

// Minimap: seen cells, the stairs if seen, floor items, monsters in view, and the player.
DUN.UI.prototype.buffLine = function (p) {
  const parts = Object.keys(p.buffs || {}).map(k => '<span style="color:' + DUN.BUFFS[k].col + '">' + DUN.BUFFS[k].name + ' ' + Math.ceil(p.buffs[k]) + 's</span>');
  if (p.poison) parts.push('<span style="color:#9bff6b">Poisoned ' + Math.ceil(p.poison.t) + 's</span>');
  return parts.length ? '<div>' + parts.join(' · ') + '</div>' : '';
};

DUN.UI.prototype.drawMinimap = function () {
  const g = this.g, p = g.player, m = g.map, c = this.mctx;
  if (!m) return;
  const W = this.canvas.width, H = this.canvas.height;
  const cell = this.mapBig ? 6 : 3;
  const span = Math.floor(W / cell);
  const pc = m.cellOf(p.x, p.z);
  const ox = pc[0] - Math.floor(span / 2), oy = pc[1] - Math.floor(span / 2);
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  for (let j = 0; j < span; j++) for (let i = 0; i < span; i++) {
    const x = ox + i, y = oy + j;
    if (x < 0 || y < 0 || x >= m.w || y >= m.h) continue;
    if (!m.seen[m.idx(x, y)]) continue;
    const t = m.at(x, y);
    c.fillStyle = t === DUN.T.ROCK ? '#3a342e' : t === DUN.T.STAIRS ? '#2fbf55' : t === DUN.T.TRAP ? '#8a3a3a' : '#8c8478';
    c.fillRect(i * cell, j * cell, cell, cell);
  }
  const at = (x, z) => {
    const cc = m.cellOf(x, z);
    return [(cc[0] - ox) * cell + cell / 2, (cc[1] - oy) * cell + cell / 2];
  };
  for (const it of g.floorItems) {
    if (it.taken || !m.seen[m.idx(...m.cellOf(it.x, it.z))]) continue;
    const q = at(it.x, it.z);
    c.fillStyle = it.it.cat === 'gold' ? '#ffd23a' : it.it.col;
    c.fillRect(q[0] - 1.5, q[1] - 1.5, 3, 3);
  }
  for (const mo of g.monsters) {
    if (!mo.alive) continue;
    if (!m.seen[m.idx(...m.cellOf(mo.x, mo.z))]) continue;
    const q = at(mo.x, mo.z);
    c.fillStyle = mo.def.boss ? '#ff2b2b' : '#ff7a7a';
    c.beginPath(); c.arc(q[0], q[1], mo.def.boss ? 3.5 : 2.2, 0, Math.PI * 2); c.fill();
  }
  const q = at(p.x, p.z);
  c.fillStyle = '#7dff8a';
  c.beginPath(); c.arc(q[0], q[1], 3, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#7dff8a'; c.lineWidth = 1.5;
  const f = p.fwd();
  c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(q[0] + f.x * 9, q[1] + f.z * 9); c.stroke();
  this.canvas.style.width = (this.mapBig ? 260 : 170) + 'px';
};

// Inventory and equipment panel. Rebuilt from the player state whenever it opens or changes.
DUN.UI.prototype.renderInventory = function () {
  const g = this.g, p = g.player;
  const body = document.getElementById('dunInvBody');
  const row = (label, it, slot) => {
    const d = document.createElement('div');
    d.className = 'slot';
    const info = document.createElement('div');
    info.innerHTML = '<b style="color:' + (it ? it.col : '#7a8496') + '">' + label + (it ? ' ' : '') + (it ? (it.name) : '—') + '</b>' + (it ? '<small>' + DUN.describe(it) + '</small>' : '');
    d.appendChild(info);
    if (it && slot) {
      const b = document.createElement('button');
      b.className = 'dr'; b.textContent = 'Unequip';
      b.onclick = () => { g.unequipSlot(slot); };
      d.appendChild(b);
    }
    return d;
  };
  body.innerHTML = '';
  const h = document.createElement('h2'); h.textContent = 'INVENTORY';
  body.appendChild(h);
  const stats = document.createElement('div');
  stats.className = 'dun-stats';
  stats.innerHTML = '<div>Level ' + p.lvl + '</div><div>XP ' + p.xp + ' / ' + p.xpNeed() + '</div>' +
    '<div>Strength ' + p.str + '</div><div>Dexterity ' + p.dexTotal + '</div>' +
    '<div>Intellect ' + p.int + '</div><div>Gold ' + p.gold + '</div>' +
    '<div>Attack ' + (p.eq.weapon ? p.eq.weapon.dmg.join('-') : '2-4') + ' +' + Math.round(p.str * 0.4) + '</div><div>Defence ' + Math.round(p.defence()) + '</div>';
  body.appendChild(stats);
  body.appendChild(row('Weapon:', p.eq.weapon, 'weapon'));
  body.appendChild(row('Armour:', p.eq.armor, 'armor'));
  body.appendChild(row('Ring:', p.eq.ring, 'ring'));
  const sub = document.createElement('h2');
  sub.style.fontSize = '20px'; sub.style.marginTop = '12px';
  sub.textContent = 'PACK (' + p.inv.length + '/18)';
  body.appendChild(sub);
  if (!p.inv.length) {
    const e = document.createElement('p'); e.style.color = '#9aa6b8'; e.textContent = 'Nothing carried.';
    body.appendChild(e);
  }
  p.inv.forEach((it, i) => {
    const d = document.createElement('div');
    d.className = 'slot';
    const info = document.createElement('div');
    info.innerHTML = '<b style="color:' + it.col + '">' + it.name + '</b><small>' + DUN.describe(it) + '</small>';
    d.appendChild(info);
    const wrap = document.createElement('div');
    const act = document.createElement('button');
    if (it.cat === 'potion' || it.cat === 'scroll') { act.textContent = 'Use'; act.onclick = () => g.useItem(i); }
    else { act.textContent = 'Equip'; act.onclick = () => g.equipItem(i); }
    wrap.appendChild(act);
    const dr = document.createElement('button');
    dr.className = 'dr'; dr.textContent = 'Drop';
    dr.onclick = () => g.dropFromPack(i);
    wrap.appendChild(dr);
    d.appendChild(wrap);
    body.appendChild(d);
  });
  const close = document.createElement('button');
  close.className = 'g3-btn'; close.style.marginTop = '14px'; close.style.display = 'block';
  close.textContent = 'CLOSE';
  close.onclick = () => g.closeInventory();
  body.appendChild(close);
};
