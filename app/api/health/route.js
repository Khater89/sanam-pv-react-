// Railway healthcheck: stays outside the password (see proxy.js).
export const dynamic = 'force-dynamic';
export async function GET() { return new Response('ok', { headers: { 'Cache-Control': 'no-store' } }); }
