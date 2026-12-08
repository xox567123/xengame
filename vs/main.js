/* ==========================================================================
   VICE STREETS — main.js
   Renderer and scene setup, day/night cycle (sun, moon, sky, fog, street
   lights), the third-person camera with collision and shake, the game
   state machine (title, play, pause, busted, wasted), respawns, score
   reporting to the XEN GAMES arcade, and the main loop.
   ========================================================================== */

VS.env = { hour: 17.5, night01: 0, elev: 0.5 };

VS.camera = (function () {
  const cam = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.1, 900);
  const C = {
    cam: cam,
    forward: { x: 0, z: 1 },
    origin: { x: 0, y: 0, z: 0 },
    dir: { x: 0, y: 0, z: 1 },
    dist: 4.6,
    dragT: 0,
    fov: 66
  };
  const tmpDir = new THREE.Vector3();
  const tmpTarget = new THREE.Vector3();
  C.update = function (dt) {
    const P = VS.player;
    // First person on foot: the eye-level rig in fps.js takes over.
    if (VS.fps && VS.fps.active(P)) {
      VS.fps.cameraUpdate(dt, cam, P);
      C.fov = VS.damp(C.fov, C.fovTarget || 74, 10, dt);
      if (Math.abs(cam.fov - C.fov) > 0.05) { cam.fov = C.fov; cam.updateProjectionMatrix(); }
      cam.getWorldDirection(tmpDir);
      C.dir.x = tmpDir.x; C.dir.y = tmpDir.y; C.dir.z = tmpDir.z;
      C.origin.x = cam.position.x; C.origin.y = cam.position.y; C.origin.z = cam.position.z;
      C.forward.x = tmpDir.x; C.forward.z = tmpDir.z;
      return;
    }
    const car = P.car;
    const dragging = VS.input.dragDX !== 0 || VS.input.dragDY !== 0;
    if (dragging) C.dragT = 0; else C.dragT += dt;
    // Target point: the car's roof area when driving, otherwise the shoulders.
    const tx = car ? car.x : P.x;
    const tz = car ? car.z : P.z;
    const ty = car ? 1.3 : 1.55 + P.y;
    // Driving: the camera settles behind the car unless the player is looking around.
    if (car && C.dragT > 1.2) {
      const want = car.h + Math.PI;
      P.camYaw = VS.wrapAngle(P.camYaw + VS.angleDiff(P.camYaw, want) * (1 - Math.exp(-2.2 * dt)));
    }
    const aiming = P.aiming;
    const wantDist = car ? 9.5 + Math.min(4, Math.abs(car.vx) * 0.08) : aiming ? 2.2 : 4.4;
    C.dist = VS.damp(C.dist, wantDist, 6, dt);
    const yaw = P.camYaw, pitch = P.camPitch;
    const dx = Math.sin(yaw) * Math.cos(pitch), dy = Math.sin(pitch), dz = Math.cos(yaw) * Math.cos(pitch);
    // Over-the-shoulder offset when aiming (camera's right-hand vector).
    const shoulder = aiming ? 0.75 : 0;
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);   // camera right-hand vector
    let cx = tx + dx * C.dist + rx * shoulder;
    let cy = ty + dy * C.dist;
    let cz = tz + dz * C.dist + rz * shoulder;
    // Keep the camera outside buildings: pull in when a wall is between it and the target.
    const vx = cx - tx, vy = cy - ty, vz = cz - tz;
    const L = Math.hypot(vx, vy, vz) || 1;
    const hit = VS.combat.rayWorld(tx, ty, tz, vx / L, vy / L, vz / L, L);
    if (hit.kind && hit.t < L) {
      const k = Math.max(0.12, (hit.t - 0.25) / L);
      cx = tx + vx * k; cy = ty + vy * k; cz = tz + vz * k;
    }
    cy = Math.max(0.6, cy);
    // Head bob while walking on foot.
    if (!car && P.moving) cy += Math.abs(Math.sin(P.human.phase)) * 0.045 * (P.sprint ? 1.6 : 1);
    const k = 1 - Math.exp(-28 * dt);
    cam.position.x += (cx - cam.position.x) * k;
    cam.position.y += (cy - cam.position.y) * k;
    cam.position.z += (cz - cam.position.z) * k;
    // Shake from gunfire and explosions.
    if (P.shake > 0) {
      const s = P.shake * 0.12;
      cam.position.x += (VS.rnd() - 0.5) * s;
      cam.position.y += (VS.rnd() - 0.5) * s;
      cam.position.z += (VS.rnd() - 0.5) * s;
    }
    tmpTarget.set(tx, ty - 0.1, tz);
    cam.lookAt(tmpTarget);
    // Field of view: wider when driving fast, tighter when aiming.
    let fov = 66;
    if (car) fov += Math.min(12, Math.abs(car.vx) * 0.22);
    if (aiming) fov = 48;
    C.fov = VS.damp(C.fov, fov, 6, dt);
    if (Math.abs(cam.fov - C.fov) > 0.05) { cam.fov = C.fov; cam.updateProjectionMatrix(); }
    // Aim data for the combat system and the police logic.
    cam.getWorldDirection(tmpDir);
    C.dir.x = tmpDir.x; C.dir.y = tmpDir.y; C.dir.z = tmpDir.z;
    C.origin.x = cam.position.x; C.origin.y = cam.position.y; C.origin.z = cam.position.z;
    C.forward.x = tmpDir.x; C.forward.z = tmpDir.z;
  };
  return C;
})();

VS.main = (function () {
  const M = { state: 'title', deadT: 0, bustPause: false, scoreSent: false };
  window.addEventListener('message', e => {
    if (e.data && e.data.xenQuit && VS.game && VS.game.cash > 0 && !M.scoreSent) {
      M.scoreSent = true;
      try { parent.postMessage({ xenScore: Math.floor(VS.game.cash) }, '*'); } catch (err) {}
    }
  });
  let renderer, scene, hemi, sun, sunTarget, moonFill;
  const DAY = VS.CFG.DAY_LENGTH;

  /* ---------------- environment: sky, sun, moon ---------------- */
  const C_DAY = new THREE.Color(0x8fc3ec), C_DUSK = new THREE.Color(0xf18d5c), C_NIGHT = new THREE.Color(0x060a13);
  const tmpColor = new THREE.Color();
  const SUN_WARM = new THREE.Color(0xfff1d6), SUN_LOW = new THREE.Color(0xff8a4a);
  function smooth(a, b, x) { const t = VS.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function nightAmount(h) {
    if (h >= 21 || h < 5) return 1;
    if (h >= 19 && h < 21) return (h - 19) / 2;
    if (h >= 5 && h < 7) return 1 - (h - 5) / 2;
    return 0;
  }

  function updateEnvironment(dt) {
    VS.env.hour = (VS.env.hour + dt * 24 / DAY) % 24;
    const h = VS.env.hour;
    const theta = (h - 6) / 12 * Math.PI;
    const elev = Math.sin(theta);
    VS.env.elev = elev;
    VS.env.night01 = nightAmount(h);
    const night = VS.env.night01;
    // Sun direction and colour.
    const dirX = Math.cos(theta) * 0.7, dirY = Math.max(0.06, elev), dirZ = 0.45;
    const L = Math.hypot(dirX, dirY, dirZ);
    const p = VS.player.pos();
    sun.position.set(p.x + dirX / L * 160, dirY / L * 160, p.z + dirZ / L * 160);
    sunTarget.position.set(p.x, 0, p.z);
    sun.target.updateMatrixWorld();
    const low = VS.clamp(1 - Math.max(0, elev) * 2.2, 0, 1);
    sun.color.copy(SUN_WARM).lerp(SUN_LOW, low);
    sun.intensity = Math.max(0, elev) * 1.35 + 0.02;
    hemi.intensity = 0.25 + (1 - night) * 0.6 + Math.max(0, elev) * 0.2;
    hemi.color.setRGB(0.55 + (1 - night) * 0.1, 0.62, 0.8 + night * 0.1);
    moonFill.intensity = night * 0.35;
    // Sky and fog.
    if (elev > 0) tmpColor.copy(C_DUSK).lerp(C_DAY, smooth(0, 0.35, elev));
    else tmpColor.copy(C_NIGHT).lerp(C_DUSK, smooth(-0.3, 0, elev));
    scene.background.copy(tmpColor);
    scene.fog.color.copy(tmpColor);
    scene.fog.density = 0.0016 + night * 0.0016;
    // World emissive lighting (windows, street lamps, traffic signals).
    VS.world.update(dt, night);
    renderer.toneMappingExposure = 0.85 + (1 - night) * 0.25;
  }

  /* ---------------- scene setup ---------------- */
  function setupRenderer() {
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.setSize(innerWidth, innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    document.getElementById('vsApp').appendChild(renderer.domElement);
    addEventListener('resize', () => {
      renderer.setSize(innerWidth, innerHeight);
      VS.camera.cam.aspect = innerWidth / innerHeight;
      VS.camera.cam.updateProjectionMatrix();
    });
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x8fc3ec);
    scene.fog = new THREE.FogExp2(0x8fc3ec, 0.002);
    VS.scene = scene;
    hemi = new THREE.HemisphereLight(0xbfd6ff, 0x3a3428, 0.8);
    scene.add(hemi);
    sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 10; sc.far = 400;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
    sunTarget = new THREE.Object3D();
    scene.add(sunTarget);
    sun.target = sunTarget;
    scene.add(sun);
    moonFill = new THREE.DirectionalLight(0x8fa8ff, 0);
    moonFill.position.set(-1, 1, -0.5);
    scene.add(moonFill);
  }

  /* ---------------- world population ---------------- */
  function populate() {
    VS.world.build(scene);
    VS.fx.init(scene);
    for (let i = 0; i < 46; i++) VS.vehicles.spawnParked();
    for (let i = 0; i < 22; i++) {
      const r = VS.world.randRoadPoint();
      VS.vehicles.spawnTraffic(r.x, r.z, r.h);
    }
    for (let i = 0; i < 70; i++) VS.human.spawnPed();
    for (let i = 0; i < 10; i++) {
      const s = VS.world.randSidewalk();
      VS.pickups.spawn(s.x, s.z, 60, 'cash');
    }
  }

  function freshRun() {
    VS.game.cash = 250;
    VS.game.missionsDone = 0;
    VS.game.kills = 0;
    VS.wanted.clear();
    VS.combat.reset();
    VS.missions.cancel();
    VS.missions.cooldown = 3;
    VS.hud.reset();
    VS.shop.reset();
    const sp = VS.world.spawn;
    if (VS.player.human) VS.player.human.dispose();
    VS.player.car = null;
    VS.player.dead = false;
    VS.player.hp = 100;
    VS.player.spawnHuman(sp.x, sp.z);
    VS.player.h = 0;
    VS.player.camYaw = Math.PI;
    VS.combat.select('pistol');
    VS.bus.emit('grenades', { count: VS.combat.grenadeCount });
    VS.toast('Welcome to Vice Streets. Press E beside a parked car to drive.', 4500);
  }

  /* ---------------- state machine ---------------- */
  function setState(s) {
    M.state = s;
    VS.hud.show('title', s === 'title');
    VS.hud.show('pause', s === 'pause');
    if (s !== 'dead') VS.hud.show('dead', false);
  }
  M.start = function () {
    VS.audio.init();
    if (M.state === 'title') {
      freshRun();
      M.scoreSent = false;
    }
    setState('play');
  };
  M.togglePause = function () {
    if (M.state === 'play') setState('pause');
    else if (M.state === 'pause') setState('play');
  };
  M.respawn = function () {
    const cash = VS.game.cash;
    const loss = Math.floor(cash * 0.1);
    VS.game.cash = cash - loss;
    freshRun();
    VS.game.cash = Math.max(0, cash - loss);
    M.scoreSent = false;
    VS.hud.show('dead', false);
    setState('play');
  };

  function onPlayerDied() {
    if (M.state === 'dead') return;
    VS.wanted.clear();   // officers stop shooting the moment you are down
    const lossCash = Math.floor(VS.game.cash * 0.1);
    M.state = 'dead';
    M.deadT = 0;
    // Post the run's cash to the arcade leaderboard (signed-in players only; the arcade decides).
    if (!M.scoreSent && VS.game.cash > 0) {
      M.scoreSent = true;
      try { parent.postMessage({ xenScore: Math.floor(VS.game.cash) }, '*'); } catch (e) {}
    }
    setTimeout(() => {
      if (M.state !== 'dead') return;
      VS.hud.showDead(lossCash, VS.game.cash);
    }, 1800);
  }

  /* ---------------- frame ---------------- */
  let last = performance.now();
  let lastCar = null;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    VS.map.update(dt);
    if (M.state === 'play' || M.state === 'dead') {
      if (M.state === 'play') update(dt);
      else updateDeadOnly(dt);
    } else if (M.state === 'title' || M.state === 'pause' || M.state === 'shop' || M.state === 'busted' || M.state === 'map') {
      // Keep the city alive behind the menus, but freeze gameplay.
      updateEnvironment(dt * 0.25);
      VS.camera.update(dt);
    }
    if (VS.input.wasPressed('escape')) {
      if (M.state === 'map') VS.map.close();
      else if (M.state === 'shop') VS.shop.closeShop();
      else M.togglePause();
    }
    VS.hud.update(dt, M.state);
    VS.extrasHud.update();
    if (renderer && scene) renderer.render(scene, VS.camera.cam);
    VS.input.endFrame();
  }

  function update(dt) {
    const P = VS.player;
    updateEnvironment(dt);
    // Player first, so the camera and AI see the latest position.
    P.update(dt, VS.input);
    VS.fps.update(dt, P, VS.input);
    VS.guns.update(dt, P, VS.input);
    VS.vehicles.update(dt, P.car);
    VS.human.update(dt, P);
    VS.camera.update(dt);
    VS.combat.update(dt, VS.camera, VS.input);
    VS.wanted.update(dt);
    VS.missions.update(dt);
    VS.pickups.update(dt, P);
    VS.pickups.topUp(P);
    VS.weather.update(dt, VS.camera.cam.position);
    VS.shop.update(dt, P);
    VS.heli.update(dt, P, VS.wanted.stars);
    VS.fx.update(dt);
    // Sound: engine while driving, sirens near police cars when wanted.
    VS.audio.setEngine(!!P.car, P.car ? P.car.rpm01 : 0, P.car ? P.car.throttle : 0);
    let nearest = 1e9;
    for (const c of VS.vehicles.policeCars) nearest = Math.min(nearest, VS.dist(c.x, c.z, P.x, P.z));
    const sirenAmt = VS.wanted.stars > 0 && nearest < 160 ? VS.clamp(1 - nearest / 160, 0, 1) : 0;
    VS.audio.setSiren(sirenAmt, VS.env.hour * 3600 + performance.now() / 1000);
    for (const c of VS.vehicles.policeCars) c.sirenOn = VS.wanted.stars > 0;
    // Death.
    if (P.dead && M.state === 'play') onPlayerDied();
    // Busted screen waits for the player.
    if (VS.wanted.busting && M.state === 'play' && !M.bustPause) { M.bustPause = true; setState('busted'); }
  }

  function updateDeadOnly(dt) {
    updateEnvironment(dt * 0.4);
    VS.camera.update(dt);
    VS.fx.update(dt);
    VS.vehicles.update(dt, null);
    VS.human.update(dt, VS.player);
    M.deadT += dt;
  }

  /* ---------------- boot ---------------- */
  M.boot = function () {
    setupRenderer();
    populate();
    VS.weather.init(scene);
    VS.shop.init(scene);
    VS.heli.init(scene);
    VS.hud.init();
    VS.extrasHud.init();
    VS.fps.init(scene, VS.camera.cam, renderer.domElement);
    VS.guns.init(scene, VS.camera.cam);
    VS.map.init();
    VS.player.spawnHuman(VS.world.spawn.x, VS.world.spawn.z);
    VS.combat.select('pistol');
    VS.camera.update(0.5);
    const btn = (id, fn) => document.getElementById(id).addEventListener('click', e => { e.stopPropagation(); fn(); });
    btn('vsStart', () => M.start());
    btn('vsResume', () => M.togglePause());
    btn('vsRespawn', () => M.respawn());
    btn('vsBustOk', () => { VS.hud.show('bust', false); M.bustPause = false; setState('play'); });
    VS.hud.show('title', true);
    requestAnimationFrame(frame);
  };
  M.setState = setState;
  return M;
})();
