/* ==========================================================================
   VICE STREETS — characters.js
   Articulated humanoid model with a walk cycle, aim pose and death fall.
   Pedestrian AI (wander sidewalks, flee gunfire), police officer AI
   (approach, strafe and shoot with distance-based accuracy), and the player
   controller (camera-relative movement, sprint, jump, entering vehicles).
   ========================================================================== */

VS.human = (function () {
  const C = VS.CFG;
  const skinTones = [0xf0c8a0, 0xd9a77e, 0xb67c55, 0x8d5a3b, 0x5c3a24];
  const hairColors = [0x1c1a18, 0x4a3320, 0x8a6a3c, 0xc9b38a, 0x2a2a2a];
  const shirtColors = [0xcc3b3b, 0x3b7ccc, 0x3bcc6a, 0xeaeaea, 0x2a2a2a, 0xe0a526, 0x7a3bcc, 0x3bccc2];
  const pantsColors = [0x2b3140, 0x4a4032, 0x1f1f23, 0x5c6b7a, 0x3a2c22];

  const G = {};
  function geo() {
    if (G.torso) return G;
    G.torso = new THREE.BoxGeometry(0.46, 0.62, 0.26);
    G.head = new THREE.SphereGeometry(0.14, 12, 10);
    G.hair = new THREE.BoxGeometry(0.3, 0.1, 0.28);
    G.arm = new THREE.BoxGeometry(0.14, 0.62, 0.14);
    G.leg = new THREE.BoxGeometry(0.17, 0.85, 0.17);
    G.shoe = new THREE.BoxGeometry(0.19, 0.1, 0.3);
    G.hand = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    G.cap = new THREE.CylinderGeometry(0.17, 0.17, 0.08, 14);
    G.capBrim = new THREE.BoxGeometry(0.3, 0.02, 0.14);
    G.vest = new THREE.BoxGeometry(0.48, 0.5, 0.28);
    G.pistol = new THREE.BoxGeometry(0.1, 0.12, 0.32);
    G.smg = new THREE.BoxGeometry(0.12, 0.16, 0.5);
    G.shotgun = new THREE.BoxGeometry(0.12, 0.14, 0.9);
    G.rifle = new THREE.BoxGeometry(0.12, 0.16, 1.0);
    G.gunMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, metalness: 0.6, roughness: 0.4 });
    G.wood = new THREE.MeshStandardMaterial({ color: 0x6a4a2e, roughness: 0.7 });
    return G;
  }
  const mats = {};
  function mat(color) {
    const k = 'c' + color;
    if (!mats[k]) mats[k] = new THREE.MeshStandardMaterial({ color: color, roughness: 0.85 });
    return mats[k];
  }

  // Builds the humanoid. opts: { shirt, pants, skin, hair, cop, player }.
  function buildHuman(opts) {
    const G2 = geo();
    const root = new THREE.Group();
    const body = new THREE.Group();   // rotates when falling
    root.add(body);
    const torso = new THREE.Mesh(G2.torso, mat(opts.shirt));
    torso.position.y = 1.2;
    torso.castShadow = true;
    body.add(torso);
    if (opts.cop) {
      const vest = new THREE.Mesh(G2.vest, mat(0x1d2a48));
      vest.position.set(0, 1.2, 0.02);
      body.add(vest);
      const cap = new THREE.Mesh(G2.cap, mat(0x1d2a48));
      cap.position.set(0, 1.9, 0);
      body.add(cap);
      const brim = new THREE.Mesh(G2.capBrim, mat(0x111111));
      brim.position.set(0, 1.86, 0.1);
      body.add(brim);
    }
    const head = new THREE.Mesh(G2.head, mat(opts.skin));
    head.position.y = 1.66;
    head.castShadow = true;
    body.add(head);
    if (!opts.cop) {
      const hair = new THREE.Mesh(G2.hair, mat(opts.hair));
      hair.position.set(0, 1.78, -0.02);
      body.add(hair);
    }
    const parts = { body: body, head: head };
    parts.armL = limb(body, G2.arm, opts.cop ? 0x1d2a48 : opts.shirt, -0.3, 1.5, 0, G2.hand, opts.skin);
    parts.armR = limb(body, G2.arm, opts.cop ? 0x1d2a48 : opts.shirt, 0.3, 1.5, 0, G2.hand, opts.skin);
    parts.legL = limb(body, G2.leg, opts.pants, -0.12, 0.9, 0, null, null, G2.shoe);
    parts.legR = limb(body, G2.leg, opts.pants, 0.12, 0.9, 0, null, null, G2.shoe);
    parts.gunHolder = new THREE.Group();
    parts.gunHolder.position.set(0, -0.3, 0.16);
    parts.armR.add(parts.gunHolder);
    parts.gun = null;
    root.userData.parts = parts;
    root.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return root;
  }

  // Builds one arm or leg from a pivot at (px, py, pz). Optional hand or shoe.
  function limb(parent, g, color, px, py, pz, hand, skin, shoe) {
    const pivot = new THREE.Group();
    pivot.position.set(px, py, pz);
    parent.add(pivot);
    const m = new THREE.Mesh(g, mat(color));
    m.position.y = -g.parameters.height / 2;
    pivot.add(m);
    if (hand) {
      const h = new THREE.Mesh(hand, mat(skin));
      h.position.y = -g.parameters.height - 0.02;
      pivot.add(h);
    }
    if (shoe) {
      const s = new THREE.Mesh(shoe, mat(0x1a1a1a));
      s.position.set(0, -g.parameters.height - 0.05, 0.05);
      pivot.add(s);
    }
    return pivot;
  }

  // Swaps the held weapon model. kind: 'pistol' | 'smg' | 'shotgun' | 'rifle' | null.
  function setGun(parts, kind) {
    if (parts.gun) { parts.gunHolder.remove(parts.gun); parts.gun = null; }
    if (!kind) return;
    const G2 = geo();
    const g = new THREE.Group();
    const geoMap = { pistol: G2.pistol, smg: G2.smg, shotgun: G2.shotgun, rifle: G2.rifle };
    const body = new THREE.Mesh(geoMap[kind] || G2.pistol, kind === 'shotgun' || kind === 'rifle' ? G2.wood : G2.gunMat);
    body.position.z = 0.1;
    g.add(body);
    g.rotation.x = -Math.PI / 2 + 0.1;
    parts.gunHolder.add(g);
    parts.gun = g;
  }

  /* -------------------------------------------------------------------------
     Human class (pedestrians, police officers and the player share it).
     ------------------------------------------------------------------------- */
  class Human {
    constructor(o) {
      this.kind = o.kind;               // 'ped' | 'cop' | 'player'
      this.x = o.x; this.z = o.z; this.y = 0;
      this.h = o.h || 0;
      this.hp = o.hp || 30;
      this.maxHp = this.hp;
      this.dead = false;
      this.deadT = 0;
      this.phase = Math.random() * 6;
      this.speed = 0;
      this.state = 'walk';
      this.fleeT = 0;
      this.target = null;
      this.inCar = null;
      this.fallDir = 0;
      this.isTarget = false;
      this.lastHit = 0;
      this.aiming = false;
      this.shootT = 0;
      this.ammo = 0;
      this.reload = 0;
      this.weapon = null;
      this.alertT = 0;
      this.deployTimer = 0;
      const pal = {
        shirt: VS.pick(shirtColors), pants: VS.pick(pantsColors), skin: VS.pick(skinTones), hair: VS.pick(hairColors),
        cop: o.kind === 'cop', player: o.kind === 'player'
      };
      if (o.kind === 'player') { pal.shirt = 0x2f8f7a; pal.pants = 0x1d2230; }
      this.mesh = buildHuman(pal);
      this.parts = this.mesh.userData.parts;
      this.mesh.position.set(this.x, this.y, this.z);
      VS.scene.add(this.mesh);
      if (o.kind === 'cop') this.weapon = o.weapon || 'pistol';
      if (this.weapon) setGun(this.parts, this.weapon);
      this.ammo = this.weapon === 'smg' ? 30 : this.weapon === 'shotgun' ? 6 : 12;
      this.syncMesh();
    }

    // Standard walk/aim animation.
    animate(dt, moving, aiming) {
      const sp = moving ? Math.min(this.speed, 6) : 0;
      this.phase += dt * (1.6 + sp * 1.6);
      const swing = Math.sin(this.phase) * (moving ? 0.6 + sp * 0.06 : 0);
      const p = this.parts;
      p.legL.rotation.x = swing;
      p.legR.rotation.x = -swing;
      if (aiming) {
        p.armR.rotation.x = VS.damp(p.armR.rotation.x, -1.45, 10, dt);
        p.armL.rotation.x = VS.damp(p.armL.rotation.x, -1.35, 10, dt);
        p.armL.rotation.z = VS.damp(p.armL.rotation.z, 0.12, 10, dt);
        p.armR.rotation.z = VS.damp(p.armR.rotation.z, -0.05, 10, dt);
      } else {
        p.armR.rotation.x = VS.damp(p.armR.rotation.x, -swing * 0.8, 10, dt);
        p.armL.rotation.x = VS.damp(p.armL.rotation.x, swing * 0.8, 10, dt);
        p.armL.rotation.z = VS.damp(p.armL.rotation.z, 0, 10, dt);
        p.armR.rotation.z = VS.damp(p.armR.rotation.z, 0, 10, dt);
      }
      p.body.position.y = moving ? Math.abs(Math.sin(this.phase * 2)) * 0.03 : 0;
    }

    syncMesh() {
      const m = this.mesh;
      m.position.set(this.x, this.y, this.z);
      m.rotation.y = this.h;
    }

    // Applies damage from any source. Returns true if this hit killed the human.
    damage(amount, cause) {
      if (this.dead) return false;
      this.hp -= amount;
      this.lastHit = 0;
      if (this.kind === 'ped') { this.state = 'flee'; this.fleeT = 6; }
      if (this.kind === 'cop') { this.retreatT = 1.5; this.aware = 1; }
      if (this.hp <= 0) { this.die(cause); return true; }
      if (this.kind === 'player') VS.bus.emit('playerHurt', { amount: amount, cause: cause });
      return false;
    }

    die(cause) {
      if (this.dead) return;
      this.dead = true;
      this.deadT = 0;
      this.hp = 0;
      this.fallDir = Math.random() < 0.5 ? 1 : -1;
      if (this.parts.gun) setGun(this.parts, null);
      VS.fx.blood(this.x, 1.2, this.z);
      if (this.kind === 'ped') VS.bus.emit('pedKilled', { ped: this, cause: cause });
      if (this.kind === 'cop') VS.bus.emit('copKilled', { cop: this, cause: cause });
      if (this.kind === 'player') VS.bus.emit('playerDied', { cause: cause });
    }

    // Moves in world space and resolves collisions with buildings and curbs.
    moveBy(dx, dz) {
      const nx = this.x + dx, nz = this.z + dz;
      const r = VS.world.pushOut(nx, nz, 0.36, VS.M_FOOT);
      this.x = r.x; this.z = r.z;
      return r.hit;
    }

    dispose() {
      VS.scene.remove(this.mesh);
    }
  }

  /* -------------------------------------------------------------------------
     Manager: pedestrians and cops.
     ------------------------------------------------------------------------- */
  const H = { peds: [], cops: [], Human: Human, buildHuman: buildHuman, setGun: setGun };

  H.spawnPed = function (x, z) {
    let p = VS.world.randSidewalk();
    if (x !== undefined) { p = { x: x, z: z, h: 0 }; }
    const h = new Human({ kind: 'ped', x: p.x, z: p.z, h: p.h, hp: 25 });
    h.target = VS.world.randSidewalk();
    h.speed = VS.rand(1.1, 1.7);
    H.peds.push(h);
    return h;
  };

  H.spawnCop = function (x, z, weapon) {
    const h = new Human({ kind: 'cop', x: x, z: z, h: 0, hp: 90, weapon: weapon || (VS.R() < 0.5 ? 'pistol' : 'smg') });
    h.state = 'engage';
    H.cops.push(h);
    return h;
  };

  // Pedestrian wandering and fleeing.
  function updatePed(p, dt, player) {
    if (p.dead) { fallAndSink(p, dt); return; }
    p.animate(dt, true, false);
    if (p.fleeT > 0) { p.fleeT -= dt; if (p.fleeT <= 0) p.state = 'walk'; }
    let tx, tz, spd;
    if (p.state === 'flee') {
      // Run directly away from the player.
      const dx = p.x - player.x, dz = p.z - player.z, d = Math.hypot(dx, dz) || 1;
      tx = p.x + dx / d * 8; tz = p.z + dz / d * 8;
      spd = 5.2;
    } else {
      if (!p.target || VS.dist(p.x, p.z, p.target.x, p.target.z) < 1.2) p.target = VS.world.randSidewalk();
      tx = p.target.x; tz = p.target.z; spd = p.speed;
      // Notice a nearby player who is armed and acting dangerously.
      const dPl = VS.dist(p.x, p.z, player.x, player.z);
      if (dPl < 9 && player.aiming) { p.state = 'flee'; p.fleeT = 6; }
    }
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz) || 1;
    p.h = VS.damp(p.h, Math.atan2(dx, dz), 8, dt);
    const blocked = p.moveBy(dx / d * spd * dt, dz / d * spd * dt);
    if (blocked) p.target = VS.world.randSidewalk();
    p.syncMesh();
    p.animate(0, false, false);
    p.animate(dt, spd > 0.1, false);
    // People on the road get out of the way of cars. Cars are handled in combat via hit checks.
  }

  function fallAndSink(p, dt) {
    p.deadT += dt;
    const k = Math.min(1, p.deadT * 3);
    p.mesh.rotation.x = -(Math.PI / 2) * k * p.fallDir;
    p.mesh.position.y = 0.05 * (1 - k) + (-0.05) * k * 0.2;
    p.mesh.position.set(p.x, Math.max(0.0, 0.2 * k * 0.1), p.z);
    p.parts.armL.rotation.x = 0; p.parts.armR.rotation.x = 0;
  }

  // Police officers: engage the player at a distance, shoot, and back off when close.
  function updateCop(c, dt, player) {
    if (c.dead) { fallAndSink(c, dt); return; }
    const dx = player.x - c.x, dz = player.z - c.z, d = Math.hypot(dx, dz) || 1;
    c.h = VS.damp(c.h, Math.atan2(dx, dz), 9, dt);
    let mx = 0, mz = 0, moving = false;
    const wantDist = c.weapon === 'shotgun' ? 8 : c.weapon === 'smg' ? 16 : 22;
    if (d > wantDist + 4) { mx = dx / d; mz = dz / d; moving = true; }
    else if (d < wantDist - 4) { mx = -dx / d; mz = -dz / d; moving = true; }
    else { mx = -dz / d * c.strafe || 0; mz = dx / d * c.strafe || 0; moving = Math.abs(c.strafe || 0) > 0.1; }
    // After being hit, an officer falls back for a moment (suppression).
    c.retreatT = Math.max(0, (c.retreatT || 0) - dt);
    if (c.retreatT > 0) { mx = -dx / d; mz = -dz / d; moving = true; }
    if (c.strafe === undefined) c.strafe = VS.rand(-1, 1) > 0 ? 0.8 : -0.8;
    if (VS.R() < dt * 0.4) c.strafe = -c.strafe;
    const sp = (player.inCar ? 4.6 : 3.8) * (d > 60 ? 1.6 : 1);
    c.speed = moving ? sp : 0;
    if (moving) c.moveBy(mx * sp * dt, mz * sp * dt);
    c.animate(dt, moving, true);
    c.syncMesh();
    c.shootT -= dt;
    if (c.reload > 0) { c.reload -= dt; if (c.reload <= 0) c.ammo = c.weapon === 'smg' ? 30 : c.weapon === 'shotgun' ? 6 : 12; }
    if (c.ammo <= 0 && c.reload <= 0) c.reload = 2.0;
    // Awareness: an officer needs a moment with a clear line of sight before opening fire.
    const seen = d < 46 && !player.dead && VS.combat.clearLine(c.x, 1.5, c.z, player.x, 1.4, player.z);
    c.aware = seen ? Math.min(1, (c.aware || 0) + dt * 1.1) : Math.max(0, (c.aware || 0) - dt * 0.4);
    if (c.shootT <= 0 && c.reload <= 0 && c.aware >= 1 && seen && VS.wanted.stars > 0) {
      c.shootT = c.weapon === 'shotgun' ? 1.4 : c.weapon === 'smg' ? 0.16 : 0.9;
      c.ammo--;
      VS.combat.copShoot(c, player);
    }
    if (c.deployTimer > 0) c.deployTimer -= dt;
  }

  H.update = function (dt, player) {
    for (const p of H.peds) updatePed(p, dt, player);
    for (const c of H.cops) updateCop(c, dt, player);
    // Remove long-dead pedestrians and officers, and any that are far away.
    for (let i = H.peds.length - 1; i >= 0; i--) {
      const p = H.peds[i];
      const far = VS.dist(p.x, p.z, player.x, player.z) > 230;
      if ((p.dead && p.deadT > 30) || (far && !p.dead)) { p.dispose(); H.peds.splice(i, 1); }
    }
    for (let i = H.cops.length - 1; i >= 0; i--) {
      const c = H.cops[i];
      if (c.dead && c.deadT > 40) { c.dispose(); H.cops.splice(i, 1); }
    }
    // Keep the city populated around the player.
    H.pedTimer = (H.pedTimer || 0) - dt;
    if (H.pedTimer <= 0 && H.peds.length < 90) {
      H.pedTimer = 0.25;
      for (let k = 0; k < 6; k++) {
        const s = VS.world.randSidewalk();
        const d = VS.dist(s.x, s.z, player.x, player.z);
        if (d > 45 && d < 180) { H.spawnPed(s.x, s.z); break; }
      }
    }
  };

  H.nearestPed = function (x, z, maxD) {
    let best = null, bd = maxD || 1e9;
    for (const p of H.peds) {
      if (p.dead) continue;
      const d = VS.dist(p.x, p.z, x, z);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  };

  H.allAlive = function () {
    const out = [];
    for (const p of H.peds) if (!p.dead) out.push(p);
    for (const c of H.cops) if (!c.dead) out.push(c);
    return out;
  };

  H.alivePeds = function () { return H.peds.filter(p => !p.dead); };

  return H;
})();

/* ==========================================================================
   Player controller
   ========================================================================== */
VS.player = (function () {
  const C = VS.CFG;
  const P = {
    x: 0, z: 0, y: 0,
    h: 0,                  // body facing (rad)
    vy: 0,
    onGround: true,
    hp: 100,
    maxHp: 100,
    dead: false,
    car: null,             // Car when driving
    human: null,           // Human model (visible on foot)
    aiming: false,
    sprint: false,
    lastHurt: 0,
    camYaw: 0,             // direction from target toward the camera (rad)
    camPitch: 0.25,        // camera pitch (rad) — positive looks down
    camDist: 5.2,
    shake: 0,
    weaponIndex: 0,
    cash: 0,
    deadT: 0,
    inCarT: 0
  };

  P.pos = function () {
    if (P.car) return { x: P.car.x, z: P.car.z };
    return { x: P.x, z: P.z };
  };
  P.spawnHuman = function (x, z) {
    P.human = new VS.human.Human({ kind: 'player', x: x, z: z, h: 0, hp: 100 });
    P.x = x; P.z = z;
  };
  P.inVehicle = function () { return !!P.car; };
  P.setHidden = function (hidden) { if (P.human) P.human.mesh.visible = !hidden; };

  // Enter the nearest parked car or leave the current one.
  P.toggleVehicle = function () {
    if (P.dead) return;
    if (P.car) {
      const c = P.car;
      if (Math.abs(c.vx) > 3) { VS.toast('Slow down before getting out.', 1500); return; }
      const sideX = Math.cos(c.h) * 2.3, sideZ = -Math.sin(c.h) * 2.3;   // right side of the car
      let ex = c.x + sideX, ez = c.z + sideZ;
      if (VS.world.solidAt(ex, ez, VS.M_FOOT)) { ex = c.x - sideX; ez = c.z - sideZ; }
      P.car = null;
      P.x = ex; P.z = ez;
      P.human.x = ex; P.human.z = ez; P.human.syncMesh();
      P.setHidden(false);
      if (c.kind === 'player') c.kind = 'parked';
      VS.audio.click();
      VS.bus.emit('exitedCar', { car: c });
      return;
    }
    let best = null, bd = 3.2;
    for (const c of VS.vehicles.list) {
      if (c.dead) continue;
      if (c.kind === 'police' && c.stopTimer > 0) continue;
      const d = VS.dist(c.x, c.z, P.x, P.z);
      if (d < bd && Math.abs(c.vx) < 4) { bd = d; best = c; }
    }
    if (!best) { VS.toast('No car nearby.', 1000); return; }
    P.car = best;
    best.kind = 'player';
    best.lightsOn = false;
    P.setHidden(true);
    VS.audio.click();
    VS.bus.emit('enteredCar', { car: best });
  };

  // Called by the main loop.
  P.update = function (dt, input) {
    if (P.dead) { P.deadT += dt; return; }
    P.lastHurt += dt;
    if (P.lastHurt > 7 && P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + 9 * dt);
    P.shake = Math.max(0, P.shake - dt * 2.5);
    // Camera yaw and pitch from mouse drag.
    const dx = VS.input.dragDX, dy = VS.input.dragDY;
    P.camYaw = VS.wrapAngle(P.camYaw - dx * 0.0055);
    P.camPitch = VS.clamp(P.camPitch + dy * 0.0042, -0.35, 0.9);
    P.aiming = !!VS.input.rmb && !P.car;

    if (P.car) {
      const c = P.car;
      const up = VS.input.isDown('w') || VS.input.isDown('arrowup');
      const dn = VS.input.isDown('s') || VS.input.isDown('arrowdown');
      const lf = VS.input.isDown('a') || VS.input.isDown('arrowleft');
      const rt = VS.input.isDown('d') || VS.input.isDown('arrowright');
      const hb = VS.input.isDown(' ');
      const steer = (rt ? 1 : 0) - (lf ? 1 : 0);
      c.lightsOn = VS.env && VS.env.night01 > 0.4;
      c.sirenOn = false;
      c.step(dt, { throttle: up ? 1 : 0, brake: dn ? 1 : 0, steer: steer, hb: hb });
      if (VS.input.wasPressed('h')) VS.audio.horn();
      // Camera follows the car from behind.
      P.x = c.x; P.z = c.z; P.y = 0;
      P.h = c.h;
      if (c.dead) { ejectFromWreck(); }
      VS.bus.emit('carSpeed', { speed: c.vx, gear: c.gear, rpm: c.rpm01, throttle: c.throttle });
      if (VS.input.wasPressed('e')) P.toggleVehicle();
      return;
    }

    // On foot: camera-relative movement.
    const ix0 = (VS.input.isDown('d') || VS.input.isDown('arrowright') ? 1 : 0) - (VS.input.isDown('a') || VS.input.isDown('arrowleft') ? 1 : 0);
    const iz0 = (VS.input.isDown('s') || VS.input.isDown('arrowdown') ? 1 : 0) - (VS.input.isDown('w') || VS.input.isDown('arrowup') ? 1 : 0);
    // Forward is away from the camera; right is the right-hand vector of that.
    const fx = -Math.sin(P.camYaw), fz = -Math.cos(P.camYaw);
    const rx = -fz, rz = fx;   // screen-right for a camera looking along (fx, fz)
    let mx = rx * ix0 + fx * -iz0, mz = rz * ix0 + fz * -iz0;
    const moving = Math.abs(ix0) + Math.abs(iz0) > 0;
    const L = Math.hypot(mx, mz) || 1;
    mx /= L; mz /= L;
    P.sprint = VS.input.isDown('shift') && moving && !P.aiming;
    const crouchMul = VS.fps && VS.fps.crouching ? 0.5 : 1;
    const speed = (P.aiming ? 2.1 : P.sprint ? 6.4 : 3.6) * crouchMul;
    P.moving = moving && P.onGround;
    if (moving) {
      P.human.speed = speed;
      P.human.moveBy(mx * speed * dt, mz * speed * dt);
      // Turn toward the movement direction, unless aiming (then face the camera's view).
      if (!P.aiming && !(VS.fps && VS.fps.enabled)) P.h = VS.damp(P.h, Math.atan2(mx, mz), 12, dt);
      // Footsteps: quicker when sprinting, softer when aiming.
      P.stepT = (P.stepT || 0) - dt;
      if (P.stepT <= 0 && P.onGround) {
        P.stepT = P.sprint ? 0.3 : P.aiming ? 0.6 : 0.45;
        VS.audio.noise(0.06, 700 + VS.rnd() * 300, 1.2, P.sprint ? 0.22 : 0.12, 'lowpass');
      }
    }
    // In first person, or aiming, the body faces where the camera looks.
    if (P.aiming || (VS.fps && VS.fps.enabled)) P.h = VS.damp(P.h, Math.atan2(-fx, -fz), 16, dt);
    // Jump and gravity.
    if (VS.input.wasPressed(' ') && P.onGround) { P.vy = 7.2; P.onGround = false; }
    P.vy -= C.GRAVITY * dt;
    P.y += P.vy * dt;
    if (P.y <= 0) { P.y = 0; P.vy = 0; P.onGround = true; }
    P.x = P.human.x; P.z = P.human.z;
    P.human.h = P.h;
    P.human.aiming = P.aiming;
    P.human.animate(dt, moving && P.onGround, P.aiming);
    P.human.syncMesh();
    P.human.mesh.position.y = P.y;
    if (VS.input.wasPressed('e')) P.toggleVehicle();
  };

  function ejectFromWreck() {
    const c = P.car;
    P.car = null;
    P.x = c.x + 2; P.z = c.z;
    P.human.x = P.x; P.human.z = P.z; P.human.syncMesh();
    P.setHidden(false);
    P.damage(200, 'wreck');
  }

  // src (optional) is where the damage came from, so the HUD can show a direction.
  P.damage = function (amount, cause, src) {
    if (P.dead) return;
    P.lastHurt = 0;
    // Armour soaks up 65% of incoming damage until it runs out.
    if (VS.armor.value > 0) {
      const soaked = Math.min(VS.armor.value, amount * 0.65);
      VS.armor.value -= soaked;
      amount -= soaked;
    }
    P.hp -= amount;
    P.shake = Math.min(1.2, P.shake + amount * 0.02);
    VS.bus.emit('playerHurt', { amount: amount, cause: cause, src: src || null });
    if (P.hp <= 0) {
      P.hp = 0;
      P.dead = true;
      P.deadT = 0;
      if (P.car) { P.car = null; }
      P.setHidden(false);
      P.human.die(cause);   // emits 'playerDied' once
    }
  };

  return P;
})();
