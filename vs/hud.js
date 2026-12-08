/* ==========================================================================
   VICE STREETS — hud.js
   All on-screen interface: health, money, wanted stars, weapon and ammo,
   speedometer, rotating radar minimap, mission panel, notifications, damage
   vignette, crosshair, and the title, pause, busted and wasted screens.
   ========================================================================== */

VS.hud = (function () {
  const H = {};
  let root, els = {};
  const mapSize = 220;

  const CSS = `
    #vsHud{position:fixed;inset:0;pointer-events:none;font-family:Impact,'Arial Narrow',Arial,sans-serif;color:#fff;text-shadow:0 2px 6px #000;user-select:none}
    #vsHud .box{position:absolute}
    #vsVig{position:fixed;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 55%,rgba(160,0,0,.75) 100%);opacity:0;transition:opacity .25s}
    #vsHealth{left:16px;top:16px;width:240px}
    #vsHealthBar{height:14px;background:#0009;border:2px solid #fff9;border-radius:8px;overflow:hidden}
    #vsHealthFill{height:100%;width:100%;background:linear-gradient(90deg,#b00,#f55);transition:width .2s}
    #vsCash{left:16px;top:44px;font-size:30px;color:#7dff8a;letter-spacing:1px}
    #vsWanted{right:16px;top:14px;font-size:24px;color:#ffd23a;text-align:right}
    #vsClock{right:16px;top:50px;font-size:20px;color:#cfd8e6;text-align:right}
    #vsWeapon{left:16px;bottom:16px;font-size:26px;text-align:left}
    #vsWeapon small{display:block;font-size:14px;color:#cfd8e6;margin-top:2px}
    #vsMapWrap{right:16px;bottom:16px;width:${mapSize}px;height:${mapSize}px;border-radius:50%;overflow:hidden;border:3px solid #fff9;background:#111;box-shadow:0 4px 14px #000a}
    #vsMapWrap canvas{display:block}
    #vsSpeed{right:16px;bottom:${mapSize + 26}px;font-size:26px;text-align:right}
    #vsSpeed small{font-size:14px;color:#cfd8e6}
    #vsMission{left:50%;top:12px;transform:translateX(-50%);text-align:center;min-width:320px;background:#0009;padding:8px 16px;border-radius:10px;border:1px solid #fff3}
    #vsMission .t{font-size:22px;color:#7dff8a}
    #vsMission .x{font-size:15px;color:#e6edf8;font-family:Arial,system-ui,sans-serif;margin-top:2px}
    #vsMission .p{font-size:14px;color:#ffd23a;margin-top:3px;font-family:Arial,system-ui,sans-serif}
    #vsNotes{left:16px;top:84px;width:300px}
    #vsNotes div{background:#0009;border-left:3px solid #7dff8a;padding:5px 10px;margin-bottom:6px;font-size:16px;font-family:Arial,system-ui,sans-serif;animation:vsIn .25s ease-out}
    #vsToast{left:50%;bottom:120px;transform:translateX(-50%);font-size:20px;background:#000c;padding:8px 18px;border-radius:8px;white-space:nowrap;font-family:Arial,system-ui,sans-serif;display:none}
    #vsCross{left:50%;top:50%;width:14px;height:14px;margin:-7px 0 0 -7px}
    #vsCross:before,#vsCross:after{content:'';position:absolute;background:#fffc;box-shadow:0 0 3px #000}
    #vsCross:before{left:6px;top:0;width:2px;height:14px}
    #vsCross:after{left:0;top:6px;width:14px;height:2px}
    #vsHit{left:50%;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;opacity:0;transition:opacity .15s}
    #vsHit:before,#vsHit:after{content:'';position:absolute;background:#ff4d4d;transform-origin:center}
    #vsHit:before{left:12px;top:0;width:2px;height:26px;transform:rotate(45deg)}
    #vsHit:after{left:0;top:12px;width:26px;height:2px;transform:rotate(45deg)}
    #vsGrenade{left:16px;bottom:78px;font-size:16px;font-family:Arial,system-ui,sans-serif;color:#cfd8e6}
    @keyframes vsIn{from{opacity:0;transform:translateX(-12px)}to{opacity:1;transform:none}}
    .vsScreen{position:fixed;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;text-align:center;background:rgba(5,8,14,.84);pointer-events:auto;font-family:Arial,system-ui,sans-serif;z-index:20}
    .vsScreen h1{font:900 76px Impact,'Arial Narrow',Arial,sans-serif;margin:0;letter-spacing:3px;background:linear-gradient(90deg,#7dff8a,#39e6c3,#ffd23a);-webkit-background-clip:text;background-clip:text;color:transparent}
    .vsScreen h2{font:900 46px Impact,Arial,sans-serif;margin:0 0 8px;color:#ff4d6d}
    .vsScreen p{font-size:17px;color:#cfd8e6;max-width:640px;line-height:1.5;margin:6px 16px}
    .vsScreen .keys{display:grid;grid-template-columns:auto auto;gap:4px 22px;text-align:left;margin:16px 0;font-size:15px;color:#e6edf8}
    .vsScreen .keys b{color:#ffd23a}
    .vsScreen button{margin-top:18px;padding:14px 34px;font:900 20px Impact,Arial,sans-serif;letter-spacing:1px;background:#39e6c3;color:#06201a;border:0;border-radius:10px;cursor:pointer;box-shadow:0 6px 0 #1a8f7a}
    .vsScreen button:active{transform:translateY(3px);box-shadow:0 3px 0 #1a8f7a}
    .vsScreen .sub{font-size:14px;color:#8da0c0;margin-top:12px}
    .vsScreen .stat{font:900 34px Impact,Arial,sans-serif;color:#7dff8a;margin:10px 0}
  `;

  H.init = function () {
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
    root = document.createElement('div');
    root.id = 'vsHud';
    root.innerHTML = `
      <div class="box" id="vsHealth"><div id="vsHealthBar"><div id="vsHealthFill"></div></div></div>
      <div class="box" id="vsCash">$0</div>
      <div class="box" id="vsWanted"></div>
      <div class="box" id="vsClock"></div>
      <div class="box" id="vsWeapon"></div>
      <div class="box" id="vsGrenade"></div>
      <div class="box" id="vsMission"><div class="t"></div><div class="x"></div><div class="p"></div></div>
      <div class="box" id="vsNotes"></div>
      <div class="box" id="vsToast"></div>
      <div class="box" id="vsSpeed"></div>
      <div class="box" id="vsMapWrap"><canvas id="vsMap" width="${mapSize * 2}" height="${mapSize * 2}" style="width:${mapSize}px;height:${mapSize}px"></canvas></div>
      <div class="box" id="vsCross"></div>
      <div class="box" id="vsHit"></div>
    `;
    document.body.appendChild(root);
    const vig = document.createElement('div');
    vig.id = 'vsVig';
    document.body.appendChild(vig);
    els = {
      hpFill: document.getElementById('vsHealthFill'),
      cash: document.getElementById('vsCash'),
      wanted: document.getElementById('vsWanted'),
      clock: document.getElementById('vsClock'),
      weapon: document.getElementById('vsWeapon'),
      grenade: document.getElementById('vsGrenade'),
      mission: document.getElementById('vsMission'),
      notes: document.getElementById('vsNotes'),
      toast: document.getElementById('vsToast'),
      speed: document.getElementById('vsSpeed'),
      map: document.getElementById('vsMap').getContext('2d'),
      hit: document.getElementById('vsHit'),
      vig: vig
    };
    H.buildScreens();
    VS.bus.on('toast', d => showToast(d.text, d.ms));
    VS.bus.on('notify', d => notify(d.text, d.color));
    VS.bus.on('weapon', d => { H.weaponState = d; });
    VS.bus.on('grenades', d => { H.grenades = d.count; });
    VS.bus.on('mission', d => { H.mission = d; });
    VS.bus.on('wanted', d => { H.stars = d.stars; });
    VS.bus.on('cash', d => notify('+$' + d.amount, '#7dff8a'));
    VS.bus.on('carDamage', () => flashHit());
    VS.bus.on('playerHurt', () => { H.hurtFlash = 1; });
    VS.bus.on('busted', d => H.showBusted(d.loss));
    VS.bus.on('playerDied', () => { H.deathT = 0; });
  };

  function showToast(text, ms) {
    els.toast.textContent = text;
    els.toast.style.display = 'block';
    clearTimeout(showToast.t);
    showToast.t = setTimeout(() => { els.toast.style.display = 'none'; }, ms || 2500);
  }
  function notify(text, color) {
    const d = document.createElement('div');
    d.textContent = text;
    if (color) d.style.borderLeftColor = color;
    els.notes.appendChild(d);
    while (els.notes.children.length > 5) els.notes.removeChild(els.notes.firstChild);
    setTimeout(() => { if (d.parentNode) d.parentNode.removeChild(d); }, 2600);
  }
  function flashHit() {
    els.hit.style.opacity = '1';
    clearTimeout(flashHit.t);
    flashHit.t = setTimeout(() => { els.hit.style.opacity = '0'; }, 120);
  }
  H.flashHit = flashHit;

  /* ---------------- screens ---------------- */
  H.buildScreens = function () {
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div class="vsScreen" id="vsTitle" style="display:flex">
        <h1>VICE STREETS</h1>
        <p>A sprawling, open city after dark. Steal cars, dodge the police, take on contracts and build your fortune.</p>
        <div class="keys">
          <div><b>W A S D</b></div><div>Walk, or drive the car</div>
          <div><b>Mouse</b></div><div>Look (click the game to lock the mouse)</div>
          <div><b>V</b></div><div>Switch first / third person</div>
          <div><b>C</b></div><div>Crouch (on foot)</div>
          <div><b>Q</b></div><div>Melee strike</div>
          <div><b>Right click</b></div><div>Aim down sights</div>
          <div><b>Left click / F</b></div><div>Shoot</div>
          <div><b>1 2 3 4</b></div><div>Pistol, SMG, shotgun, rifle</div>
          <div><b>R</b></div><div>Reload</div>
          <div><b>G</b></div><div>Throw grenade</div>
          <div><b>E</b></div><div>Enter or exit a car</div>
          <div><b>H</b></div><div>Horn</div>
          <div><b>Shift / Space</b></div><div>Sprint / jump (on foot), handbrake (in car)</div>
          <div><b>Esc</b></div><div>Pause</div>
        </div>
        <button id="vsStart">START</button>
        <div class="sub">Clicking start turns on sound. Progress resets when you leave the page.</div>
      </div>
      <div class="vsScreen" id="vsPause">
        <h1 style="font-size:60px">PAUSED</h1>
        <button id="vsResume">RESUME</button>
      </div>
      <div class="vsScreen" id="vsDead">
        <h2>WASTED</h2>
        <p id="vsDeadTxt"></p>
        <div class="stat" id="vsDeadCash"></div>
        <button id="vsRespawn">RESPAWN AT HOSPITAL</button>
      </div>
      <div class="vsScreen" id="vsBust">
        <h2>BUSTED</h2>
        <p id="vsBustTxt"></p>
        <button id="vsBustOk">CONTINUE</button>
      </div>`;
    document.body.appendChild(wrap);
    H.screens = {
      title: document.getElementById('vsTitle'),
      pause: document.getElementById('vsPause'),
      dead: document.getElementById('vsDead'),
      bust: document.getElementById('vsBust')
    };
  };

  H.show = function (name, on) {
    const el = H.screens[name];
    if (el) el.style.display = on ? 'flex' : 'none';
  };
  H.showDead = function (cashLoss, cash) {
    document.getElementById('vsDeadTxt').textContent = 'Medics patched you up. You lost $' + cashLoss.toLocaleString() + ' to hospital bills.';
    document.getElementById('vsDeadCash').textContent = 'Cash: $' + Math.floor(cash).toLocaleString();
    H.show('dead', true);
  };
  H.showBusted = function (loss) {
    document.getElementById('vsBustTxt').textContent = 'You were arrested and booked. Bail cost $' + loss.toLocaleString() + '. Wanted level cleared.';
    H.show('bust', true);
    H.bustT = 0;
  };

  /* ---------------- per-frame ---------------- */
  H.update = function (dt, state) {
    const P = VS.player;
    // Health and damage vignette.
    els.hpFill.style.width = Math.max(0, P.hp) + '%';
    const low = P.hp < 35 ? 0.35 : 0;
    H.hurtFlash = Math.max(0, (H.hurtFlash || 0) - dt * 2.5);
    els.vig.style.opacity = String(Math.max(low, H.hurtFlash * 0.7));
    // Money.
    els.cash.textContent = '$' + Math.floor(VS.game.cash).toLocaleString();
    // Wanted stars.
    const st = H.stars || 0;
    els.wanted.textContent = st ? '★'.repeat(st) + '☆'.repeat(5 - st) : '';
    // Clock in 12-hour format.
    const hr = VS.env.hour;
    const hh = Math.floor(hr), mm = Math.floor((hr - hh) * 60);
    const h12 = ((hh + 11) % 12) + 1;
    els.clock.textContent = h12 + ':' + (mm < 10 ? '0' : '') + mm + (hh < 12 ? ' AM' : ' PM');
    // Weapon.
    const w = H.weaponState;
    if (w) els.weapon.innerHTML = w.name + '<small>' + w.mag + ' / ' + w.reserve + '</small>';
    els.grenade.textContent = H.grenades !== undefined ? 'Grenades: ' + H.grenades : '';
    // Speed.
    if (P.car) {
      const kmh = Math.round(Math.abs(P.car.vx) * 3.6);
      els.speed.innerHTML = kmh + ' km/h<br><small>GEAR ' + P.car.gear + '</small>';
    } else {
      els.speed.innerHTML = '<small>ON FOOT</small>';
    }
    // Mission panel.
    const m = H.mission;
    if (m && m.status === 'active') {
      els.mission.style.display = 'block';
      els.mission.children[0].textContent = m.title + '  ·  ' + Math.ceil(m.timeLeft) + 's';
      els.mission.children[1].textContent = m.text;
      els.mission.children[2].textContent = m.progress || '';
    } else {
      els.mission.style.display = 'none';
    }
    // Radar.
    drawMap(P);
  };

  function drawMap(P) {
    const g = els.map;
    const S = mapSize * 2;
    const k = VS.world.minimapScale;
    const HR = VS.world.HR;
    const cx = S / 2, cy = S / 2;
    g.save();
    g.clearRect(0, 0, S, S);
    g.beginPath();
    g.arc(cx, cy, S / 2, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = '#18202c';
    g.fillRect(0, 0, S, S);
    const zoom = 2.2;
    g.translate(cx, cy);
    g.rotate(Math.PI + P.h);
    g.scale(zoom, zoom);
    const pxImg = (P.x + HR) * k, pzImg = (P.z + HR) * k;
    g.drawImage(VS.world.minimapCanvas, -pxImg, -pzImg);
    // Entities: positions relative to the player, in map pixels.
    const rel = (x, z) => [(x - P.x) * k, (z - P.z) * k];
    for (const c of VS.vehicles.list) {
      if (c.dead) continue;
      if (c.kind !== 'npc' && c.kind !== 'police' && c.kind !== 'player') continue;
      const [rx, rz] = rel(c.x, c.z);
      g.fillStyle = c.kind === 'police' ? '#5a8bff' : '#ffd23a';
      g.fillRect(rx - 1.6, rz - 1.6, 3.2, 3.2);
    }
    for (const cop of VS.human.cops) {
      if (cop.dead) continue;
      const [rx, rz] = rel(cop.x, cop.z);
      g.fillStyle = '#4da3ff';
      g.beginPath(); g.arc(rx, rz, 2.2, 0, Math.PI * 2); g.fill();
    }
    if (VS.missions.active && VS.missions.active.data) {
      const d = VS.missions.active.data;
      const tgt = d.point || (d.checkpoints && d.checkpoints[d.idx]) || (d.target && !d.target.dead ? d.target : null) || (d.bags && d.bags.find(b => VS.pickups.list.indexOf(b) >= 0));
      if (tgt) {
        const [rx, rz] = rel(tgt.x, tgt.z);
        g.fillStyle = '#7dff8a';
        g.beginPath(); g.arc(rx, rz, 3.4, 0, Math.PI * 2); g.fill();
      }
    }
    // Shop and waypoints on the radar.
    if (VS.shop && VS.shop.pos) { const [sx, sz] = rel(VS.shop.pos.x, VS.shop.pos.z); g.fillStyle = '#ffd23a'; g.fillRect(sx - 3, sz - 3, 6, 6); }
    for (const w of (VS.map ? VS.map.waypoints : [])) { const [wx, wz] = rel(w.x, w.z); g.fillStyle = '#ff8c1a'; g.beginPath(); g.arc(wx, wz, 4, 0, Math.PI * 2); g.fill(); }
    g.restore();
    // Player arrow in the centre, always pointing up.
    g.save();
    g.translate(cx, cy);
    g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(0, -12); g.lineTo(8, 9); g.lineTo(0, 5); g.lineTo(-8, 9); g.closePath(); g.fill();
    g.restore();
  }

  H.reset = function () {
    H.weaponState = null;
    H.mission = null;
    H.stars = 0;
    H.grenades = undefined;
    els.notes.innerHTML = '';
  };

  return H;
})();
