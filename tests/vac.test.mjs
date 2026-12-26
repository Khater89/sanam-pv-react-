// The inverter's own AC voltage (datasheet) drives the plant's LV side: inverter current, LV cables, LV board and transformer LV current
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const { default: Controller } = await import('../lib/controller.js');
const load = () => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-p65.json', import.meta.url), 'utf8')), c = new Controller(); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields); return c; };
const plan = (c) => { c.lastC = c.sysCheck(); c.elecUpd(c.lastC); c.UTC = null; return c.utilPlan(); };
test('empty Vac keeps the size rule; a datasheet Vac replaces it and the LV current follows', () => {
  const c = load(); c.f.uTopo = 'string'; c.f.iVac = ''; const A = plan(c); assert.equal(A.U.vLV, 400, 'a 110 kW string inverter defaults to 400 V');
  const c2 = load(); c2.f.uTopo = 'string'; c2.f.iVac = '800'; const B = plan(c2); assert.equal(B.U.vLV, 800);
  const ac = T => T.net.cables.find(q => q.id === 'AC-INV1'); assert.ok(Math.abs(ac(A).Ib / ac(B).Ib - 2) < 0.02, 'half the current at twice the voltage');
  const c3 = load(); Object.assign(c3.f, { iP: '3125', iVmax: '1500', iN: '2', iVmin: '915', iVmpp: '1300', iI: '1998', iIsc: '5000', nInv: '13', ns: '27', nstr: '226', iVac: '690' }); const C = plan(c3);
  assert.equal(C.U.vLV, 690); assert.ok(!C.roomFlag); });
test('the DB row carries vac_v into the inverter fields', () => { const c = load(); c.DB = c.DB || {}; c.DB.inverters = [{ id: 9001, brand: 'X', model: 'Y', kind: 'grid', phase: '3ph', pac_kw: 300, vmax_dc: 1500, vmpp_min: 500, vmpp_max: 1500, n_mppt: 6, imax_mppt: 65, isc_mppt: 115, vac_v: 800 }];
  const v = c.getInvSpec('d:9001'); assert.equal(v.Vac, 800); });
test('a saved AC voltage survives reopening the project', () => { const c = load(); const r = { id: 9001, brand: 'X', model: 'Y', kind: 'grid', phase: '3ph', pac_kw: 300, vmax_dc: 1500, vmpp_min: 500, vmpp_max: 1500, n_mppt: 6, imax_mppt: 65, isc_mppt: 115, vac_v: 800 }; c.DB = c.DB || {}; c.DB.inverters = [r];
  const d = JSON.parse(fs.readFileSync(new URL('./fixture-p65.json', import.meta.url), 'utf8')); d.fields = Object.assign({}, d.fields, { invP: 'd:9001', iVac: '690' }); c.applyData(d); assert.equal(String(c.f.iVac), '690'); });
