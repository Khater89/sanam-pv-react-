// The design follows the client's own size (load table / kWh bills / JD bills / typed kWp) on every system type; a roof or land too small for it
// is never enlarged (the note says how many modules need more area), never past the connection scheme's cap; the size optimizer values each grid scheme its own way; every edit autosaves.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const O2 = await import('../lib/engine/or2.js'); const RF = await import('../lib/engine/roof.js');
const { default: Controller } = await import('../lib/controller.js');
const DB = JSON.parse(fs.readFileSync(new URL('./fixture-db.json', import.meta.url), 'utf8'));
const P65 = JSON.parse(fs.readFileSync(new URL('./fixture-p65.json', import.meta.url), 'utf8')).fields;
const offline = async f => { const g = globalThis.fetch; globalThis.fetch = () => Promise.reject(new TypeError('Failed to fetch')); try { return await f(); } finally { globalThis.fetch = g; } };
const mk = (fields, pts) => { const c = new Controller(); c.emit = () => {}; c.toast = () => {}; c.simLater = () => {}; c.syncLater = () => {}; Object.assign(c.f, P65, fields);
  c.DB = Object.assign(c.DB, { modules: DB.modules, inverters: DB.inverters, prices: DB.prices }); c.setMod(); c.setInv();
  if (pts) { const R = RF.parseRoof('{}') || { lay: {} }; R.pts = pts; R.bld = []; R.trees = []; R.hb = 6; R.lay = Object.assign({}, RF.DEF_LAY, { fill: 'design', off: [] }); c.f.roof = JSON.stringify(R); } else c.f.roof = '';
  c.RC = null; c.lastC = c.sysCheck(); return c; };
const bills = (c, v) => { c.cmode = 'bills'; for (let i = 0; i < 12; i++) c.f['b' + i] = String(v); c.f.dBasis = 'cons'; };
const area = c => Math.abs(RF.area(c.roof().pts));

test('commercial roof too small for the bills: the panels stay, the roof is NOT enlarged, and the note says how many need more area', () => {
  const c = mk({ mount: 'roof', uMode: '0', stype: 'grid', sector: 'commercial', mech: 'zero', mechMan: '1', modP: 'd:1', invP: 'd:42', nInv: '2', ns: '12', nstr: '1', tilt: '20' }, [[0, 0], [8, 0], [8, 6], [0, 6]]);
  bills(c, 20000); c.lastC = c.sysCheck(); const n = c.lastC.nModules, a0 = area(c); assert.ok(n >= 20, 'design ' + n);
  const y0 = c.roofLayout().n; assert.ok(y0 < n, 'the 48 m² roof holds fewer than the design'); assert.ok(c.userSized());
  c.syncRoof(); assert.equal(c.lastC.nModules, n, 'the design was not cut'); const R = c.roof();
  assert.equal(area(c), a0, 'roof kept as drawn'); assert.ok(!R.lay.grow); assert.match(c.out.syncMsg, new RegExp('بيساع ' + y0 + ' لوح من ' + n)); console.log(c.out.syncMsg); });

test('typed kWp bigger than the roof: the roof stays as drawn; a home never passes the 3-phase cap of its scheme', () => {
  const c = mk({ mount: 'roof', uMode: '0', stype: 'grid', sector: 'commercial', mech: 'zero', mechMan: '1', modP: 'd:1', invP: 'd:42', nInv: '1', ns: '9', nstr: '2', tilt: '20' }, [[0, 0], [8, 0], [8, 6], [0, 6]]);
  bills(c, 30000); const r = c.designKWp(40); assert.ok(r.ok, r.msg); assert.doesNotMatch(r.msg, /وسّعنا/); assert.match(r.msg, /بدهم مساحة ثانية/); assert.equal(area(c), 48); assert.ok(c.roofLayout().n < c.lastC.nModules); console.log(r.msg);
  const h = mk({ mount: 'roof', uMode: '0', stype: 'grid', sector: 'dom_nosub', btype: 'villa', mech: 'netOn', mechMan: '', modP: 'd:1', invP: 'd:42', nInv: '1', ns: '9', nstr: '1', tilt: '20' }, [[0, 0], [6, 0], [6, 4], [0, 4]]);
  bills(h, 500); const r2 = h.designKWp(30); assert.ok(r2.ok, r2.msg); const kwp = h.kwpNow(); assert.ok(kwp <= 12 + 1e-6, 'home kept under 10 kW AC × 1.2 = 12 kWp, got ' + kwp);
  const gc = h.gridCap(h.mod().Pmax); assert.ok(h.roofLayout().n <= gc.n, 'never past the cap'); console.log(kwp, r2.msg); });

test('ground: drawn first it fills the land; once the client size drives, the land follows the design', () => {
  const c = mk({ mount: 'ground', uMode: '0', stype: 'grid', sector: 'ind_med', mech: 'netOn', mechMan: '1', modP: 'd:1', invP: 'd:42', nInv: '1', ns: '12', nstr: '2', tilt: '25' }, [[0, 0], [60, 0], [60, 40], [0, 40]]);
  c.f.dBasis = 'kwp'; c.f.kwpT = ''; const R = c.roof(); R.lay.fill = 'max'; c.f.roof = JSON.stringify(R); c.RC = null; assert.ok(!c.userSized(), 'drawing-derived size'); c.roofFollow(); assert.equal(c.roof().lay.fill, 'max');
  bills(c, 4000); assert.ok(c.userSized()); c.roofFollow(); assert.equal(c.roof().lay.fill, 'design', 'the land shows the bill design'); c.handCount(); assert.equal(c.roof().lay.fill, 'design'); });

test('size optimizer: each scheme valued its own way', () => {
  const H = 8760, pv1 = Array.from({ length: H }, (_, h) => { const x = h % 24; return x >= 6 && x <= 18 ? 0.8 * Math.sin(Math.PI * (x - 6) / 12) : 0; }), load = Array.from({ length: H }, () => 2), capex = P => 500 * P, o = { price: 0.12, bb: 0.04, sell: 0.05, wheel: 0.006, loss: 0.07, fee: 1, dcac: 1.2, capex, Pmax: 40, step: 1 };
  const z = O2.sizeOpt(pv1, load, Object.assign({ mode: 'zero' }, o)), n = O2.sizeOpt(pv1, load, Object.assign({ mode: 'netOn' }, o)), w = O2.sizeOpt(pv1, load, Object.assign({ mode: 'netOff' }, o)), s = O2.sizeOpt(pv1, load, Object.assign({ mode: 'sellAll' }, o));
  const at = (R, P) => R.rows.find(r => r.P === P); assert.ok(at(n, 20).val >= at(z, 20).val, 'net metering is never worth less than zero export'); assert.ok(at(w, 20).val < at(n, 20).val, 'wheeling pays charges and loss');
  assert.equal(at(s, 20).fee, 0); assert.ok(at(n, 20).fee > 0); assert.ok(n.best.P >= z.best.P, 'net metering takes a bigger size than zero export'); assert.ok(at(z, 40).curt > 0);
  const per = Array.from({ length: H }, (_, h) => { const x = h % 24; return x >= 5 && x < 17 ? 1 : x >= 17 && x < 23 ? 2 : 3; }), mon = Array.from({ length: H }, (_, h) => Math.min(11, Math.floor(h / 730))), night = Array.from({ length: H }, (_, h) => (h % 24) === 20 ? 48 : 0);
  const nt = O2.sizeOpt(pv1, night, Object.assign({ mode: 'netOn', per, mon }, o)), r = nt.rows.find(x => x.P === 20); assert.ok(r.used < 0.2 * nt.Eload && r.sur > r.used, 'noon PV against an 8 pm load: no offset, surplus at buy-back (as the bill)');
  const wo = O2.sizeOpt(pv1, load, Object.assign({ mode: 'netOff', per, mon }, o, { bb: 0, price: 0 })), rw = wo.rows.find(x => x.P === 20); assert.ok(Math.abs(rw.val + rw.prod * o.wheel) <= 1, 'wheeling charged on every PV kWh');
  const old = O2.zeroExport(pv1, load, o), nz = O2.sizeOpt(pv1, load, Object.assign({ mode: 'zero', fee: 0 }, o, { fee: 0 })); assert.equal(old.best.P, nz.best.P, 'zero export without a fee = the old result'); });

test('home on net metering: the size card stays under the scheme cap and applies without changing the scheme', async () => {
  const c = mk({ mount: 'roof', roof: '', uMode: '0', stype: 'grid', modP: 'd:1', invP: 'd:42', nInv: '1', ns: '9', nstr: '2', tilt: '25', sector: 'dom_res', mech: 'netOn' });
  c.cmode = 'loads'; c.loads = [{ n: 'a', W: 2500, q: 1, a: 8, b: 17, f: 1 }, { n: 'b', W: 1500, q: 1, a: 18, b: 23, f: 1 }, { n: 'c', W: 300, q: 1, a: 0, b: 24, f: 1 }];
  const R = await offline(() => c.or2Run('size')); assert.ok(!R.err, R.err); assert.equal(R.mech, 'netOn'); assert.ok(R.capE > 0 && R.best.P <= R.capE + 1e-6, 'best ' + R.best.P + ' cap ' + R.capE); console.log('netOn size', R.best, R.capE);
  c.or2SizeApply(); assert.equal(c.f.mech, 'netOn');
  c.f.stype = 'offgrid'; const e = await offline(() => c.or2Run('size')); assert.ok(e.err); });

test('autosave: an edit is saved once, an unchanged project is not saved again', async () => {
  const c = mk({ mount: 'roof', uMode: '0', stype: 'grid', sector: 'commercial' }); let n = 0; c.view = 'work'; c.sess = {}; c.curPid = 7; c.projSave = () => { n++; return Promise.resolve({ ok: true }); };
  await c.autoSave(); assert.equal(n, 1); await c.autoSave(); assert.equal(n, 1, 'nothing changed'); c.f.client = 'x'; await c.autoSave(); assert.equal(n, 2); assert.match(c.out.autoSave, /^ok:/);
  c.sess = null; c.f.client = 'y'; await c.autoSave(); assert.equal(n, 2); assert.equal(c.out.autoSave, 'nolog'); });

const tiltTo = async (c, t) => { c.input('tilt', String(t)); clearTimeout(c.adT); clearTimeout(c.syT); clearTimeout(c.simT); await offline(() => c.autoDesign()); c.syncRoof(); };
test('typed kWp: the tilt changes neither the module count nor the drawn area, even with a consumption edit still pending', async () => {
  for (const [sector, mech, kw, mount, pts] of [['dom_res', 'netOn', 8, 'roof', null], ['commercial', 'zero', 30, 'roof', [[0, 0], [12, 0], [12, 8], [0, 8]]], ['ind_med', 'netOn', 30, 'ground', [[0, 0], [20, 0], [20, 12], [0, 12]]]]) {
    const c = mk({ mount, uMode: '0', stype: 'grid', sector, mech, mechMan: '1', modP: 'd:1', invP: 'd:42', nInv: '1', ns: '9', nstr: '2', tilt: '5' }, pts);
    bills(c, 3000); c.eChg = true; // bills typed, then the kWp typed before the auto design ran (no roof drawn yet, or the weather still loading)
    const r = c.designKWp(kw); assert.ok(r.ok, r.msg); assert.equal(c.eChg, false, 'the typed size replaces the pending consumption edit');
    await offline(() => c.autoDesign()); const n = c.lastC.nModules, a = pts ? area(c) : 0, y0 = pts ? Math.min(n, c.roofLayout().n) : 0; // the roof is never enlarged: it shows what it holds
    for (const t of [15, 25, 35, 45]) { await tiltTo(c, t);
      assert.equal(+c.f.kwpT, kw, sector + ' tilt ' + t + ': the typed size was dropped'); assert.equal(c.lastC.nModules, n, sector + ' tilt ' + t + ': modules ' + n + ' → ' + c.lastC.nModules);
      if (pts) { assert.equal(area(c), a, sector + ' tilt ' + t + ': the drawn area changed'); assert.ok(c.roofLayout().n >= y0, sector + ' tilt ' + t + ': the drawing shows ' + c.roofLayout().n + ' (was ' + y0 + ') of ' + n); } }
    if (mount === 'ground') { const Y = c.roofLayout(); assert.ok(Y.tight && Y.tight.p < Y.tight.p0, 'rows closed up'); assert.match(c.tightNote(), /الميل ما بغيّر المساحة/); console.log(c.tightNote());
      const r2 = c.designKWp(kw); assert.ok(r2.ok); assert.ok(!c.roof().lay.pitchFit, 'a new typed size: shade-free rows again'); } } });

test('a project saved while the roof was auto-enlarged opens with its drawn outline back', () => {
  const c = mk({ mount: 'roof', uMode: '0', stype: 'grid', sector: 'commercial' }, null);
  const R = { pts: [[-2, -1.5], [10, -1.5], [10, 7.5], [-2, 7.5]], bld: [], trees: [], hb: 6, lay: Object.assign({}, RF.DEF_LAY, { fill: 'design', off: [], grow: { a0: 48, a1: 108, k: 1.5, n0: 20, n: 40 } }) };
  const d = c.collect(); d.fields.roof = JSON.stringify(R); c.applyData(d);
  const R2 = c.roof(); assert.deepEqual(R2.pts, [[0, 0], [8, 0], [8, 6], [0, 6]]); assert.ok(!R2.lay.grow); });

test('an outline auto-enlarged twice is restored to the first drawing, not the middle step', () => {
  const c = mk({ mount: 'roof', uMode: '0', stype: 'grid', sector: 'commercial' }, null);
  const R = { pts: [[-2, -1.5], [10, -1.5], [10, 7.5], [-2, 7.5]], bld: [], trees: [], hb: 6, lay: Object.assign({}, RF.DEF_LAY, { fill: 'design', off: [], grow: { a0: 48, a1: 108, k: 1.2, n0: 20, n: 40 } }) };
  const d = c.collect(); d.fields.roof = JSON.stringify(R); c.applyData(d);
  assert.deepEqual(c.roof().pts, [[0, 0], [8, 0], [8, 6], [0, 6]]); });
