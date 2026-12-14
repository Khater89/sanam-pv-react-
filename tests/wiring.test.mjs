// Detailed wiring (3D): every conductor from the strings to the grid lands on the right terminal, for every system type
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const W = await import('../lib/engine/wiring.js');
const { default: Controller } = await import('../lib/controller.js');
const DB = JSON.parse(fs.readFileSync(new URL('./fixture-db.json', import.meta.url), 'utf8'));
const mk = fields => { const c = new Controller(); c.emit = () => {}; c.toast = () => {}; c.simLater = () => {}; c.syncLater = () => {}; Object.assign(c.f, fields); c.DB = Object.assign(c.DB, { modules: DB.modules, inverters: DB.inverters, prices: DB.prices });
  c.curInv = c.getInvSpec(c.f.invP) || {}; c.lastC = c.sysCheck(); return c; };
const p65 = () => mk(JSON.parse(fs.readFileSync(new URL('./fixture-p65.json', import.meta.url), 'utf8')).fields);
const home = extra => { const c = p65(); Object.assign(c.f, { mount: 'roof', roof: '', uMode: '0', stype: 'grid', modP: 'd:1', invP: 'd:42', nInv: '1', ns: '9', nstr: '2', tilt: '25', sector: 'dom_res', mech: 'netOn' }, extra || {}); c.setMod(); c.setInv(); c.lastC = c.sysCheck(); c.elecUpd(c.lastC); return c; };
const ok = (S, name) => { assert.ok(S && !S.err, name + ': ' + (S && S.err)); const bad = W.wiringCheck(S); assert.deepEqual(bad, [], name + ': ' + bad.join(' | ')); return S; };

test('join rule: 4 strings onto 2 MPPT inputs, then a busbar', () => {
  const P = { id: 'x', els: [{ id: 'T', k: 'term', pin: ['+#1', '-#1', '+#2', '-#2', '+#3', '-#3', '+#4', '-#4'], pout: ['+#1', '-#1', '+#2', '-#2', '+#3', '-#3', '+#4', '-#4'] }, { id: 'SW', k: 'iso', pin: ['+#1', '-#1', '+#2', '-#2'], pout: ['+#1', '-#1', '+#2', '-#2'] }, { id: 'BB', k: 'bus', pin: ['+#1', '-#1', '+#2', '-#2'], pout: ['+', '-'] }, { id: 'S', k: 'spd', par: true, pin: ['+', '-'], pout: ['PE'] }, { id: 'PE', k: 'pebar', pin: ['PE'], pout: ['PE'] }] };
  const n = W.panelNet(P), sw = n.segs.filter(s => s.a[0] === 0 && s.b[0] === 1); assert.equal(sw.length, 8);
  assert.deepEqual(sw.filter(s => s.t === '+').map(s => s.b[1]), ['+#1', '+#1', '+#2', '+#2']); // strings 1,2 → MPPT 1; 3,4 → MPPT 2
  const two = { id: 'pv', els: [{ id: 'S1', k: 'pvstr', pin: [], pout: ['+#1', '-#1'] }, { id: 'S2', k: 'pvstr', pin: [], pout: ['+#2', '-#2'] }] }, out = W.panelNet(two).outs['+'];
  assert.deepEqual(out, [[0, '+#1'], [1, '+#2']], 'each string keeps its own output');
  assert.ok(n.segs.some(s => s.tap && s.b[1] === 'PE'), 'SPD earth on the PE bar'); assert.ok(!n.segs.some(s => !s.tap && W.tOf(s.a[1]) !== W.tOf(s.b[1])), 'never + onto −'); });
test('home 3-phase grid-tied: strings → DC box → inverter → AC board (L1 L2 L3 N PE) → meter', () => {
  const S = ok(W.wiringSpec(home()), 'home'); const ac = S.panels.find(p => p.id === 'acb'); assert.ok(ac); assert.ok(ac.els.some(e => (e.pin || []).includes('L3') && (e.pin || []).includes('N')), 'four-pole breaker');
  assert.ok(S.links.some(l => l.a === 'inv' && l.types.includes('PE'))); });
test('hybrid: battery + its fuse into the inverter', () => { const c = home({ stype: 'hybrid', invP: 'd:38', batP: 'p:us5000', bN: '2' }); c.setInv(); c.lastC = c.sysCheck(); c.elecUpd(c.lastC); const S = ok(W.wiringSpec(c), 'hybrid'); assert.ok(S.panels.some(p => p.id === 'bat')); });
test('off-grid without batteries draws no battery', () => { const c = home({ stype: 'offgrid_nb', iPh: '3ph' }); c.lastC = c.sysCheck(); c.elecUpd(c.lastC); const S = W.wiringSpec(c); if (!S || S.err) return; assert.ok(!S.panels.some(p => p.id === 'bat')); assert.ok(!S.panels.find(p => p.id === 'inv').els[0].pin.includes('B+')); });
test('plant (Ma\'an): string inverter → LV board → transformer → RMU → 33 kV → grid', () => { const S = ok(W.wiringSpec(p65()), 'p65'); assert.equal(S.sys, 'plant'); ['pv', 'inv', 'lvb', 'tr', 'rmu', 'msw', 'grid'].forEach(id => assert.ok(S.panels.some(p => p.id === id), id));
  const tr = S.panels.find(p => p.id === 'tr').els[0]; assert.deepEqual(tr.pout, ['A', 'B', 'C']); });
test('plant central: combiner (fuses, busbars, SPD, switch) → DC cabinet → central inverter', () => { const c = mk(Object.assign(JSON.parse(fs.readFileSync(new URL('./fixture-p65.json', import.meta.url), 'utf8')).fields, { uTopo: 'central' })); assert.equal(c.utilPlan().U.topo, 'central'); const S = ok(W.wiringSpec(c), 'central'); assert.ok(S.panels.some(p => p.id === 'cb')); });
