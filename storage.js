// Saves XEN GAMES data. With DATABASE_URL set (Neon Postgres), data lives in the database and survives restarts.
// Without it, data is saved to local JSON files (fine for testing, but lost on Render's free plan).
const fs = require('fs');

let pool = null;

async function init() {
  if (!process.env.DATABASE_URL) {
    console.log('No DATABASE_URL set: saving to local files.');
    return;
  }
  try {
    const { Pool } = require('pg');
    const local = /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL);
    // Neon needs SSL; a database on this computer doesn't use it
    pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: local ? false : { rejectUnauthorized: false }, max: 3 });
    await pool.query('CREATE TABLE IF NOT EXISTS kv (ns text NOT NULL, id text NOT NULL, data jsonb NOT NULL, PRIMARY KEY (ns, id))');
    console.log('Using the database for saved data.');
  } catch (e) {
    // Keep the server running on local files rather than going down. Check DATABASE_URL in Render.
    console.error('DATABASE ERROR, saving to local files instead:', e.message);
    pool = null;
  }
}

// Returns { map, put(id, value), del(id) }. map holds everything saved under this name.
async function adapter(ns, file) {
  if (pool) {
    const r = await pool.query('SELECT id, data FROM kv WHERE ns = $1', [ns]);
    const map = new Map(r.rows.map(x => [x.id, x.data]));
    return {
      map,
      put(id, value) {
        map.set(id, value);
        pool.query('INSERT INTO kv (ns, id, data) VALUES ($1, $2, $3::jsonb) ON CONFLICT (ns, id) DO UPDATE SET data = EXCLUDED.data',
          [ns, id, JSON.stringify(value)]).catch(e => console.error('Database save failed:', e.message));
      },
      del(id) {
        map.delete(id);
        pool.query('DELETE FROM kv WHERE ns = $1 AND id = $2', [ns, id]).catch(e => console.error('Database delete failed:', e.message));
      }
    };
  }
  let map = new Map();
  try { map = new Map(Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')))); } catch (e) {}
  // Saved straight away on each change, so nothing is lost if the server stops
  function schedule() {
    try { fs.writeFileSync(file, JSON.stringify(Object.fromEntries(map))); }
    catch (e) { console.error('Could not save ' + file + ':', e.message); }
  }
  return {
    map,
    put(id, value) { map.set(id, value); schedule(); },
    del(id) { map.delete(id); schedule(); }
  };
}

module.exports = { init, adapter };
