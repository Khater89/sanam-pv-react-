/* Sanam PV — bridge between an outside AI employee ("the Engineer") and the design tool open in the browser.
   The Engineer talks MCP to /api/engineer; each tool call is queued here, the browser tab that has «ربط المهندس» on picks it up from
   /api/engineer/bridge, runs it on the open project with the assistant's own tools (lib/assistant.js) and posts the result back.
   Only ONE tab is linked at a time: the last tab that turned the link on (or reloaded with it on) owns it, so reads and changes always hit
   the same project; an older tab is told it was replaced and stops. State lives in this server process (one Railway replica). */
import { timingSafeEqual } from 'node:crypto';

const B = globalThis.__sanamEng || (globalThis.__sanamEng = { queue: [], wait: new Map(), inflight: new Map(), pollers: [], owner: '', lastSeen: 0, seq: 0 });
export const ONLINE_MS = 35000; // the owner tab re-polls every ≤ 25 s when idle

export function tokenOk(req) {
  const want = process.env.ENGINEER_TOKEN || ''; if (want.length < 16) return false;
  const u = new URL(req.url), h = req.headers.get('authorization') || '', got = (h.startsWith('Bearer ') ? h.slice(7) : '') || req.headers.get('x-engineer-key') || u.searchParams.get('key') || '';
  const a = Buffer.from(got), b = Buffer.from(want); return a.length === b.length && timingSafeEqual(a, b);
}
export const hasToken = () => (process.env.ENGINEER_TOKEN || '').length >= 16;
/* connected = the owner tab polled lately, or it is still working on calls it took (a long ask_assistant doesn't poll meanwhile) */
export const online = () => !!B.owner && (Date.now() - B.lastSeen < ONLINE_MS || B.inflight.size > 0);

/* the Engineer's side: queue a call and wait for the browser's answer */
export function call(name, args, timeoutMs) {
  const id = 'c' + (++B.seq) + '_' + Date.now().toString(36);
  return new Promise(resolve => {
    const t = setTimeout(() => { B.wait.delete(id); B.inflight.delete(id); B.queue = B.queue.filter(c => c.id !== id); resolve({ error: 'timeout: the design tool did not answer in ' + Math.round(timeoutMs / 1000) + ' s' }); }, timeoutMs);
    B.wait.set(id, r => { clearTimeout(t); resolve(r); });
    B.queue.push({ id, name, args: args || {} }); wake();
  });
}

function wake() { const p = B.pollers; B.pollers = []; p.forEach(x => x.go()); }
/* a tab takes the link: older tabs' waiting polls return "replaced", and calls they took but never answered go back in the queue */
export function claim(tab) { if (B.owner === tab) return;
  B.owner = tab; B.lastSeen = Date.now();
  for (const c of B.inflight.values()) B.queue.unshift({ id: c.id, name: c.name, args: c.args }); B.inflight.clear();
  wake(); }
/* the browser's side: long-poll for calls (owner only), then post results */
export async function poll(tab, maxMs) {
  if (!B.owner) claim(tab); // the server restarted: the tab that is still polling takes the link back
  if (tab !== B.owner) return { replaced: true, calls: [] };
  B.lastSeen = Date.now();
  if (!B.queue.length) await new Promise(r => { const x = { go: () => { clearTimeout(t); r(); } }, t = setTimeout(() => { B.pollers = B.pollers.filter(y => y !== x); r(); }, maxMs); B.pollers.push(x); });
  if (tab !== B.owner) return { replaced: true, calls: [] };
  B.lastSeen = Date.now(); const out = B.queue; B.queue = []; out.forEach(c => B.inflight.set(c.id, c)); return { calls: out };
}
export function result(tab, id, res) { if (tab !== B.owner) return false; const f = B.wait.get(id); B.inflight.delete(id); B.lastSeen = Date.now(); if (!f) return false; B.wait.delete(id); f(res); return true; }
