/* Sanam PV — the worked example as an illustrative 3D chain: one string from its first module to the grid point, every box and cable with its size,
   current and protection. Built from the same design data as the written example (lib/engine/sample.js) and the plant network (utility.plan().net).
   Returns { nodes, links }: node i sits before link i, which runs to node i + 1. Kinds:
   nodes: table (one string highlighted, first module + / last module −), cb (opened: a fuse holder on + and − per string, busbars, SPD, switch),
          inv (string inverter on the table), room (electrical room with the inverters and the LV board), lvb, tr, rmu, msw, grid, board, meter, bat
   links: str (string cable + and −), dcm (DC main), lv (LV AC), mv (33 kV), ac (small systems AC).
   A node with branch: i sits beside node i (the battery beside the inverter room); a link with from/to joins those nodes instead of i → i + 1. */
const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;

export function sampleSpec(ctl) { const c = ctl.lastC, m = ctl.mod() || {}, v = ctl.inv() || {}, ns = ctl.num('ns') || 1; if (!c || !m.Isc || !v.Pac) return null;
  const U = ctl.utilOn && ctl.utilOn() ? ctl.utilPlan() : null, nodes = [], links = [];
  if (U && U.net) { const N = U.net, central = U.U.topo === 'central', host = N.eq.find(e => e.k === (central ? 'cb' : 'inv') && e.b === 0 && !e.room) || N.eq.find(e => e.k === (central ? 'cb' : 'inv') && !e.room);
    const sc = host && N.cables.filter(q => q.k === 'str' && q.to.startsWith(host.id + ' ')), s0 = sc && sc[0]; if (!s0) return null;
    const k0 = +s0.id.slice(1), tb = N.tabs.find(t => t.ss.some(z => z[0] === k0)), fz = U.dcProt.fuse, nOn = tb ? tb.ss.length : 1;
    nodes.push({ id: 'tab', kind: 'table', ns, nStr: nOn, hi: tb ? tb.ss.findIndex(z => z[0] === k0) : 0, sid: s0.id, title: 'الطاولة ' + (tb ? tb.lab : ''), lines: [nOn + ' string × ' + ns + ' لوح · ' + m.Pmax + ' W', s0.id + ': 🔴 يبدأ من اللوح 1 (+) ⚫ ويخلص باللوح ' + ns + ' (−)', 'Voc ' + Math.round(ns * m.Voc) + ' V · Imp ' + m.Imp + ' A · Isc ' + m.Isc + ' A'] });
    links.push({ id: s0.id, kind: 'str', title: 'كابل ' + s0.id + ' → ' + s0.to, lines: [s0.type, r1(s0.L) + ' m × 2 (+ و −)', 'Ib ' + r2(s0.Ib) + ' A · Iz ' + r2(s0.Iz) + ' A · ΔV ' + r2(s0.dv) + '%', fz.need ? 'فيوز gPV ' + fz.In + ' A على + و −' : 'بدون فيوز (' + fz.Np + ' string/MPPT)'], tag: s0.A + ' mm² · ' + r1(s0.L) + ' m' });
    if (central) { const dm = N.cables.find(q => q.id === 'DC-' + host.id), iv = dm && N.eq.find(e => e.k === 'inv' && dm.to.startsWith(e.id + ' ')), nH = sc.length;
      nodes.push({ id: host.id, kind: 'cb', nIn: nH, fuse: fz.need ? fz.In : 0, title: 'صندوق التجميع ' + host.id, lines: host.lines });
      if (dm) links.push({ id: dm.id, kind: 'dcm', title: 'كابل DC رئيسي ' + dm.id + ' → ' + dm.to, lines: [dm.type, r1(dm.L) + ' m', 'Ib ' + r1(dm.Ib) + ' A · Iz ' + r1(dm.Iz) + ' A · ΔV ' + r2(dm.dv) + '%', dm.prot], tag: dm.A + ' mm²' + (dm.np > 1 ? ' ×' + dm.np : '') + ' · ' + r1(dm.Ib) + ' A' });
      const rm = (U.rooms || []).find(r => r.b === (iv ? iv.b : 0));
      nodes.push({ id: iv ? iv.id : 'room', kind: 'room', nInv: rm ? rm.inv.length : U.perB, big: v.Pac >= 500, title: 'غرفة الكهرباء ' + ((iv ? iv.b : 0) + 1) + (iv ? ' · ' + iv.id : ''), lines: (iv ? iv.lines : []).slice(0, 2).concat(iv ? [iv.lines[iv.lines.length - 1]] : []) });
      const Ii = v.Pac * 1000 / (Math.sqrt(3) * U.U.vLV * U.U.pf); links.push({ id: 'AC-' + (iv ? iv.id : 'INV'), kind: 'lv', title: 'خرج الـ AC للانفيرتر ← لوحة الـ LV (بنفس الغرفة)', lines: [r1(Ii) + ' A على ' + U.U.vLV + ' V', U.lvb.outType + ' ' + U.lvb.mccb + ' A بلوحة الـ LV (Ib ≤ In ≤ Iz)'], tag: r1(Ii) + ' A · ' + U.lvb.outType + ' ' + U.lvb.mccb + ' A' });
    } else { const ac = N.cables.find(q => q.id === 'AC-' + host.id);
      nodes.push({ id: host.id, kind: 'inv', title: 'الانفيرتر ' + host.id + ' (على الطاولات)', lines: host.lines.slice(0, 3) });
      if (ac) links.push({ id: ac.id, kind: 'lv', title: 'كابل AC ' + ac.id + ' → ' + ac.to, lines: [ac.type, r1(ac.L) + ' m', 'Ib ' + r1(ac.Ib) + ' A · Iz ' + r1(ac.Iz) + ' A · ΔV ' + r2(ac.dv) + '%', ac.prot], tag: ac.A + ' mm² · ' + r1(ac.Ib) + ' A' }); }
    const bb = central ? (iv0 => iv0 ? iv0.b : (host.b || 0))(N.eq.find(e => e.k === 'inv' && (N.cables.find(q => q.id === 'DC-' + host.id) || { to: '' }).to.startsWith(e.id + ' '))) : (host.b || 0), L = U.lvb, st = N.eq.find(e => e.k === 'st' && e.b === bb) || N.eq.find(e => e.k === 'st'), P = U.prot, d = id => P && P.devs.find(x => x.id === id);
    nodes.push({ id: 'LVB', kind: 'lvb', title: 'لوحة الـ LV' + (central ? ' (بالغرفة)' : ' بالمحطة'), lines: ['ACB ' + (L.acb || '>6300') + ' A · قضبان ' + L.bus + ' A · Icu ' + L.Icu + ' kA', U.perB + ' مخرج ' + L.outType + ' ' + L.mccb + ' A (واحد لكل انفيرتر)', 'Ik على القضبان ' + L.Ik + ' kA'] });
    links.push({ id: 'BUS', kind: 'lv', title: 'قضبان LV للمحول', lines: [Math.round(L.In) + ' A على ' + U.U.vLV + ' V', d('ACB') ? 'ACB: Ir ' + Math.round(d('ACB').Ir) + ' A، Isd ' + Math.round(d('ACB').Isd) + ' A / 0.2 s' : ''], tag: Math.round(L.In) + ' A · ' + U.U.vLV + ' V' });
    nodes.push({ id: st ? st.id : 'TR', kind: 'tr', kva: U.trKVA, title: 'المحول ' + U.trKVA + ' kVA', lines: [U.U.vLV + ' V / ' + U.U.mvKV + ' kV · Dy11 · ONAN', 'تحميل ' + r1(U.trLoad) + '% بعد التخفيض (حد ' + U.U.trMax + '%)', 'Buchholz/DGPT2 · حرارة الزيت والملفات'] });
    links.push({ id: 'RMUL', kind: 'mv', title: 'المحول ← الـ RMU', lines: [r1(U.trKVA / (Math.sqrt(3) * U.U.mvKV)) + ' A على ' + U.U.mvKV + ' kV'], tag: r1(U.trKVA / (Math.sqrt(3) * U.U.mvKV)) + ' A' });
    const tr = d('TR'); nodes.push({ id: 'RMU', kind: 'rmu', title: 'RMU 36 kV', lines: ['630 A · 25 kA 3 s · CCV', tr ? 'ريليه 50/51: CT ' + tr.CT + ' · I> ' + Math.round(tr.Is) + ' A · TMS ' + tr.tms + ' · I>> ' + Math.round(tr.I50) + ' A' : '', 'خط داخل وخط طالع للمحطة اللي بعدها'] });
    const fd = N.cables.find(q => q.k === 'mv' && (q.bs || []).indexOf(bb) >= 0) || N.cables.find(q => q.k === 'mv'); if (fd) links.push({ id: fd.id, kind: 'mv', title: 'خط ' + fd.id + ' → ' + fd.to, lines: [fd.type, r1(fd.L) + ' m · ' + r1(fd.Ib) + ' A', 'Iz ' + r1(fd.Iz) + ' A · ΔV ' + r2(fd.dv) + '%', fd.prot], tag: fd.A + ' mm² Al · ' + r1(fd.L / 1000) + ' km' });
    const msw = N.eq.find(e => e.k === 'msw'); nodes.push({ id: 'MSW', kind: 'msw', title: msw ? msw.title : 'لوحة الـ 33 kV', lines: msw ? msw.lines.slice(0, 4) : [] });
    const X = U.exp || {}; links.push({ id: 'EXP', kind: 'mv', title: 'خط الربط مع NEPCO', lines: [X.txt || ''], tag: (U.grid === 'hv132' ? '132 kV' : U.U.mvKV + ' kV') + ' · ' + r1((X.L || 0) / 1000) + ' km' });
    nodes.push({ id: 'GRID', kind: 'grid', title: 'نقطة الربط (NEPCO)', lines: [r2(U.kWac / 1000) + ' MWac · PF ' + U.U.pf, 'عداد كلاس 0.2S على 33 kV', 'حماية الربط: 27/59 · 81 · df/dt · 25'] });
    return { nodes, links, plant: true }; }
  /* rooftop / small ground / hybrid / off-grid */
  const E = ctl.lastE; if (!E) return null; const cab = id => E.cab.find(x => x.id === id), P = k => E.prot.find(x => x.k.indexOf(k) === 0), dc = cab('dc'), dm = cab('dcm'), ac = cab('ac'), bc = cab('bat');
  const fz = E.prot.find(x => /^(فيوز String|قاطع String)/.test(x.k)), brk = P('قاطع AC'), nstr = ctl.num('nstr') || 1;
  nodes.push({ id: 'tab', kind: 'table', ns, nStr: Math.min(4, nstr), hi: 0, sid: 'S1', title: 'المصفوفة (أول string S1)', lines: [nstr + ' string × ' + ns + ' لوح · ' + m.Pmax + ' W', 'S1: 🔴 يبدأ من اللوح 1 (+) ⚫ ويخلص باللوح ' + ns + ' (−)', 'Voc ' + Math.round(ns * m.Voc) + ' V · Isc ' + m.Isc + ' A'] });
  if (dc) links.push({ id: 'S1', kind: 'str', title: 'كابل String S1', lines: [dc.spec, r1(dc.L) + ' m × 2', 'Ib ' + r2(dc.Ireq) + ' A · Iz ' + r2(dc.Iz) + ' A · ΔV ' + r2(dc.dv) + '%', fz ? fz.k + ' ' + fz.spec : 'بدون فيوز (IEC 62548)'], tag: ((dc.spec.match(/[\d.]+ mm²/) || [''])[0]) + ' · ' + r1(dc.L) + ' m' });
  if (E.cb && dm) { nodes.push({ id: E.cb.boxes[0].id, kind: 'cb', nIn: E.cb.boxes[0].strs.length, fuse: fz ? ((fz.db && fz.db.In) || parseFloat(fz.spec) || 0) : 0, title: 'صندوق التجميع ' + E.cb.boxes[0].id, lines: [E.cb.boxes[0].strs.length + ' string · ' + (fz ? 'فيوز لكل string' : 'بدون فيوزات'), 'فاصل DC + SPD DC'] });
    links.push({ id: 'DCM', kind: 'dcm', title: 'كابل DC الرئيسي', lines: [dm.spec, r1(dm.Lmax) + ' m', 'Ib ' + r1(dm.Ireq) + ' A · Iz ' + r1(dm.Iz) + ' A · ΔV ' + r2(dm.dv) + '%'], tag: ((dm.spec.match(/[\d.]+ mm²/) || [''])[0]) }); }
  nodes.push({ id: 'INV', kind: 'room', nInv: ctl.num('nInv') || 1, big: false, title: 'غرفة الكهرباء · الانفيرتر ' + v.Pac + ' kW', lines: [nstr + ' string على ' + (v.nMPPT || '?') + ' MPPT', 'مفتاح DC + SPD DC', 'AC ' + r1(E.Iac) + ' A'] });
  if (ac) links.push({ id: 'AC', kind: 'ac', title: 'كابل الـ AC', lines: [ac.spec, r1(ac.L) + ' m', 'Ib ' + r1(ac.Ireq) + ' A · Iz ' + r1(ac.Iz) + ' A', brk ? brk.k + ': ' + brk.spec : ''], tag: ((ac.spec.match(/[\d.]+ mm²/) || [''])[0]) + ' · ' + r1(E.Iac) + ' A' });
  nodes.push({ id: 'BRD', kind: 'board', title: 'اللوحة الرئيسية', lines: [brk ? brk.k + ' ' + brk.spec.split('،')[0] : '', 'SPD AC Type 2 · مفتاح فصل قابل للقفل'] });
  const iR = nodes.findIndex(n => n.kind === 'room'); /* the battery hangs on the inverter's DC side (a branch off the room), the grid/meter stays on the AC side */
  if (!ctl.isOff()) { links.push({ id: 'MTR', kind: 'ac', title: 'للعداد', lines: [''], tag: '' }); nodes.push({ id: 'GRID', kind: 'meter', title: 'العداد ونقطة الربط', lines: ['حسب آلية الربط (EMRC)'] }); }
  if (bc) { links.push({ id: 'BAT', kind: 'dcm', from: iR, to: nodes.length, title: 'كابل البطارية ← مدخل DC البطارية بالانفيرتر', lines: [bc.spec, r1(bc.L) + ' m'], tag: ((bc.spec.match(/[\d.]+ mm²/) || [''])[0]) }); nodes.push({ id: 'BATN', kind: 'bat', branch: iR, title: 'البطاريات', lines: ['على جهة الـ DC للانفيرتر', 'حماية DC للبطارية قريبة منها'] }); }
  return { nodes, links, plant: false }; }
