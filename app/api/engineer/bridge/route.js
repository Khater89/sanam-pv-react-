// The browser side of the Engineer link: the open design tool long-polls here for the Engineer's tool calls (GET) and posts each result (POST).
// Same ENGINEER_TOKEN as /api/engineer, typed once in the assistant panel.
import { tokenOk, hasToken, poll, result } from '@/lib/engineerBridge';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const deny = () => Response.json({ error: hasToken() ? 'unauthorized' : 'ENGINEER_TOKEN is not set on the server' }, { status: hasToken() ? 401 : 503 });

export async function GET(req) { if (!tokenOk(req)) return deny(); return Response.json({ calls: await poll(25000) }, { headers: { 'Cache-Control': 'no-store' } }); }

export async function POST(req) { if (!tokenOk(req)) return deny();
  let b; try { b = await req.json(); } catch (e) { return Response.json({ error: 'bad json' }, { status: 400 }); }
  if (!b || typeof b.id !== 'string') return Response.json({ error: 'id' }, { status: 400 });
  return Response.json({ ok: result(b.id, b.result === undefined ? { error: 'no result' } : b.result) }); }
