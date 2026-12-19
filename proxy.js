// Asks for the tool's password (APP_PASSWORD) before any page or API opens.
// Left open: read-only project links /view/<token> (one project, nothing saved), the login page itself, the Railway healthcheck /api/health, static files, and /api/engineer (the MCP endpoint and its browser bridge), which already
// check ENGINEER_TOKEN, so the sanam-team Engineer and Claude's MCP connector keep working without the password.
import { NextResponse } from 'next/server';
import { COOKIE, password, validSession } from '@/lib/auth';

export async function proxy(req) {
  const pw = password();
  if (!pw) return NextResponse.next();
  const { pathname, search } = req.nextUrl;
  if (pathname.startsWith('/view/')) return NextResponse.next(); // read-only project links: the Supabase token check decides what they show
  if (pathname === '/login' || pathname === '/api/login' || pathname === '/api/health' || pathname === '/api/engineer' || pathname.startsWith('/api/engineer/')) return NextResponse.next();
  if (await validSession(req.cookies.get(COOKIE)?.value, pw)) return NextResponse.next();
  if (pathname.startsWith('/api/')) return Response.json({ error: 'login required' }, { status: 401 });
  // Build the address from the host the browser asked for: behind Railway's proxy req.url says localhost.
  const h = req.headers, host = (h.get('x-forwarded-host') || h.get('host') || '').split(',')[0].trim();
  const proto = (h.get('x-forwarded-proto') || req.nextUrl.protocol.replace(':', '')).split(',')[0].trim();
  const u = new URL('/login', host ? proto + '://' + host : req.url);
  if (pathname !== '/') u.searchParams.set('next', pathname + search);
  return NextResponse.redirect(u);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon\\.ico|icon\\.png|apple-icon\\.png|logo\\.png|manifest\\.webmanifest|icons/).*)'],
};
