// AI roof scan: sends the site image to Claude (Messages API, vision, JSON schema output) and returns the roof outline and the objects on it.
// Needs ANTHROPIC_API_KEY on the server (Railway → Variables). Optional ANTHROPIC_MODEL (default claude-opus-5-5).
import { ask, imageBlock, textOf, refusal, errMsg, NOKEY } from '@/lib/claude';
export const runtime = 'nodejs';
export const maxDuration = 120;

const PT = { type: 'array', items: { type: 'number' }, description: '[x, y]' }, POLY = { type: 'array', items: PT };
const SCHEMA = { type: 'object', additionalProperties: false, required: ['roof', 'objects', 'parapet_m', 'notes'], properties: {
  roof: POLY, parapet_m: { type: 'number' }, notes: { type: 'string' },
  objects: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['type', 'poly', 'height_m'], properties: { type: { type: 'string' }, poly: POLY, height_m: { type: 'number' } } } } } };

const PROMPT = (w, h, mpp) => `You are analysing a top-down image of a building roof (satellite screenshot, drone photo or plan) for a rooftop solar PV layout.
Image size: ${w} x ${h} pixels${mpp ? `, about ${mpp.toFixed(3)} metres per pixel` : ''}.
Return ONLY a JSON object with:
- "roof": the outer edge of the main flat roof the user wants to use, as a polygon [[x,y],...] in NORMALISED image coordinates (0..1, origin top-left), 4-12 vertices, clockwise, following the parapet line.
- "objects": every obstruction ON that roof (water tanks, stair room / roof access, AC units, solar water heaters, chimneys, satellite dishes, existing panels): [{"type": "<Arabic name, e.g. خزان مي، بيت درج، مكيف، سخان شمسي>", "poly": [[x,y],[x,y],[x,y],[x,y]] normalised oriented rectangle, "height_m": estimated height above the roof in metres}].
- "parapet_m": estimated parapet height in metres if visible, else 0.
- "notes": one short sentence in Arabic about anything uncertain.
Be precise with coordinates; do not include neighbouring roofs.`;

export async function POST(req) {
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ error: NOKEY }, { status: 200 });
  let b; try { b = await req.json(); } catch (e) { return Response.json({ error: 'طلب غير صالح' }, { status: 400 }); }
  const img = imageBlock(b.image);
  if (!img || b.image.length > 6e6) return Response.json({ error: 'الصورة ناقصة أو كبيرة كثير' }, { status: 400 });
  try {
    const r = await ask({ messages: [{ role: 'user', content: [img, { type: 'text', text: PROMPT(b.w, b.h, b.mpp) }] }],
      output_config: { effort: process.env.ANTHROPIC_EFFORT || 'low', format: { type: 'json_schema', schema: SCHEMA } } });
    if (refusal(r)) return Response.json({ error: refusal(r) });
    let out; try { out = JSON.parse(textOf(r)); } catch (e) { return Response.json({ error: 'رد غير مفهوم من الذكاء الاصطناعي' }); }
    const clamp = a => Array.isArray(a) ? a.filter(p => Array.isArray(p) && p.length >= 2).map(p => [Math.max(0, Math.min(1, +p[0])), Math.max(0, Math.min(1, +p[1]))]) : [];
    return Response.json({ roof: clamp(out.roof), objects: (out.objects || []).map(o => ({ type: String(o.type || 'جسم').slice(0, 30), poly: clamp(o.poly), height_m: Math.max(0, Math.min(30, +o.height_m || 1.5)) })),
      parapet_m: Math.max(0, Math.min(3, +out.parapet_m || 0)), notes: String(out.notes || '').slice(0, 200) });
  } catch (e) { return Response.json({ error: errMsg(e) }); }
}
