/* ==========================================================================
   VICE STREETS — world.js
   Procedural city: an 8 x 8 grid of 70 m blocks separated by 14 m roads.
   Builds the meshes (roads, sidewalks, buildings, parks, trees, lamps,
   traffic lights, road markings), a collision grid used by players, cars and
   bullets, the traffic-light cycle, and a pre-rendered minimap image.
   ========================================================================== */

VS.M_FOOT = 1;     // collider blocks people on foot
VS.M_CAR = 2;      // collider blocks vehicles
VS.M_BULLET = 4;   // collider stops bullets

VS.world = (function () {
  const C = VS.CFG;
  const P = C.P, HR = C.HALF_ROAD, SW = C.SIDEWALK, BS = P - 2 * HR; // block size = 70
  const N = C.BLOCKS, SIZE = C.SIZE;
  const R = VS.R;

  const W = {
    P: P, HR: HR, SW: SW, BS: BS, N: N, SIZE: SIZE,
    colliders: [],
    grid: new Map(),
    blocks: [],
    nightMats: [],     // materials whose emissive glow follows the time of day
    lampMats: [],
    clock: 0,
    minimapCanvas: null,
    spawn: null,
    hospital: null,
    policeStation: null,
    scene: null,
    trafficHeads: null,
    lampHeads: null,
    headColor: null,
    texCache: {}
  };

  /* ---------------- collision grid ---------------- */
  const CELL = P;
  function cellKey(cx, cz) { return cx + ',' + cz; }
  W.addCollider = function (c) {
    W.colliders.push(c);
    const cx0 = Math.floor(c.x0 / CELL), cx1 = Math.floor(c.x1 / CELL);
    const cz0 = Math.floor(c.z0 / CELL), cz1 = Math.floor(c.z1 / CELL);
    for (let x = cx0; x <= cx1; x++) for (let z = cz0; z <= cz1; z++) {
      const k = cellKey(x, z);
      if (!W.grid.has(k)) W.grid.set(k, []);
      W.grid.get(k).push(c);
    }
    return c;
  };
  // Calls fn for every collider that might overlap the rectangle.
  W.forEachNear = function (x0, x1, z0, z1, fn) {
    const cx0 = Math.floor(x0 / CELL), cx1 = Math.floor(x1 / CELL);
    const cz0 = Math.floor(z0 / CELL), cz1 = Math.floor(z1 / CELL);
    const seen = new Set();
    for (let x = cx0; x <= cx1; x++) for (let z = cz0; z <= cz1; z++) {
      const list = W.grid.get(cellKey(x, z));
      if (!list) continue;
      for (const c of list) {
        if (seen.has(c)) continue;
        seen.add(c);
        fn(c);
      }
    }
  };
  // Pushes a circle (x, z, radius r) out of every collider that matches mask.
  // Returns {x, z, hit, nx, nz} where (nx, nz) is the average contact normal.
  W.pushOut = function (x, z, r, mask) {
    let hit = false, nx = 0, nz = 0, count = 0;
    W.forEachNear(x - r, x + r, z - r, z + r, c => {
      if (!(c.mask & mask)) return;
      if (c.h !== undefined && c.h <= 0.05) return;
      const px = VS.clamp(x, c.x0, c.x1), pz = VS.clamp(z, c.z0, c.z1);
      let dx = x - px, dz = z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) return;
      hit = true;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        const push = r - d;
        x += dx / d * push;
        z += dz / d * push;
        nx += dx / d; nz += dz / d; count++;
      } else {
        // Centre is inside the box: exit through the nearest face.
        const left = x - c.x0, right = c.x1 - x, top = z - c.z0, bottom = c.z1 - z;
        const m = Math.min(left, right, top, bottom);
        if (m === left) { x = c.x0 - r; nx -= 1; }
        else if (m === right) { x = c.x1 + r; nx += 1; }
        else if (m === top) { z = c.z0 - r; nz -= 1; }
        else { z = c.z1 + r; nz += 1; }
        count++;
      }
    });
    if (count) {
      const l = Math.hypot(nx, nz) || 1;
      nx /= l; nz /= l;
    }
    return { x: x, z: z, hit: hit, nx: nx, nz: nz };
  };
  // True if point (x, z) is inside any collider matching mask.
  W.solidAt = function (x, z, mask) {
    let found = false;
    W.forEachNear(x, x, z, z, c => {
      if (found || !(c.mask & mask)) return;
      if (x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1) found = true;
    });
    return found;
  };
  // Ray vs axis-aligned box slab test. Returns distance or -1.
  W.rayBox = function (ox, oy, oz, dx, dy, dz, b) {
    let tmin = 0, tmax = 1e9;
    const o = [ox, oy, oz], d = [dx, dy, dz];
    const lo = [b.x0, 0, b.z0], hi = [b.x1, b.h, b.z1];
    for (let i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-9) {
        if (o[i] < lo[i] || o[i] > hi[i]) return -1;
      } else {
        let t1 = (lo[i] - o[i]) / d[i], t2 = (hi[i] - o[i]) / d[i];
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        if (t1 > tmin) tmin = t1;
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) return -1;
      }
    }
    return tmin;
  };
  W.blockAt = function (x, z) {
    const bi = Math.floor((x - HR) / P), bj = Math.floor((z - HR) / P);
    if (bi < 0 || bj < 0 || bi >= N || bj >= N) return null;
    return W.blocks[bj * N + bi];
  };

  /* ---------------- helpers for random positions and lanes ---------------- */
  // Random point on a sidewalk strip, 1.5 m in from the road edge.
  W.randSidewalk = function () {
    const bi = VS.randInt(0, N - 1), bj = VS.randInt(0, N - 1);
    const x0 = bi * P + HR, z0 = bj * P + HR;
    const t = VS.rand(4, BS - 4), side = VS.randInt(0, 3), inset = 1.5;
    let x, z, h;
    if (side === 0) { x = x0 + t; z = z0 + inset; h = 0; }
    else if (side === 1) { x = x0 + BS - inset; z = z0 + t; h = Math.PI / 2; }
    else if (side === 2) { x = x0 + t; z = z0 + BS - inset; h = Math.PI; }
    else { x = x0 + inset; z = z0 + t; h = -Math.PI / 2; }
    return { x: x, z: z, h: h };
  };
  // Random spot in the middle of a road segment, in the lane for the given direction.
  // dir = [di, dj] with one component 0. Lane is the right-hand side of travel.
  W.lanePoint = function (ai, aj, bi, bj, t, laneOffset) {
    const ax = ai * P, az = aj * P, bx = bi * P, bz = bj * P;
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1;
    const ux = dx / len, uz = dz / len;
    const rx = uz, rz = -ux;   // right-hand vector for forward (ux, uz)
    const off = laneOffset === undefined ? C.LANE : laneOffset;
    return {
      x: ax + dx * t + rx * off,
      z: az + dz * t + rz * off,
      h: Math.atan2(ux, uz)    // heading for forward (sin h, cos h)
    };
  };
  W.randRoadPoint = function () {
    const horiz = VS.R() < 0.5;
    let x, z, h;
    if (horiz) {
      const j = VS.randInt(0, N), i = VS.randInt(0, N - 1);
      const dir = VS.R() < 0.5 ? 1 : -1;
      const lp = W.lanePoint(dir > 0 ? i : i + 1, j, dir > 0 ? i + 1 : i, j, VS.rand(0.1, 0.9));
      x = lp.x; z = lp.z; h = lp.h;
    } else {
      const i = VS.randInt(0, N), j = VS.randInt(0, N - 1);
      const dir = VS.R() < 0.5 ? 1 : -1;
      const lp = W.lanePoint(i, dir > 0 ? j : j + 1, i, dir > 0 ? j + 1 : j, VS.rand(0.1, 0.9));
      x = lp.x; z = lp.z; h = lp.h;
    }
    return { x: x, z: z, h: h };
  };
  // Parked-car spot: along the curb of a random road, facing the way of the lane.
  // Cars park 5.3 m from the road centre line, against the kerb on either side.
  W.randParkSpot = function () {
    const horiz = VS.R() < 0.5;
    const side = VS.R() < 0.5 ? 1 : -1;
    const off = 5.3 * side;
    const t = VS.rand(0.1, 0.9);
    let lp;
    if (horiz) {
      const j = VS.randInt(0, N), i = VS.randInt(0, N - 1);
      lp = W.lanePoint(i, j, i + 1, j, t, off);
    } else {
      const i = VS.randInt(0, N), j = VS.randInt(0, N - 1);
      lp = W.lanePoint(i, j, i, j + 1, t, off);
    }
    // Parked cars face the way of the nearest lane: flip heading for the far-side curb.
    const h = side > 0 ? lp.h : lp.h + Math.PI;
    return { x: lp.x, z: lp.z, h: h };
  };

  // Traffic-light state for the north-south and east-west axes of an intersection.
  W.signal = function (i, j) {
    const off = ((i + j) % 2) * 12;
    const t = (W.clock + off) % 24;
    let ns, ew;
    if (t < 10) { ns = 'g'; ew = 'r'; }
    else if (t < 12) { ns = 'y'; ew = 'r'; }
    else if (t < 22) { ns = 'r'; ew = 'g'; }
    else { ns = 'r'; ew = 'y'; }
    return { ns: ns, ew: ew };
  };

  /* ---------------- textures ---------------- */
  function canvasTex(w, h, draw, repeatX, repeatY) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    draw(g, w, h);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX || 1, repeatY || 1);
    t.anisotropy = 4;
    return t;
  }
  function noiseFill(g, w, h, base, amount) {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < w * h / 6; i++) {
      const v = Math.floor(R() * 255);
      g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + amount + ')';
      g.fillRect(Math.floor(R() * w), Math.floor(R() * h), 1 + Math.floor(R() * 2), 1);
    }
  }
  W.buildTextures = function () {
    W.tex = {};
    W.tex.asphalt = canvasTex(256, 256, (g, w, h) => noiseFill(g, w, h, '#3b3f47', 0.18), N * 6, N * 6);
    W.tex.concrete = canvasTex(256, 256, (g, w, h) => {
      noiseFill(g, w, h, '#8d9097', 0.12);
      g.strokeStyle = 'rgba(40,40,44,0.35)'; g.lineWidth = 2;
      g.strokeRect(0, 0, w, h);
    }, N * 10, N * 10);
    W.tex.grass = canvasTex(256, 256, (g, w, h) => noiseFill(g, w, h, '#3f7d3a', 0.35), 6, 6);
    W.tex.plaza = canvasTex(256, 256, (g, w, h) => {
      noiseFill(g, w, h, '#a39f96', 0.1);
      g.strokeStyle = 'rgba(60,58,54,0.5)'; g.lineWidth = 3;
      for (let k = 0; k <= 256; k += 64) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 256); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(256, k); g.stroke(); }
    }, 4, 4);
    W.tex.facades = [];
    const palettes = [
      { wall: '#b9a58a', win: '#253040' },   // tan stone
      { wall: '#6f7782', win: '#1c2633' },   // grey concrete
      { wall: '#7d3f36', win: '#21242c' },   // red brick
      { wall: '#3e6a8f', win: '#16202c' },   // blue glass
      { wall: '#d6d2c8', win: '#2b3a4c' },   // cream
      { wall: '#4a4f58', win: '#101720' }    // dark office
    ];
    for (const pal of palettes) {
      const litCanvas = document.createElement('canvas'); litCanvas.width = 256; litCanvas.height = 256;
      const lg = litCanvas.getContext('2d');
      lg.fillStyle = '#000'; lg.fillRect(0, 0, 256, 256);
      const dayCanvas = document.createElement('canvas'); dayCanvas.width = 256; dayCanvas.height = 256;
      const dg = dayCanvas.getContext('2d');
      dg.fillStyle = pal.wall; dg.fillRect(0, 0, 256, 256);
      noiseFill(dg, 256, 256, pal.wall, 0.08);
      for (let cx = 0; cx < 4; cx++) for (let cy = 0; cy < 8; cy++) {
        const x = 14 + cx * 60, y = 14 + cy * 30;
        dg.fillStyle = pal.win; dg.fillRect(x, y, 34, 20);
        dg.fillStyle = 'rgba(255,255,255,0.12)'; dg.fillRect(x, y, 34, 4);
        dg.fillStyle = 'rgba(0,0,0,0.25)'; dg.fillRect(x, y + 20, 34, 2);
        if (R() < 0.35) {
          lg.fillStyle = R() < 0.8 ? '#ffd27a' : '#bfe6ff';
          lg.fillRect(x, y, 34, 20);
        }
      }
      const map = new THREE.CanvasTexture(dayCanvas);
      const emis = new THREE.CanvasTexture(litCanvas);
      for (const t of [map, emis]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }
      W.tex.facades.push({ map: map, emis: emis });
    }
    W.tex.roof = canvasTex(64, 64, (g, w, h) => noiseFill(g, w, h, '#2b2e34', 0.15), 2, 2);
  };

  /* ---------------- meshes ---------------- */
  function std(opts) { return new THREE.MeshStandardMaterial(opts); }
  function addInstanced(scene, geo, mat, list, setColor) {
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const e = new THREE.Euler();
    const col = new THREE.Color();
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      p.set(it.x, it.y || 0, it.z);
      e.set(it.rx || 0, it.ry || 0, it.rz || 0);
      q.setFromEuler(e);
      s.set(it.sx === undefined ? 1 : it.sx, it.sy === undefined ? 1 : it.sy, it.sz === undefined ? 1 : it.sz);
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
      if (setColor) { setColor(i, col, it); mesh.setColorAt(i, col); }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }

  // Building facade: side walls use a facade texture, the roof is plain.
  function makeBuilding(scene, x0, x1, z0, z1, h, tint) {
    const w = x1 - x0, d = z1 - z0;
    const fac = W.tex.facades[Math.floor(R() * W.tex.facades.length)];
    const map = fac.map.clone(), emis = fac.emis.clone();
    map.needsUpdate = true; emis.needsUpdate = true;
    map.repeat.set(Math.max(1, Math.round(w / 9)), Math.max(1, Math.round(h / 4)));
    emis.repeat.copy(map.repeat);
    const sideMat = std({ map: map, emissiveMap: emis, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.85, metalness: 0.05, color: tint || 0xffffff });
    W.nightMats.push(sideMat);
    const roofMat = std({ map: W.tex.roof, color: 0x30333a, roughness: 0.95 });
    const mats = [sideMat, sideMat, roofMat, roofMat, sideMat, sideMat];
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mats);
    mesh.position.set((x0 + x1) / 2, h / 2, (z0 + z1) / 2);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    // A cornice ledge on top of taller buildings adds a little silhouette detail.
    if (h > 30) {
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 1.2, d + 0.8), std({ color: 0x3a3d44, roughness: 0.9 }));
      ledge.position.set(mesh.position.x, h + 0.6, mesh.position.z);
      ledge.castShadow = true;
      scene.add(ledge);
    }
    return { x0: x0, x1: x1, z0: z0, z1: z1, h: h, mesh: mesh };
  }

  /* ---------------- build ---------------- */
  W.build = function (scene) {
    W.scene = scene;
    W.buildTextures();
    const matAsphalt = std({ map: W.tex.asphalt, roughness: 0.95 });
    const matConcrete = std({ map: W.tex.concrete, roughness: 0.9 });
    const matGrass = std({ map: W.tex.grass, roughness: 1 });
    const matPlaza = std({ map: W.tex.plaza, roughness: 0.85 });

    // Base ground (sidewalks and open ground) and roads on top of it.
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(SIZE + 80, SIZE + 80), matConcrete);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(SIZE / 2, -0.01, SIZE / 2);
    ground.receiveShadow = true;
    scene.add(ground);

    // Horizontal and vertical road strips span the whole city.
    for (let j = 0; j <= N; j++) {
      const r = new THREE.Mesh(new THREE.PlaneGeometry(SIZE + P, C.ROAD_W), matAsphalt);
      r.rotation.x = -Math.PI / 2;
      r.position.set(SIZE / 2, 0.02, j * P);
      r.receiveShadow = true;
      scene.add(r);
    }
    for (let i = 0; i <= N; i++) {
      const r = new THREE.Mesh(new THREE.PlaneGeometry(C.ROAD_W, SIZE + P), matAsphalt);
      r.rotation.x = -Math.PI / 2;
      r.position.set(i * P, 0.02, SIZE / 2);
      r.receiveShadow = true;
      scene.add(r);
    }
    // The outer edge of each road strip is a curb: keep cars off the sidewalk.
    const edge = 1000;
    W.addCollider({ x0: -edge, x1: SIZE + P + edge, z0: -edge, z1: -HR - 1, mask: VS.M_CAR | VS.M_FOOT | VS.M_BULLET, h: 3, kind: 'edge' });
    W.addCollider({ x0: -edge, x1: SIZE + P + edge, z0: SIZE + HR + 1, z1: SIZE + P + edge, mask: VS.M_CAR | VS.M_FOOT | VS.M_BULLET, h: 3, kind: 'edge' });
    W.addCollider({ x0: -edge, x1: -HR - 1, z0: -edge, z1: SIZE + P + edge, mask: VS.M_CAR | VS.M_FOOT | VS.M_BULLET, h: 3, kind: 'edge' });
    W.addCollider({ x0: SIZE + HR + 1, x1: SIZE + P + edge, z0: -edge, z1: SIZE + P + edge, mask: VS.M_CAR | VS.M_FOOT | VS.M_BULLET, h: 3, kind: 'edge' });

    // Blocks.
    const buildingMeshes = [];
    for (let bj = 0; bj < N; bj++) for (let bi = 0; bi < N; bi++) {
      const x0 = bi * P + HR, z0 = bj * P + HR, x1 = x0 + BS, z1 = z0 + BS;
      const centreDist = Math.hypot(bi - (N - 1) / 2, bj - (N - 1) / 2) / ((N - 1) / 2);
      const roll = R();
      const block = { bi: bi, bj: bj, x0: x0, x1: x1, z0: z0, z1: z1, kind: 'bld', buildings: [] };
      // Sidewalk ring and curb blocking car movement off the road.
      const sidewalkMat = matConcrete;
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(BS, BS), sidewalkMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set((x0 + x1) / 2, 0.01, (z0 + z1) / 2);
      ring.receiveShadow = true;
      scene.add(ring);
      W.addCollider({ x0: x0 - 0.5, x1: x0 + 0.2, z0: z0, z1: z1, mask: VS.M_CAR, h: 0.4, kind: 'curb' });
      W.addCollider({ x0: x1 - 0.2, x1: x1 + 0.5, z0: z0, z1: z1, mask: VS.M_CAR, h: 0.4, kind: 'curb' });
      W.addCollider({ x0: x0, x1: x1, z0: z0 - 0.5, z1: z0 + 0.2, mask: VS.M_CAR, h: 0.4, kind: 'curb' });
      W.addCollider({ x0: x0, x1: x1, z0: z1 - 0.2, z1: z1 + 0.5, mask: VS.M_CAR, h: 0.4, kind: 'curb' });

      const ix0 = x0 + 6, ix1 = x1 - 6, iz0 = z0 + 6, iz1 = z1 - 6;
      if (roll < 0.2) {
        block.kind = 'park';
        const g = new THREE.Mesh(new THREE.PlaneGeometry(ix1 - ix0, iz1 - iz0), matGrass);
        g.rotation.x = -Math.PI / 2;
        g.position.set((ix0 + ix1) / 2, 0.03, (iz0 + iz1) / 2);
        g.receiveShadow = true;
        scene.add(g);
        // Fountain in the middle of the park.
        const fountain = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 0.6, 20), std({ color: 0xbfc5cc, roughness: 0.7 }));
        fountain.position.set((ix0 + ix1) / 2, 0.3, (iz0 + iz1) / 2);
        scene.add(fountain);
        const water = new THREE.Mesh(new THREE.CylinderGeometry(3.7, 3.7, 0.1, 20), std({ color: 0x3b7fb3, roughness: 0.1, metalness: 0.2 }));
        water.position.set((ix0 + ix1) / 2, 0.62, (iz0 + iz1) / 2);
        scene.add(water);
        W.addCollider({ x0: (ix0 + ix1) / 2 - 4.6, x1: (ix0 + ix1) / 2 + 4.6, z0: (iz0 + iz1) / 2 - 4.6, z1: (iz0 + iz1) / 2 + 4.6, mask: VS.M_FOOT | VS.M_CAR | VS.M_BULLET, h: 0.9, kind: 'fountain' });
        block.trees = [];
        for (let k = 0; k < 7; k++) block.trees.push({ x: VS.rand(ix0 + 3, ix1 - 3), z: VS.rand(iz0 + 3, iz1 - 3) });
        block.benches = [{ x: ix0 + 4, z: (iz0 + iz1) / 2, ry: Math.PI / 2 }, { x: ix1 - 4, z: (iz0 + iz1) / 2, ry: -Math.PI / 2 }];
      } else if (roll < 0.28) {
        block.kind = 'plaza';
        const g = new THREE.Mesh(new THREE.PlaneGeometry(ix1 - ix0, iz1 - iz0), matPlaza);
        g.rotation.x = -Math.PI / 2;
        g.position.set((ix0 + ix1) / 2, 0.03, (iz0 + iz1) / 2);
        g.receiveShadow = true;
        scene.add(g);
        block.benches = [{ x: (ix0 + ix1) / 2, z: iz0 + 3, ry: 0 }, { x: (ix0 + ix1) / 2, z: iz1 - 3, ry: 0 }];
        block.trees = [];
      } else {
        // One large building or two smaller ones.
        const tall = 1 - centreDist;
        const hMax = 16 + tall * 55;
        const split = R() < 0.45;
        if (split) {
          const gap = 4 + R() * 3;
          const midx = (ix0 + ix1) / 2;
          const hA = VS.rand(10, hMax), hB = VS.rand(10, hMax);
          block.buildings.push(makeBuilding(scene, ix0, midx - gap / 2, iz0, iz1, hA));
          block.buildings.push(makeBuilding(scene, midx + gap / 2, ix1, iz0, iz1, hB));
        } else {
          const inset = R() * 4;
          block.buildings.push(makeBuilding(scene, ix0 + inset, ix1 - inset, iz0 + inset, iz1 - inset, VS.rand(10, hMax)));
        }
        block.trees = [];
        block.benches = [];
        for (const b of block.buildings) {
          W.addCollider({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, h: b.h, mask: VS.M_FOOT | VS.M_CAR | VS.M_BULLET, kind: 'building', mesh: b.mesh });
        }
      }
      W.blocks.push(block);
    }

    // Street furniture and vegetation.
    buildProps(scene);

    // Traffic signals: one instanced mesh of small lamp heads at each corner of each intersection.
    const headGeo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
    const headMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const heads = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const cx = i * P, cz = j * P;
      // Pole corners sit just outside the road edge.
      heads.push({ x: cx + HR + 0.6, y: 4.8, z: cz + HR + 0.6, axis: 'ns', k: 0 });
      heads.push({ x: cx - HR - 0.6, y: 4.8, z: cz - HR - 0.6, axis: 'ew', k: 1 });
      heads.push({ x: cx + HR + 0.6, y: 4.8, z: cz - HR - 0.6, axis: 'ns', k: 2 });
      heads.push({ x: cx - HR - 0.6, y: 4.8, z: cz + HR + 0.6, axis: 'ew', k: 3 });
    }
    W.trafficHeads = addInstanced(scene, headGeo, headMat, heads, (idx, col, it) => { col.setRGB(1, 0, 0); });
    W.trafficList = heads;
    W.intersectionCount = (N + 1) * (N + 1);

    // Zebra crossings at every intersection side.
    const zebraGeo = new THREE.BoxGeometry(0.55, 0.02, 3.2);
    const zebraMat = std({ color: 0xe8e8e8, roughness: 0.9 });
    const zebra = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const cx = i * P, cz = j * P;
      for (let s = -3; s <= 3; s++) {
        zebra.push({ x: cx + s * 1.5, y: 0.03, z: cz - (HR + 2.2), ry: 0 });
        zebra.push({ x: cx + s * 1.5, y: 0.03, z: cz + (HR + 2.2), ry: 0 });
      }
    }
    // Zebras are a visual detail; instancing keeps the draw call count low.
    const zebraMesh = addInstanced(scene, zebraGeo, zebraMat, zebra, null);
    zebraMesh.castShadow = false;

    // Dashed yellow centre lines along every road.
    const dashGeo = new THREE.BoxGeometry(3, 0.02, 0.22);
    const dashMat = std({ color: 0xf2c94c, roughness: 0.8 });
    const dashes = [];
    for (let j = 0; j <= N; j++) {
      for (let x = -HR + 4; x < SIZE + HR; x += 7) {
        if (Math.abs(x - Math.round(x / P) * P) < HR + 0.5) continue;
        dashes.push({ x: x, y: 0.03, z: j * P, ry: 0 });
      }
    }
    for (let i = 0; i <= N; i++) {
      for (let z = -HR + 4; z < SIZE + HR; z += 7) {
        if (Math.abs(z - Math.round(z / P) * P) < HR + 0.5) continue;
        dashes.push({ x: i * P, y: 0.03, z: z, ry: Math.PI / 2 });
      }
    }
    addInstanced(scene, dashGeo, dashMat, dashes, null);

    // Lamps and their emissive heads, placed on block corners.
    const lampPoles = [];
    for (const b of W.blocks) {
      const corners = [[b.x0 + 1.5, b.z0 + 1.5], [b.x1 - 1.5, b.z0 + 1.5], [b.x0 + 1.5, b.z1 - 1.5], [b.x1 - 1.5, b.z1 - 1.5]];
      for (const c of corners) lampPoles.push({ x: c[0], y: 0, z: c[1] });
    }
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.12, 6.5, 8);
    const poleMat = std({ color: 0x2a2e36, roughness: 0.6, metalness: 0.4 });
    addInstanced(scene, poleGeo, poleMat, lampPoles.map(p => ({ x: p.x, y: 3.25, z: p.z })), null);
    const lampGeo = new THREE.SphereGeometry(0.35, 8, 6);
    const lampMat = new THREE.MeshBasicMaterial({ color: 0x3a3a3a });
    W.lampMat = lampMat;
    W.lampHeads = addInstanced(scene, lampGeo, lampMat, lampPoles.map(p => ({ x: p.x, y: 6.6, z: p.z })), null);
    W.lampHeads.castShadow = false;

    // Spawn points.
    W.spawn = { x: 4 * P + 9, z: 4 * P + 9 };        // city centre intersection (sidewalk corner)
    W.hospital = { x: 1 * P + 9, z: 6 * P + 9 };
    W.policeStation = { x: 6 * P + 9, z: 1 * P + 9 };

    W.buildMinimap();
  };

  function buildProps(scene) {
    const trees = [];
    for (const b of W.blocks) {
      if (b.trees) for (const t of b.trees) trees.push({ x: t.x, z: t.z });
      // Street trees along the sidewalk.
      for (let k = 0; k < 4; k++) {
        if (R() < 0.45) continue;
        const t = 10 + k * 16 + R() * 3;
        trees.push({ x: b.x0 + t, z: b.z0 + 1.8 });
        trees.push({ x: b.x0 + t, z: b.z1 - 1.8 });
      }
    }
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.3, 3.2, 6);
    const trunkMat = std({ color: 0x5a4330, roughness: 1 });
    const foliageGeo = new THREE.IcosahedronGeometry(2.2, 0);
    const foliageMat = std({ color: 0x2f6b34, roughness: 0.95, flatShading: true });
    const tl = trees.map(t => ({ x: t.x, y: 1.6, z: t.z }));
    addInstanced(scene, trunkGeo, trunkMat, tl, null);
    addInstanced(scene, foliageGeo, foliageMat, trees.map(t => ({ x: t.x, y: 4.2, z: t.z, sx: 1, sy: 1.1, sz: 1 })), (idx, col) => {
      const v = 0.85 + R() * 0.3;
      col.setRGB(0.18 * v, 0.42 * v, 0.2 * v);
    });
    // Benches.
    const benches = [];
    for (const b of W.blocks) if (b.benches) for (const bn of b.benches) benches.push(bn);
    const seat = new THREE.BoxGeometry(2.0, 0.12, 0.6);
    const back = new THREE.BoxGeometry(2.0, 0.6, 0.1);
    const benchMat = std({ color: 0x6b4e33, roughness: 0.9 });
    addInstanced(scene, seat, benchMat, benches.map(b => ({ x: b.x, y: 0.5, z: b.z, ry: b.ry })), null);
    // The backrest sits 0.3 m behind the seat, on the side away from the walkway.
    addInstanced(scene, back, benchMat, benches.map(b => {
      // Bench long axis is X when ry = 0 (back sits at -Z) and Z when ry = ±PI/2 (back sits at -X).
      const alongX = Math.abs(Math.sin(b.ry)) < 0.5;
      return {
        x: alongX ? b.x : b.x - (b.ry > 0 ? 0.3 : -0.3),
        y: 0.85,
        z: alongX ? b.z - 0.3 : b.z,
        ry: b.ry
      };
    }), null);
  }

  /* ---------------- minimap base image ---------------- */
  W.buildMinimap = function () {
    const S = 800, k = S / (SIZE + P);
    const cv = document.createElement('canvas');
    cv.width = S; cv.height = S;
    const g = cv.getContext('2d');
    g.fillStyle = '#20252e';
    g.fillRect(0, 0, S, S);
    const tx = x => (x + HR) * k, tz = z => (z + HR) * k;
    for (const b of W.blocks) {
      g.fillStyle = b.kind === 'park' ? '#2f6b34' : b.kind === 'plaza' ? '#8d897f' : '#4c5260';
      g.fillRect(tx(b.x0), tz(b.z0), (b.x1 - b.x0) * k, (b.z1 - b.z0) * k);
      if (b.buildings) for (const bd of b.buildings) {
        g.fillStyle = '#7d8593';
        g.fillRect(tx(bd.x0), tz(bd.z0), (bd.x1 - bd.x0) * k, (bd.z1 - bd.z0) * k);
      }
    }
    W.minimapCanvas = cv;
    W.minimapScale = k;
  };

  /* ---------------- per-frame update ---------------- */
  W.update = function (dt, night01) {
    W.clock += dt;
    // Traffic lights.
    if (W.trafficHeads) {
      const col = new THREE.Color();
      let idx = 0;
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
        const s = W.signal(i, j);
        for (let k = 0; k < 4; k++) {
          const it = W.trafficList[idx];
          const st = it.axis === 'ns' ? s.ns : s.ew;
          col.set(st === 'g' ? 0x3dff6a : st === 'y' ? 0xffc63d : 0xff3d3d);
          W.trafficHeads.setColorAt(idx, col);
          idx++;
        }
      }
      W.trafficHeads.instanceColor.needsUpdate = true;
    }
    // Night glow of windows and street lamps.
    const glow = VS.clamp(night01, 0, 1);
    for (const m of W.nightMats) m.emissiveIntensity = glow * 0.9;
    if (W.lampMat) W.lampMat.color.setRGB(0.25 + glow * 0.75, 0.22 + glow * 0.6, 0.12 + glow * 0.2);
  };

  // Full city extents in world space, used by the minimap and camera clamp.
  W.bounds = { x0: -HR, x1: SIZE + HR, z0: -HR, z1: SIZE + HR };

  return W;
})();
