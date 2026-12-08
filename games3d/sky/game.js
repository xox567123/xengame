/* ==========================================================================
   SKY PATROL — game.js
   Controller: title with mode choice, the waves mode (enemy jets arrive in
   growing waves and try to shoot you down) and the ring run (fly through
   ten rings as fast as you can), the player's flight controls, the chase
   camera, the HUD (airspeed, altitude, heading, horizon, lock-on, damage),
   results, and score reporting to the arcade.
   ========================================================================== */

SKY.Game = (function () {
  const G = {
    app: null, scene: null, terrain: null, combat: null,
    player: null, enemies: [], rings: [], mode: 'waves', phase: 'title',
    wave: 0, kills: 0, score: 0, waveT: 0, waveGap: 0, clock: 0,
    lock: null, lockT: 0, missiles: 6, guns: 0, camPos: null, camLook: null,
    shake: 0, msgT: 0, ringIdx: 0, ringTime: 0, bestRing: 0, els: {}, hitFlash: 0,
    deadT: 0, stats: { shots: 0, hits: 0 }
  };
  const input = { pitch: 0, roll: 0, yaw: 0, throttleTarget: 0.7, afterburner: false };

  /* ---------------- UI ---------------- */
  function buildUI() {
    G3.ui.base();
    G3.ui.css(`
      #sLeft{left:16px;bottom:16px;font-size:16px;line-height:1.6;text-shadow:0 2px 6px #000;width:230px}
      #sLeft b{font:900 34px Impact,Arial,sans-serif;color:#7dff8a}
      #sRight{right:16px;top:14px;text-align:right;font-size:17px;line-height:1.6;text-shadow:0 2px 6px #000}
      #sRight b{font:900 30px Impact,Arial,sans-serif;color:#ffd23a}
      #sTape{left:50%;top:12px;transform:translateX(-50%);font:900 26px Impact,Arial,sans-serif;letter-spacing:2px;text-shadow:0 2px 6px #000}
      #sReticle{left:50%;top:50%;width:30px;height:30px;margin:-15px 0 0 -15px;border:2px solid #fffc;border-radius:50%}
      #sLock{left:50%;top:50%;width:70px;height:70px;margin:-35px 0 0 -35px;border:3px solid #ff3b3b;display:none;box-sizing:border-box}
      #sMsg{left:50%;top:24%;transform:translateX(-50%);font:900 32px Impact,Arial,sans-serif;color:#7dff8a;display:none;white-space:nowrap;text-shadow:0 2px 8px #000}
      #sHp{left:16px;top:14px;width:230px}
      #sHorizon{left:50%;top:50%;width:260px;height:2px;margin:0 0 0 -130px;background:#fff6;display:none}
      #sHit{position:fixed;inset:0;pointer-events:none;background:radial-gradient(circle at center,rgba(0,0,0,0) 50%,rgba(255,40,40,.65) 100%);opacity:0;transition:opacity .25s;z-index:4}
    `);
    G.els.title = G3.ui.screen('sTitle', `
      <h1>SKY PATROL</h1>
      <p>Fly a fast jet over an archipelago at war. Gun down the enemy jets, lock and fire homing missiles, and keep away from the mountains and the sea.</p>
      <div class="keys"><div><b>W / S</b></div><div>Nose down / nose up</div><div><b>A / D</b></div><div>Bank left / right</div>
        <div><b>Q / E</b></div><div>Rudder</div><div><b>T / G</b></div><div>Throttle up / down</div>
        <div><b>Shift</b></div><div>Afterburner</div><div><b>Space</b></div><div>Guns</div>
        <div><b>M (hold)</b></div><div>Lock a missile, release to fire</div><div><b>Esc</b></div><div>Pause</div></div>
      <div id="sModes" style="margin:6px"></div>
      <button class="g3-btn" id="sStart">TAKE OFF</button>`);
    G.els.title.style.overflowY = 'auto';
    G.els.title.style.justifyContent = 'flex-start';
    G.els.title.style.paddingTop = '14px';
    G.els.pause = G3.ui.screen('sPause', `<h1 style="font-size:54px">PAUSED</h1><p id="sBoard"></p><button class="g3-btn" id="sResume">RESUME</button><button class="g3-btn" id="sSnd">SOUND: ON</button><button class="g3-btn" id="sQuit">MENU</button>`);
    document.getElementById('sSnd').onclick = e => { e.stopPropagation(); SKYW.toggleSound(e.target); };
    G.els.results = G3.ui.screen('sResults', `<h2 id="sResTitle"></h2><p id="sResText"></p><div class="stat" id="sResScore"></div><button class="g3-btn" id="sAgain">FLY AGAIN</button><button class="g3-btn" id="sMenu">MENU</button>`);
    G.els.left = G3.ui.hud('sLeft', null, '<div>AIRSPEED <b id="sSpd">0</b> kt</div><div>ALTITUDE <b id="sAlt">0</b> m</div><div>THROTTLE <span id="sThr">70</span>%</div><div>G <span id="sG">1.0</span></div><div>AFTERBURNER <span id="sAb">100</span>%</div>');
    G.els.right = G3.ui.hud('sRight', null, '<div>WAVE <b id="sWave">0</b></div><div>KILLS <span id="sKills">0</span></div><div>SCORE <b id="sScore">0</b></div><div>MISSILES <span id="sMis">6</span></div><div id="sRingInfo"></div>');
    G.els.tape = G3.ui.hud('sTape', null, '<span id="sHead">000</span>');
    G.els.hp = G3.ui.hud('sHp', null, '<div style="font-size:13px;color:#cfd8e6">HULL</div><div class="g3-bar"><div id="sHpFill" style="width:100%;background:linear-gradient(90deg,#c22,#f66)"></div></div><div id="sFlares" style="font-size:14px;margin-top:6px;color:#ffd7a1"></div>');
    G.els.ret = G3.ui.hud('sReticle', null, '');
    G.els.ret.id = 'sReticle';
    G.els.lock = G3.ui.hud('sLock', null, '');
    G.els.lock.id = 'sLock';
    G.els.horizon = G3.ui.hud('sHorizon', null, '');
    G.els.horizon.id = 'sHorizon';
    G.els.msg = G3.ui.hud('sMsg', null, '');
    G.els.msg.id = 'sMsg';
    const hit = document.createElement('div'); hit.id = 'sHit'; document.body.appendChild(hit); G.els.hit = hit;
    // Mode choice on the title screen.
    const ml = document.getElementById('sModes');
    [['waves', 'WAVES: shoot down the enemy jets'], ['rings', 'RING RUN: fly through 10 rings fast']].forEach(([k, label]) => {
      const b = document.createElement('button');
      b.className = 'g3-btn'; b.style.fontSize = '15px'; b.style.padding = '9px 16px'; b.textContent = label;
      b.onclick = e => { e.stopPropagation(); G.mode = k; mark(ml, b); };
      ml.appendChild(b);
      if (k === 'waves') mark(ml, b);
    });
    document.getElementById('sStart').onclick = e => { e.stopPropagation(); G.takeOff(); };
    const tb = document.createElement('p');
    tb.id = 'sTitleBest';
    tb.style.cssText = 'font-size:14px;color:#cfe7ff';
    ml.parentNode.insertBefore(tb, ml.nextSibling);
    G.refreshTitleBest = () => {
      let rb = 0;
      try { rb = +localStorage.getItem('g3_sky_ring_best') || 0; } catch (e) {}
      tb.textContent = 'Best waves score ' + Math.round(SKYY.bestScore('waves')).toLocaleString() + '  ·  best ring run ' + (rb ? rb.toFixed(1) + ' s' : 'not yet');
    };
    G.refreshTitleBest();
    document.getElementById('sResume').onclick = e => { e.stopPropagation(); G.resume(); };
    document.getElementById('sQuit').onclick = e => { e.stopPropagation(); G.toMenu(); };
    document.getElementById('sAgain').onclick = e => { e.stopPropagation(); G.takeOff(); };
    document.getElementById('sMenu').onclick = e => { e.stopPropagation(); G.toMenu(); };
  }
  function mark(group, btn) { for (const c of group.children) c.style.background = '#39e6c3'; btn.style.background = '#ffd23a'; }
  const show = (el, on) => { if (el) el.style.display = on ? 'block' : 'none'; };
  function msg(text, t) { G.els.msg.textContent = text; show(G.els.msg, true); G.msgT = t || 2.2; }

  /* ---------------- world ---------------- */
  function clearScene() {
    const s = G.app.scene;
    for (let i = s.children.length - 1; i >= 0; i--) s.remove(s.children[i]);
  }
  function buildWorld(seed) {
    clearScene();
    const s = G.app.scene;
    s.background = new THREE.Color(0x9fd3f2);
    s.fog = new THREE.Fog(0x9fd3f2, 900, 3200);
    s.add(new THREE.HemisphereLight(0xdbeeff, 0x3a4a3a, 0.9));
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.1);
    sun.position.set(400, 600, 300);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = sc.bottom = -700; sc.right = sc.top = 700; sc.far = 1600;
    s.add(sun); s.add(sun.target);
    G.sun = sun;
    G.terrain = new SKY.Terrain(seed);
    G.terrain.build(s);
    G.combat = new SKYP.Combat(s, G.terrain);
    G.combat.onHit = onHit;
    G.combat.onBlast = onBlast;
    G.flares = new SKYX.Flares(s);
    G.combat.flares = G.flares;
    G.radars = new SKYY.Radar(s, G.terrain, G.terrain.cities.slice(6, 10));
    G.turrets = G.turrets || null;
    G.combat.groundTargets = G.radars.list.concat(G.turrets ? G.turrets.list : []);
    G.crates = new SKYY.Crates(s, G.terrain);
    if (!G.indicator) G.indicator = new SKYY.Indicator();
    G.wingmen = new SKYX.Wingmen(s, G.terrain);
    G.bombs = new SKYX.Bombs(s, G.terrain);
    G.clouds = new SKYX.Clouds(s, seed + 3);
    G.turrets = new SKYX.Turrets(s, G.terrain, G.terrain.cities.slice(0, 6));
    G.combat.groundTargets = G.radars.list.concat(G.turrets.list);
    if (G.radar) G.radar.wrap.remove();
    G.radar = new SKYX.Radar(G.terrain);
    if (!G.sound) G.sound = new SKYX.Sound();
  }

  // Scoring hooks from the combat system.
  function onHit(owner, target, missile) {
    if (target === G.player) G.lastHitFrom = owner.pos.clone();
    if (target.team === 'ground') {
      if (owner === G.player && target.dead) {
        const pts = target.kind === 'flak' ? 120 : 300;
        G.score += pts;
        if (target.kind !== 'flak') G.run.radarKills++;
        msg((target.kind === 'flak' ? 'FLAK SITE DOWN' : 'RADAR TOWER DOWN') + '  +' + pts, 2);
        G3.audio.noise(0.6, 500, 0.6, 0.5, 'lowpass');
      }
      return;
    }
    if (owner === G.player) {
      G.stats.hits++;
      G.els.hitFlash = 0.12;
      G3.ui.show(G.els.hit, false);
      G.hitFlash = 0.12;
      if (target.dead && target.team !== 'player') { kill(target, missile); }
    } else if (target === G.player && target.dead) {
      G.deadT = 0;
    }
    if (target !== G.player && target.team === 'enemy' && !target.dead) target.evadeT = 2.5;
  }
  function onBlast(pos, radius, damage, cause) {
    // Explosions hurt the player when close.
    if (!G.player || G.player.dead) return;
    const d = pos.distanceTo(G.player.pos);
    if (d < radius * 1.2 && damage > 0) G.player.damage(damage * 0.5);
    G.shake = Math.max(G.shake, 0.6 * (1 - d / 400));
  }
  function kill(target, missile) {
    G.kills++;
    G.run.kills++;
    const mult = G.combo ? G.combo.kill() : 1;
    G.score += (mult - 1) * 100;
    if (G.run.kills % 4 === 0) msg(SKYV.say('kill') + '  x' + mult, 1.8);
    if (G.feed) G.feed.add((missile ? 'Missile kill' : 'Gun kill') + ' · ' + (target.kind || 'jet') + ' · x' + mult);
    if (missile) G.run.missileKills++;
    if (target.bomberObj) G.run.bomberKills++;
    G.score += (missile ? 150 : 100) + G.wave * 25;
    msg(missile ? 'MISSILE KILL' : 'SPLASH', 1.5);
    G3.audio.tone(540, 0.2, 0.2, 'square', 220);
  }

  /* ---------------- spawning ---------------- */
  function spawnEnemy(dist, alt, kindName, angle) {
    const a = angle !== undefined ? angle : Math.random() * G3.TAU;
    const x = G.player.pos.x + Math.cos(a) * dist, z = G.player.pos.z + Math.sin(a) * dist;
    const y = Math.max(G.terrain.heightAt(x, z) + alt, 150);
    const toPlayer = G.player.pos.clone().sub(new THREE.Vector3(x, y, z)).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(SKYP.FWD, toPlayer);
    const kind = SKYY.kinds[kindName || 'jet'];
    const p = new SKYP.Plane({ team: 'enemy', pos: new THREE.Vector3(x, y, z), vel: toPlayer.multiplyScalar(kind.speed), q: q, throttle: 0.85, hp: (60 + G.wave * 8) * kind.hp, color: kind.color, scene: G.app.scene, scale: kind.scale });
    p.kind = kindName || 'jet';
    p.ai = { gunT: 0, missileT: kind.missileT[0] + Math.random() * (kind.missileT[1] - kind.missileT[0]), evadeT: 0 };
    G.enemies.push(p);
    return p;
  }
  // A bomber heads for a random city and drops bombs on it.
  function spawnBomber() {
    const a = Math.random() * G3.TAU;
    const start = new THREE.Vector3(G.player.pos.x + Math.cos(a) * 1800, 260, G.player.pos.z + Math.sin(a) * 1800);
    const city = G.terrain.cities[Math.floor(Math.random() * G.terrain.cities.length)];
    const target = new THREE.Vector3(city.x, G.terrain.heightAt(city.x, city.z), city.z);
    const bo = new SKYX.Bomber(G.app.scene, G.terrain, target, start);
    bo.plane.bomberObj = bo;
    G.enemies.push(bo.plane);
    msg('BOMBER inbound toward the city!', 2.6);
  }
  function startWave() {
    G.wave++;
    G.run.wave = G.wave;
    if (G.wave === 2 && G.player && !G.player.dead) {
      G.wingmen.add(G.player, 0);
      G.wingmen.add(G.player, 1);
    }
    if (G.wave >= 3 && G.wave % 2 === 1) spawnBomber();
    const n = Math.min(8, 1 + G.wave);
    const base = Math.random() * G3.TAU;
    const formKind = G.wave % 3 === 0 ? 'pincer' : 'line';
    SKYW.formation(formKind, n, (d, alt, side) => spawnEnemy(d, alt, SKYY.pickKind(G.wave), formKind === 'pincer' ? base + side * 0.9 : base));
    msg(SKYV.say('wave'), 2.4);
    G.crates.spawn(G.player.pos, 1);
    msg('WAVE ' + G.wave + '  ·  ' + n + ' hostile jets', 2.6);
    G.waveGap = 0;
  }

  // Ring run: ten rings in a loop around the start, spaced a little apart.
  function buildRings() {
    for (const r of G.rings) G.app.scene.remove(r.mesh);
    G.rings = [];
    const base = G.player.pos.clone();
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * G3.TAU;
      const d = 900 + Math.sin(k * 1.7) * 200;
      const x = base.x + Math.sin(a) * d, z = base.z + Math.cos(a) * d;
      const y = Math.max(G.terrain.heightAt(x, z) + 90, 130) + (k % 3) * 25;
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(26, 2.2, 8, 32), new THREE.MeshBasicMaterial({ color: k === 0 ? 0x7dff8a : 0xffd23a }));
      mesh.position.set(x, y, z);
      // The ring faces along the direction of travel around the loop.
      mesh.lookAt(x + Math.cos(a), y, z - Math.sin(a));
      G.app.scene.add(mesh);
      G.rings.push({ pos: new THREE.Vector3(x, y, z), normal: new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), mesh: mesh, done: false });
    }
  }
  function updateRings(dt) {
    if (G.mode !== 'rings' || G.phase !== 'play') return;
    const r = G.rings[G.ringIdx];
    if (!r) return;
    if (G.ringIdx === 0 && G.ringTime === 0) G.ringTime = 0.0001;
    G.ringTime += dt;
    r.mesh.rotation.z += dt * 0.5;
    const d = G.player.pos.distanceTo(r.pos);
    if (d < 26) {
      r.mesh.material.color.setHex(0x39e6c3);
      r.mesh.visible = false;
      G.ringIdx++;
      G.score += 250;
      msg('Ring ' + G.ringIdx + ' / 10  ·  ' + G.ringTime.toFixed(1) + ' s', 1.4);
      G.ringSplits = (G.ringSplits || []).concat([G.ringTime]);
      G3.audio.tone(880, 0.12, 0.2, 'sine');
      if (G.rings[G.ringIdx]) G.rings[G.ringIdx].mesh.material.color.setHex(0x7dff8a);
      if (G.ringIdx >= G.rings.length) finish(true);
    }
  }

  /* ---------------- flow ---------------- */
  G.takeOff = function () {
    G3.audio.init();
    if (!G.terrain || G.seedUsed !== (G.mode === 'rings' ? 9001 : 9002)) {
      G.seedUsed = G.mode === 'rings' ? 9001 : 9002;
      buildWorld(G.seedUsed);
    }
    const s = G.app.scene;
    for (const e of G.enemies) e.dispose();
    G.enemies = [];
    G.combat.clear();
    // Start south-west of the islands, facing the middle of the sea.
    const start = new THREE.Vector3(-1100, 0, 900);
    start.y = Math.max(G.terrain.heightAt(start.x, start.z) + 220, 200);
    const toC = new THREE.Vector3(0, start.y, 0).sub(start).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(SKYP.FWD, toC);
    if (G.player) G.player.dispose();
    G.player = new SKYP.Plane({ team: 'player', pos: start, vel: toC.clone().multiplyScalar(160), q: q, throttle: 0.75, hp: 100, color: 0x3c7fd1, scene: s, scale: 1 });
    G.wave = 0; G.kills = 0; G.score = 0; G.waveT = 0; G.waveGap = 0; G.clock = 0;
    G.missiles = 6; G.lock = null; G.lockT = 0; G.ringIdx = 0; G.ringTime = 0;
    G.cleared = false;
    G.waveLog = []; G.ringSplits = [];
    G.combo = new SKYV.Combo();
    G.run = { kills: 0, missileKills: 0, bomberKills: 0, radarKills: 0, wave: 0, missiles: 0, flaresUsed: 0 };
    G.flareCharges = 4;
    G.flares.items.forEach(f => G.app.scene.remove(f.mesh)); G.flares.items = [];
    G.bombs.items.forEach(b => G.app.scene.remove(b.mesh)); G.bombs.items = [];
    G.wingmen.list.forEach(w => w.dispose()); G.wingmen.list = [];
    for (const r of G.radars.list) G.app.scene.remove(r.mesh);
    G.radars = new SKYY.Radar(G.app.scene, G.terrain, G.terrain.cities.slice(6, 10));
    for (const t of G.turrets.list) { t.dead = false; t.hp = 120; t.mesh.rotation.x = 0; }
    G.combat.groundTargets = G.radars.list.concat(G.turrets.list);
    G.crates.clear(); G.crates.spawn(G.player.pos, 3);
    G.hintIdx = 0;
    G.stats = { shots: 0, hits: 0 };
    G.camPos = null; G.phase = 'play'; G3.app.state = 'play';
    for (const el of [G.els.title, G.els.pause, G.els.results]) G3.ui.show(el, false);
    for (const el of [G.els.left, G.els.right, G.els.tape, G.els.hp, G.els.ret, G.els.horizon]) show(el, true);
    if (G.mode === 'rings') { buildRings(); msg('RING RUN: fly through the rings!', 2.6); }
    else { msg('Enemy jets inbound. Take them down.', 2.4); G.waveGap = 4; }
    G.app.camera.position.copy(start);
  };
  G.resume = function () { G.phase = 'play'; G3.app.state = 'play'; G3.ui.show(G.els.pause, false); };
  G.toMenu = function () {
    G.phase = 'title'; G3.app.state = 'title';
    if (G.refreshTitleBest) G.refreshTitleBest();
    for (const el of [G.els.pause, G.els.results]) G3.ui.show(el, false);
    G3.ui.show(G.els.title, true);
    for (const el of [G.els.left, G.els.right, G.els.tape, G.els.hp, G.els.ret, G.els.horizon, G.els.lock, G.els.msg]) show(el, false);
    G.app.updateWhenPaused = false;
  };
  function finish(won) {
    if (G.phase === 'results') return;
    G.phase = 'results';
    const survive = Math.floor(G.clock);
    if (G.mode === 'rings') {
      const t = G.ringTime;
      G.score = Math.max(0, Math.round(5000 - t * 30));
      G.resTitle = won ? 'COURSE COMPLETE' : 'DOWN';
      if (won) msg(SKYV.say('win'), 3);
      G.resText = 'Ring time ' + t.toFixed(1) + ' s';
      try { const b = +localStorage.getItem('g3_sky_ring_best') || 0; if (!b || t < b) localStorage.setItem('g3_sky_ring_best', t.toFixed(2)); } catch (e) {}
    } else {
      G.score += survive * 2;
      G.resTitle = 'SHOT DOWN';
      G.resText = 'Waves ' + G.wave + '  ·  kills ' + G.kills + '  ·  radar towers ' + G.run.radarKills + '  ·  survived ' + survive + ' s  ·  accuracy ' + (G.stats.shots ? Math.round(G.stats.hits / G.stats.shots * 100) : 0) + '%';
    }
    SKYY.saveBest(G.mode, G.score);
    const best = SKYY.bestScore(G.mode);
    G.resText += '  ·  best ' + Math.round(best).toLocaleString();
    const log = (G.waveLog || []).map(w => 'W' + w.wave + ' @' + w.t + 's').join('  ');
    if (log) G.resText += '  ·  cleared ' + log;
    if (G.ringSplits && G.ringSplits.length) G.resText += '  ·  splits ' + G.ringSplits.map(t => t.toFixed(1)).join(' / ');
    G.rank = SKYX.rankFor(G.kills);
    G.medals = SKYX.medalsFor(Object.assign({}, G.run, { wave: G.wave }));
    G.resText += '  ·  ' + SKYF.damageReport(G.run) + '  ·  rank ' + G.rank + (G.medals.length ? '  ·  medals: ' + G.medals.join(', ') : '');
    G.resultsT = 1.6;
    G.resultsShown = false;
  }
  function showResults() {
    G.resultsShown = true;
    G3.app.state = 'results';
    document.getElementById('sResTitle').textContent = G.resTitle;
    document.getElementById('sResText').textContent = G.resText;
    document.getElementById('sResScore').textContent = 'Score ' + Math.round(G.score).toLocaleString();
    G3.ui.show(G.els.results, true);
    show(G.els.left, false); show(G.els.right, false); show(G.els.ret, false); show(G.els.lock, false);
    G3.score(Math.round(G.score));
  }

  /* ---------------- update ---------------- */
  function readInput(dt, I) {
    const pitchDown = I.isDown('w') || I.isDown('arrowdown');
    const pitchUp = I.isDown('s') || I.isDown('arrowup');
    input.pitch = (pitchUp ? 1 : 0) - (pitchDown ? 1 : 0);
    input.roll = (I.isDown('d') || I.isDown('arrowright') ? 1 : 0) - (I.isDown('a') || I.isDown('arrowleft') ? 1 : 0);
    input.yaw = (I.isDown('e') ? 1 : 0) - (I.isDown('q') ? 1 : 0);
    if (I.isDown('t')) input.throttleTarget = Math.min(1, input.throttleTarget + dt * 0.5);
    if (I.isDown('g')) input.throttleTarget = Math.max(0.1, input.throttleTarget - dt * 0.5);
    input.afterburner = I.isDown('shift');
  }

  G.update = function (dt) {
    if (!G.player) return;
    const I = G3.input;
    if (I.wasPressed('escape') && G.phase === 'play') { G.phase = 'pause'; G3.app.state = 'paused'; document.getElementById('sBoard').textContent = SKYF.scoreboard(G); G3.ui.show(G.els.pause, true); return; }
    if (G.phase === 'results') { G.resultsT -= dt; if (G.resultsT <= 0 && !G.resultsShown) showResults(); return; }
    G.clock += dt;
    readInput(dt, I);
    const P = G.player;
    if (!P.dead) { const cf = SKYU.ceilingFactor(P); const saved = input.throttleTarget; input.afterburner = input.afterburner && cf > 0.9; P.thrustK = cf; P.step(dt, input, G.terrain); }
    if (P.crashed && !P.dead) { P.damage(999); G.combat.explode(P.pos.clone(), 30, 0, null); msg('CRASHED!', 3); }
    if (P.dead && G.phase === 'play') { G.combat.explode(P.pos.clone(), 40, 0, null); finish(false); }
    // Shooting.
    // Guns heat up when fired continuously and lock out until they cool.
    G.heat = G.heat || 0;
    G.gunsLocked = G.gunsLocked || false;
    if (G.gunsLocked && G.heat < 0.3) { G.gunsLocked = false; msg('Guns cooled.', 1.2); }
    G.heat = Math.max(0, G.heat - dt * (G.gunsLocked ? 0.35 : 0.2));
    if (I.isDown(' ') && !P.dead && !G.gunsLocked) {
      if (!G.gunCd || G.gunCd <= 0) {
        G.combat.fireGun(P); G.sound.gun(); G.stats.shots++; G.gunCd = 0.12; G.guns++;
        G.heat += 0.04;
        if (G.heat >= 1) { G.gunsLocked = true; msg('GUNS OVERHEATED', 1.5); }
      }
    }
    G.gunCd = (G.gunCd || 0) - dt;
    G.missileCd = Math.max(0, (G.missileCd || 0) - dt);
    // Missile lock: hold M near a target in the nose cone; release to fire.
    updateLock(dt, I);
    // Enemies.
    for (const e of G.enemies) {
      if (e.dead) continue;
      if (e.bomberObj) { e.bomberObj.update(dt, G.combat, G.bombs); continue; }
      const c = SKYA.control(e, P, dt);
      if (c.fire) G.combat.fireGun(e);
      if (c.missile && !P.dead) G.combat.fireMissile(e, P);
      e.step(dt, c, G.terrain);
      if (e.crashed && !e.dead) { e.damage(999); G.combat.explode(e.pos.clone(), 30, 0, null); }
    }
    for (const e of G.enemies) if (e.dead && !e.wasKilled) { e.wasKilled = true; e.explodedAt = G.clock; }
    // Remove destroyed enemies after a moment (their wreck falls).
    G.enemies = G.enemies.filter(e => {
      if (e.dead && G.clock - (e.explodedAt || G.clock) > 2.5) { e.dispose(); return false; }
      return true;
    });
    // Waves.
    if (G.mode === 'waves' && !P.dead) {
      const alive = G.enemies.filter(e => !e.dead).length;
      if (alive === 0 && G.wave > 0 && !G.cleared) {
        G.cleared = true;
        const bonus = SKYW.waveBonus(G.wave);
        G.waveLog = (G.waveLog || []).concat([{ wave: G.wave, t: Math.round(G.clock) }]);
        G.score += bonus;
        P.hp = Math.min(P.maxHp, P.hp + 25);
        msg('WAVE ' + G.wave + ' CLEARED  +' + bonus, 2.6);
      }
      if (alive === 0) { G.waveGap -= dt; if (G.waveGap <= 0) { G.cleared = false; startWave(); } }
    }
    // Repair crates, radar towers, damage direction, smoke and hints.
    const pk = G.crates.update(dt, P);
    if (pk && pk.picked) { msg('Hull repaired +40', 1.6); G.flareCharges = Math.min(8, G.flareCharges + (P.flaresRestock || 0)); P.flaresRestock = 0; }
    G.radars.update(dt, [P, ...G.wingmen.list], G.combat);
    if (G.lastHp !== undefined && P.hp < G.lastHp - 0.5 && G.lastHitFrom) G.indicator.show(P, G.lastHitFrom);
    G.lastHp = P.hp;
    // Low hull: fire on the engine, and a warning.
    if (!P.dead && P.hp < P.maxHp * 0.3) {
      G.fireT = (G.fireT || 0) - dt;
      if (G.fireT <= 0) { G.fireT = 0.15; G.combat.puff(P.pos.clone().addScaledVector(P.forward(), -9), 1.2, 1.1); }
      if (!G.hullWarn) { G.hullWarn = true; msg('HULL CRITICAL  ·  ' + SKYV.say('hull'), 2.4); }
    } else G.hullWarn = false;
    G.indicator.update(dt);
    if (!G.cockpit) G.cockpit = new SKYZ.Cockpit();
    if (!G.objectives) G.objectives = new SKYW.Objectives();
    if (!G.feed) G.feed = new SKYF.Feed();
    G.feed.update(dt);
    G.objectives.update(G.mode, G.radars.alive(), G.wave, G.cleared);
    if (G.combo) G.combo.update(dt);
    SKYV.pairs(G.enemies);
    if (I.wasPressed('1')) msg(SKYU.setOrder('attack'), 1.8);
    if (I.wasPressed('2')) msg(SKYU.setOrder('hold'), 1.8);
    SKYU.feelLock(G.enemies, G.lock && G.lockT > 0.6);
    const agl = SKYV.lowAlt(P, G.terrain);
    if (agl >= 0 && !G.lowWarn) { G.lowWarn = true; msg(SKYV.say('low') + ' ' + agl + ' m', 1.5); }
    if (agl < 0) G.lowWarn = false;
    if (G.pipperCv === undefined) { G.pipperCv = document.createElement('canvas'); G.pipperCv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:3'; document.body.appendChild(G.pipperCv); }
    G.pipperCv.width = innerWidth; G.pipperCv.height = innerHeight;
    const pg = G.pipperCv.getContext('2d');
    pg.clearRect(0, 0, G.pipperCv.width, G.pipperCv.height);
    if (!P.dead) SKYV.pipper(pg, P, G.app.camera, G.pipperCv.width, G.pipperCv.height);
    for (const e of G.enemies) SKYW.contrail(G.combat, e, dt);
    SKYW.contrail(G.combat, P, dt);
    G.cockpit.draw(dt, P, SKYZ.incoming(G.combat.missiles, P), !!(G.lock && G.lockT > 0));
    for (const e of G.enemies) SKYY.smokeTrail(G.combat, e, dt);
    SKYY.smokeTrail(G.combat, P, dt);
    if (G.hintIdx < SKYY.hints.length && G.clock >= SKYY.hints[G.hintIdx].t) { msg(SKYY.hints[G.hintIdx].text, 4); G.hintIdx++; }
    // Friends, flak, bombs and decoys.
    if (I.wasPressed('f') && !P.dead && G.flareCharges > 0) { G.flares.drop(P); G.flareCharges--; G.run.flaresUsed++; msg('Flares!', 1); }
    if (SKYU.order.mode === 'attack') G.wingmen.update(dt, P, G.enemies, G.combat);
    else G.wingmen.update(dt, P, [], G.combat);
    G.turrets.update(dt, [P, ...G.wingmen.list], G.combat);
    G.bombs.update(dt, G.combat, [P, ...G.wingmen.list]);
    G.flares.update(dt);
    G.clouds.update(dt);
    if (!G.weather) { G.weather = new SKYS.Weather(G.app.scene); G.weatherEl = document.createElement('div'); G.weatherEl.className = 'g3-hud'; G.weatherEl.style.cssText = 'left:16px;top:118px;font-size:14px;color:#cfe7ff;text-shadow:0 2px 6px #000'; document.body.appendChild(G.weatherEl); }
    const wasTarget = G.weather.target;
    G.weather.update(dt, P, G.wave);
    if (G.weather.target !== wasTarget) msg(G.weather.target > 0 ? SKYV.say('storm') : 'Skies clearing.', 2.2);
    G.weatherEl.textContent = 'WEATHER ' + G.weather.label() + '  ·  wind ' + Math.round(G.weather.gust.length()) + ' m/s  ·  guns ' + (G.gunsLocked ? 'HOT' : Math.round((1 - (G.heat || 0)) * 100) + '%');
    G.sound.update(P);
    // Enemy missiles and bullets are handled by the combat system.
    G.combat.update(dt, [P, ...G.wingmen.list, ...G.enemies]);
    G.radar.draw(P, [P, ...G.wingmen.list, ...G.enemies], G.terrain.cities);
    updateRings(dt);
    updateCamera(dt);
    updateHud(dt);
    if (G.msgT > 0) { G.msgT -= dt; if (G.msgT <= 0) show(G.els.msg, false); }
    G.hitFlash = Math.max(0, (G.hitFlash || 0) - dt);
    if (P.dead) { G.deadT += dt; if (G.deadT > 2.0 && G.phase === 'play') finish(false); }
  };

  function updateLock(dt, I) {
    const P = G.player;
    if (P.dead) return;
    // Find the best target in the nose cone.
    let best = null, bestScore = 0;
    const f = P.forward();
    for (const e of G.enemies) {
      if (e.dead) continue;
      const to = e.pos.clone().sub(P.pos);
      const d = to.length();
      if (d > 2400 || d < 60) continue;
      const cos = to.normalize().dot(f);
      if (cos > 0.97 && cos > bestScore) { bestScore = cos; best = e; }
    }
    if (I.isDown('m') && best && G.missiles > 0 && (G.missileCd || 0) <= 0) {
      if (G.lock !== best) { G.lock = best; G.lockT = 0; }
      G.lockT += dt;
      if (G.lockT >= 1.2 && !G.lockFired) {
        G.lockFired = true;
        G.combat.fireMissile(P, best);
        G.missileCd = 3;
        G.sound.missile();
        G.missiles--;
        G.run.missiles++;
        msg('MISSILE AWAY', 1.2);
      }
    }
    if (I.released && I.released.m) { G.lock = null; G.lockT = 0; G.lockFired = false; }
    if (!I.isDown('m') && !I.released.m) { if (!G.lockFired) { G.lock = null; G.lockT = 0; } }
    if (!I.isDown('m')) { G.lockFired = false; }
  }

  function updateCamera(dt) {
    const P = G.player;
    const back = P.dead ? 0 : 1;
    const fwd = P.forward(), up = P.up();
    const want = P.pos.clone().addScaledVector(fwd, -24 * back).addScaledVector(up, 6.5 * back + (P.dead ? 12 : 0));
    if (!G.camPos) { G.camPos = want.clone(); G.camLook = P.pos.clone(); }
    const k = 1 - Math.exp(-6 * dt);
    G.camPos.lerp(want, k);
    G.camLook.lerp(P.pos.clone().addScaledVector(fwd, 30), k);
    // Keep the camera above the terrain.
    const gh = G.terrain.heightAt(G.camPos.x, G.camPos.z) + 4;
    if (G.camPos.y < gh) G.camPos.y = gh;
    const cam = G.app.camera;
    cam.position.copy(G.camPos);
    if (G.shake > 0) { cam.position.add(new THREE.Vector3((Math.random() - 0.5) * G.shake * 3, (Math.random() - 0.5) * G.shake * 3, 0)); G.shake = Math.max(0, G.shake - dt * 2); }
    cam.lookAt(G.camLook);
    const fov = 70 + Math.min(18, P.speed * 0.06) + (P.flameOn ? 4 : 0);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = G3.damp(cam.fov, fov, 4, dt); cam.updateProjectionMatrix(); }
    // Sun follows the plane so shadows stay near it.
    G.sun.position.set(P.pos.x + 400, 600, P.pos.z + 300);
    G.sun.target.position.copy(P.pos);
    G.sun.target.updateMatrixWorld();
  }

  function updateHud(dt) {
    const P = G.player;
    const kt = Math.round(P.speed * 1.944);
    document.getElementById('sSpd').textContent = kt;
    document.getElementById('sAlt').textContent = Math.max(0, Math.round(P.pos.y - G.terrain.heightAt(P.pos.x, P.pos.z)));
    document.getElementById('sThr').textContent = Math.round(P.throttle * 100);
    document.getElementById('sG').textContent = P.g.toFixed(1);
    document.getElementById('sAb').textContent = Math.round(P.fuel * 100);
    document.getElementById('sWave').textContent = G.mode === 'waves' ? G.wave : '-';
    document.getElementById('sKills').textContent = G.kills;
    document.getElementById('sScore').textContent = Math.round(G.score).toLocaleString();
    document.getElementById('sMis').textContent = G.missiles;
    document.getElementById('sRingInfo').textContent = G.mode === 'rings' ? 'RING ' + Math.min(10, G.ringIdx + 1) + ' / 10  ·  ' + G.ringTime.toFixed(1) + ' s' : '';
    const hd = Math.round(SKYP.headingOf(P.q));
    document.getElementById('sHead').textContent = String(hd).padStart(3, '0') + '°';
    document.getElementById('sHpFill').style.width = Math.max(0, P.hp / P.maxHp * 100) + '%';
    document.getElementById('sHpFill').style.background = P.hp < P.maxHp * 0.3 ? '#ff3b3b' : 'linear-gradient(90deg,#c22,#f66)';
    document.getElementById('sFlares').textContent = 'FLARES ' + (G.flareCharges || 0) + '  ·  HULL ' + Math.max(0, Math.round(P.hp)) + '%';
    // Horizon: rotated with roll and moved with pitch.
    const pitch = SKYP.pitchOf(P.q);
    const roll = Math.atan2(P.right().y, P.up().y);
    const hz = G.els.horizon;
    hz.style.transform = `translateY(${pitch * 6}px) rotate(${-roll}rad)`;
    hz.style.display = 'block';
    // Lock indicator on the best target in view.
    const lk = G.els.lock;
    if (G.lock && !G.lock.dead && G.lockT > 0) {
      const v = G.lock.pos.clone().project(G.app.camera);
      lk.style.display = 'block';
      lk.style.transform = `translate(${v.x * innerWidth / 2}px, ${-v.y * innerHeight / 2}px)`;
      lk.style.borderColor = G.lockT >= 1.2 ? '#7dff8a' : '#ff3b3b';
    } else lk.style.display = 'none';
    // Damage flash.
    G.els.hit.style.opacity = String(Math.min(1, (G.hitFlash || 0) * 4 + (P.hp < 30 ? 0.25 : 0)));
  }

  G.boot = function () {
    G3.quitScore = () => ((G.phase === 'play' || G.phase === 'pause') ? Math.round(G.score) : 0);
    G.app = G3.app.init({ sky: 0x9fd3f2, fog: 0x9fd3f2, fov: 70, far: 4000, fogNear: 900, fogFar: 3200, exposure: 0.95 });
    buildUI();
    buildWorld(9002);
    G.seedUsed = 9002;
    G.app.updateWhenPaused = false;
    G.app.start(G.update, () => {});
    G.orbit = 0;
    // Title backdrop: a slow orbit over the islands.
    const prev = G.app.onRender;
    G.app.onRender = dt => {
      if (G.phase === 'title') {
        G.orbit += dt * 0.05;
        const cam = G.app.camera;
        cam.position.set(Math.cos(G.orbit) * 1500, 620, Math.sin(G.orbit) * 1500);
        cam.lookAt(0, 80, 0);
      }
    };
    G.toMenu();
    G.resultsT = 0;
  };
  return G;
})();
