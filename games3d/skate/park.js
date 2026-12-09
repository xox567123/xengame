/* ==========================================================================
   SKATE PARK — park.js
   The skate park as data. Every riding surface is a height function: the
   plaza is flat, ramps rise along a direction, the bowl dips in a curve, and
   ledges are flat-topped blocks. The skater reads one height at any point,
   and a surface normal from the slope. Rails are line segments that can be
   grinded. Meshes are built from the same functions, so what you see is
   what the board rides on.
   ========================================================================== */

var SK = window.SK = {};

SK.HALF = 72;          // the park is a square from -HALF to +HALF
SK.GRAVITY = 24;

// Ramps: start (x,z), a unit direction, length along it, width, height, and an easing power.
// The surface rises from zero at the start to h at the end, then drops off the lip.
SK.RAMPS = [
  { name: 'Quarter pipe North', x: -30, z: -22, dx: 0, dz: 1, L: 14, W: 12, H: 5.5, p: 2.2 },
  { name: 'Quarter pipe South', x: -30, z: 24, dx: 0, dz: -1, L: 14, W: 12, H: 5.5, p: 2.2 },
  { name: 'Big air ramp', x: 14, z: 2, dx: 1, dz: 0, L: 9, W: 7, H: 2.4, p: 1.0 },
  { name: 'Bank', x: -58, z: -40, dx: 1, dz: 0, L: 12, W: 10, H: 2.0, p: 1.6 },
  { name: 'Kicker', x: 56, z: 30, dx: -1, dz: 0, L: 7, W: 6, H: 1.4, p: 1.0 }
];

// Bowl: a round dip. The bottom is -depth; the rim at the radius is ground level.
SK.BOWL = { x: 40, z: -36, R: 15, D: 4.2 };

// Pool: a sunken rectangle. The centre is deepest and the edges are at ground level.
SK.POOL = { x0: -20, x1: -8, z0: -44, z1: -30, D: 2.4, ease: 4 };

SK.poolH = function (x, z) {
  const p = SK.POOL;
  if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) return null;
  const edge = Math.min(x - p.x0, p.x1 - x, z - p.z0, p.z1 - z);
  return -p.D * Math.min(1, edge / p.ease);
};

// Blocks with flat tops. Climbing is allowed only over small steps.
SK.BLOCKS = [
  { name: 'Stairs', x0: -6, x1: 6, z0: 34, z1: 42, H: 1.2 },
  { name: 'Low ledge', x0: 12, x1: 22, z0: 34, z1: 40, H: 0.55 },
  { name: 'Pyramid base', x0: -54, x1: -38, z0: 36, z1: 52, H: 0.7 },
  { name: 'Pyramid mid', x0: -49, x1: -43, z0: 41, z1: 47, H: 1.5 },
  { name: 'Pyramid top', x0: -47, x1: -45, z0: 43, z1: 45, H: 2.3 },
  { name: 'Table', x0: 28, x1: 40, z0: 8, z1: 16, H: 0.9 },
  { name: 'Box North', x0: 56, x1: 62, z0: -60, z1: -54, H: 0.6 },
  { name: 'Hubba ledge', x0: 20, x1: 23, z0: -22, z1: -8, H: 1.3 }
];

// Rails: segments with a top height. Ride along them while falling onto them to grind.
SK.RAILS = [
  { name: 'Long rail', x1: -14, z1: -58, x2: 14, z2: -58, h: 1.0 },
  { name: 'Table rail', x1: 28, z1: 12, x2: 40, z2: 12, h: 1.2 },
  { name: 'Stair rail', x1: -6, z1: 34, x2: 6, z2: 34, h: 1.9 },
  { name: 'Bowl rail', x1: 22, z1: -46, x2: 22, z2: -28, h: 1.1 },
  { name: 'Hubba rail', x1: 21.5, z1: -22, x2: 21.5, z2: -8, h: 1.55 }
];

// Ramp surface height at a point, or null if the point is off the ramp.
SK.rampH = function (r, x, z) {
  const px = x - r.x, pz = z - r.z;
  const s = px * r.dx + pz * r.dz;          // along the ramp
  const w = -px * r.dz + pz * r.dx;         // across
  if (s < 0 || s > r.L || Math.abs(w) > r.W / 2) return null;
  return r.H * Math.pow(s / r.L, r.p);
};

SK.bowlH = function (x, z) {
  const b = SK.BOWL;
  const d = Math.hypot(x - b.x, z - b.z);
  if (d >= b.R) return null;
  return -b.D + b.D * (d / b.R) * (d / b.R);
};

// The height the board rides on at (x,z). Ground is 0.
SK.heightAt = function (x, z) {
  const bh = SK.bowlH(x, z);
  if (bh !== null) return bh;
  const ph = SK.poolH(x, z);
  if (ph !== null) return ph;
  let h = 0;
  for (const r of SK.RAMPS) {
    const v = SK.rampH(r, x, z);
    if (v !== null && v > h) h = v;
  }
  for (const b of SK.BLOCKS) {
    if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && b.H > h) h = b.H;
  }
  return h;
};

// Slope along a direction: positive means uphill that way.
SK.slopeAlong = function (x, z, dx, dz) {
  const e = 0.12;
  return (SK.heightAt(x + dx * e, z + dz * e) - SK.heightAt(x - dx * e, z - dz * e)) / (2 * e);
};

// Surface normal from finite differences.
SK.normalAt = function (x, z) {
  const e = 0.1;
  const dhx = (SK.heightAt(x + e, z) - SK.heightAt(x - e, z)) / (2 * e);
  const dhz = (SK.heightAt(x, z + e) - SK.heightAt(x, z - e)) / (2 * e);
  const l = Math.hypot(dhx, 1, dhz);
  return { x: -dhx / l, y: 1 / l, z: -dhz / l };
};

// True if moving to (x,z) would climb a wall higher than the step allowed.
SK.blockedStep = function (x, z, y, maxStep) {
  if (Math.abs(x) > SK.HALF - 1 || Math.abs(z) > SK.HALF - 1) return true;
  return SK.heightAt(x, z) - y > maxStep;
};

// Closest point on a rail segment: returns { t (0..1), d (distance), px, pz }.
SK.railProject = function (r, x, z) {
  const vx = r.x2 - r.x1, vz = r.z2 - r.z1;
  const len2 = vx * vx + vz * vz;
  let t = ((x - r.x1) * vx + (z - r.z1) * vz) / len2;
  t = G3.clamp(t, 0, 1);
  const px = r.x1 + vx * t, pz = r.z1 + vz * t;
  return { t: t, d: Math.hypot(x - px, z - pz), px: px, pz: pz, len: Math.sqrt(len2) };
};

/* ---------------- meshes ---------------- */
SK.buildPark = function (scene) {
  const root = new THREE.Group();
  scene.add(root);
  // Speckled concrete. Speckles also draw wrapped at the edges so the repeat has no seams.
  const cc = document.createElement('canvas'); cc.width = cc.height = 256;
  const cg = cc.getContext('2d');
  cg.fillStyle = '#c4c8cc'; cg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, s = 1 + Math.random() * 2, v = (Math.random() * 60) | 0;
    cg.fillStyle = `rgba(${v},${v},${v},.22)`;
    for (const dx of [0, -256, 256]) for (const dy of [0, -256, 256]) cg.fillRect(x + dx, y + dy, s, s);
  }
  const ctex = new THREE.CanvasTexture(cc);
  ctex.wrapS = ctex.wrapT = THREE.RepeatWrapping; ctex.repeat.set(2, 2); ctex.anisotropy = 8;
  const concrete = new THREE.MeshStandardMaterial({ color: 0xa9adb2, map: ctex, roughness: 0.95 });
  const painted = new THREE.MeshStandardMaterial({ color: 0x8c949c, roughness: 0.9 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xc9d1da, metalness: 0.7, roughness: 0.3 });
  const red = new THREE.MeshStandardMaterial({ color: 0xd9472b, roughness: 0.7 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x2b6cc4, roughness: 0.7 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xf0b429, roughness: 0.7 });
  // Plaza.
  const plaza = new THREE.Mesh(new THREE.PlaneGeometry(SK.HALF * 2 + 20, SK.HALF * 2 + 20), concrete);
  plaza.rotation.x = -Math.PI / 2;
  root.add(plaza);
  // Painted grid lines to give the ground a sense of speed.
  const lines = new THREE.Group();
  for (let k = -SK.HALF; k <= SK.HALF; k += 12) {
    const a = new THREE.Mesh(new THREE.PlaneGeometry(0.15, SK.HALF * 2), painted);
    a.rotation.x = -Math.PI / 2; a.position.set(k, 0.01, 0);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(SK.HALF * 2, 0.15), painted);
    b.rotation.x = -Math.PI / 2; b.position.set(0, 0.01, k);
    lines.add(a, b);
  }
  root.add(lines);
  // Ramps: a grid mesh whose vertices are lifted by the ramp height.
  for (const r of SK.RAMPS) {
    const seg = 18, wseg = 10;
    const geo = new THREE.PlaneGeometry(1, 1, wseg, seg);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) + 0.5, v = pos.getY(i) + 0.5;   // 0..1 across and along
      const s = v * r.L, w = (u - 0.5) * r.W;
      const x = r.x + r.dx * s - r.dz * w, z = r.z + r.dz * s + r.dx * w;
      pos.setXYZ(i, x, SK.heightAt(x, z) + 0.001, z);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, r.name.indexOf('Quarter') >= 0 ? blue : painted);
    mesh.receiveShadow = true;
    root.add(mesh);
    // Side walls of the ramp.
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.25, r.H + 0.1, r.L + 0.5), concrete);
      wall.position.set(r.x + r.dx * r.L / 2 - r.dz * (side * r.W / 2), r.H / 2, r.z + r.dz * r.L / 2 + r.dx * (side * r.W / 2));
      wall.rotation.y = Math.atan2(r.dx, r.dz);
      wall.scale.set(1, 1, 1);
      root.add(wall);
    }
  }
  // Bowl: a grid over the bowl's bounding square, lifted to the bowl curve.
  const b = SK.BOWL;
  const bg = new THREE.PlaneGeometry(b.R * 2, b.R * 2, 40, 40);
  const bp = bg.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const x = b.x + bp.getX(i), z = b.z + bp.getY(i);
    const d = Math.hypot(x - b.x, z - b.z);
    const y = d >= b.R ? 0.002 : -b.D + b.D * (d / b.R) * (d / b.R);
    bp.setXYZ(i, x, y, z);
  }
  bg.computeVertexNormals();
  const bowlMesh = new THREE.Mesh(bg, painted);
  root.add(bowlMesh);
  // Pool: a grid over the rectangle, lifted to the pool's depth.
  const pl = SK.POOL;
  const pg = new THREE.PlaneGeometry(pl.x1 - pl.x0, pl.z1 - pl.z0, 24, 16);
  const pp = pg.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const x = (pl.x0 + pl.x1) / 2 + pp.getX(i), z = (pl.z0 + pl.z1) / 2 + pp.getY(i);
    pp.setXYZ(i, x, SK.poolH(x, z) + 0.002, z);
  }
  pg.computeVertexNormals();
  root.add(new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: 0x3fb6d9, roughness: 0.4, metalness: 0.1 })));
  // Blocks.
  for (const bl of SK.BLOCKS) {
    const w = bl.x1 - bl.x0, d = bl.z1 - bl.z0;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, bl.H, d), concrete);
    m.position.set((bl.x0 + bl.x1) / 2, bl.H / 2, (bl.z0 + bl.z1) / 2);
    m.castShadow = true; m.receiveShadow = true;
    root.add(m);
  }
  // Rails on posts.
  for (const r of SK.RAILS) {
    const dx = r.x2 - r.x1, dz = r.z2 - r.z1, len = Math.hypot(dx, dz);
    const cx = (r.x1 + r.x2) / 2, cz = (r.z1 + r.z2) / 2;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, len, 8), metal);
    bar.rotation.order = 'YXZ';
    bar.rotation.x = Math.PI / 2;
    bar.rotation.y = Math.atan2(dx, dz);
    bar.position.set(cx, r.h, cz);
    root.add(bar);
    for (const t of [0, 1]) {
      const px = r.x1 + dx * t, pz = r.z1 + dz * t;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, r.h, 8), metal);
      post.position.set(px, r.h / 2, pz);
      root.add(post);
    }
  }
  // Fences around the plaza edge, with coloured panels.
  const fenceLen = SK.HALF * 2 + 4;
  for (const side of [-1, 1]) {
    const f1 = new THREE.Mesh(new THREE.BoxGeometry(fenceLen, 2.2, 0.3), red);
    f1.position.set(0, 1.1, side * (SK.HALF + 1));
    root.add(f1);
    const f2 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.2, fenceLen), yellow);
    f2.position.set(side * (SK.HALF + 1), 1.1, 0);
    root.add(f2);
  }
  // Light posts and a few trash cans so there is a sense of scale.
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 9, 8), metal);
    post.position.set(Math.cos(a) * (SK.HALF - 4), 4.5, Math.sin(a) * (SK.HALF - 4));
    root.add(post);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.4, 1.2), new THREE.MeshBasicMaterial({ color: 0xfff4d0 }));
    lamp.position.set(post.position.x, 9.2, post.position.z);
    root.add(lamp);
  }
  return root;
};
