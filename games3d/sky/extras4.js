/* ==========================================================================
   SKY PATROL — extras4.js
   Battle flow: enemy formations (a pincer from two sides, or a line astern),
   a contrail behind afterburning aircraft, the wave-clear bonus and hull heal,
   an objectives panel for the radar towers, and the sound toggle.
   ========================================================================== */

var SKYW = window.SKYW = {};

// Spawns a formation around the player: 'pincer' from two sides, or 'line' astern.
SKYW.formation = function (kind, count, spawnFn) {
  const out = [];
  if (kind === 'pincer') {
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      out.push(spawnFn(1300 + Math.random() * 200, 140 + Math.random() * 120, side));
    }
  } else {
    for (let i = 0; i < count; i++) out.push(spawnFn(1350 + i * 90, 160, 0));
  }
  return out;
};

// Contrails behind afterburning planes: thin white puffs at the tail.
SKYW.contrail = function (combat, plane, dt) {
  if (!plane.flameOn || plane.dead) return;
  plane.trailT = (plane.trailT || 0) - dt;
  if (plane.trailT <= 0) {
    plane.trailT = 0.05;
    combat.puff(plane.pos.clone().addScaledVector(plane.forward(), -10), 1.6, 0.9);
  }
};

// Wave clear bonus and a hull top-up for the player.
SKYW.waveBonus = function (wave) { return 200 + wave * 60; };

// Objectives panel: radar towers left, and the wave count.
SKYW.Objectives = function () {
  this.el = document.createElement('div');
  this.el.className = 'g3-hud';
  this.el.style.cssText = 'left:16px;top:86px;font-size:15px;line-height:1.5;text-shadow:0 2px 6px #000;color:#cfe7ff';
  document.body.appendChild(this.el);
};
SKYW.Objectives.prototype.update = function (mode, radars, wave, cleared) {
  if (mode === 'waves') {
    this.el.textContent = 'OBJECTIVE: destroy the radar towers (' + radars + ' left)  ·  wave ' + wave + (cleared ? '  ·  cleared' : '');
  } else this.el.textContent = 'OBJECTIVE: fly the ring course';
};

// Sound toggle: mutes and unmutes all the synthesized sound.
SKYW.toggleSound = function (btn) {
  const on = !(G3.audio.master && G3.audio.master.gain.value === 0);
  if (G3.audio.master) G3.audio.master.gain.value = on ? 0 : 0.55;
  btn.textContent = on ? 'SOUND: OFF' : 'SOUND: ON';
};
