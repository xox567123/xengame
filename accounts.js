// Player accounts for XEN GAMES: username + password, premium time kept on the account,
// the owner account, and blocked IP addresses.
const fs = require('fs');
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

function createAccountStore(file) {
  let data = { accounts: {}, sessions: {}, blocked: [] };
  try { data = Object.assign(data, JSON.parse(fs.readFileSync(file, 'utf8'))); } catch (e) {}
  let saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { fs.writeFileSync(file, JSON.stringify(data)); }
      catch (e) { console.error('Could not save accounts:', e.message); }
    }, 300);
  }
  function newSession(k) {
    const token = crypto.randomBytes(32).toString('hex');
    data.sessions[token] = { key: k, expires: Date.now() + SESSION_MS };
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
      if (data.accounts[key(username)]) return { ok: false, error: 'That username is taken.' };
      const salt = crypto.randomBytes(16).toString('hex');
      const acc = { username, salt, hash: hashPassword(password, salt), premiumUntil: 0, created: Date.now(), lastIp: ip || '' };
      carry(acc, localPremiumUntil);
      data.accounts[key(username)] = acc;
      const token = newSession(key(username));
      save();
      return { ok: true, token, owner: false, account: publicAccount(acc) };
    },
    // The owner's password is the admin key on the server. It is never stored.
    login(username, password, localPremiumUntil, adminKey, ip) {
      username = String(username || '').trim();
      password = String(password || '');
      let acc = data.accounts[key(username)];
      if (isOwner(username)) {
        if (!adminKey || password !== adminKey) return { ok: false, error: 'Wrong username or password.' };
        if (!acc) acc = data.accounts[key(username)] = { username: OWNER_NAME, salt: null, hash: null, premiumUntil: 0, created: Date.now() };
      } else if (!acc || !samePassword(password, acc.salt, acc.hash)) {
        return { ok: false, error: 'Wrong username or password.' };
      }
      carry(acc, localPremiumUntil);
      if (ip) acc.lastIp = ip;
      const token = newSession(key(acc.username));
      save();
      return { ok: true, token, owner: isOwner(acc.username), account: publicAccount(acc) };
    },
    logout(token) {
      if (data.sessions[token]) { delete data.sessions[token]; save(); }
      return { ok: true };
    },
    // Who is signed in with this token (null if no valid session)
    sessionAccount(token) {
      const s = data.sessions[String(token || '')];
      if (!s || s.expires < Date.now()) return null;
      const acc = data.accounts[s.key];
      if (!acc) return null;
      return { key: s.key, owner: isOwner(acc.username), account: publicAccount(acc) };
    },
    addPremium(k, days) {
      const acc = data.accounts[k];
      if (!acc) return 0;
      const base = Math.max(Date.now(), acc.premiumUntil || 0);
      acc.premiumUntil = base + days * 864e5;
      save();
      return acc.premiumUntil;
    },
    listAccounts() {
      return Object.values(data.accounts)
        .map(a => ({ username: a.username, premiumUntil: a.premiumUntil || 0, created: a.created, lastIp: a.lastIp || '' }))
        .sort((a, b) => b.created - a.created);
    },
    revokePremium(username) {
      const acc = data.accounts[key(username)];
      if (!acc) return { ok: false, error: 'No such account.' };
      acc.premiumUntil = 0;
      save();
      return { ok: true };
    },
    isBlocked(ip) { return data.blocked.includes(ip); },
    block(ip) {
      ip = String(ip || '').trim();
      if (!ip || ip.length > 64) return { ok: false, error: 'Enter an IP address.' };
      if (!data.blocked.includes(ip)) data.blocked.push(ip);
      save();
      return { ok: true };
    },
    unblock(ip) {
      data.blocked = data.blocked.filter(x => x !== ip);
      save();
      return { ok: true };
    },
    listBlocked() { return data.blocked.slice(); }
  };
}

module.exports = { createAccountStore, OWNER_NAME };
