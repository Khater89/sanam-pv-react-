// Building footprints from OpenStreetMap (Overpass API) around the site point, so the roof outline and the neighbours come from mapped data
// instead of an AI guess. GET ?lat=&lon=&r= (radius m, default 90) → { ok, buildings: [{ id, poly: [[lat, lon]…], levels, height, name, type }] }
// No key needed. Several public Overpass servers are tried in turn; answers are cached in memory for an hour.
export const runtime = 'nodejs';
export const maxDuration = 40;
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
const CACHE = new Map();
const num = v => { const x = parseFloat(String(v || '').replace(',', '.')); return Number.isFinite(x) ? x : 0; };
function rings(el) { // a way → one ring; a multipolygon relation → its outer rings (joined when split into several ways)
  if (el.type === 'way') return el.geometry && el.geometry.length >= 4 ? [el.geometry.map(g => [g.lat, g.lon])] : [];
  const outs = (el.members || []).filter(m => m.type === 'way' && (m.role === 'outer' || m.role === '') && m.geometry && m.geometry.length >= 2).map(m => m.geometry.map(g => [g.lat, g.lon]));
  const done = [], eq = (a, b) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9; let cur = null;
  while (outs.length) { if (!cur) { cur = outs.shift(); } else { const i = outs.findIndex(w => eq(w[0], cur[cur.length - 1]) || eq(w[w.length - 1], cur[cur.length - 1]));
      if (i < 0) { done.push(cur); cur = null; continue; } const w = outs.splice(i, 1)[0]; cur = cur.concat((eq(w[0], cur[cur.length - 1]) ? w : w.slice().reverse()).slice(1)); }
    if (cur && cur.length > 3 && eq(cur[0], cur[cur.length - 1])) { done.push(cur); cur = null; } }
  if (cur && cur.length > 3) done.push(cur); return done; }
export async function GET(req) {
  const u = new URL(req.url), lat = +u.searchParams.get('lat'), lon = +u.searchParams.get('lon'), r = Math.max(20, Math.min(200, +u.searchParams.get('r') || 90));
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180) || !lat || !lon) return Response.json({ ok: false, error: 'lat/lon ناقصة' }, { status: 400 });
  const key = lat.toFixed(5) + ',' + lon.toFixed(5) + ',' + r, hit = CACHE.get(key); if (hit && hit.t > Date.now() - 3600e3) return Response.json(hit.v);
  const q = `[out:json][timeout:20];(way(around:${r},${lat},${lon})["building"];relation(around:${r},${lat},${lon})["building"];);out geom tags;`;
  let last = '';
  for (const s of SERVERS) {
    try { const ac = new AbortController(), t = setTimeout(() => ac.abort(), 15000);
      const res = await fetch(s, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'SanamPV-design-tool/1.0' }, signal: ac.signal }); clearTimeout(t);
      if (!res.ok) { last = s + ' ' + res.status; continue; } const j = await res.json(), out = [];
      (j.elements || []).forEach(el => { const tg = el.tags || {}; rings(el).forEach((poly, i) => out.push({ id: el.type[0] + el.id + (i ? '-' + i : ''), poly: poly.map(p => [+p[0].toFixed(7), +p[1].toFixed(7)]),
        levels: num(tg['building:levels']), height: num(tg.height), name: String(tg.name || tg['name:ar'] || '').slice(0, 60), type: String(tg.building || '').slice(0, 30) })); });
      const v = { ok: true, source: 'OpenStreetMap', buildings: out.slice(0, 200) }; CACHE.set(key, { t: Date.now(), v }); if (CACHE.size > 300) CACHE.delete(CACHE.keys().next().value); return Response.json(v);
    } catch (e) { last = s + ' ' + (e.name === 'AbortError' ? 'timeout' : e.message); } }
  return Response.json({ ok: false, error: 'خوادم OpenStreetMap ما ردّت (' + last + ')' });
}
