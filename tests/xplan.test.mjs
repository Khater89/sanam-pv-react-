// The interactive execution plan: parts in build order from block 1, steps with what to bring / where / sizes / why and a planned time, for a plant and a rooftop
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const { default: Controller } = await import('../lib/controller.js'); const { buildPlan } = await import('../lib/engine/xplan.js');
const load = () => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-p65.json', import.meta.url), 'utf8')), c = new Controller(); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields); c.lastC = c.sysCheck(); c.elecUpd(c.lastC); return c; };
test('plant: set-up, then block 1, 2 … in order, then MV and commissioning; every step complete', () => { const c = load(), X = buildPlan(c), T = c.utilPlan();
  const ids = X.parts.map(p => p.id), nb = new Set(T.net.tabs.map(t => t.b)).size; assert.equal(ids[0], 'p0'); assert.equal(ids[1], 'b1'); assert.equal(ids.filter(x => /^b\d+$/.test(x)).length, nb); assert.deepEqual(ids.slice(-2), ['mv', 'end']);
  X.parts.forEach(p => p.steps.forEach(s => { assert.ok(s.t && s.where && s.bring.length && s.why.length, s.id); assert.ok(s.h > 0, s.id); }));
  assert.match(X.parts[1].steps[0].where, /B1-T01/); assert.ok(X.parts[1].steps.some(s => s.loc), 'block steps point to the drawing');
  const strs = X.parts.filter(p => /^b\d+$/.test(p.id)).reduce((a, p) => a + +(/(\d+) string/.exec(p.sub) || [0, 0])[1], 0); assert.equal(strs, T.net.cables.filter(q => q.k === 'str').length, 'every string belongs to one block part');
  c.f.xTeams = '1'; const X1 = buildPlan(c); assert.ok(X1.totH > X.totH, 'more crews → shorter plan'); });
test('rooftop: one block part with strings, inverter and AC', () => { const c = load(), R = c.roof(); R.pts = [[0, 0], [40, 0], [40, 25], [0, 25]]; R.lay.loadPos = null; R.lay.roomPos = null; R.hb = 6; c.f.roof = JSON.stringify(R); c.f.mount = 'roof'; c.f.uMode = '0'; c.f.nInv = '1'; c.f.nstr = '9'; c.f.ns = '15'; c.lastC = c.sysCheck(); c.elecUpd(c.lastC);
  const X = buildPlan(c); assert.deepEqual(X.parts.map(p => p.id), ['p0', 'b0', 'end']); assert.ok(X.parts[1].steps.some(s => /Strings \(9 string/.test(s.t))); });
test('2D plan: every string named with a red + start and a black − end', async () => { const RF = await import('../lib/engine/roof.js'); const c = load(), R = c.roof(); R.pts = [[0, 0], [40, 0], [40, 25], [0, 25]]; R.hb = 6; c.f.roof = JSON.stringify(R); c.f.mount = 'roof'; c.f.uMode = '0'; c.f.nInv = '1'; c.f.nstr = '9'; c.f.ns = '15'; c.lastC = c.sysCheck();
  const Y = c.roofLayout(c.roof()), h = RF.planSVG(c.roof(), Y, { strings: c.strOpt() }); assert.equal((h.match(/fill="#dc2626" stroke="#fff"/g) || []).length, 9); assert.equal((h.match(/fill="#111827" stroke="#fff"/g) || []).length, 9);
  for (let k = 1; k <= 9; k++) assert.ok(h.includes('>S' + k + ' · '), 'S' + k); });
