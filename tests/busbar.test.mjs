// Off-grid stays off-grid in every drawing and report of a big plant, and the DC / AC collection boxes with their busbars show for every system type
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const { default: Controller } = await import('../lib/controller.js'); const { busPick } = await import('../lib/engine/busbar.js'); const { buildExec } = await import('../lib/exec.js'); const RF = await import('../lib/engine/roof.js');
const make = (extra, small) => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-p65.json', import.meta.url), 'utf8')), c = new Controller(); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields);
  if (small) { const R = c.roof(); R.pts = [[0, 0], [40, 0], [40, 25], [0, 25]]; R.lay.loadPos = null; R.lay.roomPos = null; R.hb = 6; c.f.roof = JSON.stringify(R); Object.assign(c.f, { mount: 'roof', uMode: '0', nInv: '2', nstr: '8', ns: '15' }); }
  Object.assign(c.f, extra || {}); c.lastC = c.sysCheck(); c.elecUpd(c.lastC); return c; };
const BAT = { bN: '754', bK: '16', bV: '320', bI: '50' }, UTILITY = /NEPCO|\bPOC\b|REVENUE|شركة الكهرباء الوطنية|عداد البيع/;
test('busPick: the next standard bar', () => { assert.equal(busPick(45.9), 63); assert.equal(busPick(63), 63); assert.equal(busPick(401), 630); assert.equal(busPick(9093), 9100); });
for (const topo of ['string', 'central']) for (const st of ['offgrid', 'offgrid_nb']) test('big plant ' + st + ' (' + topo + '): no utility connection in the SLD, report and execution report', () => {
  const c = make({ stype: st, uTopo: topo, ...BAT }), T = c.utilPlan(); assert.ok(T.off); assert.equal(T.grid, 'site'); assert.equal(!!T.bat, st === 'offgrid');
  const sld = c.sldFull(); assert.doesNotMatch(sld, UTILITY); assert.match(sld, /SITE LOADS/); assert.match(sld, /EARTHING TR/); assert.equal(/BATTERIES/.test(sld), st === 'offgrid');
  assert.doesNotMatch(c.utilReport(), UTILITY); assert.doesNotMatch(JSON.stringify(buildExec(c)), UTILITY);
  assert.ok(T.prot.off); assert.ok(T.prot.devs.filter(d => d.V > 1000).every(d => d.v51 && isFinite(d.tms) && d.tms > 0), 'voltage-controlled overcurrent on the MV relays'); });
test('big plant on the grid keeps its connection, with the DC and AC collection boxes', () => { for (const topo of ['string', 'central']) { const c = make({ uTopo: topo }), T = c.utilPlan(), s = c.sldFull();
  assert.equal(T.off, null); assert.match(s, /NEPCO/); assert.match(s, /REVENUE METER/); assert.doesNotMatch(s, /SITE LOADS/); assert.match(s, /AC COMBINER · LV BOARD/); assert.match(s, /L1 L2 L3/); assert.match(s, topo === 'central' ? /COMBINER BOX/ : /DC BOX \(IN INVERTER\)/); assert.match(s, /\+\/- BUS \d/); } });
for (const st of ['grid', 'hybrid', 'offgrid', 'offgrid_nb']) test('small system ' + st + ': DC and AC collection boxes with busbars on the SLD', () => { const c = make({ stype: st, ...BAT, bN: '8' }, true), s = c.sldSmall();
  assert.match(s, /صندوق تجميع DC/); assert.match(s, /لوحة تجميع AC \(2 انفيرتر/); assert.match(s, /L1 L2 L3 N/); assert.equal(/صندوق تجميع البطاريات/.test(s), st === 'hybrid' || st === 'offgrid'); });
test('combiner boxes: a bar pair is rated for the strings of one output, not the whole box', () => { const c = make({ stype: 'grid', eCB: '1' }, true), E = c.lastE; assert.ok(E.cb); const s = c.sldSmall(), dc = E.cab.find(x => x.id === 'dc');
  assert.match(s, /\(Combiner\)/); assert.ok(s.includes('>' + busPick(dc.Ireq * E.cb.gMax) + ' A<')); });
test('steel structure of a layout with no table left does not crash', () => { const c = make({}, true), R = c.roof(), Y = c.roofLayout(R); assert.doesNotThrow(() => RF.structure(Object.assign({}, Y, { tables: [] }), R.lay)); });
