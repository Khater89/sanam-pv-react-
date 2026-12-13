/* 🏭 Detailed single-line diagram of a utility plant, drawn from the plant calculation itself (utility.plan(): cables, spec, LV board, dcProt,
   and the protection settings of protco.js). One typical block in full (PV string → [combiner] → inverter → LV board → transformer → RMU),
   then the 33 kV collection: every MV feeder with its cable, relay and stations, the main switchgear (incomer relay, metering, grid protections)
   and the connection to NEPCO. The drawing is a list of primitives rendered both as SVG (on the pages) and as DXF R12 (opens in AutoCAD / any CAD).
   Labels are in English, as on a construction SLD; every abbreviation is explained in the glossary (lib/engine/gloss.js). */

const f0 = x => Math.round(x).toLocaleString('en-US'), f1 = x => (Math.round(x * 10) / 10).toLocaleString('en-US'), f2 = x => (Math.round(x * 100) / 100).toLocaleString('en-US');
const COL = { dc: '#ea580c', lv: '#1d4ed8', mv: '#7c3aed', eq: '#0f172a', pr: '#b91c1c', mu: '#475569', ok: '#15803d' };
const ACI = { dc: 30, lv: 5, mv: 6, eq: 7, pr: 1, mu: 8, ok: 3 }; /* AutoCAD colour index per layer */
const short = t => String(t || '').split(/[,،]/)[0].replace(/\s+\(.*?\)/g, '').replace(/\s*×\s*\d+\s*[\u0600-\u06FF][^,]*$/, '').replace(/[\u0600-\u06FF]+/g, '').replace(/\s+/g, ' ').trim(); /* the cable type, without the Arabic notes */

export function plantSLD(T, o) { o = o || {}; if (!T || !T.cables || !T.spec) return null;
  const P = [], L = (x1, y1, x2, y2, k, w, d) => P.push({ t: 'l', p: [x1, y1, x2, y2], k: k || 'eq', w: w || 1.6, d: d || 0 }), R = (x, y, w, h, k, fill) => P.push({ t: 'r', x, y, w, h, k: k || 'eq', fill: fill || null }),
    C = (x, y, r, k) => P.push({ t: 'c', x, y, r, k: k || 'eq' }), X = (x, y, s, k, a, sz, b) => P.push({ t: 'x', x, y, s: String(s), k: k || 'eq', a: a || 'start', z: sz || 11, b: !!b });
  const brk = (x, y, k) => { R(x - 7, y - 7, 14, 14, k || 'pr', '#fff'); L(x - 7, y - 7, x + 7, y + 7, k || 'pr', 1.2); L(x - 7, y + 7, x + 7, y - 7, k || 'pr', 1.2); }; /* circuit breaker */
  const fuse = (x, y, k) => { R(x - 9, y - 4, 18, 8, k || 'pr', '#fff'); L(x - 9, y, x + 9, y, k || 'pr', 1); };
  const trafo = (x, y, r, k1, k2) => { C(x - r * 0.45, y, r, k1 || 'lv'); C(x + r * 0.45, y, r, k2 || 'mv'); };
  const lines = (x, y, arr, k, a, sz, dy) => arr.filter(Boolean).forEach((s, i) => X(x, y + i * (dy || 13), s, k, a, sz));
  const q = id => T.cables.find(c => c.id === id), s = q('string'), dm = q('dc_main'), lv = q('lv_ac'), mvs = T.cables.filter(c => /^mv_feeder/.test(c.id));
  const D = {}; ((T.prot && T.prot.devs) || []).forEach(d => { D[d.id] = d; }); const S = T.spec, tr = S.tr || {}, iv = S.inv || {}, sw = S.sw || {}, lvb = T.lvb || {}, fz = (T.dcProt && T.dcProt.fuse) || {}, cen = T.U && T.U.topo === 'central';
  const m = o.m || {}, ns = o.ns || 0, nB = T.nB || (T.blocks || []).length || 1, perB = T.perB || Math.round((T.nInv || 1) / nB), W = 1720;
  const mvN = (T.net && T.net.cables || []).filter(c => c.k === 'mv'), maxSt = Math.max(1, ...mvN.map(c => (c.bs || []).length)), H = Math.max(900, 500 + 140 + maxSt * 82 + 70); /* taller when a feeder carries many stations */
  const rel = d => d ? (d.CT ? 'CT ' + d.CT + ' · ' : '') + 'I> ' + f0(d.Is) + ' A ' + (d.curve || '') + ' TMS ' + d.tms + (d.I50 ? ' · I>> ' + f0(d.I50) + ' A / ' + d.t50 + ' s' : '') : '';

  X(W / 2, 26, 'SINGLE LINE DIAGRAM - ' + (o.name || 'PV PLANT') + ' - ' + f2((T.MW || 0)) + ' MWac / ' + f2((o.kWp || 0) / 1000) + ' MWp', 'eq', 'middle', 16, true);
  X(W / 2, 46, nB + ' blocks x ' + f0(tr.kVA || 0) + ' kVA · ' + (T.nInv || 0) + ' inverters (' + (cen ? 'central' : 'string') + ') · ' + (T.nStr || 0) + ' strings x ' + ns + ' modules · ' + (T.U ? T.U.mvKV : 33) + ' kV collection', 'mu', 'middle', 12);
  /* ---------- 1 · one typical block in full ---------- */
  R(16, 64, W - 32, 330, 'mu'); X(28, 82, '1) TYPICAL BLOCK (BLOCK 1 OF ' + nB + ') - all blocks identical, counts per block shown', 'mu', 'start', 12, true);
  const y = 210; let x = 40;
  R(x, y - 40, 120, 80, 'dc', '#fff7ed'); L(x, y + 40, x + 120, y - 40, 'dc', 1); X(x + 60, y - 48, 'PV STRING', 'dc', 'middle', 11, true);
  lines(x + 4, y + 56, [ns + ' x ' + (m.Pmax || '') + ' Wp in series', 'Voc ' + f0(ns * (m.Voc || 0)) + ' V · Isc ' + f2(m.Isc || 0) + ' A (STC)', (o.modName || ''), 'strings/block ~' + f0((T.nStr || 0) / nB)], 'mu', 'start', 10, 12);
  x += 120; let x2 = x + (cen ? 150 : 170);
  if (s) { L(x, y, x2, y, 'dc', 2.4); X((x + x2) / 2, y - 26, (s.n || '') + ' x 2 cores', 'dc', 'middle', 10); X((x + x2) / 2, y - 12, short(s.type).replace(/ \(.*/, '') + ' · DC +/-', 'dc', 'middle', 10, true); lines((x + x2) / 2, y + 16, ['Lmax ' + f1(s.Lmax) + ' m · Ib ' + f2(s.Ib) + ' A', 'Iz ' + f1(s.Iz) + ' A (k ' + f2(s.der.k) + ') · dV ' + f2(s.dv) + ' %'], 'dc', 'middle', 9.5, 12); }
  if (fz.need && !cen) fuse(x2 - 18, y, 'pr');
  x = x2;
  if (cen) { const cb = (T.cbs || [])[0] || {}, nCB = Math.round((T.cbs || []).length / nB) || 1;
    R(x, y - 55, 150, 110, 'dc', '#fff'); X(x + 75, y - 62, 'COMBINER BOX x ' + nCB + '/block', 'dc', 'middle', 11, true);
    fuse(x + 22, y - 25); X(x + 36, y - 22, 'gPV ' + (fz.In || '-') + ' A +/- x ' + (cb.n || (T.U && T.U.cbIn) || ''), 'pr', 'start', 9.5);
    brk(x + 22, y + 5); X(x + 36, y + 9, 'LBS 1500 V DC-PV2', 'pr', 'start', 9.5); X(x + 36, y + 30, 'SPD T2 · IP65', 'pr', 'start', 9.5);
    x += 150; x2 = x + 170; if (dm) { L(x, y, x2, y, 'dc', 3.4); X((x + x2) / 2, y - 12, short(dm.type) + ' · DC +/-', 'dc', 'middle', 10, true); lines((x + x2) / 2, y + 16, [(dm.np > 1 ? dm.np + ' in parallel · ' : '') + 'Lmax ' + f1(dm.Lmax) + ' m', 'Ib ' + f1(dm.Ib) + ' A · Iz ' + f1(dm.Iz) + ' A · dV ' + f2(dm.dv) + ' %'], 'dc', 'middle', 9.5, 12); } x = x2; }
  R(x, y - 55, 150, 110, 'eq', '#eef2ff'); X(x + 75, y - 62, 'INVERTER x ' + perB + '/block', 'eq', 'middle', 11, true);
  lines(x + 8, y - 34, [(o.invName || ''), f1(iv.Pac || 0) + ' kW · ' + (iv.V || '') + ' V 3ph 50 Hz', 'Iac ' + f1(iv.Iac || 0) + ' A · PF ' + (T.U ? T.U.pf : 0.95), cen ? 'DC breakers + SPD T2' : 'DC switch + SPD T2', 'RCMU / IMD (IEC 62109)', fz.need ? 'string fuses gPV ' + fz.In + ' A' : 'no string fuse (Np ' + (fz.Np || '') + ')'], 'eq', 'start', 9.5, 13);
  L(x + 18, y + 45, x + 132, y - 45, 'eq', 0.8); x += 150; x2 = x + 260;
  L(x, y, x2, y, 'lv', 2.4); brk(x + 22, y, 'pr'); const mc = D.MCCB; X(x + 36, y - 24, mc ? 'MCCB 3P ' + mc.In + ' A · Ir ' + f0(mc.Ir) + ' A · Ii ' + f0(mc.Ii) + ' A' : '', 'pr', 'start', 9.5);
  if (lv) { X((x + x2) / 2 + 12, y - 10, short(lv.type) + (lv.np > 1 ? ' x ' + lv.np : '') + ' · 3~ L1 L2 L3 PE', 'lv', 'middle', 10, true); lines((x + x2) / 2 + 12, y + 16, ['Lmax ' + f1(lv.Lmax) + ' m · Ib ' + f1(lv.Ib) + ' A', 'Iz ' + f1(lv.Iz) + ' A · dV ' + f2(lv.dv) + ' %'], 'lv', 'middle', 9.5, 12); }
  else X((x + x2) / 2, y + 18, 'busbar in skid (' + (iv.V || '') + ' V)', 'lv', 'middle', 9.5);
  x = x2; L(x, y - 80, x, y + 80, 'lv', 5); X(x, y - 88, 'LV BOARD ' + (lvb.vLV || iv.V || '') + ' V', 'lv', 'middle', 11, true);
  lines(x - 6, y + 98, ['busbar ' + f0(lvb.bus || 0) + ' A · Icw ' + (lvb.Icw || '') + ' kA', 'Ik ' + f1(lvb.Ik || 0) + ' kA (tr ' + f1(lvb.IkTr || 0) + ' + inv ' + f1(lvb.IkInv || 0) + ')', 'SPD T1+2 · ' + (lvb.earth || '').split(' ')[0], 'meter 0.5S · aux supply'], 'lv', 'start', 9.5, 12);
  x2 = x + 190; L(x, y, x2, y, 'lv', 3); const ac = D.ACB; brk(x + 40, y, 'pr'); lines(x + 22, y - 44, [ac ? 'ACB ' + (/^TN-S/.test(lvb.earth || '') ? '4P ' : '3P ') + f0(ac.In) + ' A' + (lvb.acb === null || ac.In > 6300 ? ' (!)' : '') : '', ac ? 'Ir ' + f0(ac.Ir) + ' · Isd ' + f0(ac.Isd) + ' A / ' + ac.tsd + ' s' : ''], 'pr', 'start', 9.5, 12);
  x = x2 + 24; trafo(x, y, 24); X(x, y - 34, 'TRANSFORMER', 'eq', 'middle', 11, true);
  lines(x - 30, y + 42, [f0(tr.kVA || 0) + ' kVA · ' + (tr.ratio || ''), (tr.vg || '') + ' · Uk ' + (tr.zk || '') + ' % · ' + (tr.cool || ''), 'load ' + f1(tr.load || 0) + ' % after derating', 'Buchholz/DGPT2 · oil & winding temp', 'tap ' + ((tr.tap || '').match(/±[\d×.%]+/) || [''])[0]], 'eq', 'start', 9.5, 12);
  x += 24; x2 = x + 120; L(x, y, x2, y, 'mv', 2.4); x = x2; R(x, y - 50, 150, 100, 'mv', '#f5f3ff'); X(x + 75, y - 57, 'RMU 36 kV (CCV)', 'mv', 'middle', 11, true);
  brk(x + 26, y, 'pr'); lines(x + 40, y - 30, ['630 A · 25 kA 3 s', 'VCB 3P to transformer', '50/51 relay', rel(D.TR).split(' · ')[0]], 'mv', 'start', 9.5, 12);
  lines(x + 4, y + 66, [rel(D.TR)], 'pr', 'start', 9.5); x += 150; L(x, y - 20, x + 70, y - 20, 'mv', 2.4); L(x, y + 20, x + 70, y + 20, 'mv', 2.4); X(x + 74, y - 16, 'cable in / out', 'mv', 'start', 9.5); X(x + 74, y + 24, 'to MV feeder (sec. 2)', 'mv', 'start', 9.5);

  /* ---------- 2 · MV collection, main switchgear and grid ---------- */
  R(16, 408, W - 32, H - 424, 'mu'); X(28, 426, '2) ' + (T.U ? T.U.mvKV : 33) + ' kV COLLECTION, MAIN SWITCHGEAR AND GRID CONNECTION', 'mu', 'start', 12, true);
  const yb = 500, bx0 = 470, bx1 = W - 60; L(bx0, yb, bx1, yb, 'mv', 6); X(bx0 + 6, yb - 12, 'MAIN SWITCHGEAR ' + (sw.V || 36) + ' kV · busbar ' + (sw.bus || '') + ' A · ' + (sw.Ik || '') + ' kA · ' + (/GIS/.test(sw.type || '') ? 'GIS (SF6), vacuum CBs' : 'AIS, vacuum CBs'), 'mv', 'start', 11, true);
  const nF = Math.max(1, mvs.length), dx = (bx1 - bx0 - 80) / nF;
  mvs.forEach((c, i) => { const fx = bx0 + 80 + dx * i + dx / 2 - 40, fd = (T.feeders || [])[i] || {}, nc = mvN.find(z => z.id === 'MV' + (i + 1)), bs = nc && nc.bs ? nc.bs : [];
    L(fx, yb, fx, yb + 70, 'mv', 2.4); brk(fx, yb + 28, 'pr'); X(fx + 12, yb + 24, 'F' + (i + 1) + ' VCB 3P · 51/51N', 'pr', 'start', 9.5); X(fx + 12, yb + 37, rel(D.FDR).replace(/ · I>>.*/, ''), 'pr', 'start', 8.5);
    lines(fx + 8, yb + 86, [short(c.type).replace('Al XLPE 18/30(36) kV ', 'Al XLPE 18/30 kV ') + ' · 3~', f0(c.Lmax) + ' m · ' + f0(c.Ib) + ' A · dV ' + f2(c.dv) + ' %', f1((fd.S || 0) / 1000) + ' MVA'], 'mv', 'start', 9.5, 12);
    let sy = yb + 140; L(fx, yb + 70, fx, sy + Math.max(1, bs.length) * 82 - 60, 'mv', 2);
    (bs.length ? bs : [null]).forEach((b, j) => { const yy = sy + j * 82; L(fx, yy, fx + 26, yy, 'mv', 1.6); trafo(fx + 44, yy, 13); L(fx + 62, yy, fx + 76, yy, 'lv', 1.6); R(fx + 76, yy - 14, 76, 28, 'eq', '#fff');
      X(fx + 114, yy - 2, b == null ? 'STATION' : 'ST' + (b + 1), 'eq', 'middle', 10, true); X(fx + 114, yy + 10, f0(tr.kVA || 0) + ' kVA · ' + perB + ' inv', 'mu', 'middle', 8.5); }); });
  /* incomer side: grid protections, metering, (step-up), NEPCO */
  L(120, yb, bx0, yb, 'mv', 3.4); brk(bx0 - 60, yb, 'pr'); lines(bx0 - 150, yb + 22, ['INCOMER VCB', rel(D.INC).replace(/ · I>>.*/, ''), (sw.prot || '').replace(/·/g, ' ')], 'pr', 'start', 9, 12);
  C(bx0 - 130, yb, 9, 'ok'); X(bx0 - 130, yb - 16, 'M', 'ok', 'middle', 10, true); lines(bx0 - 210, yb - 52, ['REVENUE METER 0.2S', 'CT/VT 0.2S at POC'], 'ok', 'start', 9.5, 12);
  const g = S.grid || {}; if (g.V && g.V > 40) { trafo(260, yb, 20, 'mv', 'eq'); lines(200, yb + 34, ['STEP-UP ' + (T.U ? T.U.mvKV : 33) + '/' + g.V + ' kV', (((g.txt || '').match(/(\d+)\s*MVA/) || [])[1] ? (/بمحولين/.test(g.txt) ? '2 x ' : '') + g.txt.match(/(\d+)\s*MVA/)[1] + ' MVA' : ''), 'OHL ' + g.V + ' kV ' + ((g.txt || '').match(/(\d+(?:\.\d+)?)\s*km/) || ['', '?'])[1] + ' km'], 'eq', 'start', 9.5, 12); }
  L(40, yb, 120, yb, 'mv', 3.4); R(28, yb - 34, 70, 68, 'ok', '#f0fdf4'); X(63, yb - 6, 'NEPCO', 'ok', 'middle', 12, true); X(63, yb + 10, 'POC ' + (g.V || (T.U ? T.U.mvKV : 33)) + ' kV', 'ok', 'middle', 9.5);
  /* legend */
  const ly = H - 34; [['dc', 'DC (strings / DC mains)'], ['lv', 'LV AC'], ['mv', 'MV ' + (T.U ? T.U.mvKV : 33) + ' kV'], ['pr', 'protection (ratings from protco)'], ['ok', 'metering / grid']].forEach(([k, t], i) => { L(40 + i * 260, ly, 80 + i * 260, ly, k, 3); X(88 + i * 260, ly + 4, t, k, 'start', 10); });
  X(W - 30, ly + 4, 'Source: plant calculation (utility.js, protco.js) - IEC 62548, IEC 60364, IEC 60076, IEC 62271', 'mu', 'end', 9.5);
  return { P, W, H, svg: toSVG(P, W, H), dxf: () => toDXF(P, H) };
}

function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function toSVG(P, W, H) { let h = '<svg viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" dir="ltr" class="psld" style="background:#fff;font-family:system-ui,Segoe UI,Arial,sans-serif">';
  P.forEach(e => { const c = COL[e.k] || '#000';
    if (e.t === 'l') h += '<line x1="' + e.p[0] + '" y1="' + e.p[1] + '" x2="' + e.p[2] + '" y2="' + e.p[3] + '" stroke="' + c + '" stroke-width="' + e.w + '"' + (e.d ? ' stroke-dasharray="' + e.d + '"' : '') + '/>';
    else if (e.t === 'r') h += '<rect x="' + e.x + '" y="' + e.y + '" width="' + e.w + '" height="' + e.h + '" rx="3" fill="' + (e.fill || 'none') + '" stroke="' + c + '" stroke-width="1.4"/>';
    else if (e.t === 'c') h += '<circle cx="' + e.x + '" cy="' + e.y + '" r="' + e.r + '" fill="none" stroke="' + c + '" stroke-width="1.8"/>';
    else if (e.t === 'x' && e.s) h += '<text x="' + e.x + '" y="' + e.y + '" fill="' + c + '" font-size="' + e.z + '" text-anchor="' + e.a + '"' + (e.b ? ' font-weight="700"' : '') + '>' + esc(e.s) + '</text>'; });
  return h + '</svg>'; }
/* DXF R12: LINE / CIRCLE / TEXT on layers DC, LV, MV, EQ, PROT, MUTED, GRID; y flipped (CAD y goes up), 1 unit = 1 px of the SVG */
function toDXF(P, H) { const out = ['0', 'SECTION', '2', 'ENTITIES'], LY = { dc: 'DC', lv: 'LV', mv: 'MV', eq: 'EQUIPMENT', pr: 'PROTECTION', mu: 'NOTES', ok: 'GRID' }, Y = v => +(H - v).toFixed(2), N = v => +(+v).toFixed(2);
  const ent = (type, k, kv) => { out.push('0', type, '8', LY[k] || '0', '62', String(ACI[k] || 7)); kv.forEach(([c, v]) => out.push(String(c), String(v))); };
  const line = (k, x1, y1, x2, y2) => ent('LINE', k, [[10, N(x1)], [20, Y(y1)], [30, 0], [11, N(x2)], [21, Y(y2)], [31, 0]]);
  const txt = s => String(s).replace(/[^\x20-\x7e]/g, ch => '\\U+' + ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0'));
  P.forEach(e => { if (e.t === 'l') line(e.k, e.p[0], e.p[1], e.p[2], e.p[3]);
    else if (e.t === 'r') { line(e.k, e.x, e.y, e.x + e.w, e.y); line(e.k, e.x + e.w, e.y, e.x + e.w, e.y + e.h); line(e.k, e.x + e.w, e.y + e.h, e.x, e.y + e.h); line(e.k, e.x, e.y + e.h, e.x, e.y); }
    else if (e.t === 'c') ent('CIRCLE', e.k, [[10, N(e.x)], [20, Y(e.y)], [30, 0], [40, N(e.r)]]);
    else if (e.t === 'x' && e.s) { const al = e.a === 'middle' ? 1 : e.a === 'end' ? 2 : 0, base = [[10, N(e.x)], [20, Y(e.y)], [30, 0], [40, N(e.z * 0.8)], [1, txt(e.s)]]; ent('TEXT', e.k, al ? base.concat([[72, al], [11, N(e.x)], [21, Y(e.y)], [31, 0]]) : base); } });
  out.push('0', 'ENDSEC', '0', 'EOF'); return out.join('\n'); }

/* any of the tool's SVG drawings (the small-system SLD, the plans) → DXF R12, so every project type gets a CAD file, not only plants.
   Handles what the drawings use: <g transform="translate(x,y)">, line, rect, circle, polyline/polygon, path (M/L/H/V/Z), text (text-anchor, font-size). */
export function svgToDXF(svg) { const vb = /viewBox="([\d.\s-]+)"/.exec(svg), H = vb ? +vb[1].trim().split(/\s+/)[3] : 1000, P = [], st = [[0, 0]], at = () => st[st.length - 1];
  const A = (t, k) => { const m = new RegExp('\\s' + k + '="([^"]*)"').exec(t); return m ? m[1] : null; }, num = (t, k, d) => { const v = A(t, k); return v == null || isNaN(+v) ? d || 0 : +v; };
  const kOf = t => { const c = (A(t, 'stroke') || A(t, 'fill') || '').toLowerCase(); return /f59e0b|ea580c|f97316|b45309|d97706/.test(c) ? 'dc' : /2563eb|1d4ed8|3b82f6/.test(c) ? 'lv' : /7c3aed|8b5cf6/.test(c) ? 'mv' : /dc2626|b91c1c|ef4444/.test(c) ? 'pr' : /16a34a|15803d|059669/.test(c) ? 'ok' : 'eq'; };
  const re = /<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>|([^<]+)/g; let m, txt = null;
  while ((m = re.exec(svg))) { const [, close, tag0, attrs, self, body] = m, tag = (tag0 || '').toLowerCase();
    if (body != null) { if (txt) txt.s += body; continue; }
    if (close) { if (tag === 'g') st.length > 1 && st.pop(); else if (tag === 'text' && txt) { const s = txt.s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim(); if (s) P.push({ t: 'x', x: txt.x, y: txt.y, s, k: txt.k, a: txt.a, z: txt.z }); txt = null; } continue; }
    const [ox, oy] = at();
    if (tag === 'g') { const tr = /translate\(\s*([-\d.]+)[\s,]+([-\d.]+)/.exec(A(attrs, 'transform') || ''); st.push(tr ? [ox + +tr[1], oy + +tr[2]] : [ox, oy]); if (self) st.pop(); }
    else if (tag === 'line') P.push({ t: 'l', p: [ox + num(attrs, 'x1'), oy + num(attrs, 'y1'), ox + num(attrs, 'x2'), oy + num(attrs, 'y2')], k: kOf(attrs) });
    else if (tag === 'rect') P.push({ t: 'r', x: ox + num(attrs, 'x'), y: oy + num(attrs, 'y'), w: num(attrs, 'width'), h: num(attrs, 'height'), k: kOf(attrs) });
    else if (tag === 'circle') P.push({ t: 'c', x: ox + num(attrs, 'cx'), y: oy + num(attrs, 'cy'), r: num(attrs, 'r', 1), k: kOf(attrs) });
    else if (tag === 'polyline' || tag === 'polygon') { const q = (A(attrs, 'points') || '').trim().split(/[\s,]+/).map(Number); for (let i = 2; i + 1 < q.length; i += 2) P.push({ t: 'l', p: [ox + q[i - 2], oy + q[i - 1], ox + q[i], oy + q[i + 1]], k: kOf(attrs) }); if (tag === 'polygon' && q.length > 4) P.push({ t: 'l', p: [ox + q[q.length - 2], oy + q[q.length - 1], ox + q[0], oy + q[1]], k: kOf(attrs) }); }
    else if (tag === 'path') { const d = A(attrs, 'd') || '', k = kOf(attrs); let x = 0, y = 0, sx = 0, sy = 0; const tk = d.match(/[MLHVZmlhvz]|-?[\d.]+(?:e-?\d+)?/g) || []; let c = 'M';
      for (let i = 0; i < tk.length;) { if (/[A-Za-z]/.test(tk[i])) { c = tk[i++]; if (c === 'Z' || c === 'z') { P.push({ t: 'l', p: [ox + x, oy + y, ox + sx, oy + sy], k }); x = sx; y = sy; } continue; }
        const rel = c === c.toLowerCase(), C = c.toUpperCase(); let nx = x, ny = y;
        if (C === 'H') nx = (rel ? x : 0) + +tk[i++]; else if (C === 'V') ny = (rel ? y : 0) + +tk[i++]; else { nx = (rel ? x : 0) + +tk[i++]; ny = (rel ? y : 0) + +tk[i++]; }
        if (C === 'M') { sx = nx; sy = ny; c = rel ? 'l' : 'L'; } else P.push({ t: 'l', p: [ox + x, oy + y, ox + nx, oy + ny], k }); x = nx; y = ny; } }
    else if (tag === 'text') { const cl = A(attrs, 'class') || '', fs = num(attrs, 'font-size', /t1/.test(cl) ? 13 : /t2/.test(cl) ? 12 : 10); txt = { x: ox + num(attrs, 'x'), y: oy + num(attrs, 'y'), s: '', k: kOf(attrs), a: A(attrs, 'text-anchor') || (/\bt\d\b/.test(cl) ? 'middle' : 'start'), z: fs }; if (self) txt = null; } }
  return toDXF(P, H); }
