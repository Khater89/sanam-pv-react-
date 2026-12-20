// row spacing: shade-free pitch by the 21 Dec rule, and the spacing dimensions the drawings show (lib/engine/roof.js rowDims)
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const RF = await import('../lib/engine/roof.js'); const { default: Controller } = await import('../lib/controller.js');
const load = () => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-p72.json', import.meta.url), 'utf8')), DB = JSON.parse(fs.readFileSync(new URL('./fixture-db.json', import.meta.url), 'utf8')), c = new Controller();
  c.DB = Object.assign(c.DB || {}, DB); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields); c.lastC = c.sysCheck(); return c; };
const sq = (w, h) => Object.assign(RF.blankRoof(), { pts: [[0, 0], [w, 0], [w, h], [0, h]], hp: 0 });
test('shade-free gap follows the textbook formula at 32° N (21 Dec, 9–15 h)', () => {
  const R = sq(60, 60); Object.assign(R.lay, { nr: 1, orient: 'P', tFrom: 9, tTo: 15, setback: 1, pitchMode: 'auto' });
  const Y = RF.layout(R, { tilt: 45, L: 2.38, W: 1.13, nTarget: 1e9, lat: 32 }); const H = 2.38 * Math.sin(Math.PI / 4);
  assert.ok(Math.abs(Y.gapMin / H - 2.0) < 0.1, 'gap/H ' + Y.gapMin / H); assert.ok(Math.abs(Y.pitch - 5.06) < 0.1, 'pitch ' + Y.pitch); assert.equal(Y.pitchAuto, Y.pitch); });
test('spacing dimensions: pitch = depth + gap, edge distances ≥ setback, manual pitch below the shade-free one is flagged', () => {
  const R = sq(60, 40); Object.assign(R.lay, { nr: 2, orient: 'P', setback: 2 }); const o = { tilt: 25, L: 2.38, W: 1.13, nTarget: 1e9, lat: 32 };
  let Y = RF.layout(R, o), D = RF.rowDims(Y, R); const g = k => D.segs.find(s => s.k === k);
  assert.ok(g('pitch') && g('gap') && g('depth') && g('sbF') && g('sbS'));
  assert.ok(Math.abs(g('pitch').v - (g('depth').v + g('gap').v)) < 1e-6); assert.ok(g('sbF').v >= 2 - 1e-6 && g('sbS').v >= 2 - 1e-6); assert.equal(D.shade, false);
  Object.assign(R.lay, { pitchMode: 'manual', pitch: Y.D + 0.5 }); Y = RF.layout(R, o); D = RF.rowDims(Y, R);
  assert.ok(Math.abs(D.pitch - (Y.D + 0.5)) < 0.15); assert.equal(D.shade, true); assert.equal(D.manual, true); assert.ok(D.gapMin > 0.5); });
test('mega 20 plant: dimensions exist and the plan drawing carries them', () => { const c = load(), R = c.roof(), Y = c.roofLayout(R), D = RF.rowDims(Y, R);
  assert.ok(D && D.segs.some(s => s.k === 'pitch') && D.segs.some(s => s.k === 'gap')); const svg = RF.planSVG(R, Y, {}); assert.match(svg, /فراغ/); assert.match(svg, /Pitch/); });
test('review fixes from PR 75: module opt-out and tilt table do not leak to another project or to changed inputs', () => { const c = load();
  c.f.modBig = '0'; c.applyData({ fields: { mount: 'ground' } }); assert.notEqual(c.f.modBig, '0');
  const c2 = load(); c2.LT = { rows: [], best: { tilt: 20 }, key: c2.ltKey() }; c2.out.landTilt = '<table></table>'; assert.ok(c2.ltFresh());
  c2.f.modP = 'other'; assert.equal(c2.ltFresh(), null); assert.equal(c2.out.landTilt, ''); });
