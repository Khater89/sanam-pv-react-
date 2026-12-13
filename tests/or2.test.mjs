// Operations research phase 2: economic cables + station spots, battery size + hourly dispatch, crews schedule, zero-export size
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const O2 = await import('../lib/engine/or2.js');
const { default: Controller } = await import('../lib/controller.js');
const DB = JSON.parse(fs.readFileSync(new URL('./fixture-db.json', import.meta.url), 'utf8'));
const mk = fields => { const c = new Controller(); c.emit = () => {}; c.toast = () => {}; c.simLater = () => {}; c.syncLater = () => {}; Object.assign(c.f, fields); c.DB = Object.assign(c.DB, { modules: DB.modules, inverters: DB.inverters, prices: DB.prices });
  c.curInv = c.getInvSpec(c.f.invP) || {}; c.lastC = c.sysCheck(); return c; };
const p65 = () => mk(JSON.parse(fs.readFileSync(new URL('./fixture-p65.json', import.meta.url), 'utf8')).fields);
const offline = async f => { const g = globalThis.fetch; globalThis.fetch = () => Promise.reject(new TypeError('Failed to fetch')); try { return await f(); } finally { globalThis.fetch = g; } };
const home = () => { const c = p65(); Object.assign(c.f, { mount: 'roof', roof: '', uMode: '0', stype: 'grid', modP: 'd:1', invP: 'd:42', nInv: '1', ns: '9', nstr: '2', tilt: '25', sector: 'dom_res', mech: 'netOn' }); c.setMod(); c.setInv(); c.lastC = c.sysCheck();
  c.cmode = 'loads'; c.loads = [{ n: 'a', W: 2500, q: 1, a: 8, b: 17, f: 1 }, { n: 'b', W: 1500, q: 1, a: 18, b: 23, f: 1 }, { n: 'c', W: 300, q: 1, a: 0, b: 24, f: 1 }]; return c; };

test('Kelvin by hand: 100 m, 30 A DC, 2 cores, 4 → 6 mm² pays when losses are worth more than the extra copper', () => {
  const R = O2.econCables([{ id: 'x', k: 'str', name: 's', L: 100, A: 4, np: 1, cores: 2, I: 30, mat: 'Cu', ac: false, n: 1 }], { tauDC: 1400, val: 0.06 });
  const r = R.rows[0], loss = A => 2 * 0.0225 * 100 / A * 30 * 30 * 1400 / 1000; assert.ok(Math.abs(r.cur.kWh - loss(4)) < 0.5, r.cur.kWh + ' vs ' + loss(4)); assert.ok(r.A >= 4); assert.ok(r.best.tot <= r.cur.tot); });
test('weighted median puts the station where half the weight is on each side', () => { assert.equal(O2.wMedian([{ v: 0, w: 1 }, { v: 10, w: 1 }, { v: 20, w: 5 }]), 20); assert.equal(O2.wMedian([{ v: 0, w: 1 }, { v: 10, w: 1 }, { v: 20, w: 1 }]), 10); });
test('battery DP never beats a free-energy bound and charges from the sun before the evening peak', () => {
  const H = 48, pv = Array.from({ length: H }, (_, h) => { const x = h % 24; return x >= 7 && x <= 17 ? 6 * Math.sin(Math.PI * (x - 6) / 12) : 0; }), load = Array.from({ length: H }, (_, h) => (h % 24) >= 18 && (h % 24) < 23 ? 3 : 0.5), price = load.map(() => 0.12);
  const d0 = O2.dispatch(pv, load, price, { kWh: 0, mode: 'hybrid', exp: 0 }), d = O2.dispatch(pv, load, price, { kWh: 10, mode: 'hybrid', exp: 0, pB: 5 });
  assert.ok(d.cost < d0.cost); assert.ok(d.cost >= 0); const s = d.soc; assert.ok(s[17] > s[7], 'charged by day'); });
test('battery DP respects the power limit on every hour (charge from PV and discharge to load)', () => {
  const d = O2.dispatch([0], [100], [0.12], { kWh: 120, pB: 3, S: 30, mode: 'hybrid' }); assert.ok(d.dis[0] <= 3 + 1e-9, 'discharged ' + d.dis[0]);
  const e = O2.dispatch([50, 0], [0, 10], [0.12, 0.12], { kWh: 20, pB: 4, S: 40, mode: 'hybrid' }); assert.ok(e.ch[0] <= 4 + 1e-9, 'charged ' + e.ch[0]); assert.ok(e.dis[1] <= 4 + 1e-9); });
test('schedule: more crews never take longer, never beat the lower bound', () => {
  const ph = [{ name: 'تجهيز الموقع', days: 5, kind: 'start' }, { name: 'الهيكل', days: 20, kind: 'block' }, { name: 'الألواح', days: 15, kind: 'block' }, { name: 'الخنادق', days: 10, kind: 'par' }, { name: 'الفحص والتشغيل', days: 4, kind: 'end' }];
  let last = 1e9; [1, 2, 4, 8].forEach(C => { const S = O2.schedule(ph, 8, C, []); assert.ok(S.span <= last + 1e-9); assert.ok(S.span >= S.LB - 1e-9); last = S.span; }); });

test('Ma\'an: economic cables + station spots, crews schedule', async () => {
  const c = p65(); const R = await offline(() => c.or2Run('cab')); assert.ok(!R.err, R.err); assert.ok(R.rows.length > 1000); assert.ok(R.save >= 0); assert.ok(R.place && R.place.length > 0);
  console.log('cab', R.tauDC, R.tauAC, R.groups.map(g => [g.k, g.runs, g.up, Math.round(g.save)]), R.place.slice(0, 3));
  const S = await offline(() => c.or2Run('sch')); assert.ok(!S.err, S.err); assert.ok(S.span < S.seq); assert.ok(S.span >= S.LB - 1e-9); console.log('sch', S.span, S.seq, S.LB, S.gap, S.end, S.need.map(x => [x.name, x.orderDate]));
  const Z = await offline(() => c.or2Run('zero')); console.log('zero p65', Z.err || [Z.best.P, Z.best.npv]); });
test('home: cables apply, battery size (hybrid), zero export size', async () => {
  const c = home(); const R = await offline(() => c.or2Run('cab')); assert.ok(!R.err, R.err); console.log('home cab', R.rows.map(r => [r.k, r.n, r.L, r.A0, r.A, Math.round(r.save)]));
  c.or2CabApply(); const Z = await offline(() => c.or2Run('zero')); assert.ok(!Z.err, Z.err); console.log('zero', Z.best, Z.cur, Z.peak, Z.cap); assert.ok(Z.best.P > 0);
  Object.assign(c.f, { stype: 'hybrid', invP: 'd:38', batP: 'p:us5000', bN: '2' }); c.setInv(); c.setBat && c.setBat(); c.lastC = c.sysCheck();
  const B = await offline(() => c.or2Run('bat')); assert.ok(!B.err, B.err); console.log('bat', B.unit, B.unitJD, B.best && [B.best.n, B.best.tot, B.best.save], B.rows.map(r => [r.n, r.tot]).slice(0, 6));
  assert.ok(B.rows.length > 2); const n0 = c.f.bN; c.or2BatApply(); assert.equal(+c.f.bN, B.best.n || +n0); // zero is not written into a hybrid
  c.f.shape = c.f.shape === 'flat' ? 'day' : 'flat'; const k1 = c.O2H.k; c.cmode = 'bills'; await offline(() => c.o2Hourly()).catch(() => {}); assert.notEqual(c.O2H && c.O2H.k, k1);
  const G = home(); G.f.stype = 'grid'; const e = await offline(() => G.or2Run('bat')); assert.ok(e.err); });
