/* ==========================================================================
   SKATE PARK — extras3.js
   Progress and tools: a minimap of the park drawn from the same data as the
   park itself, trophies unlocked by what a session achieved, the history of
   recent scores, lifetime stats, and the options (sound and coach hints).
   Everything that persists is kept in this browser.
   ========================================================================== */

/* ---------------- minimap ---------------- */
// Draws the park from its data: ramps, the bowl, the pool, blocks and rails, and the skater.
SK.Minimap = function (canvas) {
  this.canvas = canvas;
  this.ctx = canvas.getContext('2d');
  this.size = canvas.width;
  this.scale = this.size / (SK.HALF * 2 + 8);
  this.t = 0;
};

SK.Minimap.prototype.px = function (x, z) {
  return [(x + SK.HALF + 4) * this.scale, (z + SK.HALF + 4) * this.scale];
};

SK.Minimap.prototype.draw = function (dt, sk, crowd) {
  this.t -= dt;
  if (this.t > 0) return;
  this.t = 0.15;
  const c = this.ctx, S = this.scale;
  c.fillStyle = '#7d8790';
  c.fillRect(0, 0, this.size, this.size);
  // Ramps as their footprints, shaded by height.
  for (const r of SK.RAMPS) {
    const a = this.px(r.x, r.z);
    const b = this.px(r.x + r.dx * r.L, r.z + r.dz * r.L);
    c.strokeStyle = r.H > 3 ? '#2f7fd1' : '#c9ced4';
    c.lineWidth = r.W * S;
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
  }
  // Bowl and pool.
  const bo = this.px(SK.BOWL.x, SK.BOWL.z);
  c.fillStyle = '#4e5a66';
  c.beginPath(); c.arc(bo[0], bo[1], SK.BOWL.R * S, 0, Math.PI * 2); c.fill();
  const po = SK.POOL;
  const p0 = this.px(po.x0, po.z0), p1 = this.px(po.x1, po.z1);
  c.fillStyle = '#2aa3c9';
  c.fillRect(p0[0], p0[1], p1[0] - p0[0], p1[1] - p0[1]);
  // Blocks.
  c.fillStyle = '#e6e9ec';
  for (const bl of SK.BLOCKS) {
    const q = this.px(bl.x0, bl.z0), r = this.px(bl.x1, bl.z1);
    c.fillRect(q[0], q[1], r[0] - q[0], r[1] - q[1]);
  }
  // Rails.
  c.strokeStyle = '#ffd23a'; c.lineWidth = 2;
  for (const r of SK.RAILS) {
    const a = this.px(r.x1, r.z1), b = this.px(r.x2, r.z2);
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
  }
  // Background skaters.
  c.fillStyle = '#ffffff';
  for (const p of crowd.people) { const q = this.px(p.root.position.x, p.root.position.z); c.fillRect(q[0] - 1, q[1] - 1, 2, 2); }
  // The skater, with its heading.
  const s = this.px(sk.x, sk.z);
  c.fillStyle = '#7dff8a';
  c.beginPath(); c.arc(s[0], s[1], 4, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#7dff8a'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(s[0], s[1]); c.lineTo(s[0] + Math.sin(sk.heading) * 12, s[1] + Math.cos(sk.heading) * 12); c.stroke();
};

/* ---------------- trophies ---------------- */
// Each trophy is unlocked by a condition on the session's stats.
SK.TROPHIES = [
  { id: 'first', name: 'First Ride', text: 'Finish any session', test: s => s.finished },
  { id: 'clean10', name: 'Clean Sheet', text: 'Land 10 clean tricks in one session', test: s => s.clean >= 10 },
  { id: 'spin720', name: 'Two Turns', text: 'Spin 720 degrees in a single air', test: s => s.bestSpin >= 720 },
  { id: 'grind15', name: 'Rail Rat', text: 'Grind for 15 seconds in one session', test: s => s.grindT >= 15 },
  { id: 'manual8', name: 'Balance', text: 'Hold a manual for 8 seconds', test: s => s.manualBest >= 8 },
  { id: 'combo8', name: 'On Fire', text: 'Reach a combo of 8', test: s => s.bestCombo >= 8 },
  { id: 'score5k', name: 'Five Thousand', text: 'Score 5000 in one session', test: s => s.score >= 5000 },
  { id: 'nobail', name: 'Clean Run', text: 'Finish Freestyle with no bails and 5 clean tricks', test: s => s.mode === 'freestyle' && s.finished && s.bails === 0 && s.clean >= 5 },
  { id: 'flip', name: 'Upside Down', text: 'Land a front or back flip', test: s => s.flips >= 1 },
  { id: 'air', name: 'Big Air', text: 'Stay airborne for 2 seconds', test: s => s.longAir >= 2 }
];

SK.Trophies = {
  key: 'g3_skate_trophies',
  get: function () {
    try { return JSON.parse(localStorage.getItem(this.key) || '[]'); } catch (e) { return []; }
  },
  // Returns the trophies this session unlocked for the first time.
  check: function (stats) {
    const have = this.get();
    const won = [];
    for (const t of SK.TROPHIES) {
      if (have.indexOf(t.id) >= 0) continue;
      if (t.test(stats)) { have.push(t.id); won.push(t); }
    }
    if (won.length) { try { localStorage.setItem(this.key, JSON.stringify(have)); } catch (e) {} }
    return won;
  },
  count: function () { return this.get().length; }
};

/* ---------------- history and lifetime stats ---------------- */
// The last few session scores, newest first.
SK.History = {
  key: 'g3_skate_hist',
  get: function () { try { return JSON.parse(localStorage.getItem(this.key) || '[]'); } catch (e) { return []; } },
  push: function (score, mode) {
    const h = this.get();
    h.unshift({ s: score, m: mode });
    while (h.length > 8) h.pop();
    try { localStorage.setItem(this.key, JSON.stringify(h)); } catch (e) {}
    return h;
  }
};

// Totals over every session played in this browser.
SK.Lifetime = {
  key: 'g3_skate_life',
  get: function () {
    try { return JSON.parse(localStorage.getItem(this.key) || 'null') || { runs: 0, clean: 0, bails: 0, grindT: 0, manualT: 0 }; }
    catch (e) { return { runs: 0, clean: 0, bails: 0, grindT: 0, manualT: 0 }; }
  },
  add: function (s) {
    const l = this.get();
    l.runs++; l.clean += s.clean; l.bails += s.bails; l.grindT += s.grindT; l.manualT += s.manualT;
    if (s.bestTrickPts > (l.bestTrickPts || 0)) { l.bestTrickPts = s.bestTrickPts; l.bestTrick = s.bestTrick; }
    try { localStorage.setItem(this.key, JSON.stringify(l)); } catch (e) {}
    return l;
  }
};

/* ---------------- options ---------------- */
// Options kept on this device: sound on or off, and whether the coach hints show.
SK.Options = {
  key: 'g3_skate_opts',
  get: function () {
    try { return Object.assign({ sound: true, hints: true, welcomed: false }, JSON.parse(localStorage.getItem(this.key) || '{}')); }
    catch (e) { return { sound: true, hints: true, welcomed: false }; }
  },
  set: function (o) { try { localStorage.setItem(this.key, JSON.stringify(o)); } catch (e) {} return o; }
};

// Clears trophies, the score history and the lifetime totals on this device.
// It is called only after a second, deliberate press in the options.
SK.resetProgress = function () {
  for (const key of [SK.Trophies.key, SK.History.key, SK.Lifetime.key]) {
    try { localStorage.removeItem(key); } catch (e) {}
  }
};
