// Complaints, suggestions and bug reports for XEN GAMES.
const TYPES = { complaint: 'complaint', suggestion: 'suggestion', bug: 'bug report' };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// adapter: { map: Map(id -> item), put(id, item), del(id) } from storage.js
function createFeedbackStore(adapter) {
  const items = adapter.map;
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
      items.set(item.id, item);
      adapter.put(item.id, item);
      if (items.size > 2000) {
        const oldest = Array.from(items.values()).sort((a, b) => a.created - b.created).slice(0, items.size - 2000);
        oldest.forEach(x => { items.delete(x.id); adapter.del(x.id); });
      }
      return { ok: true, id: item.id };
    },
    list() {
      return Array.from(items.values()).sort((a, b) => b.created - a.created);
    },
    // Only resolved feedback can be deleted, so nothing still waiting for an answer goes missing
    remove(id) {
      const item = items.get(String(id));
      if (!item) return { ok: false, error: 'Not found.' };
      if (item.status !== 'resolved') return { ok: false, error: 'Resolve it before deleting it.' };
      items.delete(item.id);
      adapter.del(item.id);
      return { ok: true };
    },
    // Deletes every resolved item and returns how many went
    removeResolved() {
      const done = Array.from(items.values()).filter(x => x.status === 'resolved');
      done.forEach(x => { items.delete(x.id); adapter.del(x.id); });
      return { ok: true, removed: done.length };
    },
    resolve(id) {
      const item = items.get(String(id));
      if (!item) return { ok: false, error: 'Not found.' };
      if (item.status !== 'resolved') {
        item.status = 'resolved';
        item.resolvedAt = Date.now();
        adapter.put(item.id, item);
      }
      return { ok: true, item: Object.assign({}, item) };
    }
  };
}

module.exports = { createFeedbackStore, TYPES };
