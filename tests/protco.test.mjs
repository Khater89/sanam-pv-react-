// Protection coordination: settings from the grading, every selectivity check, and the same rules on any plant size
import test from 'node:test'; import assert from 'node:assert/strict';
const { coord, tRelay, tLSI, tccSVG, smallCoord } = await import('../lib/engine/protco.js');
const base = { trKVA: 2500, uk: 6, vLV: 800, mvKV: 33, IkGrid: 25, Ilv: 2500e3 / (Math.sqrt(3) * 800), acb: 2000, mccb: 250, Iinv: 230, IkTrLV: 32, feeders: [{ f: 0, I: 260, L: 2500, A: 240 }, { f: 1, I: 200, L: 900, A: 185 }], Itot: 700, tClr: 0.5, tUp: 1, cti: 0.3 };
test('each relay trips at least CTI after the one below it at the fault both see', () => { const P = coord(base), d = id => P.devs.find(x => x.id === id);
  assert.ok(P.ok, P.chk.filter(c => !c.ok).map(c => c.k + ' ' + c.res).join(' | '));
  const thr = P.Ik.thr; assert.ok(tRelay(d('TR'), thr) - tLSI(d('ACB'), thr / P.rLV) >= 0.3 - 0.005);
  assert.ok(tRelay(d('INC'), 25000) - tRelay(d('FDR'), 25000) >= 0.3 - 0.005);
  assert.ok(d('TR').I50 >= 1.3 * thr && d('TR').I50 > P.Ik.inr); assert.match(tccSVG(P), /<svg[^]*polyline[^]*<\/svg>/); });
test('a weak grid that cannot reach I>> is flagged', () => { const P = coord({ ...base, IkGrid: 1.2, IkGridMin: 0.5 }); assert.equal(P.ok, false); assert.ok(P.chk.some(c => /أطراف المحول/.test(c.k) && !c.ok)); });
test('small system: Ib ≤ In ≤ Iz and the magnetic trip at the cable end', () => { const r = smallCoord({ In: 32, Iac: 22, Iz: 41, L: 25, A: 6, curve: 'C', Ik: 6, n: 2 });
  assert.equal(r.length, 3); assert.ok(r[0].ok && r[1].ok && r[2].ok); assert.equal(smallCoord({ In: 32, Iac: 22, Iz: 41, L: 400, A: 4, curve: 'C', Ik: 6 })[1].ok, false); });
test('main breaker: big totals get an ACB, beyond 6300 A it fails', () => { const r = smallCoord({ In: 250, Iac: 200, Iz: 300, L: 10, A: 120, n: 10 })[2]; assert.match(r.res, /2500 A \(ACB\)/); assert.ok(r.ok);
  assert.equal(smallCoord({ In: 250, Iac: 200, Iz: 300, L: 10, A: 120, n: 30 })[2].ok, false); });
