/* Sanam PV — battery containers behind their own converters (PCS) on the AC board: which converter hangs on which container and station,
   the AC cable of every converter (PCS → LV board), the DC cable (container → PCS), their breaker / fuse, and what the converters feed into a fault.
   Rules used:
   - currents: the converter's maximum AC and DC currents from its datasheet; breaker and fuse ≥ 1.25 × that (the load lasts for hours in a hot board).
   - IEC 60364-4-43 §433.1: Ib ≤ In ≤ Iz, so the cable is sized on the breaker / fuse rating, after the derating (IEC 60364-5-52).
   - IEC 60364-4-43 §434.5.2: the AC section also withstands the board's fault current for 0.1 s (k = 143, Cu XLPE).
   - IEC 60909-0:2016: a full converter is a limited current source: Ik = k × its maximum current, k = 1.2 unless the maker's figure is typed.
   - on the DC side the battery feeds the fault, and its level comes from the battery maker: the container's own fuse has to be coordinated with this cable. */
import * as DR from './derate';
const RHO = 0.0214, r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;
const MCCB = [100, 125, 160, 200, 250, 315, 400, 500, 630, 800], up = v => MCCB.find(x => x >= v - 1e-9) || MCCB[MCCB.length - 1];
export const K_PCS = 1.2; // fault current of a converter ÷ its maximum current

/* containers spread evenly over the stations; every converter belongs to one container and stands at that container's station. The stations take about the same converter power
   (each has the same transformer), as far as their containers can feed it (cap = converters one container can keep busy) → per station { k: containers, nP: converters, of: [container of each converter] } */
export function pcsLayout(nBat, nPcs, nB, cap) { const N = Math.max(1, Math.round(nBat)), B = Math.max(1, nB), mx = Math.max(Math.ceil(nPcs / N), Math.ceil(cap || 0)), P = Array.from({ length: B }, () => ({ k: 0, nP: 0, of: [] }));
  for (let c = 0; c < N; c++) P[Math.min(B - 1, Math.floor((c + 0.5) * B / N))].k++;
  for (let i = 0; i < nPcs; i++) { let t = null; P.forEach(b => { if (b.nP < b.k * mx && (!t || b.nP < t.nP)) t = b; }); t.nP++; }
  P.forEach(b => { for (let i = 0; i < b.nP; i++) b.of.push(Math.floor(i * b.k / b.nP)); }); return P; }
/* how they stand beside the station (m, across × away from the station's axis): converters in one row, containers behind them, the AC board at −4.2 (the 3D uses the same places) */
export const POS = { pcs: (i, n) => [i * 1.2 - (n - 1) * 0.6, 5.4], box: (j, k) => [j * 3.4 - (k - 1) * 1.7, 10], board: [-4.2, 0] };

const pickRun = (T, k, In, Smin, dv, lim) => { for (let np = 1; np <= 4; np++) for (const [A, I0] of T) if (I0 * k * np >= In && A * np >= Smin - 1e-9 && dv(A, np) <= lim) return { A, np, IzTab: I0, Iz: I0 * k * np, dv: dv(A, np) };
  const L = T[T.length - 1]; return { A: L[0], np: 4, IzTab: L[1], Iz: L[1] * k * 4, dv: dv(L[0], 4), over: true }; };

/* o: { pcs: { n, kW, V, Iac, Idc, model }, nBat, batV, kWbat (what one container can give, kW), nB, tGnd, rho, dvMax (%), IkA: fault current of the AC board (A), t (s), kF } */
export function pcsCalc(o) { const p = o.pcs, L = pcsLayout(o.nBat, p.n, o.nB, (o.kWbat || 0) / p.kW), per = Math.max(...L.map(b => b.nP)), Irat = p.kW * 1000 / (Math.sqrt(3) * p.V), Iac = +p.Iac || 1.1 * Irat, Vdc = +o.batV || 1250, Idc = +p.Idc || p.kW * 1000 / 0.98 / (Vdc * 0.9), kF = +o.kF || K_PCS, dvMax = o.dvMax || 1;
  const la = [], ld = [], runs = []; L.forEach((b, s) => b.of.forEach((j, i) => { const P = POS.pcs(i, b.nP), C = POS.box(j, b.k), a = Math.abs(P[0] - POS.board[0]) + Math.abs(P[1] - POS.board[1]) + 4, d = Math.abs(P[0] - C[0]) + 1.6 + 4; la.push(a); ld.push(d); runs.push({ b: s, i, j, La: r1(a), Ld: r1(d) }); })); // + 4 m: down into the trench and up again, and the ends
  const LA = Math.max(...la), LD = Math.max(...ld), sum = q => q.reduce((a, x) => a + x, 0), mccb = up(1.25 * Iac), fuse = up(1.25 * Idc);
  const kA = DR.factors({ cable: 'lv', method: 'buried', tGnd: o.tGnd, rho: o.rho, n: Math.min(20, per), spaced: true }), kD = DR.factors({ cable: 'lv', method: 'duct', tGnd: o.tGnd, rho: o.rho, n: Math.min(20, per), spaced: true });
  const Smin = (o.IkA || 0) * Math.sqrt(o.t || 0.1) / 143, A = pickRun(DR.BASE.d2three.filter(r => r[0] >= 16), kA.k, mccb, Smin, (s, np) => Math.sqrt(3) * LA * Iac / np * RHO / s / p.V * 100, dvMax), D = pickRun(DR.BASE.d1two.filter(r => r[0] >= 16), kD.k, fuse, 0, (s, np) => 2 * LD * Idc / np * RHO / s / Vdc * 100, dvMax);
  const cab = (s, der, Lm, tot, Ib, In, loss) => ({ A: s.A, np: s.np, n: p.n, Lmax: r1(Lm), Lsum: r1(tot), Ib: r1(Ib), In, IzTab: s.IzTab, der, Iz: r1(s.Iz), dv: r2(s.dv), lossW: Math.round(loss), ok: !s.over });
  return { lay: L, runs, per, Irat: r1(Irat), Iac, Idc, Vdc, kF, mccb, fuse, Smin: r1(Smin), IkUnit: r1(kF * Iac), IkTot: kF * Iac * p.n,
    ac: cab(A, kA, LA, sum(la), Iac, mccb, 3 * sum(la) * RHO / A.A / A.np * Iac * Iac), dc: cab(D, kD, LD, 2 * sum(ld), Idc, fuse, 2 * sum(ld) * RHO / D.A / D.np * Idc * Idc) }; }
export const acType = c => 'Cu XLPE 3×' + c.A + ' mm² + PE 0.6/1 kV' + (c.np > 1 ? ' × ' + c.np + ' بالتوازي' : '') + ', دفن مباشر';
export const dcType = c => 'Cu XLPE 1×' + c.A + ' mm² (+ و −) 1.5 kV DC' + (c.np > 1 ? ' × ' + c.np + ' بالتوازي' : '') + ', مواسير مدفونة';
