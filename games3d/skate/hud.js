/* ==========================================================================
   SKATE PARK — hud.js
   Overlay for the skate park: the timer, score, combo, challenges, the
   manual balance meter, trick popups, the coach's hints and the minimap over
   the view; and the welcome card, title screen (modes, boards, options,
   trophies, history), photo-mode overlay and the results card.
   ========================================================================== */

SK.HUD = function (game) {
  this.g = game;
  this.popups = [];
  this.hintDefault = 'W/S push and flip · A/D steer and spin · Space ollie and jump · Q/E roll · hold S to manual · C camera · P photo';
  this.hintT = 0;
  G3.ui.base();
  G3.ui.css(`
    #skStats{left:14px;top:12px;font:800 15px Arial,sans-serif;color:#f4f7ff;line-height:1.5;min-width:230px}
    #skStats .time{font:900 34px Impact,Arial,sans-serif;color:#ffd23a;letter-spacing:1px}
    #skStats .score{font:900 30px Impact,Arial,sans-serif;color:#7dff8a}
    #skStats .combo{font:900 20px Impact,Arial,sans-serif;color:#ff8a4d}
    #skChal{right:12px;top:12px;width:250px;font:700 13px Arial,sans-serif;color:#e6eaf2;text-align:left}
    #skChal .card{background:#0009;border-radius:8px;padding:7px 10px;margin-bottom:6px}
    #skChal .done{color:#7dff8a}
    #skChal .title{font:900 14px Impact,Arial,sans-serif;letter-spacing:1px;color:#ffd23a;margin-bottom:4px}
    #skPop{left:50%;top:26%;transform:translateX(-50%);text-align:center;pointer-events:none;font:900 36px Impact,Arial,sans-serif;text-shadow:0 3px 0 #000,0 0 12px #000;white-space:nowrap}
    #skPop div{margin:2px 0;transition:opacity .5s}
    #skHint{left:50%;bottom:14px;transform:translateX(-50%);font:700 14px Arial,sans-serif;color:#e6eaf2;background:#0008;padding:6px 12px;border-radius:8px;max-width:min(760px,92vw);text-align:center}
    #skMeter{left:50%;bottom:62px;transform:translateX(-50%);width:min(340px,80vw)}
    #skMeter .g3-bar>div{background:linear-gradient(90deg,#ffb13b,#ff8a4d)}
    #skBal{left:50%;bottom:86px;transform:translateX(-50%);width:min(280px,70vw);font:800 12px Arial,sans-serif;color:#9bd8ff;text-align:center}
    #skBal .g3-bar{position:relative}
    #skBal .mid{position:absolute;left:50%;top:-4px;width:2px;height:16px;background:#fff}
    #skBal .dot{position:absolute;top:-2px;width:12px;height:12px;margin-left:-6px;background:#7dff8a;border-radius:50%}
    #skMap{left:14px;bottom:14px;border:2px solid #fff3;border-radius:8px;background:#000}
    #skPhoto{left:50%;top:14px;transform:translateX(-50%);font:900 18px Impact,Arial,sans-serif;color:#ffd23a;letter-spacing:2px;background:#0008;padding:6px 14px;border-radius:8px}
    .sk-card{max-width:660px;width:100%;background:#0f1622;border:2px solid #39e6c3;border-radius:14px;padding:16px 20px;box-sizing:border-box;text-align:center;max-height:94vh;overflow-y:auto}
    .sk-card h2{margin:0 0 6px;font:900 34px Impact,Arial,sans-serif;color:#39e6c3}
    .sk-card p{color:#cfd8e6;font-size:16px;margin:8px 0;line-height:1.45}
    .sk-stats{display:grid;grid-template-columns:1fr 1fr;gap:4px 18px;font-size:16px;color:#e6eaf2;text-align:left;margin:10px auto;max-width:380px}
    .sk-chal{text-align:left;font-size:15px;color:#cfd8e6;margin:4px 0}
    .sk-chal.done{color:#7dff8a}
    .sk-book{width:100%;border-collapse:collapse;margin:8px 0;font-size:14px;color:#e6eaf2}
    .sk-book td,.sk-book th{border-bottom:1px solid #fff2;padding:4px 6px;text-align:left}
    .sk-book th{color:#9aa6b8;font-weight:700}
    .sk-pick{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin:8px 0;align-items:center}
    .sk-pick button{background:#1c2636;color:#e6eaf2;border:2px solid #39e6c3;border-radius:8px;padding:6px 12px;font:800 13px Arial,sans-serif;cursor:pointer}
    .sk-pick button.on{background:#39e6c3;color:#06201a}
    .sk-swatch{width:26px;height:26px;border-radius:6px;border:2px solid #fff8;cursor:pointer;display:inline-block}
    .sk-swatch.on{border-color:#ffd23a;box-shadow:0 0 0 2px #ffd23a}
    .sk-trophy{display:inline-block;background:#1c2636;border:1px solid #ffd23a66;border-radius:8px;padding:6px 9px;margin:3px;font-size:13px;color:#e6eaf2;text-align:left;width:200px;box-sizing:border-box}
    .sk-trophy.on{border-color:#ffd23a;color:#ffd23a}
    #skTitle{justify-content:flex-start;overflow-y:auto;padding-top:18px;padding-bottom:30px}
  `);
  this.stats = G3.ui.hud('skStats', '', '');
  this.stats.id = 'skStats';
  this.stats.className = 'g3-hud';
  this.chal = G3.ui.hud('skChal', '', '');
  this.chal.id = 'skChal';
  this.chal.className = 'g3-hud';
  this.pop = G3.ui.hud('skPop', '', '');
  this.pop.id = 'skPop';
  this.pop.className = 'g3-hud';
  this.hint = G3.ui.hud('skHint', '', this.hintDefault);
  this.hint.id = 'skHint';
  this.hint.className = 'g3-hud';
  this.meter = G3.ui.hud('skMeter', '', '<div class="g3-bar"><div id="skMeterF" style="width:0%"></div></div>');
  this.meter.id = 'skMeter';
  this.meter.className = 'g3-hud';
  this.balance = G3.ui.hud('skBal', '', '');
  this.balance.id = 'skBal';
  this.balance.className = 'g3-hud';
  this.photo = G3.ui.hud('skPhoto', '', 'PHOTO MODE · drag to orbit · wheel to zoom · P to exit');
  this.photo.id = 'skPhoto';
  this.photo.className = 'g3-hud';
  this.mapCanvas = document.createElement('canvas');
  this.mapCanvas.id = 'skMap';
  this.mapCanvas.width = 150; this.mapCanvas.height = 150;
  this.mapCanvas.style.cssText = 'position:fixed;left:14px;bottom:14px;border:2px solid #fff3;border-radius:8px;background:#000;z-index:9;pointer-events:none';
  document.body.appendChild(this.mapCanvas);
  this.setPlayUI(false);
  this.buildScreens();
};

SK.HUD.prototype.buildScreens = function () {
  const g = this.g;
  this.welcome = G3.ui.screen('skWelcome', `
    <h1>SKATE PARK</h1>
    <p>Welcome to the park. Nobody is grading you here except the clock and the crowd.</p>
    <p>Start with a push (W) and a steer (A/D). Press Space to ollie off the quarter pipe, then flip in the air with W and S. Land it level and the combo grows. Bail, and it breaks.</p>
    <p>Turn the coach hints on or off from the menu at any time. Practice mode has a coach that talks you through the park.</p>
    <button class="g3-btn" id="skWelcomeGo">LET'S SKATE</button>`);
  document.getElementById('skWelcomeGo').onclick = () => g.welcomed();
  this.title = G3.ui.screen('skTitle', `
    <h1>SKATE PARK</h1>
    <p id="skModeDesc"></p>
    <div class="sk-pick" id="skModes"></div>
    <div class="keys">
      <b>W / S</b><span>Push and brake. In the air, W flips forward and S flips back. On the ground, hold S to manual</span>
      <b>A / D</b><span>Steer. In the air, spin left and right</span>
      <b>Q / E</b><span>Kickflip and heelflip in the air</span>
      <b>Space</b><span>Ollie. On a rail, press it to jump off</span>
      <b>C / P</b><span>Change the camera. P opens photo mode</span>
      <b>Rails</b><span>Drop onto a rail while rolling along it to grind</span>
    </div>
    <div class="sk-pick" id="skBoards"></div>
    <div class="sk-pick" id="skOpts"></div>
    <div class="stat" id="skBestLine"></div>
    <div id="skProgress"></div>
    <div class="sk-pick" id="skWall" style="max-width:600px;margin:0 auto"></div>
    <button class="g3-btn" id="skStart">RIDE</button>
    <button class="g3-btn" id="skGuideBtn" style="background:#39e6c3">TRICK GUIDE</button>`);
  document.getElementById('skGuideBtn').onclick = () => g.openGuide();
  document.getElementById('skStart').onclick = () => g.startRun();
  this.result = G3.ui.screen('skResult', '<div class="sk-card" id="skResultBody"></div>');
  this.pause = G3.ui.screen('skPause', `
    <h2>PAUSED</h2>
    <button class="g3-btn" id="skResume">RESUME</button>
    <button class="g3-btn" style="background:#ff8a4d;box-shadow:0 6px 0 #b0543a" id="skQuit">END SESSION</button>`);
  document.getElementById('skResume').onclick = () => g.resumeSession();
  document.getElementById('skQuit').onclick = () => g.endRun();
  this.guide = G3.ui.screen('skGuide', `
    <div class="sk-card">
      <h2>TRICK GUIDE</h2>
      <table class="sk-book">
        <tr><th>Trick</th><th>How</th><th>Points</th></tr>
        <tr><td>Ollie</td><td>Space on the ground</td><td>40 base</td></tr>
        <tr><td>Shuvit 180 / 360</td><td>Hold A or D in the air</td><td>100 / 200</td></tr>
        <tr><td>Front / Back Flip</td><td>Hold W or S in the air</td><td>250 per 360</td></tr>
        <tr><td>Kickflip / Heelflip</td><td>Hold Q or E in the air</td><td>120 per 180</td></tr>
        <tr><td>Fakie</td><td>Any trick landed riding backwards</td><td>same as the trick</td></tr>
        <tr><td>Grind</td><td>Drop onto a rail while rolling along it</td><td>30 + 35 per second</td></tr>
        <tr><td>Manual</td><td>Hold S on the ground at speed</td><td>14 per second</td></tr>
        <tr><td>Rail link</td><td>Trick within 1.6s of a grind</td><td>+60</td></tr>
      </table>
      <p>Landing level makes a trick clean and raises the combo. The multiplier goes up to x3.5 at combo 10. A bail breaks the combo, and eight quiet seconds let it drain.</p>
      <button class="g3-btn" id="skGuideClose">BACK</button>
    </div>`);
  document.getElementById('skGuideClose').onclick = () => this.showGuide(false);
};

SK.HUD.prototype.showPause = function (on) { G3.ui.show(this.pause, on); };
SK.HUD.prototype.showGuide = function (on) {
  G3.ui.show(this.guide, on);
  G3.ui.show(this.title, !on);
};

// Title pickers: modes, boards, options, best score, trophies, lifetime totals and recent scores.
SK.HUD.prototype.renderPickers = function (info) {
  const g = this.g;
  const modes = document.getElementById('skModes');
  modes.innerHTML = '';
  for (const key of SK.MODE_ORDER) {
    const b = document.createElement('button');
    const t = SK.MODES[key].time;
    b.textContent = SK.MODES[key].name + ' · ' + (t >= 120 ? Math.round(t / 60) + ' min' : t + 's');
    b.className = key === info.mode ? 'on' : '';
    b.onclick = () => g.pickMode(key);
    modes.appendChild(b);
  }
  document.getElementById('skModeDesc').textContent = SK.MODES[info.mode].desc;
  const boards = document.getElementById('skBoards');
  boards.innerHTML = '';
  SK.BOARDS.forEach((bd, i) => {
    const s = document.createElement('span');
    s.className = 'sk-swatch' + (i === info.boardIdx ? ' on' : '');
    s.style.background = '#' + bd.deck.toString(16).padStart(6, '0');
    s.title = bd.name;
    s.onclick = () => g.pickBoard(i);
    boards.appendChild(s);
  });
  const tag = document.createElement('span');
  tag.style.cssText = 'color:#9aa6b8;font-size:13px';
  tag.textContent = 'Board: ' + SK.BOARDS[info.boardIdx].name;
  boards.appendChild(tag);
  const opts = document.getElementById('skOpts');
  opts.innerHTML = '';
  const mk = (label, key) => {
    const b = document.createElement('button');
    b.className = info.opts[key] ? 'on' : '';
    b.textContent = label + ': ' + (info.opts[key] ? 'On' : 'Off');
    b.onclick = () => g.toggleOption(key);
    opts.appendChild(b);
  };
  mk('Sound', 'sound');
  mk('Coach hints', 'hints');
  const reset = document.createElement('button');
  reset.textContent = this.resetArmed ? 'Really reset progress?' : 'Reset progress';
  reset.onclick = () => {
    if (!this.resetArmed) { this.resetArmed = true; this.g.hud.renderPickers(info); return; }
    this.resetArmed = false;
    SK.resetProgress();
    this.g.hud.renderPickers(Object.assign({}, this.g.titleInfo()));
  };
  opts.appendChild(reset);
  document.getElementById('skBestLine').textContent = 'BEST FREESTYLE / QUICKFIRE SCORE ' + (info.best || 0);
  const life = info.life;
  const hist = info.history.length ? info.history.map(h => h.s + ' ' + (h.m === 'quickfire' ? 'QF' : 'FS')).join(' · ') : 'No scores yet';
  document.getElementById('skWall').innerHTML = SK.trophyWallHTML(info.have || []);
  const best = life.bestTrick ? 'Best trick ever: ' + life.bestTrick + ' (' + life.bestTrickPts + ')' : 'No tricks landed yet';
  document.getElementById('skProgress').innerHTML = '<p style="font-size:14px;color:#ffd23a">' + best + '</p>' +
    '<p style="font-size:14px;color:#9aa6b8">Trophies ' + info.trophies + ' / ' + info.totalTrophies + ' · Sessions ' + life.runs + ' · Clean tricks ' + life.clean + ' · Grind ' + Math.round(life.grindT) + 's · Manual ' + Math.round(life.manualT) + 's</p>' +
    '<p style="font-size:13px;color:#6f7d92">Recent: ' + hist + '</p>';
};

SK.HUD.prototype.showWelcome = function () {
  G3.ui.show(this.title, false);
  G3.ui.show(this.result, false);
  G3.ui.show(this.welcome, true);
  this.setPlayUI(false);
};

SK.HUD.prototype.setPlayUI = function (on) {
  const d = on ? '' : 'none';
  this.stats.style.display = d;
  this.chal.style.display = d;
  this.pop.style.display = d;
  this.hint.style.display = d;
  this.meter.style.display = d;
  this.balance.style.display = d;
  this.mapCanvas.style.display = d;
};

SK.HUD.prototype.showTitle = function (info) {
  this.renderPickers(info);
  G3.ui.show(this.welcome, false);
  G3.ui.show(this.title, true);
  G3.ui.show(this.result, false);
  this.setPlayUI(false);
  this.photo.style.display = 'none';
};

SK.HUD.prototype.showPlay = function () {
  G3.ui.show(this.title, false);
  G3.ui.show(this.result, false);
  this.setPlayUI(true);
  this.popups = [];
  this.pop.innerHTML = '';
  this.hintT = 0;
  this.hint.textContent = this.g.opts.hints ? this.hintDefault : '';
};

SK.HUD.prototype.showPhoto = function (on) {
  this.photo.style.display = on ? '' : 'none';
  this.stats.style.display = on ? 'none' : '';
  this.chal.style.display = on ? 'none' : '';
  this.hint.style.display = on ? 'none' : '';
  this.meter.style.display = on ? 'none' : '';
  this.balance.style.display = 'none';
  this.pop.style.display = on ? 'none' : '';
};

SK.HUD.prototype.popup = function (text, col) {
  this.popups.push({ t: text, c: col, life: 1.4 });
  if (this.popups.length > 4) this.popups.shift();
  this.renderPopups();
};

SK.HUD.prototype.renderPopups = function () {
  this.pop.innerHTML = this.popups.map(p => '<div style="color:' + p.c + ';opacity:' + Math.min(1, p.life) + '">' + p.t + '</div>').join('');
};

// Shows a coach tip for a few seconds, then returns the default controls line.
SK.HUD.prototype.setHint = function (text) {
  this.hint.textContent = text;
  this.hintT = 7;
};

// Per-frame HUD: timer, score, combo, the challenge list, the manual balance and the speed meter.
SK.HUD.prototype.frame = function (dt, d) {
  for (const p of this.popups) p.life -= dt;
  if (this.popups.length) {
    this.popups = this.popups.filter(p => p.life > 0);
    this.renderPopups();
  }
  if (this.hintT > 0) {
    this.hintT -= dt;
    if (this.hintT <= 0) this.hint.textContent = this.g.opts.hints ? this.hintDefault : '';
  }
  const mult = SK.comboMult(d.combo);
  const band = SK.comboBand(d.combo);
  const modeName = SK.MODES[d.mode] ? SK.MODES[d.mode].name : '';
  this.stats.innerHTML = '<div style="color:#9aa6b8;font-size:12px">' + modeName.toUpperCase() + '</div>' +
    '<div class="time">' + Math.max(0, Math.ceil(d.timeLeft)) + 's</div>' +
    '<div class="score">' + d.score + '</div>' +
    '<div class="combo">' + (d.combo > 0 ? (band ? band + ' ' : '') + 'COMBO ' + d.combo + ' · x' + mult : 'No combo') + '</div>' +
    '<div style="color:#9aa6b8">Best ' + d.best + ' · Clean ' + d.clean + ' · Bails ' + d.bails + '</div>' +
    (d.grinding ? '<div style="color:#ffd23a">GRINDING</div>' : '') +
    (d.manualOn ? '<div style="color:#9bd8ff">MANUAL ' + d.manualT.toFixed(1) + 's</div>' : '') +
    (d.airborne ? '<div style="color:#9bd8ff">In the air ' + d.airT.toFixed(1) + 's</div>' : '') +
    '<div style="color:#6f7d92;font-size:12px">Camera: ' + d.camName + '</div>';
  if (d.challenges && d.challenges.length) {
    const rows = d.challenges.map(c => '<div class="card' + (c.done ? ' done' : '') + '">' + (c.done ? '✔ ' : '○ ') + c.text + ' · +' + c.bonus + '</div>').join('');
    this.chal.innerHTML = '<div class="title">CHALLENGES</div>' + rows;
    this.chal.style.display = '';
  } else {
    this.chal.style.display = 'none';
  }
  const f = document.getElementById('skMeterF');
  if (f) f.style.width = G3.clamp(Math.abs(d.speed) / SK.MAX_SPD, 0, 1) * 100 + '%';
  // Balance meter: the dot shows where the board sits between the two sides.
  if (d.manualOn) {
    const pos = 50 + G3.clamp(d.bal, -1, 1) * 46;
    this.balance.innerHTML = 'BALANCE<div class="g3-bar" style="margin-top:4px"><div class="mid"></div><div class="dot" style="left:' + pos + '%"></div></div>';
    this.balance.style.display = '';
  } else {
    this.balance.style.display = 'none';
  }
};

// Results card: score, stats, challenges, trophies unlocked, the trick book and history.
SK.HUD.prototype.showResult = function (r) {
  const body = document.getElementById('skResultBody');
  const done = r.challenges.filter(c => c.done).length;
  const rows = r.book.map(t => '<tr><td>' + t.name + '</td><td>' + t.clean + '</td><td>' + t.fail + '</td><td>' + t.best + '</td></tr>').join('');
  const unlocked = r.unlocked.length
    ? '<p style="color:#ffd23a">Trophy unlocked: ' + r.unlocked.map(t => t.name).join(', ') + '</p>'
    : '';
  const hist = r.history.length ? r.history.map(h => h.s).join(' · ') : '—';
  body.innerHTML = '<h2>TIME UP</h2>' +
    '<div style="color:#9aa6b8;font-size:14px">' + r.modeName + (r.scored ? '' : ' · practice, not on the leaderboard') + '</div>' +
    '<div style="font:900 52px Impact,Arial,sans-serif;color:#7dff8a;margin:6px 0">' + r.score + '</div>' +
    unlocked +
    '<div class="sk-stats">' +
    '<div>Best trick</div><div>' + r.bestTrick + '</div>' +
    '<div>Best combo</div><div>x' + r.bestCombo + '</div>' +
    '<div>Clean tricks</div><div>' + r.clean + '</div>' +
    '<div>Bails</div><div>' + r.bails + '</div>' +
    '<div>Grind time</div><div>' + r.grindT.toFixed(1) + 's</div>' +
    '<div>Manual time</div><div>' + r.manualT.toFixed(1) + 's</div>' +
    '<div>Longest air</div><div>' + r.longAir.toFixed(1) + 's</div>' +
    '<div>Challenges</div><div>' + done + ' / ' + r.challenges.length + '</div>' +
    '<div>Best score</div><div>' + r.best + '</div>' +
    '</div>' +
    (rows ? '<table class="sk-book"><tr><th>Trick</th><th>Clean</th><th>Bailed</th><th>Best</th></tr>' + rows + '</table>' : '<p style="color:#9aa6b8">No tricks landed this session.</p>') +
    r.challenges.map(c => '<div class="sk-chal' + (c.done ? ' done' : '') + '">' + (c.done ? '✔ ' : '○ ') + c.text + '</div>').join('') +
    '<p style="font-size:13px;color:#6f7d92">Recent scores: ' + hist + '</p>' +
    '<button class="g3-btn" id="skAgain" style="margin-top:12px">RIDE AGAIN</button>' +
    '<button class="g3-btn" id="skMenu" style="background:#39e6c3;margin-top:12px">MENU</button>';
  document.getElementById('skAgain').onclick = () => this.g.startRun();
  document.getElementById('skMenu').onclick = () => this.g.toMenu();
  G3.ui.show(this.result, true);
  this.setPlayUI(false);
};
