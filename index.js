// XEN GAMES server for Render.
// 1) PeerJS matching for co-op Dead Wave (/peerjs).
// 2) Leaderboards for the arcade (/scores).
const express = require('express');
const { ExpressPeerServer } = require('peer');
const { createStore } = require('./scores');
const { createPremiumStore } = require('./premium');

const app = express();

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

const store = createStore(process.env.SCORES_FILE || 'scores.json');

app.get('/', (req, res) => res.send('XEN GAMES server is running.'));

app.get('/scores/:game', (req, res) => {
  const n = Math.min(50, Math.max(1, parseInt(req.query.n, 10) || 10));
  res.json(store.top(req.params.game, n));
});

app.post('/scores', plainText, (req, res) => {
  if (limited(req)) return res.status(429).json({ ok: false, error: 'slow down' });
  const b = parseBody(req);
  const r = store.submit(b.game, b.name, b.score);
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
const premium = createPremiumStore(process.env.PREMIUM_FILE || 'premium.json');
app.post('/premium/redeem', plainText, (req, res) => {
  if (limited(req)) return res.status(429).json({ ok: false, error: 'slow down' });
  const r = premium.redeem(parseBody(req).code);
  res.status(r.ok ? 200 : 400).json(r);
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

// All admin actions go through here. The key is inside the message body.
app.post('/admin', plainText, (req, res) => {
  const b = parseBody(req);
  if (!ADMIN_KEY || b.key !== ADMIN_KEY) return res.status(401).json({ ok: false, error: 'not allowed' });
  switch (b.action) {
    case 'listCodes': return res.json(premium.list());
    case 'createCode': { const r = premium.create(b.days); return res.status(r.ok ? 200 : 400).json(r); }
    case 'deleteCode': { const r = premium.remove(b.code); return res.status(r.ok ? 200 : 400).json(r); }
    case 'addScore': { const r = store.submit(b.game, b.name, b.score); return res.status(r.ok ? 200 : 400).json(r); }
    case 'removeScore': return res.json(store.remove(b.game, b.name));
    case 'clearScores': return res.json(store.clear(b.game));
    default: return res.status(400).json({ ok: false, error: 'unknown action' });
  }
});

const port = process.env.PORT || 9000;
const server = app.listen(port, () => console.log('Listening on port ' + port));

const peerServer = ExpressPeerServer(server, { path: '/', allow_discovery: false });
app.use('/peerjs', peerServer);
peerServer.on('connection', client => console.log('Connected: ' + client.getId()));
peerServer.on('disconnect', client => console.log('Left: ' + client.getId()));
