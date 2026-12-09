/* ==========================================================================
   PIT STOP RACER — track.js
   Procedural closed circuits. A ring of control points is smoothed into a
   centripetal Catmull-Rom curve, sampled densely, and turned into: a road
   ribbon with kerbs and centre dashes, barrier walls on both sides, boost
   pads, a chequered start line, and scenery placement. Also answers queries
   such as "where is this car on the track, and how far is it from the
   centre line?" which the AI and the race rules depend on.
   ========================================================================== */

var RACE = window.RACE = {};

RACE.TRACKS = [
  { id: 'dune', name: 'Dune Loop', seed: 1127, radius: 430, wobble: 0.42, points: 18, sky: 0xf2c99a, ground: 0xc9a46a, fog: 0xf2d6b0 },
  { id: 'coast', name: 'Coastal Ring', seed: 2291, radius: 500, wobble: 0.5, points: 20, sky: 0x8fd3f7, ground: 0x5f9e4a, fog: 0xbfe6f5 },
  { id: 'alpine', name: 'Alpine Circuit', seed: 3385, radius: 380, wobble: 0.6, points: 16, sky: 0xa8c4dc, ground: 0x6c7f5a, fog: 0xcfdbe6 },
  { id: 'neon', name: 'Neon Harbor', seed: 4411, radius: 460, wobble: 0.45, points: 17, sky: 0x0b1020, ground: 0x2a2f3a, fog: 0x141a2c }
];

RACE.ROAD_W = 14;        // road width (m)
RACE.WALL_OFF = 8.5;     // barrier distance from the centre line (m)
RACE.SAMPLES = 900;      // curve samples per lap

RACE.Track = function (def) {
  const R = G3.makeRng(def.seed);
  const rr = () => R();
  this.def = def;
  this.width = RACE.ROAD_W;
  // Control points with a random radial wobble so no two tracks look alike.
  const pts = [];
  for (let i = 0; i < def.points; i++) {
    const a = i / def.points * G3.TAU + (rr() - 0.5) * 0.25;
    const r = def.radius * (1 + (rr() * 2 - 1) * def.wobble * 0.5);
    pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
  }
  this.curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const pos = this.curve.getSpacedPoints(RACE.SAMPLES);
  // Drop the duplicated closing point.
  if (pos.length > 1 && pos[0].distanceTo(pos[pos.length - 1]) < 1e-3) pos.pop();
  this.pts = pos;
  this.n = pos.length;
  this.s = new Float32Array(this.n + 1);     // distance along the lap at each sample
  this.tan = [];
  this.nrm = [];
  let acc = 0;
  for (let i = 0; i < this.n; i++) {
    const a = pos[i], b = pos[(i + 1) % this.n];
    this.s[i] = acc;
    acc += Math.hypot(b.x - a.x, b.z - a.z);
    const tx = b.x - a.x, tz = b.z - a.z, L = Math.hypot(tx, tz) || 1;
    this.tan.push({ x: tx / L, z: tz / L });
    this.nrm.push({ x: -tz / L, z: tx / L });    // left-hand normal
  }
  this.s[this.n] = acc;
  this.length = acc;
  // Curvature per sample (radians of turn over a short window), used for AI speed.
  this.curv = new Float32Array(this.n);
  const W = 6;
  for (let i = 0; i < this.n; i++) {
    const a = this.tan[(i - W + this.n) % this.n], b = this.tan[(i + W) % this.n];
    this.curv[i] = Math.abs(G3.angDiff(Math.atan2(a.x, a.z), Math.atan2(b.x, b.z)));
  }
  // Boost pads sit on the straights; keep them off corners.
  this.pads = [];
  const padCount = 6;
  for (let k = 0; k < padCount; k++) {
    const f = (k + 0.5) / padCount;
    const i = Math.floor(f * this.n);
    if (this.curv[i] > 0.05) continue;
    this.pads.push({ i: i, x: this.pts[i].x, z: this.pts[i].z, t: this.s[i] / this.length });
  }
  // Corner count for the track card: transitions into a bend sharper than a threshold.
  this.corners = 0;
  let inCorner = false;
  for (let i = 0; i < this.n; i++) {
    const bend = this.curv[i] > 0.12;
    if (bend && !inCorner) this.corners++;
    inCorner = bend;
  }
  // Start line is at sample 0; the grid is behind it.
  this.start = { x: this.pts[0].x, z: this.pts[0].z, h: Math.atan2(this.tan[0].x, this.tan[0].z) };
};

// Point and heading at a distance s (metres along the lap, wraps).
RACE.Track.prototype.at = function (s, offset) {
  const L = this.length;
  s = ((s % L) + L) % L;
  // Binary search for the sample just before s.
  let lo = 0, hi = this.n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (this.s[mid] <= s) lo = mid; else hi = mid - 1;
  }
  const i = lo, j = (i + 1) % this.n;
  const seg = (this.s[j] || L) - this.s[i];
  const f = seg > 0 ? (s - this.s[i]) / seg : 0;
  const a = this.pts[i], b = this.pts[j];
  const n = this.nrm[i];
  const off = offset || 0;
  return {
    x: a.x + (b.x - a.x) * f + n.x * off,
    z: a.z + (b.z - a.z) * f + n.z * off,
    h: Math.atan2(this.tan[i].x, this.tan[i].z),
    i: i
  };
};

// Finds the closest point on the centre line to (x, z), searching near a hint index.
// Returns { s, off, i } where off is the signed lateral offset (positive = left).
RACE.Track.prototype.query = function (x, z, hint) {
  const n = this.n;
  let best = 1e18, bi = 0;
  if (hint === undefined || hint < 0) {
    for (let i = 0; i < n; i++) {
      const p = this.pts[i];
      const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
      if (d < best) { best = d; bi = i; }
    }
  } else {
    for (let k = -60; k <= 60; k++) {
      const i = (hint + k + n * 4) % n;
      const p = this.pts[i];
      const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
      if (d < best) { best = d; bi = i; }
    }
  }
  const p = this.pts[bi];
  const n2 = this.nrm[bi];
  const off = (x - p.x) * n2.x + (z - p.z) * n2.z;
  // Refine the distance along the lap using the projection on the tangent.
  const t = this.tan[bi];
  const along = (x - p.x) * t.x + (z - p.z) * t.z;
  let s = this.s[bi] + along;
  if (s < 0) s += this.length;
  if (s >= this.length) s -= this.length;
  return { s: s, off: off, i: bi };
};

// Builds the road, kerbs, dashes, walls, pads and start line into the scene.
RACE.Track.prototype.build = function (scene) {
  const W = this.width, half = W / 2, n = this.n;
  // Asphalt: dark grey with fine speckles, wrapped at the edges so the repeat has no seams
  const ac = document.createElement('canvas'); ac.width = ac.height = 256;
  const ag = ac.getContext('2d');
  ag.fillStyle = '#8a8e95'; ag.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, s = 1 + Math.random() * 1.5, v = (Math.random() * 80) | 0;
    ag.fillStyle = `rgba(${v},${v},${v},.3)`;
    for (const dx of [0, -256, 256]) for (const dy of [0, -256, 256]) ag.fillRect(x + dx, y + dy, s, s);
  }
  const asphalt = new THREE.CanvasTexture(ac);
  asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping; asphalt.repeat.set(6, 6); asphalt.anisotropy = 8;
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x3b3e44, map: asphalt, roughness: 0.92 });
  const kerbMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  const dashMat = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.6, emissive: 0x222222 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xc9ced6, roughness: 0.5, metalness: 0.2 });
  const wallStripe = new THREE.MeshStandardMaterial({ color: 0xe3572b, roughness: 0.5 });

  // Road ribbon.
  const rp = [], rn = [], ruv = [], ri = [];
  for (let i = 0; i < n; i++) {
    const p = this.pts[i], nr = this.nrm[i];
    rp.push(p.x + nr.x * half, 0.02, p.z + nr.z * half, p.x - nr.x * half, 0.02, p.z - nr.z * half);
    rn.push(0, 1, 0, 0, 1, 0);
    const v = this.s[i] / 40;
    ruv.push(0, v, 1, v);
    const a = i * 2, b = ((i + 1) % n) * 2;
    ri.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3));
  rg.setAttribute('normal', new THREE.Float32BufferAttribute(rn, 3));
  rg.setAttribute('uv', new THREE.Float32BufferAttribute(ruv, 2));
  rg.setIndex(ri);
  const road = new THREE.Mesh(rg, roadMat);
  road.receiveShadow = true;
  scene.add(road);

  // Kerbs on both edges, red and white in alternating blocks.
  const kp = [], kc = [], ki = [];
  const kerb = 1.6;
  const pushKerb = (side) => {
    for (let i = 0; i < n; i++) {
      const p = this.pts[i], nr = this.nrm[i];
      const o = side * half, o2 = side * (half + kerb);
      const red = Math.floor(i / 6) % 2 === 0;
      const c = red ? [0.85, 0.12, 0.12] : [0.95, 0.95, 0.95];
      kp.push(p.x + nr.x * o, 0.05, p.z + nr.z * o, p.x + nr.x * o2, 0.12, p.z + nr.z * o2);
      kc.push(c[0], c[1], c[2], c[0], c[1], c[2]);
    }
    const base = kp.length / 3;
    for (let i = 0; i < n; i++) {
      const a = (base - 2 * n) + i * 2, b = (base - 2 * n) + ((i + 1) % n) * 2;
      ki.push(a, b, a + 1, a + 1, b, b + 1);
    }
  };
  pushKerb(1); pushKerb(-1);
  const kg = new THREE.BufferGeometry();
  kg.setAttribute('position', new THREE.Float32BufferAttribute(kp, 3));
  kg.setAttribute('color', new THREE.Float32BufferAttribute(kc, 3));
  kg.setIndex(ki);
  kg.computeVertexNormals();
  scene.add(new THREE.Mesh(kg, kerbMat));

  // Dashed centre line.
  const dashGeo = new THREE.BoxGeometry(0.22, 0.02, 3.2);
  const dashes = [];
  for (let i = 0; i < n; i += 4) {
    if (this.curv[i] > 0.09) continue;
    const p = this.pts[i], t = this.tan[i];
    dashes.push({ x: p.x, z: p.z, ry: Math.atan2(t.x, t.z) });
  }
  const dm = new THREE.InstancedMesh(dashGeo, dashMat, dashes.length);
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(1, 1, 1), ps = new THREE.Vector3();
  dashes.forEach((d, k) => { e.set(0, d.ry, 0); q.setFromEuler(e); ps.set(d.x, 0.03, d.z); mtx.compose(ps, q, sc); dm.setMatrixAt(k, mtx); });
  scene.add(dm);

  // Barrier walls on both sides: a box-like wall built from a quad strip.
  const buildWall = (side) => {
    const wp = [], wn = [], wi = [];
    for (let i = 0; i < n; i++) {
      const p = this.pts[i], nr = this.nrm[i];
      const o = side * (half + kerb + 0.9);
      const x = p.x + nr.x * o, z = p.z + nr.z * o;
      wp.push(x, 0, z, x, 1.2, z);
      wn.push(nr.x * side, 0, nr.z * side, nr.x * side, 0, nr.z * side);
    }
    for (let i = 0; i < n; i++) {
      const a = i * 2, b = ((i + 1) % n) * 2;
      wi.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
    g.setIndex(wi);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, wallMat);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    // Orange cap on top of the wall for visibility.
    const cp = [];
    for (let i = 0; i < n; i++) {
      const p = this.pts[i], nr = this.nrm[i];
      const o = side * (half + kerb + 0.9);
      cp.push(p.x + nr.x * o, 1.2, p.z + nr.z * o);
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
    const cl = new THREE.LineLoop(cg, new THREE.LineBasicMaterial({ color: 0xff7a1a }));
    scene.add(cl);
    return m;
  };
  this.wallL = buildWall(1);
  this.wallR = buildWall(-1);

  // Boost pads: glowing chevrons on the road.
  this.padMeshes = [];
  for (const pad of this.pads) {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.7, 6), new THREE.MeshStandardMaterial({ color: 0x27d8ff, emissive: 0x1ab4ff, emissiveIntensity: 0.9, transparent: true, opacity: 0.85 }));
    g.rotation.x = -Math.PI / 2;
    const t = this.tan[pad.i];
    g.rotation.z = -Math.atan2(t.x, t.z);
    g.position.set(pad.x, 0.06, pad.z);
    scene.add(g);
    this.padMeshes.push(g);
  }

  // Chequered start line across the road.
  const cc = document.createElement('canvas');
  cc.width = cc.height = 64;
  const cg2 = cc.getContext('2d');
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { cg2.fillStyle = (x + y) % 2 ? '#fff' : '#111'; cg2.fillRect(x * 8, y * 8, 8, 8); }
  const tex = new THREE.CanvasTexture(cc);
  const sl = new THREE.Mesh(new THREE.PlaneGeometry(W, 2.2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
  sl.rotation.x = -Math.PI / 2;
  sl.rotation.z = -this.start.h;
  sl.position.set(this.start.x, 0.07, this.start.z);
  scene.add(sl);
};

// Nearest point on the track's kerb or wall, used to draw the minimap.
RACE.Track.prototype.minimapPath = function (size, pad) {
  const bb = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
  for (const p of this.pts) { bb.x0 = Math.min(bb.x0, p.x); bb.x1 = Math.max(bb.x1, p.x); bb.z0 = Math.min(bb.z0, p.z); bb.z1 = Math.max(bb.z1, p.z); }
  const k = (size - pad * 2) / Math.max(bb.x1 - bb.x0, bb.z1 - bb.z0);
  this.mm = { k: k, bb: bb, pad: pad, size: size };
  return this.mm;
};
RACE.Track.prototype.toMini = function (x, z) {
  const m = this.mm;
  return { x: m.pad + (x - m.bb.x0) * m.k, y: m.pad + (z - m.bb.z0) * m.k };
};
