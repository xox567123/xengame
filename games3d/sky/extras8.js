/* ==========================================================================
   SKY PATROL — extras8.js
   Smarter enemy flying. Aces scissor: they flip their turn direction every
   couple of seconds to stay out of your line of fire. Interceptors climb hard
   and use the afterburner to close in, then dive on the player.
   ========================================================================== */

var SKYA = window.SKYA = {};

// Ace wingmen keep a little distance from the player when they are not attacking.
SKYA.keepDistance = function (e, target) { return e.pos.distanceTo(target.pos) > 180; };

// Ace wingmen keep a little distance from the player when they are not attacking.
SKYA.keepDistance = function (e, target) { return e.pos.distanceTo(target.pos) > 180; };

// Wraps the base AI pilot with the behaviour of each enemy type.
SKYA.control = function (e, target, dt) {
  const c = SKYP.aiControl(e.ai, e, target, dt);
  if (e.kind === 'ace') {
    e.ai.scissorT = (e.ai.scissorT || 0) - dt;
    if (e.ai.scissorT <= 0) { e.ai.scissorT = 2 + Math.random(); e.ai.scissorDir = -(e.ai.scissorDir || 1); }
    const dist = e.pos.distanceTo(target.pos);
    if (dist > 280 && dist < 700) { c.roll = G3.clamp(c.roll + (e.ai.scissorDir || 1) * 0.6, -1, 1); c.fire = false; }
  } else if (e.kind === 'interceptor') {
    const dist = e.pos.distanceTo(target.pos);
    c.afterburner = dist > 350;
    if (dist > 900) c.pitch = G3.clamp(c.pitch + 0.4, -1, 1);   // climb to get above the target
    if (dist < 500) c.pitch = G3.clamp(c.pitch - 0.2, -1, 1);   // then dive on it
  }
  return c;
};
