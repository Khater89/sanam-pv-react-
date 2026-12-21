// NASA POWER hourly → typical year, the second weather source (after PVGIS, before the built-in Jordan TMY).
// Fetches the last 5 complete years of hourly UTC data for the point (one request per year, in parallel), keeps for each month the year
// closest to the 5-year mean (lib/engine/wxfile.js nasaTMY) and answers in the PVGIS TMY JSON shape. Cached in memory 30 days per rounded point.
import { nasaURL, nasaTMY } from '@/lib/engine/wxfile';
export const runtime = 'nodejs';
const CACHE = new Map();
const TTL = 30 * 24 * 3600 * 1000;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function year(lat, lon, y) {
  let last;
  for (let i = 0; i < 2; i++) {
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), 45000);
    try {
      const r = await fetch(nasaURL(lat, lon, y), { cache: 'no-store', signal: ac.signal });
      const t = await r.text();
      if (!r.ok) { const e = new Error('NASA ' + r.status + ': ' + t.slice(0, 160)); e.status = r.status; throw e; }
      return JSON.parse(t);
    } catch (e) { last = e; if (e.status && e.status < 500 && e.status !== 429) break; await sleep(1500); }
    finally { clearTimeout(to); }
  }
  throw last;
}

export async function GET(req) {
  const u = new URL(req.url);
  const lat = parseFloat(u.searchParams.get('lat')), lon = parseFloat(u.searchParams.get('lon'));
  if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)
    return Response.json({ message: 'lat/lon غير صحيحة' }, { status: 400 });
  const key = lat.toFixed(3) + ',' + lon.toFixed(3);
  const hit = CACHE.get(key);
  if (hit && Date.now() - hit.t < TTL) return Response.json(hit.j, { headers: { 'x-cache': 'hit' } });
  const y1 = new Date().getUTCFullYear() - 1, ys = [y1 - 4, y1 - 3, y1 - 2, y1 - 1, y1];
  const got = await Promise.allSettled(ys.map(y => year(lat, lon, y)));
  const ok = got.filter(g => g.status === 'fulfilled').map(g => g.value);
  const errs = got.filter(g => g.status === 'rejected').map(g => g.reason && (g.reason.name === 'AbortError' ? 'timeout' : g.reason.message));
  try {
    const j = nasaTMY(ok, lat, lon);
    if (CACHE.size > 300) CACHE.delete(CACHE.keys().next().value);
    CACHE.set(key, { t: Date.now(), j });
    return Response.json(j, { headers: { 'x-cache': 'miss', 'x-years': String(ok.length) } });
  } catch (e) {
    console.error('[nasa] failed', key, errs.join(' | '), e.message);
    return Response.json({ message: 'ما قدرت أوصل NASA POWER: ' + (errs[0] || e.message) }, { status: 502 });
  }
}
