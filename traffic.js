// Visit counts for the arcade: page views, unique visitors and game opens, per day.
// Visitors are counted by a salted hash of their address, so no address is stored.
const crypto = require('crypto');

const KEEP_DAYS = 90;          // older days are dropped
const MAX_VISITORS_PER_DAY = 20000;
const GAME_ID = /^[a-z0-9]{1,40}$/;

function dayKey(t) { return new Date(t).toISOString().slice(0, 10); }

function createTrafficStore(adapter, salt) {
  const days = adapter.map;          // 'YYYY-MM-DD' -> { views, games: {id: opens}, visitors: [hash] }
  const seenRecently = new Map();    // hash -> last hit time, so one tab reloading doesn't count twice in a row
  const secret = salt || crypto.randomBytes(16).toString('hex');

  function visitorHash(ip) {
    return crypto.createHash('sha256').update(secret + '|' + dayKey(Date.now()) + '|' + String(ip)).digest('hex').slice(0, 16);
  }

  function prune() {
    const cutoff = dayKey(Date.now() - KEEP_DAYS * 864e5);
    for (const k of [...days.keys()]) if (k < cutoff) adapter.del(k);
  }

  return {
    // Records one visit. page is 'arcade' or 'game:<id>'.
    hit(ip, page) {
      const now = Date.now();
      const h = visitorHash(ip);
      const prev = seenRecently.get(h) || { t: 0, page: '' };
      seenRecently.set(h, { t: now, page });
      // The same page again within 2 seconds (a reload or a double load) is not counted twice
      if (prev.page === page && now - prev.t < 2000) return { ok: true, counted: false };
      const k = dayKey(now);
      const d = days.get(k) || { views: 0, games: {}, visitors: [] };
      d.views++;
      if (d.visitors.length < MAX_VISITORS_PER_DAY && !d.visitors.includes(h)) d.visitors.push(h);
      const m = /^game:([a-z0-9]{1,40})$/.exec(String(page || ''));
      if (m && GAME_ID.test(m[1])) d.games[m[1]] = (d.games[m[1]] || 0) + 1;
      adapter.put(k, d);
      if (seenRecently.size > 50000) seenRecently.clear();
      if (Math.random() < 0.01) prune();
      return { ok: true, counted: true };
    },
    // The last n days, oldest first, with zero days filled in, plus totals and the top games.
    summary(n) {
      n = Math.min(90, Math.max(1, Number(n) || 7));
      const out = [];
      const totals = { views: 0, uniques: 0, opens: 0 };
      const games = {};
      for (let i = n - 1; i >= 0; i--) {
        const k = dayKey(Date.now() - i * 864e5);
        const d = days.get(k) || { views: 0, games: {}, visitors: [] };
        const opens = Object.values(d.games).reduce((a, b) => a + b, 0);
        out.push({ date: k, views: d.views, uniques: d.visitors.length, opens });
        totals.views += d.views; totals.opens += opens;
        for (const [g, c] of Object.entries(d.games)) games[g] = (games[g] || 0) + c;
      }
      // The hash rotates every day, so a visitor who returns on another day counts once per day.
      totals.uniques = out.reduce((a, d) => a + d.uniques, 0);
      const top = Object.entries(games).map(([id, opens]) => ({ id, opens })).sort((a, b) => b.opens - a.opens).slice(0, 10);
      return { days: out, totals, top };
    }
  };
}

module.exports = { createTrafficStore };
