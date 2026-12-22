/* 🏗 3D site build, day by day: the 3D pieces of every single action of the installation puzzle (lib/engine/puzzle.js atomsOf), in the SAME order,
   so the 3D shows exactly what the crews have built, what they build today (it grows with the clock of the day) and what is still ahead.
   Pure geometry (no three.js): every action gives the spot where its crew stands and a list of primitives in world metres, z up:
     { k: 'bar', c, a: [x,y,z], b: [x,y,z], t }                 a square bar of side t from a to b (legs, rafters, rails, piles, ropes, cables)
     { k: 'ob',  c, p: [x,y,z], ax: [3], az: [3], s: [sx,sy,sz] } a box at p, its x along ax, its z along az, its y = az × ax (modules, bases, equipment)
   c = the material (CAT). Plus the crew's work kit per stage (KIT: machine, pallet, reel…) so the 3D shows the right people and equipment at work. */
import * as RF from './roof.js';
import { diagBays } from './steel.js';

export const CAT = {
  rope: '#facc15', stake: '#92400e', conc: '#a8a29e', blk: '#d6d3d1', pile: '#94a3b8', steel: '#cbd5e1', rail: '#e5e7eb', mod: '#1e3a8a', modE: '#e2e8f0',
  cab: '#16a34a', inv: '#f8fafc', invF: '#7c3aed', st: '#f1f5f9', stR: '#be123c', trench: '#8b6b4a', mv: '#dc2626' };

/* what each stage's crew brings to the spot (drawn next to them in 3D) and how they are called on screen */
export const KIT = {
  O: { eq: 'tripod', t: 'جهاز مساحة + حبال وأوتاد' }, F: { eq: 'pile', t: 'ماكنة دك الخوازيق' }, Fb: { eq: 'blocks', t: 'طبلية قواعد وبلوك + عربانة' },
  S: { eq: 'steel', t: 'ربطة حديد + عدة شد' }, M: { eq: 'mods', t: 'طبلية ألواح' }, E: { eq: 'reel', t: 'بكرة كابل PV + عدة كبس MC4' },
  I: { eq: 'fork', t: 'رافعة شوكية (فوركلفت)' }, T: { eq: 'crane', t: 'كرين' }, V: { eq: 'dig', t: 'حفّارة' }, C: { eq: 'test', t: 'أجهزة فحص' } };
export const kitOf = (stg, X) => stg === 'F' && X.fix && X.fix.k !== 'pile' && X.fix.k !== 'drill' && X.fix.k !== 'screw' ? KIT.Fb : KIT[stg] || KIT.C;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const vec = (a, b) => { const d = sub(b, a), L = Math.hypot(d[0], d[1], d[2]) || 1; return [d[0] / L, d[1] / L, d[2] / L]; };

/* the geometry frame of the layout: world point of (u along the table, s up the slope) and the table's axes */
export function frame(X, z0 = 0) { const Y = X.Y, F = Y.F, b = Y.b, cb = Math.cos(b), sb = Math.sin(b), W = (u, v) => RF.toW(F, u, v);
  const o = W(0, 0), e1 = W(1, 0), e2 = W(0, -1), ax = [e1[0] - o[0], e1[1] - o[1], 0], bk = [e2[0] - o[0], e2[1] - o[1], 0];
  const gp = Y.nr > 1 ? (Y.S - Y.nr * Y.mS) / (Y.nr - 1) : 0;
  return { Y, W, cb, sb, ax, bk, up: [bk[0] * cb, bk[1] * cb, sb], pS: Y.mS + gp, z0,
    P3: (vF, u, s, dz) => { const w = W(u, vF - s * cb); return [w[0], w[1], z0 + Y.h1 + s * sb + (dz || 0)]; },
    G: (vF, u, s, z) => { const w = W(u, vF - s * cb); return [w[0], w[1], z0 + (z || 0)]; } }; }

/* the height of the foot under a leg (top of the base / pile head), so the legs stand on it */
export const footTop = FX => !FX ? 0.05 : FX.k === 'ballast' ? (FX.base ? FX.base.h : 0.25) : FX.k === 'footing' ? 0.15 : FX.k === 'anchor' ? 0.02 : 0.45;

function footPrims(FX, g, fr) { const k = FX ? FX.k : 'anchor', P = [], X1 = fr.ax, Z1 = fr.bk;
  if (k === 'ballast') { const B = FX.base || { a: 0.5, b: 0.5, h: 0.25 }, bl = FX.blk || { a: 0.4, b: 0.2, h: 0.2 }, n = Math.min(6, FX.extra || 0);
    P.push({ k: 'ob', c: 'conc', p: [g[0], g[1], g[2] + B.h / 2], ax: X1, az: Z1, s: [B.a, B.h, B.b] });
    for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1, lvl = Math.floor(i / 2), off = (B.a / 2 - bl.b / 2) * side; /* blocks on the base, both sides of the leg, stacked */
      P.push({ k: 'ob', c: 'blk', p: [g[0] + X1[0] * off, g[1] + X1[1] * off, g[2] + B.h + bl.h * (lvl + 0.5)], ax: X1, az: Z1, s: [bl.b, bl.h * 0.96, bl.a] }); } }
  else if (k === 'footing') P.push({ k: 'ob', c: 'conc', p: [g[0], g[1], g[2] + 0.05], ax: X1, az: Z1, s: [0.4, 0.2, 0.4] });
  else if (k === 'anchor') P.push({ k: 'ob', c: 'steel', p: [g[0], g[1], g[2] + 0.01], ax: X1, az: Z1, s: [0.25, 0.02, 0.25] });
  else P.push({ k: 'bar', c: 'pile', a: [g[0], g[1], g[2] - 0.3], b: [g[0], g[1], g[2] + footTop(FX)], t: 0.12 }); /* the pile, its head above ground */
  return P; }

/* one entry per action of the piece, in the order of atomsOf: { at: where the crew stands, prims } */
export function parts3D(p, X, z0 = 0) { const fr = frame(X, z0), Y = X.Y, ST = X.ST, FX = X.fix, out = [], ft = footTop(FX);
  if (p.stg === 'O') p.ropes.forEach(l => { const a = [l[0][0], l[0][1], z0 + 0.12], b = [l[1][0], l[1][1], z0 + 0.12];
    out.push({ at: a, prims: [{ k: 'bar', c: 'rope', a, b, t: 0.025 }, { k: 'bar', c: 'stake', a: [a[0], a[1], z0], b: [a[0], a[1], z0 + 0.35], t: 0.05 }, { k: 'bar', c: 'stake', a: [b[0], b[1], z0], b: [b[0], b[1], z0 + 0.35], t: 0.05 }] }); });
  (p.tabs || []).forEach(x => { const T = X.stT[x.tid], t = X.Ym[x.tid]; if (!t) return;
    const inSeg = u => u >= x.u0 - 1e-6 && (x.last === false ? u < x.u1 - 1e-6 : u <= x.u1 + 1e-6);
    const frames = T ? Array.from({ length: T.nf }, (_, k) => x.tu0 + ST.ov + k * T.sp).filter(u => u <= t.u1 + 0.01 && inSeg(u)) : [];
    if (p.stg === 'F') frames.forEach(u => ST.legsS.forEach(sd => { const g = fr.G(x.vF, u, sd, 0); out.push({ at: g, prims: footPrims(FX, g, fr) }); }));
    else if (p.stg === 'S') { const SC = ST.sec || {}, tk = (q, d) => SC[q] ? (SC[q].h + SC[q].b) / 2000 : d, rows = Math.max(1, Y.nr), segU = [Math.max(t.u0, x.u0), Math.min(t.u1, x.u1)];
      frames.forEach((u, fi) => { const P = [], Ls = ST.legsS;
        Ls.forEach(sd => { const top = fr.P3(x.vF, u, sd, -0.1); P.push({ k: 'bar', c: 'steel', a: [top[0], top[1], z0 + ft], b: top, t: tk('leg', 0.041) }); });
        P.push({ k: 'bar', c: 'steel', a: fr.P3(x.vF, u, -0.05, -0.08), b: fr.P3(x.vF, u, Y.S + 0.05, -0.08), t: tk('raf', 0.041) }); /* the rafter at the tilt */
        diagBays(Ls.length).forEach(q => { const a = fr.G(x.vF, u, Ls[q], ft + 0.1), hq = (Y.h1 + Ls[q + 1] * fr.sb) * 0.8, b = fr.G(x.vF, u, Ls[q + 1], Math.max(hq, ft + 0.1)); P.push({ k: 'bar', c: 'steel', a, b, t: tk('br', 0.04) }); }); /* the diagonal brace */
        if (fi === frames.length - 1) for (let j = 0; j < rows; j++) [0.25, 0.75].forEach(f => { const sd = j * fr.pS + f * Y.mS; P.push({ k: 'bar', c: 'rail', a: fr.P3(x.vF, segU[0] - 0.05, sd, -0.03), b: fr.P3(x.vF, segU[1] + 0.05, sd, -0.03), t: tk('rail', 0.041) }); }); /* the rails go on with the last frame */
        out.push({ at: fr.G(x.vF, u, -0.8, 0), prims: P }); }); }
    else if (p.stg === 'M') { const cols = {}; t.mods.filter(m => inSeg((m.u0 + m.u1) / 2)).forEach(m => { const k = Math.round(m.u0 * 100); (cols[k] = cols[k] || { u0: m.u0, L: [] }).L.push(m); });
      Object.values(cols).sort((a, b) => a.u0 - b.u0).forEach(c => out.push({ at: fr.G(x.vF, (c.L[0].u0 + c.L[0].u1) / 2, -1.0, 0),
        prims: c.L.map(m => ({ k: 'ob', c: 'mod', p: fr.P3(x.vF, (m.u0 + m.u1) / 2, m.j * fr.pS + Y.mS / 2, 0.02), ax: fr.ax, az: fr.up, s: [m.u1 - m.u0 - 0.02, 0.04, Y.mS - 0.02] })) })); }
    else if (p.stg === 'E') { const ss = {}; t.mods.filter(m => m.idx != null).forEach(m => { const k = Math.floor(m.idx / X.ns); (ss[k] = ss[k] || []).push(m); });
      Object.keys(ss).sort((a, b) => a - b).filter(k => { const L = ss[k], f = L.reduce((a, m) => m.idx > a.idx ? m : a, L[0]); return inSeg((f.u0 + f.u1) / 2); }).forEach(k => {
        const L = ss[k].slice().sort((a, b) => a.idx - b.idx), pts = L.map(m => fr.P3(x.vF, (m.u0 + m.u1) / 2, m.j * fr.pS + Y.mS * 0.5, -0.06)), P = [];
        for (let i = 0; i + 1 < pts.length; i++) P.push({ k: 'bar', c: 'cab', a: pts[i], b: pts[i + 1], t: 0.03 });
        if (pts.length === 1) P.push({ k: 'bar', c: 'cab', a: pts[0], b: [pts[0][0], pts[0][1], pts[0][2] - 0.3], t: 0.03 });
        out.push({ at: fr.G(x.vF, (L[0].u0 + L[0].u1) / 2, Y.S + 0.8, 0), prims: P }); }); } });
  (p.eq || []).forEach(e => { const [a, b] = e.sz || [1.6, 1.2], big = p.stg === 'T', h = big ? 2.9 : a > 2.5 ? 2.4 : 1.1, P = [], X1 = [1, 0, 0], Z1 = [0, 1, 0];
    if (!big && h < 1.5) P.push({ k: 'bar', c: 'steel', a: [e.p[0], e.p[1], z0], b: [e.p[0], e.p[1], z0 + 0.5], t: 0.08 }); /* a small inverter / box on its stand */
    P.push({ k: 'ob', c: big ? 'st' : 'inv', p: [e.p[0], e.p[1], z0 + (h < 1.5 ? 0.5 : 0) + h / 2], ax: X1, az: Z1, s: [a, h, b] });
    P.push({ k: 'ob', c: big ? 'stR' : 'invF', p: [e.p[0], e.p[1], z0 + (h < 1.5 ? 0.5 : 0) + h * 0.82], ax: X1, az: Z1, s: [a + 0.02, h * 0.1, b + 0.02] });
    out.push({ at: [e.p[0] + a / 2 + 1.2, e.p[1], z0], prims: P }); });
  if (p.line) { const P = []; for (let i = 0; i + 1 < p.line.length; i++) { const a = [p.line[i][0], p.line[i][1], z0 + 0.03], b = [p.line[i + 1][0], p.line[i + 1][1], z0 + 0.03];
      P.push({ k: 'bar', c: 'trench', a, b, t: 0.6 }); P.push({ k: 'bar', c: 'mv', a: [a[0], a[1], z0 + 0.36], b: [b[0], b[1], z0 + 0.36], t: 0.08 }); }
    out.push({ at: [p.line[0][0], p.line[0][1], z0], prims: P }); }
  if (p.stg === 'C') for (let i = 0; i < 6; i++) out.push({ at: null, prims: [] });
  return out; }

/* how far each piece of the day is at a time of the day (0 = 7:00, 1 = end of the shift): every crew works its pieces one after another,
   a piece that spans several days gets its own share of each day. Returns { [pieceId]: number of actions shown } and each crew's piece now. */
export function dayProgress(today, d, frac, n) { const shown = {}, now = {}, byCrew = {};
  today.forEach(p => { (byCrew[p.crew] = byCrew[p.crew] || []).push(p); });
  Object.keys(byCrew).forEach(k => { const L = byCrew[k], w = L.map(p => Math.max(0.05, p.h / Math.max(1, p.days))), W = w.reduce((a, x) => a + x, 0); let acc = 0;
    L.forEach((p, i) => { const s = acc / W, e = (acc + w[i]) / W; acc += w[i]; const loc = Math.max(0, Math.min(1, (frac - s) / Math.max(1e-6, e - s))), D = Math.max(1, p.days);
      const f0 = (d - p.day) / D, f1 = (d - p.day + 1) / D, N = n(p); shown[p.id] = Math.round(N * (f0 + (f1 - f0) * loc));
      if (frac >= s && (frac < e || (i === L.length - 1))) now[k] = { p, i: Math.min(N - 1, shown[p.id]) }; }); });
  return { shown, now }; }

/* ── the project's own 3D drawing, cut to what is built (the execution view draws the SAME 3D as the design, only the built part) ──
   isB(p): the piece is built (done, or planned before the day shown). A module is drawn when its part of the table has its modules on,
   a table's steel alone (modules not yet) gives modules flagged bare (steel drawn, module not), the string colours only once its string is connected. */
const inSeg = (q, u) => u >= q.u0 - 1e-6 && (q.last === false ? u < q.u1 - 1e-6 : u <= q.u1 + 1e-6);
export function segIndex(X) { const by = {}, segs = {}; X.pieces.forEach(p => (p.tabs || []).forEach(x => { (by[x.id] = by[x.id] || {})[p.stg] = p; (segs[x.tid] = segs[x.tid] || {})[x.id] = x; }));
  return { by, segs: Object.fromEntries(Object.keys(segs).map(k => [k, Object.values(segs[k])])) }; }
export function strOwner(X, I) { const own = {}; /* design string k → its E piece (the part where its last module is) */
  X.Y.tables.forEach(t => { const S = I.segs[t.id] || [], last = {}; t.mods.forEach(m => { if (m.idx == null) return; const k = Math.floor(m.idx / X.ns); if (!last[k] || m.idx > last[k].idx) last[k] = m; });
    Object.keys(last).forEach(k => { const m = last[k], q = S.find(z => inSeg(z, (m.u0 + m.u1) / 2)); if (q && I.by[q.id] && I.by[q.id].E) own[k] = I.by[q.id].E; }); });
  return own; }
export function yBuilt(X, isB, I = segIndex(X), own = strOwner(X, I)) { const Y = X.Y;
  const tables = Y.tables.map(t => { const S = I.segs[t.id] || [], mods = [];
    t.mods.forEach(m => { const q = S.find(z => inSeg(z, (m.u0 + m.u1) / 2)), P = q && I.by[q.id]; if (!P || !P.S || !isB(P.S)) return;
      const k = m.idx != null ? Math.floor(m.idx / X.ns) : null, e = k != null ? own[k] : null; mods.push(P.M && isB(P.M) ? (e && isB(e) ? m : Object.assign({}, m, { noStr: 1 })) : Object.assign({}, m, { bare: 1, noStr: 1 })); });
    return Object.assign({}, t, { mods }); }).filter(t => t.mods.length);
  return Object.assign({}, Y, { tables, ghost: [], full: Y.full || Y }); /* the steel keeps the design of the whole job */ }
/* the plant's network and stations, only what is built: string cables of connected tables, inverters / LV of blocks with inverters in,
   stations once placed, MV once laid */
export function utBuilt(U, X, isB, own) { if (!U || !U.net) return U; const P = X.pieces, all = f => { const L = P.filter(f); return L.length > 0 && L.every(isB); };
  const blkI = {}, blkT = {}; (U.blocks || []).forEach(b => { blkI[b.b] = all(p => p.stg === 'I' && p.b === b.b); blkT[b.b] = all(p => p.stg === 'T' && p.b === b.b && !(p.eq || []).some(e => e.id === 'MSW')); });
  const V = all(p => p.stg === 'V'), msw = all(p => (p.eq || []).some(e => e.id === 'MSW')), sOk = k => { const e = own[k - 1]; return !!e && isB(e); };
  const tabM = {}; P.filter(p => p.stg === 'M').forEach(p => p.tabs.forEach(x => { tabM[x.tid] = (tabM[x.tid] !== false) && isB(p); }));
  const ik = {}; (U.invs || []).filter(x => blkI[x.b]).forEach(x => { ik[Math.round(x.p[0] * 10) + ',' + Math.round(x.p[1] * 10)] = 1; }); const onI = q => ik[Math.round(q[0] * 10) + ',' + Math.round(q[1] * 10)];
  const N = U.net, n = Object.assign({}, N, {
    cables: N.cables.filter(c => c.k === 'str' ? sOk(+String(c.id).slice(1)) : c.k === 'lv' ? !!blkI[c.b] : V),
    eq: N.eq.filter(e => e.k === 'inv' ? !!blkI[e.b] : e.k === 'st' ? !!blkT[e.b] : msw),
    fh: (N.fh || []).filter(f => sOk(f.k)), tabs: N.tabs.filter(t => tabM[t.id]) });
  return Object.assign({}, U, { pocOff: !msw, net: n, invs: (U.invs || []).filter(x => blkI[x.b]), blocks: (U.blocks || []).filter(b => blkT[b.b]), feeders: V ? U.feeders : [],
    segs: (U.segs || []).filter(s => s.k === 'mv' ? V : onI(s.a) || onI(s.b)), cbs: (U.cbs || []).filter(c => c.b == null || blkI[c.b]), rooms: (U.rooms || []).filter(r => blkI[r.b]) }); }

/* the strings in the order they are built: «String 1» is the first string of block 1's first table (the design number stays next to it) */
export function strBuildOrder(X, own) { const ord = {}, L = Object.keys(own).map(k => [+k, own[k]]).sort((a, b) => a[1].day - b[1].day || X.pieces.indexOf(a[1]) - X.pieces.indexOf(b[1]) || a[0] - b[0]);
  L.forEach(([k], i) => { ord[k] = i + 1; }); return ord; }

/* the project cut into smaller projects: each block of a plant (and the plant-wide MV / commissioning), or each table of a small system
   (and its inverter / commissioning), with its own first and last work day, so each has its own duration and countdown */
export function subProjects(X) { const P = X.pieces, out = [], add = (id, t, f, b) => { const L = P.filter(f); if (!L.length) return; const d0 = Math.min(...L.map(p => p.day)), d1 = Math.max(...L.map(p => p.dEnd));
    out.push({ id, t, b, d0, d1, days: d1 - d0 + 1, pieces: L, w: L.reduce((a, p) => a + p.w, 0) }); };
  if (X.plant) { X.blocks.forEach(b => add('b' + b, 'بلوك ' + (b + 1), p => p.b === b, b)); add('g', 'الأعمال العامة: كوابل MV، لوحة الربط والتشغيل', p => p.b === -1 || p.stg === 'C' || (p.b == null && p.stg !== 'O'), 'all'); }
  else { const T = [...new Set(X.tabs.map(x => x.tid))]; T.forEach((tid, i) => add('t' + tid, 'طاولة ' + (X.tabs.find(x => x.tid === tid).lab || '').split('·')[0], p => (p.tabs || []).some(x => x.tid === tid) || (i === 0 && p.stg === 'O'), null));
    add('e', 'الانفيرتر والتشغيل', p => !p.tabs && p.stg !== 'O', null); }
  return out.sort((a, b) => a.d0 - b.d0 || a.d1 - b.d1); }
/* work days → a calendar date (Friday off) */
export function workDate(start, n) { const d = new Date(start); let k = 0; while (k < n) { d.setDate(d.getDate() + 1); if (d.getDay() !== 5) k++; } return d; }
