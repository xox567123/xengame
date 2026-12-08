/* ==========================================================================
   TANK SIEGE — world.js
   The battlefield: a grid of tiles. Roads and grass are open ground, trees
   are soft cover, buildings and rocks are solid and buildings can be
   destroyed into rubble. Lakes block tanks but not shells. Also holds line
   of sight (for tanks and smoke), splash damage and craters.
   ========================================================================== */

var TS = window.TS = {};

TS.TILE = 4;
TS.T = { GRASS: 0, ROAD: 1, HOUSE: 2, TOWER: 3, DEPOT: 4, ROCK: 5, WATER: 6, TREE: 7, RUBBLE: 8, BATTERY: 9 };
// Tiles a tank cannot drive through.
TS.SOLID_TANK = { 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 9: 1 };
// Tiles a shell cannot fly through (water and trees let shells pass).
TS.SOLID_SHELL = { 2: 1, 3: 1, 4: 1, 5: 1, 9: 1 };
// Building hit points and visual heights.
TS.BUILD = {
  2: { name: 'House', hp: 120, h: 3.2, col: 0xd9c7a2, roof: 0x7a4a34 },
  3: { name: 'Tower', hp: 220, h: 8.5, col: 0x9aa7b8, roof: 0x3a4250 },
  4: { name: 'Depot', hp: 320, h: 4.5, col: 0x8f8a7c, roof: 0x5c5a52 },
  9: { name: 'Battery', hp: 150, h: 1.4, col: 0x5a6a48, roof: 0x3d4a32 }
};

TS.World = function (scene, def, rng) {
  this.scene = scene;
  this.N = def.size;
  this.half = this.N * TS.TILE / 2;
  this.rng = rng;
  this.cells = new Array(this.N * this.N);
  this.clouds = [];       // smoke clouds
  this.craters = 0;
  this.destroyed = 0;     // buildings destroyed in this mission
  this.debris = [];
  for (let k = 0; k < this.cells.length; k++) this.cells[k] = { t: TS.T.GRASS, hp: 0, mesh: null, h: 0, road: false };
  this.generate(def);
  this.buildMeshes();
};

TS.World.prototype.idx = function (i, j) { return j * this.N + i; };
TS.World.prototype.inBounds = function (i, j) { return i >= 0 && j >= 0 && i < this.N && j < this.N; };
TS.World.prototype.cell = function (i, j) { return this.inBounds(i, j) ? this.cells[this.idx(i, j)] : null; };
TS.World.prototype.cellAt = function (x, z) {
  const i = Math.floor(x / TS.TILE + this.N / 2), j = Math.floor(z / TS.TILE + this.N / 2);
  return this.inBounds(i, j) ? { i: i, j: j } : null;
};
TS.World.prototype.centre = function (i, j) {
  return { x: (i - this.N / 2 + 0.5) * TS.TILE, z: (j - this.N / 2 + 0.5) * TS.TILE };
};
TS.World.prototype.tileAt = function (x, z) {
  const c = this.cellAt(x, z);
  return c ? this.cells[this.idx(c.i, c.j)].t : -1;
};

// Tank collision: the tank's square footprint must avoid solid tiles. Outside the map is solid.
TS.World.prototype.blockedTank = function (x, z, r) {
  const pts = [[x - r, z - r], [x + r, z - r], [x - r, z + r], [x + r, z + r]];
  for (const p of pts) {
    const c = this.cellAt(p[0], p[1]);
    if (!c) return true;
    if (TS.SOLID_TANK[this.cells[this.idx(c.i, c.j)].t]) return true;
  }
  return false;
};

// Moves a tank by a displacement, sliding along walls axis by axis.
TS.World.prototype.moveTank = function (tank, dx, dz) {
  const r = tank.radius;
  if (!this.blockedTank(tank.x + dx, tank.z, r)) tank.x += dx; else tank.hitWall = true;
  if (!this.blockedTank(tank.x, tank.z + dz, r)) tank.z += dz; else tank.hitWall = true;
};

// Shells are stopped by buildings, rock and batteries (when they fly low).
TS.World.prototype.shellSolid = function (x, y, z) {
  const c = this.cellAt(x, z);
  if (!c) return false;
  const cell = this.cells[this.idx(c.i, c.j)];
  if (!TS.SOLID_SHELL[cell.t]) return false;
  return y < cell.h;
};

// Line of sight: no solid tile or smoke cloud between two points at a given height.
TS.World.prototype.los = function (ax, az, bx, bz, eyeY) {
  const dx = bx - ax, dz = bz - az;
  const d = Math.hypot(dx, dz);
  const steps = Math.max(2, Math.ceil(d / (TS.TILE * 0.4)));
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const x = ax + dx * t, z = az + dz * t;
    const c = this.cellAt(x, z);
    if (!c) return false;
    const cell = this.cells[this.idx(c.i, c.j)];
    if (TS.SOLID_SHELL[cell.t] && cell.h > (eyeY || 1.2)) return false;
    for (const cl of this.clouds) if (Math.hypot(cl.x - x, cl.z - z) < cl.r) return false;
  }
  return true;
};

// Damage a building cell. Returns true when it was destroyed.
TS.World.prototype.damageCell = function (i, j, dmg) {
  const cell = this.cell(i, j);
  if (!cell || !TS.BUILD[cell.t] || TS.BUILD[cell.t].hp === 0) return false;
  if (cell.t === TS.T.RUBBLE) return false;
  cell.hp -= dmg;
  if (cell.hp > 0) {
    if (cell.mesh) cell.mesh.material.color.multiplyScalar(0.985);
    return false;
  }
  const kind = cell.t;
  cell.t = TS.T.RUBBLE;
  cell.h = 0.5;
  this.destroyed++;
  this.spawnDebris(i, j, kind);
  if (cell.mesh) {
    cell.mesh.scale.y = 0.18;
    cell.mesh.position.y = 0.09;
  }
  if (cell.roofMesh) this.scene.remove(cell.roofMesh);
  if (cell.beacon) this.scene.remove(cell.beacon);
  if (cell.barrel) this.scene.remove(cell.barrel);
  return kind;
};

// Splash damage to every building within radius, with falloff. Returns the destroyed kinds.
TS.World.prototype.splashBuildings = function (x, z, radius, dmg) {
  const kinds = [];
  const span = Math.ceil(radius / TS.TILE) + 1;
  const c = this.cellAt(x, z);
  if (!c) return kinds;
  for (let j = c.j - span; j <= c.j + span; j++) for (let i = c.i - span; i <= c.i + span; i++) {
    const cell = this.cell(i, j);
    if (!cell || !TS.BUILD[cell.t] || cell.t === TS.T.RUBBLE || TS.BUILD[cell.t].hp === 0) continue;
    const ctr = this.centre(i, j);
    const d = Math.hypot(ctr.x - x, ctr.z - z);
    if (d > radius + TS.TILE * 0.5) continue;
    const f = Math.max(0.2, 1 - d / (radius + 0.01));
    const kind = this.damageCell(i, j, dmg * f);
    if (kind) kinds.push(kind);
  }
  return kinds;
};

// Destroyed buildings throw up dust and little chunks.
TS.World.prototype.spawnDebris = function (i, j, kind) {
  const ctr = this.centre(i, j);
  const col = new THREE.Color(TS.BUILD[kind] ? TS.BUILD[kind].col : 0x888888);
  for (let k = 0; k < 10; k++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 }));
    m.position.set(ctr.x + (Math.random() - 0.5) * 3, 2 + Math.random() * 3, ctr.z + (Math.random() - 0.5) * 3);
    m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    this.scene.add(m);
    this.debris.push({ m: m, vx: (Math.random() - 0.5) * 6, vy: 4 + Math.random() * 5, vz: (Math.random() - 0.5) * 6, life: 2.2 + Math.random() });
  }
};

TS.World.prototype.updateDebris = function (dt) {
  for (let k = this.debris.length - 1; k >= 0; k--) {
    const d = this.debris[k];
    d.life -= dt;
    d.vy -= 16 * dt;
    d.m.position.x += d.vx * dt; d.m.position.y = Math.max(0.2, d.m.position.y + d.vy * dt); d.m.position.z += d.vz * dt;
    d.m.rotation.x += dt * 3;
    if (d.life <= 0 || d.m.position.y <= 0.2) {
      if (d.life <= 0) { this.scene.remove(d.m); this.debris.splice(k, 1); }
    }
  }
  for (let k = this.clouds.length - 1; k >= 0; k--) {
    const c = this.clouds[k];
    c.life -= dt;
    if (c.mesh) { c.mesh.scale.setScalar(1 + (1 - c.life / c.max) * 0.4); c.mesh.material.opacity = Math.min(0.6, c.life * 0.2); }
    if (c.life <= 0) { if (c.mesh) this.scene.remove(c.mesh); this.clouds.splice(k, 1); }
  }
};

// Smoke grenade cloud that blocks sight for a while.
TS.World.prototype.addSmoke = function (x, z, r, life) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), new THREE.MeshBasicMaterial({ color: 0xcfd6dd, transparent: true, opacity: 0.6, depthWrite: false }));
  mesh.position.set(x, 3, z);
  this.scene.add(mesh);
  this.clouds.push({ x: x, z: z, r: r * 0.9, life: life, max: life, mesh: mesh });
};

// Crater decal: a dark disc on the ground that fades out over time.
TS.World.prototype.addCrater = function (x, z, r) {
  if (this.craters > 140) return;
  this.craters++;
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 14), new THREE.MeshBasicMaterial({ color: 0x1d1a16, transparent: true, opacity: 0.7, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.03, z);
  this.scene.add(m);
};

// Random open tile inside a rectangle of tile indices. Returns a world point or null.
TS.World.prototype.openSpot = function (i0, i1, j0, j1, tries) {
  for (let t = 0; t < (tries || 200); t++) {
    const i = i0 + Math.floor(this.rng() * (i1 - i0 + 1));
    const j = j0 + Math.floor(this.rng() * (j1 - j0 + 1));
    const cell = this.cell(i, j);
    if (!cell) continue;
    if (cell.t === TS.T.GRASS || cell.t === TS.T.ROAD || cell.t === TS.T.RUBBLE) {
      const c = this.centre(i, j);
      return { x: c.x, z: c.z, i: i, j: j };
    }
  }
  return null;
};

// Places a tile type if the spot is free, and returns true on success.
TS.World.prototype.place = function (i, j, t) {
  const cell = this.cell(i, j);
  if (!cell || cell.t !== TS.T.GRASS && cell.t !== TS.T.ROAD) return false;
  if (cell.road && t !== TS.T.ROAD) return false;
  cell.t = t;
  if (TS.BUILD[t]) { cell.hp = TS.BUILD[t].hp; cell.h = TS.BUILD[t].h; }
  return true;
};

// Generates roads, lakes, rocks, trees and buildings for a mission.
TS.World.prototype.generate = function (def) {
  const N = this.N, R = this.rng;
  // Roads: a horizontal and a vertical avenue at random offsets, plus one diagonal-ish cross street.
  const rj = Math.floor(N * (0.35 + R() * 0.3)), ri = Math.floor(N * (0.35 + R() * 0.3));
  for (let i = 0; i < N; i++) { this.setRoad(i, rj); }
  for (let j = 0; j < N; j++) { this.setRoad(ri, j); }
  if (def.roadExtra) for (let i = 0; i < N; i++) this.setRoad(i, Math.min(N - 1, Math.max(0, rj + Math.round(Math.sin(i * 0.3) * 2 + 6))));
  // Lakes.
  for (let k = 0; k < (def.lakes || 1); k++) {
    const ci = Math.floor(N * (0.25 + R() * 0.5)), cj = Math.floor(N * (0.2 + R() * 0.6)), rad = 2 + R() * 2;
    for (let j = cj - 4; j <= cj + 4; j++) for (let i = ci - 4; i <= ci + 4; i++) {
      const d = Math.hypot(i - ci, j - cj);
      if (d < rad && !this.cell(i, j).road && this.cell(i, j).t === TS.T.GRASS) this.cell(i, j).t = TS.T.WATER;
    }
  }
  // Rock outcrops.
  for (let k = 0; k < (def.rocks || 6); k++) {
    const p = this.openSpot(2, N - 3, 2, N - 3, 50);
    if (!p) continue;
    for (let n = 0; n < 3 + Math.floor(R() * 3); n++) this.place(p.i + Math.floor(R() * 3) - 1, p.j + Math.floor(R() * 3) - 1, TS.T.ROCK);
  }
  // Trees: soft cover on grass.
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const cell = this.cells[this.idx(i, j)];
    if (cell.t === TS.T.GRASS && R() < (def.trees || 0.08) && !this.zoneBlocked(i, j)) cell.t = TS.T.TREE;
  }
  // Buildings: houses and towers, then depots and batteries as the mission asks.
  for (let k = 0; k < (def.buildings || 40); k++) {
    const p = this.openSpot(1, N - 2, 1, N - 2, 60);
    if (!p || this.zoneBlocked(p.i, p.j)) continue;
    const t = R() < 0.2 ? TS.T.TOWER : TS.T.HOUSE;
    this.place(p.i, p.j, t);
  }
  for (let k = 0; k < (def.depots || 0); k++) this.placeNear(TS.T.DEPOT, 1, N - 2, 1, N - 2);
  for (let k = 0; k < (def.batteries || 0); k++) this.placeNear(TS.T.BATTERY, 3, N - 4, 3, N - 4);
  // Clear the start zone so the tank is never embedded.
  for (let j = 0; j < N; j++) for (let i = 0; i < 6; i++) {
    const cell = this.cells[this.idx(i, j)];
    if (cell.t !== TS.T.ROAD && cell.t !== TS.T.GRASS) cell.t = TS.T.GRASS;
  }
};

TS.World.prototype.placeNear = function (t, i0, i1, j0, j1) {
  for (let tries = 0; tries < 80; tries++) {
    const p = this.openSpot(i0, i1, j0, j1, 20);
    if (!p) return false;
    if (this.zoneBlocked(p.i, p.j)) continue;
    if (this.place(p.i, p.j, t)) return true;
  }
  return false;
};

// Tiles near the player's start and the enemy deployment must stay open.
TS.World.prototype.zoneBlocked = function (i, j) {
  if (i < 7) return true;
  return false;
};

TS.World.prototype.setRoad = function (i, j) {
  const cell = this.cell(i, j);
  if (!cell) return;
  if (cell.t === TS.T.GRASS || cell.t === TS.T.TREE) cell.t = TS.T.ROAD;
  cell.road = true;
};

// Builds one mesh per object and ground tiles for roads, water and the terrain.
TS.World.prototype.buildMeshes = function () {
  const N = this.N, S = TS.TILE;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(N * S + 80, N * S + 80), new THREE.MeshStandardMaterial({ color: 0x5b7f3e, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  this.scene.add(ground);
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x3a3b3f, roughness: 0.95 });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x2a6f9c, roughness: 0.2, metalness: 0.3 });
  const treeTrunk = new THREE.MeshStandardMaterial({ color: 0x5b3a1f, roughness: 1 });
  const treeTop = new THREE.MeshStandardMaterial({ color: 0x2f6b2c, roughness: 1 });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x7a736a, roughness: 1, flatShading: true });
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const cell = this.cells[this.idx(i, j)];
    const c = this.centre(i, j);
    if (cell.t === TS.T.ROAD || cell.road) {
      const r = new THREE.Mesh(new THREE.PlaneGeometry(S, S), roadMat);
      r.rotation.x = -Math.PI / 2; r.position.set(c.x, 0.02, c.z);
      this.scene.add(r);
    }
    if (cell.t === TS.T.WATER) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(S, S), waterMat);
      w.rotation.x = -Math.PI / 2; w.position.set(c.x, 0.04, c.z);
      this.scene.add(w);
    } else if (cell.t === TS.T.TREE) {
      const g = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 1.8, 6), treeTrunk);
      trunk.position.y = 0.9; g.add(trunk);
      const top = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.2, 7), treeTop);
      top.position.y = 3.2; g.add(top);
      g.position.set(c.x + (Math.random() - 0.5), 0, c.z + (Math.random() - 0.5));
      this.scene.add(g);
    } else if (cell.t === TS.T.ROCK) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(S * 0.55, 0), rockMat);
      m.position.set(c.x, S * 0.3, c.z); m.rotation.set(Math.random(), Math.random(), 0);
      this.scene.add(m);
    } else if (TS.BUILD[cell.t]) {
      const b = TS.BUILD[cell.t];
      const h = b.h;
      const body = new THREE.Mesh(new THREE.BoxGeometry(S * 0.82, h, S * 0.82), new THREE.MeshStandardMaterial({ color: b.col, roughness: 0.85 }));
      body.position.set(c.x, h / 2, c.z);
      body.castShadow = true; body.receiveShadow = true;
      this.scene.add(body);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(S * 0.9, 0.3, S * 0.9), new THREE.MeshStandardMaterial({ color: b.roof, roughness: 0.9 }));
      roof.position.set(c.x, h + 0.15, c.z);
      this.scene.add(roof);
      cell.mesh = body;
      cell.roofMesh = roof;
      if (cell.t === TS.T.DEPOT) {
        const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 5, 6), new THREE.MeshBasicMaterial({ color: 0xff3b3b }));
        beacon.position.set(c.x, h + 2.5, c.z);
        this.scene.add(beacon);
        cell.beacon = beacon;
      }
      if (cell.t === TS.T.BATTERY) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 3.2, 8), new THREE.MeshStandardMaterial({ color: 0x2a2f24, roughness: 0.7 }));
        barrel.rotation.x = Math.PI / 2 - 0.5; barrel.position.set(c.x, 2.2, c.z);
        this.scene.add(barrel);
        cell.barrel = barrel;
      }
    }
  }
};

// Marks the cell as a destroyed-state change for a mission check. Returns the kind.
TS.World.prototype.countType = function (t) {
  let n = 0;
  for (const c of this.cells) if (c.t === t) n++;
  return n;
};
