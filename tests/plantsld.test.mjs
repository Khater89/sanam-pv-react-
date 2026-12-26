// A utility plant shows ONE cable sizing everywhere (the plant's), and its SLD is the detailed plant drawing with a DXF export
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const { default: Controller } = await import('../lib/controller.js'); const { plantSLD } = await import('../lib/engine/plantsld.js');
const load = topo => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-p65.json', import.meta.url), 'utf8')), c = new Controller(); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields); if (topo) c.f.uTopo = topo; c.UTC = null; c.lastC = c.sysCheck(); c.elecUpd(c.lastC); return c; };
for (const topo of ['string', 'central']) test('plant (' + topo + '): string cable, SLD and report use the plant section', () => { const c = load(topo), T = c.utilPlan(), s = T.cables.find(x => x.id === 'string'), E = c.lastE;
  const dc = E.cab.find(x => x.id === 'dc'); assert.match(dc.spec, new RegExp('1×' + s.A + ' mm²')); assert.equal(E.sDC.A, s.A); assert.equal(dc.Iz, s.Iz);
  assert.ok(E.sch.some(r => r.k.startsWith('DC Strings') && r.spec.includes('1×' + s.A + ' mm²'))); assert.ok(E.cab.some(x => /^mv_feeder/.test(x.id)), 'MV feeders listed');
  if (topo === 'central') { assert.ok(E.cab.some(x => x.id === 'dcm')); assert.equal(E.prot.some(p => /فيوز String/.test(p.k)), T.dcProt.fuse.need); /* 2 strings per MPPT bar pair: no string fuse */ assert.ok(c.sldFull().includes('ELECTRICAL ROOM: ')); assert.ok(E.cab.find(x => x.id === 'ac').spec.includes('الحاوية')); }
  assert.ok(Math.abs(E.pctDC - (T.loss.str + (topo === 'central' ? T.loss.main : 0))) < 1e-9, 'ohmic loss in the simulation = plant cables');
  const h = c.sldFull(); assert.ok(h.includes('psldw') && h.includes('1×' + s.A + ' mm²') && !h.includes('1×4 mm²')); assert.match(h, /data:application\/dxf;base64,/);
  assert.ok(c.diagram(c.lastC).includes('psldw'), 'system tab diagram is the plant SLD'); });
test('plant SLD: every feeder and station, protco settings, valid DXF', () => { const c = load(), T = c.utilPlan(), r = plantSLD(T, { m: c.mod(), ns: c.num('ns'), kWp: c.lastC.kWp });
  const mv = T.cables.filter(x => /^mv_feeder/.test(x.id)); mv.forEach((x, i) => assert.ok(r.svg.includes('F' + (i + 1) + ' VCB'))); const nST = (r.svg.match(/>ST\d+</g) || []).length; assert.equal(nST, T.nB);
  const tr = T.prot.devs.find(d => d.id === 'TR'); assert.ok(r.svg.includes('I&gt; ' + Math.round(tr.Is) + ' A')); assert.ok(/ACB [34]P [\d,]+/.test(r.svg) && r.svg.includes(T.prot.devs.find(d => d.id === 'ACB').In.toLocaleString('en-US')));
  const d = r.dxf(); assert.ok(d.startsWith('0\nSECTION\n2\nENTITIES')); assert.ok(d.endsWith('0\nEOF')); assert.ok((d.match(/\nLINE\n/g) || []).length > 100); assert.ok(!/[^\x00-\x7e]/.test(d), 'DXF is ASCII (unicode escaped)'); });
test('rooftop keeps its own cable sizing', () => { const c = load(), R = c.roof(); R.pts = [[0, 0], [40, 0], [40, 25], [0, 25]]; R.lay.loadPos = null; R.lay.roomPos = null; R.hb = 6; c.f.roof = JSON.stringify(R); c.f.mount = 'roof'; c.f.uMode = '0'; c.f.nInv = '1'; c.f.nstr = '9'; c.f.ns = '15'; c.lastC = c.sysCheck(); c.elecUpd(c.lastC);
  assert.ok(!c.lastE.util && !c.lastE.plant); assert.ok(!c.sldFull().includes('psldw')); });
