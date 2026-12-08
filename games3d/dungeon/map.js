/* ==========================================================================
   DUNGEON DESCENT 3D — map.js
   Procedural dungeon floors. Rooms are carved out of rock and joined by
   corridors; some corridors are dark and some rooms hold traps or a stair
   down. The grid answers collision, line of sight, fog of war and pathing.
   Walls, floors and the ceiling are instanced meshes; torches light the rooms.
   ========================================================================== */

var DUN = window.DUN = {};

DUN.CELL = 2;
DUN.WALL_H = 3;
DUN.T = { ROCK: 1, FLOOR: 0, STAIRS: 2, TRAP: 3, DOOR: 4 };

DUN.Map = function (depth, seed) {
  this.depth = depth;
  this.S = DUN.CELL;
  this.w = 36 + Math.min(20, depth * 2);
  this.h = 30 + Math.min(16, depth * 2);
  this.rng = G3.makeRng(seed);
  this.g = new Uint8Array(this.w * this.h).fill(DUN.T.ROCK);
  this.seen = new Uint8Array(this.w * this.h);      // fog of war: 1 once revealed
  this.rooms = [];
  this.traps = [];
  this.carve();
};

DUN.Map.prototype.idx = function (x, y) { return y * this.w + x; };
DUN.Map.prototype.at = function (x, y) {
  if (x < 0 || y < 0 || x >= this.w || y >= this.h) return DUN.T.ROCK;
  return this.g[y * this.w + x];
};
DUN.Map.prototype.solid = function (x, y) { const v = this.at(x, y); return v === DUN.T.ROCK; };
DUN.Map.prototype.cellOf = function (wx, wz) { return [Math.floor(wx / this.S), Math.floor(wz / this.S)]; };
DUN.Map.prototype.solidAt = function (wx, wz) { const [x, y] = this.cellOf(wx, wz); return this.solid(x, y); };
DUN.Map.prototype.centre = function (x, y) { return { x: (x + 0.5) * this.S, z: (y + 0.5) * this.S }; };
DUN.Map.prototype.free = function (wx, wz, r) {
  r = r || 0.3;
  return !this.solidAt(wx - r, wz - r) && !this.solidAt(wx + r, wz - r) && !this.solidAt(wx - r, wz + r) && !this.solidAt(wx + r, wz + r);
};
DUN.Map.prototype.move = function (x, z, dx, dz, r) {
  if (this.free(x + dx, z, r)) x += dx;
  if (this.free(x, z + dz, r)) z += dz;
  return { x: x, z: z };
};

// Line of sight between two cells: a simple stepped walk.
DUN.Map.prototype.los = function (ax, ay, bx, by) {
  const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
  if (n === 0) return true;
  for (let i = 1; i < n; i++) {
    const x = Math.round(ax + (bx - ax) * i / n), y = Math.round(ay + (by - ay) * i / n);
    if (this.solid(x, y)) return false;
  }
  return true;
};

// Breadth-first path between two cells. Returns the list of cell centres (world space) or null.
DUN.Map.prototype.path = function (sx, sy, tx, ty, limit) {
  if (this.solid(tx, ty)) return null;
  const N = this.w * this.h, prev = new Int32Array(N).fill(-1), seen = new Uint8Array(N);
  const q = [this.idx(sx, sy)];
  seen[q[0]] = 1;
  const target = this.idx(tx, ty);
  let head = 0, found = false;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (head < q.length && head < (limit || 2000)) {
    const cur = q[head++];
    if (cur === target) { found = true; break; }
    const cx = cur % this.w, cy = (cur - cx) / this.w;
    for (const [dx, dy] of dirs) {
      const nx = cx + dx, ny = cy + dy;
      if (this.solid(nx, ny)) continue;
      const ni = this.idx(nx, ny);
      if (seen[ni]) continue;
      seen[ni] = 1; prev[ni] = cur; q.push(ni);
    }
  }
  if (!found) return null;
  const cells = [];
  for (let c = target; c !== -1; c = prev[c]) cells.push(c);
  cells.reverse();
  const out = [];
  for (let i = 1; i < cells.length; i++) { const cx = cells[i] % this.w, cy = (cells[i] - cx) / this.w; out.push(this.centre(cx, cy)); }
  return out;
};

DUN.Map.prototype.randomFloorIn = function (room) {
  const x = room.x0 + 1 + Math.floor(this.rng() * Math.max(1, room.x1 - room.x0 - 1));
  const y = room.y0 + 1 + Math.floor(this.rng() * Math.max(1, room.y1 - room.y0 - 1));
  return { x: x, y: y };
};
DUN.Map.prototype.randomRoom = function (skipFirst) {
  const list = skipFirst ? this.rooms.slice(1) : this.rooms;
  return list[Math.floor(this.rng() * list.length)];
};

DUN.Map.prototype.carve = function () {
  const R = this.rng;
  const rooms = [];
  let tries = 0;
  const target = 9 + Math.floor(this.depth / 3);
  while (rooms.length < target && tries < 3000) {
    tries++;
    const rw = 4 + Math.floor(R() * 5), rh = 4 + Math.floor(R() * 4);
    const x0 = 1 + Math.floor(R() * (this.w - rw - 2)), y0 = 1 + Math.floor(R() * (this.h - rh - 2));
    const r = { x0: x0, y0: y0, x1: x0 + rw, y1: y0 + rh };
    if (rooms.some(o => r.x0 <= o.x1 + 1 && r.x1 + 1 >= o.x0 && r.y0 <= o.y1 + 1 && r.y1 + 1 >= o.y0)) continue;
    rooms.push(r);
  }
  for (const r of rooms) {
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) this.g[this.idx(x, y)] = DUN.T.FLOOR;
  }
  // Corridors: link rooms in order, plus a few loops.
  const cx = r => Math.floor((r.x0 + r.x1) / 2), cy = r => Math.floor((r.y0 + r.y1) / 2);
  const carve = (x0, y0, x1, y1) => {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (this.at(x, y0) === DUN.T.ROCK) this.g[this.idx(x, y0)] = DUN.T.FLOOR;
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) if (this.at(x1, y) === DUN.T.ROCK) this.g[this.idx(x1, y)] = DUN.T.FLOOR;
  };
  for (let i = 1; i < rooms.length; i++) carve(cx(rooms[i - 1]), cy(rooms[i - 1]), cx(rooms[i]), cy(rooms[i]));
  for (let k = 0; k < Math.floor(rooms.length / 3); k++) {
    const a = rooms[Math.floor(R() * rooms.length)], b = rooms[Math.floor(R() * rooms.length)];
    if (a !== b) carve(cx(a), cy(a), cx(b), cy(b));
  }
  // Room types and features.
  rooms.forEach((r, i) => {
    r.torch = R() < 0.6;
    r.kind = i === 0 ? 'start' : i === rooms.length - 1 ? 'stairs' : R() < 0.2 ? 'trap' : 'room';
  });
  this.rooms = rooms;
  // Stairs down in the last room.
  const last = rooms[rooms.length - 1];
  this.stairs = { x: cx(last), y: cy(last) };
  this.g[this.idx(this.stairs.x, this.stairs.y)] = DUN.T.STAIRS;
  // Spike traps in trap rooms.
  for (const r of rooms) {
    if (r.kind !== 'trap') continue;
    for (let k = 0; k < 3; k++) {
      const p = this.randomFloorIn(r);
      if (this.at(p.x, p.y) !== DUN.T.FLOOR) continue;
      this.g[this.idx(p.x, p.y)] = DUN.T.TRAP;
      this.traps.push({ x: p.x, y: p.y, armed: true, cool: 0 });
    }
  }
  this.start = this.centre(cx(rooms[0]), cy(rooms[0]));
};

// Reveals cells near a point with line of sight, for fog of war.
DUN.Map.prototype.reveal = function (px, py, radius) {
  const r = Math.ceil(radius);
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (dx * dx + dy * dy > radius * radius) continue;
    const x = px + dx, y = py + dy;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) continue;
    if (this.los(px, py, x, y) && !this.seen[this.idx(x, y)]) {
      this.seen[this.idx(x, y)] = 1;
      this.fogDirty = true;
    }
  }
};

// Builds the instanced walls, floors, traps and ceiling into the scene.
DUN.Map.prototype.build = function (scene) {
  const S = this.S;
  const walls = [], floors = [], traps = [];
  for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
    const v = this.at(x, y);
    if (v === DUN.T.ROCK) {
      let touch = false;
      for (let dy = -1; dy <= 1 && !touch; dy++) for (let dx = -1; dx <= 1 && !touch; dx++) if (this.at(x + dx, y + dy) !== DUN.T.ROCK) touch = true;
      if (touch) walls.push({ x: x, y: y });
    } else {
      floors.push({ x: x, y: y, v: v });
      if (v === DUN.T.TRAP) traps.push({ x: x, y: y });
    }
  }
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x5a5148, roughness: 0.95, flatShading: true });
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(S, DUN.WALL_H, S), wallMat, walls.length);
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1);
  const col = new THREE.Color();
  walls.forEach((c, i) => {
    p.set((c.x + 0.5) * S, DUN.WALL_H / 2, (c.y + 0.5) * S);
    m.compose(p, q, sc); im.setMatrixAt(i, m);
    col.setHSL(0.08, 0.1, 0.22 + ((c.x * 7 + c.y * 13) % 5) * 0.02);
    im.setColorAt(i, col);
  });
  im.castShadow = false; im.receiveShadow = true;
  scene.add(im);
  this.wallList = walls;
  this.wallMesh = im;
  this.fogDirty = true;
  const fm = new THREE.InstancedMesh(new THREE.PlaneGeometry(S, S), new THREE.MeshStandardMaterial({ color: 0x4a4540, roughness: 0.9 }), floors.length);
  const fq = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  floors.forEach((c, i) => {
    p.set((c.x + 0.5) * S, 0.01, (c.y + 0.5) * S);
    m.compose(p, fq, sc); fm.setMatrixAt(i, m);
    col.setHSL(0.09, 0.08, c.v === DUN.T.STAIRS ? 0.5 : 0.22 + ((c.x * 3 + c.y * 5) % 4) * 0.015);
    fm.setColorAt(i, col);
  });
  fm.receiveShadow = true;
  scene.add(fm);
  this.floorMesh = fm;
  // Ceiling: one big plane.
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(this.w * S, this.h * S), new THREE.MeshStandardMaterial({ color: 0x2b2722, roughness: 1 }));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(this.w * S / 2, DUN.WALL_H, this.h * S / 2);
  scene.add(ceil);
  // Stairs marker and traps.
  const sp = this.centre(this.stairs.x, this.stairs.y);
  const stair = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.2, 0.5, 8), new THREE.MeshStandardMaterial({ color: 0x7dff8a, emissive: 0x1a6632, emissiveIntensity: 0.8 }));
  stair.position.set(sp.x, 0.25, sp.z);
  scene.add(stair);
  this.stairMesh = stair;
  for (const t of this.traps) {
    const tc = this.centre(t.x, t.y);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(S * 0.8, 0.05, S * 0.8), new THREE.MeshStandardMaterial({ color: 0x6b2a2a, roughness: 0.7 }));
    plate.position.set(tc.x, 0.03, tc.z);
    scene.add(plate);
    t.mesh = plate;
  }
  // Torches: a few warm lights in lit rooms (kept small for performance).
  this.torches = [];
  for (const r of this.rooms) {
    if (!r.torch) continue;
    const c = this.centre(Math.floor((r.x0 + r.x1) / 2), Math.floor((r.y0 + r.y1) / 2));
    const l = new THREE.PointLight(0xffa955, 1.1, 18, 1.6);
    l.position.set(c.x, 2.4, c.z);
    scene.add(l);
    this.torches.push(l);
    if (this.torches.length >= 6) break;
  }
  // Fog-of-war cover: a dark plane per cell that is hidden. Updated by the game.
  this.fogMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(S, 0.1, S), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.9 }), floors.length);
  floors.forEach((c, i) => { p.set((c.x + 0.5) * S, WALL_TOP_COVER, (c.y + 0.5) * S); m.compose(p, q, sc); this.fogMesh.setMatrixAt(i, m); });
  this.fogCells = floors.map(c => this.idx(c.x, c.y));
  scene.add(this.fogMesh);
};
var WALL_TOP_COVER = 0.4;

// Hides the floor and walls that are not revealed yet. Only rewrites when something new was seen.
DUN.Map.prototype.refreshFog = function () {
  if (!this.fogDirty) return;
  this.fogDirty = false;
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1);
  const S = this.S;
  this.fogCells.forEach((cellIdx, i) => {
    const seen = this.seen[cellIdx];
    const sc = seen ? 0.0001 : 1;
    const x = cellIdx % this.w, y = (cellIdx - x) / this.w;
    p.set((x + 0.5) * S, WALL_TOP_COVER, (y + 0.5) * S);
    s.set(sc, 1, sc);
    m.compose(p, q, s);
    this.fogMesh.setMatrixAt(i, m);
  });
  this.fogMesh.instanceMatrix.needsUpdate = true;
  // Walls: shown only once one of their cells has been seen.
  if (this.wallMesh && this.wallList) {
    this.wallList.forEach((c, i) => {
      const seen = this.seen[this.idx(c.x, c.y)];
      p.set((c.x + 0.5) * S, DUN.WALL_H / 2, (c.y + 0.5) * S);
      s.set(1, seen ? 1 : 0.0001, 1);
      m.compose(p, q, s);
      this.wallMesh.setMatrixAt(i, m);
    });
    this.wallMesh.instanceMatrix.needsUpdate = true;
  }
  // Trap plates show only once their cell has been seen.
  for (const t of this.traps) if (t.mesh) t.mesh.visible = !!this.seen[this.idx(t.x, t.y)];
};
