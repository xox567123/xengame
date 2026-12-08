/* ==========================================================================
   SKATE PARK — extras.js
   Effects and challenges. Dust rolls off a clean landing and a bail throws
   up a burst; grinds throw sparks off the rail. Six challenges run through
   each session (land clean tricks, grind for time, spin, flip, reach a combo)
   and pay a bonus when completed.
   ========================================================================== */

/* ---------------- particles ---------------- */
// A small pool of puffs and sparks, each with its own life and colour.
SK.Puffs = function (scene) {
  this.scene = scene;
  this.list = [];
  this.geo = new THREE.SphereGeometry(0.22, 8, 6);
  this.sparkGeo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
};

SK.Puffs.prototype.dust = function (x, y, z, n, col) {
  for (let k = 0; k < n; k++) {
    const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color: col || 0xd6d2c8, transparent: true, opacity: 0.6, depthWrite: false }));
    m.position.set(x + (Math.random() - 0.5) * 0.8, y + 0.1, z + (Math.random() - 0.5) * 0.8);
    this.scene.add(m);
    this.list.push({ m: m, life: 0.8 + Math.random() * 0.5, vx: (Math.random() - 0.5) * 2.5, vy: 0.8 + Math.random() * 1.2, vz: (Math.random() - 0.5) * 2.5, grow: 2.2, spark: false });
  }
};

SK.Puffs.prototype.spark = function (x, y, z, n) {
  for (let k = 0; k < n; k++) {
    const m = new THREE.Mesh(this.sparkGeo, new THREE.MeshBasicMaterial({ color: 0xffd23a }));
    m.position.set(x, y, z);
    this.scene.add(m);
    this.list.push({ m: m, life: 0.35 + Math.random() * 0.2, vx: (Math.random() - 0.5) * 3, vy: 1.5 + Math.random() * 2.5, vz: (Math.random() - 0.5) * 3, grow: 0.3, spark: true });
  }
};

SK.Puffs.prototype.update = function (dt) {
  for (let k = this.list.length - 1; k >= 0; k--) {
    const p = this.list[k];
    p.life -= dt;
    p.vy -= (p.spark ? 12 : 1.5) * dt;
    p.m.position.x += p.vx * dt;
    p.m.position.y = Math.max(0.05, p.m.position.y + p.vy * dt);
    p.m.position.z += p.vz * dt;
    if (!p.spark) {
      p.vx *= 0.96; p.vz *= 0.96;
      p.m.scale.setScalar(1 + (0.8 - p.life) * p.grow);
      p.m.material.opacity = Math.max(0, Math.min(0.6, p.life * 0.8));
    }
    if (p.life <= 0) {
      this.scene.remove(p.m);
      p.m.material.dispose();
      this.list.splice(k, 1);
    }
  }
};

SK.Puffs.prototype.clear = function () {
  for (const p of this.list) { this.scene.remove(p.m); p.m.material.dispose(); }
  this.list = [];
};

/* ---------------- challenges ---------------- */
// Each challenge checks the run's running stats. Completing one pays its bonus once.
SK.CHALLENGES = [
  { id: 'clean3', text: 'Land 3 clean tricks', bonus: 400, check: s => s.clean >= 3 },
  { id: 'grind', text: 'Grind for 6 seconds in total', bonus: 500, check: s => s.grindT >= 6 },
  { id: 'spin', text: 'Spin 540 degrees in one air', bonus: 350, check: s => s.bestSpin >= 540 },
  { id: 'flip', text: 'Land a flip', bonus: 450, check: s => s.flips >= 1 },
  { id: 'combo5', text: 'Reach a combo of 5', bonus: 600, check: s => s.bestCombo >= 5 },
  { id: 'score3k', text: 'Score 3000 points', bonus: 700, check: s => s.score >= 3000 }
];

SK.newChallengeState = function () {
  return SK.CHALLENGES.map(c => ({ id: c.id, text: c.text, bonus: c.bonus, done: false }));
};

// Checks every open challenge, returns the ones that just completed.
SK.checkChallenges = function (state, stats) {
  const done = [];
  for (let i = 0; i < SK.CHALLENGES.length; i++) {
    const c = SK.CHALLENGES[i], s = state[i];
    if (s.done) continue;
    if (c.check(stats)) { s.done = true; done.push(s); }
  }
  return done;
};

// Points for a grind that ends, from its time on the rail. Rails pay more as the grind lasts.
SK.grindPoints = function (t, spins) {
  return Math.round(30 + t * 35 + spins * 0.2);
};

// Score for a clean trick, scaled by the combo multiplier.
// The combo multiplier climbs with every trick in a row: x1 at the start, x25 after about 15 tricks,
// and it tops out at x1000 around 31 tricks. Each band has a name shown on the HUD.
SK.COMBO_BANDS = [
  { min: 1, name: '' },
  { min: 5, name: 'NICE' },
  { min: 10, name: 'HOT' },
  { min: 15, name: 'ON FIRE' },
  { min: 20, name: 'UNSTOPPABLE' },
  { min: 26, name: 'LEGENDARY' }
];
SK.comboMult = function (combo) {
  if (combo <= 0) return 1;
  return Math.min(1000, Math.round(Math.pow(1.25, combo - 1)));
};
SK.comboBand = function (combo) {
  let name = '';
  for (const b of SK.COMBO_BANDS) if (combo >= b.min) name = b.name;
  return name;
};
SK.trickScore = function (value, combo) {
  return Math.round(value * SK.comboMult(combo));
};
