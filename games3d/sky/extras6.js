/* ==========================================================================
   SKY PATROL — extras6.js
   Command and envelope: wingmen obey orders (1 = attack, 2 = hold formation),
   enemies break hard when a missile lock is on them, and thin air above the
   service ceiling costs thrust, so high climbs need speed.
   ========================================================================== */

var SKYU = window.SKYU = {};

SKYU.ceilingFactor = function (plane) {
  const over = plane.pos.y - 2200;
  return over <= 0 ? 1 : G3.clamp(1 - over / 900, 0.35, 1);
};

// Wingman order: 'attack' hunts the nearest enemy; 'hold' stays in formation.
SKYU.order = { mode: 'attack' };
SKYU.setOrder = function (mode) {
  SKYU.order.mode = mode;
  return mode === 'attack' ? 'Wingmen: attack' : 'Wingmen: hold formation';
};

// Enemies that feel a missile lock break away for a few seconds.
SKYU.feelLock = function (enemies, locked) {
  if (!locked) return;
  for (const e of enemies) if (!e.dead && e.ai && Math.random() < 0.02) e.ai.evadeT = 2.5;
};
