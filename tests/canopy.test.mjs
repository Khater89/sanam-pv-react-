// 🏠 Rooftop drawings: the usual objects (stair room, 10 tanks, AC units) come with the first outline, the modules cover the whole roof over them, and once a
// size is known they stand around the objects when the free area is enough and over them when it isn't. Every rooftop system type; ground mounts untouched.
// A home on the grid is the exception: it starts inside its scheme's limit, never over the whole roof (tests/scheme.test.mjs).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const RF = await import('../lib/engine/roof.js'), SO = await import('../lib/engine/stdobj.js'), CN = await import('../lib/canopy.js');
const { default: Controller } = await import('../lib/controller.js');
const DB = JSON.parse(fs.readFileSync(new URL('./fixture-db.json', import.meta.url), 'utf8'));
globalThis.fetch = () => Promise.reject(new TypeError('Failed to fetch')); // built-in weather
const mk = (o = {}) => { const c = new Controller(); Object.assign(c, { emit() {}, toast() {}, simLater() {}, syncLater() {}, askLater() {}, autoLater() {} }); c.init(); Object.assign(c.DB, DB);
  c.f.stype = o.st || 'grid'; c.f.sector = o.sec || 'dom_nosub'; c.f.city = o.city || '2'; c.f.mount = o.mount || 'roof'; if (o.tilt) c.f.tilt = o.tilt; c.setTariff(); return c; };
const draw = (c, w, h, o) => { const n = JSON.parse(JSON.stringify(c.roof() || RF.blankRoof())); n.pts = [[0, 0], [w, 0], [w, h], [0, h]]; n.hb = 6; if (o && o.bld) n.bld = o.bld; c.roofDraw(n, o); c.syncRoof(); };
const kinds = R => SO.roofObjs(R).reduce((s, b) => { s[b.kind] = (s[b.kind] || 0) + 1; return s; }, {});
const box = b => { const r = b.rect; return [r.cx - r.w / 2, r.cy - r.l / 2, r.cx + r.w / 2, r.cy + r.l / 2]; };

test('first drawing: stair room, 10 tanks and AC units, inside the roof and never on top of each other', () => {
  for (const [w, h] of [[14, 12], [25, 20], [12, 20], [40, 25]]) { const c = mk(); draw(c, w, h); const R = c.roof(), K = kinds(R), O = SO.roofObjs(R); assert.equal(O.length, 1 + 10 + 4, w + '×' + h + ' ' + JSON.stringify(K));
    const B = O.map(box); B.forEach((a, i) => { assert.ok(a[0] >= 0 && a[1] >= 0 && a[2] <= w && a[3] <= h, 'inside'); B.slice(i + 1).forEach(b => assert.ok(a[2] <= b[0] + 1e-6 || b[2] <= a[0] + 1e-6 || a[3] <= b[1] + 1e-6 || b[3] <= a[1] + 1e-6, 'no overlap')); }); } });

for (const st of ['grid', 'hybrid', 'offgrid']) test(st + ': the first drawing covers the whole roof over the objects, then follows the size', () => {
  const c = mk({ st, sec: st === 'offgrid' ? 'dom_nosub' : 'commercial', tilt: st === 'offgrid' ? '15' : '' }); draw(c, 14, 12); let R = c.roof(), o = c.overInfo(); assert.ok(RF.isOver(R.lay)); assert.ok(o.pct > 80, 'covered ' + o.pct); assert.equal(o.around.length, 0, 'nothing sticks through'); const full = c.roofLayout().n;
  c.f.tilt = c.f.tilt || '25'; c.designKWp(6); R = c.roof(); assert.ok(!RF.isOver(R.lay)); assert.equal(R.lay.h1, 0.5, 'low, around the objects'); assert.equal(c.roofLayout().n, c.lastC.nModules); assert.ok(c.lastC.nModules < full);
  assert.match(c.canopySay(R, c.roofLayout()), /حوالين الأجسام/); });

test('not enough free area: the same size goes over the objects', () => {
  const c = mk({ st: 'offgrid', tilt: '15' }); draw(c, 14, 12); c.designKWp(30); const R = c.roof(), Y = c.roofLayout(); assert.ok(R.lay.h1 > 0.9, 'raised ' + R.lay.h1); assert.equal(Y.n, c.lastC.nModules, 'every module is on the roof'); assert.match(c.canopySay(R, Y), /فوقها/);
  c.designKWp(6); assert.equal(c.roof().lay.h1, 0.5, 'and comes back down when the size drops'); assert.equal(c.roofLayout().n, c.lastC.nModules); });

test('bills in kWh and in JD both move the modules off the cover', async () => {
  for (const jd of [false, true]) { const c = mk({ sec: 'commercial' }); draw(c, 14, 12); assert.ok(RF.isOver(c.roof().lay)); c.pasteBills(Array(12).fill(jd ? 90 : 700).join(' '), jd); await c.autoDesign(); const R = c.roof(); assert.ok(!RF.isOver(R.lay), 'jd ' + jd); assert.equal(R.lay.h1, 0.5); assert.ok(c.lastC.nModules > 0); assert.equal(c.roofLayout().n, c.lastC.nModules); } });

test('lowered by hand: it opens around what is higher and the height stays', () => {
  const c = mk({ sec: 'commercial' }); draw(c, 14, 12); const n0 = c.roofLayout().n, R = c.roof(); R.lay.h1 = 0.6; c.roofSet(R); c.syncRoof(); const o = c.overInfo(); assert.equal(c.roof().lay.h1, 0.6); assert.ok(o.around.length > 0); assert.ok(c.roofLayout().n < n0);
  c.f.tilt = '25'; c.designKWp(8); assert.equal(c.roof().lay.h1, 0.6, 'a new size keeps the hand-set height'); c.autoHeight(); assert.equal(c.roof().lay.h1, 0.5); });

test('the drawing synced between the bill and its design does not freeze a count over the objects', async () => {
  const c = mk({ sec: 'commercial' }); draw(c, 16, 13); c.pasteBills(Array(12).fill(90).join(' '), true); c.syncRoof(); await c.autoDesign(); const R = c.roof(); assert.ok(!RF.isOver(R.lay)); assert.equal(R.lay.fill, 'design'); assert.equal(R.lay.h1, 0.5); assert.equal(c.roofLayout().n, c.lastC.nModules);
  const d = mk({ sec: 'commercial' }); draw(d, 16, 13); assert.equal(d.overInfo().around.length, 0); const Q = d.roof(); Q.lay.h1 = 0.8; d.roofSet(Q); assert.match(d.canopySay(d.roof(), d.roofLayout()), /بإيدك/); });

test('edited or removed objects are respected; untouched ones follow a new outline', () => {
  const c = mk({ sec: 'commercial' }); draw(c, 14, 12); draw(c, 25, 20); assert.equal(SO.roofObjs(c.roof()).length, 15); assert.ok(RF.isOver(c.roof().lay)); assert.ok(c.overInfo().pct > 80);
  const R = c.roof(); R.bld = []; c.roofSet(R); draw(c, 26, 20); assert.equal(SO.roofObjs(c.roof()).length, 0, 'removed stays removed'); c.usualObjs(); assert.equal(SO.roofObjs(c.roof()).length, 15);
  const q = c.roof(); SO.roofObjs(q)[0].h = 2.5; c.roofSet(q); draw(c, 30, 20); assert.equal(SO.roofObjs(c.roof())[0].h, 2.5); });

test('Amman height limits hold, ground mounts and drawings traced from a photo get nothing', () => {
  const c = mk({ city: '1' }); draw(c, 14, 12); const Y = c.roofLayout(), H = c.hLim(c.roof()); assert.ok(Y.h1 <= H.f + 1e-6 && Y.rear <= H.r + 1e-6, Y.h1 + ' / ' + Y.rear);
  const g = mk({ mount: 'ground' }); draw(g, 30, 30); assert.equal(SO.roofObjs(g.roof()).length, 0); assert.ok(!RF.isOver(g.roof().lay)); assert.ok(!CN.managed(g, g.roof()));
  const a = mk(); draw(a, 14, 12, { noObj: true }); assert.equal(SO.roofObjs(a.roof()).length, 0); });

test('projects drawn before this keep their drawing', () => {
  const c = mk({ tilt: '25' }); const R = RF.blankRoof(); R.pts = [[0, 0], [14, 0], [14, 12], [0, 12]]; R.hb = 6; c.set('roof', JSON.stringify(R)); c.RC = null; c.designKWp(8); assert.equal(SO.roofObjs(c.roof()).length, 0); assert.ok(!c.roof().lay.auto); assert.equal(c.roof().lay.h1, R.lay.h1); });
