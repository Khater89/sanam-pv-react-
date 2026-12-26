/* eslint-disable */
const __root = {};
/* Jordan rules v0.1 — sizing limits, retail tariffs and net-value billing.
   Sources (each value carries its own src so the report can print it):
   - REG58  = نظام رقم 58 لسنة 2024 (الجريدة الرسمية عدد 5948، 2/9/2024) — tables 2/3/4, art. 3–9
   - GUIDE  = الدليل الإرشادي لتنظيم ربط منشآت مصادر الطاقة المتجددة على نظام التوزيع (EMRC), art. 5, 10, annex 8
   - TAR22  = EMRC retail tariff restructuring effective 1/4/2022 (Al-Mamlaka / Attaqa reports)
   Values are editable in the UI: tariffs change and a draft amendment (Sept 2026, not in force) is pending. */
(function (root) {
  'use strict';

  var SRC = {
    REG58: 'نظام 58/2024 (ج.ر 5948)',
    GUIDE: 'دليل الهيئة لربط منشآت الطاقة المتجددة',
    TAR22: 'تعرفة الهيئة من 1/4/2022',
    TOU24: 'التعرفة المرتبطة بالزمن — الهيئة، نافذة من 1/7/2024 (بترا)',
    DRAFT26: 'مشروع نظام معدّل أيلول 2026 — غير نافذ لحد ما ينشر بالجريدة الرسمية'
  };

  /* ---------- sizing constants ---------- */
  var SIZING = {
    kWhPerKWMonth: 150, kWhPerKWMonthSrc: SRC.REG58 + ' م8/ز — 1 ك.و = 150 ك.و.س/شهر',
    dcacMax: { '1ph': 1.5, '3ph': 1.2 }, dcacSrc: SRC.REG58 + ' م9/ج ؛ ' + SRC.GUIDE + ' م5/3',
    domCap: { '1ph': 3.68, '3ph': 10 }, domCapSrc: SRC.REG58 + ' م5/ج — المنزلي: 100% من معدل الاستهلاك وبحد 16 أمبير لكل طور: سنغل فيز 1 × 230 × 16 = 3.68 kW، و3 فاز 10 kW (أكبر انفيرتر قياسي تحت 3 × 230 × 16 = 11.04 kW)',
    ampPerPhase: 16, vPhase: 230, ampSrc: SRC.GUIDE + ' م5/11 — المنزلي ≤ 16 أمبير/طور',
    // EMRC "small" installations = ≤16 A/phase (G98); bigger = "large" (G99)
    inverterSizes: {
      '1ph': [1, 1.5, 2, 2.2, 2.5, 3, 3.6, 3.68, 4, 4.6, 5, 6],
      '3ph': [3, 4, 5, 6, 8, 10, 11, 12, 15, 17, 20, 25, 30, 33, 36, 40, 50, 60, 75, 100, 110, 125, 150, 175, 196, 215, 250, 300, 320, 330, 350]
    }
  };
  function ampLimitKW(phase) { return phase === '1ph' ? SIZING.domCap['1ph'] : SIZING.domCap['3ph']; } // residential cap (REG58 art.5/ج, 16 A per phase): 3.68 kW single-phase (1 × 230 × 16), 10 kW three-phase (largest standard inverter under 3 × 230 × 16 = 11.04 kW)
  /* domestic subscription phase (homes / villas / farms on the grid): the system is sized on the client's own input (bills in kWh or JD, or a typed kWp)
     and the phase follows it. Single phase carries at most 3.68 kW AC; an input a little above that (up to 4 kW AC) stays single phase, clamped at
     3.68 kW, because moving to 3-phase for a few hundred watts isn't worth it. From 4 kW AC up it is 3-phase, up to the 10 kW AC cap.
     4 kW AC = 600 kWh/month at 150 kWh/kW, or 6 kWp at the single-phase DC/AC 1.5. The client can still ask for 3-phase (or single phase) by hand. */
  var PHASE_SWITCH_KW = 4;
  var PHASE_SWITCH_KWH = PHASE_SWITCH_KW * SIZING.kWhPerKWMonth; // 600
  var PHASE_SWITCH_KWP = PHASE_SWITCH_KW * SIZING.dcacMax['1ph']; // 6
  function phaseForKWp(kwDC) { return kwDC < PHASE_SWITCH_KWP - 1e-6 ? '1ph' : '3ph'; }
  function suggestPhase(monthlyAvg) { return monthlyAvg >= PHASE_SWITCH_KWH - 1e-9 ? '3ph' : '1ph'; }

  /* ---------- connection mechanisms (REG58 table 1 / GUIDE art.5/20) ---------- */
  var MECH = {
    netOn:   { ar: 'صافي القيمة — نفس الموقع', capPct: { domestic: 1.0, other: 0.5 },
               sectors: ['dom_sub', 'dom_nosub', 'ind_small', 'ind_med', 'agri', 'hotel'], gridFee: true,
               src: SRC.REG58 + ' م4–5 ؛ ' + SRC.GUIDE + ' جدول 1' },
    netOff:  { ar: 'صافي القيمة — خارج الموقع (≥30 ك.و)', capPct: { domestic: 0, other: 0.5 },
               sectors: ['ind_small', 'ind_med', 'agri', 'hotel'], gridFee: true, minKW: 30, src: SRC.REG58 + ' م3' },
    zero:    { ar: 'التصدير الصفري', capPct: { domestic: 1.0, other: 1.0 }, sectors: 'all_but_extr_bank_regular', gridFee: true,
               src: SRC.REG58 + ' م6' },
    sellAll: { ar: 'تصدير الكل واستجرار الكل', capPct: { domestic: 1.0, other: 1.0 }, sectors: 'all', gridFee: false,
               src: SRC.REG58 + ' م7 ؛ ' + SRC.GUIDE + ' م5/4' }
  };

  /* ---------- wheeling (off-site net value) charges and losses (REG58 table 1, art.4/ب،د) ----------
     the PV energy carried from the plant to the consumer's meter pays a wheeling charge per kWh and loses a share on the way */
  var WHEEL = { src: SRC.REG58 + ' جدول 1 (بدل النقل والفاقد)',
    v: { dist: { ar: 'النظام والمستهلك على شبكة التوزيع', fils: 6, loss: 0.07 },
         trans: { ar: 'النظام والمستهلك على شبكة النقل', fils: 2.3, loss: 0.045 },
         t2d: { ar: 'النظام على النقل والمستهلك على التوزيع', fils: 8.3, loss: 0.115 } } };

  /* ---------- plain-language technical rules of each mechanism (REG58 + GUIDE), for the screen ---------- */
  function mechRules(mech, sector) {
    var dom = isDomestic(sector), bb = dom ? BUYBACK.domestic : BUYBACK.other, fee = GRIDFEE.v[sector], R = [];
    var common = [
      ['نسبة DC/AC', 'الألواح ≤ 1.2 × الانفيرتر للـ 3 فاز، و≤ 1.5 × للسنغل فيز', SRC.REG58 + ' م9/ج'],
      ['العداد', (mech === 'zero' ? 'عداد الاستهلاك + عداد ذكي لمنع التصدير مع محولات تيار (CT)' : mech === 'sellAll' ? 'عداد توليد على خط الألواح + عداد استهلاك للأحمال' : mech === 'netOff' ? 'عداد بموقع التوليد + عداد ثنائي الاتجاه بموقع الاستهلاك' : 'عداد ثنائي الاتجاه من شركة التوزيع') + '، وكلفة تركيبه واستبداله على المستخدم', SRC.REG58 + ' م8/ب'],
      ['كلفة الربط', 'كلفة الربط وأي تقوية للشبكة على المستخدم', SRC.REG58 + ' م8/ج'],
      ['تغيير الآلية', 'بتقدر تطلب تغيير آلية الربط لاحقاً حسب الدليل', SRC.REG58 + ' م9/و']];
    var feeRow = ['بدل خدمات الشبكة', (fee != null ? fee : 0) + ' دينار لكل ك.و AC بالشهر لهالقطاع (ما بيتغطى من الفائض)', GRIDFEE.src + ' ؛ م9/أ'];
    var dom16 = ['حد المنزلي', '16 أمبير لكل طور: سنغل فيز 3.68 kW، و3 فاز 10 kW بالأداة (النص بيوصل 11.04)', SRC.REG58 + ' م5/ج'];
    if (mech === 'netOn') R = [
      ['شو هي', 'الألواح عندك بنفس الموقع: اللي بتستهلكه من الشمس مباشرة بيوفر، والفائض بيطلع عالشبكة وبيتقاص مع اللي بتسحبه', MECH.netOn.src],
      ['مين بيستفيد', 'المنزلي والصناعي الصغير والمتوسط والزراعي والفندقي (الجدول 1)', SRC.GUIDE + ' جدول 1'],
      ['الحجم الأقصى', dom ? '100٪ من معدل استهلاك آخر 12 فاتورة (كل 150 ك.و.س/شهر = 1 ك.و AC)' : '50٪ من معدل استهلاك آخر 12 فاتورة (كل 150 ك.و.س/شهر = 1 ك.و AC)', SRC.REG58 + ' م5/ب،ج ؛ م8/ز'],
      ['التقاص', 'كل شهر على 3 فترات: 05–17، 17–23، 23–05. بكل فترة المستجر ناقص المصدّر', PERIODS.src],
      ['الفائض', 'إذا صدّرت أكثر ما سحبت بالفترة، الفرق بينحسبلك ' + bb + ' فلس/ك.و.س، بيتدوّر شهرياً وبيتصفّر آخر كانون الأول', BUYBACK.src + ' ؛ ' + SRC.GUIDE + ' م10'],
      feeRow].concat(dom ? [dom16] : []);
    else if (mech === 'netOff') R = [
      ['شو هي', 'الألواح بموقع ثاني (أرض مثلاً)، والكهرباء بتنتقل على الشبكة وبتتقاص مع فاتورة موقعك (الوشاح)', SRC.REG58 + ' م3/أ ؛ م4'],
      ['مين بيستفيد', 'الصناعي الصغير والمتوسط والزراعي الصغير والفندقي بس، مش المنزلي', SRC.REG58 + ' م4'],
      ['الحجم', 'أقل شي 30 ك.و، وأكثر شي 50٪ من معدل استهلاك آخر 12 فاتورة', SRC.REG58 + ' م4/ج'],
      ['المنطقة', 'إذا النظام على شبكة التوزيع لازم يكون ضمن منطقة نفس شركة التوزيع', SRC.REG58 + ' م4'],
      ['بدل النقل والفاقد', 'على التوزيع: 6 فلس/ك.و.س + فاقد 7٪. على النقل: 2.3 فلس + 4.5٪. من النقل للتوزيع: 8.3 فلس + 11.5٪. الأداة بتحسب حالة التوزيع', WHEEL.src],
      ['الفائض', 'بينحسب ' + bb + ' فلس/ك.و.س، وبيتدوّر شهرياً لآخر السنة', BUYBACK.src],
      feeRow];
    else if (mech === 'zero') R = [
      ['شو هي', 'النظام بيغذي أحمالك بس، وما بيطلع ولا ك.و.س عالشبكة: لازم جهاز منع تصدير (export limiter / zero-export meter)', SRC.REG58 + ' م6'],
      ['مين', 'كل القطاعات ما عدا الاعتيادي والصناعات الاستخراجية والبنوك، فهي الطريقة المتاحة للتجاري والمستشفيات والاتصالات اللي ما إلهم صافي القيمة', SRC.REG58 + ' م6'],
      ['الحجم الأقصى', '100٪ من معدل استهلاك آخر 12 فاتورة' + (dom ? '، وللمنزلي حد 16 أمبير/طور' : ''), SRC.REG58 + ' م6/ب'],
      ['الفائض', 'ما في: اللي ما بتستهلكه بنفس اللحظة بيضيع (بيتقص الإنتاج)', SRC.REG58 + ' م6'],
      feeRow];
    else if (mech === 'sellAll') R = [
      ['شو هي', 'كل إنتاجك بينباع لشركة الكهرباء، وكل استهلاكك بتشتريه بالتعرفة العادية، والموقع ما بيفرق', SRC.REG58 + ' م7'],
      ['الحجم الأقصى', '100٪ من معدل استهلاك آخر 12 فاتورة' + (dom ? '، وللمنزلي حد 16 أمبير/طور' : ''), SRC.REG58 + ' م7/ج'],
      ['سعر البيع', bb + ' فلس/ك.و.س لكل الإنتاج (الجدول 3)، والرصيد بيتدوّر شهرياً وبيتصفّر آخر السنة', BUYBACK.src + ' ؛ ' + SRC.REG58 + ' م7/د'],
      ['بدل خدمات الشبكة', 'معفاة (الآلية الوحيدة اللي ما بتدفع بدل شبكة)', SRC.REG58 + ' م9/أ']];
    return R.concat(common);
  }

  /* ---------- the most suitable scheme for a tariff sector (the user can still change it) ----------
     1) same-site net value where the sector may use it: what the panels feed the building saves the full retail price, and the surplus
        is netted per period before it is bought at the buy-back price — the best value of all;
     2) otherwise zero export: the PV only feeds the building, so every kWh saves the retail price (120–216 fils) instead of being sold at 40;
     3) otherwise export-all / import-all. Off-site (wheeling) is never automatic: it needs a second site and ≥ 30 kW. */
  function mechOk(mech, sector) { var m = MECH[mech]; if (!m) return false; if (m.sectors === 'all') return true; if (Array.isArray(m.sectors)) return m.sectors.indexOf(sector) >= 0; return sector !== 'extractive' && sector !== 'bank'; }
  function bestMech(sector) {
    var T = TARIFF[sector] || {}, imp = T.tou ? T.tou.part : (T.bands ? T.bands[0][1] : 120), bb = isDomestic(sector) ? BUYBACK.domestic : BUYBACK.other;
    if (mechOk('netOn', sector)) return { mech: 'netOn', why: 'القطاع مسموحله صافي القيمة بنفس الموقع (الجدول 1): اللي بتستهلكه من الألواح بيوفر سعر الشراء كامل (' + imp + ' فلس)، والفائض بيتقاص مع المستجر بنفس الفترة قبل ما ينحسب ' + bb + ' فلس. هاي أعلى قيمة للك.و.س.' };
    if (mechOk('zero', sector)) return { mech: 'zero', why: 'القطاع مش مسموحله صافي القيمة (الجدول 1). التصدير الصفري أحسن من تصدير الكل: كل ك.و.س من الألواح بيوفر ' + imp + ' فلس من فاتورتك، بينما بتصدير الكل كان بينباع بـ ' + bb + ' فلس بس. بالتصدير الصفري ما في بيع ولا سعر تصدير، وبدل الشبكة بينطبق (م9/أ). صمّم على الحمل النهاري عشان ما يضيع إنتاج.' };
    return { mech: 'sellAll', why: 'القطاع ما إله غير تصدير الكل واستجرار الكل: كل الإنتاج بينباع بـ ' + bb + ' فلس، والاستهلاك بالتعرفة العادية، وبدون بدل شبكة.' };
  }

  /* ---------- the meters each scheme needs (what the distribution company installs / what the user adds) ---------- */
  function meters(mech, ph) {
    var p = ph === '1ph' ? 'سنغل فيز' : '3 فاز';
    if (mech === 'zero') return [
      { id: 'imp', sh: 'عداد استهلاك', ar: 'عداد الاستهلاك (الحالي)', spec: 'عداد شركة التوزيع ' + p + '، استجرار بس', where: 'مدخل الخدمة', who: 'شركة التوزيع' },
      { id: 'lim', sh: 'عداد ذكي (منع تصدير)', ar: 'عداد ذكي لمنع التصدير + محولات تيار CT', spec: 'Smart meter ' + p + ' (Modbus RS485) مربوط على الانفيرتر، CT على كوابل الخدمة بعد العداد', where: 'لوحة التوزيع الرئيسية', who: 'المستخدم (مع الانفيرتر)', comm: true },
      { id: 'rpr', sh: 'ريليه قدرة عكسية', ar: 'ريليه منع القدرة العكسية (حماية احتياطية)', spec: 'Reverse power relay 32، بيفصل الانفيرتر إذا صار تصدير', where: 'لوحة التوزيع الرئيسية', who: 'المستخدم (بالأنظمة الكبيرة أو إذا طلبته الشركة)' }];
    if (mech === 'sellAll') return [
      { id: 'gen', sh: 'عداد توليد (تصدير)', ar: 'عداد التوليد (تصدير)', spec: 'عداد ' + p + ' بيقيس كل إنتاج الألواح، على خط ربط مستقل', where: 'بين الانفيرتر والشبكة مباشرة', who: 'شركة التوزيع' },
      { id: 'imp', sh: 'عداد استهلاك', ar: 'عداد الاستهلاك (الحالي)', spec: 'عداد شركة التوزيع، استجرار بس، الأحمال كلها من الشبكة', where: 'مدخل الخدمة', who: 'شركة التوزيع' }];
    if (mech === 'netOff') return [
      { id: 'gen', sh: 'عداد موقع الألواح', ar: 'عداد موقع التوليد (ثنائي الاتجاه)', spec: 'عداد ' + p + ' عند نقطة ربط النظام بموقع الألواح', where: 'موقع الألواح', who: 'شركة التوزيع' },
      { id: 'bi', sh: 'عداد موقع الاستهلاك (موقع ثاني)', ar: 'عداد موقع الاستهلاك (ثنائي الاتجاه)', spec: 'عداد ذكي بموقعك، الإنتاج المنقول بيتقاص معه بعد خصم الفاقد', where: 'موقع الاستهلاك (موقع ثاني)', who: 'شركة التوزيع' }];
    return [{ id: 'bi', sh: 'عداد ثنائي الاتجاه ⇄', ar: 'عداد ثنائي الاتجاه (استجرار / تصدير)', spec: 'عداد ذكي ' + p + ' بيسجل المستجر والمصدّر كل فترة (05–17، 17–23، 23–05)، بدل العداد الحالي', where: 'مدخل الخدمة', who: 'شركة التوزيع، وكلفته على المستخدم' }];
  }

  /* ---------- netting periods (REG58 table 2) ---------- */
  var PERIODS = { src: SRC.REG58 + ' جدول 2', def: [{ n: 1, from: 5, to: 17 }, { n: 2, from: 17, to: 23 }, { n: 3, from: 23, to: 5 }] };
  function periodOf(h) { return h >= 5 && h < 17 ? 1 : (h >= 17 && h < 23 ? 2 : 3); }

  /* ---------- what applies to each mechanism and what doesn't (REG58), for the design screen ----------
     returns [{ k, on, v, src }]: on = true → it applies to this design, false → it doesn't (with the reason) */
  function mechApplies(mech, sector, ph, fee, bb) {
    var dom = isDomestic(sector); mech = MECH[mech] ? mech : 'netOn'; fee = fee != null ? fee : (GRIDFEE.v[sector] || 0); bb = bb != null ? bb : (dom ? BUYBACK.domestic : BUYBACK.other);
    var cp = (MECH[mech].capPct || {})[dom ? 'domestic' : 'other'], dc = SIZING.dcacMax[ph || '3ph'];
    var net = mech === 'netOn' || mech === 'netOff';
    return [
      { k: 'حد الحجم', on: true, v: 'لحد ' + Math.round((cp || 0) * 100) + '٪ من معدل استهلاك آخر 12 فاتورة (كل 150 ك.و.س/شهر = 1 ك.و AC)', src: SRC.REG58 + (mech === 'zero' ? ' م6/ب' : mech === 'sellAll' ? ' م7/ج' : mech === 'netOff' ? ' م4/ج' : ' م5/ب') },
      { k: 'نسبة DC/AC', on: true, v: 'الألواح ≤ ' + dc + ' × الانفيرتر. المادة 9/ج عامة لكل طرق الربط، مش بس لصافي القيمة', src: SRC.REG58 + ' م9/ج' },
      { k: 'بدل خدمات الشبكة', on: mech !== 'sellAll', v: mech === 'sellAll' ? 'معفاة: تصدير الكل هي الطريقة الوحيدة المستثناة' : fee + ' دينار لكل ك.و AC بالشهر حسب القطاع (الجدول 4). المادة 9/أ بتستثني تصدير الكل بس' + (mech === 'zero' ? '، فالتصدير الصفري بيدفعه مع إنه ما بيصدّر: النظام لسا مربوط على الشبكة وبيسحب منها' : ''), src: SRC.REG58 + ' م9/أ ؛ ' + GRIDFEE.src },
      { k: 'سعر شراء الفائض', on: mech !== 'zero', v: mech === 'zero' ? 'ما بينطبق: ما في ولا ك.و.س بيطلع عالشبكة، فما في شي ينباع' : mech === 'sellAll' ? bb + ' فلس لكل ك.و.س من كل الإنتاج' : bb + ' فلس لكل ك.و.س فائض بعد التقاص', src: BUYBACK.src },
      { k: 'التقاص بالفترات الثلاث', on: net, v: net ? 'المستجر ناقص المصدّر بكل فترة (05–17، 17–23، 23–05)' : 'ما بينطبق: ' + (mech === 'zero' ? 'ما في تصدير' : 'الإنتاج كله بينباع والاستهلاك كله بينشرى'), src: PERIODS.src },
      { k: 'بدل النقل والفاقد', on: mech === 'netOff', v: mech === 'netOff' ? '6 فلس/ك.و.س + فاقد 7٪ على التوزيع' : 'ما بينطبق: الكهرباء ما بتنتقل لموقع ثاني', src: WHEEL.src },
      { k: 'جهاز منع التصدير', on: mech === 'zero', v: mech === 'zero' ? 'عداد ذكي + محولات تيار (CT) بيوقف الانفيرتر قبل ما يصدّر' : 'ما بيلزم', src: SRC.REG58 + ' م6' },
      { k: 'عداد توليد منفصل', on: mech === 'sellAll' || mech === 'netOff', v: mech === 'sellAll' || mech === 'netOff' ? 'عداد على خط الألواح لحاله' : 'ما بيلزم: عداد واحد ' + (mech === 'zero' ? 'للاستهلاك' : 'ثنائي الاتجاه'), src: SRC.REG58 + ' م8/ب' },
      { k: 'حد 16 أمبير لكل طور', on: dom, v: dom ? 'سنغل فيز 3.68 kW، 3 فاز 10 kW' : 'ما بينطبق: للمنزلي بس', src: SRC.REG58 + ' م5/ج' }];
  }
  /* ---------- the scheme's conditions checked on a real design ----------
     o: { mech, sector, ph, kWac, kWp, cap (share of consumption), monthly (kWh, null = the client's consumption isn't known yet) } → [{ k, ok: true | false | null (needs an input), v, src }] */
  function mechCheck(o) {
    var mech = MECH[o.mech] ? o.mech : 'netOn', M = MECH[mech], dom = isDomestic(o.sector), dc = SIZING.dcacMax[o.ph || '3ph'], cap = o.cap || M.capPct[dom ? 'domestic' : 'other'] || 0, r = function (x) { return Math.round(x * 100) / 100; }, R = [];
    var ok = mechOk(mech, o.sector), need = cap > 0 ? Math.ceil(o.kWac * SIZING.kWhPerKWMonth / cap - 1e-6) : 0, allow = o.monthly > 0 ? o.monthly * cap / SIZING.kWhPerKWMonth : 0, ratio = o.kWac > 0 ? o.kWp / o.kWac : 0;
    R.push({ k: 'القطاع', ok: ok, v: (TARIFF[o.sector] || {}).ar + (ok ? ': مسموحله «' : ': مش مسموحله «') + M.ar + '»', src: M.src });
    if (cap > 0) R.push(o.monthly > 0 ? { k: 'الحجم من الاستهلاك', ok: o.kWac <= allow * 1.005 + 0.01, v: r(o.kWac) + ' kW من أصل ' + r(allow) + ' kW مسموح (' + Math.round(cap * 100) + '٪ من ' + Math.round(o.monthly) + ' ك.و.س/شهر ÷ 150)', src: SRC.REG58 + ' م8/ز' }
      : { k: 'الحجم من الاستهلاك', ok: null, v: 'لسا ما دخلت استهلاك العميل. ' + r(o.kWac) + ' kW بدها معدل ' + need + ' ك.و.س/شهر أو أكثر (الآلية بتسمح بـ ' + Math.round(cap * 100) + '٪ منه). دخّل الفاتورة عشان ينضبط الحجم', src: SRC.REG58 + ' م8/ز' });
    if (dom) R.push({ k: 'حد المنزلي 16 أمبير/طور', ok: o.kWac <= ampLimitKW(o.ph) + 0.01, v: r(o.kWac) + ' kW، والحد للـ ' + (o.ph === '1ph' ? 'سنغل فيز' : 'ثلاثة فاز') + ' هو ' + ampLimitKW(o.ph) + ' kW', src: SRC.REG58 + ' م5/ج' });
    R.push({ k: 'نسبة DC/AC', ok: ratio <= dc + 0.005, v: r(ratio) + ' والحد ' + dc, src: SRC.REG58 + ' م9/ج' });
    if (M.minKW) R.push({ k: 'الحد الأدنى', ok: o.kWac >= M.minKW - 0.01, v: r(o.kWac) + ' kW والأقل ' + M.minKW + ' kW', src: M.src });
    return R;
  }
  /* ---------- buy-back of surplus (REG58 table 3), fils/kWh ---------- */
  var BUYBACK = { domestic: 50, other: 40, src: SRC.REG58 + ' جدول 3' };

  /* ---------- draft amendment Sept 2026 (NOT in force) — optional scenario ----------
     buy-back: domestic 50 → 70 with storage ≥ 50 % of expected production (graduated below that, linear here);
     other 40 → 50 with storage > 50 %. Grid fees per the draft table. With storage, capacity up to 100 % of consumption. */
  var DRAFT26 = { src: SRC.DRAFT26,
    buyback: { domestic: [50, 70], other: [40, 50] },
    gridFee: { dom_sub: 1, dom_nosub: 1, commercial: 9, commercial_s: 5.5, ind_small: 0, ind_med: 0, ind_large: 5.5, agri: 0, agri_mixed: 5,
               hotel: 2, hospital: 8.5, telecom: 8.5, water: 3.5, ports: 10, media: 9, ev_home: 5.5, ev_public: 5.5, street: 5, extractive: 14, bank: 17.5, regular: 10, other: 0 } };
  function buybackFor(sector, regime, storShare) { // storShare = battery kWh / expected daily PV kWh
    var dom = isDomestic(sector);
    if (regime !== 'draft26') return dom ? BUYBACK.domestic : BUYBACK.other;
    var b = DRAFT26.buyback[dom ? 'domestic' : 'other'], x = Math.max(0, Math.min(1, (storShare || 0) / 0.5));
    if (!dom) return storShare > 0.5 ? b[1] : b[0];
    return Math.round(b[0] + (b[1] - b[0]) * x);
  }
  function gridFeeFor(sector, regime, small) {
    if (regime === 'draft26') { if (sector === 'commercial' && small) return DRAFT26.gridFee.commercial_s; var d = DRAFT26.gridFee[sector]; return d != null ? d : 0; }
    var v = GRIDFEE.v[sector]; return v != null ? v : 0;
  }

  /* ---------- grid service fee (REG58 table 4, art.9/أ), JD per kW AC per month ---------- */
  var GRIDFEE = { src: SRC.REG58 + ' جدول 4 (دينار/ك.و شهرياً)',
    v: { dom_sub: 1, dom_nosub: 1, commercial: 13, ind_small: 0, ind_med: 0, ind_large: 8, agri: 0, agri_mixed: 7,
         hotel: 2.5, hospital: 12, telecom: 12, water: 5, ports: 14, media: 13, ev: 8, ev_home: 8, ev_public: 8, street: 7, extractive: 0, other: 0 } };
  /* ---------- time-of-use tariff (TOU24), fils/kWh: peak 17–23, partial 14–17 & 23–05, off-peak 05–14 ----------
     Residential is excluded (EMRC statements Jul–Sep 2026). Banks and hotels are also on ToU per EMRC (2026) but their values
     were not published with the table, so they stay on the flat tariff here. */
  function touBand(h) { return (h >= 17 && h < 23) ? 'peak' : (h >= 5 && h < 14) ? 'off' : 'part'; }
  function touPeriodFils(t) { return { 1: Math.round((9 * t.off + 3 * t.part) / 12), 2: t.peak, 3: t.part }; } // netting periods P1/P2/P3 (ind_med → 61/79/69 = guide annex 8)

  /* ---------- retail tariffs, fils/kWh, monthly blocks (TAR22). bands: [upTo kWh, fils] ---------- */
  var TARIFF = {
    dom_sub:    { ar: 'منزلي مدعوم', domestic: true, bands: [[300, 50], [600, 100], [Infinity, 200]], src: SRC.TAR22 },
    dom_nosub:  { ar: 'منزلي غير مدعوم', domestic: true, bands: [[1000, 120], [Infinity, 150]], src: SRC.TAR22 },
    commercial: { ar: 'تجاري', bands: [[2000, 120], [Infinity, 152]], src: SRC.TAR22 },
    ind_small:  { ar: 'صناعي صغير', bands: [[10000, 60], [Infinity, 68]], src: SRC.TAR22 },
    ind_med:    { ar: 'صناعي متوسط — حسب الزمن 79/69/59', tou: { peak: 79, part: 69, off: 59 }, bands: [[Infinity, 68]], src: SRC.TOU24 + ' ؛ ' + SRC.GUIDE + ' ملحق 8' },
    ind_large:  { ar: 'صناعي كبير — حسب الزمن 130/120/110', tou: { peak: 130, part: 120, off: 110 }, bands: [[Infinity, 120]], src: SRC.TOU24 },
    extractive: { ar: 'صناعي استخراجي — حسب الزمن 226/216/206', tou: { peak: 226, part: 216, off: 206 }, bands: [[Infinity, 216]], src: SRC.TOU24 },
    telecom:    { ar: 'اتصالات — حسب الزمن 152/142/132', tou: { peak: 152, part: 142, off: 132 }, bands: [[Infinity, 142]], src: SRC.TOU24 },
    water:      { ar: 'ضخ مياه — حسب الزمن 106/96/86 (اختياري)', tou: { peak: 106, part: 96, off: 86 }, bands: [[Infinity, 96]], src: SRC.TOU24 },
    ev_home:    { ar: 'شحن مركبات منزلي — حسب الزمن 160/118/108', tou: { peak: 160, part: 118, off: 108 }, bands: [[Infinity, 118]], src: SRC.TOU24 },
    ev_public:  { ar: 'شحن مركبات محطات عامة — 133/113/103', tou: { peak: 133, part: 113, off: 103 }, bands: [[Infinity, 113]], src: SRC.TOU24 },
    agri:       { ar: 'زراعي (مستوية)', bands: [[Infinity, 55]], src: SRC.TAR22 },
    hotel:      { ar: 'فندقي', bands: [[Infinity, 82]], src: SRC.TAR22 },
    hospital:   { ar: 'مستشفيات خاصة', bands: [[Infinity, 140]], src: SRC.TAR22 },
    other:      { ar: 'أخرى (سعر يدوي)', bands: [[Infinity, 120]], src: 'يدوي' }
  };
  Object.keys(TARIFF).forEach(function (k) { if (TARIFF[k].tou) TARIFF[k].periodFils = touPeriodFils(TARIFF[k].tou); });
  function isDomestic(sector) { return !!(TARIFF[sector] && TARIFF[sector].domestic); }

  // monthly energy charge (JD) for net imported kWh, with block bands
  function energyCharge(kWh, sector, bandsOverride) {
    var b = bandsOverride || TARIFF[sector].bands, prev = 0, jd = 0;
    for (var i = 0; i < b.length && kWh > prev; i++) { var q = Math.min(kWh, b[i][0]) - prev; jd += q * b[i][1] / 1000; prev = b[i][0]; }
    return jd;
  }
  // inverse of energyCharge: the kWh a monthly energy charge (JD) stands for, walking the same block bands
  function kwhFromCharge(jd, sector, bandsOverride) {
    var b = bandsOverride || TARIFF[sector].bands, prev = 0, cum = 0;
    for (var i = 0; i < b.length; i++) { var f = b[i][1] / 1000, top = cum + (b[i][0] - prev) * f;
      if (jd <= top || !isFinite(top)) return f > 0 ? prev + (jd - cum) / f : prev; cum = top; prev = b[i][0]; }
    return prev;
  }

  /* ---------- sizing from 12 bills (reproduces the user's Excel + adds the legal limits) ---------- */
  function sizeFromBills(o) {
    // o: { bills:[12 kWh], sector, phase, mech, moduleW, dcac (optional), inverterKW (optional override) }
    var annual = o.bills.reduce(function (a, b) { return a + (+b || 0); }, 0), monthly = annual / 12;
    var dom = isDomestic(o.sector), m = MECH[o.mech || 'netOn'];
    var cap = m.capPct[dom ? 'domestic' : 'other'];
    if (o.regime === 'draft26' && o.storage && (o.mech === 'netOn' || o.mech === 'netOff')) cap = 1.0;
    var kwByConsumption = monthly * cap / SIZING.kWhPerKWMonth;            // = Excel E19 when cap = 100 %
    var kwAmp = dom ? ampLimitKW(o.phase) : (o.cap1ph && o.phase === '1ph' ? ampLimitKW('1ph') : Infinity); // a farm on a single-phase supply: 16 A × 230 V
    var kwAllowed = Math.min(kwByConsumption, kwAmp);
    var sizes = SIZING.inverterSizes[o.phase].filter(function (s) { return s <= kwAllowed + 1e-9; });
    var invSuggested = sizes.length ? sizes[sizes.length - 1] : null;
    if (kwAllowed > 60 && kwAllowed !== Infinity) invSuggested = Math.floor(kwAllowed); // large plants: several inverters, total rounded down to 1 kW
    var inv = o.inverterKW || invSuggested;
    var dcacMax = SIZING.dcacMax[o.phase], dcac = Math.min(o.dcac || dcacMax, dcacMax);
    var invEff = inv ? Math.min(inv, kwAllowed) : 0; // panels follow the AC the EMRC allows, even if the inverter nameplate is bigger
    var nMod = invEff && o.moduleW ? Math.floor(1000 * invEff * dcac / o.moduleW + 1e-9) : 0;
    var kWp = nMod * o.moduleW / 1000;
    var warn = [];
    if (o.inverterKW && o.inverterKW > kwAllowed + 1e-9) warn.push('قدرة الانفيرتر ' + o.inverterKW + ' ك.و أعلى من المسموح ' + kwAllowed.toFixed(2) + ' ك.و');
    if (o.dcac && o.dcac > dcacMax) warn.push('DC/AC المطلوب ' + o.dcac + ' أعلى من الحد ' + dcacMax + ' — تم تحديده عند الحد');
    if (m.sectors !== 'all' && Array.isArray(m.sectors) && m.sectors.indexOf(o.sector) < 0) warn.push('القطاع غير مشمول بآلية "' + m.ar + '" حسب الجدول 1');
    if (m.minKW && inv < m.minKW) warn.push('الحد الأدنى لهذه الآلية ' + m.minKW + ' ك.و');
    return {
      annual: annual, monthly: monthly, capPct: cap, kwByConsumption: kwByConsumption, kwAmp: kwAmp, kwAllowed: kwAllowed,
      inverterSuggested: invSuggested, inverterKW: inv, dcacMax: dcacMax, dcac: dcac, nModules: nMod, kWp: kWp,
      dcacActual: inv ? kWp / inv : 0, warnings: warn,
      steps: [
        { k: 'مجموع الاستهلاك السنوي', v: annual, u: 'ك.و.س', f: 'Σ 12 فاتورة', s: SRC.GUIDE + ' م5/5' },
        { k: 'معدل الاستهلاك الشهري', v: monthly, u: 'ك.و.س', f: annual.toFixed(0) + ' / 12' },
        { k: 'نسبة الآلية من الاستهلاك', v: cap * 100, u: '%', f: m.ar + (o.regime === 'draft26' && o.storage && cap === 1 && m.capPct.other < 1 ? ' + تخزين (مسودة 2026: حتى 100٪)' : ''), s: o.regime === 'draft26' ? SRC.DRAFT26 : m.src },
        { k: 'القدرة حسب الاستهلاك', v: kwByConsumption, u: 'ك.و AC', f: monthly.toFixed(0) + ' × ' + cap + ' / ' + SIZING.kWhPerKWMonth, s: SIZING.kWhPerKWMonthSrc },
        { k: 'حد 16 أمبير/طور (' + (o.phase === '1ph' ? 'سنغل فيز' : '3 فاز') + ')', v: kwAmp, u: 'ك.و', f: dom ? (o.phase === '1ph' ? '1 × 230 × 16 / 1000' : '3 × 230 × 16 = 11.04، وأكبر انفيرتر قياسي تحته 10') + (o.phase === '1ph' && monthly > PHASE_SWITCH_KWH ? ' — معدلك ' + monthly.toFixed(0) + ' ≥ ' + PHASE_SWITCH_KWH.toFixed(0) + ' ك.و.س/شهر (4 kW): الأنسب 3 فاز' : '') : 'لا ينطبق (غير منزلي)', s: SIZING.ampSrc },
        { k: 'قدرة الانفيرتر التصميمية', v: inv, u: 'ك.و AC', f: o.inverterKW ? 'إدخال يدوي' : 'أكبر قياس قياسي ≤ ' + kwAllowed.toFixed(2) },
        { k: 'DC/AC', v: dcac, u: '', f: 'الحد ' + dcacMax + ' (' + o.phase + ')', s: SIZING.dcacSrc },
        { k: 'عدد الألواح', v: nMod, u: 'لوح', f: o.moduleW ? 'ROUNDDOWN(1000 × ' + (+invEff.toFixed(2)) + ' × ' + dcac + ' / ' + o.moduleW + ')' + (inv > kwAllowed + 1e-9 ? ' — على المسموح ' + kwAllowed.toFixed(2) + ' مش على الانفيرتر ' + inv : '') : 'اختار اللوح أول' },
        { k: 'قدرة الألواح الفعلية', v: kWp, u: 'kWp', f: o.moduleW ? nMod + ' × ' + o.moduleW + ' / 1000' : '—' },
        { k: 'DC/AC الفعلي', v: inv ? kWp / inv : 0, u: '', f: inv ? kWp.toFixed(2) + ' / ' + inv : '—' }
      ]
    };
  }

  /* ---------- hourly load profile from monthly kWh ---------- */
  var SHAPES = { // 24 relative weights, local time (index 0 = 00:00–01:00)
    domestic:   [3,2.5,2.2,2,2,2.2,3,4,4.2,4,3.8,3.8,4,4,3.8,3.8,4.2,5.2,6.5,7.2,7.2,6.5,5.2,4],
    commercial: [1.5,1.4,1.4,1.4,1.4,1.6,2.5,4,6,7,7.2,7.3,7.3,7.3,7.2,7,6.5,5.5,4.5,3.5,2.8,2.2,1.8,1.6],
    industrial: [3,3,3,3,3,3.2,4,5.5,6.5,6.8,6.8,6.8,6.5,6.8,6.8,6.8,6.5,5.5,4.5,3.8,3.5,3.2,3,3],
    flat:       [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    src: 'أشكال حمل نموذجية (افتراض — يُستبدل ببيانات عداد ساعية عند توفرها)'
  };
  function shapeFor(sector) {
    if (isDomestic(sector)) return 'domestic';
    if (sector === 'commercial' || sector === 'hospital') return 'commercial';
    if (sector === 'ind_small' || sector === 'ind_med') return 'industrial';
    return 'flat';
  }
  // rows: weather rows (month, hour local) from PVGIS — used only for the calendar; returns kW per row (kWh per hour)
  function loadProfile(rows, monthlyKWh, shapeName) {
    var sh = SHAPES[shapeName], sum = new Array(12).fill(0), out = new Array(rows.length);
    rows.forEach(function (r) { sum[r.month - 1] += sh[((Math.floor(r.hour) % 24) + 24) % 24]; });
    rows.forEach(function (r, i) { var m = r.month - 1; out[i] = monthlyKWh[m] * sh[((Math.floor(r.hour) % 24) + 24) % 24] / sum[m]; });
    return out;
  }

  /* ---------- net-value billing (GUIDE art.10, same site) ----------
     Bidirectional meter at the connection point: per hour, net = load − PV.
     Per month and per period: imp = Σ max(net,0), exp = Σ max(−net,0).
     If exp > imp in a period → surplus (exp−imp) credited at buy-back price (JD); else (imp−exp) kWh billed at the user tariff.
     JD credit carries forward month to month; balance resets 31 Dec except December's own surplus (art.10/6).
     Grid service fee = fee × kW_AC each month (art.5/4). Meter rent / rural fils not modelled (unchanged before/after). */
  function netValueYear(o) {
    // o: { rows, pvKWh:[per row AC], loadKWh:[per row], sector, bands (opt), buyback fils (opt), gridFee JD/kW (opt), kWac, mech }
    var dom = isDomestic(o.sector), bb = (o.buyback != null ? o.buyback : (dom ? BUYBACK.domestic : BUYBACK.other)) / 1000;
    var fee = o.mech === 'sellAll' ? 0 : (o.gridFee != null ? o.gridFee : (GRIDFEE.v[o.sector] || 0));
    var wh = o.mech === 'netOff' ? (o.wheel || WHEEL.v.dist) : null; // off-site: every PV kWh is carried over the grid (charge + losses), nothing is used on site
    var T = TARIFF[o.sector];
    var M = []; for (var m = 0; m < 12; m++) M.push({ load: 0, base: 0, baseJD: 0, pv: 0, selfUse: 0, imp: [0, 0, 0, 0], exp: [0, 0, 0, 0] });
    o.rows.forEach(function (r, i) {
      var mm = M[r.month - 1], L = o.loadKWh[i], P = o.pvKWh[i], p = periodOf(Math.floor(r.hour) % 24);
      var bL = o.baseLoadKWh ? o.baseLoadKWh[i] : L;
      mm.load += L; mm.base += bL; mm.pv += P; mm.selfUse += Math.min(L, P);
      if (T.tou && o.tou !== false) mm.baseJD += bL * T.tou[touBand(Math.floor(r.hour) % 24)] / 1000;
      if (o.mech === 'sellAll' && T.tou && o.tou !== false) { mm.imp[p] += L; mm.exp[p] += P; mm.impJD = (mm.impJD || 0) + L * T.tou[touBand(Math.floor(r.hour) % 24)] / 1000; return; }
      if (o.mech === 'sellAll') { mm.imp[p] += L; mm.exp[p] += P; return; }
      if (o.mech === 'zero') { mm.imp[p] += Math.max(0, L - P); return; } // surplus curtailed
      if (wh) { mm.selfUse -= Math.min(L, P); mm.imp[p] += L; mm.exp[p] += P * (1 - wh.loss); mm.wheel = (mm.wheel || 0) + P * wh.fils / 1000; return; }
      var n = L - P; if (n > 0) mm.imp[p] += n; else mm.exp[p] += -n;
    });
    var carry = 0, rows = [];
    M.forEach(function (mm, m) {
      var before = (T.tou && o.tou !== false) ? mm.baseJD : energyCharge(mm.base, o.sector, o.bands);
      var netImp = 0, creditKWh = 0, periodJD = 0;
      for (var p = 1; p <= 3; p++) {
        if (o.mech === 'sellAll') { if (mm.impJD == null) netImp += mm.imp[p]; creditKWh += mm.exp[p]; continue; }
        var d = mm.imp[p] - mm.exp[p];
        if (d >= 0) { if (T.periodFils && o.tou !== false) periodJD += d * T.periodFils[p] / 1000; else netImp += d; }
        else creditKWh += -d;
      }
      var charge = energyCharge(netImp, o.sector, o.bands) + periodJD + (o.mech === 'sellAll' && mm.impJD != null ? mm.impJD : 0);
      var credit = creditKWh * bb, wJD = mm.wheel || 0, gf = fee * (o.kWac || 0) + wJD; // the wheeling charge is paid like the grid fee: the surplus doesn't cover it
      var bal = charge - credit - carry + gf, pay, newCarry;
      // surplus value pays energy only (art.5/23): fee is never offset by credit
      var energyNet = charge - credit - carry;
      if (energyNet < 0) { pay = gf; newCarry = -energyNet; } else { pay = energyNet + gf; newCarry = 0; }
      if (m === 11) { /* Dec: only December's own surplus carries to Jan */ newCarry = Math.min(newCarry, Math.max(0, credit - charge)); }
      rows.push({ month: m + 1, load: mm.load, base: mm.base, pv: mm.pv, selfUse: mm.selfUse, imp: mm.imp.slice(1), exp: mm.exp.slice(1),
                  netImp: netImp, creditKWh: creditKWh, before: before, charge: charge, credit: credit, carryIn: carry,
                  gridFee: gf, wheel: wJD, pay: pay, carryOut: newCarry, saving: before - pay });
      carry = newCarry;
    });
    var y = rows.reduce(function (a, r) { ['load', 'pv', 'selfUse', 'before', 'pay', 'saving', 'gridFee', 'credit'].forEach(function (k) { a[k] += r[k]; }); return a; },
      { load: 0, pv: 0, selfUse: 0, before: 0, pay: 0, saving: 0, gridFee: 0, credit: 0 });
    y.unusedCredit = carry; y.wheel = rows.reduce(function (a, r) { return a + r.wheel; }, 0);
    return { months: rows, year: y, buyback: bb * 1000, fee: fee, wheel: wh };
  }

  var api = { VERSION: '0.2', SRC: SRC, SIZING: SIZING, MECH: MECH, PERIODS: PERIODS, BUYBACK: BUYBACK, GRIDFEE: GRIDFEE, DRAFT26: DRAFT26,
              PHASE_SWITCH_KW: PHASE_SWITCH_KW, PHASE_SWITCH_KWH: PHASE_SWITCH_KWH, PHASE_SWITCH_KWP: PHASE_SWITCH_KWP, phaseForKWp: phaseForKWp, suggestPhase: suggestPhase, buybackFor: buybackFor, gridFeeFor: gridFeeFor, touBand: touBand,
              TARIFF: TARIFF, SHAPES: SHAPES, WHEEL: WHEEL, mechRules: mechRules, mechApplies: mechApplies, mechCheck: mechCheck, mechOk: mechOk, bestMech: bestMech, meters: meters, ampLimitKW: ampLimitKW, isDomestic: isDomestic, energyCharge: energyCharge, kwhFromCharge: kwhFromCharge,
              periodOf: periodOf, sizeFromBills: sizeFromBills, shapeFor: shapeFor, loadProfile: loadProfile, netValueYear: netValueYear };
  root.JORules = api;
})(__root);
export default __root.JORules;
