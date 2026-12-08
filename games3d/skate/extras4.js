/* ==========================================================================
   SKATE PARK — extras4.js
   Finishing touches: skid marks left by hard braking and manuals, a ribbon
   trail behind the board at speed, a skyline and trees around the park for
   scale, and the trophy wall shown on the title screen.
   ========================================================================== */

/* ---------------- skid marks ---------------- */
// Dark streaks on the concrete where the wheels slide. Fade and are recycled.
SK.Skids = function (scene) {
  this.scene = scene;
  this.list = [];
  this.geo = new THREE.PlaneGeometry(0.12, 0.6);
  this.max = 220;
  this.lastX = null;
  this.lastZ = null;
};

SK.Skids.prototype.lay = function (sk, sliding) {
  if (!sliding) { this.lastX = null; return; }
  if (this.lastX === null || Math.hypot(sk.x - this.lastX, sk.z - this.lastZ) > 0.35) {
    this.lastX = sk.x; this.lastZ = sk.z;
    const f = sk.fwd();
    const side = 0.2;
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color: 0x1a1a1a, transparent: true, opacity: 0.5, depthWrite: false }));
      m.rotation.order = 'YXZ';
      m.rotation.set(-Math.PI / 2, sk.heading, 0);
      m.position.set(sk.x + f.z * side * s * 0.9, 0.03, sk.z - f.x * side * s * 0.9);
      this.scene.add(m);
      this.list.push({ m: m, life: 6 });
    }
    while (this.list.length > this.max) { const o = this.list.shift(); this.scene.remove(o.m); o.m.material.dispose(); }
  }
};

SK.Skids.prototype.update = function (dt) {
  for (let k = this.list.length - 1; k >= 0; k--) {
    const s = this.list[k];
    s.life -= dt;
    s.m.material.opacity = Math.max(0, Math.min(0.5, s.life * 0.2));
    if (s.life <= 0) { this.scene.remove(s.m); s.m.material.dispose(); this.list.splice(k, 1); }
  }
};

SK.Skids.prototype.clear = function () {
  for (const s of this.list) { this.scene.remove(s.m); s.m.material.dispose(); }
  this.list = [];
};

/* ---------------- ribbon trail ---------------- */
// A ribbon of colour behind the board. It keeps the last few metres of the path.
SK.Ribbon = function (scene) {
  this.scene = scene;
  this.points = [];
  this.maxPts = 60;
  this.geo = new THREE.BufferGeometry();
  this.pos = new Float32Array(this.maxPts * 2 * 3);
  this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
  // Two triangles per segment between consecutive pairs of vertices.
  const idx = new Uint16Array((this.maxPts - 1) * 6);
  for (let i = 0; i < this.maxPts - 1; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.set([a, b, c, b, d, c], i * 6);
  }
  this.geo.setIndex(new THREE.BufferAttribute(idx, 1));
  this.geo.setDrawRange(0, 0);
  this.mat = new THREE.MeshBasicMaterial({ color: 0xffb13b, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  this.mesh = new THREE.Mesh(this.geo, this.mat);
  this.mesh.frustumCulled = false;
  scene.add(this.mesh);
};

SK.Ribbon.prototype.update = function (dt, sk, active) {
  if (active && sk.grounded) {
    const last = this.points[this.points.length - 1];
    const d = last ? Math.hypot(sk.x - last.x, sk.z - last.z) : 99;
    if (d > 0.5) this.points.push({ x: sk.x, y: sk.y - SK.BOARD_H + 0.06, z: sk.z });
  } else if (this.points.length) {
    this.points.shift();
  }
  while (this.points.length > this.maxPts) this.points.shift();
  // Two vertices per point, spread across the board's width.
  const n = this.points.length;
  for (let i = 0; i < n; i++) {
    const p = this.points[i];
    const w = 0.16;
    const a = this.points[Math.max(0, i - 1)], b = this.points[Math.min(n - 1, i + 1)];
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    const nx = -dz / l * w, nz = dx / l * w;
    this.pos[i * 6] = p.x + nx; this.pos[i * 6 + 1] = p.y; this.pos[i * 6 + 2] = p.z + nz;
    this.pos[i * 6 + 3] = p.x - nx; this.pos[i * 6 + 4] = p.y; this.pos[i * 6 + 5] = p.z - nz;
  }
  this.geo.attributes.position.needsUpdate = true;
  this.geo.setDrawRange(0, Math.max(0, (n - 1) * 6));
  this.mesh.material.opacity = 0.2 + Math.min(0.5, Math.abs(sk.spd) * 0.03);
};

SK.Ribbon.prototype.clear = function () { this.points = []; this.geo.setDrawRange(0, 0); };

/* ---------------- decor: skyline and trees ---------------- */
// A ring of towers beyond the fences and trees along the plaza edge. They never block the skater.
SK.buildDecor = function (scene) {
  const root = new THREE.Group();
  const glass = [0x8fb4cc, 0xb7c9d6, 0x6f8ea6, 0xd7dde3];
  for (let k = 0; k < 40; k++) {
    const a = k / 40 * Math.PI * 2 + Math.random() * 0.05;
    const r = 130 + Math.random() * 40;
    const h = 14 + Math.random() * 40;
    const w = 8 + Math.random() * 12;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * (0.7 + Math.random() * 0.6)), new THREE.MeshStandardMaterial({ color: glass[k % glass.length], roughness: 0.4, metalness: 0.2 }));
    m.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
    root.add(m);
  }
  const trunk = new THREE.MeshStandardMaterial({ color: 0x5b3a1f, roughness: 1 });
  const leaf = new THREE.MeshStandardMaterial({ color: 0x3f7a35, roughness: 1 });
  for (let k = 0; k < 36; k++) {
    const a = k / 36 * Math.PI * 2;
    const r = SK.HALF + 6 + (k % 2) * 3;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 3, 6), trunk);
    t.position.set(x, 1.5, z);
    const c = new THREE.Mesh(new THREE.ConeGeometry(2.2, 5, 7), leaf);
    c.position.set(x, 5.5, z);
    root.add(t, c);
  }
  scene.add(root);
  return root;
};

/* ---------------- trophy wall ---------------- */
// HTML for the trophy grid on the title screen. Unlocked trophies are highlighted.
SK.trophyWallHTML = function (have) {
  return SK.TROPHIES.map(t => {
    const on = have.indexOf(t.id) >= 0;
    return '<div class="sk-trophy' + (on ? ' on' : '') + '"><b>' + (on ? '★ ' : '☆ ') + t.name + '</b><br><span style="font-size:12px;color:' + (on ? '#e6eaf2' : '#6f7d92') + '">' + t.text + '</span></div>';
  }).join('');
};

/* ---------------- props: benches, bins, cones, planters ---------------- */
// Street furniture around the plaza. Positions sit outside the riding surfaces.
SK.PROPS = [
  { kind: 'bench', x: -66, z: -20, rot: Math.PI / 2 },
  { kind: 'bench', x: -66, z: 8, rot: Math.PI / 2 },
  { kind: 'bench', x: 66, z: -6, rot: -Math.PI / 2 },
  { kind: 'bench', x: 10, z: 66, rot: 0 },
  { kind: 'bin', x: -40, z: 66 },
  { kind: 'bin', x: 40, z: 66 },
  { kind: 'bin', x: 66, z: 52 },
  { kind: 'planter', x: -66, z: 40 },
  { kind: 'planter', x: 66, z: 20 },
  { kind: 'planter', x: 24, z: -66 },
  { kind: 'cone', x: -48, z: -60 },
  { kind: 'cone', x: 48, z: 60 },
  { kind: 'cone', x: -60, z: -64 }
];

SK.buildProps = function (scene) {
  const root = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.9 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x59636e, metalness: 0.5, roughness: 0.5 });
  const green = new THREE.MeshStandardMaterial({ color: 0x3d7a3a, roughness: 1 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.7 });
  for (const p of SK.PROPS) {
    const g = new THREE.Group();
    if (p.kind === 'bench') {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(3, 0.12, 0.8), wood);
      seat.position.y = 0.5;
      const back = new THREE.Mesh(new THREE.BoxGeometry(3, 0.7, 0.1), wood);
      back.position.set(0, 0.9, -0.36);
      g.add(seat, back);
      for (const sx of [-1.2, 1.2]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.7), metal);
        leg.position.set(sx, 0.25, 0);
        g.add(leg);
      }
    } else if (p.kind === 'bin') {
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 1.1, 10), metal);
      can.position.y = 0.55;
      g.add(can);
    } else if (p.kind === 'planter') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 2.4), new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.95 }));
      box.position.y = 0.45;
      const bush = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), green);
      bush.position.y = 1.5;
      g.add(box, bush);
    } else if (p.kind === 'cone') {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.9, 10), orange);
      c.position.y = 0.45;
      g.add(c);
    }
    g.position.set(p.x, 0, p.z);
    g.rotation.y = p.rot || 0;
    root.add(g);
  }
  scene.add(root);
  return root;
};

/* ---------------- speed streaks ---------------- */
// Thin white lines that streak past the camera at high speed, to sell the pace.
SK.SpeedLines = function (scene) {
  this.scene = scene;
  this.list = [];
  this.geo = new THREE.BoxGeometry(0.04, 0.04, 2.6);
  this.mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false });
};

SK.SpeedLines.prototype.update = function (dt, sk, camera, speedFrac) {
  if (speedFrac > 0.55 && sk.grounded && Math.random() < speedFrac * 0.5) {
    const m = new THREE.Mesh(this.geo, this.mat.clone());
    const a = Math.random() * Math.PI * 2, r = 1.5 + Math.random() * 1.5;
    m.position.set(camera.position.x + Math.cos(a) * r, camera.position.y + Math.sin(a) * r * 0.5, camera.position.z + Math.sin(a) * r);
    m.lookAt(camera.position.x + Math.sin(sk.heading) * 40, camera.position.y, camera.position.z + Math.cos(sk.heading) * 40);
    this.scene.add(m);
    this.list.push({ m: m, life: 0.25 });
  }
  for (let k = this.list.length - 1; k >= 0; k--) {
    const s = this.list[k];
    s.life -= dt;
    s.m.material.opacity = Math.max(0, s.life * 1.4);
    if (s.life <= 0) { this.scene.remove(s.m); s.m.material.dispose(); this.list.splice(k, 1); }
  }
};

SK.SpeedLines.prototype.clear = function () {
  for (const s of this.list) { this.scene.remove(s.m); s.m.material.dispose(); }
  this.list = [];
};
