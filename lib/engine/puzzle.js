/* 🧩 Installation puzzle: the whole system cut into pieces of real size (tables with their true length × depth on the site plan, inverters, stations,
   MV routes), each piece = the work ONE crew does on ONE work day (foundations → steel → modules → strings, table by table in build order from block 1).
   The site team drags each piece onto its place on the plan when it is done, so the plan fills up like a puzzle and the progress is the picture itself.
   Rates are the same as the step-by-step plan (lib/engine/xplan.js, fields xTeams/xCrew/xMpd/xKgd/xSpd/xPpd/xTpd); the ramming machine's
   production comes from lib/engine/fixing.js when no foundations rate is typed. Works for every system type: a rooftop / small ground system is one block. */
import * as RF from './roof.js';
import { XP_RATES } from './xplan.js';

export const STG = {
  O: { t: 'تعليم الموقع بالحبال', col: '#a16207' }, F: { t: 'القواعد', col: '#78716c' }, S: { t: 'الهيكل المعدني', col: '#ea580c' }, M: { t: 'الألواح', col: '#2563eb' }, E: { t: 'توصيل الـ Strings', col: '#16a34a' },
  I: { t: 'الانفيرترات/صناديق التجميع', col: '#7c3aed' }, T: { t: 'محطة المحول', col: '#be123c' }, V: { t: 'كوابل الـ MV', col: '#dc2626' }, C: { t: 'التشغيل والتسليم', col: '#0f172a' } };
export const ORD = ['O', 'F', 'S', 'M', 'E', 'I', 'T', 'V', 'C'];
export const crewCol = k => 'hsl(' + Math.round((k * 67 + 200) % 360) + ',70%,45%)';
const part = (Q, k, n) => Math.floor(Q * (k + 1) / n) - Math.floor(Q * k / n); /* integer share of part k of n, the parts add up to Q */
const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;

export function buildPuzzle(ctl, get) {
  const c = ctl.lastC; if (!c || !c.nModules) return { miss: 'صمّم النظام أول عشان يطلع البزل.' };
  const R = ctl.roof(), Y = R && R.pts && R.pts.length > 2 ? ctl.roofLayout(R) : null; if (!Y || !Y.n) return { miss: 'ارسم السطح/الأرض بتبويب «الاتجاه والرسم» عشان تنقسم الطاولات لقطع البزل.' };
  const U0 = ctl.utilOn && ctl.utilOn(), raw = k => parseFloat(get ? get(k) : ctl.f[k]);
  const val = k => { const v = raw(k); return isFinite(v) && v > 0 ? v : k === 'xTeams' && U0 ? Math.max(1, Math.round(c.kWp / 5000)) : XP_RATES[k]; };
  const teams = Math.max(1, Math.round(val('xTeams'))), crew = val('xCrew'), mpd = val('xMpd'), kgd = val('xKgd'), spd = val('xSpd'), tpd = val('xTpd');
  const ST = RF.structure(Y, R.lay), FXo = ctl.fixOf ? ctl.fixOf(R) : null, ppd = isFinite(raw('xPpd')) && raw('xPpd') > 0 ? raw('xPpd') : FXo && FXo.ppd ? FXo.ppd : XP_RATES.xPpd;
  const U = U0 ? ctl.utilPlan() : null, N = U && U.net, E = ctl.lastE, ns = ctl.num('ns') || 1, F = Y.F;
  const stT = {}; ST.tables.forEach(t => { stT[t.id] = t; });
  const Ym = {}; Y.tables.forEach(t => { Ym[t.id] = t; });
  const poly = t => [RF.toW(F, t.u0, t.vF), RF.toW(F, t.u1, t.vF), RF.toW(F, t.u1, t.vF - Y.D), RF.toW(F, t.u0, t.vF - Y.D)];
  /* tables in build order (block 1 first, serpentine inside the block) */
  const list = N && N.tabs && N.tabs.length ? N.tabs.slice().sort((a, b) => a.b - b.b || a.n - b.n).map(x => ({ id: x.id, lab: x.lab, b: x.b, ns: (x.ss || []).length }))
    : Y.tables.map(t => ({ id: t.id, lab: 'T' + t.id, b: null, ns: t.s0 ? t.s1 - t.s0 + 1 : Math.max(1, Math.round(t.mods.length / ns)) }));
  list.forEach(x => { const t = Ym[x.id], s = stT[x.id] || { nf: 2 }; x.poly = t ? poly(t) : null; x.tid = x.id; if (t) { x.u0 = t.u0; x.u1 = t.u1; x.tu0 = t.u0; x.vF = t.vF; } x.L = t ? r2(t.len) : 0; x.nm = t ? t.mods.length : 0; x.legs = s.nf * ST.nL; x.kg = ST.steelKg * x.nm / Y.n; });
  /* a long table (more than a day of modules for one crew) is cut into parts along its length, so a piece is never more than ~a day */
  const tabs = []; list.filter(x => x.poly).forEach(x => { const t = Ym[x.id], n = Math.max(1, Math.min(Math.ceil(x.nm / mpd - 0.05), Math.max(1, (stT[x.id] || { nf: 2 }).nf - 1)));
    if (n === 1) { tabs.push(x); return; } for (let k = 0; k < n; k++) { const u0 = t.u0 + (t.u1 - t.u0) * k / n, u1 = t.u0 + (t.u1 - t.u0) * (k + 1) / n;
      tabs.push(Object.assign({}, x, { id: x.id + '.' + (k + 1), tid: x.id, u0, u1, last: k === n - 1, lab: x.lab + '·' + (k + 1) + '/' + n, poly: poly({ u0, u1, vF: t.vF }), L: r2(u1 - u0), nm: part(x.nm, k, n), legs: part(x.legs, k, n), kg: x.kg / n, ns: x.ns / n }));
      /* the counts of a part come from what really lies in it (the frames and the modules whose middle falls inside), so the orders match the drawing */
      const seg = tabs.slice(-n), T = stT[x.id], inS = (q, u) => u >= q.u0 - 1e-6 && (q.last ? u <= q.u1 + 1e-6 : u < q.u1 - 1e-6);
      if (T) seg.forEach(q => { const fr = Array.from({ length: T.nf }, (_, j) => t.u0 + ST.ov + j * T.sp).filter(u => u <= t.u1 + 0.01 && inS(q, u)).length; q.legs = fr * ST.nL; });
      seg.forEach(q => { q.nm = t.mods.filter(m => inS(q, (m.u0 + m.u1) / 2)).length; q.kg = x.kg * q.nm / Math.max(1, x.nm); }); } });
  /* contiguous zones per crew, balanced by modules */
  /* a plant is built block by block: ALL crews on block 1 (each its own contiguous part, balanced by modules), then all on block 2…,
     so each block is a small project of its own that finishes early; a small system: one zone per crew */
  const zones = Array.from({ length: teams }, () => []), split = (L, r) => { const tot = L.reduce((a, x) => a + x.nm, 0); let acc = 0; L.forEach(x => { const k = Math.min(teams - 1, Math.floor(acc / (tot / teams))); zones[(k + r) % teams].push(x); acc += x.nm; }); };
  if (N) { const bs = [...new Set(tabs.map(x => x.b))]; bs.forEach((b, i) => split(tabs.filter(x => x.b === b), i)); } else split(tabs, 0); /* the parts rotate between crews block after block, so no crew falls behind */
  const lastOfB = {}; tabs.forEach(x => { lastOfB[x.b] = x.id; });
  const pieces = [], wOf = { F: x => x.legs / ppd, S: x => x.kg / kgd, M: x => x.nm / mpd, E: x => x.ns / spd };
  const eqB = [], ends = zones.map((Z, k) => { let day = 0, used = 0, cur = null;
    const close = () => { cur = null; };
    const push = (pc, w) => { pc.day = day; pc.w = w; pc.crew = k; pieces.push(pc); used += w; pc.dEnd = day + Math.max(0, Math.ceil(used - 1e-6) - 1); while (used >= 1 - 1e-6) { used -= 1; day++; } cur = null; };
    const addT = (stg, x) => { const w = wOf[stg](x); if (!cur || cur.stg !== stg || cur.day !== day) { cur = { stg, tabs: [], w: 0, crew: k, day }; pieces.push(cur); }
      cur.tabs.push(x); cur.w += w; used += w; if (used >= 1 - 1e-6) { cur.dEnd = day + Math.ceil(used - 1e-6) - 1; while (used >= 1 - 1e-6) { used -= 1; day++; } cur = null; } };
    /* batches of ~1 day of modules: every stage on the batch before the next batch, so a table is closed (string on it) the day it gets its modules */
    let i = 0, lastB; while (i < Z.length) { const B = []; let m = 0; while (i < Z.length && (m === 0 || m + Z[i].nm <= mpd * 1.05) && (B.length === 0 || Z[i].b === B[0].b)) { B.push(Z[i]); m += Z[i].nm; i++; }
      if (B[0].b !== lastB || lastB === undefined) { lastB = B[0].b; /* setting out with ropes: one rope along the front edge of every row this crew builds in this block */
        const mine = Z.filter(x => x.b === B[0].b), rows = {}; mine.forEach(x => { const r = Math.round(x.vF * 10); (rows[r] = rows[r] || []).push(x); });
        const ropes = Object.values(rows).map(L => { const a = Math.min(...L.map(x => x.u0)) - 0.5, c = Math.max(...L.map(x => x.u1)) + 0.5, v = L[0].vF + 0.2; return [RF.toW(F, a, v), RF.toW(F, c, v)]; });
        { const us = mine.flatMap(x => [x.u0, x.u1]), vs = mine.map(x => x.vF), a = Math.min(...us) - 0.5, c = Math.max(...us) + 0.5, v0 = Math.max(...vs) + 0.2, v1 = Math.min(...vs) - Y.D - 0.2; /* two side ropes square the area */
          if (ropes.length) { ropes.push([RF.toW(F, a, v0), RF.toW(F, a, v1)], [RF.toW(F, c, v0), RF.toW(F, c, v1)]); } }
        push({ stg: 'O', b: B[0].b, ropes, area: mine.flatMap(x => x.poly), lab: (B[0].b == null ? 'الموقع' : 'بلوك ' + (B[0].b + 1)) + ' · ' + (ropes.length - 2) + ' صف' }, Math.min(1, 0.15 + ropes.length * 0.03)); }
      ['F', 'S', 'M', 'E'].forEach(stg => { B.forEach(x => addT(stg, x)); close(); });
      const b = B[B.length - 1].b; if (B.some(x => lastOfB[x.b] === x.id)) eqAfter(b); }
    function eqAfter(b) { if (N) { eqB.push(b); return; } if (N) { const inv = N.eq.filter(q => q.k === 'inv' && q.b === b), cb = N.eq.filter(q => q.k === 'cb' && q.b === b), st = N.eq.filter(q => q.k === 'st' && q.b === b);
        if (inv.length || cb.length) push({ stg: 'I', b, eq: inv.concat(cb).map(q => ({ id: q.id, p: q.p, room: q.room })), lab: (cb.length ? cb.length + ' صندوق تجميع + ' : '') + inv.length + ' انفيرتر' }, (cb.length * 0.25 + inv.length * 0.5) / Math.max(1, crew / 2));
        st.forEach(q => push({ stg: 'T', b, eq: [{ id: q.id, p: q.p, sz: [6, 2.5] }], lab: q.title }, 2)); }
      else { const p = (E && E.invAt) || (R.lay && R.lay.invPos) || R.pts[0], nInv = ctl.num('nInv') || 1; push({ stg: 'I', b: null, eq: [{ id: 'INV', p }], lab: nInv + ' انفيرتر + اللوحات وكوابل AC' + (ctl.hasBat && ctl.hasBat() ? ' + البطاريات' : '') }, 0.5 + nInv * 0.5 / Math.max(1, crew / 2) + (ctl.hasBat && ctl.hasBat() ? 0.5 : 0)); } }
    if (cur) cur = null; return day + (used > 1e-6 ? 1 : 0); });
  pieces.forEach(p => { if (p.dEnd == null) p.dEnd = p.day; });
  /* a plant has its own electrical crew (crew number teams + 1): a block's inverters then its station, as soon as the block's strings are on,
     so the civil crews never wait and go straight to the next block */
  let eFree = 0; if (N) [...new Set(eqB)].sort((a, c) => a - c).forEach(b => { const inv = N.eq.filter(q => q.k === 'inv' && q.b === b), cb = N.eq.filter(q => q.k === 'cb' && q.b === b), st = N.eq.filter(q => q.k === 'st' && q.b === b);
    const lastE = Math.max(-1, ...pieces.filter(q => q.stg === 'E' && q.tabs.some(x => x.b === b)).map(q => q.dEnd)); let d0 = Math.max(eFree, lastE + 1);
    const put = (pc, w) => { const n = Math.max(1, Math.ceil(w - 1e-6)); Object.assign(pc, { b, crew: teams, day: d0, dEnd: d0 + n - 1, w }); pieces.push(pc); d0 += n; };
    if (inv.length || cb.length) put({ stg: 'I', eq: inv.concat(cb).map(q => ({ id: q.id, p: q.p, room: q.room })), lab: (cb.length ? cb.length + ' صندوق تجميع + ' : '') + inv.length + ' انفيرتر' }, (cb.length * 0.25 + inv.length * 0.5) / Math.max(1, crew / 2));
    st.forEach(q => put({ stg: 'T', eq: [{ id: q.id, p: q.p, sz: [6, 2.5] }], lab: q.title }, 2)); eFree = d0; });
  /* a block's inverters / station come after the last string of that block, whichever crew did it */
  pieces.filter(p => p.stg === 'I' || p.stg === 'T').forEach(p => { const last = Math.max(-1, ...pieces.filter(q => p.stg === 'I' ? q.stg === 'E' && q.tabs.some(x => x.b === p.b) : q.stg === 'I' && q.b === p.b).map(q => q.dEnd)); if (last >= p.day) { const sh = last + 1 - p.day; p.day += sh; p.dEnd += sh; } });
  let D = Math.max(0, ...ends, ...pieces.map(p => p.dEnd + 1));
  if (N) { const mv = N.cables.filter(q => q.k === 'mv'); mv.forEach((q, i) => { const k = i % teams, w = q.L / tpd + 0.5, d0 = D; pieces.push({ stg: 'V', b: -1, crew: k, day: d0, dEnd: d0 + Math.ceil(w) - 1, w, line: q.pts, lab: q.id + ' · ' + Math.round(q.L) + ' m' }); });
    if (mv.length) { const byK = {}; pieces.filter(p => p.stg === 'V').forEach(p => { const o = byK[p.crew] || 0; p.day += o; p.dEnd += o; byK[p.crew] = o + Math.ceil(p.w); }); D = Math.max(D, ...pieces.filter(p => p.stg === 'V').map(p => p.dEnd + 1)); }
    const msw = N.eq.find(q => q.k === 'msw'); if (msw) pieces.push({ stg: 'T', b: -1, crew: 0, day: D, dEnd: D + 2, w: 3, eq: [{ id: msw.id, p: msw.p, sz: [12, 4] }], lab: msw.title }), D += 3; }
  pieces.push({ stg: 'C', b: N ? -1 : null, crew: 0, day: D, dEnd: D, w: 1, lab: 'التشغيل التجريبي والفحص النهائي والتسليم' }); D += 1;
  /* names, sizes, ids */
  pieces.forEach(p => { const T = p.tabs || []; p.b = p.b !== undefined ? p.b : T.length ? T[0].b : null;
    p.id = p.stg + ':' + (T.length ? T[0].id + '-' + T[T.length - 1].id : (p.eq && p.eq[0] ? p.eq[0].id : p.stg === 'O' ? 'b' + p.b : p.lab)) + ':' + p.crew;
    if (T.length) { const nm = T.reduce((a, x) => a + x.nm, 0), legs = T.reduce((a, x) => a + x.legs, 0), kg = T.reduce((a, x) => a + x.kg, 0), sn = Math.round(T.reduce((a, x) => a + x.ns, 0));
      p.lab = T.length > 1 ? T[0].lab + ' … ' + T[T.length - 1].lab + ' (' + T.length + ' طاولة)' : T[0].lab;
      p.qty = p.stg === 'F' ? legs + ' ' + (FXo && FXo.k === 'ballast' ? 'قاعدة خرسانية' + (FXo.extra ? ' + ' + legs * FXo.extra + ' بلوك' : '') : FXo && (FXo.k === 'pile' || FXo.k === 'drill') ? 'عمود دك بطول ' + FXo.pileLen.join('/') + ' m' : 'قاعدة')
        : p.stg === 'S' ? Math.round(kg) + ' kg حديد' : p.stg === 'M' ? nm + ' لوح' : sn + ' string';
      p.dims = T.map(x => x.L).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3).map(v => r2(v) + ' × ' + r2(Y.D) + ' m').join('، '); }
    p.days = p.dEnd - p.day + 1; p.h = r1(p.w * 8); });
  /* prerequisites: a table's piece of stage k needs its pieces of the stages before */
  const byTab = {}; pieces.forEach(p => (p.tabs || []).forEach(x => { (byTab[x.id] = byTab[x.id] || {})[p.stg] = p.id; }));
  pieces.forEach(p => { const need = new Set(); const i = ORD.indexOf(p.stg); (p.tabs || []).forEach(x => ORD.slice(0, i).forEach(s => { const q = byTab[x.id] && byTab[x.id][s]; if (q) need.add(q); }));
    /* a string that runs on into the next part of a split table is connected only when the modules of every part it touches are on */
    if (p.stg === 'E') (p.tabs || []).forEach(x => { const t = Ym[x.tid]; if (!t || x.tid === x.id) return; const sib = tabs.filter(q => q.tid === x.tid), inS = (q, u) => u >= q.u0 - 1e-6 && (q.last ? u <= q.u1 + 1e-6 : u < q.u1 - 1e-6), ss = {};
      t.mods.filter(m => m.idx != null).forEach(m => { (ss[Math.floor(m.idx / ns)] = ss[Math.floor(m.idx / ns)] || []).push(m); });
      Object.values(ss).forEach(L => { const f = L.reduce((a, m) => m.idx > a.idx ? m : a, L[0]); if (!inS(x, (f.u0 + f.u1) / 2)) return;
        L.forEach(m => sib.forEach(q => { if (inS(q, (m.u0 + m.u1) / 2)) { const id = byTab[q.id] && byTab[q.id].M; if (id) need.add(id); } })); }); });
    /* pieces with no table: a block's inverters need its strings, its station its inverters; MV needs the stations, the main switchgear the MV, commissioning everything */
    const add = f => pieces.forEach(q => { if (q !== p && f(q)) need.add(q.id); });
    if (p.stg === 'F') add(q => q.stg === 'O' && q.crew === p.crew && q.b === p.b);
    else if (p.stg === 'I') add(q => q.stg === 'E' && q.tabs.some(x => x.b === p.b));
    else if (p.stg === 'T' && p.b != null && p.b >= 0) add(q => q.stg === 'I' && q.b === p.b);
    else if (p.stg === 'V') add(q => q.stg === 'T' && q.b >= 0);
    else if (p.stg === 'T') add(q => q.stg === 'V');
    else if (p.stg === 'C') add(q => q.stg !== 'C');
    p.need = [...need]; });
  const all = tabs.flatMap(x => x.poly).concat(R.pts), bb = all.reduce((a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[0]), Math.max(a[3], q[1])], [1e9, 1e9, -1e9, -1e9]);
  const blocks = N ? [...new Set(tabs.map(x => x.b))].sort((a, b) => a - b) : [null];
  return { pieces, days: D, teams: N ? teams + 1 : teams, civil: teams, crew, tabs, bb, site: R.pts, blocks, fix: FXo, ST, Y, Ym, stT, ns, rates: { mpd, kgd, spd, ppd, tpd }, plant: !!N }; }

/* ---------- guided mode: what to bring, what to do, and the single actions of a piece on the drawing ---------- */
/* atoms = the things the site engineer "does" one by one in the drawing: each rope, each pile/base, each frame, each module column, each string,
   each inverter / station / MV route, each commissioning check. Geometry in world metres. */
export function atomsOf(p, X) { const Y = X.Y, ST = X.ST, F = Y.F, cb = Math.cos(Y.b), W = (u, v) => RF.toW(F, u, v), out = [];
  if (p.stg === 'O') p.ropes.forEach((l, i) => out.push({ k: 'line', g: l, lab: i >= p.ropes.length - 2 ? 'حبل جانبي ' + (i - p.ropes.length + 3) : 'حبل الصف ' + (i + 1) }));
  (p.tabs || []).forEach(x => { const T = X.stT[x.tid], t = X.Ym[x.tid]; if (!t) return;
    const inSeg = u => u >= x.u0 - 1e-6 && (x.last === false ? u < x.u1 - 1e-6 : u <= x.u1 + 1e-6);
    const frames = T ? Array.from({ length: T.nf }, (_, k) => x.tu0 + ST.ov + k * T.sp).filter(u => u <= t.u1 + 0.01 && inSeg(u)) : [];
    if (p.stg === 'F') frames.forEach((u, fi) => ST.legsS.forEach((sd, li) => out.push({ k: 'pt', g: W(u, x.vF - sd * cb), r: 0.18, lab: x.lab + ' · إطار ' + (fi + 1) + ' · رجل ' + (li + 1) })));
    else if (p.stg === 'S') frames.forEach((u, fi) => out.push({ k: 'line', g: [W(u, x.vF + 0.1), W(u, x.vF - Y.D - 0.1)], lab: x.lab + ' · إطار ' + (fi + 1) }));
    else if (p.stg === 'M') { const cols = {}; t.mods.filter(m => inSeg((m.u0 + m.u1) / 2)).forEach(m => { const k = Math.round(m.u0 * 100); (cols[k] = cols[k] || { u0: m.u0, u1: m.u1, n: 0 }).n++; });
      Object.values(cols).sort((a, b) => a.u0 - b.u0).forEach((c, i) => out.push({ k: 'poly', g: [W(c.u0, x.vF), W(c.u1, x.vF), W(c.u1, x.vF - Y.D), W(c.u0, x.vF - Y.D)], lab: x.lab + ' · عامود ' + (i + 1) + ' (' + c.n + ' لوح)' })); }
    else if (p.stg === 'E') { const gp = Y.nr > 1 ? (Y.S - Y.nr * Y.mS) / (Y.nr - 1) : 0, ss = {}; t.mods.filter(m => m.idx != null).forEach(m => { const k = Math.floor(m.idx / X.ns), a = m.j * (Y.mS + gp) * cb, q = ss[k] || (ss[k] = [1e9, -1e9, 1e9, -1e9, -1, 0]); if (m.idx > q[4]) { q[4] = m.idx; q[5] = (m.u0 + m.u1) / 2; } /* a string belongs to the part where its last module is, so all its modules are on before it is connected */
        q[0] = Math.min(q[0], m.u0); q[1] = Math.max(q[1], m.u1); q[2] = Math.min(q[2], x.vF - a - Y.mS * cb); q[3] = Math.max(q[3], x.vF - a); });
      Object.keys(ss).sort((a, b) => a - b).filter(k => inSeg(ss[k][5])).forEach(k => { const q = ss[k]; out.push({ k: 'poly', g: [W(q[0], q[3]), W(q[1], q[3]), W(q[1], q[2]), W(q[0], q[2])], lab: 'String S' + (+k + 1) }); }); } });
  (p.eq || []).forEach(e => out.push({ k: 'pt', g: e.p, r: Math.max(0.6, (e.sz || [1.6])[0] / 2), lab: e.id }));
  if (p.line) out.push({ k: 'line', g: p.line, lab: p.lab });
  if (p.stg === 'C') ['فحص العزل لكل string بالميغر (≥ 1 MΩ)', 'فحص Voc و Isc لكل string وقطبيته', 'قياس مقاومة الأرضي (≤ 10 Ω)', 'إعدادات الشبكة بالانفيرتر حسب متطلبات الربط', 'التشغيل التجريبي ومراقبة الإنتاج', 'تسليم المخططات كما نُفّذت والكفالات'].forEach(t => out.push({ k: 'chk', lab: t }));
  return out; }

/* the order: "go bring …", then "now do … one by one in the drawing" */
export function cmdOf(p, X) { const F = X.fix, T = p.tabs || [], legs = T.reduce((a, x) => a + x.legs, 0), nm = T.reduce((a, x) => a + x.nm, 0), kg = Math.round(T.reduce((a, x) => a + x.kg, 0)), r2 = v => Math.round(v * 100) / 100;
  const pile = F && (F.k === 'pile' || F.k === 'drill'), bal = F && F.k === 'ballast';
  if (p.stg === 'O') return { go: 'علّم الموقع بالحبال', bring: ['حبال (خيط بنّاء) ولفّة احتياط', 'أوتاد حديد ومطرقة', 'بخاخ تعليم', 'جهاز مساحة' + (X.plant ? ' GPS / Total station' : ' أو متر ليزر') + ' ومتر 50 m'], act: 'شد حبل على بداية كل صف (الحافة الأمامية للطاولات) وحبلين على الجنبين عشان تربّع المساحة، واضغط على كل حبل بالرسم لما تشده', unit: 'حبل', why: 'الحبل بيعطيك خط الصف واستقامته، وكل القواعد بتنقاس منه. المسافة بين الصفوف ' + r2(X.Y.pitch) + ' m — أي خطأ فيها بيعمل ظل.' };
  if (p.stg === 'F') return { go: pile ? 'اغرز الأعمدة' : bal ? 'حط القواعد والبلوكات' : 'نفّذ القواعد', bring: pile ? [legs + ' عمود ' + F.prof + ' بطول ' + F.pileLen.join(' / ') + ' m', 'ماكنة دك الخوازيق (Pile driver) مع مشغّلها', F.k === 'drill' ? 'حفّارة صخر Ø150 mm + جراوت' : '', 'مستوى ليزر'] : bal ? [legs + ' قاعدة خرسانية ' + Math.round(F.base.a * 100) + '×' + Math.round(F.base.b * 100) + '×' + Math.round(F.base.h * 100) + ' cm', F.extra ? legs * F.extra + ' بلوك اسمنت مصمت' : '', legs + ' لباد مطاط', 'ونش لرفع القواعد للسطح'] : [legs + ' قاعدة', 'خرسانة'],
    act: pile ? 'اغرز كل عمود على علامته لعمق ' + F.emb + ' m، واضغط على نقطته بالرسم لما ينغرز' : bal ? 'حط قاعدة تحت كل رجل' + (F.extra ? ' و' + F.extra + ' بلوك فوقها' : '') + '، واضغط على نقطتها بالرسم' : 'نفّذ القاعدة واضغط على نقطتها', unit: pile ? 'عمود' : 'قاعدة', why: (F && F.lines[pile ? 4 : 3]) || '' };
  if (p.stg === 'S') return { go: 'ركّب الهيكل', bring: [kg + ' kg حديد (أرجل، مائلات، مدادات، تقوية)', 'براغي مجلفنة حسب القائمة', 'مفتاح عزم وميزان مي وميزان زاوية'], act: 'ركّب كل إطار (المائلة + التقوية) على أرجله بميل ' + Math.round(X.Y.tilt) + '°، واضغط على الإطار بالرسم لما يخلص، وبالآخر المدادات الأفقية', unit: 'إطار', why: 'الهيكل لازم يكون مستوي ومربّع قبل الألواح، تصحيحه بعدين بيكسر الألواح.' };
  if (p.stg === 'M') return { go: 'ركّب الألواح', bring: [nm + ' لوح', 'ملاقط طرفية ووسطية', 'مفتاح عزم', 'قفازات نظيفة'], act: 'ركّب الألواح عامود عامود من طرف الطاولة، واضغط على كل عامود بالرسم لما يتثبت', unit: 'عامود', why: 'الملاقط بمنطقة التثبيت بدليل المصنّع بتحافظ على الكفالة وتحمّل الريح.' };
  if (p.stg === 'E') return { go: 'وصّل الـ Strings', bring: ['كابل PV أحمر وأسود', 'كونكترات MC4 أصلية + عدة كبس', 'ملصقات أرقام', 'جهاز فحص Voc'], act: 'وصّل كل string من أول لوح (+) لآخر لوح (−) وافحص الـ Voc، واضغط عليه بالرسم', unit: 'string', why: 'فحص القطبية والـ Voc قبل المدخل بيمنع حرق الانفيرتر.' };
  if (p.stg === 'I') return { go: 'ركّب الانفيرترات', bring: [p.lab, 'حوامل وبراغي', 'كوابل تأريض 16 mm²'], act: 'ثبّت كل جهاز بمكانه ووصّل مداخله والتأريض، واضغط عليه بالرسم', unit: 'جهاز', why: 'الظل والتهوية بيرفعوا الإنتاج والعمر.' };
  if (p.stg === 'T') return { go: 'ركّب المحطة', bring: [p.lab, 'كرين', 'قاعدة خرسانية جاهزة'], act: 'نزّل المحطة على قاعدتها ووصّلها، واضغط عليها بالرسم', unit: 'محطة', why: 'المحطة على الطريق عشان الكرين يوصلها.' };
  if (p.stg === 'V') return { go: 'مدّ كابل الـ MV', bring: ['كابل 33 kV', 'حفّارة ورمل وبلاط وشريط تحذير', 'فني نهايات 36 kV'], act: 'احفر ومدّ الكابل على مساره، واضغط على المسار بالرسم', unit: 'خط', why: 'العمق 1.0 m للسلامة وتبديد الحرارة.' };
  return { go: 'شغّل وسلّم', bring: ['ميغر 1000 V', 'جهاز Voc/Isc', 'جهاز مقاومة أرضي', 'لابتوب الانفيرتر'], act: 'اعمل كل فحص وعلّمه', unit: 'فحص', why: 'التشغيل التدريجي بيخلّي أي مشكلة تبين بمكانها.' }; }
