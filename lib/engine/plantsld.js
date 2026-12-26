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
  const q = id => T.cables.find(c => c.id === id), s = q('string'), dm = q('dc_main'), lv = q('lv_ac') || q('lv_in'), mvs = T.cables.filter(c => /^mv_feeder/.test(c.id));
  const off = T.off || null, bt = T.bat || null, db = T.dcBus || {}, D = {}; ((T.prot && T.prot.devs) || []).forEach(d => { D[d.id] = d; }); const S = T.spec, tr = S.tr || {}, iv = S.inv || {}, sw = S.sw || {}, lvb = T.lvb || {}, fz = (T.dcProt && T.dcProt.fuse) || {}, cen = T.U && T.U.topo === 'central';
  const m = o.m || {}, ns = o.ns || 0, nB = T.nB || (T.blocks || []).length || 1, perB = T.perB || Math.round((T.nInv || 1) / nB), W = (T.rooms || []).length ? 1880 : 1720;
  const mvN = (T.net && T.net.cables || []).filter(c => c.k === 'mv'), maxSt = Math.max(1, ...mvN.map(c => (c.bs || []).length)), H = Math.max(900, 500 + 140 + maxSt * 82 + 70); /* taller when a feeder carries many stations */
  const rel = d => d ? (d.CT ? 'CT ' + d.CT + ' · ' : '') + 'I> ' + f0(d.Is) + ' A ' + (d.curve || '') + ' TMS ' + d.tms + (d.I50 ? ' · I>> ' + f0(d.I50) + ' A / ' + d.t50 + ' s' : '') : '';

  X(W / 2, 26, 'SINGLE LINE DIAGRAM - ' + (o.name || 'PV PLANT') + ' - ' + f2((T.MW || 0)) + ' MWac / ' + f2((o.kWp || 0) / 1000) + ' MWp', 'eq', 'middle', 16, true);
  X(W / 2, 46, nB + ' blocks x ' + f0(tr.kVA || 0) + ' kVA · ' + (T.nInv || 0) + ' inverters (' + (T.vc ? 'string, in container' : cen ? 'central' : 'string') + ') · ' + (T.nStr || 0) + ' strings x ' + ns + ' modules · ' + (T.U ? T.U.mvKV : 33) + ' kV collection' + (off ? ' · OFF-GRID' : '') + (bt ? ' · WITH BATTERIES' : ''), 'mu', 'middle', 12);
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
    if (fz.need) fuse(x + 22, y - 25); X(x + 36, y - 22, (fz.need ? 'gPV ' + fz.In + ' A +/-' : 'no string fuse') + ' x ' + (cb.n || (T.U && T.U.cbIn) || ''), 'pr', 'start', 9.5);
    brk(x + 22, y + 5); X(x + 36, y + 9, 'LBS 1500 V DC-PV2' + (T.vc ? ' x ' + (cb.outs || 1) : ''), 'pr', 'start', 9.5); X(x + 36, y + 28, 'SPD T2' + (T.vc ? ' x ' + (cb.outs || 1) : '') + ' · IP65', 'pr', 'start', 9.5);
    L(x + 10, y + 40, x + 74, y + 40, 'pr', 4); L(x + 10, y + 48, x + 74, y + 48, 'eq', 4); X(x + 80, y + 47, '+/- BUS ' + f0(db.bus || 0) + ' A' + (T.vc ? ' x' + (cb.outs || 1) : ''), 'dc', 'start', 9, true); /* the combiner's own + and − bars: every string's fuses land on them */
    x += 150; x2 = x + 170; if (dm) { L(x, y, x2, y, 'dc', 3.4); X((x + x2) / 2, y - 12, short(dm.type) + ' · DC +/-', 'dc', 'middle', 10, true); lines((x + x2) / 2, y + 16, [(T.vc ? dm.np + ' pairs, 1 per MPPT · ' : dm.np > 1 ? dm.np + ' in parallel · ' : '') + 'Lmax ' + f1(dm.Lmax) + ' m', 'Ib ' + f1(dm.Ib) + ' A · Iz ' + f1(dm.Iz) + ' A · dV ' + f2(dm.dv) + ' %'], 'dc', 'middle', 9.5, 12); } x = x2;
    /* the electrical room: the container with the DC cabinet of each inverter, the inverters and the LV board */
    const rm = (T.rooms || [])[0]; if (rm) { R(x - 8, y - 118, 698, 262, 'mu'); X(x + 2, y - 104, 'ELECTRICAL ROOM: ' + rm.conts.map(c => c.ft + ' ft').join(' + ') + ' CONTAINER' + (rm.conts.length > 1 ? 'S' : '') + ' · forced ventilation ' + f0(rm.air) + ' m3/h', 'mu', 'start', 10, true); }
    R(x, y - 55, 100, 110, 'dc', '#fff7ed'); X(x + 50, y - 62, 'DC CABINET', 'dc', 'middle', 10, true); if (T.vc) { brk(x + 18, y - 24); lines(x + 30, y - 27, ['isolator', '1 per MPPT'], 'pr', 'start', 9, 11); } else { fuse(x + 18, y - 24); lines(x + 32, y - 27, ['NH gPV +/-', 'per feeder'], 'pr', 'start', 9, 11); } X(x + 8, y + 12, 'SPD T2' + (T.vc ? ' per MPPT' : ''), 'pr', 'start', 9); X(x + 8, y + 28, T.vc ? 'to MC4 inputs' : 'to DC bus', 'dc', 'start', 9); x += 100; }
  if (!cen) { /* string inverters: the DC collection box is the inverter's own input compartment, one + / − bar pair per MPPT */
    R(x, y - 55, 116, 110, 'dc', '#fff7ed'); X(x + 58, y - 62, 'DC BOX (IN INVERTER)', 'dc', 'middle', 10, true); brk(x + 20, y - 30); X(x + 33, y - 27, 'DC switch', 'pr', 'start', 9); X(x + 8, y - 6, (fz.need ? 'gPV ' + fz.In + ' A +/-' : 'no fuse') + ' · SPD T2', 'pr', 'start', 9);
    L(x + 10, y + 12, x + 106, y + 12, 'pr', 4); L(x + 10, y + 22, x + 106, y + 22, 'eq', 4); lines(x + 8, y + 37, ['+/- BUS ' + f0(db.bus || 0) + ' A per MPPT', (fz.Np || 1) + ' string(s) on each'], 'dc', 'start', 9, 11); x += 116; }
  if (bt && !bt.pcs) { /* the bank on the inverter's DC side, its units collected on + / − bars */
    const xm = x + 75; L(xm, y + 55, xm, y + 78, 'dc', 2.4); R(x, y + 78, 150, 44, 'dc', '#fff'); X(x + 6, y + 90, 'BATTERY DC BOX · fuse +/-', 'dc', 'start', 9, true); L(x + 8, y + 99, x + 78, y + 99, 'pr', 4); L(x + 8, y + 108, x + 78, y + 108, 'eq', 4); X(x + 84, y + 107, 'BUS ' + f0(bt.bus || 0) + ' A', 'dc', 'start', 9, true);
    L(xm, y + 122, xm, y + 134, 'dc', 2.4); R(x, y + 134, 150, 44, 'dc', '#f5f3ff'); lines(x + 6, y + 147, ['BATTERIES ~' + f1(bt.perInv) + ' / inverter', f0(bt.n) + ' units · ' + f0(bt.kWh) + ' kWh total', f0(bt.V || 0) + ' V DC · Ib ' + f0(bt.Ib || 0) + ' A'], 'eq', 'start', 9, 12); }
  R(x, y - 55, 150, 110, 'eq', '#eef2ff'); X(x + 75, y - 62, 'INVERTER x ' + perB + '/block', 'eq', 'middle', 11, true);
  lines(x + 8, y - 34, [String(o.invName || '').length > 24 ? String(o.invName).slice(0, 22) + '…' : o.invName || '', f1(iv.Pac || 0) + ' kW · ' + (iv.V || '') + ' V 3ph 50 Hz', 'Iac ' + f1(iv.Iac || 0) + ' A · PF ' + (T.U ? T.U.pf : 0.95), cen && !T.vc ? 'DC breakers + SPD T2' : 'DC switch + SPD T2', 'RCMU / IMD (IEC 62109)', cen ? 'DC from the cabinet' : fz.need ? 'string fuses gPV ' + fz.In + ' A' : 'no string fuse (Np ' + (fz.Np || '') + ')'], 'eq', 'start', 9.5, 13);
  L(x + 18, y + 45, x + 132, y - 45, 'eq', 0.8); x += 150; x2 = x + 260;
  L(x, y, x2, y, 'lv', 2.4); brk(x + 22, y, 'pr'); const mc = D.MCCB; X(x + 36, y - 24, mc ? 'MCCB 3P ' + mc.In + ' A · Ir ' + f0(mc.Ir) + ' A · Ii ' + f0(mc.Ii) + ' A' : '', 'pr', 'start', 9.5);
  if (lv) { X((x + x2) / 2 + 12, y - 10, short(lv.type) + (lv.np > 1 ? ' x ' + lv.np : '') + '', 'lv', 'middle', 9.5, true); lines((x + x2) / 2 + 12, y + 16, ['Lmax ' + f1(lv.Lmax) + ' m · Ib ' + f1(lv.Ib) + ' A', 'Iz ' + f1(lv.Iz) + ' A · dV ' + f2(lv.dv) + ' %', '3~ L1 L2 L3 PE'], 'lv', 'middle', 9.5, 12); }
  else X((x + x2) / 2, y + 18, lv ? short(lv.type) + ' · 3~ L1 L2 L3 PE' : 'copper bars · ' + (iv.V || '') + ' V · 3~ L1 L2 L3 PE', 'lv', 'middle', 9.5);
  x = x2; R(x - 14, y - 80, 158, 160, 'lv', '#eff6ff'); L(x, y - 62, x, y + 76, 'lv', 4.5); L(x + 7, y - 62, x + 7, y + 76, 'lv', 4.5); L(x + 14, y - 62, x + 14, y + 76, 'lv', 4.5); X(x + 7, y - 68, 'L1 L2 L3', 'lv', 'middle', 9, true); L(x + 26, y + 70, x + 134, y + 70, 'ok', 3); X(x + 80, y + 64, 'PE' + (/^TN/.test(lvb.earth || '') ? ' / N' : '') + ' bar', 'ok', 'middle', 9); X(x + 65, y - 88, 'AC COMBINER · LV BOARD ' + (lvb.vLV || iv.V || '') + ' V', 'lv', 'middle', 11, true);
  lines(x - 6, y + 98, ['busbar ' + (lvb.bus ? f0(lvb.bus) + ' A' : '> 6300 A (!)') + ' · Icw ' + (lvb.Icw || '') + ' kA', 'Ik ' + f1(lvb.Ik || 0) + ' kA (tr ' + f1(lvb.IkTr || 0) + ' + inv ' + f1(lvb.IkInv || 0) + ')', 'SPD T1+2 · ' + (lvb.earth || '').split(' ')[0], 'meter 0.5S · aux supply'], 'lv', 'start', 9.5, 12);
  if (bt && bt.pcs) { /* off-grid plant: the containers feed the LV board through their own grid-forming converters */
    const bx = x - 232; L(x, y + 66, bx + 164, y + 66, 'lv', 2.4); brk(x - 34, y + 66, 'pr'); R(bx, y + 48, 164, 46, 'eq', '#eef2ff'); L(bx + 140, y + 94, bx + 164, y + 48, 'eq', 0.8); lines(bx + 6, y + 62, ['PCS ~' + f1(bt.pcs.n / nB) + '/block · GRID FORMING', bt.pcs.model, f0(bt.pcs.kW) + ' kW · ' + f0(bt.pcs.V) + ' V 3~'], 'eq', 'start', 9, 12);
    L(bx + 82, y + 94, bx + 82, y + 112, 'dc', 2.4); R(bx, y + 112, 164, 46, 'dc', '#f5f3ff'); lines(bx + 6, y + 126, ['BATTERIES ' + f0(bt.n) + ' containers (plant)', f0(bt.kWh) + ' kWh total', f0(bt.V || 0) + ' V DC'], 'eq', 'start', 9, 12); }
  x2 = x + 190; L(x, y, x2, y, 'lv', 3); const ac = D.ACB; brk(x + 40, y, 'pr'); lines(x + 26, y - 50, [ac ? 'ACB ' + (/^TN-S/.test(lvb.earth || '') ? '4P ' : '3P ') + f0(ac.In) + ' A' + (lvb.acb === null || ac.In > 6300 ? ' (!)' : '') : '', ac ? 'Ir ' + f0(ac.Ir) + ' A' : '', ac ? 'Isd ' + f0(ac.Isd) + ' A / ' + ac.tsd + ' s' : ''], 'pr', 'start', 9.5, 12);
  x = x2 + 24; trafo(x, y, 24); X(x, y - 34, 'TRANSFORMER', 'eq', 'middle', 11, true);
  lines(x - 30, y + 42, [f0(tr.kVA || 0) + ' kVA · ' + (tr.ratio || ''), (tr.vg || '') + ' · Uk ' + (tr.zk || '') + ' % · ' + (tr.cool || ''), 'load ' + f1(tr.load || 0) + ' % after derating', 'Buchholz/DGPT2 · oil & winding temp', 'tap ' + ((tr.tap || '').match(/±[\d×.%]+/) || [''])[0]], 'eq', 'start', 9.5, 12);
  x += 24; x2 = x + 120; L(x, y, x2, y, 'mv', 2.4); x = x2; R(x, y - 50, 150, 100, 'mv', '#f5f3ff'); X(x + 75, y - 57, 'RMU 36 kV (CCV)', 'mv', 'middle', 11, true);
  brk(x + 26, y, 'pr'); lines(x + 40, y - 30, ['630 A · 25 kA 3 s', 'VCB 3P to transformer', '50/51 relay', rel(D.TR).split(' · ')[0]], 'mv', 'start', 9.5, 12);
  lines(x + 4, y + 66, [rel(D.TR)], 'pr', 'start', 9.5); x += 150; L(x, y - 20, x + 70, y - 20, 'mv', 2.4); L(x, y + 20, x + 70, y + 20, 'mv', 2.4); X(x + 74, y - 16, 'cable in / out', 'mv', 'start', 9.5); X(x + 74, y + 24, 'to MV feeder (sec. 2)', 'mv', 'start', 9.5);

  /* ---------- 2 · MV collection, main switchgear and grid ---------- */
  R(16, 408, W - 32, H - 424, 'mu'); X(28, 426, '2) ' + (T.U ? T.U.mvKV : 33) + ' kV COLLECTION, MAIN SWITCHGEAR AND ' + (off ? 'SITE LOADS (OFF-GRID, NO UTILITY CONNECTION)' : 'GRID CONNECTION'), 'mu', 'start', 12, true);
  const yb = 500, bx0 = 470, bx1 = W - 60; L(bx0, yb, bx1, yb, 'mv', 6); X(bx0 + 6, yb - 12, 'MAIN SWITCHGEAR ' + (sw.V || 36) + ' kV · busbar ' + (sw.bus || '') + ' A · ' + (sw.Ik || '') + ' kA · ' + (/GIS/.test(sw.type || '') ? 'GIS (SF6), vacuum CBs' : 'AIS, vacuum CBs'), 'mv', 'start', 11, true);
  const nF = Math.max(1, mvs.length), dx = (bx1 - bx0 - 80) / nF;
  mvs.forEach((c, i) => { const fx = bx0 + 80 + dx * i + dx / 2 - 40, fd = (T.feeders || [])[i] || {}, nc = mvN.find(z => z.id === 'MV' + (i + 1)), bs = nc && nc.bs ? nc.bs : [];
    L(fx, yb, fx, yb + 70, 'mv', 2.4); brk(fx, yb + 28, 'pr'); X(fx + 12, yb + 24, 'F' + (i + 1) + ' VCB 3P · 51/51N', 'pr', 'start', 9.5); X(fx + 12, yb + 37, rel(D.FDR).replace(/ · I>>.*/, ''), 'pr', 'start', 8.5);
    lines(fx + 8, yb + 86, [short(c.type).replace('Al XLPE 18/30(36) kV ', 'Al XLPE 18/30 kV ') + ' · 3~', f0(c.Lmax) + ' m · ' + f0(c.Ib) + ' A · dV ' + f2(c.dv) + ' %', f1((fd.S || 0) / 1000) + ' MVA'], 'mv', 'start', 9.5, 12);
    let sy = yb + 140; L(fx, yb + 70, fx, sy + Math.max(1, bs.length) * 82 - 60, 'mv', 2);
    (bs.length ? bs : [null]).forEach((b, j) => { const yy = sy + j * 82; L(fx, yy, fx + 26, yy, 'mv', 1.6); trafo(fx + 44, yy, 13); L(fx + 62, yy, fx + 76, yy, 'lv', 1.6); R(fx + 76, yy - 14, 76, 28, 'eq', '#fff');
      X(fx + 114, yy - 2, b == null ? 'STATION' : 'ST' + (b + 1), 'eq', 'middle', 10, true); X(fx + 114, yy + 10, f0(tr.kVA || 0) + ' kVA · ' + perB + ' inv', 'mu', 'middle', 8.5); }); });
  /* incomer side: grid protections, metering, (step-up), NEPCO */
  L(120, yb, bx0, yb, 'mv', 3.4); brk(bx0 - 60, yb, 'pr'); lines(bx0 - (off ? 190 : 150), yb + 22, [off ? 'LOAD FEEDER VCB' : 'INCOMER VCB', rel(D.INC).replace(/ · I>>.*/, ''), (sw.prot || '').replace(/·/g, ' ')], 'pr', 'start', 9, 12);
  C(bx0 - 130, yb, 9, 'ok'); X(bx0 - 130, yb - 16, 'M', 'ok', 'middle', 10, true); lines(bx0 - 210, yb - 52, off ? ['ENERGY METER', 'internal, monitoring only'] : ['REVENUE METER 0.2S', 'CT/VT 0.2S at POC'], 'ok', 'start', 9.5, 12);
  const g = S.grid || {}; if (off) { trafo(230, yb, 20, 'mv', 'lv'); lines(160, yb + 34, ['STEP-DOWN ' + (T.U ? T.U.mvKV : 33) + '/0.4 kV', 'rating: by peak load'], 'eq', 'start', 9.5, 12); /* the loads' own transformer */
    L(bx0 + 20, yb, bx0 + 20, yb + 120, 'mv', 1.6); C(bx0 + 20, yb + 132, 12, 'mv'); L(bx0 + 20, yb + 144, bx0 + 20, yb + 160, 'ok', 2); L(bx0 + 10, yb + 160, bx0 + 30, yb + 160, 'ok', 2); L(bx0 + 14, yb + 164, bx0 + 26, yb + 164, 'ok', 2); lines(bx0 + 2, yb + 130, ['EARTHING TR', 'zig-zag'], 'eq', 'end', 9, 12); }
  if (g.V && g.V > 40) { trafo(260, yb, 20, 'mv', 'eq'); lines(200, yb + 34, ['STEP-UP ' + (T.U ? T.U.mvKV : 33) + '/' + g.V + ' kV', (((g.txt || '').match(/(\d+)\s*MVA/) || [])[1] ? (/بمحولين/.test(g.txt) ? '2 x ' : '') + g.txt.match(/(\d+)\s*MVA/)[1] + ' MVA' : ''), 'OHL ' + g.V + ' kV ' + ((g.txt || '').match(/(\d+(?:\.\d+)?)\s*km/) || ['', '?'])[1] + ' km'], 'eq', 'start', 9.5, 12); }
  L(40, yb, 120, yb, 'mv', 3.4); R(28, yb - 34, 70, 68, 'ok', '#f0fdf4'); X(63, yb - 6, off ? 'SITE LOADS' : 'NEPCO', 'ok', 'middle', off ? 10.5 : 12, true); X(63, yb + 10, off ? '0.4 kV board' : 'POC ' + (g.V || (T.U ? T.U.mvKV : 33)) + ' kV', 'ok', 'middle', 9.5);
  /* legend */
  const ly = H - 34; [['dc', 'DC (strings / DC mains)'], ['lv', 'LV AC'], ['mv', 'MV ' + (T.U ? T.U.mvKV : 33) + ' kV'], ['pr', 'protection (ratings from protco)'], ['ok', off ? 'metering / earth / loads' : 'metering / grid']].forEach(([k, t], i) => { L(40 + i * 260, ly, 80 + i * 260, ly, k, 3); X(88 + i * 260, ly + 4, t, k, 'start', 10); });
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
export function svgToDXF(svg) { svg = String(svg).replace(/[\u2066\u2069]/g, ''); const vb = /viewBox="([\d.\s-]+)"/.exec(svg), H = vb ? +vb[1].trim().split(/\s+/)[3] : 1000, P = [], st = [[0, 0, 1]], at = () => st[st.length - 1];
  const A = (t, k) => { const m = new RegExp('\\s' + k + '="([^"]*)"').exec(t); return m ? m[1] : null; }, num = (t, k, d) => { const v = A(t, k); return v == null || isNaN(+v) ? d || 0 : +v; };
  const kOf = t => { const c = (A(t, 'stroke') || A(t, 'fill') || '').toLowerCase(); return /f59e0b|ea580c|f97316|b45309|d97706/.test(c) ? 'dc' : /2563eb|1d4ed8|3b82f6/.test(c) ? 'lv' : /7c3aed|8b5cf6/.test(c) ? 'mv' : /dc2626|b91c1c|ef4444/.test(c) ? 'pr' : /16a34a|15803d|059669/.test(c) ? 'ok' : 'eq'; };
  const re = /<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>|([^<]+)/g; let m, txt = null;
  while ((m = re.exec(svg))) { const [, close, tag0, attrs, self, body] = m, tag = (tag0 || '').toLowerCase();
    if (body != null) { if (txt) txt.s += body; continue; }
    if (close) { if (tag === 'g') st.length > 1 && st.pop(); else if (tag === 'text' && txt) { const s = txt.s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim(); if (s) P.push({ t: 'x', x: txt.x, y: txt.y, s, k: txt.k, a: txt.a, z: txt.z }); txt = null; } continue; }
    const [tx0, ty0, sc] = at(), Xf = v => tx0 + sc * v, Yf = v => ty0 + sc * v; /* the group's translate + scale (string labels on big plans are scaled down) */
    if (tag === 'g') { const T = A(attrs, 'transform') || '', tr = /translate\(\s*([-\d.]+)(?:[\s,]+([-\d.]+))?/.exec(T), sk = /scale\(\s*([-\d.]+)/.exec(T); st.push([Xf(tr ? +tr[1] : 0), Yf(tr ? +(tr[2] || 0) : 0), sc * (sk ? +sk[1] : 1)]); if (self) st.pop(); }
    else if (tag === 'line') P.push({ t: 'l', p: [Xf(num(attrs, 'x1')), Yf(num(attrs, 'y1')), Xf(num(attrs, 'x2')), Yf(num(attrs, 'y2'))], k: kOf(attrs) });
    else if (tag === 'rect') P.push({ t: 'r', x: Xf(num(attrs, 'x')), y: Yf(num(attrs, 'y')), w: sc * num(attrs, 'width'), h: sc * num(attrs, 'height'), k: kOf(attrs) });
    else if (tag === 'circle') P.push({ t: 'c', x: Xf(num(attrs, 'cx')), y: Yf(num(attrs, 'cy')), r: sc * num(attrs, 'r', 1), k: kOf(attrs) });
    else if (tag === 'polyline' || tag === 'polygon') { const q = (A(attrs, 'points') || '').trim().split(/[\s,]+/).map(Number); for (let i = 2; i + 1 < q.length; i += 2) P.push({ t: 'l', p: [Xf(q[i - 2]), Yf(q[i - 1]), Xf(q[i]), Yf(q[i + 1])], k: kOf(attrs) }); if (tag === 'polygon' && q.length > 4) P.push({ t: 'l', p: [Xf(q[q.length - 2]), Yf(q[q.length - 1]), Xf(q[0]), Yf(q[1])], k: kOf(attrs) }); }
    else if (tag === 'path') { const d = A(attrs, 'd') || '', k = kOf(attrs); let x = 0, y = 0, sx = 0, sy = 0; const tk = d.match(/[MLHVZmlhvz]|-?[\d.]+(?:e-?\d+)?/g) || []; let c = 'M';
      for (let i = 0; i < tk.length;) { if (/[A-Za-z]/.test(tk[i])) { c = tk[i++]; if (c === 'Z' || c === 'z') { P.push({ t: 'l', p: [Xf(x), Yf(y), Xf(sx), Yf(sy)], k }); x = sx; y = sy; } continue; }
        const rel = c === c.toLowerCase(), C = c.toUpperCase(); let nx = x, ny = y;
        if (C === 'H') nx = (rel ? x : 0) + +tk[i++]; else if (C === 'V') ny = (rel ? y : 0) + +tk[i++]; else { nx = (rel ? x : 0) + +tk[i++]; ny = (rel ? y : 0) + +tk[i++]; }
        if (C === 'M') { sx = nx; sy = ny; c = rel ? 'l' : 'L'; } else P.push({ t: 'l', p: [Xf(x), Yf(y), Xf(nx), Yf(ny)], k }); x = nx; y = ny; } }
    else if (tag === 'text') { const cl = A(attrs, 'class') || '', fs = num(attrs, 'font-size', /t1/.test(cl) ? 13 : /t2/.test(cl) ? 12 : 10); txt = { x: Xf(num(attrs, 'x')), y: Yf(num(attrs, 'y')), s: '', k: kOf(attrs), a: A(attrs, 'text-anchor') || (/\bt\d\b/.test(cl) ? 'middle' : 'start'), z: fs * sc }; if (self) txt = null; } }
  return toDXF(P, H); }

/* ---------- the detailed sheet: every string to the end of the drawing ----------
   One sheet per block (a rooftop / small system is one block): every string on its own line with its name, table, cable, one-way length,
   voltage drop and the input it lands on; every combiner box and inverter with its output cable and length; the board, and what follows
   (transformer, RMU, MV feeder / meter, grid). M = { title, sub, strs:[{id, lab, L, cab, dv, port, host}], hosts:{id:{lines, out?, inv?}},
   invs:{id:{lines, out}}, bus:{title, lines}, tail:[{k:'brk'|'tr'|'box'|'meter'|'grid', title, lines}] } */
export function treeSheet(M, ox, oy, P) { P = P || []; ox = ox || 0; oy = oy || 0;
  const L = (x1, y1, x2, y2, k, w, d) => P.push({ t: 'l', p: [ox + x1, oy + y1, ox + x2, oy + y2], k: k || 'eq', w: w || 1.4, d: d || 0 }), R = (x, y, w, h, k, fill) => P.push({ t: 'r', x: ox + x, y: oy + y, w, h, k: k || 'eq', fill: fill || null }),
    C = (x, y, r, k) => P.push({ t: 'c', x: ox + x, y: oy + y, r, k: k || 'eq' }), X = (x, y, s, k, a, sz, b) => P.push({ t: 'x', x: ox + x, y: oy + y, s: String(s), k: k || 'eq', a: a || 'start', z: sz || 10, b: !!b });
  const brk = (x, y) => { R(x - 6, y - 6, 12, 12, 'pr', '#fff'); L(x - 6, y - 6, x + 6, y + 6, 'pr', 1.1); L(x - 6, y + 6, x + 6, y - 6, 'pr', 1.1); };
  const rows = (x, y, arr, k, a, sz, dy) => arr.filter(Boolean).forEach((s, i) => X(x, y + i * (dy || 12), s, k, a, sz));
  const RH = 15, GAP = 14, hasCB = Object.values(M.hosts).some(h => h.inv), xS = 18, xL0 = 210, xH = 470, wH = 150, xI = hasCB ? 800 : xH, wI = hasCB ? 130 : wH, xB = xI + wI + 300;
  X(xS, 22, M.title, 'eq', 'start', 15, true); if (M.sub) X(xS, 40, M.sub, 'mu', 'start', 10.5);
  let y = 64 + (M.bus.lines || []).length * 12; const hostY = {}, invSpan = {};
  const order = Object.keys(M.hosts); order.forEach(hid => { const H = M.hosts[hid], S = M.strs.filter(s => s.host === hid), y0 = y, at = P.length;
    S.forEach((s, i) => { const yy = y + i * RH + 8; R(xS, yy - 5, 14, 10, 'dc', '#fff7ed'); L(xS, yy + 5, xS + 14, yy - 5, 'dc', 0.6);
      X(xS + 20, yy + 3.5, s.id + (s.lab ? ' · ' + s.lab : ''), 'dc', 'start', 9.5, true); L(xL0, yy, xH, yy, 'dc', 1.3);
      X((xL0 + xH) / 2, yy - 2.5, f1(s.L) + ' m · ' + s.cab + (s.dv != null ? ' · dV ' + f2(s.dv) + '%' : ''), 'dc', 'middle', 8.5); if (s.fuse) { R(xH - 26, yy - 3, 14, 6, 'pr', '#fff'); } X(xH + 4, yy + 3, s.port || '', 'mu', 'start', 7.5); });
    const h = Math.max(S.length * RH + 2, (H.lines || []).length * 12 + 30), ym = y0 + h / 2;
    R(xH, y0, wH, h, hasCB && H.inv ? 'dc' : 'eq', hasCB && H.inv ? '#fff' : '#eef2ff'); P.splice(at, 0, P.pop()); /* the box under its string ports */ rows(xH + 30 + (wH - 30) / 2, y0 + Math.max(14, h / 2 - (H.lines || []).length * 6 + 4), [hid].concat(H.lines || []), hasCB && H.inv ? 'dc' : 'eq', 'middle', 9, 12);
    hostY[hid] = ym; if (H.inv) (invSpan[H.inv] = invSpan[H.inv] || []).push([y0, y0 + h, hid]); y = y0 + h + GAP; });
  /* level 2 (combiner → inverter) */
  const invY = {}; if (hasCB) Object.keys(M.invs).forEach(iid => { const sp = invSpan[iid] || []; if (!sp.length) return; const I = M.invs[iid], y0 = sp[0][0], y1 = sp[sp.length - 1][1], ym = (y0 + y1) / 2;
    sp.forEach(([a, b, hid]) => { const o = M.hosts[hid].out || {}, hy = hostY[hid]; L(xH + wH, hy, xI - 30, hy, 'dc', 2); L(xI - 30, hy, xI - 30, ym, 'dc', 2); X((xH + wH + xI - 30) / 2, hy - 4, o.lab || '', 'dc', 'middle', 8.5); X((xH + wH + xI - 30) / 2, hy + 9, o.L != null ? f1(o.L) + ' m' + (o.dv != null ? ' · dV ' + f2(o.dv) + '%' : '') : '', 'dc', 'middle', 8.5); });
    L(xI - 30, ym, xI, ym, 'dc', 2.4); R(xI, y0, wI, Math.max(40, y1 - y0), 'eq', '#eef2ff'); rows(xI + wI / 2, ym - (I.lines || []).length * 6, [iid].concat(I.lines || []), 'eq', 'middle', 9, 12); invY[iid] = ym; });
  else order.forEach(hid => { invY[hid] = hostY[hid]; });
  /* inverter outputs → the board busbar */
  const iy = Object.values(invY); if (!iy.length) return { P, W: xB + 200, H: y + 40 };
  const b0 = Math.min(...iy) - 20, b1 = Math.max(...iy) + 20; L(xB, b0, xB, b1, 'lv', 5); rows(xB + 4, b0 - 10 - (M.bus.lines || []).length * 12, (M.bus.lines || []).concat([M.bus.title]), 'lv', 'end', 9.5, 12);
  Object.keys(invY).forEach(iid => { const I = hasCB ? M.invs[iid] : M.hosts[iid], o = (I && I.out) || {}, yy = invY[iid], x0 = xI + wI; L(x0, yy, xB, yy, 'lv', 1.8); if (o.brk) { brk(xB - 22, yy); X(xB - 32, yy - 4, o.brk, 'pr', 'end', 8.5); }
    X(x0 + 6, yy - 4, o.lab || '', 'lv', 'start', 8.5); X(x0 + 6, yy + 10, o.L != null ? f1(o.L) + ' m' + (o.dv != null ? ' · dV ' + f2(o.dv) + '%' : '') : '', 'lv', 'start', 8.5); });
  const ym = (b0 + b1) / 2;
  /* what follows the board: breaker → transformer → RMU → MV, or meter → grid / loads */
  let x = xB; (M.tail || []).forEach(t => { const x2 = x + (t.w || 170); L(x, ym, x2, ym, t.c || 'lv', 2.4);
    if (t.k === 'brk') { brk(x + 40, ym); rows(x + 30, ym - 30, [t.title].concat(t.lines || []).slice(0, 2), 'pr', 'start', 9, 12); rows(x + 30, ym + 22, (t.lines || []).slice(1), 'pr', 'start', 8.5, 11); }
    else if (t.k === 'tr') { C(x2 - 30, ym, 15, 'lv'); C(x2 - 16, ym, 15, 'mv'); rows(x + 8, ym + 30, [t.title].concat(t.lines || []), 'eq', 'start', 9, 12); x = x2; return; }
    else if (t.k === 'cab') { rows((x + x2) / 2, ym - 18, [t.title].concat((t.lines || []).slice(0, 1)), t.c || 'lv', 'middle', 8.5, 11); rows((x + x2) / 2, ym + 13, (t.lines || []).slice(1), t.c || 'lv', 'middle', 8.5, 11); }
    else { R(x2 - 10, ym - 22, 120, 44, t.c || 'eq', '#fff'); rows(x2 + 50, ym - 6, [t.title].concat((t.lines || []).slice(0, 1)), t.c || 'eq', 'middle', 9, 12); rows(x2 - 6, ym + 36, (t.lines || []).slice(1), t.c || 'eq', 'start', 8.5, 11); x = x2 + 110; return; }
    x = x2; });
  return { P, W: Math.max(x + 220, xB + 400), H: Math.max(y, b1 + 120) + 30 };
}
/* the sheet SVG / DXF for one block, or every block side by side in one DXF */
export function sheetOut(M) { const r = treeSheet(M, 0, 0, []); return { svg: toSVG(r.P, r.W, r.H), dxf: () => toDXF(r.P, r.H), W: r.W, H: r.H }; }
export function sheetsDXF(Ms) { let P = [], ox = 0, Hm = 0; const rs = Ms.map(M => { const r = treeSheet(M, 0, 0, []); Hm = Math.max(Hm, r.H); return r; });
  rs.forEach(r => { r.P.forEach(e => { const q = Object.assign({}, e); if (q.t === 'l') q.p = [q.p[0] + ox, q.p[1] + Hm - r.H, q.p[2] + ox, q.p[3] + Hm - r.H]; else { q.x += ox; q.y += Hm - r.H; } P.push(q); }); ox += r.W + 200; }); return toDXF(P, Hm); }

/* a plant block → its sheet model (strings → combiners / inverters → LV board → transformer → RMU → MV feeder) */
export function plantBlockModel(T, b, o) { o = o || {}; const N = T.net; if (!N) return null; const cs = N.cables, D = {}; ((T.prot && T.prot.devs) || []).forEach(d => { D[d.id] = d; });
  const bt = T.bat || null, bL = bt && !bt.pcs ? ['battery ~' + f1(bt.perInv) + ' units · ' + f0(bt.bus || 0) + ' A DC bus'] : [];
  const S = T.spec || {}, tr = S.tr || {}, iv = S.inv || {}, lvb = T.lvb || {}, fz = (T.dcProt && T.dcProt.fuse) || {}, num = s => +((String(s).match(/\d+/) || [0])[0]);
  const strs = cs.filter(c => c.k === 'str' && c.b === b).map(c => { const host = String(c.to).split(' ')[0], port = String(c.to).slice(host.length).trim().replace(/مدخل/, 'in'); return { id: c.id, lab: c.tl || '', L: c.L, cab: (c.np > 1 ? c.np + 'x' : '') + c.A + ' mm2 ' + (c.mat || 'Cu') + ' DC +/-', dv: c.dv, port, host, fuse: fz.need }; })
    .sort((p, q) => num(p.host) - num(q.host) || num(p.port) - num(q.port) || num(p.id) - num(q.id));
  if (!strs.length) return null; const hosts = {}, invs = {}, nIn = {};
  strs.forEach(s => { nIn[s.host] = (nIn[s.host] || 0) + 1; });
  Object.keys(nIn).sort((p, q) => num(p) - num(q)).forEach(h => { const dm = cs.find(c => c.k === 'dcm' && String(c.from).split(' ')[0] === h);
    if (dm) { const inv = (String(dm.to).match(/INV\d+/) || ['INV?'])[0]; hosts[h] = { inv, lines: [nIn[h] + ' strings', fz.need ? 'gPV ' + fz.In + ' A +/-' : 'no string fuse', '+/- bus ' + f0((T.dcBus || {}).bus || 0) + ' A' + (T.vc ? ' x' + dm.np : ''), 'LBS' + (T.vc ? ' x' + dm.np : '') + ' · SPD T2'], out: { lab: dm.id + ' · ' + (dm.np > 1 ? dm.np + 'x' : '') + '1x' + dm.A + ' mm2 ' + dm.mat + ' · DC +/-', L: dm.L, dv: dm.dv } };
      if (!invs[inv]) invs[inv] = { lines: [(o.invName || '') , f1(iv.Pac || 0) + ' kW · ' + (iv.V || '') + ' V 3~', T.rooms && T.rooms.length ? 'in the container' : '', 'DC inputs from CBs', T.vc ? 'isolator 1 per MPPT + SPD' : 'NH gPV +/- per feeder + SPD'].filter(Boolean).concat(bL), out: lvOut(inv) }; }
    else hosts[h] = { lines: [(o.invName || ''), f1(iv.Pac || 0) + ' kW · ' + (iv.V || '') + ' V 3~', nIn[h] + ' strings', fz.need ? 'fuses gPV ' + fz.In + ' A' : 'no string fuse'].concat(bL), out: lvOut(h) }; });
  function lvOut(id) { const c = cs.find(z => z.k === 'lv' && z.id === 'AC-' + id); if (!c) { const li = (T.cables || []).find(z => z.id === 'lv_in'); return { lab: li ? '3x' + li.A + ' mm2 Cu on tray · ' + D.MCCB.In + ' A · 3~ L1 L2 L3 PE' : 'copper bars · ' + (iv.V || '') + ' V 3~', L: null }; } const mc = D.MCCB;
    return { lab: c.id + ' · ' + (c.np > 1 ? c.np + 'x' : '') + '(3x' + c.A + '+PE) ' + c.mat + ' · 3~ L1 L2 L3 PE', L: c.L, dv: c.dv, brk: mc ? 'MCCB 3P ' + mc.In + ' A' : '' }; }
  const fd = cs.filter(c => c.k === 'mv').find(c => (c.bs || []).includes(b)), ac = D.ACB, kV = T.U ? T.U.mvKV : 33;
  return { title: 'BLOCK ' + (b + 1) + ' OF ' + (T.nB || '') + ' - every string, cable and length', sub: strs.length + ' strings x ' + (o.ns || '') + ' modules · ' + Object.keys(hosts).length + (Object.keys(invs).length ? ' combiner boxes · ' + Object.keys(invs).length + ' inverters' : ' inverters') + ' · lengths are one-way cable routes from the layout',
    strs, hosts, invs, bus: { title: 'AC COMBINER · LV BOARD ST' + (b + 1) + ' ' + (lvb.vLV || iv.V || '') + ' V', lines: ['busbar ' + (lvb.bus ? f0(lvb.bus) + ' A' : '> 6300 A (!)') + ' · Icw ' + (lvb.Icw || '') + ' kA', 'SPD T1+2 · ' + String(lvb.earth || '').split(' ')[0]].concat(bt && bt.pcs ? ['PCS ~' + f1(bt.pcs.n / Math.max(1, T.nB || 1)) + ' x ' + f0(bt.pcs.kW) + ' kW + battery containers'] : []) },
    tail: [{ k: 'brk', title: ac ? 'ACB ' + (/^TN-S/.test(lvb.earth || '') ? '4P ' : '3P ') + f0(ac.In) + ' A' : 'ACB', lines: ['', ac ? 'Ir ' + f0(ac.Ir) + ' A' : ''], w: 130 },
      { k: 'tr', title: 'TR' + (b + 1) + ' ' + f0(tr.kVA || 0) + ' kVA', lines: [tr.ratio || '', (tr.vg || '') + ' · Uk ' + (tr.zk || '') + ' %'], w: 120, c: 'lv' },
      { k: 'box', title: 'RMU ST' + (b + 1), lines: [kV + ' kV · VCB 3P', '630 A · 25 kA 3 s'], w: 60, c: 'mv' },
      { k: 'cab', title: fd ? 'feeder ' + fd.id + ' · 3x1x' + fd.A + ' mm2 ' + fd.mat + ' · 3~' : 'MV feeder', lines: fd ? ['stations ' + fd.bs.map(z => 'ST' + (z + 1)).join(' > '), f0(fd.L) + ' m to main switchgear · dV ' + f2(fd.dv) + '%'] : [], w: 280, c: 'mv' },
      { k: 'box', title: 'MAIN ' + kV + ' kV SWGR', lines: [fd ? 'F' + num(fd.id) + ' VCB 3P 51/51N' : ''], w: 20, c: 'mv' }] };
}
