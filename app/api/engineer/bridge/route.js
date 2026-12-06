// The browser side of the Engineer link: the open design tool long-polls here for the Engineer's tool calls (GET) and posts each result (POST).
// Same ENGINEER_TOKEN as /api/engineer, typed once in the assistant panel. ?tab=<id> names the linked tab; &claim=1 makes it the one linked tab.
import { tokenOk, hasToken, poll, result, claim } from '@/lib/engineerBridge';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const deny = () => Response.json({ error: hasToken() ? 'unauthorized' : 'ENGINEER_TOKEN is not set on the server' }, { status: hasToken() ? 401 : 503 });
const tabOf = u => { const t = u.searchParams.get('tab') || ''; return /^[\w-]{6,64}$/.test(t) ? t : ''; };

export async function GET(req) { if (!tokenOk(req)) return deny(); const u = new URL(req.url), tab = tabOf(u);
  if (!tab) return Response.json({ error: 'tab' }, { status: 400 });
  const first = u.searchParams.get('claim') === '1'; if (first) claim(tab);
  return Response.json(await poll(tab, first ? 0 : 25000), { headers: { 'Cache-Control': 'no-store' } }); }

export async function POST(req) { if (!tokenOk(req)) return deny(); const tab = tabOf(new URL(req.url));
  let b; try { b = await req.json(); } catch (e) { return Response.json({ error: 'bad json' }, { status: 400 }); }
  if (!tab || !b || typeof b.id !== 'string') return Response.json({ error: 'id' }, { status: 400 });
  return Response.json({ ok: result(tab, b.id, b.result === undefined ? { error: 'no result' } : b.result) }); }
