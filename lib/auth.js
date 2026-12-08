// Password gate for the whole tool. The password lives in the Railway variable APP_PASSWORD; when it is not set the tool stays open.
// The login cookie is a browser-session cookie (gone when the browser closes) and also expires after MAX_HOURS even if the browser
// keeps it. It holds the login time and a SHA-256 of the password with that time (never the password itself), so changing
// APP_PASSWORD logs everyone out.
export const COOKIE = 'sanam_auth';
export const MAX_HOURS = 12;

export const password = () => (process.env.APP_PASSWORD || '').trim();

async function sha(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), b => b.toString(16).padStart(2, '0')).join('');
}

export async function sessionValue(pw = password(), t = Date.now()) {
  return t + '.' + await sha('sanam-pv-auth-v2:' + t + ':' + pw);
}

export async function validSession(v, pw = password()) {
  const m = /^(\d{10,16})\.([0-9a-f]{64})$/.exec(String(v || ''));
  if (!m) return false;
  const t = Number(m[1]), age = Date.now() - t;
  if (age < -60000 || age > MAX_HOURS * 3600000) return false;
  return same(v, await sessionValue(pw, t));
}

export function same(a, b) { // constant-time compare of two strings
  a = String(a || ''); b = String(b || '');
  let r = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) r |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return r === 0;
}
