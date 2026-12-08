/* ==========================================================================
   SKY PATROL — extras9.js
   Weather: gusts push the aircraft off line, and storm waves thicken the fog
   so you have to fly by the instruments. Storms come and go on a timer.
   ========================================================================== */

var SKYS = window.SKYS = {};

SKYS.Weather = function (scene) {
  this.scene = scene;
  this.storm = 0;        // 0 clear .. 1 full storm (smoothed)
  this.target = 0;
  this.timer = 40;
  this.gustT = 0;
  this.gust = new THREE.Vector3();
};

SKYS.Weather.prototype.update = function (dt, player, wave) {
  this.timer -= dt;
  if (this.timer <= 0) {
    this.target = this.target > 0 ? 0 : (wave >= 2 ? 1 : 0.4);
    this.timer = this.target > 0 ? 25 + Math.random() * 20 : 35 + Math.random() * 25;
  }
  this.storm = G3.damp(this.storm, this.target, 0.5, dt);
  // Fog closes in during a storm.
  if (this.scene.fog) this.scene.fog.far = G3.lerp(3200, 900, this.storm);
  // Gusts: a random push that fades, strongest in a storm.
  this.gustT -= dt;
  if (this.gustT <= 0 && this.storm > 0.2) {
    this.gustT = 1.5 + Math.random() * 2.5;
    this.gust.set((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 30).multiplyScalar(this.storm);
  }
  if (player && !player.dead) {
    player.vel.addScaledVector(this.gust, dt * 0.6);
  }
  this.gust.multiplyScalar(Math.exp(-0.8 * dt));
  return this.storm;
};

SKYS.Weather.prototype.label = function () {
  return this.storm > 0.5 ? 'STORM' : this.storm > 0.15 ? 'overcast' : 'clear';
};
