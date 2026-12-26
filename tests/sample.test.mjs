// Worked example of the execution report: module → … → grid, every step with its equation, for a plant and for a rooftop system
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const { default: Controller } = await import('../lib/controller.js'); const { sampleChain } = await import('../lib/engine/sample.js');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const load = () => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-p65.json', import.meta.url), 'utf8')), c = new Controller(); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields); return c; };
test('plant: the chain runs from the module to the grid point, each step placed in the drawing', () => { const c = load(); c.f.uTopo = 'string'; c.lastC = c.sysCheck(); c.elecUpd(c.lastC); const h = sampleChain(c, { esc });
  ['اللوح', 'السترينغ', 'الطاولة B1-T01', 'كابل السترينغ', 'الانفيرتر', 'كابل الـ AC', 'لوحة الـ LV', 'المحول', 'خط الـ MV', 'لوحة الـ 33 kV', 'نقطة الربط'].forEach(k => assert.ok(h.includes(k), k));
  assert.ok((h.match(/data-loc=/g) || []).length >= 8); assert.match(h, /Ib = 1.25 × Isc = 1.25 × 16.02/); assert.match(h, /S \/ \(k × 90%\)/); assert.match(h, /ريليه TR: CT/); assert.match(h, /ريليه INC: CT/); });
test('rooftop: module → string cable → inverter → AC and its breaker → main board', () => { const c = load(); const R = c.roof(); R.pts = [[0, 0], [40, 0], [40, 25], [0, 25]]; R.lay.loadPos = null; R.lay.roomPos = null; R.hb = 6;
  c.f.roof = JSON.stringify(R); c.f.mount = 'roof'; c.f.uMode = '0'; c.f.nInv = '1'; c.f.nstr = '9'; c.f.ns = '15'; c.lastC = c.sysCheck(); c.elecUpd(c.lastC); const h = sampleChain(c, { esc });
  ['كابل السترينغ S1', 'الانفيرتر (جهة الـ DC)', 'كابل الـ AC وحماياته', 'القاطع', 'اللوحة الرئيسية ونقطة الربط', 'تنسيق الحمايات'].forEach(k => assert.ok(h.includes(k), k)); assert.ok(!/محطة البلوك/.test(h)); });
test('verdicts use the design limits: min(inverter Vmax, system Vmax) and Isc at 70 °C per MPPT', () => { const c = load(); c.f.uTopo = 'string'; c.lastC = c.sysCheck(); c.elecUpd(c.lastC);
  const m = c.mod(), v = c.inv(), mod = c.mod, inv = c.inv; c.f.vSys = '600'; let h = sampleChain(c, { esc });
  assert.match(h, /أعلى جهد[^]*?V ≤ 600 V[^]*?⚠/);
  c.f.vSys = '1500'; c.inv = () => ({ ...v, IscMPPT: m.Isc * 2 * 1.0001, ImaxMPPT: m.Isc * 2 * 1.0001 }); c.mod = () => ({ ...m, alphaIsc: 0.05 });
  h = sampleChain(c, { esc }); assert.match(h, /Isc\(70°C\)/); const r = h.split('تيار الـ MPPT')[1].split('</tr>')[0]; assert.ok(r.includes('⚠'), r); c.mod = mod; c.inv = inv; });
