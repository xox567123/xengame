// Complaints, suggestions and bug reports for XEN GAMES.
const fs = require('fs');

const TYPES = { complaint: 'complaint', suggestion: 'suggestion', bug: 'bug report' };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function createFeedbackStore(file) {
  let data = { items: [] };
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { data = { items: [] }; }
  if (!Array.isArray(data.items)) data.items = [];
  let saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { fs.writeFileSync(file, JSON.stringify(data)); }
      catch (e) { console.error('Could not save feedback:', e.message); }
    }, 500);
  }
  return {
    types: TYPES,
    submit(input) {
      const type = String((input && input.type) || '');
      const name = String((input && input.name) || '').trim();
      const email = String((input && input.email) || '').trim();
      const message = String((input && input.message) || '').trim();
      if (!TYPES[type]) return { ok: false, error: 'Pick complaint, suggestion or bug report.' };
      if (name.length < 1 || name.length > 24 || /[\u0000-\u001f]/.test(name)) return { ok: false, error: 'Enter a username (up to 24 characters).' };
      if (!EMAIL_RE.test(email) || email.length > 200) return { ok: false, error: 'Enter a valid email address.' };
      if (message.length < 5 || message.length > 1000) return { ok: false, error: 'Write 5 to 1000 characters.' };
      const item = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), type, name, email, message, created: Date.now(), status: 'open', resolvedAt: null };
      data.items.push(item);
      if (data.items.length > 2000) data.items.splice(0, data.items.length - 2000);
      save();
      return { ok: true, id: item.id };
    },
    list() {
      return data.items.slice().sort((a, b) => b.created - a.created);
    },
    resolve(id) {
      const item = data.items.find(x => x.id === String(id));
      if (!item) return { ok: false, error: 'Not found.' };
      if (item.status !== 'resolved') { item.status = 'resolved'; item.resolvedAt = Date.now(); save(); }
      return { ok: true, item: Object.assign({}, item) };
    }
  };
}

module.exports = { createFeedbackStore, TYPES };
