// XEN GAMES server for Render.
// 1) PeerJS matching for co-op Dead Wave (/peerjs).
// 2) Leaderboards for the arcade (/scores).
const express = require('express');
const { ExpressPeerServer } = require('peer');
const { createStore } = require('./scores');
const { createPremiumStore } = require('./premium');
const { createFeedbackStore, TYPES: FEEDBACK_TYPES } = require('./feedback');
const { createAccountStore, OWNER_NAME, RANK } = require('./accounts');
const storage = require('./storage');
const { createTrafficStore } = require('./traffic');
// Stores are created at startup, after the saved data is loaded
let store, premium, feedback, accounts, settings, traffic;
// Games the owner has switched off. Stored in the settings store under 'hiddenGames'.
const hiddenGames = () => (settings && settings.map.get('hiddenGames')) || [];

const app = express();
// Behind Render's proxy, use the visitor's real address (for blocking)
app.set('trust proxy', 1);

// Let the arcade page (GitHub Pages) talk to this server.
// This runs before the JSON parser so even error replies carry the CORS headers;
// without them the browser only says "Failed to fetch".
app.use((req, res, next) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Headers', 'Content-Type, x-admin-key');
  res.set('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: '1kb' }));
// Bad JSON or a too-large body gets a readable JSON error instead of an HTML page
app.use((err, req, res, next) => {
  res.status(err.status || 400).json({ ok: false, error: 'bad request' });
});

// Browsers send plain-text requests without a permission check, which avoids the CORS
// "could not reach" failures. The arcade sends JSON inside a text/plain body.
const plainText = express.text({ type: 'text/plain', limit: '2kb' });
function parseBody(req) {
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (e) { return {}; } }
  return req.body || {};
}

// Blocked visitors can't use anything that saves data. The owner's admin actions still work.
app.use((req, res, next) => {
  if (req.method === 'POST' && req.path !== '/admin' && accounts.isBlocked(req.ip)) {
    return res.status(403).json({ ok: false, error: 'Access blocked.' });
  }
  next();
});

// Simple rate limit: 60 score submissions per minute per visitor
const hits = new Map();
function limited(req) {
  const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const h = (hits.get(ip) || []).filter(t => now - t < 60000);
  h.push(now);
  hits.set(ip, h);
  return h.length > 60;
}


app.get('/', (req, res) => res.send('XEN GAMES server is running.'));

// Public: which games are switched off. The arcade hides them for everyone.
app.get('/games/visibility', (req, res) => res.json({ hidden: hiddenGames() }));
// Public: everything the arcade needs at load time (hidden games, the banner, whether scores are paused).
app.get('/site', (req, res) => res.json({
  hidden: hiddenGames(),
  announcement: (settings && settings.map.get('announcement')) || '',
  scoresPaused: !!(settings && settings.map.get('scoresPaused'))
}));

// Visit counts: the arcade sends one hit per page load and per game opened.
app.post('/traffic/hit', plainText, (req, res) => {
  const b = parseBody(req);
  res.json(traffic.hit(req.ip, String(b.page || 'arcade').slice(0, 60)));
});

// Perk: VIP and higher ranks get a star next to their name on leaderboards
function starFor(name) { return RANK[accounts.roleOfName(name)] >= RANK.vip; }
// Must come before /scores/:game, or "overall" would be read as a game id
app.get('/scores/overall', (req, res) => {
  const n = Math.min(50, Math.max(1, parseInt(req.query.n, 10) || 25));
  res.json(store.overall(n).map(r => Object.assign(r, { star: starFor(r.name) })));
});
app.get('/scores/:game', (req, res) => {
  const n = Math.min(50, Math.max(1, parseInt(req.query.n, 10) || 10));
  res.json(store.top(req.params.game, n).map(r => Object.assign(r, { star: starFor(r.name) })));
});

app.post('/scores', plainText, (req, res) => {
  if (limited(req)) return res.status(429).json({ ok: false, error: 'slow down' });
  const b = parseBody(req);
  // Scores are saved under the signed-in account's name, so nobody can post as someone else
  if (settings && settings.map.get('scoresPaused')) return res.status(503).json({ ok: false, error: 'Scores are paused for now. Try again later.' });
  const who = accounts.sessionAccount(b.token);
  if (!who) return res.status(401).json({ ok: false, error: 'Sign in to save scores.' });
  const r = store.submit(b.game, who.account.username, b.score);
  res.status(r.ok ? 200 : 400).json(r);
});

// Admin: remove scores. Set ADMIN_KEY in Render's Environment settings, then send it in the x-admin-key header.
const ADMIN_KEY = process.env.ADMIN_KEY || '';
function isAdmin(req) { return ADMIN_KEY !== '' && req.get('x-admin-key') === ADMIN_KEY; }
app.delete('/admin/scores/:game/:name', (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ ok: false, error: 'not allowed' });
  res.json(store.remove(req.params.game, req.params.name));
});
// Admin: add or update a player's score on a board
app.post('/admin/scores', (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ ok: false, error: 'not allowed' });
  const b = req.body || {};
  const r = store.submit(b.game, b.name, b.score);
  res.status(r.ok ? 200 : 400).json(r);
});
app.delete('/admin/scores/:game', (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ ok: false, error: 'not allowed' });
  res.json(store.clear(req.params.game));
});

// Premium codes: a visitor redeems a one-use code; the admin creates and manages codes.
app.post('/premium/redeem', plainText, (req, res) => {
  if (limited(req)) return res.status(429).json({ ok: false, error: 'slow down' });
  const b = parseBody(req);
  const who = accounts.sessionAccount(b.token);
  if (!who) return res.status(401).json({ ok: false, error: 'Sign in or make an account first.' });
  const r = premium.redeem(b.code);
  if (!r.ok) return res.status(400).json(r);
  const until = accounts.addPremium(who.key, r.days);
  res.json({ ok: true, days: r.days, label: r.label, premiumUntil: until });
});

// Accounts: sign up, log in, check status, log out. A browser's existing premium time moves to the account.
app.post('/account/signup', plainText, (req, res) => {
  if (limited(req)) return res.status(429).json({ ok: false, error: 'slow down' });
  const b = parseBody(req);
  const r = accounts.signup(b.username, b.password, b.localPremiumUntil, req.ip);
  res.status(r.ok ? 200 : 400).json(r);
});
app.post('/account/login', plainText, (req, res) => {
  if (limited(req)) return res.status(429).json({ ok: false, error: 'slow down' });
  const b = parseBody(req);
  const r = accounts.login(b.username, b.password, b.localPremiumUntil, ADMIN_KEY, req.ip);
  res.status(r.ok ? 200 : 401).json(r);
});
app.post('/account/status', plainText, (req, res) => {
  const who = accounts.sessionAccount(parseBody(req).token);
  if (!who) return res.status(401).json({ ok: false, error: 'Not signed in.' });
  res.json({ ok: true, owner: who.owner, role: who.role, admin: who.admin, account: who.account });
});
app.post('/account/logout', plainText, (req, res) => {
  res.json(accounts.logout(parseBody(req).token));
});
app.get('/admin/premium/codes', (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ ok: false, error: 'not allowed' });
  res.json(premium.list());
});
app.post('/admin/premium/codes', (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ ok: false, error: 'not allowed' });
  const r = premium.create((req.body || {}).days);
  res.status(r.ok ? 200 : 400).json(r);
});
app.delete('/admin/premium/codes/:code', (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ ok: false, error: 'not allowed' });
  const r = premium.remove(req.params.code);
  res.status(r.ok ? 200 : 400).json(r);
});

// Complaints, suggestions and bug reports from the arcade page
app.post('/feedback', plainText, (req, res) => {
  if (limited(req)) return res.status(429).json({ ok: false, error: 'slow down' });
  const r = feedback.submit(parseBody(req));
  res.status(r.ok ? 200 : 400).json(r);
});

// XenBot: answers questions the built-in replies don't cover, using Groq.
// The key lives only on the server as the XB_KEY environment variable on Render.
const BOT_URL = 'https://api.groq.com/openai/v1/chat/completions';
const BOT_MODEL = process.env.XB_MODEL || 'llama-3.1-8b-instant';
const botHits = new Map();
function botLimited(req) {
  const ip = req.ip || 'unknown';
  const now = Date.now();
  const h = (botHits.get(ip) || []).filter(t => now - t < 60000);
  h.push(now);
  botHits.set(ip, h);
  return h.length > 20;
}
app.post('/bot/ask', plainText, async (req, res) => {
  const key = process.env.XB_KEY;
  if (!key) return res.status(503).json({ ok: false, error: 'XenBot AI is not set up yet.' });
  if (botLimited(req)) return res.status(429).json({ ok: false, error: 'Slow down a little!' });
  const msg = String(parseBody(req).message || '').trim().slice(0, 500);
  if (!msg) return res.status(400).json({ ok: false, error: 'Say something first.' });
  try {
    const r = await fetch(BOT_URL, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: BOT_MODEL,
        max_tokens: 300,
        messages: [
          { role: 'system', content: 'You are XenBot, the friendly helper for the XEN GAMES arcade. Keep answers short, kind and easy to read for kids. If asked about games, suggest arcade games. Do not share personal data or anything unsafe.' },
          { role: 'user', content: msg }
        ]
      })
    });
    if (!r.ok) return res.status(502).json({ ok: false, error: 'XenBot is taking a nap. Try again soon!' });
    const data = await r.json();
    const text = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
    if (!text.trim()) return res.status(502).json({ ok: false, error: 'XenBot had nothing to say.' });
    res.json({ ok: true, reply: text.trim().slice(0, 1000) });
  } catch (e) {
    res.status(502).json({ ok: false, error: 'XenBot could not reach its brain. Try again soon!' });
  }
});

// Email a player when their feedback is resolved. Needs RESEND_API_KEY and MAIL_FROM set on Render.
const MAIL_API = process.env.EMAIL_API_URL || 'https://api.resend.com/emails';
async function sendEmail(to, subject, text) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (!key || !from) return { ok: false, error: 'Email is not set up yet (RESEND_API_KEY and MAIL_FROM on the server).' };
  try {
    const r = await fetch(MAIL_API, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, text })
    });
    if (!r.ok) {
      // Pass on the email service's own reason (for example, an unverified sender domain)
      let reason = '';
      try { const j = await r.json(); reason = j.message || j.name || ''; } catch (e) {}
      return { ok: false, error: 'The email service replied ' + r.status + (reason ? ': ' + reason : '') + '.' };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: 'Could not reach the email service.' };
  }
}
function resolvedEmail(item) {
  const label = FEEDBACK_TYPES[item.type] || 'feedback';
  const quoted = item.message.length > 500 ? item.message.slice(0, 500) + '…' : item.message;
  return {
    subject: 'Your ' + label + ' was resolved',
    text: 'Hi ' + item.name + ',\n\nThanks for your ' + label + '. We have marked it as resolved.\n\nWhat you sent:\n"' + quoted + '"\n\nThanks for helping make XEN GAMES better.\n\n— XEN GAMES'
  };
}

// All admin actions go through here. The key is inside the message body.
app.post('/admin', plainText, async (req, res) => {
  const b = parseBody(req);
  // The owner can use the admin key or the owner's signed-in session; admins use their session
  const who = b.token ? accounts.sessionAccount(b.token) : null;
  const isOwner = (!!ADMIN_KEY && b.key === ADMIN_KEY) || !!(who && who.owner);
  const actorRole = isOwner ? 'owner' : (who ? who.role : 'member');
  const rank = RANK[actorRole] || 0;
  if (rank < RANK.admin) return res.status(401).json({ ok: false, error: 'not allowed' });
  // Owner only: blocks and making admins
  const ownerOnly = ['blockIp', 'unblockIp', 'listBlocks', 'setAdmin'];
  if (ownerOnly.includes(b.action) && !isOwner) return res.status(403).json({ ok: false, error: 'Only the owner can do that.' });
  // Sr. admin and owner: the Manage 2 tools
  const srOnly = ['grantPremium', 'revokePremium', 'setGameVisible', 'setAnnouncement', 'signOutUser', 'listFeedback', 'deleteFeedback', 'deleteResolvedFeedback', 'resolveFeedback', 'addScore', 'removeScore', 'clearScores', 'setScoresPaused'];
  if (srOnly.includes(b.action) && rank < RANK.srAdmin) return res.status(403).json({ ok: false, error: 'Only Sr. admins and the owner can do that.' });
  switch (b.action) {
    case 'setAdmin': { const r = accounts.setAdmin(b.username, b.on); return res.status(r.ok ? 200 : 400).json(r); }
    case 'grantPremium': { const r = accounts.grantPremium(b.username, b.days); return res.status(r.ok ? 200 : 400).json(r); }
    case 'listFeedback': return res.json(feedback.list());
    case 'deleteFeedback': { const r = feedback.remove(b.id); return res.status(r.ok ? 200 : 400).json(r); }
    case 'deleteResolvedFeedback': return res.json(feedback.removeResolved());
    case 'setRole': { const r = accounts.setRole(actorRole, b.username, b.role); return res.status(r.ok ? 200 : 400).json(r); }
    case 'listAccounts': {
      const rows = accounts.listAccounts();
      // Last IP addresses are only shown to Sr. admins and the owner
      if (rank < RANK.srAdmin) rows.forEach(x => { delete x.lastIp; });
      return res.json(rows);
    }
    case 'revokePremium': { const r = accounts.revokePremium(b.username); return res.status(r.ok ? 200 : 400).json(r); }
    case 'listBlocks': return res.json(accounts.listBlocked());
    case 'blockIp': return res.json(accounts.block(b.ip));
    case 'unblockIp': return res.json(accounts.unblock(b.ip));
    case 'resolveFeedback': {
      const r = feedback.resolve(b.id);
      if (!r.ok) return res.status(400).json(r);
      const mail = resolvedEmail(r.item);
      const sent = await sendEmail(r.item.email, mail.subject, mail.text);
      return res.json({ ok: true, emailed: sent.ok, emailError: sent.error || null });
    }
    case 'setGameVisible': {
      const game = String(b.game || '').slice(0, 40);
      if (!game) return res.status(400).json({ ok: false, error: 'Pick a game.' });
      const hidden = new Set(hiddenGames());
      if (b.visible) hidden.delete(game); else hidden.add(game);
      settings.put('hiddenGames', [...hidden]);
      return res.json({ ok: true, hidden: [...hidden] });
    }
    case 'trafficSummary': return res.json(traffic.summary(b.days));
    case 'setAnnouncement': {
      const text = String(b.text || '').trim().slice(0, 200);
      settings.put('announcement', text);
      return res.json({ ok: true, announcement: text });
    }
    case 'setScoresPaused': {
      settings.put('scoresPaused', !!b.on);
      return res.json({ ok: true, scoresPaused: !!b.on });
    }
    case 'signOutUser': {
      const r = accounts.signOutUser(b.username);
      return res.status(r.ok ? 200 : 400).json(r);
    }
    case 'listCodes': return res.json(premium.list());
    case 'createCode': { const r = premium.create(b.days); return res.status(r.ok ? 200 : 400).json(r); }
    case 'deleteCode': { const r = premium.remove(b.code); return res.status(r.ok ? 200 : 400).json(r); }
    case 'addScore': { const r = store.submit(b.game, b.name, b.score); return res.status(r.ok ? 200 : 400).json(r); }
    case 'removeScore': return res.json(store.remove(b.game, b.name));
    case 'clearScores': return res.json(store.clear(b.game));
    default: return res.status(400).json({ ok: false, error: 'unknown action' });
  }
});

async function start() {
  await storage.init();
  store = createStore(await storage.adapter('scores', process.env.SCORES_FILE || 'scores.json'));
  premium = createPremiumStore(await storage.adapter('premium', process.env.PREMIUM_FILE || 'premium.json'));
  feedback = createFeedbackStore(await storage.adapter('feedback', process.env.FEEDBACK_FILE || 'feedback.json'));
  settings = await storage.adapter('settings', process.env.SETTINGS_FILE || 'settings.json');
  traffic = createTrafficStore(await storage.adapter('traffic', process.env.TRAFFIC_FILE || 'traffic.json'), process.env.TRAFFIC_SALT);
  accounts = createAccountStore(
    await storage.adapter('accounts', process.env.ACCOUNTS_FILE || 'accounts.json'),
    await storage.adapter('sessions', process.env.SESSIONS_FILE || 'sessions.json'),
    await storage.adapter('blocked', process.env.BLOCKS_FILE || 'blocks.json')
  );

  const port = process.env.PORT || 9000;
  const server = app.listen(port, () => console.log('Listening on port ' + port));
  const peerServer = ExpressPeerServer(server, { path: '/', allow_discovery: false });
  app.use('/peerjs', peerServer);
  peerServer.on('connection', client => console.log('Connected: ' + client.getId()));
  peerServer.on('disconnect', client => console.log('Left: ' + client.getId()));
}
start().catch(e => { console.error('Could not start:', e); process.exit(1); });
