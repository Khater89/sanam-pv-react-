// MCP server for the AI employee "the Engineer" (المهندس) of Sanam AI employees: Streamable HTTP, JSON responses.
// Connect it as a custom connector / MCP client at  https://<site>/api/engineer?key=<ENGINEER_TOKEN>  (or header Authorization: Bearer <token>).
// Every tool runs in the browser tab where the design tool is open and «🔗 ربط المهندس» is on (see lib/engineerBridge.js), on the open
// project, with the same tools as the design assistant (lib/assistant.js), plus ask_assistant to hand a whole request to the assistant.
import { TOOLS } from '@/lib/assistant';
import { tokenOk, hasToken, online, call } from '@/lib/engineerBridge';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const EXTRA = [
  { name: 'tool_status', description: 'Check that the Sanam PV design tool is open in a browser with the Engineer link on, and which project is open. Call it first.', inputSchema: { type: 'object', properties: {} } },
  { name: 'ask_assistant', description: 'Hand a request in plain words (Arabic or English) to the design tool\'s own smart assistant (المساعد الذكي), which works on the open project with all its tools, and get its final answer. Use it for whole tasks such as "صمّم النظام كامل" or "افحص الأخطاء وصلّحها"; use the other tools for exact single steps.', inputSchema: { type: 'object', properties: { message: { type: 'string' } }, required: ['message'] } },
];
const LIST = EXTRA.concat(TOOLS.map(t => ({ name: t.name, description: t.description, inputSchema: t.parameters })));
const NAMES = new Set(LIST.map(t => t.name));

const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const err = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
const text = (o, isError) => ({ content: [{ type: 'text', text: typeof o === 'string' ? o : JSON.stringify(o) }], isError: !!isError });
const OFFLINE = 'Sanam PV design tool is not connected: open the tool in the browser, open the 🤖 assistant and turn on «🔗 ربط المهندس», then try again.';

async function handle(m) {
  const id = m.id ?? null, isNote = m.id === undefined;
  switch (m.method) {
    case 'initialize': { const v = m.params && m.params.protocolVersion; return ok(id, { protocolVersion: VERSIONS.includes(v) ? v : VERSIONS[0], capabilities: { tools: { listChanged: false } },
      serverInfo: { name: 'sanam-pv-design-tool', version: '1.0.0' },
      instructions: 'Tools of the Sanam PV Design Tool (PV design for Jordan, PVsyst constants, EMRC rules). They act on the project open in the engineer\'s browser. Call tool_status first, get_state before changing anything, and report numbers with units.' }); }
    case 'ping': return ok(id, {});
    case 'tools/list': return ok(id, { tools: LIST });
    case 'tools/call': { const p = m.params || {}, name = p.name, args = p.arguments || {};
      if (!NAMES.has(name)) return err(id, -32602, 'unknown tool ' + name);
      if (!online()) return ok(id, text(name === 'tool_status' ? { connected: false, how: OFFLINE } : OFFLINE, name !== 'tool_status'));
      if (name === 'ask_assistant' && !String(args.message || '').trim()) return ok(id, text('message is empty', true));
      const r = await call(name, args, name === 'ask_assistant' ? 280000 : 240000);
      return ok(id, text(r, !!(r && r.error))); }
    default: return isNote ? null : err(id, -32601, 'method not found: ' + m.method);
  }
}

export async function POST(req) {
  if (!hasToken()) return Response.json(err(null, -32001, 'ENGINEER_TOKEN is not set on the server (Railway → Variables, 16+ characters).'), { status: 503 });
  if (!tokenOk(req)) return Response.json(err(null, -32001, 'unauthorized'), { status: 401 });
  let b; try { b = await req.json(); } catch (e) { return Response.json(err(null, -32700, 'parse error'), { status: 400 }); }
  const batch = Array.isArray(b), msgs = batch ? b : [b];
  const out = (await Promise.all(msgs.map(m => (m && m.jsonrpc === '2.0' && m.method ? handle(m) : Promise.resolve(err(m && m.id != null ? m.id : null, -32600, 'invalid request')))))).filter(Boolean);
  if (!out.length) return new Response(null, { status: 202 });
  return Response.json(batch ? out : out[0]);
}
export async function GET() { return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'POST' } }); }
export async function DELETE() { return new Response(null, { status: 405 }); }
