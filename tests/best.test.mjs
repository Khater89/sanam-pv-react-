// 🤖 The tool picks the most suitable system when the roof is drawn: size × connection scheme by net gain, built on the drawing, never over the client's
// own decisions; a bigger system that suits another scheme asks first; and there is a way back.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const RF = await import('../lib/engine/roof.js'), BE = await import('../lib/engine/best.js'), BS = await import('../lib/best.js');
const { default: Controller } = await import('../lib/controller.js');
const DB = JSON.parse(fs.readFileSync(new URL('./fixture-db.json', import.meta.url), 'utf8'));
globalThis.fetch = () => Promise.reject(new TypeError('Failed to fetch')); // built-in weather
const mk = (o) => { const c = new Controller(); Object.assign(c, { emit() {}, toast() {}, simLater() {}, syncLater() {}, askLater() {}, noAuto: true }); c.calls = 0; c.autoLater = () => { c.calls++; }; c.init(); Object.assign(c.DB, DB);
  c.f.stype = o.st || 'grid'; c.f.sector = o.sec; c.setTariff(); c.f.mount = o.mount || 'roof'; for (let i = 0; i < 12; i++) c.f['b' + i] = String(o.b); c.f.dBasis = 'cons'; c.eChg = true; return c; };
const draw = (c, w, h) => { const R = c.roof() && c.roof().pts.length ? c.roof() : Object.assign(RF.parseRoof('{}') || {}, { bld: [], trees: [], hb: 6, lay: Object.assign({}, RF.DEF_LAY, { fill: 'design', off: [] }) }); R.pts = [[0, 0], [w, 0], [w, h], [0, h]]; c.roofSet(R); };

test('commercial 15,000 kWh: drawing the roof builds ~45 kW zero export, not the 100 kW the EMRC allows', async () => {
  const c = mk({ sec: 'commercial', b: 15000 }); draw(c, 40, 25); assert.ok(c.calls > 0, 'drawing starts the design'); assert.equal(c.f.tilt, ''); await c.autoDesign();
  assert.ok(+c.f.tilt >= 20 && +c.f.tilt <= 35, 'the tilt is filled'); assert.equal(c.f.mech, 'zero'); assert.ok(c.lastC.kWac >= 30 && c.lastC.kWac <= 60, 'AC ' + c.lastC.kWac); assert.equal(c.sysOk, 'ok'); assert.equal(c.roofLayout().n, c.lastC.nModules, 'every module is on the roof');
  const B = c.bestRes, big = B.rows.find(r => r.mech === 'zero' && r.kac === 100); assert.ok(big && big.save < B.pick.save, 'the full size saves less'); assert.match(c.bestHTML(), /ليش مش أكبر/);
  // the pick's bill is the simulation's own bill rules: fee = 13 JD × kW AC
  assert.ok(Math.abs(B.pick.fee12 - 13 * B.pick.kac) < 1e-6);
  const n = c.lastC.nModules; for (const t of ['10', '20', '40']) { c.input('tilt', t); await c.autoDesign(); assert.equal(c.lastC.nModules, n, 'the tilt never changes the module count'); } });

test('small roof: the pick fits what is drawn; a home keeps net metering', async () => {
  const c = mk({ sec: 'commercial', b: 15000 }); draw(c, 12, 9); await c.autoDesign(); assert.ok(c.lastC.nModules <= c.bestRes.nRoof); assert.equal(c.roofLayout().n, c.lastC.nModules); assert.match(c.bestHTML(), /ما بيساع أكثر/);
  const h = mk({ sec: 'dom_nosub', b: 900 }); draw(h, 14, 12); await h.autoDesign(); assert.equal(h.f.mech, 'netOn'); assert.ok(h.lastC.kWac <= 6 + 1e-6); });

test('the client decides: typed kWp, hand-set strings and a hand-picked scheme are respected', async () => {
  const c = mk({ sec: 'commercial', b: 15000 }); draw(c, 40, 25); await c.autoDesign(); c.designKWp(80); const n = c.lastC.nModules; assert.ok(!c.bestOn()); draw(c, 41, 25); await c.autoDesign(); assert.equal(c.lastC.nModules, n);
  const d = mk({ sec: 'commercial', b: 15000 }); d.input('mech', 'sellAll'); draw(d, 40, 25); await d.autoDesign(); assert.equal(d.f.mech, 'sellAll'); assert.ok(d.bestRes.rows.every(r => r.mech === 'sellAll'));
  const e = mk({ sec: 'commercial', b: 15000 }); draw(e, 40, 25); await e.autoDesign(); e.input('nInv', '2'); assert.ok(!e.bestOn()); });

test('bigger by hand → asks about the other scheme, switches only on yes, and goes back', async () => {
  const c = mk({ sec: 'commercial', b: 15000 }); draw(c, 40, 25); await c.autoDesign(); const k0 = c.lastC.kWp, b0 = c.f.b0;
  c.designKWp(110); await BS.sizeAsk(c); assert.ok(c.mechAsk); assert.equal(c.mechAsk.to, 'sellAll'); assert.equal(c.f.mech, 'zero', 'nothing changes before the answer');
  c.mechTake(); assert.equal(c.f.mech, 'sellAll'); assert.equal(c.mechAsk, null); const k1 = c.lastC.kWp;
  c.bestBack(); assert.equal(c.f.mech, 'zero'); assert.equal(c.lastC.kWp, k1); await BS.sizeAsk(c); assert.equal(c.mechAsk, null, 'not asked again after coming back');
  c.bestBack(); assert.equal(c.lastC.kWp, k0, 'back to the tool\'s own pick'); assert.equal(c.f.b0, b0, 'with the real bills'); assert.ok(c.bestOn()); assert.equal(c.bestHTML(), ''); await c.bestShow(); assert.match(c.bestHTML(), /ليش مش أكبر/); assert.equal(c.lastC.kWp, k0);
  c.designKWp(200); await BS.sizeAsk(c); assert.equal(c.mechAsk, null); assert.match(c.bigNote, /أكبر من المسموح/);
  assert.ok(!/client|"q[A-Z]/.test(c.f.bestPrev), 'no client name or quotation inside the saved copies');
  await c.bestGo(); assert.equal(c.lastC.kWp, k0, 'the button returns to the pick'); });

test('a redrawn roof that suits another scheme better asks instead of switching', async () => {
  const c = mk({ sec: 'ind_med', b: 60000 }); draw(c, 30, 25); await c.autoDesign(); assert.equal(c.f.mech, 'netOn'); draw(c, 60, 40); await c.autoDesign(); assert.equal(c.f.mech, 'netOn'); assert.ok(c.mechAsk); assert.equal(c.mechAsk.how, 'draw'); assert.equal(c.mechAsk.to, 'sellAll');
  await c.mechTake(); assert.equal(c.f.mech, 'sellAll'); assert.ok(c.lastC.kWac > 300); c.setTariff(); assert.equal(c.f.mech, 'sellAll', 'the choice survives a tariff refresh'); });

test('a project saved before this feature keeps its design when the roof is touched', async () => {
  const c = mk({ sec: 'commercial', b: 15000 }); draw(c, 40, 25); await c.autoDesign(); const d = JSON.parse(JSON.stringify(c.collect())); ['sizeMan', 'bestD', 'askNo', 'bestPrev'].forEach(k => delete d.fields[k]);
  c.applyData(d); c.calls = 0; assert.ok(!c.bestOn()); draw(c, 38, 25); assert.equal(c.calls, 0);
  const e = JSON.parse(JSON.stringify(mk({ sec: 'commercial', b: 15000 }).collect())); c.applyData(e); assert.ok(c.bestOn(), 'a new project is the tool\'s to choose'); });

test('big consumption on a small roof: the inverter is sized to the roof, not to the EMRC limit', async () => {
  const c = mk({ sec: 'commercial', b: 150000 }); draw(c, 12, 9); await c.autoDesign(); const roofKW = c.bestRes.nRoof * c.bestRes.P / 1000;
  assert.ok(c.bestRes.rows.filter(r => r.mech === 'zero').length > 2, 'several real sizes compared'); assert.ok(c.bestRes.pick.kac <= roofKW + 1e-6, c.bestRes.pick.kac + ' kW AC for ' + roofKW + ' kWp'); assert.ok(c.lastC.kWac <= roofKW + 1e-6, 'built ' + c.lastC.kWac); });

test('a new site or new money settings are compared again, and the card says its figures are old', async () => {
  const c = mk({ sec: 'commercial', b: 15000 }); draw(c, 40, 25); await c.autoDesign(); const r0 = c.bestRes; await c.autoDesign(); assert.equal(c.bestRes, r0, 'same inputs: not compared again'); assert.ok(!/قديمة/.test(c.bestHTML()));
  c.set('lat', '29.53'); c.set('lon', '35.01'); assert.match(c.bestHTML(), /قديمة/); await c.autoDesign(); assert.notEqual(c.bestRes, r0); assert.ok(!/قديمة/.test(c.bestHTML()));
  const r1 = c.bestRes; c.set('orWacc', '12'); assert.match(c.bestHTML(), /قديمة/); await c.autoDesign(); assert.notEqual(c.bestRes, r1); });

test('choose(): no payback at all → the biggest saving, flagged; near ties keep the usual scheme', () => {
  const r = (mech, npv, save) => ({ mech, npv, save }); assert.deepEqual([BE.choose([r('zero', -5, 3), r('zero', -9, 7)], 'zero').pays, BE.choose([r('zero', -5, 3), r('zero', -9, 7)], 'zero').pick.save], [false, 7]);
  assert.equal(BE.choose([r('netOn', 100, 50), r('sellAll', 102, 80)], 'netOn').pick.mech, 'netOn'); assert.equal(BE.choose([r('netOn', 100, 50), r('sellAll', 130, 80)], 'netOn').pick.mech, 'sellAll'); });
