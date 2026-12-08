/* ==========================================================================
   VICE STREETS — fps.js
   First-person combat layer. On foot the camera sits at eye level and the
   player looks with the mouse (pointer lock). This file owns:
     - the first-person camera rig (eye height, head bob, crouch, FOV)
     - first-person weapon models with recoil, sway, aim-down-sights,
       reload, weapon swap and melee animations
     - weapon bloom (spread that grows while firing and decays over time)
     - the dynamic crosshair, hit markers and damage direction indicator
     - melee attacks (Q), crouching (C) and the V key to switch views
   ========================================================================== */

VS.fps = (function () {
  const F = {
    enabled: true,           // first-person on foot (V toggles third person)
    locked: false,           // pointer locked to the game
    crouching: false,
    eyeH: 1.62,
    ads: 0,                  // 0 hip .. 1 aimed down sights
    bloom: 0,                // accumulated spread from firing
    kick: 0,                 // viewmodel recoil kick (decays)
    swapT: 0,                // weapon swap drop animation
    reloadT: 0, reloadTotal: 1,
    meleeT: 0, meleeHit: false,
    bobT: 0,
    hurtDirs: [],            // {ang, t}
    hitT: 0,
    weapon: 'pistol',
    model: null, models: {},
    moveAmt: 0               // 0..1 how much the player is moving (for sway and crosshair)
  };

  // Per-weapon feel: recoil in radians of camera pitch, viewmodel kick, bloom per shot.
  const FEEL = {
    pistol: { recoil: 0.024, kick: 0.9, bloom: 0.10, bloomMax: 0.35 },
    smg: { recoil: 0.012, kick: 0.5, bloom: 0.045, bloomMax: 0.7 },
    shotgun: { recoil: 0.06, kick: 1.6, bloom: 0.35, bloomMax: 0.6 },
    rifle: { recoil: 0.02, kick: 0.7, bloom: 0.07, bloomMax: 0.9 }
  };

  const mats = {
    metal: new THREE.MeshStandardMaterial({ color: 0x1d2025, metalness: 0.7, roughness: 0.35 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.75 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xd9a77e, roughness: 0.8 }),
    sleeve: new THREE.MeshStandardMaterial({ color: 0x2b3140, roughness: 0.9 })
  };

  // Each weapon is a few boxes arranged along -Z (forward).
  function buildModel(name) {
    const g = new THREE.Group();
    const add = (geo, mat, x, y, z, rx) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (rx) m.rotation.x = rx;
      m.castShadow = false;
      g.add(m);
      return m;
    };
    if (name === 'pistol') {
      add(new THREE.BoxGeometry(0.05, 0.07, 0.2), mats.metal, 0, 0, 0);
      add(new THREE.BoxGeometry(0.045, 0.03, 0.18), mats.metal, 0, 0.05, -0.01);
      add(new THREE.BoxGeometry(0.04, 0.12, 0.05), mats.metal, 0, -0.09, 0.06, -0.25);
      add(new THREE.BoxGeometry(0.02, 0.02, 0.06), mats.metal, 0, 0.02, -0.14);
    } else if (name === 'smg') {
      add(new THREE.BoxGeometry(0.065, 0.09, 0.32), mats.metal, 0, 0, 0);
      add(new THREE.BoxGeometry(0.04, 0.16, 0.06), mats.metal, 0, -0.12, -0.02, 0.12);
      add(new THREE.BoxGeometry(0.05, 0.07, 0.16), mats.wood, 0, 0, 0.22);
      add(new THREE.BoxGeometry(0.03, 0.03, 0.14), mats.metal, 0, 0.01, -0.22);
    } else if (name === 'shotgun') {
      add(new THREE.BoxGeometry(0.07, 0.08, 0.5), mats.wood, 0, 0, 0.05);
      add(new THREE.BoxGeometry(0.04, 0.04, 0.7), mats.metal, 0, 0.03, -0.42);
      add(new THREE.BoxGeometry(0.06, 0.1, 0.32), mats.wood, 0, -0.03, 0.4);
      add(new THREE.BoxGeometry(0.05, 0.05, 0.14), mats.metal, 0, -0.06, -0.2);
    } else {
      // Rifle: long body, scope, wooden stock.
      add(new THREE.BoxGeometry(0.06, 0.09, 0.6), mats.metal, 0, 0, 0);
      add(new THREE.BoxGeometry(0.03, 0.03, 0.42), mats.metal, 0, 0.01, -0.5);
      add(new THREE.BoxGeometry(0.07, 0.12, 0.3), mats.wood, 0, -0.01, 0.42);
      add(new THREE.BoxGeometry(0.04, 0.05, 0.14), mats.metal, 0, 0.08, -0.05);
      add(new THREE.BoxGeometry(0.04, 0.12, 0.05), mats.metal, 0, -0.1, -0.06, 0.2);
    }
    // Hands and forearms.
    add(new THREE.BoxGeometry(0.07, 0.07, 0.34), mats.sleeve, 0.06, -0.12, 0.3, 0.1).position.set(0.07, -0.16, 0.36);
    add(new THREE.BoxGeometry(0.08, 0.08, 0.08), mats.skin, 0.02, -0.07, 0.1);
    add(new THREE.BoxGeometry(0.08, 0.08, 0.2), mats.sleeve, -0.1, -0.12, 0.05).rotation.set(0.2, 0.4, 0);
    add(new THREE.BoxGeometry(0.07, 0.07, 0.07), mats.skin, -0.12, -0.06, -0.1);
    g.traverse(o => { o.frustumCulled = false; });
    return g;
  }

  F.init = function (scene, cam, canvas) {
    F.cam = cam;
    F.canvas = canvas;
    if (cam && cam.parent !== scene) scene.add(cam);     // the camera must be in the scene to parent the gun
    for (const k of ['pistol', 'smg', 'shotgun', 'rifle']) {
      const m = buildModel(k);
      m.visible = false;
      cam.add(m);
      F.models[k] = m;
    }
    F.setWeapon('pistol');
    canvas.addEventListener('mousedown', () => {
      if (F.enabled && !F.locked && !VS.player.car && !VS.player.dead && VS.main.state === 'play') {
        try { canvas.requestPointerLock(); } catch (e) {}
      }
    });
    document.addEventListener('pointerlockchange', () => {
      F.locked = document.pointerLockElement === canvas;
    });
    buildHud();
    VS.bus.on('reload', d => { F.reloadT = d.time; F.reloadTotal = d.time; });
    VS.bus.on('hitmark', d => { F.hitT = d.kill ? 0.35 : 0.18; F.hitKill = !!d.kill; VS.hud.flashHit(); });
    VS.bus.on('playerHurt', d => {
      if (d && d.src) F.hurtDirs.push({ src: d.src, t: 1.1 });
    });
  };

  F.setWeapon = function (name) {
    F.weapon = name;
    for (const k in F.models) F.models[k].visible = k === name;
    F.model = F.models[name];
    F.swapT = 0.35;
  };

  // Called by combat when the player fires. Returns the spread multiplier to use for this shot.
  F.onShot = function (name) {
    const f = FEEL[name] || FEEL.pistol;
    F.kick = Math.min(1.5, F.kick + f.kick);
    F.bloom = Math.min(f.bloomMax, F.bloom + f.bloom);
    const P = VS.player;
    // Recoil pushes the aim up with a little random drift sideways.
    P.camPitch = Math.min(0.95, P.camPitch + f.recoil * (0.85 + VS.rnd() * 0.3));
    P.camYaw = VS.wrapAngle(P.camYaw + (VS.rnd() - 0.5) * f.recoil * 0.8);
    P.shake = Math.min(1.5, (P.shake || 0) + f.kick * 0.05);
  };

  // Spread multiplier for the next shot: movement, stance, aiming, air and bloom.
  F.spreadMul = function (P) {
    let m = 1;
    if (P.car) m *= 1.8;
    else {
      if (P.moving) m *= P.sprint ? 2.4 : 1.6;
      if (!P.onGround) m *= 2.5;
      if (F.crouching) m *= 0.7;
      m *= 1 - F.ads * 0.6;
    }
    return m * (1 + F.bloom * 2.2);
  };

  F.canMelee = () => F.meleeT <= 0 && !VS.player.car && !VS.player.dead;

  F.melee = function () {
    if (!F.canMelee()) return;
    F.meleeT = 0.45;
    F.meleeHit = false;
    VS.audio.noise(0.08, 1200, 0.9, 0.25);
  };

  // Applies the knife-like melee strike to the nearest human in front of the player.
  function meleeStrike() {
    const P = VS.player;
    const fx = -Math.sin(P.camYaw), fz = -Math.cos(P.camYaw);
    let best = null, bd = 2.1;
    for (const h of VS.human.allAlive()) {
      const dx = h.x - P.x, dz = h.z - P.z;
      const d = Math.hypot(dx, dz);
      if (d > bd) continue;
      if ((dx * fx + dz * fz) / (d || 1) < 0.5) continue;   // must be roughly in front
      best = h; bd = d;
    }
    if (!best) return;
    const wasDead = best.dead;
    best.damage(60, 'melee');
    F.meleeHit = true;
    VS.fx.blood(best.x, 1.2, best.z);
    VS.bus.emit('hitmark', { kill: best.dead && !wasDead });
    if (best.kind === 'ped') {
      if (best.dead) VS.wanted.report('killPed', best.x, best.z);
      else VS.wanted.report('hitPed', best.x, best.z);
    }
    if (best.kind === 'cop' && best.dead && !wasDead) VS.wanted.report('killCop', best.x, best.z);
  }

  // Crosshair: four bars that spread with bloom and movement.
  let cross = null, dirEl = null, hitEl = null;
  function buildHud() {
    const st = document.createElement('style');
    st.textContent = '#vsFpsCross{position:fixed;left:50%;top:50%;width:0;height:0;pointer-events:none;z-index:5}#vsFpsCross i{position:absolute;background:#fffe;box-shadow:0 0 2px #000}#vsFpsDir{position:fixed;left:50%;top:50%;width:0;height:0;pointer-events:none;z-index:6}#vsFpsDir div{position:absolute;left:-60px;top:-60px;width:120px;height:120px;border-radius:50%;}#vsFpsDir span{position:absolute;left:46px;top:-4px;width:28px;height:10px;background:#ff3b3b;border-radius:4px;opacity:0;box-shadow:0 0 8px #f00}#vsFpsAds{position:fixed;inset:0;pointer-events:none;background:radial-gradient(circle at center,rgba(0,0,0,0) 42%,rgba(0,0,0,.6) 100%);opacity:0;z-index:4}';
    document.head.appendChild(st);
    cross = document.createElement('div');
    cross.id = 'vsFpsCross';
    cross.innerHTML = '<i class="t"></i><i class="b"></i><i class="l"></i><i class="r"></i><i class="d"></i>';
    document.body.appendChild(cross);
    dirEl = document.createElement('div');
    dirEl.id = 'vsFpsDir';
    dirEl.innerHTML = '<div><span></span></div>';
    document.body.appendChild(dirEl);
    const ads = document.createElement('div');
    ads.id = 'vsFpsAds';
    document.body.appendChild(ads);
    F.adsEl = ads;
    hitEl = dirEl.querySelector('span');
  }

  // Each frame: input toggles, animations, viewmodel placement and HUD.
  F.update = function (dt, P, input) {
    if (input.wasPressed('v') && VS.main.state === 'play') {
      F.enabled = !F.enabled;
      VS.toast(F.enabled ? 'First person' : 'Third person', 1200);
    }
    if (input.wasPressed('c') && VS.main.state === 'play' && !P.car) F.crouching = !F.crouching;
    if (input.wasPressed('q') && VS.main.state === 'play') F.melee();
    if (P.car) F.crouching = false;
    const moving = P.moving && !P.car ? 1 : 0;
    F.moveAmt = VS.damp(F.moveAmt, moving, 8, dt);
    F.ads = VS.damp(F.ads, P.aiming && !P.car && F.enabled ? 1 : 0, 14, dt);
    F.eyeH = VS.damp(F.eyeH, F.crouching ? 1.0 : 1.62, 10, dt);
    F.bloom = Math.max(0, F.bloom - dt * (F.weapon === 'shotgun' ? 0.9 : 1.5));
    F.kick = VS.damp(F.kick, 0, 9, dt);
    F.swapT = Math.max(0, F.swapT - dt);
    F.reloadT = Math.max(0, F.reloadT - dt);
    F.hitT = Math.max(0, F.hitT - dt);
    F.bobT += dt * (P.sprint ? 13 : 9) * F.moveAmt;
    if (F.meleeT > 0) {
      F.meleeT -= dt;
      if (!F.meleeHit && F.meleeT < 0.25) meleeStrike();
    }
    // Human model: invisible in first person on foot, visible in third person.
    if (P.human && !P.car) P.human.mesh.visible = !(F.enabled && !P.dead);
    // Viewmodel visibility.
    const show = F.enabled && !P.car && !P.dead && (VS.main.state === 'play' || VS.main.state === 'shop');
    if (F.model) F.model.visible = show;
    if (show && F.model) placeModel(dt, P);
    if (F.adsEl) F.adsEl.style.opacity = String(F.ads * (show ? 1 : 0));
    updateCrosshair(dt, P);
    updateDirections(dt, P);
  };

  function placeModel(dt, P) {
    const m = F.model;
    // Hip and aimed positions blend by ads. Swap drops the gun, reload tilts it down.
    const hip = { x: 0.24, y: -0.27, z: -0.46 }, aim = { x: 0, y: -0.2, z: -0.36 };
    let x = VS.lerp(hip.x, aim.x, F.ads), y = VS.lerp(hip.y, aim.y, F.ads), z = VS.lerp(hip.z, aim.z, F.ads);
    if (F.crouching) y -= 0.08;
    // Walking sway and bob.
    const bob = Math.sin(F.bobT) * 0.012 * F.moveAmt * (1 - F.ads * 0.7);
    const bobY = Math.abs(Math.cos(F.bobT)) * 0.012 * F.moveAmt * (1 - F.ads * 0.7);
    x += bob; y -= bobY;
    // Recoil kick moves the gun back and up.
    z += F.kick * 0.05;
    let rx = F.kick * 0.09;
    let ry = 0, rz = 0;
    // Reload: the gun dips to the side and comes back.
    if (F.reloadT > 0) {
      const p = 1 - F.reloadT / Math.max(0.01, F.reloadTotal);
      const dip = Math.sin(p * Math.PI);
      y -= dip * 0.22; x += dip * 0.06; rz += dip * 0.45; rx += dip * 0.25;
    }
    // Weapon swap: a short drop before the new gun comes up.
    if (F.swapT > 0) {
      const s = F.swapT / 0.35;
      y -= s * 0.3; rx += s * 0.4;
    }
    // Melee: the gun is pulled back to make room for the strike.
    if (F.meleeT > 0) {
      const p = Math.sin((1 - F.meleeT / 0.45) * Math.PI);
      z += p * 0.12; x -= p * 0.14; ry -= p * 0.8;
    }
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    // Keep the sway smooth when the player looks around fast.
    m.position.y += Math.sin(VS.env.hour * 0.7 + F.bobT * 0.1) * 0.0008;
  }

  function updateCrosshair(dt, P) {
    if (!cross) return;
    const show = F.enabled && !P.car && !P.dead && VS.main.state === 'play';
    cross.style.display = show || P.car ? 'block' : 'none';
    const gap = (6 + F.bloom * 26 + F.moveAmt * 6 + (F.crouching ? -2 : 0)) * (1 - F.ads * 0.5);
    const bars = cross.children;
    const len = 9, th = 2;
    // top, bottom, left, right, centre dot.
    bars[0].style.cssText = `left:-1px;top:${-gap - len}px;width:${th}px;height:${len}px`;
    bars[1].style.cssText = `left:-1px;top:${gap}px;width:${th}px;height:${len}px`;
    bars[2].style.cssText = `left:${-gap - len}px;top:-1px;width:${len}px;height:${th}px`;
    bars[3].style.cssText = `left:${gap}px;top:-1px;width:${len}px;height:${th}px`;
    bars[4].style.cssText = `left:-1px;top:-1px;width:2px;height:2px;opacity:${F.ads > 0.5 ? 1 : 0}`;
    const c = F.hitT > 0 ? (F.hitKill ? '#ff4d4d' : '#ffffff') : '#fffe';
    for (let i = 0; i < 4; i++) bars[i].style.background = c;
  }

  // Damage direction: a red marker on the edge of the screen toward the attacker.
  function updateDirections(dt, P) {
    if (!dirEl) return;
    let shown = false;
    for (let i = F.hurtDirs.length - 1; i >= 0; i--) {
      const h = F.hurtDirs[i];
      h.t -= dt;
      if (h.t <= 0) { F.hurtDirs.splice(i, 1); continue; }
      if (!shown) {
        const toSrc = Math.atan2(h.src.x - P.x, h.src.z - P.z);
        const viewH = Math.atan2(-Math.sin(P.camYaw), -Math.cos(P.camYaw));
        // Angle on screen: 0 is straight ahead, positive is to the right.
        const rel = VS.angleDiff(viewH, toSrc);
        // Rotate the ring (its centre is the screen centre), so the marker lands on the attacker's side.
        dirEl.firstElementChild.style.transform = `rotate(${rel}rad)`;
        hitEl.style.opacity = String(Math.min(1, h.t * 2));
        shown = true;
      }
    }
    if (!shown) hitEl.style.opacity = '0';
  }

  /* -------------------------------------------------------------------------
     Camera rig: called from main.js instead of the third-person rig when
     the player is on foot in first person.
     ------------------------------------------------------------------------- */
  F.active = function (P) { return F.enabled && !P.car && !P.dead; };

  F.cameraUpdate = function (dt, cam, P) {
    const yaw = P.camYaw, pitch = P.camPitch;
    const bob = P.moving ? Math.abs(Math.sin(F.bobT * 0.5)) * 0.035 * F.moveAmt * (1 - F.ads * 0.6) : 0;
    const px = P.x, py = P.y + F.eyeH + bob, pz = P.z;
    cam.position.set(px, py, pz);
    // View direction: away from the camera offset used in third person.
    const fx = -Math.sin(yaw) * Math.cos(pitch), fy = -Math.sin(pitch), fz = -Math.cos(yaw) * Math.cos(pitch);
    cam.lookAt(px + fx, py + fy, pz + fz);
    // Field of view: wider than third person, tighter when aimed, a little wider when sprinting.
    VS.camera.fovTarget = 74 - F.ads * 22 + (P.sprint ? 3 : 0);
  };

  // Lets the mouse steer the camera while the pointer is locked (no button needed).
  F.lookDelta = function () { return F.locked; };

  return F;
})();
