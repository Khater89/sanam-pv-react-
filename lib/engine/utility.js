/* Sanam PV — utility-scale (ground, MW) plant: blocks, combiner boxes, DC/AC trenches, inverter/MV stations, MV feeders,
   main 33 kV switchgear and the grid connection (33 kV to the utility substation, or an own 33/132 kV substation).
   How the large Jordanian plants are built (public sources):
   - Shams Ma'an 52.5 MW (2016): ABB 800 kVA inverters, 3 × 33 kV feeders ~20 km to the NEPCO substation shared with other plants,
     33 kV GIS switchgear in a prefabricated e-house, 2 MVAr STATCOM (ABB press release; PV-Tech project briefing).
   - Baynouna 200 MW (2020): single-axis trackers, ~39 inverter stations, own 33/132 kV substation, 132 kV line ~10 km to NEPCO, 600 ha (IFC ESRS 39339).
   - Quweira 103 MWp (2018): 328,320 Jinko modules, Ingeteam inverter stations, fixed + tracker structures (PV-Tech).
   - MEMR IRPP template for PV: 33/132 kV plant substation with two transformers each able to evacuate the full output, PF 0.95,
     inner MV cabling underground in trenches/channels, equipment design ambient 50 °C, inverters IP65 (§3.2–3.4).
   Numbers that are practice, not a standard (editable): strings per combiner 16–24, block 2.5–6.3 MVA, roads 4–6 m, DC trench 0.8 m, MV trench 1.0 m. */
import * as DR from './derate';

const RHO_CU = 0.0214, RHO_AL = 0.0350; // Ω·mm²/m at ~60–70 °C
const TR = [630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300]; // kVA, IEC 60076 preferred LV/MV transformer ratings
const HVTR = [20, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250]; // MVA, 33/132 kV
const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;
const pick = (arr, v) => arr.find(x => x >= v - 1e-9) || arr[arr.length - 1];
const lk = (T, A) => (T.find(r => r[0] === A) || T[T.length - 1])[1];

export const DEF_UT = { topo: 'central', cbIn: 20, blockMVA: 3.15, mvKV: 33, feederMVA: 15, grid: 'auto', pocKm: 5, road: 6, roadEvery: 120, roadRows: 0, pf: 0.95, dvMain: 1, dvMV: 1.5, vLV: 800 };

/* sizes a buried run: the smallest section (and parallel runs, up to maxPar) whose derated rating ≥ I and whose drop ≤ dvMax */
function sizeRun(table, k, I, dvFn, dvMax, maxPar) { for (let np = 1; np <= (maxPar || 4); np++) for (const [A, I0] of table) if (I0 * k * np >= I && dvFn(A, np) <= dvMax) return { A, np, Iz: I0 * k * np, dv: dvFn(A, np) };
  const L = table[table.length - 1]; return { A: L[0], np: maxPar || 4, Iz: L[1] * k * (maxPar || 4), dv: dvFn(L[0], maxPar || 4), over: true }; }

/* o: { Y, toW, ns, nstr, nInv, m: {Isc, Imp, Vmp}, Pac (kW per inverter), kWp, poc: [x, y] world (grid point), U: DEF_UT overrides, P: derating overrides } */
export function plan(o) { const U = Object.assign({}, DEF_UT, o.U || {}), Y = o.Y, P = o.P || {}; if (!Y || !Y.n || !o.ns || !o.nstr || !o.nInv || !o.Pac) return null;
  const F = Y.F, toW = o.toW, fr = p => [p[0] * F.u[0] + p[1] * F.u[1], p[0] * F.f[0] + p[1] * F.f[1]], wd = (u, v) => toW(F, u, v);
  const g = (Y.S - Y.nr * Y.mS) / Math.max(1, Y.nr - 1), cb = Math.cos(Y.b), mods = [];
  Y.tables.forEach(t => t.mods.forEach(m => { const a = m.j * (Y.mS + (Y.nr > 1 ? g : 0)) * cb + Y.mS * cb / 2; mods[m.idx] = { u: (m.u0 + m.u1) / 2, v: t.vF - a, back: t.vF - Y.D, vF: t.vF }; }));
  const nS = Math.min(o.nstr * o.nInv, Math.floor(Y.n / o.ns)); if (!nS) return null;
  const str = []; for (let k = 0; k < nS; k++) { const ms = mods.slice(k * o.ns, (k + 1) * o.ns).filter(Boolean); if (!ms.length) break;
    str.push({ k, u: ms.reduce((a, q) => a + q.u, 0) / ms.length, v: ms.reduce((a, q) => a + q.v, 0) / ms.length, back: Math.min(...ms.map(q => q.back)), uw: Math.max(...ms.map(q => q.u)) - Math.min(...ms.map(q => q.u)) + Y.mU }); }
  /* blocks are areas, not rows: the strings are taken field by field (between two roads), top to bottom, so a block, its combiners and its inverters
     sit together and the station stands on the road next to them */
  const uMin = Math.min(...str.map(s => s.u)), colW = (Y.roads || []).length ? U.roadEvery + U.road : Math.max(60, U.roadEvery), sw = str.reduce((a, s) => a + s.uw, 0) / str.length;
  const nI0 = Math.min(o.nInv, Math.ceil(str.length / o.nstr)), perB00 = Math.max(1, Math.floor(U.blockMVA * 1000 * U.pf / o.Pac + 1e-9)), nB0 = Math.ceil(nI0 / perB00), perB0x = Math.ceil(nI0 / nB0), sPerB = perB0x * o.nstr;
  const ord = str.slice().sort((a, b) => Math.floor((a.u - uMin) / colW) - Math.floor((b.u - uMin) / colW) || b.v - a.v || a.u - b.u);
  for (let b = 0; b * sPerB < ord.length; b++) { const ss = ord.slice(b * sPerB, (b + 1) * sPerB), u0 = Math.min(...ss.map(x => x.u)), cw2 = Math.max(sw, sw * U.cbIn / 4); // a combiner takes about cbIn/4 strings from each of ~4 rows
    ss.sort((a, c) => Math.floor((a.u - u0) / cw2) - Math.floor((c.u - u0) / cw2) || c.v - a.v || a.u - c.u).forEach((x, i) => { x.blk = b; x.bkt = Math.floor((x.u - u0) / cw2); x.inv = b * perB0x + Math.floor(i / o.nstr); x.ord = b * sPerB + i; }); }
  str.sort((a, b) => a.ord - b.ord);
  const roads = (Y.roads || []).map(b => (b[0] + b[1]) / 2), uRoad = u => roads.length ? roads.reduce((a, x) => Math.abs(x - u) < Math.abs(a - u) ? x : a, roads[0]) : null;
  const vAll = str.map(s => s.v), vTop = Math.max(...vAll) + Y.D, vBot = Math.min(...str.map(s => s.back));
  const gap = Math.max(0.5, (Y.pitch || Y.D) - Y.D), inGap = s => s.back - Math.min(gap / 2, 0.7); // in the corridor behind the row the strings sit on
  // ---------- inverters → blocks (MV stations) ----------
  const nInv = nI0, nB = nB0, perB = perB0x;
  const kVAblk = Math.min(perB, nInv) * o.Pac / U.pf, trKVA = pick(TR, kVAblk);
  const invs = []; for (let i = 0; i < nInv; i++) { const ss = str.filter(s => s.inv === i); if (!ss.length) continue; invs.push({ i, b: ss[0].blk, ss, u: ss.reduce((a, s) => a + s.u, 0) / ss.length, v: inGap(ss[Math.floor(ss.length / 2)]) }); }
  // ---------- combiner boxes (central topology): consecutive strings of one inverter, cbIn at most, balanced ----------
  const cbs = []; if (U.topo === 'central') { const grp = {}; str.forEach(x => { const kk = x.blk + ':' + x.bkt; (grp[kk] = grp[kk] || []).push(x); }); // one area of a block → its combiners (the central inverters in the station take them all)
    Object.values(grp).forEach(gs => { gs.sort((a, c) => c.v - a.v || a.u - c.u); const n = Math.ceil(gs.length / U.cbIn), per = Math.ceil(gs.length / n);
      for (let q = 0; q < n; q++) { const ss = gs.slice(q * per, (q + 1) * per); if (!ss.length) continue; const mid = ss[Math.floor(ss.length / 2)];
        cbs.push({ id: cbs.length + 1, inv: mid.inv, b: mid.blk, ss, u: ss.reduce((a, x) => a + x.u, 0) / ss.length, v: inGap(mid) }); } }); }
  const feeders0 = U.topo === 'central' ? cbs : invs; // what runs to the station: DC mains from the combiners, or LV AC from the string inverters
  const blocks = []; for (let b = 0; b < nB; b++) { const its = feeders0.filter(x => x.b === b); if (!its.length) continue; const u0 = its.reduce((a, x) => a + x.u, 0) / its.length, v0 = its.reduce((a, x) => a + x.v, 0) / its.length;
    const uS = uRoad(u0); blocks.push({ b, its, u: uS == null ? u0 : uS, v: v0, nInv: invs.filter(x => x.b === b).length, onRoad: uS != null }); }
  // ---------- string cables (to the combiner / string inverter) ----------
  const runL = (a, bq) => Math.abs(a.u - bq.u) + Math.abs(a.v - bq.v) + 2; // along the table, then the corridor; + 2 m slack
  const host = s => U.topo === 'central' ? cbs.find(c => c.ss.indexOf(s) >= 0) : invs.find(x => x.i === s.inv);
  const sL = str.map(s => runL(s, host(s) || s)), sLmax = Math.max(...sL), sLsum = sL.reduce((a, b) => a + b, 0), m = o.m, Vstr = o.ns * m.Vmp;
  const kS = DR.factors({ cable: 'pv', method: 'tray', tAir: +P.tDC || DR.JO.tRoofDC, n: Math.min(9, U.cbIn) });
  const sS = sizeRun(DR.BASE.pvSurf2.filter(r => r[0] <= 10), kS.k, 1.25 * m.Isc, (A) => 2 * sLmax * m.Imp * RHO_CU / A / Vstr * 100, 1.0, 1);
  // ---------- DC mains (combiner → station) or LV AC (string inverter → station), buried ----------
  const stOf = b => blocks.find(x => x.b === b), toSt = x => { const s = stOf(x.b); return s ? Math.abs(x.u - s.u) + Math.abs(x.v - s.v) + 5 : 0; };
  const nTr = Math.min(20, Math.max(...blocks.map(b => b.its.length))), mainRows = [];
  if (U.topo === 'central') { const kM = DR.factors({ cable: 'lv', method: 'duct', tGnd: P.tGnd, rho: P.rho, n: nTr, spaced: true });
    cbs.forEach(c => { const I = 1.25 * m.Isc * c.ss.length, L = toSt(c); c.L = L; c.I = I;
      c.sz = sizeRun(DR.BASE.d1two.filter(r => r[0] >= 16), kM.k, I, (A, np) => 2 * L * (I / 1.25 / np) * RHO_CU / A / Vstr * 100, U.dvMain, 4); });
    mainRows.push({ k: 'كابل DC رئيسي (كومباينر ← المحطة)', der: kM, n: cbs.length, Lmax: Math.max(...cbs.map(c => c.L)), Lsum: cbs.reduce((a, c) => a + 2 * c.L * c.sz.np, 0), A: Math.max(...cbs.map(c => c.sz.A)), np: Math.max(...cbs.map(c => c.sz.np)), Imax: Math.max(...cbs.map(c => c.I)), dv: Math.max(...cbs.map(c => c.sz.dv)), spec: 'Cu 1×A mm² (+ و −)، 1.5 kV DC، بمواسير مدفونة' }); }
  else { const kM = DR.factors({ cable: 'lv', method: 'buried', tGnd: P.tGnd, rho: P.rho, n: nTr, spaced: true }), Iac = o.Pac * 1000 / (Math.sqrt(3) * U.vLV * U.pf);
    invs.forEach(x => { const L = toSt(x); x.L = L; x.I = Iac; x.sz = sizeRun(DR.BASE.d2three.filter(r => r[0] >= 16), kM.k, 1.25 * Iac, (A, np) => Math.sqrt(3) * L * (Iac / np) * RHO_CU * U.pf / A / U.vLV * 100, U.dvMain, 4); });
    mainRows.push({ k: 'كابل AC للانفيرترات (انفيرتر ← المحطة)', der: kM, n: invs.length, Lmax: Math.max(...invs.map(x => x.L)), Lsum: invs.reduce((a, x) => a + x.L * x.sz.np, 0), A: Math.max(...invs.map(x => x.sz.A)), np: Math.max(...invs.map(x => x.sz.np)), Imax: Iac * 1.25, dv: Math.max(...invs.map(x => x.sz.dv)), spec: 'Cu XLPE 3×A mm² + PE، 0.6/1 kV، دفن مباشر' }); }
  // ---------- MV: stations → feeders → main 33 kV switchgear ----------
  const kWac = nInv * o.Pac, MW = kWac / 1000, grid = U.grid === 'auto' ? (MW >= 60 ? 'hv132' : 'mv33') : U.grid;
  // the grid point (main 33 kV switchgear) stands outside the module field: the 📍 point when it is outside, else 14 m off the field's west end, mid-height
  const mv = mods.filter(Boolean), fu0 = Math.min(...mv.map(q => q.u)) - Y.mU, fu1 = Math.max(...mv.map(q => q.u)) + Y.mU, p0 = o.poc ? fr(o.poc) : null;
  const outF = p0 && (p0[0] < fu0 - 6 || p0[0] > fu1 + 6 || p0[1] < vBot - 6 || p0[1] > vTop + 6), poc = outF ? p0 : { 0: fu0 - 14, 1: (vTop + vBot) / 2 }, pocF = { u: poc[0], v: poc[1] };
  const oc = [poc[0] - (fu0 + fu1) / 2, poc[1] - (vTop + vBot) / 2], on = Math.hypot(oc[0], oc[1]) || 1, pocOut = [(F.u[0] * oc[0] + F.f[0] * oc[1]) / on, (F.u[1] * oc[0] + F.f[1] * oc[1]) / on], pocSrc = outF ? 'pin' : (p0 ? 'pin-inside' : 'auto');
  const perF = Math.max(1, Math.floor(U.feederMVA * 1000 / (trKVA || 1) + 1e-9)), sorted = blocks.slice().sort((a, b) => (Math.abs(b.u - pocF.u) + Math.abs(b.v - pocF.v)) - (Math.abs(a.u - pocF.u) + Math.abs(a.v - pocF.v)));
  const nF = Math.ceil(sorted.length / perF), feeders = []; for (let f = 0; f < nF; f++) { const bs = sorted.filter((_, i) => i % nF === f); if (!bs.length) continue; // interleaved so the feeders carry about the same
    const ordered = bs.slice().sort((a, b) => (Math.abs(b.u - pocF.u) + Math.abs(b.v - pocF.v)) - (Math.abs(a.u - pocF.u) + Math.abs(a.v - pocF.v))); let L = 0; const pts = [];
    ordered.forEach((b, i) => { const nx = ordered[i + 1] || pocF; L += Math.abs(b.u - nx.u) + Math.abs(b.v - nx.v) + 10; pts.push(b); }); pts.push(pocF);
    const S = bs.reduce((a, b) => a + b.nInv * o.Pac / U.pf, 0), I = S / (Math.sqrt(3) * U.mvKV); feeders.push({ f, bs: ordered, pts, L, S, I }); }
  const kMV = DR.factors({ cable: 'mv', tGnd: P.tGnd, rho: P.rho, depth: +P.depthMV || DR.JO.depthMV, n: feeders.length });
  const sinp = Math.sqrt(1 - U.pf * U.pf), dvMV = (A, L, I) => Math.sqrt(3) * I * L / 1000 * (lk(DR.MV_R_AL, A) * U.pf + lk(DR.MV_X, A) * sinp) / (U.mvKV * 1000) * 100;
  const mvT = DR.BASE.mvAl.filter(r => r[0] >= 95); // ≥ 95 mm²: short-circuit withstand of the screen/conductor at 33 kV (practice)
  feeders.forEach(fd => { fd.sz = sizeRun(mvT, kMV.k, fd.I, (A) => dvMV(A, fd.L, fd.I), U.dvMV, 1); });
  // export: to the utility substation at 33 kV (Shams Ma'an), or the plant's own 33/132 kV substation and a 132 kV line (Baynouna, IRPP)
  let exp = null; if (grid === 'mv33') { const n = Math.max(1, Math.ceil(kWac / U.pf / 1000 / 18)), I = kWac / U.pf / n / (Math.sqrt(3) * U.mvKV), Lx = U.pocKm * 1000; // ~18 MVA per 33 kV export feeder (Shams Ma'an: 52 MW on 3)
    const kX = DR.factors({ cable: 'mv', tGnd: P.tGnd, rho: P.rho, depth: DR.JO.depthMV, n }), sx = sizeRun(mvT, kX.k, I, (A) => dvMV(A, Lx, I), 3, 1);
    exp = { grid, n, I, L: Lx, sz: sx, der: kX, txt: n + ' خط 33 kV من لوحة الـ MV الرئيسية لمحطة التحويل التابعة لشركة الكهرباء (' + U.pocKm + ' km)' }; }
  else { const S = kWac / U.pf / 1000, tr = pick(HVTR, S); exp = { grid, tr, nTr: 2, S, L: U.pocKm * 1000, txt: 'محطة تحويل للمشروع 33/132 kV بمحولين، كل واحد ' + tr + ' MVA بيحمل كل الإنتاج لحاله (IRPP §3.4.1.6)، وخط هوائي 132 kV ' + U.pocKm + ' km لمحطة NEPCO' }; }
  // ---------- trenches (frame coordinates → world) for the drawing ----------
  const segs = [], seg = (k, a, b) => segs.push({ k, a: wd(a[0], a[1]), b: wd(b[0], b[1]) });
  feeders0.forEach(x => { const s = stOf(x.b); if (!s) return; seg('dc', [x.u, x.v], [s.u, x.v]); seg('dc', [s.u, x.v], [s.u, s.v]); });
  feeders.forEach(fd => { for (let i = 0; i + 1 < fd.pts.length; i++) { const a = fd.pts[i], b = fd.pts[i + 1]; seg('mv', [a.u, a.v], [b.u, a.v]); seg('mv', [b.u, a.v], [b.u, b.v]); } });
  const tLen = k => { const set = new Set(); segs.filter(s => s.k === k).forEach(s => { const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), n = Math.max(1, Math.round(L)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; set.add(Math.round(s.a[0] + (s.b[0] - s.a[0]) * t) + ':' + Math.round(s.a[1] + (s.b[1] - s.a[1]) * t)); } }); return set.size; };
  // ---------- losses at STC (cables only) ----------
  const Pdc = o.kWp * 1000, lS = str.reduce((a, s, i) => a + 2 * sL[i] * RHO_CU / sS.A * m.Imp * m.Imp, 0) / Pdc;
  const lM = U.topo === 'central' ? cbs.reduce((a, c) => a + 2 * c.L * RHO_CU / c.sz.A / c.sz.np * Math.pow(c.I / 1.25, 2), 0) / Pdc : invs.reduce((a, x) => a + 3 * x.L * RHO_CU / x.sz.A / x.sz.np * x.I * x.I, 0) / (kWac * 1000);
  const lMV = feeders.reduce((a, fd) => a + 3 * fd.I * fd.I * lk(DR.MV_R_AL, fd.sz.A) * fd.L / 1000, 0) / (kWac * 1000);
  const W = p => wd(p.u, p.v), spec = specs(U, { trKVA, perB, Pac: o.Pac, nInv, kWac, feeders, exp, grid, nB: blocks.length });
  return { spec, U, grid, MW, kWac, nInv, nB: blocks.length, perB, trKVA, kVAblk, cbs: cbs.map(c => ({ id: c.id, n: c.ss.length, p: W(c), b: c.b, A: c.sz.A, np: c.sz.np, I: c.I, L: c.L })), invs: invs.map(x => ({ i: x.i, p: W(x), b: x.b })),
    blocks: blocks.map(b => ({ b: b.b, p: W(b), nInv: b.nInv, onRoad: b.onRoad, a: Math.atan2(F.f[1], F.f[0]) })), feeders: feeders.map(fd => ({ f: fd.f, S: fd.S, I: fd.I, L: fd.L, A: fd.sz.A, dv: fd.sz.dv, over: fd.sz.over, nB: fd.bs.length, pts: fd.pts.map(W) })),
    poc: W(pocF), pocOut, pocSrc, exp, segs, trDC: tLen('dc'), trMV: tLen('mv'), strCab: { A: sS.A, Lmax: sLmax, Lsum: 2 * sLsum, der: kS, I: 1.25 * m.Isc, dv: 2 * sLmax * m.Imp * RHO_CU / sS.A / Vstr * 100 }, main: mainRows[0], kMV,
    loss: { str: lS, main: lM, mv: lMV }, nStr: str.length, strL: sL, strInv: str.reduce((a, x) => { a[x.k] = x.inv; return a; }, []), roads: (Y.roads || []).length, frameA: Math.atan2(F.u[1], F.u[0]) }; }

/* equipment specifications (first design; the final ones come from the NEPCO / distribution grid study):
   - transformer impedance: IEC 60076-5 table 1 minimum short-circuit impedance (≤ 630 kVA 4 %, ≤ 1250 kVA 5 %, ≤ 2500 kVA 6 %, ≤ 6300 kVA 7 %)
   - vector group Dy11: MV delta blocks the inverters' third harmonics and zero sequence from the 33 kV network, LV star for the inverters (practice for PV step-up)
   - 36 kV equipment for a 33 kV network: rated voltage 36 kV, 70 kV power-frequency / 170 kV lightning impulse withstand (IEC 62271-1 table 1, list 2)
   - short-circuit rating 25 kA 3 s and 630 A RMUs: usual for the Jordanian 33 kV distribution network (practice, confirm with the network study)
   - grid protection at the point of connection (IRPP / Grid Code practice): 50/51, 50N/51N, 67N, 27/59, 81O/U, df/dt (ROCOF), 25 sync check, 32 reverse power when export is limited */
const ZK = kva => kva <= 630 ? 4 : kva <= 1250 ? 5 : kva <= 2500 ? 6 : 7;
export function specs(U, d) { const Itot = d.kWac / U.pf / (Math.sqrt(3) * U.mvKV), bus = [630, 1250, 2500, 3150].find(x => x >= Itot * 1.25) || 4000, Ilv = d.trKVA * 1000 / (Math.sqrt(3) * U.vLV);
  return {
    inv: { V: U.vLV, src: U.vSrc === 'typed' ? 'typed' : 'auto', Pac: d.Pac, n: d.nInv, topo: U.topo, Iac: d.Pac * 1000 / (Math.sqrt(3) * U.vLV), txt: (U.topo === 'central' ? 'انفيرتر مركزي بالمحطة' : 'انفيرترات string على الطاولات') + '، خرج AC ' + U.vLV + ' V 3 فاز 50 Hz، PF ' + U.pf },
    tr: { kVA: d.trKVA, n: d.nB, ratio: U.vLV + ' V / ' + U.mvKV + ' kV', vg: 'Dy11', zk: ZK(d.trKVA), cool: 'ONAN', oil: 'زيت معدني أو إستر طبيعي (K-class) لحرارة الصحراء', tap: 'Off-load ±2×2.5% على جهة الـ MV', amb: '50°C (IRPP)', ins: 'LV 1.1 kV · MV 36 kV (70/170 kV)', Ilv, std: 'IEC 60076-1/-2/-5/-7', prot: 'Buchholz أو حماية DGPT2 (غاز، ضغط، حرارة)، ميزان حرارة للزيت، قاطع LV ACB ' + Math.ceil(Ilv * 1.1 / 100) * 100 + ' A' },
    rmu: { txt: 'RMU 36 kV · 630 A · 25 kA 3 s، SF6 أو هوائي، بترتيب CCV (كابلين دخول/خروج + قاطع vacuum للمحول) مع ريليه 50/51', std: 'IEC 62271-200' },
    sw: { V: 36, Ur: U.mvKV, bil: '70 kV / 170 kV', bus, Ik: 25, type: 'GIS (SF6) ببيت كهرباء جاهز (e-house)، قواطع vacuum', panels: d.feeders.length + ' مدخل خط من المحطات + ' + (d.exp && d.exp.n || 1) + ' مخرج للشبكة + محول خدمات + قياس (VT) + حماية الربط', Itot, prot: '50/51 · 50N/51N · 67N · 27/59 · 81O/U · df/dt · 25 (sync check)', std: 'IEC 62271-200 / IEC 62271-100' },
    grid: d.grid === 'hv132' ? { txt: d.exp.txt, V: 132 } : { txt: d.exp.txt, V: U.mvKV, n: d.exp.n, A: d.exp.sz && d.exp.sz.A, meter: 'عداد تجاري كلاس 0.2S على جهة الـ 33 kV مع CT/VT للقياس، عند نقطة الربط (IRPP §3.4.2.6)' } }; }

/* report card (HTML) — every number with where it comes from */
export function report(T, fmt, esc) { if (!T) return ''; const U = T.U, row = (a, b, c) => '<tr><td><b>' + a + '</b></td><td>' + b + '</td><td class="mute">' + c + '</td></tr>';
  const der = d => d ? d.parts.map(p => p.k + ' ' + p.v + ' (' + esc(p.why) + ')').join(' × ') + ' = <b>' + d.k + '</b>' : '';
  let h = '<div class="card"><h2>محطة كبيرة (Utility-scale) <small>' + fmt(T.MW, 2) + ' MWac · ' + T.nB + ' بلوك</small></h2>';
  h += '<div class="mute">التسلسل: الـ strings ← ' + (U.topo === 'central' ? 'صناديق التجميع (Combiner boxes) ← كابل DC رئيسي بالخندق ← محطة الانفيرتر والمحول (Inverter/MV station)' : 'انفيرترات string على الطاولات ← كابل AC بالخندق ← محطة المحول (MV station)') + ' ← خطوط 33 kV بخندق الـ MV ← لوحة الـ MV الرئيسية (Main switchgear) ← ' + (T.grid === 'hv132' ? 'محطة تحويل 33/132 kV ← NEPCO' : 'محطة شركة الكهرباء على 33 kV') + '.</div>';
  h += '<table><thead><tr><th>البند</th><th>القيمة</th><th>من وين الرقم</th></tr></thead><tbody>';
  h += row('عدد الـ strings', T.nStr + ' string', 'من الرسمة والتصميم (عدد الألواح ÷ ألواح الـ string)');
  if (U.topo === 'central') h += row('صناديق التجميع (Combiner)', T.cbs.length + ' صندوق، لحد ' + U.cbIn + ' string لكل واحد', 'ممارسة: 16–24 string لكل صندوق 1500 V، فيوز gPV على + و − لكل string (IEC 62548)، الصندوق حسب IEC 61439-2، ومنحط بالممر ورا الصف');
  h += row('البلوكات (محطات الانفيرتر/المحول)', T.nB + ' بلوك × ' + T.perB + ' انفيرتر', 'البلوك ≤ ' + U.blockMVA + ' MVA (ممارسة 2.5–6.3 MVA). Shams معان: انفيرترات 800 kVA؛ Baynouna: ~39 محطة لـ 200 MW');
  h += row('محول البلوك LV/MV', T.trKVA + ' kVA، ' + U.vLV + ' V / ' + U.mvKV + ' kV', 'S = قدرة انفيرترات البلوك ÷ PF ' + U.pf + ' = ' + fmt(T.kVAblk, 0) + ' kVA ← أقرب قياس قياسي أكبر (IEC 60076). PF 0.95 من IRPP');
  { const P = T.spec; if (P) { h += row('جهد الانفيرتر عند الربط', P.inv.V + ' V AC، ' + fmt(P.inv.Iac, 0) + ' A لكل انفيرتر', P.inv.src === 'typed' ? 'اللي كتبته' : 'تلقائي من صنف الانفيرتر (string ≤ 175 kW = 400 V، أكبر = 800 V): تأكد من الداتا شيت واكتبه بخانة جهد خرج الانفيرتر');
    h += row('مواصفات المحول', P.tr.kVA + ' kVA · ' + P.tr.ratio + ' · ' + P.tr.vg + ' · Uk ' + P.tr.zk + '% · ' + P.tr.cool + ' · ' + P.tr.tap + ' · تيار LV ' + fmt(P.tr.Ilv, 0) + ' A', P.tr.std + '. Uk أقل قيمة من IEC 60076-5 جدول 1. Dy11: الدلتا على الـ MV بتعزل التوافقيات الثالثة. ' + P.tr.oil + '. حرارة تصميم ' + P.tr.amb + '. الحماية: ' + P.tr.prot);
    h += row('لوحة الـ RMU بكل محطة', P.rmu.txt, P.rmu.std + ' (ممارسة لشبكة 33 kV بالأردن، بتتأكد بدراسة الشبكة)');
    h += row('مواصفات لوحة الـ 33 kV الرئيسية', P.sw.V + ' kV · ' + P.sw.bil + ' · قضبان ' + P.sw.bus + ' A · ' + P.sw.Ik + ' kA 3 s · ' + P.sw.type, P.sw.std + '. التيار الكلي ' + fmt(P.sw.Itot, 0) + ' A × 1.25. ' + P.sw.panels + '. حماية الربط: ' + P.sw.prot); } }
  h += row('كابل الـ String', 'H1Z2Z2-K 1×' + T.strCab.A + ' mm²، أطول ' + fmt(T.strCab.Lmax, 0) + ' m، ΔV ' + fmt(T.strCab.dv, 2) + '٪', 'I = 1.25 × Isc = ' + fmt(T.strCab.I, 1) + ' A. التخفيض: ' + der(T.strCab.der));
  const M = T.main; if (M) h += row(M.k, M.spec.replace('A mm²', M.A + ' mm²') + (M.np > 1 ? ' × ' + M.np + ' بالتوازي' : '') + '، أطول ' + fmt(M.Lmax, 0) + ' m، ΔV ' + fmt(M.dv, 2) + '٪', 'أكبر تيار ' + fmt(M.Imax, 0) + ' A. ' + M.n + ' خط. التخفيض (' + Math.min(20, M.n) + ' دوائر جنب المحطة، 0.25 m بينهم): ' + der(M.der) + '. هبوط الجهد ≤ ' + U.dvMain + '٪');
  T.feeders.forEach(fd => { h += row('خط MV رقم ' + (fd.f + 1), 'Al XLPE 18/30 kV 3×1×' + fd.A + ' mm² trefoil، ' + fmt(fd.L / 1000, 2) + ' km، ' + fd.nB + ' محطة، ' + fmt(fd.S / 1000, 1) + ' MVA', 'I = S ÷ (√3 × ' + U.mvKV + ') = ' + fmt(fd.I, 0) + ' A. ΔV ' + fmt(fd.dv, 2) + '٪ ≤ ' + U.dvMV + '٪. أصغر مقطع 95 mm² (تحمّل القصر، ممارسة)' + (fd.over ? ' ⚠ ما في مقطع كفاية: زيد عدد الخطوط' : '')); });
  h += row('تخفيض كوابل الـ MV', T.kMV.k, der(T.kMV) + '. المصدر: ' + esc(DR.SRC.mv));
  h += row('لوحة الـ MV الرئيسية 33 kV', T.feeders.length + ' مدخل خط + ' + (T.exp.n || 1) + ' مخرج + محول خدمات + قياس', 'Shams معان: لوحة GIS 33 kV ببيت كهرباء جاهز (ABB). مع SCADA وبوابتين RTU لمركز التحكم الوطني (IRPP)');
  h += row('الربط مع الشبكة', esc(T.exp.txt) + (T.exp.sz ? '، Al 3×1×' + T.exp.sz.A + ' mm²، ΔV ' + fmt(T.exp.sz.dv, 2) + '٪' : ''), T.grid === 'hv132' ? 'Baynouna 200 MW: 33/132 kV وخط 132 kV ~10 km (IFC). فوق 60 MW تلقائياً 132 kV' : 'Shams معان 52 MW: 3 خطوط 33 kV ~20 km لمحطة NEPCO (PV-Tech). العداد عند نقطة الربط (IRPP §3.4.2.6)');
  h += row('ممرات الصيانة', T.roads ? T.roads + ' ممر بعرض ' + U.road + ' m كل ' + U.roadEvery + ' m' : 'بدون ممرات', 'ممارسة: طريق 4–6 m لسيارة الصيانة والتنظيف، والمحطات بتنحط على الممر. الممر بين الصفوف هو مسافة الظل');
  h += row('الخنادق', 'DC/LV ' + fmt(T.trDC, 0) + ' m · MV ' + fmt(T.trMV, 0) + ' m', 'خندق DC/LV بعمق 0.8 m بمواسير، وخندق MV بعمق 1.0 m مع رمل ناعم وبلاط وشريط تحذير (ممارسة). IRPP: كوابل الـ MV الداخلية تحت الأرض');
  h += row('خسائر الكوابل عند STC', 'strings ' + fmt(T.loss.str * 100, 2) + '٪ · رئيسي ' + fmt(T.loss.main * 100, 2) + '٪ · MV ' + fmt(T.loss.mv * 100, 2) + '٪', 'I²R لكل خط بطوله ومقطعه. المحولات (~1٪) مش داخلة هون');
  h += '</tbody></table><div class="mute">الأرقام "ممارسة" مش من مواصفة، وبتتعدّل من الخانات فوق. القيم للتصميم الأولي، والتصميم النهائي بيتحقق بدراسة ربط من NEPCO.</div></div>'; return h; }
