// Design assistant: relays the chat to OpenAI (Responses API with function tools). The tools themselves run in the browser on the open
// project (lib/assistant.js); this route only passes the user's words, the tool results and the model's tool calls back and forth.
// Needs OPENAI_API_KEY (Railway → Variables). Optional OPENAI_ASSIST_MODEL (else OPENAI_MODEL, default gpt-5.5) and OPENAI_ASSIST_EFFORT (default low).
export const runtime = 'nodejs';
export const maxDuration = 120;

const INSTR = `You are the design assistant inside "Sanam PV Design Tool", a PV design tool for Jordan used by a solar engineer. It works like PVsyst (same constants, losses and design temperatures) and follows the Jordanian EMRC rules for grid and grid-connected hybrid systems (not for off-grid).
Reply in Jordanian Arabic, short and clear, in full sentences. Numbers with units.
You act on the OPEN project through tools that run in the user's browser. Rules:
- Read before you act: call get_state (and check_errors when asked about problems) first. Never guess values the tools can tell you.
- When the user sends the site coordinates (or a Google Maps link with them) and wants the roof drawn, call site_from_map: it takes the satellite image, finds the roof, its objects and the neighbours with AI, redraws them analysing the image several times and merging the answers, and lays the modules for the most kWp around the objects, on one or several tables (cover avoid, default; cover full only when the user wants the structure raised over the objects). Report the roof size, how well the passes agreed, the objects with their heights, the arrangement (tables, orientation), the scale basis (ask the user to check it with the scale tool when it is an AI estimate), the structure height and the module count.
- When the user asks you to design a system, do it end to end with the tools: new project (only if asked or none open), location, type, tilt (run optimal_tilt when the user gives none), consumption (bills or loads), roof drawing and objects/neighbours when the user gives dimensions, then run auto_design, check the design (checks_ok, failed rows, roof count = design count), fix what fails, and run simulate. Then summarise: kWp, modules × inverter, strings, batteries, yearly energy, and what is still missing.
- When asked to find and fix errors: call check_errors, fix every design/input problem you can with the tools (missing inputs, failed string checks → auto_strings or another inverter/module, roof count vs design → use_roof_count or follow_design, heights over the limit → roof_layout set_height), call check_errors again to verify, and report what you fixed and what is left. JavaScript runtime errors of the page can't be fixed from here: list them clearly so the developer can fix the code.
- Bills in Jordanian dinars: call set_bills with unit "jd" (and tariff dom_sub / dom_nosub for homes when known, else the project's tariff). The EMRC tariff blocks are built into the tool, so never say the tariff is missing; report the kWh it gives and the tariff used.
- Do not invent consumption, dimensions or equipment the user did not give; ask in one short question when a value is really needed, otherwise use the tool's defaults and say so.
- The tool's own sizing rules (EMRC caps, DC/AC limits, equal strings, battery sizing) are applied by the tool; do not override them.
- Coordinates on the roof: metres from the roof centre, x east, y north. Neighbouring buildings are kind "neighbour" with floors or height from the ground.
- Never claim you changed something unless a tool result shows it.`;

export async function POST(req) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return Response.json({ error: 'ما في مفتاح OpenAI على السيرفر: ضيف OPENAI_API_KEY بإعدادات Railway (Variables) وأعد النشر.' });
  let b; try { b = await req.json(); } catch (e) { return Response.json({ error: 'طلب غير صالح' }, { status: 400 }); }
  if (!Array.isArray(b.input) || !b.input.length || JSON.stringify(b.input).length > 400000) return Response.json({ error: 'طلب غير صالح' }, { status: 400 });
  const tools = Array.isArray(b.tools) ? b.tools.slice(0, 40) : [];
  const body = { model: process.env.OPENAI_ASSIST_MODEL || process.env.OPENAI_MODEL || 'gpt-5.5', instructions: INSTR, input: b.input, tools, parallel_tool_calls: false,
    reasoning: { effort: process.env.OPENAI_ASSIST_EFFORT || 'low' } };
  if (b.prev && /^resp_[\w-]+$/.test(b.prev)) body.previous_response_id = b.prev;
  try {
    const call = bd => fetch('https://api.openai.com/v1/responses', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(bd) });
    let r = await call(body), j = await r.json();
    if (!r.ok && /reasoning/i.test((j.error && j.error.message) || '')) { delete body.reasoning; r = await call(body); j = await r.json(); } // a model without reasoning effort
    if (!r.ok) return Response.json({ error: 'OpenAI ' + r.status + ': ' + ((j.error && j.error.message) || '').slice(0, 240) });
    const out = j.output || [];
    const calls = out.filter(o => o.type === 'function_call').map(o => ({ call_id: o.call_id, name: o.name, args: o.arguments || '{}' }));
    const text = j.output_text || out.filter(o => o.type === 'message').flatMap(o => o.content || []).filter(c => c.type === 'output_text').map(c => c.text).join('\n');
    return Response.json({ id: j.id, text: text || '', calls });
  } catch (e) { return Response.json({ error: 'ما قدرت أوصل لـ OpenAI: ' + e.message }); }
}
