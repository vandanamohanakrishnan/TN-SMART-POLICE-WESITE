// Schema + seed data. Created automatically on first request, so no manual
// migration step is needed after deploying.
export const DISTRICTS = [
  'Ariyalur', 'Chengalpattu', 'Chennai', 'Coimbatore', 'Cuddalore', 'Dharmapuri', 'Dindigul', 'Erode',
  'Kallakurichi', 'Kancheepuram', 'Kanniyakumari', 'Karur', 'Krishnagiri', 'Madurai', 'Mayiladuthurai',
  'Nagapattinam', 'Namakkal', 'Perambalur', 'Pudukkottai', 'Ramanathapuram', 'Ranipet', 'Salem',
  'Sivaganga', 'Tenkasi', 'Thanjavur', 'Theni', 'Thoothukudi', 'Tiruchirappalli', 'Tirunelveli',
  'Tirupathur', 'Tiruppur', 'Tiruvallur', 'Tiruvannamalai', 'The Nilgiris', 'Vellore', 'Viluppuram',
  'Virudhunagar', 'Tiruvarur',
];
const DEMO_STATIONS = [
  ['DEMO-CHN-001', 'Chennai Training Station (DEMO)', 'Chennai'],
  ['DEMO-CBE-001', 'Coimbatore Training Station (DEMO)', 'Coimbatore'],
  ['DEMO-MDU-001', 'Madurai Training Station (DEMO)', 'Madurai'],
];

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     username TEXT NOT NULL UNIQUE,
     password_hash TEXT NOT NULL,
     role TEXT NOT NULL DEFAULT 'ADMIN',
     active INTEGER NOT NULL DEFAULT 1)`,
  `CREATE TABLE IF NOT EXISTS districts (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     name TEXT NOT NULL UNIQUE)`,
  `CREATE TABLE IF NOT EXISTS police_stations (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     station_code TEXT NOT NULL UNIQUE,
     name TEXT NOT NULL,
     district_id INTEGER NOT NULL REFERENCES districts(id),
     address TEXT,
     record_type TEXT NOT NULL DEFAULT 'DEMO',
     active INTEGER NOT NULL DEFAULT 1)`,
  `CREATE INDEX IF NOT EXISTS idx_stations_district ON police_stations(district_id)`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     username TEXT NOT NULL,
     action TEXT NOT NULL,
     entity_type TEXT NOT NULL,
     entity_id TEXT NOT NULL,
     created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS login_attempts (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     username TEXT NOT NULL,
     ip TEXT NOT NULL,
     created_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_attempts ON login_attempts(ip, username, created_at)`,
];

let ready = null;
export function ensureSchema(db) {
  if (!ready) ready = init(db).catch(err => { ready = null; throw err; });
  return ready;
}

async function init(db) {
  let count = 0;
  try {
    count = (await db.prepare('SELECT COUNT(*) AS c FROM districts').first('c')) || 0;
  } catch { count = -1; } // tables not created yet
  if (count === DISTRICTS.length) return;
  await db.batch(SCHEMA.map(sql => db.prepare(sql)));
  await db.batch(DISTRICTS.map(n => db.prepare('INSERT OR IGNORE INTO districts (name) VALUES (?)').bind(n)));
  await db.batch(DEMO_STATIONS.map(([code, name, district]) =>
    db.prepare(`INSERT OR IGNORE INTO police_stations (station_code, name, district_id, address, record_type)
                SELECT ?, ?, id, 'Fictional training record', 'DEMO' FROM districts WHERE name = ?`)
      .bind(code, name, district)));
}

// JWT signing key: use the JWT_SECRET secret if set, otherwise generate one
// once and keep it in D1 so every Worker instance shares it.
let cachedSecret = null;
export async function getSecret(env) {
  if (env.JWT_SECRET) return env.JWT_SECRET;
  if (cachedSecret) return cachedSecret;
  const fresh = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(48))));
  await env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('jwt_secret', ?)").bind(fresh).run();
  cachedSecret = await env.DB.prepare("SELECT value FROM settings WHERE key = 'jwt_secret'").first('value');
  return cachedSecret;
}
