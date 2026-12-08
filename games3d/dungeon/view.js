/* ==========================================================================
   DUNGEON DESCENT 3D — view.js
   The first-person camera and the scene objects that follow game state:
   monster sprites (shown only when they are in sight), floor loot, the
   stairs marker, trap plates and the lantern light the player carries.
   ========================================================================== */

DUN.View = function (game, scene, camera) {
  this.g = game;
  this.scene = scene;
  this.camera = camera;
  this.lantern = new THREE.PointLight(0xffc27a, 1.35, 9, 1.4);
  scene.add(this.lantern);
  this.bob = 0;
  this.spin = 0;
  this.fxSeen = 0;
};

// Builds the sprites and loot meshes for a freshly generated floor.
DUN.View.prototype.buildFloor = function (group, monsters, items) {
  this.group = group;
  for (const m of monsters) this.addMonster(m);
  for (const it of items) this.addItem(it);
};

DUN.View.prototype.addMonster = function (m) {
  const mat = new THREE.SpriteMaterial({ map: DUN.monsterTexture(m.kind), transparent: true, depthWrite: false });
  const s = new THREE.Sprite(mat);
  const sz = m.def.size * 1.5;
  s.scale.set(sz, sz, 1);
  s.center.set(0.5, 0);
  s.position.set(m.x, 0, m.z);
  s.visible = false;
  this.group.add(s);
  m.view = s;
};

DUN.View.prototype.addItem = function (it) {
  let mesh;
  if (it.it.cat === 'gold') {
    mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.07, 12), new THREE.MeshStandardMaterial({ color: 0xffd23a, metalness: 0.8, roughness: 0.3, emissive: 0x553300 }));
  } else {
    const col = new THREE.Color(it.it.col || '#ffffff');
    mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.45, roughness: 0.4 }));
  }
  mesh.position.set(it.x, 0.45, it.z);
  mesh.visible = false;
  this.group.add(mesh);
  it.mesh = mesh;
};

DUN.View.prototype.removeItem = function (it) {
  if (it.mesh) { this.group.remove(it.mesh); it.mesh = null; }
};

DUN.View.prototype.update = function (dt) {
  const g = this.g, p = g.player, map = g.map;
  if (!p || !map) return;
  // Camera: eye height, head bob while walking and a shake after hits.
  this.bob += dt * (g.moving ? 9 : 0);
  const bobY = g.moving ? Math.sin(this.bob) * 0.05 : 0;
  const sh = g.shake;
  const jx = (Math.random() - 0.5) * sh * 0.4, jz = (Math.random() - 0.5) * sh * 0.4;
  this.camera.position.set(p.x + jx, 1.55 + bobY + (Math.random() - 0.5) * sh * 0.2, p.z + jz);
  this.camera.quaternion.setFromEuler(new THREE.Euler(0, p.yaw, 0, 'YXZ'));
  this.lantern.position.set(p.x, 1.9, p.z);
  this.lantern.intensity = 1.25 + Math.sin(g.time * 13) * 0.08 + Math.sin(g.time * 5.3) * 0.05;
  // Monsters: visible only in line of sight and within the lantern's reach.
  const pc = map.cellOf(p.x, p.z);
  for (const m of g.monsters) {
    if (!m.view) continue;
    if (!m.alive) {
      m.view.visible = false;
      continue;
    }
    const mc = map.cellOf(m.x, m.z);
    const d = Math.hypot(m.x - p.x, m.z - p.z);
    const seen = d < 9 && map.los(pc[0], pc[1], mc[0], mc[1]);
    m.view.visible = seen;
    m.view.position.set(m.x, 0, m.z);
    m.view.material.color.setRGB(1, 1 - m.flash * 0.7, 1 - m.flash * 0.7);
    m.view.material.opacity = 1;
  }
  // Loot shows only on cells that have been seen, and spins.
  this.spin += dt;
  for (const it of g.floorItems) {
    if (it.taken || !it.mesh) continue;
    const cc = map.cellOf(it.x, it.z);
    it.mesh.visible = !!map.seen[map.idx(cc[0], cc[1])];
    it.mesh.rotation.y = this.spin * 1.6;
    it.mesh.position.y = 0.45 + Math.sin(this.spin * 2 + it.x) * 0.06;
  }
  // Stairs glow in the last room, and show only once that cell has been seen.
  const sm = map.stairMesh;
  if (sm) {
    sm.rotation.y = this.spin;
    sm.visible = !!map.seen[map.idx(map.stairs.x, map.stairs.y)];
  }
  this.updateFeatures(g.features || [], map, g.time);
  map.refreshFog();
};
