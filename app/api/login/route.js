// Checks the password typed on /login and sets the login cookie (POST), or logs out (GET ?out=1 or DELETE).
import { COOKIE, MAX_AGE, password, sessionValue, same } from '@/lib/auth';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const safeNext = n => (typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') && !n.startsWith('/\\') ? n : '/');
// Relative Location: behind Railway's proxy req.url says localhost, so an absolute URL would send the browser there.
const go = (req, path) => new Response(null, { status: 303, headers: { Location: path } });
const secure = req => req.headers.get('x-forwarded-proto') === 'https' || new URL(req.url).protocol === 'https:';

export async function POST(req) {
  const f = await req.formData().catch(() => null);
  const typed = f ? String(f.get('password') || '') : '', next = safeNext(f && f.get('next'));
  const pw = password();
  if (!pw) return go(req, next);
  if (!same(typed.trim(), pw)) {
    await new Promise(r => setTimeout(r, 800)); // slows down guessing
    return go(req, '/login?e=1' + (next !== '/' ? '&next=' + encodeURIComponent(next) : ''));
  }
  const r = go(req, next);
  r.headers.append('Set-Cookie', `${COOKIE}=${await sessionValue(pw)}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; SameSite=Lax${secure(req) ? '; Secure' : ''}`);
  return r;
}

function logout(req) { const r = go(req, '/login'); r.headers.append('Set-Cookie', `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`); return r; }
export async function GET(req) { return new URL(req.url).searchParams.get('out') ? logout(req) : go(req, '/login'); }
export async function DELETE(req) { return logout(req); }
