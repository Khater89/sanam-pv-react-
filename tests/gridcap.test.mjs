// Mall on zero export: the fill-max cap names what sets it (the inverters chosen vs the scheme's own limit), the roof capacity is reported, and fill max drops an old drag
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const { default: Controller } = await import('../lib/controller.js'); const A = await import('../lib/assistant.js');
const mall = () => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-p65.json', import.meta.url), 'utf8')), c = new Controller(); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields);
  const R = c.roof(); R.pts = [[0, 0], [58.66, 0], [58.66, 34.72], [0, 34.72]]; R.bld = []; R.trees = []; R.hb = 6; R.lay = Object.assign(R.lay || {}, { fill: 'max', off: [], shift: [1.2, 4.5] }); delete R.lay.nMan;
  Object.assign(c.f, { roof: JSON.stringify(R), mount: 'roof', uMode: '0', stype: 'grid', sector: 'commercial', mech: 'zero', mechMan: '1', nInv: '1', ns: '15', nstr: '3' }); for (let i = 0; i < 12; i++) c.f['b' + i] = '12731';
  c.lastC = c.sysCheck(); return c; };
test('zero export: cap set by the inverters chosen, with the scheme allowance and the real roof capacity', () => { const c = mall(), m = c.mod();
  const g = c.gridCap(m.Pmax); assert.ok(g && g.kw > 84 && g.kw < 85.5, 'zero export allows 100 % of 12,731 kWh ÷ 150 = 84.87 kW AC, got ' + (g && g.kw));
  assert.equal(g.by, c.lastC.kWac < g.kw ? 'inverter' : 'emrc'); const s = A.state(c);
  assert.equal(s.connection.scheme, 'zero'); assert.equal(s.connection.consumption_cap_pct, 100);
  const L = s.roof.layout; assert.ok(L.grid_cap && L.grid_cap.modules === L.modules, 'the layout stops at the grid cap'); assert.equal(L.grid_cap.limited_by, g.by);
  assert.ok(L.roof_capacity_modules > L.modules * 2, 'the 1,717 m² roof takes far more than the cap: ' + L.roof_capacity_modules); assert.equal(typeof L.single_table_limit, 'number'); });
