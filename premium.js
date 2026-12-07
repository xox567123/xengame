// Premium codes for XEN GAMES. Each code gives one stretch of premium time and works only once.
const crypto = require('crypto');

// Letters and digits without the easily confused ones (0, O, 1, I, L)
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const DURATIONS = { 1: '1 day', 7: '1 week', 30: '1 month', 180: '6 months', 365: '1 year' };

function normalize(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}
function format(code) {
  return code.slice(0, 4) + '-' + code.slice(4);
}

// adapter: { map: Map(code -> record), put(code, record), del(code) } from storage.js
function createPremiumStore(adapter) {
  const codes = adapter.map;
  function newCode() {
    let c = '';
    const bytes = crypto.randomBytes(8);
    for (let i = 0; i < 8; i++) c += ALPHABET[bytes[i] % ALPHABET.length];
    return c;
  }
  return {
    durations: DURATIONS,
    create(days) {
      days = Math.floor(Number(days));
      if (!DURATIONS[days]) return { ok: false, error: 'Pick 1, 7, 30, 180 or 365 days' };
      let code;
      do { code = newCode(); } while (codes.has(code));
      const rec = { days, created: Date.now(), used: false, usedAt: null };
      codes.set(code, rec);
      adapter.put(code, rec);
      return { ok: true, code: format(code), days, label: DURATIONS[days] };
    },
    redeem(input) {
      const code = normalize(input);
      const rec = codes.get(code);
      if (!rec) return { ok: false, error: 'That code isn’t right.' };
      if (rec.used) return { ok: false, error: 'That code was already used.' };
      rec.used = true;
      rec.usedAt = Date.now();
      adapter.put(code, rec);
      return { ok: true, days: rec.days, label: DURATIONS[rec.days] };
    },
    list() {
      return Array.from(codes.keys())
        .map(code => ({ code: format(code), days: codes.get(code).days, label: DURATIONS[codes.get(code).days] || codes.get(code).days + ' days', created: codes.get(code).created, used: codes.get(code).used, usedAt: codes.get(code).usedAt }))
        .sort((a, b) => b.created - a.created);
    },
    remove(input) {
      const code = normalize(input);
      const rec = codes.get(code);
      if (!rec) return { ok: false, error: 'Code not found.' };
      if (rec.used) return { ok: false, error: 'Used codes can’t be deleted.' };
      codes.delete(code);
      adapter.del(code);
      return { ok: true };
    }
  };
}

module.exports = { createPremiumStore, DURATIONS };
