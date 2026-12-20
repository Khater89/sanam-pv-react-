// does the project need its own step-up transformer? every project from its own numbers (lib/engine/trafo.js)
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const { trafoNeed, mvLevel } = await import('../lib/engine/trafo.js'); const { default: Controller } = await import('../lib/controller.js');
test('client with its own transformer: no new one while the PV fits it', () => {
  const a = trafoNeed({ kWac: 1200, own: 2000 }); assert.equal(a.need, false); assert.equal(a.rule, 'own');
  const b = trafoNeed({ kWac: 2000, own: 1000 }); assert.equal(b.need, true); assert.equal(b.rule, 'own-up'); });
test('client on 400 V: small and close stays on 400 V, above the limit gets a step-up transformer', () => {
  assert.equal(trafoNeed({ kWac: 5, L: 10 }).need, false); assert.equal(trafoNeed({ kWac: 100, L: 30 }).need, false);
  const c = trafoNeed({ kWac: 400, L: 30 }); assert.equal(c.need, true); assert.equal(c.rule, 'lv-over'); assert.equal(c.kV, 11); assert.ok(c.trKVA >= 400 / 0.95 / 0.9);
  assert.equal(trafoNeed({ kWac: 400, L: 30, lvMax: 500 }).need, false); });
test('in the 400 V range a far grid point makes MV cheaper', () => { const d = trafoNeed({ kWac: 240, L: 900 }); assert.equal(d.need, true); assert.equal(d.rule, 'cost'); assert.ok(d.cost.mvTot < d.cost.lvTot); });
test('MV level by size (EMRC MV-DCC-IRR table 2-1)', () => {
  assert.equal(mvLevel(2.5).kV, 11); assert.equal(mvLevel(5).kV, 33); assert.equal(mvLevel(12).type, 'B'); assert.equal(mvLevel(16).kV, 132); assert.equal(mvLevel(1.5, '6.6').kV, 6.6); assert.equal(mvLevel(1.5, '33').kV, 33); });
test('big export plant: several block transformers and 132 kV above 15 MW', () => { const e = trafoNeed({ kWac: 41700, export: true, vLV: 800 }); assert.equal(e.need, true); assert.equal(e.kV, 132); assert.ok(e.nTr > 1); assert.ok(e.trKVA <= 6300); assert.ok(e.extra.some(x => /1 MW/.test(x))); });
test("Ma'an stays a plant with its transformers; the plant voltage rule applies", () => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-p65-live.json', import.meta.url), 'utf8')), c = new Controller(); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields); c.lastC = c.sysCheck(); c.elecUpd(c.lastC);
  const T = c.trafo(); assert.equal(T.need, true); assert.ok(c.utilOn()); assert.equal(c.utilPlan().grid, 'hv132'); });
test('a big ground project fed by the client\'s own transformer is not laid out as a plant with MV stations', () => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-p65-live.json', import.meta.url), 'utf8')), c = new Controller(); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields, { cTrKVA: '63000' }); c.lastC = c.sysCheck();
  assert.equal(c.trafo().need, false); assert.equal(c.utilOn(), false); });
test("Ma'an block transformers stay within 90 % after derating", () => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-p65-live.json', import.meta.url), 'utf8')), c = new Controller(); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields); c.lastC = c.sysCheck(); c.elecUpd(c.lastC);
  const T = c.utilPlan(); assert.ok(T.trLoad <= 90.5, 'load ' + T.trLoad); assert.match(c.trafoAll(), /محولات البلوكات: \d+ × \d+ kVA/); });
test('land too small for the size asked: biggest module + fullest table arrangement', async () => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-p72.json', import.meta.url), 'utf8')), DB = JSON.parse(fs.readFileSync(new URL('./fixture-db.json', import.meta.url), 'utf8')), c = new Controller();
  c.DB = Object.assign(c.DB || {}, DB); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields); c.lastC = c.sysCheck(); c.elecUpd(c.lastC); const g0 = c.plantGap(); assert.ok(g0);
  c.landMaxLater(); await new Promise(r => setTimeout(r, 30)); c.lastC = c.sysCheck(); const maxW = Math.max(...DB.modules.map(r => r.pmax_w));
  assert.equal(c.mod().Pmax, maxW); assert.ok(Math.abs(c.lastC.kWp - 20000) / 20000 < 0.05); assert.ok(c.plantGap().kwDrawn > g0.kwDrawn); });
test('review fixes: an undersized client transformer above 6300 kVA splits, transformer and RMU are priced, inputs redo the design', () => {
  const u = trafoNeed({ kWac: 10000, own: 1000 }); assert.equal(u.rule, 'own-up'); assert.ok(u.nTr * u.trKVA * 0.9 >= u.kVA, u.nTr + ' × ' + u.trKVA);
  const d = JSON.parse(fs.readFileSync(new URL('./fixture-p65-live.json', import.meta.url), 'utf8')), c = new Controller(); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields, { uMode: '0' }); c.lastC = c.sysCheck(); c.elecUpd(c.lastC);
  const tr = c.lastE.prot.find(x => /محول رفع/.test(x.k)); assert.ok(tr && tr.unit > 1000 && tr.cost >= tr.unit);
  c.input('cTrKVA', '63000'); assert.ok(!c.lastE.prot.some(x => /محول رفع/.test(x.k))); });
