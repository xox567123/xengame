/* ==========================================================================
   VICE STREETS — extras.js
   Weather (rain that cuts tyre grip and dims the light), body armour, a gun
   shop where you spend cash on ammo, armour, grenades and weapons, and a
   police helicopter that appears at high wanted levels and pins the player
   with its spotlight.
   ========================================================================== */

/* -------------------------------------------------------------------------
   Weather: clear skies and rain showers. Rain reduces tyre grip.
   ------------------------------------------------------------------------- */
VS.weather = (function () {
  const WX = {
    rain: 0,         // 0 clear .. 1 downpour (smoothed)
    target: 0,
    grip: 1,
    timer: 180,      // seconds until the weather may change
    streaks: null
  };
  const COUNT = 1400, BOX = 46;

  WX.init = function (scene) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(COUNT * 6);
    const seeds = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
      seeds[i * 3] = Math.random() * BOX - BOX / 2;
      seeds[i * 3 + 1] = Math.random() * 30;
      seeds[i * 3 + 2] = Math.random() * BOX - BOX / 2;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xaec8ff, transparent: true, opacity: 0.35, depthWrite: false });
    const lines = new THREE.LineSegments(geo, mat);
    lines.frustumCulled = false;
    lines.visible = false;
    scene.add(lines);
    WX.streaks = { geo: geo, pos: pos, seeds: seeds, mat: mat, lines: lines, fall: 0 };
  };

  WX.update = function (dt, camPos) {
    WX.timer -= dt;
    if (WX.timer <= 0) {
      // Storms are not constant: pick a new target and how long it lasts.
      WX.target = VS.R() < 0.4 ? VS.rand(0.6, 1) : 0;
      WX.timer = VS.rand(90, 200);
    }
    WX.rain = VS.damp(WX.rain, WX.target, 0.35, dt);
    WX.grip = 1 - WX.rain * 0.28;
    if (VS.env) VS.env.rain = WX.rain;
    const s = WX.streaks;
    if (!s) return;
    s.lines.visible = WX.rain > 0.02;
    if (!s.lines.visible) return;
    // Streaks fall around the camera and wrap inside a box.
    s.fall += dt;
    const speed = 18 + WX.rain * 10;
    const n = Math.floor(COUNT * VS.clamp(WX.rain, 0.1, 1));
    const len = 0.9;
    const cx = camPos.x, cz = camPos.z;
    for (let i = 0; i < COUNT; i++) {
      const i3 = i * 3;
      let y = s.seeds[i3 + 1] - speed * s.fall * (0.8 + (i % 7) * 0.05);
      y = ((y % 30) + 30) % 30;
      const x = cx + ((s.seeds[i3] + BOX / 2) % BOX) - BOX / 2;
      const z = cz + ((s.seeds[i3 + 2] + BOX / 2) % BOX) - BOX / 2;
      const hidden = i >= n;
      const o = i * 6;
      const top = hidden ? -999 : y + 0.3;
      s.pos[o] = x; s.pos[o + 1] = top; s.pos[o + 2] = z;
      s.pos[o + 3] = x + 0.12; s.pos[o + 4] = top - len; s.pos[o + 5] = z + 0.12;
    }
    s.geo.attributes.position.needsUpdate = true;
    s.mat.opacity = 0.15 + WX.rain * 0.3;
  };

  return WX;
})();

/* -------------------------------------------------------------------------
   Armour: absorbs damage before health takes it. Bought at the gun shop.
   ------------------------------------------------------------------------- */
VS.armor = { value: 0, max: 100 };

/* -------------------------------------------------------------------------
   Gun shop: a counter on the corner of a block. Press E nearby to open it.
   ------------------------------------------------------------------------- */
VS.shop = (function () {
  const S = { isOpen: false, el: null, pos: null, nearT: 0 };
  const ITEMS = [
    { id: 'ammo', name: 'Ammo refill (all weapons)', price: 80 },
    { id: 'armor', name: 'Body armour (100)', price: 300 },
    { id: 'grenade', name: 'Grenades x2', price: 150 },
    { id: 'smg', name: 'SMG (buy)', price: 450, weapon: 'smg' },
    { id: 'shotgun', name: 'Shotgun', price: 350, weapon: 'shotgun' },
    { id: 'rifle', name: 'Rifle', price: 900, weapon: 'rifle' }
  ];
  const owned = { pistol: true };

  S.init = function (scene) {
    // Pick a block corner near the spawn for the shop.
    const W = VS.world;
    const bl = W.blocks[2 * W.N + 3];
    S.pos = { x: bl.x0 + 5, z: bl.z0 + 5 };
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 1.2), new THREE.MeshStandardMaterial({ color: 0x2b3a52, roughness: 0.5 }));
    counter.position.set(S.pos.x, 0.55, S.pos.z);
    counter.castShadow = true;
    scene.add(counter);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.1, 0.2), new THREE.MeshStandardMaterial({ color: 0xffd23a, emissive: 0x9a7a00, emissiveIntensity: 0.9 }));
    sign.position.set(S.pos.x, 4.2, S.pos.z);
    scene.add(sign);
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.6, 0.2), new THREE.MeshStandardMaterial({ color: 0x222 }));
    pole.position.set(S.pos.x, 2.0, S.pos.z);
    scene.add(pole);
    W.addCollider({ x0: S.pos.x - 1.6, x1: S.pos.x + 1.6, z0: S.pos.z - 0.6, z1: S.pos.z + 0.6, mask: VS.M_FOOT | VS.M_CAR | VS.M_BULLET, h: 1.2, kind: 'shop' });
    S.build();
  };

  S.build = function () {
    const el = document.createElement('div');
    el.className = 'vsScreen';
    el.id = 'vsShop';
    el.style.pointerEvents = 'auto';
    el.innerHTML = '<h1 style="font-size:54px">GUN SHOP</h1><p id="vsShopCash"></p><div id="vsShopList" style="display:flex;flex-direction:column;gap:8px;margin-top:8px"></div><button id="vsShopClose">LEAVE</button>';
    document.body.appendChild(el);
    S.el = el;
    document.getElementById('vsShopClose').addEventListener('click', e => { e.stopPropagation(); S.close(); });
    S.render();
  };

  S.render = function () {
    const list = document.getElementById('vsShopList');
    list.innerHTML = '';
    document.getElementById('vsShopCash').textContent = 'Cash: $' + Math.floor(VS.game.cash).toLocaleString();
    for (const it of ITEMS) {
      const b = document.createElement('button');
      const have = it.weapon && owned[it.weapon];
      b.style.margin = '0';
      b.style.fontSize = '17px';
      b.style.padding = '10px 18px';
      b.textContent = (have ? 'OWNED · ' : '') + it.name + '  —  $' + it.price;
      b.disabled = !!have || VS.game.cash < it.price;
      b.style.opacity = b.disabled ? '0.5' : '1';
      b.addEventListener('click', e => { e.stopPropagation(); S.buy(it); });
      list.appendChild(b);
    }
  };

  S.buy = function (it) {
    if (VS.game.cash < it.price) return;
    if (it.weapon && owned[it.weapon]) return;
    VS.game.cash -= it.price;
    VS.audio.cash();
    if (it.id === 'ammo') {
      for (const k of VS.combat.WEAPON_LIST) {
        const w = VS.combat.WEAPONS[k], a = VS.combat.ammoOf(k);
        a.reserve = w.reserve * 2;
      }
      VS.bus.emit('weapon', VS.combat.currentInfo());
      VS.toast('Ammo refilled.', 1500);
    } else if (it.id === 'armor') {
      VS.armor.value = VS.armor.max;
      VS.toast('Armour equipped.', 1500);
    } else if (it.id === 'grenade') {
      VS.combat.grenadeCount += 2;
      VS.bus.emit('grenades', { count: VS.combat.grenadeCount });
    } else if (it.weapon) {
      owned[it.weapon] = true;
      VS.combat.unlock(it.weapon);
      VS.combat.select(it.weapon);
      VS.toast(it.name + ' acquired.', 1800);
    }
    S.render();
  };

  S.openShop = function () {
    if (S.isOpen) return;
    S.isOpen = true;
    S.render();
    S.el.style.display = 'flex';
    VS.main.setState('shop');
  };
  S.closeShop = function () {
    if (!S.isOpen) return;
    S.isOpen = false;
    S.el.style.display = 'none';
    VS.main.setState('play');
  };

  // Called on a new run: the shop goes back to the pistol and no armour.
  S.reset = function () {
    for (const k in owned) owned[k] = k === 'pistol';
    VS.armor.value = 0;
    VS.combat.resetUnlocks();
  };

  S.update = function (dt, P) {
    if (!S.pos) return;
    const d = VS.dist(P.x, P.z, S.pos.x, S.pos.z);
    S.nearT = d < 4.5 && !P.car && !P.dead;
    if (S.nearT && !S.isOpen && VS.main.state === 'play') {
      VS.extrasHud.setPrompt('Press E to shop');
      if (VS.input.wasPressed('e')) S.openShop();
    } else if (!S.isOpen) {
      VS.extrasHud.setPrompt(null);
    }
    if (S.isOpen) VS.extrasHud.setPrompt(null);
  };

  return S;
})();

/* -------------------------------------------------------------------------
   Police helicopter: appears at 3+ stars, circles the player and lights them
   up. While it has the player in its spotlight, heat does not cool off.
   ------------------------------------------------------------------------- */
VS.heli = (function () {
  const HL = { mesh: null, rotor: null, spot: null, active: false, angle: 0, alt: 48, lightOn: false, thumpT: 0 };
  HL.init = function (scene) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 4.6, 12), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.5 }));
    body.rotation.x = Math.PI / 2;
    g.add(body);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.4, 5.2), new THREE.MeshStandardMaterial({ color: 0x1d2a48, roughness: 0.6 }));
    stripe.position.y = 0.2;
    g.add(stripe);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.9, 3.4), new THREE.MeshStandardMaterial({ color: 0xf2f2f2 }));
    tail.position.set(0, 0.7, -4.2);
    g.add(tail);
    const rotor = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.05, 0.4), new THREE.MeshStandardMaterial({ color: 0x222 }));
    rotor.add(blade);
    const blade2 = blade.clone(); blade2.rotation.y = Math.PI / 2; rotor.add(blade2);
    rotor.position.set(0, 2.0, 0);
    g.add(rotor);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    lamp.position.set(0, -1.1, 1.8);
    g.add(lamp);
    g.visible = false;
    scene.add(g);
    HL.mesh = g; HL.rotor = rotor; HL.lamp = lamp;
    HL.spot = new THREE.SpotLight(0xfff4d0, 0, 170, 0.2, 0.4, 1.2);
    HL.spot.castShadow = false;
    scene.add(HL.spot);
    scene.add(HL.spot.target);
  };

  HL.update = function (dt, P, stars) {
    if (!HL.mesh) return;
    const want = stars >= 3 && !P.dead;
    if (want && !HL.active) { HL.active = true; HL.mesh.visible = true; HL.angle = Math.random() * 6; VS.toast('Police helicopter overhead!', 2500); }
    if (!want && HL.active) { HL.active = false; HL.mesh.visible = false; HL.spot.intensity = 0; HL.lightOn = false; }
    if (!HL.active) return;
    HL.angle += dt * 0.25;
    const r = 55;
    const tx = P.x + Math.cos(HL.angle) * r, tz = P.z + Math.sin(HL.angle) * r;
    HL.mesh.position.x = VS.damp(HL.mesh.position.x, tx, 1.2, dt);
    HL.mesh.position.z = VS.damp(HL.mesh.position.z, tz, 1.2, dt);
    HL.mesh.position.y = HL.alt;
    HL.mesh.rotation.y = Math.atan2(P.x - HL.mesh.position.x, P.z - HL.mesh.position.z);
    HL.rotor.rotation.y += dt * 30;
    // Spotlight pins the player; a visible beam shows where they are.
    const pl = VS.player.pos();
    HL.spot.position.set(HL.mesh.position.x, HL.alt - 2, HL.mesh.position.z);
    HL.spot.target.position.set(pl.x, 0, pl.z);
    HL.spot.intensity = VS.env.night01 > 0.3 ? 2.6 : 0.6;
    HL.spot.distance = 170;
    HL.lightOn = true;
    VS.wanted.spotted = true;
    HL.thumpT -= dt;
    if (HL.thumpT <= 0) { HL.thumpT = 0.26; VS.audio.noise(0.18, 110, 0.6, 0.35, 'lowpass'); }
  };

  return HL;
})();

// Adds the armour bar and prompt to the HUD. Called once after the HUD is built.
VS.extrasHud = (function () {
  const X = {};
  X.init = function () {
    const st = document.createElement('style');
    st.textContent = '#vsArmor{left:16px;top:66px;width:240px}#vsArmorBar{height:8px;background:#0009;border:1px solid #fff6;border-radius:6px;overflow:hidden}#vsArmorFill{height:100%;width:0;background:linear-gradient(90deg,#2b6cff,#7fb2ff)}#vsPrompt{left:50%;bottom:200px;transform:translateX(-50%);font-size:18px;background:#000b;padding:6px 14px;border-radius:8px;font-family:Arial,system-ui,sans-serif;display:none}#vsRain{left:16px;top:108px;font-size:14px;font-family:Arial,system-ui,sans-serif;color:#9fc3ff}';
    document.head.appendChild(st);
    const root = document.getElementById('vsHud');
    const a = document.createElement('div');
    a.className = 'box'; a.id = 'vsArmor';
    a.innerHTML = '<div id="vsArmorBar"><div id="vsArmorFill"></div></div>';
    root.appendChild(a);
    const p = document.createElement('div');
    p.className = 'box'; p.id = 'vsPrompt';
    root.appendChild(p);
    const r = document.createElement('div');
    r.className = 'box'; r.id = 'vsRain';
    root.appendChild(r);
    X.armorFill = document.getElementById('vsArmorFill');
    X.armorBox = a;
    X.prompt = p;
    X.rain = r;
  };
  X.update = function () {
    if (!X.armorFill) return;
    X.armorFill.style.width = VS.armor.value + '%';
    X.armorBox.style.display = VS.armor.value > 0 ? 'block' : 'none';
    X.rain.textContent = VS.env && VS.env.rain > 0.3 ? 'Rain · tyres slipping' : '';
  };
  X.prompt = null;
  X.setPrompt = function (text) {
    if (!X.prompt) return;
    if (text) { X.prompt.textContent = text; X.prompt.style.display = 'block'; }
    else X.prompt.style.display = 'none';
  };
  return X;
})();

VS.hud.prompt = function (text) { VS.extrasHud.setPrompt(text); };
