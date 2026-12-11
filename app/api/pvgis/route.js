// PVGIS 5.3 TMY proxy. PVGIS sends no CORS headers, so the browser can't call it directly.
// Railway runs this server-side; responses are cached in memory for 30 days per rounded coordinate.
// PVGIS sometimes answers 429 (rate limit) or 5xx, or is slow: retry with backoff (1 s, 3 s), 25 s timeout per try,
// the last try on the 5.2 API.
export const runtime = 'nodejs';
const CACHE = new Map();
const TTL = 30 * 24 * 3600 * 1000;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function once(url) {
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 25000);
  try {
    const r = await fetch(url, { cache: 'no-store', signal: ac.signal });
    const t = await r.text();
    if (!r.ok) { const e = new Error('PVGIS ' + r.status + ': ' + t.slice(0, 200)); e.status = r.status; throw e; }
    const j = JSON.parse(t);
    if (!j.outputs) { const e = new Error(j.message || 'رد غير متوقع من PVGIS'); e.status = 400; throw e; }
    return j;
  } finally { clearTimeout(to); }
}

export async function GET(req) {
  const u = new URL(req.url);
  const lat = parseFloat(u.searchParams.get('lat'));
  const lon = parseFloat(u.searchParams.get('lon'));
  if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)
    return Response.json({ message: 'lat/lon غير صحيحة' }, { status: 400 });
  const key = lat.toFixed(3) + ',' + lon.toFixed(3);
  const hit = CACHE.get(key);
  if (hit && Date.now() - hit.t < TTL) return Response.json(hit.j, { headers: { 'x-cache': 'hit' } });
  const q = `?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&outputformat=json`;
  const urls = ['https://re.jrc.ec.europa.eu/api/v5_3/tmy' + q, 'https://re.jrc.ec.europa.eu/api/v5_3/tmy' + q, 'https://re.jrc.ec.europa.eu/api/v5_2/tmy' + q];
  const errs = [];
  for (let i = 0; i < urls.length; i++) {
    try {
      const j = await once(urls[i]);
      if (CACHE.size > 500) CACHE.delete(CACHE.keys().next().value);
      CACHE.set(key, { t: Date.now(), j });
      return Response.json(j, { headers: { 'x-cache': 'miss', 'x-tries': String(i + 1) } });
    } catch (e) {
      errs.push(e.name === 'AbortError' ? 'timeout' : e.message);
      if (e.status === 400) break; // bad location (sea, outside coverage): retrying won't help
      if (i < urls.length - 1) await sleep([1000, 3000][i] || 1000);
    }
  }
  console.error('[pvgis] failed', key, errs.join(' | '));
  return Response.json({ message: 'ما قدرت أوصل PVGIS بعد ' + errs.length + ' محاولات: ' + errs[errs.length - 1] }, { status: 502 });
}
