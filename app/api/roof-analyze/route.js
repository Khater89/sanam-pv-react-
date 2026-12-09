// Two-pass roof analysis with Claude vision (Messages API, JSON schema output):
//   step "roof":    the whole site image → the main building's roof outline, parapet, an estimate of metres per pixel, neighbouring buildings
//   step "objects": a crop of that roof only (enlarged) → every object on the roof as an oriented box with a type from a fixed list
// Needs ANTHROPIC_API_KEY (Railway → Variables). Optional ANTHROPIC_MODEL (default claude-opus-5-5) and ANTHROPIC_EFFORT (default low).
import { ask, imageBlock, textOf, refusal, errMsg, NOKEY } from '@/lib/claude';
export const runtime = 'nodejs';
export const maxDuration = 120;

const KINDS = ['stair', 'stairTank', 'roomTank', 'tank', 'tankStand', 'heater', 'ac', 'room', 'laundry', 'dish', 'wall', 'vent', 'elev', 'opening', 'panels', 'slope', 'other'];
const pt = { type: 'array', items: { type: 'number' }, description: '[x, y]' };
const SCHEMA = {
  roof: { type: 'object', additionalProperties: false, required: ['found', 'roof', 'parapet_m', 'mpp_estimate', 'mpp_basis', 'floors_estimate', 'building_shadow', 'neighbours', 'notes'], properties: {
    found: { type: 'boolean' },
    roof: { type: 'array', items: pt, description: 'outer roof edge polygon, normalised 0..1, clockwise' },
    parapet_m: { type: 'number' }, mpp_estimate: { type: 'number', description: 'metres per pixel of this image, 0 if unknown' },
    mpp_basis: { type: 'string' }, floors_estimate: { type: 'number' }, building_shadow: { type: 'number', description: 'length of the shadow the subject building casts on the ground, as a fraction of the image width, 0 if not visible' },
    neighbours: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['poly', 'floors', 'shadow', 'note'], properties: { poly: { type: 'array', items: pt }, floors: { type: 'number' }, shadow: { type: 'number', description: 'its shadow length on the ground, fraction of the image width, 0 if not visible' }, note: { type: 'string' } } } },
    notes: { type: 'string' } } },
  objects: { type: 'object', additionalProperties: false, required: ['objects', 'tank_px', 'notes'], properties: {
    tank_px: { type: 'number', description: 'typical diameter in pixels of ONE single water tank in this crop, 0 if there are no tanks' },
    objects: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['kind', 'name_ar', 'cx', 'cy', 'w', 'l', 'angle_deg', 'height_m', 'shadow', 'confidence'], properties: {
      kind: { type: 'string', enum: KINDS }, name_ar: { type: 'string' },
      cx: { type: 'number' }, cy: { type: 'number' }, w: { type: 'number' }, l: { type: 'number' }, angle_deg: { type: 'number' },
      height_m: { type: 'number' }, shadow: { type: 'number', description: 'length of its shadow on the roof as a fraction of the crop width, 0 if not visible' }, confidence: { type: 'number' } } } },
    notes: { type: 'string' } } } };

const P_ROOF = (w, h, mpp, centre, known, hints) => `You are a careful photogrammetry assistant preparing a rooftop solar PV design in Jordan.
The image (${w} x ${h} px) is a top-down view (Google Maps satellite screenshot, drone photo or plan). It may be blurry.${centre ? `
The site coordinates are at the EXACT CENTRE of this image (pixel ${Math.round(w / 2)}, ${Math.round(h / 2)}). The subject is the building whose roof contains that centre point, even if a bigger building is nearby.` : ''}
${known ? `The subject roof outline is already known from OpenStreetMap: ${JSON.stringify(known)} (normalised). Return it as roof unchanged, unless it is clearly wrong; spend your effort on the other fields.
` : ''}1) Decide which building is the subject: normally the one in the middle of the image. Take ONLY that one building: never the whole block, mall or row of attached buildings around it (attached shops and houses have their own roofs; look for parapet lines, colour or level changes between them). Trace the OUTER edge of its flat roof (the parapet line) as a polygon in normalised image coordinates (0..1, origin top-left, x right, y down), clockwise, 4-12 vertices. Most Jordanian roofs are rectangles or L/U shapes with right angles: keep edges straight and corners square. Do not include balconies' shadows, the street or neighbouring roofs. Google views are often slightly oblique: a side wall (facade with rows of windows) may be visible next to the roof — it is NOT roof, exclude it. Ignore map pins, labels and logos drawn over the image.
2) parapet_m: parapet height if you can judge it from its shadow or thickness, typically 0.8-1.2 m; 1.0 if unsure.
3) mpp_estimate: metres per pixel of this image, from reference objects (cars ≈ 4.5 m, plastic water tanks ≈ 1.2 m diameter, street lanes ≈ 3.5 m, doors ≈ 0.9 m)${mpp ? `. The user calibrated about ${mpp.toFixed(4)} m/px; repeat it` : ''}. mpp_basis: which reference you used.
4) floors_estimate: number of floors of the building if shadows allow, else 0.
5) neighbours: separate buildings around the subject that could shade it (polygon normalised, estimated floors, shadow length). A neighbour is NEVER inside or overlapping the subject roof.
7) building_shadow: the subject building's own shadow on the ground (fraction of the image width), 0 if not visible.
6) notes: one short sentence in Arabic. found=false if there is no clear building roof.${hints ? '\nLessons from this engineer\'s past corrections:\n' + hints : ''}`;
const P_OBJ = (w, h, hints) => `This image (${w} x ${h} px) is a crop showing ONLY one flat roof seen from above, for a rooftop solar PV design in Jordan. It may be blurry.
List EVERY obstruction on the roof as an oriented box, coordinates normalised to this crop (0..1, origin top-left): cx, cy = centre; w, l = width and length as a fraction of the crop width (w) and crop height (l) before rotation; angle_deg = rotation clockwise.
kind must be one of: stair (stair room / roof access, ~3 m), stairTank (stair room with water tanks on top), roomTank (room with tanks on top), tank (single water tank, usually white/black cylinder ~1.2 m), tankStand (group of tanks on a steel stand), heater (solar water heater with tilted collector), ac (AC outdoor unit), room, laundry, dish (satellite dish), wall, vent, elev (elevator room), opening (light well / skylight / courtyard hole), panels (existing PV panels), slope (a pitched / sloped roof part, e.g. red tile roof), other (only when none fits; say what it is in name_ar).
shadow: the length of the object's shadow on the roof as a fraction of the crop width (0 if not visible): it is used to work out heights.
Only list objects that are ON this roof, inside its parapet. Sizes must be real: a single tank is about 1-1.5 m, an AC unit under 1.5 m, a stair room 2.5-5 m.
name_ar: short Arabic name (e.g. بيت درج، خزان مي، سخان شمسي، مكيف). height_m: estimated height above the roof. confidence 0..1. Group touching tanks of the same group into one tankStand box covering the whole group (one box per group). A light well, courtyard or skylight opening in the roof is kind opening. Ignore the parapet itself, shadows, map pins and labels. tank_px: diameter in pixels of one single tank (measure it carefully, it is the scale reference).
notes: one short Arabic sentence about anything uncertain.${hints ? '\nLessons from this engineer\'s past corrections:\n' + hints : ''}`;

export async function POST(req) {
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ error: NOKEY });
  let b; try { b = await req.json(); } catch (e) { return Response.json({ error: 'طلب غير صالح' }, { status: 400 }); }
  const step = b.step === 'objects' ? 'objects' : 'roof', img = imageBlock(b.image);
  if (!img || b.image.length > 6e6) return Response.json({ error: 'الصورة ناقصة أو كبيرة كثير' }, { status: 400 });
  try {
    const r = await ask({ messages: [{ role: 'user', content: [img, { type: 'text', text: step === 'roof' ? P_ROOF(b.w, b.h, b.mpp, !!b.centre, Array.isArray(b.known) && b.known.length > 2 ? b.known.slice(0, 40).map(p => [+(+p[0]).toFixed(4), +(+p[1]).toFixed(4)]) : null, String(b.hints || '').slice(0, 900)) : P_OBJ(b.w, b.h, String(b.hints || '').slice(0, 900)) }] }],
      output_config: { effort: process.env.ANTHROPIC_EFFORT || 'low', format: { type: 'json_schema', schema: SCHEMA[step] } } });
    if (refusal(r)) return Response.json({ error: refusal(r) });
    let out; try { out = JSON.parse(textOf(r)); } catch (e) { return Response.json({ error: 'رد غير مفهوم من الذكاء الاصطناعي' }); }
    const c01 = v => Math.max(0, Math.min(1, +v || 0)), poly = a => (a || []).filter(p => Array.isArray(p) && p.length >= 2).map(p => [c01(p[0]), c01(p[1])]);
    if (step === 'roof') return Response.json({ found: !!out.found, roof: poly(out.roof), parapet_m: Math.max(0, Math.min(3, +out.parapet_m || 0)), mpp: Math.max(0, Math.min(2, +out.mpp_estimate || 0)),
      mpp_basis: String(out.mpp_basis || '').slice(0, 160), floors: Math.max(0, Math.min(60, Math.round(+out.floors_estimate || 0))), shadow: c01(out.building_shadow),
      neighbours: (out.neighbours || []).slice(0, 8).map(n => ({ poly: poly(n.poly), floors: Math.max(0, Math.min(60, Math.round(+n.floors || 0))), shadow: c01(n.shadow), note: String(n.note || '').slice(0, 80) })).filter(n => n.poly.length >= 3),
      notes: String(out.notes || '').slice(0, 240) });
    return Response.json({ tank_px: Math.max(0, +out.tank_px || 0), objects: (out.objects || []).slice(0, 60).map(o => ({ kind: KINDS.includes(o.kind) ? o.kind : 'other', name: String(o.name_ar || '').slice(0, 40), cx: c01(o.cx), cy: c01(o.cy), w: c01(o.w), l: c01(o.l),
      angle: +o.angle_deg || 0, h: Math.max(0, Math.min(20, +o.height_m || 0)), shadow: c01(o.shadow), conf: c01(o.confidence) })), notes: String(out.notes || '').slice(0, 240) });
  } catch (e) { return Response.json({ error: errMsg(e) }); }
}
