/* ==========================================================================
   PIT STOP RACER — scenery.js
   Everything around the track: ground and sky colours per circuit, trees and
   rocks placed off the road (instanced for speed), mountains for the alpine
   circuit, the start gantry with a banner, the pit box where cars repair and
   refill nitro, and the sun and its shadows.
   ========================================================================== */

RACE.Scenery = function (track, scene) {
  this.track = track;
  this.scene = scene;
  const def = track.def;
  const R = G3.makeRng(def.seed + 77);
  const rr = () => R();
  // Ground with a grainy texture that tiles across the whole circuit.
  const gc = document.createElement('canvas'); gc.width = gc.height = 128;
  const gg = gc.getContext('2d');
  const base = new THREE.Color(def.ground);
  gg.fillStyle = '#' + base.getHexString(); gg.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const v = 0.85 + rr() * 0.3;
    gg.fillStyle = `rgba(${Math.floor(255 * v * 0.6)},${Math.floor(255 * v * 0.6)},${Math.floor(255 * v * 0.5)},0.25)`;
    gg.fillRect(rr() * 128, rr() * 128, 2, 2);
  }
  const gt = new THREE.CanvasTexture(gc);
  gt.wrapS = gt.wrapT = THREE.RepeatWrapping;
  gt.repeat.set(160, 160);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ map: gt, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  scene.add(ground);

  // Lights: hemisphere sky light and a warm sun with shadows.
  scene.add(new THREE.HemisphereLight(0xdfeeff, 0x3b3328, 0.8));
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.15);
  sun.position.set(180, 260, 120);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -320; sc.right = 320; sc.top = 320; sc.bottom = -320; sc.near = 20; sc.far = 700;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  scene.add(sun.target);
  this.sun = sun;

  // Tree and rock placement away from the track.
  const trees = [], rocks = [];
  const tries = 1400;
  for (let k = 0; k < tries && trees.length < 420; k++) {
    const a = rr() * G3.TAU;
    const dr = def.radius * (1 + (rr() * 2 - 1) * def.wobble * 0.7) + 60 + rr() * 300;
    const x = Math.cos(a) * dr, z = Math.sin(a) * dr;
    const q = track.query(x, z, -1);
    if (Math.abs(q.off) < track.width / 2 + 16) continue;     // keep clear of the barriers
    if (rr() < 0.8) trees.push({ x: x, z: z, s: 0.8 + rr() * 0.7 });
    else rocks.push({ x: x, z: z, s: 0.6 + rr() * 1.4, r: rr() * 3 });
  }
  this.addTrees(trees, def);
  this.addRocks(rocks, def);
  if (def.id === 'alpine') this.addMountains(def);
  if (def.id === 'coast') this.addSea(def);
  if (def.id === 'neon') this.addNeon(def);
  this.addGantry();
  this.addPitBox();
  this.addStands();
  this.addMarshals();
  scene.background = new THREE.Color(def.sky);
  scene.fog = new THREE.Fog(def.fog || def.sky, 380, 1100);
};

RACE.Scenery.prototype.addTrees = function (trees, def) {
  const trunk = new THREE.CylinderGeometry(0.35, 0.5, 3.4, 6);
  const top = def.id === 'dune' ? new THREE.ConeGeometry(1.6, 2.6, 6) : new THREE.IcosahedronGeometry(2.2, 0);
  const tm = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 1 });
  const lm = new THREE.MeshStandardMaterial({ color: def.id === 'dune' ? 0x8a9b4a : 0x2f6b34, roughness: 0.95, flatShading: true });
  const ti = new THREE.InstancedMesh(trunk, tm, trees.length);
  const li = new THREE.InstancedMesh(top, lm, trees.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const c = new THREE.Color();
  trees.forEach((t, k) => {
    const sc = t.s;
    if (def.id === 'dune') {
      // Desert: palms are rare; use cactus-like pillars instead.
      p.set(t.x, 1.7 * sc, t.z); s.set(0.7, sc * 1.1, 0.7); e.set(0, 0, 0);
    } else {
      p.set(t.x, 1.7 * sc, t.z); s.set(sc, sc, sc); e.set(0, 0, 0);
    }
    q.setFromEuler(e);
    m.compose(p, q, s);
    ti.setMatrixAt(k, m);
    p.set(t.x, (def.id === 'dune' ? 1.8 : 4.6) * sc, t.z);
    s.set(sc, sc, sc);
    m.compose(p, q, s);
    li.setMatrixAt(k, m);
    c.setHSL(0.25 + (k % 5) * 0.01, 0.4, 0.22 + (k % 7) * 0.02);
    li.setColorAt(k, c);
  });
  ti.castShadow = true; li.castShadow = true;
  this.scene.add(ti); this.scene.add(li);
};

RACE.Scenery.prototype.addRocks = function (rocks, def) {
  const geo = new THREE.DodecahedronGeometry(1.6, 0);
  const mat = new THREE.MeshStandardMaterial({ color: def.id === 'alpine' ? 0x7d8590 : 0x8c7b64, roughness: 0.95, flatShading: true });
  const im = new THREE.InstancedMesh(geo, mat, rocks.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  rocks.forEach((r, k) => {
    p.set(r.x, 0.6 * r.s, r.z);
    e.set(r.r, r.r * 1.7, r.r * 0.5);
    q.setFromEuler(e);
    s.set(r.s, r.s * 0.8, r.s);
    m.compose(p, q, s);
    im.setMatrixAt(k, m);
  });
  im.castShadow = true; im.receiveShadow = true;
  this.scene.add(im);
};

// Mountains around the alpine circuit: big cones with snowy caps.
RACE.Scenery.prototype.addMountains = function (def) {
  const R = G3.makeRng(def.seed + 99);
  const rock = new THREE.MeshStandardMaterial({ color: 0x5e6670, roughness: 1, flatShading: true });
  const snow = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.8, flatShading: true });
  for (let k = 0; k < 46; k++) {
    const a = k / 46 * G3.TAU + R() * 0.1;
    const dist = def.radius * 1.9 + R() * 260;
    const h = 120 + R() * 170, w = 150 + R() * 140;
    const x = Math.cos(a) * dist, z = Math.sin(a) * dist;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(w, h, 7), rock);
    cone.position.set(x, h / 2, z);
    cone.castShadow = true; cone.receiveShadow = true;
    this.scene.add(cone);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(w * 0.34, h * 0.28, 7), snow);
    cap.position.set(x, h * 0.86, z);
    this.scene.add(cap);
  }
};

// Sea on the coast circuit: a big blue plane outside the track.
RACE.Scenery.prototype.addSea = function (def) {
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: 0x2b78b8, roughness: 0.2, metalness: 0.2 }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(0, 0.01, 0);
  // Put the sea beyond the track on the far side so the circuit stays on land.
  const t = this.track;
  let far = 0;
  for (const p of t.pts) far = Math.max(far, Math.hypot(p.x, p.z));
  sea.position.set(0, -0.5, 0);
  sea.scale.set(1, 1, 1);
  this.scene.add(sea);
  // A beach strip along the middle of the circuit.
  const beach = new THREE.Mesh(new THREE.RingGeometry(far * 0.35, far * 0.5, 96), new THREE.MeshStandardMaterial({ color: 0xe8d7a4, roughness: 1 }));
  beach.rotation.x = -Math.PI / 2;
  beach.position.y = 0.01;
  this.scene.add(beach);
};

// The start gantry: two posts and a banner across the road.
RACE.Scenery.prototype.addGantry = function () {
  const t = this.track, st = t.start;
  const g = new THREE.Group();
  const postM = new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.5, metalness: 0.4 });
  const half = t.width / 2 + 2.5;
  const rx = Math.cos(st.h), rz = -Math.sin(st.h);
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.6, 9, 0.6), postM);
    post.position.set(st.x + rx * half * side, 4.5, st.z + rz * half * side);
    post.castShadow = true;
    g.add(post);
  }
  const cc = document.createElement('canvas'); cc.width = 512; cc.height = 96;
  const cg = cc.getContext('2d');
  cg.fillStyle = '#e53935'; cg.fillRect(0, 0, 512, 96);
  cg.fillStyle = '#fff'; cg.font = 'bold 56px Impact, Arial'; cg.textAlign = 'center'; cg.fillText('PIT STOP RACER', 256, 66);
  const banner = new THREE.Mesh(new THREE.BoxGeometry(t.width + 5, 1.6, 0.25), [
    new THREE.MeshStandardMaterial({ color: 0x222 }), new THREE.MeshStandardMaterial({ color: 0x222 }),
    new THREE.MeshStandardMaterial({ color: 0x222 }), new THREE.MeshStandardMaterial({ color: 0x222 }),
    new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(cc) }), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(cc) })
  ]);
  banner.position.set(st.x, 8.6, st.z);
  banner.rotation.y = st.h;
  g.add(banner);
  this.scene.add(g);
};

// The pit box: a painted bay on the road near the start, and a crew sign.
RACE.Scenery.prototype.addPitBox = function () {
  const t = this.track;
  const s = t.length * 0.14;
  const p = t.at(s, 0);
  this.pit = { x: p.x, z: p.z, h: p.h, s: s };
  const bay = new THREE.Mesh(new THREE.PlaneGeometry(t.width * 0.9, 16), new THREE.MeshStandardMaterial({ color: 0x2aa84a, roughness: 0.9, transparent: true, opacity: 0.55 }));
  bay.rotation.x = -Math.PI / 2;
  bay.rotation.z = -p.h;
  bay.position.set(p.x, 0.08, p.z);
  this.scene.add(bay);
  const sign = new THREE.Mesh(new THREE.BoxGeometry(6, 2.2, 0.2), new THREE.MeshStandardMaterial({ color: 0x1e88e5, emissive: 0x0d3a66, emissiveIntensity: 0.6 }));
  const off = t.width / 2 + 4;
  const rx = Math.cos(p.h), rz = -Math.sin(p.h);
  sign.position.set(p.x + rx * off, 3.6, p.z + rz * off);
  sign.rotation.y = p.h;
  this.scene.add(sign);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 3.6, 6), new THREE.MeshStandardMaterial({ color: 0x333 }));
  pole.position.set(p.x + rx * off, 1.8, p.z + rz * off);
  this.scene.add(pole);
};

// Night circuit: lamp posts along both kerbs, lit heads, and a dimmer sun.
RACE.Scenery.prototype.addNeon = function (def) {
  this.sun.intensity = 0.25;
  const t = this.track;
  const post = new THREE.MeshStandardMaterial({ color: 0x1b1f28, roughness: 0.6, metalness: 0.4 });
  const glow = new THREE.MeshStandardMaterial({ color: 0xffe9a8, emissive: 0xffd27a, emissiveIntensity: 1.6 });
  const neonA = new THREE.MeshStandardMaterial({ color: 0x2de2ff, emissive: 0x2de2ff, emissiveIntensity: 1.2 });
  const neonB = new THREE.MeshStandardMaterial({ color: 0xff3dbb, emissive: 0xff3dbb, emissiveIntensity: 1.2 });
  let k = 0;
  for (let i = 0; i < t.n; i += 22) {
    for (const side of [-1, 1]) {
      const p = t.pts[i], nr = t.nrm[i];
      const o = side * (t.width / 2 + 2.6);
      const x = p.x + nr.x * o, z = p.z + nr.z * o;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 7, 6), post);
      pole.position.set(x, 3.5, z);
      pole.castShadow = true;
      this.scene.add(pole);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), glow);
      head.position.set(x - nr.x * side * 0.6, 7.2, z - nr.z * side * 0.6);
      this.scene.add(head);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 3.4), k % 2 ? neonA : neonB);
      bar.position.set(x, 6.3, z);
      bar.rotation.y = Math.atan2(t.tan[i].x, t.tan[i].z);
      this.scene.add(bar);
      k++;
    }
  }
  // A glowing harbour sea edge on the far side.
  const water = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: 0x0a1a2e, roughness: 0.15, metalness: 0.5 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.4;
  this.scene.add(water);
};

// Spectator stands near the start straight: rows of seated and standing fans.
RACE.Scenery.prototype.addStands = function () {
  const t = this.track, R = G3.makeRng(this.track.def.seed + 13);
  const fans = [];
  const st = t.start;
  const rx = Math.cos(st.h), rz = -Math.sin(st.h);
  for (let row = 0; row < 4; row++) {
    for (let k = 0; k < 26; k++) {
      const along = (k - 13) * 1.4;
      const side = (row % 2 ? 1 : -1);
      const off = side * (t.width / 2 + 9 + row * 1.6);
      const fx = st.x + rx * off + Math.sin(st.h) * along;
      const fz = st.z + rz * off + Math.cos(st.h) * along;
      fans.push({ x: fx, y: 1.1 + row * 1.2, z: fz, c: R() });
    }
  }
  const body = new THREE.BoxGeometry(0.6, 1.1, 0.5);
  const cols = [0xe53935, 0x1e88e5, 0xffd23a, 0x43a047, 0x8e24aa, 0xf5f5f5];
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const im = new THREE.InstancedMesh(body, mat, fans.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), c = new THREE.Color();
  fans.forEach((f, k) => {
    p.set(f.x, f.y, f.z); m.compose(p, q, sc); im.setMatrixAt(k, m);
    c.setHex(cols[Math.floor(f.c * cols.length) % cols.length]); im.setColorAt(k, c);
  });
  im.castShadow = true;
  this.scene.add(im);
  // Stand structure: a raked platform under each row.
  const plat = new THREE.MeshStandardMaterial({ color: 0x59606b, roughness: 0.8 });
  for (const side of [-1, 1]) {
    const off = side * (t.width / 2 + 10.5);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(38, 0.6, 7), plat);
    bar.position.set(st.x + rx * off, 0.6, st.z + rz * off);
    bar.rotation.y = st.h;
    bar.castShadow = true; bar.receiveShadow = true;
    this.scene.add(bar);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(38, 0.4, 8), new THREE.MeshStandardMaterial({ color: 0xd9dee6, roughness: 0.6 }));
    roof.position.set(st.x + rx * off, 6.3, st.z + rz * off);
    roof.rotation.y = st.h;
    roof.castShadow = true;
    this.scene.add(roof);
  }
};

// Marshal posts with flags at the corners: orange for tight bends, yellow for medium.
RACE.Scenery.prototype.addMarshals = function () {
  const t = this.track;
  const tight = [], medium = [];
  for (let i = 40; i < t.n - 10; i += 45) {
    let best = i, bc = t.curv[i];
    for (let k = i - 12; k <= i + 12; k++) { const j = (k + t.n) % t.n; if (t.curv[j] > bc) { bc = t.curv[j]; best = j; } }
    if (bc < 0.08) continue;
    const p = t.pts[best], nr = t.nrm[best];
    const o = -(t.width / 2 + 3.4) * (t.curv[best] > 0.2 ? 1 : 1);
    (bc > 0.2 ? tight : medium).push({ x: p.x + nr.x * o, z: p.z + nr.z * o });
  }
  const pole = new THREE.CylinderGeometry(0.08, 0.1, 2.6, 6);
  const poleM = new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.5 });
  const flag = new THREE.BoxGeometry(0.9, 0.5, 0.04);
  for (const [list, col] of [[tight, 0xff7a1a], [medium, 0xffd23a]]) {
    for (const p of list) {
      const g = new THREE.Group();
      const pl = new THREE.Mesh(pole, poleM); pl.position.y = 1.3; g.add(pl);
      const fl = new THREE.Mesh(flag, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.25 })); fl.position.set(0.45, 2.3, 0); g.add(fl);
      g.position.set(p.x, 0, p.z);
      this.scene.add(g);
    }
  }
};
