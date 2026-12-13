'use client';
/* ⚙ operations research, part 2: economic cables + station spots, battery size + hour-by-hour schedule, crews schedule, zero-export size.
   Every result shows its equation in plain Arabic with the numbers, and every estimated price is marked * */
import { Fd } from './ui';
import { fmt } from '@/lib/controller';

export const OR2_GLOSS = [
  ['τ (tau)', 'equivalent full-load hours of I²', 'عدد الساعات اللي لو مشى فيها التيار الكامل بتعطي نفس خسارة السنة = Σ (التيار بالساعة ÷ التيار الكامل)². بنحسبه من المحاكاة الساعية تبعتك.'],
  ['ρ (rho)', 'resistivity', 'مقاومة المعدن النوعية: نحاس 0.0225، ألمنيوم 0.036 Ω·mm²/m (على حرارة التشغيل).'],
  ['A', 'cross-section', 'مقطع الكابل بالـ mm².'],
  ['L', 'length', 'طول الكابل (اتجاه واحد) بالمتر.'],
  ['I', 'current', 'التيار الكامل بالأمبير (Imp للـ string، Ib للـ AC).'],
  ['P_loss', 'loss power', 'الخسارة بالكابل = عدد الموصلات × I² × ρ × L ÷ A (واط).'],
  ['NPV', 'Net Present Value', 'صافي القيمة الحالية: كل التوفير على عمر المشروع مخصوم لليوم − كلفة الإنشاء. موجب = المشروع بيربح.'],
  ['PVF', 'Present Value Factor', 'معامل القيمة الحالية = Σ 1/(1+i)^t: بيحوّل مبلغ سنوي ثابت لقيمته اليوم.'],
  ['DF', 'Degradation (discount) Factor', 'نفس PVF بس مع نزول إنتاج اللوح كل سنة: Σ (1−d)^(t−1)/(1+i)^t.'],
  ['i / WACC', 'discount rate', 'سعر الخصم (الفائدة أو العائد المطلوب على المال).'],
  ['SOC', 'State Of Charge', 'نسبة شحن البطارية من 0 لـ 100٪.'],
  ['DP', 'Dynamic Programming (Bellman)', 'البرمجة الديناميكية: بنقسم الشحن لـ 30 درجة وبنمشي من آخر ساعة بالسنة لأولها، وبكل ساعة بنختار الشحن أو التفريغ اللي بيعطي أقل كلفة من هون لآخر السنة. بتعطي الجدول الأمثل بالضبط (على هالدرجات).'],
  ['RTE', 'Round-Trip Efficiency', 'كفاءة الرحلة الكاملة: من كل 1 kWh بندخله للبطارية بيرجع RTE (مثلاً 95٪).'],
  ['CRF', 'Capital Recovery Factor', 'معامل استرداد رأس المال = 1 ÷ PVF(عمر البطارية): بيحوّل سعر البطارية لقسط سنوي.'],
  ['CPM', 'Critical Path Method', 'المسار الحرج: أطول سلسلة مهام لازم تخلص ورا بعض، حتى لو عندك طواقم بلا حدود.'],
  ['RCPSP', 'Resource-Constrained Project Scheduling', 'جدولة مشروع بموارد محدودة (عدد طواقم ثابت): كل طاقم بيشتغل مهمة وحدة بنفس الوقت.'],
  ['LB', 'Lower Bound', 'الحد الأدنى المستحيل تنزل تحته = أكبر من (المسار الحرج، مجموع الشغل ÷ عدد الطواقم). الفرق بينه وبين برنامجنا بيبين قديش الحل قريب من الأمثل.'],
  ['Lead time', 'lead time', 'مدة التوريد: من يوم الطلب ليوم وصول المادة للموقع (أيام عمل).'],
  ['kWp', 'kilowatt peak', 'قدرة الألواح الاسمية.'],
  ['bb', 'buy-back price', 'سعر شراء الفائض: الشركة بتشتري الك.و.س الزيادة آخر السنة بـ 50 فلس للمنزلي و40 لغيره (نظام 58/2024 جدول 3).'],
  ['Wheeling', 'wheeling (off-site net value)', 'الوشاح: النظام بموقع والعداد بموقع ثاني؛ كل ك.و.س بيدفع بدل نقل وبيضيع منه فاقد الخط (جدول 1: توزيع 6 فلس و7٪).'],
  ['Zero export', 'zero export', 'التصدير الصفري: جهاز تحديد (limiter) بيقص إنتاج الألواح لحتى ما يطلع ولا واط للشبكة، فاللي بينفع هو بس اللي بيستهلكه المبنى بنفس الساعة.'],
];

const est = <span className="mute" title="سعر تقديري لحد ما توصل قائمة الأسعار"> *</span>;
const Err = ({ R }) => R && R.err ? <div className="warn">{R.err}</div> : null;
const Btn = ({ ctl, k, R, label }) => <button className="b pri" disabled={R && R.busy} onClick={() => ctl.or2Run(k)}>{R && R.busy ? 'جاري الحساب…' : label}</button>;

/* a 24-hour chart: bars = PV and load, line = SOC or limiter set point */
function Day({ rows, line, lineLab }) {
  if (!rows) return null; const W = 480, H = 150, mx = Math.max(0.1, ...rows.map(r => Math.max(r.pv, r.load))), bx = W / 24, y = v => H - 18 - v / mx * (H - 30);
  const ln = rows.map((r, i) => (i ? 'L' : 'M') + (i * bx + bx / 2).toFixed(1) + ' ' + (line === 'soc' ? (H - 18 - r.soc / 100 * (H - 30)) : y(r[line])).toFixed(1)).join(' ');
  return <svg viewBox={'0 0 ' + W + ' ' + H} style={{ width: '100%', maxWidth: 520, background: '#fff', border: '1px solid #e5e7eb', borderRadius: 6, direction: 'ltr' }}>
    {rows.map((r, i) => <g key={i}><rect x={i * bx + 2} y={y(r.pv)} width={bx / 2 - 2} height={H - 18 - y(r.pv)} fill="#fbbf24" /><rect x={i * bx + bx / 2} y={y(r.load)} width={bx / 2 - 2} height={H - 18 - y(r.load)} fill="#60a5fa" />
      {i % 3 === 0 && <text x={i * bx + bx / 2} y={H - 5} fontSize="9" textAnchor="middle">{i}</text>}</g>)}
    <path d={ln} fill="none" stroke="#059669" strokeWidth="2" />
    <text x="4" y="10" fontSize="9" fill="#92400e">■ الشمس kW</text><text x="80" y="10" fontSize="9" fill="#1d4ed8">■ الحمل kW</text><text x="150" y="10" fontSize="9" fill="#059669">— {lineLab}</text><text x={W - 4} y="10" fontSize="9" textAnchor="end">أعلى {fmt(mx, 1)} kW</text>
  </svg>; }

function Cab({ ctl, R }) {
  const g = R && R.groups, E = R && R.E;
  return <details className="or-eq" open={!!(R && R.rows)}><summary><b>1) الكوابل الاقتصادية ومكان المحطات</b> — مقطع كل كابل اللي بيعطي أقل (نحاس + خسارة على العمر)</summary>
    <div className="info">الكابل الأرفع أرخص بالشراء بس بيضيّع طاقة كل يوم. هون بنجرّب كل مقطع أكبر من المحسوب فنياً (الحرارة والهبوط ما بتتغير للأسوأ لما نكبّر)، وبنختار اللي مجموع <b>سعره + قيمة خسارته على عمر المشروع (مخصومة لليوم)</b> أقل. للمحطات الكبيرة بنحسب كمان أحسن مكان للمحطة بكل بلوك.</div>
    <div className="r4"><Fd ctl={ctl} id="o2Val" label="قيمة الكيلوواط ساعة الضايع (فلس)" placeholder={ctl.utilOn() ? '60' : '100'} /><Fd ctl={ctl} id="o2StrMax" label="أكبر مقطع string يقبله الـ MC4 (mm²)" placeholder="6" /></div>
    <Btn ctl={ctl} k="cab" R={R} label="⚙ احسب الكوابل الاقتصادية" /><Err R={R} />
    {g && <>
      <table className="opt-t"><thead><tr><th>الكوابل</th><th className="n">العدد</th><th className="n">اللي بدها تكبير</th><th>التغيير</th><th className="n">كلفة النحاس الزيادة JD{est}</th><th className="n">الطاقة الموفّرة kWh/سنة</th><th className="n">التوفير الصافي JD (قيمة اليوم)</th></tr></thead>
        <tbody>{g.map(x => <tr key={x.k}><td>{x.name}</td><td className="n">{fmt(x.runs, 0)}</td><td className="n">{fmt(x.up, 0)}</td><td dir="ltr">{Object.entries(x.secs).map(([k, v]) => k + ' mm² × ' + v).join(' · ') || '—'}</td>
          <td className="n">{fmt(x.cap1 - x.cap0, 0)}</td><td className="n">{fmt(x.kWh0 - x.kWh1, 0)}</td><td className="n"><b>{fmt(Math.abs(x.save) < 0.5 ? 0 : x.save, 0)}</b></td></tr>)}</tbody></table>
      <div className="info" style={{ background: '#ecfdf5' }}><b>النتيجة:</b> التوفير الكلي {fmt(R.save, 0)} JD بقيمة اليوم ({fmt(R.dKWh, 0)} kWh/سنة أقل خسارة مقابل {fmt(R.dCap, 0)} JD نحاس زيادة).{R.save < 1 ? ' المقاطع الحالية هي الاقتصادية، ما في داعي تكبّر.' : ''}</div>
      {R.apply && R.save >= 1 && <button className="b pri" onClick={() => ctl.or2CabApply()}>{R.applied ? '✓ انطبق' : 'طبّق المقاطع الاقتصادية (DC و AC)'}</button>}
      {R.util && <div className="mute">بالمحطة الكبيرة هاد اقتراح للمصمم: مقاطع الكوابل الفعلية بتظل من حساب المحطة (الحرارة والهبوط وتيار القصر)، وبتقدر تعتمد الاقتراح لما تحدّث مواصفات الكوابل.</div>}
      {R.place && R.place.length > 0 && <><b>أحسن مكان للمحطة (المحول) بكل بلوك</b>
        <table className="opt-t"><thead><tr><th className="n">البلوك</th><th className="n">المكان الحالي x,y (m)</th><th className="n">الأحسن x,y (m)</th><th className="n">الإزاحة m</th><th className="n">كلفة كوابل AC الحالية JD</th><th className="n">بعد النقل JD</th><th className="n">التوفير JD</th></tr></thead>
          <tbody>{R.place.map(p => <tr key={p.b}><td className="n">{p.b + 1}</td><td className="n" dir="ltr">{p.p0.join(', ')}</td><td className="n" dir="ltr">{p.p1.join(', ')}</td><td className="n">{fmt(p.move, 1)}</td><td className="n">{fmt(p.c0, 0)}</td><td className="n">{fmt(p.c1, 0)}</td><td className="n"><b>{fmt(p.save, 0)}</b></td></tr>)}</tbody></table>
        <div className="mute">المحطة لازم تظل على طريق أو جنبه عشان الرافعة ووصول المحول: خذ أقرب نقطة على الطريق للمكان الأحسن. المجموع: {fmt(R.place.reduce((a, p) => a + p.save, 0), 0)} JD.</div></>}
      <details><summary><b>المعادلات بالأرقام</b></summary>
        <div className="info"><b>دالة الهدف لكل كابل:</b> <code dir="ltr">min over A: Cost(A) = c(A) × L × cores × n + P_loss(A) × τ × v × DF</code><br />
          • <code dir="ltr">P_loss = cores × I² × ρ × L ÷ A</code> (واط بالحمل الكامل)<br />
          • τ = ساعات الخسارة المكافئة من المحاكاة الساعية: <b>DC {fmt(R.tauDC, 0)} h</b>، <b>AC {fmt(R.tauAC, 0)} h</b> بالسنة (τ = Σ (P_h ÷ P_max)²)<br />
          • v = قيمة الكيلوواط ساعة = {fmt(E.val * 1000, 0)} فلس، DF = Σ 1/(1+i)^t = {fmt(R.DF, 2)} (i = {fmt(E.wacc * 100, 1)}٪، {E.years} سنة)<br />
          • سعر المتر c(A){est}: نحاس = 0.25 + 0.075 × A JD لكل موصل، ألمنيوم MV = (4 + 0.02 × A) ÷ 3 لكل موصل (تقدير لحد ما توصل قائمة الأسعار)<br />
          • القيد: A ≥ المقطع الفني المحسوب (الحرارة والهبوط وتيار القصر)، و A ≤ أكبر مقطع بتقبله نهاية الكابل (MC4 أو ترمنال الانفيرتر).<br />
          • هاد هو قانون Kelvin (IEC 60287-3-2): بالحل المثالي كلفة متر النحاس الزيادة = قيمة الخسارة اللي بيوفرها.</div>
        {(() => { const x = R.rows.find(r => r.A !== r.A0) || R.rows[0]; if (!x) return null; return <div className="info"><b>مثال: {x.name} ({x.id})</b> L = {x.L} m، I = {x.I} A، {x.cores} موصل، ρ = {x.rho}<br />
          <code dir="ltr">A={x.A0}: P_loss = {x.cores} × {x.I}² × {x.rho} × {x.L} ÷ {x.A0} = {fmt(x.cur.W / x.n, 1)} W → {fmt(x.cur.kWh / x.n, 1)} kWh/y → {fmt(x.cur.pv / x.n, 0)} JD + copper {fmt(x.cur.cap / x.n, 0)} JD = {fmt(x.cur.tot / x.n, 0)} JD</code><br />
          {x.A !== x.A0 && <code dir="ltr">A={x.A}: P_loss = {fmt(x.best.W / x.n, 1)} W → {fmt(x.best.pv / x.n, 0)} JD + copper {fmt(x.best.cap / x.n, 0)} JD = {fmt(x.best.tot / x.n, 0)} JD ✓</code>}</div>; })()}
        {R.place && R.place.length > 0 && <div className="info"><b>مكان المحطة:</b> <code dir="ltr">min over (x,y): Σ wᵢ × (|xᵢ − x| + |yᵢ − y|)</code> — wᵢ = كلفة متر كابل AC للانفيرتر i (نحاس + خسارة)، والطريق على شكل L (على طول الصفوف والممرات). الحل الأمثل = <b>الوسيط الموزون</b> لـ x لحالها ولـ y لحالها (النقطة اللي نص الوزن على يمينها ونصه على يسارها).</div>}
      </details></>}
  </details>; }

function Bat({ ctl, R }) {
  const b = R && R.best;
  return <details className="or-eq" open={!!(R && R.rows)}><summary><b>2) البطارية: الحجم الأمثل وجدول الشحن والتفريغ ساعة بساعة</b> (هجين ومنفصل)</summary>
    <div className="info">بنجرّب كل عدد بطاريات من 0 لفوق، ولكل عدد بنحل جدول الشحن والتفريغ الأمثل لكل ساعات السنة (8760 ساعة) حسب التعرفة والأحمال وإنتاج الشمس، وبنختار العدد اللي بيعطي أقل <b>قسط البطارية السنوي + فاتورة الكهرباء (أو الديزل)</b>.</div>
    <div className="r4"><Fd ctl={ctl} id="o2Imp" label="سعر الشراء من الشبكة JD/kWh" placeholder={String(ctl.o2ImpJD())} step="0.001" /><Fd ctl={ctl} id="o2Peak" label="ساعات الذروة (من-لـ)" type="text" placeholder="17-23" dir="ltr" /><Fd ctl={ctl} id="o2PeakK" label="مضاعف سعر الذروة" placeholder="1" step="0.1" /><Fd ctl={ctl} id="o2Exp" label="سعر التصدير فلس/kWh (فاضي = حسب آلية الربط)" /><Fd ctl={ctl} id="o2Gen" label="كلفة الديزل فلس/kWh (منفصل)" placeholder="350" /></div>
    <Btn ctl={ctl} k="bat" R={R} label="⚙ احسب حجم البطارية والجدول" /><Err R={R} />
    {b && <>
      <div className="info" style={{ background: '#ecfdf5' }}><b>الأحسن: {b.n} بطارية × {fmt(R.unit, 1)} kWh = {fmt(b.kWh, 1)} kWh</b> (قدرة شحن/تفريغ {fmt(b.pB, 1)} kW) — الكلفة السنوية {fmt(b.tot, 0)} JD مقابل {fmt(R.base.tot, 0)} JD بدون بطارية.
        {b.n === 0 && !R.off && <> {R.exp >= R.imp * 0.99 ? 'مع صافي القياس الشبكة بتشتغل زي بطارية مجانية (اللي بتصدّره بترجعه بنفس السعر)، فالبطارية ما بتوفّر اشي. بتنفع بس كاحتياط لما تنقطع الكهرباء.' : 'سعر البطارية لسا أعلى من اللي بتوفّره بالفاتورة.'}</>}
        {R.nCur !== b.n && <> الحالي بالتصميم: {R.nCur}.</>}</div>
      {b.n === 0 && <div className="mute">الهجين لازم فيه بطارية وحدة على الأقل، فما في زر تطبيق هون: إذا بدك بدون بطاريات غيّر نوع النظام لـ «مربوط على الشبكة» بتبويب 1.</div>}
      {b.n > 0 && b.n !== R.nCur && <button className="b pri" onClick={() => ctl.or2BatApply()}>{R.applied ? '✓ انطبق' : 'طبّق ' + b.n + ' بطارية على التصميم'}</button>}
      <div style={{ overflowX: 'auto' }}><table className="opt-t"><thead><tr><th className="n">عدد</th><th className="n">kWh</th><th className="n">السعر JD{R.priced ? '' : est}</th><th className="n">القسط السنوي JD</th><th className="n">{R.off ? 'ديزل JD/سنة' : 'الفاتورة JD/سنة'}</th><th className="n">المجموع JD/سنة</th><th className="n">شراء kWh</th><th className="n">{R.off || R.mech === 'zero' ? 'فائض مقصوص kWh' : 'تصدير kWh'}</th>{R.off && <th className="n">عجز kWh</th>}<th className="n">دورات/سنة</th></tr></thead>
        <tbody>{R.rows.map(r => <tr key={r.n} className={r.n === b.n ? 'opt-best' : r.n === R.nCur ? 'opt-base' : ''}><td className="n">{r.n}</td><td className="n">{fmt(r.kWh, 1)}</td><td className="n">{fmt(r.capex, 0)}</td><td className="n">{fmt(r.yr, 0)}</td><td className="n">{fmt(r.op, 0)}</td><td className="n"><b>{fmt(r.tot, 0)}</b></td><td className="n">{fmt(r.imp, 0)}</td><td className="n">{fmt(r.exp, 0)}</td>{R.off && <td className="n">{fmt(r.unmet, 0)}</td>}<td className="n">{fmt(r.cycles, 0)}</td></tr>)}</tbody></table></div>
      {R.summer && <><b>يوم صيفي (21 حزيران) بالجدول الأمثل{R.showN !== b.n ? ' — مثال بـ ' + R.showN + ' بطارية' : ''}</b><Day rows={R.summer} line="soc" lineLab="شحن البطارية SOC ٪" /></>}
      {R.winter && <><b>يوم شتوي (21 كانون الأول)</b><Day rows={R.winter} line="soc" lineLab="شحن البطارية SOC ٪" /></>}
      <details><summary><b>المعادلات بالأرقام</b></summary>
        <div className="info"><b>دالة الهدف:</b> <code dir="ltr">min over n: n × C_bat × CRF + min over (charge_h, discharge_h) Σ_h cost_h</code><br />
          • <code dir="ltr">cost_h = price_h × import_h − export_price × export_h{R.off ? ' + diesel × unmet_h' : ''}</code><br />
          • سعر الشراء = {fmt(R.imp, 3)} JD/kWh{R.peakK !== 1 ? '، وبالذروة ' + R.peak.join('–') + ' × ' + R.peakK : ''} (من فواتير العميل وشرائح التعرفة لما تكون موجودة){R.off ? '' : '، التصدير = ' + fmt(R.exp, 3) + ' JD/kWh حسب آلية الربط'}<br />
          • سعر البطارية C_bat = {fmt(R.unitJD, 0)} JD لكل {fmt(R.unit, 1)} kWh{R.priced ? ' (من القاعدة)' : ' (تقدير*)'}، CRF = 1 ÷ {fmt(R.A, 2)} (عمر 12 سنة، i = {fmt(R.E.wacc * 100, 1)}٪)<br />
          <b>القيود بكل ساعة:</b><br />
          • توازن الطاقة: <code dir="ltr">PV_h + discharge_h + import_h{R.off ? ' + unmet_h' : ''} = load_h + charge_h + export_h{R.off ? ' + spill_h' : ''}</code><br />
          • الشحن: <code dir="ltr">SOC_(h+1) = SOC_h + charge_h × √RTE − discharge_h ÷ √RTE</code>، RTE = {fmt(R.E.rte * 100, 0)}٪<br />
          • الحدود: <code dir="ltr">{fmt(R.E.socMin * 100, 0)}% ≤ SOC ≤ {fmt(R.E.socMax * 100, 0)}%</code>، <code dir="ltr">charge, discharge ≤ min(n × {R.unitKW} kW, inverter {fmt(R.E.pInv, 1)} kW)</code><br />
          • البطارية بتنشحن من الشمس بس (مش من الشبكة).<br />
          <b>طريقة الحل:</b> برمجة ديناميكية (DP): الشحن مقسوم لـ 30 درجة، وبنمشي من آخر ساعة للأولى ونحفظ أقل كلفة من كل درجة لآخر السنة؛ بعدين بنمشي لقدام ونطلع الجدول. هاد بيعطي الجدول الأمثل بالضبط على هالدرجات، مش تقريب.</div>
      </details></>}
  </details>; }

function Sch({ ctl, R }) {
  return <details className="or-eq" open={!!(R && R.tasks)}><summary><b>3) برنامج التنفيذ: الطواقم على البلوكات بالتوازي</b> — أقصر مدة + المسار الحرج + مواعيد طلب المواد</summary>
    <div className="info">بدل ما نخلص كل مرحلة بالموقع كله وبعدين نبلش اللي بعدها، كل بلوك بيمشي بسلسلته (هيكل ← ألواح ← strings ← انفيرترات) وكل طاقم بيمسك أول مهمة جاهزة على أطول مسار باقي. المدد من «تقرير التنفيذ» (معدلات الإنتاج لطاقم واحد).</div>
    <div className="r4"><Fd ctl={ctl} id="o2Crews" label="عدد الطواقم" placeholder={ctl.utilOn() ? '10' : '2'} /><Fd ctl={ctl} id="o2Start" label="تاريخ البدء" type="date" /></div>
    <Btn ctl={ctl} k="sch" R={R} label="⚙ احسب البرنامج الأقصر" /><Err R={R} />
    {R && R.tasks && <>
      <div className="info" style={{ background: '#ecfdf5' }}><b>المدة: {fmt(R.span, 1)} يوم عمل</b> مع {R.C} طاقم على {R.nB} بلوك — من {R.start} لـ <b>{R.end}</b> (الجمعة عطلة). لو المراحل ورا بعض بطاقم واحد: {fmt(R.seq, 0)} يوم. الحد الأدنى المستحيل تنزل تحته LB = {fmt(R.LB, 1)} يوم، فالبرنامج أطول منه بـ {fmt(R.gap, 1)}٪ بس.</div>
      <table className="opt-t"><thead><tr><th className="n">طواقم</th>{R.alt.concat([{ C: R.C, span: R.span }]).sort((a, b) => a.C - b.C).map(a => <th key={a.C} className="n">{a.C}</th>)}</tr></thead>
        <tbody><tr><td>أيام</td>{R.alt.concat([{ C: R.C, span: R.span }]).sort((a, b) => a.C - b.C).map(a => <td key={a.C} className="n">{a.C === R.C ? <b>{fmt(a.span, 0)}</b> : fmt(a.span, 0)}</td>)}</tr></tbody></table>
      <b>مواعيد طلب المواد</b>
      <table className="opt-t"><thead><tr><th>المادة</th><th className="n">مدة التوريد (يوم عمل){est}</th><th className="n">بتلزم يوم</th><th>بتلزم بتاريخ</th><th>اطلبها قبل</th></tr></thead>
        <tbody>{R.need.map(x => <tr key={x.name}><td>{x.name}</td><td className="n">{x.lead}</td><td className="n">{fmt(x.day, 1)}</td><td>{x.date}</td><td className={x.order < 0 ? 'bad' : ''}>{x.orderDate}</td></tr>)}</tbody></table>
      <details><summary><b>البرنامج مهمة مهمة ({R.tasks.length})</b></summary><div style={{ overflowX: 'auto', maxHeight: 360 }}><table className="opt-t"><thead><tr><th>المهمة</th><th className="n">البلوك</th><th className="n">الطاقم</th><th className="n">من يوم</th><th className="n">لـ يوم</th><th className="n">مدة</th><th>حرجة؟</th></tr></thead>
        <tbody>{R.tasks.slice().sort((a, b) => a.s - b.s).map(t => <tr key={t.id} className={R.crit.includes(t.id) ? 'opt-best' : ''}><td>{t.name}</td><td className="n">{t.b == null ? 'الكل' : t.b + 1}</td><td className="n">{t.crew}</td><td className="n">{fmt(t.s, 1)}</td><td className="n">{fmt(t.e, 1)}</td><td className="n">{fmt(t.dur, 1)}</td><td>{R.crit.includes(t.id) ? '★' : ''}</td></tr>)}</tbody></table></div></details>
      <details><summary><b>المعادلات</b></summary><div className="info"><b>دالة الهدف:</b> <code dir="ltr">min Cmax = max_j (S_j + d_j)</code> (يوم خلصان آخر مهمة)<br />
        <b>القيود:</b> • الترتيب: <code dir="ltr">S_j ≥ S_i + d_i</code> لكل مهمة i قبل j (تجهيز الموقع قبل الكل، وبالبلوك: هيكل ← ألواح ← strings ← انفيرترات، والفحص بعد الكل)<br />
        • الطواقم: بأي يوم عدد المهام الشغالة ≤ C = {R.C}<br />
        • مدة مهمة البلوك = مدة المرحلة للموقع كله ÷ عدد البلوكات {R.nB} (مقربة لنص يوم)<br />
        <b>الحد الأدنى:</b> <code dir="ltr">LB = max(CPM, Σ d ÷ C) = max({fmt(R.cpm, 1)}, {fmt(R.work, 1)} ÷ {R.C}) = {fmt(R.LB, 1)}</code><br />
        <b>طريقة الحل:</b> جدولة بالقائمة (list scheduling) بقاعدة «أطول مسار باقي أول» — قاعدة معروفة بمسائل RCPSP بتعطي حل قريب جداً من الأمثل، والفرق عن LB ظاهر فوق.<br />
        <b>طلب المادة:</b> <code dir="ltr">order day = أول يوم بتلزم − lead time</code>؛ إذا طلع سالب يعني لازم تطلبها قبل البدء.</div></details></>}
  </details>; }

/* 4) the best size for the scheme the project uses: each scheme is valued its own way, and only the chosen scheme is shown */
const MECH_HOW = {
  zero: ['التصدير الصفري', 'جهاز تحديد (limiter) بيقص كل kWh زيادة عن استهلاك المبنى بنفس الساعة، فكل ما كبر النظام بيزيد القص.', <code dir="ltr">value = price × Σ_h min(P × pv1_h, load_h)</code>, 'م6/ب'],
  netOn: ['صافي القيمة — نفس الموقع', 'الزيادة بتطلع عالشبكة وبتتقاص مع استهلاكك متل الفاتورة بالضبط: كل شهر وكل فترة تعرفة (5–17، 17–23، 23–5) لحالها، والفائض بأي فترة بينباع بسعر الشراء (جدول 3). الحجم ما بيتعدى حد الهيئة لهالاشتراك.', <code dir="ltr">per month m, period p: d = imp − exp; value = price × (load − Σ max(0, d)) + bb × Σ max(0, −d)</code>, 'م5'],
  netOff: ['صافي القيمة — خارج الموقع (الوشاح)', 'الإنتاج كله بينتقل على الشبكة لعداد العميل: كل kWh منتج بيدفع بدل نقل (جدول 1) وبيضيع منه فاقد الخط، والباقي بيتقاص مع الاستهلاك كل شهر وفترة تعرفة، والفائض بسعر الشراء.', <code dir="ltr">exp = pv × (1 − loss), imp = load, netted per month and period; value = price × used + bb × surplus − wheel × prod</code>, 'م4'],
  sellAll: ['تصدير الكل', 'كل الإنتاج بينباع وكل الاستهلاك بينشرى، فالقيمة = الإنتاج × سعر البيع، وما في رسم خدمة شبكة (م9/أ).', <code dir="ltr">value = sell × prod</code>, 'م7'],
};
function Size({ ctl, R }) {
  const mech = ctl.f.mech || 'netOn', H = MECH_HOW[mech] || MECH_HOW.netOn, b = R && R.best, stale = R && R.mech && R.mech !== mech;
  return <details className="or-eq" open={!!(R && R.rows && !stale)}><summary><b>4) الحجم الأمثل لآلية الربط: {H[0]}</b> — أكبر NPV ضمن حدود الهيئة لهالآلية</summary>
    <div className="info">{H[1]} بنجرّب كل حجم من صغير لأكبر اللي بيسمح فيه {R && R.capE ? 'حد الهيئة' : 'السطح'}، وبنختار اللي بيعطي <b>أعلى NPV</b>.{ctl.stype() === 'hybrid' ? ' (هجين: الحساب هون على الألواح بس، والبطارية من البند 2.)' : ''}</div>
    <Btn ctl={ctl} k="size" R={R} label={'⚙ احسب الحجم الأمثل (' + H[0] + ')'} /><Err R={R} />
    {stale && <div className="warn">آلية الربط تغيّرت بعد آخر حساب: احسب من جديد.</div>}
    {b && !stale && <>
      <div className="info" style={{ background: '#ecfdf5' }}><b>الأمثل: {fmt(b.P, 2)} kWp</b> — بينتج {fmt(b.prod, 0)} kWh/سنة{mech === 'sellAll' ? '' : <>، بيغطي {fmt(b.used, 0)} kWh من الاستهلاك ({fmt(b.cover, 1)}٪)</>}{mech === 'zero' ? <> (القص {fmt(b.curt, 1)}٪)</> : null}{b.sur > 0 ? <>، فائض {fmt(b.sur, 0)} kWh بسعر الشراء</> : null}، NPV = {fmt(b.npv, 0)} JD، LCOE {fmt(b.lcoe, 1)} فلس/kWh.
        الحالي {fmt(R.cur.P, 2)} kWp. {R.last && R.last.P > b.P ? 'آخر حجم لسا بيربح (NPV > 0): ' + fmt(R.last.P, 1) + ' kWp.' : ''}{R.capE ? ' حد الهيئة لهالآلية: ' + fmt(R.aMax, 2) + ' kW AC × ' + R.dc + ' = ' + fmt(R.capE, 1) + ' kWp.' : ''}{R.cap ? ' أكبر اللي بيوسعه السطح: ' + fmt(R.cap, 1) + ' kWp.' : ''}</div>
      <button className="b pri" onClick={() => ctl.or2SizeApply()}>{R.applied ? '✓ انطبق' : 'صمّم على ' + fmt(b.P, 2) + ' kWp'}</button>
      <Zc R={R} />
      {R.day && <><b>يوم صيفي بالحجم الأمثل: الخط = اللي بيسمح فيه الـ limiter</b><Day rows={R.day} line="set" lineLab="الإنتاج بعد القص kW" /></>}
      <details><summary><b>المعادلات بالأرقام</b></summary><div className="info"><b>دالة الهدف:</b> <code dir="ltr">max over P: NPV(P) = value(P) × DF − fee × P/(DC/AC) × 12 × PVF − CAPEX(P) × (1 + O&M × PVF)</code><br />
        • القيمة السنوية ({H[3]}، نظام 58/2024): {H[2]}<br />
        • pv1_h = إنتاج 1 kWp بالساعة h من المحاكاة الساعية (السنة {fmt(R.Y, 0)} kWh/kWp){R.Eload ? <>، load = الحمل من الفواتير أو جدول الأحمال (السنة {fmt(R.Eload, 0)} kWh)</> : null}<br />
        • price = {fmt(R.price, 3)} JD/kWh{mech === 'netOn' || mech === 'netOff' ? <>، bb (سعر الشراء) = {fmt(R.bb, 3)}</> : null}{mech === 'netOff' ? <>، wheel = {fmt(R.wheel.fils, 1)} فلس/kWh، loss = {fmt(R.wheel.loss * 100, 1)}٪ ({R.wheel.ar})</> : null}{mech === 'sellAll' ? <>، sell = {fmt(R.sell, 3)} JD/kWh</> : null}<br />
        • fee = {mech === 'sellAll' ? '0 (تصدير الكل معفى، م9/أ)' : fmt(R.fee, 2) + ' JD/kW AC/شهر (جدول 4)'}، DF = {fmt(R.DF, 2)}، PVF = {fmt(R.PVF, 2)}، O&M 1.5٪/سنة<br />
        • القيد: P ≤ {R.capE ? 'حد الهيئة ' + fmt(R.capE, 1) + ' kWp' : 'بلا حد هيئة (محطة)'}{R.cap ? ' و P ≤ السطح ' + fmt(R.cap, 1) + ' kWp' : ''}<br />
        • CAPEX(P){est} = سعر المنظومة النموذجي حسب الحجم (جدول الأسعار التقديري للأردن) لحد ما توصل قائمة الأسعار<br />
        <b>طريقة الحل:</b> تعداد كامل على 60 حجم{mech === 'zero' ? '، ومع كل حجم محاكاة 8760 ساعة للـ limiter' : ''}. الحد الأمثل لما يصير آخر kWp بيضيف قيمة أقل من كلفته.</div></details></>}
  </details>; }

function Zc({ R }) { const rows = R.rows, W = 480, H = 140, mx = Math.max(1, ...rows.map(r => r.npv)), mn = Math.min(0, ...rows.map(r => r.npv)), P = rows[rows.length - 1].P || 1, x = p => 30 + p / P * (W - 40), y = v => 10 + (mx - v) / (mx - mn) * (H - 30);
  return <svg viewBox={'0 0 ' + W + ' ' + H} style={{ width: '100%', maxWidth: 520, background: '#fff', border: '1px solid #e5e7eb', borderRadius: 6, direction: 'ltr' }}>
    <line x1="30" x2={W - 10} y1={y(0)} y2={y(0)} stroke="#9ca3af" /><path d={rows.map((r, i) => (i ? 'L' : 'M') + x(r.P).toFixed(1) + ' ' + y(r.npv).toFixed(1)).join(' ')} fill="none" stroke="#2563eb" strokeWidth="2" />
    <circle cx={x(R.best.P)} cy={y(R.best.npv)} r="4" fill="#059669" /><text x={x(R.best.P)} y={y(R.best.npv) - 6} fontSize="9" textAnchor="middle">{fmt(R.best.P, 1)} kWp</text>
    <text x="32" y="10" fontSize="9">NPV JD (أعلى {fmt(mx, 0)})</text><text x={W - 10} y={H - 4} fontSize="9" textAnchor="end">kWp → {fmt(P, 0)}</text></svg>; }

export default function ORPlus({ ctl }) {
  const R = ctl.or2 || {}, st = ctl.stype(), off = ctl.isOff();
  return <div className="card" id="or2-card"><h2>⚙ تحسينات إضافية <small>Operations Research — الكوابل، البطارية، التنفيذ، الحجم حسب آلية الربط</small></h2>
    <div className="warn" style={{ background: '#fffbeb' }}>الأسعار المعلّمة بـ * تقديرية (كوابل، بطاريات بدون سعر بالقاعدة، كلفة المنظومة، مدد التوريد). أول ما توصل قائمة الأسعار بتنحط بالقاعدة وبتتحدث النتائج لحالها.</div>
    <Cab ctl={ctl} R={R.cab} />
    {ctl.hasBat() ? <Bat ctl={ctl} R={R.bat} /> : <div className="mute" style={{ margin: '6px 0' }}>2) البطارية: {st === 'offgrid_nb' ? 'النظام بدون بطاريات، فما في حجم بطارية نحسّنه (غيّر النوع لـ "منفصل + بطاريات" إذا بدك تجرّب).' : 'للنظام الهجين أو المنفصل مع بطاريات (غيّر نوع النظام بتبويب 1 إذا بدك تجرّبها).'}</div>}
    <Sch ctl={ctl} R={R.sch} />
    {!off ? <Size ctl={ctl} R={R.size} /> : <div className="mute" style={{ margin: '6px 0' }}>4) الحجم الأمثل لآلية الربط: للأنظمة المربوطة على الشبكة بس. {ctl.isPump() ? 'المضخة' : 'المنفصل'} بيتحجّم على {ctl.isPump() ? 'المي المطلوبة وأسوأ شهر' : 'أسوأ شهر'}{ctl.hasBat() ? ' والبطارية (البند 2)' : ''}.</div>}
    <details className="or-gl"><summary><b>شو يعني كل اختصار؟</b></summary><table><tbody>{OR2_GLOSS.map(g => <tr key={g[0]}><td><b>{g[0]}</b></td><td dir="ltr">{g[1]}</td><td>{g[2]}</td></tr>)}</tbody></table></details>
  </div>; }
