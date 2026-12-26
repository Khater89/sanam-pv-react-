/* 🏗 Execution (construction / installation) report: everything the site team needs to build the project as designed.
   Built only from the design itself (system, drawing, structure, electrical design, utility plan, pump) and from the standards
   and practices named next to every number. Each section is HTML; the page (components/Exec.js) adds the 3D pictures and the pump sketch.
   Kinds of source used in the tables:  «التصميم» = calculated by the tool for this project · «داتا شيت» = the equipment data in the project
   · a standard (IEC / EN / Reg 58) = the rule the value comes from · «ممارسة» = common site practice, not a standard (adjust on site). */
import * as RF from './engine/roof';
import * as FX from './engine/fixing';
import * as DR from './engine/derate';
import S from './engine/pv-system';
import J from './engine/jo-rules';
import { buildQuote } from './quote';
import { sampleChain } from './engine/sample';
import { sampleSpec } from './engine/sample3d';
import { wiringSpec } from './engine/wiring';
import { coordHTML } from './engine/protco';
import { glossHTML } from './engine/gloss';
import { xsItems, xsHTML, xsSVG } from './engine/xsect';
import { fmt, esc, CITIES } from './controller';

/* site-work rates for the schedule: assumptions, editable on the page and saved with the project */
export const XDEF = { xMpd: '60', xKgd: '600', xSpd: '12', xCrew: '4' };
const r1 = x => fmt(x, 1), r2 = x => fmt(x, 2), r0 = x => fmt(Math.round(x), 0);
const tbl = (head, rows, cls) => '<table class="' + (cls || '') + '"><thead><tr>' + head.map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>';
const tr3 = (a, b, c) => '<tr><td><b>' + a + '</b></td><td>' + b + '</td><td class="mute">' + (c || '') + '</td></tr>';
const steps = L => '<ol class="x-steps">' + L.filter(Boolean).map(s => '<li>' + s + '</li>').join('') + '</ol>';
const chk = L => '<table class="x-chk"><thead><tr><th>البند</th><th>القيمة المتوقعة / المطلوبة</th><th>المقاس فعلياً</th><th>✓</th></tr></thead><tbody>' + L.filter(Boolean).map(([a, b]) => '<tr><td>' + a + '</td><td>' + b + '</td><td class="x-blank"></td><td class="x-blank"></td></tr>').join('') + '</tbody></table>';
const note = t => '<div class="mute x-note">' + t + '</div>';
const h3 = t => '<h3>' + t + '</h3>';
/* a row / step the reader can click to see it in the 3D (components/Exec.js → Roof3D locate) */
const LOC = (t, pts, y) => pts && pts.length ? ' class="x-locr" data-loc="' + esc(JSON.stringify({ t, pts: pts.map(p => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]), y })) + '"' : '';
const TYPE = { grid: 'مربوط على الشبكة (On-grid)', hybrid: 'هجين: شبكة + بطاريات (Hybrid)', offgrid: 'منفصل مع بطاريات (Off-grid)', offgrid_nb: 'منفصل بدون بطاريات (PV direct)' };
const SRC = { ds: 'داتا شيت (من بيانات المعدات بالمشروع)', des: 'التصميم (محسوب من البرنامج لهالمشروع)', drw: 'الرسمة (تبويب الاتجاه والرسم)', pr: 'ممارسة موقع، مش مواصفة: عدّلها حسب الموقع والمورد',
  iec62446: 'IEC 62446-1:2016 (فحص وتسليم أنظمة PV)', iec712: 'IEC 60364-7-712 (تمديدات أنظمة PV)', iec62548: 'IEC 62548 (تصميم مصفوفة PV)', en50618: 'EN 50618 (كوابل PV)', reg58: 'تعليمات الهيئة رقم 58/2024', man: 'دليل التركيب من المصنّع (هو المرجع النهائي)' };

export function buildExec(ctl, get) {
  const c = ctl.lastC, E = ctl.lastE, f = ctl.f;
  if (!c || !c.nModules) return { miss: 'صمّم النظام أول (تبويب النظام والـ Strings) عشان يطلع تقرير التنفيذ.' };
  const val = k => { const v = parseFloat(get ? get(k) : f[k]); return isFinite(v) ? v : +XDEF[k]; };
  const m = ctl.mod(), v = ctl.inv(), nInv = ctl.num('nInv') || 1, ns = ctl.num('ns'), nstrI = ctl.num('nstr'), nStr = nstrI * nInv, st = ctl.stype(), grid = st === 'grid' || st === 'hybrid';
  const bat = ctl.hasBat(), B = bat ? ctl.bank() : null, T = ctl.T(), R = ctl.roof(), Y = R && R.pts && R.pts.length > 2 ? ctl.roofLayout(R) : null, L = R ? R.lay : {};
  const ST = Y && Y.n ? RF.structure(Y, L) : null, gnd = f.mount === 'ground', U = ctl.utilOn && ctl.utilOn() ? ctl.utilPlan() : null, pump = ctl.isPump && ctl.isPump(), PP = pump ? ctl.pump() : null;
  const name = id => (ctl.optLabel(id) || '').split(' — ')[0], city = (CITIES[+f.city || 0] || [''])[0], ph = ctl.isOff() ? f.iPh : ctl.subPh(), ph3 = ph === '3ph';
  const dc = E && E.cab.find(x => x.id === 'dc'), ac = E && E.cab.find(x => x.id === 'ac'), bc = E && E.cab.find(x => x.id === 'bat');
  const secOf = x => x ? ((x.spec.match(/(\d+×)?[\d.]+ mm²/) || [''])[0]) : '—';
  const perMPPT = c.perMPPT || Math.ceil(nstrI / Math.max(1, v.nMPPT || 1)), vocMax = S.vocAt(m, T.tMin) * ns;
  let wir3d = null; const out = [], add = (id, t, html, react) => out.push({ id, t, html: html || '', react: react || null });

  /* ---------- 1 · summary ---------- */
  { const rows = [
      tr3('المشروع', esc(f.pname || '—') + (f.client ? ' · العميل: ' + esc(f.client) : ''), ''),
      tr3('الموقع', esc(city) + ' · ' + r2(ctl.num('lat')) + '°N, ' + r2(ctl.num('lon')) + '°E', 'تبويب المشروع والموقع'),
      tr3('نوع النظام', TYPE[st] + (pump ? ' — ضخ مي من بير' : '') + (U ? ' — محطة كبيرة (Utility-scale)' : ''), 'تبويب المشروع'),
      tr3('مكان التركيب', gnd ? 'تركيب أرضي (Ground mount)' : 'على السطح (Rooftop)', 'تبويب المشروع'),
      grid ? tr3('القطاع وآلية الربط', esc((J.TARIFF[f.sector] || {}).ar || f.sector || '—') + ' · ' + esc((J.MECH[f.mech] || J.MECH.netOn).ar), SRC.reg58 + ' — ' + esc((J.MECH[f.mech] || J.MECH.netOn).src || '')) : '',
      tr3('قدرة الألواح (DC)', r2(c.kWp) + ' kWp', c.nModules + ' لوح × ' + m.Pmax + ' W ÷ 1000 (' + SRC.des + ')'),
      tr3('قدرة الانفيرتر (AC)', r2(c.kWac) + ' kW', nInv + ' × ' + v.Pac + ' kW (' + SRC.ds + ')'),
      tr3('نسبة DC/AC', r2(c.kWp / c.kWac), 'kWp ÷ kWac = ' + r2(c.kWp) + ' ÷ ' + r2(c.kWac) + (grid ? '. الحد حسب ' + SRC.reg58 + ': ' + (T.dcMax || '—') : '')),
      tr3('الألواح', c.nModules + ' × ' + esc(name('modP') || (m.Pmax + ' W')), ns + ' لوح بالـ string × ' + nstrI + ' string لكل انفيرتر × ' + nInv + ' انفيرتر'),
      tr3('الانفيرتر', nInv + ' × ' + esc(name('invP') || (v.Pac + ' kW')), ph3 ? '3 فاز 400 V' : 'سنغل فيز 230 V'),
      B ? tr3('البطاريات', ctl.num('bN') + ' × ' + r2(ctl.num('bK')) + ' kWh = ' + r2(B.kWh) + ' kWh · ' + r1(B.V) + ' V' + (name('batP') ? ' · ' + esc(name('batP')) : ''), 'عدد × سعة الوحدة (' + SRC.ds + ')') : '',
      Y && Y.n ? tr3('الاتجاه والميل', 'Az ' + r1(Y.az) + '° · ميل ' + r1(Y.tilt) + '°', 'Az = 0 جنوب، موجب = غرب (' + SRC.drw + ')') : tr3('الاتجاه والميل', 'ميل ' + r1(ctl.num('tilt')) + '°', 'تبويب الاتجاه'),
      Y && Y.n ? tr3('توزيع الألواح', Y.n + ' لوح · ' + Y.tables.length + ' طاولة · ' + Y.rows + ' صف · المسافة بين الصفوف ' + r2(Y.pitch) + ' m', 'المسافة من حساب الظل (' + SRC.drw + ')') : '',
      ST ? tr3('الحديد', r0(ST.steelM) + ' m · ' + r0(ST.steelKg) + ' kg', 'مجموع أطوال المقاطع × وزن المتر (تبويب التصميم الكلي)') : '',
      E ? tr3('مكان الانفيرتر', { roof: 'على السطح عند نزول الكوابل', best: 'بأرخص نقطة بين الـ strings ونزول الكوابل', room: 'بغرفة الكهرباء', manual: 'المكان اللي حطيته على الرسمة' }[E.mode] || '—', esc(E.why || '')) : '',
      tr3('درجات حرارة التصميم', 'أبرد ' + T.tMin + '°C · تشغيل شتوي ' + T.tWinterOp + '°C · تشغيل صيفي ' + T.tSummerOp + '°C', 'تبويب المشروع (' + esc(S.DESIGN_T.src || 'PVsyst') + ')')];
    add('sum', 'ملخص المشروع والنظام', tbl(['البند', 'القيمة', 'من وين الرقم'], rows.filter(Boolean)) + note('كل رقم بهالتقرير جنبه مصدره. «التصميم» = محسوب من البرنامج لهالمشروع، «داتا شيت» = من بيانات المعدات المختارة، والمواصفات (IEC/EN/تعليمات الهيئة) مذكورة باسمها، و«ممارسة» = عرف موقع مش مواصفة وبيتعدّل حسب الموقع. دليل تركيب المصنّع هو المرجع النهائي لأي عزم أو مسافة أو طريقة تثبيت.'));
  }

  /* ---------- 2 · 2D drawings ---------- */
  { let h = '';
    if (Y && Y.n) {
      const inv = (E && E.invAt) || L.invPos || R.pts[0];
      h += h3('2.1 المخطط العام: الألواح والهيكل ومسارات الكوابل (مع الأبعاد)') + '<div class="sldw x-dwg">' + RF.planSVG(R, Y, { structure: true, st: ST, fix: ctl.fixOf(R), ...ctl.planEl(), strings: ns > 0 ? { ns, nTot: nStr, nstr: nstrI, invOf: U ? U.strInv : null, multi: nInv > 1 } : null, tabLab: U ? U.tabLab : null, routes: E && E.routes, inv, drop: E && E.dropPos, ut: U,
        cableTxt: E && dc && ac ? (E.nRuns + ' خط كابل · DC: ' + dc.spec.split('،')[0] + ' · AC: ' + ac.spec.split('،')[0].replace(/ \(.*\)/, '') + ' × ' + r0(ac.L) + ' m') : '' }) + '</div>' +
        note('أبعاد حدود ' + (gnd ? 'الأرض' : 'السطح') + ' من الرسمة. البرتقالي = إطارات الهيكل، والأصفر = المدادات الأفقية. الخطوط الملونة = مسار كابل كل string للانفيرتر (INV) مع طوله. ' + (U ? 'المربعات الصفرا = صناديق التجميع، وB = محطات الانفيرتر/المحول، والخطوط المتقطعة = الخنادق.' : ''));
      h += h3('2.2 مخطط الـ Strings: كل string بلون ورقمه') + '<div class="sldw x-dwg">' + RF.planSVG(R, Y, { strings: { ns, nTot: nStr, nstr: nstrI, invOf: U ? U.strInv : null, multi: nInv > 1 }, labels: true, tabLab: U ? U.tabLab : null }) + '</div>' +
        note('رقم الـ string = S1، S2 … ' + (nInv > 1 ? 'والرقم بعد «/» = رقم الانفيرتر. ' : '') + 'الألواح بالترتيب اللي بتنربط فيه ورا بعض (' + ns + ' لوح لكل string). الرمادي = ألواح زيادة ما إلها string (احذفها أو زيد string). جدول الـ Strings بالقسم 6 فيه ألواح كل string وطول كابله وجهده المتوقع.');
      if (ST) h += h3('2.3 مقطع جانبي للهيكل (Section)') + '<div class="sldw x-dwg">' + RF.sectionSVG(Y, ST, ctl.fixOf(R)) + '</div>' + (ctl.fixOf(R) ? h3('2.3b طريقة تثبيت الهيكل: ' + ctl.fixOf(R).t) + '<div class="sldw x-dwg">' + FX.fixDetailSVG(ctl.fixOf(R), ST) + '</div>' : '') + h3('2.4 واجهة أمامية للهيكل (Elevation)') + '<div class="sldw x-dwg">' + RF.elevSVG(Y, ST) + '</div>' + h3('2.4b مسقط الطاولة بالقياسات (Table plan)') + '<div class="sldw x-dwg">' + RF.tableSVG(Y, ST, ctl.fixOf(R)) + '</div>';
    } else h += '<div class="warn">ما في رسمة للسطح/الأرض: ارسمها بتبويب «الاتجاه والرسم» عشان يطلع المخطط العام ومخطط الـ Strings والهيكل.</div>';
    h += h3('2.5 المخطط الصندوقي للنظام') + '<div class="x-dwg">' + ctl.diagram(c) + '</div>';
    if (E) h += h3('2.6 المخطط الأحادي الخط (SLD) مع الحمايات ومقاطع الكوابل') + '<div class="sldw x-dwg">' + ctl.sldFull() + '</div>';
    add('dwg', 'المخططات (2D)', h, pump && PP && !PP.miss.length && PP.p.mode !== 'kw' ? 'pump' : null);
  }

  /* ---------- 3 · 3D views (pictures added by the page) ---------- */
  add('v3d', 'المناظر ثلاثية الأبعاد (3D)', note('الصور من نموذج الـ 3D تبع المشروع: الـ strings ملونة، وغرفة الكهرباء والكوابل إذا حددت مكان الأحمال' + (U ? '، والمحطات والخنادق والصناديق' : '') + '. بتقدر تلف الكاميرا وتضيف زاوية من الزر.'), 'shots');

  /* ---------- 4 · component specifications ---------- */
  { let h = h3('4.1 الألواح الشمسية') + tbl(['البند', 'القيمة', 'المصدر'], [
      tr3('الموديل', esc(name('modP') || '—'), SRC.ds), tr3('العدد', c.nModules + ' لوح', SRC.des),
      tr3('القدرة Pmax', m.Pmax + ' W', SRC.ds), tr3('Vmp / Imp', m.Vmp + ' V / ' + m.Imp + ' A', SRC.ds), tr3('Voc / Isc', m.Voc + ' V / ' + m.Isc + ' A', SRC.ds),
      tr3('معاملات الحرارة', 'β Voc ' + m.betaVoc + ' %/°C · α Isc ' + m.alphaIsc + ' %/°C · γ Pmax ' + m.gammaP + ' %/°C', SRC.ds),
      tr3('الأبعاد', r2(m.L * 1000) + ' × ' + r2(m.W * 1000) + ' mm', SRC.ds), tr3('الكفاءة', isFinite(m.eff) ? r2(m.eff * 100) + ' %' : '—', 'Pmax ÷ (1000 W/m² × الطول × العرض)'),
      tr3('مساحة الألواح', r1(c.area) + ' m²', 'عدد الألواح × الطول × العرض'), tr3('الوضعية', L.orient === 'L' ? 'أفقي (Landscape)' : 'عمودي (Portrait)', SRC.drw),
      tr3('الفراغ بين الألواح', r0((+L.gapX || 0.02) * 1000) + ' mm', 'من إعدادات الرسمة (عرض الملقط الوسطي)')]);
    h += h3('4.2 الانفيرتر') + tbl(['البند', 'القيمة', 'المصدر'], [
      tr3('الموديل', esc(name('invP') || '—'), SRC.ds), tr3('العدد', nInv, SRC.des), tr3('القدرة AC', v.Pac + ' kW لكل واحد · ' + (ph3 ? '3 فاز 400 V' : 'سنغل فيز 230 V'), SRC.ds),
      tr3('أقصى جهد DC', v.Vmax + ' V', SRC.ds), tr3('مدى الـ MPPT', v.VmppMin + ' – ' + v.VmppMax + ' V', SRC.ds), tr3('عدد الـ MPPT', v.nMPPT + ' · ' + perMPPT + ' string لكل MPPT', SRC.ds + ' / ' + SRC.des),
      tr3('تيار MPPT الأقصى / Isc الأقصى', v.ImaxMPPT + ' A / ' + v.IscMPPT + ' A', SRC.ds), tr3('الكفاءة', (v.maxEff ? r1(v.maxEff * 100) + ' % أقصى' : '—') + (v.euroEff ? ' · ' + r1(v.euroEff * 100) + ' % أوروبي' : ''), SRC.ds)]);
    if (c.rows) h += h3('4.3 فحص الـ String مع الانفيرتر') + tbl(['الشرط', 'القيمة', 'الحد', 'الحالة', 'المعادلة'], c.rows.map(r => '<tr><td>' + esc(r.k) + '</td><td class="n">' + r1(r.v) + '</td><td dir="ltr">' + esc(r.lim) + '</td><td>' + (r.warn ? '⚠' : r.ok ? '✓' : '✗') + '</td><td class="mute" dir="ltr">' + esc(r.f) + '</td></tr>')) + note('الحرارة من تبويب المشروع، وقيم اللوح والانفيرتر من الداتا شيت (' + SRC.iec62548 + ').');
    if (B) h += h3('4.4 البطاريات') + tbl(['البند', 'القيمة', 'المصدر'], [tr3('الموديل', esc(name('batP') || '—'), SRC.ds), tr3('العدد × السعة', ctl.num('bN') + ' × ' + r2(ctl.num('bK')) + ' kWh = ' + r2(B.kWh) + ' kWh', SRC.des),
      tr3('الجهد', r1(B.V) + ' V', SRC.ds), tr3('نافذة الشحن', 'من ' + r0(B.socMin * 100) + '% لـ ' + r0(B.chargeStop * 100) + '%', 'إعدادات البطارية بتبويب النظام'), tr3('كفاءة الدورة', r0(B.rte * 100) + ' %', SRC.ds),
      bc ? tr3('كابل البطارية', esc(bc.spec) + ' · ' + r1(bc.L) + ' m', SRC.des) : '']);
    if (ST) { const sn = k => esc(ST.sec && ST.sec[k] ? ST.sec[k].n : '—'); h += h3('4.5 الهيكل المعدني') + tbl(['البند', 'القيمة', 'المصدر'], [
        tr3('المقاطع', 'مائلة: ' + sn('raf') + ' · أرجل: ' + sn('leg') + ' · مدادات: ' + sn('rail') + ' · دعامات: ' + sn('br'), ST.auto ? 'محسوبة تلقائياً حسب الريح والوزن (أرخص هيكل ناجح)' : 'تبويب التصميم الكلي (إدخال يدوي)'),
        tr3('ارتفاع الحافة السفلى للألواح', r2(Y.h1) + ' m', 'تبويب التصميم الكلي / حدود الارتفاع'), tr3('ارتفاع الأرجل', ST.legH.map(x => r2(x)).join(' · ') + ' m (' + ST.nL + ' رجل لكل إطار)', 'الحافة السفلى + المسافة على المائلة × sin(الميل)'),
        tr3('طول المائلة', r2(ST.S + 0.05) + ' m', 'عمق الطاولة على الميل + 5 cm'), tr3('أقصى بُعد بين الإطارات', r2(ST.span) + ' m', 'تبويب التصميم الكلي'),
        tr3('المدادات', 'على ' + '¼ و ¾ من طول اللوح', 'افتراض البرنامج؛ تأكد إنه ضمن مناطق التثبيت بدليل اللوح (' + SRC.man + ')'),
        tr3('مجموع الحديد', r0(ST.steelM) + ' m · ' + r0(ST.steelKg) + ' kg', 'الأطوال × kg/m لكل مقطع')]) + h3('جدول الطاولات') +
        tbl(['الطاولة', 'الألواح', 'الأعمدة', 'طول الطاولة m', 'عدد الإطارات', 'المسافة بين الإطارات m', 'المدادات (عدد × طول)', 'ملاقط طرفية / وسطية'], ST.tables.map(t => '<tr><td><b>T' + t.id + '</b></td><td class="n">' + t.mods + '</td><td class="n">' + t.cols + '</td><td class="n">' + r2(t.Lt) + '</td><td class="n">' + t.nf + '</td><td class="n">' + r2(t.sp) + '</td><td class="n">' + t.rails + ' × ' + r2(t.rl) + '</td><td class="n">' + t.endC + ' / ' + t.midC + '</td></tr>')) +
        h3('كميات الحديد') + ctl.bomTable(ST) + note('المقاطع والأوزان للتصميم الأولي. لازم مهندس إنشائي يتحقق منها حسب أحمال الرياح (كود الأحمال الأردني) وقدرة ' + (gnd ? 'التربة' : 'السقف') + ' قبل التصنيع.'); }
    if (E) { h += h3('4.6 الكوابل ومعاملات التخفيض والحمايات') + ctl.elecTables(); }
    if (grid) { const M = J.meters(f.mech || 'netOn', ph); h += h3('4.7 العدادات والربط مع الشبكة') + tbl(['العداد', 'المواصفة', 'مكانه', 'مين بيركّبه'], M.map(x => '<tr><td><b>' + esc(x.ar) + '</b></td><td>' + esc(x.spec) + '</td><td>' + esc(x.where) + '</td><td>' + esc(x.who) + '</td></tr>')) + note('حسب آلية الربط: ' + esc((J.MECH[f.mech] || J.MECH.netOn).ar) + ' — ' + esc((J.MECH[f.mech] || J.MECH.netOn).src || '')); }
    if (pump && PP && !PP.miss.length) h += h3('4.8 المضخة والمشغّل (VFD)') + tbl(['البند', 'القيمة', 'المصدر'], [
      tr3('قدرة الموتور', PP.motor + ' kW (' + r1(PP.motor / 0.746) + ' HP)', PP.p.mode === 'kw' ? 'من لوحة المضخة' : 'أقرب قياس قياسي ≥ القدرة على العمود ' + r2(PP.P2) + ' kW'),
      PP.TDH ? tr3('الرفع الكلي TDH', r1(PP.TDH) + ' m', 'المستوى الديناميكي ' + r1(PP.dyn) + ' + الخزان ' + r1(PP.p.tank) + ' + فواقد ' + r1(PP.hf) + ' m (Hazen–Williams)') : '',
      PP.qh ? tr3('التدفق', r2(PP.qh) + ' m³/h', 'كمية المي باليوم ÷ ' + PP.hrs + ' ساعة ضخ مكافئة') : '',
      PP.depth ? tr3('عمق تنزيل المضخة', r1(PP.depth) + ' m', 'المستوى الديناميكي + غمر ' + PP.p.sub + ' m تحت مستوى المي') : '',
      PP.p.d ? tr3('قطر ماسورة الطلوع', PP.p.d + ' mm' + (PP.v ? ' · سرعة ' + r2(PP.v) + ' m/s' : ''), 'من إدخالك؛ المريح ' + (PP.dGood ? r0(PP.dGood) + ' mm (~1.2 m/s)' : '')) : '',
      tr3('المشغّل VFD', PP.vfd + ' kW · ' + (PP.ph === '3ph' ? '3 فاز 380 V' : 'سنغل فيز 220 V'), 'نفس قدرة الموتور أو أعلى منه بدرجة')].filter(Boolean));
    add('spec', 'مواصفات كل عنصر بالنظام', h);
  }

  /* ---------- 5 · installation methods ---------- */
  { let h = '';
    h += h3('5.1 تجهيز الموقع واستلام المواد') + steps([
      'افحص الموقع مع الرسمة: أبعاد ' + (gnd ? 'الأرض' : 'السطح') + ' والأجسام والعوائق مطابقة للمخطط 2.1. أي فرق أكبر من 10 cm بيغيّر توزيع الألواح، فارجع للبرنامج وعدّل الرسمة قبل التصنيع.',
      'استلم المواد مقابل قائمة المواد (القسم 7): الموديلات والأعداد، وافحص الألواح من الكسر والخدوش، وسجّل الأرقام التسلسلية للألواح والانفيرتر' + (B ? ' والبطاريات' : '') + '.',
      'خزّن الألواح مسطّحة أو واقفة على الجنب بكراتينها، بعيد عن المي والغبار، وما تحط فوقها أوزان.',
      gnd ? 'نظّف الأرض وسوّها، وحدد زوايا المصفوفة ومحاور الصفوف بجهاز مساحة حسب الاتجاه Az ' + (Y ? r1(Y.az) : '—') + '° والمسافة بين الصفوف ' + (Y ? r2(Y.pitch) : '—') + ' m.' : 'افحص السقف: العزل المائي، ومكان الجسور والأعمدة، وقدرة السقف تتحمل الهيكل والألواح (مهندس إنشائي)، وحدد مسار نزول الكوابل لغرفة الكهرباء.',
      'جهّز منطقة آمنة للرفع والتخزين، وطرق وصول للرافعة إذا لزم، ونقطة كهرباء مؤقتة للعدة.']);
    if (ST) { const FB = ctl.fixOf(R), bH = FB && FB.k === 'ballast' ? FB.base.h : 0, nB = ST.nL * ST.tables.reduce((a, t) => a + t.nf, 0), conc = nB * 0.4 * 0.4 * 0.6;
      h += h3('5.2 تركيب الهيكل المعدني') + steps([
        ...((ctl.fixOf(R) || { lines: [] }).lines.map(x => '🔩 ' + x + ' (' + SRC.des + '؛ يتأكد المهندس الإنشائي وفحص الموقع)')),
        'علّم مكان الأرجل: ' + ST.nL + ' رجل لكل إطار، والمسافة بين الإطارات حسب جدول الطاولات (أقصى ' + r2(ST.span) + ' m)، وأول وآخر إطار على ' + r2(ST.tables[0].ov) + ' m من طرف الطاولة.',
        'قصّ الأرجل على الأطوال: ' + ST.legH.map((x, i) => (i === 0 ? 'الأمامية ' : i === ST.nL - 1 ? 'الخلفية ' : 'الوسطى ') + r2(x - bH) + ' m').join('، ') + ' (من الحافة السفلى ' + r2(Y.h1) + ' m + الميل ' + r1(Y.tilt) + '°' + (bH ? '، ناقص ارتفاع القاعدة الخرسانية ' + r2(bH) + ' m' : '') + ').',
        'ركّب المائلة (Rafter) بطول ' + r2(ST.S + 0.05) + ' m على الأرجل بميل ' + r1(Y.tilt) + '° بالضبط (افحصه بميزان زاوية)، والتقوية المائلة داخل كل إطار، وتقوية X الطولية بالفتحات المبينة على الواجهة 2.4.',
        'ركّب المدادات الأفقية: ' + 2 * Y.nr + ' مدادة لكل صف ألواح على ¼ و ¾ من طول اللوح، وافحص الاستقامة والمستوى على طول الطاولة (أقصى انحراف ±5 mm تقريباً، ' + SRC.pr + ').',
        'كل البراغي مجلفنة أو ستانلس، والقص واللحام بالموقع بيندهن بدهان جلفنة على البارد.',
        'وصّل الهيكل بالتأريض (القسم 5.8) قبل تركيب الألواح.']);
    }
    h += h3('5.3 تركيب الألواح') + steps([
      'ركّب الألواح ' + (L.orient === 'L' ? 'أفقي (Landscape)' : 'عمودي (Portrait)') + ' حسب المخطط 2.1، ' + (Y ? Y.nr + ' لوح بعمق كل طاولة' : '') + '، والفراغ بين الألواح ' + r0((+L.gapX || 0.02) * 1000) + ' mm.',
      'الملاقط: ملقطين طرفيين (End clamp) بطرف كل صف وملقط وسطي (Mid clamp) بين كل لوحين، على المدادات ضمن مناطق التثبيت بدليل اللوح. شد البراغي بمفتاح عزم حسب دليل الملاقط (عادة 15–20 N·m لبراغي M8 ستانلس — ' + SRC.pr + '؛ ' + SRC.man + ').',
      'ما تدوس على الألواح، وما تمسكها من علبة التوصيل أو الكوابل، وما تحفر أو تلحم بإطار اللوح.',
      'رتّب ألواح كل string جنب بعض حسب مخطط الـ Strings 2.2، وخلي كوابل اللوح مربوطة على المدادة بربطات مقاومة UV بدون شد.',
      'غطّي الألواح أو خليها مفصولة (MC4 مفتوح) لحد الفحص: اللوح بيعطي جهد بمجرد ما يشوف ضو.']);
    h += h3('5.4 توصيل الـ Strings وتمديد كوابل الـ DC') + steps([
      'وصّل ' + ns + ' لوح ورا بعض بكل string (موجب لوح على سالب اللي بعده) حسب المخطط 2.2. عدد الـ strings: ' + nStr + ' (' + nstrI + ' لكل انفيرتر' + (v.nMPPT > 1 ? '، ' + perMPPT + ' لكل MPPT' : '') + ').',
      'الكابل: ' + (dc ? esc(dc.spec) : 'H1Z2Z2-K حسب الجدول') + '. أطول خط ' + (dc ? r0(dc.Lmax) : '—') + ' m. التمديد: ' + (dc && dc.der ? esc(DR.METHODS[dc.der.method] || '') : '—') + ' (حسب معاملات التخفيض بالجدول 4.6).',
      'وصلات MC4 من نفس الماركة والنوع على الطرفين (خلط الماركات ممنوع حسب ' + SRC.iec712 + ')، وتتكبس بالعدة الخاصة وتنفحص بالسحب. سمّي كل كابل بطرفيه: S رقم + أو −.',
      'مدّ الموجب والسالب لنفس الـ string جنب بعض (أقل مساحة حلقة ضد الصواعق، ' + SRC.iec712 + ')، وافصل كوابل الـ DC عن الـ AC بحاملات أو مواسير منفصلة.',
      'نصف قطر الثني ≥ 4–5 أضعاف قطر الكابل الخارجي (' + SRC.en50618 + ' / داتا شيت الكابل). الكوابل المكشوفة بمواسير/حاملات مقاومة UV، وما بتنحط مباشرة على السقف أو حواف حادة.',
      U && U.U.topo === 'central' ? 'المحطة الكبيرة: كل ' + U.U.cbIn + ' string تقريباً على صندوق تجميع (Combiner) مركّب على أرجل الهيكل بالظل، فيوز gPV على + و − لكل string، وبعدها كابل DC الرئيسي بالخندق للمحطة (' + SRC.iec62548 + ').' : '',
      'قبل التوصيل على الانفيرتر: افحص القطبية وVoc وIsc لكل string (القسم 9) والمفاتيح مفتوحة.']);
    h += h3('5.5 تركيب الانفيرتر' + (E && E.mode === 'room' ? ' بغرفة الكهرباء' : '')) + steps([
      'المكان: ' + (E ? ({ roof: 'على السطح عند نزول الكوابل، تحت مظلة تحميه من الشمس المباشرة والمطر', best: 'بالنقطة المقترحة بين الـ strings ونزول الكوابل، تحت مظلة', room: 'بغرفة الكهرباء جنب اللوحة', manual: 'بالمكان اللي حطيته على الرسمة' }[E.mode] || '') : 'حسب الرسمة') + '. ' + (E && E.why ? esc(E.why) : ''),
      'ركّبه على حيط أو هيكل بيتحمل وزنه، عمودي، وشاشته على مستوى النظر (حوالي 1.5 m)، مع الفراغات حوله للتهوية حسب الدليل (عادة ≥ 30 cm جوانب و ≥ 50 cm فوق وتحت — ' + SRC.man + ').',
      'لوحة DC قبله: ' + (E ? E.prot.filter(x => x.side === 'DC').map(x => esc(x.k)).join('، ') : 'فيوزات وفاصل ومانعة صواعق') + '.',
      'لوحة AC بعده: ' + (E ? E.prot.filter(x => x.side === 'AC' && !/التأريض/.test(x.k)).map(x => esc(x.k)).join('، ') : 'قاطع وحماية تسرب ومانعة صواعق') + '. كابل AC: ' + (ac ? esc(ac.spec) + ' بطول ' + r1(ac.L) + ' m' : '—') + '.',
      grid ? 'اضبط بروفايل الشبكة بالانفيرتر على الأردن حسب متطلبات شركة التوزيع، والانفيرتر لازم يكون من القائمة المعتمدة.' : 'اضبط الانفيرتر على نظام منفصل (Off-grid)' + (B ? ' ونوع البطارية وحدود الشحن (من ' + r0(B.socMin * 100) + '% لـ ' + r0(B.chargeStop * 100) + '%)' : '') + '.',
      grid && f.mech === 'zero' ? 'التصدير الصفري: ركّب العداد الذكي وCT على كوابل الخدمة بعد عداد الشركة، واربطه بالانفيرتر (RS485)، واضبط حد التصدير 0 W، وجرّبه.' : '']);
    if (B) h += h3('5.6 تركيب البطاريات') + steps([
      'مكانها: غرفة مهواية وجافة بعيد عن الشمس والمي، على رف/خزانة بتتحمل الوزن، وحرارة تشغيلها حسب الداتا شيت (عمر البطارية أطول بحرارة معتدلة). البرنامج حسب الكابل على حرارة غرفة ' + (ctl.num('eTRoom') || 40) + '°C.',
      'عدد الوحدات ' + ctl.num('bN') + ' × ' + r2(ctl.num('bK')) + ' kWh، تنربط حسب دليل المصنّع للوصول لـ ' + r1(B.V) + ' V، بقضبان/كوابل متساوية الطول لكل وحدة.',
      'كابل البطارية للانفيرتر: ' + (bc ? esc(bc.spec) + ' بطول ' + r1(bc.L) + ' m' : '—') + '، مع فيوز/قاطع DC قريب من البطارية (الجدول 4.6).',
      'وصّل كابل الاتصال (CAN/RS485) بين البطارية والانفيرتر، واضبط نوع البطارية بالانفيرتر قبل التشغيل.',
      'شد براغي الأطراف بالعزم من دليل البطارية، وغطّي الأطراف المكشوفة. شغل البطاريات بعدة معزولة بس.']);
    h += h3('5.7 تمديد كوابل الـ AC واللوحات') + steps([
      'كابل AC من الانفيرتر للوحة: ' + (ac ? esc(ac.spec) + '، ' + r1(ac.L) + ' m، التمديد: ' + esc(ac.der ? DR.METHODS[ac.der.method] || '' : '') : '—') + '.',
      gnd || (ac && ac.der && /buried|duct/.test(ac.der.method)) ? 'الكوابل المدفونة: خندق بعمق 0.8 m تقريباً، طبقة رمل ناعم 10 cm تحت وفوق الكابل، بلاط حماية وشريط تحذير فوقه، ومواسير بمرور الطرق (' + SRC.pr + ').' : '',
      'كل لوحة IP65 إذا برّا، ومسمّاة: «لوحة PV DC» و«لوحة PV AC»، وعليها مخطط الـ SLD.',
      'ترتيب الحمايات على اللوحة الرئيسية: قاطع الانفيرتر على بار منفصل مع حماية التسرب، والمانعة الـ AC بأقرب مكان للبار، وكلها على نفس التأريض.']);
    h += h3('5.8 التأريض والحماية من الصواعق') + steps([
      'وصّل كل الهياكل وإطارات الألواح (من فتحات التأريض بالإطار أو بملاقط تأريض) ببعض بكابل PE أصفر/أخضر 6 mm²، وصولاً لبار التأريض.',
      'بار التأريض للقضيب بكابل 16 mm² نحاس. القضيب: نحاس 1.5 m أو أكثر حسب التربة، وأقصى مقاومة أرضي 10 Ω (قيمة التصميم بالبرنامج، ' + 'IEC 60364-5-54' + ')؛ إذا أعلى، زيد قضبان أو حسّن التربة.',
      'المانعات الـ DC والـ AC بتنربط على نفس نقطة التأريض بأقصر كابل ممكن (أقل من 0.5 m إذا أمكن، ' + SRC.pr + ').',
      'إذا في نظام مانعة صواعق للمبنى، خلي الألواح ضمن منطقة حمايتها وبالمسافة الآمنة منها حسب IEC 62305.']);
    if (grid) h += h3('5.9 الربط مع الشبكة والموافقات') + steps([
      'قدّم طلب الربط لشركة التوزيع بالمخططات (SLD، الموقع، الداتا شيت) وحسب آلية «' + esc((J.MECH[f.mech] || J.MECH.netOn).ar) + '» (' + SRC.reg58 + ').',
      'بعد الموافقة ركّب النظام، ونسّق موعد الفحص مع الشركة، والشركة بتركّب/بتغيّر العداد: ' + J.meters(f.mech || 'netOn', ph).map(x => esc(x.ar)).join('، ') + '.',
      'ممنوع تشغيل النظام على الشبكة قبل موافقة الشركة وتركيب العداد.']);
    if (pump && PP && !PP.miss.length) h += h3('5.10 تركيب المضخة') + steps([
      'نزّل المضخة على عمق ' + (PP.depth ? r1(PP.depth) + ' m' : 'حسب البير') + ' بماسورة ' + (PP.p.d || '—') + ' mm، مع حبل ستانلس للأمان، ومحبس عدم رجوع فوق المضخة.',
      'كابل المضخة مخصص للغمر، مقطعه حسب جدول الموتور للطول (' + (PP.L ? r0(PP.L) : '—') + ' m من البير للخزان)، والوصلة تحت المي بعدة وصل مغمورة (Resin/heat-shrink).',
      'ركّب حساس جفاف البير (Dry-run probe) فوق المضخة، وعوامة الخزان، ووصّلهم على الـ VFD.',
      bat ? 'مع البطاريات (ضخ ليلي): الألواح والبطاريات على انفيرتر البطاريات، والمشغّل VFD ' + PP.vfd + ' kW بيتغذى من خرج الـ AC تبع الانفيرتر وبيشغّل الموتور (مش من الألواح مباشرة). ركّبه بالظل وبمكان مهوّى.'
        : 'المشغّل VFD ' + PP.vfd + ' kW بالظل وبمكان مهوّى، والألواح على مدخل الـ DC تبعه.',
      'قبل التشغيل: افحص اتجاه دوران الموتور (3 فاز) وعزل الكابل والموتور (Megger).']);
    if (U) h += h3('5.11 المحطة الكبيرة: الخنادق والمحطات والـ MV') + steps([
      'الخنادق: DC/LV بطول ' + r0(U.trDC) + ' m وMV بطول ' + r0(U.trMV) + ' m حسب المخطط 2.1. عمق DC/LV حوالي 0.8 m وMV حوالي 1.0 m مع رمل ناعم وبلاط وشريط تحذير (' + SRC.pr + ').',
      'محطات الانفيرتر/المحول: ' + U.nB + ' محطة (B على المخطط) على قواعد خرسانية بجانب الممرات، محول ' + U.trKVA + ' kVA لكل وحدة.',
      'كوابل الـ MV حسب الجدول (Al XLPE 18/30 kV)، بوصلات ونهايات (Terminations) من فني معتمد، وفحص جهد عالي (VLF) قبل التشغيل.',
      '' + (U.off ? 'لوحة الـ MV الرئيسية 33 kV مع الـ SCADA والقياس، ومحول التنزيل ولوحة أحمال المشروع (منفصل عن الشبكة).' : 'لوحة الـ MV الرئيسية 33 kV مع الـ SCADA والقياس عند نقطة الربط، والفحص والتشغيل مع NEPCO/شركة التوزيع.')]) + ctl.utilReport().replace('<div class="card"><h2>', '<div><h3>').replace('</small></h2>', '</small></h3>');
    add('inst', 'طرق التركيب خطوة بخطوة', h);
  }

  /* ---------- 6 · strings table ---------- */
  { const tOf = {}; if (Y && Y.n) Y.tables.forEach(t => t.mods.forEach(x => { if (x.idx == null) return; const k = Math.floor(x.idx / ns); (tOf[k] = tOf[k] || new Set()).add('T' + t.id); }));
    const Rt = (E && E.routes) || [], rows = [], vS = m.Voc * ns, vM = vocMax, iS = m.Isc;
    const big = nStr > 300 && Y && Y.tables && Y.tables.some(t => t.s0); /* big plant: one row per table (its strings, inverter, longest cable) instead of thousands of rows */
    const NT = U && U.net && U.net.tabs && U.net.tabs.length ? U.net.tabs.slice().sort((a, c) => a.ord - c.ord) : null, sL = U && U.strL;
    if (big && NT) { let bb = -1; NT.forEach(t => { if (t.b !== bb) { bb = t.b; rows.push('<tr class="x-grp"><td colspan="10"><b>بلوك ' + (t.b + 1) + '</b>: الطاولات بترتيب التركيب (' + NT.filter(q => q.b === t.b).length + ' طاولة)</td></tr>'); }
      const Ls = t.ss.map(z => sL ? sL[z[0] - 1] : null).filter(x => x != null);
      const ca = Math.cos(t.a || 0), sa = Math.sin(t.a || 0); rows.push('<tr' + LOC('الطاولة ' + t.lab, [[t.p[0] - ca * t.len / 2, t.p[1] - sa * t.len / 2], [t.p[0] + ca * t.len / 2, t.p[1] + sa * t.len / 2]], 2) + '><td><b>S' + t.ss.map(z => z[0]).join('، S') + '</b></td><td><b>' + t.lab + '</b> <span class="mute">(T' + t.id + ')</span></td><td class="n">' + ns + '</td><td class="n">' + t.ss.map(z => z[1] + (U.U.topo === 'central' ? ' مدخل ' : ' MPPT') + z[2]).join('<br>') + '</td><td class="n">' + (Ls.length ? r0(Math.max(...Ls)) : '—') + '</td><td class="n">' + r0(vS) + '</td><td class="n">' + r0(vM) + '</td><td class="n">' + r2(iS) + '</td><td class="x-blank"></td><td class="x-blank"></td></tr>'); }); }
    else if (big) Y.tables.forEach(t => { if (!t.s0) return; const ks = []; for (let k = t.s0 - 1; k < t.s1; k++) ks.push(k); const invs = new Set(ks.map(k => U && U.strInv && U.strInv[k] != null ? U.strInv[k] + 1 : Math.floor(k / Math.max(1, nstrI)) + 1)), Ls = ks.map(k => U && U.strL ? U.strL[k] : null).filter(x => x != null);
      rows.push('<tr><td><b>S' + t.s0 + (t.s1 > t.s0 ? '–S' + t.s1 : '') + '</b></td><td>T' + t.id + '</td><td class="n">' + ns + '</td><td class="n">INV' + [...invs].join('، INV') + '</td><td class="n">' + (Ls.length ? r0(Math.max(...Ls)) : '—') + '</td><td class="n">' + r0(vS) + '</td><td class="n">' + r0(vM) + '</td><td class="n">' + r2(iS) + '</td><td class="x-blank"></td><td class="x-blank"></td></tr>'); });
    else for (let k = 0; k < nStr; k++) { const inv = U && U.strInv && U.strInv[k] != null ? U.strInv[k] : Math.floor(k / Math.max(1, nstrI)), mp = Math.floor((k % Math.max(1, nstrI)) / Math.max(1, perMPPT)) + 1;
      rows.push('<tr' + (Rt[k] ? LOC('String S' + (k + 1), [Rt[k].first || Rt[k].c, Rt[k].last || Rt[k].c], 0.6) : '') + '><td><b>S' + (k + 1) + '</b></td><td>' + (tOf[k] ? [...tOf[k]].join('، ') : '—') + '</td><td class="n">' + ns + '</td><td class="n">INV' + (inv + 1) + (U ? '' : ' · MPPT' + mp) + '</td><td class="n">' + (U && U.strL && U.strL[k] != null ? r0(U.strL[k]) : Rt[k] ? r0(Rt[k].L) : dc ? r0(dc.L) : '—') + '</td><td class="n">' + r0(vS) + '</td><td class="n">' + r0(vM) + '</td><td class="n">' + r2(iS) + '</td><td class="x-blank"></td><td class="x-blank"></td></tr>'); }
    add('strt', 'جدول الـ Strings (للتوصيل والفحص)', tbl(['String', 'الطاولات', 'الألواح', 'الانفيرتر / MPPT', 'طول الكابل m', 'Voc STC V', 'Voc @' + T.tMin + '°C V', 'Isc STC A', 'Voc مقاس', 'Isc مقاس'], rows) +
      note('Voc STC = ' + ns + ' × ' + m.Voc + ' V. Voc بالبرد = ' + ns + ' × ' + m.Voc + ' × (1 + ' + m.betaVoc + '% × (' + T.tMin + ' − 25)) = ' + r0(vM) + ' V، ولازم ≤ ' + Math.min(v.Vmax, T.vSysMax) + ' V. طول الكابل من الرسمة (مسار الـ string للانفيرتر + النزول). توزيع الـ MPPT مقترح بالترتيب؛ وزّعهم بالتساوي على المداخل.' + (U && U.net && U.net.tabs ? ' رقم الطاولة بالموقع B<البلوك>-T<الترتيب>: بلوك 1 الأقرب للمدخل، وجوّا البلوك صف صف بالترتيب (اكتب الرقم على الطاولة)، والرقم بين القوسين هو رقمها بالتصميم. حامل الفيوز / مدخل كل string مرسوم تحت الانفيرتر أو بالكومباينر بالـ 3D.' : '')));
  }

  /* ---------- 6b · cable schedule of the plant (from → to, size, length, current, derated rating, voltage drop, protection), block by block ---------- */
  if (U && U.net) { const N = U.net, by = k => N.cables.filter(c => c.k === k), rows = [], f2 = x => r2(x);
    const grp = {}; by('str').forEach(c => { const h = c.to.split(' ')[0]; (grp[h] = grp[h] || []).push(c); });
    const hostRows = by(U.U.topo === 'central' ? 'dcm' : 'lv'); U.blocks.forEach(b => { rows.push('<tr class="x-grp"><td colspan="9"><b>بلوك ' + (b.b + 1) + '</b> · محطة ' + (b.b + 1) + ' (' + U.trKVA + ' kVA)</td></tr>');
      hostRows.filter(c => c.b === b.b).forEach(c => { const id = c.from.split(' ')[0], ss = grp[id] || [], Ls = ss.map(x => x.L), q = N.eq.find(e => e.id === id);
        if (ss.length) rows.push('<tr' + LOC(id + ' و ' + ss.length + ' string', q ? [q.p] : ss[0].pts, 1) + '><td>' + ss.length + ' × String → ' + id + '</td><td>' + esc(ss[0].type) + '</td><td class="n">' + (Ls.length ? r0(Math.min(...Ls)) + '–' + r0(Math.max(...Ls)) : '—') + '</td><td class="n">' + r0(2 * Ls.reduce((a, x) => a + x, 0)) + '</td><td class="n">' + f2(ss[0].Ib) + '</td><td class="n">' + f2(ss[0].Iz) + '</td><td class="n">≤ ' + f2(Math.max(...ss.map(x => x.dv))) + '٪</td><td>' + esc(ss[0].prot) + '</td><td class="x-blank"></td></tr>');
        rows.push('<tr' + LOC(c.id, c.pts, 0.3) + '><td><b>' + esc(c.id) + '</b>: ' + esc(c.from) + ' → ' + esc(c.to) + '</td><td>' + esc(c.type) + '</td><td class="n">' + r0(c.L) + '</td><td class="n">' + r0(c.L * c.np) + '</td><td class="n">' + f2(c.Ib) + '</td><td class="n">' + f2(c.Iz) + '</td><td class="n">' + f2(c.dv) + '٪</td><td>' + esc(c.prot) + '</td><td class="x-blank"></td></tr>'); }); });
    if (U.pcs) { rows.push('<tr class="x-grp"><td colspan="9"><b>حاويات البطاريات</b> · ' + U.bat.pcs.n + ' محوّل PCS، ' + U.bat.n + ' حاوية</td></tr>'); [['PCS-AC', 'محوّل البطاريات PCS → لوحة LV بالمحطة', 'pcs_ac', 'MCCB ' + U.pcs.mccb + ' A'], ['PCS-DC', 'حاوية البطاريات → محوّل PCS (+ و −)', 'pcs_dc', 'فيوز gBat ' + U.pcs.fuse + ' A على + و −']].forEach(([id, ft, k, pt]) => { const c = U.cables.find(x => x.id === k);
      rows.push('<tr><td><b>' + id + '</b> × ' + c.n + ': ' + ft + '</td><td>' + esc(c.type) + '</td><td class="n">≤ ' + r0(c.Lmax) + '</td><td class="n">' + r0(c.Lsum * c.np) + '</td><td class="n">' + f2(c.Ib) + '</td><td class="n">' + f2(c.Iz) + '</td><td class="n">' + f2(c.dv) + '٪</td><td>' + pt + '</td><td class="x-blank"></td></tr>'); }); }
    by('mv').forEach(c => rows.push('<tr' + LOC(c.id, c.pts, 0.3) + '><td><b>' + esc(c.id) + '</b>: ' + esc(c.from) + ' → ' + esc(c.to) + '</td><td>' + esc(c.type) + '</td><td class="n">' + r0(c.L) + '</td><td class="n">' + r0(c.L) + '</td><td class="n">' + f2(c.Ib) + '</td><td class="n">' + f2(c.Iz) + '</td><td class="n">' + f2(c.dv) + '٪</td><td>' + esc(c.prot) + '</td><td class="x-blank"></td></tr>'));
    add('cabs', 'جدول الكوابل (Cable schedule) بلوك بلوك', tbl(['الكابل: من → لوين', 'النوع والمقطع', 'الطول m', 'المجموع m', 'Ib A', 'Iz بعد التخفيض A', 'هبوط الجهد', 'الحماية', 'مركّب ✓'], rows) +
      note('كل كابل مرسوم بمساره على الأرض بالـ 3D (تبويب الاتجاه والرسم ← 3D ← اختار البلوك)، واضغط عليه لتشوف من وين لوين ومواصفاته. أطوال الـ String لكابل + وحده (المجموع للـ + و −). Iz = تحمّل الجدول × معامل التخفيض (الحرارة، التجميع، الدفن). التسمية على الكابل بالموقع بنفس الرقم (S، AC-INV، MV).')); }

  /* ---------- 6b' · protection coordination of the plant: relay / breaker settings, selectivity checks with their equations, time–current curves ---------- */
  if (U && U.prot) add('prt', 'تنسيق الحمايات (إعدادات الريليهات والقواطع ومنحنيات الزمن والتيار)', note((U.off ? 'المشروع منفصل عن الشبكة: تيار القصر من الانفيرترات ' + (U.pcs ? 'ومحوّلات البطاريات ' : '') + 'بس، فالحماية الأساسية تفاضلية 87 ونقص جهد 27، والترتيب بيبدأ من مخرج الأحمال ثم الخطوط ثم المحولات. ' : 'كل حماية لازم تفصل قبل اللي فوقها: قاطع الانفيرتر ← ACB المحول ← ريليه المحول بالـ RMU ← ريليه الخط بلوحة الـ ' + U.U.mvKV + ' kV ← ريليه المدخل ← NEPCO. ') + (U.prot.ok ? '✓ كل الفحوصات ماشية.' : '⚠ في فحص ما ماشي، شوف الجدول.')) + coordHTML(U.prot, { esc }));

  /* ---------- 6b′ · detailed wiring, conductor by conductor (3D) ---------- */
  let XS = []; try { XS = xsItems(ctl); } catch (e) { XS = []; }
  { let W = null; try { W = wiringSpec(ctl); } catch (e) { W = null; } if (W && !W.err) { wir3d = W; const esc2 = x => String(x == null ? '' : x).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]);
    const xsCell = L => { const x = L.xs; if (!x) return '<span class="mute">' + (/قضبان/.test(L.lab || '') ? 'قضبان نحاس داخل اللوحة (من المورّد)' : 'نفس الكابل اللي قبله') + '</span>';
      return xsSVG(x.G, 'real') + '<div dir="ltr" style="font-size:11px">' + (x.kind === 'lv' ? x.G.bodies.length - 1 + '×' : x.kind === 'mv' ? '3×1×' : '1×') + x.A + ' mm²' + (x.Ape && x.Ape !== x.A ? ' +PE ' + x.Ape : '') + (x.np > 1 ? ' ×' + x.np : '') + ' · Ø ' + x.OD.toFixed(1) + ' mm</div>'; };
    let h = '<table><thead><tr><th>من</th><th>الموصلات</th><th>الكابل</th><th>المقطع بالحجم الحقيقي 1:1</th><th>إلى</th></tr></thead><tbody>'; W.links.forEach(L => { const a = W.panels.find(p => p.id === L.a), b = W.panels.find(p => p.id === L.b); h += '<tr><td>' + esc2(a && a.title) + '</td><td dir="ltr">' + esc2((L.types || []).join(' ')) + '</td><td>' + esc2(L.lab) + '</td><td style="text-align:center">' + xsCell(L) + '</td><td>' + esc2(b && b.title) + '</td></tr>'; });
    h += '</tbody></table>'; W.panels.forEach(p => { h += '<p><b>' + esc2(p.title) + ':</b> ' + p.els.map(e => esc2(e.lab || e.id) + (e.par ? ' (موصلة بالتوازي)' : '')).join(' ← ') + '</p>'; });
    add('wir', 'التوصيلات بالتفصيل: كل موصل من الـ strings لحد ' + (ctl.isOff() ? 'الأحمال' : 'الشبكة'), note('كل صندوق مرسوم مفتوح بالترتيب اللي بيمر فيه التيار. اضغط على أي سلك بالرسمة: بيضوي الموصل كله. سماكة كل سلك بالـ 3D بنسبة قطره الحقيقي، وعمود «المقطع بالحجم الحقيقي» مرسوم بالمليمتر 1:1: اطبع التقرير بمقياس 100٪ وحط الكابل فوق الرسمة.') + h, 'wir3d'); } }
  /* ---------- 6b″ · cable cross-sections at true size, from → to, and why each cable was chosen (derating included) ---------- */
  if (XS.length) add('xs', 'مقاطع الكوابل العرضية بالحجم الحقيقي: كل كابل من وين لوين وليش انختار (مع معاملات التخفيض)', note('كل كابل بالمشروع مرسوم مقطعه طبقة طبقة مكبّر وبالحجم الحقيقي 1:1 (بالطباعة على مقياس 100٪ بيطلع بالمليمتر الصح، وعلى الشاشة قريب منه). الأبعاد اسمية من مواصفات التصنيع (IEC 60228، EN 50618، IEC 60502-1/-2) والداتا شيت تبع المصنّع هي المرجع النهائي. الحساب: التيار المطلوب Ib ← تحمّل الجدول I₀ ← × كل معامل تخفيض (حرارة، تجميع، تربة، عمق) = Iz لازم ≥ Ib، وهبوط الجهد ≤ الحد، وبعدين ليش المقطع الأصغر ما بيمشي.') + xsHTML(XS, { esc }));
  /* ---------- 6c · worked example: one string from the module to the grid, every quantity with its equation ---------- */
  { let h = ''; try { h = sampleChain(ctl, { esc }); } catch (e) { h = ''; }
    if (h) add('smp', 'مثال محلول: من اللوح ' + (U && U.off ? 'للأحمال' : 'لنقطة الربط') + ' (كل التيارات والمقاسات والحمايات بالمعادلات)', note('مثال من هالمشروع: طاولة كاملة' + (U ? ' من البلوك 1' : '') + ' بكل سترينغاتها، كل سترينغ من أوله لآخره لمدخله، وبعدها خطوة خطوة لحد ' + (ctl.isOff() ? 'الأحمال' : 'الشبكة') + '، بنفس المعادلات اللي صمّم فيها البرنامج. اضغط على أي خطوة عليها 📍 بتفرجيك مكانها بالـ 3D فوق.') + h, 'smp3d'); }

  /* ---------- 6d · every abbreviation and symbol in plain Arabic, with its equation and source ---------- */
  add('gl', 'قاموس الاختصارات والرموز (شو يعني كل اختصار، معادلته، ومصدره)', note('كل اختصار بيطلع بالتقرير وبنوافذ الـ 3D مشروح هون. بالـ 3D كمان، كل نافذة تحتها قسم «📖 شو يعني كل اختصار ورقم هون» بالاختصارات اللي فيها بس.') + glossHTML({ off: ctl.isOff() }));

  /* ---------- 7 · bill of materials (no prices) ---------- */
  { const Q = buildQuote(ctl); let h = '';
    if (!Q.miss) Q.sections.forEach(s => { h += h3(esc(s.k)) + tbl(['البند', 'المواصفة', 'الكمية', 'الوحدة'], s.items.map(i => '<tr><td><b>' + esc(i.k) + '</b></td><td>' + esc(i.spec) + '</td><td class="n">' + fmt(i.qty, 2) + '</td><td>' + esc(i.unit) + '</td></tr>')); });
    if (ST) h += h3('قطع الهيكل بالتفصيل') + ctl.bomTable(ST);
    h += h3('مواد مساعدة واستهلاكية') + tbl(['البند', 'الكمية', 'المصدر'], [
      tr3('ربطات كوابل مقاومة UV / ستانلس', Math.ceil(c.nModules * 4 + nStr * 10) + ' قطعة', '4 لكل لوح + 10 لكل string (' + SRC.pr + ')'),
      tr3('كوسات (Lugs) وتيرمينالات للـ AC' + (B ? ' والبطارية' : ''), (nInv * (ph3 ? 5 : 3) * 2 + (B ? nInv * 4 : 0)) + ' قطعة', 'طرفين لكل موصل (' + SRC.pr + ')'),
      tr3('جلبة حرارية (Heat shrink) وشريط عازل', '1 مجموعة', SRC.pr),
      tr3('ملصقات تحذير وتسمية (DC/AC، «جهد DC وقت النهار»، مصدرين للتغذية، أرقام الـ strings)', (nStr * 2 + 10) + ' ملصق', SRC.iec62446 + ' / ' + SRC.iec712),
      tr3('سيليكون/مادة عزل مائي لمكان البراغي', gnd ? '—' : '1 مجموعة', SRC.pr),
      tr3('دهان جلفنة على البارد', '1 – 2 علبة', SRC.pr),
      tr3('وصلات MC4 احتياط', Math.max(4, Math.ceil(nStr * 0.1) * 2) + ' زوج', '10٪ احتياط (' + SRC.pr + ')')]);
    add('bom', 'قائمة المواد الكاملة للموقع (بدون أسعار)', h + note('الكميات من التصميم ومن عرض السعر (الكوابل +5٪ هدر). الأسعار بتبويب عرض السعر.'));
  }

  /* ---------- 8 · tools, equipment and PPE ---------- */
  { const t = [
      ['عدة كبس MC4 ومفاتيح فك MC4', 'تركيب وصلات الـ DC (من نفس ماركة الوصلات)'], ['قطّاعة ومقشرة كوابل', 'كوابل DC وAC'], ['كبّاسة كوسات هيدروليك', 'كوابل AC' + (B ? ' والبطارية' : '') + ' ≥ 16 mm²'],
      ['مفتاح عزم (Torque wrench) 5–50 N·m', 'ملاقط الألواح وأطراف اللوحات والبطاريات'], ['دريل وشنيور ورؤوس خرسانة/حديد', 'التثبيت'], ['صاروخ قص ولحام وعدة جلفنة', 'تعديل الهيكل بالموقع'],
      ['ميزان مية / ليزر ومتر وميزان زاوية', 'استقامة الهيكل والميل ' + (Y ? r1(Y.tilt) : '') + '°'], ['بوصلة/GPS', 'اتجاه الصفوف Az ' + (Y ? r1(Y.az) : '') + '°'],
      ['ملتيميتر CAT III ' + (vocMax > 1000 ? '1500' : '1000') + ' V DC', 'القطبية وVoc (أعلى Voc متوقع ' + r0(vocMax) + ' V)'], ['كلامب ميتر DC/AC', 'Isc والتيارات'],
      ['جهاز فحص عزل (Insulation tester) ' + (vocMax > 500 ? '1000' : '500') + ' V', 'فحص عزل الـ strings (' + SRC.iec62446 + ')'], ['جهاز قياس مقاومة الأرضي', '≤ 10 Ω'],
      ['جهاز قياس إشعاع شمسي وحرارة اللوح', 'مقارنة Isc وVoc المقاسة بالمتوقعة'], ['جهاز فحص RCD', 'فحص حماية التسرب'], ['جهاز منحنى I-V (اختياري)', 'فحص فئة 2 حسب ' + SRC.iec62446],
      gnd ? ['جهاز مساحة، باجر/حفارة، خلاطة', 'القواعد والخنادق'] : ['رافعة/ونش وسقالة أو سلالم آمنة', 'رفع الألواح والحديد للسطح'], ['لابتوب وكابل/تطبيق الانفيرتر', 'الإعدادات والمراقبة']].filter(Boolean);
    const p = [['خوذة ونظارة وحذاء سلامة', 'لكل الفريق'], ['كفوف معزولة Class 0 (1000 V AC / 1500 V DC)', 'شغل الـ DC والبطاريات'], ['حزام أمان مع نقطة تثبيت', !gnd ? 'إجباري على السطح' : 'للرافعة/الارتفاع'],
      ['قفل وتعليق (LOTO) ولافتات «لا تشغّل»', 'قبل أي شغل على اللوحات'], ['طفاية حريق CO₂ / بودرة', 'جنب اللوحات' + (B ? ' والبطاريات' : '')], ['شنطة إسعاف', 'بالموقع']];
    add('tools', 'العدة والأدوات ومعدات السلامة', tbl(['العدة', 'لشو'], t.map(([a, b]) => '<tr><td><b>' + a + '</b></td><td>' + b + '</td></tr>')) + h3('معدات الحماية الشخصية') + tbl(['المعدات', 'متى'], p.map(([a, b]) => '<tr><td><b>' + a + '</b></td><td>' + b + '</td></tr>')) +
      h3('قواعد السلامة بالموقع') + steps(['الألواح بتولّد جهد DC طول ما في ضو، وما في شي بيطفيها: اشتغل على الـ DC والمفاتيح مفتوحة أو الألواح مغطاة.', 'ما تفصل وصلة MC4 وفيها تيار (افتح فاصل الـ DC أول): قوس الـ DC بيحرق.',
        !gnd ? 'على السطح: حواجز أو حزام أمان على أي حافة، وما حدا بيشتغل لحاله.' : '', 'افصل الـ AC والـ DC' + (B ? ' والبطاريات' : '') + ' وقفّلهم (LOTO) قبل أي شغل على الانفيرتر أو اللوحات.', 'الحفر والخنادق: سياج وإشارات، وانتبه لخدمات تحت الأرض.']));
  }

  /* ---------- 9 · testing and commissioning ---------- */
  { const vIns = vocMax < 120 ? [250, 0.5] : vocMax <= 500 ? [500, 1] : [1000, 1];
    const vc = t => r0(S.vocAt(m, t) * ns);
    let h = h3('9.1 الفحوصات قبل التشغيل (لكل string)') + steps([
      'فحص بصري: الهيكل والملاقط مشدودة، ما في كوابل مشدودة أو على حواف، الوصلات مسكّرة، الملصقات موجودة.',
      'استمرارية التأريض: بين كل هيكل وبار التأريض (القيمة لازم تكون صغيرة جداً، عادة أقل من 1 Ω — ' + SRC.pr + ').',
      'القطبية: لكل string قبل ما تسكّر الفيوز/الفاصل. قطبية غلط ممكن تخرّب الانفيرتر.',
      'Voc لكل string ومقارنتها بالمتوقع على حرارة اللوح وقت القياس (الجدول تحت). الفرق بين الـ strings المتشابهة لازم يكون صغير (حوالي ±5٪ — ' + SRC.pr + ')، الفرق الكبير يعني لوح مش موصول أو معكوس.',
      'Isc لكل string: المتوقع ≈ ' + r2(m.Isc) + ' A × (الإشعاع المقاس ÷ 1000). مثلاً على 800 W/m² ≈ ' + r2(m.Isc * 0.8) + ' A (' + SRC.iec62446 + ').',
      'مقاومة العزل: بجهد فحص ' + vIns[0] + ' V بين (+ و −) والأرضي، القيمة لازم ≥ ' + vIns[1] + ' MΩ (' + SRC.iec62446 + '، على أعلى جهد للنظام ' + r0(vocMax) + ' V).',
      'مقاومة الأرضي ≤ 10 Ω (قيمة التصميم).',
      'فحص حماية التسرب RCD: بتفصل على تيارها المقنن خلال ≤ 300 ms (IEC 61008 / IEC 60364-6).']);
    h += h3('Voc المتوقع للـ string على حرارة اللوح') + tbl(['حرارة اللوح °C', String(T.tMin), '15', '25', '45', '60'], ['<tr><td><b>Voc للـ string (V)</b></td><td class="n">' + vc(T.tMin) + '</td><td class="n">' + vc(15) + '</td><td class="n">' + vc(25) + '</td><td class="n">' + vc(45) + '</td><td class="n">' + vc(60) + '</td></tr>']) +
      note('Voc(T) = ' + ns + ' × ' + m.Voc + ' × (1 + ' + m.betaVoc + '% × (T − 25)) — معامل الحرارة من الداتا شيت.');
    h += h3('9.2 خطوات التشغيل الأول') + steps([
      'كل المفاتيح مفتوحة. ' + (B ? 'شغّل البطاريات أول وتأكد إنها بتتواصل مع الانفيرتر.' : ''), 'سكّر فيوزات/فواصل الـ DC string string، وتأكد من الجهد على مدخل الانفيرتر.',
      grid ? 'سكّر قاطع الـ AC (بعد موافقة شركة التوزيع)، الانفيرتر بيفحص الشبكة وبيبلش يشتغل بعد مدة الانتظار تبعه.' : 'شغّل الانفيرتر، وبعدين وصّل الأحمال تدريجياً.',
      'افحص قراءات الانفيرتر: جهد وتيار كل MPPT، القدرة، ما في أخطاء عزل (Riso) أو تسرب.', grid && f.mech === 'zero' ? 'افحص منع التصدير: اطفي الأحمال وتأكد إن العداد الذكي ما بيسجل تصدير.' : '',
      'فعّل المراقبة (WiFi/4G) وسجّل حساب العميل.', 'قيس القدرة والجهد وسجّلها بالجدول تحت كمرجع للأداء.']);
    h += h3('9.3 نموذج الاستلام والفحص') + chk([
      ['عدد الألواح', c.nModules + ' لوح'], ['عدد الـ strings × الألواح', nStr + ' × ' + ns], ['الميل / الاتجاه', (Y ? r1(Y.tilt) + '° / Az ' + r1(Y.az) + '°' : r1(ctl.num('tilt')) + '°')],
      ['Voc أعلى string (حرارة اللوح وقت القياس)', '≈ ' + vc(25) + ' V على 25°C'], ['Isc', '≈ ' + r2(m.Isc) + ' A × G/1000'], ['مقاومة العزل', '≥ ' + vIns[1] + ' MΩ على ' + vIns[0] + ' V'],
      ['مقاومة الأرضي', '≤ 10 Ω'], ['RCD', '≤ 300 ms'], ['جهد الـ AC', ph3 ? '400 V بين الفازات / 230 V فاز-نيوترال' : '230 V'], ['التردد', '50 Hz'],
      B ? ['تواصل البطارية مع الانفيرتر', 'شغّال، SOC ظاهر'] : null, grid ? ['تركيب العداد من شركة التوزيع', J.meters(f.mech || 'netOn', ph).map(x => x.sh).join(' + ')] : null,
      ['الملصقات والتسمية', 'موجودة على كل اللوحات والكوابل'], ['المراقبة', 'شغّالة']]) +
      '<div class="x-sign"><div>المهندس المنفذ: ____________ التوقيع: ________ التاريخ: ______</div><div>المشرف / العميل: ____________ التوقيع: ________ التاريخ: ______</div></div>';
    add('test', 'الفحص والتشغيل والاستلام', h);
  }

  let PH = null;
  /* ---------- 10 · schedule and crew ---------- */
  { const mpd = val('xMpd'), kgd = val('xKgd'), spd = val('xSpd'), crew = val('xCrew'), d = x => Math.max(0.5, Math.ceil(x * 2) / 2);
    const P = [['تجهيز الموقع واستلام المواد', 1, 'ثابت'], gnd && ST ? ['القواعد/الحفر', d(ST.nL * ST.tables.reduce((a, t) => a + t.nf, 0) / 40), '40 قاعدة باليوم (افتراض)'] : null,
      ST ? ['تركيب الهيكل', d(ST.steelKg / kgd), r0(ST.steelKg) + ' kg ÷ ' + kgd + ' kg/يوم'] : ['تركيب الهيكل', d(c.nModules / mpd), 'بدون رسمة: نفس مدة الألواح'], ['تركيب الألواح', d(c.nModules / mpd), c.nModules + ' لوح ÷ ' + mpd + ' لوح/يوم'],
      ['توصيل الـ strings وكوابل الـ DC', d(nStr / spd), nStr + ' string ÷ ' + spd + '/يوم'], ['الانفيرتر واللوحات وكوابل الـ AC والتأريض', d(1 + nInv * 0.5), '1 يوم + نص يوم لكل انفيرتر'], B ? ['البطاريات', d(0.5 + (ctl.num('bN') || 0) * 0.1), 'نص يوم + 0.1 يوم لكل وحدة'] : null,
      U ? ['الخنادق وكوابل الـ MV والمحطات', d((U.trDC + U.trMV) / 150), r0(U.trDC + U.trMV) + ' m خنادق ÷ 150 m/يوم'] : null, pump ? ['تنزيل المضخة والـ VFD', 1, 'ثابت'] : null, ['الفحص والتشغيل والتسليم', 1, 'ثابت']].filter(Boolean);
    const tot = P.reduce((a, p) => a + p[1], 0);
    PH = P.map(p => ({ name: p[0], days: p[1], how: p[2], kind: /تجهيز الموقع/.test(p[0]) ? 'start' : /الفحص والتشغيل|المضخة/.test(p[0]) ? 'end' : /الخنادق/.test(p[0]) ? 'par' : 'block' })); // for the crew scheduler (lib/engine/or2.js)
    add('plan', 'البرنامج الزمني المقترح وفريق العمل', tbl(['المرحلة', 'المدة (يوم عمل)', 'كيف انحسبت'], P.map(p => '<tr><td><b>' + p[0] + '</b></td><td class="n">' + p[1] + '</td><td class="mute">' + p[2] + '</td></tr>').concat(['<tr class="pk"><td><b>المجموع</b></td><td class="n"><b>' + tot + '</b></td><td class="mute">بفريق ' + crew + ' أشخاص، بدون أيام موافقات شركة التوزيع</td></tr>'])) +
      note('المعدلات (ألواح/يوم، kg حديد/يوم، strings/يوم، عدد الفريق) افتراضات خبرة بتتعدّل من الخانات فوق التقرير وبتنحفظ مع المشروع. الفريق المقترح: فني كهرباء مرخّص + فنيين تركيب + لحّام للهيكل، ومهندس مشرف.'));
  }

  /* ---------- 11 · handover ---------- */
  add('docs', 'التسليم والوثائق وملاحظات مهمة', steps([
    'مخططات التنفيذ الفعلي (As-built): المخطط العام، الـ Strings، والـ SLD مع أي تغيير صار بالموقع.', 'نماذج الفحص الموقّعة (القسم 9) وقراءات كل string.',
    'الداتا شيت وكفالات الألواح والانفيرتر' + (B ? ' والبطاريات' : '') + ' مع الأرقام التسلسلية.', 'دليل التشغيل والإطفاء الطارئ للعميل، ومعلومات المراقبة.',
    grid ? 'موافقة شركة التوزيع ومحضر تركيب العداد (' + SRC.reg58 + ').' : '', 'برنامج الصيانة: تنظيف الألواح (حسب الغبار، عادة كل 2–4 أسابيع بالأردن — ' + SRC.pr + ')، وفحص الشد والوصلات والعزل سنوياً.']) +
    note('هالتقرير مبني على التصميم الأولي بالبرنامج. المقاطع الإنشائية والقواعد بتحتاج اعتماد مهندس إنشائي، وأي عزم أو مسافة أو طريقة تثبيت بدليل المصنّع بتتقدّم على اللي هون. إذا تغيّر أي شي بالموقع، عدّل التصميم بالبرنامج وطلّع التقرير من جديد.'));

  let smp3d = null; try { smp3d = sampleSpec(ctl); } catch (e) { smp3d = null; }
  return { sections: out, pump, PP, U, kWp: c.kWp, smp3d, wir3d, phases: PH };
}
