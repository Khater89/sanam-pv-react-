// Cable cross-sections at true size: every cable of the project has its geometry, its derating chain and a reason; the wiring links carry real sizes
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const X = await import('../lib/engine/xsect.js'); const W = await import('../lib/engine/wiring.js');
const { default: Controller } = await import('../lib/controller.js');
const DB = JSON.parse(fs.readFileSync(new URL('./fixture-db.json', import.meta.url), 'utf8'));
const mk = fields => { const c = new Controller(); c.emit = () => {}; c.toast = () => {}; c.simLater = () => {}; c.syncLater = () => {}; Object.assign(c.f, fields); c.DB = Object.assign(c.DB, { modules: DB.modules, inverters: DB.inverters, prices: DB.prices });
  c.curInv = c.getInvSpec(c.f.invP) || {}; c.lastC = c.sysCheck(); return c; };
const p65 = () => mk(JSON.parse(fs.readFileSync(new URL('./fixture-p65.json', import.meta.url), 'utf8')).fields);
const home = () => { const c = p65(); Object.assign(c.f, { mount: 'roof', roof: '', uMode: '0', stype: 'grid', modP: 'd:1', invP: 'd:42', nInv: '1', ns: '9', nstr: '2', tilt: '25', sector: 'dom_res', mech: 'netOn' }); c.setMod(); c.setInv(); c.lastC = c.sysCheck(); c.elecUpd(c.lastC); return c; };

test('geometry: real dimensions grow with the section and follow the standards', () => {
  const a = X.geom('pv', 4), b = X.geom('pv', 6); assert.ok(a.OD > 5 && a.OD < 6.5, 'H1Z2Z2-K 4 mm² ≈ 5.5–6 mm'); assert.ok(b.OD > a.OD);
  const lv = X.geom('lv', 16, { cores: ['L1', 'L2', 'L3', 'N', 'PE'] }); assert.ok(lv.OD > 18 && lv.OD < 26, '5×16 ≈ 21 mm: ' + lv.OD);
  const mv = X.geom('mv', 240, { mat: 'Al' }); assert.ok(mv.OD > 38 && mv.OD < 48, '18/30 kV 1×240 ≈ 40–45 mm: ' + mv.OD);
  assert.deepEqual([X.peSize(10), X.peSize(25), X.peSize(150)], [10, 16, 75]);
  assert.match(X.xsSVG(a, 'real'), /width="[\d.]+mm"/, 'true size in mm'); });
test('home: string, AC and earthing cables with from/to and the derating chain', () => { const it = X.xsItems(home());
  ['DC', 'AC', 'PE6', 'PE16'].forEach(id => assert.ok(it.find(x => x.id === id), id));
  it.filter(x => x.Ib != null).forEach(x => { assert.ok(x.from && x.to && x.why); assert.ok(x.der && x.der.parts.length); assert.ok(x.IzTab * x.der.k * (x.np || 1) >= x.Ib - 0.01, x.id + ' Iz ≥ Ib'); });
  assert.match(X.xsHTML(it, {}), /IEC 60364-5-52/); });
test('plant (Ma\'an): the next smaller size fails on current or voltage drop, or a minimum rules', () => { const it = X.xsItems(p65());
  assert.ok(it.some(x => x.kind === 'mv')); it.filter(x => x.smaller).forEach(x => assert.ok(x.smaller.failI || x.smaller.failV || x.minWhy || x.man, x.id + ': ' + x.gov)); });
test('detailed wiring links carry the real cable sizes', () => { for (const c of [home(), p65()]) { const S = W.wiringSpec(c); const L = S.links.filter(l => l.xs); assert.ok(L.length >= 2); L.forEach(l => assert.ok(l.xs.OD > 0 && l.xs.A > 0)); } });
test('a plant link shows its own cable, not the plant-wide maximum', () => { const S = W.wiringSpec(p65()); S.links.filter(l => l.xs && l.cab).forEach(l => { assert.equal(l.xs.A, l.cab.A, l.a + '>' + l.b); assert.equal(l.xs.np, l.cab.np); assert.ok(l.lab.startsWith(l.xs.A + ' mm²')); }); });
