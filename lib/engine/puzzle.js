/* 🧩 Installation puzzle: the whole system cut into pieces of real size (tables with their true length × depth on the site plan, inverters, stations,
   MV routes), each piece = the work ONE crew does on ONE work day (foundations → steel → modules → strings, table by table in build order from block 1).
   The site team drags each piece onto its place on the plan when it is done, so the plan fills up like a puzzle and the progress is the picture itself.
   Rates are the same as the step-by-step plan (lib/engine/xplan.js, fields xTeams/xCrew/xMpd/xKgd/xSpd/xPpd/xTpd); the ramming machine's
   production comes from lib/engine/fixing.js when no foundations rate is typed. Works for every system type: a rooftop / small ground system is one block. */
import * as RF from './roof.js';
import { XP_RATES } from './xplan.js';

export const STG = {
  F: { t: 'القواعد', col: '#78716c' }, S: { t: 'الهيكل المعدني', col: '#ea580c' }, M: { t: 'الألواح', col: '#2563eb' }, E: { t: 'توصيل الـ Strings', col: '#16a34a' },
  I: { t: 'الانفيرترات/صناديق التجميع', col: '#7c3aed' }, T: { t: 'محطة المحول', col: '#be123c' }, V: { t: 'كوابل الـ MV', col: '#dc2626' }, C: { t: 'التشغيل والتسليم', col: '#0f172a' } };
export const ORD = ['F', 'S', 'M', 'E', 'I', 'T', 'V', 'C'];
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
  list.forEach(x => { const t = Ym[x.id], s = stT[x.id] || { nf: 2 }; x.poly = t ? poly(t) : null; x.L = t ? r2(t.len) : 0; x.nm = t ? t.mods.length : 0; x.legs = s.nf * ST.nL; x.kg = ST.steelKg * x.nm / Y.n; });
  /* a long table (more than a day of modules for one crew) is cut into parts along its length, so a piece is never more than ~a day */
  const tabs = []; list.filter(x => x.poly).forEach(x => { const t = Ym[x.id], n = Math.max(1, Math.min(Math.ceil(x.nm / mpd - 0.05), Math.max(1, (stT[x.id] || { nf: 2 }).nf - 1)));
    if (n === 1) { tabs.push(x); return; } for (let k = 0; k < n; k++) { const u0 = t.u0 + (t.u1 - t.u0) * k / n, u1 = t.u0 + (t.u1 - t.u0) * (k + 1) / n;
      tabs.push(Object.assign({}, x, { id: x.id + '.' + (k + 1), tid: x.id, lab: x.lab + '·' + (k + 1) + '/' + n, poly: poly({ u0, u1, vF: t.vF }), L: r2(u1 - u0), nm: part(x.nm, k, n), legs: part(x.legs, k, n), kg: x.kg / n, ns: x.ns / n })); } });
  /* contiguous zones per crew, balanced by modules */
  const totM = tabs.reduce((a, x) => a + x.nm, 0), zones = Array.from({ length: teams }, () => []); { let acc = 0; tabs.forEach(x => { const k = Math.min(teams - 1, Math.floor(acc / (totM / teams))); zones[k].push(x); acc += x.nm; }); }
  const lastOfB = {}; tabs.forEach(x => { lastOfB[x.b] = x.id; });
  const pieces = [], wOf = { F: x => x.legs / ppd, S: x => x.kg / kgd, M: x => x.nm / mpd, E: x => x.ns / spd };
  const ends = zones.map((Z, k) => { let day = 0, used = 0, cur = null;
    const close = () => { cur = null; };
    const push = (pc, w) => { pc.day = day; pc.w = w; pc.crew = k; pieces.push(pc); used += w; pc.dEnd = day + Math.max(0, Math.ceil(used - 1e-6) - 1); while (used >= 1 - 1e-6) { used -= 1; day++; } cur = null; };
    const addT = (stg, x) => { const w = wOf[stg](x); if (!cur || cur.stg !== stg || cur.day !== day) { cur = { stg, tabs: [], w: 0, crew: k, day }; pieces.push(cur); }
      cur.tabs.push(x); cur.w += w; used += w; if (used >= 1 - 1e-6) { cur.dEnd = day + Math.ceil(used - 1e-6) - 1; while (used >= 1 - 1e-6) { used -= 1; day++; } cur = null; } };
    /* batches of ~1 day of modules: every stage on the batch before the next batch, so a table is closed (string on it) the day it gets its modules */
    let i = 0; while (i < Z.length) { const B = []; let m = 0; while (i < Z.length && (m === 0 || m + Z[i].nm <= mpd * 1.05) && (B.length === 0 || Z[i].b === B[0].b)) { B.push(Z[i]); m += Z[i].nm; i++; }
      ['F', 'S', 'M', 'E'].forEach(stg => { B.forEach(x => addT(stg, x)); close(); });
      const b = B[B.length - 1].b; if (B.some(x => lastOfB[x.b] === x.id)) eqAfter(b); }
    function eqAfter(b) { if (N) { const inv = N.eq.filter(q => q.k === 'inv' && q.b === b), cb = N.eq.filter(q => q.k === 'cb' && q.b === b), st = N.eq.filter(q => q.k === 'st' && q.b === b);
        if (inv.length || cb.length) push({ stg: 'I', b, eq: inv.concat(cb).map(q => ({ id: q.id, p: q.p, room: q.room })), lab: (cb.length ? cb.length + ' صندوق تجميع + ' : '') + inv.length + ' انفيرتر' }, (cb.length * 0.25 + inv.length * 0.5) / Math.max(1, crew / 2));
        st.forEach(q => push({ stg: 'T', b, eq: [{ id: q.id, p: q.p, sz: [6, 2.5] }], lab: q.title }, 2)); }
      else { const p = (E && E.invAt) || (R.lay && R.lay.invPos) || R.pts[0], nInv = ctl.num('nInv') || 1; push({ stg: 'I', b: null, eq: [{ id: 'INV', p }], lab: nInv + ' انفيرتر + اللوحات وكوابل AC' + (ctl.hasBat && ctl.hasBat() ? ' + البطاريات' : '') }, 0.5 + nInv * 0.5 / Math.max(1, crew / 2) + (ctl.hasBat && ctl.hasBat() ? 0.5 : 0)); } }
    if (cur) cur = null; return day + (used > 1e-6 ? 1 : 0); });
  pieces.forEach(p => { if (p.dEnd == null) p.dEnd = p.day; });
  /* a block's inverters / station come after the last string of that block, whichever crew did it */
  pieces.filter(p => p.stg === 'I' || p.stg === 'T').forEach(p => { const last = Math.max(-1, ...pieces.filter(q => p.stg === 'I' ? q.stg === 'E' && q.tabs.some(x => x.b === p.b) : q.stg === 'I' && q.b === p.b).map(q => q.dEnd)); if (last >= p.day) { const sh = last + 1 - p.day; p.day += sh; p.dEnd += sh; } });
  let D = Math.max(0, ...ends, ...pieces.map(p => p.dEnd + 1));
  if (N) { const mv = N.cables.filter(q => q.k === 'mv'); mv.forEach((q, i) => { const k = i % teams, w = q.L / tpd + 0.5, d0 = D; pieces.push({ stg: 'V', b: -1, crew: k, day: d0, dEnd: d0 + Math.ceil(w) - 1, w, line: q.pts, lab: q.id + ' · ' + Math.round(q.L) + ' m' }); });
    if (mv.length) { const byK = {}; pieces.filter(p => p.stg === 'V').forEach(p => { const o = byK[p.crew] || 0; p.day += o; p.dEnd += o; byK[p.crew] = o + Math.ceil(p.w); }); D = Math.max(D, ...pieces.filter(p => p.stg === 'V').map(p => p.dEnd + 1)); }
    const msw = N.eq.find(q => q.k === 'msw'); if (msw) pieces.push({ stg: 'T', b: -1, crew: 0, day: D, dEnd: D + 2, w: 3, eq: [{ id: msw.id, p: msw.p, sz: [12, 4] }], lab: msw.title }), D += 3; }
  pieces.push({ stg: 'C', b: N ? -1 : null, crew: 0, day: D, dEnd: D, w: 1, lab: 'التشغيل التجريبي والفحص النهائي والتسليم' }); D += 1;
  /* names, sizes, ids */
  pieces.forEach(p => { const T = p.tabs || []; p.b = p.b !== undefined ? p.b : T.length ? T[0].b : null;
    p.id = p.stg + ':' + (T.length ? T[0].id + '-' + T[T.length - 1].id : (p.eq && p.eq[0] ? p.eq[0].id : p.lab)) + ':' + p.crew;
    if (T.length) { const nm = T.reduce((a, x) => a + x.nm, 0), legs = T.reduce((a, x) => a + x.legs, 0), kg = T.reduce((a, x) => a + x.kg, 0), sn = Math.round(T.reduce((a, x) => a + x.ns, 0));
      p.lab = T.length > 1 ? T[0].lab + ' … ' + T[T.length - 1].lab + ' (' + T.length + ' طاولة)' : T[0].lab;
      p.qty = p.stg === 'F' ? legs + ' ' + (FXo && FXo.k === 'ballast' ? 'قاعدة خرسانية' + (FXo.extra ? ' + ' + legs * FXo.extra + ' بلوك' : '') : FXo && (FXo.k === 'pile' || FXo.k === 'drill') ? 'عمود دك بطول ' + FXo.pileLen.join('/') + ' m' : 'قاعدة')
        : p.stg === 'S' ? Math.round(kg) + ' kg حديد' : p.stg === 'M' ? nm + ' لوح' : sn + ' string';
      p.dims = T.map(x => x.L).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3).map(v => r2(v) + ' × ' + r2(Y.D) + ' m').join('، '); }
    p.days = p.dEnd - p.day + 1; p.h = r1(p.w * 8); });
  /* prerequisites: a table's piece of stage k needs its pieces of the stages before */
  const byTab = {}; pieces.forEach(p => (p.tabs || []).forEach(x => { (byTab[x.id] = byTab[x.id] || {})[p.stg] = p.id; }));
  pieces.forEach(p => { const need = new Set(); const i = ORD.indexOf(p.stg); (p.tabs || []).forEach(x => ORD.slice(0, i).forEach(s => { const q = byTab[x.id] && byTab[x.id][s]; if (q) need.add(q); }));
    /* pieces with no table: a block's inverters need its strings, its station its inverters; MV needs the stations, the main switchgear the MV, commissioning everything */
    const add = f => pieces.forEach(q => { if (q !== p && f(q)) need.add(q.id); });
    if (p.stg === 'I') add(q => q.stg === 'E' && q.tabs.some(x => x.b === p.b));
    else if (p.stg === 'T' && p.b != null && p.b >= 0) add(q => q.stg === 'I' && q.b === p.b);
    else if (p.stg === 'V') add(q => q.stg === 'T' && q.b >= 0);
    else if (p.stg === 'T') add(q => q.stg === 'V');
    else if (p.stg === 'C') add(q => q.stg !== 'C');
    p.need = [...need]; });
  const all = tabs.flatMap(x => x.poly).concat(R.pts), bb = all.reduce((a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[0]), Math.max(a[3], q[1])], [1e9, 1e9, -1e9, -1e9]);
  const blocks = N ? [...new Set(tabs.map(x => x.b))].sort((a, b) => a - b) : [null];
  return { pieces, days: D, teams, crew, tabs, bb, site: R.pts, blocks, fix: FXo, ST, Y, rates: { mpd, kgd, spd, ppd, tpd }, plant: !!N }; }
