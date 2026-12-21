/* Sanam PV — weather from other sources, all turned into the PVGIS TMY JSON shape so PVGIS.fromJSON and the rest of the tool read them unchanged.
   1) An uploaded hourly file (Meteonorm / PVsyst export / EPW / TMY3 / PVGIS / any hourly CSV with GHI + DHI): parseWeatherFile().
   2) NASA POWER hourly (MERRA-2 + CERES, ~0.5° grid) for several years, reduced to a typical year: nasaTMY().
   3) pack()/unpack(): a compact copy of a loaded file kept inside the saved project, so the project keeps its own weather.

   Time convention: every source here gives hourly interval averages stamped at the start of the hour (EPW and Meteonorm "h = 1..24" files are
   hour-ending and are moved one hour back), so the sample time is stamp + 0.5 h, the same as PVsyst (irradiance_time_offset = 0.5). */

const MD = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], D2R = Math.PI / 180, N = 8760;
const DOY0 = MD.reduce((a, d, i) => (a.push(i ? a[i - 1] + MD[i - 1] : 0), a), []); // day of year (0-based) of the 1st of each month

/* cos of the sun's zenith at a UTC time (Spencer declination + equation of time) */
export function cosZ(lat, lon, doy, hUTC) { const g = 2 * Math.PI / 365 * (doy - 1 + (hUTC - 12) / 24);
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const eot = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const ha = ((hUTC * 60 + eot + 4 * lon) / 4 - 180) * D2R, la = lat * D2R; return Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha); }

const p2 = n => String(n).padStart(2, '0');
/* hour of a 365-day year (0..8759) → { m: 1..12, d: 1..31, h: 0..23, doy: 1..365 } */
export function hourDate(i) { const doy0 = Math.floor(i / 24); let m = 0; while (m < 11 && DOY0[m + 1] <= doy0) m++; return { m: m + 1, d: doy0 - DOY0[m] + 1, h: i % 24, doy: doy0 + 1 }; }
const hourIndex = (m, d, h) => (DOY0[m - 1] + d - 1) * 24 + h;

/* 8760 hours in UTC order (index 0 = 1 Jan 00:00 UTC) → PVGIS-shaped TMY. A missing DNI is rebuilt from GHI − DHI and the sun at the sample time. */
export function buildJSON(H, meta) { const lat = meta.lat, lon = meta.lon, off = meta.off == null ? 0.5 : meta.off, rows = new Array(N);
  for (let j = 0; j < N; j++) { const x = H[j], t = hourDate(j), G = Math.max(0, x.G || 0), D = Math.min(G, Math.max(0, x.D || 0)); let B = x.B;
    if (B == null || !isFinite(B)) { B = 0; if (G > 0 && lat != null && lon != null) { const cz = cosZ(lat, lon, t.doy, t.h + off); B = cz > 0.087 ? Math.min(1100, (G - D) / cz) : 0; } }
    rows[j] = { 'time(UTC)': '2005' + p2(t.m) + p2(t.d) + ':' + p2(t.h) + '00', T2m: x.T == null || !isFinite(x.T) ? 25 : +(+x.T).toFixed(2), RH: 40,
      'G(h)': +G.toFixed(1), 'Gb(n)': +Math.max(0, B).toFixed(1), 'Gd(h)': +D.toFixed(1), WS10m: x.W == null || !isFinite(x.W) ? 1 : +(+x.W).toFixed(2) }; }
  return { inputs: { location: { latitude: lat, longitude: lon, elevation: meta.el || 0, irradiance_time_offset: off },
      meteo_data: { radiation_db: meta.radDb, meteo_db: meta.meteoDb || '', year_min: meta.y0 == null ? '—' : meta.y0, year_max: meta.y1 == null ? '—' : meta.y1 } },
    outputs: { tmy_hourly: rows, months_selected: meta.months || [] }, src: meta.src || null }; }

/* local-time hours (index 0 = 1 Jan 00:00 in the file's time zone) → UTC order, wrapping the year */
function toUTC(L, tz) { const s = Math.round(tz || 0), H = new Array(N); for (let i = 0; i < N; i++) H[(i - s + 2 * N) % N] = L[i]; return H; }

/* ---------- uploaded files ---------- */
const num = s => { if (s == null) return NaN; const v = parseFloat(String(s).replace(/^"|"$/g, '').trim().replace(',', '.')); return v; };
const meta1 = (t, re) => { const m = t.match(re); return m ? parseFloat(m[1]) : null; };
function headerSite(head) { // latitude / longitude / time zone / altitude written in the file's header lines (PVsyst, Meteonorm, SolarGIS…)
  const lat = meta1(head, /lat[a-z.]*\s*(?:\(°?\w*\))?\s*[:=;,\t ]\s*(-?\d+(?:\.\d+)?)/i), lon = meta1(head, /(?:lon|long)[a-z.]*\s*(?:\(°?\w*\))?\s*[:=;,\t ]\s*(-?\d+(?:\.\d+)?)/i);
  let tz = meta1(head, /(?:time ?zone|timezone|TZ|UTC|GMT)\s*[:=;,\t ]?\s*([+-]?\d+(?:\.\d+)?)/i);
  const el = meta1(head, /(?:alt[a-z]*|elev[a-z]*|height)\s*(?:\(m\))?\s*[:=;,\t ]\s*(-?\d+(?:\.\d+)?)/i);
  if (tz != null && Math.abs(tz) > 14) tz = null; return { lat: lat != null && Math.abs(lat) <= 90 ? lat : null, lon: lon != null && Math.abs(lon) <= 180 ? lon : null, tz, el }; }
function label(name, text) { const t = text.slice(0, 3000); return /meteonorm/i.test(t) || /meteonorm|\bmn\d/i.test(name) ? 'Meteonorm' : /pvsyst/i.test(t) ? 'PVsyst' : /solargis/i.test(t) ? 'Solargis' : /solcast/i.test(t) ? 'Solcast' : /PVGIS/i.test(t) ? 'PVGIS' : ''; }

/* EPW (EnergyPlus, Meteonorm can export it): 8 header lines, hour 1..24 = hour ending, local standard time */
function parseEPW(name, lines) { const L0 = lines[0].split(','), lat = +L0[6], lon = +L0[7], tz = +L0[8], el = +L0[9], data = lines.slice(8).map(l => l.split(',')).filter(p => p.length > 21);
  const L = new Array(N); let n = 0;
  data.forEach(p => { const m = +p[1], d = +p[2], h = +p[3] - 1; if (m === 2 && d === 29) return; if (!(m >= 1 && m <= 12 && h >= 0 && h < 24)) return; const i = hourIndex(m, d, h); if (i < 0 || i >= N || L[i]) return;
    L[i] = { G: num(p[13]), B: num(p[14]), D: num(p[15]), T: num(p[6]), W: num(p[21]) }; n++; });
  if (n < N) throw new Error('ملف EPW فيه ' + n + ' ساعة، لازم 8760');
  return { L, site: { lat, lon, tz, el }, src: 'EPW' + (/meteonorm/i.test(lines.slice(0, 8).join(' ')) ? ' (Meteonorm)' : ''), hourEnd: false }; }

const ALIAS = { G: /^(G\(h\)|GHI|GlobHor|Glob_Hor|GlobalHor|G_Gh|Gh|GlobHorIrr|Global)\b/i, D: /^(Gd\(h\)|DHI|DiffHor|Diff_Hor|G_Dh|Dh|Diffuse)\b/i, B: /^(Gb\(n\)|DNI|BeamNor|Beam_Nor|G_Bn|Bn|Direct normal)\b/i,
  T: /^(T2m|T_Amb|TAmb|Tamb|T_amb|Ta|Temp|Temperature|T|Dry-bulb|TEMP|AirTemp)\b/i, W: /^(WS10m|WS|WindVel|Wind|WindSpeed|FF|Wspd|WS10)\b/i,
  date: /^(date|datetime|time\(UTC\)|time|timestamp|Date \(MM\/DD\/YYYY\))/i, M: /^(m|mo|mon|month)$/i, Dd: /^(d|dy|day|dd)$/i, Hh: /^(h|hh|hr|hour|time \(hh:mm\))$/i, Y: /^(y|yr|year)$/i };

/* "01/01/90 00:00", "1990-01-01 00:00", "20050101:0010" (PVGIS), "01/01/1990" + separate time… → {m, d, h} */
function parseDate(s, dmy) { s = String(s).replace(/^"|"$/g, '').trim(); let m;
  if ((m = s.match(/^(\d{4})(\d{2})(\d{2}):(\d{2})/))) return { m: +m[2], d: +m[3], h: +m[4] };
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[T ]+(\d{1,2})/))) return { m: +m[2], d: +m[3], h: +m[4] };
  if ((m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})(?:[ T]+(\d{1,2})(?::\d{2})?)?/))) { const a = +m[1], b = +m[2]; return dmy ? { m: b, d: a, h: m[4] == null ? null : +m[4] } : { m: a, d: b, h: m[4] == null ? null : +m[4] }; }
  return null; }

function parseTable(name, lines) {
  const hi = lines.findIndex(l => l.split(/[;,\t]| +/).some(c => ALIAS.G.test(c.replace(/^"|"$/g, '').trim())));
  if (hi < 0) throw new Error('ما لقيت عمود الإشعاع الأفقي (GHI / GlobHor / G_Gh / G(h)) بالملف');
  const hl = lines[hi], sep = /;/.test(hl) ? ';' : /\t/.test(hl) ? '\t' : /,/.test(hl) ? ',' : / +/;
  const split = l => (sep instanceof RegExp ? l.trim().split(sep) : l.split(sep)).map(s => s.trim().replace(/^"|"$/g, ''));
  const Hd = split(hl), col = re => Hd.findIndex(h => re.test(h)), ix = {}; Object.keys(ALIAS).forEach(k => { ix[k] = col(ALIAS[k]); });
  if (ix.D < 0) throw new Error('الملف ما فيه الإشعاع المنتشر (DHI / DiffHor / G_Dh): لازم للمحاكاة على السطح المائل');
  const data = lines.slice(hi + 1).map(split).filter(p => p.length >= Hd.length - 1 && isFinite(num(p[ix.G])) && String(p[ix.G]).trim() !== '');
  if (data.length < N) throw new Error('الملف فيه ' + data.length + ' ساعة، لازم 8760 (سنة كاملة ساعة بساعة)');
  /* time of each row: a date column, or month / day / hour columns, else rows in order from 1 Jan 00:00 */
  let when = null;
  if (ix.M >= 0 && ix.Dd >= 0 && ix.Hh >= 0) when = p => ({ m: num(p[ix.M]), d: num(p[ix.Dd]), h: num(String(p[ix.Hh]).split(':')[0]) });
  else if (ix.date >= 0) { const s = data.slice(0, 800).map(p => p[ix.date]); const dmy = s.some(v => { const m = String(v).match(/^(\d{1,2})[./-](\d{1,2})/); return m && +m[1] > 12; }) || !s.some(v => { const m = String(v).match(/^(\d{1,2})[./-](\d{1,2})/); return m && +m[2] > 12; });
    const hcol = ix.Hh >= 0 ? ix.Hh : col(/^time/i) !== ix.date ? col(/^time/i) : -1;
    when = p => { const r = parseDate(p[ix.date], dmy); if (r && r.h == null && hcol >= 0) r.h = num(String(p[hcol]).split(':')[0]); return r && r.h != null ? r : null; }; }
  let hourEnd = false; const L = new Array(N);
  if (when) { const ts = data.map(when); if (ts.some(t => !t)) when = null; else {
      const hs = ts.map(t => t.h); hourEnd = Math.max(...hs) === 24 || (Math.min(...hs) === 1 && !hs.includes(0)); // Meteonorm / TMY3 / EPW style: hour 1..24 ends the interval
      let n = 0; data.forEach((p, k) => { let { m, d, h } = ts[k]; if (hourEnd) h -= 1; if (m === 2 && d === 29) return; if (!(m >= 1 && m <= 12 && d >= 1 && d <= MD[m - 1] && h >= 0 && h < 24)) return;
        const i = hourIndex(m, d, h); if (L[i]) return; L[i] = row(p); n++; });
      if (n < N) { if (n < N * 0.99) when = null; else for (let i = 0; i < N; i++) if (!L[i]) L[i] = L[i - 1] || { G: 0, D: 0 }; } } }
  if (!when) { const rows = data.length >= 8784 && data.length < 8784 + 24 ? data.slice(0, 1416).concat(data.slice(1440)) : data; for (let i = 0; i < N; i++) L[i] = row(rows[i]); }
  function row(p) { return { G: num(p[ix.G]), D: num(p[ix.D]), B: ix.B >= 0 ? num(p[ix.B]) : null, T: ix.T >= 0 ? num(p[ix.T]) : null, W: ix.W >= 0 ? num(p[ix.W]) : null }; }
  const utc = /UTC|GMT\b(?![+-]\d)/i.test(hl) || ix.date >= 0 && /UTC/i.test(Hd[ix.date]);
  return { L, utc, hourEnd, units: lines.slice(0, hi + 3).join(' ') }; }

/* any supported file → PVGIS-shaped TMY. site = the project's { lat, lon, tz } (used when the file doesn't say). */
export function parseWeatherFile(name, text, site) { const t = String(text || '').replace(/^\uFEFF/, '').trim(); site = site || {};
  if (t[0] === '{') { const j = JSON.parse(t); if (!j.outputs || !j.outputs.tmy_hourly) throw new Error('ملف JSON مش من PVGIS (ما فيه outputs.tmy_hourly)'); j.src = { kind: 'file', name, label: 'PVGIS' }; return j; }
  if (/[\x00-\x08\x0e-\x1a]/.test(t.slice(0, 2000))) throw new Error('هاد ملف ثنائي (زي ملف .MET الداخلي تبع PVsyst). من PVsyst: Databases → Meteo tables and graphs → Export (CSV ساعي)، أو من Meteonorm صدّر بصيغة PVsyst / Standard / EPW');
  const lines = t.split(/\r?\n/).filter(l => l.trim());
  let r, hs = headerSite(lines.slice(0, 15).join('\n')), src = label(name, t);
  if (/^LOCATION,/i.test(lines[0])) { r = parseEPW(name, lines); hs = r.site; src = r.src; r.utc = false; }
  else { if (/Date \(MM\/DD\/YYYY\)/i.test(lines[1] || '')) { const p = lines[0].split(','); hs = { lat: +p[4], lon: +p[5], tz: +p[3], el: +p[6] }; src = src || 'TMY3'; } r = parseTable(name, lines); }
  const L = r.L, tz = r.utc ? 0 : hs.tz != null ? hs.tz : site.tz != null ? site.tz : 0;
  const lat = site.lat != null ? site.lat : hs.lat, lon = site.lon != null ? site.lon : hs.lon;
  /* units: kWh/m² per hour or Wh would make the year 1000× off; W/m² hourly means give ~1500–2500 kWh/m² a year in Jordan */
  let yr = 0; for (let i = 0; i < N; i++) yr += Math.max(0, L[i].G || 0); yr /= 1000; let k = 1;
  if (yr > 0 && yr < 10) k = 1000; // kWh/m² per hour
  if (k !== 1) L.forEach(x => { x.G *= k; x.D *= k; if (x.B != null) x.B *= k; });
  const H = toUTC(L, tz);
  const far = hs.lat != null && hs.lon != null && site.lat != null && site.lon != null ? Math.round(Math.hypot((hs.lat - site.lat) * 111, (hs.lon - site.lon) * 111 * Math.cos(site.lat * D2R))) : null;
  const lab = src || 'ملف';
  return buildJSON(H, { lat, lon, el: hs.el || 0, off: 0.5, radDb: lab + ' (' + name + ')', meteoDb: '', src: { kind: 'file', name, label: lab, tz, fileLat: hs.lat, fileLon: hs.lon, km: far, hourEnd: !!r.hourEnd, kScale: k } }); }

/* ---------- compact copy inside the saved project ---------- */
const ints = (rows, f) => rows.map(f).join(',');
export function pack(j) { const R = j.outputs.tmy_hourly; if (R.length !== N) return null; const loc = j.inputs.location, md = j.inputs.meteo_data;
  return { v: 1, lat: loc.latitude, lon: loc.longitude, el: loc.elevation, off: loc.irradiance_time_offset, radDb: md.radiation_db, meteoDb: md.meteo_db, src: j.src || null,
    stamps: ints(R, r => r['time(UTC)'].slice(4, 6) + r['time(UTC)'].slice(6, 8) + r['time(UTC)'].slice(9, 11)),
    g: ints(R, r => Math.round(r['G(h)'])), d: ints(R, r => Math.round(r['Gd(h)'])), b: ints(R, r => Math.round(r['Gb(n)'])), t: ints(R, r => Math.round(r.T2m * 10)), w: ints(R, r => Math.round(r.WS10m * 10)) }; }
export function unpack(p) { if (!p || !p.g) return null; const S = p.stamps.split(','), g = p.g.split(','), d = p.d.split(','), b = p.b.split(','), t = p.t.split(','), w = p.w.split(',');
  const rows = S.map((s, i) => ({ 'time(UTC)': '2005' + s.slice(0, 4) + ':' + s.slice(4, 6) + '00', T2m: +t[i] / 10, RH: 40, 'G(h)': +g[i], 'Gb(n)': +b[i], 'Gd(h)': +d[i], WS10m: +w[i] / 10 }));
  return { inputs: { location: { latitude: p.lat, longitude: p.lon, elevation: p.el, irradiance_time_offset: p.off }, meteo_data: { radiation_db: p.radDb, meteo_db: p.meteoDb || '', year_min: '—', year_max: '—' } },
    outputs: { tmy_hourly: rows, months_selected: [] }, src: p.src }; }

/* ---------- NASA POWER ---------- */
export const NASA_PARAMS = 'ALLSKY_SFC_SW_DWN,ALLSKY_SFC_SW_DIFF,ALLSKY_SFC_SW_DNI,T2M,WS10M';
export const nasaURL = (lat, lon, y) => 'https://power.larc.nasa.gov/api/temporal/hourly/point?parameters=' + NASA_PARAMS + '&community=RE&longitude=' + (+lon).toFixed(4) + '&latitude=' + (+lat).toFixed(4) +
  '&start=' + y + '0101&end=' + y + '1231&format=JSON&time-standard=UTC';
/* NASA POWER years (hourly, UTC, value stamped at the start of the hour) → typical year: for each month, the year whose GHI is closest to the
   mean of all the years (a simple Sandia-style pick). Missing hours (fill value) take the same hour of the day before. */
export function nasaTMY(years, lat, lon) {
  const Y = [];
  years.forEach(js => { if (!js || !js.properties || !js.properties.parameter) return; const P = js.properties.parameter, fill = js.header && js.header.fill_value != null ? js.header.fill_value : -999;
    const keys = Object.keys(P.ALLSKY_SFC_SW_DWN || {}); if (keys.length < 8000) return; const y = +keys[0].slice(0, 4), H = new Array(N); let bad = 0;
    keys.forEach(kk => { const m = +kk.slice(4, 6), d = +kk.slice(6, 8), h = +kk.slice(8, 10); if (m === 2 && d === 29) return; const i = hourIndex(m, d, h); if (i < 0 || i >= N) return;
      const v = n => { const x = P[n] && P[n][kk]; return x == null || x === fill || x <= -990 ? null : x; };
      H[i] = { G: v('ALLSKY_SFC_SW_DWN'), D: v('ALLSKY_SFC_SW_DIFF'), B: v('ALLSKY_SFC_SW_DNI'), T: v('T2M'), W: v('WS10M') }; });
    for (let i = 0; i < N; i++) { if (!H[i]) H[i] = {}; ['G', 'D', 'B', 'T', 'W'].forEach(c => { if (H[i][c] == null) { bad++; H[i][c] = i >= 24 && H[i - 24][c] != null ? H[i - 24][c] : (c === 'T' ? 20 : c === 'W' ? 2 : null); } }); }
    if (bad > N * 0.05) return; Y.push({ y, H }); });
  if (!Y.length) throw new Error('NASA POWER ما رجّع سنة كاملة صالحة');
  const mon = Y.map(o => MD.map((dd, m) => { let s = 0; for (let i = DOY0[m] * 24; i < (DOY0[m] + dd) * 24; i++) s += o.H[i].G || 0; return s / 1000; }));
  const pick = MD.map((_, m) => { const mean = mon.reduce((a, r) => a + r[m], 0) / mon.length; let best = 0; mon.forEach((r, k) => { if (Math.abs(r[m] - mean) < Math.abs(mon[best][m] - mean)) best = k; }); return best; });
  const H = new Array(N); MD.forEach((dd, m) => { for (let i = DOY0[m] * 24; i < (DOY0[m] + dd) * 24; i++) H[i] = Y[pick[m]].H[i]; });
  const ys = Y.map(o => o.y);
  return buildJSON(H, { lat, lon, el: 0, off: 0.5, radDb: 'NASA POWER (CERES/MERRA-2, شبكة ~50 km)', meteoDb: 'MERRA-2', y0: Math.min(...ys), y1: Math.max(...ys),
    months: pick.map((k, m) => ({ month: m + 1, year: Y[k].y })), src: { kind: 'nasa', years: ys } }); }
