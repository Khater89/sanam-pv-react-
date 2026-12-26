/* Design optimizer (Operations Research) — Sanam PV.
   The design is a mixed-integer problem: choose the module and the inverter (one of each from the equipment DB), the string length Ns,
   the number of inverters n, the strings per inverter k, the tilt β and the row spacing (GCR) so that the levelised cost of energy (LCOE)
   is the lowest, while every electrical rule (string voltage/current), the EMRC / PPA AC limit, the DC/AC limit, the land, the shade-free rule,
   the energy the client needs and the budget are respected.
   Method: exhaustive enumeration of the discrete space (every combination is tried, so the optimum found is the true optimum of this model),
   with the expensive part (hourly yield for each tilt × row spacing) computed once and reused.
   Yield: the tool's own hourly PVsyst-style model (pv-core simulate) on the site weather; row shading by the 2-D infinite-row model
   (beam: profile angle; diffuse: isotropic sky view factor); inverter efficiency curve + clipping on the hourly DC power histogram.
   Every constant has its source next to it; prices without a DB price are marked as estimates. */
import C from './pv-core';
import S from './pv-system';
import { sunSolar, declOf } from './roof';

const D2R = Math.PI / 180, r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;

/* economics and cost defaults (JD, Jordan, Dec 2026 — estimates; the DB price wins when there is one) */
export const OR_DEF = {
  wacc: 0.08,          // discount rate (8 %, same as the plant option comparison)
  years: 25,           // life (module warranty)
  om: 0.015,           // yearly operation & maintenance = 1.5 % of CAPEX
  deg: 0.005,          // module degradation 0.5 %/yr (N-type TOPCon datasheets: 0.4 %)
  strJD: 45,           // per string: 2 runs of 6 mm² solar cable to the inverter/combiner + MC4 pair + fuse/input share
  siteJDm2: 0.9,       // ground only: fence, internal roads, grading per m² of land used
  strucShare: 0.35,    // structure share of the balance of system (BOS)
  strucPerDeg: 0.012,  // structure steel/wind load +1.2 % per degree of tilt above 20° (−1.2 % below)
  kEl: 1,              // electrical effect of row shading: 1 = a shaded module row is lost (PVsyst "according to strings", 100 %)
  tilts: [0, 5, 10, 15, 20, 25, 30, 35, 40],
  tiltMin: 10,         // no pick below 10°: rain no longer washes the modules, dust and water sit on the lower frame (manufacturers' installation manuals ask ≥ 10°)
  soilPerDeg: 0.0015,  // extra soiling loss per degree below 20° (dusty Jordan sites clean themselves less on flatter modules): 10° → +1.5 % (estimate)
  gcrs: [0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7],
  modJDW: 0.115,       // module JD/W when the DB has no price (price.js EQUIP.modPerW, Attaqa survey 5/2026)
  trJDkVA: 13, lvbJDA: 12, stJD: 15000, acbMax: 6300 // utility block: transformer, LV board per busbar A, station (RMU, housing, earthing), largest ACB
};
export const TR_STD = [1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000];
export const BLOCKS = [2.5, 3.15, 4, 5, 6.25];

/* inverter price when the DB has none (JD): small string inverters from price.js, plant inverters per kW as in utility.js */
export function invJD(s) { const P = +s.Pac || 0; if (P >= 1000) return 16 * P; if (P >= 175) return 22 * P; if (P >= 50) return 28 * P;
  return s.kind === 'grid' ? 120 + 55 * P : 150 + 105 * P; }

/* ---------- row-to-row shading of long parallel rows (2-D model), slant length = 1, pitch = 1 / GCR ---------- */
export function rowShade(o) { const b = o.tilt * D2R, d = 1 / o.gcr, nUp = Math.max(1, o.nUp || 2), kEl = o.kEl == null ? 1 : o.kEl, azA = o.az || 0;
  let vf = 0; const K = 16, vf0 = (1 + Math.cos(b)) / 2;
  for (let i = 0; i < K; i++) { const x = (i + 0.5) / K, hx = d - (1 - x) * Math.cos(b), hy = (1 - x) * Math.sin(b), psi = Math.atan2(hy, hx); vf += (1 + Math.cos(Math.min(Math.PI, b + psi))) / 2 / K; }
  const fd = b > 0 ? Math.max(0, 1 - vf / vf0) : 0;
  return { fd, fa: b > 0 ? Math.min(1, o.gcr) : 0, gcr: o.gcr,
    beam(azS, el) { if (el <= 0 || b <= 0) return [0, 0]; const c = Math.cos((azS - azA) * D2R); if (c <= 0.01) return [0, 0];
      const ap = Math.atan(Math.tan(el * D2R) / c), fs = Math.max(0, Math.min(1, 1 - Math.sin(ap) / (o.gcr * Math.sin(ap + b))));
      if (fs <= 0) return [0, 0]; const fe = Math.min(1, Math.ceil(fs * nUp - 1e-9) / nUp); return [fs, Math.min(1, fs + kEl * (fe - fs))]; } }; }

/* the densest rows that stay shade-free from tFrom to tTo (solar time) on 21 December: GCR_max = 1 / (cos β + sin β · cos(γs − γa) / tan αs) */
export function gcrNoShade(tilt, az, lat, tFrom, tTo) { const b = tilt * D2R; let need = Math.cos(b), lim = null; const dec = declOf(355);
  for (let t = tFrom; t <= tTo + 1e-9; t += 0.25) { const s = sunSolar(lat, dec, t); if (s.el <= 1) continue; const g = Math.sin(b) * Math.cos((s.az - az) * D2R) / Math.tan(s.el * D2R); if (Math.cos(b) + g > need) { need = Math.cos(b) + g; lim = { t, el: r1(s.el), az: r1(s.az) }; } }
  return { gcr: Math.min(1, 1 / need), lim }; }

/* ---------- yield of 1 kWp for each tilt × row spacing (one hourly simulation each) ---------- */
const BIN = 0.01, NB = 170;
export function prepYield(o) { // o: { weather rows, site, az, losses, lowIrrK, cells: [{ tilt, gcr|null }], nUp, kEl }
  return o.cells.map(c => { const sh = c.gcr ? rowShade({ tilt: c.tilt, gcr: c.gcr, az: o.az, nUp: o.nUp, kEl: o.kEl }) : null;
    const r = C.simulate({ weather: o.weather, module: { Pmax: 1000, gammaP: -0.30, eff: 0.21 }, nModules: 1, tilt: c.tilt, azimuth: o.az, site: o.site, losses: o.losses, lowIrrK: o.lowIrrK, shade: sh });
    const cnt = new Float64Array(NB), sum = new Float64Array(NB); let Edc = 0, th = 0;
    r.hourly.forEach(h => { if (h.pdc <= 0) return; const i = Math.min(NB - 1, Math.floor(h.pdc / BIN)); cnt[i]++; sum[i] += h.pdc; Edc += h.pdc; th += h.pdc * (h.tc - 25); });
    const Y = r.year, shd = Y.globInc > 0 ? 1 - Y.globShd / Y.globInc : 0, el = Y.eNom > 0 ? Y.lShdEl / Y.eNom : 0;
    return { tilt: c.tilt, gcr: c.gcr, cnt, sum, Edc, theta: Edc > 0 ? th / Edc : 0, poa: Y.globInc, ghi: Y.globHor, shade: shd + el, fd: sh ? sh.fd : 0 }; }); }

/* AC energy of 1 kWp DC behind an inverter loaded at DC/AC = r (efficiency curve + clipping at the AC rating 1/r per kWp) */
export function acOf(cell, r, conv) { let E = 0, clip = 0; const lim = 1 / r;
  for (let i = 0; i < NB; i++) { if (!cell.cnt[i]) continue; const p = cell.sum[i] / cell.cnt[i], ac = p * C.convEff(p * r, conv); if (ac > lim) { clip += (ac - lim) * cell.cnt[i]; E += lim * cell.cnt[i]; } else E += ac * cell.cnt[i]; }
  return { E, clip, clipPct: E + clip > 0 ? clip / (E + clip) : 0, invLoss: cell.Edc > 0 ? 1 - (E + clip) / cell.Edc : 0 }; }

export function annuity(i, n) { let pv = 0; for (let t = 1; t <= n; t++) pv += 1 / Math.pow(1 + i, t); return pv; }
export function degFactor(i, n, d) { let pv = 0; for (let t = 1; t <= n; t++) pv += Math.pow(1 - d, t - 1) / Math.pow(1 + i, t); return pv; }

/* utility block: best block size for an AC total (kVA) and LV voltage; cost and transformer losses (same model as utility.js) */
export function blockPick(Sac, vLV, E, aLand, cfg) { const k = cfg || OR_DEF, kT = k.kT || 0.9; let best = null;
  BLOCKS.forEach(b => { const nB = Math.max(1, Math.ceil(Sac / (b * 1000) - 1e-9)), Sb = Sac / nB, tr = TR_STD.find(x => x * kT >= Sb) || TR_STD[TR_STD.length - 1], Ilv = tr * 1000 / (Math.sqrt(3) * (vLV || 400));
    const ok = Ilv <= k.acbMax && tr * kT >= Sb, Lmv = Math.sqrt(Math.max(1, aLand) / nB), cab = nB * Lmv * 3 * (4 + 0.02 * 240), cost = nB * (tr * k.trJDkVA + Ilv * 1.1 * k.lvbJDA + k.stJD) + cab;
    const x = Sb / tr, loss = nB * tr * (0.001 * 8760 + 0.009 * x * x * 1000) / Math.max(1, E), sc = cost * 0.1 + loss * E * 0.06; // rank: yearly cost of capital (~10 %) + lost energy at 60 fils
    const r = { blk: b, nB, tr, Ilv: Math.round(Ilv), ok, cost, loss, load: r1(Sb / (tr * kT) * 100) }; if (!best || (r.ok && !best.ok) || (r.ok === best.ok && sc < best.sc)) best = Object.assign(r, { sc }); });
  return best; }

/* ---------- the solver ----------
   P = { mods: [{ key, name, brand, s (spec), jdW, priced }], invs: [{ key, name, s, jd, priced, conv }], T (design temperatures), cells (prepYield),
         sys: { util, multiRow, ground, vLV }, cons: { acMin, acMax, rMin, rMax, eMin, eMax, land: { nFill, gcrFill, aRef } | null, noShade: { lat, az, tFrom, tTo } | null, budget, nMax },
         econ: OR_DEF + { bosKWp, fixed, fixedNote }, cur: { modKey, invKey, n, ns, k, tilt, gcr } } */
export function solve(P) { const E0 = Object.assign({}, OR_DEF, P.econ || {}), A = annuity(E0.wacc, E0.years), DF = degFactor(E0.wacc, E0.years, E0.deg), K = P.cons, T = P.T;
  const cells = P.cells.map((c, i) => Object.assign(c, { i, gmax: c.gcr && K.noShade ? gcrNoShade(c.tilt, K.noShade.az, K.noShade.lat, K.noShade.tFrom, K.noShade.tTo).gcr : 1 }));
  const ecache = new Map(), convs = []; let tried = 0, feas = 0;
  const eAC = (cell, r, ci) => { const rr = Math.round(r * 100), key = (ci * 1000 + cell.i) * 1000 + rr; let v = ecache.get(key); if (!v) { v = acOf(cell, rr / 100, convs[ci]); ecache.set(key, v); } return v; };
  P.invs.forEach(v => { let ci = convs.findIndex(c => c._k === v.s.maxEff + '|' + v.s.euroEff); if (ci < 0) { convs.push(Object.assign(C.fitConv(v.s.maxEff || 0.98, v.s.euroEff || 0.97), { _k: v.s.maxEff + '|' + v.s.euroEff })); ci = convs.length - 1; } v.ci = ci; });
  const blkC = new Map();
  /* one candidate, fully evaluated (used for the search and for the report) */
  const evalC = (m, v, n, ns, k, cell, full) => { const s = m.s, Pac = v.s.Pac, nStr = n * k, N = nStr * ns, kWp = N * s.Pmax / 1000, kWac = n * Pac, r = kWp / kWac;
    const aM = s.L * s.W, land = K.land ? K.land.nFill * (cell.gcr ? cell.gcr / (K.land.gcrFill || cell.gcr) : 1) * (K.land.aRef / aM) : Infinity, aUsed = cell.gcr ? N * aM / cell.gcr : N * aM;
    const ac = eAC(cell, r, v.ci), kg = (1 + (s.gammaP || -0.3) / 100 * cell.theta) / (1 - 0.30 / 100 * cell.theta);
    const soil = Math.max(0, 20 - cell.tilt) * (E0.soilPerDeg || 0); let E = kWp * ac.E * kg * (1 - soil), blk = null; // flatter modules hold more dust
    if (P.sys.util) { const kk = Math.round(kWac) + '|' + (v.s.Vac || P.sys.vLV || 400); blk = blkC.get(kk); if (!blk) { blk = blockPick(kWac / 0.95, +v.s.Vac || P.sys.vLV || 400, kWac * 2000, aUsed, E0); blkC.set(kk, blk); } E *= 1 - blk.loss; }
    const eDel = K.eCap ? Math.min(E, K.eCap) : E;
    const cMod = N * s.Pmax * m.jdW, cInv = n * v.jd, cStr = nStr * E0.strJD, cBos = kWp * E0.bosKWp * (1 - E0.strucShare + E0.strucShare * (1 + E0.strucPerDeg * (cell.tilt - 20))),
      cSite = P.sys.ground ? aUsed * E0.siteJDm2 : 0, cBlk = blk ? blk.cost : 0, capex = cMod + cInv + cStr + cBos + cSite + cBlk + (E0.fixed || 0);
    const lcoe = (capex + E0.om * capex * A) / (eDel * DF) * 1000; // fils/kWh
    if (!full) return { lcoe, capex, E, N, kWp, kWac, r, land, aUsed };
    const w = S.nsWindow(s, v.s, T), perM = Math.ceil(k / (v.s.nMPPT || 1)), vMax = Math.min(v.s.Vmax, T.vSysMax || 1500);
    const con = [
      { k: 'Voc', name: 'أعلى جهد للسلسلة بالبرد', f: 'Ns × Voc × (1 + βVoc × (Tmin − 25))', v: r1(S.vocAt(s, T.tMin) * ns), lim: '≤ ' + vMax + ' V', ok: S.vocAt(s, T.tMin) * ns <= vMax + 1e-9 },
      { k: 'VmpHot', name: 'أدنى جهد تشغيل بالحر', f: 'Ns × Vmp(T صيف)', v: r1(S.vmpAt(s, T.tSummerOp) * ns), lim: '≥ ' + v.s.VmppMin + ' V', ok: S.vmpAt(s, T.tSummerOp) * ns >= v.s.VmppMin - 1e-9 },
      { k: 'VmpCold', name: 'أعلى جهد تشغيل بالبرد', f: 'Ns × Vmp(T شتاء)', v: r1(S.vmpAt(s, T.tWinterOp) * ns), lim: '≤ ' + v.s.VmppMax + ' V', ok: S.vmpAt(s, T.tWinterOp) * ns <= v.s.VmppMax + 1e-9 },
      { k: 'Isc', name: 'تيار القصر لكل MPPT', f: '⌈k ÷ عدد MPPT⌉ × Isc(70°C)', v: r2(S.iscAt(s, 70) * perM), lim: '≤ ' + v.s.IscMPPT + ' A', ok: perM <= w.npMaxMPPT },
      { k: 'dcac', name: 'نسبة DC/AC', f: 'kWp ÷ kWac', v: r2(r), lim: r2(K.rMin) + ' – ' + r2(K.rMax), ok: r >= K.rMin - 1e-9 && r <= K.rMax + 0.005 },
      { k: 'ac', name: 'قدرة AC (حد الهيئة / اتفاقية الشراء)', f: 'n × Pac', v: r2(kWac), lim: (K.acMin > 0 ? r1(K.acMin) + ' – ' : '≤ ') + (isFinite(K.acMax) ? r1(K.acMax) : '∞') + ' kW', ok: kWac >= K.acMin - 1e-6 && kWac <= K.acMax + 1e-6 } ];
    if (v.s.Pdc) con.push({ k: 'pdc', name: 'أقصى DC للانفيرتر', f: 'kWp ÷ n', v: r2(kWp / n), lim: '≤ ' + v.s.Pdc + ' kW', ok: kWp / n <= v.s.Pdc + 1e-6 });
    if (K.land) con.push({ k: 'land', name: 'الأرض / السطح', f: cell.gcr ? 'N ≤ N_مرسوم × (GCR ÷ GCR_مرسوم) × (مساحة لوح المرسوم ÷ مساحة اللوح)' : 'N ≤ N_مرسوم × (مساحة لوح المرسوم ÷ مساحة اللوح)', v: N, lim: '≤ ' + Math.floor(land) + ' لوح', ok: N <= land + 1e-6 });
    if (cell.gcr && K.noShade) con.push({ k: 'shade', name: 'بدون ظل ' + K.noShade.tFrom + ':00–' + K.noShade.tTo + ':00 يوم 21/12', f: 'GCR ≤ 1 ÷ (cos β + sin β × cos(γs − γa) ÷ tan αs)', v: cell.gcr, lim: '≤ ' + r2(cell.gmax), ok: cell.gcr <= cell.gmax + 1e-9 });
    if (K.eMin > 0 || isFinite(K.eMax)) con.push({ k: 'energy', name: 'الطاقة السنوية المطلوبة', f: 'E = kWp × Y(β, GCR, DC/AC) × kγ', v: Math.round(E), lim: Math.round(K.eMin) + ' – ' + (isFinite(K.eMax) ? Math.round(K.eMax) : '∞') + ' kWh', ok: E >= K.eMin - 1e-6 && E <= K.eMax + 1e-6 });
    if (K.budget > 0) con.push({ k: 'budget', name: 'الميزانية', f: 'CAPEX', v: Math.round(capex), lim: '≤ ' + Math.round(K.budget) + ' JD', ok: capex <= K.budget + 1e-6 });
    if (blk) con.push({ k: 'lvb', name: 'تيار لوحة الجهد المنخفض بالبلوك', f: 'S_محول ÷ (√3 × V_LV)', v: blk.Ilv, lim: '≤ ' + E0.acbMax + ' A (أكبر ACB)', ok: blk.ok });
    const chk = S.check(s, v.s, n, ns, k, Object.assign({}, T, { dcMax: K.rMax }));
    return { mod: m, inv: v, n, ns, k, nStr, N, kWp: r2(kWp), kWac: r2(kWac), r: r2(r), tilt: cell.tilt, gcr: cell.gcr, gmax: cell.gmax, aUsed: Math.round(aUsed), land: isFinite(land) ? Math.floor(land) : null,
      yld: { soil: r2(soil * 100), poa: Math.round(cell.poa), ghi: Math.round(cell.ghi), Ydc: Math.round(cell.Edc), shade: r2(cell.shade * 100), fd: r2(cell.fd * 100), clip: r2(ac.clipPct * 100), inv: r2(ac.invLoss * 100), kg: Math.round(kg * 10000) / 10000, theta: r1(cell.theta), Yac: Math.round(ac.E), blkLoss: blk ? r2(blk.loss * 100) : 0 },
      E: Math.round(E), eDel: Math.round(eDel), Ysp: Math.round(E / kWp), blk,
      cost: { mod: Math.round(cMod), inv: Math.round(cInv), str: Math.round(cStr), bos: Math.round(cBos), site: Math.round(cSite), blk: Math.round(cBlk), fixed: Math.round(E0.fixed || 0), capex: Math.round(capex), om: Math.round(E0.om * capex) },
      lcoe: r2(lcoe), A: Math.round(A * 1000) / 1000, DF: Math.round(DF * 1000) / 1000, con, ok: con.every(c => c.ok) && chk.ok, chk }; };

  /* exhaustive enumeration with feasibility cuts */
  const best = new Map(); // best per (module, inverter) pair
  P.mods.forEach(m => { const s = m.s; if (!(s.Pmax > 0 && s.Voc > 0 && s.Isc > 0)) return;
    P.invs.forEach(v => { const w = S.nsWindow(s, v.s, T); if (w.nsMin > w.nsMax || w.npMaxMPPT < 1 || !(v.s.Pac > 0) || (K.pacMin && v.s.Pac < K.pacMin)) return;
      let nLo = Math.max(1, Math.ceil(K.acMin / v.s.Pac - 1e-9)), nHi = Math.min(v.nMax || Infinity, K.nMax || 10, Math.floor(K.acMax / v.s.Pac + 1e-9)); if (nHi < nLo) return;
      const ns_ = []; for (let n = nLo; n <= nHi; n++) ns_.push(n); // every feasible inverter count (no truncation: the search stays exhaustive)
      const kMax = w.npMaxMPPT * (v.s.nMPPT || 1);
      ns_.forEach(n => { for (let ns = w.nsMin; ns <= w.nsMax; ns++) for (let k = 1; k <= kMax; k++) {
        const kWp = n * k * ns * s.Pmax / 1000, r = kWp / (n * v.s.Pac); if (r < K.rMin - 1e-9) continue; if (r > K.rMax + 0.005) break;
        if (v.s.Pdc && kWp / n > v.s.Pdc + 1e-6) break;
        cells.forEach(cell => { if (cell.baseOnly) return; /* below the minimum tilt: only for the current design's baseline */ tried++; if (cell.gcr && cell.gcr > cell.gmax + 1e-9) return;
          const x = evalC(m, v, n, ns, k, cell, false); if (x.N > x.land + 1e-6) return; if (x.E < K.eMin - 1e-6 || x.E > K.eMax + 1e-6) return; if (K.budget > 0 && x.capex > K.budget) return;
          feas++; const key = m.key + '|' + v.key, b = best.get(key); if (!b || x.lcoe < b.lcoe) best.set(key, { lcoe: x.lcoe, m, v, n, ns, k, cell }); }); } }); }); });
  const pairs = [...best.values()].sort((a, b) => a.lcoe - b.lcoe), top = [];
  /* top 3 that really differ: another inverter or another module maker than the ones already shown; each must pass the tool's own string check */
  for (const p of pairs) { if (top.length >= 3) break; if (top.some(t => t.inv.key === p.v.key && t.mod.brand === p.m.brand)) continue;
    const x = evalC(p.m, p.v, p.n, p.ns, p.k, p.cell, true); if (x.ok) top.push(x); }
  let base = null; if (P.cur) { const m = P.mods.find(x => x.key === P.cur.modKey) || P.curMod, v = P.invs.find(x => x.key === P.cur.invKey) || P.curInv;
    if (m && v) { if (v.ci == null) { convs.push(Object.assign(C.fitConv(v.s.maxEff || 0.98, v.s.euroEff || 0.97), { _k: 'cur' })); v.ci = convs.length - 1; }
      const cell = P.cur.cell != null ? cells[P.cur.cell] : null; if (cell && P.cur.n && P.cur.ns && P.cur.k) try { base = evalC(m, v, P.cur.n, P.cur.ns, P.cur.k, cell, true); } catch (e) { base = null; } } }
  return { top, base, tried, feas, pairs: pairs.length, nMods: P.mods.length, nInvs: P.invs.length, nCells: cells.length, econ: E0, cons: K, sys: P.sys }; }
