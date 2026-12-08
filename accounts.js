// Player accounts for XEN GAMES: username + password, premium time kept on the account,
// the owner account, and blocked IP addresses.
const crypto = require('crypto');

const OWNER_NAME = 'xox567123unspeakable385293130';
const NAME_RE = /^[A-Za-z0-9_]{3,16}$/;
const SESSION_MS = 30 * 864e5;
// Premium time brought over from a browser is capped so it can't be made up without a code
const MAX_CARRY_MS = 366 * 864e5;

const key = u => String(u || '').toLowerCase();
const isOwner = u => key(u) === key(OWNER_NAME);

function hashPassword(pw, salt) {
  return crypto.scryptSync(pw, salt, 64).toString('hex');
}
function samePassword(pw, salt, hash) {
  const a = Buffer.from(hashPassword(pw, salt), 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// adapters from storage.js: accounts (key -> account), sessions (token -> session), blocked (ip -> {ip})
function createAccountStore(accAdapter, sesAdapter, blkAdapter) {
  const accounts = accAdapter.map;
  const sessions = sesAdapter.map;
  const blocked = blkAdapter.map;
  function saveAccount(k) { accAdapter.put(k, accounts.get(k)); }
  function newSession(k) {
    const token = crypto.randomBytes(32).toString('hex');
    const s = { key: k, expires: Date.now() + SESSION_MS };
    sessions.set(token, s);
    sesAdapter.put(token, s);
    return token;
  }
  // Adds premium time brought over from a browser, but never removes any
  function carry(acc, localPremiumUntil) {
    const local = Number(localPremiumUntil) || 0;
    const capped = Math.min(local, Date.now() + MAX_CARRY_MS);
    if (capped > (acc.premiumUntil || 0)) acc.premiumUntil = capped;
  }
  function publicAccount(acc) {
    return { username: acc.username, premiumUntil: acc.premiumUntil || 0 };
  }

  return {
    OWNER_NAME,
    signup(username, password, localPremiumUntil, ip) {
      username = String(username || '').trim();
      password = String(password || '');
      if (!NAME_RE.test(username)) return { ok: false, error: 'Usernames use 3-16 letters, numbers or _.' };
      if (isOwner(username)) return { ok: false, error: 'That username is taken.' };
      if (password.length < 8 || password.length > 100) return { ok: false, error: 'Passwords need 8 to 100 characters.' };
      if (accounts.has(key(username))) return { ok: false, error: 'That username is taken.' };
      const salt = crypto.randomBytes(16).toString('hex');
      const acc = { username, salt, hash: hashPassword(password, salt), premiumUntil: 0, created: Date.now(), lastIp: ip || '' };
      carry(acc, localPremiumUntil);
      accounts.set(key(username), acc);
      saveAccount(key(username));
      const token = newSession(key(username));
      return { ok: true, token, owner: false, admin: false, account: publicAccount(acc) };
    },
    // The owner's password is the admin key on the server. It is never stored.
    login(username, password, localPremiumUntil, adminKey, ip) {
      username = String(username || '').trim();
      password = String(password || '');
      let acc = accounts.get(key(username));
      if (isOwner(username)) {
        if (!adminKey || password !== adminKey) return { ok: false, error: 'Wrong username or password.' };
        if (!acc) { acc = { username: OWNER_NAME, salt: null, hash: null, premiumUntil: 0, created: Date.now() }; accounts.set(key(username), acc); }
      } else if (!acc || !samePassword(password, acc.salt, acc.hash)) {
        return { ok: false, error: 'Wrong username or password.' };
      }
      carry(acc, localPremiumUntil);
      if (ip) acc.lastIp = ip;
      saveAccount(key(acc.username));
      const token = newSession(key(acc.username));
      const owner = isOwner(acc.username);
      return { ok: true, token, owner, admin: owner || !!acc.isAdmin, account: publicAccount(acc) };
    },
    logout(token) {
      if (sessions.has(token)) { sessions.delete(token); sesAdapter.del(token); }
      return { ok: true };
    },
    // Who is signed in with this token (null if no valid session)
    sessionAccount(token) {
      const s = sessions.get(String(token || ''));
      if (!s || s.expires < Date.now()) return null;
      const acc = accounts.get(s.key);
      if (!acc) return null;
      const owner = isOwner(acc.username);
      return { key: s.key, owner, admin: owner || !!acc.isAdmin, account: publicAccount(acc) };
    },
    // Owner only (checked in index.js): make an account an admin, or take that away
    // Ends every session this player has (their next request asks them to sign in again).
    signOutUser(username) {
      if (isOwner(username)) return { ok: false, error: 'The owner cannot be signed out.' };
      const k = key(username);
      if (!accounts.get(k)) return { ok: false, error: 'No such account.' };
      let n = 0;
      for (const [token, s] of [...sessions.entries()]) {
        if (s.key === k) { sessions.delete(token); sesAdapter.del(token); n++; }
      }
      return { ok: true, signedOut: n };
    },
    setAdmin(username, on) {
      if (isOwner(username)) return { ok: false, error: 'The owner is always an admin.' };
      const k = key(username);
      const acc = accounts.get(k);
      if (!acc) return { ok: false, error: 'No such account.' };
      acc.isAdmin = !!on;
      saveAccount(k);
      return { ok: true };
    },
    grantPremium(username, days) {
      const k = key(username);
      if (!accounts.get(k)) return { ok: false, error: 'No such account.' };
      days = Math.floor(Number(days));
      if (![1, 7, 30, 180, 365].includes(days)) return { ok: false, error: 'Pick 1, 7, 30, 180 or 365 days.' };
      return { ok: true, premiumUntil: this.addPremium(k, days) };
    },
    addPremium(k, days) {
      const acc = accounts.get(k);
      if (!acc) return 0;
      const base = Math.max(Date.now(), acc.premiumUntil || 0);
      acc.premiumUntil = base + days * 864e5;
      saveAccount(k);
      return acc.premiumUntil;
    },
    listAccounts() {
      return Array.from(accounts.values())
        .map(a => ({ username: a.username, premiumUntil: a.premiumUntil || 0, created: a.created, lastIp: a.lastIp || '', isAdmin: !!a.isAdmin || isOwner(a.username), owner: isOwner(a.username) }))
        .sort((a, b) => b.created - a.created);
    },
    revokePremium(username) {
      const acc = accounts.get(key(username));
      if (!acc) return { ok: false, error: 'No such account.' };
      acc.premiumUntil = 0;
      saveAccount(key(username));
      return { ok: true };
    },
    isBlocked(ip) { return blocked.has(ip); },
    block(ip) {
      ip = String(ip || '').trim();
      if (!ip || ip.length > 64) return { ok: false, error: 'Enter an IP address.' };
      blocked.set(ip, { ip });
      blkAdapter.put(ip, { ip });
      return { ok: true };
    },
    unblock(ip) {
      blocked.delete(ip);
      blkAdapter.del(ip);
      return { ok: true };
    },
    listBlocked() { return Array.from(blocked.keys()); }
  };
}

module.exports = { createAccountStore, OWNER_NAME };
