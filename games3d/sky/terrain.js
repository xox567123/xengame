/* ==========================================================================
   SKY PATROL — terrain.js
   An archipelago generated from layered value noise: islands fall off toward
   the sea, mountains rise in the middle, and beaches meet the water. The
   heightfield is a single mesh with vertex colours (sand, grass, rock, snow),
   with a flat ocean below it and cities of instanced towers on the flat ground.
   Also answers height queries so planes and missiles know when they hit land.
   ========================================================================== */

var SKY = window.SKY = {};

SKY.WORLD = 4200;          // width/depth of the playable sea (metres)
SKY.CELL = 14;             // heightfield cell size (metres)
SKY.N = Math.floor(SKY.WORLD / SKY.CELL);

// Deterministic value noise on a lattice with smooth interpolation.
SKY.Noise = function (seed) {
  const R = G3.makeRng(seed);
  this.perm = new Float32Array(256 * 256);
  for (let i = 0; i < this.perm.length; i++) this.perm[i] = R();
};
SKY.Noise.prototype.at = function (x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const h = (a, b) => this.perm[((a & 255) + (b & 255) * 256) & 65535];
  const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
// Fractal noise: a few octaves of value noise.
SKY.Noise.prototype.fbm = function (x, y, oct) {
  let s = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < (oct || 4); i++) { s += this.at(x * f, y * f) * amp; norm += amp; amp *= 0.5; f *= 2.03; }
  return s / norm;
};

SKY.Terrain = function (seed) {
  this.seed = seed || 9001;
  this.noise = new SKY.Noise(this.seed);
  const N = SKY.N, C = SKY.CELL;
  this.h = new Float32Array((N + 1) * (N + 1));
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    this.h[j * (N + 1) + i] = this.sample(i * C - SKY.WORLD / 2, j * C - SKY.WORLD / 2);
  }
  this.cities = this.findCityspots();
};

// Height at a world point (x, z), centred on the origin.
SKY.Terrain.prototype.sample = function (x, z) {
  const nx = x / 900, nz = z / 900;
  const base = this.noise.fbm(nx * 1.4 + 3.1, nz * 1.4 + 7.7, 4);
  // Islands: fall off toward the edge of the sea.
  const d = Math.hypot(x, z) / (SKY.WORLD * 0.5);
  const island = G3.clamp(1.25 - d * 1.35, -1, 1);
  let h = (base - 0.42) * 260 * island;
  // Mountains in the middle of the big island.
  const m = this.noise.fbm(x / 260 + 11, z / 260 + 5, 3);
  h += Math.max(0, m - 0.55) * 420 * island;
  // Shallow sea floor below the water line.
  if (h < 0) h = h * 0.4;
  return h;
};

// Bilinear height query for a world point. Returns the terrain height (sea floor included).
SKY.Terrain.prototype.heightAt = function (x, z) {
  const N = SKY.N, C = SKY.CELL;
  let gx = (x + SKY.WORLD / 2) / C, gz = (z + SKY.WORLD / 2) / C;
  if (gx < 0 || gz < 0 || gx >= N || gz >= N) return -50;
  const i = Math.floor(gx), j = Math.floor(gz);
  const fx = gx - i, fz = gz - j;
  const w = N + 1;
  const a = this.h[j * w + i], b = this.h[j * w + i + 1], c = this.h[(j + 1) * w + i], d = this.h[(j + 1) * w + i + 1];
  return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
};

// Flat, low ground where cities can stand.
SKY.Terrain.prototype.findCityspots = function () {
  const out = [];
  const R = G3.makeRng(this.seed + 4);
  for (let k = 0; k < 2600 && out.length < 16; k++) {
    const x = (R() - 0.5) * SKY.WORLD * 0.7, z = (R() - 0.5) * SKY.WORLD * 0.7;
    const y = this.heightAt(x, z);
    if (y < 6 || y > 40) continue;
    // Flatness: heights around the point should be close to the centre.
    let flat = true;
    for (let a = -2; a <= 2 && flat; a++) for (let b = -2; b <= 2 && flat; b++) {
      if (Math.abs(this.heightAt(x + a * 30, z + b * 30) - y) > 6) flat = false;
    }
    if (!flat) continue;
    if (out.some(c => G3.dist2(c.x, c.z, x, z) < 500)) continue;
    out.push({ x: x, z: z, y: y });
  }
  return out;
};

// Builds the terrain mesh, the water, and the city towers.
SKY.Terrain.prototype.build = function (scene) {
  const N = SKY.N, C = SKY.CELL, w = N + 1;
  const geo = new THREE.PlaneGeometry(SKY.WORLD, SKY.WORLD, N, N);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let k = 0; k < pos.count; k++) {
    // Look the height up by world position, so the rotated plane's row order does not matter.
    const i = Math.round((pos.getX(k) + SKY.WORLD / 2) / C), j = Math.round((pos.getZ(k) + SKY.WORLD / 2) / C);
    const y = this.h[j * w + i];
    pos.setY(k, y);
    // Blend biomes instead of hard bands: slope decides rock, height decides sand, grass and snow
    const at = (a, b) => this.h[Math.min(N, Math.max(0, b)) * w + Math.min(N, Math.max(0, a))];
    const slope = Math.hypot(at(i + 1, j) - at(i - 1, j), at(i, j + 1) - at(i, j - 1)) / (2 * C);
    const cl = (v) => Math.min(1, Math.max(0, v));
    const rockiness = cl((slope - 0.45) / 0.4) * (y > 1.5 ? 1 : 0);
    const shore = cl((y - 0.6) / 3.2);                 // sand fades into grass near the water
    const jitter = 0.97 + Math.random() * 0.06;
    const grass = [0.28 * jitter, 0.50 * jitter, 0.22 * jitter];
    const sand = [0.80, 0.74, 0.52];
    const rock = [0.44 * jitter, 0.41 * jitter, 0.38 * jitter];
    const snowAmt = cl((y - 130) / 25);
    const mixc = (a, b, t) => a + (b - a) * t;
    let r = mixc(sand[0], grass[0], shore), g2 = mixc(sand[1], grass[1], shore), b2 = mixc(sand[2], grass[2], shore);
    r = mixc(r, rock[0], rockiness); g2 = mixc(g2, rock[1], rockiness); b2 = mixc(b2, rock[2], rockiness);
    r = mixc(r, 0.95, snowAmt); g2 = mixc(g2, 0.96, snowAmt); b2 = mixc(b2, 0.98, snowAmt);
    c.setRGB(r, g2, b2);
    if (y < 0) c.setRGB(0.22, 0.30, 0.28);
    col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: false }));
  mesh.receiveShadow = true;
  scene.add(mesh);
  this.mesh = mesh;
  // Ocean: a big blue sheet at sea level with a slightly brighter far field.
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(SKY.WORLD * 3, SKY.WORLD * 3), new THREE.MeshStandardMaterial({ color: 0x1d5f9a, roughness: 0.35, metalness: 0.1 }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = 0.2;
  scene.add(sea);
  this.sea = sea;
  // Cities: clusters of instanced towers on each city spot.
  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  const towerMat = new THREE.MeshStandardMaterial({ color: 0xd7d9de, roughness: 0.6 });
  const R = G3.makeRng(this.seed + 8);
  const items = [];
  for (const city of this.cities) {
    for (let k = 0; k < 42; k++) {
      const x = city.x + (R() - 0.5) * 140, z = city.z + (R() - 0.5) * 140;
      const hgt = 14 + Math.pow(R(), 2.2) * 90;
      items.push({ x: x, y: this.heightAt(x, z), z: z, w: 9 + R() * 8, h: hgt, d: 9 + R() * 8, c: R() });
    }
  }
  const im = new THREE.InstancedMesh(towerGeo, towerMat, items.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const cc = new THREE.Color();
  items.forEach((t, k) => {
    p.set(t.x, t.y + t.h / 2, t.z); s.set(t.w, t.h, t.d);
    m.compose(p, q, s); im.setMatrixAt(k, m);
    cc.setHSL(0.58, 0.05, 0.55 + t.c * 0.3);
    im.setColorAt(k, cc);
  });
  im.castShadow = true;
  scene.add(im);
  this.towers = items;
  this.towerMesh = im;
  // Tower lights at night are not needed here; the scene stays in daylight.
};

// True if a point is inside a tower's footprint (for collisions with buildings).
SKY.Terrain.prototype.inTower = function (x, y, z) {
  for (const t of this.towers) {
    if (y > t.y + t.h) continue;
    if (Math.abs(x - t.x) < t.w / 2 && Math.abs(z - t.z) < t.d / 2 && y < t.y + t.h) return true;
  }
  return false;
};
