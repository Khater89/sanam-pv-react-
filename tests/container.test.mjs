// Inverters in the station's electrical room (container), the detailed combiner box and the DC cabinet: the data every drawing takes its parts from
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const { default: Controller } = await import('../lib/controller.js'), UT = await import('../lib/engine/utility.js'), W = await import('../lib/engine/wiring.js'), { elDet } = await import('../lib/engine/elcards.js');
const load = (f, topo) => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-' + f + '.json', import.meta.url), 'utf8')), c = new Controller(); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields); if (topo) c.f.uTopo = topo; c.UTC = null; c.lastC = c.sysCheck(); c.elecUpd(c.lastC); return c; };

test('containers: the least 20 / 40 ft boxes that hold the inverters', () => { for (const [n, big] of [[1, false], [6, false], [18, false], [27, false], [60, false], [1, true], [2, true]]) {
  const C = UT.containers(n, big), cap = C.reduce((a, c) => a + c.per * c.walls.length, 0); assert.ok(cap >= n, n + ' inverters fit'); assert.ok(C.every(c => c.ft === 20 || c.ft === 40)); assert.ok(C.slice(0, -1).reduce((a, c) => a + c.per * c.walls.length, 0) < n, 'no spare container'); } });

for (const f of ['p65', 'p65-live']) test('plant ' + f + ': string inverters stand in the container by default, one bar pair, switch and cable pair per MPPT', () => { const c = load(f), T = c.utilPlan(), N = T.net; assert.ok(T.vc); assert.equal(T.rooms.length, T.nB); assert.ok(!T.roomFlag);
  assert.equal(T.rooms.reduce((a, r) => a + r.inv.length, 0), T.nInv, 'every inverter is in a container');
  /* no box ties two MPPTs together, no MPPT is split over two boxes */
  const seen = {}; T.cbs.forEach(b => { assert.equal(b.box.groups.length, b.outs); assert.equal(b.box.groups.reduce((a, g) => a + g.ss.length, 0), b.n); b.box.groups.forEach(g => { assert.ok(g.ss.length <= T.spm); const k = b.box.inv + ':' + g.mp; assert.ok(!seen[k], 'MPPT ' + k + ' in two boxes'); seen[k] = 1; }); assert.ok(b.box.iso >= 1.25 * b.box.Io && b.box.ucpv > 0); });
  const nM = c.inv().nMPPT; assert.ok(Object.keys(seen).every(k => +k.split(':')[1] <= nM), 'no more groups than MPPTs');
  /* the string fuse only where IEC 62548 asks for it */ T.cbs.forEach(b => assert.equal(b.box.fuse > 0, T.dcProt.fuse.need)); assert.equal(T.dcProt.fuse.need, (T.spm - 1) * T.dcProt.fuse.IscMax > T.dcProt.fuse.fuseMax);
  /* the 3D data of every container: each inverter once, inside the walls, with the boxes that feed it */
  const ids = []; T.rooms.forEach(r => r.conts.forEach((q, k) => { const D = UT.contOf(T, r, k); D.inv.forEach(x => { ids.push(x.id); assert.ok(Math.abs(x.x) < D.L / 2 && (x.w === 1 || x.w === -1)); assert.ok(x.dcf.length >= 1 && x.dcf.every(z => z.nh === 0)); }); })); assert.equal(new Set(ids).size, T.nInv); assert.equal(ids.length, T.nInv);
  /* cables: the DC main per MPPT carries its own current, the short AC cable in the container is sized */
  T.cables.forEach(x => assert.ok(x.ok && x.Iz >= x.Ib, x.id)); assert.ok(T.cables.some(x => x.id === 'lv_in') && !T.cables.some(x => x.id === 'lv_ac')); });

test('central inverter: container with NH fuses on every DC feeder', () => { const c = load('p65'); Object.assign(c.f, { iP: '3125', iVmax: '1500', iN: '2', iVmin: '915', iVmpp: '1300', iI: '1998', iIsc: '5000', nInv: '13', ns: '27', nstr: '226', iVac: '690' }); c.UTC = null; c.lastC = c.sysCheck(); c.elecUpd(c.lastC); const T = c.utilPlan();
  assert.ok(!T.vc && T.U.topo === 'central' && T.rooms.length === T.nB); const D = UT.contOf(T, T.rooms[0], 0); assert.ok(D.big && D.inv[0].dcf.every(z => z.nh > 0)); assert.ok(T.dcProt.fuse.need); });

test('string inverters on the tables stay available', () => { const T = load('p65', 'string').utilPlan(); assert.equal(T.rooms.length, 0); assert.ok(T.cables.some(x => x.id === 'lv_ac')); });

test('DC quantities: + and − counted once (schedule metres = cable group metres)', () => { const c = load('p65'), T = c.utilPlan(), g = id => T.cables.find(x => x.id === id), s = c.lastE.sch; assert.equal(s.find(r => /^DC Strings/.test(r.k)).tot, g('string').Lsum); assert.equal(s.find(r => /^DC رئيسي/.test(r.k)).tot, g('dc_main').Lsum); });

test('detailed wiring: separate pairs per MPPT from the field box to the inverter, then the LV board', () => { const c = load('p65'), S = W.wiringSpec(c), P = id => S.panels.find(p => p.id === id); assert.ok(P('cb') && P('dci') && P('lvb')); const bb = P('cb').els.find(e => e.id === 'BB'); assert.ok(bb.pout.length > 2 && bb.pout.length % 2 === 0);
  assert.ok(!P('dci').els.some(e => /NH/.test(e.lab || '')), 'no NH fuse on a pair with one source'); assert.ok(S.links.some(l => l.a === 'inv' && l.b === 'lvb') && S.links.some(l => l.a === 'lvb' && l.b === 'tr')); });

test('small systems: the DC and AC boxes of the electrical room have their parts', () => { const c = load('p65'), R = c.roof(); R.pts = [[0, 0], [40, 0], [40, 25], [0, 25]]; R.lay.loadPos = null; R.lay.roomPos = null; R.hb = 6; c.f.roof = JSON.stringify(R); Object.assign(c.f, { mount: 'roof', uMode: '0', nInv: '1', nstr: '9', ns: '15' }); c.lastC = c.sysCheck(); c.elecUpd(c.lastC);
  const D = elDet(c, c.lastE); assert.ok(D && D.dcb.iso >= D.dcb.Io); assert.equal(D.dcb.groups.reduce((q, g) => q + g.ss.length, 0), 9, 'every string has its place'); });
