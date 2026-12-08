/* ==========================================================================
   HEIST NIGHT — game.js
   Controller: title and level select, the heist itself (player movement with
   sneaking, sprinting and light exposure, noise, interactions with loot,
   terminals, doors and guards), alarms, the over-the-shoulder camera, the
   minimap and HUD, the timer, results, and score reporting.
   ========================================================================== */

HEIST.Game = (function () {
  const G = {
    app: null, level: null, scene: null, index: 0, phase: 'title',
    player: { x: 0, z: 0, h: 0, sneak: false, sprint: false, moving: false, exposure: 1, hp: 100, hurtT: 0, caughtT: 0 },
    guards: [], cams: [], loot: [], terms: [], lootValue: 0, carried: [],
    noises: [], alarm: false, alarmT: 0, alarmSource: null, alarms: 0,
    time: 0, limit: 360, hold: null, hint: '', camYaw: 0, camPitch: 0.42, camDist: 5.2,
    stepT: 0, noiseT: 0, keyCards: 0, vaultOpen: false, els: {}, minimap: null,
    detect: 0, msgT: 0, endReason: '', stealthBonus: 0, won: false, cams2: null
  };

  /* ---------------- UI ---------------- */
  function buildUI() {
    G3.ui.base();
    G3.ui.css(`
      #hTop{left:16px;top:14px;font-size:17px;line-height:1.5;text-shadow:0 2px 6px #000;max-width:520px}
      #hTop b{color:#ffd23a;font:900 30px Impact,Arial,sans-serif}
      #hRight{right:16px;top:14px;text-align:right;font-size:17px;line-height:1.5}
      #hRight b{color:#7dff8a;font:900 30px Impact,Arial,sans-serif}
      #hPrompt{left:50%;bottom:150px;transform:translateX(-50%);font:900 20px Arial,sans-serif;background:#000b;padding:8px 16px;border-radius:8px;display:none;white-space:nowrap}
      #hBottom{left:16px;bottom:16px;width:300px}
      #hMini{right:16px;bottom:16px;border:2px solid #fff8;border-radius:8px;background:#0008}
      #hMsg{left:50%;top:24%;transform:translateX(-50%);font:900 34px Impact,Arial,sans-serif;color:#ff8a4d;display:none;white-space:nowrap;text-shadow:0 2px 8px #000}
      #hProg{left:50%;bottom:118px;transform:translateX(-50%);width:260px;display:none}
    `);
    G.els.title = G3.ui.screen('hTitle', `
      <h1>HEIST NIGHT</h1>
      <p>Get in, take the art, and get out before the guards know you were there. Stay in the shadows, sneak past their cones, and use the cameras' blind spots.</p>
      <div class="keys"><div><b>W A S D</b></div><div>Move</div><div><b>Shift</b></div><div>Sprint (loud)</div>
        <div><b>C</b></div><div>Sneak on or off (quiet, harder to see)</div><div><b>E (hold)</b></div><div>Take loot, hack terminals, pick locks, pickpocket keycards</div>
        <div><b>F</b></div><div>Silent takedown behind a guard</div><div><b>G</b></div><div>Throw a bottle to draw guards</div><div><b>V</b></div><div>Smoke canister</div><div><b>X</b></div><div>EMP (cuts lights, cameras and lasers)</div><div><b>Drag</b></div><div>Look around</div><div><b>Esc</b></div><div>Pause</div></div>
      <div id="hLevels" style="margin:8px"></div>
      <button class="g3-btn" id="hStart">START HEIST</button>`);
    G.els.brief = G3.ui.screen('hBrief', `<h2 style="color:#ffd23a" id="hBriefTitle"></h2><p id="hBriefText"></p><div class="keys" style="font-size:15px"><div><b>Objective</b></div><div>Open the vault, take the art, leave by the green exit</div><div><b>Keypad</b></div><div>Watch the sequence, then repeat it on keys 1-4</div><div><b>Gear</b></div><div>EMP (X) cuts the lights, cameras and lasers. Bottle (G) makes a noise.</div></div><button class="g3-btn" id="hBriefGo">GO IN</button>`);
    G.els.pause = G3.ui.screen('hPause', `<h1 style="font-size:54px">PAUSED</h1><button class="g3-btn" id="hResume">RESUME</button><button class="g3-btn" id="hSnd">SOUND: ON</button><button class="g3-btn" id="hRestart">RESTART LEVEL</button><button class="g3-btn" id="hQuit">ABORT HEIST</button><p style="font-size:14px">Tip: the cameras and guards can be looped, hacked or avoided.</p>`);
    G.els.results = G3.ui.screen('hResults', `<h2 id="hResTitle"></h2><p id="hResText"></p><div class="stat" id="hResScore"></div><button class="g3-btn" id="hNext">NEXT HEIST</button><button class="g3-btn" id="hRetry">RETRY</button><button class="g3-btn" id="hMenu">MENU</button>`);
    G.els.top = G3.ui.hud('hTop', null, '<div id="hObj"></div><div>TIME <b id="hTime">6:00</b></div>');
    G.els.right = G3.ui.hud('hRight', null, '<div>LOOT <b id="hLoot">$0</b></div><div id="hAlarm"></div><div id="hCount"></div>');
    G.els.prompt = G3.ui.hud('hPrompt', null, '');
    G.els.prompt.id = 'hPrompt';
    G.els.bottom = G3.ui.hud('hBottom', null, '<div style="font-size:13px;color:#cfd8e6">DETECTION</div><div class="g3-bar"><div id="hDet" style="width:0%;background:linear-gradient(90deg,#ffd23a,#ff3b3b)"></div></div><div style="font-size:13px;color:#cfd8e6;margin-top:8px">HEALTH</div><div class="g3-bar"><div id="hHp" style="width:100%;background:linear-gradient(90deg,#c22,#f66)"></div></div><div id="hStance" style="font-size:14px;margin-top:6px;color:#cfd8e6"></div>');
    G.els.msg = G3.ui.hud('hMsg', null, '');
    G.els.msg.id = 'hMsg';
    G.els.prog = G3.ui.hud('hProg', null, '<div class="g3-bar"><div id="hProgFill" style="width:0%;background:#7dff8a"></div></div><div id="hProgTxt" style="text-align:center;font-size:14px;margin-top:4px"></div>');
    G.els.prog.id = 'hProg';
    const mc = document.createElement('canvas');
    mc.id = 'hMini'; mc.width = 220; mc.height = 220; mc.style.width = '220px'; mc.style.height = '220px';
    mc.className = 'g3-hud';
    document.body.appendChild(mc);
    G.minimap = mc.getContext('2d');
    G.els.miniCv = mc;
    // Level choice on the title screen.
    const lv = document.getElementById('hLevels');
    HEIST.LEVELS.forEach((d, i) => {
      const b = document.createElement('button');
      b.className = 'g3-btn'; b.style.fontSize = '15px'; b.style.padding = '9px 16px'; b.textContent = d.name;
      b.onclick = e => { e.stopPropagation(); G.index = i; mark(lv, b); };
      lv.appendChild(b);
      if (i === 0) mark(lv, b);
    });
    document.getElementById('hStart').onclick = e => { e.stopPropagation(); G.brief(G.index); };
    document.getElementById('hBriefGo').onclick = e => { e.stopPropagation(); G3.ui.show(G.els.brief, false); G.startLevel(G.index); };
    document.getElementById('hResume').onclick = e => { e.stopPropagation(); G.resume(); };
    document.getElementById('hQuit').onclick = e => { e.stopPropagation(); G.toMenu(); };
    document.getElementById('hRestart').onclick = e => { e.stopPropagation(); G.startLevel(G.index); };
    G.soundOn = true;
    document.getElementById('hSnd').onclick = e => {
      e.stopPropagation();
      G.soundOn = !G.soundOn;
      if (G3.audio.master) G3.audio.master.gain.value = G.soundOn ? 0.55 : 0;
      e.target.textContent = 'SOUND: ' + (G.soundOn ? 'ON' : 'OFF');
    };
    document.getElementById('hRetry').onclick = e => { e.stopPropagation(); G.startLevel(G.index); };
    document.getElementById('hNext').onclick = e => {
      e.stopPropagation();
      if (G.won) G.index = Math.min(HEIST.LEVELS.length - 1, G.index + 1);
      G.startLevel(G.index);
    };
    document.getElementById('hMenu').onclick = e => { e.stopPropagation(); G.toMenu(); };
  }
  function mark(group, btn) {
    for (const c of group.children) c.style.background = '#39e6c3';
    btn.style.background = '#ffd23a';
  }
  const show = (el, on) => { if (el) el.style.display = on ? 'block' : 'none'; };

  /* ---------------- level setup ---------------- */
  function clearScene() {
    const s = G.app.scene;
    for (let i = s.children.length - 1; i >= 0; i--) s.remove(s.children[i]);
  }

  // Briefing: what the job is worth and what is known about the building.
  G.brief = function (index) {
    G.index = index;
    const def = HEIST.LEVELS[index];
    const best = G.bestScore(index);
    document.getElementById('hBriefTitle').textContent = def.name.toUpperCase();
    document.getElementById('hBriefText').textContent = 'Art worth $' + def.value[0].toLocaleString() + ' to $' + (def.value[1] * 2).toLocaleString() + ' · ' + def.guards + ' guards · ' + def.cams + ' cameras · ' + def.loot + ' pieces' + (best ? ' · your best score $' + best.toLocaleString() : '');
    G3.ui.show(G.els.title, false);
    G3.ui.show(G.els.brief, true);
  };
  G.bestScore = function (index) {
    try { return +localStorage.getItem('g3_heist_best_' + HEIST.LEVELS[index].id) || 0; } catch (e) { return 0; }
  };
  G.saveBest = function (index, score) {
    try { if (score > G.bestScore(index)) localStorage.setItem('g3_heist_best_' + HEIST.LEVELS[index].id, String(score)); } catch (e) {}
  };

  G.startLevel = function (index) {
    G3.audio.init();
    G.index = index;
    const def = HEIST.LEVELS[index];
    document.title = 'Heist Night · ' + def.name;
    clearScene();
    G.scene = G.app.scene;
    G.level = new HEIST.Level(def, G.scene);
    const lv = G.level;
    // Lighting: soft night ambient plus a moon.
    G.scene.add(new THREE.HemisphereLight(0x9fb6e0, 0x20181a, 0.55));
    const moon = new THREE.DirectionalLight(0xbcd0ff, 0.45);
    moon.position.set(-80, 120, 60);
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    const sc = moon.shadow.camera; sc.left = sc.bottom = -120; sc.right = sc.top = 120; sc.far = 400;
    G.scene.add(moon); G.scene.add(moon.target);
    G.scene.background = new THREE.Color(0x070a12);
    G.scene.fog = new THREE.Fog(0x070a12, 30, 110);
    // Player at the entrance.
    G.player.x = lv.entrance.x; G.player.z = lv.entrance.z; G.player.h = 0;
    G.player.hp = 100; G.player.hurtT = 0; G.player.caughtT = 0;
    G.player.body = makePlayer(G.scene);
    G.guards = []; G.cams = []; G.loot = []; G.terms = [];
    G.noises = []; G.alarm = false; G.alarmT = 0; G.alarmSource = null; G.alarms = 0;
    G.time = 0; G.hold = null; G.lootValue = 0; G.carried = []; G.keyCards = 0; G.vaultOpen = false;
    G.stealthBonus = 0; G.won = false; G.detect = 0; G.empT = 0; G.disguiseT = 0; G.camsOff = false; G.camsOffT = 0; G.resultsShown = false;
    G.camYaw = 0; G.camPitch = 0.42;
    buildGuards(def, lv);
    buildCameras(def, lv);
    buildLoot(def, lv);
    buildTerminals(def, lv);
    {
      const dogRoute = [];
      for (let k = 0; k < 3; k++) { let p = lv.randomIn(k === 0 ? 'gallery' : null).p; for (let t = 0; t < 30 && G3.dist2(p.x, p.z, lv.entrance.x, lv.entrance.z) < 18; t++) p = lv.randomIn(null).p; dogRoute.push(p); }
      G.dog = new HEIST.Dog(lv, G.scene, dogRoute);
      G.prevStates = [];
    }
    G.vents = HEIST.buildVents(lv, G.scene);
    G.fuse = HEIST.buildFuse(lv, G.scene); G.powerOut = false;
    G.shiftT = 100; G.shiftWarned = false;
    G.emps = 2; G.empT = 0; G.lightsOutT = 0; G.ventT = 0;
    G.hints = new HEIST.Hints();
    G.lasers = new HEIST.Lasers(lv, G.scene);
    G.switches = HEIST.buildSwitches(lv, G.scene);
    G.decoys = []; G.smokes = []; G.takedowns = 0; G.reinforced = 0; G.alarmTime = 0; G.reinforceT = 0;
    G.phase = 'play';
    G3.app.state = 'play';
    for (const el of [G.els.title, G.els.pause, G.els.results]) G3.ui.show(el, false);
    show(G.els.top, true); show(G.els.right, true); show(G.els.bottom, true); show(G.els.miniCv, true);
    show(G.els.msg, false);
    msg('Get the keycard from a guard, then open the vault.');
    G.msgHold = 4;
  };

  function makePlayer(scene) {
    const g = new THREE.Group();
    const suit = new THREE.MeshStandardMaterial({ color: 0x14141c, roughness: 0.9 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.8, 0.28), suit); body.position.y = 1.15; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), new THREE.MeshStandardMaterial({ color: 0xb98a63 })); head.position.y = 1.8; g.add(head);
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.05), new THREE.MeshStandardMaterial({ color: 0x0b0b0f })); mask.position.set(0, 1.78, 0.17); g.add(mask);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.8, 0.19), suit); legL.position.set(-0.12, 0.4, 0); g.add(legL);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.8, 0.19), suit); legR.position.set(0.12, 0.4, 0); g.add(legR);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    scene.add(g);
    return { g: g, legL: legL, legR: legR, phase: 0 };
  }

  function buildGuards(def, lv) {
    const count = def.guards;
    for (let k = 0; k < count; k++) {
      // Route: three or four rooms, visited in order.
      const route = [];
      const stops = 3 + (k % 2);
      for (let s = 0; s < stops; s++) {
        const pick = lv.randomIn(s === 0 && k % 2 ? 'gallery' : null);
        if (G3.dist2(pick.p.x, pick.p.z, lv.entrance.x, lv.entrance.z) < 14) { s--; continue; }
        route.push(pick.p);
      }
      const start = route[0];
      const g = new HEIST.Guard(lv, G.scene, { x: start.x, z: start.z, h: Math.random() * 6, route: route, key: def.keyGuard && k === 0, id: 'G' + k });
      g.range = 13 + (k % 3);
      G.guards.push(g);
    }
  }

  function buildCameras(def, lv) {
    // Cameras sit on walls facing into a corridor or room.
    let tries = 0, made = 0;
    while (made < def.cams && tries < 3000) {
      tries++;
      const cx = Math.floor(lv.rng() * lv.w), cy = Math.floor(lv.rng() * lv.h);
      if (lv.at(cx, cy) !== 1) continue;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [dx, dy] of dirs) {
        if (lv.at(cx - dx, cy - dy) !== 0) continue;          // open cell on the inside
        const p = lv.centre(cx - dx, cy - dy);
        // Face into the open space, and skip cameras too close to the entrance or to each other.
        if (G3.dist2(p.x, p.z, lv.entrance.x, lv.entrance.z) < 10) continue;
        if (G.cams.some(c => G3.dist2(c.x, c.z, p.x, p.z) < 9)) continue;
        const base = Math.atan2(dx, dy);
        const cam = new HEIST.Camera(lv, G.scene, { x: p.x - dx * 0.9, z: p.z - dy * 0.9, base: base, sweep: 0.9 + lv.rng() * 0.5, speed: 0.4 + lv.rng() * 0.4 });
        G.cams.push(cam);
        made++;
        break;
      }
    }
  }

  function buildLoot(def, lv) {
    const vaultPos = lv.vault;
    const values = def.value;
    // Galleries hold the common art; the vault holds the big pieces.
    const galleries = lv.rooms.filter(r => r.kind === 'gallery' || r.kind === 'vault');
    let n = 0;
    for (const r of galleries) {
      if (n >= def.loot) break;
      const cx = Math.floor((r.x0 + r.x1) / 2), cy = Math.floor((r.y0 + r.y1) / 2);
      const p = lv.centre(cx, cy);
      const vault = r.kind === 'vault';
      const val = Math.round(values[0] + lv.rng() * (values[1] - values[0]));
      const mesh = makeArt(G.scene, vault ? 0xffd23a : 0xc7a6ff);
      mesh.position.set(p.x, 1.1, p.z);
      G.loot.push({ x: p.x, z: p.z, value: vault ? val * 2 : val, taken: false, mesh: mesh, vault: vault, roomKind: r.kind });
      n++;
    }
    // Cash bundles in the offices: small money, easy to grab on the way through.
    const offices = lv.rooms.filter(r => r.kind === 'office').slice(0, 3);
    for (const r of offices) {
      const p = lv.centre(Math.floor((r.x0 + r.x1) / 2) + 1, Math.floor((r.y0 + r.y1) / 2));
      const mesh = makeCash(G.scene);
      mesh.position.set(p.x, 0.25, p.z);
      G.loot.push({ x: p.x, z: p.z, value: Math.round(150 + lv.rng() * 150), taken: false, mesh: mesh, vault: false, cash: true });
    }
    // Make sure the vault has something worth the trip.
    if (!G.loot.some(l => l.vault)) {
      const p = vaultPos;
      const mesh = makeArt(G.scene, 0xffd23a);
      mesh.position.set(p.x, 1.1, p.z);
      G.loot.push({ x: p.x, z: p.z, value: values[1] * 2, taken: false, mesh: mesh, vault: true });
    }
  }
  function makeCash(scene) {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const bill = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.25), new THREE.MeshStandardMaterial({ color: 0x3f8f4a, emissive: 0x0e3a18, emissiveIntensity: 0.4 }));
      bill.position.y = i * 0.07;
      g.add(bill);
    }
    scene.add(g);
    return g;
  }
  function makeArt(scene, color) {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.08), new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.5 }));
    g.add(frame);
    const canvas = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.72, 0.1), new THREE.MeshStandardMaterial({ color: color, emissive: color, emissiveIntensity: 0.35, roughness: 0.6 }));
    g.add(canvas);
    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.7), new THREE.MeshStandardMaterial({ color: 0xd8d4cc, roughness: 0.8 }));
    pedestal.position.y = -0.7;
    g.add(pedestal);
    scene.add(g);
    return g;
  }

  function buildTerminals(def, lv) {
    const offices = lv.rooms.filter(r => r.kind === 'office');
    const list = offices.length ? offices : [lv.rooms[1] || lv.rooms[0]];
    for (let i = 0; i < Math.min(2, list.length); i++) {
      const r = list[i];
      const p = lv.centre(Math.floor((r.x0 + r.x1) / 2), Math.floor((r.y0 + r.y1) / 2) - 1);
      const scr = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.1), new THREE.MeshStandardMaterial({ color: 0x0b1f2a, emissive: 0x1ab4ff, emissiveIntensity: 0.6 }));
      scr.position.set(p.x, 1.3, p.z);
      G.scene.add(scr);
      const desk = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 0.7), new THREE.MeshStandardMaterial({ color: 0x3a3f4a, roughness: 0.7 }));
      desk.position.set(p.x, 0.45, p.z);
      G.scene.add(desk);
      G.terms.push({ x: p.x, z: p.z, used: false, screen: scr, loop: i === 1 });
    }
  }

  /* ---------------- alarms and detection ---------------- */
  // Called by a guard or camera that has spotted the player for good.
  function raiseAlarm(source) {
    if (!G.alarm) {
      G.alarm = true; G.alarms++;
      G.alarmSource = source;
      msg('ALARM! Get out!');
      G3.audio.tone(880, 0.4, 0.2, 'square');
      const locked = HEIST.lockdown(G.level);
      if (locked) msg('ALARM! ' + locked + ' doors locked down.', 3);
    }
    // Everyone nearby hunts the player now.
    for (const g of G.guards) if (g.alive && G3.dist2(g.x, g.z, G.player.x, G.player.z) < 40) { g.state = HEIST.STATE.ALERT; g.suspicion = 1; g.lastSeen = { x: G.player.x, z: G.player.z }; }
  }

  // Guards within range of a sound go and look at where it came from.
  function drawGuardsTo(x, z, range) {
    for (const g of G.guards) {
      if (!g.alive || g.state !== HEIST.STATE.PATROL) continue;
      if (G3.dist2(g.x, g.z, x, z) < range) { g.state = HEIST.STATE.SEARCH; g.searchT = 6; g.lastSeen = { x: x, z: z }; g.path = null; }
    }
  }
  function shoot(guard) {
    if (G.phase !== 'play') return;
    drawGuardsTo(guard.x, guard.z, 25);
    const d = G3.dist2(guard.x, guard.z, G.player.x, G.player.z);
    const hit = Math.random() < 0.55 - d * 0.02 + (G.player.sneak ? 0 : 0);
    G3.audio.noise(0.15, 1800, 1, 0.5, 'bandpass');
    G.noises.push({ x: guard.x, z: guard.z, r: 22, t: 0.8 });
    if (hit) {
      G.player.hp -= 24;
      G.player.hurtT = 0.4;
      G.player.lastHurt = 0;
      if (G.player.hp <= 0) bust('SHOT DOWN', 'A guard put you down.');
    }
  }
  function caught(guard) {
    if (G.phase !== 'play') return;
    bust('CAUGHT', 'A guard grabbed you before you could get out.');
  }
  function bust(title, text) {
    G.phase = 'results';
    G.won = false;
    G.endReason = title;
    G.resText = text;
    G.resultsT = 0.9;
  }

  /* ---------------- interactions ---------------- */
  function msg(text, t) {
    G.els.msg.textContent = text;
    show(G.els.msg, true);
    G.msgT = t || 2.6;
  }
  function nearest(list, dist) {
    let best = null, bd = dist;
    for (const o of list) {
      if (o.taken || o.used || o.dead) continue;
      const d = G3.dist2(o.x, o.z, G.player.x, G.player.z);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  // Candidate interactions for the E key, in priority order.
  function interactionFor() {
    const P = G.player;
    const lootN = nearest(G.loot, 2.2);
    if (lootN) return { kind: 'loot', target: lootN, label: 'Hold E to take the ' + (lootN.cash ? 'cash bundle' : lootN.vault ? 'vault piece' : 'painting') + ' ($' + lootN.value.toLocaleString() + ')', time: lootN.cash ? 0.5 : 1.4 };
    // A knocked-out guard's coat: wear it for a minute to be harder to spot.
    const coatG = G.guards.find(g => g.knocked && !g.coatTaken && G3.dist2(g.x, g.z, P.x, P.z) < 1.8);
    if (coatG && G.disguiseT <= 0) return { kind: 'coat', target: coatG, label: 'Press E to take the guard\'s coat', time: 0.8 };
    if (G.fuse && !G.fuse.used && G3.dist2(G.fuse.x, G.fuse.z, P.x, P.z) < 2.2) return { kind: 'fuse', target: G.fuse, label: 'Hold E to cut the power (the building goes dark)', time: 3 };
    const ventN = G.vents ? G.vents.find(v => G3.dist2(v.p.x, v.p.z, P.x, P.z) < 1.8) : null;
    if (ventN && G.ventT <= 0) return { kind: 'vent', target: ventN, label: 'Press E to crawl through the vent', time: 0.01 };
    const swN = G.switches ? G.switches.find(s => G3.dist2(s.x, s.z, P.x, P.z) < 2.0) : null;
    if (swN) return { kind: 'switch', target: swN, label: 'Hold E to flip the light switch', time: 0.35 };
    const termN = nearest(G.terms, 2.4);
    if (termN && termN.loop) return { kind: 'term', target: termN, label: 'Hold E to loop the camera footage (25 s)', time: 2.0 };
    if (termN && !G.camsOff) return { kind: 'term', target: termN, label: 'Hold E to hack the cameras (30 s)', time: 2.6 };
    for (const g of G.guards) {
      if (!g.alive || !g.hasKey || G.keyCards > 0) continue;
      const d = G3.dist2(g.x, g.z, P.x, P.z);
      if (d < 1.6 && g.state !== HEIST.STATE.ALERT && g.state !== HEIST.STATE.SUSPICIOUS) return { kind: 'pick', target: g, label: 'Hold E to lift the keycard', time: 1.2 };
    }
    const dr = nearDoor(2.2);
    if (dr) {
      if (G.keyCards > 0 && dr.kind !== 'open' && !dr.open) return { kind: 'key', target: dr, label: 'Press E to open with the keycard', time: 0.01 };
      if (dr.kind === 'vault' && G.keyCards === 0) return { kind: 'keypad', target: dr, label: 'Press E for the vault keypad', time: 0.01 };
      if (dr.kind !== 'open' && !dr.open) return { kind: 'lock', target: dr, label: 'Press E to pick the lock', time: 0.01 };
    }
    if (G.loot.some(l => l.taken && !l.cash) && G3.dist2(P.x, P.z, G.level.entrance.x, G.level.entrance.z) < 3.2) return { kind: 'exit', target: null, label: 'Press E to leave with the loot', time: 0.01 };
    return null;
  }
  function nearDoor(d) {
    let best = null, bd = d;
    for (const dr of G.level.doors) {
      if (dr.open) continue;
      const c = G.level.centre(dr.x, dr.y);
      const dd = G3.dist2(c.x, c.z, G.player.x, G.player.z);
      if (dd < bd) { bd = dd; best = dr; }
    }
    return best;
  }

  function completeInteraction(it) {
    const P = G.player;
    switch (it.kind) {
      case 'loot':
        it.target.taken = true;
        G.scene.remove(it.target.mesh);
        G.lootValue += it.target.value;
        G.carried.push(it.target);
        G3.audio.tone(1320, 0.1, 0.15, 'sine'); G3.audio.tone(1760, 0.12, 0.15, 'sine', null, 0.08);
        msg('Got it: +$' + it.target.value.toLocaleString(), 2);
        // Taking art in a lit room is more visible: a small noise.
        G.noises.push({ x: P.x, z: P.z, r: 5, t: 0.5 });
        break;
      case 'term':
        it.target.used = true;
        it.target.screen.material.emissive.setHex(0x1aff6a);
        if (it.target.loop) { HEIST.loopCameras(G.cams, 25); msg('Camera footage looped for 25 seconds.', 3); break; }
        G.camsOff = true; G.camsOffT = 30;
        for (const c of G.cams) c.disable();
        msg('Cameras hacked for 30 seconds.', 3);
        G3.audio.tone(700, 0.08, 0.15, 'square', null, 0); G3.audio.tone(1050, 0.1, 0.15, 'square', null, 0.1);
        break;
      case 'pick':
        G.keyCards++;
        it.target.hasKey = false;
        msg('Keycard taken. Find the vault door.', 3);
        G3.audio.tone(600, 0.1, 0.15, 'triangle');
        break;
      case 'key':
        it.target.open = false;
        G.level.openDoor(it.target);
        msg('Door unlocked.', 2);
        G3.audio.tone(500, 0.08, 0.2, 'square');
        if (it.target.kind === 'vault') G.vaultOpen = true;
        break;
      case 'lock':
        G.phase = 'mini';
        G.mini = new HEIST.Lockpick(ok => {
          G.mini = null;
          G.phase = 'play';
          if (ok) { G.level.openDoor(it.target); msg('Lock picked.', 2); }
          else { G.noises.push({ x: P.x, z: P.z, r: 16, t: 0.9 }); msg('Lock jammed. The noise carries.', 2.5); }
          G.noises.push({ x: P.x, z: P.z, r: ok ? 8 : 16, t: 0.6 });
        });
        break;
      case 'keypad':
        G.phase = 'mini';
        G.mini = new HEIST.Keypad(ok => {
          G.mini = null;
          G.phase = 'play';
          if (ok) { G.level.openDoor(it.target); G.vaultOpen = true; msg('Vault open.', 2.5); G3.audio.tone(420, 0.3, 0.25, 'square'); }
          else { raiseAlarm(null); msg('Keypad locked out. Alarm!', 3); }
        });
        break;
      case 'fuse':
        it.target.used = true;
        HEIST.cutPower(G);
        msg('Power cut. The building is dark and the cameras are gone.', 3.5);
        G3.audio.noise(0.4, 300, 0.7, 0.4, 'lowpass');
        break;
      case 'coat':
        it.target.coatTaken = true;
        G.disguiseT = 60;
        msg('Wearing the guard\'s coat. Harder to spot for a minute.', 3);
        G3.audio.tone(220, 0.15, 0.2, 'triangle');
        break;
      case 'vent': {
        const c = HEIST.ventCrawl(it.target);
        G.ventT = c.t + 0.5;
        G.player.x = c.to.x; G.player.z = c.to.z;
        msg('Crawled through the ducts. Nobody saw you.', 2.2);
        break;
      }
      case 'switch':
        HEIST.toggleSwitch(G.level, it.target);
        msg(it.target.on ? 'Lights on. You are easier to see.' : 'Lights off. Deep shadows here.', 2);
        break;
      case 'exit':
        escape();
        break;
    }
  }

  function escape() {
    G.phase = 'results';
    G.won = true;
    G.endReason = 'ESCAPED';
    const stealth = G.alarms === 0 ? 500 : Math.max(0, 300 - G.alarms * 120);
    const timeBonus = Math.round(Math.max(0, G.limit - G.time) * 2);
    G.stealthBonus = stealth;
    G.grade = HEIST.grade(G.alarms, G.takedowns);
    const mult = { S: 1.5, A: 1.25, B: 1.0, C: 0.8 }[G.grade];
    G.finalScore = Math.round((G.lootValue + stealth + timeBonus) * mult);
    const mins = Math.floor(G.time / 60), secs = Math.floor(G.time % 60);
    G.resText = 'Grade ' + G.grade + '  ·  loot $' + G.lootValue.toLocaleString() + '  ·  stealth $' + stealth + '  ·  time $' + timeBonus + '  ·  alarms ' + G.alarms + '  ·  takedowns ' + G.takedowns;
    G.resText += '  ·  inside ' + mins + ':' + (secs < 10 ? '0' : '') + secs;
    G.resultsT = 0.6;
  }

  /* ---------------- update ---------------- */
  function updatePlayer(dt, I) {
    const P = G.player;
    if (I.wasPressed('c')) P.sneak = !P.sneak;
    const ix = (I.isDown('d') || I.isDown('arrowright') ? 1 : 0) - (I.isDown('a') || I.isDown('arrowleft') ? 1 : 0);
    const iz = (I.isDown('s') || I.isDown('arrowdown') ? 1 : 0) - (I.isDown('w') || I.isDown('arrowup') ? 1 : 0);
    P.sprint = I.isDown('shift') && (ix || iz) && !P.sneak;
    // Camera-relative movement.
    const fx = -Math.sin(G.camYaw), fz = -Math.cos(G.camYaw);
    const rx = -fz, rz = fx;
    let mx = rx * ix + fx * -iz, mz = rz * ix + fz * -iz;
    const L = Math.hypot(mx, mz);
    P.moving = L > 0.01;
    // Carrying art slows you a little: each piece takes some pace off.
    const load = Math.max(0.6, 1 - 0.06 * G.carried.length);
    const spd = (P.sneak ? 1.5 : P.sprint ? 5.0 : 2.7) * load;
    if (P.moving) {
      mx /= L; mz /= L;
      const m = G.level.move(P.x, P.z, mx * spd * dt, mz * spd * dt, 0.3);
      P.x = m.x; P.z = m.z;
      P.h = G3.damp(P.h, Math.atan2(mx, mz), 12, dt);
      G.stepT -= dt;
      if (G.stepT <= 0 && !P.sneak) {
        G.stepT = P.sprint ? 0.32 : 0.55;
        G.noises.push({ x: P.x, z: P.z, r: P.sprint ? 11 : 4.5, t: 0.4 });
        G3.audio.noise(0.05, 700 + Math.random() * 200, 1.2, P.sprint ? 0.16 : 0.08, 'lowpass');
      }
    }
    // Light: lit rooms expose you more than shadows.
    const [cx, cy] = G.level.cellOf(P.x, P.z);
    const light = G.level.lightMap[G.level.idx(Math.min(G.level.w - 1, Math.max(0, cx)), Math.min(G.level.h - 1, Math.max(0, cy)))] || 0.4;
    P.exposure = (P.sneak ? 0.55 : 1) * G3.lerp(0.45, 1, light) * (P.moving ? 1 : 0.8);
    if (G.disguiseT > 0) P.exposure *= 0.5;   // the guard's coat hides you
    if (G.smokes && G.smokes.some(s => s.covers(P.x, P.z))) P.exposure = Math.min(P.exposure, 0.08);   // in smoke
    if (G.ventT > 0) P.exposure = 0.05;   // in the ducts nobody can see you
    P.lastHurt = (P.lastHurt || 0) + dt;
    if (P.lastHurt > 6 && P.hp < 100) P.hp = Math.min(100, P.hp + 8 * dt);
    P.hurtT = Math.max(0, P.hurtT - dt);
    // Body.
    P.body.g.position.set(P.x, 0, P.z);
    P.body.g.rotation.y = P.h;
    P.body.phase += dt * (P.moving ? (P.sprint ? 12 : 8) : 0);
    P.body.legL.rotation.x = Math.sin(P.body.phase) * (P.moving ? 0.6 : 0);
    P.body.legR.rotation.x = -Math.sin(P.body.phase) * (P.moving ? 0.6 : 0);
  }

  function updateInteraction(dt, I) {
    const it = interactionFor();
    G.curIt = it;
    if (!it) { G.hold = null; hideProg(); show(G.els.prompt, false); return; }
    show(G.els.prompt, true);
    G.els.prompt.textContent = it.label;
    if (!I.isDown('e')) { G.hold = null; hideProg(); return; }
    if (!G.hold || G.hold.target !== it.target) G.hold = { target: it.target, kind: it.kind, t: 0, need: it.time };
    G.hold.t += dt;
    const f = Math.min(1, G.hold.t / G.hold.need);
    if (it.kind === 'lock' || it.kind === 'loot' || it.kind === 'term') G.noises.push({ x: G.player.x, z: G.player.z, r: it.kind === 'lock' ? 6 : 2, t: 0.2 });
    showProg(f, it.kind);
    if (f >= 1) { G.hold = null; hideProg(); completeInteraction(it); }
  }
  function showProg(f, kind) {
    show(G.els.prog, true);
    document.getElementById('hProgFill').style.width = Math.round(f * 100) + '%';
    document.getElementById('hProgTxt').textContent = kind === 'lock' ? 'picking the lock...' : kind === 'pick' ? 'lifting the keycard...' : 'working...';
  }
  function hideProg() { show(G.els.prog, false); }

  function updateCamera(dt, I) {
    if (I.dragDX || I.dragDY) {
      G.camYaw = G3.wrap(G.camYaw - I.dragDX * 0.006);
      G.camPitch = G3.clamp(G.camPitch + I.dragDY * 0.004, 0.15, 1.0);
    }
    const P = G.player;
    const tx = P.x, ty = 1.5, tz = P.z;
    const back = G.camDist;
    let cx = tx + Math.sin(G.camYaw) * Math.cos(G.camPitch) * back;
    let cy = ty + Math.sin(G.camPitch) * back;
    let cz = tz + Math.cos(G.camYaw) * Math.cos(G.camPitch) * back;
    // Pull the camera in when a wall is between it and the player.
    if (!G.level.los(tx, tz, cx, cz)) {
      for (let k = 1; k <= 20; k++) {
        const f = 1 - k / 20;
        const x = tx + (cx - tx) * f, z = tz + (cz - tz) * f;
        if (G.level.los(tx, tz, x, z)) { cx = x; cz = z; cy = ty + (cy - ty) * f; break; }
      }
    }
    const cam = G.app.camera;
    cam.position.set(G3.lerp(cam.position.x, cx, 0.25), G3.lerp(cam.position.y, Math.max(0.5, cy), 0.25), G3.lerp(cam.position.z, cz, 0.25));
    cam.lookAt(tx, ty + 0.2, tz);
  }

  function drawMini() {
    const g = G.minimap, lv = G.level;
    if (!lv) return;
    const S = 220, cs = S / Math.max(lv.w, lv.h);
    g.clearRect(0, 0, S, S);
    g.fillStyle = '#0a0d14'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
      const v = lv.at(x, y);
      if (v === 1) { g.fillStyle = '#3a404d'; g.fillRect(x * cs, y * cs, cs + 0.5, cs + 0.5); }
      else if (v === 2 || v === 3) { g.fillStyle = v === 3 ? '#8aa4d6' : '#c8903c'; g.fillRect(x * cs, y * cs, cs + 0.5, cs + 0.5); }
      else { g.fillStyle = lv.lightMap[lv.idx(x, y)] > 0.5 ? '#2c3442' : '#1a1f2a'; g.fillRect(x * cs, y * cs, cs + 0.5, cs + 0.5); }
    }
    const pt = (x, z) => [x / lv.S * cs, z / lv.S * cs];
    for (const l of G.loot) if (!l.taken) { const [px, pz] = pt(l.x, l.z); g.fillStyle = l.vault ? '#ffd23a' : '#c7a6ff'; g.fillRect(px - 2.5, pz - 2.5, 5, 5); }
    for (const t of G.terms) { const [px, pz] = pt(t.x, t.z); g.fillStyle = t.used ? '#7dff8a' : '#1ab4ff'; g.fillRect(px - 2, pz - 2, 4, 4); }
    for (const c of G.cams) { const [px, pz] = pt(c.x, c.z); g.fillStyle = c.on ? '#ff5b5b' : '#666'; g.beginPath(); g.arc(px, pz, 2.5, 0, G3.TAU); g.fill(); }
    for (const gd of G.guards) {
      if (!gd.alive) continue;
      const [px, pz] = pt(gd.x, gd.z);
      g.fillStyle = gd.state === HEIST.STATE.ALERT ? '#ff3b3b' : gd.state === HEIST.STATE.SUSPICIOUS ? '#ffd23a' : '#39e6c3';
      g.beginPath(); g.arc(px, pz, 3.5, 0, G3.TAU); g.fill();
    }
    if (G.dog) { const [dx, dz] = pt(G.dog.x, G.dog.z); g.fillStyle = '#c98a4b'; g.fillRect(dx - 3, dz - 3, 6, 6); }
    const [px, pz] = pt(G.player.x, G.player.z);
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(px, pz, 4, 0, G3.TAU); g.fill();
    g.strokeStyle = '#000'; g.lineWidth = 1.5; g.stroke();
    const ent = pt(lv.entrance.x, lv.entrance.z);
    g.fillStyle = '#7dff8a'; g.fillRect(ent[0] - 4, ent[1] - 4, 8, 8);
  }

  function updateHud() {
    const lv = G.level;
    const obj = G.loot.filter(l => !l.taken && !l.cash).length;
    const takenN = G.loot.filter(l => l.taken && !l.cash).length;
    const left = Math.max(0, G.limit - G.time);
    const mm = Math.floor(left / 60), ss = Math.floor(left % 60);
    document.getElementById('hTime').textContent = mm + ':' + (ss < 10 ? '0' : '') + ss;
    let objTxt = 'OBJECTIVE: ' + (G.keyCards ? '' : 'get the keycard, ') + (G.vaultOpen ? '' : 'open the vault, ') + 'take the art (' + takenN + ' taken, ' + obj + ' left), leave by the green exit';
    if (G.keyCards && G.vaultOpen && obj === 0 && takenN) objTxt = 'OBJECTIVE: all art taken. Get back to the green exit!';
    document.getElementById('hObj').innerHTML = objTxt.replace(/, $/, '');
    document.getElementById('hLoot').textContent = '$' + G.lootValue.toLocaleString();
    document.getElementById('hAlarm').innerHTML = G.alarm ? '<span style="color:#ff3b3b;font-weight:900">ALARM ON</span>' : '<span style="color:#7dff8a">quiet</span>';
    const offTxt = G.camsOff ? 'cameras off ' + Math.ceil(G.camsOffT) + 's' : '';
    if (G.alarm && G.dispatchMsgT === undefined) G.dispatchMsgT = 0;
    if (G.alarm) {
      const dmsg = HEIST.dispatch(G.alarmTime);
      if (dmsg && dmsg !== G.lastDispatch) { G.lastDispatch = dmsg; msg(dmsg, 3.5); }
    }
    document.getElementById('hCount').textContent = offTxt + (G.takedowns ? '  ·  takedowns ' + G.takedowns : '') + (G.alarm ? '  ·  reinforcements ' + G.reinforced : '') + '  ·  grade ' + HEIST.liveGrade(G.alarms, G.takedowns);
    // Detection: the strongest suspicion from any guard or camera.
    let det = 0;
    for (const g of G.guards) if (g.alive) det = Math.max(det, g.suspicion);
    for (const c of G.cams) if (c.on) det = Math.max(det, c.suspicion);
    if (G.dog) det = Math.max(det, G.dog.nose);
    G.detect = G3.damp(G.detect, det, 8, 1 / 60);
    document.getElementById('hDet').style.width = Math.round(G.detect * 100) + '%';
    document.getElementById('hHp').style.width = Math.max(0, Math.round(G.player.hp)) + '%';
    document.getElementById('hStance').textContent = 'EMP ' + G.emps + '  ·  smoke ' + (2 - (G.smokes || []).length) + (G.empT > 0 ? ' (active)' : '') + (G.disguiseT > 0 ? '  ·  COAT ' + Math.ceil(G.disguiseT) + 's' : '') + '  ·  ' + (G.player.sneak ? 'SNEAKING' : G.player.sprint ? 'SPRINTING (loud)' : 'walking') + '  ·  exposure ' + Math.round(G.player.exposure * 100) + '%';
  }

  G.update = function (dt) {
    if (!G.level) return;
    const I = G3.input;
    if (I.wasPressed('escape') && G.phase === 'play') { G.pause(); return; }
    if (G.phase === 'results') {
      G.resultsT -= dt;
      if (G.resultsT <= 0 && !G.resultsShown) showResults();
      return;
    }
    G.time += dt;
    if (G.camsOff) { G.camsOffT -= dt; if (G.camsOffT <= 0) { G.camsOff = false; for (const c of G.cams) if (!c.dead) { c.on = true; c.suspicion = 0; } } }
    if (G.phase === 'mini') {
      // A minigame has the input: keypad digits or the lockpick key.
      if (G.mini instanceof HEIST.Keypad) {
        G.mini.update(dt);
        for (const k of [1, 2, 3, 4]) if (I.wasPressed(String(k))) G.mini.press(k);
      } else if (G.mini) G.mini.update(dt, I.wasPressed('e'));
      G3.app.state = 'play';
      return;
    }
    updatePlayer(dt, I);
    // Noises last a moment, then fade.
    for (const n of G.noises) n.t -= dt;
    G.noises = G.noises.filter(n => n.t > 0);
    const ctx = {
      player: { x: G.player.x, z: G.player.z, exposure: G.player.exposure, moving: G.player.moving, sneak: G.player.sneak },
      level: G.level, noises: G.noises, raiseAlarm: raiseAlarm, shoot: shoot, caught: caught
    };
    // Silent takedowns (F) and distraction bottles (G).
    if (I.wasPressed('f') && G.phase === 'play') {
      const g = G.guards.find(q => HEIST.canTakedown(q, G.player));
      if (g) { HEIST.knockOut(g); G.takedowns++; msg('Silent takedown.', 1.6); G3.audio.tone(180, 0.1, 0.25, 'triangle'); }
    }
    if (I.wasPressed('x') && G.emps > 0 && G.phase === 'play') {
      G.emps--;
      HEIST.emp(G);
      msg('EMP! Lights, cameras and lasers are down.', 3);
    }
    if (G.empT > 0) G.empT -= dt;
    if (G.lightsOutT > 0) { G.lightsOutT -= dt; if (G.lightsOutT <= 0) for (const r of G.level.rooms) if (r.lampMat) r.lampMat.emissiveIntensity = r.lit ? 0.9 : 0.12; }
    if (G.ventT > 0) G.ventT -= dt;
    if (G.disguiseT > 0) G.disguiseT -= dt;
    if (G.hints) G.hints.update(G.time, t => msg(t, 4.5));
    // Shift change and the guard body checks.
    G.shiftT -= dt;
    if (!G.shiftWarned && G.shiftT < 10) { G.shiftWarned = true; msg('Shift change in 10 seconds.', 3); }
    if (G.shiftT <= 0) { HEIST.shiftChange(G.guards, G.level, G.level.entrance); G.shiftT = 100; G.shiftWarned = false; msg('Shift change: new patrol routes.', 2.5); }
    if (HEIST.checkBodies(G.guards) === 'found') msg('A guard found a body!', 2.5);
    HEIST.wakeGuards(G.guards, dt);
    if (I.wasPressed('v') && G.smokes && G.smokes.length < 2 && G.phase === 'play') {
      G.smokes.push(new HEIST.Smoke(G.scene, G.player.x, G.player.z));
      msg('Smoke canister out. Nobody sees into the cloud.', 2);
    }
    if (G.smokes) G.smokes = G.smokes.filter(s => s.update(dt, G.scene));
    if (I.wasPressed('g') && G.decoys.length < 2) {
      const P = G.player;
      G.decoys.push(new HEIST.Decoy(G.scene, P.x, P.z, Math.sin(P.h), Math.cos(P.h), G.level));
      msg('Bottle thrown.', 1.2);
    }
    for (const d of G.decoys) {
      const n = d.update(dt);
      if (n && n.dead) d.dead = true;
      else if (n) G.noises.push(n);
    }
    G.decoys = G.decoys.filter(d => !d.dead);
    // Lasers: a beam touch sets the alarm off. Cameras being hacked also switch the lasers off.
    if (G.lasers && G.lasers.update(dt, G.player, G.camsOff || G.empT > 0 || G.powerOut)) { raiseAlarm(null); msg('Laser tripped!', 2); }
    // Reinforcements: the longer the alarm runs, the more guards come in.
    if (G.alarm) {
      G.alarmTime += dt;
      G.reinforceT -= dt;
      if (G.reinforced < 4 && G.alarmTime > 30 && G.reinforceT <= 0) {
        G.reinforceT = 22;
        G.reinforced += 2;
        for (const g of HEIST.reinforce(G.level, G.scene, 2, { x: G.player.x, z: G.player.z })) G.guards.push(g);
        msg('Reinforcements are coming in!', 2.5);
      }
    }
    // Guard dog: tracks the player by smell and barks when it finds them.
    if (G.dog) {
      const dr = G.dog.update(dt, G.player, G.noises);
      if (dr.sound) { G.noises.push(dr.sound); drawGuardsTo(dr.sound.x, dr.sound.z, 18); }
      if (dr.caught) { bust('MAULED', 'The guard dog caught you.'); return; }
    }
    // Chatter when a guard starts to suspect something.
    if (!G.prevStates) G.prevStates = [];
    G.guards.forEach((g, i) => {
      const was = G.prevStates[i];
      if (g.state !== was && (g.state === HEIST.STATE.SUSPICIOUS || g.state === HEIST.STATE.ALERT) && G.msgT <= 0.3) msg(HEIST.radioLine(), 2.2);
      G.prevStates[i] = g.state;
    });
    for (const g of G.guards) g.update(dt, ctx);
    for (const c of G.cams) c.update(dt, ctx);
    // Guards catching you: "caught" is handled inside the chase code.
    updateInteraction(dt, I);
    if (G.alarm) G3.audio.wail(0.8, G.time, 650, 1000);
    if (G.msgT > 0) { G.msgT -= dt; if (G.msgT <= 0) show(G.els.msg, false); }
    if (G.time > G.limit) bust('OUT OF TIME', 'The police arrived before you got out.');
    updateHud();
    drawMini();
    updateCamera(dt, I);
    for (const l of G.loot) if (!l.taken) l.mesh.rotation.y += dt * 0.6;
    for (const t of G.terms) if (!t.used) t.screen.material.emissiveIntensity = 0.5 + Math.sin(G.time * 4) * 0.2;
    // Keep ceiling lamps in step with alarms (red when on).
    for (const r of G.level.rooms) if (r.lampMat) r.lampMat.emissive.setHex(G.alarm ? 0xff4444 : 0xfff0c0);
    G.resultsShown = false;
  };

  function showResults() {
    G.resultsShown = true;
    G3.app.state = 'results';
    const title = G.won ? 'HEIST COMPLETE' : G.endReason;
    document.getElementById('hResTitle').textContent = title;
    document.getElementById('hResText').textContent = G.resText || '';
    document.getElementById('hResScore').textContent = G.won ? 'Score ' + G.finalScore.toLocaleString() : (G.lootValue > 0 ? 'Loot kept ' + G.lootValue.toLocaleString() + ' (score)' : 'No score this time');
    document.getElementById('hNext').style.display = G.won && G.index < HEIST.LEVELS.length - 1 ? 'inline-block' : 'none';
    G3.ui.show(G.els.results, true);
    show(G.els.prompt, false);
    if (G.won) { G.saveBest(G.index, G.finalScore); G3.score(G.finalScore); }
    else if (G.lootValue > 0) G3.score(Math.round(G.lootValue));
    const best = G.bestScore(G.index);
    document.getElementById('hResScore').textContent += best ? '  ·  best $' + best.toLocaleString() : '';
  }

  G.pause = function () { G.phase = 'pause'; G3.app.state = 'paused'; G3.ui.show(G.els.pause, true); };
  G.resume = function () { G.phase = 'play'; G3.app.state = 'play'; G3.ui.show(G.els.pause, false); };
  G.toMenu = function () {
    G.phase = 'title'; G3.app.state = 'title';
    for (const el of [G.els.pause, G.els.results, G.els.brief]) G3.ui.show(el, false);
    G3.ui.show(G.els.title, true);
    const tl = document.getElementById('hLevels');
    if (tl) { const bests = HEIST.LEVELS.map(d => { const v = G.bestScore(HEIST.LEVELS.indexOf(d)); return d.name + ': ' + (v ? '$' + v.toLocaleString() : 'not yet'); }).join('   ·   '); tl.setAttribute('title', bests); }
    for (const el of [G.els.top, G.els.right, G.els.bottom, G.els.miniCv, G.els.prompt, G.els.prog, G.els.msg]) show(el, false);
  };

  // Title backdrop: a slow orbit over the first building.
  G.render = function (dt) {
    if (G.phase === 'title' && G.level) {
      G.titleA = (G.titleA || 0) + dt * 0.05;
      const e = G.level.entrance;
      const cam = G.app.camera;
      cam.position.set(e.x + Math.cos(G.titleA) * 55, 60, e.z + Math.sin(G.titleA) * 55);
      cam.lookAt(e.x, 0, e.z);
    }
  };

  G.boot = function () {
    G.app = G3.app.init({ sky: 0x070a12, fog: 0x070a12, fov: 64, far: 500, fogNear: 30, fogFar: 110, exposure: 0.9 });
    buildUI();
    // Leaving the tab pauses the heist, so the timer doesn't run while you're away.
    document.addEventListener('visibilitychange', () => { if (document.hidden && G.phase === 'play') G.pause(); });
    addEventListener('blur', () => { if (G.phase === 'play') G.pause(); });
    G.level = null;
    // Title backdrop: build the first level behind the menu.
    G.startTitleLevel();
    G.app.start(G.update, G.render);
    G.toMenu();
  };

  G.startTitleLevel = function () {
    clearScene();
    G.scene = G.app.scene;
    G.level = new HEIST.Level(HEIST.LEVELS[G.index], G.scene);
    G.scene.add(new THREE.HemisphereLight(0x9fb6e0, 0x20181a, 0.6));
    G.scene.background = new THREE.Color(0x070a12);
    G.guards = []; G.cams = []; G.loot = []; G.terms = [];
    G.player.x = G.level.entrance.x; G.player.z = G.level.entrance.z;
  };

  return G;
})();
