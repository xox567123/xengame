/* ==========================================================================
   VICE STREETS — vehicles.js
   Car models, a bicycle-model tyre/handling simulation with slip angles,
   tyre saturation, weight-transfer style body roll, collisions with the city
   and with other cars, damage and fire, traffic driving on the right-hand
   lanes with traffic-light obedience, parked cars, and police pursuit cars.
   ========================================================================== */

VS.vehicles = (function () {
  const C = VS.CFG;
  const materials = {};
  const sharedGeo = {};

  function bodyMat(color) {
    const key = 'body' + color;
    if (!materials[key]) materials[key] = new THREE.MeshStandardMaterial({ color: color, metalness: 0.45, roughness: 0.38 });
    return materials[key];
  }
  function glassMat() {
    if (!materials.glass) materials.glass = new THREE.MeshStandardMaterial({ color: 0x1b2433, metalness: 0.85, roughness: 0.08, emissive: 0x0b1420, emissiveIntensity: 0.4 });
    return materials.glass;
  }
  function blackMat() {
    if (!materials.black) materials.black = new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.9 });
    return materials.black;
  }
  function geo() {
    if (sharedGeo.body) return sharedGeo;
    sharedGeo.body = new THREE.BoxGeometry(1.9, 0.62, 4.3);
    sharedGeo.cabin = new THREE.BoxGeometry(1.62, 0.56, 2.15);
    sharedGeo.wheel = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 14);
    sharedGeo.rim = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 10);
    sharedGeo.lamp = new THREE.BoxGeometry(0.42, 0.14, 0.06);
    sharedGeo.bar = new THREE.BoxGeometry(1.2, 0.16, 0.36);
    sharedGeo.barLight = new THREE.BoxGeometry(0.5, 0.12, 0.3);
    sharedGeo.skirt = new THREE.BoxGeometry(1.92, 0.18, 4.0);
    return sharedGeo;
  }

  // Builds a car mesh. Returns { root, body, wheels, frontWheels, lampsOn, bar }.
  function buildCar(color, police, variant) {
    const G = geo();
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    const isVan = variant === 'van';
    if (isVan) {
      // Van: one tall box with a windscreen band at the front.
      if (!G.van) G.van = new THREE.BoxGeometry(2.0, 1.55, 4.7);
    }
    const bodyM = new THREE.Mesh(isVan ? G.van : G.body, bodyMat(color));
    bodyM.position.y = isVan ? 0.92 : 0.6;
    bodyM.castShadow = true;
    body.add(bodyM);
    const cabin = new THREE.Mesh(G.cabin, glassMat());
    cabin.position.set(0, 1.18, -0.2);
    cabin.castShadow = true;
    cabin.visible = !isVan;
    body.add(cabin);
    if (isVan) {
      const glass = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.6, 0.05), glassMat());
      glass.position.set(0, 1.25, 2.36);
      body.add(glass);
    }
    const skirt = new THREE.Mesh(G.skirt, blackMat());
    skirt.position.y = 0.32;
    body.add(skirt);
    // Headlights and tail lights.
    const headMat = new THREE.MeshStandardMaterial({ color: 0xdfe6ff, emissive: 0xffffff, emissiveIntensity: 0.1 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x5a0000, emissive: 0xff1a1a, emissiveIntensity: 0.1 });
    const lamps = [];
    for (const sx of [-0.62, 0.62]) {
      const hl = new THREE.Mesh(G.lamp, headMat);
      hl.position.set(sx, 0.78, 2.17);
      body.add(hl);
      lamps.push(hl);
      const tl = new THREE.Mesh(G.lamp, tailMat);
      tl.position.set(sx, 0.78, -2.17);
      body.add(tl);
      lamps.push(tl);
    }
    const wheels = [];
    const frontWheels = [];
    for (const [sx, sz] of [[-0.92, 1.42], [0.92, 1.42], [-0.92, -1.42], [0.92, -1.42]]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx, 0.36, sz);
      root.add(pivot);
      const spin = new THREE.Group();
      pivot.add(spin);
      const tyre = new THREE.Mesh(G.wheel, blackMat());
      tyre.rotation.z = Math.PI / 2;
      tyre.castShadow = true;
      spin.add(tyre);
      const rim = new THREE.Mesh(G.rim, new THREE.MeshStandardMaterial({ color: 0xb7bcc4, metalness: 0.8, roughness: 0.3 }));
      rim.rotation.z = Math.PI / 2;
      spin.add(rim);
      wheels.push({ spin: spin, pivot: pivot });
      if (sz > 0) frontWheels.push(pivot);
    }
    let bar = null;
    if (police) {
      bar = new THREE.Group();
      bar.position.set(0, 1.56, 0.2);
      const bb = new THREE.Mesh(G.bar, blackMat());
      bar.add(bb);
      const redL = new THREE.Mesh(G.barLight, new THREE.MeshStandardMaterial({ color: 0x881111, emissive: 0xff2222, emissiveIntensity: 0 }));
      redL.position.set(-0.3, 0.12, 0);
      const blueL = new THREE.Mesh(G.barLight, new THREE.MeshStandardMaterial({ color: 0x112288, emissive: 0x2255ff, emissiveIntensity: 0 }));
      blueL.position.set(0.3, 0.12, 0);
      bar.add(redL); bar.add(blueL);
      bar.userData = { red: redL.material, blue: blueL.material };
      body.add(bar);
      // White doors with a stripe, to read as a patrol car.
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.1, 4.1), new THREE.MeshStandardMaterial({ color: 0x1d2a48, roughness: 0.5 }));
      stripe.position.y = 0.95;
      body.add(stripe);
    }
    return { root: root, body: body, wheels: wheels, frontWheels: frontWheels, lamps: lamps, bar: bar };
  }

  const list = [];
  const playerCars = [];

  /* -------------------------------------------------------------------------
     Car class
     ------------------------------------------------------------------------- */
  class Car {
    constructor(o) {
      this.kind = o.kind || 'npc';          // 'player' | 'npc' | 'parked' | 'police'
      this.police = this.kind === 'police';
      this.x = o.x; this.z = o.z; this.h = o.h || 0;
      this.y = 0;
      // Body-frame velocities: vx forward, vy to the left (m/s); w = yaw rate (rad/s, CCW positive).
      this.vx = o.vx || 0; this.vy = 0; this.w = 0;
      this.delta = 0;                       // front wheel steering angle (rad, left positive)
      this.throttle = 0; this.brake = 0; this.steerIn = 0; this.hb = false;
      this.mass = 1350; this.Lf = 1.2; this.Lr = 1.45; this.Iz = 2600;
      this.Cf = 62000; this.Cr = 70000; this.mu = 1.02;
      this.halfL = 2.2; this.halfW = 0.95;
      this.hp = 100; this.maxHp = 100;
      this.dead = false;
      this.burning = 0;
      this.onFire = false;
      this.color = o.color || VS.pick([0xb3262a, 0x1f5fa8, 0x2e8b57, 0xd9d9d9, 0x2b2b2b, 0xe0a526, 0x7a2c8f, 0x8a8f99]);
      this.variant = o.variant || 'sedan';
      this.visual = buildCar(this.color, this.police, this.variant);
      this.mesh = this.visual.root;
      this.rpm01 = 0;
      this.gear = 1;
      this.lightsOn = false;
      this.sirenOn = false;
      this.sirenPhase = Math.random() * 10;
      this.spinAngle = 0;
      this.roll = 0; this.pitch = 0;
      this.lastImpact = 0;
      this.skid = 0;
      // AI.
      this.ai = null;
      this.seg = null;
      this.target = null;
      this.stopTimer = 0;
      this.deployed = false;
      this.hornT = 0;
      this.age = 0;
      VS.scene.add(this.mesh);
      this.syncMesh();
    }

    get speed() { return Math.abs(this.vx); }
    worldVel() {
      const fx = Math.sin(this.h), fz = Math.cos(this.h);
      const lx = -Math.cos(this.h), lz = Math.sin(this.h);
      return { x: this.vx * fx + this.vy * lx, z: this.vx * fz + this.vy * lz };
    }
    setWorldVel(vx, vz) {
      const fx = Math.sin(this.h), fz = Math.cos(this.h);
      const lx = -Math.cos(this.h), lz = Math.sin(this.h);
      this.vx = vx * fx + vz * fz;
      this.vy = vx * lx + vz * lz;
    }

    // Tyre force model: linear for small slip, saturates at mu * normal load.
    tyre(stiffness, alpha, maxF) {
      return maxF * Math.tanh((stiffness * alpha) / maxF);
    }

    // One physics step. input: { throttle, brake, steer (-1 left .. 1 right), hb }.
    step(dt, input) {
      if (this.dead) { this.vx *= Math.exp(-2 * dt); this.vy *= Math.exp(-2 * dt); this.w *= Math.exp(-2 * dt); this.integrate(dt); return; }
      const m = this.mass, g = 9.81, L = this.Lf + this.Lr;
      this.throttle = input.throttle || 0;
      this.brake = input.brake || 0;
      this.hb = !!input.hb;
      const maxSteer = 0.62 / (1 + this.speed / 20) + 0.06;
      const steerTarget = -(input.steer || 0) * maxSteer;   // right input gives negative (right) delta in left-positive frame
      this.delta += (steerTarget - this.delta) * Math.min(1, dt * 9);

      const vx = this.vx, vy = this.vy, w = this.w;
      const vxa = Math.max(Math.abs(vx), 1.5);
      const alphaF = Math.atan2(vy + this.Lf * w, vxa) * Math.sign(vx || 1) - this.delta;
      const alphaR = Math.atan2(vy - this.Lr * w, vxa) * Math.sign(vx || 1);
      const Fzf = m * g * this.Lr / L, Fzr = m * g * this.Lf / L;
      // Rain lowers the friction coefficient of every tyre.
      const mu = this.mu * (VS.weather ? VS.weather.grip : 1);
      const Fyf = -this.tyre(this.Cf, alphaF, mu * Fzf);
      const rearGrip = this.hb ? 0.45 : 1.0;
      const Fyr = -this.tyre(this.Cr, alphaR, mu * Fzr * rearGrip);

      // Longitudinal forces.
      let Fx = 0;
      if (this.throttle > 0 && !this.dead) {
        const frac = Math.min(1, Math.max(vx, 0) / 52);
        const gearBoost = vx < 6 ? 1.25 : 1;
        Fx += this.throttle * 7600 * gearBoost * Math.max(0, 1 - frac * frac);
      }
      if (this.brake > 0) {
        if (vx > 0.5) Fx -= this.brake * 11000;
        else Fx -= this.brake * 3800;   // reverse when stopped
      }
      Fx -= 0.42 * vx * Math.abs(vx) + 26 * Math.sign(vx) * Math.min(1, Math.abs(vx));
      if (this.hb) Fx -= Math.sign(vx) * 2200 * Math.min(1, Math.abs(vx) / 3);

      // Equations of motion in the body frame (left positive).
      const d = this.delta;
      const ax = (Fx - Fyf * Math.sin(d)) / m + vy * w;
      const ay = (Fyf * Math.cos(d) + Fyr) / m - vx * w;
      const wd = (this.Lf * Fyf * Math.cos(d) - this.Lr * Fyr) / this.Iz;
      this.vx += ax * dt;
      this.vy += ay * dt;
      this.w += wd * dt;
      this.w *= Math.exp(-0.8 * dt);
      this.vx = VS.clamp(this.vx, -14, 62);   // reverse and top speed limits
      // Slip indicator for tyre screeching.
      this.skid = Math.max(0, Math.min(1, (Math.abs(alphaR) - 0.12) * 4));
      this.integrate(dt);
    }

    // Moves the car in world space and resolves collisions with the city.
    integrate(dt) {
      this.h += this.w * dt;            // left turn (positive w) increases heading
      const v = this.worldVel();
      const nx = this.x + v.x * dt, nz = this.z + v.z * dt;
      const fx = Math.sin(this.h), fz = Math.cos(this.h);
      // Probe a front and a rear point so a car cannot clip through corners.
      const front = VS.world.pushOut(nx + fx * 1.35, nz + fz * 1.35, 1.0, VS.M_CAR);
      const rear = VS.world.pushOut(nx - fx * 1.35, nz - fz * 1.35, 1.0, VS.M_CAR);
      let px = nx, pz = nz, hit = false, enx = 0, enz = 0;
      if (front.hit) { px += front.x - (nx + fx * 1.35); pz += front.z - (nz + fz * 1.35); hit = true; enx += front.nx; enz += front.nz; }
      if (rear.hit) { px += rear.x - (nx - fx * 1.35); pz += rear.z - (nz - fz * 1.35); hit = true; enx += rear.nx; enz += rear.nz; }
      this.x = px; this.z = pz;
      if (hit) {
        const l = Math.hypot(enx, enz) || 1;
        const nxn = enx / l, nzn = enz / l;
        const vn = v.x * nxn + v.z * nzn;
        if (vn < 0) {
          const impact = -vn;
          this.lastImpact = impact;
          const e = 0.22;
          const rvx = v.x - (1 + e) * vn * nxn, rvz = v.z - (1 + e) * vn * nzn;
          this.setWorldVel(rvx, rvz);
          if (impact > 5) this.damage(impact * 1.6, 'wall');
          if (impact > 6 && this === VS.player.car) VS.audio.crash(impact);
        }
      }
      // Body roll and pitch from lateral and longitudinal acceleration.
      const latAcc = this.vx * this.w;
      this.roll = VS.damp(this.roll, VS.clamp(-latAcc * 0.012, -0.08, 0.08), 6, dt);
      this.pitch = VS.damp(this.pitch, VS.clamp(-(this.throttle - this.brake) * 0.035, -0.05, 0.05), 6, dt);
      this.spinAngle += this.vx * dt / 0.36;
      this.rpm01 = VS.clamp(Math.abs(this.vx) / 48, 0, 1);
      this.gear = VS.clamp(Math.floor(Math.abs(this.vx) / 9) + 1, 1, 6);
      this.age += dt;
      if (this.onFire) {
        this.burning += dt;
        if (this.burning > 12 && !this.dead) this.explode();
      }
      this.syncMesh();
    }

    damage(amount, cause) {
      if (this.dead) return;
      this.hp = Math.max(0, this.hp - amount);
      if (this.hp < 35 && !this.onFire && this.kind !== 'parked' && VS.R() < 0.02) this.onFire = true;
      if (this.hp <= 0) this.explode(cause);
      if (this.kind === 'player' || this === VS.player.car) VS.bus.emit('carDamage', { hp: this.hp });
    }

    explode(cause) {
      if (this.dead) return;
      this.dead = true;
      this.hp = 0;
      this.onFire = true;
      this.vx = 0; this.vy = 0; this.w = 0;
      VS.combat.blast(this.x, 1.2, this.z, 6.5, 140, this);   // also plays the explosion effect
      VS.bus.emit('carExploded', { car: this });
      // Charred: darken paint and leave the body tilted.
      this.visual.body.traverse(o => { if (o.isMesh && o.material && o.material.color) o.material = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 }); });
    }

    syncMesh() {
      const m = this.mesh;
      m.position.set(this.x, this.y, this.z);
      m.rotation.set(0, this.h, 0);
      this.visual.body.rotation.set(this.pitch, 0, this.roll);
      for (const w of this.visual.wheels) w.spin.rotation.x = this.spinAngle;
      for (const p of this.visual.frontWheels) p.rotation.y = this.delta;
      if (this.visual.bar) {
        const on = this.sirenOn;
        const t = this.sirenPhase + this.age * 8;
        const r = on && Math.sin(t) > 0 ? 3.2 : 0;
        const b = on && Math.sin(t) <= 0 ? 3.2 : 0;
        this.visual.bar.userData.red.emissiveIntensity = r;
        this.visual.bar.userData.blue.emissiveIntensity = b;
      }
      const night = VS.env ? VS.env.night01 : 0;
      for (let i = 0; i < this.visual.lamps.length; i += 2) {
        const hl = this.visual.lamps[i], tl = this.visual.lamps[i + 1];
        hl.material.emissiveIntensity = (this.lightsOn || night > 0.5) ? 1.6 : 0.1;
        tl.material.emissiveIntensity = (this.brake > 0.1 || this.throttle < -0.1) ? 2.0 : 0.1;
      }
    }

    // Visual smoke/fire for damaged cars.
    tickEffects(dt) {
      if (this.dead) return;
      if (this.hp < 40 && VS.R() < dt * 6) VS.fx.smoke(this.x, 1.6, this.z);
      if (this.onFire && VS.R() < dt * 18) VS.fx.fire(this.x, 1.1, this.z);
    }

    dispose() {
      VS.scene.remove(this.mesh);
    }
  }

  /* -------------------------------------------------------------------------
     Manager: spawning, traffic AI, police AI, car-car collisions.
     ------------------------------------------------------------------------- */
  const M = {
    list: list,
    Car: Car,
    player: null,
    trafficTarget: 22,
    parkedTarget: 46,
    policeCars: [],
  };

  M.spawnParked = function () {
    const s = VS.world.randParkSpot();
    const c = new Car({ kind: 'parked', x: s.x, z: s.z, h: s.h, variant: VS.R() < 0.22 ? 'van' : 'sedan' });
    c.hp = 100;
    list.push(c);
    return c;
  };

  // Traffic car driving along a lane on the right-hand side of the road.
  M.spawnTraffic = function (x, z, h) {
    const c = new Car({ kind: 'npc', x: x, z: z, h: h, vx: 10, variant: VS.R() < 0.22 ? 'van' : 'sedan' });
    c.ai = { speed: VS.rand(9, 14) };
    // Find the node we are heading toward so the AI knows its segment.
    const fx = Math.sin(h), fz = Math.cos(h);
    const ni = Math.round(x / C.P), nj = Math.round(z / C.P);
    let ai = Math.floor(x / C.P), aj = Math.floor(z / C.P);
    // Determine the segment from the lane position.
    if (Math.abs(fx) > Math.abs(fz)) {
      aj = Math.round(z / C.P);
      ai = fx > 0 ? Math.floor(x / C.P) : Math.ceil(x / C.P);
      c.seg = { ai: ai, aj: aj, bi: ai + (fx > 0 ? 1 : -1), bj: aj };
    } else {
      ai = Math.round(x / C.P);
      aj = fz > 0 ? Math.floor(z / C.P) : Math.ceil(z / C.P);
      c.seg = { ai: ai, aj: aj, bi: ai, bj: aj + (fz > 0 ? 1 : -1) };
    }
    c.seg.bi = VS.clamp(c.seg.bi, 0, C.BLOCKS);
    c.seg.bj = VS.clamp(c.seg.bj, 0, C.BLOCKS);
    c.seg.ai = VS.clamp(c.seg.ai, 0, C.BLOCKS);
    c.seg.aj = VS.clamp(c.seg.aj, 0, C.BLOCKS);
    list.push(c);
    return c;
  };

  // Chooses the next segment from node (bi, bj), avoiding U-turns and off-map exits.
  function nextSegment(bi, bj, from) {
    const opts = [];
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const d of dirs) {
      const ni = bi + d[0], nj = bj + d[1];
      if (ni < 0 || nj < 0 || ni > C.BLOCKS || nj > C.BLOCKS) continue;
      if (from && ni === from.ai && nj === from.aj) continue;   // no U-turn
      opts.push({ ai: bi, aj: bj, bi: ni, bj: nj });
    }
    if (!opts.length && from) opts.push({ ai: bi, aj: bj, bi: from.ai, bj: from.aj });
    return VS.pick(opts);
  }

  // Lane target: a point ahead along the current segment (or the next one).
  function laneAhead(c, lookAhead) {
    const s = c.seg;
    const ax = s.ai * C.P, az = s.aj * C.P, bx = s.bi * C.P, bz = s.bj * C.P;
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1;
    const ux = dx / len, uz = dz / len;
    const t = ((c.x - ax) * ux + (c.z - az) * uz);       // distance along the segment
    const tt = VS.clamp(t + lookAhead, 0, len);
    const off = C.LANE;
    const rx = -uz, rz = ux;
    return { x: ax + ux * tt + rx * off, z: az + uz * tt + rz * off, t: t, len: len, ux: ux, uz: uz };
  }

  // Traffic AI: follow lanes, obey signals, keep distance to cars ahead.
  function driveTraffic(c, dt) {
    const s = c.seg;
    if (!s) return { throttle: 0, brake: 1, steer: 0 };
    let tgt = laneAhead(c, 9);
    // Advance to the next segment at the node.
    if (tgt.t >= tgt.len - 0.5) {
      const nseg = nextSegment(s.bi, s.bj, s);
      if (nseg) {
        c.seg = nseg;
        tgt = laneAhead(c, 9);
      }
    }
    // Signal: stop for red or yellow when far enough from the stop line.
    const distToNode = tgt.len - tgt.t;
    let want = c.ai.speed;
    const horizontal = Math.abs(tgt.ux) > 0.5;
    const sig = VS.world.signal(c.seg.bi, c.seg.bj);
    const state = horizontal ? sig.ew : sig.ns;
    if ((state === 'r' || state === 'y') && distToNode < 22 && distToNode > 4 && c.speed > 1) {
      want = Math.min(want, Math.max(0, (distToNode - 6) * 0.9));
    }
    // Keep distance from the car in front.
    const front = nearestAhead(c, 14);
    if (front) {
      const gap = front.d - 6;
      want = Math.min(want, Math.max(0, gap * 0.8));
    }
    // Steering toward the lane target.
    const dxT = tgt.x - c.x, dzT = tgt.z - c.z;
    const desired = Math.atan2(dxT, dzT);
    const err = VS.angleDiff(c.h, desired);
    const steer = VS.clamp(-err * 2.0, -1, 1);
    const speedErr = want - c.vx;
    let throttle = 0, brake = 0;
    if (speedErr > 0.5) throttle = VS.clamp(speedErr * 0.35, 0, 0.7);
    else if (speedErr < -0.5) brake = VS.clamp(-speedErr * 0.35, 0, 1);
    if (Math.abs(err) > 0.8 && c.speed > 6) brake = Math.max(brake, 0.25);
    if (c.stopTimer > 0) { c.stopTimer -= dt; brake = 1; throttle = 0; }
    // Stuck in traffic: lean on the horn now and then, if the player can hear it.
    if (c.speed < 0.5 && brake > 0.5 && front) {
      c.hornT -= dt;
      if (c.hornT <= 0) {
        c.hornT = VS.rand(3, 9);
        if (VS.dist(c.x, c.z, VS.player.x, VS.player.z) < 45) VS.audio.horn();
      }
    }
    return { throttle: throttle, brake: brake, steer: steer };
  }

  // Nearest other moving car that sits in front of c, within maxD metres and a narrow cone.
  function nearestAhead(c, maxD) {
    let best = null, bd = maxD;
    const fx = Math.sin(c.h), fz = Math.cos(c.h);
    for (const o of list) {
      if (o === c || o.dead) continue;
      const dx = o.x - c.x, dz = o.z - c.z;
      const along = dx * fx + dz * fz;
      if (along <= 0.5 || along > bd) continue;
      const across = Math.abs(-dx * fz + dz * fx);
      if (across > 2.0) continue;
      bd = along;
      best = { car: o, d: along };
    }
    if (best && VS.player.car === best.car && VS.player.car.speed < 0.5 && VS.player.car.kind === 'player') return best;
    return best;
  }

  // Police AI: pursue the player with siren on, deploy officers when close.
  function drivePolice(c, dt) {
    const pl = VS.player.pos();
    const dx = pl.x - c.x, dz = pl.z - c.z;
    const d = Math.hypot(dx, dz);
    const desired = Math.atan2(dx, dz);
    const err = VS.angleDiff(c.h, desired);
    const steer = VS.clamp(-err * 2.4, -1, 1);
    let want = d > 60 ? 30 : d > 20 ? 16 : 0;
    if (c.stopTimer > 0) want = 0;
    const speedErr = want - c.vx;
    let throttle = 0, brake = 0;
    if (speedErr > 0.5) throttle = VS.clamp(speedErr * 0.3, 0, 0.9);
    else if (speedErr < -0.5) brake = VS.clamp(-speedErr * 0.4, 0, 1);
    if (d < 14 && !c.deployed) {
      c.deployed = true;
      c.stopTimer = 9999;
      VS.combat.deployOfficers(c);
    }
    return { throttle: throttle, brake: brake, steer: steer };
  }

  M.spawnPolice = function (x, z, h) {
    const c = new Car({ kind: 'police', x: x, z: z, h: h, color: 0xf2f2f0, vx: 6 });
    c.sirenOn = true;
    c.hp = 130;
    c.maxHp = 130;
    list.push(c);
    M.policeCars.push(c);
    return c;
  };

  M.setPlayer = function (car) { M.player = car; };

  // Car-car collisions: simple separation with an exchange of momentum.
  function resolveCarPairs(dt) {
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.dead && a.speed < 0.5) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        const dx = b.x - a.x, dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 5.2 * 5.2) continue;
        const d = Math.sqrt(d2) || 0.01;
        const minD = 2.25;
        if (d >= minD) continue;
        const nx = dx / d, nz = dz / d;
        const push = (minD - d) * 0.5;
        const aStatic = a.kind === 'parked', bStatic = b.kind === 'parked';
        if (!aStatic) { a.x -= nx * push; a.z -= nz * push; }
        if (!bStatic) { b.x += nx * push; b.z += nz * push; }
        const va = a.worldVel(), vb = b.worldVel();
        const rvx = vb.x - va.x, rvz = vb.z - va.z;
        const vn = rvx * nx + rvz * nz;
        if (vn < 0) {
          const impact = -vn;
          const k = 0.5;
          if (!aStatic) a.setWorldVel(va.x - nx * vn * k, va.z - nz * vn * k);
          if (!bStatic) b.setWorldVel(vb.x + nx * vn * k, vb.z + nz * vn * k);
          if (impact > 3) {
            a.damage(impact * 0.9, 'car');
            b.damage(impact * 0.9, 'car');
            if (a === VS.player.car || b === VS.player.car) VS.audio.crash(impact);
            if (impact > 8) VS.fx.sparks((a.x + b.x) / 2, 0.9, (a.z + b.z) / 2);
          }
        }
      }
    }
  }

  // Public update: AI and physics for every vehicle except the player's car.
  M.update = function (dt, playerCar) {
    for (const c of list) {
      if (c === playerCar) continue;
      if (c.dead) { c.step(dt, { throttle: 0, brake: 0.2, steer: 0 }); continue; }
      let input = { throttle: 0, brake: 0, steer: 0 };
      if (c.kind === 'npc') input = driveTraffic(c, dt);
      else if (c.kind === 'police') input = drivePolice(c, dt);
      else if (c.kind === 'parked') input = { throttle: 0, brake: 1, steer: 0 };
      if (c.kind === 'parked' && c.speed < 0.2) { c.vx = 0; c.vy = 0; c.w = 0; c.syncMesh(); continue; }
      c.step(dt, input);
      c.tickEffects(dt);
    }
    if (playerCar) playerCar.tickEffects(dt);
    resolveCarPairs(dt);
    // Keep the list tidy: remove cars that are far away and not needed.
    for (let i = list.length - 1; i >= 0; i--) {
      const c = list[i];
      if (c.kind === 'police' && c.dead) continue;
      if (c.dead && c.age > 25) {
        c.dispose();
        list.splice(i, 1);
        continue;
      }
    }
    M.policeCars = list.filter(c => c.kind === 'police' && !c.dead);
  };

  M.nearest = function (x, z, kinds, maxD) {
    let best = null, bd = maxD || 1e9;
    for (const c of list) {
      if (c.dead) continue;
      if (kinds && kinds.indexOf(c.kind) < 0) continue;
      const d = Math.hypot(c.x - x, c.z - z);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  };

  // Raycast against car bodies (oriented boxes). Returns {t, car} or null.
  M.raycast = function (ox, oy, oz, dx, dy, dz, maxT) {
    let best = null, bt = maxT;
    for (const c of list) {
      const fx = Math.sin(c.h), fz = Math.cos(c.h);
      // Transform the ray into car-local coordinates (x = right, z = forward).
      const rx = fz, rz = -fx;
      const relx = ox - c.x, rely = oy - 0.0, relz = oz - c.z;
      const lox = relx * rx + relz * rz, loz = relx * fx + relz * fz, loy = rely;
      const ldx = dx * rx + dz * rz, ldz = dx * fx + dz * fz, ldy = dy;
      const hw = 1.0, hl = 2.25, hh = 1.45;
      let tmin = 0, tmax = bt;
      const o = [lox, loy, loz], d = [ldx, ldy, ldz];
      const lo = [-hw, 0, -hl], hi = [hw, hh, hl];
      let ok = true;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) { ok = false; break; } }
        else {
          let t1 = (lo[i] - o[i]) / d[i], t2 = (hi[i] - o[i]) / d[i];
          if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
          if (t1 > tmin) tmin = t1;
          if (t2 < tmax) tmax = t2;
          if (tmin > tmax) { ok = false; break; }
        }
      }
      if (ok && tmin >= 0 && tmin < bt) { bt = tmin; best = c; }
    }
    return best ? { t: bt, car: best } : null;
  };

  M.count = () => list.length;

  return M;
})();
