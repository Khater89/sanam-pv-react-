// The drawing follows the application: each project type gets its connection scheme automatically, and the drawn design stays inside that scheme's limits
// (Reg 58/2024). Default layout: portrait modules, rows along the south-facing edge, on roofs and on land.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const RF = await import('../lib/engine/roof.js'), { default: J } = await import('../lib/engine/jo-rules.js'); const { default: Controller, BTYPES } = await import('../lib/controller.js');
const DB = JSON.parse(fs.readFileSync(new URL('./fixture-db.json', import.meta.url), 'utf8')); globalThis.fetch = () => Promise.reject(new TypeError('Failed to fetch'));
const mk = (bt, st = 'grid', mount = 'roof') => { const c = new Controller(); Object.assign(c, { emit() {}, toast() {}, simLater() {}, syncLater() {}, askLater() {}, noAuto: true, projNew() {}, pjMsg() {}, due: 0 }); c.autoLater = () => { c.due++; }; c.init(); Object.assign(c.DB, DB); c.createProject('t', 'c', st, bt, mount, 'auto'); return c; };
const go = async c => { c.syncRoof(); for (let i = 0; i < 3 && c.due; i++) { c.due = 0; if (c.loadsDaily() > 0) await c.autoDesign(); c.syncRoof(); } };
const draw = (c, P) => { const n = JSON.parse(JSON.stringify(c.roof() || RF.blankRoof())); n.pts = P; n.hb = 6; c.roofDraw(n); return go(c); };
const sq = [[0, 0], [40, 0], [40, 25], [0, 25]], rot = d => sq.map(([x, y]) => { const r = d * Math.PI / 180; return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)]; });
const inside = (c, t) => { const A = c.mechCheck(); assert.ok(A, t); A.forEach(r => assert.notEqual(r.ok, false, t + ': ' + r.k + ' ' + r.v)); assert.ok(J.mechOk(c.f.mech, c.f.sector), t); assert.equal(c.roofLayout().n, c.lastC.nModules, t + ': drawing = design'); };

for (const st of ['grid', 'hybrid']) test(st + ': a home drawn with nothing entered stops at the home limit, not at the roof', async () => {
  for (const [bt, kw] of [['house', 10], ['villa', 10], ['apt', 3.68]]) { const c = mk(bt, st); await draw(c, sq); assert.equal(c.f.mech, 'netOn'); assert.ok(c.lastC.kWac <= kw + 0.01, bt + ' ' + c.lastC.kWac); inside(c, bt); assert.equal(c.mechCheck().find(r => r.k === 'الحجم من الاستهلاك').ok, null, 'the consumption is still missing, and it says so'); } });

test('every project type on the grid: an allowed scheme and a design inside its limits, before and after the bills', async () => {
  for (const [bt] of BTYPES) { const c = mk(bt); await draw(c, sq); inside(c, bt + ' drawn'); for (let i = 0; i < 12; i++) c.input('b' + i, '9000'); await go(c); inside(c, bt + ' with bills'); assert.ok(c.mechCheck().every(r => r.ok === true), bt); } });

test('another application or scheme after the drawing: new scheme, new limits', async () => {
  const c = mk('house'); await draw(c, sq); const n0 = c.lastC.nModules; c.input('btype', 'factory'); await go(c); assert.equal(c.f.sector, 'ind_small'); assert.ok(c.lastC.nModules > n0 * 5, 'the home limit is gone'); inside(c, 'factory');
  const n = c.lastC.nModules, b = +c.f.b0; c.input('mech', 'zero'); await go(c); assert.equal(c.lastC.nModules, n, 'same size'); assert.ok(Math.abs(+c.f.b0 - b / 2) <= 1, 'zero export takes 100 % of the consumption, net value 50 %');
  const d = mk('shop'); await draw(d, sq); assert.equal(d.f.mech, 'zero'); d.input('btype', 'villa'); await go(d); assert.equal(d.f.mech, 'netOn'); assert.ok(d.lastC.kWac <= 10.01); inside(d, 'villa');
  const e = mk('house'); await draw(e, sq); for (let i = 0; i < 12; i++) e.input('b' + i, '900'); await go(e); e.input('btype', 'shop'); await go(e); assert.equal(e.f.b0, '900', 'the client\'s bills stay'); });

test('an apartment with bills above the single-phase range is drawn as big as its 3-phase design', async () => { const c = mk('apt'); await draw(c, sq); for (let i = 0; i < 12; i++) c.input('b' + i, '900'); await go(c); assert.equal(c.subPh(), '3ph'); assert.ok(c.lastC.kWp >= 6); inside(c, 'apt'); });

test('mechCheck names the condition that is broken', () => { const k = o => J.mechCheck(Object.assign({ mech: 'netOn', sector: 'ind_small', ph: '3ph', kWac: 50, kWp: 60, monthly: 15000 }, o)).filter(r => r.ok === false).map(r => r.k);
  assert.deepEqual(k({}), []); assert.deepEqual(k({ kWac: 60, kWp: 60 }), ['الحجم من الاستهلاك']); assert.deepEqual(k({ mech: 'zero', kWac: 100, kWp: 120 }), []); assert.deepEqual(k({ kWp: 70 }), ['نسبة DC/AC']);
  assert.deepEqual(k({ sector: 'commercial' }), ['القطاع']); assert.deepEqual(k({ mech: 'netOff', kWac: 10, kWp: 12 }), ['الحد الأدنى']); assert.deepEqual(k({ sector: 'dom_nosub', kWac: 20, kWp: 24 }), ['حد المنزلي 16 أمبير/طور']); });

test('default layout: portrait, rows along the south-facing edge, on a roof and on land', async () => {
  for (const mount of ['roof', 'ground']) for (const d of [0, 20, -30, 70]) { const c = mk('factory', 'grid', mount); await draw(c, rot(d)); const L = c.roof().lay, Y = c.roofLayout(), want = d === 70 ? 20 : -d; assert.equal(L.orient, 'P', mount + ' ' + d); assert.ok(Math.abs(Y.az - want) < 0.2, mount + ' ' + d + '°: ' + Y.az); assert.ok(Math.abs(+c.f.az - Y.az) < 0.2, 'the simulation uses the same direction'); }
  assert.equal(RF.frontEdge([[0, 0], [38, 3], [40, 5], [36, 28], [-2, 24]]), 0); assert.equal(RF.frontEdge([[0, 25], [40, 25], [40, 0], [0, 0]]), 2, 'the southern of two parallel sides');
  assert.equal(RF.frontEdge([[0, 2], [0.8, 2.01], [40, 12], [34, 36], [-6, 26]]), 1, 'a short cut corner is skipped'); });

test('land drawn before this keeps its rows due south', () => { const c = mk('factory', 'grid', 'ground'), R = RF.blankRoof(); R.pts = rot(20); c.set('roof', JSON.stringify(R)); c.RC = null; assert.ok(Math.abs(c.layoutNC(c.roof()).az) < 0.01); });
