/* ==========================================================================
   SKATE PARK — extras2.js
   The park's life and the session's extras: background skaters and walkers
   on the plaza edge (decorative, no collisions), the trick book that
   records every trick by name, the coach that gives tips in practice, the
   session modes, board colours, and the camera framings.
   ========================================================================== */

/* ---------------- session modes ---------------- */
SK.MODES = {
  freestyle: { name: 'Freestyle', time: 90, board: true, score: true, desc: 'Ninety seconds. Chase the combo and the challenges.' },
  quickfire: { name: 'Quickfire', time: 45, board: true, score: true, desc: 'Forty-five seconds. Every second counts.' },
  practice: { name: 'Practice', time: 240, board: false, score: false, desc: 'No leaderboard. A coach gives tips as you go.' }
};
SK.MODE_ORDER = ['freestyle', 'quickfire', 'practice'];

// Board colour options. The choice is kept on this device.
SK.BOARDS = [
  { name: 'Sunset', deck: 0xf4a02a, grip: 0x1b1b1b },
  { name: 'Teal', deck: 0x2bb3a6, grip: 0x14302c },
  { name: 'Bubblegum', deck: 0xf06aa8, grip: 0x2a1020 },
  { name: 'Lime', deck: 0x9be04a, grip: 0x1d2a0e },
  { name: 'Midnight', deck: 0x2a2f3a, grip: 0xe8f2ff }
];
SK.BOARD_KEY = 'g3_skate_board';
SK.boardIndex = function () {
  try { const v = +localStorage.getItem(SK.BOARD_KEY); return v >= 0 && v < SK.BOARDS.length ? v : 0; } catch (e) { return 0; }
};
SK.saveBoard = function (i) { try { localStorage.setItem(SK.BOARD_KEY, String(i)); } catch (e) {} };

/* ---------------- camera framings ---------------- */
// Follow distance behind the board, height above it, and how fast the camera catches up.
SK.CAMS = [
  { name: 'Chase', back: 8.5, up: 3.4, look: 1.0, k: 5 },
  { name: 'Low', back: 5.5, up: 1.6, look: 0.9, k: 7 },
  { name: 'Wide', back: 13, up: 6.5, look: 1.6, k: 3.5 }
];

/* ---------------- trick book ---------------- */
// Every landed trick by name: how often, its best points, and the best single trick overall.
SK.TrickBook = function () {
  this.entries = {};
  this.total = 0;
  this.bestName = '—';
  this.bestPts = 0;
};

SK.TrickBook.prototype.record = function (name, pts, clean) {
  const e = this.entries[name] || (this.entries[name] = { count: 0, best: 0, clean: 0, fail: 0 });
  e.count++;
  if (clean) e.clean++; else e.fail++;
  if (pts > e.best) e.best = pts;
  if (clean) this.total++;
  if (clean && pts > this.bestPts) { this.bestPts = pts; this.bestName = name; }
};

// The entries sorted by how often each trick was landed clean.
SK.TrickBook.prototype.top = function (n) {
  return Object.keys(this.entries)
    .map(k => Object.assign({ name: k }, this.entries[k]))
    .sort((a, b) => b.clean - a.clean || b.best - a.best)
    .slice(0, n || 6);
};

/* ---------------- coach ---------------- */
// Tips for practice mode, each shown once at its time in seconds.
SK.TIPS = [
  { at: 1, text: 'Push with W to build speed, then steer with A and D.' },
  { at: 14, text: 'Roll into the quarter pipe and press Space to ollie.' },
  { at: 30, text: 'In the air, W flips forward and S flips back. Land it level.' },
  { at: 44, text: 'Spin with A and D in the air. A full 180 is worth 100 points.' },
  { at: 58, text: 'Hold S on flat ground to manual. Keep the balance meter in the middle.' },
  { at: 74, text: 'Drop onto a rail while rolling along it to grind. Press Space to jump off.' },
  { at: 92, text: 'Chain clean landings to build the combo. A bail breaks it.' },
  { at: 110, text: 'Q and E roll the board in the air for kickflips and heelflips.' },
  { at: 130, text: 'Press C to change the camera. Wide shows more of the park.' },
  { at: 150, text: 'Land a trick within 1.6 seconds of a grind for a rail link bonus.' },
  { at: 170, text: 'Riding backwards makes every trick a fakie. It scores the same.' },
  { at: 190, text: 'Esc pauses the session. The trophies on the title screen track your progress.' },
  { at: 210, text: 'Big landings slow time for a moment. Use it to set up the next trick.' }
];

SK.Coach = function () { this.next = 0; };

// Returns the next tip whose time has come, or null.
SK.Coach.prototype.update = function (elapsed) {
  if (this.next >= SK.TIPS.length) return null;
  const tip = SK.TIPS[this.next];
  if (elapsed >= tip.at) { this.next++; return tip.text; }
  return null;
};

/* ---------------- background life ---------------- */
// Skaters and walkers on the plaza edges. They follow loops and never touch the riding surfaces.
SK.Crowd = function (scene) {
  this.scene = scene;
  this.people = [];
  const loopA = [[-60, -66], [60, -66], [60, -62], [-60, -62]];
  const loopB = [[66, -60], [66, 60], [62, 60], [62, -60]];
  const loopC = [[-66, 60], [-66, 66], [-40, 66], [-40, 60]];
  const colours = [0x2b6cc4, 0xd9472b, 0x3aa86b, 0xb07aff, 0xf0b429, 0x24b7c8];
  const loops = [loopA, loopB, loopC];
  // Spectators sit still on the benches, facing the bowl.
  for (const s of [[-66, -20], [-66, 8], [66, -6], [10, 66]]) {
    const sitter = this.makePerson(colours[(s[0] + s[1]) & 3 ? 2 : 4], false);
    sitter.root.position.set(s[0] + (s[0] > 0 ? -1.2 : s[0] < 0 ? 1.2 : 0), 0, s[1]);
    sitter.root.position.y = 0.42;
    sitter.root.rotation.y = s[0] === 10 ? 0 : s[0] > 0 ? Math.PI / 2 : -Math.PI / 2;
    sitter.seated = true;
    scene.add(sitter.root);
    this.people.push(sitter);
  }
  for (let i = 0; i < 9; i++) {
    const loop = loops[i % loops.length];
    const skater = i % 3 === 0;
    const p = this.makePerson(colours[i % colours.length], skater);
    p.loop = loop;
    p.seg = i % loop.length;
    p.t = Math.random();
    p.speed = skater ? 4.5 + Math.random() * 2 : 1.5 + Math.random();
    scene.add(p.root);
    this.people.push(p);
  }
};

SK.Crowd.prototype.makePerson = function (shirtCol, onBoard) {
  const root = new THREE.Group();
  const shirt = new THREE.MeshStandardMaterial({ color: shirtCol, roughness: 0.8 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.9 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xd8a77f, roughness: 0.8 });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.7, 0.28), shirt);
  torso.position.y = 1.2;
  root.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), skin);
  head.position.y = 1.75;
  root.add(head);
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.8, 0.22), pants);
  legs.position.y = 0.55;
  root.add(legs);
  if (onBoard) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 1.5), new THREE.MeshStandardMaterial({ color: 0x3a3a3a }));
    board.position.y = 0.06;
    root.add(board);
  }
  return { root: root, onBoard: onBoard, legs: legs };
};

// Moves each person along its loop at its own pace. They face the way they walk.
// Everyone on the plaza hops and waves for a while after a big run of clean tricks.
SK.Crowd.prototype.cheer = function (t) { this.cheerT = Math.max(this.cheerT || 0, t); };

SK.Crowd.prototype.update = function (dt) {
  this.cheerT = Math.max(0, (this.cheerT || 0) - dt);
  for (const p of this.people) {
    if (p.seated) { p.root.position.y = 0.42 + (this.cheerT > 0 ? Math.abs(Math.sin(performance.now() * 0.012 + p.t * 9)) * 0.3 : 0); continue; }
    p.root.position.y = this.cheerT > 0 ? Math.abs(Math.sin(performance.now() * 0.012 + p.t * 9)) * 0.45 : 0;
    const a = p.loop[p.seg], b = p.loop[(p.seg + 1) % p.loop.length];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    p.t += p.speed * dt / len;
    if (p.t >= 1) { p.t -= 1; p.seg = (p.seg + 1) % p.loop.length; }
    const na = p.loop[p.seg], nb = p.loop[(p.seg + 1) % p.loop.length];
    const ex = nb[0] - na[0], ez = nb[1] - na[1];
    p.root.position.x = na[0] + ex * p.t;
    p.root.position.z = na[1] + ez * p.t;
    p.root.rotation.y = Math.atan2(ex, ez);
    p.legs.position.y = 0.55 + Math.sin(performance.now() * 0.01 * p.speed) * (p.onBoard ? 0 : 0.03);
  }
};

SK.Crowd.prototype.clear = function () {
  for (const p of this.people) this.scene.remove(p.root);
  this.people = [];
};
