/* ==========================================================================
   VICE STREETS — guns.js
   The weapon viewmodels and animations ported from Dead Wave (deadwave.html):
   pistol, AR-15 style rifle with red dot, pump shotgun, arming sword and
   combat knife. Each has its own hands, reload and cycling animations,
   recoil spring, aim-down-sights blend, sprint pose, bob, sway, landing dip
   and muzzle flash. Also the firing cadence, reloading, melee swings and
   the weapon draw/lower transitions.

   Bullets and damage are resolved by combat.js (VS.combat.fireGun); this
   file owns how the weapon looks, moves and when it fires.
   ========================================================================== */

VS.guns = (function () {
  const TAU = Math.PI * 2;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const sm = t => t * t * (3 - 2 * t);
  const seg = (t, a, b) => sm(clamp((t - a) / (b - a)));
  const lerp = (a, b, t) => a + (b - a) * t;
  const lv = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const V = THREE.Vector3;
  const R = Math.random;

  /* ---------------- textures and materials (from Dead Wave) ---------------- */
  function texN(n, fn, rep = 1) {
    const c = document.createElement('canvas'); c.width = c.height = n;
    const g = c.getContext('2d'); fn(g, n);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep);
    return t;
  }
  const stip = texN(64, (g, n) => { g.fillStyle = '#808080'; g.fillRect(0, 0, n, n); for (let i = 0; i < 1100; i++) { const v = R() * 255 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(R() * n, R() * n, 2, 2); } }, 3);
  const wrapT = texN(64, (g, n) => { g.fillStyle = '#4a2e1c'; g.fillRect(0, 0, n, n); g.strokeStyle = '#1c100a'; g.lineWidth = 5; for (let i = -n; i < n * 2; i += 14) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + n * .6, n); g.stroke(); } }, 2);
  const brushed = texN(128, (g, n) => { g.fillStyle = '#888'; g.fillRect(0, 0, n, n); for (let i = 0; i < 400; i++) { const v = 110 + R() * 60 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, R() * n, n, 1); } });
  const woodT = texN(128, (g, n) => { g.fillStyle = '#5b3a21'; g.fillRect(0, 0, n, n); for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${25 + R() * 30 | 0},${12 + R() * 14 | 0},6,.55)`; g.lineWidth = 1 + R() * 2; g.beginPath(); const y = R() * n; g.moveTo(0, y); g.bezierCurveTo(n * .3, y + R() * 8 - 4, n * .6, y + R() * 8 - 4, n, y + R() * 6 - 3); g.stroke(); } });
  const SM = (c, m, r, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, metalness: m, roughness: r }, o));
  const M = {
    steel: SM(0x34373c, .55, .38, { roughnessMap: brushed }), poly: SM(0x17181b, .05, .78, { bumpMap: stip, bumpScale: .0012 }),
    barrel: SM(0x9a9ea3, .6, .3), brass: SM(0xd4a84a, .6, .3), blade: SM(0xc8ced6, .55, .22, { roughnessMap: brushed }),
    fuller: SM(0x7f878f, .55, .3), guard: SM(0x9a7a40, .55, .35), leather: SM(0xffffff, 0, .85, { map: wrapT, bumpMap: wrapT, bumpScale: .002 }),
    glove: SM(0x2a2826, 0, .92, { bumpMap: stip, bumpScale: .0008 }), knuckle: SM(0x1a1918, .1, .6),
    sleeve: SM(0x3d4734, 0, .95), cuff: SM(0x2c3326, 0, .95),
    black: new THREE.MeshBasicMaterial({ color: 0x000000 }), tritium: new THREE.MeshBasicMaterial({ color: 0x8dff9a }),
    wood: SM(0xffffff, 0, .55, { map: woodT, bumpMap: woodT, bumpScale: .0012 }), hull: SM(0xa01c16, .05, .45),
    lens: new THREE.MeshBasicMaterial({ color: 0x0c1820 }), reddot: new THREE.MeshBasicMaterial({ color: 0xff2a20 }),
    bead: new THREE.MeshBasicMaterial({ color: 0xfff2c0 })
  };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const C = (r1, r2, h, s = 12) => new THREE.CylinderGeometry(r1, r2, h, s);
  const mk = (geo, m, parent, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); parent && parent.add(o); return o; };
  function forearm(parent, x, y, z, dx, dy, dz, len = .55) {
    const g = new THREE.Group(); g.position.set(x, y, z);
    g.quaternion.setFromUnitVectors(new V(0, 0, 1), new V(dx, dy, dz).normalize());
    mk(C(.027, .03, .07, 12).rotateX(Math.PI / 2).translate(0, 0, .025), M.glove, g);
    mk(C(.037, .037, .05, 12).rotateX(Math.PI / 2).translate(0, 0, .075), M.cuff, g);
    mk(C(.036, .046, len, 12).rotateX(Math.PI / 2).translate(0, 0, .1 + len / 2), M.sleeve, g);
    parent.add(g); return g;
  }
  // Right hand wrapped around a pistol-style grip.
  function rHand(gripG, gun, tx, ty, tz) {
    mk(B(.024, .082, .07), M.glove, gripG, .025, -.056, .006);
    for (let i = 0; i < 3; i++) { mk(B(.052, .021, .024), M.glove, gripG, .002, -.04 - i * .024, -.034); mk(B(.012, .019, .006), M.knuckle, gripG, .022, -.04 - i * .024, -.047); }
    mk(B(.012, .065, .02), M.glove, gripG, -.022, -.064, -.02);
    mk(B(.012, .013, .04), M.glove, gun, tx, ty, tz, 0, .25, 0);
    forearm(gripG, .024, -.085, .045, .35, -.45, 1, .55);
  }
  // Left hand cupping a handguard or pump from below.
  function lHandFore() {
    const g = new THREE.Group();
    mk(B(.05, .022, .085), M.glove, g, 0, 0, 0); mk(B(.018, .05, .08), M.glove, g, .03, .022, 0);
    for (let i = 0; i < 4; i++) mk(B(.006, .012, .016), M.knuckle, g, .04, .04, -.03 + i * .02);
    mk(B(.016, .016, .07), M.glove, g, -.03, .022, -.01);
    forearm(g, -.01, -.012, .04, -.45, -.6, 1, .6);
    return g;
  }
  const flashTex = texN(64, (g, n) => {
    g.translate(32, 32);
    for (let i = 0; i < 7; i++) { g.rotate(TAU / 7); g.fillStyle = 'rgba(255,190,80,.55)'; g.beginPath(); g.moveTo(-3, 0); g.lineTo(0, -31); g.lineTo(3, 0); g.fill(); }
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 30);
    gr.addColorStop(0, 'rgba(255,255,235,1)'); gr.addColorStop(.3, 'rgba(255,200,90,.9)'); gr.addColorStop(1, 'rgba(255,120,20,0)');
    g.fillStyle = gr; g.fillRect(-32, -32, 64, 64);
  });
  const mkFlash = (p, x, y, z) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.position.set(x, y, z); s.visible = false; p.add(s); return s;
  };

  /* ---------------- sound (synthesized, same recipes as Dead Wave) ---------------- */
  const actx = () => (VS.audio && VS.audio.ok ? VS.audio.ctx : null);
  function gsfx(f, d, ty = 'square', v = .05, f2) {
    const A = actx(); if (!A) return;
    const t = A.currentTime, o = A.createOscillator(), g = A.createGain();
    o.type = ty; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2 || f / 2, t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
    o.connect(g).connect(VS.audio.master); o.start(); o.stop(t + d);
  }
  function gnoise(d, v, f1, f2, type = 'lowpass', q = 1) {
    const A = actx(); if (!A || !VS.audio.noiseBuf) return;
    const t = A.currentTime, s = A.createBufferSource(), fl = A.createBiquadFilter(), g = A.createGain();
    s.buffer = VS.audio.noiseBuf; fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f1, t); fl.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
    s.connect(fl).connect(g).connect(VS.audio.master); s.start(t, R() * .4); s.stop(t + d);
  }
  const S = {
    shot() { gnoise(.4, .55, 7000, 250); gsfx(110, .2, 'sine', .3, 35); },
    rifle() { gnoise(.3, .5, 9000, 400); gsfx(150, .12, 'sine', .25, 50); },
    shotgun() { gnoise(.65, .8, 5000, 120); gsfx(80, .35, 'sine', .45, 30); },
    pump() { gnoise(.07, .4, 1800, 700, 'bandpass', 2); },
    click() { gnoise(.035, .3, 4200, 2600, 'bandpass', 4); },
    clack() { gnoise(.08, .4, 2600, 1100, 'bandpass', 2); gsfx(320, .05, 'square', .04, 180); },
    whoosh() { gnoise(.28, .3, 500, 2600, 'bandpass', 1.4); },
    swish() { gnoise(.16, .22, 1400, 4200, 'bandpass', 1.5); },
    step() { gnoise(.09, .07, 420, 140); },
    slice() { gnoise(.14, .35, 3200, 700, 'bandpass', 1); gsfx(130, .14, 'sawtooth', .09); },
    empty() { gnoise(.03, .25, 6000, 4500, 'highpass'); },
    shell() { gsfx(2400 + R() * 800, .06, 'sine', .02, 1800); }
  };

  /* ---------------- weapon models (from Dead Wave) ---------------- */
  const root = new THREE.Group();          // the whole viewmodel, parented to the camera
  const VM = new THREE.Group();            // sway, bob, landing
  const wRoot = new THREE.Group();         // draw / lower
  const DEF = {};
  const ANIM = { flashT: 0, tiltK: 0 };

  function buildPistol() {
    const r = new THREE.Group(), gun = new THREE.Group(), slide = new THREE.Group();
    wRoot.add(r); r.add(gun); gun.add(slide);
    mk(B(.03, .03, .19), M.steel, slide, 0, 0, -.065); mk(B(.022, .006, .186), M.steel, slide, 0, .017, -.065);
    for (let i = 0; i < 6; i++) mk(B(.0315, .022, .0025), M.knuckle, slide, 0, -.002, .026 - i * .005);
    for (let i = 0; i < 4; i++) mk(B(.0315, .018, .0022), M.knuckle, slide, 0, -.002, -.12 - i * .005);
    mk(B(.003, .013, .042), M.barrel, slide, .0145, .008, -.035); mk(B(.004, .004, .042), M.black, slide, .0135, .0015, -.035);
    mk(B(.005, .008, .008), M.steel, slide, 0, .024, -.15); mk(B(.0025, .0025, .001), M.tritium, slide, 0, .025, -.1455);
    for (const s of [-1, 1]) { mk(B(.008, .009, .009), M.steel, slide, s * .0078, .024, .022); mk(B(.002, .002, .001), M.tritium, slide, s * .0068, .025, .0266); }
    mk(C(.0075, .0075, .012, 14).rotateX(Math.PI / 2), M.barrel, slide, 0, .002, -.158);
    mk(C(.0045, .0045, .001, 12).rotateX(Math.PI / 2), M.black, slide, 0, .002, -.1645);
    mk(B(.028, .02, .15), M.poly, gun, 0, -.025, -.07); mk(B(.024, .008, .05), M.poly, gun, 0, -.038, -.11);
    for (let i = 0; i < 3; i++) mk(B(.026, .003, .006), M.knuckle, gun, 0, -.0425, -.098 - i * .012);
    mk(new THREE.TorusGeometry(.018, .0035, 6, 16, Math.PI), M.poly, gun, 0, -.035, -.035, Math.PI, Math.PI / 2, 0);
    const trigger = mk(B(.006, .02, .006), M.steel, gun, 0, -.044, -.03, .3);
    mk(B(.003, .006, .03), M.steel, gun, -.0155, -.014, -.02); mk(B(.028, .008, .03), M.poly, gun, 0, -.017, .035);
    const gripG = new THREE.Group(); gripG.position.set(0, -.03, .03); gripG.rotation.x = -.25; gun.add(gripG);
    mk(B(.03, .1, .048), M.poly, gripG, 0, -.055, 0); mk(B(.032, .07, .036), M.poly, gripG, 0, -.058, .003);
    const magG = new THREE.Group(); gripG.add(magG);
    mk(B(.025, .1, .038), M.steel, magG, 0, -.058, 0); mk(B(.032, .013, .052), M.poly, magG, 0, -.112, .002);
    mk(C(.0045, .0045, .022, 10).rotateX(Math.PI / 2), M.brass, magG, 0, -.005, -.004);
    const muzzle = new THREE.Object3D(); muzzle.position.set(0, .002, -.175); gun.add(muzzle);
    const ejp = new THREE.Object3D(); ejp.position.set(.018, .01, -.035); slide.add(ejp);
    rHand(gripG, gun, .012, -.043, -.024);
    const lh = new THREE.Group(); gun.add(lh);
    mk(B(.022, .078, .066), M.glove, lh, 0, 0, 0); mk(B(.062, .058, .022), M.glove, lh, .028, -.006, -.047);
    mk(B(.006, .05, .012), M.knuckle, lh, .06, -.006, -.047); mk(B(.016, .016, .062), M.glove, lh, .005, .042, -.05);
    forearm(lh, -.01, -.03, .03, -.5, -.5, 1, .55);
    DEF.pistol = {
      kind: 'mag', name: 'pistol', root: r, lh, magG, muzzle, ejp, trigger, flash: mkFlash(gun, 0, .002, -.2),
      mag: 12, res0: 88, rate: .16, auto: true, dmg: 22, pel: 1, spr: .004, rl: 2,
      rest: [.12, -.125, -.36], ads: [0, -.0255, -.25], adsFov: 60, tilt: [-.6, .38, -.06, .07, .03],
      k: { z: .11, r: .55, y: .015, imp: 9, cam: .03, sp: 1 }, LR: [-.03, -.07, .005], PD: [-.07, -.56, .17],
      PG: d => [0, -.03 - .969 * d, .03 + .247 * d], hd: .13, drop: .6, RK: [-.002, .035, .075],
      cycT: .07, cyc: (so, pk, lk) => { slide.position.z = Math.max(so * .035, lk ? .035 : 0, pk > 0 ? .035 + .012 * pk : 0); },
      shellG: C(.0045, .0045, .02, 8), shellM: M.brass, ammoP: 25, ammoN: 36, snd: () => S.shot(), climb: 0, drift: 0, locked: false
    };
  }

  function buildRifle() {
    const r = new THREE.Group(); wRoot.add(r);
    mk(B(.03, .042, .2), M.steel, r, 0, 0, -.02); mk(B(.022, .008, .42), M.steel, r, 0, .025, -.12);
    for (let i = 0; i < 20; i++) mk(B(.024, .004, .008), M.knuckle, r, 0, .031, .08 - i * .021);
    mk(B(.044, .05, .27), M.poly, r, 0, -.002, -.255);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) mk(B(.002, .012, .03), M.black, r, s * .0225, -.005, -.17 - i * .045);
    mk(B(.03, .004, .25), M.knuckle, r, 0, -.028, -.255);
    mk(C(.0085, .0085, .15, 12).rotateX(Math.PI / 2), M.steel, r, 0, .002, -.46); mk(B(.02, .022, .025), M.steel, r, 0, -.004, -.4);
    mk(C(.012, .012, .05, 6).rotateX(Math.PI / 2), M.steel, r, 0, .002, -.555);
    for (let i = 0; i < 3; i++) mk(B(.025, .002, .03), M.black, r, 0, .002, -.56, 0, 0, i * Math.PI / 3);
    mk(C(.006, .006, .001, 10).rotateX(Math.PI / 2), M.black, r, 0, .002, -.5805);
    mk(B(.006, .03, .01), M.steel, r, 0, .043, -.31); mk(B(.016, .006, .01), M.steel, r, 0, .03, -.31);
    const rd = new THREE.Group(); rd.position.set(0, .05, -.02); r.add(rd);
    mk(B(.03, .012, .05), M.steel, rd, 0, -.016, 0);
    mk(new THREE.CylinderGeometry(.019, .019, .05, 18, 1, true).rotateX(Math.PI / 2), SM(0x1a1b1e, .5, .4, { side: THREE.DoubleSide }), rd, 0, .008, 0);
    mk(new THREE.CircleGeometry(.0165, 18), M.lens, rd, 0, .008, -.024, 0, Math.PI);
    mk(new THREE.SphereGeometry(.0016, 8, 6), M.reddot, rd, 0, .008, -.02);
    mk(B(.008, .01, .012), M.steel, rd, .022, .008, 0);
    mk(B(.028, .035, .17), M.steel, r, 0, -.035, -.01); mk(B(.033, .04, .07), M.steel, r, 0, -.06, -.075);
    mk(new THREE.TorusGeometry(.02, .003, 6, 16, Math.PI), M.steel, r, 0, -.053, -.005, Math.PI, Math.PI / 2, 0);
    const trigger = mk(B(.005, .018, .005), M.steel, r, 0, -.062, -.005, .3);
    const gripG = new THREE.Group(); gripG.position.set(0, -.05, .035); gripG.rotation.x = -.35; r.add(gripG);
    mk(B(.03, .1, .045), M.poly, gripG, 0, -.055, 0);
    mk(C(.016, .016, .16, 12).rotateX(Math.PI / 2), M.steel, r, 0, -.004, .15);
    mk(B(.042, .075, .13), M.poly, r, 0, -.02, .25); mk(B(.044, .012, .12), M.knuckle, r, 0, .012, .25);
    const ch = mk(B(.04, .008, .02), M.steel, r, 0, .018, .085);
    mk(C(.005, .005, .012, 8), M.steel, r, .017, .006, .05, 0, 0, Math.PI / 2);
    mk(B(.002, .016, .05), M.black, r, .0152, .004, -.02);
    const bolt = mk(B(.003, .011, .044), M.barrel, r, .0158, .004, -.02);
    const well = new THREE.Group(); well.position.set(0, -.07, -.075); well.rotation.x = .15; r.add(well);
    const magG = new THREE.Group(); well.add(magG);
    mk(B(.024, .15, .058), M.steel, magG, 0, -.065, 0);
    for (let i = 0; i < 4; i++) mk(B(.026, .003, .05), M.knuckle, magG, 0, -.04 - i * .025, 0);
    mk(B(.03, .012, .064), M.poly, magG, 0, -.146, 0);
    mk(C(.004, .004, .03, 8).rotateX(Math.PI / 2), M.brass, magG, 0, .012, -.005);
    const muzzle = new THREE.Object3D(); muzzle.position.set(0, .002, -.585); r.add(muzzle);
    const ejp = new THREE.Object3D(); ejp.position.set(.02, .004, -.02); r.add(ejp);
    rHand(gripG, r, .012, -.058, -.016);
    const lh = lHandFore(); r.add(lh);
    DEF.rifle = {
      kind: 'mag', name: 'rifle', root: r, lh, magG, muzzle, ejp, trigger, flash: mkFlash(r, 0, .002, -.62),
      mag: 30, res0: 120, rate: .092, auto: true, dmg: 19, pel: 1, spr: .005, rl: 2.4, climb: .0035, drift: .004,
      rest: [.11, -.13, -.3], ads: [0, -.058, -.19], adsFov: 48, tilt: [-.5, .25, -.05, .06, .03],
      k: { z: .055, r: .18, y: .008, imp: 6, cam: .014, sp: .5 }, LR: [0, -.042, -.24], PD: [-.08, -.62, .04],
      PG: d => [0, -.07 - .989 * d, -.075 - .149 * d], hd: .18, drop: .7, RK: [-.01, .035, .085],
      cycT: .06, cyc: (so, pk, lk) => { bolt.position.z = -.02 + Math.max(so * .03, lk ? .03 : 0); ch.position.z = .085 + .06 * pk; },
      shellG: C(.004, .004, .03, 8), shellM: M.brass, ammoP: 35, ammoN: 60, snd: () => S.rifle(), locked: false
    };
  }

  function buildShotgun() {
    const sg = new THREE.Group(), pump = new THREE.Group(), blu = SM(0x1d1f24, .6, .5, { roughnessMap: brushed });
    wRoot.add(sg); sg.add(pump);
    mk(B(.036, .05, .2), blu, sg, 0, -.005, -.03); mk(B(.002, .02, .05), M.black, sg, .0182, .005, -.04);
    mk(B(.024, .002, .06), M.black, sg, 0, -.0305, -.06);
    mk(C(.011, .011, .5, 14).rotateX(Math.PI / 2), blu, sg, 0, .01, -.38);
    mk(B(.008, .004, .5), blu, sg, 0, .022, -.38); mk(new THREE.SphereGeometry(.003, 8, 6), M.bead, sg, 0, .026, -.625);
    mk(C(.007, .007, .001, 10).rotateX(Math.PI / 2), M.black, sg, 0, .01, -.6305);
    mk(C(.01, .01, .42, 12).rotateX(Math.PI / 2), blu, sg, 0, -.018, -.34);
    mk(C(.011, .011, .02, 12).rotateX(Math.PI / 2), blu, sg, 0, -.018, -.56);
    mk(B(.042, .042, .16), M.wood, pump, 0, -.017, -.3);
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) mk(B(.002, .03, .006), M.knuckle, pump, s * .0212, -.017, -.24 - i * .02);
    mk(new THREE.TorusGeometry(.02, .003, 6, 16, Math.PI), M.steel, sg, 0, -.032, .03, Math.PI, Math.PI / 2, 0);
    const trigger = mk(B(.005, .018, .005), M.steel, sg, 0, -.04, .03, .3);
    const gripG = new THREE.Group(); gripG.position.set(0, -.025, .075); gripG.rotation.x = -.45; sg.add(gripG);
    mk(B(.032, .1, .05), M.wood, gripG, 0, -.05, 0);
    mk(B(.04, .1, .24), M.wood, sg, 0, -.12, .36, .12); mk(B(.042, .11, .02), M.knuckle, sg, 0, -.135, .48, .12);
    const muzzle = new THREE.Object3D(); muzzle.position.set(0, .01, -.65); sg.add(muzzle);
    const ejp = new THREE.Object3D(); ejp.position.set(.02, .005, -.04); sg.add(ejp);
    rHand(gripG, sg, .012, -.038, .03);
    const lh = lHandFore(); sg.add(lh);
    const shellH = new THREE.Group(); shellH.position.set(0, .028, -.01); lh.add(shellH);
    mk(C(.0095, .0095, .05, 12).rotateX(Math.PI / 2), M.hull, shellH, 0, 0, 0);
    mk(C(.0098, .0098, .012, 12).rotateX(Math.PI / 2), M.brass, shellH, 0, 0, .03); shellH.visible = false;
    DEF.shotgun = {
      kind: 'tube', name: 'shotgun', root: sg, lh, pump, shellH, muzzle, ejp, trigger, flash: mkFlash(sg, 0, .01, -.69),
      mag: 7, res0: 28, rate: .2, auto: true, dmg: 13, pel: 9, spr: .085, fall: 1,
      rest: [.1, -.105, -.3], ads: [0, -.025, -.27], adsFov: 62, tilt: [-.65, .22, -.04, .06, .02],
      k: { z: .14, r: .7, y: .02, imp: 12, cam: .06, sp: 3 }, LR: [0, -.05, -.3], PD: [-.08, -.45, .06],
      PORT: [0, -.06, -.04], PUSH: [0, -.046, -.085], cycT: 1, cyc: () => {},
      shellG: C(.0095, .0095, .05, 10), shellM: M.hull, ammoP: 30, ammoN: 14, snd: () => S.shotgun(), climb: 0, drift: 0, locked: false
    };
  }

  function buildSword() {
    const sr = new THREE.Group(), sword = new THREE.Group();
    wRoot.add(sr); sr.add(sword); sr.visible = false;
    {
      const w = .02, L = .78, sh = new THREE.Shape();
      sh.moveTo(-w, 0); sh.lineTo(-w * .82, L * .8); sh.quadraticCurveTo(-w * .55, L * .94, 0, L); sh.quadraticCurveTo(w * .55, L * .94, w * .82, L * .8); sh.lineTo(w, 0); sh.lineTo(-w, 0);
      const bg = new THREE.ExtrudeGeometry(sh, { depth: .002, bevelEnabled: true, bevelThickness: .0028, bevelSize: .008, bevelSegments: 1, curveSegments: 10 });
      bg.translate(0, 0, -.001);
      mk(bg, M.blade, sword, 0, .105, 0);
      for (const s of [-1, 1]) mk(B(.008, .5, .0012), M.fuller, sword, 0, .38, s * .0035);
      mk(B(.2, .02, .032), M.guard, sword, 0, .093, 0);
      for (const s of [-1, 1]) mk(new THREE.SphereGeometry(.016, 12, 8), M.guard, sword, s * .1, .093, 0);
      mk(B(.05, .03, .036), M.guard, sword, 0, .093, 0);
      mk(C(.015, .016, .17, 14), M.leather, sword, 0, 0, 0);
      for (const y of [-.082, .08]) mk(new THREE.TorusGeometry(.016, .0025, 6, 14), M.guard, sword, 0, y, 0, Math.PI / 2);
      mk(new THREE.SphereGeometry(.026, 16, 12), M.guard, sword, 0, -.108, 0); mk(C(.007, .007, .012), M.guard, sword, 0, -.137, 0);
    }
    mk(B(.062, .092, .062), M.glove, sword, .004, -.008, 0);
    for (let i = 0; i < 4; i++) mk(B(.012, .02, .01), M.knuckle, sword, 0, .025 - i * .022, -.033);
    mk(B(.02, .042, .022), M.glove, sword, -.032, .02, -.01, 0, 0, .3);
    forearm(sword, .01, -.035, .03, .35, -1, .55, .55);
    DEF.sword = {
      melee: true, name: 'sword', root: sr, obj: sword, dur: .5, range: 3, cone: .35, mul: 1, kb: 7, trail: [.32, .88],
      snd: () => S.whoosh(), SI: [.24, -.3, -.44, -.95, .15, .5],
      K1: [[.34, -.08, -.32, .15, -.25, -.55], [-.22, -.3, -.52, -1.75, .3, 1.55], [-.32, -.38, -.46, -1.95, .4, 1.9]],
      K2: [[-.06, -.06, -.34, .05, .3, .95], [.36, -.34, -.5, -1.6, -.3, -1.45], [.44, -.42, -.44, -1.85, -.4, -1.75]]
    };
  }

  function buildKnife() {
    const kr = new THREE.Group(), knife = new THREE.Group();
    wRoot.add(kr); kr.add(knife); kr.visible = false;
    {
      const sh = new THREE.Shape();
      sh.moveTo(.012, 0); sh.lineTo(.012, .115); sh.lineTo(.004, .17); sh.quadraticCurveTo(-.008, .15, -.015, .1); sh.lineTo(-.015, 0); sh.lineTo(.012, 0);
      const bg = new THREE.ExtrudeGeometry(sh, { depth: .002, bevelEnabled: true, bevelThickness: .0016, bevelSize: .004, bevelSegments: 1, curveSegments: 8 });
      bg.translate(0, 0, -.001);
      mk(bg, M.blade, knife, 0, .06, 0);
      for (let i = 0; i < 7; i++) mk(B(.005, .004, .006), M.fuller, knife, .017, .075 + i * .008, 0, 0, 0, .6);
      mk(B(.004, .07, .001), M.fuller, knife, -.002, .11, .0028);
      mk(B(.056, .009, .02), M.steel, knife, 0, .056, 0);
      mk(C(.013, .014, .11, 12), M.poly, knife, 0, 0, 0);
      for (let i = 0; i < 5; i++) mk(new THREE.TorusGeometry(.0135, .002, 5, 12), M.knuckle, knife, 0, -.035 + i * .012, 0, Math.PI / 2);
      mk(C(.015, .012, .012, 10), M.steel, knife, 0, -.06, 0);
    }
    mk(B(.058, .085, .058), M.glove, knife, .003, -.006, 0);
    for (let i = 0; i < 4; i++) mk(B(.012, .018, .01), M.knuckle, knife, 0, .022 - i * .02, -.031);
    mk(B(.02, .04, .02), M.glove, knife, -.03, .018, -.01, 0, 0, .3);
    forearm(knife, .01, -.035, .03, .35, -1, .55, .55);
    DEF.knife = {
      melee: true, name: 'knife', root: kr, obj: knife, dur: .34, range: 2.3, cone: .5, mul: .75, kb: 4, trail: [.08, .23],
      snd: () => S.swish(), SI: [.2, -.2, -.36, -1.25, .15, .35],
      K1: [[.3, -.1, -.3, -.9, -.5, -.5], [-.12, -.2, -.46, -1.45, .6, 1], [-.2, -.26, -.4, -1.5, .7, 1.2]],
      K2: [[.22, -.17, -.24, -1.35, .1, .3], [.06, -.13, -.6, -1.55, 0, .15], [.06, -.14, -.58, -1.55, 0, .15]]
    };
  }

  // Melee blade trail.
  const TN = 14, trP = new Float32Array(TN * 6), trC = new Float32Array(TN * 6), trG = new THREE.BufferGeometry();
  trG.setAttribute('position', new THREE.BufferAttribute(trP, 3));
  trG.setAttribute('color', new THREE.BufferAttribute(trC, 3));
  const trIdx = []; for (let i = 0; i < TN - 1; i++) { const a = i * 2; trIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  trG.setIndex(trIdx);
  const trail = new THREE.Mesh(trG, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  trail.frustumCulled = false;
  const th = [];

  // Shell casings ejected from guns.
  const shells = [];

  /* ---------------- state ---------------- */
  const G = {
    weapon: 'pistol', pend: null, pendMelee: false, drawK: 0,
    reloadT: 0, reloadDur: 1, reloadEmpty: false, autoRl: 0, sgN: 0, sgLoaded: 0, sgExit: 0,
    pumpT: 0, pumpDelay: 0, pumpEj: true, tiltK: 0, shootT: 0, slideT: 0,
    recV: 0, rec: 0, recYaw: 0, camKick: 0, spread: 0, aimK: 0, sprintK: 0, airK: 0,
    landT: 0, landA: 0, wasAir: false, swingT: 0, swingSide: 1, swingHit: true,
    stepPh: 0, lastStep: 0, swayX: 0, swayY: 0, time: 0, firing: false
  };
  let vFlash = null, scene = null, cam = null, tmpP = new V();

  function ammoOf(name) { return VS.combat.ammoOf(name); }
  function cur() { return DEF[G.weapon]; }

  /* ---------------- animation (ported from Dead Wave) ---------------- */
  function animMag(g) {
    const t = G.reloadT > 0 ? 1 - G.reloadT / G.reloadDur : -1;
    const o = { H: g.LR, magOff: 0, magRot: 0, pk: 0, tilt: 0, rx: 0, rz: 0, px: 0 };
    if (t < 0) return o;
    o.tilt = seg(t, 0, .14) * (1 - seg(t, G.reloadEmpty ? .88 : .82, 1));
    if (t < .3) { o.H = lv(g.LR, g.PD, seg(t, .1, .3)); o.magOff = t < .12 ? 0 : g.drop * ((t - .12) / .18) ** 2; o.magRot = t > .12 ? (t - .12) * 3 : 0; }
    else if (t < .6) {
      const s = seg(t, .3, .48), s2 = clamp((t - .48) / .12);
      o.magOff = lerp(.42, .12, s) - .12 * s2 * s2;
      const p = g.PG(o.magOff + g.hd);
      o.H = [p[0] - .006 - (1 - s) * .06, p[1], p[2]];
      if (t > .55) o.rx = Math.sin((t - .55) / .05 * Math.PI) * .04;
    } else {
      const HM = g.PG(g.hd), RK = g.RK; HM[0] -= .006;
      if (!G.reloadEmpty) o.H = lv(HM, g.LR, seg(t, .62, .8));
      else if (t < .72) o.H = lv(HM, RK, seg(t, .6, .7));
      else if (t < .77) { o.pk = seg(t, .72, .77); o.H = [RK[0], RK[1], RK[2] + .03 * o.pk]; o.rz = .12 * o.pk; o.px = .02 * o.pk; }
      else o.H = lv([RK[0], RK[1], RK[2] + .03], g.LR, seg(t, .78, .92));
    }
    return o;
  }
  const pumpZ = () => { if (G.pumpT <= 0) return 0; const u = 1 - G.pumpT / .45; return .085 * (u < .4 ? sm(u / .4) : 1 - sm((u - .4) / .6)); };
  function animTube(g) {
    const pz = pumpZ(), base = [g.LR[0], g.LR[1], g.LR[2] + pz], o = { H: base, tilt: 0, rx: 0, rz: 0, px: 0, pk: 0 };
    let vis = false;
    g.pump.position.z = pz;
    if (G.reloadT > 0) {
      const e = G.reloadDur - G.reloadT;
      o.tilt = seg(e, 0, .25) * (1 - seg(e, G.sgExit + .05, G.sgExit + .3));
      if (e < .3) o.H = lv(base, g.PORT, seg(e, 0, .3));
      else if (e < G.sgExit) {
        const u = ((e - .3) % .45) / .45;
        o.H = u < .3 ? lv(g.PORT, g.PD, sm(u / .3)) : u < .7 ? lv(g.PD, g.PORT, sm((u - .3) / .4)) : u < .85 ? lv(g.PORT, g.PUSH, sm((u - .7) / .15)) : lv(g.PUSH, g.PORT, sm((u - .85) / .15));
        vis = u > .3 && u < .8;
      } else o.H = lv(g.PORT, base, seg(e, G.sgExit, G.sgExit + .3));
    }
    g.shellH.visible = vis;
    return o;
  }
  function animGun(dt, g) {
    const r = g.kind === 'mag' ? animMag(g) : animTube(g), T = g.tilt;
    G.tiltK += (r.tilt - G.tiltK) * Math.min(1, 14 * dt);
    let px = g.rest[0] + T[2] * G.tiltK + r.px, py = g.rest[1] + T[3] * G.tiltK, pz = g.rest[2] + T[4] * G.tiltK;
    let rx = T[1] * G.tiltK + r.rx, ry = 0, rz = T[0] * G.tiltK + r.rz;
    const sK = G.sprintK;
    if (sK > 0) { px -= .03 * sK; py -= .05 * sK; rx -= .45 * sK; ry += .6 * sK; rz += .25 * sK; }
    if (g.kind === 'tube' && G.pumpT > 0) { const u = 1 - G.pumpT / .45; rx += Math.sin(u * Math.PI) * .05; pz += Math.sin(u * Math.PI) * .01; }
    const A = sm(G.aimK), rk = 1 - .45 * A;
    px = lerp(px, g.ads[0], A); py = lerp(py, g.ads[1], A); pz = lerp(pz, g.ads[2], A);
    rx *= 1 - A; ry *= 1 - A; rz *= 1 - A;
    g.root.position.set(px, py + G.rec * g.k.y * rk, pz + G.rec * g.k.z * rk);
    g.root.rotation.set(rx + G.rec * g.k.r * rk, ry + G.recYaw * .15 * rk, rz + G.recYaw * .05 * rk);
    g.lh.position.lerp(new V(r.H[0], r.H[1], r.H[2]), Math.min(1, 30 * dt));
    if (g.magG) { g.magG.position.y = -r.magOff; g.magG.rotation.x = r.magRot; }
    if (G.slideT > 0) G.slideT -= dt;
    let so = 0;
    if (G.slideT > 0 && g.cycT < 1) { const u = 1 - G.slideT / g.cycT; so = u < .3 ? u / .3 : 1 - (u - .3) / .7; }
    g.cyc(so, r.pk, g.locked);
    g.trigger.rotation.x = .3 + (G.slideT > g.cycT * .5 ? .35 : 0);
    ANIM.flashT -= dt;
    g.flash.visible = ANIM.flashT > 0;
    if (vFlash) vFlash.intensity *= Math.exp(-35 * dt);
  }
  function animMelee(m) {
    let p = m.SI;
    if (G.swingT > 0) {
      const t = (m.dur - G.swingT) / m.dur, K = G.swingSide ? m.K2 : m.K1;
      p = t < .2 ? lv(m.SI, K[0], sm(t / .2)) : t < .4 ? lv(K[0], K[1], sm((t - .2) / .2)) : t < .54 ? lv(K[1], K[2], sm((t - .4) / .14)) : lv(K[2], m.SI, sm(clamp((t - .54) / .46)));
    }
    p = p.slice();
    p[3] += .55 * G.sprintK; p[1] -= .04 * G.sprintK; p[0] += .03 * G.sprintK;
    m.root.position.set(p[0], p[1], p[2]);
    m.root.rotation.set(p[3], p[4], p[5]);
  }
  function animTrail() {
    const m = cur(), t = m && m.melee ? (m.dur - G.swingT) / m.dur : 0;
    const on = m && m.melee && G.swingT > 0 && t > .18 && t < .6;
    if (on) {
      m.obj.updateMatrixWorld(true);
      const a = m.obj.localToWorld(new V(0, m.trail[0], 0)), b = m.obj.localToWorld(new V(0, m.trail[1], 0));
      th.unshift([a, b]); if (th.length > TN) th.pop();
    } else if (th.length) { th.pop(); if (th.length) th.pop(); }
    for (let i = 0; i < th.length; i++) {
      const [a, b] = th[i], f = 1 - i / th.length;
      trP.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6);
      trC.set([f * .08, f * .1, f * .12, f * .45, f * .55, f * .6], i * 6);
    }
    trG.setDrawRange(0, Math.max(0, (th.length - 1) * 6));
    trG.attributes.position.needsUpdate = trG.attributes.color.needsUpdate = true;
  }

  /* ---------------- actions ---------------- */
  function ejectShell(g) {
    g.ejp.getWorldPosition(tmpP);
    const m = new THREE.Mesh(g.shellG, g.shellM);
    m.position.copy(tmpP);
    VS.scene.add(m);
    shells.push({ m: m, v: new V(1.3 + R() * .5, 1.1 + R() * .5, .3 + R() * .3), a: new V(R() * 30, R() * 30, R() * 30), l: .8 });
    S.shell();
  }

  function startReload() {
    const g = cur();
    if (!g || G.pend || G.reloadT > 0 || g.melee) return;
    const a = ammoOf(g.name);
    if (a.mag >= g.mag || a.reserve <= 0) return;
    G.reloadEmpty = a.mag === 0; G.autoRl = 0;
    if (g.kind === 'mag') G.reloadDur = g.rl;
    else {
      G.sgN = Math.min(g.mag - a.mag, a.reserve); G.sgLoaded = 0;
      G.sgExit = .3 + G.sgN * .45;
      G.reloadDur = G.sgExit + .3 + (G.reloadEmpty ? .5 : 0);
    }
    G.reloadT = G.reloadDur;
    VS.bus.emit('reload', { time: G.reloadDur });
  }

  function emitHud() {
    const g = cur();
    if (!g || g.melee) { VS.bus.emit('weapon', { name: g ? g.name.toUpperCase() : '', mag: 0, reserve: 0 }); return; }
    const a = ammoOf(g.name);
    VS.bus.emit('weapon', { name: g.name.toUpperCase(), mag: a.mag, reserve: a.reserve });
  }

  // Fires one shot: the animation, sound, recoil, and bullets via combat.js.
  function shoot(g) {
    G.shootT = g.rate;
    g.snd();
    const cam_ = VS.camera.cam;
    const hsp = VS.player.moving ? (VS.player.sprint ? 6.4 : 3.6) : 0;
    const air = !VS.player.onGround;
    const sp = (g.spr + G.spread * .006 + (hsp > 1 ? .01 : 0) + (air ? .03 : 0)) * (1 - G.aimK * (g.pel > 1 ? .3 : .65));
    g.muzzle.getWorldPosition(tmpP);
    const muzzle = tmpP.clone();
    const base = new V(); cam_.getWorldDirection(base);
    const origin = cam_.position.clone();
    VS.combat.fireGun({ origin: origin, base: base, muzzle: muzzle, pellets: g.pel, spread: sp * (1 + (VS.fps ? VS.fps.bloom : 0) * 2), dmg: g.dmg, fall: g.fall, name: g.name });
    // Flash and light at the muzzle.
    if (vFlash) { vFlash.position.copy(muzzle); vFlash.intensity = g.pel > 1 ? 5 : 3; }
    ANIM.flashT = .05;
    g.flash.material.rotation = R() * TAU;
    g.flash.scale.setScalar((.09 + R() * .06) * (g.pel > 1 ? 1.6 : 1));
    // Recoil spring and camera kick.
    G.recV += g.k.imp + R() * 2;
    G.recYaw = (R() - .5) * .6;
    G.camKick += g.k.cam;
    G.spread += g.k.sp;
    G.slideT = g.cycT;
    if (VS.fps) VS.fps.onShot(g.name);
    if (VS.player) {
      if (g.climb) VS.player.camPitch = Math.min(0.95, VS.player.camPitch + g.climb);
      if (g.drift) VS.player.camYaw = VS.wrapAngle(VS.player.camYaw + (R() - .5) * g.drift);
    }
    if (g.kind === 'mag') ejectShell(g);
    emitHud();
  }

  // Melee: damages humans in front of the player inside range and cone.
  function meleeHit(m) {
    const P = VS.player;
    const cam_ = VS.camera.cam;
    const f = new V(); cam_.getWorldDirection(f);
    const fx = f.x, fz = f.z, fl = Math.hypot(fx, fz) || 1;
    const dmg = 45 * m.mul;
    let hit = false;
    for (const h of VS.human.allAlive()) {
      const dx = h.x - P.x, dz = h.z - P.z, d = Math.hypot(dx, dz) || 1;
      if (d > m.range + .3) continue;
      if ((dx * fx + dz * fz) / (fl * d) < m.cone) continue;
      const wasDead = h.dead;
      h.damage(dmg, 'melee');
      h.moveBy(dx / d * m.kb * .05, dz / d * m.kb * .05);
      VS.fx.blood(h.x, 1.2, h.z);
      VS.bus.emit('hitmark', { kill: h.dead && !wasDead });
      if (h.kind === 'ped') VS.wanted.report(h.dead ? 'killPed' : 'hitPed', h.x, h.z);
      if (h.kind === 'cop' && h.dead && !wasDead) VS.wanted.report('killCop', h.x, h.z);
      hit = true;
    }
    if (hit) { S.slice(); VS.shake(.15); }
  }

  /* ---------------- public API ---------------- */
  G.init = function (scene_, cam_) {
    scene = scene_; cam = cam_;
    buildPistol(); buildRifle(); buildShotgun(); buildSword(); buildKnife();
    // Viewmodel light, so the guns read well in the dark.
    vFlash = new THREE.PointLight(0xffaa55, 0, 2.5);
    VM.add(vFlash);
    const fill = new THREE.PointLight(0x9fb4ff, .5, 3); fill.position.set(-.3, .6, .2); VM.add(fill);
    VM.add(wRoot); root.add(VM); cam.add(root);
    VS.scene.add(trail);
    for (const k in DEF) DEF[k].root.visible = false;
    // Hide the ported melee trail meshes when not used.
    G.select('pistol', true);
  };

  G.select = function (name, instant) {
    if (!DEF[name] || name === G.weapon && !G.pend) return;
    G.pend = name;
    G.pendMelee = false;
    G.reloadT = 0; G.swingT = 0; G.autoRl = 0; G.pumpT = G.pumpDelay = 0;
    if (instant) { G.weapon = name; G.pend = null; G.drawK = 1; G.slideT = 0; G.tiltK = 0; emitHud(); }
  };

  G.setShown = function (on) { root.visible = !!on; };

  G.melee = function () {
    const g = cur();
    if (!g) return;
    if (g.melee) { if (G.swingT <= g.dur * .16) { G.swingT = g.dur; G.swingSide ^= 1; G.swingHit = false; g.snd(); } return; }
    // Quick knife swing from a gun: draw the knife, then swing.
    G.select('knife');
    G.pendMelee = true;
  };

  G.reload = function () { startReload(); };

  G.update = function (dt, P, input) {
    G.time += dt;
    const keyWant = input.lmb || input.isDown('f');
    const rmb = !!input.rmb && !P.car;
    // Weapon keys: 1-3 guns, 4 sword, 5 knife.
    if (input.wasPressed('1')) VS.combat.select('pistol');
    if (input.wasPressed('2')) VS.combat.select('rifle');
    if (input.wasPressed('3')) VS.combat.select('shotgun');
    if (input.wasPressed('4')) G.select('sword');
    if (input.wasPressed('5')) G.select('knife');
    if (input.wasPressed('r') && !P.dead) startReload();
    if (input.wasPressed('q') && !P.dead && !P.car) G.melee();
    G.firing = keyWant && !P.car && !P.dead;

    // Draw / lower.
    if (G.pend) {
      G.drawK += dt / .18;
      if (G.drawK >= 1) {
        G.drawK = 1; G.weapon = G.pend; G.pend = null; G.slideT = 0; G.tiltK = 0;
        emitHud();
        if (G.pendMelee) { G.pendMelee = false; G.melee(); }
      }
    } else G.drawK = Math.max(0, G.drawK - dt / .28);

    const g = cur();
    const m = g && g.melee ? g : null;
    // Reload progress.
    if (G.reloadT > 0 && g && !m) {
      const a = ammoOf(g.name), e0 = G.reloadDur - G.reloadT;
      G.reloadT -= dt;
      const e1 = G.reloadDur - Math.max(0, G.reloadT);
      if (g.kind === 'mag') {
        const t0 = e0 / G.reloadDur, t1 = e1 / G.reloadDur, at = x => t0 < x && t1 >= x;
        if (at(.12)) S.click();
        if (at(.585)) { S.clack(); G.recV -= 1.5; }
        if (G.reloadEmpty && at(.72)) S.click();
        if (G.reloadEmpty && at(.77)) { S.clack(); g.locked = false; G.recV += 3; }
        if (G.reloadT <= 0) { const n = Math.min(g.mag - a.mag, a.reserve); a.mag += n; a.reserve -= n; g.locked = false; emitHud(); }
      } else {
        while (G.sgLoaded < G.sgN) {
          const te = .3 + G.sgLoaded * .45 + .36;
          if (e1 >= te && te < G.sgExit) { a.mag++; a.reserve--; G.sgLoaded++; S.click(); G.recV -= 1; emitHud(); }
          else break;
        }
        if (G.reloadEmpty && e0 < G.sgExit + .3 && e1 >= G.sgExit + .3) { G.pumpT = .45; G.pumpEj = false; S.pump(); }
      }
      if (G.reloadT < 0) G.reloadT = 0;
    }
    if (G.autoRl > 0 && (G.autoRl -= dt) <= 0) startReload();
    if (G.pumpDelay > 0 && (G.pumpDelay -= dt) <= 0) { G.pumpT = .45; G.pumpEj = true; S.pump(); }
    if (G.pumpT > 0) {
      const u0 = 1 - G.pumpT / .45; G.pumpT -= dt;
      const u1 = 1 - Math.max(0, G.pumpT) / .45;
      if (u0 < .35 && u1 >= .35) { if (G.pumpEj) ejectShell(DEF.shotgun); S.pump(); }
    }
    if (G.swingT > 0 && m) {
      G.swingT -= dt;
      if (!G.swingHit && (m.dur - G.swingT) / m.dur >= .3) { G.swingHit = true; meleeHit(m); }
    }

    // Player state that drives the pose.
    const hsp = P.moving ? (P.sprint ? 6.4 : 3.6) : 0;
    const air = !P.onGround;
    G.aimK += ((rmb && g && !m && G.reloadT <= 0 && G.drawK <= 0 && !G.pend ? 1 : 0) - G.aimK) * Math.min(1, (rmb ? 9 : 12) * dt);
    G.sprintK += ((P.sprint && hsp > 5 && !G.firing && !rmb && G.reloadT <= 0 && G.swingT <= 0 && !air ? 1 : 0) - G.sprintK) * Math.min(1, 10 * dt);

    // Firing cadence and ammo.
    if (G.firing && G.drawK <= 0 && !G.pend && G.sprintK < .35) {
      if (m) {
        if (G.swingT <= m.dur * .16) { G.swingT = m.dur; G.swingSide ^= 1; G.swingHit = false; m.snd(); }
      } else if (g) {
        const a = ammoOf(g.name);
        if (G.reloadT > 0 && g.kind === 'tube' && a.mag > 0) {
          const e = G.reloadDur - G.reloadT;
          if (e > .3 && e < G.sgExit) { G.sgExit = e; G.reloadDur = G.sgExit + .3 + (G.reloadEmpty ? .5 : 0); G.reloadT = G.reloadDur - e; }
        } else if (G.shootT <= 0 && G.reloadT <= 0 && G.pumpT <= 0 && G.pumpDelay <= 0) {
          if (a.mag > 0) {
            a.mag--;
            shoot(g);
            if (g.kind === 'tube') G.pumpDelay = .12;
            else if (a.mag === 0) { g.locked = true; G.autoRl = .35; }
            if (a.mag === 0 && g.kind === 'tube') G.autoRl = .8;
          } else { G.shootT = .3; S.empty(); startReload(); }
        }
      }
    }
    if (G.shootT > 0) G.shootT -= dt;

    // Spread and recoil.
    G.spread *= Math.exp(-6 * dt);
    G.recV += (-280 * G.rec - 24 * G.recV) * dt;
    G.rec += G.recV * dt;
    G.recYaw *= Math.exp(-12 * dt);
    G.camKick *= Math.exp(-9 * dt);
    G.airK += ((air ? 1 : 0) - G.airK) * Math.min(1, 8 * dt);

    // Landing dip.
    if (G.wasAir && !air) { G.landA = clamp(-(P.landVy || 0) / 14); G.landT = .35; S.step(); }
    G.wasAir = air;
    P.landVy = P.vy;
    G.landT = Math.max(0, G.landT - dt);
    const land = G.landT > 0 ? Math.sin(Math.PI * (1 - G.landT / .35)) * G.landA : 0;

    // Bob, sway and breathing.
    const bob = air ? 0 : Math.min(1, hsp / 7);
    G.stepPh += hsp * dt * 1.15 * (air ? 0 : 1);
    if (!air && hsp > 1 && Math.floor(G.stepPh / Math.PI) !== G.lastStep) { G.lastStep = Math.floor(G.stepPh / Math.PI); S.step(); }
    const dmx = VS.input.dragDX || 0, dmy = VS.input.dragDY || 0;
    G.swayX += (clamp(-dmx * .0012, -.07, .07) - G.swayX) * Math.min(1, 8 * dt);
    G.swayY += (clamp(-dmy * .0012, -.07, .07) - G.swayY) * Math.min(1, 8 * dt);
    const br = Math.sin(G.time * 1.8), bxs = Math.sin(G.stepPh) * bob, bys = -Math.abs(Math.cos(G.stepPh)) * bob;
    const bm = 1 + G.sprintK * 1.2, ak = 1 - .8 * G.aimK;
    VM.position.set((bxs * .012 * bm + G.swayX * .25) * ak, (bys * .012 * bm + br * .0025) * ak - land * .035 - clamp(P.vy * .002, -.03, .03) * G.airK, 0);
    VM.rotation.set((G.swayY * .8 + br * .004) * ak + land * .06, (G.swayX * .8 + bxs * .012) * ak, bxs * .02 * bm * ak);
    wRoot.position.set(0, -G.drawK * .35, 0);
    wRoot.rotation.set(-G.drawK * .8, 0, 0);

    // Show the held model only.
    for (const k in DEF) DEF[k].root.visible = k === G.weapon;
    if (g) {
      if (m) animMelee(m);
      else animGun(dt, g);
    }
    animTrail();

    // Shell casings.
    for (let i = shells.length - 1; i >= 0; i--) {
      const s = shells[i];
      s.l -= dt;
      s.v.y -= 9 * dt;
      s.m.position.addScaledVector(s.v, dt);
      s.m.rotation.x += s.a.x * dt; s.m.rotation.z += s.a.z * dt;
      if (s.m.position.y < .02) { s.m.position.y = .02; s.v.set(s.v.x * .4, -s.v.y * .3, s.v.z * .4); }
      if (s.l <= 0) { VS.scene.remove(s.m); shells.splice(i, 1); }
    }
  };

  G.current = () => G.weapon;
  G.ANIM = ANIM;
  return G;
})();
