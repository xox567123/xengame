/* ==========================================================================
   SKY PATROL — extras3.js
   Cockpit instruments drawn on a full-screen canvas: a pitch ladder, a
   heading tape, a stall warning, a missile warning receiver that shows
   incoming missiles, and the lock tone. Also a briefing line for objectives.
   ========================================================================== */

var SKYZ = window.SKYZ = {};

SKYZ.Cockpit = function () {
  this.cv = document.createElement('canvas');
  this.cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:3';
  document.body.appendChild(this.cv);
  this.g = this.cv.getContext('2d');
  this.stallT = 0;
  this.resize();
  addEventListener('resize', () => this.resize());
};
SKYZ.Cockpit.prototype.resize = function () {
  this.cv.width = innerWidth;
  this.cv.height = innerHeight;
};
SKYZ.Cockpit.prototype.draw = function (dt, player, incoming, lockTone) {
  const g = this.g, W = this.cv.width, H = this.cv.height;
  g.clearRect(0, 0, W, H);
  const cx = W / 2, cy = H / 2;
  // Pitch ladder: lines every 10 degrees, shifted by pitch and rotated by roll.
  const pitch = SKYP.pitchOf(player.q);
  const f = player.forward(), r = player.right();
  const roll = Math.atan2(r.y, player.up().y);
  g.save();
  g.translate(cx, cy);
  g.rotate(-roll);
  g.strokeStyle = 'rgba(190,255,220,0.7)';
  g.fillStyle = 'rgba(190,255,220,0.85)';
  g.lineWidth = 2;
  g.font = '12px Arial';
  for (let d = -40; d <= 40; d += 10) {
    if (d === 0) continue;
    const y = (pitch - d) * 7;
    g.beginPath(); g.moveTo(-38, y); g.lineTo(38, y); g.stroke();
    g.fillText(String(d), 44, y + 4);
  }
  g.restore();
  // Boresight.
  g.strokeStyle = 'rgba(190,255,220,0.9)';
  g.beginPath(); g.arc(cx, cy, 6, 0, Math.PI * 2); g.stroke();
  // Heading tape across the top.
  const hd = SKYP.headingOf(player.q);
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.fillRect(cx - 170, 56, 340, 26);
  g.fillStyle = '#bff7d0';
  g.font = '14px Arial';
  g.textAlign = 'center';
  for (let k = -180; k <= 180; k += 10) {
    const a = ((Math.round(hd / 10) * 10) + k + 360) % 360;
    const x = cx + k * 1.2 - (hd - Math.round(hd / 10) * 10) * 1.2 * 0;
    if (Math.abs(x - cx) > 170) continue;
    const tick = (a % 30 === 0);
    g.fillRect(x, 56, 1, tick ? 12 : 6);
    if (tick) g.fillText(a === 0 ? 'N' : String(a), x, 80);
  }
  g.textAlign = 'left';
  // Stall warning and incoming missile warning.
  const stalling = player.stall > 0.6 && player.speed < 60;
  if (stalling) {
    this.stallT += dt;
    if (Math.floor(this.stallT * 4) % 2 === 0) {
      g.fillStyle = '#ffd23a';
      g.font = 'bold 30px Impact, Arial';
      g.textAlign = 'center';
      g.fillText('STALL', cx, cy + 120);
      g.textAlign = 'left';
    }
  } else this.stallT = 0;
  if (incoming > 0) {
    g.fillStyle = '#ff3b3b';
    g.font = 'bold 22px Impact, Arial';
    g.textAlign = 'center';
    g.fillText('MISSILE WARNING ' + incoming, cx, H * 0.78);
    g.textAlign = 'left';
  }
  if (lockTone) {
    g.strokeStyle = '#7dff8a';
    g.lineWidth = 3;
    g.strokeRect(cx - 4, H * 0.15, 8, 8);
  }
};

// Counts missiles that are heading for the player.
SKYZ.incoming = function (missiles, player) {
  let n = 0;
  for (const m of missiles) if (m.target === player && m.owner.team !== 'player') n++;
  return n;
};
