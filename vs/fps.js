/* ==========================================================================
   VICE STREETS — fps.js
   The first-person layer around the guns. On foot the camera sits at eye
   level and the mouse looks around (pointer lock). This file owns:
     - the first-person camera rig (eye height, head bob, crouch, FOV)
     - weapon bloom (spread that grows while firing and decays over time)
     - the dynamic crosshair, hit markers and damage direction indicator
     - crouching (C), and the V key that switches first and third person
   The gun models and animations live in guns.js.
   ========================================================================== */

VS.fps = (function () {
  const F = {
    enabled: true,           // first-person on foot (V toggles third person)
    locked: false,           // pointer locked to the game
    crouching: false,
    eyeH: 1.62,
    ads: 0,                  // 0 hip .. 1 aimed down sights
    bloom: 0,                // accumulated spread from firing
    hurtDirs: [],            // {src, t}
    hitT: 0, hitKill: false,
    bobT: 0,
    moveAmt: 0               // 0..1 how much the player is moving
  };

  // Recoil per weapon, in radians of camera pitch, and bloom added per shot.
  const FEEL = {
    pistol: { recoil: 0.024, bloom: 0.10, bloomMax: 0.35 },
    rifle: { recoil: 0.02, bloom: 0.07, bloomMax: 0.9 },
    shotgun: { recoil: 0.06, bloom: 0.35, bloomMax: 0.6 },
    smg: { recoil: 0.012, bloom: 0.045, bloomMax: 0.7 }
  };

  F.init = function (scene, cam, canvas) {
    F.cam = cam;
    F.canvas = canvas;
    if (cam && cam.parent !== scene) scene.add(cam);
    canvas.addEventListener('mousedown', () => {
      if (F.enabled && !F.locked && !VS.player.car && !VS.player.dead && VS.main.state === 'play') {
        try { canvas.requestPointerLock(); } catch (e) {}
      }
    });
    document.addEventListener('pointerlockchange', () => {
      F.locked = document.pointerLockElement === canvas;
    });
    buildHud();
    VS.bus.on('hitmark', d => { F.hitT = d.kill ? 0.35 : 0.18; F.hitKill = !!d.kill; VS.hud.flashHit(); });
    VS.bus.on('playerHurt', d => { if (d && d.src) F.hurtDirs.push({ src: d.src, t: 1.1 }); });
  };

  // Called by guns.js after each shot: bloom and a small camera kick.
  F.onShot = function (name) {
    const f = FEEL[name] || FEEL.pistol;
    F.bloom = Math.min(f.bloomMax, F.bloom + f.bloom);
    const P = VS.player;
    P.camPitch = Math.min(0.95, P.camPitch + f.recoil * (0.85 + VS.rnd() * 0.3));
    P.camYaw = VS.wrapAngle(P.camYaw + (VS.rnd() - 0.5) * f.recoil * 0.8);
    P.shake = Math.min(1.5, (P.shake || 0) + 0.05);
  };

  // Spread multiplier for the next shot: movement, stance, aiming and air.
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

  // Crosshair, damage markers and the adjustable overlay elements.
  let cross = null, dirEl = null, hitEl = null;
  function buildHud() {
    const st = document.createElement('style');
    st.textContent = '#vsFpsCross{position:fixed;left:50%;top:50%;width:0;height:0;pointer-events:none;z-index:5}#vsFpsCross i{position:absolute;background:#fffe;box-shadow:0 0 2px #000}#vsFpsDir{position:fixed;left:50%;top:50%;width:0;height:0;pointer-events:none;z-index:6}#vsFpsDir div{position:absolute;left:-60px;top:-60px;width:120px;height:120px;border-radius:50%;}#vsFpsDir span{position:absolute;left:46px;top:-4px;width:28px;height:10px;background:#ff3b3b;border-radius:4px;opacity:0;box-shadow:0 0 8px #f00}#vsFpsAds{position:fixed;inset:0;pointer-events:none;background:radial-gradient(circle at center,rgba(0,0,0,0) 42%,rgba(0,0,0,.6) 100%);opacity:0;z-index:4}';
    document.head.appendChild(st);
    cross = document.createElement('div');
    cross.id = 'vsFpsCross';
    cross.innerHTML = '<i></i><i></i><i></i><i></i><i></i>';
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

  // Each frame: input toggles, bloom, camera state and HUD.
  F.update = function (dt, P, input) {
    if (input.wasPressed('v') && VS.main.state === 'play') {
      F.enabled = !F.enabled;
      VS.toast(F.enabled ? 'First person' : 'Third person', 1200);
    }
    if (input.wasPressed('c') && VS.main.state === 'play' && !P.car) F.crouching = !F.crouching;
    if (P.car) F.crouching = false;
    const moving = P.moving && !P.car ? 1 : 0;
    F.moveAmt = VS.damp(F.moveAmt, moving, 8, dt);
    F.ads = VS.damp(F.ads, P.aiming && !P.car && F.enabled ? 1 : 0, 14, dt);
    F.eyeH = VS.damp(F.eyeH, F.crouching ? 1.0 : 1.62, 10, dt);
    F.bloom = Math.max(0, F.bloom - dt * 1.5);
    F.hitT = Math.max(0, F.hitT - dt);
    F.bobT += dt * (P.sprint ? 13 : 9) * F.moveAmt;
    // Human model: invisible in first person on foot, visible in third person.
    if (P.human && !P.car) P.human.mesh.visible = !(F.enabled && !P.dead);
    // The held gun shows in first person on foot.
    const show = F.enabled && !P.car && !P.dead && (VS.main.state === 'play' || VS.main.state === 'shop');
    if (VS.guns) VS.guns.setShown(show);
    if (F.adsEl) F.adsEl.style.opacity = String(F.ads * (show ? 1 : 0));
    updateCrosshair(P);
    updateDirections(dt, P);
  };

  function updateCrosshair(P) {
    if (!cross) return;
    const show = F.enabled && !P.car && !P.dead && VS.main.state === 'play';
    cross.style.display = show || P.car ? 'block' : 'none';
    const gap = (6 + F.bloom * 26 + F.moveAmt * 6 + (F.crouching ? -2 : 0)) * (1 - F.ads * 0.5);
    const bars = cross.children;
    const len = 9, th = 2;
    bars[0].style.cssText = `left:-1px;top:${-gap - len}px;width:${th}px;height:${len}px`;
    bars[1].style.cssText = `left:-1px;top:${gap}px;width:${th}px;height:${len}px`;
    bars[2].style.cssText = `left:${-gap - len}px;top:-1px;width:${len}px;height:${th}px`;
    bars[3].style.cssText = `left:${gap}px;top:-1px;width:${len}px;height:${th}px`;
    bars[4].style.cssText = `left:-1px;top:-1px;width:2px;height:2px;opacity:${F.ads > 0.5 ? 1 : 0}`;
    const c = F.hitT > 0 ? (F.hitKill ? '#ff4d4d' : '#ffffff') : '#fffe';
    for (let i = 0; i < 4; i++) bars[i].style.background = c;
  }

  // Damage direction: a red marker on the ring around the crosshair, toward the attacker.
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
        // Positive is to the left of the view (heading grows counter-clockwise from above).
        const rel = VS.angleDiff(viewH, toSrc);
        dirEl.firstElementChild.style.transform = `rotate(${-rel}rad)`;
        hitEl.style.opacity = String(Math.min(1, h.t * 2));
        shown = true;
      }
    }
    if (!shown) hitEl.style.opacity = '0';
  }

  /* -------------------------------------------------------------------------
     Camera rig: called from main.js instead of the third-person rig when the
     player is on foot in first person.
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
    VS.camera.fovTarget = 74 - F.ads * 22 + (P.sprint ? 3 : 0);
  };

  return F;
})();
