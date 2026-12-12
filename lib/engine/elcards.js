/* Sanam PV — spec cards for the electrical drawing of rooftop / small ground systems (3D click): every string cable, string input / fuse holder,
   combiner, inverter, protection board, AC and battery cable, from the electrical design (lib/engine/elec.js design → ctl.lastE) */
/* the spec card of every cable, protection point and device of a rooftop / small ground system, for a click in the 3D (same rules as the plant network):
   each string → its inverter MPPT (or its combiner input), with its cable, derated rating, voltage drop and protection */
export function elCards(ctl, E, Y) { try { const f2 = x => Math.round(x * 100) / 100, ns = ctl.num('ns') || 1, nstr = ctl.num('nstr') || 1, c = ctl.lastC || {}, perM = Math.max(1, c.perMPPT || 1), m = ctl.mod() || {}, v = ctl.inv() || {};
  const P = k => E.prot.find(x => x.k.indexOf(k) === 0), fz = E.prot.find(x => /^(فيوز String|قاطع String)/.test(x.k)), iso = P('مفتاح فصل DC'), spdD = P('مانعة صواعق DC'), brk = P('قاطع AC'), rcd = P('حماية تسرب'), spdA = P('مانعة صواعق AC'), bp = P('حماية البطارية'), cbP = P('صندوق تجميع');
  const cab = id => E.cab.find(x => x.id === id), dc = cab('dc'), dm = cab('dcm'), ac = cab('ac'), bc = cab('bat'), kd = x => x && x.der ? x.der.k : '—', sp = x => x ? x.k + ': ' + x.spec : '';
  const tabOf = []; if (Y && Y.tables) Y.tables.forEach(t => t.mods.forEach(q => { if (q.idx != null) tabOf[Math.floor(q.idx / ns)] = 'T' + t.id; }));
  const cbOf = []; if (E.cb) E.cb.boxes.forEach((b, i) => b.strs.forEach((k, j) => { cbOf[k] = [i, j + 1]; }));
  const invN = (ctl.optLabel('invP') || '').split(' — ')[0], nS = (E.routes || []).length;
  const nI0 = ctl.num('nInv') || 1, at = k => { const i = Math.floor(k / nstr), mp = Math.floor((k % nstr) / perM) + 1, b = cbOf[k]; return { i, mp, txt: b ? E.cb.boxes[b[0]].id + ' مدخل ' + b[1] : i < nI0 ? 'INV' + (i + 1) + ' MPPT' + mp : '— (أكثر من strings التصميم: شغّل الفحص)' }; };
  const noFuse = 'بدون فيوز: ' + perM + ' string على كل MPPT (التيار العكسي ≤ تحمّل اللوح، IEC 62548)';
  const str = (E.routes || []).map((r, k) => { const L = E.cb && E.cb.lenStr ? E.cb.lenStr[k] : r.L, dv = dc && dc.Lmax ? dc.dv * L / dc.Lmax : 0, a = at(k);
    return { title: 'كابل String S' + (k + 1), lines: ['من: String S' + (k + 1) + ' (الطاولة ' + (tabOf[k] || '—') + ')، ' + ns + ' لوح', 'لـ: ' + a.txt, 'النوع: ' + (dc ? dc.spec : ''), 'الطول: ' + f2(L) + ' m (كابل + وكابل −)',
      dc ? 'تيار التصميم Ib: ' + f2(dc.Ireq) + ' A · التحمّل بعد التخفيض Iz: ' + f2(dc.Iz) + ' A (معامل ' + kd(dc) + ') ' + (dc.Iz >= dc.Ireq ? '✓' : '⚠') : '', 'هبوط الجهد ≈ ' + f2(dv) + '٪', 'الحماية: ' + (fz ? fz.k + ' ' + fz.spec.split('،')[0] + (E.cb ? ' بالصندوق' : '') : noFuse)].filter(Boolean) }; });
  const inp = (E.routes || []).map((r, k) => { const a = at(k), b = cbOf[k]; return { title: (fz ? 'حامل فيوز · ' : 'مدخل DC · ') + a.txt + ' ← S' + (k + 1),
    lines: ['String S' + (k + 1) + ' من الطاولة ' + (tabOf[k] || '—') + ' · Voc(STC) ' + Math.round(ns * (m.Voc || 0)) + ' V · Isc ' + f2(m.Isc || 0) + ' A', fz ? fz.k + ': ' + fz.spec + ' (على + و −)' : noFuse,
      b ? 'الصندوق: ' + (cbP ? cbP.spec.split('،').slice(0, 3).join('،') : '') : iso ? iso.k + ': ' + iso.spec.split('،').slice(0, 2).join('،') + ' (واحد لكل MPPT)' : '', 'الكونكتر: MC4 (+ / −) من نفس الصانع والنوع (IEC 62852)'].filter(Boolean) }; });
  const nI = ctl.num('nInv') || 1, inv = { title: 'الانفيرتر · ' + nI + ' × ' + invN, lines: [nI + ' × ' + (v.Pac || '') + ' kW · ' + (v.nMPPT || '?') + ' MPPT · ' + nstr + ' string لكل انفيرتر (' + perM + ' لكل MPPT)', sp(iso), sp(spdD), sp(brk), rcd ? sp(rcd) : ''].filter(Boolean) };
  const cards = { str, inp, inv, nS,
    dcb: { title: 'لوحة الحماية DC', lines: [sp(iso), sp(spdD), fz && !E.cb ? sp(fz) : noFuse.replace('بدون فيوز', 'فيوزات الـ String')].filter(Boolean) },
    acb: { title: 'لوحة الحماية AC', lines: [sp(brk), rcd ? sp(rcd) : '', sp(spdA), sp(P('مفتاح فصل رئيسي'))].filter(Boolean) },
    ac: ac ? { title: 'كابل AC', lines: ['من: الانفيرتر', 'لـ: اللوحة الرئيسية (الأحمال)', 'النوع: ' + ac.spec + ' × ' + nI, 'الطول: ' + f2(ac.L) + ' m', 'تيار التصميم Ib: ' + f2(ac.Ireq) + ' A · Iz بعد التخفيض: ' + f2(ac.Iz) + ' A (معامل ' + kd(ac) + ') ' + (ac.Iz >= ac.Ireq ? '✓' : '⚠'), 'هبوط الجهد: ' + f2(ac.dv) + '٪', 'الحماية: ' + (brk ? brk.k + ' ' + brk.spec.split('،')[0] : '') + (rcd ? ' + ' + rcd.k.replace('حماية تسرب — ', '') : '')] } : null,
    dcT: dc ? { title: 'خطوط الـ DC للغرفة', lines: [(E.dcRuns || nS * 2) + ' خط ' + (E.cb && dm ? dm.spec : dc.spec), 'أطول string ' + f2(dc.Lmax) + ' m · هبوط ' + f2(dc.dv) + '٪', 'تيار Ib ' + f2((E.cb && dm ? dm : dc).Ireq) + ' A · Iz ' + f2((E.cb && dm ? dm : dc).Iz) + ' A (معامل ' + kd(E.cb && dm ? dm : dc) + ')', 'الحماية: ' + (iso ? iso.k + ' ' + iso.spec.split('،')[0] : '') + ' + ' + (spdD ? 'SPD DC' : '')] } : null,
    cb: E.cb ? E.cb.boxes.map(b => ({ title: 'صندوق تجميع ' + b.id + ' · ' + b.strs.length + ' string', lines: ['المداخل: S' + b.strs.map(k => k + 1).join('، S'), cbP ? cbP.spec : '', fz ? sp(fz) + ' × ' + b.strs.length * 2 : noFuse, 'الخرج: ' + b.outs + ' زوج ' + (dm ? dm.spec.split('،')[0] : '') + ' للانفيرتر، ' + f2(b.L) + ' m'].filter(Boolean) })) : null,
    bat: bc ? { title: 'البطاريات وكابلها', lines: ['كابل: ' + bc.spec + ' · ' + f2(bc.L) + ' m', 'Ib ' + f2(bc.Ireq) + ' A · Iz ' + f2(bc.Iz) + ' A · هبوط ' + f2(bc.dv) + '٪', bp ? sp(bp) : ''].filter(Boolean) } : null,
    load: { title: 'اللوحة الرئيسية (الأحمال)', lines: [sp(brk) ? 'وصول كابل الـ AC من الانفيرتر: ' + (ac ? ac.spec.split('،')[0] : '') : '', sp(spdA), sp(P('مفتاح فصل رئيسي'))].filter(Boolean) },
    earth: { title: 'التأريض', lines: [sp(P('التأريض'))] } };
  return cards; } catch (e) { return null; } }
