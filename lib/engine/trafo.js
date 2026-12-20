/* Sanam PV — does this project need its own step-up transformer (LV 400 V → MV), and at which voltage?
   Every project gets its own answer from its own numbers (size, who it feeds, the client's existing transformer, the distance, the cost).
   Rules (agreed with the engineer 2026-12-20, from the sources below):
   1) The client already has their own MV/LV transformer → the PV feeds that transformer's 400 V board, no new transformer,
      as long as the PV AC (kVA) fits the transformer (else: a bigger / extra transformer).
   2) A client fed at 400 V: the PV stays on 400 V up to lvMax (default 250 kW, the usual LV limit: Schneider EIG "LV consumers" ~250 kVA;
      TNB guidebook 400 V ≤ 425 kW after a study). Above it, a step-up transformer and an MV connection.
   3) A plant that exports everything with no consumption on site (a plant with no client, or wheeling = generation off the client's site):
      a step-up transformer when it is bigger than lvMax (a small one stays on the 400 V network).
   4) In the 400 V range, cost check: the 400 V cable (parallel runs for the current and the voltage drop) + its losses over 25 years
      against transformer + MV switchgear + MV cable + transformer losses. The cheaper one wins.
   MV voltage by size, EMRC MV-DCC-IRR (2015) Table 2-1: 6.6 kV ≤ 2 MW, 11 kV ≤ 3 MW, 33 kV ≤ 10 MW on a feeder with load,
   33 kV ≤ 15 MW on a dedicated feeder, above 15 MW the transmission network (132 kV, NEPCO).
   Also: ≥ 100 kW relay 99G (IDECO 2026 application list), > 0.5 MW frequency/voltage relays + LVRT (MV-DCC Table 2-2),
   > 2 MW ramp rate + phase imbalance, > 1 MW generation licence + NEPCO approval (IDECO guide art. 8–9). */
export const TR_KVA = [100, 160, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300]; // IEC 60076 preferred ratings
export const DEF_TF = { lvMax: 250, pf: 0.95, trLoad: 0.9, dvLV: 3, mvNet: 'auto', jdKVA: 13, mvGear: 15000, val: 0.06, lossH: 1200, years: 25, wacc: 0.08 };
export const TF_SRC = { mvdcc: 'EMRC MV-DCC-IRR 2015، جدول 2-1 و 2-2', dist: 'كود التوزيع EMRC 2015 (بند 2.2.5: الجهد بتحدده شركة التوزيع من دراسة الأثر)', ideco: 'IDECO: الدليل الإرشادي + قائمة طلب الربط 2026', eig: 'Schneider Electrical Installation Guide — LV consumers (~250 kVA)', tnb: 'TNB Technical Guidebook §8.6–8.7 (400 V ≤ 425 kW)' };
const pick = (arr, v) => arr.find(x => x >= v - 1e-9) || arr[arr.length - 1];
const r0 = x => Math.round(x), r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;

/* EMRC MV-DCC-IRR Table 2-1: the connection voltage and type by plant size (MW AC); net = the distribution voltage at the site ('auto' | '6.6' | '11' | '33') */
export function mvLevel(MW, net) { net = net || 'auto';
  if (MW > 15) return { kV: 132, type: 'C', txt: 'شبكة النقل 132 kV (محطة تجميع NEPCO): فوق 15 MW ما بيتربط على التوزيع' };
  if (MW > 10) return { kV: 33, type: 'B', txt: '33 kV على خط مخصص للمحطة (Type B، لحد 15 MW)' };
  if (net === '33' || MW > 3) return { kV: 33, type: 'A-3', txt: '33 kV على خط فيه أحمال (Type A-3، لحد 10 MW)' };
  if (net === '6.6' && MW <= 2) return { kV: 6.6, type: 'A-1', txt: '6.6 kV على خط فيه أحمال (Type A-1، لحد 2 MW)' };
  return { kV: 11, type: 'A-2', txt: '11 kV على خط فيه أحمال (Type A-2، لحد 3 MW)' }; }

/* o: { kWac, own: client transformer kVA (0 = none), export: true when nothing is consumed on site, L: 400 V run length m (PV → grid point), lvMax, mvNet, pf, ... } */
export function trafoNeed(o) { const D = Object.assign({}, DEF_TF), n = (k) => (o[k] != null && o[k] !== '' && isFinite(+o[k]) && +o[k] > 0 ? +o[k] : D[k]);
  const kW = +o.kWac || 0; if (!(kW > 0)) return null; const vLV = o.vLV > 100 ? r2(o.vLV / 1000) : 0.4; const pf = n('pf'), kVA = kW / pf, MW = kW / 1000, lvMax = n('lvMax'), L = Math.max(5, +o.L || 0), own = +o.own || 0, mv = mvLevel(MW, o.mvNet || D.mvNet);
  const trKVA = pick(TR_KVA, kVA / D.trLoad), steps = [], extra = [];
  steps.push('قدرة النظام AC = ' + r1(kW) + ' kW ÷ PF ' + pf + ' = ' + r1(kVA) + ' kVA');
  if (kW >= 100) extra.push('من 100 kW وطالع: ريليه 99G عند نقطة الربط (IDECO)');
  if (MW > 0.5) extra.push('فوق 0.5 MW: حمايات التردد والجهد، LVRT وتنظيم الجهد، ومنع التشغيل المنعزل (MV-DCC جدول 2-2)');
  if (MW > 2) extra.push('فوق 2 MW: شروط عدم توازن الأطوار وسرعة تغيّر القدرة (ramp rate) (MV-DCC بند 8–9)');
  if (MW >= 5) extra.push('من 5 MW: المحطة بتأثر على NEPCO (دراسة + PFR + RoCoF 1 Hz/s)');
  if (MW > 1) extra.push('فوق 1 MW: رخصة توليد من الهيئة وموافقة NEPCO (IDECO، المادة 8–9)');
  const split = () => { const big = kVA / D.trLoad > TR_KVA[TR_KVA.length - 1], nT = big ? Math.ceil(kVA / D.trLoad / 3150) : 1; return { big, nT, tK: big ? pick(TR_KVA, kVA / nT / D.trLoad) : trKVA }; }; // above the largest distribution transformer (6300 kVA): several of 3150 kVA class
  const out = (need, rule, why, more) => Object.assign({ need, rule, why, kW: r1(kW), kVA: r1(kVA), trKVA: need ? trKVA : 0, nTr: need ? 1 : 0, vLV, kV: need ? mv.kV : 0.4, mv: need ? mv : null, steps, extra, lvMax, src: TF_SRC }, more || {});
  // 1) the client's own transformer
  if (own > 0) { steps.push('عند الزبون محول ' + own + ' kVA: النظام بيتربط على لوحة الـ 400 V تبعته'); const fit = kVA <= own * D.trLoad + 1e-9;
    steps.push('الشرط: ' + r1(kVA) + ' kVA ≤ ' + D.trLoad * 100 + '٪ × ' + own + ' = ' + r1(own * D.trLoad) + ' kVA → ' + (fit ? 'بيكفي' : 'ما بيكفي'));
    return fit ? out(false, 'own', 'ما بدها محول جديد: محول الزبون (' + own + ' kVA) بيستوعب النظام (' + r1(kVA) + ' kVA)، والربط على 400 V بلوحته.')
      : (() => { const S = split(); return out(true, 'own-up', 'بدها محول: محول الزبون ' + own + ' kVA أصغر من النظام (' + r1(kVA) + ' kVA ÷ ' + D.trLoad + ')، فلازم محول أكبر أو محول رفع خاص للنظام ' + (S.nT > 1 ? S.nT + ' × ' : '') + S.tK + ' kVA، ' + vLV + '/' + Math.min(33, mv.kV) + ' kV.', { nTr: S.nT, trKVA: S.tK }); })(); }
  // 2) / 3) the 400 V limit
  steps.push((o.export ? 'محطة بتصدّر كل إنتاجها (ما في استهلاك بالموقع)' : 'الزبون على شبكة الـ 400 V (ما عنده محول)') + ': حد الـ 400 V = ' + lvMax + ' kW');
  if (kW > lvMax + 1e-9) { const { big, nT, tK } = split(), kC = Math.min(33, mv.kV);
    steps.push(r1(kW) + ' kW > ' + lvMax + ' kW → جهد متوسط، محول رفع ≥ ' + r1(kVA) + ' ÷ ' + D.trLoad + ' = ' + r1(kVA / D.trLoad) + ' kVA' + (big ? ' → أكبر من أكبر محول توزيع (6300 kVA)، فبتنقسم على ' + nT + ' محول × ' + tK + ' kVA (محطة لكل بلوك)' : ' → ' + trKVA + ' kVA (IEC 60076)'));
    steps.push('جهد الربط حسب الحجم: ' + mv.txt + (mv.kV > 33 ? ' → البلوكات على 33 kV ومحطة رفع 33/132 kV' : ''));
    const what = (nT > 1 ? nT + ' محول رفع × ' + tK + ' kVA' : 'محول رفع ' + tK + ' kVA') + '، ' + vLV + '/' + kC + ' kV، Dyn11' + (mv.kV > 33 ? '، ومحطة رفع 33/132 kV' : '');
    return out(true, o.export ? 'export' : 'lv-over', 'بدها محول: ' + r1(kW) + ' kW أكبر من حد الـ 400 V (' + lvMax + ' kW)' + (o.export ? ' والمحطة بتصدّر كل إنتاجها' : '') + '. ' + what + '، والربط ' + mv.txt + '.', { nTr: nT, trKVA: tK }); }
  // 4) cost check in the 400 V range: 400 V cable vs transformer + MV
  const I = kVA * 1000 / (Math.sqrt(3) * 400), rho = 0.0214, A = 240, Iz1 = 430 * 0.8, cosf = pf, dv = np => Math.sqrt(3) * L * I * rho * cosf / (A * np) / 400 * 100;
  let np = Math.max(1, Math.ceil(I / Iz1)); while (dv(np) > D.dvLV && np < 12) np++;
  const crf = D.wacc / (1 - Math.pow(1 + D.wacc, -D.years)), pv = 1 / crf, lvJD = np * 4 * L * (0.25 + 0.075 * A), lvLossKW = 3 * I * I * rho * L / (A * np) / 1000, lvLossJD = lvLossKW * D.lossH * D.val * pv;
  const Imv = kVA * 1000 / (Math.sqrt(3) * mv.kV * 1000), mvJD = trKVA * D.jdKVA + D.mvGear + 3 * L * (4 + 0.02 * 95) + trKVA * D.jdKVA * 0.1, // + 10 % for the transformer room/kiosk and civil
    trLossJD = (trKVA * 0.0015 * 8760 + trKVA * 0.011 * D.lossH * Math.pow(kVA / trKVA, 2)) * D.val * pv, // no-load ~0.15 % all year + load loss ~1.1 % at full load
    mvLossJD = 3 * Imv * Imv * 0.035 * L / 95 / 1000 * D.lossH * D.val * pv;
  const lvTot = lvJD + lvLossJD, mvTot = mvJD + trLossJD + mvLossJD, cheaperMV = mvTot < lvTot;
  steps.push('مقارنة الكلفة على ' + r0(L) + ' m لنقطة الربط: 400 V = ' + np + ' × (4×1×240 mm² Cu) لتيار ' + r0(I) + ' A وهبوط ≤ ' + D.dvLV + '٪ → ' + r0(lvJD) + ' JD + خسائر 25 سنة ' + r0(lvLossJD) + ' JD = ' + r0(lvTot) + ' JD');
  steps.push('مقابل محول ' + trKVA + ' kVA + لوحة MV + كابل MV = ' + r0(mvJD) + ' JD + خسائر المحول والكابل 25 سنة ' + r0(trLossJD + mvLossJD) + ' JD = ' + r0(mvTot) + ' JD');
  const cost = { L: r0(L), I: r0(I), np, lvJD: r0(lvJD), lvLossJD: r0(lvLossJD), lvTot: r0(lvTot), mvJD: r0(mvJD), mvLossJD: r0(trLossJD + mvLossJD), mvTot: r0(mvTot), dvLV: r2(dv(np)) };
  if (cheaperMV) { steps.push('→ الجهد المتوسط أرخص'); return out(true, 'cost', 'بدها محول: النظام ضمن حد الـ 400 V، بس نقطة الربط بعيدة (' + r0(L) + ' m)، فمحول ' + trKVA + ' kVA، ' + vLV + '/' + mv.kV + ' kV أرخص (' + r0(mvTot) + ' JD) من كوابل 400 V (' + r0(lvTot) + ' JD).', { cost }); }
  steps.push('→ الـ 400 V أرخص');
  return out(false, o.export ? 'export-lv' : 'lv', 'ما بدها محول: ' + r1(kW) + ' kW ضمن حد الـ 400 V (' + lvMax + ' kW)، والكوابل على 400 V أرخص من محول (' + r0(lvTot) + ' مقابل ' + r0(mvTot) + ' JD).', { cost }); }

export function trafoHTML(T, esc) { if (!T) return ''; esc = esc || (s => String(s));
  return '<div class="' + (T.need ? 'warn' : 'info') + '"><b>' + (T.need ? '🔌 بدها محول' : '✓ ما بدها محول') + '</b> — ' + esc(T.why) + '</div>'
    + '<ol class="mute" style="margin:4px 0 0 0">' + T.steps.map(s => '<li>' + esc(s) + '</li>').join('') + '</ol>'
    + (T.extra.length ? '<div class="mute">شروط حسب الحجم: ' + T.extra.map(esc).join('؛ ') + '.</div>' : '')
    + '<div class="mute">المصادر: ' + Object.values(T.src).map(esc).join(' · ') + '. القرار النهائي لجهد الربط عند شركة التوزيع بعد دراسة أثر الربط.</div>'; }
