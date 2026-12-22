// «فاتورتك الشهرية قبل وبعد»: before/after per month, fixed charges on both, installment + new bill vs the current bill
import test from 'node:test'; import assert from 'node:assert/strict';
const { billCompare, billHTML, BDEF } = await import('../lib/billcard.js'); const { default: J } = await import('../lib/engine/jo-rules.js');
const rows = [], pv = [], load = [];
for (let m = 1; m <= 12; m++) for (let d = 0; d < 30; d++) for (let h = 0; h < 24; h++) { rows.push({ month: m, hour: h }); load.push(400 / 30 / 24); pv.push(h >= 7 && h < 17 ? (m > 4 && m < 10 ? 1.6 : 1.1) : 0); }
const bill = J.netValueYear({ rows, pvKWh: pv, loadKWh: load, sector: 'dom_nosub', kWac: 3, gridFee: 1, mech: 'netOn' });
const get = o => k => (o[k] != null ? o[k] : BDEF[k]);
test('before / after: tariff months + fixed charges, average of the year', () => {
  const X = billCompare({ bill, st: 'grid' }, get({ bFix: '2', lnOn: '0' }), 3000);
  assert.equal(X.months.length, 12); assert.ok(Math.abs(X.before - (400 * 0.12 + 2)) < 0.01, '400 kWh × 120 fils + 2 JD fixed');
  assert.ok(X.after < X.before && X.after >= 2 + 3 - 1e-9, 'after keeps the fixed charges and the grid fee (3 kW × 1 JD)');
  assert.ok(Math.abs(X.save * 12 - bill.year.saving) < 0.01); assert.equal(X.L, null); assert.ok(X.payback > 0);
});
test('installment: flat profit, compared with the current bill', () => {
  const X = billCompare({ bill, st: 'grid' }, get({ lnOn: '1', lnDown: '20', lnMonths: '48', lnRate: '5' }), 3000), L = X.L;
  assert.equal(L.fin, 2400); assert.ok(Math.abs(L.inst - 2400 * 1.2 / 48) < 1e-9); assert.ok(Math.abs(L.withBill - (L.inst + X.after)) < 1e-9);
  const h = billHTML(X, { st: 'hybrid' }); assert.match(h, /القسط \+ الفاتورة الجديدة/); assert.match(h, /البطارية/); assert.match(h, /<svg/);
  assert.equal(billCompare({ bill, st: 'offgrid' }, get({}), 3000), null, 'off-grid has no bill');
});
test('coverage = panel output ÷ the client\'s own consumption (hybrid bills carry grid export/import)', () => {
  const hb = J.netValueYear({ rows, pvKWh: pv.map(x => x * 0.1), loadKWh: load.map(x => x * 0.2), baseLoadKWh: load, sector: 'dom_nosub', kWac: 3, gridFee: 1, mech: 'netOn' });
  const X = billCompare({ bill: hb, st: 'hybrid', sim: { year: { eOut: 4800 } } }, get({}), 0); assert.ok(Math.abs(X.cover - 4800 / 4800) < 0.01, 'got ' + X.cover);
});
test('a new or opened project does not inherit the previous client\'s fixed charges / installment', async () => {
  const { default: Controller } = await import('../lib/controller.js'); const c = new Controller(); c.emit = () => {}; c.toast = () => {};
  Object.assign(c.f, { bFix: '25', lnPrice: '20000', lnMonths: '120', lnOn: '0' }); c.applyData({ pname: 'x' });
  ['bFix', 'lnPrice', 'lnMonths', 'lnOn'].forEach(k => assert.equal(c.f[k], undefined, k));
});
test('commercial zero export: no surplus credit in the text, and a warning when the grid fee eats the saving', () => {
  const cl = load.map(() => 15000 / 30 / 24), cp = pv.map(x => x * 100 / 1.6 * 1.9);
  const zb = J.netValueYear({ rows, pvKWh: cp, loadKWh: cl, sector: 'commercial', kWac: 100, gridFee: 13, mech: 'zero' });
  const X = billCompare({ bill: zb, st: 'grid', mech: 'zero', c: { kWac: 100 }, sim: { year: { eOut: cp.reduce((a, b) => a + b, 0) } } }, get({ lnOn: '0' }), 0);
  assert.equal(X.feeYear, 13 * 100 * 12); assert.ok(X.feeShare > 0.4, 'fee share ' + X.feeShare);
  const h = billHTML(X, { st: 'grid' }); assert.match(h, /تصدير صفري/); assert.doesNotMatch(h, /بتنحسب لك رصيد/); assert.match(h, /بدل خدمات الشبكة بياكل/); assert.match(h, /translate="no"/);
});
test('off-site net value: wheeling shown apart from the per-kW grid fee; hybrid zero export mentions the battery', () => {
  const wb = J.netValueYear({ rows, pvKWh: pv.map(x => x * 20), loadKWh: load.map(x => x * 30), sector: 'ind_small', kWac: 30, gridFee: 13, mech: 'netOff' });
  const X = billCompare({ bill: wb, st: 'grid', mech: 'netOff', c: { kWac: 30 } }, get({ lnOn: '0' }), 0);
  assert.ok(Math.abs(X.capFeeM - 13 * 30) < 1e-6); assert.ok(X.wheelM > 0); assert.match(billHTML(X, { st: 'grid' }), /بدل نقل/);
  const zb = J.netValueYear({ rows, pvKWh: pv, loadKWh: load, sector: 'commercial', kWac: 3, gridFee: 13, mech: 'zero' });
  const H = billCompare({ bill: zb, st: 'hybrid', mech: 'zero', c: { kWac: 3 }, stor: { year: { eUnused: 100 } }, sim: { year: { eOut: 4000 } } }, get({ lnOn: '0' }), 0);
  assert.match(billHTML(H, { st: 'hybrid' }), /وبتشحن البطارية/);
});
