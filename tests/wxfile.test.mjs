// Weather sources besides PVGIS: Meteonorm / PVsyst / EPW files (kept inside the project) and NASA POWER (fallback after PVGIS)
import test from 'node:test'; import assert from 'node:assert/strict';
const WX = await import('../lib/engine/wxfile.js'), TMY = await import('../lib/engine/jo-tmy.js'), PG = (await import('../lib/engine/pvgis.js')).default;
const { default: Controller } = await import('../lib/controller.js');
const amman = TMY.CITIES.find(x => x.key === 'amman'), REF = TMY.tmyJSON(amman).outputs.tmy_hourly; // UTC order
const p2 = n => String(n).padStart(2, '0');
const local = tz => { const L = []; for (let i = 0; i < 8760; i++) L.push(REF[(i - tz + 8760) % 8760]); return L; }; // local hour i = UTC hour i − tz
const same = (w, msg) => { const R = w.outputs.tmy_hourly; assert.equal(R.length, 8760); for (let j = 0; j < 8760; j += 7) { assert.ok(Math.abs(R[j]['G(h)'] - REF[j]['G(h)']) < 0.6, msg + ' G at ' + j + ': ' + R[j]['G(h)'] + ' vs ' + REF[j]['G(h)']); assert.equal(R[j]['time(UTC)'].slice(4), REF[j]['time(UTC)'].slice(4)); } };
const ctl = () => { const c = new Controller(); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, { lat: '31.9539', lon: '35.9106', tz: '3' }); return c; };

const pvsystCSV = tz => { const L = local(tz), out = ['PVsyst V8.1.6', 'Meteo data export', 'Site;Amman (Meteonorm 8.2)', 'Latitude;31.95;°N', 'Longitude;35.91;°E', 'Altitude;865;m', 'Time zone;UTC+' + tz, '',
  'date;GlobHor;DiffHor;BeamNor;T_Amb;WindVel', ';W/m²;W/m²;W/m²;°C;m/s'];
  for (let i = 0; i < 8760; i++) { const t = WX.hourDate(i), r = L[i]; out.push(p2(t.d) + '/' + p2(t.m) + '/90 ' + p2(t.h) + ':00;' + r['G(h)'] + ';' + r['Gd(h)'] + ';' + r['Gb(n)'] + ';' + r.T2m + ';' + r.WS10m); } return out.join('\r\n'); };

test('PVsyst hourly export (Meteonorm site, ; separated, units line, dd/mm/yy, UTC+2) → same hours as the source', () => {
  const w = WX.parseWeatherFile('Amman_MN82.csv', pvsystCSV(2), { lat: 31.9539, lon: 35.9106, tz: 3 }); same(w, 'pvsyst');
  assert.equal(w.src.label, 'Meteonorm'); assert.equal(w.src.tz, 2, 'file time zone wins over the project'); assert.equal(w.inputs.location.irradiance_time_offset, 0.5); assert.ok(w.src.km < 5);
  assert.equal(w.outputs.tmy_hourly[5000]['Gb(n)'], REF[5000]['Gb(n)'], 'DNI from the file is kept'); });

test('Meteonorm standard (whitespace, m dy h with hour 1..24 = hour ending) → shifted one hour back', () => {
  const L = local(3), out = ['Amman, 31.95, 35.91, 865, 3', ' m  dy  h  G_Gh  G_Dh  Ta  FF'];
  for (let i = 0; i < 8760; i++) { const t = WX.hourDate(i), r = L[i]; out.push(' ' + t.m + '  ' + t.d + '  ' + (t.h + 1) + '  ' + r['G(h)'] + '  ' + r['Gd(h)'] + '  ' + r.T2m + '  ' + r.WS10m); }
  const w = WX.parseWeatherFile('amman.dat', out.join('\n'), { lat: 31.95, lon: 35.91, tz: 3 }); same(w, 'meteonorm'); assert.equal(w.src.hourEnd, true); });

test('EPW (8 header lines, hour ending, local time from LOCATION)', () => {
  const L = local(2), out = ['LOCATION,Amman,-,JOR,Meteonorm,403000,31.95,35.91,2.0,865', 'DESIGN CONDITIONS,0', 'TYPICAL/EXTREME PERIODS,0', 'GROUND TEMPERATURES,0', 'HOLIDAYS/DAYLIGHT SAVINGS,No,0,0,0', 'COMMENTS 1,', 'COMMENTS 2,', 'DATA PERIODS,1,1,Data,Sunday,1/1,12/31'];
  for (let i = 0; i < 8760; i++) { const t = WX.hourDate(i), r = L[i], a = new Array(35).fill('0'); Object.assign(a, { 0: 2005, 1: t.m, 2: t.d, 3: t.h + 1, 4: 0, 6: r.T2m, 13: r['G(h)'], 14: r['Gb(n)'], 15: r['Gd(h)'], 21: r.WS10m }); out.push(a.join(',')); }
  const w = WX.parseWeatherFile('JOR_Amman.epw', out.join('\n'), { lat: 31.95, lon: 35.91, tz: 3 }); same(w, 'epw'); assert.match(w.src.label, /EPW/); });

test('leap year (8784 dated rows) drops 29 Feb; kWh/m² per hour is turned into W/m²; binary .MET is refused with a hint', () => {
  const L = local(3), out = ['date,GHI,DHI,Temp']; let k = 0;
  for (let m = 1; m <= 12; m++) for (let d = 1; d <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]; d++) for (let h = 0; h < 24; h++) { const r = m === 2 && d === 29 ? { 'G(h)': 999, 'Gd(h)': 999, T2m: 0 } : L[k++];
    out.push('2024-' + p2(m) + '-' + p2(d) + ' ' + p2(h) + ':00,' + r['G(h)'] / 1000 + ',' + r['Gd(h)'] / 1000 + ',' + r.T2m); }
  const w = WX.parseWeatherFile('leap.csv', out.join('\n'), { lat: 31.95, lon: 35.91, tz: 3 }); same(w, 'leap'); assert.equal(w.src.kScale, 1000);
  assert.throws(() => WX.parseWeatherFile('x.MET', 'PVsyst\x00\x01\x02 binary', {}), /PVsyst/); });

test('pack / unpack keeps the year (compact copy saved in the project)', () => {
  const w = WX.parseWeatherFile('a.csv', pvsystCSV(2), { lat: 31.95, lon: 35.91, tz: 3 }), p = WX.pack(w), u = WX.unpack(JSON.parse(JSON.stringify(p)));
  assert.ok(JSON.stringify(p).length < 250000, 'size ' + JSON.stringify(p).length); same(u, 'unpack'); assert.equal(u.src.label, 'Meteonorm');
  const a = PG.fromJSON(w, 3).rows, b = PG.fromJSON(u, 3).rows; assert.equal(a.length, b.length); assert.ok(Math.abs(a[4000].tamb - b[4000].tamb) < 0.06); });

test('NASA POWER: 5 years → each month from the year closest to the mean, fill values patched', () => {
  const yrs = [2021, 2022, 2023, 2024, 2025].map((y, k) => { const P = { ALLSKY_SFC_SW_DWN: {}, ALLSKY_SFC_SW_DIFF: {}, ALLSKY_SFC_SW_DNI: {}, T2M: {}, WS10M: {} }, f = [0.9, 1.0, 1.02, 1.1, 0.97][k], leap = y % 4 === 0;
    for (let i = 0; i < 8760 + (leap ? 24 : 0); i++) { const ii = leap && i >= 1416 ? (i < 1440 ? 1416 + i % 24 : i - 24) : i, r = REF[ii];
      const t = leap && i >= 1416 && i < 1440 ? { m: 2, d: 29, h: i % 24 } : WX.hourDate(ii), key = y + p2(t.m) + p2(t.d) + p2(t.h);
      P.ALLSKY_SFC_SW_DWN[key] = r['G(h)'] * f; P.ALLSKY_SFC_SW_DIFF[key] = r['Gd(h)'] * f; P.ALLSKY_SFC_SW_DNI[key] = r['Gb(n)'] * f; P.T2M[key] = k === 0 && i === 500 ? -999 : r.T2m; P.WS10M[key] = r.WS10m; }
    return { header: { fill_value: -999 }, properties: { parameter: P } }; });
  const j = WX.nasaTMY(yrs, 31.95, 35.91); assert.equal(j.outputs.tmy_hourly.length, 8760); assert.deepEqual(j.src.years, [2021, 2022, 2023, 2024, 2025]);
  assert.ok(j.outputs.months_selected.every(m => m.year === 2022), 'mean factor 0.998 → 2022 (1.00) is closest: ' + JSON.stringify(j.outputs.months_selected.map(m => m.year)));
  assert.ok(j.outputs.tmy_hourly.every(r => r.T2m > -100)); assert.equal(PG.fromJSON(j, 3).rows.length, 8760); });

test('controller: a loaded file is saved in the project, used instead of PVGIS, and not inherited by the next project', async () => {
  const c = ctl(); c.loadWeatherFile('Amman_MN.csv', pvsystCSV(2)); assert.ok(c.fileWeather); assert.match(c.out.wInfo, /Meteonorm/);
  const d = c.collect(); assert.ok(d.wx && d.wx.g);
  let calls = 0; globalThis.fetch = async () => { calls++; throw new Error('no net'); };
  const c2 = ctl(); c2.applyData(JSON.parse(JSON.stringify(d))); const j = await c2.getWeather(); assert.equal(calls, 0); assert.equal(c2.wxSrc.kind, 'file'); assert.equal(j.outputs.tmy_hourly.length, 8760);
  assert.match(c2.wxNote(), /Meteonorm/); c2.applyData({ fields: {} }); assert.equal(c2.fileWeather, null); assert.equal(c2.collect().wx, undefined); });

test('controller: PVGIS down → NASA POWER; both down → built-in city; «NASA أولاً» asks NASA first', async () => {
  const nasaJ = WX.nasaTMY([{ header: { fill_value: -999 }, properties: { parameter: Object.fromEntries(['ALLSKY_SFC_SW_DWN', 'ALLSKY_SFC_SW_DIFF', 'ALLSKY_SFC_SW_DNI', 'T2M', 'WS10M'].map((n, q) => [n, Object.fromEntries(REF.map((r, i) => { const t = WX.hourDate(i); return ['2024' + p2(t.m) + p2(t.d) + p2(t.h), [r['G(h)'], r['Gd(h)'], r['Gb(n)'], r.T2m, r.WS10m][q]]; }))])) } }], 31.95, 35.91);
  const seen = []; const net = nasaOk => async url => { seen.push(url.split('?')[0]); if (url.startsWith('/api/nasa') && nasaOk) return { ok: true, json: async () => JSON.parse(JSON.stringify(nasaJ)) }; return { ok: false, status: 503, text: async () => 'down' }; };
  globalThis.fetch = net(true); let c = ctl(); await c.getWeather(); assert.equal(c.wxSrc.kind, 'nasa'); assert.match(c.wxNote(), /NASA POWER/); assert.deepEqual(seen.map(u => u.replace(/^https:.*functions/, 'edge')), ['/api/pvgis', 'edge/v1/pvgis-tmy', '/api/nasa']);
  globalThis.fetch = net(false); c = ctl(); await c.getWeather(); assert.equal(c.wxSrc.kind, 'builtin'); assert.equal(c.wxSrc.city, 'amman'); assert.match(c.wxNote(), /NASA POWER/);
  seen.length = 0; globalThis.fetch = net(true); c = ctl(); c.f.wxS = 'nasa'; await c.getWeather(); assert.equal(c.wxSrc.kind, 'nasa'); assert.deepEqual(seen, ['/api/nasa']); });
