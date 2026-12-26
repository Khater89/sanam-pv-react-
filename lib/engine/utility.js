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
import { busPick } from './busbar';
import * as DR from './derate';
import * as PC from './protco';
import * as PE from './plantel';

const RHO_CU = 0.0214, RHO_AL = 0.0350; // Ω·mm²/m at ~60–70 °C
const TR = [630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300]; // kVA, IEC 60076 preferred LV/MV transformer ratings
const HVTR = [20, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250]; // MVA, 33/132 kV
const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;
const pick = (arr, v) => arr.find(x => x >= v - 1e-9) || arr[arr.length - 1];
const lk = (T, A) => (T.find(r => r[0] === A) || T[T.length - 1])[1];

export const DEF_UT = { topo: 'central', cbIn: 20, blockMVA: 3.15, mvKV: 33, feederMVA: 15, grid: 'auto', pocKm: 5, road: 6, roadEvery: 120, roadRows: 0, pf: 0.95, dvMain: 1, dvMV: 1.5, vLV: 800,
  hvMW: 15, trMax: 90, thdi: 3 }; // hvMW: above this the tool proposes a 33/132 kV substation (EMRC MV-DCC-IRR Table 2-1: MV connection limited to 15 MW, above → transmission); trMax: highest transformer loading after derating (%); thdi: inverter current THD (%)

/* ---------- block transformer derating at the site (IEC 60076-2 §6.2–6.3, IEC 60076-7 §8, IEEE C57.110) ----------
   - IEC 60076-2 §6.2: the rated rises (top oil 60 K, average winding 65 K, hot spot 78 K for ONAN) hold when the ambient is ≤ 40 °C at any time,
     ≤ 30 °C as the hottest month's average and ≤ 20 °C as the yearly average. A hotter site lowers the allowed rises by the excess.
   - IEC 60076-2 §6.3: above 1000 m, a naturally cooled (ONAN/KNAN) transformer tested at low altitude: limits −1 K per 400 m.
   - IEC 60076-7 steady state (distribution ONAN, table 5): hot-spot rise = Δθor·[(1+R·K²)/(1+R)]^x + Hgr·K^y, Δθor 55 K, Hgr 23 K, R 5, x 0.8, y 1.6.
     The load factor K that keeps the hot spot rise within the reduced limit is the derating.
   - IEEE C57.110: the inverters' current harmonics add eddy losses: K_H = √((1 + P_EC-R) / (1 + F_HL·P_EC-R)), with a typical 3-phase PV inverter spectrum
     scaled to the THDi and P_EC-R = 0.15 (eddy loss share of the load loss, assumption for oil distribution transformers). */
export const TR_SRC = 'IEC 60076-2 §6.2–6.3 · IEC 60076-7 جدول 5 · IEEE C57.110';
const HSPEC = [[5, 0.6], [7, 0.45], [11, 0.3], [13, 0.25], [17, 0.15], [19, 0.12], [23, 0.1], [25, 0.08]]; // relative shape of a PV inverter's current harmonics (IEC 61000-3-12 class), scaled so √Σ(Ih²) = THDi
export function trDerate(o) { const tMax = o.tMax != null ? +o.tMax : 50, tMon = o.tMon != null ? +o.tMon : 35, tYr = o.tYr != null ? +o.tYr : 22, alt = +o.alt || 0, thd = (o.thdi != null ? +o.thdi : 3) / 100;
  const exA = Math.max(0, tMax - 40, tMon - 30, tYr - 20), exH = alt > 1000 ? (alt - 1000) / 400 : 0, lim = 78 - exA - exH;
  const rise = K => 55 * Math.pow((1 + 5 * K * K) / 6, 0.8) + 23 * Math.pow(K, 1.6); let a = 0.3, b = 1.3; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (rise(m) > lim) b = m; else a = m; }
  const kT = Math.min(1, a), sh = Math.sqrt(HSPEC.reduce((s, [, v]) => s + v * v, 0)), H = HSPEC.map(([h, v]) => [h, v / sh * thd]);
  const sI = 1 + H.reduce((s, [, i]) => s + i * i, 0), sIh = 1 + H.reduce((s, [h, i]) => s + i * i * h * h, 0), FHL = sIh / sI, PEC = 0.15, kH = Math.sqrt((1 + PEC) / (1 + FHL * PEC));
  return { kT: Math.round(kT * 1000) / 1000, kH: Math.round(kH * 1000) / 1000, k: Math.round(kT * kH * 1000) / 1000, exA: r1(exA), exH: r2(exH), lim: r1(lim), FHL: r2(FHL), tMax, tMon, tYr, alt, thdi: thd * 100 }; }


/* ISO shipping containers (ISO 668: 20 ft 6.058 m, 40 ft 12.192 m, 2.438 m wide; high-cube 2.896 m, as in the Sungrow MVS / SG3125HV-MV and SMA MVPS stations).
   ENDW: the entrance end (door, aux board, fire panel); LVW: the LV board and its working space at the transformer end of the first container.
   containers(n, big): the least containers for n inverters → [{ ft, per (inverters along a wall), walls }]; string inverters on both long walls, central inverters on one */
export const CW = 2.438, CONT = { 20: { L: 6.058, H: 2.896 }, 40: { L: 12.192, H: 2.896 } }, ENDW = 0.95; const LVW = 1.85;
export function containers(n, big) { const w = big ? 2.6 : 1.25, walls = big ? [-1] : [-1, 1], cap = (ft, first) => Math.max(1, Math.floor((CONT[ft].L - 0.16 - ENDW - (first ? LVW : 0.1)) / w + 1e-9)), out = []; let left = Math.max(1, n);
  while (left > 0) { const f = !out.length, ft = left <= cap(20, f) * walls.length ? 20 : 40, per = Math.min(cap(ft, f), Math.ceil(left / walls.length)); out.push({ ft, per, walls }); left -= per * walls.length; } return out; }
export const contTxt = r => { const c = {}; r.conts.forEach(x => { c[x.ft] = (c[x.ft] || 0) + 1; }); return Object.keys(c).map(ft => (c[ft] > 1 ? c[ft] + ' × ' : '') + 'حاوية ' + ft + ' قدم (' + CONT[ft].L.toFixed(2) + ' × 2.44 × 2.90 m)').join(' + '); };

/* what stands in container k of the station rm (T = plan(), rm = T.rooms[i]): the data the 3D draws from (components/elec3d.js container). x = along the container from its middle,
   w = the wall (+1 / −1), dcf = the field boxes that feed the inverter */
export function contOf(T, rm, k) { const c = rm.conts[k], N = T.net, L = T.lvb || {}, D = (T.prot || {}).devs || [], dv = id => D.find(d => d.id === id), acb = dv('ACB'), mc = dv('MCCB'), zs = (rm.rot ? -1 : 1) * c.dir;
  return { L: c.len, W: rm.dep, H: CONT[c.ft].H, big: rm.big, lv: c.lv, n: rm.inv.length, first: Math.min(...rm.inv.map(x => x.i)) + 1, N: /^TN/.test(L.earth || ''), spm: T.spm,
    inv: rm.inv.filter(x => x.c === k).map(x => { const q = N.eq.find(e => e.id === 'INV' + (x.i + 1)) || {}; return { x: (x.s - c.s) * c.dir, w: x.w * zs, id: 'INV' + (x.i + 1), title: q.title || 'INV' + (x.i + 1), lines: q.lines || [], dcf: q.dcf || [] }; }),
    txt: { name: 'غرفة الكهرباء ' + (rm.b + 1) + (rm.conts.length > 1 ? ' · الحاوية ' + (k + 1) : ''), cont: 'حاوية ' + c.ft + ' قدم (' + c.len.toFixed(2) + ' × 2.44 × 2.90 m)', heat: rm.heat, air: rm.air, V: T.U.vLV, bus: L.busT, busA: L.bus, brk: (L.outType || 'MCCB') + ' ' + L.mccb + ' A',
      brkL: mc ? 'Ir ' + mc.Ir + ' A' : '', main: 'ACB ' + (L.acb || '>6300') + ' A', mainL: acb ? 'Ir ' + Math.round(acb.Ir) + ' A · Isd ' + Math.round(acb.Isd) + ' A / ' + acb.tsd + ' s · Icu ' + L.Icu + ' kA' : '', spd: L.spd, meter: L.meter, earth: L.earth } }; }

/* sizes a buried run: the smallest section (and parallel runs, up to maxPar) whose derated rating ≥ I and whose drop ≤ dvMax */
function sizeRun(table, k, I, dvFn, dvMax, maxPar) { if (!table.length) return null; for (let np = 1; np <= (maxPar || 4); np++) for (const [A, I0] of table) if (I0 * k * np >= I && dvFn(A, np) <= dvMax) return { A, np, Iz: I0 * k * np, dv: dvFn(A, np) };
  const L = table[table.length - 1]; return { A: L[0], np: maxPar || 4, Iz: L[1] * k * (maxPar || 4), dv: dvFn(L[0], maxPar || 4), over: true }; }

/* o: { Y, toW, ns, nstr, nInv, m: {Isc, Imp, Vmp}, Pac (kW per inverter), kWp, poc: [x, y] world (grid point), U: DEF_UT overrides, P: derating overrides } */
export function plan(o) { const U = Object.assign({}, DEF_UT, o.U || {}), Y = o.Y, P = o.P || {}; if (!Y || !Y.n || !o.ns || !o.nstr || !o.nInv || !o.Pac) return null;
  /* inverters in the container (electrical room) of each station. A central inverter takes one common DC bus, so each combiner sends one + / − pair.
     A string inverter (vc, "virtual central") has separate MPPTs that must never be tied together: its field box keeps one + / − bar pair per MPPT
     (spm strings on each) and sends one pair per MPPT to the container. bIn = most strings in one box, always whole MPPT groups */
  const vc = U.topo === 'central' && o.Pac < 500 && +o.nMPPT > 1, spm = vc ? Math.max(1, Math.ceil(o.nstr / o.nMPPT)) : 0,
    bIn = vc ? (() => { const G = Math.ceil(o.nstr / spm), per = Math.max(1, Math.floor(U.cbIn / spm)); return Math.ceil(G / Math.ceil(G / per)) * spm; })() : U.cbIn;
  const F = Y.F, toW = o.toW, fr = p => [p[0] * F.u[0] + p[1] * F.u[1], p[0] * F.f[0] + p[1] * F.f[1]], wd = (u, v) => toW(F, u, v);
  const g = (Y.S - Y.nr * Y.mS) / Math.max(1, Y.nr - 1), cb = Math.cos(Y.b), mods = [];
  Y.tables.forEach(t => t.mods.forEach(m => { const a = m.j * (Y.mS + (Y.nr > 1 ? g : 0)) * cb + Y.mS * cb / 2; mods[m.idx] = { u: (m.u0 + m.u1) / 2, v: t.vF - a, back: t.vF - Y.D, vF: t.vF, tid: t.id, j: m.j }; }));
  const nS = Math.min(o.nstr * o.nInv, Math.floor(Y.n / o.ns)); if (!nS) return null;
  const str = []; for (let k = 0; k < nS; k++) { const ms = mods.slice(k * o.ns, (k + 1) * o.ns).filter(Boolean); if (!ms.length) break;
    str.push({ k, tid: ms[0].tid, m0: [ms[0].u, ms[0].v], m1: [ms[ms.length - 1].u, ms[ms.length - 1].v], u0: Math.min(...ms.map(q => q.u)), u1: Math.max(...ms.map(q => q.u)), u: ms.reduce((a, q) => a + q.u, 0) / ms.length, v: ms.reduce((a, q) => a + q.v, 0) / ms.length, back: Math.min(...ms.map(q => q.back)), uw: Math.max(...ms.map(q => q.u)) - Math.min(...ms.map(q => q.u)) + Y.mU,
      /* the string's own modules on its table, one run per module row (a 20-module string on a 2 × 30 table: 20 on the top row, or 10 + 10 turning round the table end) */
      runs: Object.values(ms.reduce((a, q) => { const r = a[q.j] = a[q.j] || { j: q.j, vF: q.vF, u0: q.u, u1: q.u }; r.u0 = Math.min(r.u0, q.u); r.u1 = Math.max(r.u1, q.u); return a; }, {})) }); }
  /* blocks are areas, not rows: the strings are taken field by field (between two roads), top to bottom, so a block, its combiners and its inverters
     sit together and the station stands on the road next to them */
  const uMin = Math.min(...str.map(s => s.u)), colW = (Y.roads || []).length ? U.roadEvery + U.road : Math.max(60, U.roadEvery), sw = str.reduce((a, s) => a + s.uw, 0) / str.length;
  const nI0 = Math.min(o.nInv, Math.ceil(str.length / o.nstr)), trD0 = trDerate(Object.assign({ thdi: U.thdi }, o.site || {})), perTr = Math.floor(TR[TR.length - 1] * trD0.k * U.trMax / 100 * U.pf / o.Pac + 1e-9), perB00 = Math.max(1, Math.min(Math.floor(U.blockMVA * 1000 * U.pf / o.Pac + 1e-9), perTr > 0 ? perTr : Infinity)), /* a block never holds more inverters than the largest standard transformer (6300 kVA) carries after the site derating */ nB0 = Math.ceil(nI0 / perB00), perB0x = Math.ceil(nI0 / nB0), sPerB = perB0x * o.nstr;
  /* recursive coordinate bisection: split the strings along their longer extent into groups of exactly `size` (the last one takes the rest), so every block,
     inverter and combiner is one compact area (no group that takes the bottom of one field and the top of the next) */
  const rcb = (list, size) => { const g = Math.ceil(list.length / size); if (g <= 1) return [list]; const su = Math.max(...list.map(x => x.u)) - Math.min(...list.map(x => x.u)), sv = Math.max(...list.map(x => x.v)) - Math.min(...list.map(x => x.v));
    const L = list.slice().sort(su >= sv ? (a, b) => a.u - b.u || b.v - a.v : (a, b) => b.v - a.v || a.u - b.u), cut = Math.floor(g / 2) * size; return rcb(L.slice(0, cut), size).concat(rcb(L.slice(cut), size)); };
  let ordN = 0; rcb(str, sPerB).forEach((ss, b) => { rcb(ss, o.nstr).forEach((gi, ii) => { // inverters of the block
      gi.forEach(x => { x.blk = b; x.inv = b * perB0x + ii; x.bkt = 0; });
      if (U.topo === 'central') rcb(gi, bIn).forEach((gc, q) => gc.forEach(x => { x.bkt = ii * 1000 + q; })); }); // combiner areas: each combiner takes strings of ONE inverter (its DC main lands on that inverter in the room)
    ss.slice().sort((a, c) => a.inv - c.inv || a.bkt - c.bkt || c.v - a.v || a.u - c.u).forEach(x => { x.ord = ordN++; }); });
  str.sort((a, b) => a.ord - b.ord);
  const roads = (Y.roads || []).map(b => (b[0] + b[1]) / 2), uRoad = u => roads.length ? roads.reduce((a, x) => Math.abs(x - u) < Math.abs(a - u) ? x : a, roads[0]) : null;
  const vAll = str.map(s => s.v), vTop = Math.max(...vAll) + Y.D, vBot = Math.min(...str.map(s => s.back));
  const gap = Math.max(0.5, (Y.pitch || Y.D) - Y.D), inGap = s => s.back - Math.min(gap / 2, 0.7); // in the corridor behind the row the strings sit on
  /* blocks and inverters numbered in build order: block 1 is the one nearest the grid point / entrance, then outwards (same grid point rule as below) */
  { const mv0 = mods.filter(Boolean), a0 = Math.min(...mv0.map(q => q.u)) - Y.mU, a1 = Math.max(...mv0.map(q => q.u)) + Y.mU, q0 = o.poc ? fr(o.poc) : null,
      out0 = q0 && (q0[0] < a0 - 6 || q0[0] > a1 + 6 || q0[1] < vBot - 6 || q0[1] > vTop + 6), pp = out0 ? q0 : [a0 - 14, (vTop + vBot) / 2], cen = {}, nb = {};
    str.forEach(s => { const c = cen[s.blk] = cen[s.blk] || [0, 0, 0]; c[0] += s.u; c[1] += s.v; c[2]++; }); const dd = b => Math.abs(cen[b][0] / cen[b][2] - pp[0]) + Math.abs(cen[b][1] / cen[b][2] - pp[1]);
    Object.keys(cen).map(Number).sort((a, c) => dd(a) - dd(c) || a - c).forEach((b, i) => { nb[b] = i; });
    str.forEach(s => { s.blk = nb[s.blk]; }); str.sort((a, c) => a.blk - c.blk || a.ord - c.ord); const iv = new Map(); str.forEach((s, i) => { s.ord = i; if (!iv.has(s.inv)) iv.set(s.inv, iv.size); s.inv = iv.get(s.inv); }); }
  // ---------- inverters → blocks (MV stations) ----------
  const nInv = nI0, nB = nB0, perB = perB0x;
  const kVAblk = Math.min(perB, nInv) * o.Pac / U.pf, trD = trDerate(Object.assign({ thdi: U.thdi }, o.site || {})), trNeed = kVAblk / (trD.k * U.trMax / 100), trKVA = pick(TR, trNeed), trLoad = kVAblk / (trKVA * trD.k) * 100; // next standard size whose derated rating keeps the loading ≤ trMax
  const invs = []; for (let i = 0; i < nInv; i++) { const ss = str.filter(s => s.inv === i); if (!ss.length) continue; invs.push({ i, b: ss[0].blk, ss, u: ss.reduce((a, s) => a + s.u, 0) / ss.length, v: inGap(ss[Math.floor(ss.length / 2)]) }); }
  // ---------- combiner boxes (central topology): consecutive strings of one inverter, cbIn at most, balanced ----------
  const cbs = []; if (U.topo === 'central') { const grp = {}; str.forEach(x => { const kk = x.blk + ':' + x.bkt; (grp[kk] = grp[kk] || []).push(x); }); // one area of a block → its combiners (the central inverters in the station take them all)
    Object.values(grp).forEach(gs => { gs.sort((a, c) => c.v - a.v || a.u - c.u); const n = Math.ceil(gs.length / bIn), per = Math.ceil(gs.length / n);
      for (let q = 0; q < n; q++) { const ss = gs.slice(q * per, (q + 1) * per); if (!ss.length) continue; const mid = ss[Math.floor(ss.length / 2)];
        cbs.push({ id: cbs.length + 1, inv: mid.inv, b: mid.blk, ss, u: ss.reduce((a, x) => a + x.u, 0) / ss.length, v: inGap(mid), outs: vc ? Math.ceil(ss.length / spm) : 1 }); } });
    if (vc) { const seen = {}; cbs.forEach(c => { c.mp0 = seen[c.inv] || 0; seen[c.inv] = c.mp0 + c.outs; }); } } // mp0: the box's first output is MPPT mp0 + 1 of its inverter
  const feeders0 = U.topo === 'central' ? cbs : invs; // what runs to the station: DC mains from the combiners, or LV AC from the string inverters
  const blocks = []; for (let b = 0; b < nB; b++) { const its = feeders0.filter(x => x.b === b); if (!its.length) continue; const u0 = its.reduce((a, x) => a + x.u, 0) / its.length, v0 = its.reduce((a, x) => a + x.v, 0) / its.length;
    const uS = uRoad(u0); blocks.push({ b, its, u: uS == null ? u0 : uS, v: v0, nInv: invs.filter(x => x.b === b).length, onRoad: uS != null }); }
  /* ---------- the container(s) of each station (central topology): ISO 20 / 40 ft, the inverters back to the long walls with an aisle between them, the boxes' DC mains
     come in through the wall behind their own inverter, the LV board stands at the transformer end of the first container; transformer and RMU next to it on the same pad.
     A station on a road stands along the road (the container is 2.44 m wide), so it does not cover any table. s = along the station, t = across it ---------- */
  if (U.topo === 'central') blocks.forEach(b => { const rot = b.onRoad, iv = invs.filter(x => x.b === b.b), big = o.Pac >= 500, R0 = containers(iv.length, big), t = x => rot ? x.u - b.u : x.v - b.v, s0 = x => rot ? x.v : x.u;
    let s = -1.6, e = 7.0; const conts = R0.map((c, k) => { const L = CONT[c.ft].L, at = k % 2 ? e + L / 2 : s - L / 2; if (k % 2) e += L + 0.6; else s -= L + 0.6; return Object.assign({}, c, { s: at, len: L, lv: k === 0, dir: k % 2 ? -1 : 1 }); }); // dir: the side of the transformer (the LV board / AC way out)
    const slots = []; conts.forEach((c, k) => { for (let q = 0; q < c.per; q++) c.walls.forEach(w => slots.push({ c: k, w, s: c.s + c.dir * (-c.len / 2 + ENDW + (q + 0.5) * (big ? 2.6 : 1.25)) })); });
    /* each inverter on the wall that faces its own strings, in the order the cables arrive: the DC runs don't cross */
    const use = slots.slice(0, iv.length), L = use.filter(z => z.w < 0), Rr = use.filter(z => z.w > 0), bySide = iv.slice().sort((x, y) => t(x) - t(y) || x.i - y.i);
    [[L, bySide.slice(0, L.length)], [Rr, bySide.slice(L.length)]].forEach(([Z, X]) => { Z.sort((p, q) => p.s - q.s); X.sort((p, q) => s0(p) - s0(q) || p.i - q.i); X.forEach((x, k) => { const z = Z[k]; x.wall = z.w; x.cs = z.s; x.ct = z.c; }); });
    iv.forEach(x => { const tt = x.wall * (big ? 0.35 : 0.95); x.u = b.u + (rot ? tt : x.cs); x.v = b.v + (rot ? x.cs : tt); x.room = true; });
    const Ploss = iv.length * o.Pac * 0.015; b.room = { rot, conts, dep: CW, wI: big ? 2.6 : 1.25, big, heat: r1(Ploss), air: Math.round(Ploss * 1000 / (0.335 * 5) / 100) * 100 }; }); // heat ≈ 1.5 % of the AC power; air to carry it out with a 5 K rise: P / (0.335 Wh/m³K × ΔT)
  // ---------- string cables (to the combiner / string inverter) ----------
  const runL = (a, bq) => Math.abs(a.u - bq.u) + Math.abs(a.v - bq.v) + 2; // along the table, then the corridor; + 2 m slack
  const host = s => U.topo === 'central' ? cbs.find(c => c.ss.indexOf(s) >= 0) : invs.find(x => x.i === s.inv);
  const sL = str.map(s => runL(s, host(s) || s)), sLmax = Math.max(...sL), sLsum = sL.reduce((a, b) => a + b, 0), m = o.m, Vstr = o.ns * m.Vmp;
  const kS = DR.factors({ cable: 'pv', method: 'tray', tAir: +P.tDC || DR.JO.tRoofDC, n: Math.min(9, U.cbIn) });
  const sS = sizeRun(DR.BASE.pvSurf2.filter(r => r[0] <= 10), kS.k, 1.25 * m.Isc, (A) => 2 * sLmax * m.Imp * RHO_CU / A / Vstr * 100, 1.0, 1);
  // ---------- DC mains (combiner → station) or LV AC (string inverter → station), buried ----------
  const stOf = b => blocks.find(x => x.b === b), ivOf = c => invs.find(x => x.i === c.inv), dcIn = c => { const L = cbs.filter(q => q.inv === c.inv).sort((a, q) => a.id - q.id), j = L.indexOf(c), x = ivOf(c), s = stOf(c.b), n = L.length;
      const off = (j - (n - 1) / 2) * Math.min(0.3, ((s && s.room ? s.room.wI : 1) * 0.8) / Math.max(1, n)), w = x && x.wall || -1, rot = !!(s && s.room && s.room.rot);
      return { j: j + 1, n, w, rot, u: !x ? 0 : rot ? s.u + w * CW / 2 : x.u + off, v: !s ? 0 : !s.room ? s.v : rot ? x.v + off : s.v + w * CW / 2 }; }, // the DC input of the inverter a combiner lands on, on the room wall
    toSt = x => { const s = stOf(x.b); if (!s) return 0; if (x.ss && U.topo === 'central' && s.room) { const d = dcIn(x); return Math.abs(x.u - d.u) + Math.abs(x.v - d.v) + 1.5 + 3; } return Math.abs(x.u - s.u) + Math.abs(x.v - s.v) + 5; };
  const nTr = Math.min(20, Math.max(...blocks.map(b => b.its.length))), mainRows = [];
  if (U.topo === 'central') { const kM = DR.factors({ cable: 'lv', method: 'duct', tGnd: P.tGnd, rho: P.rho, n: vc ? Math.min(20, nTr * Math.max(...cbs.map(c => c.outs))) : nTr, spaced: true });
    cbs.forEach(c => { const I = 1.25 * m.Isc * c.ss.length, L = toSt(c); c.L = L; c.I = I;
      if (vc) { const Io = 1.25 * m.Isc * Math.min(spm, c.ss.length), z = sizeRun(DR.BASE.d1two.filter(r => r[0] >= 10), kM.k, Io, A => 2 * L * (Io / 1.25) * RHO_CU / A / Vstr * 100, U.dvMain, 1); c.Io = Io; c.sz = Object.assign({}, z, { np: c.outs, Iz: z.Iz * c.outs }); return; } // one pair per MPPT: np = the box's outputs
      c.Io = I; c.sz = sizeRun(DR.BASE.d1two.filter(r => r[0] >= 16), kM.k, I, (A, np) => 2 * L * (I / 1.25 / np) * RHO_CU / A / Vstr * 100, U.dvMain, 4); });
    mainRows.push({ k: 'كابل DC رئيسي (كومباينر ← المحطة)', der: kM, n: cbs.length, Lmax: Math.max(...cbs.map(c => c.L)), Lsum: cbs.reduce((a, c) => a + 2 * c.L * c.sz.np, 0), A: Math.max(...cbs.map(c => c.sz.A)), np: Math.max(...cbs.map(c => c.sz.np)), Imax: Math.max(...cbs.map(c => c.I)), dv: Math.max(...cbs.map(c => c.sz.dv)), spec: 'Cu 1×A mm² (+ و −)، 1.5 kV DC، بمواسير مدفونة' }); }
  else { const kM = DR.factors({ cable: 'lv', method: 'buried', tGnd: P.tGnd, rho: P.rho, n: nTr, spaced: true }), Iac = o.Pac * 1000 / (Math.sqrt(3) * U.vLV * U.pf);
    invs.forEach(x => { const L = toSt(x); x.L = L; x.I = Iac; x.sz = sizeRun(DR.BASE.d2three.filter(r => r[0] >= 16), kM.k, 1.25 * Iac, (A, np) => Math.sqrt(3) * L * (Iac / np) * RHO_CU * U.pf / A / U.vLV * 100, U.dvMain, 4); });
    mainRows.push({ k: 'كابل AC للانفيرترات (انفيرتر ← المحطة)', der: kM, n: invs.length, Lmax: Math.max(...invs.map(x => x.L)), Lsum: invs.reduce((a, x) => a + x.L * x.sz.np, 0), A: Math.max(...invs.map(x => x.sz.A)), np: Math.max(...invs.map(x => x.sz.np)), Imax: Iac * 1.25, dv: Math.max(...invs.map(x => x.sz.dv)), spec: 'Cu XLPE 3×A mm² + PE، 0.6/1 kV، دفن مباشر' }); }
  // ---------- MV: stations → feeders → main 33 kV switchgear ----------
  const kWac = nInv * o.Pac, MW = kWac / 1000, off = o.off || null, hvFlag = !off && MW > U.hvMW, grid = off ? 'site' : U.grid === 'auto' ? (hvFlag ? 'hv132' : 'mv33') : U.grid; // NEPCO practice: one 33 kV connection carries ~20–30 MW; the grid impact study decides
  // the grid point (main 33 kV switchgear) stands outside the module field: the 📍 point when it is outside, else 14 m off the field's west end, mid-height
  const mv = mods.filter(Boolean), fu0 = Math.min(...mv.map(q => q.u)) - Y.mU, fu1 = Math.max(...mv.map(q => q.u)) + Y.mU, p0 = o.poc ? fr(o.poc) : null;
  const outF = p0 && (p0[0] < fu0 - 6 || p0[0] > fu1 + 6 || p0[1] < vBot - 6 || p0[1] > vTop + 6), poc = outF ? p0 : { 0: fu0 - 14, 1: (vTop + vBot) / 2 }, pocF = { u: poc[0], v: poc[1] };
  const oc = [poc[0] - (fu0 + fu1) / 2, poc[1] - (vTop + vBot) / 2], on = Math.hypot(oc[0], oc[1]) || 1, pocOut = [(F.u[0] * oc[0] + F.f[0] * oc[1]) / on, (F.u[1] * oc[0] + F.f[1] * oc[1]) / on], pocSrc = outF ? 'pin' : (p0 ? 'pin-inside' : 'auto');
  /* MV cables are buried along the roads and, across the field, in the aisle between two table rows: never diagonal over the tables.
     a → b: along a's road to the aisle nearest b, along that aisle to b's road, then along b's road to b */
  const rowsV = [...new Set(Y.tables.map(t => Math.round(t.vF * 100) / 100))].sort((a, c) => a - c), aisles = [rowsV[0] - Y.D - 1.5];
  rowsV.forEach((v, i) => { const nx = rowsV[i + 1]; aisles.push(nx == null ? v + 1.5 : (v + (nx - Y.D)) / 2); });
  const aisle = v => aisles.reduce((a, x) => Math.abs(x - v) < Math.abs(a - v) ? x : a, aisles[0]);
  const mvLeg = (a, b) => { const vA = aisle(b.v), q = []; if (Math.abs(vA - a.v) > 0.05) q.push({ u: a.u, v: vA }); if (Math.abs(b.u - a.u) > 0.05) q.push({ u: b.u, v: vA }); return q; }, // the corner points; b itself comes next
    plen0 = (q, a) => { let p = a, L = 0; q.forEach(x => { L += Math.abs(x.u - p.u) + Math.abs(x.v - p.v); p = x; }); return L; };
  const perF = Math.max(1, Math.floor(U.feederMVA * 1000 / (trKVA || 1) + 1e-9)), sorted = blocks.slice().sort((a, b) => (Math.abs(b.u - pocF.u) + Math.abs(b.v - pocF.v)) - (Math.abs(a.u - pocF.u) + Math.abs(a.v - pocF.v)));
  const nF = Math.ceil(sorted.length / perF), feeders = []; for (let f = 0; f < nF; f++) { const bs = sorted.filter((_, i) => i % nF === f); if (!bs.length) continue; // interleaved so the feeders carry about the same
    const ordered = bs.slice().sort((a, b) => (Math.abs(b.u - pocF.u) + Math.abs(b.v - pocF.v)) - (Math.abs(a.u - pocF.u) + Math.abs(a.v - pocF.v))); let L = 0; const pts = [];
    const bi = [], legs = []; let Scum = 0, I2L = 0; ordered.forEach((b, i) => { const nx = ordered[i + 1] || pocF, q = mvLeg(b, nx), lp = q.length ? q[q.length - 1] : b, Li = plen0(q, b) + Math.abs(nx.u - lp.u) + Math.abs(nx.v - lp.v) + 10; // the last corner → next station (or the POC) counts too
      bi.push(pts.length); pts.push(b, ...q); L += Li; Scum += b.nInv * o.Pac / U.pf; const Ii = Scum / (Math.sqrt(3) * U.mvKV); legs.push({ L: Li, I: Ii }); I2L += Ii * Ii * Li; }); pts.push(pocF);
    /* the feeder current builds up station by station: the first leg carries one station, the last leg all of them. Ieq = √(Σ Iᵢ² Lᵢ / L) gives the same I²R losses as the real legs (used by the economic section) */
    const S = bs.reduce((a, b) => a + b.nInv * o.Pac / U.pf, 0), I = S / (Math.sqrt(3) * U.mvKV); feeders.push({ f, bs: ordered, pts, bi, L, S, I, legs, Ieq: L > 0 ? Math.sqrt(I2L / L) : I }); }
  const kMV = DR.factors({ cable: 'mv', tGnd: P.tGnd, rho: P.rho, depth: +P.depthMV || DR.JO.depthMV, n: feeders.length });
  const sinp = Math.sqrt(1 - U.pf * U.pf), dvMV = (A, L, I) => Math.sqrt(3) * I * L / 1000 * (lk(DR.MV_R_AL, A) * U.pf + lk(DR.MV_X, A) * sinp) / (U.mvKV * 1000) * 100;
  /* off-grid: there is no grid behind the MV bus, so a fault is fed only by the inverters (≈ 1.2 × their rated current, electronic limit) */
  const IkInvMV = 1.2 * kWac / U.pf / (Math.sqrt(3) * U.mvKV), IkMVkA = off ? IkInvMV / 1000 : +(o.dc || {}).IkGrid || 25;
  const SminMV = (IkMVkA * 1000) * Math.sqrt(+(o.dc || {}).tClr || 0.5) / 94, mvT0 = DR.BASE.mvAl.filter(r => r[0] >= Math.max(95, SminMV - 1e-9)), mvT = mvT0.length ? mvT0 : DR.BASE.mvAl.slice(-1); /* fault duty beyond the largest cable: keep the largest, the SC check then fails and says so */ // conductor withstands the grid fault until the relay clears it (IEC 60364-4-43 adiabatic, Al XLPE k 94), ≥ 95 mm² (practice)
  feeders.forEach(fd => { fd.sz = sizeRun(mvT, kMV.k, fd.I, (A) => dvMV(A, fd.L, fd.I), U.dvMV, 1); });
  // export: to the utility substation at 33 kV (Shams Ma'an), or the plant's own 33/132 kV substation and a 132 kV line (Baynouna, IRPP)
  let exp = null; if (off) exp = { grid, n: 1, I: kWac / U.pf / (Math.sqrt(3) * U.mvKV), L: 0, sz: null, txt: 'المشروع منفصل عن الشبكة: لوحة الـ ' + U.mvKV + ' kV الرئيسية بتغذي أحمال المشروع عن طريق محول تنزيل ' + U.mvKV + '/0.4 kV عند الأحمال (قدرته حسب أقصى حمل فعلي)، وما في ربط ولا عداد بيع' };
  else if (grid === 'mv33') { const n = Math.max(1, Math.ceil(kWac / U.pf / 1000 / 18)), I = kWac / U.pf / n / (Math.sqrt(3) * U.mvKV), Lx = U.pocKm * 1000; // ~18 MVA per 33 kV export feeder (Shams Ma'an: 52 MW on 3)
    const kX = DR.factors({ cable: 'mv', tGnd: P.tGnd, rho: P.rho, depth: DR.JO.depthMV, n }), sx = sizeRun(mvT, kX.k, I, (A) => dvMV(A, Lx, I), 3, 1);
    exp = { grid, n, I, L: Lx, sz: sx, der: kX, txt: n + ' خط 33 kV من لوحة الـ MV الرئيسية لمحطة التحويل التابعة لشركة الكهرباء (' + U.pocKm + ' km)' }; }
  else { const S = kWac / U.pf / 1000, tr = pick(HVTR, S); exp = { grid, tr, nTr: 2, S, L: U.pocKm * 1000, flag: 'مقترح: فوق ' + U.hvMW + ' MW الربط على 33 kV بيحتاج أكثر من خط لمحطة NEPCO؛ القرار النهائي (33 أو 132 kV ونقطة الربط) من دراسة أثر الربط على الشبكة (Grid Impact Study) اللي بتعملها NEPCO', txt: 'محطة تحويل للمشروع 33/132 kV بمحولين، كل واحد ' + tr + ' MVA بيحمل كل الإنتاج لحاله (IRPP §3.4.1.6)، وخط هوائي 132 kV ' + U.pocKm + ' km لمحطة NEPCO' }; }
  if (hvFlag && grid === 'mv33') exp.flag = '⚠ المحطة ' + r1(MW) + ' MW أكبر من حد ' + U.hvMW + ' MW لربط 33 kV: الأداة بتقترح محطة 33/132 kV وربط على 132 kV مع NEPCO. القرار النهائي من دراسة أثر الربط (Grid Impact Study)';
  // ---------- trenches (frame coordinates → world) for the drawing ----------
  const segs = [], seg = (k, a, b) => segs.push({ k, a: wd(a[0], a[1]), b: wd(b[0], b[1]) });
  feeders0.forEach(x => { const s = stOf(x.b); if (!s) return; seg('dc', [x.u, x.v], [s.u, x.v]); seg('dc', [s.u, x.v], [s.u, s.v]); });
  feeders.forEach(fd => { for (let i = 0; i + 1 < fd.pts.length; i++) { const a = fd.pts[i], b = fd.pts[i + 1]; seg('mv', [a.u, a.v], [b.u, b.v]); } }); // already along roads and aisles
  const tLen = k => { const set = new Set(); segs.filter(s => s.k === k).forEach(s => { const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), n = Math.max(1, Math.round(L)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; set.add(Math.round(s.a[0] + (s.b[0] - s.a[0]) * t) + ':' + Math.round(s.a[1] + (s.b[1] - s.a[1]) * t)); } }); return set.size; };
  // ---------- losses at STC (cables only) ----------
  const Pdc = o.kWp * 1000, lS = str.reduce((a, s, i) => a + 2 * sL[i] * RHO_CU / sS.A * m.Imp * m.Imp, 0) / Pdc;
  const lM = U.topo === 'central' ? cbs.reduce((a, c) => a + 2 * c.L * RHO_CU / c.sz.A / c.sz.np * Math.pow(c.I / 1.25, 2), 0) / Pdc : invs.reduce((a, x) => a + 3 * x.L * RHO_CU / x.sz.A / x.sz.np * x.I * x.I, 0) / (kWac * 1000);
  const lMV = feeders.reduce((a, fd) => a + 3 * fd.I * fd.I * lk(DR.MV_R_AL, fd.sz.A) * fd.L / 1000, 0) / (kWac * 1000);
  /* every cable group per topology, with its derating chain (string inverters: no DC main cable, the trunk is LV AC inverter → LV panel) */
  const cab = (id, x) => Object.assign({ id }, x), Iz0 = (T, A) => lk(T, A), cables = [];
  { const Isn = 1.25 * m.Isc, IzT = Iz0(DR.BASE.pvSurf2, sS.A); cables.push(cab('string', { ac: false, type: 'H1Z2Z2-K 1×' + sS.A + ' mm² Cu (EN 50618), 1.5 kV DC', A: sS.A, np: 1, n: str.length, Lmax: r1(sLmax), Lsum: r1(2 * sLsum), Ib: r2(Isn), IzTab: IzT, der: kS, Iz: r1(IzT * kS.k), dv: r2(2 * sLmax * m.Imp * RHO_CU / sS.A / Vstr * 100), lossW: Math.round(lS * Pdc), lossPct: r2(lS * 100), ok: IzT * kS.k >= Isn && !sS.over })); /* ampacity and the voltage-drop limit */ }
  if (U.topo === 'central') { const M = mainRows[0], c0 = cbs.reduce((a, c) => c.sz.A >= a.sz.A ? c : a, cbs[0]);
    cables.push(cab('dc_main', { ac: false, type: 'Cu XLPE 1×' + M.A + ' mm² (+ و −)' + (vc ? ' × ' + M.np + ' زوج لكل صندوق (زوج لكل MPPT)' : '') + ' 1.5 kV DC, مواسير مدفونة', A: M.A, np: M.np, n: cbs.length, runs: 2 * cbs.reduce((a, c) => a + c.sz.np, 0), Lmax: r1(M.Lmax), Lsum: r1(M.Lsum), Ib: r1(M.Imax), IzTab: Iz0(DR.BASE.d1two, c0.sz.A), der: M.der, Iz: r1(c0.sz.Iz), dv: r2(M.dv), lossW: Math.round(lM * Pdc), lossPct: r2(lM * 100), ok: !cbs.some(c => c.sz.over) })); }
  else { const M = mainRows[0], x0 = invs.reduce((a, x) => x.sz.A * x.sz.np >= a.sz.A * a.sz.np ? x : a, invs[0]);
    cables.push(cab('lv_ac', { ac: true, type: 'Cu XLPE 3×' + M.A + ' mm² + PE 0.6/1 kV' + (M.np > 1 ? ' × ' + M.np + ' بالتوازي' : '') + ', دفن مباشر', A: M.A, np: M.np, n: invs.length, V: U.vLV, Lmax: r1(M.Lmax), Lsum: r1(M.Lsum), Ib: r1(M.Imax), IzTab: Iz0(DR.BASE.d2three, x0.sz.A), der: M.der, Iz: r1(x0.sz.Iz), dv: r2(M.dv), lossW: Math.round(lM * kWac * 1000), lossPct: r2(lM * 100), ok: !invs.some(x => x.sz.over) })); }
  feeders.forEach(fd => cables.push(cab('mv_feeder_' + (fd.f + 1), { ac: true, type: 'Al XLPE 18/30(36) kV 3×1×' + fd.sz.A + ' mm² trefoil', A: fd.sz.A, np: 1, n: 1, V: U.mvKV * 1000, Lmax: r1(fd.L), Lsum: r1(fd.L), Ib: r1(fd.I), IzTab: lk(mvT, fd.sz.A), der: kMV, Iz: r1(fd.sz.Iz), dv: r2(fd.sz.dv), lossW: Math.round(3 * fd.I * fd.I * lk(DR.MV_R_AL, fd.sz.A) * fd.L / 1000), lossPct: r2(3 * fd.I * fd.I * lk(DR.MV_R_AL, fd.sz.A) * fd.L / 1000 / (kWac * 10)), ok: !fd.sz.over })));
  /* ---------- phase 2: DC protection, inverter derating, LV board, short-circuit withstand of the cables ---------- */
  const D = o.dc || {}, site = o.site || {}, nMPPT = +o.nMPPT || 0, central = U.topo === 'central';
  const fz = central ? PE.stringFuse({ Np: vc ? spm : U.cbIn, Isc: m.Isc, fuseMax: D.fuseMax, bif: D.bif, rear: D.rear }) // a combiner joins cbIn strings (vc: spm strings on each of its MPPT bar pairs)
    : PE.stringFuse({ Np: nMPPT ? Math.ceil(o.nstr / nMPPT) : 2, Isc: m.Isc, fuseMax: D.fuseMax, bif: D.bif, rear: D.rear, selfProt: D.selfProt });
  const dcProt = { at: central ? 'combiner' : 'mppt', strings_per_point: fz.Np, fuse: fz, isolator: central ? 'مفتاح فصل DC بالحمل بكل Combiner (IEC 60947-3، DC-PV2، 1500 V، ≥ 1.25 × Isc الصندوق) + قاطع/فاصل مدخل بالانفيرتر' : 'مفتاح DC مدمج بالانفيرتر (IEC 60947-3 / IEC 62109) — تأكد من الداتا شيت',
    spd: D.lps ? 'SPD DC Type 1+2 (Iimp ≥ 5 kA، Ucpv ≥ ' + Math.round(1.2 * o.ns * m.Voc) + ' V) لأن في مانعة صواعق خارجية (IEC 61643-32)' : 'SPD DC Type 2 (In 20 kA، Ucpv ≥ ' + Math.round(1.2 * o.ns * m.Voc) + ' V) بالانفيرتر' + (central ? ' وبكل Combiner' : '') + ' (IEC 60364-7-712 / IEC 61643-32)',
    imd: 'مراقبة العزل (Riso) والتيار المتبقي RCMU: مدمجة بالانفيرتر (IEC 62109-2)؛ المصفوفة غير مؤرضة (IT) على 1500 V', pid: 'ألواح N-type (TOPCon) أقل عرضة لـ PID؛ مع P-type فعّل PID recovery بالانفيرتر أو أرّض القطب السالب حسب الصانع',
    color: 'DC: + أحمر، − أسود (H1Z2Z2-K)، علامة القطبية على كل طرف، فحص القطبية قبل الإغلاق (IEC 62446-1)' };
  const invD = PE.invDerate({ topo: vc ? 'string' : U.topo, tAmb: site.tMax, alt: site.alt, Pac: o.Pac, curve: D.invCurve, altMax: D.invAltMax });
  const Iinv = o.Pac * 1000 / U.pf / (Math.sqrt(3) * U.vLV), SkGrid = off ? Math.max(1e-6, 1.2 * (kWac / U.pf - kVAblk) / 1000) : Math.sqrt(3) * U.mvKV * (+D.IkGrid || 25), /* off-grid: only the other blocks' inverters feed a block's LV board */ lvb = PE.lvBoard({ trKVA, uk: ZK(trKVA), vLV: U.vLV, nInv: perB, Iinv, SkGrid, invOCPDmax: D.invOCPD });
  const tLV = 0.1, tMV = +D.tClr || 0.5, IkMV = IkMVkA * 1000;
  /* string inverters in the container: each one's short AC cable on the tray to its breaker in the LV board (a central inverter: bars that come with the station) */
  if (vc) { const Ia = 1.25 * o.Pac * 1000 / U.pf / (Math.sqrt(3) * U.vLV), kI = DR.factors({ cable: 'lv', method: 'tray', tAir: 45, n: Math.min(9, perB) }), at = x => { const b = stOf(x.b), c = b && b.room && b.room.conts[0]; return c ? Math.abs(x.cs - (c.s + c.dir * (c.len / 2 - LVW / 2))) + 4 : 6; }, Ls = invs.map(at), Lm = Math.max(...Ls), tb = DR.BASE.acWall, Smin = PE.scCheck({ A: 1, IkA: lvb.Ik * 1000, t: tLV }).Smin; // the section also has to survive the board's fault current until the breaker opens
    const z = sizeRun(tb, kI.k, Ia, (A, np) => A * np < Smin ? 99 : Math.sqrt(3) * Lm * Ia / 1.25 / np * RHO_CU * U.pf / A / U.vLV * 100, U.dvMain), lL = invs.reduce((a, x, i) => a + 3 * Ls[i] * RHO_CU / z.A / z.np * (Ia / 1.25) ** 2, 0);
    cables.splice(2, 0, cab('lv_in', { ac: true, type: 'Cu XLPE 3×' + z.A + ' mm² + PE 0.6/1 kV' + (z.np > 1 ? ' × ' + z.np + ' بالتوازي' : '') + ', على حامل جوا الحاوية', A: z.A, np: z.np, n: invs.length, V: U.vLV, Lmax: r1(Lm), Lsum: r1(Ls.reduce((a, L) => a + L * z.np, 0)), Ib: r1(Ia), IzTab: Iz0(tb, z.A), der: kI, Iz: r1(z.Iz), dv: r2(z.dv), lossW: Math.round(lL), lossPct: r2(lL / (kWac * 10)), ok: !z.over })); }
  cables.forEach(c => { if (/^lv_/.test(c.id)) c.sc = PE.scCheck({ A: c.A, np: c.np, IkA: lvb.Ik * 1000, t: tLV }); else if (/^mv/.test(c.id)) c.sc = PE.scCheck({ A: c.A, IkA: IkMV, t: tMV, al: true });
    else if (c.id === 'dc_main') c.sc = { ok: true, txt: 'تيار القصر DC محدود بـ Isc المصفوفة (' + r1(1.25 * m.Isc * U.cbIn) + ' A) ← الكابل محسوب على 1.25 × Isc' }; else c.sc = { ok: fz.ok, txt: fz.need ? 'محمي بفيوز gPV ' + fz.In + ' A' : 'التيار العكسي ≤ فيوز اللوح' };
    c.ok = c.ok && c.sc.ok; });
  /* protection coordination: settings of every over-current device inverter feeder → ACB → transformer 50/51 → feeder 51 → incomer, and the selectivity checks (lib/engine/protco.js) */
  const lvc = cables.find(c => /^lv_/.test(c.id)), prot = (off ? PC.coordOff : PC.coord)({ trKVA, uk: ZK(trKVA), vLV: U.vLV, mvKV: U.mvKV, IkGrid: +D.IkGrid || 25, IkGridMin: +D.IkGridMin || 0, Ilv: trKVA * 1000 / (Math.sqrt(3) * U.vLV), acb: lvb.acb, mccb: lvb.mccb, Iinv,
    IkTrLV: lvb.IkTr, feeders: feeders.map(fd => ({ f: fd.f, I: fd.I, L: fd.L, A: fd.sz.A })), Itot: kWac / U.pf / (Math.sqrt(3) * U.mvKV), tClr: tMV, tUp: +D.tUp || 1, cti: +D.cti || 0.3, curve: D.relCurve || 'SI', lvCab: lvc ? { Iz: lvc.Iz } : null });
  /* ---------- the cable network for the 3D and the site: every cable on its own route (from → to), its size, rating, derating and voltage drop,
     and every device with its protections. Routes: a string's leads run along the back of its table to the table end nearest its inverter / combiner,
     then along the corridor behind the row and across to it; inverter / combiner → station along the row corridor and the road; feeders station to station */
  /* tables in build order, block by block: a table belongs to the block of (most of) its strings; inside the block row by row,
     serpentine (left → right, then back), so the crew walks the block once. Label B<block>-T<nn>; the blocks themselves are built nearest the entrance first */
  const tabs = []; { const byT = {}; str.forEach(s => { (byT[s.tid] = byT[s.tid] || []).push(s); });
    Y.tables.forEach(t => { const ss = byT[t.id]; if (!ss) return; const bc = {}; ss.forEach(s => { bc[s.blk] = (bc[s.blk] || 0) + 1; }); tabs.push({ t, b: +Object.keys(bc).sort((a, c) => bc[c] - bc[a] || a - c)[0], ss: ss.slice().sort((a, c) => a.k - c.k) }); });
    const byB = {}; tabs.forEach(x => (byB[x.b] = byB[x.b] || []).push(x));
    Object.keys(byB).forEach(b => { const rows = {}; byB[b].forEach(x => { const r = Math.round(x.t.vF * 4); (rows[r] = rows[r] || []).push(x); });
      let n = 0; Object.keys(rows).map(Number).sort((a, c) => c - a).forEach((r, ri) => { const L = rows[r].sort((a, c) => a.t.u0 - c.t.u0); if (ri % 2) L.reverse(); L.forEach(x => { x.n = ++n; }); }); });
    tabs.forEach(x => { x.lab = 'B' + (x.b + 1) + '-T' + String(x.n).padStart(2, '0'); }); }
  const bOrd = blocks.map(x => x.b).sort((a, c) => a - c); // already numbered in build order
  { const bo = {}; bOrd.forEach((b, i) => { bo[b] = i; }); let o2 = 0; tabs.slice().sort((a, c) => (bo[a.b] ?? 1e9) - (bo[c.b] ?? 1e9) || a.n - c.n).forEach(x => { x.ord = ++o2; }); }
  const tabLab = {}; tabs.forEach(x => { tabLab[x.t.id] = x.lab; });
  /* the DC inputs of each inverter / combiner: string inverters take neighbouring strings on the same MPPT (≤ ⌈n / nMPPT⌉ each); a combiner has one fused input per string */
  const nMP = +o.nMPPT || 0, inp = new Map(); (U.topo === 'central' ? cbs : invs).forEach(h => { const ss = h.ss.slice().sort((a, c) => a.k - c.k), n = ss.length, step = Math.min(0.1, (U.topo === 'central' ? 0.8 : 0.9) / Math.max(1, n));
    ss.forEach((s, j) => inp.set(s, { j: j + 1, mp: vc ? h.mp0 + Math.floor(j / spm) + 1 : nMP ? Math.floor(j * Math.min(nMP, n) / n) + 1 : j + 1, off: (j - (n - 1) / 2) * step })); });
  const net = { off: !!off, cables: [], eq: [], fh: [], tabs: [], fhC: null }, R2 = x => Math.round(x * 100) / 100, wp = q => { const w = wd(q[0], q[1]); return [R2(w[0]), R2(w[1])]; }, plen = q => q.reduce((a, p, i) => i ? a + Math.hypot(p[0] - q[i - 1][0], p[1] - q[i - 1][1]) : 0, 0);
  /* a string's outline on its table: per module row, 4 corners [x, y, height] on the tilted module plane (drawn as one framed area with its name) */
  const sbY = Math.sin(Y.b), gR = Y.nr > 1 ? g : 0, rcOf = s => (s.runs || []).map(r => { const a0 = r.j * (Y.mS + gR), a1 = a0 + Y.mS, u0 = r.u0 - Y.mU / 2 + 0.03, u1 = r.u1 + Y.mU / 2 - 0.03;
    return [[u0, a0], [u1, a0], [u1, a1], [u0, a1]].map(([u, a]) => { const w = wp([u, r.vF - a * cb]); return [w[0], w[1], R2(Y.h1 + a * sbY)]; }); });
  { const Imp = m.Imp, IzS = lk(DR.BASE.pvSurf2, sS.A) * kS.k, fuseTxt = fz.need ? 'فيوز gPV ' + fz.In + ' A على + و − ' + (central ? 'بالكومباينر' : 'بمدخل الـ MPPT') : 'بدون فيوز: ' + fz.why;
    str.forEach(s => { const h = host(s); if (!h) return; const ip = inp.get(s) || { j: 1, mp: 1, off: 0 }, off = ip.off;
      const eu = h.u < s.u ? s.u0 - Y.mU / 2 : s.u1 + Y.mU / 2, cv = inGap(s) + off, q = [[eu, s.v], [eu, cv], [h.u + off, cv], [h.u + off, h.v]], L = plen(q) + 2, dv = 2 * L * Imp * RHO_CU / sS.A / Vstr * 100;
      net.cables.push({ id: 'S' + (s.k + 1), k: 'str', b: s.blk, from: 'String S' + (s.k + 1) + ' (الطاولة ' + (tabLab[s.tid] || 'T' + s.tid) + ')', to: (central ? 'CB' + h.id + ' مدخل ' + ip.j + (vc ? ' (MPPT' + ip.mp + ')' : '') : 'INV' + (h.i + 1) + ' MPPT' + ip.mp), pts: q.map(wp), se: [wp(s.m0), wp(s.m1)], ns: o.ns, tl: tabLab[s.tid] || 'T' + s.tid, L: R2(L), A: sS.A, np: 1, mat: 'Cu',
        type: 'H1Z2Z2-K 1×' + sS.A + ' mm² (+ أحمر، − أسود)، 1.5 kV DC', Ib: R2(1.25 * m.Isc), Iz: R2(IzS), kd: kS.k, dv: R2(dv), V: Math.round(Vstr), prot: fuseTxt, pair: true, rc: rcOf(s) });
      /* the string's protection point where its cable lands: a fuse holder (+ and −) when the reverse current needs one, else the MPPT input itself */
      const hid = central ? 'CB' + h.id : 'INV' + (h.i + 1);
      net.fh.push({ k: s.k + 1, b: s.blk, /* one-based string number, as on the cables and cards */ host: hid, j: ip.j, mp: ip.mp, p: wp([h.u + off, h.v]), tl: tabLab[s.tid] || 'T' + s.tid, L: R2(L), dv: R2(dv) }); }); }
  /* what a cable's card needs to show its equations with numbers and their sources (the per-cable values stay on the cable) */
  net.calcK = { Isc: m.Isc, Imp: m.Imp, Vstr: Math.round(Vstr), ns: o.ns, rho: RHO_CU, pf: U.pf, vLV: U.vLV, mvKV: U.mvKV, Pac: o.Pac, dvStr: 1, dvMain: U.dvMain, dvMV: U.dvMV, fuse: fz, sinp: Math.sqrt(1 - U.pf * U.pf),
    der: { str: kS, dcm: central ? mainRows[0].der : null, lv: central ? null : mainRows[0].der, mv: kMV }, base: { str: 'pvSurf2', dcm: 'd1two', lv: 'd2three', mv: 'mvAl' }, mccb: lvb.mccb, outType: lvb.outType, relF: (d => d ? 'ريليه الخط 51: CT ' + d.CT + '، I> = 1.2 × ' + r1(d.In) + ' → ' + Math.round(d.Is) + ' A، ' + d.curve + ' TMS ' + d.tms + ' (t = TMS × 0.14 / ((I/Is)^0.02 − 1)، فرق ' + prot.cti + ' s عن ريليه المحول)' : '')(prot.devs.find(x => x.id === 'FDR')) };
  net.fhC = { need: !!fz.need, central, ns: o.ns, voc: Math.round(o.ns * m.Voc), isc: R2(m.Isc), A: sS.A, fuse: fz.need ? 'فيوز gPV ' + fz.In + ' A، 1500 V DC، 10×85 mm (IEC 60269-6) بحامل قابل للفصل على + وحامل على −' : 'بدون فيوز: ' + fz.why,
    iso: central ? 'الكومباينر: فاصل بالحمل + SPD DC؛ افصل الفاصل قبل فتح حامل الفيوز' : 'الانفيرتر: مفتاح DC مدمج + SPD DC؛ افصل مفتاح الـ DC قبل فك الكونكتر' };
  if (central) cbs.forEach(c => { const st = stOf(c.b); if (!st) return; const d = dcIn(c), x = ivOf(c), vo = d.v + d.w * 1.5, uo = d.u + d.w * 1.1, q = st.room && d.rot ? [[c.u, c.v], [uo, c.v], [uo, d.v], [d.u - d.w * 0.25, d.v]] : st.room ? [[c.u, c.v], [c.u, vo], [d.u, vo], [d.u, d.v], [d.u, d.v - d.w * 0.6]] : [[c.u, c.v], [st.u, c.v], [st.u, st.v]];
    net.cables.push({ id: 'DC-CB' + c.id, k: 'dcm', b: c.b, from: 'CB' + c.id + ' (' + c.ss.length + ' string)', to: (x ? 'INV' + (x.i + 1) + ' مدخل DC ' + d.j : 'محطة ' + (c.b + 1)) + ' (غرفة الكهرباء ' + (c.b + 1) + ')', se: [wp(q[0]), wp(q[q.length - 1])], pts: q.map(wp), L: R2(c.L), A: c.sz.A, np: c.sz.np, mat: 'Cu',
      type: 'Cu XLPE 1×' + c.sz.A + ' mm² (+ و −)' + (vc ? ' × ' + c.outs + ' زوج (زوج لكل MPPT)' : c.sz.np > 1 ? ' × ' + c.sz.np : '') + '، 1.5 kV DC، مواسير مدفونة', outs: c.outs, Ib: R2(c.I), Iz: R2(c.sz.Iz), kd: mainRows[0].der.k, dv: R2(c.sz.dv), V: Math.round(Vstr), prot: vc ? 'فاصل DC بالحمل لكل MPPT بصندوق التجميع + فاصل DC لكل MPPT بخزانة الـ DC داخل الحاوية (زوج واحد على كل MPPT: ما في مصدر ثاني يرجّع تيار، فما بيلزم فيوز على الزوج)' : 'فاصل DC بالحمل بالكومباينر + فيوز NH gPV على + و − لكل مدخل بخزانة الـ DC داخل الحاوية' }); });
  else invs.forEach(x => { const st = stOf(x.b); if (!st) return; const q = [[x.u, x.v], [st.u, x.v], [st.u, st.v]];
    net.cables.push({ id: 'AC-INV' + (x.i + 1), k: 'lv', b: x.b, from: 'INV' + (x.i + 1), to: 'لوحة LV بمحطة ' + (x.b + 1), pts: q.map(wp), L: R2(x.L), A: x.sz.A, np: x.sz.np, mat: 'Cu',
      type: 'Cu XLPE 3×' + x.sz.A + ' mm² + PE' + (x.sz.np > 1 ? ' × ' + x.sz.np : '') + '، 0.6/1 kV، دفن مباشر', Ib: R2(x.I), Iz: R2(x.sz.Iz), kd: mainRows[0].der.k, dv: R2(x.sz.dv), V: U.vLV, prot: (lvb.outType || 'MCCB') + ' ' + lvb.mccb + ' A بلوحة الـ LV (حماية الكابل والانفيرتر)' }); });
  feeders.forEach(fd => net.cables.push({ id: 'MV' + (fd.f + 1), k: 'mv', b: fd.bs[0] ? fd.bs[0].b : 0, from: 'محطات ' + fd.bs.map(b => b.b + 1).join('، '), to: 'لوحة ' + U.mvKV + ' kV الرئيسية', pts: fd.pts.map(p => wp([p.u, p.v])), L: R2(fd.L), A: fd.sz.A, np: 1, mat: 'Al',
    bs: fd.bs.map(b => b.b), bi: fd.bi, Ieq: R2(fd.Ieq), legs: fd.legs.map(x => ({ L: R2(x.L), I: R2(x.I) })), /* where each station sits on the route: a string's energy enters the feeder there */ type: 'Al XLPE 18/30(36) kV 3×1×' + fd.sz.A + ' mm² trefoil', Ib: R2(fd.I), Iz: R2(fd.sz.Iz), kd: kMV.k, dv: R2(fd.sz.dv), V: U.mvKV * 1000, prot: 'قاطع vacuum بلوحة الـ ' + U.mvKV + ' kV (50/51، 50N/51N) + RMU بكل محطة' }));
  const ang = Math.atan2(F.u[1], F.u[0]);
  const isoA = I => Math.ceil(I * 1.25 / 50) * 50, mpG = c => { const g = {}; c.ss.forEach(x => { const q = inp.get(x); (g[q.mp] = g[q.mp] || []).push(x.k + 1); }); return Object.keys(g).map(Number).sort((a, d) => a - d).map(mp => ({ mp, ss: g[mp].sort((a, d) => a - d) })); };
  /* what is inside each box, for the drawings: one group of strings per + / − bar pair (vc: per MPPT), its bar, switch and output cable */
  if (central) cbs.forEach(c => { c.box = { id: 'CB' + c.id, groups: vc ? mpG(c) : [{ mp: 0, ss: c.ss.map(x => x.k + 1).sort((a, d) => a - d) }], fuse: fz.need ? fz.In : 0, why: fz.why, iso: isoA(c.Io), bus: busPick(c.Io), Io: r1(c.Io), ucpv: Math.round(1.2 * o.ns * m.Voc), A: c.sz.A, np: vc ? 1 : c.sz.np, inv: (ivOf(c) || { i: -1 }).i + 1 }; });
  if (central) cbs.forEach(c => net.eq.push({ id: 'CB' + c.id, k: 'cb', b: c.b, p: wp([c.u, c.v]), a: ang, title: 'صندوق تجميع CB' + c.id + ' · ' + c.ss.length + ' string',
    lines: ['المداخل: S' + c.ss.map(x => x.k + 1).sort((a2, b2) => a2 - b2).join('، S'), fz.need ? 'فيوز gPV ' + fz.In + ' A × ' + 2 * c.ss.length + ' (على + و −)، 1500 V DC، IEC 60269-6' : 'فيوزات: ' + fz.why,
      vc ? 'المجموعات (كل مجموعة على قضبان + / − لحالها، ما بتختلط مع غيرها): ' + mpG(c).map(g => 'MPPT' + g.mp + ' = S' + g.ss.join(' + S')).join(' · ') : '',
      'فاصل بالحمل ' + isoA(c.Io) + ' A' + (vc ? ' × ' + c.outs + ' (واحد لكل MPPT)' : '') + '، 1500 V DC (IEC 60947-3، DC-PV2)', 'SPD DC Type 2، Ucpv ≥ ' + Math.round(1.2 * o.ns * m.Voc) + ' V', 'الخرج: كابل DC-CB' + c.id + ' ' + c.sz.A + ' mm² Cu (+ و −)' + (c.sz.np > 1 ? ' × ' + c.sz.np : '') + '، ' + r1(c.L) + ' m، ' + r1(c.I) + ' A ← INV' + ((ivOf(c) || { i: -1 }).i + 1) + ' مدخل DC ' + dcIn(c).j + ' بغرفة الكهرباء (الحاوية) ' + (c.b + 1),
      'ترتيب الحمايات داخل الصندوق: كل string ← ' + (fz.need ? 'فيوز + وفيوز −' : 'ترمنال + وترمنال −') + ' ← قضيب + وقضيب −' + (vc ? ' لكل MPPT' : '') + ' ← SPD ← فاصل بالحمل ← كابل الخرج',
      '📐 تيار الخرج' + (vc ? ' لكل MPPT' : '') + ' = 1.25 × Isc × n = 1.25 × ' + m.Isc + ' × ' + (vc ? Math.min(spm, c.ss.length) : c.ss.length) + ' = ' + r1(c.Io) + ' A؛ الفاصل ≥ 1.25 × ' + r1(c.Io) + ' A [IEC 60947-3، IEC 62548 §7.4]',
      fz.need ? '📐 الفيوز: (Np − 1) × 1.25·Isc = ' + fz.rev + ' A > أقصى فيوز للوح ' + fz.fuseMax + ' A ← فيوز بين 1.5 و 2.4 × Isc = ' + fz.In + ' A [IEC 62548 §7.3]' : '📚 ' + fz.why,
      '📐 SPD: Ucpv ≥ 1.2 × Voc × ns = 1.2 × ' + m.Voc + ' × ' + o.ns + ' = ' + Math.round(1.2 * o.ns * m.Voc) + ' V [IEC 61643-32]'].filter(Boolean) }));
  /* the inverters inside the electrical room of each station: their DC inputs (one per combiner, fused) and their AC output to the LV board in the same room */
  if (central) invs.forEach(x => { const L = cbs.filter(c => c.inv === x.i).sort((a, c) => a.id - c.id); if (!L.length) return; const nIn = L.length, Idc = L.reduce((a, c) => a + c.I, 0), fu = c => [63, 80, 100, 125, 160, 200, 250, 315, 355, 400, 500, 630, 800].find(f => f >= c.I) || 800;
    net.eq.push({ id: 'INV' + (x.i + 1), k: 'inv', room: true, b: x.b, p: wp([x.u, x.v]), a: ang, dcf: L.map((c, j) => ({ id: 'CB' + c.id, n: c.ss.length, I: r1(c.Io), A: c.sz.A, outs: c.outs, mp0: c.mp0 || 0, nh: vc ? 0 : fu(c), iso: isoA(c.Io) })), title: 'انفيرتر INV' + (x.i + 1) + ' · ' + o.Pac + ' kW (غرفة الكهرباء ' + (x.b + 1) + ')',
      lines: [nIn + ' مدخل DC من ' + nIn + ' صندوق تجميع · ' + x.ss.length + ' string · ' + r1(Idc) + ' A DC'].concat(L.map((c, j) => 'مدخل DC ' + (j + 1) + ' ← CB' + c.id + ' (' + c.ss.length + ' string): ' + c.sz.A + ' mm²' + (c.sz.np > 1 ? ' × ' + c.sz.np : '') + '، ' + r1(c.L) + ' m، ' + r1(c.I) + ' A ← ' + (vc ? 'فاصل DC ' + isoA(c.Io) + ' A لكل MPPT (MPPT' + (c.mp0 + 1) + (c.outs > 1 ? '–' + (c.mp0 + c.outs) : '') + ')' : 'فيوز gPV NH ' + fu(c) + ' A على + و −')),
        [vc ? 'بعد فاصل كل MPPT: كل زوج بيتفرع على مداخل الـ MC4 لنفس الـ MPPT (' + spm + ' مدخل)، لأن كونكتر واحد ما بيحمل تيار الزوج كله' : '', 'SPD DC Type 2 بخزانة الـ DC (الكابل من الصندوق أطول من 10 m) + مفتاح DC بالانفيرتر · مراقبة العزل Riso', 'AC: ' + U.vLV + ' V، ' + Math.round(Iinv) + ' A ← ' + (lvb.outType || 'MCCB') + ' ' + lvb.mccb + ' A بلوحة الـ LV بالحاوية ← المحول ' + trKVA + ' kVA']).filter(Boolean) }); });
  else invs.forEach(x => net.eq.push({ id: 'INV' + (x.i + 1), k: 'inv', b: x.b, p: wp([x.u, x.v]), a: ang, title: 'انفيرتر INV' + (x.i + 1) + ' · ' + o.Pac + ' kW',
    lines: [x.ss.length + ' string: S' + x.ss.map(z => z.k + 1).sort((a2, b2) => a2 - b2).join('، S'), 'الطاولات: ' + [...new Set(x.ss.map(z => z.tid))].map(t => tabLab[t] || 'T' + t).sort().join('، '),
      fz.need ? 'حاملات الفيوز: ' + x.ss.length + ' × 2 (gPV ' + fz.In + ' A)' : 'المداخل: ' + x.ss.length + ' string على ' + Math.min(nMP || x.ss.length, x.ss.length) + ' MPPT، ' + fz.Np + ' string/MPPT بدون فيوز',
      'DC: ' + (fz.need ? 'فيوز gPV ' + fz.In + ' A' : 'بدون فيوزات (' + fz.Np + ' string/MPPT)') + '، مفتاح DC مدمج، SPD DC Type 2', 'القدرة بالموقع ' + invD.PacSite + ' kW على ' + invD.tAmb + '°C',
      'AC: ' + U.vLV + ' V، ' + Math.round(x.I) + ' A ← ' + (lvb.outType || 'MCCB') + ' ' + lvb.mccb + ' A بلوحة الـ LV', 'كابل AC: ' + x.sz.A + ' mm² Cu' + (x.sz.np > 1 ? ' × ' + x.sz.np : '') + '، ' + r1(x.L) + ' m، هبوط ' + r2(x.sz.dv) + '٪'] }));
  const RD = id => prot.devs.find(d => d.id === id), rel = d => 'CT ' + d.CT + ' · I> ' + Math.round(d.Is) + ' A · ' + d.curve + ' TMS ' + d.tms + (d.I50 ? ' · I>> ' + Math.round(d.I50) + ' A / ' + d.t50 + ' s' : ' · I>> OFF');
  const ST_REL = 'ريليه المحول: ' + rel(RD('TR')) + ' · ACB: Ir ' + Math.round(RD('ACB').Ir) + ' A، Isd ' + Math.round(RD('ACB').Isd) + ' A / 0.2 s';
  blocks.forEach(b => net.eq.push({ id: 'ST' + (b.b + 1), k: 'st', b: b.b, p: wp([b.u, b.v]), a: ang + (b.onRoad ? Math.PI / 2 : 0), title: 'محطة ' + (b.b + 1) + ' · محول ' + trKVA + ' kVA',
    lines: [b.nInv + (central && !vc ? ' انفيرتر مركزي' : ' انفيرتر') + ' · ' + U.vLV + ' V / ' + U.mvKV + ' kV · Dy11 · Uk ' + ZK(trKVA) + '٪', 'تحميل المحول ' + r1(trLoad) + '٪ بعد التخفيض',
      b.room ? 'الحاوية: ' + contTxt(b.room) + ' · فيها ' + b.nInv + ' انفيرتر وخزانة DC لكل واحد ولوحة الـ LV · تهوية ≈ ' + b.room.air.toLocaleString('en-US') + ' m³/h لحرارة ' + b.room.heat + ' kW' : '', 'لوحة LV: ' + (lvb.acb ? 'ACB ' + lvb.acb + ' A' : '⚠ أكبر من 6300 A') + '، قضبان ' + lvb.busT + '، Icu ' + lvb.Icu + ' kA، SPD T1+2', 'حماية المحول: DGPT2/Buchholz، حرارة الزيت والملفات',
      'RMU 36 kV 630 A 25 kA: قاطع vacuum للمحول (50/51) + مدخل/مخرج للخط', ST_REL,
      '📐 S البلوك = n × Pac / PF = ' + b.nInv + ' × ' + o.Pac + ' / ' + U.pf + ' = ' + Math.round(b.nInv * o.Pac / U.pf) + ' kVA؛ S_tr ≥ S / (k × ' + U.trMax + '%) = ' + Math.round(trNeed) + ' kVA → ' + trKVA + ' kVA (k = ' + trD.k + ' حرارة وارتفاع وتوافقيات) [IEC 60076-2/-7، IEEE C57.110]',
      '📐 تيار الـ LV = S_tr / (√3 × V) = ' + trKVA + '000 / (√3 × ' + U.vLV + ') = ' + Math.round(trKVA * 1000 / (Math.sqrt(3) * U.vLV)) + ' A → ACB × 1.1 [IEC 60947-2]؛ Ik = 1.05 × In / (uk + S/Sk) = ' + lvb.IkTr + ' kA [IEC 60909]'].filter(Boolean) }));
  net.eq.push({ id: 'MSW', k: 'msw', b: -1, p: wp([pocF.u, pocF.v]), a: ang, title: 'لوحة ' + U.mvKV + ' kV الرئيسية', lines: [feeders.length + ' خط من المحطات + ' + (off ? 'مخرج لأحمال المشروع' : 'مخرج للشبكة'), off ? 'الحماية: تفاضلية 87 على القضبان والخطوط والمحولات، 51V، 51N، 27/59، 81O/U' : 'حماية الربط: 50/51، 50N/51N، 67N، 27/59، 81O/U، df/dt، 25', 'خطوط: ' + rel(RD('FDR')), (off ? 'مخرج الأحمال: ' : 'المدخل: ') + rel(RD('INC')) + (prot.ok ? ' · التمييز ✓' : ' · ⚠ راجع تنسيق الحمايات'), off ? 'منفصل عن الشبكة: محول تنزيل ' + U.mvKV + '/0.4 kV عند الأحمال، ومحول تأريض لشبكة الـ ' + U.mvKV + ' kV' : grid === 'hv132' ? 'محطة 33/132 kV وخط 132 kV لـ NEPCO' : 'خط 33 kV لمحطة NEPCO'] });
  const hTop = Y.h1 + Y.S * Math.sin(Y.b), invL = s => central ? 'CB' + (host(s) || {}).id : 'INV' + (s.inv + 1);
  tabs.forEach(x => { const t = x.t; net.tabs.push({ id: t.id, lab: x.lab, b: x.b, n: x.n, ord: x.ord, p: wp([(t.u0 + t.u1) / 2, t.vF - Y.D / 2]), a: ang, len: R2(t.u1 - t.u0), D: R2(Y.D), h: R2(hTop), nm: t.mods.length, rc: [[t.u0, 0], [t.u1, 0], [t.u1, Y.S], [t.u0, Y.S]].map(([u, a]) => { const w = wp([u, t.vF - a * cb]); return [w[0], w[1], R2(Y.h1 + a * sbY)]; }), /* its frame on the tilted module plane */
    ss: x.ss.map(z => { const ip = inp.get(z) || {}; return [z.k + 1, invL(z), central ? ip.j : ip.mp]; }) }); });
  net.nTab = tabs.length;
  const W = p => wd(p.u, p.v), spec = specs(U, { trKVA, perB, Pac: o.Pac, nInv, kWac, feeders, exp, grid, off, nB: blocks.length, trD, trLoad });
  /* the inverters-in-the-room rule needs an inverter that takes a combiner's DC main on one input (a central inverter): a string inverter's MPPT can't */
  const cbMax = cbs.length ? Math.max(...cbs.map(c => c.Io)) : 0, roomFlag = vc && o.IscMPPT && cbMax / 1.25 > +o.IscMPPT ? '⚠ ' + spm + ' string على كل MPPT = ' + r1(cbMax / 1.25) + ' A (Isc) أكبر من حد مدخل الـ MPPT ' + o.IscMPPT + ' A: قلل الـ strings لكل انفيرتر' : central && !vc && o.IscMPPT && cbMax > +o.IscMPPT ? '⚠ الانفيرتر المختار (' + o.Pac + ' kW، حد المدخل ' + o.IscMPPT + ' A) ما بيقبل كابل DC من صندوق تجميع (' + r1(cbMax) + ' A). للانفيرترات بغرف الكهرباء مع Combiner boxes اختار انفيرتر مركزي (مثل Sungrow SG3125HV، مدخل 3997 A)' : '';
  return { spec, U, grid, off, bat: o.bat || null, dcBus: (n => ({ nIn: n, I: r1(fz.IscMax * n), bus: busPick(fz.IscMax * n) }))(vc ? spm : central ? Math.max(1, ...cbs.map(c => c.ss.length)) : fz.Np), hvFlag, cables, dcProt, prot, roomFlag, vc, spm, rooms: central ? blocks.map(b => b.room && Object.assign({ b: b.b, p: W(b), n: b.nInv, txt: contTxt(b.room), inv: invs.filter(x => x.b === b.b).map(x => ({ i: x.i, p: W(x), w: x.wall, s: x.cs, c: x.ct })) }, b.room)).filter(Boolean) : [], invD, lvb, scT: { tLV, tMV, IkMV }, trD, trNeed, trLoad, trLoad0: kVAblk / pick(TR, kVAblk) * 100, trKVA0: pick(TR, kVAblk), MW, kWac, nInv, nB: blocks.length, perB, trKVA, kVAblk, cbs: cbs.map(c => ({ id: c.id, box: c.box, outs: c.outs, n: c.ss.length, p: W(c), b: c.b, A: c.sz.A, np: c.sz.np, I: c.I, L: c.L })), invs: invs.map(x => ({ i: x.i, p: W(x), b: x.b })),
    blocks: blocks.map(b => ({ b: b.b, p: W(b), nInv: b.nInv, onRoad: b.onRoad, a: Math.atan2(F.f[1], F.f[0]) })), feeders: feeders.map(fd => ({ f: fd.f, S: fd.S, I: fd.I, L: fd.L, A: fd.sz.A, dv: fd.sz.dv, over: fd.sz.over, nB: fd.bs.length, pts: fd.pts.map(W) })),
    net, poc: W(pocF), pocOut, pocSrc, exp, segs, trDC: tLen('dc'), trMV: tLen('mv'), strCab: { A: sS.A, Lmax: sLmax, Lsum: 2 * sLsum, der: kS, I: 1.25 * m.Isc, dv: 2 * sLmax * m.Imp * RHO_CU / sS.A / Vstr * 100 }, main: mainRows[0], kMV,
    loss: { str: lS, main: lM, mv: lMV }, nStr: str.length, strL: str.reduce((a, x, i) => { a[x.k] = sL[i]; return a; }, []), strInv: str.reduce((a, x) => { a[x.k] = x.inv; return a; }, []), tabLab, bOrd, roads: (Y.roads || []).length, frameA: Math.atan2(F.u[1], F.u[0]) }; }

/* ---------- topology / voltage options compared automatically (spec §0.3 and §1) ----------
   Each option is designed on the same land and modules with plan(), then priced and its losses counted:
   A400: the chosen string inverters (≤ 175 kW → 400 V AC);  A800: 1500 V string inverters, 800 V AC (datasheet: Huawei SUN2000-330KTL-H1:
   1500 V, MPPT 500–1500 V, 6 MPPT × 65 A, 300 kW / 330 kVA, 800 V, Type II AC/DC SPD, RCMU);  B: central 1500 V inverter in a skid with combiners
   (datasheet: Sungrow SG3125HV: 1500 V, MPPT 875–1300 V, 3125 kVA at 50 °C, 600 V AC, Dy11 skid transformer).
   Prices are first estimates in JD (editable later from the equipment DB): cable Cu = 0.25 + 0.075 × mm² per conductor-metre, Al MV = 4 + 0.02 × mm² per core-metre;
   inverters JD/kW: 400 V string 28, 1500 V string 22, central 16; transformer 13 JD/kVA; LV board 12 JD per busbar ampere; combiner 90 + 7/input + 25.
   Energy: cable losses at STC × 0.6 (energy weighting of a fixed-tilt plant, I² over the year) + transformer no-load 0.1 % of kVA all year (night too) and load loss 0.9 % × (S/Sr)² × 1000 h.
   LCOE = (CAPEX × CRF(8 %, 25 y) + O&M 1.5 % CAPEX) / yearly energy; the rest of the plant (modules, structure, civil) = baseJDkWp, the same for all. */
export const OPT_DEF = { baseJDkWp: 330, wacc: 0.08, years: 25, om: 0.015, Ysp: 2000 };
const OPTS = { A800: { key: 'A800', name: '1500 V string inverters · 800 V AC', topo: 'string', Pac: 300, Smax: 330, vLV: 800, Vmax: 1500, mppt: [500, 1500], nMPPT: 6, Impp: 65, jdkW: 22, ds: 'Huawei SUN2000-330KTL-H1' },
  B: { key: 'B', name: 'Central 1500 V + DC combiner boxes (skid)', topo: 'central', Pac: 3125, Smax: 3125, vLV: 600, Vmax: 1500, mppt: [875, 1300], jdkW: 16, ds: 'Sungrow SG3125HV' } };
function cost(T, jdkW, Pac) { const cu = (A, L) => (0.25 + 0.075 * A) * L, al = (A, L) => (4 + 0.02 * A) * L; let cab = 0, kgCu = 0, kgAl = 0;
  T.cables.forEach(c => { const cores = /^lv_/.test(c.id) ? 3 : 1, L = c.Lsum; // string/DC main Lsum already counts + and −; LV AC: 3-core runs; MV: 3 single cores
    if (/^mv/.test(c.id)) { cab += al(c.A, L * 3); kgAl += c.A * L * 3 * 2.7e-3; } else { cab += cu(c.A, L * cores); kgCu += c.A * L * cores * 8.96e-3; } });
  if (T.exp && T.exp.sz) { cab += al(T.exp.sz.A, T.exp.L * 3 * T.exp.n); kgAl += T.exp.sz.A * T.exp.L * 3 * T.exp.n * 2.7e-3; }
  const inv = T.nInv * Pac * jdkW, tr = T.nB * T.trKVA * 13, Ilv = T.trKVA * 1000 / (Math.sqrt(3) * T.U.vLV), lvb = T.nB * Ilv * 1.1 * 12, cb = (T.cbs || []).reduce((a, c) => a + 90 + 7 * c.n + 25, 0);
  return { cab, inv, tr, lvb, cb, tot: cab + inv + tr + lvb + cb, kgCu, kgAl, Ilv }; }
function lossE(T, E) { const cabl = T.cables.reduce((a, c) => a + c.lossPct, 0) / 100 * 0.6, x = T.kVAblk / T.trKVA, trl = T.nB * T.trKVA * (0.001 * 8760 + 0.009 * x * x * 1000) / E; return { cab: cabl, tr: trl, tot: cabl + trl }; } // no-load 0.1 % all year; load loss 0.9 % × (S/Sr)² × ~1000 equivalent full-load hours (I² weighting of a PV profile)
/* o: plan() input + { Voc, betaVoc, tMin, kWp, Ysp }. Returns rows (cheapest LCOE first is .best) */
export const BLOCKS = [2.5, 3.15, 4, 5, 6.25]; // block sizes tried (MVA of the inverters in a block; the transformer then follows the derating)
export function compare(o, base, cfg) { if (!base) return null; const C0 = Object.assign({}, OPT_DEF, cfg || {}), crf = C0.wacc / (1 - Math.pow(1 + C0.wacc, -C0.years)), Ysp = +o.Ysp || C0.Ysp;
  const nMod = base.nStr * o.ns, rows = [], grid = []; // the same modules (kWp) for every option
  const ev = (key, name, T, Pac, jdkW, ds, note, ns, blk) => { if (!T) return null; const kWp = o.kWp * (T.nStr * (ns || o.ns)) / nMod, c = cost(T, jdkW, Pac), L = lossE(T, kWp * Ysp), E = kWp * Ysp * (1 - L.tot), capex = kWp * C0.baseJDkWp + c.tot; /* each option on the modules it actually connects */ const lcoe = (capex * crf + capex * C0.om) / E * 1000;
    const why = []; if (T.trLoad > T.U.trMax + 0.5) why.push('المحول ' + r1(T.trLoad) + '٪ > ' + T.U.trMax + '٪'); if (T.lvb && !T.lvb.ok) why.push('لوحة الـ LV'); /* infeasible designs are shown but never ranked best */
    return { key, name, ds, note, blk, ok: !why.length, why, kWp: r1(kWp), topo: T.U.topo, vLV: T.U.vLV, nInv: T.nInv, Pac, nB: T.nB, trKVA: T.trKVA, perB: T.perB, trLoad: r1(T.trLoad), Ilv: Math.round(c.Ilv), cbs: (T.cbs || []).length,
      kgCu: Math.round(c.kgCu), kgAl: Math.round(c.kgAl), capEl: Math.round(c.tot), capCab: Math.round(c.cab), capInv: Math.round(c.inv), capTr: Math.round(c.tr + c.lvb), lossCab: r2(L.cab * 100), lossTr: r2(L.tr * 100), loss: r2(L.tot * 100), MWh: Math.round(E / 1000), lcoe: r2(lcoe), avail: r2(avail(T)) }; };
  /* availability (first estimate): one inverter or one block station out takes its share; string inverters lose less per fault (IEC 61724-3 practice, MTTR typical) */
  const avail = T => T.U.topo === 'central' ? 99.0 : 99.5 - Math.min(0.3, T.perB * 0.004);
  const rank = (a, c) => (c.ok - a.ok) || (a.lcoe - c.lcoe); /* feasible first, then LCOE */
  const keep = (list, cur) => { list = list.filter(Boolean); if (!list.length) return; list.forEach(r => grid.push({ key: r.key, ok: r.ok, why: r.why, blk: r.blk, nB: r.nB, trKVA: r.trKVA, trLoad: r.trLoad, perB: r.perB, capEl: r.capEl, loss: r.loss, lcoe: r.lcoe, cur: cur && r.blk === cur }));
    const b = list.slice().sort(rank)[0]; b.bestOf = list.length; rows.push(b); return b; };
  const curB = ev('A400', 'String inverters ' + o.Pac + ' kW · ' + base.U.vLV + ' V AC (المختار حالياً)', base, o.Pac, o.Pac <= 175 ? 28 : 22, '', 'التصميم الحالي', o.ns, base.U.blockMVA);
  { const alt = BLOCKS.filter(b => Math.abs(b - base.U.blockMVA) > 0.01).map(b => { let T = null; try { T = plan(Object.assign({}, o, { U: Object.assign({}, base.U, { blockMVA: b }) })); } catch (e) { } return ev('A400', curB.name, T, o.Pac, o.Pac <= 175 ? 28 : 22, '', 'نفس الانفيرترات، بلوك ' + b + ' MVA', o.ns, b); });
    const all = [curB].concat(alt); all.forEach(r => grid.push({ key: r ? r.key : 'A400', ok: r && r.ok, why: r && r.why, blk: r && r.blk, nB: r && r.nB, trKVA: r && r.trKVA, trLoad: r && r.trLoad, perB: r && r.perB, capEl: r && r.capEl, loss: r && r.loss, lcoe: r && r.lcoe, cur: r === curB })); rows.push(curB);
    const bA = all.filter(Boolean).sort(rank)[0]; if (bA !== curB) { const x = Object.assign({}, bA, { key: 'A400b', name: 'نفس الانفيرترات ببلوك ' + bA.blk + ' MVA' }); rows.push(x); } }
  const VocMax = o.Voc * (1 + (o.betaVoc || -0.28) * ((o.tMin != null ? o.tMin : -10) - 25) / 100), ns15 = Math.floor(1500 / VocMax), kWacT = base.kWac;
  Object.values(OPTS).forEach(X => { if (X.vLV === base.U.vLV && X.topo === base.U.topo && Math.abs(X.Pac - o.Pac) < 1) return; // the design already is this option
    const nStrT = Math.floor(nMod / ns15), nInv = Math.max(1, Math.round(kWacT / X.Pac)), nstr = Math.ceil(nStrT / nInv); if (nstr < 1) return; // all strings connected (the last inverters take one string less)
    const sizes = X.topo === 'central' ? [1, 2].map(k => k * X.Pac / base.U.pf / 1000 + 0.01) : BLOCKS; // central: 1 or 2 inverters per skid
    keep(sizes.map(b => { const U = Object.assign({}, base.U, { topo: X.topo, vLV: X.vLV, vSrc: 'auto', blockMVA: b }); let T = null; try { T = plan(Object.assign({}, o, { ns: ns15, nstr, nInv, Pac: X.Pac, U })); } catch (e) { T = null; }
      return ev(X.key, X.name, T, X.Pac, X.jdkW, X.ds, ns15 + ' لوح/string (Voc عند ' + (o.tMin != null ? o.tMin : -10) + '°C = ' + r1(VocMax * ns15) + ' V ≤ 1500 V) · ' + nInv + ' انفيرتر × ≤' + nstr + ' string · ' + (T ? T.nStr : 0) + ' string', ns15, r2(b)); })); });
  rows.sort(rank); const best = rows[0], cur = rows.find(r => r.key === 'A400');
  return { rows, grid, best: best.key, cur: 'A400', gain: cur && best !== cur ? r2(cur.lcoe - best.lcoe) : 0, crf: Math.round(crf * 10000) / 10000, Ysp, cfg: C0, ns15, blocks: BLOCKS }; }


/* equipment specifications (first design; the final ones come from the NEPCO / distribution grid study):
   - transformer impedance: IEC 60076-5 table 1 minimum short-circuit impedance (≤ 630 kVA 4 %, ≤ 1250 kVA 5 %, ≤ 2500 kVA 6 %, ≤ 6300 kVA 7 %)
   - vector group Dy11: MV delta blocks the inverters' third harmonics and zero sequence from the 33 kV network, LV star for the inverters (practice for PV step-up)
   - 36 kV equipment for a 33 kV network: rated voltage 36 kV, 70 kV power-frequency / 170 kV lightning impulse withstand (IEC 62271-1 table 1, list 2)
   - short-circuit rating 25 kA 3 s and 630 A RMUs: usual for the Jordanian 33 kV distribution network (practice, confirm with the network study)
   - grid protection at the point of connection (IRPP / Grid Code practice): 50/51, 50N/51N, 67N, 27/59, 81O/U, df/dt (ROCOF), 25 sync check, 32 reverse power when export is limited */
const ZK = kva => kva <= 630 ? 4 : kva <= 1250 ? 5 : kva <= 2500 ? 6 : 7;
export function specs(U, d) { const Itot = d.kWac / U.pf / (Math.sqrt(3) * U.mvKV), bus = [630, 1250, 2500, 3150].find(x => x >= Itot * 1.25) || 4000, Ilv = d.trKVA * 1000 / (Math.sqrt(3) * U.vLV);
  return {
    inv: { V: U.vLV, src: U.vSrc === 'typed' ? 'typed' : 'auto', Pac: d.Pac, n: d.nInv, topo: U.topo, Iac: d.Pac * 1000 / (Math.sqrt(3) * U.vLV), txt: (U.topo !== 'central' ? 'انفيرترات string على الطاولات' : d.Pac < 500 ? 'انفيرترات string مجمّعة بالحاوية' : 'انفيرتر مركزي بالحاوية') + '، خرج AC ' + U.vLV + ' V 3 فاز 50 Hz، PF ' + U.pf },
    tr: { kVA: d.trKVA, n: d.nB, ratio: U.vLV + ' V / ' + U.mvKV + ' kV', vg: 'Dy11', zk: ZK(d.trKVA), cool: 'ONAN', oil: 'زيت معدني أو إستر طبيعي (K-class) لحرارة الصحراء', tap: 'Off-load ±2×2.5% على جهة الـ MV', amb: d.trD ? d.trD.tMax + '°C max · ' + d.trD.tYr + '°C سنوي · ' + d.trD.alt + ' m' : '50°C (IRPP)', der: d.trD, load: d.trLoad, duty: 'Inverter-duty: شاشة كهروستاتيكية بين الملفات (electrostatic shield)، تصميم لتوافقيات THDi ≤ ' + U.thdi + '٪ (IEEE C57.110)، hermetic، زيت إستر طبيعي KNAN للسلامة من الحريق', ins: 'LV 1.1 kV · MV 36 kV (70/170 kV)', Ilv, std: 'IEC 60076-1/-2/-5/-7', prot: 'Buchholz أو حماية DGPT2 (غاز، ضغط، حرارة)، ميزان حرارة للزيت، قاطع LV ACB ' + Math.ceil(Ilv * 1.1 / 100) * 100 + ' A' },
    rmu: { txt: 'RMU 36 kV · 630 A · 25 kA 3 s، SF6 أو هوائي، بترتيب CCV (كابلين دخول/خروج + قاطع vacuum للمحول) مع ريليه 50/51', std: 'IEC 62271-200' },
    sw: { V: 36, Ur: U.mvKV, bil: '70 kV / 170 kV', bus, Ik: 25, type: 'GIS (SF6) ببيت كهرباء جاهز (e-house)، قواطع vacuum', panels: d.feeders.length + ' مدخل خط من المحطات + ' + (d.off ? '1 مخرج لأحمال المشروع + محول تأريض + محول خدمات + قياس (VT)' : (d.exp && d.exp.n || 1) + ' مخرج للشبكة + محول خدمات + قياس (VT) + حماية الربط'), Itot, prot: d.off ? '87B/87L · 51V · 51N · 27/59 · 81O/U' : '50/51 · 50N/51N · 67N · 27/59 · 81O/U · df/dt · 25 (sync check)', std: 'IEC 62271-200 / IEC 62271-100' },
    grid: d.off ? { txt: d.exp.txt, V: U.mvKV, off: true, meter: 'عداد طاقة داخلي للمتابعة فقط (المشروع منفصل، ما في بيع)' } : d.grid === 'hv132' ? { txt: d.exp.txt, V: 132 } : { txt: d.exp.txt, V: U.mvKV, n: d.exp.n, A: d.exp.sz && d.exp.sz.A, meter: 'عداد تجاري كلاس 0.2S على جهة الـ 33 kV مع CT/VT للقياس، عند نقطة الربط (IRPP §3.4.2.6)' } }; }

/* report card (HTML) — every number with where it comes from */
export function report(T, fmt, esc) { if (!T) return ''; const U = T.U, row = (a, b, c) => '<tr><td><b>' + a + '</b></td><td>' + b + '</td><td class="mute">' + c + '</td></tr>';
  const der = d => d ? d.parts.map(p => p.k + ' ' + p.v + ' (' + esc(p.why) + ')').join(' × ') + ' = <b>' + d.k + '</b>' : '';
  let h = '<div class="card"><h2>محطة كبيرة (Utility-scale) <small>' + fmt(T.MW, 2) + ' MWac · ' + T.nB + ' بلوك</small></h2>';
  h += '<div class="mute">التسلسل: الـ strings ← ' + (U.topo === 'central' ? 'صناديق التجميع (Combiner boxes) ← كابل DC رئيسي بالخندق ← غرفة الكهرباء (الحاوية: خزانة DC، الانفيرترات، لوحة الـ LV) ← المحول' : 'انفيرترات string على الطاولات ← كابل AC بالخندق ← محطة المحول (MV station)') + ' ← خطوط 33 kV بخندق الـ MV ← لوحة الـ MV الرئيسية (Main switchgear) ← ' + (T.off ? 'محول تنزيل ← أحمال المشروع (منفصل عن الشبكة)' : T.grid === 'hv132' ? 'محطة تحويل 33/132 kV ← NEPCO' : 'محطة شركة الكهرباء على 33 kV') + '.</div>';
  h += '<table><thead><tr><th>البند</th><th>القيمة</th><th>من وين الرقم</th></tr></thead><tbody>';
  h += row('عدد الـ strings', T.nStr + ' string', 'من الرسمة والتصميم (عدد الألواح ÷ ألواح الـ string)');
  if (U.topo === 'central') h += row('صناديق التجميع (Combiner)', T.cbs.length + ' صندوق، لحد ' + Math.max(...T.cbs.map(c => c.n)) + ' string لكل واحد' + (T.vc ? '، وقضبان + / − وفاصل لكل MPPT' : ''), 'ممارسة: 16–24 string لكل صندوق 1500 V، ' + (T.dcProt.fuse.need ? 'فيوز gPV ' + T.dcProt.fuse.In + ' A على + و − لكل string (IEC 62548)' : 'بدون فيوزات لأن ' + T.dcProt.fuse.Np + ' string بس على نفس القضبان والتيار الراجع أقل من فيوز اللوح (IEC 62548)') + '، الصندوق حسب IEC 61439-2، ومنحط بالممر ورا الصف');
  if (T.rooms && T.rooms.length) { const R = T.rooms[0]; h += row('غرفة الكهرباء (الحاوية)', T.rooms.length + ' غرفة، بكل وحدة ' + R.n + ' انفيرتر: ' + R.txt + '. تهوية ≈ ' + fmt(R.air, 0) + ' m³/h لحرارة ' + fmt(R.heat, 1) + ' kW',
    (T.vc ? 'الانفيرترات string مجمّعة جنب المحول («virtual central»): كل MPPT بيوصله زوج كوابل لحاله من صندوق التجميع، لأن ممنوع تنربط الـ MPPTs مع بعض. بالواقع مواقع كثير بتترك انفيرتر الـ string عند الطاولات (IP65/66)، وهاد خيار «انفيرترات string على الطاولات» بطريقة التجميع' : 'انفيرتر مركزي: مكانه الطبيعي الحاوية مع المحول') + '. جواها: خزانة DC لكل انفيرتر، الانفيرترات، حامل كوابل، لوحة LV، SCADA، تهوية، إنذار وطفاية. القياسات ISO 668؛ الحرارة ≈ 1.5٪ من قدرة الـ AC؛ التهوية لفرق 5 K'); }
  h += row('البلوكات (محطات الانفيرتر/المحول)', T.nB + ' بلوك × ' + T.perB + ' انفيرتر', 'البلوك ≤ ' + U.blockMVA + ' MVA (ممارسة 2.5–6.3 MVA). Shams معان: انفيرترات 800 kVA؛ Baynouna: ~39 محطة لـ 200 MW');
  { const d = T.trD; h += row('محول البلوك LV/MV', T.trKVA + ' kVA، ' + U.vLV + ' V / ' + U.mvKV + ' kV — تحميل ' + fmt(T.trLoad, 1) + '٪ بعد التخفيض' + (T.trKVA > T.trKVA0 ? ' (بدل ' + T.trKVA0 + ' kVA اللي كان محمّل ' + fmt(T.trLoad0, 0) + '٪ بدون تخفيض)' : ''),
      'S البلوك = ' + T.perB + ' انفيرتر × ' + fmt(T.kVAblk / T.perB, 0) + ' kVA = ' + fmt(T.kVAblk, 0) + ' kVA. التخفيض بالموقع: حرارة (max ' + d.tMax + '°C، أحر شهر ' + d.tMon + '°C، سنوي ' + d.tYr + '°C ← زيادة ' + d.exA + ' K عن 40/30/20) + ارتفاع ' + d.alt + ' m (' + d.exH + ' K) ← حد ارتفاع حرارة النقطة الساخنة ' + d.lim + ' K بدل 78 K ← K_T = ' + d.kT + '؛ توافقيات THDi ' + d.thdi + '٪ (F_HL ' + d.FHL + ') ← K_H = ' + d.kH + '. القدرة الفعلية = ' + T.trKVA + ' × ' + d.k + ' = ' + fmt(T.trKVA * d.k, 0) + ' kVA. المطلوب ≥ ' + fmt(T.kVAblk, 0) + ' ÷ (' + d.k + ' × ' + U.trMax + '٪) = ' + fmt(T.trNeed, 0) + ' kVA ← أقرب قياس قياسي. ' + esc(TR_SRC) + (T.site ? '. ثوابت الموقع: ' + esc(T.site.src) + ' (بتتعدل فوق)' : '')); }
  { const P = T.spec; if (P) { h += row('جهد الانفيرتر عند الربط', P.inv.V + ' V AC، ' + fmt(P.inv.Iac, 0) + ' A لكل انفيرتر', P.inv.src === 'typed' ? 'اللي كتبته' : 'تلقائي من صنف الانفيرتر (string ≤ 175 kW = 400 V، أكبر = 800 V): تأكد من الداتا شيت واكتبه بخانة جهد خرج الانفيرتر');
    h += row('مواصفات المحول', P.tr.kVA + ' kVA · ' + P.tr.ratio + ' · ' + P.tr.vg + ' · Uk ' + P.tr.zk + '% · ' + P.tr.cool + ' · ' + P.tr.tap + ' · تيار LV ' + fmt(P.tr.Ilv, 0) + ' A', P.tr.std + '. ' + P.tr.duty + '. Uk أقل قيمة من IEC 60076-5 جدول 1. Dy11: الدلتا على الـ MV بتعزل التوافقيات الثالثة. ' + P.tr.oil + '. حرارة تصميم ' + P.tr.amb + '. الحماية: ' + P.tr.prot);
    h += row('لوحة الـ RMU بكل محطة', P.rmu.txt, P.rmu.std + ' ' + (T.off ? '(ممارسة لمعدات 33 kV بالأردن)' : '(ممارسة لشبكة 33 kV بالأردن، بتتأكد بدراسة الشبكة)'));
    h += row('مواصفات لوحة الـ 33 kV الرئيسية', P.sw.V + ' kV · ' + P.sw.bil + ' · قضبان ' + P.sw.bus + ' A · ' + P.sw.Ik + ' kA 3 s · ' + P.sw.type, P.sw.std + '. التيار الكلي ' + fmt(P.sw.Itot, 0) + ' A × 1.25. ' + P.sw.panels + (T.off ? '. الحماية: ' : '. حماية الربط: ') + P.sw.prot); } }
  h += row('كابل الـ String', 'H1Z2Z2-K 1×' + T.strCab.A + ' mm²، أطول ' + fmt(T.strCab.Lmax, 0) + ' m، ΔV ' + fmt(T.strCab.dv, 2) + '٪', 'I = 1.25 × Isc = ' + fmt(T.strCab.I, 1) + ' A. التخفيض: ' + der(T.strCab.der));
  if (T.cables) { h += '</tbody></table><h3 style="margin:10px 0 4px">جدول الكوابل حسب الطوبولوجيا <small>' + (U.topo === 'central' ? 'Combiner + كابل DC رئيسي' : 'انفيرترات string: ما في كابل DC رئيسي، الجذع AC (انفيرتر ← لوحة LV)') + '</small></h3><table><thead><tr><th>المجموعة</th><th>النوع والمقطع</th><th>العدد / الطول الكلي</th><th>Ib (A)</th><th>Iz جدول</th><th>عوامل التخفيض</th><th>Iz بعد التخفيض</th><th>ΔV أطول</th><th>الخسارة STC</th><th>تحمّل القصر</th><th></th></tr></thead><tbody>';
    const nm = { string: 'String (DC)', dc_main: 'DC رئيسي (Combiner ← محطة)', lv_in: 'LV AC جوا الحاوية (انفيرتر ← لوحة LV)', lv_ac: 'LV AC (انفيرتر ← لوحة LV)' };
    T.cables.forEach(c => { h += '<tr><td><b>' + (nm[c.id] || c.id.replace('mv_feeder_', 'MV خط ')) + '</b><br><span class="mute">' + (c.ac ? 'AC' : 'DC') + '</span></td><td>' + esc(c.type) + '</td><td>' + c.n + ' × أطول ' + fmt(c.Lmax, 0) + ' m<br>كلي ' + fmt(c.Lsum / 1000, 2) + ' km</td><td>' + fmt(c.Ib, 1) + '</td><td>' + fmt(c.IzTab, 0) + (c.np > 1 ? ' × ' + c.np : '') + '</td><td class="mute" style="font-size:11px">' + der(c.der) + '</td><td>' + fmt(c.Iz, 0) + '</td><td>' + fmt(c.dv, 2) + '٪</td><td>' + fmt(c.lossW / 1000, 1) + ' kW · ' + fmt(c.lossPct, 2) + '٪</td><td class="mute" style="font-size:11px">' + (c.sc ? esc(c.sc.txt) + (c.sc.ok ? '' : ' ⚠') : '') + '</td><td>' + (c.ok ? '✓' : '⚠') + '</td></tr>'; });
    h += '</tbody></table><table><tbody>';
    const F = T.dcProt; if (F) { h += row('حماية الـ DC (' + (F.at === 'combiner' ? 'بكل Combiner' : 'بكل MPPT') + ')', esc(F.fuse.why), 'IEC 62548-1 §7.3 + IEC 60269-6 (gPV). Isc_max = 1.25 × Isc' + (F.fuse.bifG > 1 ? ' × ' + F.fuse.bifG + ' (bifacial)' : '') + ' = ' + fmt(F.fuse.IscMax, 2) + ' A. أقصى فيوز للوح من الداتا شيت (خانة بالأعلى، فاضي = 30 A)');
      h += row('عوازل وSPD ومراقبة العزل', esc(F.isolator) + '<br>' + esc(F.spd) + '<br>' + esc(F.imd), esc(F.pid) + '. ' + esc(F.color)); }
    const I = T.invD; if (I) h += row('تخفيض قدرة الانفيرتر بالموقع', fmt(I.PacSite, 1) + ' kW لكل انفيرتر على ' + I.tAmb + '°C و ' + I.alt + ' m (× ' + I.k + ')' + (I.k < 1 ? ' — ' + fmt(T.nInv * I.PacSite / 1000, 2) + ' MWac بأحر ساعة بدل ' + fmt(T.MW, 2) : ''), esc(I.src) + '. حرارة × ' + I.kT + '، ارتفاع × ' + I.kA + ' (بدون تخفيض لحد ' + I.altMax + ' m). المحاكاة بتقص الإنتاج فوق قدرة الانفيرتر (clipping)؛ حط منحنى الداتا شيت لما يتوفر');
    const B = T.lvb; if (B) h += row((B.ok ? '' : '⚠ ') + 'لوحة الـ LV بكل بلوك (IEC 61439-2)', 'قاطع رئيسي ACB ' + (B.acb ? B.acb + ' A' : '— أكبر من 6300 A ⚠') + ' · قضبان ' + B.busT + ' · Icu/Icw ' + B.Icu + ' kA (1 s) · ' + B.nOut + ' مخرج MCCB ' + B.mccb + ' A' + (B.mccbOk ? '' : ' ⚠ أكبر من أقصى OCPD للانفيرتر') + '<br>' + esc(B.spd) + ' · التأريض: ' + esc(B.earth) + '<br>' + esc(B.aux) + ' · ' + esc(B.meter),
      'In المحول = ' + fmt(B.In, 0) + ' A × 1.1 ← ACB. القصر على القضبان (IEC 60909): من المحول ' + fmt(B.IkTr, 1) + ' kA (c 1.05 × In ÷ (uk + Sn/Sk الشبكة)) + من الانفيرترات ' + fmt(B.IkInv, 1) + ' kA (1.2 × In) = ' + fmt(B.Ik, 1) + ' kA، الذروة ip ≈ ' + fmt(B.ip, 0) + ' kA. MCCB ≥ 1.25 × تيار الانفيرتر' + (B.acb ? '' : '. تيار اللوحة كبير كتير على 400 V: صغّر البلوك أو استعمل انفيرترات 800 V')); }
  if (T.prot) { const P = T.prot, d = id => P.devs.find(x => x.id === id), rs = x => x.CT + ' · I> ' + Math.round(x.Is) + ' A · TMS ' + x.tms + (x.I50 ? ' · I>> ' + Math.round(x.I50) + ' A' : '');
    h += row((P.ok ? '' : '⚠ ') + 'تنسيق الحمايات (IEC 60255)', 'المحول: ' + rs(d('TR')) + '<br>الخط: ' + rs(d('FDR')) + (T.off ? '<br>مخرج الأحمال: ' : '<br>المدخل: ') + rs(d('INC')) + '<br>' + P.chk.filter(c => !c.ok).map(c => '⚠ ' + esc(c.k) + ': ' + esc(c.res)).join('<br>'),
      'منحنى ' + P.C.n + '، فرق ' + P.cti + ' s بين كل حماية واللي فوقها. ' + (T.off ? 'القصر من الانفيرترات بس ' + P.Ik.bus + ' kA (ما في شبكة).' : 'Ik الشبكة ' + P.Ik.bus + ' kA (افتراض).') + ' التفاصيل والمعادلات ومنحنيات الزمن والتيار بتقرير التنفيذ'); }
  const M = T.main; if (M && !T.cables) h += row(M.k, M.spec.replace('A mm²', M.A + ' mm²') + (M.np > 1 ? ' × ' + M.np + ' بالتوازي' : '') + '، أطول ' + fmt(M.Lmax, 0) + ' m، ΔV ' + fmt(M.dv, 2) + '٪', 'أكبر تيار ' + fmt(M.Imax, 0) + ' A. ' + M.n + ' خط. التخفيض (' + Math.min(20, M.n) + ' دوائر جنب المحطة، 0.25 m بينهم): ' + der(M.der) + '. هبوط الجهد ≤ ' + U.dvMain + '٪');
  T.feeders.forEach(fd => { h += row('خط MV رقم ' + (fd.f + 1), 'Al XLPE 18/30 kV 3×1×' + fd.A + ' mm² trefoil، ' + fmt(fd.L / 1000, 2) + ' km، ' + fd.nB + ' محطة، ' + fmt(fd.S / 1000, 1) + ' MVA', 'I = S ÷ (√3 × ' + U.mvKV + ') = ' + fmt(fd.I, 0) + ' A. ΔV ' + fmt(fd.dv, 2) + '٪ ≤ ' + U.dvMV + '٪. أصغر مقطع 95 mm² (تحمّل القصر، ممارسة)' + (fd.over ? ' ⚠ ما في مقطع كفاية: زيد عدد الخطوط' : '')); });
  h += row('تخفيض كوابل الـ MV', T.kMV.k, der(T.kMV) + '. المصدر: ' + esc(DR.SRC.mv));
  h += row('لوحة الـ MV الرئيسية 33 kV', T.feeders.length + ' مدخل خط + ' + (T.exp.n || 1) + (T.off ? ' مخرج لأحمال المشروع' : ' مخرج') + ' + محول خدمات + قياس', T.off ? 'لوحة قواطع vacuum مع SCADA وتحكم بالشبكة المنفصلة (EMS)' : 'Shams معان: لوحة GIS 33 kV ببيت كهرباء جاهز (ABB). مع SCADA وبوابتين RTU لمركز التحكم الوطني (IRPP)');
  if (T.roomFlag) h += row('⚠ الانفيرترات بغرف الكهرباء', esc(T.roomFlag), 'قاعدة التصميم: الانفيرترات داخل غرف الكهرباء، وبتوصلها كوابل DC من صناديق التجميع');
  if (T.exp.flag) h += row('⚠ جهد الربط', esc(T.exp.flag), 'عتبة ' + U.hvMW + ' MW (قابلة للتعديل). ممارسة NEPCO: ربط 33 kV لحد ~20–30 MW؛ أكبر من هيك محطة 33/132 kV. IRPP §3.4.1.6');
  if (T.off) h += row('تغذية الأحمال', esc(T.exp.txt), 'نوع النظام بتبويب 1: منفصل عن الشبكة');
  else h += row('الربط مع الشبكة', esc(T.exp.txt) + (T.exp.sz ? '، Al 3×1×' + T.exp.sz.A + ' mm²، ΔV ' + fmt(T.exp.sz.dv, 2) + '٪' : ''), T.grid === 'hv132' ? 'Baynouna 200 MW: 33/132 kV وخط 132 kV ~10 km (IFC). فوق ' + U.hvMW + ' MW تلقائياً 132 kV' : 'Shams معان 52 MW: 3 خطوط 33 kV ~20 km لمحطة NEPCO (PV-Tech). العداد عند نقطة الربط (IRPP §3.4.2.6)');
  { const B = T.bat; if (B) h += row('البطاريات', fmt(B.n, 0) + ' وحدة = ' + fmt(B.kWh, 0) + ' kWh' + (B.name ? ' · ' + esc(B.name) : ''), 'على جهة الـ DC لكل انفيرتر: حوالي ' + fmt(B.perInv, 1) + ' وحدة لكل انفيرتر، بتتجمع على قضبان DC (+ و −) بصندوق البطارية');
    else if (T.off) h += row('البطاريات', 'بدون بطاريات', 'الأحمال بتشتغل بالنهار حسب الشمس، ولازم مصدر يعمل الجهد والتردد (انفيرتر grid-forming أو مولّد)'); }
  h += row('ممرات الصيانة', T.roads ? T.roads + ' ممر بعرض ' + U.road + ' m كل ' + U.roadEvery + ' m' : 'بدون ممرات', 'ممارسة: طريق 4–6 m لسيارة الصيانة والتنظيف، والمحطات بتنحط على الممر. الممر بين الصفوف هو مسافة الظل');
  h += row('الخنادق', 'DC/LV ' + fmt(T.trDC, 0) + ' m · MV ' + fmt(T.trMV, 0) + ' m', 'خندق DC/LV بعمق 0.8 m بمواسير، وخندق MV بعمق 1.0 m مع رمل ناعم وبلاط وشريط تحذير (ممارسة). IRPP: كوابل الـ MV الداخلية تحت الأرض');
  h += row('خسائر الكوابل عند STC', 'strings ' + fmt(T.loss.str * 100, 2) + '٪ · رئيسي ' + fmt(T.loss.main * 100, 2) + '٪ · MV ' + fmt(T.loss.mv * 100, 2) + '٪', 'I²R لكل خط بطوله ومقطعه. المحولات (~1٪) مش داخلة هون');
  if (T.wheel) h += row(T.wheel.over || !T.wheel.sector_ok ? '⚠ حد الوشاح (EMRC)' : 'حد الوشاح (EMRC)', esc(T.wheel.msg), 'REG 58/2024 م3–4: ' + Math.round(T.wheel.cap_pct * 100) + '٪ من معدل استهلاك آخر 12 شهر ÷ 150 ك.و.س/ك.و = ' + fmt(T.wheel.cap_kW_ac, 0) + ' kW AC. بدل النقل ' + T.wheel.charge.fils + ' فلس/ك.و.س + فاقد ' + Math.round(T.wheel.charge.loss * 1000) / 10 + '٪ (' + esc(T.wheel.charge.ar) + ')');
  h += '</tbody></table>';
  if (T.cmp && T.cmp.rows.length > 1) { const C = T.cmp; h += '<h3 style="margin:10px 0 4px">مقارنة الخيارات (تلقائي) <small>نفس الأرض والألواح، كل خيار متصمم كامل</small></h3><table><thead><tr><th>الخيار</th><th>انفيرترات</th><th>بلوكات × محول</th><th>تيار لوحة LV</th><th>نحاس / ألمنيوم</th><th>CAPEX كهرباء (JD)</th><th>خسائر الطاقة</th><th>الإنتاج MWh/سنة</th><th>التوفر</th><th>LCOE فلس/ك.و.س</th></tr></thead><tbody>';
    C.rows.forEach(r => { h += '<tr' + (r.key === C.best ? ' style="background:#ecfdf5"' : '') + '><td><b>' + esc(r.name) + '</b>' + (r.key === C.best ? ' ✓ الأفضل' : '') + (r.ok === false ? ' <span style="color:#b45309">⚠ غير مقبول: ' + esc(r.why.join('، ')) + '</span>' : '') + '<br><span class="mute">' + esc(r.ds || '') + (r.note ? ' · ' + esc(r.note) : '') + '</span></td><td>' + r.nInv + ' × ' + r.Pac + ' kW · ' + r.vLV + ' V' + (r.cbs ? '<br>' + r.cbs + ' Combiner' : '') + '</td><td>' + r.nB + ' × ' + r.trKVA + ' kVA (' + fmt(r.trLoad, 0) + '٪)</td><td>' + fmt(r.Ilv, 0) + ' A</td><td>' + fmt(r.kgCu / 1000, 0) + ' t / ' + fmt(r.kgAl / 1000, 0) + ' t</td><td>' + fmt(r.capEl / 1e6, 2) + ' M<br><span class="mute">كوابل ' + fmt(r.capCab / 1e6, 2) + ' · انفيرتر ' + fmt(r.capInv / 1e6, 2) + ' · محول+لوحة ' + fmt(r.capTr / 1e6, 2) + '</span></td><td>' + fmt(r.loss, 2) + '٪<br><span class="mute">كوابل ' + fmt(r.lossCab, 2) + ' · محول ' + fmt(r.lossTr, 2) + '</span></td><td>' + fmt(r.MWh, 0) + '</td><td>' + fmt(r.avail, 1) + '٪</td><td><b>' + fmt(r.lcoe, 2) + '</b>' + (r.blk ? '<br><span class="mute">بلوك ' + r.blk + ' MVA</span>' : '') + '</td></tr>'; });
    if (C.grid && C.grid.length) { const keys = [...new Set(C.grid.map(g => g.key))], nm = k => (C.rows.find(r => r.key === k) || {}).name || k;
      h += '</tbody></table><h3 style="margin:10px 0 4px">حجم البلوك لكل خيار <small>LCOE فلس/ك.و.س · البلوكات × المحول (التحميل بعد التخفيض)</small></h3><table><tbody>';
      keys.forEach(k => { const gs = C.grid.filter(g => g.key === k && g.lcoe != null).sort((a, b) => a.blk - b.blk), okL = gs.filter(g => g.ok !== false), mn = Math.min(...(okL.length ? okL : gs).map(g => g.lcoe));
        h += '<tr><td><b>' + esc(nm(k)) + '</b></td>' + gs.map(g => '<td' + (g.lcoe === mn ? ' style="background:#ecfdf5"' : '') + '>بلوك ' + g.blk + ' MVA: <b>' + fmt(g.lcoe, 2) + '</b>' + (g.cur ? ' (الحالي)' : '') + (g.ok === false ? ' <span style="color:#b45309">⚠ ' + esc(g.why.join('، ')) + '</span>' : '') + '<br><span class="mute">' + g.nB + ' × ' + g.trKVA + ' kVA (' + fmt(g.trLoad, 0) + '٪)</span></td>').join('') + '</tr>'; }); }
    h += '</tbody></table><div class="mute">' + (C.best !== C.cur ? '⚠ الخيار «' + esc(C.rows[0].name) + '» أوفر بـ ' + fmt(C.gain, 2) + ' فلس/ك.و.س من التصميم الحالي. لتطبيقه: اختار الانفيرتر المناسب وطريقة التجميع فوق. ' : '✓ التصميم الحالي هو الأوفر. ') + 'الأسعار تقديرية (كابل نحاس 0.25 + 0.075×mm² JD/م لكل موصل، ألمنيوم MV 4 + 0.02×mm²، انفيرتر string 400 V 28، 1500 V 22، مركزي 16 JD/kW، محول 13 JD/kVA، لوحة LV 12 JD/A). باقي المحطة ' + C.cfg.baseJDkWp + ' JD/kWp لكل الخيارات. LCOE = (CAPEX × CRF ' + C.crf + ' (' + C.cfg.wacc * 100 + '٪، ' + C.cfg.years + ' سنة) + تشغيل ' + C.cfg.om * 100 + '٪) ÷ الإنتاج، بإنتاج نوعي ' + fmt(C.Ysp, 0) + ' kWh/kWp' + (C.Ysp === C.cfg.Ysp ? ' (افتراضي لحد ما تشغّل المحاكاة)' : ' من المحاكاة') + '. الخسائر: كوابل STC × 0.6 + محول (لا حمل 0.1٪ طول السنة، حمل 0.9٪).</div>'; }
  h += '<div class="mute">الأرقام "ممارسة" مش من مواصفة، وبتتعدّل من الخانات فوق. القيم للتصميم الأولي، والتصميم النهائي بيتحقق ' + (T.off ? 'بدراسة حمايات واستقرار للشبكة المنفصلة' : 'بدراسة ربط من NEPCO') + '.</div></div>'; return h; }

/* spec cards for a string's protection point and for a table (built on click, so the network stays light) */
export function fhCard(N, f) { const C = N.fhC || {}; return { title: (C.need ? 'حامل فيوز · ' : 'مدخل DC · ') + f.host + (C.central ? ' · مدخل ' + f.j : ' · MPPT' + f.mp) + ' ← S' + f.k,
  lines: ['String S' + f.k + ' من الطاولة ' + f.tl + ' · ' + C.ns + ' لوح · Voc(STC) ' + C.voc + ' V · Isc ' + C.isc + ' A', C.fuse, C.iso, 'الكونكتر: MC4 (+ / −) من نفس الصانع والنوع على الطرفين (IEC 62852)', 'الكابل: ' + f.L + ' m × 2، ' + C.A + ' mm²، هبوط ' + f.dv + '٪'] }; }
export function tabCard(N, t) { const C = N.fhC || {}; return { title: 'الطاولة ' + t.lab,
  lines: ['ترتيب التركيب: ' + t.n + ' بالبلوك ' + (t.b + 1) + ' · ' + t.ord + ' من ' + N.nTab + ' بالمحطة (البلوك 1 الأقرب للمدخل)', t.nm + ' لوح · ' + t.ss.length + ' string · طولها ' + t.len + ' m',
    'السترينغات: ' + t.ss.map(z => 'S' + z[0] + ' → ' + z[1] + (C.central ? ' مدخل ' : ' MPPT') + z[2]).join(' · '), 'رقم الطاولة بالتصميم: T' + t.id] }; }

/* a cable's equations with its own numbers, and where each number comes from (shown in its 3D card) */
const BASEN = { str: 'EN 50618 / IEC 60364-5-52: H1Z2Z2-K، كابلين على حامل', dcm: 'IEC 60364-5-52 B.52.4 (D1): Cu XLPE بمواسير مدفونة، 2 محمّلين', lv: 'IEC 60364-5-52 B.52.5 (D2): Cu XLPE دفن مباشر، 3 محمّلين', mv: 'IEC 60502-2: Al XLPE 18/30 kV trefoil دفن مباشر' };
export function cableCalc(N, c) { const K = N.calcK; if (!K) return []; const d = K.der[c.k], tb = DR.BASE[K.base[c.k]] || [], Iz0 = (tb.find(r => r[0] === c.A) || [0, 0])[1], L = c.L, out = [];
  if (c.k === 'str') out.push('📐 Ib = 1.25 × Isc = 1.25 × ' + K.Isc + ' = ' + r2(1.25 * K.Isc) + ' A (IEC 62548 §7.4: أعلى تيار للسترينغ)');
  else if (c.k === 'dcm') { const n = Math.round(c.Ib / (1.25 * K.Isc)); out.push('📐 Ib = 1.25 × Isc × n = 1.25 × ' + K.Isc + ' × ' + n + ' = ' + r1(c.Ib) + ' A (IEC 62548: تيار الصندوق)'); }
  else if (c.k === 'lv') out.push('📐 Iac = Pac / (√3 × V × PF) = ' + K.Pac + '000 / (√3 × ' + K.vLV + ' × ' + K.pf + ') = ' + r1(c.Ib) + ' A');
  else out.push('📐 I = S / (√3 × V) = ' + r1(c.Ib * Math.sqrt(3) * K.mvKV) + ' kVA / (√3 × ' + K.mvKV + ' kV) = ' + r1(c.Ib) + ' A');
  if (d) { out.push('📐 Iz = Iz0 × k × np = ' + Iz0 + ' × ' + d.k + ' × ' + (c.np || 1) + ' = ' + r1(Iz0 * d.k * (c.np || 1)) + ' A ' + (c.Iz >= c.Ib ? '≥' : '<') + ' Ib ' + (c.Iz >= c.Ib ? '✓' : '⚠'));
    out.push('📚 Iz0 = ' + Iz0 + ' A لـ ' + c.A + ' mm²: ' + BASEN[c.k]); out.push('📚 k = ' + d.parts.map(p => p.k + ' ' + p.v).join(' × ') + ' = ' + d.k); d.parts.forEach(p => out.push('   • ' + p.k + ' ' + p.v + ': ' + p.why + (p.src ? ' [' + p.src + ']' : ''))); }
  if (c.k === 'str' || c.k === 'dcm') { const I = c.k === 'str' ? K.Imp : c.Ib / 1.25 * K.Imp / K.Isc; out.push('📐 ΔV% = 2·L·I·ρ / (A·np·V) × 100 = 2 × ' + r1(L) + ' × ' + r2(I) + ' × ' + K.rho + ' / (' + c.A + ' × ' + (c.np || 1) + ' × ' + K.Vstr + ') × 100 = ' + r2(c.dv) + '% ≤ ' + (c.k === 'str' ? K.dvStr : K.dvMain) + '%'); }
  else if (c.k === 'lv') out.push('📐 ΔV% = √3·L·I·ρ·cosφ / (A·np·V) × 100 = √3 × ' + r1(L) + ' × ' + r1(c.Ib) + ' × ' + K.rho + ' × ' + K.pf + ' / (' + c.A + ' × ' + (c.np || 1) + ' × ' + K.vLV + ') × 100 = ' + r2(c.dv) + '% ≤ ' + K.dvMain + '%');
  else { const R = lk(DR.MV_R_AL, c.A), X = lk(DR.MV_X, c.A); out.push('📐 ΔV% = √3·I·L·(R·cosφ + X·sinφ) / V × 100 = √3 × ' + r1(c.Ib) + ' × ' + r2(L / 1000) + ' km × (' + R + ' × ' + K.pf + ' + ' + X + ' × ' + r2(K.sinp) + ') / ' + K.mvKV * 1000 + ' × 100 = ' + r2(c.dv) + '% ≤ ' + K.dvMV + '%'); out.push('📚 R، X (Ω/km): IEC 60228 / جداول الصانع لـ Al ' + c.A + ' mm²'); }
  if (c.k !== 'mv') out.push('📚 ρ = ' + K.rho + ' Ω·mm²/m (نحاس على ~70°C، IEC 60228)');
  const F = K.fuse; if (c.k === 'str') out.push(F.need ? '🛡 فيوز gPV ' + F.In + ' A: (Np − 1) × 1.25·Isc = (' + F.Np + ' − 1) × ' + F.IscMax + ' = ' + F.rev + ' A > أقصى فيوز للوح ' + F.fuseMax + ' A، و 1.5·Isc ≤ In ≤ 2.4·Isc (' + F.lo + '–' + F.hi + ' A) [IEC 62548 §7.3، IEC 60269-6]' : '🛡 بدون فيوز: ' + F.why);
  else if (c.k === 'dcm') { const fu = [63, 80, 100, 125, 160, 200, 250, 315, 355, 400, 500, 630, 800].find(f => f >= c.Ib) || 800; out.push('🛡 فيوز NH gPV ' + fu + ' A على + و − بمدخل الانفيرتر: Ib ' + r1(c.Ib) + ' ≤ In ' + fu + (fu <= c.Iz ? ' ≤ Iz ' + r1(c.Iz) + ' ✓' : ' > Iz ⚠') + ' [IEC 62548 §7.3.5، IEC 60364-4-43]'); }
  else if (c.k === 'lv') out.push('🛡 ' + K.outType + ' ' + K.mccb + ' A: Ib ' + r1(c.Ib) + ' ≤ In ' + K.mccb + (K.mccb <= c.Iz ? ' ≤ Iz ' + r1(c.Iz) + ' ✓' : ' > Iz ⚠') + ' [IEC 60364-4-43 §433.1]');
  else out.push('🛡 ' + (K.relF || c.prot) + ' [IEC 60255-151]');
  return out; }

/* everything a whole table runs through, stage by stage: [its strings], [the combiners / inverters they land on], [DC mains], [inverters], [AC cables], [stations], [MV feeders], [main switchgear].
   A table whose strings go to two inverters has two ids in those stages, and they meet again at the station or the switchgear. ks: the string numbers (1-based) */
export function pathTab(N, ks) { const st = {}, ord = ['str', 'cb', 'dcm', 'inv', 'lv', 'st', 'mv', 'msw']; ks.forEach(k => pathOf(N, k).forEach(id => { const x = N.cables.find(c => c.id === id) || N.eq.find(e => e.id === id), a = st[x.k] = st[x.k] || []; if (a.indexOf(id) < 0) a.push(id); }));
  return ord.filter(k => st[k]).map(k => st[k]); }

/* everything one string runs through, from its table to the grid point: ids of the cables and devices in order */
export function pathOf(N, k) { const s = N.cables.find(c => c.k === 'str' && c.id === 'S' + k); if (!s) return []; const host = s.to.split(' ')[0], ids = [s.id, host]; let inv = host;
  if (/^CB/.test(host)) { const dm = N.cables.find(c => c.id === 'DC-' + host); if (dm) { ids.push(dm.id); inv = dm.to.split(' ')[0]; ids.push(inv); } }
  const ac = N.cables.find(c => c.id === 'AC-' + inv); if (ac) ids.push(ac.id); ids.push('ST' + (s.b + 1)); const mv = N.cables.find(c => c.k === 'mv' && (c.bs || []).indexOf(s.b) >= 0); if (mv) ids.push(mv.id); ids.push('MSW');
  return ids.filter(id => N.cables.some(c => c.id === id) || N.eq.some(e => e.id === id)); }
