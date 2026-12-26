// Utility plant (phase 1) — checks against hand calculations and the Ma'an test project (id 65: 48.7 MWp / 41.47 MWac, 377 × SG110CX)
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const UT = await import('../lib/engine/utility.js'), TMY = await import('../lib/engine/jo-tmy.js'), PG = (await import('../lib/engine/pvgis.js')).default;
const { default: Controller } = await import('../lib/controller.js');
const p65 = () => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-p65.json', import.meta.url), 'utf8')), c = new Controller(); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields); c.lastC = c.sysCheck(); return c; };
const p65live = () => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-p65-live.json', import.meta.url), 'utf8')), c = new Controller(); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields); c.lastC = c.sysCheck(); return c; };

test('transformer derating: no excess at the IEC 60076-2 reference ambient', () => { const d = UT.trDerate({ tMax: 40, tMon: 30, tYr: 20, alt: 1000, thdi: 0 }); assert.equal(d.kT, 1); assert.equal(d.kH, 1); });
test('transformer derating: Ma\'an by hand (IEC 60076-7 ONAN hot-spot equation)', () => {
  const d = UT.trDerate({ tMax: 50, tMon: 27, tYr: 18.7, alt: 1111, thdi: 3 }); // excess 10 K + (1111 − 1000)/400 = 0.28 K → limit 78 − 10.28 = 67.72 K
  assert.equal(d.lim, 67.7); const K = d.kT, rise = 55 * Math.pow((1 + 5 * K * K) / 6, 0.8) + 23 * Math.pow(K, 1.6); assert.ok(Math.abs(rise - 67.72) < 0.1, 'rise at K ' + rise);
  assert.ok(d.kT > 0.9 && d.kT < 0.91); assert.ok(d.kH > 0.99 && d.kH < 1); });
test('built-in weather: Ma\'an yearly GHI equals the PVGIS TMY (2277 kWh/m²) and gives 8760 rows', () => {
  const c = TMY.CITIES.find(x => x.key === 'maan'); assert.equal(Math.round(TMY.yearGHI(c)), 2277); const W = PG.fromJSON(TMY.tmyJSON(c), 3).rows; assert.equal(W.length, 8760);
  assert.ok(W.every(r => r.dni >= 0 && r.dni <= 1100 && r.dhi <= r.ghi + 1e-9)); assert.equal(TMY.nearest(30.12, 35.86).c.key, 'maan'); });
test('weather file import: hourly CSV (PVsyst-style header) → PVGIS shape', () => {
  const c = TMY.CITIES.find(x => x.key === 'amman'), j = TMY.tmyJSON(c), rows = ['date,GlobHor,DiffHor,T_Amb,WindVel'];
  for (let i = 0; i < 8760; i++) { const r = j.outputs.tmy_hourly[(i + 21) % 8760]; rows.push(i + ',' + r['G(h)'] + ',' + r['Gd(h)'] + ',' + r.T2m + ',' + r.WS10m); }
  const w = TMY.parseWeatherFile('x.csv', rows.join('\n'), { lat: c.lat, lon: c.lon, tz: 3 }); assert.equal(w.outputs.tmy_hourly.length, 8760);
  assert.ok(Math.abs(w.outputs.tmy_hourly.reduce((a, r) => a + r['G(h)'], 0) / 1000 - TMY.yearGHI(c)) < 2); assert.throws(() => TMY.parseWeatherFile('y.csv', 'a,b\n1,2', {})); });

test('project 65: string inverters → no DC main cable, LV AC trunk instead', () => { const c0 = p65(); c0.f.uTopo = 'string'; const T = c0.utilPlan();
  assert.equal(T.U.topo, 'string'); assert.ok(!T.cables.some(c => c.id === 'dc_main')); const lv = T.cables.find(c => c.id === 'lv_ac'); assert.ok(lv && lv.ac);
  T.cables.forEach(c => { assert.ok(c.ok, c.id + ' fails'); assert.ok(c.der && c.der.parts.length, c.id + ' has no derating'); assert.ok(c.Iz >= c.Ib, c.id + ' Iz < Ib'); }); });
test('project 65: transformer ≤ 90 % after derating (next size up)', () => { const T = p65().utilPlan(); assert.equal(T.trKVA0, 3150); assert.ok(T.trLoad0 > 99); assert.equal(T.trKVA, 4000); assert.ok(T.trLoad <= 90, 'loading ' + T.trLoad); });
test('project 65: 1500 V / 800 V and central options compared; 400 V is not the cheapest', () => { const c0 = p65(); c0.f.uTopo = 'string'; const C = c0.utilPlan().cmp; assert.ok(C);
  assert.deepEqual(C.rows.map(r => r.key).filter(k => k !== 'A400b').sort(), ['A400', 'A800', 'B']); assert.notEqual(C.best, 'A400'); assert.equal(C.ns15, 28); // 28 × 48.89 × (1 + 0.25 % × 35) = 1488.7 V ≤ 1500 V
  const a = C.rows.find(r => r.key === 'A400'), b = C.rows.find(r => r.key === 'A800'); assert.ok(b.kgCu < a.kgCu / 2, 'copper ' + b.kgCu + ' vs ' + a.kgCu); });
test('project 65: HV 132 kV flagged above 25 MW; forcing 33 kV keeps the warning', () => { const c = p65(); let T = c.utilPlan(); assert.equal(T.grid, 'hv132'); assert.ok(/Grid Impact Study/.test(T.exp.flag));
  c.f.uGrid = 'mv33'; c.UTC = null; T = c.utilPlan(); assert.equal(T.grid, 'mv33'); assert.ok(/⚠/.test(T.exp.flag)); c.f.uGrid = ''; c.f.uHvMW = '50'; c.UTC = null; T = c.utilPlan(); assert.equal(T.grid, 'mv33'); assert.ok(!T.exp.flag); });
test('project 65: wheeling cap = 50 % × 6,220,500 / 150 = 20,735 kW AC, plant over it', () => { const W = p65().utilPlan().wheel; assert.equal(W.cap_kW_ac, 20735); assert.equal(W.over, true); assert.equal(W.sector_ok, true); });
test('project 65: compact inverter groups (no string run across the field)', () => { const T = p65().utilPlan(); const L = T.strL.filter(x => x != null); assert.equal(L.length, T.nStr); assert.ok(Math.max(...L) < 60, 'longest ' + Math.max(...L)); });
test('central topology keeps a DC main cable', () => { const c = p65(); c.f.uTopo = 'central'; c.UTC = null; const T = c.utilPlan(); assert.ok(T.cables.some(x => x.id === 'dc_main')); assert.ok(T.cbs.length > 0); });
test('weather: PVGIS down → built-in TMY, yield present', async () => { const c = p65(); const g = globalThis.fetch; globalThis.fetch = () => Promise.reject(new TypeError('Failed to fetch'));
  try { await c.run(); } finally { globalThis.fetch = g; } assert.ok(c.repData && c.repData.sim.year.eOut > 0); assert.equal(c.wxSrc.kind, 'builtin'); const y = c.repData.sim.year.eOut / c.repData.sim.kWp; assert.ok(y > 1900 && y < 2400, 'yield ' + y); });
test('options connect all the modules (same kWp ± one string)', () => { const C = p65().utilPlan().cmp, a = C.rows.find(r => r.key === 'A400');
  C.rows.forEach(r => assert.ok(Math.abs(r.kWp - a.kWp) <= 28 * 0.615 + 0.1, r.key + ' kWp ' + r.kWp + ' vs ' + a.kWp)); });
test('utility plan cache follows the simulation (new yield → new comparison)', () => { const c = p65(); c.repData = { id: 1, sim: { kWp: 100, year: { eOut: 200000 } } }; const a = c.utilPlan().cmp.Ysp;
  c.repData = { id: 2, sim: { kWp: 100, year: { eOut: 150000 } } }; const b = c.utilPlan().cmp.Ysp; assert.equal(a, 2000); assert.equal(b, 1500); });

const PE = await import('../lib/engine/plantel.js');
test('IEC 62548 fuse rule by hand: 2 strings no fuse, combiner of 20 needs gPV 25 A', () => {
  const a = PE.stringFuse({ Np: 2, Isc: 16.02, fuseMax: 30 }); assert.equal(a.need, false); // (2−1) × 1.25 × 16.02 = 20 A ≤ 30 A
  const b = PE.stringFuse({ Np: 20, Isc: 16.02, fuseMax: 30 }); assert.equal(b.need, true); assert.equal(b.In, 25); // 1.5 × 16.02 = 24 ≤ 25 ≤ min(2.4 × 16.02, 30)
  const c = PE.stringFuse({ Np: 3, Isc: 16.02, fuseMax: 30, bif: 0.8, rear: 0.1 }); assert.equal(c.bifG, 1.08); assert.equal(c.need, true); assert.equal(c.In, 30); }); // 1.5 × 17.3 = 25.95 → 30
test('LV board by hand: 4000 kVA, uk 7 %, 400 V', () => { const B = PE.lvBoard({ trKVA: 4000, uk: 7, vLV: 400, nInv: 27, Iinv: 167.1, SkGrid: Math.sqrt(3) * 33 * 25 });
  // In = 4000 / (√3 × 0.4) = 5774 A; Ik = 1.05 × 5774 / (0.07 + 4 / 1428.9) / 1000 = 83.3 kA; + 1.2 × 27 × 167.1 = 5.4 kA
  assert.equal(B.In, 5774); assert.equal(B.IkTr, 83.3); assert.equal(B.IkInv, 5.4); assert.equal(B.acb, null); assert.equal(B.ok, false); assert.equal(B.mccb, 250); });
test('adiabatic short-circuit check by hand', () => { const s = PE.scCheck({ A: 240, IkA: 25000, t: 0.5, al: true }); assert.equal(s.Smin, 188.1); assert.ok(s.ok); assert.ok(!PE.scCheck({ A: 120, IkA: 25000, t: 0.5, al: true }).ok); });
test('project 65: block-size table and phase 2 details present', () => { const T = p65().utilPlan(); assert.ok(T.cmp.grid.length >= 10); assert.ok(T.cables.every(c => c.sc)); assert.ok(T.dcProt && T.invD && T.lvb);
  T.cables.filter(c => /^mv/.test(c.id)).forEach(c => assert.ok(c.A >= 188.1, c.id + ' ' + c.A)); });
test('project 65: an overloaded transformer block never ranks best (review fix)', () => { const C = p65().utilPlan().cmp;
  C.rows.filter(r => r.key !== 'A400').forEach(r => { const fe = C.grid.filter(g => g.key === r.key && g.ok); if (fe.length) assert.ok(r.ok, r.key + ' picked infeasible ' + r.blk); });
  assert.ok(C.rows.find(r => r.key === C.best).ok); assert.ok(C.grid.every(g => !(g.trLoad > 90.5))); }); // since 2026-12-20 a block never holds more inverters than the largest transformer carries after derating, so no option overloads
test('fault duty beyond 630 mm² keeps the plan and fails the SC check (review fix)', () => { const c = p65(); c.f.uIk = '63'; c.f.uTclr = '1'; c.UTC = null; const T = c.utilPlan(); assert.ok(T);
  assert.ok(T.cables.filter(x => /^mv/.test(x.id)).every(x => x.A === 630 && !x.sc.ok)); });
test('central inverter output gets an ACB feeder, not a null MCCB (review fix)', () => { const B = PE.lvBoard({ trKVA: 6300, uk: 8, vLV: 800, nInv: 2, Iinv: 3125000 / 0.95 / (Math.sqrt(3) * 800) });
  assert.equal(B.outType, 'ACB'); assert.equal(B.mccb, 3200); }); // 1.25 × 2374 = 2968 A → ACB 3200 A
test('ground plant: every string stays on one table, tables hold whole strings and carry their string numbers', () => { const c = p65(); const Y = c.roofLayout(c.roof()), ns = c.num('ns'), seen = {};
  assert.equal(Y.nsT, 15); assert.equal(Y.tabC, 30); // lcm(15, 2) = 30 modules → 15 columns; 2 × 15 × 1.154 m = 34.6 m ≤ 40 m
  Y.tables.forEach(t => { assert.equal(t.mods.length % ns, 0, 'T' + t.id); assert.ok(t.len < 40.5); t.mods.forEach(x => { const k = Math.floor(x.idx / ns); assert.ok(seen[k] == null || seen[k] === t.id, 'S' + (k + 1) + ' on two tables'); seen[k] = t.id; });
    assert.equal(t.s0, Math.floor(t.mods[0].idx / ns) + 1); });
  const RF = c.roofLayout && Y; assert.ok(RF); });
test('shifted ground layout: clipped tables keep whole strings and correct string ranges (review fix)', () => { const c = p65(); const R = c.roof(); R.lay.shift = [6, 0]; c.f.roof = JSON.stringify(R); c.RC = null;
  const Y = c.roofLayout(c.roof()), ns = c.num('ns'); assert.ok(Y.shiftDrop > 0 || Y.n > 0);
  Y.tables.forEach(t => { assert.equal(t.mods.length % ns, 0); assert.equal(t.s0, Math.floor(t.mods[0].idx / ns) + 1); assert.equal(t.s1, Math.floor(t.mods[t.mods.length - 1].idx / ns) + 1); }); });
test('project 65: cable network has every cable with its route, size and checks', () => { const c0 = p65(); c0.f.uTopo = 'string'; const T = c0.utilPlan(), N = T.net, by = k => N.cables.filter(c => c.k === k);
  assert.equal(by('str').length, T.nStr); assert.equal(by('lv').length, T.nInv); assert.equal(by('mv').length, T.feeders.length);
  N.cables.forEach(c => { assert.ok(c.pts.length >= 2 && c.L > 0 && c.A > 0, c.id); assert.ok(c.Iz >= c.Ib, c.id + ' Iz < Ib'); });
  assert.ok(Math.max(...by('str').map(c => c.dv)) <= 1); assert.ok(N.eq.filter(q => q.k === 'inv').length === T.nInv && N.eq.some(q => q.k === 'msw')); });
test('central topology: strings to combiners, DC mains to the station, combiner protections', () => { const c = p65(); c.f.uTopo = 'central'; c.UTC = null; const N = c.utilPlan().net;
  assert.ok(N.cables.some(x => x.k === 'dcm') && !N.cables.some(x => x.k === 'lv')); assert.ok(N.cables.filter(x => x.k === 'str').every(x => /^CB/.test(x.to)));
  const cb = N.eq.find(q => q.k === 'cb'); assert.ok(cb && cb.lines.some(l => /ما بيلزم فيوز/.test(l)), '2 strings per MPPT bar pair need no fuse');
  const L = p65live(); const cl = L.utilPlan().net.eq.find(q => q.k === 'cb'); assert.ok(cl.lines.some(l => /gPV/.test(l)), '5 strings per MPPT bar pair: a fuse on + and − of each'); });
test('project 65: tables numbered block by block in build order, every string has its protection point', () => { const T = p65().utilPlan(), N = T.net;
  assert.equal(N.tabs.length, 1320); assert.equal(new Set(N.tabs.map(t => t.lab)).size, 1320); assert.deepEqual(N.tabs.map(t => t.ord).sort((a, b) => a - b), N.tabs.map((t, i) => i + 1));
  const byB = {}; N.tabs.forEach(t => (byB[t.b] = byB[t.b] || []).push(t.n)); Object.values(byB).forEach(ns => assert.deepEqual(ns.sort((a, b) => a - b), ns.map((x, i) => i + 1)));
  const st = N.eq.filter(e => e.k === 'st'), msw = N.eq.find(e => e.k === 'msw'), d = e => Math.abs(e.p[0] - msw.p[0]) + Math.abs(e.p[1] - msw.p[1]); // block 1 is near the entrance
  assert.ok(d(st[0]) <= d(st[st.length - 1]), 'block 1 nearer than the last');
  assert.equal(N.fh.length, T.nStr); const per = {}; N.fh.forEach(f => { const k = f.host + ':' + f.mp; per[k] = (per[k] || 0) + 1; }); assert.ok(Math.max(...Object.values(per)) <= 2);
  assert.equal(N.fhC.need, false); assert.deepEqual(N.fh.map(f => f.k).sort((a, b) => a - b), N.fh.map((f, i) => i + 1)); N.fh.slice(0, 50).forEach(f => { const c = N.cables.find(q => q.id === 'S' + f.k); assert.ok(c && c.to.startsWith(f.host + ' ')); }); assert.ok(/MPPT\d/.test(N.cables.find(c => c.k === 'str').to)); });
test('central topology: one input per string in its combiner', () => { const c = p65(); c.f.uTopo = 'central'; c.UTC = null; const T = c.utilPlan(); assert.equal(T.U.topo, 'central');
  const N = T.net; assert.equal(N.fhC.need, false); assert.equal(N.fh.length, T.nStr); assert.ok(N.fh.every(f => /^CB\d+$/.test(f.host)));
  const byH = {}; N.fh.forEach(f => (byH[f.host] = byH[f.host] || []).push(f.j)); Object.values(byH).forEach(js => assert.deepEqual(js.sort((a, b) => a - b), js.map((x, i) => i + 1))); });
