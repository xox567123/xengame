/* ==========================================================================
   SKY PATROL — extras5.js
   Finishing touches: a combo multiplier for quick kills, a low-altitude
   warning above the terrain, a gunsight pipper that shows where your guns will
   hit, radio chatter during the battle, and enemy pairs that fly as a section.
   ========================================================================== */

var SKYV = window.SKYV = {};

SKYV.Combo = function () { this.count = 0; this.t = 0; this.mult = 1; };
SKYV.Combo.prototype.kill = function () {
  this.count++;
  this.t = 10;
  this.mult = Math.min(5, 1 + Math.floor(this.count / 2) * 0.5);
  return this.mult;
};
SKYV.Combo.prototype.update = function (dt) {
  if (this.t > 0) { this.t -= dt; if (this.t <= 0) { this.count = 0; this.mult = 1; } }
};

// Warns when the aircraft is flying too low over the terrain.
SKYV.lowAlt = function (player, terrain) {
  const agl = player.pos.y - terrain.heightAt(player.pos.x, player.pos.z);
  return !player.dead && agl < 60 && player.vel.y < 0 ? Math.round(agl) : -1;
};

// Gunsight pipper: where a bullet from the nose would be at range.
SKYV.pipper = function (g, player, camera, w, h) {
  const p = player.pos.clone().addScaledVector(player.forward(), 600).project(camera);
  if (p.z > 1) return;
  const x = (p.x + 1) / 2 * w, y = (1 - p.y) / 2 * h;
  g.strokeStyle = 'rgba(190,255,220,0.9)';
  g.lineWidth = 2;
  g.beginPath(); g.arc(x, y, 12, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x + 4, y); g.moveTo(x, y - 4); g.lineTo(x, y + 4); g.stroke();
};

// Radio chatter: short lines when something happens.
SKYV.radio = {
  kill: ['Good kill!', 'Splash one!', 'Bandit down.', 'Target destroyed.'],
  wave: ['New bandits on radar.', 'Stay sharp, pilot.', 'Here they come again.'],
  tower: ['Radar tower neutralised.', 'Air defence is silent.'],
  low: ['Pull up, pull up!', 'Too low!'],
  storm: ['Visibility dropping, fly by the instruments.', 'Gusts on the nose, hold your line.'],
  hull: ['Hull critical, head for a repair crate!', 'We are losing hull, break off!'],
  win: ['Course complete, nicely flown.', 'Every ring. Outstanding.', 'Back to base, pilot.']
};
SKYV.say = function (kind) { const l = SKYV.radio[kind]; return l[Math.floor(Math.random() * l.length)]; };

// Enemy pairs: the second jet of a pair takes position on the first.
SKYV.pairs = function (enemies) {
  for (let i = 0; i + 1 < enemies.length; i += 2) {
    const lead = enemies[i], wing = enemies[i + 1];
    if (lead.dead || wing.dead) { wing.pairLead = null; continue; }
    wing.pairLead = lead;
  }
};
