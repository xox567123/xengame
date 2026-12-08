/* ==========================================================================
   HEIST NIGHT — map.js
   Procedural building on a grid. Rooms are carved out of solid wall and
   linked by corridors; some doors are locked. The grid answers everything
   the rest of the game needs: collision, line of sight (for guards and
   cameras), pathfinding (for patrols and chases), and where lights and
   loot go. Walls are drawn as instanced boxes so big buildings stay fast.
   ========================================================================== */

var HEIST = window.HEIST = {};

HEIST.CELL = 2;                  // metres per grid cell
HEIST.WALL_H = 3.2;
HEIST.LEVELS = [
  { id: 'museum', name: 'Night Museum', seed: 701, w: 40, h: 30, rooms: 13, guards: 5, cams: 7, loot: 4, keyGuard: true, value: [900, 1400] },
  { id: 'bank', name: 'Private Bank', seed: 1883, w: 44, h: 32, rooms: 15, guards: 7, cams: 9, loot: 5, keyGuard: true, value: [1200, 1800] },
  { id: 'penthouse', name: 'Penthouse Gallery', seed: 2604, w: 40, h: 34, rooms: 12, guards: 8, cams: 10, loot: 6, keyGuard: true, value: [1600, 2400] }
];

HEIST.Level = function (def, scene) {
  this.def = def;
  this.scene = scene;
  this.S = HEIST.CELL;
  this.w = def.w; this.h = def.h;
  this.rng = G3.makeRng(def.seed);
  const R = this.rng;
  this.g = new Uint8Array(this.w * this.h).fill(1);    // 1 wall, 0 floor, 2 locked door, 3 vault door, 4 open door
  this.rooms = [];
  this.doors = [];
  this.lightMap = new Float32Array(this.w * this.h).fill(0.6);   // 0 dark .. 1 bright
  this.carve(R);
  this.placeDoors(R);
  this.buildMeshes(scene);
};

HEIST.Level.prototype.idx = function (x, y) { return y * this.w + x; };
HEIST.Level.prototype.cellOf = function (wx, wz) { return [Math.floor(wx / this.S), Math.floor(wz / this.S)]; };
HEIST.Level.prototype.at = function (cx, cy) {
  if (cx < 0 || cy < 0 || cx >= this.w || cy >= this.h) return 1;
  return this.g[cy * this.w + cx];
};
// Center of a cell in world space.
HEIST.Level.prototype.centre = function (cx, cy) { return { x: (cx + 0.5) * this.S, z: (cy + 0.5) * this.S }; };
// True if a world point is inside a solid cell (walls and locked doors block walking).
HEIST.Level.prototype.solid = function (wx, wz) {
  const [cx, cy] = this.cellOf(wx, wz);
  const v = this.at(cx, cy);
  return v === 1 || v === 2 || v === 3;
};
// Can a body of radius r stand at (wx, wz)?
HEIST.Level.prototype.free = function (wx, wz, r) {
  r = r || 0.35;
  return !this.solid(wx - r, wz - r) && !this.solid(wx + r, wz - r) && !this.solid(wx - r, wz + r) && !this.solid(wx + r, wz + r);
};
// Moves a circle by (dx, dz), sliding along walls. Returns the new position.
HEIST.Level.prototype.move = function (x, z, dx, dz, r) {
  let nx = x + dx, nz = z;
  if (this.free(nx, nz, r)) x = nx;
  nz = z + dz;
  if (this.free(x, nz, r)) z = nz;
  return { x: x, z: z };
};

// Line of sight between two world points: walks the grid in small steps.
HEIST.Level.prototype.los = function (ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const L = Math.hypot(dx, dz);
  const n = Math.ceil(L / 0.3);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const x = ax + dx * t, z = az + dz * t;
    const [cx, cy] = this.cellOf(x, z);
    const v = this.at(cx, cy);
    if (v === 1 || v === 3 || v === 2) return false;
  }
  return true;
};

// Breadth-first path on the grid. Returns world waypoints (cell centres) or null.
HEIST.Level.prototype.path = function (ax, az, bx, bz, maxNodes) {
  const [sx, sy] = this.cellOf(ax, az), [tx, ty] = this.cellOf(bx, bz);
  if (this.at(tx, ty) === 1 || this.at(tx, ty) === 3) return null;
  const N = this.w * this.h;
  const prev = new Int32Array(N).fill(-1);
  const seen = new Uint8Array(N);
  const q = [this.idx(sx, sy)];
  seen[q[0]] = 1;
  let head = 0, found = false;
  const target = this.idx(tx, ty);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const limit = maxNodes || N;
  while (head < q.length && head < limit) {
    const cur = q[head++];
    if (cur === target) { found = true; break; }
    const cx = cur % this.w, cy = (cur - cx) / this.w;
    for (const [dx, dy] of dirs) {
      const nx = cx + dx, ny = cy + dy;
      const v = this.at(nx, ny);
      if (v === 1 || v === 3 || v === 2) continue;
      const ni = this.idx(nx, ny);
      if (seen[ni]) continue;
      seen[ni] = 1; prev[ni] = cur; q.push(ni);
    }
  }
  if (!found) return null;
  const cells = [];
  let c = target;
  while (c !== -1) { cells.push(c); c = prev[c]; }
  cells.reverse();
  // Turn the cell list into centre points; skip the first (we are already there).
  const out = [];
  for (let i = 1; i < cells.length; i++) {
    const cx = cells[i] % this.w, cy = (cells[i] - cx) / this.w;
    out.push(this.centre(cx, cy));
  }
  return out;
};

// Random open floor cell inside a room of the given kind (or any room).
HEIST.Level.prototype.randomIn = function (kind) {
  const list = kind ? this.rooms.filter(r => r.kind === kind) : this.rooms;
  const r = list.length ? list[Math.floor(this.rng() * list.length)] : this.rooms[0];
  const cx = r.x0 + 1 + Math.floor(this.rng() * Math.max(1, r.x1 - r.x0 - 1));
  const cy = r.y0 + 1 + Math.floor(this.rng() * Math.max(1, r.y1 - r.y0 - 1));
  return { room: r, cx: cx, cy: cy, p: this.centre(cx, cy) };
};

HEIST.Level.prototype.roomAt = function (wx, wz) {
  const [cx, cy] = this.cellOf(wx, wz);
  for (const r of this.rooms) if (cx >= r.x0 && cx <= r.x1 && cy >= r.y0 && cy <= r.y1) return r;
  return null;
};

/* ---------------- generation ---------------- */
HEIST.Level.prototype.carve = function (R) {
  const def = this.def;
  const rooms = [];
  let tries = 0;
  // Rooms: random rectangles that do not touch each other.
  while (rooms.length < def.rooms && tries < 4000) {
    tries++;
    const rw = 3 + Math.floor(R() * 4), rh = 3 + Math.floor(R() * 4);
    const x0 = 1 + Math.floor(R() * (this.w - rw - 2)), y0 = 1 + Math.floor(R() * (this.h - rh - 2));
    const r = { x0: x0, y0: y0, x1: x0 + rw, y1: y0 + rh };
    let ok = true;
    for (const o of rooms) {
      if (r.x0 <= o.x1 + 1 && r.x1 + 1 >= o.x0 && r.y0 <= o.y1 + 1 && r.y1 + 1 >= o.y0) { ok = false; break; }
    }
    if (!ok) continue;
    rooms.push(r);
  }
  // Room kinds: the first is the entrance, the last is the vault, the rest are mixed.
  const kinds = ['hall', 'gallery', 'office', 'corridor-room', 'gallery', 'office'];
  rooms.forEach((r, i) => {
    r.kind = i === 0 ? 'entrance' : i === rooms.length - 1 ? 'vault' : (i % 3 === 0 ? 'gallery' : (i % 3 === 1 ? 'office' : 'hall'));
    r.lit = R() < 0.7;
    r.light = r.lit ? 0.85 : 0.2;
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
      this.g[this.idx(x, y)] = 0;
      if (r.lit) this.lightMap[this.idx(x, y)] = 0.9; else this.lightMap[this.idx(x, y)] = 0.2;
    }
  });
  // Corridors: L-shaped links between consecutive rooms, plus a few extra loops.
  const link = (a, b) => {
    const ax = Math.floor((a.x0 + a.x1) / 2), ay = Math.floor((a.y0 + a.y1) / 2);
    const bx = Math.floor((b.x0 + b.x1) / 2), by = Math.floor((b.y0 + b.y1) / 2);
    const horizFirst = R() < 0.5;
    const carveH = (x0, x1, y) => { for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (this.g[this.idx(x, y)] === 1) this.g[this.idx(x, y)] = 0; };
    const carveV = (y0, y1, x) => { for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) if (this.g[this.idx(x, y)] === 1) this.g[this.idx(x, y)] = 0; };
    if (horizFirst) { carveH(ax, bx, ay); carveV(ay, by, bx); }
    else { carveV(ay, by, ax); carveH(ax, bx, by); }
  };
  for (let i = 1; i < rooms.length; i++) link(rooms[i - 1], rooms[i]);
  for (let k = 0; k < Math.floor(rooms.length / 3); k++) {
    const a = rooms[Math.floor(R() * rooms.length)], b = rooms[Math.floor(R() * rooms.length)];
    if (a !== b) link(a, b);
  }
  this.rooms = rooms;
  // Outer walls stay solid. Mark the lit corridors so guards and cameras see sensible light.
  for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
    if (this.g[this.idx(x, y)] === 0 && this.lightMap[this.idx(x, y)] === 0) this.lightMap[this.idx(x, y)] = 0.45;
  }
};

// Doors where corridors enter rooms. Some are locked; the vault door is always locked.
HEIST.Level.prototype.placeDoors = function (R) {
  for (const r of this.rooms) {
    const cells = [];
    for (let x = r.x0; x <= r.x1; x++) { cells.push([x, r.y0 - 1]); cells.push([x, r.y1 + 1]); }
    for (let y = r.y0; y <= r.y1; y++) { cells.push([r.x0 - 1, y]); cells.push([r.x1 + 1, y]); }
    for (const [x, y] of cells) {
      if (this.at(x, y) !== 0) continue;
      // Only doors that separate the room from a corridor cell.
      const inside = this.at(x + (x < r.x0 ? 1 : x > r.x1 ? -1 : 0), y + (y < r.y0 ? 1 : y > r.y1 ? -1 : 0));
      if (inside !== 0) continue;
      if (r.kind === 'vault') { this.g[this.idx(x, y)] = 3; this.doors.push({ x: x, y: y, kind: 'vault', open: false }); }
      else if (R() < 0.35) { this.g[this.idx(x, y)] = 2; this.doors.push({ x: x, y: y, kind: 'locked', open: false }); }
      else { this.g[this.idx(x, y)] = 4; this.doors.push({ x: x, y: y, kind: 'open', open: true }); }
    }
  }
  // Vault doors and entrance-room doors stay where they were placed.
  // Open doors count as floor for walking, so turn them back to floor type 0 for pathing.
  for (const d of this.doors) if (d.kind === 'open') this.g[this.idx(d.x, d.y)] = 0;
};

/* ---------------- meshes ---------------- */
HEIST.Level.prototype.buildMeshes = function (scene) {
  const S = this.S;
  // Walls: any solid cell touching open floor becomes a box.
  const walls = [];
  for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
    const v = this.g[this.idx(x, y)];
    if (v === 0 || v === 4 || v === 2 || v === 3) continue;   // doors have their own slabs
    let touch = false;
    for (let dy = -1; dy <= 1 && !touch; dy++) for (let dx = -1; dx <= 1 && !touch; dx++) {
      if (this.at(x + dx, y + dy) === 0 || this.at(x + dx, y + dy) === 4) touch = true;
    }
    if (touch) walls.push({ x: x, y: y, v: v });
  }
  this.wallCells = walls;
  const geo = new THREE.BoxGeometry(S, HEIST.WALL_H, S);
  const mat = new THREE.MeshStandardMaterial({ color: 0x6b6f7a, roughness: 0.85 });
  const vaultMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.5, metalness: 0.5 });
  const im = new THREE.InstancedMesh(geo, mat, walls.length);
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1);
  walls.forEach((c, i) => { p.set((c.x + 0.5) * S, HEIST.WALL_H / 2, (c.y + 0.5) * S); m.compose(p, q, sc); im.setMatrixAt(i, m); });
  im.castShadow = true; im.receiveShadow = true;
  scene.add(im);
  this.wallMesh = im;
  // Locked and vault doors: slabs that the level can hide when opened.
  this.doorMeshes = [];
  for (const d of this.doors) {
    if (d.kind === 'open') continue;
    const dm = new THREE.Mesh(new THREE.BoxGeometry(S * 0.9, HEIST.WALL_H, S * 0.5), d.kind === 'vault' ? vaultMat : new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.7 }));
    dm.position.set((d.x + 0.5) * S, HEIST.WALL_H / 2, (d.y + 0.5) * S);
    dm.castShadow = true;
    scene.add(dm);
    d.mesh = dm;
  }
  // Floors: one plane per room tinted by its kind, plus a base plane for corridors.
  const base = new THREE.Mesh(new THREE.PlaneGeometry(this.w * S, this.h * S), new THREE.MeshStandardMaterial({ color: 0x2a2d36, roughness: 0.9 }));
  base.rotation.x = -Math.PI / 2;
  base.position.set(this.w * S / 2, 0.01, this.h * S / 2);
  base.receiveShadow = true;
  scene.add(base);
  const kindColor = { entrance: 0x5b4a3a, vault: 0x3a4a5c, gallery: 0x4a3f58, office: 0x3f4a3f, hall: 0x4a4a4a };
  for (const r of this.rooms) {
    const w = (r.x1 - r.x0 + 1) * S, h = (r.y1 - r.y0 + 1) * S;
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ color: kindColor[r.kind] || 0x444444, roughness: 0.8 }));
    fl.rotation.x = -Math.PI / 2;
    fl.position.set((r.x0 + r.x1 + 1) / 2 * S, 0.02, (r.y0 + r.y1 + 1) / 2 * S);
    fl.receiveShadow = true;
    scene.add(fl);
    // Ceiling lamps: emissive panels in lit rooms.
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(w * 0.4, 0.1, h * 0.4), new THREE.MeshStandardMaterial({ color: 0xfff3d0, emissive: 0xfff0c0, emissiveIntensity: r.lit ? 0.9 : 0.12 }));
    lamp.position.set((r.x0 + r.x1 + 1) / 2 * S, HEIST.WALL_H - 0.2, (r.y0 + r.y1 + 1) / 2 * S);
    scene.add(lamp);
    r.lampMat = lamp.material;
  }
  // Exterior: a ground plane around the building and a van bay marker at the entrance.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(this.w * S + 120, this.h * S + 120), new THREE.MeshStandardMaterial({ color: 0x1d2a1f, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(this.w * S / 2, -0.05, this.h * S / 2);
  scene.add(ground);
  // Entrance and vault positions for the game.
  const ent = this.rooms[0];
  this.entrance = this.centre(Math.floor((ent.x0 + ent.x1) / 2), Math.floor((ent.y0 + ent.y1) / 2));
  const vault = this.rooms[this.rooms.length - 1];
  this.vault = this.centre(Math.floor((vault.x0 + vault.x1) / 2), Math.floor((vault.y0 + vault.y1) / 2));
  this.vaultRoom = vault;
};

// Opens a door cell (locked or vault): becomes walkable and its slab hides.
HEIST.Level.prototype.openDoor = function (d) {
  if (d.open) return;
  d.open = true;
  this.g[this.idx(d.x, d.y)] = 4;
  if (d.mesh) d.mesh.visible = false;
  // Open doors are walkable; keep the grid value 4 so they still count as walls for the instanced mesh.
};

HEIST.Level.prototype.doorAt = function (wx, wz) {
  const [cx, cy] = this.cellOf(wx, wz);
  for (const d of this.doors) if (d.x === cx && d.y === cy) return d;
  return null;
};
