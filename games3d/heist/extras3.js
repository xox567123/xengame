/* ==========================================================================
   HEIST NIGHT — extras3.js
   Ventilation shafts (wall grates paired across the building that you can
   crawl through unseen), the EMP gadget (cuts lights, cameras and lasers for
   a short time), and the hint sequence that teaches the controls on the
   first heist.
   ========================================================================== */

// Vent grates: pairs of grates on walls facing corridors, far apart.
HEIST.buildVents = function (level, scene) {
  const cands = [];
  for (let y = 1; y < level.h - 1; y++) for (let x = 1; x < level.w - 1; x++) {
    if (level.at(x, y) !== 1) continue;
    if (level.at(x + 1, y) === 0 && level.at(x - 1, y) === 1) cands.push({ x: x, y: y, face: 1, px: 1, py: 0 });
    else if (level.at(x - 1, y) === 0 && level.at(x + 1, y) === 1) cands.push({ x: x, y: y, face: -1, px: -1, py: 0 });
    else if (level.at(x, y + 1) === 0 && level.at(x, y - 1) === 1) cands.push({ x: x, y: y, face: 1, px: 0, py: 1 });
    else if (level.at(x, y - 1) === 0 && level.at(x, y + 1) === 1) cands.push({ x: x, y: y, face: -1, px: 0, py: -1 });
  }
  const vents = [];
  const pick = () => cands.length ? cands.splice(Math.floor(level.rng() * cands.length), 1)[0] : null;
  for (let k = 0; k < 2; k++) {
    const a = pick();
    if (!a) break;
    // Pair with a grate far away on another wall.
    let best = -1, bd = -1;
    for (let i = 0; i < cands.length; i++) {
      const d = Math.abs(cands[i].x - a.x) + Math.abs(cands[i].y - a.y);
      if (d > bd) { bd = d; best = i; }
    }
    if (best < 0) break;
    const b = cands.splice(best, 1)[0];
    for (const v of [a, b]) {
      const p = level.centre(v.x, v.y);
      const grate = new THREE.Mesh(new THREE.BoxGeometry(v.px ? 0.08 : 0.9, 0.7, v.py ? 0.08 : 0.9), new THREE.MeshStandardMaterial({ color: 0x15181f, roughness: 0.5, metalness: 0.6 }));
      grate.position.set(p.x + v.px * 0.98, 0.9, p.z + v.py * 0.98);
      scene.add(grate);
      v.p = { x: p.x + v.px * 1.6, z: p.z + v.py * 1.6 };   // standing spot just outside the grate
      v.grate = grate;
    }
    a.pair = b; b.pair = a;
    vents.push(a, b);
  }
  return vents;
};

// Crawl from one grate to its pair. The player is unseen while in the duct.
HEIST.ventCrawl = function (vent) {
  return { to: vent.pair.p, t: 1.6 };
};

// EMP: a short pulse that cuts the lights, the cameras and the lasers.
HEIST.emp = function (game) {
  game.empT = 9;
  game.lightsOutT = 14;
  for (const c of game.cams) c.disable();
  game.camsOff = true; game.camsOffT = Math.max(game.camsOffT || 0, 9);
  G3.audio.noise(0.5, 2200, 0.8, 0.5, 'highpass');
  for (const r of game.level.rooms) {
    if (r.lampMat) r.lampMat.emissiveIntensity = 0.02;
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) game.level.lightMap[game.level.idx(x, y)] = 0.08;
  }
};

// Hints for the first heist. Each hint shows once, after a short delay.
HEIST.Hints = function () {
  this.list = [
    { t: 4, text: 'WASD to move. Hold Shift to run, C to sneak.' },
    { t: 22, text: 'Guards cones turn yellow, then red when they spot you.' },
    { t: 40, text: 'Hold F behind an unaware guard for a silent takedown.' },
    { t: 62, text: 'Press G to throw a bottle and draw guards to a sound.' },
    { t: 84, text: 'Red beams are lasers. Walk around them or loop the cameras.' },
    { t: 110, text: 'The guard dog follows your scent when you get close. Stay out of range.' },
    { t: 140, text: 'The fuse box in the hall cuts the power for good. Cameras and lasers go dark.' },
    { t: 170, text: 'Smoke (V) hides you inside the cloud. Use it when the guards are close.' },
    { t: 200, text: 'Shift change every 100 seconds gives the guards new routes. Plan around them.' }
  ];
  this.i = 0;
  this.seen = false;
  try { this.seen = !!localStorage.getItem('g3_heist_hints'); } catch (e) {}
};
HEIST.Hints.prototype.update = function (time, show) {
  if (this.seen || this.i >= this.list.length) return;
  const h = this.list[this.i];
  if (time >= h.t) { show(h.text); this.i++; if (this.i >= this.list.length) { this.seen = true; try { localStorage.setItem('g3_heist_hints', '1'); } catch (e) {} } }
};

// Shift change: every 100 seconds the guards are given new routes.
HEIST.newRoute = function (level, avoid, n) {
  const route = [];
  for (let s = 0; s < n; s++) {
    const pick = level.randomIn(null);
    if (avoid && G3.dist2(pick.p.x, pick.p.z, avoid.x, avoid.z) < 6) { s--; continue; }
    route.push(pick.p);
  }
  return route;
};

HEIST.shiftChange = function (guards, level, entrance) {
  for (const g of guards) {
    if (!g.alive) continue;
    g.route = HEIST.newRoute(level, entrance, 3 + (Math.random() < 0.5 ? 1 : 0));
    g.ri = 0;
    if (g.state === HEIST.STATE.PATROL) { g.pauseT = 0; g.path = null; }
  }
};

// Guards who walk into a knocked-out colleague's body start searching the spot.
HEIST.checkBodies = function (guards) {
  for (const body of guards) {
    if (!body.knocked || body.discovered) continue;
    for (const g of guards) {
      if (g === body || !g.alive || g.state !== HEIST.STATE.PATROL) continue;
      if (G3.dist2(g.x, g.z, body.x, body.z) < 6) {
        body.discovered = true;
        g.state = HEIST.STATE.SEARCH;
        g.searchT = 8;
        g.lastSeen = { x: body.x, z: body.z };
        g.suspicion = Math.max(g.suspicion, 0.6);
        g.path = null;
        return 'found';
      }
    }
  }
  return null;
};

// Knocked-out guards come round after a minute.
HEIST.wakeGuards = function (guards, dt) {
  for (const g of guards) {
    if (!g.knocked) continue;
    g.knockT = (g.knockT || 0) + dt;
    if (g.knockT > 60) {
      g.knocked = false; g.alive = true; g.knockT = 0; g.discovered = false;
      g.mesh.rotation.x = 0; g.mesh.position.y = 0;
      g.cone.mesh.visible = true;
      g.state = HEIST.STATE.RETURN;
      g.path = null;
    }
  }
};

// Lockdown: when the alarm sounds, the doors you opened lock again, and the
// vault keypad needs its sequence again. Returns how many doors were relocked.
HEIST.lockdown = function (level) {
  let n = 0;
  for (const d of level.doors) {
    if (!d.open || d.kind === 'open') continue;
    d.open = false;
    level.g[level.idx(d.x, d.y)] = d.kind === 'vault' ? 3 : 2;
    if (d.mesh) d.mesh.visible = true;
    n++;
  }
  return n;
};

// Dispatch radio: the police control room updates the floor after the alarm.
HEIST.dispatch = function (alarmT) {
  if (alarmT < 10) return null;
  if (alarmT < 25) return 'Dispatch: Units en route to the museum.';
  if (alarmT < 45) return 'Dispatch: Lockdown in effect. Hold all exits.';
  return 'Dispatch: Armed response inbound. Get out now!';
};

// Live stealth grade: what you would get if you left right now.
HEIST.liveGrade = function (alarms, takedowns) {
  return HEIST.grade(alarms, takedowns);
};

// Smoke canister: a cloud that hides anyone standing inside it for a few seconds.
HEIST.Smoke = function (scene, x, z) {
  this.x = x; this.z = z; this.t = 0; this.life = 7;
  this.mesh = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(1.4 + Math.random() * 0.8, 10, 8), new THREE.MeshBasicMaterial({ color: 0xb8bec8, transparent: true, opacity: 0.45, depthWrite: false }));
    puff.position.set((Math.random() - 0.5) * 2.6, 1.1 + Math.random() * 0.6, (Math.random() - 0.5) * 2.6);
    this.mesh.add(puff);
  }
  this.mesh.position.set(x, 0, z);
  scene.add(this.mesh);
};

// Returns false once the smoke has cleared.
HEIST.Smoke.prototype.update = function (dt, scene) {
  this.t += dt;
  const k = Math.min(1, this.t / 0.6) * Math.max(0, 1 - Math.max(0, this.t - (this.life - 1.5)) / 1.5);
  for (const p of this.mesh.children) { p.scale.setScalar(1 + this.t * 0.05); p.material.opacity = 0.45 * k; }
  if (this.t >= this.life) { scene.remove(this.mesh); return false; }
  return true;
};

HEIST.Smoke.prototype.covers = function (x, z) {
  return G3.dist2(x, z, this.x, this.z) < 3.4;
};

// Fuse box: cutting the power darkens the building and keeps the cameras and lasers off.
HEIST.buildFuse = function (level, scene) {
  const r = level.rooms.find(q => q.kind === 'hall') || level.rooms[2] || level.rooms[0];
  const p = level.centre(r.x0 + 1, r.y0 + 1);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.8, 0.15), new THREE.MeshStandardMaterial({ color: 0x8a1d1d, emissive: 0x330000, roughness: 0.6 }));
  box.position.set(p.x, 1.4, p.z);
  scene.add(box);
  return { x: p.x, z: p.z, box: box, used: false };
};

HEIST.cutPower = function (game) {
  game.powerOut = true;
  for (const r of game.level.rooms) {
    if (r.lampMat) r.lampMat.emissiveIntensity = 0.02;
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) game.level.lightMap[game.level.idx(x, y)] = 0.08;
  }
  for (const c of game.cams) { c.disable(); c.dead = true; }
  game.fuse.box.material.emissive.setHex(0x000000);
};
