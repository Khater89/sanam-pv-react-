/* Sanam PV — detailed wiring, conductor by conductor, for the 3D wiring view (components/Wiring3D.js).
   From the strings to the grid: every conductor (+ / −, L1 L2 L3 N PE, MV A B C) enters a terminal and leaves from the other side of each device:
   strings → combiner box (string terminals, gPV fuses on + and −, + and − busbars, DC SPD to the PE bar, DC load-break switch) → DC main
   → electrical room: DC protection (isolator per MPPT, SPD) → inverter (MPPT inputs, AC output) → AC board (breaker, RCD, SPD, CTs + meter, N and PE bars)
   → transformer (LV a b c → HV A B C) → RMU / switchgear (VCB, CTs, relays, busbars, VT, revenue meter) → grid. Built from the same design data as the cards
   (ctl.lastE for small systems, utility.plan() for plants). Pure data; the renderer only draws it.

   Spec: { title, sys, zones:[{ id, title }], panels:[{ id, zone, title, kind, card, els:[el] }], links:[{ a, b, types, n, lab, card, wall }] }
   el: { id, k (kind), pin:[pole], pout:[pole], par (tap beside the line, e.g. SPD / meter), lab, card:{ title, lines } }
   pole: 'type' or 'type#i' (e.g. '+#3' = + of string 3). Types: + − (PV DC), B+ B− (battery), L L1 L2 L3 N PE (LV AC), A B C (MV / HV phases).
   Wiring rule (series elements in order): a conductor type goes from an element's outputs to the next element that has that type at its inputs;
   n outputs → m inputs join by index i → ⌊i·m/n⌋ (strings onto a busbar or an MPPT), fewer → more split the same way. A tap (par) hangs on the outputs of
   the series element before it; its PE output goes to the panel's PE bar. A link joins panel a's last outputs of its types to panel b's first inputs. */

import { xsItems, linkXS } from './xsect';
import { busPick } from './busbar';

export const COND = { '+': '#dc2626', '-': '#1f2937', 'B+': '#dc2626', 'B-': '#1f2937', L: '#8b5a2b', L1: '#8b5a2b', L2: '#111827', L3: '#9ca3af', N: '#2563eb', PE: '#16a34a', A: '#8b5a2b', B: '#111827', C: '#9ca3af' };
export const COND_AR = { '+': 'موجب DC (أحمر)', '-': 'سالب DC (أسود)', 'B+': 'موجب البطارية', 'B-': 'سالب البطارية', L: 'الفاز L (بني)', L1: 'الفاز L1 (بني)', L2: 'الفاز L2 (أسود)', L3: 'الفاز L3 (رمادي)', N: 'النيوترال N (أزرق)', PE: 'الأرضي PE (أخضر/أصفر)', A: 'فاز الجهد المتوسط A (L1)', B: 'فاز الجهد المتوسط B (L2)', C: 'فاز الجهد المتوسط C (L3)' };
export const tOf = p => String(p).split('#')[0];
const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;
const S_MAX = 6; // strings drawn one by one in a box; the rest are written on it

/* the connections inside one panel: segs [{ a:[el, pole], b:[el, pole], t }], ins / outs per type: [[el, pole]] (where links land / leave) */
export function panelNet(P) { const E = P.els, segs = [], ins = {}, outs = {}, ser = E.map((e, i) => [e, i]).filter(([e]) => !e.par);
  const types = [...new Set(E.flatMap(e => (e.pin || []).concat(e.pout || [])).map(tOf))];
  const join = (A, B, t) => { const n = A.length, m = B.length; if (!n || !m) return; if (n >= m) A.forEach((a, i) => segs.push({ a, b: B[Math.floor(i * m / n)], t })); else B.forEach((b, j) => segs.push({ a: A[Math.floor(j * n / m)], b, t })); };
  types.forEach(t => { let prev = null, src = false; ser.forEach(([e, i]) => { const pi = (e.pin || []).filter(p => tOf(p) === t).map(p => [i, p]), po = (e.pout || []).filter(p => tOf(p) === t).map(p => [i, p]);
      if (pi.length) { if (prev) join(prev, pi, t); else ins[t] = pi; }
      /* sources side by side (several strings) add up; anything else hands its outputs on; a load / end (earth rod, grid) takes the conductor and gives nothing on */
      if (po.length) { prev = !pi.length && src && prev ? prev.concat(po) : po; src = !pi.length; } else if (pi.length) { prev = null; src = false; } });
    if (prev) outs[t] = prev; });
  /* taps: from the outputs of the series element before them (same types); their PE to the PE bar */
  E.forEach((e, i) => { if (!e.par) return; let j = i - 1; while (j >= 0 && E[j].par) j--; const src = j >= 0 ? E[j] : null, pe = E.findIndex(x => x.k === 'pebar');
    (e.pin || []).forEach(p => { const t = tOf(p), sp = src ? (src.pout || []).filter(q => tOf(q) === t) : []; if (sp.length) segs.push({ a: [j, sp[0]], b: [i, p], t, tap: true }); });
    (e.pout || []).filter(p => tOf(p) === 'PE').forEach(p => { if (pe >= 0) segs.push({ a: [i, p], b: [pe, 'PE'], t: 'PE', tap: true }); }); });
  return { segs, ins, outs }; }

/* the conductors of a link: [{ a:[el, pole], b:[el, pole], t }] (a in panel a, b in panel b) */
export function linkNet(L, Pa, Pb) { const A = panelNet(Pa), B = panelNet(Pb), out = [];
  (L.types || []).forEach(t => { const x = A.outs[t] || [], y = B.ins[t] || [], n = x.length, m = y.length; if (!n || !m) return;
    if (n >= m) x.forEach((p, i) => out.push({ a: p, b: y[Math.floor(i * m / n)], t })); else y.forEach((q, j) => out.push({ a: x[Math.floor(j * n / m)], b: q, t })); });
  return out; }

const pv = (ns, n) => Array.from({ length: n }, (_, k) => ['+#' + (k + 1), '-#' + (k + 1)]).flat();
const peBar = (lines) => ({ id: 'PE', k: 'pebar', pin: ['PE'], pout: ['PE'], lab: 'بار الأرضي PE', card: { title: 'بار التأريض (PE bar)', lines: ['نحاس مقصدر، كل موصلات الأرضي الأخضر/الأصفر بتنربط عليه ببراغي M8/M10 مع وردات', 'منه موصل التأريض الرئيسي للقضيب / شبكة التأريض'].concat(lines || []) } });
const acP = (ph3, n) => ph3 ? ['L1', 'L2', 'L3'].concat(n === false ? [] : ['N']) : ['L', 'N'];

/* ---------- small systems: rooftop / ground / hybrid / off-grid / pump (ctl.lastE) ---------- */
function small(ctl, E) { const m = ctl.mod() || {}, v = ctl.inv() || {}, c = ctl.lastC || {}, ns = ctl.num('ns') || 1, nstr = ctl.num('nstr') || 1, nInv = ctl.num('nInv') || 1, perM = Math.max(1, c.perMPPT || 1), st = ctl.stype ? ctl.stype() : 'grid';
  const ph3 = ctl.isOff && ctl.isOff() ? ctl.f.iPh === '3ph' : (ctl.subPh ? ctl.subPh() : '3ph') === '3ph', AC = acP(ph3), P = k => (E.prot || []).find(x => x.k.indexOf(k) === 0), cab = id => (E.cab || []).find(x => x.id === id);
  const fz = (E.prot || []).find(x => /^(فيوز String|قاطع String)/.test(x.k)), iso = P('مفتاح فصل DC'), spdD = P('مانعة صواعق DC'), brk = P('قاطع AC'), rcd = P('حماية تسرب'), spdA = P('مانعة صواعق AC'), bp = P('حماية البطارية'), cbP = P('صندوق تجميع'), earth = P('التأريض');
  const dc = cab('dc'), dm = cab('dcm'), ac = cab('ac'), bc = cab('bat'), hyb = ctl.hasBat ? !!ctl.hasBat() : st === 'hybrid' || st === 'offgrid', off = ctl.isOff && ctl.isOff(); // offgrid_nb / daytime pump: no battery
  const crd = (x, extra) => x ? { title: x.k, lines: [x.spec, x.ph ? 'الأقطاب: ' + x.ph : '', x.why || ''].concat(extra || []).filter(Boolean) } : null;
  const CB = E.cb && E.cb.boxes && E.cb.boxes.length ? E.cb.boxes[0] : null, nS = CB ? CB.strs.length : Math.min(nstr, nstr), sh = Math.min(S_MAX, nS), nMP = Math.max(1, Math.ceil(nS / perM));
  const panels = [], links = [], zones = [{ id: 'f', title: 'الألواح (الحقل / السطح)' }];
  const strCard = k => ({ title: 'String S' + k + ' · ' + ns + ' لوح بالسلسلة', lines: ['يبدأ من اللوح 1 (+) ويخلص باللوح ' + ns + ' (−): كل لوح موجبه بسالب اللي بعده بكونكتر MC4', 'Voc ' + Math.round(ns * (m.Voc || 0)) + ' V · Vmp ' + Math.round(ns * (m.Vmp || 0)) + ' V · Imp ' + (m.Imp || '—') + ' A · Isc ' + (m.Isc || '—') + ' A', 'الإطار المعدني لكل لوح بيتأرض على الهيكل (PE)'] });
  panels.push({ id: 'pv', zone: 'f', kind: 'field', title: CB ? 'Strings ' + CB.id + (nS > sh ? ' (أول ' + sh + ' من ' + nS + ')' : '') : 'Strings الانفيرتر 1' + (nS > sh ? ' (أول ' + sh + ' من ' + nS + ')' : ''),
    els: Array.from({ length: sh }, (_, k) => ({ id: 'S' + (k + 1), k: 'pvstr', pin: [], pout: ['+#' + (k + 1), '-#' + (k + 1)], lab: 'S' + (k + 1), ns, card: strCard(k + 1) })) });
  const strL = { lab: dc ? (dc.spec.match(/[\d.]+ mm²/) || [''])[0] + ' · ' + r1(dc.L) + ' m' : 'DC', card: crd(dc ? Object.assign({}, dc, { k: dc.k + ' — لكل string كابلين: + أحمر و − أسود' }) : null, ['ΔV ' + r2(dc ? dc.dv : 0) + '٪ · Iz ' + r1(dc ? dc.Iz : 0) + ' A ≥ Ib ' + r1(dc ? dc.Ireq : 0) + ' A', 'كل كابل بكونكتر MC4 ذكر/أنثى من نفس الماركة بطرف الـ String']) };
  const fuseEl = (n, where) => fz ? { id: 'F', k: 'fuse', pin: pv(ns, n), pout: pv(ns, n), lab: fz.spec.split('،')[0], card: crd(fz, ['فيوز على الموجب وفيوز على السالب لكل string (' + where + ')', 'حامل الفيوز بينفتح بس بعد ما تفصل مفتاح الـ DC: الفيوز ما بيقطع قوس DC تحت الحمل']) } : null;
  const spdDC = (lab) => ({ id: 'SPD', k: 'spd', par: true, pin: ['+', '-'], pout: ['PE'], lab: 'SPD DC', card: crd(spdD || { k: 'مانعة صواعق DC (SPD Type 2)', spec: 'Ucpv ≥ 1.2 × Voc' }, ['موصلة بين + والأرضي وبين − والأرضي (توصيلة Y)، ومخرجها الأخضر/الأصفر على بار الـ PE بأقصر طريق (< 0.5 m)', lab || '']) });
  if (CB) { zones.push({ id: 'cb', title: 'صندوق التجميع' });
    panels.push({ id: 'cb', zone: 'cb', kind: 'box', title: 'صندوق التجميع ' + CB.id + ' (' + nS + ' string)', card: crd(cbP),
      els: [{ id: 'T', k: 'term', pin: pv(ns, sh), pout: pv(ns, sh), lab: 'مداخل MC4', card: { title: 'مداخل الـ strings', lines: ['كل string داخل بكونكتر MC4 أو جلاند: الموجب على ترمنال +، السالب على ترمنال −', nS > sh ? 'بالرسمة أول ' + sh + ' string، الباقي (' + (nS - sh) + ') نفس التوصيل بالضبط' : ''] } },
        fuseEl(sh, 'داخل الصندوق'), { id: 'BB', k: 'bus', pin: pv(ns, sh), pout: ['+', '-'], lab: 'قضبان + و −', card: { title: 'قضيب الموجب وقضيب السالب', lines: ['كل الفيوزات الموجبة بتتجمع على قضيب + نحاس، والسالبة على قضيب −', 'التيار على القضيب = مجموع تيارات الـ strings = ' + nS + ' × ' + (m.Imp || '—') + ' A'] } },
        spdDC('بالصندوق عشان طول الكابل للانفيرتر > 10 m'), { id: 'SW', k: 'iso', pin: ['+', '-'], pout: ['+', '-'], lab: 'فاصل DC', card: { title: 'مفتاح فصل بالحمل DC (Load-break switch)', lines: ['قطبين: بيفصل + و − مع بعض، DC-PV2، IEC 60947-3', 'قبل ما تفتح أي فيوز افصل هالمفتاح'] } }, peBar()].filter(Boolean) });
    links.push(Object.assign({ a: 'pv', b: 'cb', types: ['+', '-'] }, strL));
    zones.push({ id: 'r', title: 'غرفة الكهرباء' });
    panels.push({ id: 'dcb', zone: 'r', kind: 'box', title: 'لوحة حماية DC (مدخل الانفيرتر)', els: [{ id: 'T', k: 'term', pin: ['+', '-'], pout: ['+', '-'], lab: 'مدخل DC رئيسي' }, iso ? { id: 'SW', k: 'iso', pin: ['+', '-'], pout: ['+', '-'], lab: 'DC SW 2P', card: crd(iso) } : null, peBar()].filter(Boolean) });
    links.push({ a: 'cb', b: 'dcb', types: ['+', '-', 'PE'], wall: true, lab: dm ? (dm.spec.match(/[\d.]+ mm²/) || [''])[0] + ' · ' + r1(dm.L) + ' m' : 'DC رئيسي', card: crd(dm, ['الموجب والسالب بكابلين منفصلين، والأرضي من بار الصندوق لبار اللوحة']) }); }
  else { zones.push({ id: 'r', title: 'غرفة الكهرباء' });
    panels.push({ id: 'dcb', zone: 'r', kind: 'box', title: 'لوحة حماية DC', card: { title: 'لوحة حماية DC جنب الانفيرتر', lines: ['كل string داخل على ترمنال + وترمنال −، بعدين ' + (fz ? 'فيوز على كل قطب، ' : '') + 'مفتاح فصل قطبين لكل MPPT، ومانعة صواعق DC على كل MPPT', perM > 1 ? perM + ' string بيتوازوا على كل MPPT' : 'كل string على MPPT لحاله'] },
      els: [{ id: 'T', k: 'term', pin: pv(ns, sh), pout: pv(ns, sh), lab: 'ترمنالات الـ strings', card: { title: 'ترمنالات الـ strings', lines: ['ترمنال + وترمنال − لكل string، ومرقمة S1 S2 …'] } }, fuseEl(sh, 'باللوحة'),
        { id: 'SW', k: 'iso', pin: pv(ns, Math.min(nMP, sh)), pout: pv(ns, Math.min(nMP, sh)), lab: 'DC SW 2P × ' + nMP, card: crd(iso || { k: 'مفتاح فصل DC', spec: 'مدمج بالانفيرتر' }, [perM > 1 ? 'الـ strings ' + perM + ' و ' + perM + ' بيتوازوا على مدخل المفتاح، وكل مفتاح لـ MPPT واحد' : '']) },
        spdDC(), peBar()].filter(Boolean) });
    links.push(Object.assign({ a: 'pv', b: 'dcb', types: ['+', '-'], wall: true }, strL)); }
  /* inverter */
  const mpIn = CB ? ['+', '-'] : pv(ns, Math.min(nMP, sh)), acOut = AC.slice();
  panels.push({ id: 'inv', zone: 'r', kind: 'dev', title: 'الانفيرتر ' + (ctl.optLabel ? (ctl.optLabel('invP') || '').split(' — ')[0] : '') + (nInv > 1 ? ' (1 من ' + nInv + ')' : ''),
    els: [{ id: 'INV', k: 'inv', pin: mpIn.concat(hyb ? ['B+', 'B-'] : []), pout: acOut, lab: 'INV ' + (v.Pac || '') + ' kW', card: { title: 'الانفيرتر ' + (v.Pac || '') + ' kW', lines: [
        'مداخل DC: ' + (CB ? 'مدخل واحد + و − من الكومباينر' : nMP + ' MPPT، كل واحد + و −'), hyb ? 'مدخل البطارية: B+ و B− بكونكترات الصانع أو براغي' : '',
        'جواته: MPPT ← قضيب DC ← جسر IGBT ← فلتر ← ريليه ربط (مزدوج) ← ترمنالات AC', 'مخرج AC: ' + acOut.join(' ') + ' + PE على براغي الترمنال الأخضر/الأصفر',
        'حماية مدمجة: مراقبة العزل Riso، RCMU للتسرب، anti-islanding (IEC 62116)', ac ? 'Iac ' + r1(ac.Ireq / 1.25 || 0) + ' A' : ''].filter(Boolean) } }, peBar(['الهيكل المعدني للانفيرتر بيتأرض هون'])] });
  links.push({ a: 'dcb', b: 'inv', types: ['+', '-'], lab: 'DC ' + (CB ? 'رئيسي' : 'لكل MPPT'), card: { title: 'من لوحة DC للانفيرتر', lines: ['كل MPPT: موجب أحمر على مدخل +، سالب أسود على مدخل − (كونكتر MC4 أو ترمنال)', 'نفس مقطع كابل الـ strings'] } });
  if (hyb) { zones.push({ id: 'bt', title: 'البطاريات' }); const nU = Math.ceil((ctl.num('bN') || 1) / nInv);
    panels.push({ id: 'bat', zone: 'r', kind: 'box', title: 'البطارية وحمايتها', els: [{ id: 'BAT', k: 'bat', pin: [], pout: ['B+', 'B-'], lab: 'بطارية + BMS', card: { title: 'البطارية', lines: [(ctl.num('bN') || 1) + ' وحدة × ' + (ctl.num('bK') || '') + ' kWh، ' + (ctl.num('bV') || '') + ' V', 'كابل الاتصال BMS (CAN/RS485) للانفيرتر مع كوابل القدرة'] } },
      nU > 1 ? { id: 'BB', k: 'bus', pin: ['B+', 'B-'], pout: ['B+', 'B-'], lab: 'قضبان B+ / B−', card: { title: 'قضبان تجميع البطاريات (DC)', lines: ['حوالي ' + nU + ' وحدة لكل انفيرتر بتتجمع على قضيب + وقضيب − نحاس، ولكل وحدة حمايتها'] } } : null,
      { id: 'BF', k: 'fuse', pin: ['B+', 'B-'], pout: ['B+', 'B-'], lab: bp ? bp.spec.split('،')[0] : 'حماية', card: crd(bp, ['على الموجب (وكمان السالب لو القاطع قطبين) أقرب ما يكون للبطارية']) }, peBar()].filter(Boolean) });
    links.push({ a: 'bat', b: 'inv', types: ['B+', 'B-'], lab: bc ? (bc.spec.match(/[\d.]+ mm²/) || [''])[0] + ' · ' + r1(bc.L) + ' m' : 'كابل البطارية', card: crd(bc) }); }
  /* AC board */
  const acEls = [{ id: 'T', k: 'term', pin: AC, pout: AC, lab: 'مدخل AC' }, brk ? { id: 'QF', k: /RCBO/.test(brk.k) ? 'rcbo' : /MCCB/.test(brk.spec + brk.k) ? 'mccb' : 'mcb', pin: AC, pout: AC, lab: brk.spec.split('،').slice(0, 2).join(' '), card: crd(brk, ['كل فاز ' + (ph3 ? 'والنيوترال ' : '') + 'بيدخل من فوق ويطلع من تحت: القاطع بيفصل كل الأقطاب مع بعض']) } : null,
    rcd ? { id: 'RCD', k: 'rcd', pin: AC, pout: AC, lab: 'RCD ' + (rcd.spec.match(/\d+ mA/) || [''])[0], card: crd(rcd, ['الفازات والنيوترال لازم يمروا كلهم فيه: بيقيس الفرق بين الداخل والراجع']) } : null,
    { id: 'BB', k: 'bus', pin: AC, pout: AC, lab: 'قضبان AC ' + (busPick(1.25 * nInv * (+E.Iac || 0))) + ' A', card: { title: 'قضبان التجميع AC (' + AC.join(' ') + ')', lines: ['مخارج ' + nInv + ' انفيرتر بتتجمع هون: 1.25 × ' + nInv + ' × ' + r1(+E.Iac || 0) + ' = ' + r1(1.25 * nInv * (+E.Iac || 0)) + ' A'] } },
    { id: 'SPD', k: 'spd', par: true, pin: AC, pout: ['PE'], lab: 'SPD AC', card: crd(spdA, ['كل فاز والنيوترال على مدخل، ومخرجها على بار الـ PE']) },
    { id: 'NB', k: 'nbar', pin: ['N'], pout: ['N'], lab: 'بار N' }, peBar(earth ? [earth.spec] : [])].filter(Boolean);
  zones.push({ id: 'g', title: off ? 'الأحمال' : 'العداد والشبكة' });
  panels.push({ id: 'acb', zone: 'r', kind: 'box', title: 'لوحة حماية AC', els: acEls });
  links.push({ a: 'inv', b: 'acb', types: AC.concat(['PE']), lab: ac ? (ac.spec.match(/\d×[\d.]+ mm²|[\d.]+ mm²/) || [''])[0] + ' · ' + r1(ac.L) + ' m' : 'AC', card: crd(ac, ['كل موصل على ترمناله: ' + AC.join('، ') + '، والأرضي PE']) });
  const MS = !off && ctl.f && ctl.f.mech ? (P('عداد') || null) : null;
  panels.push({ id: 'grid', zone: 'g', kind: off ? 'box' : 'grid', title: off ? 'لوحة الأحمال' : 'العداد ولوحة التوزيع الرئيسية', els: [off ? { id: 'LD', k: 'term', pin: AC, pout: AC, lab: 'قواطع الأحمال' } : { id: 'KWH', k: 'meter', pin: AC, pout: AC, lab: 'عداد ثنائي الاتجاه', card: crd(MS || { k: 'عداد ثنائي الاتجاه', spec: 'شركة التوزيع' }, ['الفازات والنيوترال بيمروا بالعداد (أو CT للتيارات الكبيرة)']) },
    { id: 'NET', k: off ? 'load' : 'grid', pin: AC, pout: [], lab: off ? 'الأحمال' : 'الشبكة', card: { title: off ? 'الأحمال' : 'شبكة شركة التوزيع', lines: [ph3 ? '3 فاز 400 V + N' : '1 فاز 230 V + N'] } }, peBar(), { id: 'ER', k: 'earth', pin: ['PE'], pout: [], lab: 'قضيب التأريض', card: { title: 'قضيب التأريض', lines: [earth ? earth.spec : 'مقاومة ≤ 10 Ω', 'موصل 16 mm² أخضر/أصفر من بار الـ PE'] } }] });
  links.push({ a: 'acb', b: 'grid', types: AC.concat(['PE']), lab: 'للتوزيع', card: { title: 'من لوحة الـ AC للعداد ولوحة التوزيع', lines: ['نفس مقطع كابل الـ AC أو أكبر'] } });
  return { title: 'التوصيلات بالتفصيل — ' + (CB ? 'strings ← صندوق تجميع ← ' : 'strings ← ') + 'انفيرتر ← لوحة AC ← ' + (off ? 'الأحمال' : 'الشبكة'), sys: st, zones, panels, links }; }

/* ---------- utility plant (utility.plan()) ---------- */
function plant(ctl, T) { const N = T.net, U = T.U, central = U.topo === 'central', m = ctl.mod() || {}, v = ctl.inv() || {}, ns = ctl.num('ns') || 1, fz = T.dcProt.fuse, lvb = T.lvb || {}, dev = id => (T.prot.devs || []).find(x => x.id === id);
  const host = N.eq.find(e => e.k === (central ? 'cb' : 'inv') && e.b === 0) || N.eq.find(e => e.k === (central ? 'cb' : 'inv')); if (!host) return null;
  const sc = N.cables.filter(q => q.k === 'str' && q.to.startsWith(host.id + ' ')), nS = sc.length, sh = Math.min(S_MAX, nS), s0 = sc[0] || {}; const mvKV = U.mvKV, off = T.off || null, hv = T.grid === 'hv132', LV = ['L1', 'L2', 'L3'], MV = ['A', 'B', 'C'];
  const zones = [{ id: 'f', title: 'الحقل: الطاولات والـ strings' }], panels = [], links = [], lc = q => q ? { cab: { A: q.A, np: q.np || 1, id: q.id }, lab: q.A + ' mm²' + (q.np > 1 ? ' ×' + q.np : '') + ' · ' + r1(q.L) + ' m', card: { title: 'كابل ' + q.id + ': ' + q.from + ' ← ' + q.to, lines: [q.type, 'Ib ' + r1(q.Ib) + ' A · Iz ' + r1(q.Iz) + ' A · ΔV ' + r2(q.dv) + '٪', q.prot || ''].filter(Boolean) } } : { lab: '', card: null };
  panels.push({ id: 'pv', zone: 'f', kind: 'field', title: 'Strings ' + host.id + (nS > sh ? ' (أول ' + sh + ' من ' + nS + ')' : ''), els: sc.slice(0, sh).map((q, k) => ({ id: q.id, k: 'pvstr', pin: [], pout: ['+#' + (k + 1), '-#' + (k + 1)], lab: q.id, ns, card: { title: 'String ' + q.id + ' (' + q.tl + ')', lines: [ns + ' لوح بالسلسلة: + من اللوح 1، − من اللوح ' + ns, 'Voc ' + Math.round(ns * (m.Voc || 0)) + ' V · Imp ' + m.Imp + ' A · Isc ' + m.Isc + ' A', 'رايح على ' + q.to] } })) });
  const sL = lc(s0); const spd = (t, lines) => ({ id: 'SPD', k: 'spd', par: true, pin: t, pout: ['PE'], lab: 'SPD', card: { title: 'مانعة صواعق', lines } });
  /* a string inverter in the container: the field box keeps one + / − bar pair per MPPT (GP pairs shown), each with its own switch and its own cable pair; a central inverter: one pair */
  const vc = !!T.vc, GP = vc ? Math.max(1, Math.ceil(sh / Math.max(1, T.spm))) : 1, PR = vc ? pv(ns, GP) : ['+', '-'], perM = vc ? ' لكل MPPT' : '';
  const lvPanel = () => panels.push({ id: 'lvb', zone: 'r', kind: 'box', title: 'لوحة تجميع AC (LV) ' + (central ? 'بالحاوية' : 'بالمحطة ' + (host.b + 1)), els: [
      { id: 'QF', k: 'mccb', pin: LV, pout: LV, lab: (lvb.outType || 'MCCB') + ' ' + lvb.mccb + ' A 3P', card: { title: (lvb.outType || 'MCCB') + ' ' + lvb.mccb + ' A لكل انفيرتر (' + lvb.nOut + ' مخرج)', lines: [(dev('MCCB') ? 'Ir ' + dev('MCCB').Ir + ' A · Ii ' + dev('MCCB').Ii + ' A' : ''), 'L1 L2 L3 من فوق، ومن تحت على القضبان'] } },
      { id: 'BB', k: 'bus', pin: LV, pout: LV, lab: 'قضبان ' + lvb.busT + '', card: { title: 'قضبان L1 L2 L3', lines: ['تيار ' + lvb.busT + '، Icw ' + lvb.Icw + ' kA', lvb.earth || ''] } },
      spd(LV, [lvb.spd || 'SPD Type 1+2']), { id: 'CT', k: 'ct', pin: LV, pout: LV, lab: 'CT', card: { title: 'محولات تيار CT على كل فاز', lines: [lvb.meter || ''] } },
      { id: 'PM', k: 'meter', par: true, pin: LV, pout: [], lab: 'محلل طاقة', card: { title: 'محلل الطاقة', lines: [lvb.meter || '', 'جهد من كل فاز (بفيوزات صغيرة) وتيار من الـ CTs'] } },
      { id: 'ACB', k: 'acb', pin: LV, pout: LV, lab: 'ACB ' + (dev('ACB') ? dev('ACB').In : '') + ' A', card: { title: dev('ACB') ? dev('ACB').name : 'ACB', lines: dev('ACB') ? ['Ir ' + dev('ACB').Ir + ' A · Isd ' + dev('ACB').Isd + ' A / ' + dev('ACB').tsd + ' s'] : [] } }, peBar([lvb.earth || ''])] });
  if (central) { zones.push({ id: 'cb', title: 'صندوق التجميع' });
    const dm = N.cables.find(q => q.id === 'DC-' + host.id), iv = dm && N.eq.find(e => e.k === 'inv' && dm.to.startsWith(e.id + ' '));
    panels.push({ id: 'cb', zone: 'cb', kind: 'box', title: 'صندوق التجميع ' + host.id + ' (' + nS + ' string)', card: { title: host.title, lines: host.lines }, els: [
      { id: 'T', k: 'term', pin: pv(ns, sh), pout: pv(ns, sh), lab: 'جلاندات + ترمنالات', card: { title: 'مداخل الـ strings', lines: ['كل string: كابل + وكابل − بجلاند M16 لكل كابل، على ترمنال مرقم', nS > sh ? 'بالرسمة ' + sh + '، الباقي ' + (nS - sh) + ' بنفس الترتيب' : ''] } },
      fz.need ? { id: 'F', k: 'fuse', pin: pv(ns, sh), pout: pv(ns, sh), lab: 'gPV ' + fz.In + ' A', card: { title: 'فيوزات gPV ' + fz.In + ' A على + و −', lines: [N.fhC ? N.fhC.fuse : '', fz.why || ''] } } : null,
      { id: 'BB', k: 'bus', grp: vc ? GP : 0, pin: pv(ns, sh), pout: PR, lab: 'قضبان + / −' + perM, card: { title: 'قضيب + وقضيب − (نحاس)' + perM, lines: vc ? ['كل ' + T.spm + ' string على زوج قضبان لحاله، لـ MPPT لحاله: ممنوع تنربط قضبان MPPT مع MPPT ثاني', 'تيار كل زوج = 1.25 × Isc × ' + T.spm + ' = ' + r1(dm ? dm.Ib / Math.max(1, dm.np) : 0) + ' A'] : ['كل الموجبات على قضيب +، كل السالبات على قضيب −', 'التيار = 1.25 × Isc × n = ' + r1(dm ? dm.Ib : 0) + ' A'] } },
      spd(['+', '-'], [T.dcProt.spd || 'SPD DC Type 2', 'من + للأرض ومن − للأرض، ومخرجها على بار الـ PE'].concat(vc ? ['قضبان كل MPPT معزولة عن غيرها، فلكل زوج قضبان موديول SPD لحاله' + ' (مرسومة وحدة كمثال)'] : [])),
      { id: 'SW', k: 'iso', pin: PR, pout: PR, lab: 'فاصل بالحمل DC' + perM, card: { title: 'فاصل بالحمل DC قطبين' + perM, lines: [N.fhC ? N.fhC.iso : '', 'IEC 60947-3، DC-PV2'] } }, peBar()].filter(Boolean) });
    links.push(Object.assign({ a: 'pv', b: 'cb', types: ['+', '-'] }, sL));
    zones.push({ id: 'r', title: 'غرفة الكهرباء (الحاوية)' });
    if (vc) panels.push({ id: 'dci', zone: 'r', kind: 'box', title: 'خزانة DC للانفيرتر ' + (iv ? iv.id : ''), els: [{ id: 'T', k: 'term', pin: PR, pout: PR, lab: 'مدخل ' + host.id },
      { id: 'SW', k: 'iso', pin: PR, pout: PR, lab: 'فاصل DC لكل MPPT', card: { title: 'فاصل DC قطبين لكل MPPT', lines: ['بتفصل MPPT لحاله من جوا الحاوية', 'ما في فيوز على الزوج: مصدر واحد على كل MPPT، فما في تيار راجع', 'IEC 60947-3، DC-PV2'] } }, spd(['+', '-'], ['SPD DC Type 2 ثانية جوا الحاوية، لأن الكابل من الصندوق أطول من 10 m']), peBar()] });
    else panels.push({ id: 'dci', zone: 'r', kind: 'box', title: 'خزانة مداخل DC للانفيرتر المركزي', els: [{ id: 'T', k: 'term', pin: ['+', '-'], pout: ['+', '-'], lab: 'مدخل ' + host.id },
      { id: 'F', k: 'fuse', pin: ['+', '-'], pout: ['+', '-'], lab: 'NH gPV', card: { title: 'فيوز NH gPV على + و − لكل مدخل DC', lines: [dm ? dm.prot : '', 'IEC 60269-6، IEC 62548 §7.3.5'] } },
      { id: 'BB', k: 'bus', pin: ['+', '-'], pout: ['+', '-'], lab: 'قضبان DC', card: { title: 'قضبان الـ DC داخل الانفيرتر', lines: ['كل الكومباينرات بتتجمع هون'] } }, peBar()] });
    links.push(Object.assign({ a: 'cb', b: 'dci', types: ['+', '-', 'PE'], wall: true }, lc(dm)));
    panels.push({ id: 'inv', zone: 'r', kind: 'dev', title: (vc ? 'انفيرتر ' : 'الانفيرتر المركزي ') + (iv ? iv.id : '') + (vc ? ' (جوا الحاوية)' : ''), els: [{ id: 'INV', k: 'inv', pin: PR, pout: LV, lab: 'INV ' + (v.Pac || '') + ' kW', card: { title: iv ? iv.title : 'الانفيرتر المركزي', lines: (iv ? iv.lines : []).concat([vc ? T.dcProt.imd || '' : 'مخرج AC: 3 فاز L1 L2 L3 بدون نيوترال (نظام IT على جهة الانفيرتر)']) } }, peBar()] });
    links.push({ a: 'dci', b: 'inv', types: ['+', '-'], lab: vc ? 'MC4' : 'قضبان', card: vc ? { title: 'من الخزانة لمداخل الـ MC4', lines: ['كل زوج بيتفرع على ' + T.spm + ' مدخل لنفس الـ MPPT، لأن كونكتر واحد ما بيحمل تيار الزوج كله'] } : { title: 'من قضبان الـ DC للمحوّل الداخلي', lines: ['قضبان نحاس داخل الخزانة'] } });
    lvPanel(); links.push({ a: 'inv', b: 'lvb', types: LV.concat(['PE']), lab: 'كابل على الحامل', card: { title: 'كابل AC جوا الحاوية', lines: ['من الانفيرتر على حامل الكوابل فوق الممر للقاطع تبعه بلوحة الـ LV'] } }); }
  else { const ac = N.cables.find(q => q.k === 'lv' && q.from === host.id);
    panels.push({ id: 'inv', zone: 'f', kind: 'dev', title: 'انفيرتر ' + host.id + ' (على الطاولة)', card: { title: host.title, lines: host.lines }, els: [
      { id: 'T', k: 'term', pin: pv(ns, sh), pout: pv(ns, sh), lab: 'مداخل MC4', card: { title: 'مداخل MC4 تحت الانفيرتر', lines: ['كل string: + بالمدخل الأحمر، − بالأسود', T.dcProt.strings_per_point + ' string على كل MPPT', fz.need ? '' : fz.why] } },
      { id: 'SW', k: 'iso', pin: pv(ns, Math.ceil(sh / Math.max(1, T.dcProt.strings_per_point))), pout: pv(ns, Math.ceil(sh / Math.max(1, T.dcProt.strings_per_point))), lab: 'DC switch مدمج', card: { title: 'مفتاح DC مدمج', lines: [T.dcProt.isolator] } },
      spd(['+', '-'], [T.dcProt.spd]), { id: 'INV', k: 'inv', pin: pv(ns, Math.ceil(sh / Math.max(1, T.dcProt.strings_per_point))), pout: LV, lab: 'INV ' + (v.Pac || '') + ' kW', card: { title: host.title, lines: host.lines.concat([T.dcProt.imd || '']) } }, peBar()] });
    links.push(Object.assign({ a: 'pv', b: 'inv', types: ['+', '-'] }, sL));
    zones.push({ id: 'r', title: 'المحطة: لوحة LV' }); lvPanel();
    links.push(Object.assign({ a: 'inv', b: 'lvb', types: LV.concat(['PE']), wall: true }, lc(ac))); }
  if (T.bat && T.bat.pcs) { const B = T.bat, P = B.pcs, Z = panels.find(p => p.id === 'lvb'), LP = ['L1', 'L2', 'L3']; if (Z) { /* containers behind grid-forming converters on the AC board */
    panels.push({ id: 'bat', zone: Z.zone, kind: 'box', title: 'حاويات البطاريات + محوّلات PCS', els: [{ id: 'BAT', k: 'bat', pin: [], pout: ['B+', 'B-'], lab: 'حاوية بطاريات + BMS', card: { title: 'حاويات البطاريات', lines: [B.n + ' حاوية بالمشروع كله، ' + Math.round(B.kWh) + ' kWh', B.V + ' V DC'] } },
      { id: 'PCS', k: 'inv', pin: ['B+', 'B-'], pout: LP.concat(['PE']), lab: 'PCS ' + P.kW + ' kW', card: { title: P.model, lines: [P.n + ' محوّل بالمشروع كله، كل واحد ' + P.kW + ' kW على ' + P.V + ' V', 'هو اللي بيبني الشبكة (Grid forming)، والانفيرترات الشمسية بتمشي عليه'] } }, peBar()] });
    links.push({ a: 'bat', b: 'lvb', types: LP.concat(['PE']), lab: 'كابل PCS', card: { title: 'كابل الـ PCS', lines: ['من كل محوّل PCS لقاطع خاص فيه على لوحة الـ AC'] } }); } }
  else if (T.bat) { const iv = panels.find(p => p.id === 'inv'), I = iv && iv.els.find(e => e.id === 'INV'), B = T.bat; if (I) { I.pin = I.pin.concat(['B+', 'B-']); /* the inverter's bank on its DC side, its units collected on + / − bars */
    panels.push({ id: 'bat', zone: iv.zone, kind: 'box', title: 'صندوق تجميع البطاريات (DC)', els: [{ id: 'BAT', k: 'bat', pin: [], pout: ['B+', 'B-'], lab: 'بطاريات + BMS', card: { title: 'البطاريات', lines: ['حوالي ' + r1(B.perInv) + ' وحدة لكل انفيرتر (' + B.n + ' بالمشروع كله، ' + Math.round(B.kWh) + ' kWh)', B.V + ' V DC'] } },
      { id: 'BB', k: 'bus', pin: ['B+', 'B-'], pout: ['B+', 'B-'], lab: 'قضبان B+ / B− ' + B.busT + '', card: { title: 'قضبان تجميع البطاريات', lines: ['كل الوحدات بتتجمع على قضيب + وقضيب −', 'التيار التصميمي ' + B.Ib + ' A'] } }, { id: 'BF', k: 'fuse', pin: ['B+', 'B-'], pout: ['B+', 'B-'], lab: 'فيوز DC', card: { title: 'حماية البطارية', lines: ['فيوز DC على + و − أقرب ما يكون للبطارية'] } }, peBar()] });
    links.push({ a: 'bat', b: 'inv', types: ['B+', 'B-'], lab: 'كابل البطارية', card: { title: 'كابل البطارية', lines: ['من صندوق تجميع البطاريات لمدخل البطارية بالانفيرتر'] } }); } }
  /* transformer → RMU → MV → main switchgear → grid */
  zones.push({ id: 'st', title: 'المحول والـ RMU' });
  const stEq = N.eq.find(e => e.k === 'st' && e.b === host.b) || N.eq.find(e => e.k === 'st'), trD = dev('TR');
  panels.push({ id: 'tr', zone: 'st', kind: 'out', title: 'محول ' + T.trKVA + ' kVA · ' + (U.vLV || 400) + ' V / ' + mvKV + ' kV', els: [{ id: 'TR', k: 'tr', pin: LV, pout: MV, lab: T.trKVA + ' kVA Dy11', card: { title: stEq ? stEq.title : 'المحول', lines: (stEq ? stEq.lines : []).concat(['جهة LV: a b c (و n نقطة النجمة مؤرضة)، جهة MV: A B C (دلتا)']) } }, peBar(['الخزان ونقطة النجمة على شبكة التأريض'])] });
  links.push({ a: 'lvb', b: 'tr', types: LV.concat(['PE']), lab: 'قضبان / كوابل LV', card: { title: 'من القاطع الرئيسي لبوشنغ الـ LV', lines: ['قضبان مغلفة أو كوابل مفردة متوازية لكل فاز'] } });
  const fd = N.cables.find(q => q.k === 'mv' && (q.bs || []).indexOf(host.b) >= 0) || N.cables.find(q => q.k === 'mv');
  panels.push({ id: 'rmu', zone: 'st', kind: 'mv', title: 'RMU ' + mvKV + ' kV', els: [{ id: 'VCB', k: 'vcb', pin: MV, pout: MV, lab: 'VCB للمحول', card: { title: 'قاطع vacuum لحماية المحول', lines: [trD ? trD.name + ': CT ' + trD.CT + ' · I> ' + trD.Is + ' A · ' + trD.curve + ' TMS ' + trD.tms + (trD.I50 ? ' · I>> ' + trD.I50 + ' A' : '') : ''] } },
    { id: 'CT', k: 'ct', pin: MV, pout: MV, lab: 'CT ' + (trD ? trD.CT : ''), card: { title: 'محولات التيار', lines: [trD ? trD.CT : ''] } }, { id: 'RL', k: 'relay', par: true, pin: MV, pout: [], lab: 'ريليه 50/51', card: { title: 'ريليه 50/51 50N/51N', lines: ['بياخد التيار من الـ CTs وبيفصل الـ VCB'] } },
    { id: 'BB', k: 'bus', pin: MV, pout: MV, lab: 'قضبان RMU' }, { id: 'LBS', k: 'iso', pin: MV, pout: MV, lab: 'LBS خط', card: { title: 'مفتاح الخط (Load-break) مدخل/مخرج الحلقة', lines: ['مع سكينة تأريض'] } }, peBar(['شاشات الكوابل ومقابض التأريض'])] });
  links.push({ a: 'tr', b: 'rmu', types: MV.concat(['PE']), lab: 'كوابل MV قصيرة', card: { title: 'من بوشنغ الـ MV للـ RMU', lines: ['3 كوابل مفردة A B C + شاشة مؤرضة'] } });
  zones.push({ id: 'ms', title: 'لوحة ' + mvKV + ' kV الرئيسية' }); const fdD = dev('FDR'), inD = dev('INC'), msw = N.eq.find(e => e.k === 'msw');
  panels.push({ id: 'msw', zone: 'ms', kind: 'mv', title: 'لوحة ' + mvKV + ' kV الرئيسية', card: msw ? { title: msw.title, lines: msw.lines } : null, els: [
    { id: 'FV', k: 'vcb', pin: MV, pout: MV, lab: 'VCB خط', card: { title: 'خلية الخط: قاطع vacuum', lines: [fdD ? fdD.name + ': CT ' + fdD.CT + ' · I> ' + fdD.Is + ' A · ' + fdD.curve + ' TMS ' + fdD.tms : ''] } },
    { id: 'BB', k: 'bus', pin: MV, pout: MV, lab: 'قضبان ' + mvKV + ' kV', card: { title: 'قضبان اللوحة', lines: [(N.cables.filter(q => q.k === 'mv').length) + ' خط داخل'] } },
    { id: 'CT', k: 'ct', pin: MV, pout: MV, lab: 'CT ' + (inD ? inD.CT : ''), card: { title: off ? 'CT مخرج الأحمال' : 'CT المدخل/الربط', lines: [inD ? inD.CT : '', off ? 'CT قياس لعداد المتابعة' : 'CT قياس كلاس 0.2S للعداد'] } },
    { id: 'VT', k: 'meter', par: true, pin: MV, pout: [], lab: 'VT + عداد', card: off ? { title: 'محولات الجهد VT وعداد المتابعة', lines: ['VT على كل فاز (للريليهات 27/59 و81 و51V)، وعداد طاقة داخلي للمتابعة: المشروع منفصل وما في بيع'] } : { title: 'محولات الجهد VT وعداد NEPCO', lines: ['VT على كل فاز، عداد ' + (hv ? '132' : mvKV) + ' kV كلاس 0.2S رئيسي + احتياطي'] } },
    { id: 'IV', k: 'vcb', pin: MV, pout: MV, lab: off ? 'VCB الأحمال' : 'VCB ربط', card: { title: inD ? inD.name : 'قاطع الربط', lines: msw ? msw.lines : [] } }, peBar()] });
  links.push(Object.assign({ a: 'rmu', b: 'msw', types: MV.concat(['PE']), wall: true }, lc(fd)));
  if (off) { zones.push({ id: 'g', title: 'أحمال المشروع (منفصل عن الشبكة)' }); /* no utility: step-down transformer → the site's own LV board */
    panels.push({ id: 'grid', zone: 'g', kind: 'out', title: 'محول الأحمال ' + mvKV + '/0.4 kV', els: [{ id: 'HT', k: 'tr', pin: MV, pout: LV, lab: mvKV + '/0.4 kV Dyn11', card: { title: 'محول تنزيل ' + mvKV + '/0.4 kV', lines: ['قدرته حسب أقصى حمل فعلي للمشروع', 'نقطة النجمة على الـ 0.4 kV مؤرضة (N)'] } }, { id: 'NET', k: 'load', pin: LV, pout: [], lab: 'الأحمال', card: { title: 'لوحة أحمال المشروع', lines: ['3 فاز 400 V'] } }, peBar()] });
    links.push({ a: 'msw', b: 'grid', types: MV.concat(['PE']), lab: 'للأحمال', card: { title: 'مخرج الأحمال', lines: ['من لوحة الـ ' + mvKV + ' kV لمحول الأحمال'] } }); }
  else { zones.push({ id: 'g', title: hv ? 'محطة 33/132 kV ← NEPCO' : 'نقطة الربط NEPCO' });
  panels.push({ id: 'grid', zone: 'g', kind: 'grid', title: hv ? 'محول رفع 33/132 kV ← NEPCO' : 'نقطة الربط ' + mvKV + ' kV', els: (hv ? [{ id: 'HT', k: 'tr', pin: MV, pout: MV, lab: '33/132 kV', card: { title: 'محول الرفع 33/132 kV', lines: ['YNd11، نقطة نجمة 132 مؤرضة'] } }, { id: 'HB', k: 'vcb', pin: MV, pout: MV, lab: 'قاطع 132 kV SF6', card: { title: 'خلية 132 kV', lines: ['قاطع SF6 + سكاكين فصل + CT/VT + مانعات صواعق'] } }] : [])
    .concat([{ id: 'NET', k: 'grid', pin: MV, pout: [], lab: 'NEPCO', card: { title: 'شبكة NEPCO', lines: [hv ? 'خط 132 kV' : 'خط ' + mvKV + ' kV', 'مسافة ' + (U.pocKm || '—') + ' km'] } }]) });
  links.push({ a: 'msw', b: 'grid', types: MV, lab: hv ? 'للمحول 132' : 'للشبكة', card: { title: 'المخرج', lines: [] } }); }
  return { title: 'التوصيلات بالتفصيل — ' + (central ? 'strings ← صندوق التجميع ← ' + (T.vc ? 'الانفيرتر' : 'الانفيرتر المركزي') + ' بالحاوية' : 'strings ← انفيرتر string ← لوحة LV') + ' ← محول ← RMU ← لوحة ' + mvKV + ' kV ← ' + (off ? 'أحمال المشروع' : hv ? '132 kV' : 'NEPCO'), sys: 'plant', zones, panels, links }; }

export function wiringSpec(ctl) { let S; try { const util = ctl.utilOn && ctl.utilOn() ? ctl.utilPlan() : null; if (util && util.net) S = plant(ctl, util);
  else { const E = ctl.lastE || (ctl.elecUpd && ctl.lastC ? ctl.elecUpd(ctl.lastC) : null); if (!E || !E.cab) return null; S = small(ctl, E); } } catch (e) { return { err: e.message }; }
  if (S) try { linkXS(S, xsItems(ctl)); } catch (e) { /* real sizes are extra: the wiring stays without them */ } return S; }

/* checks used by the tests: every link lands, no + meets −, every tap has a source, every conductor that leaves a panel arrives somewhere */
export function wiringCheck(S) { const P = Object.fromEntries(S.panels.map(p => [p.id, p])), bad = [];
  S.panels.forEach(p => { const n = panelNet(p); n.segs.forEach(s => { const a = tOf(s.a[1]), b = tOf(s.b[1]); if (a !== b && !(s.tap && b === 'PE')) bad.push(p.id + ': ' + s.a[1] + ' → ' + s.b[1]); });
    p.els.filter(e => e.par).forEach(e => { if (!n.segs.some(s => s.tap && s.b[0] === p.els.indexOf(e))) bad.push(p.id + ': tap ' + e.id + ' has no source'); }); });
  S.links.forEach(L => { if (!P[L.a] || !P[L.b]) { bad.push('link ' + L.a + '→' + L.b + ' missing panel'); return; } const w = linkNet(L, P[L.a], P[L.b]); if (!w.length) bad.push('link ' + L.a + '→' + L.b + ' carries nothing');
    w.forEach(x => { if (tOf(x.a[1]) !== tOf(x.b[1])) bad.push('link ' + L.a + '→' + L.b + ': ' + x.a[1] + ' → ' + x.b[1]); });
    (L.types || []).filter(t => t !== 'PE').forEach(t => { if (!w.some(x => x.t === t)) bad.push('link ' + L.a + '→' + L.b + ' lost ' + t); }); });
  return bad; }
