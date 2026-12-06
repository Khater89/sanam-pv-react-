/* Sanam PV — bridge between an outside AI employee ("the Engineer") and the design tool open in the browser.
   The Engineer talks MCP to /api/engineer; each tool call is queued here, the browser tab that has «ربط المهندس» on picks it up from
   /api/engineer/bridge, runs it on the open project with the assistant's own tools (lib/assistant.js) and posts the result back.
   State lives in this server process (one Railway replica), so nothing is stored: a restart only drops calls that were waiting. */
import { timingSafeEqual } from 'node:crypto';

const B = globalThis.__sanamEng || (globalThis.__sanamEng = { queue: [], wait: new Map(), pollers: [], lastSeen: 0, seq: 0 });
export const ONLINE_MS = 35000; // a tab counts as connected when it polled within this time (it re-polls every ≤ 25 s)

export function tokenOk(req) {
  const want = process.env.ENGINEER_TOKEN || ''; if (want.length < 16) return false;
  const u = new URL(req.url), h = req.headers.get('authorization') || '', got = (h.startsWith('Bearer ') ? h.slice(7) : '') || req.headers.get('x-engineer-key') || u.searchParams.get('key') || '';
  const a = Buffer.from(got), b = Buffer.from(want); return a.length === b.length && timingSafeEqual(a, b);
}
export const hasToken = () => (process.env.ENGINEER_TOKEN || '').length >= 16;
export const online = () => Date.now() - B.lastSeen < ONLINE_MS;

/* the Engineer's side: queue a call and wait for the browser's answer */
export function call(name, args, timeoutMs) {
  const id = 'c' + (++B.seq) + '_' + Date.now().toString(36);
  return new Promise(resolve => {
    const t = setTimeout(() => { B.wait.delete(id); B.queue = B.queue.filter(c => c.id !== id); resolve({ error: 'timeout: the design tool did not answer in ' + Math.round(timeoutMs / 1000) + ' s' }); }, timeoutMs);
    B.wait.set(id, r => { clearTimeout(t); resolve(r); });
    B.queue.push({ id, name, args: args || {} }); wake();
  });
}

/* the browser's side: long-poll for calls, then post results */
function wake() { const p = B.pollers; B.pollers = []; p.forEach(f => f()); }
export async function poll(maxMs) {
  B.lastSeen = Date.now();
  if (!B.queue.length) await new Promise(r => { const t = setTimeout(() => { B.pollers = B.pollers.filter(f => f !== go); r(); }, maxMs); const go = () => { clearTimeout(t); r(); }; B.pollers.push(go); });
  B.lastSeen = Date.now(); const out = B.queue; B.queue = []; return out;
}
export function result(id, res) { const f = B.wait.get(id); if (!f) return false; B.wait.delete(id); f(res); return true; }
