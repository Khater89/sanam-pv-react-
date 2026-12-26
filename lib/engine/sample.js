/* Sanam PV — the worked example of the execution report: one complete table (all its strings) followed from the module to the grid connection point,
   every current, size, quantity and protection with the equation and the numbers put in (the same rules the design used).
   Utility plants: module → string → table → block → string cable → inverter (MPPT) → AC cable → LV board → transformer → MV feeder → 33 kV switchgear → grid.
   Other systems: module → string → string cable (→ combiner) → inverter → AC cable and protection → main board → meters / grid (and the battery).
   Each step carries data-loc (its place in the drawing: world points) so a click in the report shows it in the 3D. */
import S from './pv-system';
import { exTable, splitNote } from './extable';
import { CURVES, tRelay, smallCoord } from './protco';

const RHO_CU = 0.0214; // Ω·mm²/m at ~60–70 °C (same as lib/engine/utility.js / elec.js)
const MVR = [[50, 0.825], [70, 0.568], [95, 0.411], [120, 0.325], [150, 0.265], [185, 0.211], [240, 0.166], [300, 0.13], [400, 0.102], [500, 0.08], [630, 0.064]], MVX = [[50, 0.145], [70, 0.136], [95, 0.129], [120, 0.124], [150, 0.121], [185, 0.117], [240, 0.112], [300, 0.109], [400, 0.105], [500, 0.101], [630, 0.098]];
const lk = (T, A) => (T.find(r => r[0] >= A) || T[T.length - 1])[1];
const BUS = [630, 1250, 2000, 2500, 3150, 4000];

export function sampleChain(ctl, H) {
  const esc = H.esc, f = (x, d) => x == null || !isFinite(x) ? '—' : (Math.round(x * Math.pow(10, d == null ? 2 : d)) / Math.pow(10, d == null ? 2 : d)).toLocaleString('en-US');
  const c = ctl.lastC, m = ctl.mod() || {}, v = ctl.inv() || {}, ns = ctl.num('ns') || 1, nstr = ctl.num('nstr') || 1, nInv = ctl.num('nInv') || 1, T = ctl.T ? ctl.T() : { tMin: -5 };
  if (!c || !m.Isc || !v.Pac) return '';
  const U = ctl.utilOn && ctl.utilOn() ? ctl.utilPlan() : null, E = ctl.lastE;
  const loc = (title, pts, y) => pts && pts.length ? ' data-loc="' + esc(JSON.stringify({ t: title, pts: pts.map(p => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]), y })) + '"' : '';
  const row = (k, eq, res, ok) => '<tr><td><b>' + k + '</b></td><td class="x-eq" dir="auto">' + eq + '</td><td><b>' + res + '</b>' + (ok == null ? '' : ok ? ' ✓' : ' ⚠') + '</td></tr>';
  const step = (n, title, rows, lc, txt) => '<div class="x-step"' + lc + '><h4>' + n + ' · ' + title + (lc ? ' <span class="x-loc">📍 وين بالرسمة</span>' : '') + '</h4>' + (txt ? '<div class="mute">' + txt + '</div>' : '') +
    '<table><thead><tr><th>الكمية</th><th>المعادلة بالأرقام</th><th>النتيجة</th></tr></thead><tbody>' + rows.filter(Boolean).join('') + '</tbody></table></div>';
  /* relay rows of the worked example: CT, pickup, TMS from the grading, I>> — each with its equation (lib/engine/protco.js) */
  const relRows = (P, id, In) => { const d = P && P.devs.find(x => x.id === id); if (!d) return []; const C = CURVES[d.curve], ck = P.chk.filter(c => id === 'TR' ? /المحول/.test(c.k) && !/الخط/.test(c.k) : id === 'FDR' ? /الخط/.test(c.k) : /المدخل/.test(c.k));
    return [row('ريليه ' + id + ': CT', 'CT ≥ 1.25 × I = 1.25 × ' + f(In, 1) + ' = ' + f(1.25 * In, 1) + ' A', d.CT),
      row('I> (51)', 'Is ≥ 1.2 × I = 1.2 × ' + f(In, 1) + ' → خطوات 0.05 × CT', f(d.Is, 0) + ' A'),
      row('TMS', 't = TMS × ' + C.k + ' / ((I/Is)^' + C.a + ' − 1)، TMS من الفرق ' + P.cti + ' s مع الحماية تحت', d.tms + ' (' + d.curve + ')'),
      row('I>> (50)', d.I50 ? 'max(1.3 × Ik,LV بجهة الـ MV = ' + f(1.3 * P.Ik.thr, 0) + '، 1.1 × إنرش ' + f(1.1 * P.Ik.inr, 0) + ') A' : 'مطفي: التمييز بالزمن على طول الخط', d.I50 ? f(d.I50, 0) + ' A / ' + d.t50 + ' s' : 'OFF')]
      .concat(ck.map(c => row(esc(c.k), esc(c.eq), esc(c.res), c.ok))); };
  const XT = exTable(ctl), /* the same table the 3D chain shows: every string of it, from its two ends to its own input */
    strRows = () => XT.strs.map(s => row(s.id, esc(s.id + ' → ' + s.to) + (splitNote(s) ? ' (' + esc(splitNote(s)) + ')' : ''), (s.A ? s.A + ' mm² · ' : '') + f(s.L, 1) + ' m × 2' + (s.dv != null ? ' · ΔV ' + f(s.dv, 2) + ' %' : '')));
  const out = []; let n = 0;
  /* ---------- module and string (every system) ---------- */
  /* same limits as the design check (pv-system.js): Vmax = min(inverter, system ceiling); MPPT current at Isc corrected to 70 °C */
  const vLim = Math.min(v.Vmax || Infinity, T.vSysMax || S.DESIGN_T.vSysMax || Infinity), iscH = m.Isc * (1 + (m.alphaIsc || 0) / 100 * (70 - 25)), iLim = v.IscMPPT || v.ImaxMPPT;
  const iscEq = Np => 'Np × Isc(70°C) = ' + Np + ' × ' + m.Isc + ' × (1 + ' + (m.alphaIsc || 0) + '/100 × 45)';
  const vocC = S.vocAt(m, T.tMin) * ns, vmpH = c.V && c.V.vmpHot, Pstr = ns * m.Pmax;
  out.push(step(++n, 'اللوح', [row('القدرة', 'Pmax (datasheet, STC)', m.Pmax + ' W'), row('جهد الدارة المفتوحة', 'Voc', m.Voc + ' V'), row('جهد أقصى قدرة', 'Vmp', m.Vmp + ' V'),
    row('تيار القصر', 'Isc', m.Isc + ' A'), row('تيار أقصى قدرة', 'Imp', m.Imp + ' A'), row('معامل حرارة الجهد', 'β(Voc)', m.betaVoc + ' %/°C')], '', 'من داتا شيت اللوح المختار بالمشروع'));
  out.push(step(++n, 'السترينغ (String)', [row('عدد الألواح', 'ns', ns + ' لوح على التوالي'), row('القدرة', 'ns × Pmax = ' + ns + ' × ' + m.Pmax, f(Pstr / 1000, 2) + ' kW'),
    row('أعلى جهد (أبرد صبح ' + T.tMin + '°C)', 'ns × Voc × (1 + β/100 × (Tmin − 25)) = ' + ns + ' × ' + m.Voc + ' × (1 + ' + m.betaVoc + '/100 × (' + T.tMin + ' − 25))', f(vocC, 0) + ' V ≤ ' + (isFinite(vLim) ? vLim : '—') + ' V (أقل من حد الانفيرتر ' + (v.Vmax || '—') + ' V وحد النظام ' + (T.vSysMax || S.DESIGN_T.vSysMax) + ' V)', !isFinite(vLim) || vocC <= vLim),
    vmpH ? row('أقل جهد تشغيل (صيف)', 'ns × Vmp(Tcell,max)', f(vmpH, 0) + ' V ≥ ' + (v.VmppMin || '—') + ' V (أقل MPPT)', !v.VmppMin || vmpH >= v.VmppMin) : '',
    row('التيار', 'Imp (تشغيل) · Isc (قصر)', m.Imp + ' A · ' + m.Isc + ' A')], '', 'IEC 62548: أعلى جهد على أبرد حرارة، وأقل جهد على أعلى حرارة خلية'));
  if (U && U.net) { /* ---------- utility plant ---------- */
    const N = U.net, central = U.U.topo === 'central', host = XT && N.eq.find(e => e.id === XT.hosts[0]);
    const sc = host && N.cables.filter(q => q.k === 'str' && q.to.startsWith(host.id + ' ')), s0 = sc && XT.strs.find(s => s.host === host.id).cable; if (!s0) return out.join('');
    const tb = XT.tab, cS = U.cables.find(q => q.id === 'string'), fz = U.dcProt.fuse, D = s0.pts;
    if (tb) { const ca = Math.cos(tb.a || 0), sa = Math.sin(tb.a || 0);
      out.push(step(++n, 'الطاولة ' + tb.lab + ' (بالبلوك ' + (tb.b + 1) + ')', [row('الألواح', tb.ss.length + ' string × ' + ns, tb.nm + ' لوح · ' + f(tb.nm * m.Pmax / 1000, 2) + ' kWp'),
        row('ترتيب التركيب', 'B' + (tb.b + 1) + ' → T' + String(tb.n).padStart(2, '0'), tb.n + ' بالبلوك، ' + tb.ord + ' من ' + N.nTab + ' بالمحطة'), row('الطول', 'من الرسمة', f(tb.len, 1) + ' m'),
        row('السترينغات', 'كل سترينغ على الطاولة نفسها', tb.ss.map(z => 'S' + z[0] + ' → ' + z[1] + (central ? ' مدخل ' : ' MPPT') + z[2]).join(' · ')),
        row('التيار الخارج من الطاولة', tb.ss.length + ' × Imp = ' + tb.ss.length + ' × ' + m.Imp + ' (كل سترينغ بكابله لحاله)', f(tb.ss.length * m.Imp, 1) + ' A تشغيل · ' + f(tb.ss.length * m.Isc, 1) + ' A قصر')],
        loc('الطاولة ' + tb.lab, [[tb.p[0] - ca * tb.len / 2, tb.p[1] - sa * tb.len / 2], [tb.p[0] + ca * tb.len / 2, tb.p[1] + sa * tb.len / 2]], 2))); }
    out.push(step(++n, 'كوابل كل سترينغات الطاولة ' + XT.lab, strRows(), loc('الطاولة ' + XT.lab, [XT.tab.p], 2), 'كل سترينغ على الطاولة إله كابلين لحاله (+ و −) من طرفيه لمدخله. الحساب بالتفصيل لواحد منهم تحت، والباقي بنفس المعادلات بطوله هو.'));
    const der = cS && cS.der, Iz0 = cS ? cS.IzTab : null;
    out.push(step(++n, 'كابل السترينغ ' + s0.id + ' → ' + s0.to, [row('المقطع', 'H1Z2Z2-K (EN 50618)', s0.A + ' mm² Cu، كابل + وكابل −'), row('الطول', 'من طرف الطاولة بالممر للانفيرتر + 2 m', f(s0.L, 1) + ' m × 2 = ' + f(2 * s0.L, 1) + ' m'),
      row('تيار التصميم', 'Ib = 1.25 × Isc = 1.25 × ' + m.Isc, f(s0.Ib, 2) + ' A'),
      row('التحمّل بعد التخفيض', 'Iz = Iz0 × k = ' + Iz0 + ' × ' + (der ? der.parts.map(p => p.v).join(' × ') : s0.kd), f(s0.Iz, 2) + ' A ≥ Ib', s0.Iz >= s0.Ib),
      der ? row('معامل التخفيض', der.parts.map(p => esc(p.k) + ' ' + p.v).join(' · '), 'k = ' + der.k) : '',
      row('هبوط الجهد', 'ΔV% = 2·L·Imp·ρ / (A·Vmp,str) × 100 = 2 × ' + f(s0.L, 1) + ' × ' + m.Imp + ' × ' + RHO_CU + ' / (' + s0.A + ' × ' + f(ns * m.Vmp, 0) + ') × 100', f(s0.dv, 2) + ' % ≤ 1 %', s0.dv <= 1),
      row('الحماية (فيوز السترينغ)', '(Np − 1) × 1.25·Isc = (' + fz.Np + ' − 1) × ' + fz.IscMax + ' = ' + fz.rev + ' A vs فيوز اللوح ' + fz.fuseMax + ' A', fz.need ? 'فيوز gPV ' + fz.In + ' A على + و − (1.5–2.4 × Isc)' : 'ما بيلزم فيوز', fz.ok)],
      loc('كابل ' + s0.id, D, 0.3), 'IEC 62548 §7.3 (الفيوز) · IEC 60364-5-52 (التخفيض) · EN 50618 (الكابل)'));
    const nH = sc.length, Pdc = nH * Pstr;
    if (central) { const dm = N.cables.find(q => q.id === 'DC-' + host.id);
      out.push(step(++n, 'صندوق التجميع ' + host.id, [row('المداخل', nH + ' string', fz.need ? 'فيوز gPV ' + fz.In + ' A لكل string على + و −' : 'بدون فيوز: ' + fz.Np + ' string بس على نفس القضبان'), row('تيار الخرج', 'Ib = 1.25 × Isc × n = 1.25 × ' + m.Isc + ' × ' + nH, f(1.25 * m.Isc * nH, 0) + ' A'),
        dm ? row('كابل DC الرئيسي', dm.type, f(dm.L, 0) + ' m · Iz ' + f(dm.Iz, 0) + ' A (k ' + dm.kd + ') · ΔV ' + f(dm.dv, 2) + ' %', dm.Iz >= dm.Ib) : ''], loc(host.title, dm ? dm.pts : [host.p], 1)));
      const iv = dm && N.eq.find(e => e.k === 'inv' && dm.to.startsWith(e.id + ' '));
      if (iv) out.push(step(++n, 'الانفيرتر ' + iv.id + ' بغرفة الكهرباء', [row('مكانه', 'داخل غرفة الكهرباء ' + (iv.b + 1) + ' (بجانب المحول)', esc(dm.to)),
        row('مدخل الـ DC', 'كابل ' + dm.id + ' من ' + host.id + ' بيدخل لخزانة الـ DC تحت الانفيرتر', f(dm.Ib, 0) + ' A ← ' + (U.vc ? 'فاصل DC لكل MPPT + SPD' : 'فيوز gPV NH ≥ Ib على + و −')),
        row('كل مداخله', 'صندوق تجميع لكل مدخل DC', esc(iv.lines[0])), row('خرج الـ AC', 'للوحة الـ LV بنفس الغرفة', esc(iv.lines[iv.lines.length - 1]))], loc(iv.title, [iv.p], 1), 'الانفيرتر جوّا الغرفة (حرارة وغبار أقل)، وصناديق التجميع بالحقل'));
      const li = U.cables.find(q => q.id === 'lv_in'); if (li && iv) { const Iac = v.Pac * 1000 / (Math.sqrt(3) * U.U.vLV * U.U.pf);
        out.push(step(++n, 'كابل الـ AC جوا الحاوية: ' + iv.id + ' → لوحة الـ LV', [row('تيار التصميم', 'Ib = 1.25 × Pac / (√3 × V × PF) = 1.25 × ' + v.Pac + '000 / (√3 × ' + U.U.vLV + ' × ' + U.U.pf + ')', f(1.25 * Iac, 1) + ' A'), row('المقطع', li.type, li.np > 1 ? li.np + ' كابل بالتوازي' : 'كابل واحد'),
          row('التحمّل بعد التخفيض', 'Iz = Iz0 × k × n = ' + f(li.IzTab, 0) + ' × ' + li.der.k + ' × ' + li.np, f(li.Iz, 0) + ' A ≥ ' + f(1.25 * Iac, 0) + ' A', li.Iz >= 1.25 * Iac - 0.5), row('الطول', 'على حامل الكوابل فوق الممر (أبعد انفيرتر)', f(li.Lmax, 0) + ' m'),
          row('الحماية', 'In ≥ 1.25 × Iac', (U.lvb.outType || 'MCCB') + ' ' + U.lvb.mccb + ' A بلوحة الـ LV')], loc(iv.title, [iv.p], 1), 'IEC 60364-5-52 · IEC 60947-2')); }
    } else {
      const Np = fz.Np, ac = N.cables.find(q => q.id === 'AC-' + host.id), Iac = v.Pac * 1000 / (Math.sqrt(3) * U.U.vLV * U.U.pf), lv = U.cables.find(q => q.id === 'lv_ac');
      out.push(step(++n, 'الانفيرتر ' + host.id + ' (جهة الـ DC)', [row('السترينغات', nH + ' string على ' + Math.min(v.nMPPT || nH, nH) + ' MPPT', Np + ' string لكل MPPT'),
        row('تيار الـ MPPT', iscEq(Np), f(Np * iscH, 2) + ' A ≤ ' + (iLim || '—') + ' A', !iLim || Np * iscH <= iLim + 1e-9),
        row('التيار الداخل كله', nH + ' × Imp = ' + nH + ' × ' + m.Imp, f(nH * m.Imp, 1) + ' A'), row('قدرة الـ DC', nH + ' × ' + f(Pstr / 1000, 2) + ' kW', f(Pdc / 1000, 1) + ' kWp · DC/AC = ' + f(Pdc / 1000 / v.Pac, 2)),
        row('القدرة بالموقع', 'Pac × kT × kAlt = ' + v.Pac + ' × ' + U.invD.kT + ' × ' + U.invD.kA, f(U.invD.PacSite, 1) + ' kW على ' + U.invD.tAmb + '°C')], loc(host.title, [host.p], 1), 'الحمايات: مفتاح DC مدمج، SPD DC Type 2، مراقبة العزل (IEC 62109)'));
      if (ac) { const Iz0a = ac.Iz / (ac.kd * ac.np);
        out.push(step(++n, 'كابل الـ AC ' + ac.id + ' → ' + ac.to, [row('تيار الخرج', 'Iac = Pac / (√3 × V × PF) = ' + v.Pac + '000 / (√3 × ' + U.U.vLV + ' × ' + U.U.pf + ')', f(Iac, 1) + ' A'),
          row('تيار التصميم', 'Ib = 1.25 × Iac', f(1.25 * Iac, 1) + ' A'), row('المقطع', ac.type, ac.np > 1 ? ac.np + ' كابل بالتوازي' : 'كابل واحد'), row('الطول', 'الممر ثم الطريق لمحطة البلوك + 5 m', f(ac.L, 0) + ' m'),
          row('التحمّل بعد التخفيض', 'Iz = Iz0 × k × n = ' + f(Iz0a, 0) + ' × ' + ac.kd + ' × ' + ac.np, f(ac.Iz, 0) + ' A ≥ ' + f(1.25 * Iac, 0) + ' A', ac.Iz >= 1.25 * Iac - 0.5),
          lv && lv.der && lv.der.parts ? row('معامل التخفيض', lv.der.parts.map(p => esc(p.k) + ' ' + p.v).join(' · '), 'k = ' + lv.der.k) : '',
          row('هبوط الجهد', 'ΔV% = √3·L·(I/n)·ρ·cosφ / (A·V) × 100 = √3 × ' + f(ac.L, 0) + ' × ' + f(Iac / ac.np, 1) + ' × ' + RHO_CU + ' × ' + U.U.pf + ' / (' + ac.A + ' × ' + U.U.vLV + ') × 100', f(ac.dv, 2) + ' % ≤ ' + U.U.dvMain + ' %', ac.dv <= U.U.dvMain),
          row('الحماية', 'In ≥ 1.25 × Iac = ' + f(1.25 * Iac, 0) + ' A', (U.lvb.outType || 'MCCB') + ' ' + U.lvb.mccb + ' A بلوحة الـ LV'), lv && lv.sc ? row('تحمّل القصر', esc(lv.sc.txt) + ' (IEC 60364-4-43، k = 143)', lv.sc.ok ? 'المقطع كافي' : 'المقطع أصغر', lv.sc.ok) : ''],
          loc('كابل ' + ac.id, ac.pts, 0.3), 'IEC 60364-5-52 · IEC 60364-4-43 · IEC 60947-2')); } }
    /* station: LV board + transformer */
    const st = N.eq.find(e => e.k === 'st' && e.b === 0), L = U.lvb, tr = U.spec.tr || {}, dr = U.trD, perB = U.perB, kVAb = U.kVAblk, need = kVAb / (dr.k * U.U.trMax / 100), Imv = U.trKVA * 1000 / (Math.sqrt(3) * U.U.mvKV * 1000);
    out.push(step(++n, 'لوحة الـ LV بمحطة البلوك 1', [row('عدد الانفيرترات', 'بالبلوك', perB + ' × ' + v.Pac + ' kW = ' + f(perB * v.Pac, 0) + ' kW'),
      row('تيار المدخل الرئيسي', 'In = S_tr / (√3 × V) = ' + U.trKVA + '000 / (√3 × ' + U.U.vLV + ')', f(L.In, 0) + ' A → ' + (L.acb ? 'ACB ' + L.acb + ' A' : '⚠ أكبر من أكبر ACB'), !!L.acb),
      row('تيار القصر من المحول', 'Ik,tr = 1.05 × In / (uk + S_tr/Sk) = 1.05 × ' + f(L.In, 0) + ' / (' + (tr.zk || '') + '% + ' + U.trKVA + '/' + f(Math.sqrt(3) * U.U.mvKV * (U.scT.IkMV / 1000), 0) + ' MVA)', f(L.IkTr, 1) + ' kA'),
      row('مساهمة الانفيرترات', 'Ik,inv = 1.2 × n × Iac', f(L.IkInv, 1) + ' kA'), row('تيار القصر الكلي', 'Ik = Ik,tr + Ik,inv (IEC 60909)', f(L.Ik, 1) + ' kA → Icu ' + L.Icu + ' kA، قضبان ' + L.busT + ''),
      row('حمايات اللوحة', 'SPD · التأريض · القياس', esc(L.spd.split('،')[0]) + ' · ' + esc(L.earth.split(' (')[0]))], st ? loc(st.title, [st.p], 2) : '', 'IEC 60909 (القصر) · IEC 61439 (اللوحة) · IEC 60947-2 (القواطع)'));
    out.push(step(++n, 'المحول (اختياره وحماياته)', [row('حمل البلوك', 'S = n × Pac / PF = ' + perB + ' × ' + v.Pac + ' / ' + U.U.pf, f(kVAb, 0) + ' kVA'),
      row('تخفيض الحرارة والارتفاع', 'k = kT × kH = ' + dr.kT + ' × ' + dr.kH + ' (Tmax ' + dr.tMax + '°C، ' + dr.alt + ' m، THDi ' + dr.thdi + '%)', 'k = ' + dr.k),
      row('الحجم المطلوب', 'S / (k × ' + U.U.trMax + '%) = ' + f(kVAb, 0) + ' / (' + dr.k + ' × ' + U.U.trMax / 100 + ')', f(need, 0) + ' kVA → القياس القياسي الأكبر ' + U.trKVA + ' kVA'),
      row('التحميل الفعلي', 'S / (S_tr × k) × 100 = ' + f(kVAb, 0) + ' / (' + U.trKVA + ' × ' + dr.k + ')', f(U.trLoad, 1) + ' % ≤ ' + U.U.trMax + ' %', U.trLoad <= U.U.trMax + 0.5),
      row('المواصفة', (tr.ratio || '') + ' · ' + (tr.vg || 'Dy11') + ' · uk ' + (tr.zk || '') + '% · ' + (tr.cool || 'ONAN'), esc(tr.duty ? tr.duty.split('،')[0] : '')),
      row('تيار جهة الـ MV', 'I = S_tr / (√3 × 33 kV) = ' + U.trKVA + ' / (√3 × ' + U.U.mvKV + ')', f(Imv, 1) + ' A'),
      ...relRows(U.prot, 'TR', Imv), row('حمايات المحول الداخلية', 'Buchholz / DGPT2 · حرارة الزيت والملفات', esc(tr.prot || 'Buchholz/DGPT2'))], st ? loc(st.title, [st.p], 2) : '', 'IEC 60076-1/-2/-7 · IEEE C57.110 (التوافقيات) · IEC 62271-200 (RMU)'));
    const fd = N.cables.find(q => q.k === 'mv' && /(^|[^\d])1([^\d]|$)/.test(q.from)) || N.cables.find(q => q.k === 'mv'), fv = fd && U.feeders.find(x => 'MV' + (x.f + 1) === fd.id), cm = fd && U.cables.find(q => q.id === 'mv_feeder_' + fd.id.slice(2));
    if (fd && fv) { const sinp = Math.sqrt(1 - U.U.pf * U.U.pf), R = lk(MVR, fd.A), X = lk(MVX, fd.A);
      out.push(step(++n, 'خط الـ MV ' + fd.id + ' (' + esc(fd.from) + ')', [row('القدرة', fv.nB + ' محطة على الخط', f(fv.S, 0) + ' kVA'), row('التيار', 'I = S / (√3 × 33 kV) = ' + f(fv.S, 0) + ' / (√3 × ' + U.U.mvKV + ')', f(fd.Ib, 1) + ' A'),
        row('الكابل', fd.type, f(fd.L, 0) + ' m'), row('التحمّل بعد التخفيض', 'Iz = Iz0 × k = ' + (cm ? cm.IzTab : '') + ' × ' + fd.kd, f(fd.Iz, 0) + ' A ≥ ' + f(fd.Ib, 0) + ' A', fd.Iz >= fd.Ib),
        row('هبوط الجهد', 'ΔV% = √3·I·L·(R·cosφ + X·sinφ) / V × 100 = √3 × ' + f(fd.Ib, 1) + ' × ' + f(fd.L / 1000, 3) + ' × (' + R + ' × ' + U.U.pf + ' + ' + X + ' × ' + f(sinp, 3) + ') / ' + U.U.mvKV * 1000 + ' × 100', f(fd.dv, 2) + ' % ≤ ' + U.U.dvMV + ' %', fd.dv <= U.U.dvMV),
        cm && cm.sc ? row('تحمّل القصر', esc(cm.sc.txt) + ' (Al XLPE، k = 94)', cm.sc.ok ? 'المقطع كافي' : '⚠', cm.sc.ok) : '', row('الحماية', 'قاطع بلوحة الـ 33 kV', esc(fd.prot))], loc('خط ' + fd.id, fd.pts, 0.3), 'IEC 60502-2 · IEC 60287 (التحمّل) · IEC 60949 (القصر)')); }
    const fdr = U.prot && U.prot.devs.find(d => d.id === 'FDR'), inc = U.prot && U.prot.devs.find(d => d.id === 'INC');
    const msw = N.eq.find(e => e.k === 'msw'), Stot = U.kWac / U.U.pf, Itot = Stot / (Math.sqrt(3) * U.U.mvKV);
    out.push(step(++n, 'لوحة الـ ' + U.U.mvKV + ' kV الرئيسية (Switchgear)', [row('المداخل', U.feeders.length + ' خط من المحطات', U.feeders.map(x => 'MV' + (x.f + 1) + ' ' + f(x.I, 0) + ' A').join(' · ')),
      row('مجموع القدرة', 'S = Pac,total / PF = ' + f(U.kWac, 0) + ' / ' + U.U.pf, f(Stot / 1000, 2) + ' MVA'), row('تيار القضبان', 'I = S / (√3 × 33 kV)', f(Itot, 0) + ' A → قضبان ' + (BUS.find(b => b >= Itot * 1.1) || '>4000') + ' A'),
      row('تيار القصر', U.off ? 'من الانفيرترات بس (1.2 × التيار الاسمي، ما في شبكة)' : 'من الشبكة (افتراض حتى دراسة NEPCO)', f(U.scT.IkMV / 1000, U.off ? 2 : 0) + ' kA / 1 s'), ...(fdr ? relRows(U.prot, 'FDR', fdr.In) : []), ...(inc ? relRows(U.prot, 'INC', inc.In) : []), msw ? row('الحمايات', U.off ? 'ريليهات اللوحة' : 'ريليهات الربط', esc(msw.lines[1] || '')) : ''], msw ? loc(msw.title, [msw.p], 2) : '', U.off ? 'IEC 62271-200' : 'IEC 62271-200 · متطلبات NEPCO للربط'));
    const X = U.exp || {}, Vg = U.grid === 'hv132' ? 132 : U.U.mvKV;
    if (U.off) { const B = U.bat; out.push(step(++n, 'أحمال المشروع (منفصل عن الشبكة)', [row('القدرة القصوى للمحطة', 'S = ' + f(Stot / 1000, 2) + ' MVA', f(U.kWac / 1000, 2) + ' MWac'), row('التيار على ' + U.U.mvKV + ' kV', 'I = S / (√3 × ' + U.U.mvKV + ' kV)', f(Itot, 0) + ' A'), row('محول الأحمال', 'قدرته حسب أقصى حمل فعلي', U.U.mvKV + '/0.4 kV'),
      B ? row('البطاريات', B.pcs ? B.n + ' حاوية + ' + B.pcs.n + ' محوّل PCS × ' + B.pcs.kW + ' kW' : B.n + ' وحدة ≈ ' + f(B.perInv, 1) + ' لكل انفيرتر', f(B.kWh, 0) + ' kWh') : ''], msw ? loc('لوحة الأحمال', [msw.p], 2) : '', 'مشروع منفصل: ما في نقطة ربط ولا عداد بيع')); return out.join(''); }
    out.push(step(++n, 'نقطة الربط مع الشبكة', [row('القدرة المصدّرة', 'S = ' + f(Stot / 1000, 2) + ' MVA', f(U.kWac / 1000, 2) + ' MWac'), row('الجهد', U.grid === 'hv132' ? 'فوق ' + U.U.hvMW + ' MW → 132 kV' : '33 kV', Vg + ' kV'),
      row('التيار عند الربط', 'I = S / (√3 × ' + Vg + ' kV)', f(Stot / (Math.sqrt(3) * Vg), 0) + ' A'), U.grid === 'hv132' ? row('محولات الربط', X.nTr + ' × ' + X.tr + ' MVA (كل واحد بيحمل كل الإنتاج، N-1)', '33/132 kV') : row('خطوط التصدير', X.n + ' خط × ' + f(X.I, 0) + ' A', X.sz ? X.sz.A + ' mm² Al' : ''),
      row('الخط', 'لمحطة NEPCO', f((X.L || 0) / 1000, 1) + ' km'), X.flag ? row('ملاحظة', '', esc(X.flag)) : ''], msw ? loc('نقطة الربط', [msw.p], 2) : '', 'IRPP / NEPCO Grid Code · دراسة أثر الربط (Grid Impact Study)'));
    return out.join(''); }
  /* ---------- rooftop / small ground / hybrid / off-grid ---------- */
  if (!E) return out.join('');
  const cab = id => E.cab.find(x => x.id === id), P = k => E.prot.find(x => x.k.indexOf(k) === 0), dc = cab('dc'), dm = cab('dcm'), ac = cab('ac'), bc = cab('bat'), G = E.geo;
  const r0 = E.routes && E.routes[0], dst = E.cb ? E.cb.boxes[0].c : (G && G.drop) || E.invAt, wy = G && !G.gr ? 0.3 : 0.2, perM = c.perMPPT || 1;
  const fz = E.prot.find(x => /^(فيوز String|قاطع String)/.test(x.k)), iso = P('مفتاح فصل DC'), spdD = P('مانعة صواعق DC'), brk = P('قاطع AC'), rcd = P('حماية تسرب'), spdA = P('مانعة صواعق AC');
  if (XT) out.push(step(++n, 'الطاولة ' + XT.lab + ' وكل سترينغاتها', [row('الألواح', XT.strs.length + ' string على الطاولة', XT.nMod + ' لوح · ' + f(XT.nMod * m.Pmax / 1000, 2) + ' kWp'), row('الطول', 'من الرسمة', f(XT.len, 1) + ' m'), ...strRows()], '', 'كل سترينغ إله كابلين لحاله (+ و −) من طرفيه لمدخله، وما بينجمعوا إلا بالصندوق أو الانفيرتر'));
  if (dc) out.push(step(++n, 'كابل السترينغ S1', [row('المقطع', esc(dc.spec), ''), row('الطول', r0 ? 'من الرسمة' : 'افتراض', f(r0 ? (E.cb ? E.cb.lenStr[0] : r0.L) : dc.L, 1) + ' m × 2'),
    row('تيار التصميم', 'Ib = 1.25 × Isc = 1.25 × ' + m.Isc, f(dc.Ireq, 2) + ' A'), row('التحمّل بعد التخفيض', 'Iz = Iz0 × k (' + esc(dc.der ? dc.der.txt : '') + ')', f(dc.Iz, 2) + ' A', dc.Iz >= dc.Ireq),
    row('هبوط الجهد (أطول string ' + f(dc.Lmax, 0) + ' m)', 'ΔV% = 2·L·Imp·ρ / (A·Vmp,str) × 100', f(dc.dv, 2) + ' %'), row('الحماية', fz ? '(Np = ' + perM + ' string/MPPT)' : 'Np = ' + perM + ' < 3', fz ? esc(fz.k + ' ' + fz.spec) : 'ما بيلزم فيوز (IEC 62548)')],
    r0 && dst ? loc('كابل String S1', [r0.c, [dst[0], r0.c[1]], dst], wy) : '', esc(dc.why || '')));
  if (E.cb && dm) out.push(step(++n, 'صندوق التجميع ' + E.cb.boxes[0].id, [row('المداخل', E.cb.boxes[0].strs.length + ' string', fz ? 'فيوز لكل string' : 'بدون فيوزات'), row('كابل الخرج', esc(dm.spec), f(dm.Lmax, 0) + ' m · Ib ' + f(dm.Ireq, 1) + ' A · Iz ' + f(dm.Iz, 1) + ' A · ΔV ' + f(dm.dv, 2) + ' %', dm.Iz >= dm.Ireq)],
    loc('صندوق التجميع', [E.cb.boxes[0].c], wy), esc(dm.why || '')));
  out.push(step(++n, 'الانفيرتر (جهة الـ DC)', [row('السترينغات', nstr + ' string على ' + (v.nMPPT || '?') + ' MPPT', perM + ' string لكل MPPT'), row('تيار الـ MPPT', iscEq(perM), f(perM * iscH, 2) + ' A ≤ ' + (iLim || '—') + ' A', !iLim || perM * iscH <= iLim + 1e-9),
    row('التيار الداخل', nstr + ' × Imp', f(nstr * m.Imp, 1) + ' A'), row('DC/AC', '(' + nstr + ' × ' + f(Pstr / 1000, 2) + ' kW) / ' + v.Pac + ' kW', f(nstr * Pstr / 1000 / v.Pac, 2)), iso ? row('الفصل', esc(iso.k), esc(iso.spec)) : '', spdD ? row('مانعة الصواعق', esc(spdD.k), esc(spdD.spec)) : ''],
    E.invAt ? loc('الانفيرتر', [G && E.mode === 'room' ? G.room.c : E.invAt], G && !G.gr && E.mode === 'room' ? -(G.hb || 3) + (G.ry || 0) + 1 : 0.6) : ''));
  if (ac) out.push(step(++n, 'كابل الـ AC وحماياته', [row('تيار الخرج', esc((ac.why || '').split('.')[0]), f(E.Iac, 1) + ' A'), row('المقطع', esc(ac.spec), f(ac.L, 1) + ' m'), row('التحمّل بعد التخفيض', 'Iz = Iz0 × k (' + esc(ac.der ? ac.der.txt : '') + ')', f(ac.Iz, 1) + ' A ≥ ' + f(ac.Ireq, 0) + ' A', ac.Iz >= ac.Ireq),
    row('هبوط الجهد', 'ΔV% = √3·L·I·ρ·cosφ / (A·V) × 100', f(ac.dv, 2) + ' %'), brk ? row('القاطع', 'In ≥ 1.25 × Iac', esc(brk.spec)) : '', rcd ? row('حماية التسرب', esc(rcd.k), esc(rcd.spec)) : '', spdA ? row('SPD AC', '', esc(spdA.spec)) : ''],
    G ? loc('كابل الـ AC', [G.room.c, G.drop, G.loads], 0.3) : '', esc(ac.why || '')));
  if (ac && brk && brk.db && brk.db.In) { const A = +((ac.spec.match(/×([\d.]+) mm²/) || [])[1]) || 0, cv = (brk.spec.match(/منحنى ([BCD])/) || [])[1] || 'C';
    if (A) { const sc = smallCoord({ In: brk.db.In, Iac: E.Iac, Iz: ac.Iz, L: ac.L, A, curve: cv, Ik: brk.db.icu || ctl.num('eIk') || 6, n: ctl.num('nInv') || 1 });
      out.push(step(++n, 'تنسيق الحمايات (القاطع مع الكابل واللوحة)', sc.map(c => row(esc(c.k), esc(c.eq), esc(c.res), c.ok)), '', 'IEC 60364-4-43 (حماية الكابل) · IEC 60364-4-41 (الفصل التلقائي) · IEC 60947-2 (التمييز)')); } }
  if (bc) out.push(step(++n, 'البطارية وكابلها', [row('الكابل', esc(bc.spec), f(bc.L, 1) + ' m'), row('التيار والتحمّل', 'Ib → Iz', f(bc.Ireq, 0) + ' A → ' + f(bc.Iz, 0) + ' A', bc.Iz >= bc.Ireq), row('هبوط الجهد', '2·L·I·ρ/(A·Vbat)', f(bc.dv, 2) + ' %'), P('حماية البطارية') ? row('الحماية', '', esc(P('حماية البطارية').spec)) : ''], '', esc(bc.why || '')));
  const mt = E.prot.filter(x => /عداد/.test(x.k)), mainS = P('مفتاح فصل رئيسي');
  if (G) out.push(step(++n, 'اللوحة الرئيسية ونقطة الربط', [row('المكان', 'من الرسمة', (G.lAuto ? 'تلقائي' : 'حددته') + ' · ' + (G.lF ? 'الطابق ' + G.lF : 'الأرضي')), mt.length ? row('العدادات', '', mt.map(x => esc(x.k)).join(' · ')) : '', mainS ? row('الفصل الرئيسي', '', esc(mainS.spec)) : '',
    row('القدرة عند الربط', 'n × Pac = ' + nInv + ' × ' + v.Pac, f(nInv * v.Pac, 1) + ' kW')], loc('اللوحة الرئيسية', [G.loads], 1), 'تعليمات الهيئة 58/2024 (آلية الربط والعدادات)'));
  return out.join(''); }
