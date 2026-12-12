// Design optimizer (operations research): hand checks + project 65 (Ma'an plant) + a home on the grid + off-grid
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const OR = await import('../lib/engine/orsolve.js');
const { default: Controller } = await import('../lib/controller.js');
const DB = JSON.parse(fs.readFileSync(new URL('./fixture-db.json', import.meta.url), 'utf8'));
const mk = fields => { const c = new Controller(); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, fields); c.DB = Object.assign(c.DB, { modules: DB.modules, inverters: DB.inverters, prices: DB.prices });
  c.setMod && 0; c.curInv = c.getInvSpec(c.f.invP) || {}; c.lastC = c.sysCheck(); return c; };
const p65 = () => mk(JSON.parse(fs.readFileSync(new URL('./fixture-p65.json', import.meta.url), 'utf8')).fields);
const offline = async f => { const g = globalThis.fetch; globalThis.fetch = () => Promise.reject(new TypeError('Failed to fetch')); try { return await f(); } finally { globalThis.fetch = g; } };

test('row shading by hand: sun straight in front at 30°, tilt 25°, GCR 0.5 → shaded share 1 − sin30/(0.5 × sin55) = 0 … and GCR 0.7', () => {
  const a = OR.rowShade({ tilt: 25, gcr: 0.5, az: 0, nUp: 2 }).beam(0, 30); assert.deepEqual(a, [0, 0]); // 1 − 0.5/(0.5·0.819) = −0.22 → 0
  const b = OR.rowShade({ tilt: 25, gcr: 0.7, az: 0, nUp: 2 }).beam(0, 15), fs = 1 - Math.sin(15 * Math.PI / 180) / (0.7 * Math.sin(40 * Math.PI / 180));
  assert.ok(Math.abs(b[0] - fs) < 1e-9); assert.equal(b[1], 0.5); // 42 % of the slant shaded → the lower module row of 2 is lost: ceil(0.42 × 2) / 2 = 0.5
  assert.equal(OR.rowShade({ tilt: 0, gcr: 0.9, az: 0 }).fd, 0); assert.ok(OR.rowShade({ tilt: 30, gcr: 0.6, az: 0 }).fd > 0.02); });
test('shade-free spacing at noon on 21 Dec, lat 30°: GCR = 1 / (cos β + sin β / tan(90 − 30 − 23.44))', () => {
  const g = OR.gcrNoShade(25, 0, 30, 12, 12), el = 90 - 30 + 23.44 * Math.sin(2 * Math.PI * (284 + 355) / 365) * -1 * -1; // decl(355) ≈ −23.4
  const dec = 23.44 * Math.sin(2 * Math.PI * (284 + 355) / 365), e = (90 - 30 + dec) * Math.PI / 180, b = 25 * Math.PI / 180;
  assert.ok(Math.abs(g.gcr - 1 / (Math.cos(b) + Math.sin(b) / Math.tan(e))) < 1e-3, g.gcr + ' el ' + el); });
test('LCOE pieces by hand: annuity 8 %/25 y = 10.675, degradation factor < annuity', () => { assert.equal(Math.round(OR.annuity(0.08, 25) * 1000) / 1000, 10.675); assert.ok(OR.degFactor(0.08, 25, 0.005) < 10.675); });

test('project 65 (Ma\'an plant): top 3 options found, every constraint holds, AC within ±3 %, beats or equals the current design', async () => {
  const c = p65(); const R = await offline(() => c.orRun()); assert.ok(!R.err, R.err); assert.ok(R.top.length >= 1, 'no option'); console.log('p65', R.ms + ' ms', R.tried, R.feas, R.top.map(x => [x.mod.name, x.inv.name, x.n, x.ns, x.k, x.tilt, x.gcr, x.r, x.lcoe, x.cost.capex]), R.base && [R.base.lcoe, R.base.ok, R.base.con.filter(q => !q.ok).map(q => q.k)]);
  R.top.forEach(x => { assert.ok(x.ok); assert.ok(x.chk.ok); assert.ok(Math.abs(x.kWac - c.lastC.kWac) <= 0.031 * c.lastC.kWac); x.con.forEach(q => assert.ok(q.ok, q.k)); });
  if (R.base) assert.ok(R.top[0].lcoe <= R.base.lcoe + 1e-9); });

const home = () => { const c = p65(); Object.assign(c.f, { mount: 'roof', roof: '', uMode: '0', stype: 'grid', modP: 'd:1', invP: 'd:42', nInv: '1', ns: '9', nstr: '2', tilt: '25' }); c.setMod(); c.setInv(); c.lastC = c.sysCheck(); return c; };
test('home on the grid (no land drawn): options keep the AC limit and the energy window (−3 % … +10 %)', async () => {
  const c = home(); assert.ok(c.lastC, 'design'); const R = await offline(() => c.orRun()); assert.ok(!R.err, R.err); assert.ok(R.top.length >= 1);
  console.log('home', R.ms + ' ms', R.base && [R.base.kWp, R.base.E, R.base.lcoe], R.top.map(x => [x.mod.name, x.inv.name, x.n, x.ns, x.k, x.tilt, x.kWp, x.E, x.lcoe]));
  R.top.forEach(x => { assert.ok(x.kWac <= c.lastC.kWac + 1e-6); assert.ok(x.E >= 0.97 * R.cons.eRef - 1 && x.E <= 1.10 * R.cons.eRef + 1); assert.ok(x.r <= 1.2 + 0.005); assert.equal(x.gcr, null); }); });
test('off-grid with batteries: inverter ≥ 1.05 × the peak load, battery cost in every option', async () => {
  const c = home(); Object.assign(c.f, { stype: 'offgrid', invP: 'd:38', iPh: '3ph', ns: '9', nstr: '2', batP: 'p:us5000', bN: '6' }); c.cmode = 'loads';
  c.loads = [{ n: 'a', W: 3000, q: 1, a: 8, b: 18, f: 1 }, { n: 'b', W: 800, q: 1, a: 18, b: 24, f: 1 }]; c.setInv(); c.setBat(); c.lastC = c.sysCheck(); assert.ok(c.lastC);
  const R = await offline(() => c.orRun()); assert.ok(!R.err, R.err); assert.ok(R.top.length >= 1); assert.ok(R.econ.fixed > 0);
  console.log('off', R.top.map(x => [x.mod.name, x.inv.name, x.n, x.kWac, x.kWp, x.lcoe, x.cost.fixed]));
  R.top.forEach(x => { assert.ok(x.kWac >= 3 * 1.05 - 1e-6); assert.equal(x.inv.s.kind, 'offgrid'); assert.ok(x.cost.fixed > 0); }); });
test('budget constraint cuts every option above it', async () => { const c = home(); c.f.orBud = '3000'; const R = await offline(() => c.orRun()); assert.ok(!R.err, R.err); R.top.forEach(x => assert.ok(x.cost.capex <= 3000)); });
test('apply writes the option into the design (module, inverter, Ns, strings, tilt) and the string check passes', async () => { const c = home(); const R = await offline(() => c.orRun()); const x = R.top[0];
  c.simLater = () => {}; c.syncLater = () => {}; c.orApply(0); assert.equal(c.f.modP, x.mod.key); assert.equal(c.f.invP, x.inv.key); assert.equal(+c.f.ns, x.ns); assert.equal(+c.f.nstr, x.k); assert.equal(+c.f.tilt, x.tilt); assert.equal(c.sysOk, 'ok'); });
test('review fixes: off-grid keeps only inverters that take the bank voltage; apply writes the plant block size; EMRC allowance is the AC ceiling', async () => {
  const c = home(); Object.assign(c.f, { stype: 'offgrid', invP: 'd:38', iPh: '3ph', batP: 'p:us5000', bN: '6' }); c.cmode = 'loads'; c.loads = [{ n: 'a', W: 3000, q: 1, a: 8, b: 18, f: 1 }]; c.setInv(); c.setBat(); c.lastC = c.sysCheck();
  const R = await offline(() => c.orRun()); const bV = c.num('bV'); R.top.forEach(x => { const s = x.inv.s; assert.ok(!s.bVmin || (bV >= s.bVmin && bV <= s.bVmax), x.inv.name); });
  const p = p65(); const Q = await offline(() => p.orRun()); p.simLater = () => {}; p.syncLater = () => {}; p.orApply(0); assert.equal(+p.f.uBlk, Q.top[0].blk.blk);
  const h = home(); h.emrcSize = () => ({ kwAllowed: 5 }); h.kwAllowed = () => 5; const H = h.orCtx(); assert.ok(H.K.acMax < 5.01); });
test('apply on Ma\'an: the real layout holds the option, so the design stays as applied (no redesign by the roof sync)', async () => {
  const c = p65(); const R = await offline(() => c.orRun()); const x = R.top[0]; assert.ok(x.fit >= x.N, 'fit ' + x.fit + ' < ' + x.N);
  c.simLater = () => {}; c.syncLater = () => {}; c.orApply(0); c.lastC = c.sysCheck(); c.syncRoof(); assert.equal(+c.f.nInv, x.n); assert.equal(+c.f.ns, x.ns); assert.equal(+c.f.nstr, x.k); });
