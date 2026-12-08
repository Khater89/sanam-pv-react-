// Password gate for the whole tool. The password lives in the Railway variable APP_PASSWORD; when it is not set the tool stays open.
// The login cookie holds a SHA-256 of the password (never the password itself), so changing APP_PASSWORD logs everyone out.
export const COOKIE = 'sanam_auth';
export const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export const password = () => (process.env.APP_PASSWORD || '').trim();

export async function sessionValue(pw = password()) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('sanam-pv-auth:' + pw));
  return Array.from(new Uint8Array(d), b => b.toString(16).padStart(2, '0')).join('');
}

export function same(a, b) { // constant-time compare of two strings
  a = String(a || ''); b = String(b || '');
  let r = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) r |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return r === 0;
}
