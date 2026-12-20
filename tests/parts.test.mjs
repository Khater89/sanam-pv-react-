// every part of a drawing by what is clicked: its card and its place on the plan (lib/engine/parts.js), the plan shows the field wiring
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const { partFind } = await import('../lib/engine/parts.js'); const RF = await import('../lib/engine/roof.js'); const { default: Controller } = await import('../lib/controller.js');
const plant = () => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-p72.json', import.meta.url), 'utf8')), DB = JSON.parse(fs.readFileSync(new URL('./fixture-db.json', import.meta.url), 'utf8')), c = new Controller();
  c.DB = Object.assign(c.DB || {}, DB); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields); c.lastC = c.sysCheck(); c.elecUpd(c.lastC); return c; };
const roof = () => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-p65.json', import.meta.url), 'utf8')), c = new Controller(); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields);
  const R = c.roof(); R.pts = [[0, 0], [40, 0], [40, 25], [0, 25]]; R.lay.loadPos = null; R.lay.roomPos = null; R.hb = 6; c.f.roof = JSON.stringify(R); c.f.mount = 'roof'; c.f.uMode = '0'; c.f.nInv = '1'; c.f.nstr = '9'; c.f.ns = '15'; c.f.stype = 'grid'; c.lastC = c.sysCheck(); c.elecUpd(c.lastC); return c; };
test('plant: strings, combiners, inverter, transformer and grid point from SLD texts', () => { const c = plant();
  const s = partFind(c, 'S7 · B1-T07'); assert.equal(s.id, 'S7'); assert.match(s.title, /26 لوح/); assert.ok(s.pts.length > 1); assert.match(s.lines.join(' '), /CB\d+ مدخل/);
  assert.equal(partFind(c, 'COMBINER BOX x 2/block').k, 'cb'); assert.equal(partFind(c, 'INVERTER x 1/block').k, 'inv'); assert.equal(partFind(c, 'TRANSFORMER').k, 'st'); assert.equal(partFind(c, 'NEPCO').k, 'poc');
  assert.equal(partFind(c, '', 'DC-CB1').id, 'DC-CB1'); assert.equal(partFind(c, 'nothing here'), null); });
test('plant plan: every string cable, DC main and box named, string labels carry the module count, highlight drawn', () => { const c = plant(), R = c.roof(), Y = c.roofLayout(R), U = c.utilPlan();
  const svg = RF.planSVG(R, Y, { strings: c.strOpt(R), ut: U, hi: { pts: [[0, 0], [5, 5]], lab: 'S1' } });
  assert.ok((svg.match(/data-part="S\d+"/g) || []).length >= U.net.cables.filter(x => x.k === 'str').length); assert.match(svg, /data-part="CB1"/); assert.match(svg, /data-part="DC-CB1"/); assert.match(svg, /· 26 لوح/); assert.match(svg, /class="hi"/); });
test('rooftop: string, inverter, cables and protections from SLD texts', () => { const c = roof();
  const s = partFind(c, 'S3/1 · 15 لوح'); assert.equal(s.id, 'S3'); assert.ok(s.pts.length >= 2);
  assert.equal(partFind(c, 'الانفيرتر').k, 'inv'); assert.equal(partFind(c, 'DC Isolator').k, 'prot'); assert.equal(partFind(c, 'RCD 4P').k, 'prot'); assert.equal(partFind(c, '18 × H1Z2Z2-K 1×4 mm²').k, 'cab'); });
