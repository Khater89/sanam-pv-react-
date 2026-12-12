// Rooftop / small systems: the 3D spec cards of every string cable, string input (fuse holder or MPPT input), inverter and protection board
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const { default: Controller } = await import('../lib/controller.js'); const { elCards } = await import('../lib/engine/elcards.js');
const roofSys = (nstr) => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-p65.json', import.meta.url), 'utf8')), c = new Controller(); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields);
  const R = c.roof(); R.pts = [[0, 0], [40, 0], [40, 25], [0, 25]]; R.lay.loadPos = null; R.lay.roomPos = null; R.hb = 6; c.f.roof = JSON.stringify(R); c.f.mount = 'roof'; c.f.uMode = '0'; c.f.nInv = '1'; c.f.nstr = String(nstr); c.f.ns = '15';
  c.lastC = c.sysCheck(); const E = c.elecUpd(c.lastC); return { c, E, C: elCards(c, E, c.roofLayout(c.roof())) }; };
test('rooftop: a card for every string cable and input, with its MPPT, length, rating and voltage drop', () => { const { E, C } = roofSys(9); assert.ok(E && C);
  assert.equal(C.str.length, E.routes.length); assert.equal(C.inp.length, E.routes.length); assert.match(C.str[0].lines.join(' '), /INV1 MPPT1/); assert.match(C.str[0].lines.join(' '), /Iz/); assert.match(C.str[0].lines.join(' '), /هبوط الجهد/);
  assert.match(C.inp[0].title, /^مدخل DC/); assert.ok(C.inv && C.dcb && C.acb && C.ac); assert.match(C.ac.lines.join(' '), /قاطع AC/); });
test('rooftop: 3 strings on one MPPT → every input is a gPV fuse holder', () => { const { c, E, C } = roofSys(27); assert.ok(c.lastC.perMPPT >= 3, 'perMPPT ' + c.lastC.perMPPT);
  assert.ok(E.prot.some(p => /^(فيوز String|قاطع String)/.test(p.k))); assert.match(C.inp[0].title, /^حامل فيوز/); assert.match(C.str[0].lines.join(' '), /الحماية: (فيوز|قاطع) String/); });
