'use client';
/* ⚙ design optimizer (operations research): the 3 cheapest designs per kWh, every constraint with its value, and the equations in plain Arabic */
import { Fd } from './ui';
import { fmt } from '@/lib/controller';

/* every abbreviation used in this card, spelled out */
export const OR_GLOSS = [
  ['LCOE', 'Levelized Cost Of Energy', 'الكلفة المُسوّاة للطاقة: كم بتكلّف كل كيلوواط ساعة على عمر المشروع كله (التكلفة الكلية مخصومة ÷ الطاقة الكلية مخصومة). هي اللي بنصغّرها.'],
  ['CAPEX', 'Capital Expenditure', 'كلفة الإنشاء: كل اشي بندفعه مرة وحدة بالبداية (ألواح، انفيرترات، هيكل، كوابل، تركيب، محطات).'],
  ['O&M', 'Operation & Maintenance', 'التشغيل والصيانة: مصروف سنوي (تنظيف، حراسة، قطع غيار)، هون 1.5٪ من CAPEX بالسنة.'],
  ['WACC / i', 'Weighted Average Cost of Capital', 'سعر الخصم: الفائدة أو العائد المطلوب على المال، بنخصم فيه مصاريف ومداخيل السنين الجاية لقيمتها اليوم (8٪).'],
  ['PVF', 'Present Value Factor', 'معامل القيمة الحالية = Σ 1/(1+i)^t: بيحول مصروف سنوي ثابت لقيمته اليوم.'],
  ['DF', 'Degradation (discount) Factor', 'نفس PVF بس مع نزول إنتاج اللوح كل سنة d: Σ (1−d)^(t−1)/(1+i)^t.'],
  ['d', 'degradation', 'تراجع قدرة اللوح بالسنة (0.5٪).'],
  ['kWp', 'kilowatt peak', 'قدرة الألواح الاسمية (DC) بظروف الفحص القياسية STC.'],
  ['kWac / Pac', 'AC power', 'قدرة الانفيرتر على جهة التيار المتردد (اللي بتطلع للشبكة).'],
  ['DC/AC', 'DC to AC ratio', 'نسبة قدرة الألواح لقدرة الانفيرترات = kWp ÷ kWac.'],
  ['Ns', 'modules in series', 'عدد الألواح ورا بعض بالسلسلة الوحدة (string).'],
  ['k', 'strings per inverter', 'عدد السلاسل الداخلة على كل انفيرتر.'],
  ['n', 'number of inverters', 'عدد الانفيرترات.'],
  ['N', 'number of modules', 'عدد الألواح الكلي = n × k × Ns.'],
  ['MPPT', 'Maximum Power Point Tracker', 'مدخل بالانفيرتر بيلحق أعلى قدرة للسلاسل المربوطة عليه.'],
  ['Voc', 'Open-circuit voltage', 'جهد اللوح وهو مفصول (بدون حمل): أعلى جهد بيعطيه، وبيرتفع بالبرد.'],
  ['Vmp', 'Voltage at maximum power', 'جهد اللوح وهو شغال على أعلى قدرة.'],
  ['Isc', 'Short-circuit current', 'تيار القصر للوح: أعلى تيار ممكن يطلع منه.'],
  ['βVoc', 'temperature coefficient of Voc', 'كم بيتغير Voc لكل درجة حرارة (%/°C، سالب).'],
  ['γ (gamma)', 'temperature coefficient of Pmax', 'كم بتنزل قدرة اللوح لكل درجة حرارة فوق 25°C.'],
  ['kγ', 'temperature correction', 'تصحيح الإنتاج لمعامل الحرارة تبع اللوح المختار مقارنة بلوح مرجعي −0.30 %/°C.'],
  ['Θ (theta)', 'energy-weighted cell temperature rise', 'متوسط (حرارة الخلية − 25) موزون بالطاقة على السنة، من المحاكاة الساعية.'],
  ['β (beta)', 'tilt', 'ميل الألواح عن الأفقي بالدرجات.'],
  ['GCR', 'Ground Coverage Ratio', 'نسبة تغطية الأرض = طول اللوح المائل (عرض الطاولة) ÷ المسافة بين بداية صف وبداية اللي بعده. كل ما كبرت: صفوف أقرب، ألواح أكثر، ظل أكثر.'],
  ['pitch', 'row pitch', 'المسافة بين صف وصف (من نفس النقطة للنقطة) = عرض الطاولة ÷ GCR.'],
  ['αs / γs / γa', 'sun elevation / sun azimuth / array azimuth', 'ارتفاع الشمس عن الأفق، اتجاه الشمس، واتجاه الألواح (من الجنوب، الغرب موجب).'],
  ['αp', 'profile angle', 'زاوية الشمس كما بتشوفها الصفوف من الجنب: tan αp = tan αs ÷ cos(γs − γa).'],
  ['POA', 'Plane Of Array irradiation', 'الإشعاع الواصل لسطح اللوح المائل بالسنة (kWh/m²).'],
  ['GHI', 'Global Horizontal Irradiation', 'الإشعاع على سطح أفقي من بيانات الطقس (PVGIS).'],
  ['Y / Ysp', 'specific yield', 'الإنتاج النوعي: كم kWh بيعطي كل kWp بالسنة.'],
  ['EMRC', 'Energy & Minerals Regulatory Commission', 'هيئة تنظيم قطاع الطاقة والمعادن: حدود قدرة AC ونسبة DC/AC للأنظمة على الشبكة (تعليمات 58/2024).'],
  ['PPA', 'Power Purchase Agreement', 'اتفاقية شراء الطاقة مع NEPCO للمحطات: القدرة AC فيها ثابتة.'],
  ['NEPCO', 'National Electric Power Company', 'شركة الكهرباء الوطنية (مشتري الطاقة من المحطات).'],
  ['LV / MV', 'Low / Medium Voltage', 'جهد منخفض (400–800 V) / جهد متوسط (33 kV).'],
  ['ACB', 'Air Circuit Breaker', 'قاطع هوائي للتيارات الكبيرة بلوحة الجهد المنخفض؛ أكبر واحد 6300 A.'],
  ['kVA', 'kilovolt-ampere', 'القدرة الظاهرية للمحول.'],
  ['STC', 'Standard Test Conditions', 'ظروف الفحص القياسية: 1000 W/m² و 25°C.'],
  ['BOS', 'Balance Of System', 'باقي النظام غير الألواح والانفيرترات: هيكل، كوابل، حمايات، تركيب، موافقات.'],
  ['MINLP', 'Mixed-Integer Non-Linear Programming', 'مسألة أمثلية فيها متغيرات صحيحة (عدد، اختيار) ومعادلات غير خطية.'],
  ['Ib / Iz / ΔV / gPV', 'design current / cable capacity / voltage drop / PV fuse', 'تيار التصميم / أقصى تيار بيتحمله الكابل بعد التخفيض / هبوط الجهد / فيوز خاص بالطاقة الشمسية (IEC 60269-6).']
];

const pct = x => fmt(x, 2) + '٪';
function Eqs({ R }) { const b = R.top[0], E = R.econ;
  return <details className="or-eq" open><summary><b>المعادلات (دالة الهدف والقيود) — بالأرقام للخيار الأول</b></summary>
    <div className="info"><b>1) شو بنختار؟ (متغيرات القرار)</b><br />
      اللوح m (واحد من {R.nMods} لوح بالقاعدة) · الانفيرتر v (واحد من {R.nInvs}) · Ns ألواح بالسلسلة (عدد صحيح) · k سلاسل لكل انفيرتر (عدد صحيح) · n عدد الانفيرترات (عدد صحيح) · β الميل (0–40°) {R.ctx.multiRow ? '· GCR تغطية الأرض (0.30–0.70) يعني المسافة بين الصفوف' : '· (هيكل واحد على السطح: بدون مسافة صفوف)'}{R.sys.util ? ' · حجم البلوك (2.5–6.25 MVA) لكل محول' : ''}.</div>
    <div className="info"><b>2) دالة الهدف: أصغر كلفة للكيلوواط ساعة</b><br />
      <code dir="ltr" style={{ unicodeBidi: "isolate" }}>min LCOE = (CAPEX + O&M × PVF) ÷ (E₁ × DF)</code><br />
      PVF = Σ<sub>t=1..{E.years}</sub> 1/(1+i)^t = <b>{b.A}</b> (i = {fmt(E.wacc * 100, 1)}٪) · DF = Σ (1−d)^(t−1)/(1+i)^t = <b>{b.DF}</b> (d = {fmt(E.deg * 100, 2)}٪)<br />
      للخيار الأول: ({fmt(b.cost.capex, 0)} + {fmt(b.cost.om, 0)} × {b.A}) ÷ ({fmt(b.eDel, 0)} × {b.DF}) × 1000 = <b>{fmt(b.lcoe, 2)} فلس/kWh</b></div>
    <div className="info"><b>3) الطاقة بالسنة الأولى E₁</b><br />
      <code dir="ltr" style={{ unicodeBidi: "isolate" }}>E₁ = kWp × Y(β, GCR, DC/AC, الانفيرتر) × kγ × (1 − خسارة المحولات)</code><br />
      Y من محاكاة ساعية (8760 ساعة) لكل ميل ومسافة صفوف بنفس نموذج الأداة (PVsyst): الإشعاع على اللوح POA = {fmt(b.yld.poa, 0)} kWh/m² ← بعد الحرارة والغبار والظل والخسائر DC = {fmt(b.yld.Ydc, 0)} kWh/kWp ← بعد كفاءة الانفيرتر ({pct(b.yld.inv)}) والقص (Clipping {pct(b.yld.clip)}) = {fmt(b.yld.Yac, 0)} kWh/kWp.<br />
      kγ = (1 + γ<sub>اللوح</sub> × Θ) ÷ (1 − 0.30٪ × Θ) = (1 + {b.mod.s.gammaP}٪ × {b.yld.theta}) ÷ (1 − 0.30٪ × {b.yld.theta}) = <b>{b.yld.kg}</b><br />
      E₁ = {fmt(b.kWp, 2)} × {fmt(b.yld.Yac, 0)} × {b.yld.kg}{b.yld.blkLoss ? ' × (1 − ' + b.yld.blkLoss + '٪)' : ''} = <b>{fmt(b.E, 0)} kWh</b>{b.eDel < b.E ? ' (المحسوب بالكلفة ' + fmt(b.eDel, 0) + ' kWh = استهلاك السنة ÷ 0.92 لأنه الزيادة بتضيع بالمنفصل)' : ''}</div>
    <div className="info"><b>ليش الميل اللي اختاره؟</b> أعلى إنتاج للكيلوواط بالأردن على ميل ~25–28°، بس الفرق بين 20° و 28° أقل من 1–2٪. الميل الأقل: هيكل أقصر وأرخص (−1.2٪ من كلفة الهيكل لكل درجة) وظل أقل فبتقرّب الصفوف وبتحط ألواح أكثر على نفس الأرض. الميل الأعلى: إنتاج أعلى للوح وغبار أقل. المحسن بيوازن هدول.<br />
      القيود: ما بينزل تحت <b>10°</b> (الشتا ما بيغسل اللوح والغبار والمي بيتجمعوا على الإطار، وكتالوجات الصانعين بتطلب ≥ 10°؛ بتقدر تغيّرها بخانة «أقل ميل»)، وكل درجة تحت 20° بتنحسب عليها خسارة غبار زيادة 0.15٪ (تقدير لمواقع الأردن المغبرة){b.yld.soil ? ': للخيار الأول ' + pct(b.yld.soil) : ''}.</div>
    {R.ctx.multiRow && <div className="info"><b>4) ظل الصفوف على بعض</b> (نموذج صفوف طويلة متوازية)<br />
      المباشر: الجزء المظلل من اللوح <code dir="ltr" style={{ unicodeBidi: "isolate" }}>fs = 1 − sin αp ÷ (GCR × sin(αp + β))</code> و tan αp = tan αs ÷ cos(γs − γa). لما يتظلل جزء من صف ألواح، الصف كله بيطفي (الدايودات) فبنحسب الخسارة الكهربائية = ⌈fs × عدد الألواح فوق بعض⌉ ÷ عددهم.<br />
      المنتشر من السما: <code dir="ltr" style={{ unicodeBidi: "isolate" }}>fd = 1 − متوسط[(1 + cos(β + ψ))/2] ÷ [(1 + cos β)/2]</code>، ψ زاوية رأس الصف اللي قدام من كل نقطة على اللوح. للخيار الأول fd = {pct(b.yld.fd)}، ومجموع خسارة الظل بالسنة = {pct(b.yld.shade)}.</div>}
    <div className="info"><b>5) الكلفة CAPEX</b><br />
      <code dir="ltr" style={{ unicodeBidi: "isolate" }}>CAPEX = N × Pmax × سعر الواط + n × سعر الانفيرتر + عدد السلاسل × {E.strJD} + kWp × BOS × عامل الهيكل(β) + {R.sys.ground ? 'مساحة الأرض × ' + E.siteJDm2 + ' + ' : ''}{R.sys.util ? 'المحطات والمحولات + ' : ''}{E.fixed ? 'البطاريات' : ''}</code><br />
      الخيار الأول: {fmt(b.N, 0)} × {b.mod.s.Pmax} W × {fmt(b.mod.jdW, 4)} = {fmt(b.cost.mod, 0)} · {b.n} × {fmt(b.inv.jd, 0)} = {fmt(b.cost.inv, 0)} · {fmt(b.nStr, 0)} × {E.strJD} = {fmt(b.cost.str, 0)} · {fmt(b.kWp, 1)} × {E.bosKWp} × (1 − {E.strucShare} + {E.strucShare} × (1 + {E.strucPerDeg} × ({b.tilt} − 20))) = {fmt(b.cost.bos, 0)}
      {b.cost.site ? ' · ' + fmt(b.aUsed, 0) + ' m² × ' + E.siteJDm2 + ' = ' + fmt(b.cost.site, 0) : ''}{b.cost.blk ? ' · ' + b.blk.nB + ' بلوك × (محول ' + b.blk.tr + ' kVA × ' + E.trJDkVA + ' + لوحة ' + b.blk.Ilv + ' A × 1.1 × ' + E.lvbJDA + ' + محطة ' + fmt(E.stJD, 0) + ') + كابل MV = ' + fmt(b.cost.blk, 0) : ''}{b.cost.fixed ? ' · بطاريات ' + fmt(b.cost.fixed, 0) : ''} ⇒ <b>{fmt(b.cost.capex, 0)} JD</b>.<br />
      BOS = سعر الكيلوواط النموذجي للحجم ({fmt(E.perKWp, 0)} JD/kWp من منحنى الأسعار) − حصة الألواح (115) − حصة الانفيرتر = <b>{E.bosKWp} JD/kWp</b>. الأسعار من قاعدة البيانات لما يكون إلها سعر، وغير هيك تقدير (مكتوب جنب كل خيار).</div>
    <div className="info"><b>6) القيود (لازم كلها تتحقق)</b><br />
      {R.top[0].con.map(c => <div key={c.k}>• {c.name}: <code dir="ltr" style={{ unicodeBidi: "isolate" }}>{c.f}</code></div>)}
      • الأعداد Ns و k و n صحيحة موجبة، ولوح وانفيرتر واحد بس من القاعدة لكل تصميم.<br />
      • {R.ctx.why}.{R.sys.util ? ' انفيرترات المحطة من 100 kW وطالع.' : ''}{R.cons.eRef ? ' الطاقة بين 97٪ و110٪ من التصميم الحالي (' + fmt(R.cons.eRef, 0) + ' kWh) عشان الحجم يضل حسب الفواتير / الأحمال.' : ''}</div>
    <div className="info"><b>7) طريقة الحل</b><br />
      المسألة نوعها MINLP (أعداد صحيحة + معادلات غير خطية). المساحة محدودة فجرّبنا <b>كل</b> التركيبات (Exhaustive enumeration): {fmt(R.tried, 0)} تركيبة، منها {fmt(R.feas, 0)} بتحقق كل القيود، بـ {fmt(R.ms / 1000, 1)} ثانية. لأنه جرّبنا الكل، الخيار الأول هو الأمثل الحقيقي لهذا النموذج (مش تقريب). الخيارات 2 و3 = أحسن تصميم بانفيرتر أو نوع لوح مختلف.</div>
  </details>; }

function Opt({ ctl, R, x, i }) { const base = R.base, est = !x.mod.priced || !x.inv.priced;
  return <details className="or-opt"><summary><b>{i < 0 ? 'التصميم الحالي' : 'الخيار ' + (i + 1)}</b>: {x.n} × {x.inv.name} · {fmt(x.N, 0)} × {x.mod.name} — <b>{fmt(x.lcoe, 2)} فلس/kWh</b></summary>
    <table><thead><tr><th>القيد</th><th>المعادلة</th><th className="n">القيمة</th><th>الحد</th><th></th></tr></thead><tbody>
      {x.con.map(c => <tr key={c.k}><td>{c.name}</td><td className="mute" dir="ltr">{c.f}</td><td className="n">{typeof c.v === 'number' ? fmt(c.v, 2) : c.v}</td><td>{c.lim}</td><td>{c.ok ? '✓' : '✗'}</td></tr>)}
    </tbody></table>
    <table><tbody>
      <tr><td>الطاقة</td><td>GHI {fmt(x.yld.ghi, 0)} → POA {fmt(x.yld.poa, 0)} kWh/m² · DC {fmt(x.yld.Ydc, 0)} kWh/kWp · ظل {pct(x.yld.shade)} · انفيرتر {pct(x.yld.inv)} · قص {pct(x.yld.clip)}{x.yld.soil ? ' · غبار زيادة للميل القليل ' + pct(x.yld.soil) : ''} · kγ {x.yld.kg}{x.yld.blkLoss ? ' · محولات ' + pct(x.yld.blkLoss) : ''} ⇒ <b>{fmt(x.Ysp, 0)} kWh/kWp</b>، E₁ = <b>{fmt(x.E / 1000, 1)} MWh</b></td></tr>
      <tr><td>الكلفة JD</td><td>ألواح {fmt(x.cost.mod, 0)}{x.mod.priced ? '' : ' (تقدير ' + x.mod.jdW + ' JD/W)'} · انفيرترات {fmt(x.cost.inv, 0)}{x.inv.priced ? '' : ' (تقدير)'} · سلاسل {fmt(x.cost.str, 0)} · هيكل وكوابل وتركيب {fmt(x.cost.bos, 0)}{x.cost.site ? ' · أرض (سياج، طرق) ' + fmt(x.cost.site, 0) : ''}{x.cost.blk ? ' · محطات ' + fmt(x.cost.blk, 0) : ''}{x.cost.fixed ? ' · بطاريات ' + fmt(x.cost.fixed, 0) : ''} ⇒ <b>{fmt(x.cost.capex, 0)}</b> · صيانة بالسنة {fmt(x.cost.om, 0)}</td></tr>
      {x.blk && <tr><td>البلوكات</td><td>{x.blk.nB} × {x.blk.blk} MVA، محول {x.blk.tr} kVA (تحميل {x.blk.load}٪ بعد التخفيض)، تيار اللوحة {fmt(x.blk.Ilv, 0)} A</td></tr>}
      {x.gcr && <tr><td>الصفوف</td><td>GCR {x.gcr} ⇒ المسافة بين الصفوف = عرض الطاولة ÷ {x.gcr} (بتنكتب بالرسم لما تطبّق) · أرض مستعملة ≈ {fmt(x.aUsed, 0)} m²</td></tr>}
    </tbody></table>
    {i >= 0 && <div className="rf-row"><button className="b pri" onClick={() => ctl.orApply(i)}>{R.applied === i ? '✓ مطبّق' : 'طبّق هالخيار على التصميم'}</button>
      {base && <span className="mute" style={{ marginInlineStart: 8 }}>{x.lcoe < base.lcoe ? 'أرخص من الحالي بـ ' + fmt(base.lcoe - x.lcoe, 2) + ' فلس/kWh (' + fmt((1 - x.lcoe / base.lcoe) * 100, 1) + '٪)' : 'مش أرخص من الحالي'}{est ? ' · فيه أسعار تقديرية' : ''}</span>}</div>}
  </details>; }

export default function ORCard({ ctl }) { const R = ctl.orRes;
  const best = R && R.top && R.top[0], base = R && R.base, D = R && R.diff;
  return <div className="card" id="or-card" style={{ scrollMarginTop: 80 }}><h2>⚙ مُحسِّن التصميم <small>Operations Research — أقل كلفة للكيلوواط ساعة (LCOE)</small></h2>
    <div className="info"><b>كيف تستعمله؟</b> 1) صمّم النظام عادي (لوح، انفيرتر، strings) عشان يكون في نقطة مقارنة. 2) اضغط «⚙ احسب أفضل 3 تصاميم» (أو زر «⚙ أفضل تصميم» فوق جنب حفظ). 3) بيطلعلك جدول: سطر «الحالي» = تصميمك، و ⭐ 1 = الأرخص للكيلوواط ساعة. 4) افتح أي خيار تشوف ليش (كل قيد برقمه)، واضغط «طبّق هالخيار على التصميم»: الأداة بتغيّر اللوح والانفيرتر والعدد والـ strings والميل والمسافة بين الصفوف، وبتعيد الرسم والمحاكاة لحالها. 5) ما عجبك؟ زر «تراجع» فوق.</div>
    {best && <div className="info" style={{ background: '#ecfdf5' }}><b>شو عمل؟</b> جرّب {fmt(R.tried, 0)} تركيبة ({R.nMods} لوح × {R.nInvs} انفيرتر × أطوال سلاسل × أعداد × {R.nCells} ميل/مسافة صفوف)، منها {fmt(R.feas, 0)} بتحقق كل القيود.
      {base ? <> تصميمك الحالي بيكلّف <b>{fmt(base.lcoe, 2)} فلس/kWh</b>؛ الأفضل <b>{fmt(best.lcoe, 2)} فلس/kWh</b> ({best.lcoe < base.lcoe ? 'أوفر ' + fmt((1 - best.lcoe / base.lcoe) * 100, 1) + '٪' : 'تصميمك هو الأوفر'}) بـ {best.n} × {best.inv.name}، {best.ns} لوح بالسلسلة، ميل {best.tilt}°{best.gcr ? '، GCR ' + best.gcr : ''}.</> : <> الأفضل {fmt(best.lcoe, 2)} فلس/kWh.</>}
      {R.applied != null ? ' ✓ طبّقت الخيار ' + (R.applied + 1) + '.' : ' لتطبيقه انزل لـ «الخيار 1» واضغط «طبّق».'}</div>}
    {D && <div className="info"><b>شو تغيّر بالتصميم بعد التطبيق:</b><table><thead><tr><th></th><th>قبل</th><th>بعد</th></tr></thead><tbody>
      {[['اللوح', 'mod'], ['الانفيرتر', 'inv'], ['عدد الانفيرترات n', 'n'], ['ألواح بالسلسلة Ns', 'ns'], ['strings لكل انفيرتر k', 'k'], ['الميل β°', 'tilt'], ['المسافة بين الصفوف', 'pitch'], ['حجم البلوك MVA', 'blk']].filter(([, k]) => String(D.before[k] ?? '') !== String(D.after[k] ?? '')).map(([t, k]) => <tr key={k}><td>{t}</td><td>{D.before[k] || '—'}</td><td><b>{D.after[k] || '—'}</b></td></tr>)}
    </tbody></table></div>}
    <div className="mute">بيجرب كل لوح وكل انفيرتر بالقاعدة، مع طول السلسلة وعدد السلاسل والانفيرترات والميل والمسافة بين الصفوف، وبيطلعلك أرخص 3 تصاميم للكيلوواط ساعة اللي بتحقق كل القيود (جهد وتيار الانفيرتر، حد الهيئة أو اتفاقية الشراء، DC/AC، الأرض، الظل، الطاقة المطلوبة، الميزانية). بيشتغل لكل أنواع الأنظمة.</div>
    <div className="r4" style={{ marginTop: 8 }}><Fd ctl={ctl} id="orBud" label="الميزانية JD (فاضي = بدون)" /><Fd ctl={ctl} id="orTiltMin" label="أقل ميل مسموح (°)" placeholder="10" /><Fd ctl={ctl} id="orWacc" label="سعر الخصم i %" placeholder="8" step="0.5" /><Fd ctl={ctl} id="orYears" label="عمر المشروع (سنة)" placeholder="25" /><Fd ctl={ctl} id="orDeg" label="تراجع اللوح d %/سنة" placeholder="0.5" step="0.1" /></div>
    <button className="b pri" disabled={R && R.busy} onClick={() => ctl.orRun()}>{R && R.busy ? 'جاري التجريب…' : '⚙ احسب أفضل 3 تصاميم'}</button>
    {R && R.err && <div className="warn">{R.err}</div>}
    {R && R.top && !R.top.length && <div className="warn">ما في ولا تصميم بيحقق كل القيود ({fmt(R.tried, 0)} تركيبة). خفف قيد (الميزانية مثلاً) أو ضيف معدات للقاعدة.</div>}
    {R && R.top && R.top.length > 0 && <>
      <div style={{ overflowX: 'auto' }}><table className="opt-t"><thead><tr><th></th><th>اللوح</th><th>الانفيرتر</th><th className="n">Ns × k × n</th><th className="n">kWp / kWac</th><th className="n">DC/AC</th><th className="n">الميل β</th>{R.ctx.multiRow && <th className="n">GCR</th>}<th className="n">الطاقة MWh</th><th className="n">CAPEX JD</th><th className="n">LCOE فلس/kWh</th></tr></thead>
        <tbody>{(R.base ? [[-1, R.base]] : []).concat(R.top.map((x, i) => [i, x])).map(([i, x]) => <tr key={i} className={i < 0 ? 'opt-base' : i === 0 ? 'opt-best' : ''}>
          <td>{i < 0 ? 'الحالي' : i === 0 ? '⭐ 1' : i + 1}</td><td>{x.mod.name}{x.mod.priced ? '' : ' *'}</td><td>{x.inv.name}{x.inv.priced ? '' : ' *'}</td><td className="n">{x.ns} × {x.k} × {x.n}</td>
          <td className="n">{fmt(x.kWp, 1)} / {fmt(x.kWac, 1)}</td><td className="n">{fmt(x.r, 2)}</td><td className="n">{x.tilt}°</td>{R.ctx.multiRow && <td className="n">{x.gcr || '—'}</td>}
          <td className="n">{fmt(x.E / 1000, 1)}</td><td className="n">{fmt(x.cost.capex, 0)}</td><td className="n"><b>{fmt(x.lcoe, 2)}</b>{i < 0 && !x.ok ? <div className="bad">⚠ الحالي ما بيحقق كل القيود</div> : null}</td></tr>)}</tbody></table></div>
      <div className="mute">* سعر تقديري (ما إله سعر بالقاعدة). كبّس على أي خيار تحت عشان تشوف كل قيد برقمه ومعادلته، والطاقة والكلفة بند بند.</div>
      {R.base && <Opt ctl={ctl} R={R} x={R.base} i={-1} />}
      {R.top.map((x, i) => <Opt key={i} ctl={ctl} R={R} x={x} i={i} />)}
      <Eqs R={R} />
      <details className="or-gl"><summary><b>شو يعني كل اختصار؟</b></summary><table><tbody>{OR_GLOSS.map(g => <tr key={g[0]}><td><b>{g[0]}</b></td><td dir="ltr">{g[1]}</td><td>{g[2]}</td></tr>)}</tbody></table></details>
    </>}
  </div>; }
