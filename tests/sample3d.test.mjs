// The worked example as a 3D chain: nodes and cables from the module to the grid, for a plant (string or room topology) and a rooftop system
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const { default: Controller } = await import('../lib/controller.js'); const { sampleSpec } = await import('../lib/engine/sample3d.js'); const { sampleChain } = await import('../lib/engine/sample.js');
const load = () => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-p65.json', import.meta.url), 'utf8')), c = new Controller(); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields); return c; };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
test('plant, inverters in the electrical room: string → combiner → DC main → room → LV → transformer → RMU → MV → switchgear → grid', () => { const c = load(); c.f.uTopo = 'central'; c.lastC = c.sysCheck(); c.elecUpd(c.lastC); c.UTC = null;
  const S = sampleSpec(c); assert.deepEqual(S.nodes.map(n => n.kind), ['table', 'cb', 'room', 'lvb', 'tr', 'rmu', 'msw', 'grid']); assert.equal(S.links.length, S.nodes.length - 1);
  assert.deepEqual(S.links.map(l => l.kind).slice(0, 2), ['str', 'dcm']); assert.match(S.nodes[0].lines[1], /اللوح 1 \(\+\)/);
  const T = c.utilPlan(); assert.ok(T.rooms.length >= 1); const cb = T.cbs[0], ss = T.net.cables.filter(q => q.k === 'str' && q.to.startsWith('CB' + cb.id + ' ')), inv = new Set(ss.map(q => T.strInv[+q.id.slice(1) - 1])); assert.equal(inv.size, 1, 'a combiner feeds one inverter');
  const dm = T.net.cables.find(q => q.id === 'DC-CB' + cb.id); assert.match(dm.to, /^INV\d+ مدخل DC \d+/); assert.ok(T.net.eq.some(e => e.k === 'inv' && e.room)); assert.ok(T.roomFlag, 'a 110 kW string inverter cannot take a combiner DC main');
  assert.match(sampleChain(c, { esc }), /بغرفة الكهرباء/); });
test('plant with string inverters on the tables and a rooftop system also give a chain', () => { const c = load(); c.lastC = c.sysCheck(); c.elecUpd(c.lastC); const S = sampleSpec(c); assert.equal(S.nodes[1].kind, 'inv'); const s1 = c.utilPlan().net.cables.find(q => q.id === 'S1'); assert.equal(s1.se.length, 2);
  const R = c.roof(); R.pts = [[0, 0], [40, 0], [40, 25], [0, 25]]; R.lay.loadPos = null; R.lay.roomPos = null; R.hb = 6; c.f.roof = JSON.stringify(R); c.f.mount = 'roof'; c.f.uMode = '0'; c.f.nInv = '1'; c.f.nstr = '9'; c.f.ns = '15'; c.lastC = c.sysCheck(); c.elecUpd(c.lastC);
  const r = sampleSpec(c); assert.equal(r.plant, false); assert.equal(r.nodes[0].kind, 'table'); assert.ok(r.nodes.some(n => n.kind === 'room')); });
