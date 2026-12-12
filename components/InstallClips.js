'use client';
/* 🎬 short installation videos for the site team, drawn from the design itself (layout, structure, strings, blocks):
   1 where to start and the block / table order, 2 the structure of one table, 3 modules on the table, 4 wiring its strings, 5 the tables of block 1 in order.
   Each clip plays on a canvas (captions burned in, Arabic) and downloads as a WebM video (canvas.captureStream + MediaRecorder). */
import { useEffect, useMemo, useRef, useState } from 'react';
import * as RF from '@/lib/engine/roof';

const W = 960, H = 540, CAP = 64, ease = x => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x), seg = (t, a, b) => ease((t - a) / (b - a));
const C = { bg: '#f8fafc', grid: '#e2e8f0', tab: '#cbd5e1', tabOn: '#2563eb', done: '#16a34a', road: '#e5e7eb', ink: '#0f172a', mute: '#64748b', steel: '#64748b', mod: '#1e3a8a', poc: '#dc2626' };
const fmt = (x, d) => (Math.round(x * Math.pow(10, d || 0)) / Math.pow(10, d || 0)).toLocaleString('en-US');

/* everything the clips need, from the controller */
function model(ctl) {
  const R = ctl.roof(); if (!R || !R.pts || R.pts.length < 3) return null; const Y = ctl.roofLayout(R); if (!Y || !Y.n) return null;
  const ST = RF.structure(Y, R.lay), U = ctl.utilOn && ctl.utilOn() ? ctl.utilPlan() : null, ns = Math.max(1, ctl.num('ns') || Y.nsT || 1), nstr = ctl.num('nstr') || 1;
  const F = Y.F, cb = Math.cos(Y.b), g = (Y.S - Y.nr * Y.mS) / Math.max(1, Y.nr - 1), dj = Y.mS + (Y.nr > 1 ? g : 0);
  const invOf = k => U && U.strInv && U.strInv[k] != null ? U.strInv[k] : Math.floor(k / nstr), blkOfInv = {}; if (U && U.invs) U.invs.forEach(x => { blkOfInv[x.i] = x.b; });
  const TB = {}; if (U && U.net && U.net.tabs) U.net.tabs.forEach(q => { TB[q.id] = q; }); // build-order labels (B<block>-T<nn>) from the plan
  const tabs = Y.tables.map(t => { const k = Math.floor(t.mods[0].idx / ns), inv = invOf(k), c = RF.toW(F, (t.u0 + t.u1) / 2, t.vF - Y.D / 2);
    const q = TB[t.id]; return { t, id: t.id, lab: q ? q.lab : 'T' + t.id, n: q ? q.n : t.id, k0: k, k1: Math.floor(t.mods[t.mods.length - 1].idx / ns), inv, b: q ? q.b : U ? (blkOfInv[inv] != null ? blkOfInv[inv] : 0) : 0, c }; });
  const poc = U && U.poc ? U.poc : RF.toW(F, Y.tables[0].u0 - 10, Y.tables[0].vF);
  // blocks in build order: the one nearest the entrance / grid point first, then outwards
  const ord = Object.keys(TB).length > 0, bs = [...new Set(tabs.map(x => x.b))].map(b => { const ts = tabs.filter(x => x.b === b), c = [ts.reduce((a, x) => a + x.c[0], 0) / ts.length, ts.reduce((a, x) => a + x.c[1], 0) / ts.length]; return { b, ts, c, d: ord ? b : Math.hypot(c[0] - poc[0], c[1] - poc[1]) }; }).sort((a, c) => a.d - c.d);
  bs.forEach((x, i) => { x.n = ord ? x.b + 1 : i + 1; x.ts.sort((a, c) => a.n - c.n); }); // with a plant plan the blocks are already numbered in build order
  const box = (pts, pad) => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad]; };
  const corners = t => [RF.toW(F, t.u0, t.vF), RF.toW(F, t.u1, t.vF), RF.toW(F, t.u1, t.vF - Y.D), RF.toW(F, t.u0, t.vF - Y.D)];
  const modRect = (t, m) => { const a = m.j * dj * cb; return { u0: m.u0, u1: m.u1, v0: t.vF - a - Y.mS * cb, v1: t.vF - a }; };
  const m = ctl.mod ? ctl.mod() : {}, vS = (m.Voc || 0) * ns;
  return { R, Y, ST, U, ns, tabs, bs, poc, box, corners, modRect, vS, invOf, big: Y.tables.length > 40 };
}

/* world → canvas, north up, fit in the area above the caption bar */
function fitW(bb) { const w = bb[2] - bb[0], h = bb[3] - bb[1], s = Math.min((W - 40) / w, (H - CAP - 40) / h), ox = (W - w * s) / 2, oy = (H - CAP - h * s) / 2;
  return { s, X: x => ox + (x - bb[0]) * s, Y: y => oy + (bb[3] - y) * s }; }
function poly(ctx, pts, T) { ctx.beginPath(); pts.forEach((p, i) => { const x = T.X(p[0]), y = T.Y(p[1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); }
function caption(ctx, txt, sub) { ctx.fillStyle = 'rgba(15,23,42,.92)'; ctx.fillRect(0, H - CAP, W, CAP); ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px Tahoma, Arial, sans-serif'; ctx.fillText(txt, W - 18, H - CAP + 28); if (sub) { ctx.font = '15px Tahoma, Arial, sans-serif'; ctx.fillStyle = '#cbd5e1'; ctx.fillText(sub, W - 18, H - CAP + 52); } ctx.direction = 'ltr'; ctx.textAlign = 'left'; }
function title(ctx, n, txt) { ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.fillStyle = C.ink; ctx.font = 'bold 18px Tahoma, Arial, sans-serif'; ctx.fillText(n + ' · ' + txt, W - 14, 26); ctx.direction = 'ltr'; ctx.textAlign = 'left'; }
function label(ctx, x, y, txt, col, size) { ctx.font = 'bold ' + (size || 13) + 'px Tahoma, Arial, sans-serif'; ctx.textAlign = 'center'; if ((size || 13) >= 12) { ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.strokeText(txt, x, y); } ctx.fillStyle = col || C.ink; ctx.fillText(txt, x, y); ctx.textAlign = 'left'; }
const steps = (t, L) => { let c = L[0]; for (const s of L) if (t >= s[0]) c = s; return c; };

/* ---------- clip 1: where to start, block order, table order ---------- */
function clipStart(M) {
  const all = M.tabs.flatMap(x => M.corners(x.t)).concat([M.poc]), T = fitW(M.box(all, 6)), nb = M.bs.length, tB = Math.min(12, 2 + nb * 0.6), b1 = M.bs[0], nT = Math.min(b1.ts.length, 60), dur = 4 + tB + 2 + nT * 0.12 + 2;
  return { id: 'start', t: 'من وين نبلش: ترتيب البلوكات والطاولات', dur, draw(ctx, t) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); title(ctx, 1, 'من وين نبلش');
    poly(ctx, M.R.pts, T); ctx.fillStyle = '#fef9c3'; ctx.fill(); ctx.strokeStyle = '#a16207'; ctx.lineWidth = 1.5; ctx.stroke();
    const done = Math.max(0, Math.floor((t - 4) / tB * nb)), inB1 = Math.floor(Math.max(0, t - 4 - tB - 2) / 0.12);
    M.tabs.forEach(x => { const bi = M.bs.findIndex(q => q.b === x.b); poly(ctx, M.corners(x.t), T); ctx.fillStyle = t < 4 ? C.tab : bi < done ? (bi === 0 && t > 4 + tB + 2 ? '#93c5fd' : '#86efac') : C.tab; ctx.fill(); });
    if (t > 4 + tB + 2) b1.ts.slice(0, Math.min(inB1, b1.ts.length)).forEach(x => { poly(ctx, M.corners(x.t), T); ctx.fillStyle = C.tabOn; ctx.fill(); });
    const pp = [T.X(M.poc[0]), T.Y(M.poc[1])], pulse = 8 + 4 * Math.sin(t * 5); ctx.beginPath(); ctx.arc(pp[0], pp[1], pulse, 0, 7); ctx.fillStyle = C.poc; ctx.fill(); label(ctx, pp[0], pp[1] - 14, 'المدخل / نقطة الربط', C.poc, 13);
    M.bs.forEach((x, i) => { if (t < 4 || i >= Math.max(1, done)) return; label(ctx, T.X(x.c[0]), T.Y(x.c[1]) + 5, M.U ? 'بلوك ' + x.n : 'المجموعة ' + x.n, C.ink, 15); });
    if (t > 4 + tB + 2) { const k = Math.min(inB1, b1.ts.length) - 1; if (k >= 0) { const x = b1.ts[k]; label(ctx, T.X(x.c[0]), T.Y(x.c[1]) - 8, x.lab, '#1d4ed8', 14); } }
    const s = steps(t, [[0, 'ابدأ من المدخل ونقطة الربط (النقطة الحمرا)', 'هون بتوصل المواد والرافعات، ومنها بيطلع خط الـ MV للشبكة'],
      [4, 'ترتيب البلوكات: الأقرب للمدخل أول، وبعدين لبرّا', nb > 1 ? nb + ' بلوك. كل بلوك بيخلص (هيكل، ألواح، سترينغات، محطة) قبل اللي بعده' : 'طاولة طاولة بنفس الترتيب'],
      [4 + tB + 2, 'داخل البلوك الأول: الطاولات بالترتيب من ' + b1.ts[0].lab + ' لـ ' + b1.ts[b1.ts.length - 1].lab, 'الرقم مكتوب على كل طاولة بالمخطط، وكل طاولة إلها سترينغاتها لحالها']]);
    caption(ctx, s[1], s[2]); } };
}

/* ---------- clip 2: the structure of one table (side section) ---------- */
function clipFrame(M) {
  const Y = M.Y, ST = M.ST, cb = Math.cos(Y.b), sb = Math.sin(Y.b), L = Y.S * cb, hMax = Y.h1 + Y.S * sb, s = Math.min((W - 260) / (L + 1), (H - CAP - 120) / (hMax + 1.2)), x0 = 150, g0 = H - CAP - 60;
  const X = d => x0 + d * s, Z = z => g0 - z * s, dur = 20;
  return { id: 'frame', t: 'هيكل الطاولة: الأعمدة والإطار والمدادات', dur, draw(ctx, t) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); title(ctx, 2, 'تركيب هيكل الطاولة (مقطع جانبي)');
    ctx.fillStyle = '#d6c7a1'; ctx.fillRect(0, g0, W, H - CAP - g0); ctx.strokeStyle = '#a3906a'; ctx.beginPath(); ctx.moveTo(0, g0); ctx.lineTo(W, g0); ctx.stroke();
    label(ctx, X(-0.4), g0 - 8, 'جنوب ←', C.mute, 12); label(ctx, X(L + 0.6), g0 - 8, '→ شمال', C.mute, 12);
    const nL = ST.legH.length, ls = ST.legH.map((h, i) => { const sd = ST.legsS ? ST.legsS[i] : Y.S * (0.2 + 0.6 * i / Math.max(1, nL - 1)); return { d: sd * cb, h }; });
    // 1 marking (0–4 s)
    ls.forEach((l, i) => { if (t > 0.5 + i * 0.6) { ctx.fillStyle = C.poc; ctx.beginPath(); ctx.moveTo(X(l.d) - 6, g0 + 2); ctx.lineTo(X(l.d) + 6, g0 + 2); ctx.lineTo(X(l.d), g0 - 10); ctx.fill(); } });
    // 2 piles driven (4–9 s)
    ls.forEach((l, i) => { const p = seg(t, 4 + i * 1.2, 5.5 + i * 1.2); if (p <= 0) return; const top = Z(l.h) - (1 - p) * 120, depth = Math.min(1.2 * s, H - CAP - g0 - 6); ctx.fillStyle = C.steel; ctx.fillRect(X(l.d) - 4, top, 8, g0 + depth * p - top);
      if (p >= 1) label(ctx, X(l.d) + 30, Z(l.h / 2), fmt(l.h, 2) + ' m', C.ink, 12); });
    // 3 rafter (9–12 s)
    { const p = seg(t, 9, 11.5); if (p > 0) { ctx.strokeStyle = '#475569'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(X(0), Z(Y.h1)); ctx.lineTo(X(L * p), Z(Y.h1 + Y.S * sb * p)); ctx.stroke(); ctx.lineWidth = 1; } }
    // 4 rails (12–14 s)
    const rails = []; for (let r = 0; r < Y.nr; r++) [0.25, 0.75].forEach(f => rails.push((r * (Y.mS + (Y.nr > 1 ? (Y.S - Y.nr * Y.mS) / Math.max(1, Y.nr - 1) : 0)) + f * Y.mS)));
    rails.forEach((sd, i) => { if (t < 12 + i * 0.4) return; ctx.fillStyle = '#0f766e'; ctx.fillRect(X(sd * cb) - 5, Z(Y.h1 + sd * sb) - 9, 10, 7); });
    // 5 modules (14–18 s)
    for (let r = 0; r < Y.nr; r++) { const p = seg(t, 14 + r * 1.5, 15.3 + r * 1.5); if (p <= 0) continue; const a = r * (Y.mS + (Y.nr > 1 ? (Y.S - Y.nr * Y.mS) / Math.max(1, Y.nr - 1) : 0)), b = a + Y.mS, lift = (1 - p) * 80;
      ctx.strokeStyle = C.mod; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(X(a * cb), Z(Y.h1 + a * sb) - 12 - lift); ctx.lineTo(X(b * cb), Z(Y.h1 + b * sb) - 12 - lift); ctx.stroke(); ctx.lineWidth = 1; }
    if (t > 18) { label(ctx, X(L / 2), Z(hMax) - 40, 'ميل ' + fmt(Y.tilt, 0) + '° · عمق الطاولة ' + fmt(L, 2) + ' m · ' + Y.nr + ' صف ألواح', C.ink, 14); }
    const s0 = steps(t, [[0, 'علّم أماكن الأعمدة بالمساحة (GPS أو شريط) حسب المخطط', 'المسافة بين الإطارات ' + fmt(ST.tables[0].sp, 2) + ' m على طول الطاولة'],
      [4, 'ثبّت الأعمدة (دق أو قواعد خرسانة) وزبّط ارتفاعها', 'الأمامي ' + fmt(ST.legH[0], 2) + ' m والخلفي ' + fmt(ST.legH[nL - 1], 2) + ' m، وافحص الاستقامة بالخيط'],
      [9, 'ركّب الإطار المائل (الجسر) على الأعمدة', 'افحص الميل ' + fmt(Y.tilt, 0) + '° بميزان الزاوية قبل الشد النهائي'],
      [12, 'ركّب المدادات (rails) على ¼ و ¾ من طول اللوح', rails.length + ' مدادات لكل طاولة، وصلها ببعض بقطع الوصل'],
      [14, 'ركّب الألواح من الصف الأمامي لفوق', 'ملاقط طرفية على الأطراف ووسطية بين الألواح، بالعزم حسب دليل اللوح']]);
    caption(ctx, s0[1], s0[2]); } };
}

/* top view of one table (or the block's first table), fit to the canvas */
function tableView(M, x) { const t = x.t, pad = 1.5, w = t.u1 - t.u0 + 2 * pad, h = M.Y.D + 2 * pad + 4, s = Math.min((W - 60) / w, (H - CAP - 90) / h), ox = (W - (t.u1 - t.u0) * s) / 2, oy = 60;
  return { s, X: u => ox + (u - t.u0) * s, V: v => oy + (v - (t.vF - M.Y.D)) * s }; }

/* ---------- clip 3: modules on the table in their numbered order ---------- */
function clipModules(M) {
  const x = M.bs[0].ts[0], t = x.t, V = tableView(M, x), mods = t.mods.slice().sort((a, c) => a.idx - c.idx), per = Math.min(0.5, 12 / mods.length), dur = 3 + mods.length * per + 4, ST = M.ST.tables.find(q => q.id === t.id);
  return { id: 'mods', t: 'تركيب الألواح على الطاولة ' + x.lab, dur, draw(ctx, tt) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); title(ctx, 3, 'الألواح على الطاولة ' + x.lab + ' (منظر من فوق)');
    if (ST) for (let i = 0; i < ST.nf; i++) { const u = t.u0 + M.ST.ov + i * ST.sp; ctx.strokeStyle = C.steel; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(V.X(u), V.V(t.vF - M.Y.D) - 6); ctx.lineTo(V.X(u), V.V(t.vF) + 6); ctx.stroke(); ctx.lineWidth = 1; }
    const n = Math.floor(Math.max(0, tt - 3) / per);
    mods.forEach((m, i) => { const r = M.modRect(t, m), x0 = V.X(r.u0), y0 = V.V(r.v0), w = (r.u1 - r.u0) * V.s, h = (r.v1 - r.v0) * V.s; ctx.strokeStyle = '#94a3b8'; ctx.strokeRect(x0, y0, w, h);
      if (i < n) { ctx.fillStyle = i === n - 1 ? '#3b82f6' : C.mod; ctx.fillRect(x0 + 1, y0 + 1, w - 2, h - 2); if (w > 16) label(ctx, x0 + w / 2, y0 + h / 2 + 4, String(i + 1), '#fff', Math.min(12, w / 2.4)); } });
    label(ctx, V.X((t.u0 + t.u1) / 2), V.V(t.vF) + 28, 'الحافة الأمامية (الجنوب)', C.mute, 12);
    const s0 = steps(tt, [[0, 'الطاولة ' + x.lab + ': ' + t.mods.length + ' لوح على ' + M.Y.nr + ' صف، طولها ' + fmt(t.len, 1) + ' m', 'الخطوط الرمادية العمودية هي الإطارات'],
      [3, 'ركّب الألواح بنفس ترتيب الأرقام', 'الترقيم صف صف: الصف الأمامي من طرف للطرف الثاني، واللي فوقه راجع، فكل سترينغ بيمشي على صف واحد'],
      [3 + mods.length * per, 'خلصت الطاولة: افحص الاستقامة والملاقط قبل التوصيل', 'العزم حسب دليل اللوح، وما في لوح مكسور أو مخدوش']]);
    caption(ctx, s0[1], s0[2]); } };
}

/* ---------- clip 4: wiring the strings of that table ---------- */
function clipStrings(M) {
  const x = M.bs[0].ts[0], t = x.t, V = tableView(M, x), ks = []; for (let k = x.k0; k <= x.k1; k++) ks.push(k); const per = 3.2, dur = 2 + ks.length * per + 4;
  const byK = {}; t.mods.forEach(m => { const k = Math.floor(m.idx / M.ns); (byK[k] = byK[k] || []).push(m); }); Object.values(byK).forEach(a => a.sort((p, q) => p.idx - q.idx));
  const ctr = m => { const r = M.modRect(t, m); return [V.X((r.u0 + r.u1) / 2), V.V((r.v0 + r.v1) / 2)]; };
  return { id: 'str', t: 'توصيل سترينغات الطاولة ' + x.lab, dur, draw(ctx, tt) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); title(ctx, 4, 'توصيل السترينغات على الطاولة ' + x.lab);
    t.mods.forEach(m => { const r = M.modRect(t, m); ctx.fillStyle = '#dbeafe'; ctx.fillRect(V.X(r.u0) + 1, V.V(r.v0) + 1, (r.u1 - r.u0) * V.s - 2, (r.v1 - r.v0) * V.s - 2); });
    ks.forEach((k, i) => { const p = seg(tt, 2 + i * per, 2 + i * per + per * 0.75); if (p <= 0) return; const ms = byK[k] || [], col = RF.strCol(k), n = Math.max(1, Math.ceil(ms.length * p));
      ms.slice(0, n).forEach(m => { const r = M.modRect(t, m); ctx.fillStyle = col; ctx.globalAlpha = 0.55; ctx.fillRect(V.X(r.u0) + 1, V.V(r.v0) + 1, (r.u1 - r.u0) * V.s - 2, (r.v1 - r.v0) * V.s - 2); ctx.globalAlpha = 1; });
      ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ms.slice(0, n).forEach((m, j) => { const c = ctr(m); if (j) ctx.lineTo(c[0], c[1]); else ctx.moveTo(c[0], c[1]); }); ctx.stroke(); ctx.lineWidth = 1;
      const a = ctr(ms[0]); label(ctx, a[0], a[1] - 10, '+', '#dc2626', 18); if (p >= 1) { const b = ctr(ms[ms.length - 1]); label(ctx, b[0], b[1] - 10, '−', '#111', 20); label(ctx, (a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 16, 'S' + (k + 1) + ' → INV' + (M.invOf(k) + 1), col, 14); } });
    const TBx = M.U && M.U.net && M.U.net.tabs ? M.U.net.tabs.find(q => q.id === t.id) : null, inv = M.invOf(x.k0) + 1, s0 = steps(tt, [[0, 'الطاولة ' + x.lab + ' فيها ' + ks.length + ' سترينغ: S' + (x.k0 + 1) + (ks.length > 1 ? ' لـ S' + (x.k1 + 1) : ''), 'كل سترينغ ' + M.ns + ' لوح، على صف واحد، وما بيطلع من الطاولة'],
      [2, 'وصّل الألواح ببعض (MC4): + اللوح بـ − اللي بعده، بالترتيب', 'الطرف + (أحمر) والطرف − بيطلعوا من نفس الطاولة لكابل الـ string'],
      [2 + ks.length * per, 'افحص كل سترينغ قبل ما توصله: Voc ≈ ' + fmt(M.vS, 0) + ' V والقطبية صح', (TBx ? 'بعدها: ' + TBx.ss.map(z => 'S' + z[0] + ' → ' + z[1] + (M.U.U.topo === 'central' ? ' مدخل ' : ' MPPT') + z[2]).join('، ') : 'بعدها وصّل للانفيرتر INV' + inv) + ' (الأرقام على المخطط وجدول السترينغات)']]);
    caption(ctx, s0[1], s0[2]); } };
}

/* ---------- clip 5: the tables of the first block, in order ---------- */
function clipBlock(M) {
  const b1 = M.bs[0], ts = b1.ts.slice(0, 80), pts = ts.flatMap(x => M.corners(x.t)), T = fitW(M.box(pts, 4)), per = Math.min(0.6, 14 / ts.length), dur = 3 + ts.length * per + 4;
  const invs = M.U && M.U.invs ? M.U.invs.filter(x => x.b === b1.b) : [], blk = M.U && M.U.blocks ? M.U.blocks.find(x => x.b === b1.b) : null;
  return { id: 'blk', t: (M.U ? 'البلوك ' + b1.n : 'الطاولات') + ': الطاولات بالترتيب', dur, draw(ctx, tt) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); title(ctx, 5, (M.U ? 'البلوك ' + b1.n : 'الطاولات') + ' بالترتيب');
    const n = Math.floor(Math.max(0, tt - 3) / per);
    ts.forEach((x, i) => { poly(ctx, M.corners(x.t), T); ctx.fillStyle = i < n ? (i === n - 1 ? C.tabOn : '#86efac') : C.tab; ctx.fill(); ctx.strokeStyle = '#94a3b8'; ctx.stroke();
      const w = (x.t.u1 - x.t.u0) * T.s; if (w > 46 || i === n - 1) label(ctx, T.X(x.c[0]), T.Y(x.c[1]) + 4, x.lab + (w > 90 ? ' · S' + (x.k0 + 1) + '–' + (x.k1 + 1) : ''), i === n - 1 ? '#1d4ed8' : C.ink, Math.max(9, Math.min(13, w / 7))); });
    invs.forEach(v => { const p = [T.X(v.p[0]), T.Y(v.p[1])]; ctx.fillStyle = '#f59e0b'; ctx.fillRect(p[0] - 5, p[1] - 5, 10, 10); });
    if (blk) { const p = [T.X(blk.p[0]), T.Y(blk.p[1])]; ctx.fillStyle = '#7c3aed'; ctx.fillRect(p[0] - 10, p[1] - 10, 20, 20); label(ctx, p[0], p[1] - 14, 'محطة البلوك (محول)', '#7c3aed', 13); }
    const s0 = steps(tt, [[0, (M.U ? 'البلوك ' + b1.n : 'الموقع') + ': ' + b1.ts.length + ' طاولة' + (invs.length ? '، ' + invs.length + ' انفيرتر (مربعات برتقالية)' : ''), 'الأخضر خلص، الأزرق الطاولة الحالية'],
      [3, 'اشتغل طاولة طاولة بالترتيب: من ' + ts[0].lab + ' لـ ' + ts[ts.length - 1].lab, 'كل طاولة: هيكل ← ألواح ← سترينغات ← فحص، وبعدين اللي بعدها'],
      [3 + ts.length * per, 'خلص البلوك: وصّل الانفيرترات بلوحة الـ LV والمحول', 'بعدها البلوك اللي بعده بنفس الطريقة']]);
    caption(ctx, s0[1], s0[2]); } };
}

export default function InstallClips({ ctl, onRec }) {
  const M = useMemo(() => { try { return model(ctl); } catch (e) { return null; } }, [ctl, ctl.RC && ctl.RC.k, ctl.f.ns]); // eslint-disable-line
  const clips = useMemo(() => M ? [clipStart(M), clipFrame(M), clipModules(M), clipStrings(M), clipBlock(M)] : [], [M]);
  const [cur, setCur] = useState(0), [play, setPlay] = useState(false), [rec, setRec] = useState(false), cv = useRef(null), st = useRef({ t: 0, last: 0 }), raf = useRef(0), trk = useRef(null);
  const clip = clips[cur];
  useEffect(() => { st.current.t = 0; setPlay(true); }, [cur, clips]);
  useEffect(() => { if (!clip || !cv.current) return; const ctx = cv.current.getContext('2d');
    const tick = now => { const s = st.current; if (trk.current) { raf.current = requestAnimationFrame(tick); return; } /* recording draws on its own timer */ if (play) { s.t += Math.min(1, (now - (s.last || now)) / 1000); if (s.t > clip.dur) { s.t = clip.dur; setPlay(false); } } s.last = now; clip.draw(ctx, s.t);
      ctx.fillStyle = '#2563eb'; ctx.fillRect(0, H - 4, W * s.t / clip.dur, 4); raf.current = requestAnimationFrame(tick); };
    raf.current = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf.current); }, [clip, play]);
  const download = async () => { if (!cv.current || !window.MediaRecorder || rec) return; setRec(true); onRec && onRec(true); await new Promise(r => setTimeout(r, 300)); /* the 3D view pauses while recording */
    try { const stream = cv.current.captureStream(0); trk.current = stream.getVideoTracks()[0]; const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(x => MediaRecorder.isTypeSupported(x)), mr = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 3e6 }), parts = [];
      mr.ondataavailable = e => e.data.size && parts.push(e.data); const done = new Promise(r => { mr.onstop = r; });
      /* a timer (not animation frames) drives the recording, so a busy page (the 3D view) can't slow the video down */
      const ctx = cv.current.getContext('2d'), t0 = performance.now(); mr.start(250);
      await new Promise(r => { const iv = setInterval(() => { const t = Math.min(clip.dur, (performance.now() - t0) / 1000); clip.draw(ctx, t); ctx.fillStyle = '#2563eb'; ctx.fillRect(0, H - 4, W * t / clip.dur, 4); trk.current.requestFrame && trk.current.requestFrame();
        if (t >= clip.dur) { clearInterval(iv); setTimeout(r, 400); } }, 1000 / 30); });
      mr.stop(); await done; st.current.t = clip.dur; setPlay(false);
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(parts, { type: 'video/webm' })); a.download = (ctl.f.pname || 'sanam') + '-' + (cur + 1) + '-' + clip.id + '.webm'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
    catch (e) { ctl.toast && ctl.toast('ما قدرت أسجل الفيديو بهالمتصفح'); } finally { trk.current = null; setRec(false); onRec && onRec(false); } };
  if (!M) return null;
  return <div className="noprint card"><h2>🎬 فيديوهات التركيب <small>قصيرة، من التصميم نفسه: من وين نبلش وأي طاولة أول</small></h2>
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>{clips.map((c, i) => <button key={c.id} className={'sm' + (i === cur ? ' on' : '')} onClick={() => setCur(i)}>{i + 1}. {c.t} <span className="mute">({Math.round(c.dur)} ث)</span></button>)}</div>
    <canvas ref={cv} width={W} height={H} style={{ width: '100%', maxWidth: W, borderRadius: 10, border: '1px solid #e2e8f0', background: C.bg }} />
    <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
      <button className="b pri" onClick={() => { if (st.current.t >= clip.dur) st.current.t = 0; st.current.last = 0; setPlay(!play); }}>{play ? '⏸ إيقاف' : '▶ تشغيل'}</button>
      <button className="sm" onClick={() => { st.current.t = 0; st.current.last = 0; setPlay(true); }}>⟲ من الأول</button>
      <button className={'sm' + (rec ? ' busy' : '')} disabled={rec} onClick={download}>{rec ? '⏺ عم يسجل…' : '⬇ تنزيل الفيديو (WebM)'}</button>
      {cur < clips.length - 1 && <button className="sm" onClick={() => setCur(cur + 1)}>الفيديو اللي بعده ←</button>}
    </div></div>;
}
