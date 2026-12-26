/* Operations research, phase 2 — Sanam PV.
   1) economic cable section per run (Kelvin's law, IEC 60287-3-2) + best station position per block (weighted median, L-shaped routes)
   2) battery size + hourly charge/discharge schedule (dynamic programming over the state of charge, 8760 h)
   3) execution schedule: crews over blocks in parallel (resource-constrained list scheduling, critical-path priority) + material need-by dates
   4) zero export: the most profitable PV size with hourly export limiting (curtailment)
   All prices here are estimates (JD, Jordan, Dec 2026) and are marked as such until the price list replaces them. */
import { annuity, degFactor } from './orsolve';

const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100, r0 = x => Math.round(x);
export const OR2_DEF = {
  wacc: 0.08, years: 25, deg: 0.005,
  rhoCu: 0.0193, rhoAl: 0.0317,        // Ω·mm²/m at ~50 °C: the losses that count are weighted by I², i.e. sunny hours, when a cable sized for economy runs far below its
                                       // thermal limit (≈ ambient 35 °C + 10–15 K), not at its 70/90 °C rating. IEC 60228 at 20 °C: Cu 0.01724 × (1 + 0.00393 × 30), Al 0.02826 × (1 + 0.00403 × 30)
  flat: 0.03,                          // a bigger section must beat the smaller one by more than 3 % of the life cost (flat optimum, estimated prices)
  val: 0.06,                           // JD per kWh lost (estimate: PPA / avoided tariff)
  impJD: 0.12, expJD: 0, genJD: 0.35,  // grid import JD/kWh (estimate), export credit, diesel generator kWh (off-grid unmet energy)
  peak: [17, 23], peakK: 1,            // time-of-use peak hours and price factor (1 = flat tariff)
  batJDkWh: 190, batLife: 12, batRte: 0.95, socMin: 0.1, socMax: 0.96
};
export const SEC = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300, 400, 500, 630];
/* cable price per conductor-metre (estimates, same as utility.js / elec.js): Cu 0.25 + 0.075 × mm², Al MV 4/3 + 0.0067 × mm² per core (≈ 4 + 0.02 × mm² for 3 cores) */
export function cabJDm(A, mat, k) { if (k === 'mv' || mat === 'Al') return (4 + 0.02 * A) / 3; return 0.25 + 0.075 * A; }

/* ---------- 1) economic cable section ----------
   run: { id, k (str|dc|lv|ac|mv), L (m, one way), A (mm², thermal/ΔV minimum), np (parallel), cores (current-carrying conductors per circuit), I (A at full output), mat, n (identical runs) }
   tau: equivalent full-load hours of I² over a year (Σ (I_h / I_full)²), from the hourly simulation */
export function econCables(runs, o) { const E = Object.assign({}, OR2_DEF, o || {}), DF = degFactor(E.wacc, E.years, 0) /* losses fall a little with degradation; ignored (conservative) */;
  const rows = runs.map(r => { const rho = r.mat === 'Al' || r.k === 'mv' ? E.rhoAl : E.rhoCu, tau = r.ac ? E.tauAC : E.tauDC, n = r.n || 1;
    const f = A => { const cap = cabJDm(A, r.mat, r.k) * r.L * r.cores * r.np * n, W = r.cores * Math.pow(r.I / r.np, 2) * rho * r.L / A * r.np * n, kWh = W * tau / 1000, pv = kWh * E.val * DF;
      return { A, cap, W, kWh, pv, tot: cap + pv }; };
    const amax = r.Amax || (r.k === 'str' ? (E.strMax || 6) : r.k === 'dc' ? 240 : 630) /* terminal limit: MC4 takes 2.5–6 mm², a small inverter's AC terminal ~10–16 mm² */, cand = SEC.filter(A => A >= r.A && A <= amax).map(f), cur = f(r.A); let opt = cur; cand.forEach(x => { if (x.tot < opt.tot - 1e-9) opt = x; });
    /* the optimum of Kelvin's curve is flat and the prices are estimates: take the SMALLEST section whose life cost is within E.flat (3 %) of the optimum, so a cable is only made bigger when it clearly pays */
    const best = [cur].concat(cand).filter(x => x.A >= r.A).sort((a, b) => a.A - b.A).find(x => x.tot <= opt.tot * (1 + E.flat)) || opt;
    return { id: r.id, k: r.k, name: r.name, n, L: r1(r.L), np: r.np, cores: r.cores, I: r2(r.I), A0: r.A, A: best.A, amax, cur, best, save: cur.tot - best.tot, rho, tau }; });
  const by = {}; rows.forEach(x => { const g = by[x.k] = by[x.k] || { k: x.k, name: x.name, runs: 0, up: 0, cap0: 0, cap1: 0, pv0: 0, pv1: 0, kWh0: 0, kWh1: 0, secs: {} };
    g.runs += x.n; if (x.A !== x.A0) { g.up += x.n; const key = x.A0 + '→' + x.A; g.secs[key] = (g.secs[key] || 0) + x.n; } g.cap0 += x.cur.cap; g.cap1 += x.best.cap; g.pv0 += x.cur.pv; g.pv1 += x.best.pv; g.kWh0 += x.cur.kWh; g.kWh1 += x.best.kWh; });
  const G = Object.values(by).map(g => Object.assign(g, { save: Math.max(0, r2(g.cap0 + g.pv0 - g.cap1 - g.pv1)) })); // ≥ 0 by construction (the current section is always a candidate); the max only drops float noise
  return { rows, groups: G, save: G.reduce((a, g) => a + g.save, 0), dCap: G.reduce((a, g) => a + g.cap1 - g.cap0, 0), dKWh: G.reduce((a, g) => a + g.kWh0 - g.kWh1, 0), DF: r2(DF), E }; }

/* ---------- 1b) station position per block: minimise Σ wᵢ × (|xᵢ − x| + |yᵢ − y|) (L-shaped routes) → weighted median of x and of y separately ---------- */
export function wMedian(pts) { const s = pts.slice().sort((a, b) => a.v - b.v), W = s.reduce((a, p) => a + p.w, 0); let c = 0; for (const p of s) { c += p.w; if (c >= W / 2) return p.v; } return s.length ? s[s.length - 1].v : 0; }
export function placeStations(blocks, pts) { // blocks: [{ b, p:[x,y] }], pts: [{ b, p:[x,y], w (JD per metre of route) }]
  return blocks.map(B => { const P = pts.filter(q => q.b === B.b); if (!P.length) return null; const x = wMedian(P.map(q => ({ v: q.p[0], w: q.w }))), y = wMedian(P.map(q => ({ v: q.p[1], w: q.w })));
    const cost = (X, Y) => P.reduce((a, q) => a + q.w * (Math.abs(q.p[0] - X) + Math.abs(q.p[1] - Y)), 0), c0 = cost(B.p[0], B.p[1]), c1 = cost(x, y);
    return { b: B.b, p0: B.p.map(r1), p1: [r1(x), r1(y)], move: r1(Math.abs(x - B.p[0]) + Math.abs(y - B.p[1])), c0: r0(c0), c1: r0(c1), save: r0(c0 - c1), n: P.length }; }).filter(Boolean); }

/* ---------- 2) battery: hourly dispatch by dynamic programming, then the size with the lowest yearly cost ----------
   pv[h], load[h] kW (AC, 8760); price[h] JD/kWh import; exp JD/kWh export credit (0 = zero export); mode 'hybrid' | 'offgrid'
   State: energy in the battery (S levels between socMin and socMax). Each hour: charge only from PV surplus, discharge to the load (no grid arbitrage),
   power ≤ pB kW, round-trip efficiency split √RTE in / √RTE out. Cost of an hour: import × price − export × exp (+ unmet × generator price off-grid).
   DP backwards over the year gives the exact optimum on the grid of states (Bellman). */
export function dispatch(pv, load, price, o) { const H = pv.length, C = o.kWh, mode = o.mode || 'hybrid', ex = o.exp || 0, gen = o.gen || 0.35;
  if (!(C > 0)) { let imp = 0, exp = 0, cost = 0, un = 0; for (let h = 0; h < H; h++) { const n = pv[h] - load[h]; if (n >= 0) { if (mode === 'hybrid') { exp += n; cost -= n * ex; } } else { if (mode === 'hybrid') { imp -= n; cost -= n * price[h]; } else { un -= n; cost -= n * gen; } } }
    return { cost, imp, exp, unmet: un, thr: 0, soc: null }; }
  const S = o.S || 40, eMin = C * (o.socMin != null ? o.socMin : 0.1), eMax = C * (o.socMax != null ? o.socMax : 0.96), dE = (eMax - eMin) / S, ec = Math.sqrt(o.rte || 0.95), pB = o.pB || C * 0.5, kMax = Math.max(0, Math.floor(pB / dE + 1e-9)); // only steps whose power fits; none fits → the bank just holds its charge
  const V = new Float64Array((S + 1) * (H + 1)), A = new Int16Array((S + 1) * H); // value-to-go, chosen next state
  const step = (h, s, t) => { const n = pv[h] - load[h], de = (t - s) * dE; let c = 0; // de > 0 charge (battery gains de, PV gives de/ec); de < 0 discharge (load gets −de × ec)
    if (de > 0) { const need = de / ec; if (need > pB + 1e-9 || need > Math.max(0, n) + 1e-9) return Infinity; /* charge power drawn from PV ≤ pB */ const left = n - need; if (left > 0) c -= mode === 'hybrid' ? left * ex : 0; return c; }
    const give = -de * ec, bal = n + give; if (give > pB + 1e-9) return Infinity; /* discharge power delivered ≤ pB */ if (bal >= 0) { if (de < 0 && n >= 0) return Infinity; /* never discharge into a surplus */ if (mode === 'hybrid') c -= bal * ex; return c; }
    return mode === 'hybrid' ? -bal * price[h] : -bal * gen; };
  for (let h = H - 1; h >= 0; h--) for (let s = 0; s <= S; s++) { let best = Infinity, bt = s;
    for (let t = Math.max(0, s - kMax); t <= Math.min(S, s + kMax); t++) { const c = step(h, s, t); if (c === Infinity) continue; const v = c + V[(h + 1) * (S + 1) + t]; if (v < best - 1e-12) { best = v; bt = t; } }
    V[h * (S + 1) + s] = best; A[h * (S + 1) + s] = bt; }
  let s = Math.round(S / 2); const soc = new Float32Array(H + 1), ch = new Float32Array(H), dis = new Float32Array(H); soc[0] = eMin + s * dE; let imp = 0, exp = 0, un = 0, thr = 0, cost = 0;
  for (let h = 0; h < H; h++) { const t = A[h * (S + 1) + s], de = (t - s) * dE, n = pv[h] - load[h]; cost += step(h, s, t);
    if (de > 0) { ch[h] = de / ec; const left = n - de / ec; if (left > 0 && mode === 'hybrid') exp += left; thr += de; }
    else { const give = -de * ec; dis[h] = give; thr += -de; const bal = n + give; if (bal >= 0) { if (mode === 'hybrid') exp += bal; } else if (mode === 'hybrid') imp -= bal; else un -= bal; }
    s = t; soc[h + 1] = eMin + s * dE; }
  return { cost, imp, exp, unmet: un, thr, soc, ch, dis, eMin, eMax, C }; }

export function battOpt(pv, load, price, o) { const E = Object.assign({}, OR2_DEF, o || {}), unit = E.unitKWh, nMax = E.nMax || 16, step = E.step || 1, rows = [], A = annuity(E.wacc, E.batLife);
  const base = dispatch(pv, load, price, Object.assign({}, E, { kWh: 0 }));
  for (let n = 0; n <= nMax; n += step) { const kWh = n * unit, pB = Math.min(E.pInv || Infinity, n * (E.unitKW || unit * 0.5)), d = n ? dispatch(pv, load, price, Object.assign({}, E, { kWh, pB, S: E.S || 40 })) : base;
    const capex = n * E.unitJD, yr = capex / A, tot = yr + d.cost, cycles = kWh > 0 ? d.thr / 2 / (kWh * (E.socMax - E.socMin)) : 0;
    rows.push({ n, kWh: r1(kWh), pB: r1(pB), capex: r0(capex), yr: r0(yr), op: r0(d.cost), tot: r0(tot), imp: r0(d.imp), exp: r0(d.exp), unmet: r0(d.unmet), cycles: r0(cycles), d: n ? d : null, save: r0(base.cost - d.cost) }); }
  const okL = E.mode === 'offgrid' && E.unmetMax != null ? rows.filter(r => r.unmet <= E.unmetMax) : rows, best = (okL.length ? okL : rows).reduce((a, r) => r.tot < a.tot ? r : a);
  return { rows, best, base: rows[0], A: r2(A), E }; }

/* a typical day of the schedule (hour by hour) */
export function dayOf(d, pv, load, doy) { if (!d || !d.soc) return null; const h0 = doy * 24, out = [];
  for (let h = 0; h < 24; h++) { const i = h0 + h; out.push({ h, pv: r2(pv[i]), load: r2(load[i]), ch: r2(d.ch[i]), dis: r2(d.dis[i]), soc: r1(d.soc[i + 1] / d.C * 100) }); } return out; }

/* ---------- 3) execution schedule (resource-constrained, crews over blocks) ----------
   phases: [{ name, days (with one crew, whole site), kind: 'start'|'block'|'end'|'par' }]; nB blocks; C crews. Each block repeats the chain of 'block' phases with days / nB;
   'par' phases (MV trenches, stations) run per block in parallel with the chain after the start; 'end' after every block. List scheduling: when a crew is free it takes
   the ready task with the longest remaining path (critical-path priority rule). Lower bound = max(longest chain, total work ÷ C): the gap shows how close it is to the best possible. */
export function schedule(phases, nB, C, lead) { nB = Math.max(1, nB | 0); C = Math.max(1, C | 0); const T = [], id = (b, i) => b + ':' + i;
  const st = phases.filter(p => p.kind === 'start'), en = phases.filter(p => p.kind === 'end'), ch = phases.filter(p => p.kind === 'block'), par = phases.filter(p => p.kind === 'par');
  st.forEach((p, i) => T.push({ id: 'S' + i, name: p.name, b: null, dur: p.days, pre: i ? ['S' + (i - 1)] : [], ph: p.name }));
  const s0 = st.length ? ['S' + (st.length - 1)] : [];
  for (let b = 0; b < nB; b++) { ch.forEach((p, i) => T.push({ id: id(b, i), name: p.name, b, dur: Math.max(0.5, Math.ceil(p.days / nB * 2) / 2), pre: i ? [id(b, i - 1)] : s0.slice(), ph: p.name }));
    par.forEach((p, j) => T.push({ id: id(b, 'p' + j), name: p.name, b, dur: Math.max(0.5, Math.ceil(p.days / nB * 2) / 2), pre: s0.slice(), ph: p.name })); }
  const lastOf = b => [ch.length ? id(b, ch.length - 1) : null].concat(par.map((p, j) => id(b, 'p' + j))).filter(Boolean);
  en.forEach((p, i) => T.push({ id: 'E' + i, name: p.name, b: null, dur: p.days, pre: i ? ['E' + (i - 1)] : [].concat(...Array.from({ length: nB }, (_, b) => lastOf(b))), ph: p.name }));
  const M = new Map(T.map(t => [t.id, t])), succ = new Map(T.map(t => [t.id, []])); T.forEach(t => t.pre.forEach(p => succ.get(p).push(t.id)));
  const tail = new Map(); const tl = t => { if (tail.has(t.id)) return tail.get(t.id); const v = t.dur + Math.max(0, ...succ.get(t.id).map(s => tl(M.get(s)))); tail.set(t.id, v); return v; }; T.forEach(tl);
  /* earliest start without the crew limit = critical path (CPM) */
  const es = new Map(); const ef = t => { if (es.has(t.id)) return es.get(t.id) + t.dur; const s = Math.max(0, ...t.pre.map(p => ef(M.get(p)))); es.set(t.id, s); return s + t.dur; };
  const cpm = Math.max(...T.map(ef)), work = T.reduce((a, t) => a + t.dur, 0), LB = Math.max(cpm, work / C);
  /* list scheduling with C crews */
  const done = new Map(), crews = new Array(C).fill(0); let left = T.slice(); const S = [];
  while (left.length) { const ready = left.filter(t => t.pre.every(p => done.has(p))); ready.sort((a, b) => tl(b) - tl(a));
    const t = ready[0], rel = Math.max(0, ...t.pre.map(p => done.get(p))); let k = 0; for (let i = 1; i < C; i++) if (Math.max(crews[i], rel) < Math.max(crews[k], rel)) k = i;
    const s = Math.max(crews[k], rel); crews[k] = s + t.dur; done.set(t.id, s + t.dur); S.push(Object.assign({}, t, { s, e: s + t.dur, crew: k + 1 })); left = left.filter(x => x !== t); }
  const span = Math.max(...S.map(t => t.e)), seq = phases.reduce((a, p) => a + p.days, 0);
  /* critical chain of the schedule: walk back from the last task through the predecessor or crew hand-over that set each start */
  const crit = []; let cur = S.reduce((a, t) => t.e > a.e ? t : a); while (cur) { crit.unshift(cur.id); const s = cur.s; cur = S.find(x => Math.abs(x.e - s) < 1e-9 && (cur.pre.includes(x.id) || x.crew === cur.crew)) || null; if (s <= 0) break; }
  /* materials: needed on the first day of the first task that uses them, ordered lead days earlier */
  const need = (lead || []).map(m => { const f = S.filter(t => m.re.test(t.ph)); if (!f.length) return null; const d = Math.min(...f.map(t => t.s)); return { name: m.name, day: d, order: d - m.lead, lead: m.lead }; }).filter(Boolean);
  return { tasks: S, span: r1(span), seq: r1(seq), cpm: r1(cpm), work: r1(work), LB: r1(LB), gap: r1((span / LB - 1) * 100), C, nB, crit, need }; }

/* working days → calendar date (Friday off; Jordan) */
export function workDate(start, wd) { const d = new Date(start); let n = Math.ceil(wd); while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 5) n--; } return d.toISOString().slice(0, 10); }

/* ---------- 4) zero export: the PV size with the highest net present value ----------
   pv1[h] AC kW per 1 kWp; load[h] kW. With an export limiter the inverter output follows the load hour by hour: used(h) = min(P × pv1[h], load[h]), the rest is curtailed.
   NPV(P) = Σ used × price × DF − CAPEX(P) × (1 + O&M × PVF) */
export function zeroExport(pv1, load, o) { const E = Object.assign({ om: 0.015 }, OR2_DEF, o || {}), DF = degFactor(E.wacc, E.years, E.deg), PVF = annuity(E.wacc, E.years), rows = [];
  const Eload = load.reduce((a, x) => a + x, 0), Y = pv1.reduce((a, x) => a + x, 0), Pmax = E.Pmax || Math.max(1, 2 * Math.max(...load)), step = E.step || Math.max(0.5, Pmax / 60);
  for (let P = step; P <= Pmax + 1e-9; P += step) { let used = 0; for (let h = 0; h < pv1.length; h++) used += Math.min(P * pv1[h], load[h]);
    const prod = P * Y, capex = E.capex(P), npv = used * E.price * DF - capex * (1 + E.om * PVF), lcoe = capex * (1 + E.om * PVF) / Math.max(1, used * DF) * 1000;
    rows.push({ P: r2(P), prod: r0(prod), used: r0(used), curt: r1((1 - used / Math.max(1, prod)) * 100), cover: r1(used / Math.max(1, Eload) * 100), capex: r0(capex), npv: r0(npv), lcoe: r2(lcoe) }); }
  const best = rows.reduce((a, r) => r.npv > a.npv ? r : a, rows[0]), last = rows.filter(r => r.npv > 0).pop() || null;
  return { rows, best, last, Eload: r0(Eload), Y: r0(Y), DF: r2(DF), PVF: r2(PVF), E }; }
/* ---------- 4) best PV size for the chosen grid scheme (REG 58/2024): the size with the highest NPV, each scheme valued its own way ----------
   zero     export limiter: used(h) = min(P × pv1[h], load[h]); the rest is curtailed                                  (art.6/ب)
   netOn    on-site net metering: imports and exports netted per month and tariff period (E.mon 0–11, E.per 1–3 per hour, as the bill),
            a period's surplus paid at the buy-back price                                                              (art.5)
   netOff   off-site net value (wheeling): every PV kWh pays the wheeling charge; it reaches the client's meter less the line loss,
            then netted the same way                                                                                   (art.4, table 1)
   sellAll  export all: every kWh sold at the sale price                                                                   (art.7)
   The grid fee (table 4, JD per kW AC per month) is paid by every scheme except export all (art.9/أ). P never passes Pmax (roof / scheme cap). */
export function sizeOpt(pv1, load, o) { const E = Object.assign({ om: 0.015, mode: 'zero', bb: 0, sell: 0, wheel: 0, loss: 0, fee: 0, dcac: 1.2 }, OR2_DEF, o || {}), DF = degFactor(E.wacc, E.years, E.deg), PVF = annuity(E.wacc, E.years), rows = [], md = E.mode;
  const Eload = load ? load.reduce((a, x) => a + x, 0) : 0, Y = pv1.reduce((a, x) => a + x, 0), mon = E.mon || null, per = E.per || null, Pmax = E.Pmax || Math.max(1, 2 * Math.max(...(load || [1]))), step = E.step || Math.max(0.5, Pmax / 60);
  for (let P = step; P <= Pmax + 1e-9; P += step) { const prod = P * Y; let used = 0, val = 0, sur = 0;
    if (md === 'sellAll') { used = 0; val = prod * E.sell; }
    else if (md === 'netOn' || md === 'netOff') { // settled like the bill (J.netValueYear): imports and exports netted per month and per tariff period; a period's surplus is paid at buy-back
      const imp = new Float64Array(48), exp = new Float64Array(48), off = md === 'netOff';
      for (let h = 0; h < pv1.length; h++) { const k = (mon ? mon[h] : 0) * 4 + (per ? per[h] : 1), p = P * pv1[h], L = load[h]; if (off) { imp[k] += L; exp[k] += p * (1 - E.loss); } else if (L >= p) imp[k] += L - p; else exp[k] += p - L; }
      let netImp = 0; for (let k = 0; k < 48; k++) { const d = imp[k] - exp[k]; if (d >= 0) netImp += d; else sur += -d; }
      used = Eload - netImp; val = used * E.price + sur * E.bb - (off ? prod * E.wheel : 0); } // off-site: the wheeling charge is paid on every PV kWh carried, before the line loss
    else { for (let h = 0; h < pv1.length; h++) used += Math.min(P * pv1[h], load[h]); val = used * E.price; }
    const feeY = md === 'sellAll' ? 0 : E.fee * P / E.dcac * 12, capex = E.capex(P), npv = val * DF - feeY * PVF - capex * (1 + E.om * PVF), base = md === 'sellAll' ? prod : used + sur, lcoe = (capex * (1 + E.om * PVF) + feeY * PVF) / Math.max(1, base * DF) * 1000;
    rows.push({ P: r2(P), prod: r0(prod), used: r0(used), sur: r0(sur), curt: md === 'zero' ? r1((1 - used / Math.max(1, prod)) * 100) : 0, cover: r1(used / Math.max(1, Eload) * 100), capex: r0(capex), fee: r0(feeY), val: r0(val), npv: r0(npv), lcoe: r2(lcoe) }); }
  const best = rows.reduce((a, r) => r.npv > a.npv ? r : a, rows[0]), last = rows.filter(r => r.npv > 0).pop() || null;
  return { rows, best, last, Eload: r0(Eload), Y: r0(Y), DF: r2(DF), PVF: r2(PVF), E, mode: md }; }
export function limiterDay(pv1, load, P, doy) { const out = []; for (let h = 0; h < 24; h++) { const i = doy * 24 + h, p = P * pv1[i]; out.push({ h, pv: r2(p), load: r2(load[i]), set: r2(Math.min(p, load[i])), curt: r2(Math.max(0, p - load[i])) }); } return out; }
