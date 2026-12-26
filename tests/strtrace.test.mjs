// Ma'an as designed on 2026-12-14 (Ns 20, 29 strings × 139 SUN2000-330KTL): every string framed on its own table, MV cables at right angles, the trace follows the string's own station
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const { default: Controller } = await import('../lib/controller.js'); const { pathOf } = await import('../lib/engine/utility.js');
const load = () => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-p65-live.json', import.meta.url), 'utf8')), c = new Controller(); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields); c.lastC = c.sysCheck(); c.elecUpd(c.lastC); return c; };
test('strings: Ns modules each, framed on one table; tables framed', () => { const T = load().utilPlan(), N = T.net, ss = N.cables.filter(q => q.k === 'str');
  assert.equal(ss.length, 139 * 29); assert.ok(ss.every(q => q.ns === 20 && q.rc && q.rc.length >= 1 && q.rc.length <= 2));
  assert.ok(N.tabs.every(t => t.rc && t.rc.length === 4)); assert.equal(N.modI.P, 615); });
test('MV and LV routes: straight pieces at right angles only', () => { const N = load().utilPlan().net;
  N.cables.filter(q => q.k === 'mv' || q.k === 'lv').forEach(q => { for (let j = 1; j < q.pts.length; j++) { const dx = q.pts[j][0] - q.pts[j - 1][0], dy = q.pts[j][1] - q.pts[j - 1][1]; assert.ok(Math.abs(dx) < 0.02 || Math.abs(dy) < 0.02, q.id + ' piece ' + j + ' is diagonal'); } });
  N.cables.filter(q => q.k === 'mv').forEach(q => assert.equal(q.bi.length, q.bs.length)); });
test('trace: string → inverter → AC → its station → MV → switchgear', () => { const c = load(); c.f.uTopo = 'string'; c.UTC = null; const N = c.utilPlan().net, p = pathOf(N, 1); assert.deepEqual(p.map(x => x.replace(/\d+/g, '#')), ['S#', 'INV#', 'AC-INV#', 'ST#', 'MV#', 'MSW']);
  c.f.uTopo = ''; c.UTC = null; assert.deepEqual(pathOf(c.utilPlan().net, 1).map(x => x.replace(/\d+/g, '#')), ['S#', 'CB#', 'DC-CB#', 'INV#', 'ST#', 'MV#', 'MSW'], 'default: through the combiner box and the container'); });
