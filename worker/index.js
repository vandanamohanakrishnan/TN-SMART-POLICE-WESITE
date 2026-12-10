import { ensureSchema, getSecret } from './db.js';
import { hashPassword, verifyPassword, createToken, verifyToken } from './auth.js';
export { DashboardHub } from './hub.js';

const DEFAULT_ADMIN_PASSWORD = 'DemoAdmin@123';
const MAX_FAILED_LOGINS = 5;
const LOCK_WINDOW_SECONDS = 15 * 60;

class HttpError extends Error {
  constructor(status, detail) { super(detail); this.status = status; this.detail = detail; }
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  const allowed = (env.CORS_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Vary': 'Origin',
  };
}
function json(data, status, extra) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff', ...extra },
  });
}

async function requireUser(request, env, tokenOverride) {
  const header = request.headers.get('Authorization') || '';
  const token = tokenOverride || (header.startsWith('Bearer ') ? header.slice(7) : '');
  if (!token) throw new HttpError(401, 'Not authenticated');
  const payload = await verifyToken(token, await getSecret(env));
  if (!payload) throw new HttpError(401, 'Invalid or expired login token');
  const user = await env.DB.prepare('SELECT id, username, role FROM users WHERE username = ? AND active = 1')
    .bind(payload.sub).first();
  if (!user) throw new HttpError(401, 'Account unavailable');
  return user;
}
async function requireAdmin(request, env) {
  const user = await requireUser(request, env);
  if (user.role !== 'ADMIN') throw new HttpError(403, 'Administrator permission required');
  return user;
}
async function readJson(request) {
  try { return await request.json(); } catch { throw new HttpError(400, 'Request body must be valid JSON'); }
}

async function login(request, env) {
  const body = await readJson(request);
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!username || !password) throw new HttpError(422, 'Username and password are required');

  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const now = Math.floor(Date.now() / 1000);
  const failures = await env.DB.prepare(
    'SELECT COUNT(*) AS c FROM login_attempts WHERE ip = ? AND username = ? AND created_at > ?')
    .bind(ip, username, now - LOCK_WINDOW_SECONDS).first('c');
  if (failures >= MAX_FAILED_LOGINS) {
    throw new HttpError(429, 'Too many failed sign-in attempts. Try again in 15 minutes.');
  }

  // First sign-in bootstraps the admin account (password from ADMIN_PASSWORD secret).
  if (username === 'admin') {
    const exists = await env.DB.prepare("SELECT 1 FROM users WHERE username = 'admin'").first();
    if (!exists) {
      const hash = await hashPassword(env.ADMIN_PASSWORD || DEFAULT_ADMIN_PASSWORD);
      await env.DB.prepare("INSERT OR IGNORE INTO users (username, password_hash, role) VALUES ('admin', ?, 'ADMIN')")
        .bind(hash).run();
    }
  }

  const user = await env.DB.prepare('SELECT * FROM users WHERE username = ? AND active = 1').bind(username).first();
  const ok = user ? await verifyPassword(password, user.password_hash) : false;
  if (!ok) {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO login_attempts (username, ip, created_at) VALUES (?, ?, ?)').bind(username, ip, now),
      env.DB.prepare('DELETE FROM login_attempts WHERE created_at < ?').bind(now - 86400),
    ]);
    throw new HttpError(401, 'Incorrect username or password');
  }
  const minutes = Number(env.ACCESS_TOKEN_MINUTES) || 60;
  return { access_token: await createToken(user, await getSecret(env), minutes),
    token_type: 'bearer', username: user.username, role: user.role };
}

function validateStation(body) {
  const code = typeof body.station_code === 'string' ? body.station_code.trim() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const address = typeof body.address === 'string' ? body.address.trim() : '';
  const districtId = Number(body.district_id);
  if (code.length < 3 || code.length > 40) throw new HttpError(422, 'Station code must be 3-40 characters.');
  if (name.length < 3 || name.length > 150) throw new HttpError(422, 'Station name must be 3-150 characters.');
  if (!Number.isInteger(districtId) || districtId < 1) throw new HttpError(422, 'Please select a district.');
  if (address.length > 300) throw new HttpError(422, 'Address must be 300 characters or fewer.');
  return { code, name, address: address || null, districtId };
}

async function broadcast(env, message) {
  try {
    const stub = env.HUB.get(env.HUB.idFromName('dashboard'));
    await stub.fetch('https://hub/broadcast', { method: 'POST', body: JSON.stringify(message) });
  } catch { /* live refresh is best-effort; the save already succeeded */ }
}

async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method;

  if (path === '/health') {
    return json({ status: 'ok', mode: 'college-demo', government_connected: false, runtime: 'cloudflare-workers' }, 200);
  }

  await ensureSchema(env.DB);

  if (path === '/ws/dashboard') {
    if (request.headers.get('Upgrade') !== 'websocket') throw new HttpError(426, 'Expected a WebSocket request');
    await requireUser(request, env, url.searchParams.get('token'));
    return env.HUB.get(env.HUB.idFromName('dashboard')).fetch(request);
  }

  if (path === '/api/auth/login' && method === 'POST') return json(await login(request, env), 200);

  if (path === '/api/me' && method === 'GET') {
    const u = await requireUser(request, env);
    return json({ username: u.username, role: u.role }, 200);
  }

  if (path === '/api/districts' && method === 'GET') {
    await requireUser(request, env);
    const { results } = await env.DB.prepare('SELECT id, name FROM districts ORDER BY name').all();
    return json(results, 200);
  }

  if (path === '/api/stations' && method === 'GET') {
    await requireUser(request, env);
    const { results } = await env.DB.prepare(
      `SELECT s.id, s.station_code, s.name, d.name AS district, d.id AS district_id,
              s.address, s.record_type, s.active
         FROM police_stations s JOIN districts d ON d.id = s.district_id
        ORDER BY d.name, s.name`).all();
    return json(results.map(r => ({ ...r, active: !!r.active })), 200);
  }

  if (path === '/api/stations' && method === 'POST') {
    const user = await requireAdmin(request, env);
    const { code, name, address, districtId } = validateStation(await readJson(request));
    const district = await env.DB.prepare('SELECT id FROM districts WHERE id = ?').bind(districtId).first();
    if (!district) throw new HttpError(404, 'District not found');
    if (await env.DB.prepare('SELECT 1 FROM police_stations WHERE station_code = ?').bind(code).first()) {
      throw new HttpError(409, 'Station code already exists');
    }
    try {
      await env.DB.batch([
        env.DB.prepare(`INSERT INTO police_stations (station_code, name, district_id, address, record_type)
                        VALUES (?, ?, ?, ?, 'DEMO')`).bind(code, name, districtId, address),
        env.DB.prepare(`INSERT INTO audit_logs (username, action, entity_type, entity_id)
                        VALUES (?, 'CREATE', 'PoliceStation', CAST(last_insert_rowid() AS TEXT))`).bind(user.username),
      ]);
    } catch (err) {
      if (String(err).includes('UNIQUE')) throw new HttpError(409, 'Station code already exists');
      throw err;
    }
    const id = await env.DB.prepare('SELECT id FROM police_stations WHERE station_code = ?').bind(code).first('id');
    await broadcast(env, { type: 'station_created', station_id: id });
    return json({ message: 'Demonstration station created', id }, 200);
  }

  if (path === '/api/dashboard' && method === 'GET') {
    await requireUser(request, env);
    const db = env.DB;
    const [districts, stations, demo, byDistrict] = await Promise.all([
      db.prepare('SELECT COUNT(*) AS c FROM districts').first('c'),
      db.prepare('SELECT COUNT(*) AS c FROM police_stations WHERE active = 1').first('c'),
      db.prepare("SELECT COUNT(*) AS c FROM police_stations WHERE record_type = 'DEMO'").first('c'),
      db.prepare(`SELECT d.name AS district, COUNT(s.id) AS stations
                    FROM districts d LEFT JOIN police_stations s ON s.district_id = d.id
                   GROUP BY d.id ORDER BY d.name`).all(),
    ]);
    return json({
      state: 'Tamil Nadu', districts, stations_in_database: stations, demo_stations: demo,
      fir_count: null, personnel_count: null, case_count: null, missing_person_count: null,
      data_notice: 'FIR, personnel, case and missing-person totals are not connected to official systems.',
      stations_by_district: byDistrict.results, data_mode: 'DEMONSTRATION',
    }, 200);
  }

  throw new HttpError(404, 'Not found');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isApi = url.pathname === '/health' || url.pathname.startsWith('/api/') || url.pathname.startsWith('/ws/');
    if (!isApi) return env.ASSETS.fetch(request); // static frontend

    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      const res = await route(request, env);
      if (res.status === 101 || !Object.keys(cors).length) return res;
      const out = new Response(res.body, res);
      for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
      return out;
    } catch (err) {
      if (err instanceof HttpError) return json({ detail: err.detail }, err.status, cors);
      console.error('Unhandled error', err);
      return json({ detail: 'Internal server error' }, 500, cors);
    }
  },
};
