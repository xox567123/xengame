/* ==========================================================================
   SKY PATROL — extras7.js
   Information for the pilot: a kill feed that lists the last few kills, a
   scoreboard on the pause screen, a live accuracy readout and a damage
   report on the results screen.
   ========================================================================== */

var SKYF = window.SKYF = {};

SKYF.Feed = function () {
  this.items = [];
  this.el = document.createElement('div');
  this.el.className = 'g3-hud';
  this.el.style.cssText = 'right:16px;top:150px;text-align:right;font-size:14px;line-height:1.6;text-shadow:0 2px 6px #000;color:#ffd7a1;max-width:300px';
  document.body.appendChild(this.el);
};
SKYF.Feed.prototype.add = function (text) {
  this.items.unshift({ text: text, t: 6 });
  if (this.items.length > 5) this.items.pop();
};
SKYF.Feed.prototype.update = function (dt) {
  for (const it of this.items) it.t -= dt;
  this.items = this.items.filter(it => it.t > 0);
  this.el.innerHTML = this.items.map(it => '<div style="opacity:' + Math.min(1, it.t / 2).toFixed(2) + '">' + it.text + '</div>').join('');
};

// Scoreboard shown on the pause screen.
SKYF.scoreboard = function (g) {
  const acc = g.stats.shots ? Math.round(g.stats.hits / g.stats.shots * 100) : 0;
  return 'Score ' + Math.round(g.score).toLocaleString() + ' · kills ' + g.kills + ' · wave ' + g.wave + ' · accuracy ' + acc + '% · missiles left ' + g.missiles + ' · flares ' + g.flareCharges;
};

// Damage report on the results screen: where the hits came from.
SKYF.damageReport = function (run) {
  const parts = [];
  if (run.missileKills) parts.push(run.missileKills + ' by missile');
  if (run.bomberKills) parts.push(run.bomberKills + ' bombers');
  if (run.radarKills) parts.push(run.radarKills + ' radar towers');
  return parts.length ? 'Destroyed: ' + parts.join(', ') : 'No missile or bomber kills this flight';
};
