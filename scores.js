// Leaderboard storage for XEN GAMES. Keeps each player's best score per game.
const GAME_RE = /^[a-z0-9-]{1,40}$/;
const NAME_RE = /^[A-Za-z0-9 _.\-!]{1,40}$/;
const KEEP_PER_GAME = 100;
// Names are checked with letters only (lowercased, no spaces or symbols), so tricks like "F.U.C.K" are caught too
const BAD_WORDS = ['fuck', 'shit', 'bitch', 'cunt', 'nig', 'coc', 'dic', 'faggot', 'fagg', 'retard', 'asshole', 'dick'];
function isBadName(name) {
  const flat = name.toLowerCase().replace(/[^a-z]/g, '');
  return BAD_WORDS.some(w => flat.includes(w));
}

// adapter: { map: Map(game -> rows), put(game, rows), del(game) } from storage.js
function createStore(adapter) {
  const data = adapter.map;
  function save(game) {
    const list = data.get(game) || [];
    if (list.length) adapter.put(game, list);
    else adapter.del(game);
  }
  return {
    submit(game, name, score) {
      if (typeof game !== 'string' || !GAME_RE.test(game)) return { ok: false, error: 'bad game id' };
      if (typeof name !== 'string') return { ok: false, error: 'bad name' };
      name = name.trim();
      if (!NAME_RE.test(name)) return { ok: false, error: 'bad name' };
      if (isBadName(name)) return { ok: false, error: 'name not allowed' };
      const s = Math.floor(Number(score));
      if (!Number.isFinite(s) || s < 0 || s > 1e9) return { ok: false, error: 'bad score' };
      if (!data.has(game)) data.set(game, []);
      const list = data.get(game);
      const row = list.find(r => r.name.toLowerCase() === name.toLowerCase());
      if (row) { if (s > row.score) row.score = s; else return { ok: true, best: row.score }; }
      else list.push({ name, score: s });
      list.sort((a, b) => b.score - a.score);
      if (list.length > KEEP_PER_GAME) list.length = KEEP_PER_GAME;
      save(game);
      const best = list.find(r => r.name.toLowerCase() === name.toLowerCase());
      return { ok: true, best: best ? best.score : s };
    },
    top(game, n) {
      if (typeof game !== 'string' || !GAME_RE.test(game)) return [];
      return (data.get(game) || []).slice(0, n).map(r => ({ name: r.name, score: r.score }));
    },
    // Overall board: 1st place in a game is worth 3 points, 2nd 2 points, 3rd 1 point. Points add up across all games.
    overall(n) {
      const POINTS = [3, 2, 1];
      const totals = new Map();
      for (const list of data.values()) {
        list.slice(0, POINTS.length).forEach((r, i) => {
          const key = r.name.toLowerCase();
          const t = totals.get(key) || { name: r.name, points: 0 };
          t.points += POINTS[i];
          totals.set(key, t);
        });
      }
      return [...totals.values()]
        .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
        .slice(0, n);
    },
    remove(game, name) {
      const list = data.get(game);
      if (!list) return { ok: true, removed: 0 };
      const before = list.length;
      data.set(game, list.filter(r => r.name.toLowerCase() !== String(name).toLowerCase()));
      save(game);
      return { ok: true, removed: before - data.get(game).length };
    },
    clear(game) {
      const had = (data.get(game) || []).length;
      data.delete(game);
      adapter.del(game);
      return { ok: true, removed: had };
    }
  };
}

module.exports = { createStore };
