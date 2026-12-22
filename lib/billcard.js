/* 💡 «فاتورتك الشهرية قبل وبعد» — the client's answer to "how much will I pay every month?" for on-grid and hybrid systems.
   Built on the hourly net-value bill of the simulation (J.netValueYear: tariff blocks / time of use, surplus credit, carry-over,
   grid fee), plus the fixed charges printed on every bill (same before and after) and an optional installment.
   Installment: flat (murabaha-style) profit, as Jordanian banks quote solar loans: monthly = financed × (1 + rate × years) ÷ months. */
import { fmt, MON } from './controller';

export const BDEF = { bFix: '0', lnOn: '1', lnPrice: '', lnDown: '0', lnMonths: '48', lnRate: '6' };
export const BKEYS = Object.keys(BDEF);

const j0 = x => fmt(Math.round(x), 0), j1 = x => fmt(x, 1);

/* the numbers; get(k) reads a field (project, saved default or BDEF), price = system price for the installment (quote total) */
export function billCompare(R, get, price) {
  if (!R || !R.bill || !(R.st === 'grid' || R.st === 'hybrid')) return null;
  const n = k => { const v = parseFloat(get(k)); return isFinite(v) ? v : 0; };
  const B = R.bill, Y = B.year, fix = Math.max(0, n('bFix'));
  const months = B.months.map((r, i) => ({ m: MON[i], load: r.load, pv: r.pv, before: r.before + fix, after: r.pay + fix, gridFee: r.gridFee, credit: r.credit, carryOut: r.carryOut }));
  const before = Y.before / 12 + fix, after = Y.pay / 12 + fix, save = before - after;
  // share of the client's own consumption the panels produce: simulation output ÷ original load (for hybrid the bill's pv/load are grid export/import)
  const pvTot = R.sim && R.sim.year ? R.sim.year.eOut : Y.pv, loadTot = B.months.reduce((a, r) => a + (r.base != null ? r.base : r.load), 0);
  const cover = loadTot > 0 ? pvTot / loadTot : 0;
  let L = null;
  if (get('lnOn') === '1') {
    const P = n('lnPrice') > 0 ? n('lnPrice') : (price || 0), down = Math.min(100, Math.max(0, n('lnDown'))), N = Math.max(1, Math.round(n('lnMonths') || 1)), rate = Math.max(0, n('lnRate'));
    if (P > 0) { const fin = P * (1 - down / 100), profit = fin * rate / 100 * N / 12, inst = (fin + profit) / N;
      L = { P, priceTyped: n('lnPrice') > 0, down, downJD: P * down / 100, N, rate, fin, profit, inst, withBill: inst + after, diff: before - (inst + after), years: N / 12 }; }
  }
  const mech = R.st === 'hybrid' && R.mech === 'sellAll' ? 'netOn' : (R.mech || 'netOn'), feeYear = Y.gridFee || 0, gross = Y.before - (Y.pay - feeYear), kWac = R.c && R.c.kWac || 0, worse = months.filter(m => m.after > m.before + 0.5).length;
  const wheelYear = Y.wheel || 0, capFeeM = Math.max(0, feeYear - wheelYear) / 12;
  return { mech, kWac, feeYear, wheelYear, capFeeM, wheelM: wheelYear / 12, hyb: R.st === 'hybrid', gross, feeShare: gross > 0 ? feeYear / gross : (feeYear > 0 ? 1 : 0), worse, selfUse: R.st === 'hybrid' ? (R.stor && R.stor.year && pvTot > 0 ? Math.max(0, 1 - (R.stor.year.eUnused || 0) / pvTot) : 1) : (Y.pv > 0 ? Y.selfUse / Y.pv : 0), fix, months, before, after, save, saveYear: save * 12, cover, gridFeeM: Y.gridFee / 12, unused: Y.unusedCredit || 0, buyback: B.buyback, fee: B.fee, L,
    payback: price > 0 && save > 0 ? price / (save * 12) : null, price };
}

/* the card as HTML (used in the simulation report and on the client quotation; prints) */
export function billHTML(X, o) {
  if (!X) return ''; o = o || {};
  const hyb = o.st === 'hybrid', maxV = Math.max(1, ...X.months.map(m => Math.max(m.before, m.after))), H = 120, bw = 18, gap = 14, W = X.months.length * (2 * bw + gap) + 10;
  let bars = '';
  X.months.forEach((m, i) => { const x = W - 6 - 2 * bw - i * (2 * bw + gap), hb = m.before / maxV * H, ha = Math.max(0, m.after) / maxV * H;
    bars += '<rect x="' + (x + bw) + '" y="' + (H - hb + 14) + '" width="' + bw + '" height="' + hb + '" fill="#94a3b8" rx="2"/><rect x="' + x + '" y="' + (H - ha + 14) + '" width="' + bw + '" height="' + Math.max(1, ha) + '" fill="#16a34a" rx="2"/>' +
      '<text x="' + (x + bw) + '" y="' + (H + 28) + '" font-size="10" text-anchor="middle" fill="#475569">' + m.m + '</text>' +
      '<text x="' + (x + 1.5 * bw) + '" y="' + (H - hb + 11) + '" font-size="8" text-anchor="middle" fill="#475569">' + j0(m.before) + '</text>' +
      '<text x="' + (x + bw / 2) + '" y="' + (H - ha + 11) + '" font-size="8" text-anchor="middle" fill="#15803d">' + j0(m.after) + '</text>'; });
  const svg = '<svg viewBox="0 0 ' + W + ' ' + (H + 34) + '" style="width:100%;max-width:760px;height:auto" dir="ltr">' + bars + '</svg>';
  const box = (t, v, s, c) => '<div class="bc-box' + (c ? ' ' + c : '') + '"><div>' + t + '</div><b>' + v + '</b>' + (s ? '<small>' + s + '</small>' : '') + '</div>';
  let h = '<div translate="no" class="bill-card' + (o.card === false ? '' : ' card') + '">' + (o.title === false ? '' : '<h2>💡 فاتورتك الشهرية قبل وبعد النظام</h2>');
  h += '<div class="bc-row">' + box('فاتورتك الحالية (معدل الشهر)', j0(X.before) + ' JD', 'بدون نظام شمسي') + box('فاتورتك بعد النظام (معدل الشهر)', j0(X.after) + ' JD', 'مع النظام', 'ok') +
    box('توفيرك بالشهر', j0(X.save) + ' JD', j0(X.saveYear) + ' JD بالسنة', 'ok') + (X.L ? box('القسط + الفاتورة الجديدة', j0(X.L.withBill) + ' JD', X.L.diff >= 0 ? 'أقل من فاتورتك الحالية بـ ' + j0(X.L.diff) + ' JD' : 'أعلى من فاتورتك الحالية بـ ' + j0(-X.L.diff) + ' JD', X.L.diff >= 0 ? 'ok' : 'bad') : '') + '</div>';
  if (X.feeYear > 0 && (X.feeShare > 0.4 || X.worse)) h += '<div class="warn bc-warn">⚠ <b>بدل خدمات الشبكة بياكل ' + fmt(Math.min(1, X.feeShare) * 100, 0) + '٪ من التوفير:</b> الألواح بتوفر ' + j0(X.gross / 12) + ' دينار بالشهر من الكهربا، بس البدل ' + j0(X.capFeeM) + ' دينار بالشهر (' + fmt(X.fee, 1) + ' دينار × ' + fmt(X.kWac, 1) + ' ك.و AC)' + (X.wheelM > 0.5 ? ' وبدل النقل ' + j0(X.wheelM) + ' دينار بالشهر (على كل كيلو بينتقل على الشبكة)' : '') + (X.worse ? '، فبـ ' + X.worse + ' ' + (X.worse > 2 && X.worse < 11 ? 'شهور' : 'شهر') + ' الفاتورة بتطلع أعلى من بدون نظام' : '') + '. البدل على كل ك.و من الانفيرتر، فالنظام الأكبر من أحمال النهار بيخسّر. <span class="noprint">جرّب «الحجم الأمثل لآلية الربط» بتبويب النظام: بيلاقي الحجم اللي بيعطي أكبر توفير بعد البدل.</span></div>';
  h += '<div class="bc-chart">' + svg + '<div class="bc-leg"><span><i style="background:#94a3b8"></i> قبل النظام</span><span><i style="background:#16a34a"></i> بعد النظام</span> <span class="mute">دينار بالشهر، شهر بشهر</span></div></div>';
  // plain Arabic: where every number comes from
  const ex = [];
  ex.push('<b>فاتورتك الحالية ' + j0(X.before) + ' دينار:</b> استهلاكك الشهري محسوب على شرائح التعرفة الرسمية لفئتك' + (X.fix ? '، وفوقه ' + j1(X.fix) + ' دينار رسوم ثابتة على الفاتورة (نفس المبلغ قبل وبعد)' : '') + '. هاد معدل السنة، بالصيف والشتا بيختلف حسب الاستهلاك.');
  const feeTxt = (X.wheelM > 0.5 ? ' وبتدفع بدل نقل ' + j0(X.wheelM) + ' دينار بالشهر على الكهربا اللي بتنتقل من الألواح لعدادك.' : '') + (X.capFeeM > 0 ? ' بيضل عليك بدل خدمات الشبكة ' + j0(X.capFeeM) + ' دينار بالشهر (' + fmt(X.fee, 1) + ' دينار لكل ك.و من قدرة الانفيرتر' + (X.kWac ? ' × ' + fmt(X.kWac, 1) + ' ك.و' : '') + '، الهيئة بتطلبه)، ' + (X.mech === 'zero' ? 'وبتدفعه حتى لو التوفير قليل.' : 'والرصيد ما بيغطيه.') : '');
  const fixTxt = X.fix ? ' ومعه الرسوم الثابتة ' + j1(X.fix) + ' دينار.' : '';
  if (X.mech === 'zero' && X.hyb) ex.push('<b>فاتورتك بعد النظام ' + j0(X.after) + ' دينار:</b> نظامك هجين «تصدير صفري»: الألواح بتغذي أحمالك بالنهار وبتشحن البطارية، والبطارية بتغذيك بالليل، وما في ولا كيلو بيطلع عالشبكة ولا في رصيد. الألواح بتقدر تنتج حوالي ' + fmt(X.cover * 100, 0) + '٪ من استهلاكك السنوي، وبينستفاد من ' + fmt(X.selfUse * 100, 0) + '٪ من إنتاجها (مباشرة أو عن طريق البطارية)، والباقي بيتقص لما البطارية تكون مليانة.' + feeTxt + fixTxt);
  else if (X.mech === 'zero') ex.push('<b>فاتورتك بعد النظام ' + j0(X.after) + ' دينار:</b> نظامك «تصدير صفري»: الألواح بتغذي أحمالك وقت الشمس بس، وما في ولا كيلو بيطلع عالشبكة ولا في رصيد. الألواح بتقدر تنتج حوالي ' + fmt(X.cover * 100, 0) + '٪ من استهلاكك السنوي، بس اللي بتستهلكه فعلاً بنفس اللحظة ' + fmt(X.selfUse * 100, 0) + '٪ من إنتاجها، والباقي بيتقص وبيضيع.' + feeTxt + fixTxt);
  else if (X.mech === 'sellAll') ex.push('<b>فاتورتك بعد النظام ' + j0(X.after) + ' دينار:</b> نظامك «تصدير الكل»: كل إنتاج الألواح بينباع بسعر ' + X.buyback + ' فلس للكيلو، وكل استهلاكك بتشتريه بالتعرفة العادية، وثمن الإنتاج بينزل من فاتورتك. ما عليك بدل شبكة.' + fixTxt);
  else ex.push('<b>فاتورتك بعد النظام ' + j0(X.after) + ' دينار:</b> الألواح بتنتج حوالي ' + fmt(X.cover * 100, 0) + '٪ من استهلاكك السنوي. اللي بتستهلكه وقت الشمس بيجي من الألواح مباشرة، والزيادة بتطلع عالشبكة وبتنحسب لك رصيد (' + X.buyback + ' فلس للكيلو) بينزل من فاتورة الشهر وبيتدوّر للشهر اللي بعده.' + feeTxt + fixTxt);
  if (X.mech !== 'zero' && X.mech !== 'sellAll' && X.cover > 0.85 && X.buyback > 0) ex.push('<b>ليش الفاتورة ما بتصير صفر حتى لو الألواح بتغطي استهلاكك؟</b> لأنه الكهربا اللي بتصدّرها بالنهار بتنحسب لك ' + X.buyback + ' فلس للكيلو، بس اللي بتسحبه بالليل بتدفعه بسعر التعرفة (أغلى). فالكيلو المصدّر ما بيغطي كيلو الليل كامل. كل ما استهلكت أكثر وقت الشمس (غسالة، سخان، مكيف بالنهار)، كل ما نزلت فاتورتك أكثر.');
  ex.push('<b>ليش بعض الشهور أعلى؟</b> بالشتا الشمس أقل والاستهلاك ممكن يكون أعلى، فالفاتورة بتطلع شوي. بالصيف الإنتاج عالي فبتدفع أقل أو بس البدل الثابت. المهم معدل السنة.' + (X.unused > 1 ? ' الرصيد اللي بيضل آخر السنة (' + j0(X.unused) + ' دينار) بيتصفّر حسب تعليمات الهيئة، فالنظام مش لازم يكون أكبر من استهلاكك.' : ''));
  if (hyb) ex.push('<b>البطارية:</b> الحساب فوق مع البطارية. البطارية ما بتنزّل الفاتورة كثير زيادة عن المربوط العادي، فايدتها الأساسية إن الكهربا ما تنقطع عندك وقت انقطاع الشبكة.');
  if (X.L) { const L = X.L;
    ex.push('<b>القسط ' + j0(L.inst) + ' دينار بالشهر:</b> سعر النظام ' + j0(L.P) + ' دينار' + (L.down ? '، دفعة أولى ' + fmt(L.down, 0) + '٪ (' + j0(L.downJD) + ' دينار)' : ' بدون دفعة أولى') + '، والباقي ' + j0(L.fin) + ' دينار على ' + L.N + ' شهر' + (L.rate ? ' بمرابحة ' + fmt(L.rate, 1) + '٪ سنوياً (ثابتة)، يعني ' + j0(L.profit) + ' دينار أرباح على كل الفترة' : ' بدون أرباح') + '. ' +
      '<b>القسط + الفاتورة الجديدة = ' + j0(L.withBill) + ' دينار</b> مقابل فاتورتك الحالية ' + j0(X.before) + ' دينار: ' + (L.diff >= 0 ? 'يعني من أول شهر بتدفع أقل بـ ' + j0(L.diff) + ' دينار، والنظام بيسدّ حاله.' : 'يعني بفترة التقسيط بتدفع زيادة ' + j0(-L.diff) + ' دينار بالشهر. طوّل مدة التقسيط أو زيد الدفعة الأولى عشان يصير أقل من فاتورتك.') +
      ' بعد ' + fmt(L.years, L.years % 1 ? 1 : 0) + ' ' + (L.years >= 3 && L.years <= 10 ? 'سنوات' : 'سنة') + ' القسط بيخلص وبتوفر ' + j0(X.save) + ' دينار كل شهر.'); }
  else if (X.payback) ex.push('<b>فترة الاسترداد:</b> سعر النظام ' + j0(X.price) + ' دينار ÷ توفير ' + j0(X.saveYear) + ' دينار بالسنة ≈ ' + fmt(X.payback, 1) + ' سنة، وبعدها التوفير كله إلك.');
  h += '<ul class="bc-ex">' + ex.map(t => '<li>' + t + '</li>').join('') + '</ul>';
  if (o.table !== false) { h += '<table class="bc-t"><thead><tr><th>الشهر</th><th class="n">قبل JD</th><th class="n">بعد JD</th><th class="n">توفير JD</th>' + (X.L ? '<th class="n">قسط + فاتورة JD</th>' : '') + '</tr></thead><tbody>';
    X.months.forEach(m => { h += '<tr><td>' + m.m + '</td><td class="n">' + j0(m.before) + '</td><td class="n"><b>' + j0(m.after) + '</b></td><td class="n">' + j0(m.before - m.after) + '</td>' + (X.L ? '<td class="n">' + j0(X.L.inst + m.after) + '</td>' : '') + '</tr>'; });
    h += '<tr><th>معدل الشهر</th><th class="n">' + j0(X.before) + '</th><th class="n">' + j0(X.after) + '</th><th class="n">' + j0(X.save) + '</th>' + (X.L ? '<th class="n">' + j0(X.L.withBill) + '</th>' : '') + '</tr></tbody></table>'; }
  h += '<div class="mute">تقدير من محاكاة ساعية لإنتاج النظام على طقس الموقع وشكل استهلاك نموذجي، على تعرفة الهيئة الحالية. الفاتورة الفعلية بتختلف حسب الطقس وعاداتك بالاستهلاك وأي تعديل على التعرفة.</div></div>';
  return h;
}
