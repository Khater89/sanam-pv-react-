/* 🏁 Interactive execution plan: the job split into parts in build order, starting at block 1 (the block nearest the site entrance) and going block by block,
   then the MV network, the grid connection and commissioning. Every step says what to bring (with quantities), where it goes (with a place on the drawing),
   the sizes and dimensions to set out, and why it is done that way. Each step carries a planned time from the site-work rates on the execution page
   (modules / day, kg steel / day, strings / day, crew) so the page can run a timer per part and for the whole project.
   Works for every system: a utility plant gives one part per block; a rooftop / small ground system is one block. */
import * as RF from './roof.js';

const DAY = 8; /* working hours in a site day */
const r0 = x => Math.round(x).toLocaleString('en-US'), r1 = x => (Math.round(x * 10) / 10).toLocaleString('en-US'), r2 = x => (Math.round(x * 100) / 100).toLocaleString('en-US');
const hrs = (days) => Math.max(0.5, Math.round(days * DAY * 2) / 2); /* planned hours, to the half hour */
const bboxPts = P => { if (!P.length) return []; const xs = P.map(p => p[0]), ys = P.map(p => p[1]); return [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)], [Math.min(...xs), Math.max(...ys)], [Math.min(...xs), Math.min(...ys)]]; };

export const XP_RATES = { xMpd: 60, xKgd: 600, xSpd: 12, xCrew: 4, xPpd: 40, xTpd: 150, xTeams: 1 };

/* get(k) → the rate saved with the project (or the default) */
export function buildPlan(ctl, get) {
  const c = ctl.lastC; if (!c || !c.nModules) return { miss: 'صمّم النظام أول (تبويب النظام والـ Strings) عشان تطلع خطة التنفيذ.' };
  const U0 = ctl.utilOn && ctl.utilOn(), val = k => { const v = parseFloat(get ? get(k) : ctl.f[k]); return isFinite(v) && v > 0 ? v : k === 'xTeams' && U0 ? Math.max(1, Math.round(c.kWp / 5000)) : XP_RATES[k]; }; /* a big plant runs several crews at once: one per ~5 MWp by default */
  const teams = Math.max(1, Math.round(val('xTeams'))), mpd = val('xMpd') * teams, kgd = val('xKgd') * teams, spd = val('xSpd') * teams, crew = val('xCrew'), ppd = val('xPpd') * teams, tpd = val('xTpd') * teams;
  const m = ctl.mod(), v = ctl.inv(), ns = ctl.num('ns'), nInv = ctl.num('nInv') || 1, f = ctl.f, gnd = f.mount === 'ground';
  const R = ctl.roof(), Y = R && R.pts && R.pts.length > 2 ? ctl.roofLayout(R) : null, ST = Y && Y.n ? RF.structure(Y, R.lay) : null, E = ctl.lastE, FXo = ST && ctl.fixOf ? ctl.fixOf(R) : null;
  const U = ctl.utilOn && ctl.utilOn() ? ctl.utilPlan() : null, N = U && U.net, bat = ctl.hasBat && ctl.hasBat();
  const name = id => { const t = ((ctl.optLabel && ctl.optLabel(id)) || '').split(' — ')[0]; return /^[a-z]:\d+$/.test(t) ? '' : t; }; /* no DB label (only an id) → the rating is shown instead */
  const modN = name('modP') || (m.Pmax + ' W'), invN = name('invP') || (v.Pac + ' kW');
  const stT = {}; if (ST) ST.tables.forEach(t => { stT[t.id] = t; });
  const parts = [], P = (id, t, sub, b, steps) => { steps = steps.filter(Boolean); steps.forEach((s, i) => { s.id = id + '.' + (i + 1); }); parts.push({ id, t, sub, b, steps, h: steps.reduce((a, s) => a + s.h, 0) }); };
  const S = (t, h, bring, where, dims, why, loc) => ({ t, h, bring: bring.filter(Boolean), where, dims: dims.filter(Boolean), why: why.filter(Boolean), loc: loc || null });
  const modDims = 'اللوح ' + r2(m.L || 2.3) + ' × ' + r2(m.W || 1.1) + ' m، ' + m.Pmax + ' W';
  const tilt = Y ? r1(Y.tilt) : r1(ctl.num('tilt')), pitch = Y ? r2(Y.pitch) : null, gap = Y ? r2(Math.max(0, Y.pitch - Y.D)) : null;

  /* ---------- 0 · site set-up ---------- */
  const allP = Y ? Y.tables.map(t => RF.toW(Y.F, (t.u0 + t.u1) / 2, t.vF - Y.D / 2)) : [];
  P('p0', 'التجهيز واستلام الموقع', 'قبل أي تركيب', null, [
    S('استلام الموقع والتعليم العام (Setting out)', hrs(gnd ? 1 : 0.5), ['جهاز مساحة GPS/Total station' + (gnd ? '' : ' أو متر ليزر'), 'أوتاد وشريط تحديد وبخاخ', 'المخطط 2.1 مطبوع'],
      (gnd ? 'حدود الأرض والطرق الداخلية ومكان المدخل' : 'حدود السطح والعوائق') + ' حسب الرسمة.',
      [Y ? 'عدد الطاولات ' + Y.tables.length + '، الصفوف ' + Y.rows : '', pitch ? 'المسافة بين بداية صف وبداية اللي بعده (Pitch) ' + pitch + ' m، والممر بين الصفوف ' + gap + ' m' : '', Y ? 'الاتجاه Az ' + r1(Y.az) + '° (0 = جنوب) والميل ' + tilt + '°' : ''],
      ['التعليم الصح من أول يوم بيمنع إزاحة الصفوف، وأي خطأ بالـ Pitch بيعمل ظل على الصف اللي وراه (المسافة محسوبة بحيث ما في ظل من 9 الصبح لـ 3 العصر بـ 21 كانون الأول).'], allP.length ? { t: 'الموقع كامل', pts: bboxPts(allP) } : null),
    S('استلام المواد وتخزينها', hrs(0.5), ['رافعة شوكية/ونش', 'طبالي وشوادر', 'قائمة المواد (القسم «قائمة المواد» بالتقرير)'],
      gnd ? 'ساحة تخزين قريبة من المدخل، وأقرب لبلوك 1 لأنه أول بلوك بنبلّش فيه.' : 'مكان آمن على الأرض أو السطح بدون تحميل زايد على نقطة وحدة.',
      ['الألواح: ' + c.nModules + ' لوح (' + modDims + ')، الانفيرترات: ' + nInv + ' × ' + invN, ST ? 'الحديد: ' + r0(ST.steelKg) + ' kg' : ''],
      ['الألواح بتنخزن واقفة على جنبها بكراتينها، ممنوع يندعس عليها أو تنحط فوق بعض بدون طبالي (شقوق خلايا ما بتبين بالعين). التخزين قرب أول بلوك بيقصّر النقل.']),
    S('السلامة وتجهيز الفريق', hrs(0.25), ['خوذ وقفازات عازلة ونظارات وأحذية سلامة', gnd ? '' : 'أحزمة أمان وحبل حياة', 'طفايات حريق', 'لوحة كهرباء مؤقتة'],
      'عند المدخل، اجتماع سلامة قبل البدء (Toolbox talk).', ['الفريق ' + crew + ' أشخاص حسب المعدلات بأعلى الصفحة'],
      ['الألواح بتعطي جهد DC أول ما يضربها الضو، وما في طريقة تطفيها. السلامة قبل أول لوح.'])]);

  /* ---------- 1..n · one part per block (a rooftop / small system is one block) ---------- */
  const blocks = U && N && N.tabs && N.tabs.length ? [...new Set(N.tabs.map(t => t.b))].sort((a, b) => a - b) : [null];
  const strCab = N ? null : E && E.cab ? E.cab.find(x => x.id === 'dc') : null, acCab = E && E.cab ? E.cab.find(x => x.id === 'ac') : null;
  blocks.forEach(b => {
    const tabs = b == null ? (Y ? Y.tables.map(t => ({ id: t.id, lab: 'T' + t.id, p: RF.toW(Y.F, (t.u0 + t.u1) / 2, t.vF - Y.D / 2), len: t.len, D: Y.D, nm: t.mods.length, ss: [] })) : []) : N.tabs.filter(t => t.b === b).sort((x, y) => x.n - y.n);
    const nm = tabs.reduce((a, t) => a + (t.nm || 0), 0) || (b == null ? c.nModules : 0), share = Y && Y.n ? nm / Y.n : 1;
    const frames = tabs.reduce((a, t) => a + ((stT[t.id] || {}).nf || 0), 0), piles = frames * (ST ? ST.nL : 2), steel = ST ? ST.steelKg * share : 0;
    const strs = b == null ? (ctl.num('nstr') || 0) * nInv : tabs.reduce((a, t) => a + (t.ss || []).length, 0);
    const sIds = b == null ? [] : tabs.flatMap(t => (t.ss || []).map(z => z[0])), sRange = sIds.length ? 'S' + Math.min(...sIds) + ' لـ S' + Math.max(...sIds) : (strs ? 'S1 لـ S' + strs : '');
    const cab = k => N ? N.cables.filter(q => q.k === k && q.b === b) : [], eq = k => N ? N.eq.filter(q => q.k === k && q.b === b) : [];
    const sc = cab('str'), dcm = cab('dcm'), lv = cab('lv'), invs = eq('inv'), cbs = eq('cb'), st = eq('st')[0];
    const T0 = tabs[0], Tn = tabs[tabs.length - 1], tp = tabs.map(t => t.p), bb = bboxPts(tp), lab = b == null ? 'النظام' : 'بلوك ' + (b + 1);
    const t1 = T0 ? stT[T0.id] : null, s0 = sc[0];
    const steps = [
      S(lab + ': تعليم أماكن القواعد (من ' + (T0 ? T0.lab : '—') + ')', hrs(Math.max(0.25, piles / (ppd * 3))), ['جهاز مساحة', 'أوتاد مرقّمة', 'متر 50 m'],
        'ابدأ من الطاولة ' + (T0 ? T0.lab : '—') + ' (أقرب طاولة للمدخل/الطريق) وكمّل صف صف بنفس ترقيم الرسمة لحد ' + (Tn ? Tn.lab : '—') + '.',
        [tabs.length + ' طاولة · ' + frames + ' إطار · ' + piles + ' قاعدة/رجل', t1 ? 'طول الطاولة ' + r2(t1.Lt) + ' m، المسافة بين الإطارات ' + r2(t1.sp) + ' m، أول وآخر إطار ' + r2(t1.ov) + ' m من طرف الطاولة' : '', ST ? ST.nL + ' رجل لكل إطار، على ' + ST.legsS.map(r2).join(' / ') + ' m من أسفل الطاولة (بميلها)' : '', pitch ? 'Pitch بين الصفوف ' + pitch + ' m' : ''],
        ['الترقيم من أقرب طاولة للمدخل بيخلّي الشغل يمشي للأمام بدون ما ترجع المعدات فوق شغل مخلّص. المسافة بين الإطارات من تحمّل المدادات (حمل الريح والوزن)، والرجل الأولى بعيدة عن الطرف عشان العزم يتوزع.'], bb.length ? { t: lab + ': الطاولات', pts: bb } : null),
      FXo ? S(lab + ': ' + (FXo.k === 'ballast' ? 'القواعد الخرسانية والبلوكات الاسمنتية' : FXo.k === 'pile' || FXo.k === 'drill' ? 'دك الأعمدة بماكنة الدك (Ramming)' : 'القواعد') + ' — ' + FXo.short, hrs(piles / (FXo.ppd && !(get && +get('xPpd') > 0) ? FXo.ppd * teams : ppd)),
        FXo.k === 'ballast' ? [piles + ' قاعدة خرسانية ' + Math.round(FXo.base.a * 100) + '×' + Math.round(FXo.base.b * 100) + '×' + Math.round(FXo.base.h * 100) + ' cm', FXo.extra ? piles * FXo.extra + ' بلوك اسمنت مصمت (' + FXo.extra + ' لكل رجل)' : '', piles + ' لباد مطاط 10 mm', 'براغي تمدد M12 (4 لكل قاعدة)', 'ونش/رافعة لرفع القواعد للسطح']
          : FXo.k === 'pile' || FXo.k === 'drill' ? [piles + ' عمود ' + FXo.prof + ' بطول ' + FXo.pileLen.join(' / ') + ' m', 'ماكنة دك الخوازيق (Pile driver / Ramming machine) هيدروليك على جنزير مع GPS', FXo.k === 'drill' ? 'حفّارة صخر Ø150 mm + جراوت' : '', 'مستوى ليزر وشريط قياس', 'جهاز فحص الشد (Pull-out tester)'] : [piles + ' قاعدة', 'خرسانة ومستوى ليزر'],
        FXo.k === 'ballast' ? 'تحت كل رجل بالضبط على الأماكن المعلّمة، طاولة طاولة بنفس الترتيب، والقاعدة مستوية (ميزان مي).' : 'على الأوتاد اللي انعلّمت، طاولة طاولة بنفس الترتيب، والماكنة بتمشي على خط الصف.',
        [...FXo.lines.slice(0, 2), ST ? 'ارتفاع الرجل الأمامية ' + r2(ST.hf) + ' m والخلفية ' + r2(ST.hr) + ' m فوق ' + (gnd ? 'الأرض' : 'القاعدة') : ''],
        [FXo.lines[FXo.k === 'ballast' ? 3 : 2] || '', FXo.k === 'ballast' ? 'البلوكات بتمسك الهيكل بوزنها ضد الريح، فما في ولا ثقب بالسقف ولا خطر على العزل.' : 'الدك بدون حفر وبدون صب أسرع بكثير وبيمسك العمود بالتربة مباشرة؛ العمق النهائي من فحص الشد قبل التنفيذ.'], bb.length ? { t: lab + ': القواعد', pts: bb } : null) : null,
      ST ? S(lab + ': تركيب الهيكل المعدني', hrs(steel / kgd), ['الحديد: ' + r0(steel) + ' kg (أعمدة، أذرع، مدادات)', 'براغي ستانلس/مجلفنة حسب القائمة', 'مفتاح عزم (Torque wrench)', 'ميزان مي'],
        'على القواعد، طاولة طاولة من ' + (T0 ? T0.lab : '—') + '.', ['الميل ' + tilt + '°', t1 ? t1.rails + ' مدادات أفقية لكل طاولة بطول ' + r2(t1.rl) + ' m' : '', 'عزم الشد حسب دليل مصنّع الهيكل'],
        ['الميل ' + tilt + '° هو اللي انحسب عليه الإنتاج والظل. الهيكل لازم يكون مستوي ومربّع (قطرين متساويين) قبل الألواح، لأنه تصحيحه بعدين بيكسر الألواح.']) : null,
      S(lab + ': تركيب الألواح', hrs(nm / mpd), [nm + ' لوح ' + modN, 'ملاقط طرفية ووسطية: ' + (t1 ? Math.round((t1.endC + t1.midC) * tabs.length) + ' تقريباً' : 'حسب القائمة'), 'مفتاح عزم', 'قفازات نظيفة'],
        'من الطاولة ' + (T0 ? T0.lab : '—') + '، كل طاولة كاملة قبل اللي بعدها.', [modDims, Y ? Y.nr + ' صف ألواح بالطاولة (' + (Y.port ? 'عامودي' : 'أفقي') + ')' : '', 'الملاقط بمنطقة التثبيت من دليل المصنّع (عادة ربع طول اللوح من الطرف)'],
        ['مناطق الملاقط من دليل المصنّع بتحافظ على الكفالة وعلى تحمّل الريح. نركّب الطاولة كاملة بنفس اليوم عشان نسكّر الـ string عليها (السترنغ ما بيطلع من طاولته).']),
      S(lab + ': توصيل الـ Strings (' + strs + ' string' + (sRange ? ': ' + sRange : '') + ')', hrs(strs / spd), ['كابل PV ' + (s0 ? s0.type : strCab ? strCab.spec : 'H1Z2Z2-K') + (sc.length ? ': ' + r0(sc.reduce((a, q) => a + q.L * 2, 0)) + ' m (+ و −)' : ''), 'كونكترات MC4 أصلية من نفس النوع + عدة كبس', 'ملصقات أرقام الـ Strings', 'ميغر/جهاز فحص Voc'],
        'كل string على طاولته: 🔴 البداية (+) على أول لوح و⚫ النهاية (−) على آخر لوح حسب المخطط 2.2، ومنها للمدخل تبعه' + (N ? ' (' + (s0 ? s0.to : '') + ' …)' : ' بالانفيرتر') + '.',
        [ns + ' لوح ورا بعض بكل string', 'Voc المتوقع عند 25°C ≈ ' + r0(ns * m.Voc) + ' V', s0 ? 'مقطع كابل الـ string ' + s0.A + ' mm²، أطول واحد ' + r1(Math.max(...sc.map(q => q.L))) + ' m' : strCab ? strCab.spec : ''],
        ['قاعدة السترنغ على طاولة وحدة: أقصر كابل وأسهل فحص وصيانة. الترقيم والملصقات على الطرفين بتخلّي أي عطل يتلاقى بدقايق. فحص القطبية والـ Voc قبل ما توصل على الانفيرتر بيمنع حرق المداخل.'], s0 && s0.se ? { t: s0.id, pts: s0.se } : E && E.routes && E.routes[0] && E.routes[0].c ? { t: 'S1', pts: [E.routes[0].c] } : null),
      (dcm.length || lv.length) ? S(lab + ': الخنادق وكوابل ' + (dcm.length ? 'الـ DC الرئيسية' : 'الـ AC (LV)'), hrs((U.trDC * share) / tpd + (dcm.length + lv.length) * 0.1), ['حفّارة', 'رمل ناعم وبلاط حماية وشريط تحذير', (dcm.length ? dcm : lv).length + ' كابل: ' + (dcm.length ? dcm : lv)[0].type, 'مواسير لعبور الطرق'],
        'من الطاولات ' + (cbs.length ? 'لصناديق التجميع ومنها ' : 'وانفيرتراتها ') + 'لمحطة ' + (b + 1) + ' حسب جدول الكوابل.',
        ['خندق ≈ ' + r0(U.trDC * share) + ' m لهالبلوك، عمق 0.8 m تقريباً', 'طول الكوابل ' + r0((dcm.length ? dcm : lv).reduce((a, q) => a + q.L * (q.np || 1), 0)) + ' m'],
        ['الدفن على 0.8 m مع رمل وبلاط بيحمي الكابل من الحفر والحرارة، ومقطع الكابل محسوب على تخفيض الحرارة والتجميع بالخندق (IEC 60364-5-52).'], (dcm[0] || lv[0]) ? { t: (dcm[0] || lv[0]).id, pts: (dcm[0] || lv[0]).pts } : null) : null,
      (invs.length || cbs.length || b == null) ? S(lab + ': ' + (cbs.length ? 'صناديق التجميع و' : '') + 'الانفيرترات', hrs((cbs.length * 0.25 + Math.max(1, invs.length || nInv) * 0.5) / Math.max(1, crew / 2)), [(invs.length || nInv) + ' انفيرتر ' + invN, cbs.length ? cbs.length + ' صندوق تجميع (Combiner)' : '', 'حوامل وبراغي تثبيت', 'كوابل تأريض 16 mm²'],
        b == null ? (E && E.mode === 'room' ? 'بغرفة الكهرباء' : 'بالمكان المعلّم على الرسمة') + '، بالظل وبمكان مهوّى.' : (invs[0] && invs[0].room ? 'بغرفة الكهرباء تبعت محطة ' + (b + 1) : 'على أطراف الطاولات قرب مداخل الـ Strings') + '.',
        ['مسافة تهوية حول الانفيرتر حسب الداتا شيت (عادة ≥ 0.3–0.5 m)', 'جهد الخرج AC ' + (v.Vac > 100 ? v.Vac : 400) + ' V'],
        ['الحرارة بتنقص قدرة الانفيرتر (Derating)، فالظل والتهوية بيرفعوا الإنتاج والعمر.'], invs[0] ? { t: invs[0].id, pts: [invs[0].p] } : E && E.invAt ? { t: 'الانفيرتر', pts: [E.invAt] } : null) : null,
      st ? S(lab + ': محطة المحول (' + st.title + ')', hrs(2), ['قاعدة خرسانية للمحطة', 'المحطة/المحول ' + (U.trKVA || '') + ' kVA + RMU 36 kV', 'كرين للتنزيل', 'كوابل وأطراف LV'],
        'محطة ' + (b + 1) + ' على الطريق الداخلي (المكان بالرسمة).', st.lines.slice(0, 3),
        ['المحطة على الطريق عشان الكرين يوصلها وقت التركيب والصيانة. حجم المحول من مجموع قدرة انفيرترات البلوك بعد تخفيض الحرارة.'], { t: st.id, pts: [st.p] }) : null,
      b == null && acCab ? S('كوابل الـ AC واللوحات', hrs(0.5 + nInv * 0.25), ['كابل ' + acCab.spec + ' × ' + r1(acCab.L) + ' m', 'لوحة PV AC بالحمايات (جدول الحمايات)', 'مانعة صواعق AC'],
        'من الانفيرتر للوحة الرئيسية/نقطة الربط حسب المخطط.', ['هبوط الجهد محسوب ≤ 1.5٪'], ['المقطع محسوب على التيار بعد التخفيض وعلى هبوط الجهد.']) : null,
      b == null && bat ? S('البطاريات', hrs(0.5 + (ctl.num('bN') || 0) * 0.1), [ctl.num('bN') + ' بطارية', 'كوابل البطارية وفيوز DC', 'كابل اتصال CAN/RS485'], 'غرفة مهواية وجافة قرب الانفيرتر.', ['حسب دليل البطارية'],
        ['الحرارة المعتدلة بتطوّل عمر البطارية، والكوابل القصيرة المتساوية بتوزع التيار بالتساوي.']) : null,
      S(lab + ': التأريض والفحص قبل التشغيل', hrs(Math.max(0.5, strs / (spd * 2))), ['كابل تأريض أصفر/أخضر', 'جهاز قياس مقاومة الأرضي', 'ميغر 1000 V', 'جهاز Voc/Isc'],
        'كل الهياكل والإطارات للبار، وفحص كل string بالبلوك.', ['مقاومة الأرضي ≤ 10 Ω (قيمة التصميم)', 'عزل الكابل ≥ 1 MΩ', 'Voc كل string ≈ ' + r0(ns * m.Voc) + ' V عند 25°C (بيتغيّر مع الحرارة)'],
        ['الفحص بلوك بلوك (IEC 62446-1) بيلقط غلطة القطبية أو الكونكتر الرخو قبل ما ينحرق إشي، وبيخلّي البلوك جاهز يشتغل لحاله.'])];
    P('b' + (b == null ? 0 : b + 1), lab, b == null ? (tabs.length + ' طاولة · ' + nm + ' لوح · ' + strs + ' string') : (tabs.length + ' طاولة · ' + nm + ' لوح · ' + strs + ' string · ' + (invs.length) + ' انفيرتر'), b, steps); });

  /* ---------- MV network and grid ---------- */
  if (U && N) { const mv = N.cables.filter(q => q.k === 'mv'), msw = N.eq.find(q => q.k === 'msw');
    P('mv', U.off ? 'شبكة الـ MV ولوحة الأحمال' : 'شبكة الـ MV ونقطة الربط', mv.length + ' خط 33 kV · لوحة رئيسية', null, [
      S('خنادق وكوابل الـ MV (33 kV)', hrs(U.trMV / tpd + mv.length * 0.5), ['كابل ' + (mv[0] ? mv[0].type : 'Al XLPE 18/30 kV') + ': ' + r0(mv.reduce((a, q) => a + q.L, 0)) + ' m', 'رمل وبلاط وشريط تحذير أحمر', 'نهايات وجوينتات 36 kV + فني معتمد'],
        'من محطات البلوكات (كل خط بيمر على محطاته) للوحة 33 kV الرئيسية.', ['خندق MV ≈ ' + r0(U.trMV) + ' m، عمق 1.0 m تقريباً', mv.length + ' خط: ' + mv.map(q => q.id + ' (' + r0(q.L) + ' m)').join('، ')],
        ['العمق الأكبر للـ MV للسلامة وتبديد الحرارة. النهايات من فني معتمد لأنها أكثر نقطة بتعطل بالشبكات.'], mv[0] ? { t: mv[0].id, pts: mv[0].pts } : null),
      msw ? S('لوحة 33 kV الرئيسية والقياس', hrs(3), ['لوحة MV (قواطع vacuum، ريليهات 50/51)', U.off ? 'عداد متابعة وCT/VT' : 'عداد 0.2S وCT/VT', 'SCADA'], U.off ? 'عند أحمال المشروع (المكان بالرسمة).' : 'عند نقطة الربط مع NEPCO (المكان بالرسمة).', msw.lines.slice(0, 3),
        [(U.off ? 'من هون بتتغذى أحمال المشروع (منفصل عن الشبكة)، وإعدادات' : 'هون بتنقاس الطاقة المباعة، وإعدادات') + ' الريليهات من قسم تنسيق الحمايات بالتقرير.'], { t: msw.id, pts: [msw.p] }) : null,
      S(U.off ? 'فحص الـ MV (VLF) والحمايات' : 'فحص الـ MV (VLF) والتنسيق مع NEPCO', hrs(1), ['جهاز VLF', 'مخططات الـ SLD المختومة'], U.off ? 'كل خط MV واللوحة الرئيسية.' : 'كل خط MV ولوحة الربط.', [U.off ? 'فحص ريليهات 87 و27 و51V بحقن ثانوي' : 'حسب برنامج فحص NEPCO'], [U.off ? 'بالشبكة المنفصلة تيار القصر صغير، فلازم تتأكد إن الحمايات بتفصل قبل ما تشغّل الأحمال.' : 'الشبكة ما بتستلم بدون فحص الجهد العالي ومطابقة الحمايات.'])]); }
  P('end', 'التشغيل والتسليم', 'آخر مرحلة', null, [
    S('التشغيل التجريبي', hrs(1), ['لابتوب وبرنامج الانفيرتر', 'محلل جودة كهرباء'], U ? (U.off ? 'بلوك بلوك بنفس ترتيب البناء: أول بلوك بيعمل الجهد والتردد، والباقي بيلحقه.' : 'بلوك بلوك بنفس ترتيب البناء، بعد موافقة NEPCO.') : 'بعد موافقة شركة التوزيع وتركيب العداد' + (ctl.stype && ctl.stype() === 'offgrid' ? ' (أو مباشرة للأنظمة المنفصلة)' : '') + '.',
      [U && U.off ? 'اضبط الانفيرترات على وضع منفصل (Off-grid) وتوزيع الحمل بينها' : 'اضبط إعدادات الشبكة بالانفيرتر حسب متطلبات الربط'], ['التشغيل التدريجي بيخلّي أي مشكلة تبين ببلوك واحد مش بالمحطة كلها.']),
    S('التسليم والوثائق', hrs(0.5), ['نماذج الفحص (IEC 62446-1)', 'المخططات كما نُفّذت (As-built)', 'الكفالات وكتيبات التشغيل'], 'للعميل/المالك.', [], ['التوثيق بيحفظ الكفالة وبيسهّل الصيانة.'])]);

  const totH = parts.reduce((a, p) => a + p.h, 0);
  return { parts, totH, crew, day: DAY, rates: { mpd, kgd, spd, crew, ppd, tpd, teams } };
}
