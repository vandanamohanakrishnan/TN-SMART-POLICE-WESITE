// Password hashing + JWT using only the Web Crypto API (works in Workers).
const enc = new TextEncoder();
const dec = new TextDecoder();
// Workers cap PBKDF2 at 100,000 iterations.
const ITERATIONS = 100000;

export function b64uEncode(bytes) {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function b64uDecode(str) {
  let s = str.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return Uint8Array.from(atob(s), c => c.charCodeAt(0));
}
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt, ITERATIONS);
  return `pbkdf2$${ITERATIONS}$${b64uEncode(salt)}$${b64uEncode(hash)}`;
}
export async function verifyPassword(password, stored) {
  try {
    const [scheme, iter, salt, hash] = stored.split('$');
    if (scheme !== 'pbkdf2') return false;
    const actual = await pbkdf2(password, b64uDecode(salt), Number(iter));
    return safeEqual(actual, b64uDecode(hash));
  } catch { return false; }
}

async function hmacKey(secret, usages) {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, usages);
}
export async function createToken(user, secret, minutes) {
  const header = b64uEncode(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payload = b64uEncode(enc.encode(JSON.stringify({
    sub: user.username, role: user.role, exp: Math.floor(Date.now() / 1000) + minutes * 60,
  })));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret, ['sign']), enc.encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64uEncode(sig)}`;
}
export async function verifyToken(token, secret) {
  try {
    const [h, p, s] = token.split('.');
    if (!h || !p || !s) return null;
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret, ['verify']), b64uDecode(s), enc.encode(`${h}.${p}`));
    if (!ok) return null;
    const payload = JSON.parse(dec.decode(b64uDecode(p)));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch { return null; }
}
