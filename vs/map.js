/* ==========================================================================
   VICE STREETS — map.js
   Full city map (press M). Shows the streets, the gun shop, hospital,
   police station, the current mission, and your position and heading.
   Click the map to place an orange waypoint, click a waypoint to remove it.
   Waypoints also show on the radar, with the distance to the nearest one.
   ========================================================================== */

VS.map = (function () {
  const MP = {
    open: false,
    waypoints: [],     // {x, z}
    el: null, cv: null, g: null,
    size: 600,
    wpEl: null
  };

  MP.init = function () {
    const st = document.createElement('style');
    st.textContent = '#vsMapOv{position:fixed;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;background:rgba(5,8,14,.9);z-index:25;pointer-events:auto;font-family:Arial,system-ui,sans-serif;color:#fff}' +
      '#vsMapOv h2{font:900 34px Impact,Arial,sans-serif;letter-spacing:2px;margin:0 0 8px;color:#7dff8a}' +
      '#vsMapOv canvas{border:2px solid #fff5;border-radius:8px;cursor:crosshair;background:#0b0f18}' +
      '#vsMapOv .legend{font-size:14px;color:#cfd8e6;margin-top:8px;display:flex;gap:16px;flex-wrap:wrap;justify-content:center}' +
      '#vsMapOv button{margin-top:10px;padding:10px 22px;font:900 16px Impact,Arial,sans-serif;background:#39e6c3;color:#06201a;border:0;border-radius:8px;cursor:pointer;margin-left:6px;margin-right:6px}' +
      '#vsWp{left:16px;top:150px;font-family:Arial,system-ui,sans-serif;font-size:15px;color:#ff9a3a;text-shadow:0 2px 6px #000;position:fixed;pointer-events:none;z-index:4}';
    document.head.appendChild(st);
    const ov = document.createElement('div');
    ov.id = 'vsMapOv';
    ov.innerHTML = '<h2>CITY MAP</h2><canvas id="vsMapCv"></canvas>' +
      '<div class="legend"><span style="color:#ffd23a">■ Gun shop</span><span style="color:#ff5555">+ Hospital</span><span style="color:#5a8bff">■ Police station</span><span style="color:#7dff8a">● Mission</span><span style="color:#ff9a3a">● Waypoint (click to add or remove)</span><span>▲ You</span></div>' +
      '<div><button id="vsMapClear">Clear waypoints</button><button id="vsMapClose">Close (M)</button></div>';
    document.body.appendChild(ov);
    MP.el = ov;
    MP.cv = document.getElementById('vsMapCv');
    MP.g = MP.cv.getContext('2d');
    MP.resize();
    addEventListener('resize', MP.resize);
    MP.cv.addEventListener('mousedown', e => {
      e.stopPropagation();
      const r = MP.cv.getBoundingClientRect();
      const mx = (e.clientX - r.left) * (MP.size / r.width), my = (e.clientY - r.top) * (MP.size / r.height);
      const w = MP.toWorld(mx, my);
      // Remove a nearby waypoint, otherwise add one.
      let near = -1;
      for (let i = 0; i < MP.waypoints.length; i++) {
        const p = MP.toScreen(MP.waypoints[i].x, MP.waypoints[i].z);
        if (Math.hypot(p.x - mx, p.y - my) < 12) { near = i; break; }
      }
      if (near >= 0) MP.waypoints.splice(near, 1);
      else MP.waypoints.push(w);
    });
    document.getElementById('vsMapClose').addEventListener('click', e => { e.stopPropagation(); MP.close(); });
    document.getElementById('vsMapClear').addEventListener('click', e => { e.stopPropagation(); MP.waypoints.length = 0; });
    // Distance to the nearest waypoint, shown on the left side of the HUD.
    const wp = document.createElement('div');
    wp.id = 'vsWp';
    wp.style.display = 'none';
    document.body.appendChild(wp);
    MP.wpEl = wp;
  };

  MP.resize = function () {
    if (!MP.cv) return;
    MP.size = Math.floor(Math.min(innerWidth * 0.92, innerHeight * 0.7, 720));
    MP.cv.width = MP.size;
    MP.cv.height = MP.size;
    MP.cv.style.width = MP.size + 'px';
    MP.cv.style.height = MP.size + 'px';
  };

  // World <-> map coordinates. The city image covers (SIZE + P) metres from -HR.
  MP.scale = () => MP.size / (VS.world.SIZE + VS.world.P);
  MP.toScreen = (x, z) => ({ x: (x + VS.world.HR) * MP.scale(), y: (z + VS.world.HR) * MP.scale() });
  MP.toWorld = (sx, sy) => ({ x: sx / MP.scale() - VS.world.HR, z: sy / MP.scale() - VS.world.HR });

  MP.toggle = function () {
    if (MP.open) MP.close(); else MP.openMap();
  };
  MP.openMap = function () {
    if (VS.main.state !== 'play' || MP.open) return;
    MP.open = true;
    MP.resize();
    MP.el.style.display = 'flex';
    VS.main.setState('map');
  };
  MP.close = function () {
    if (!MP.open) return;
    MP.open = false;
    MP.el.style.display = 'none';
    VS.main.setState('play');
  };

  // Draws one frame of the map (called while it is open).
  function drawMap() {
    const g = MP.g, S = MP.size, k = MP.scale(), P = VS.player;
    g.clearRect(0, 0, S, S);
    g.drawImage(VS.world.minimapCanvas, 0, 0, S, S);
    // Shops and buildings of interest.
    if (VS.shop && VS.shop.pos) {
      const s = MP.toScreen(VS.shop.pos.x, VS.shop.pos.z);
      g.fillStyle = '#ffd23a'; g.fillRect(s.x - 7, s.y - 7, 14, 14);
      g.fillStyle = '#000'; g.font = 'bold 11px Arial'; g.textAlign = 'center'; g.fillText('G', s.x, s.y + 4);
    }
    const hos = VS.world.hospital, pol = VS.world.policeStation;
    const h = MP.toScreen(hos.x, hos.z);
    g.fillStyle = '#ff5555'; g.fillRect(h.x - 3, h.y - 8, 6, 16); g.fillRect(h.x - 8, h.y - 3, 16, 6);
    const p = MP.toScreen(pol.x, pol.z);
    g.fillStyle = '#5a8bff'; g.fillRect(p.x - 7, p.y - 7, 14, 14);
    g.fillStyle = '#fff'; g.font = 'bold 11px Arial'; g.fillText('P', p.x, p.y + 4);
    // Current mission.
    const m = VS.missions && VS.missions.active;
    if (m && m.data) {
      const d = m.data;
      const t = d.point || (d.checkpoints && d.checkpoints[d.idx]) || (d.target && !d.target.dead ? d.target : null);
      if (t) { const q = MP.toScreen(t.x, t.z); g.fillStyle = '#7dff8a'; g.beginPath(); g.arc(q.x, q.y, 6, 0, Math.PI * 2); g.fill(); }
    }
    // Orange waypoints, numbered.
    MP.waypoints.forEach((w, i) => {
      const q = MP.toScreen(w.x, w.z);
      g.fillStyle = '#ff8c1a';
      g.beginPath(); g.arc(q.x, q.y, 7, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#000'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#000'; g.font = 'bold 10px Arial'; g.textAlign = 'center'; g.fillText(String(i + 1), q.x, q.y + 3.5);
    });
    // Player: an arrow pointing where you face.
    const q = MP.toScreen(P.x, P.z);
    const hd = Math.atan2(-Math.sin(P.camYaw), -Math.cos(P.camYaw));
    g.save();
    g.translate(q.x, q.y);
    g.rotate(-hd + Math.PI);
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -12); g.lineTo(8, 9); g.lineTo(0, 5); g.lineTo(-8, 9); g.closePath(); g.fill(); g.stroke();
    g.restore();
    // Scale marker.
    g.fillStyle = '#cfd8e6'; g.font = '12px Arial'; g.textAlign = 'left';
    g.fillText('100 m', 12, S - 12); g.fillRect(12, S - 22, 100 * k, 3);
  }

  MP.update = function (dt) {
    if (VS.input.wasPressed('m') && (VS.main.state === 'play' || VS.main.state === 'map')) MP.toggle();
    if (MP.open) {
      drawMap();
    }
    // Waypoint distance for the HUD.
    if (MP.wpEl) {
      if (MP.waypoints.length && VS.main.state === 'play') {
        const P = VS.player;
        let best = 1e9;
        for (const w of MP.waypoints) best = Math.min(best, VS.dist(P.x, P.z, w.x, w.z));
        MP.wpEl.style.display = 'block';
        MP.wpEl.textContent = 'WAYPOINT ' + Math.round(best) + ' m  (' + MP.waypoints.length + ' set)';
      } else MP.wpEl.style.display = 'none';
    }
  };

  return MP;
})();
