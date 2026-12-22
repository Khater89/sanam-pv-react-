/* The most suitable grid system — Sanam PV.
   Every size × connection scheme the client may use is billed hour by hour with the same net-value bill as the simulation (J.netValueYear: tariff
   blocks, time of use, credits, grid fee per kW AC), then compared on what stays in the client's pocket over the system's life:
   NPV = energy value × DF − grid fee × PVF − price × (1 + O&M × PVF).
   Pure functions: the controller side (candidates, prices, applying the design) is lib/best.js. */
import J from './jo-rules';
import { annuity, degFactor } from './orsolve';

export const BEST_DEF = { wacc: 0.08, years: 25, deg: 0.005, om: 0.015, keep: 0.03, few: 5 };

/* one candidate: { mech, kac, kwp, capex, bb, fee }; S = { rows, load, sector, bands, series(c) → { pv, load, base } } */
export function evalOne(c, S, o) { const E = Object.assign({}, BEST_DEF, o || {}), s = S.series(c), B = J.netValueYear({ rows: S.rows, pvKWh: s.pv, loadKWh: s.load, baseLoadKWh: s.base, sector: S.sector, bands: S.bands, buyback: c.bb, gridFee: c.fee, kWac: c.kac, mech: c.mech });
  const Y = B.year, save = Y.before - Y.pay, feeY = Y.gridFee || 0, DF = degFactor(E.wacc, E.years, E.deg), PVF = annuity(E.wacc, E.years), prod = s.prod != null ? s.prod : Y.pv;
  return Object.assign({}, c, { before: Y.before / 12, after: Y.pay / 12, save: save / 12, fee12: feeY / 12, gross: (save + feeY) / 12, prod, waste: s.waste != null ? s.waste : c.mech === 'zero' && prod > 0 ? Math.max(0, 1 - Y.selfUse / prod) : 0,
    npv: (save + feeY) * DF - feeY * PVF - c.capex * (1 + E.om * PVF), payback: save > 0 ? c.capex / save : null }); }

/* rows → the pick. The sector's usual scheme (def) stays unless another one is clearly better (more than `keep`, and more than a few JD a month); when nothing pays back over its life,
   the size that saves the most every month is taken and pays = false says so. */
export function choose(rows, def, o) { if (!rows.length) return null; const E = Object.assign({}, BEST_DEF, o || {}), top = k => L => L.reduce((a, r) => (!a || r[k] > a[k] + 1e-9 ? r : a), null);
  const pays = rows.some(r => r.npv > 0), key = pays ? 'npv' : 'save', by = {}; rows.forEach(r => { (by[r.mech] = by[r.mech] || []).push(r); }); const best = {}; Object.keys(by).forEach(m => { best[m] = top(key)(by[m]); });
  let pick = top(key)(Object.values(best)); if (best[def] && pick.mech !== def && (best[def][key] >= pick[key] - Math.abs(pick[key]) * E.keep || (best[def].save > 0 && Math.abs(pick.save - best[def].save) < E.few))) pick = best[def];
  return { pick, best, pays }; }
