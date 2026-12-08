/* ==========================================================================
   PIT STOP RACER — ghost.js
   Records your fastest lap and replays it as a translucent ghost car, so you
   can race your own best time. Each sample stores the lap time, position,
   heading and the track distance, so the HUD can show the time gap to the
   ghost at the same point on the track. Best laps are saved per track, mode
   and car in the browser.
   ========================================================================== */

RACE.Ghost = function (scene, key) {
  this.scene = scene;
  this.key = 'g3_ghost_' + key;
  this.rec = [];                 // samples for the lap in progress: [t, x, z, h, s]
  this.recT = 0;
  this.best = null;              // flattened samples of the best lap (stride 5)
  this.bestTime = 0;
  this.load();
  const car = RACE.buildCarMesh(0x9fe8ff);
  car.root.traverse(o => {
    if (o.isMesh && o.material) {
      o.material = o.material.clone();
      o.material.transparent = true;
      o.material.opacity = 0.32;
      o.material.depthWrite = false;
    }
  });
  this.mesh = car.root;
  this.mesh.visible = false;
  scene.add(this.mesh);
};

RACE.Ghost.STRIDE = 5;

RACE.Ghost.prototype.load = function () {
  try {
    const raw = localStorage.getItem(this.key);
    if (!raw) return;
    const o = JSON.parse(raw);
    if (o && o.d && o.d.length > 10 && o.v === 2) { this.best = o.d; this.bestTime = o.t; }
  } catch (e) {}
};

RACE.Ghost.prototype.save = function () {
  try { localStorage.setItem(this.key, JSON.stringify({ v: 2, t: this.bestTime, d: this.best })); } catch (e) {}
};

// Sample the car every 0.1 s during the lap. lapT is the time into the lap.
RACE.Ghost.prototype.record = function (dt, lapT, car) {
  this.recT -= dt;
  if (this.recT > 0) return;
  this.recT = 0.1;
  this.rec.push(+lapT.toFixed(2), +car.x.toFixed(2), +car.z.toFixed(2), +car.h.toFixed(3), +car.s.toFixed(1));
};

// Called when the player completes a lap with time lt. Keeps the lap if it is the new best.
RACE.Ghost.prototype.lapDone = function (lt) {
  if (this.rec.length >= 10 && (!this.bestTime || lt < this.bestTime)) {
    this.best = this.rec.slice();
    this.bestTime = lt;
    this.save();
  }
  this.rec = [];
  this.recT = 0;
};

RACE.Ghost.prototype.reset = function () { this.rec = []; this.recT = 0; };

// Lap time at which the ghost was at track distance s (or null if it was never there).
RACE.Ghost.prototype.timeAtS = function (s) {
  const d = this.best;
  if (!d || d.length < 10) return null;
  const K = RACE.Ghost.STRIDE, n = d.length / K;
  for (let i = 1; i < n; i++) {
    const s0 = d[(i - 1) * K + 4], s1 = d[i * K + 4];
    if (s1 >= s && s0 <= s && s1 - s0 > 0) {
      const f = (s - s0) / (s1 - s0);
      return d[(i - 1) * K] + (d[i * K] - d[(i - 1) * K]) * f;
    }
  }
  return null;
};

// Places the ghost at the position it had at lap time lapT (interpolated).
RACE.Ghost.prototype.playback = function (lapT) {
  const d = this.best;
  const K = RACE.Ghost.STRIDE;
  if (!d || d.length < 10) { this.mesh.visible = false; return; }
  const n = d.length / K;
  if (lapT < d[0] || lapT > d[(n - 1) * K]) { this.mesh.visible = false; return; }
  let lo = 0, hi = n - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (d[mid * K] <= lapT) lo = mid; else hi = mid;
  }
  const a = lo * K, b = hi * K;
  const f = d[b] - d[a] > 0 ? (lapT - d[a]) / (d[b] - d[a]) : 0;
  const x = d[a + 1] + (d[b + 1] - d[a + 1]) * f;
  const z = d[a + 2] + (d[b + 2] - d[a + 2]) * f;
  const h = d[a + 3] + G3.angDiff(d[a + 3], d[b + 3]) * f;
  this.mesh.position.set(x, 0, z);
  this.mesh.rotation.set(0, h, 0);
  this.mesh.visible = true;
};
