/* ==========================================================================
   VICE STREETS — police.js
   Wanted system (heat, stars, witnesses, cooling off), police response
   (officers on foot, pursuit cars, sirens), arrests and the cash economy,
   plus the mission system (delivery, hit, collect, race, escape) with 3D
   waypoint beacons, and cash bags scattered around the city.
   ========================================================================== */

VS.game = { cash: 0, missionsDone: 0, kills: 0 };

VS.wanted = (function () {
  const WA = {
    heat: 0,
    seenT: 0,            // seconds since a cop last had line of sight to the player
    spawnT: 0,
    bustT: 0,
    busting: false,
    stars: 0,
    lastStars: 0,
    frozen: false
  };
  // Heat added per crime. Witnesses multiply the value; unwitnessed crimes count less.
  const VALUE = {
    gunfire: 0.05,
    shootPed: 0.45,
    killPed: 0.9,
    hitPed: 1.0,
    shootCar: 0.25,
    carCrash: 0.4,
    shootCop: 0.7,
    killCop: 1.6,
    explosion: 1.2
  };

  WA.report = function (kind, x, z) {
    if (VS.player.dead) return;
    const v = VALUE[kind];
    if (v === undefined) return;
    // Witnesses: pedestrians who can see the crime and are within 40 m.
    let witnesses = 0;
    for (const p of VS.human.peds) {
      if (p.dead) continue;
      const d = VS.dist(p.x, p.z, x, z);
      if (d < 40 && VS.combat.clearLine(p.x, 1.6, p.z, x, 1.2, z)) witnesses++;
      if (witnesses > 4) break;
    }
    const mult = witnesses > 0 ? 1 : 0.5;
    const add = v * mult * (kind === 'killCop' || kind === 'explosion' ? 1.2 : 1);
    WA.addHeat(add);
    if (kind === 'killPed' || kind === 'shootPed' || kind === 'killCop') {
      if (witnesses > 0) VS.toast(kind === 'killCop' ? 'Officer down!' : 'Witnesses are calling the police.', 1600);
    }
  };

  WA.addHeat = function (amount) {
    WA.heat = Math.min(5, WA.heat + amount);
  };

  WA.clear = function () {
    WA.heat = 0; WA.stars = 0; WA.lastStars = 0; WA.seenT = 0;
    WA.purge();
    VS.bus.emit('wanted', { stars: 0 });
  };

  // Officers and police cars leave the moment the wanted level is gone:
  // officers are removed, and police cars become ordinary parked cars.
  WA.purge = function () {
    for (const c of VS.human.cops) if (!c.dead) { c.dispose(); c.dead = true; c.deadT = 99; }
    for (const v of VS.vehicles.list) {
      if (v.kind === 'police' && !v.dead) { v.kind = 'parked'; v.sirenOn = false; v.deployed = false; v.stopTimer = 0; }
    }
  };

  WA.update = function (dt) {
    const P = VS.player;
    const starsBefore = WA.stars;
    WA.stars = Math.min(5, Math.floor(WA.heat));
    if (WA.stars !== starsBefore) VS.bus.emit('wanted', { stars: WA.stars, heat: WA.heat });
    // No wanted level, no police: they stop looking for you.
    if (WA.stars === 0) WA.purge();
    if (P.dead) return;
    // Cops that can see the player keep heat from cooling.
    let seen = !!(VS.heli && VS.heli.lightOn);   // a helicopter spotlight keeps the heat up
    for (const c of VS.human.cops) {
      if (seen) break;
      if (c.dead) continue;
      const d = VS.dist(c.x, c.z, P.x, P.z);
      if (d < 70 && VS.combat.clearLine(c.x, 1.5, c.z, P.x, 1.4, P.z)) { seen = true; break; }
    }
    if (!seen && WA.heat > 0) WA.seenT += dt; else WA.seenT = 0;
    if (WA.seenT > 4 && WA.heat > 0) WA.heat = Math.max(0, WA.heat - dt * (WA.seenT > 12 ? 0.25 : 0.08));
    if (WA.stars === 0 && WA.heat > 0 && WA.heat < 0.05) WA.heat = 0;

    // Officer spawns, placed out of view.
    WA.spawnT -= dt;
    if (WA.stars > 0 && WA.spawnT <= 0) {
      WA.spawnT = 2.5;
      const wantOfficers = 2 + WA.stars * 2;
      const haveOfficers = VS.human.cops.filter(c => !c.dead).length;
      if (haveOfficers < wantOfficers) spawnOfficerOutOfView(P);
      const wantCars = WA.stars >= 2 ? Math.min(4, WA.stars - 1) : 0;
      if (VS.vehicles.policeCars.length < wantCars) spawnCarOutOfView(P);
    }
    // Arrest: stopped near two or more officers while wanted.
    if (WA.stars > 0 && !WA.busting) {
      const nearCops = VS.human.cops.filter(c => !c.dead && VS.dist(c.x, c.z, P.x, P.z) < 8).length;
      const stopped = P.car ? Math.abs(P.car.vx) < 1 : (P.human.speed < 0.5);
      if (nearCops >= 2 && stopped) WA.bustT += dt; else WA.bustT = Math.max(0, WA.bustT - dt);
      if (WA.bustT > 2.5) bust();
    } else WA.bustT = 0;
  };

  // A spawn point that is not inside the camera's view cone (so officers appear out of sight).
  function randomOutOfView(P, minD, maxD) {
    const f = VS.camera.forward || { x: 0, z: 1 };
    const camAng = Math.atan2(f.x, f.z);
    for (let i = 0; i < 40; i++) {
      const a = VS.rnd() * VS.TAU, d = VS.rand(minD, maxD);
      const x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d;
      const dir = Math.atan2(x - P.x, z - P.z);
      const facing = Math.cos(VS.angleDiff(camAng, dir));
      if (facing > 0.3) continue;                       // inside the front cone: try again
      if (VS.world.solidAt(x, z, VS.M_FOOT)) continue;
      return { x: x, z: z };
    }
    return null;
  }
  function spawnOfficerOutOfView(P) {
    const s = randomOutOfView(P, 55, 90);
    if (!s) return;
    const c = VS.human.spawnCop(s.x, s.z);
    c.strafe = VS.rand(-1, 1) > 0 ? 0.9 : -0.9;
  }
  function spawnCarOutOfView(P) {
    for (let i = 0; i < 30; i++) {
      const r = VS.world.randRoadPoint();
      const d = VS.dist(r.x, r.z, P.x, P.z);
      if (d < 110 || d > 170) continue;
      const toPlayer = Math.atan2(P.x - r.x, P.z - r.z);
      VS.vehicles.spawnPolice(r.x, r.z, toPlayer);
      return;
    }
  }

  function bust() {
    WA.busting = true;
    WA.bustT = 0;
    const loss = Math.floor(VS.game.cash * 0.2);
    VS.game.cash -= loss;
    VS.toast('BUSTED! You lost $' + loss.toLocaleString() + ' in bail.', 4000);
    VS.bus.emit('busted', { loss: loss });
    // Booked: move to the police station, leave the car and clear the wanted level.
    const P = VS.player;
    if (P.car) { P.car.kind = 'parked'; P.car = null; }
    P.setHidden(false);
    P.x = VS.world.policeStation.x; P.z = VS.world.policeStation.z; P.y = 0;
    P.human.x = P.x; P.human.z = P.z; P.human.syncMesh();
    for (const c of VS.human.cops) if (!c.dead) c.dispose(), c.dead = true, c.deadT = 99;
    WA.clear();
    setTimeout(() => { WA.busting = false; }, 1500);
  }

  WA.stars = 0;
  return WA;
})();

/* ==========================================================================
   Pickups: cash bags scattered across the city.
   ========================================================================== */
VS.pickups = (function () {
  const list = [];
  const geo = new THREE.BoxGeometry(0.9, 0.36, 0.5);
  const mat = new THREE.MeshStandardMaterial({ color: 0x3f8f4a, emissive: 0x0e3a18, emissiveIntensity: 0.5, roughness: 0.6 });
  const PU = {};
  PU.spawn = function (x, z, value, tag) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, 0.5, z);
    m.castShadow = true;
    VS.scene.add(m);
    const p = { x: x, z: z, value: value || 60, tag: tag || 'cash', mesh: m, t: VS.rand(0, 6), taken: false };
    list.push(p);
    return p;
  };
  PU.list = list;
  PU.update = function (dt, P) {
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.t += dt;
      p.mesh.rotation.y += dt * 1.6;
      p.mesh.position.y = 0.5 + Math.sin(p.t * 2.2) * 0.12;
      const d = VS.dist(p.x, p.z, P.x, P.z);
      if (d < 2.4 && !P.dead && (P.car ? d < 3.2 : true)) {
        p.taken = true;
        VS.scene.remove(p.mesh);
        list.splice(i, 1);
        VS.game.cash += p.value;
        VS.audio.cash();
        VS.bus.emit('cash', { amount: p.value, tag: p.tag });
        if (p.tag === 'mission') VS.bus.emit('pickupMission', p);
      }
    }
  };
  PU.clearTag = function (tag) {
    for (let i = list.length - 1; i >= 0; i--) if (list[i].tag === tag) { VS.scene.remove(list[i].mesh); list.splice(i, 1); }
  };
  // Keep the free-roam cash bags topped up around the player.
  PU.topUp = function (P) {
    const free = list.filter(p => p.tag === 'cash').length;
    if (free >= 10) return;
    for (let k = 0; k < 8; k++) {
      const s = VS.world.randSidewalk();
      const d = VS.dist(s.x, s.z, P.x, P.z);
      if (d > 60 && d < 260) { PU.spawn(s.x, s.z, 40 + Math.floor(VS.rand(0, 5)) * 20, 'cash'); break; }
    }
  };
  return PU;
})();

/* ==========================================================================
   Missions: each one has steps, a time limit, a reward and a 3D beacon.
   ========================================================================== */
VS.missions = (function () {
  const M = {
    list: [
      { id: 'delivery', title: 'Drop-off', brief: 'Steal a car and get it to the drop-off point in two minutes.', reward: 1200, time: 120 },
      { id: 'hit', title: 'Contract kill', brief: 'A target is walking the block. Eliminate him before he disappears.', reward: 1500, time: 90 },
      { id: 'collect', title: 'Cash run', brief: 'Pick up the six marked cash bags across town.', reward: 900, time: 180 },
      { id: 'race', title: 'Street race', brief: 'Drive through all six checkpoints in order before the clock runs out.', reward: 1400, time: 120 },
      { id: 'escape', title: 'Hot getaway', brief: 'The cops are on you. Reach the extraction point without getting busted.', reward: 2500, time: 150 }
    ],
    index: 0,
    active: null,
    cooldown: 4,
    beacon: null,
    ring: null,
    markers: []
  };

  // Beacon: tall translucent column plus a flat ring on the ground.
  function makeBeacon() {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 90, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x7dff8a, transparent: true, opacity: 0.25, depthWrite: false }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.22, 8, 36), new THREE.MeshBasicMaterial({ color: 0x7dff8a }));
    ring.rotation.x = Math.PI / 2;
    col.visible = false; ring.visible = false;
    VS.scene.add(col); VS.scene.add(ring);
    return { col: col, ring: ring };
  }

  M.setBeacon = function (x, z, color) {
    if (!M.beacon) M.beacon = makeBeacon();
    M.beacon.col.position.set(x, 45, z);
    M.beacon.ring.position.set(x, 0.3, z);
    M.beacon.col.material.color.setHex(color || 0x7dff8a);
    M.beacon.ring.material.color.setHex(color || 0x7dff8a);
    M.beacon.col.visible = true;
    M.beacon.ring.visible = true;
  };
  M.clearBeacon = function () {
    if (M.beacon) { M.beacon.col.visible = false; M.beacon.ring.visible = false; }
  };

  function emit(m) {
    VS.bus.emit('mission', {
      title: m.title, text: m.text, timeLeft: Math.max(0, m.timeLeft), progress: m.progress || '', status: m.status
    });
  }

  function start(def) {
    const P = VS.player;
    const m = {
      def: def, title: def.title, text: def.brief, reward: def.reward, timeLeft: def.time,
      step: 0, progress: '', status: 'active', data: {}
    };
    M.active = m;
    VS.toast('Mission: ' + def.title, 3000);
    VS.wanted.frozen = false;
    switch (def.id) {
      case 'delivery': {
        m.text = 'Steal a car and drive it to the drop-off point (marked on the map).';
        m.data.point = pickFar(P, 320, 520);
        break;
      }
      case 'hit': {
        let target = VS.human.alivePeds()[0];
        if (!target) target = VS.human.spawnPed();
        target.isTarget = true;
        target.state = 'walk';
        m.data.target = target;
        m.data.marker = makeHeadMarker(target);
        m.text = 'Eliminate the target marked in red.';
        break;
      }
      case 'collect': {
        m.data.bags = [];
        for (let i = 0; i < 6; i++) {
          // Bags spawn at least 80 m away so the run takes a while.
          let s = VS.world.randSidewalk();
          for (let k = 0; k < 20 && VS.dist(s.x, s.z, P.x, P.z) < 80; k++) s = VS.world.randSidewalk();
          m.data.bags.push(VS.pickups.spawn(s.x, s.z, 350, 'mission'));
        }
        m.progress = '0 / 6';
        break;
      }
      case 'race': {
        m.data.checkpoints = [];
        let cur = { x: P.x, z: P.z };
        for (let i = 0; i < 6; i++) {
          const next = pickFar(cur, 130, 220);
          m.data.checkpoints.push(next);
          cur = next;
        }
        m.data.idx = 0;
        m.progress = '0 / 6';
        break;
      }
      case 'escape': {
        VS.wanted.addHeat(2.6);
        const extraction = pickFar(P, 280, 360);
        m.data.point = extraction;
        m.text = 'Lose the cops and reach the extraction point. Stay out of cuffs.';
        break;
      }
    }
    emit(m);
  }

  function makeHeadMarker(h) {
    const mk = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.4, 8), new THREE.MeshBasicMaterial({ color: 0xff3b3b }));
    mk.rotation.x = Math.PI;
    h.mesh.add(mk);
    mk.position.y = 2.2;
    return mk;
  }

  function pickFar(from, minD, maxD) {
    for (let i = 0; i < 80; i++) {
      const s = VS.world.randRoadPoint();
      const d = VS.dist(s.x, s.z, from.x, from.z);
      if (d >= minD && d <= maxD) return { x: s.x, z: s.z };
    }
    return { x: from.x + minD, z: from.z };
  }

  function finish(success, reason) {
    const m = M.active;
    if (!m) return;
    m.status = success ? 'done' : 'failed';
    if (success) {
      VS.game.cash += m.reward;
      VS.game.missionsDone++;
      VS.toast('Mission complete: +$' + m.reward.toLocaleString(), 3500);
      VS.audio.cash();
    } else {
      VS.toast('Mission failed' + (reason ? ': ' + reason : '') + '.', 3500);
    }
    emit(m);
    M.clearBeacon();
    cleanupMission(m);
    M.active = null;
    M.cooldown = 4;
    M.index = (M.index + 1) % M.list.length;
  }

  function cleanupMission(m) {
    if (m.data.marker && m.data.marker.parent) m.data.marker.parent.remove(m.data.marker);
    if (m.data.target) m.data.target.isTarget = false;
    VS.pickups.clearTag('mission');
  }

  M.update = function (dt) {
    const P = VS.player;
    if (P.dead) {
      if (M.active) finish(false, 'you died');
      return;
    }
    if (!M.active) {
      M.clearBeacon();
      M.cooldown -= dt;
      if (M.cooldown <= 0) start(M.list[M.index]);
      return;
    }
    const m = M.active;
    m.timeLeft -= dt;
    const d = m.data;
    switch (m.def.id) {
      case 'delivery': {
        if (!P.car) { m.text = 'Steal a car (E near a parked car).'; M.setBeacon(d.point.x, d.point.z, 0xffd23a); }
        else {
          m.text = 'Drive the car to the drop-off point.';
          M.setBeacon(d.point.x, d.point.z, 0xffd23a);
          if (VS.dist(P.car.x, P.car.z, d.point.x, d.point.z) < 14 && P.car.speed < 8) { finish(true); return; }
        }
        break;
      }
      case 'hit': {
        const t = d.target;
        if (t.dead) { finish(true); return; }
        M.setBeacon(t.x, t.z, 0xff3b3b);
        break;
      }
      case 'collect': {
        const left = d.bags.filter(b => !b.taken && VS.pickups.list.indexOf(b) >= 0).length;
        const got = 6 - left;
        m.progress = got + ' / 6';
        if (left === 0) { finish(true); return; }
        const next = d.bags.find(b => VS.pickups.list.indexOf(b) >= 0);
        if (next) M.setBeacon(next.x, next.z, 0x7dff8a);
        break;
      }
      case 'race': {
        const cp = d.checkpoints[d.idx];
        if (!P.car) { m.text = 'Get in a car to race.'; M.setBeacon(cp.x, cp.z, 0xffd23a); break; }
        m.text = 'Drive through the checkpoints in order.';
        M.setBeacon(cp.x, cp.z, 0xffd23a);
        if (VS.dist(P.car.x, P.car.z, cp.x, cp.z) < 14) {
          d.idx++;
          m.progress = d.idx + ' / 6';
          if (d.idx >= 6) { finish(true); return; }
          VS.toast('Checkpoint ' + d.idx + ' / 6', 1200);
        }
        break;
      }
      case 'escape': {
        M.setBeacon(d.point.x, d.point.z, 0xff9a3a);
        if (VS.wanted.stars > 0) m.text = 'Lose the cops and reach the extraction point.';
        else m.text = 'Reach the extraction point.';
        if (VS.dist(P.x, P.z, d.point.x, d.point.z) < 12 && (!P.car || P.car.speed < 10)) {
          finish(VS.wanted.stars <= 1);
          return;
        }
        break;
      }
    }
    if (m.timeLeft <= 0) { finish(false, 'out of time'); return; }
    m.progress = m.progress || '';
    emit(m);
  };

  // Bus events that advance missions.
  VS.bus.on('pedKilled', ({ ped }) => {
    if (M.active && M.active.def.id === 'hit' && ped.isTarget) VS.toast('Target eliminated.', 2000);
  });
  VS.bus.on('busted', () => { if (M.active) finish(false, 'you were arrested'); });
  VS.bus.on('playerDied', () => { if (M.active) finish(false, 'you died'); });
  VS.bus.on('carExploded', ({ car }) => {
    if (M.active && M.active.def.id === 'delivery' && car === VS.player.car) finish(false, 'the car was destroyed');
  });
  VS.bus.on('pickupMission', () => {
    const m = M.active;
    if (!m || m.def.id !== 'collect') return;
    const got = m.data.bags.filter(b => b.taken).length;
    m.progress = got + ' / 6';
  });

  M.finish = finish;
  M.cancel = function () { if (M.active) finish(false, 'cancelled'); };
  return M;
})();
