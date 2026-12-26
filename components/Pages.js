'use client';
import { useState, useEffect } from 'react';
import J from '@/lib/engine/jo-rules';
import { Fd, Sel, Html, Help, readFile } from './ui';
import { LibraryPick } from './Library';
import Picker from './EquipPicker';
import { CITIES, STYPE_INFO, TARIFFS, BTYPES, MON, IAM_ANG, LOSS_SRC, DESIGN_T_SRC, fmt } from '@/lib/controller';
import { importRows, parseCSV, loadXLSX, TEMPLATE_CSV } from '@/lib/loadsImport';
import { HELP } from '@/lib/help';
import { PIPE_C, SUN_EQ_H } from '@/lib/pump';
import Roof, { FullDesign } from './Roof';
import ORCard from './ORCard';
import BestCard from './BestCard';
import { tiltHTML } from '@/lib/best';
import ORPlus from './ORPlus';
export { FullDesign };

/* system size typed before any drawing: the tool builds the closest real design (modules, strings, inverter) and the roof follows when drawn */
/* off-grid: the energy the design is sized for, when the PV size was set by the drawing or the kWp (consumption × eK) */
function EKLine({ ctl }) { const k = ctl.eK(); if (Math.abs(k - 1) < 0.01) return null; const E0 = ctl.dailyProfile(false, true).reduce((a, b) => a + b, 0);
  return <div className="info">⚡ الطاقة المصمّم عليها: <b>{fmt(E0 * k * 30.4, 0)} ك.و.س/شهر</b> ({fmt(E0 * k, 1)} باليوم) = استهلاكك {fmt(E0 * 30.4, 0)} × {fmt(k, 2)}، لأنك غيّرت حجم الألواح من الرسمة أو الـ kWp. البطاريات والانفيرتر والمحاكاة كلها على هالطاقة.
    <button className="b sm" style={{ marginInlineStart: 8 }} onClick={() => ctl.resetEK()}>↺ رجّع التصميم على استهلاكي</button></div>; }
/* homes and villas on the grid: on the client's consumption, or the biggest system the EMRC allows */
function BasisLine({ ctl }) { if (ctl.isOff() && ctl.f.dBasis === 'draw') return <div className="info" style={{ marginTop: 8 }}>🧾 الاستهلاك محسوب من الرسمة: <b>{fmt(+ctl.f.b0 || 0, 0)} ك.و.س/شهر</b> = اللي بتقدر الألواح ({fmt(ctl.kwpNow(), 2)} kWp) تغطيه بأسوأ شهر، والبطاريات عليه. لما تدخل الأحمال أو الفواتير، التصميم بيصير على استهلاكك.{ctl.f.billsSave ? <> <button className="sm" onClick={() => ctl.restoreCons()}>↺ رجّع على استهلاك العميل</button></> : null}</div>;
  if (!ctl.domGrid()) return null; const b = ctl.basis(), ph = ctl.f.dPh, P = ctl.mod().Pmax || 0,
    kwp = x => P ? fmt(Math.floor(J.ampLimitKW(x) * J.SIZING.dcacMax[x] * 1000 / P + 1e-9) * P / 1000, 2) : fmt(J.ampLimitKW(x) * J.SIZING.dcacMax[x], 1);
  return <div className="rf-row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 8 }}><b>أساس التصميم:</b>
    <button className={'b sm' + (b === 'cons' ? ' pri' : '')} onClick={() => ctl.setBasis('cons')}>حسب استهلاك العميل</button>
    <button className={'b sm' + (b === 'max' && ph === '1ph' ? ' pri' : '')} onClick={() => ctl.setBasis('max', '1ph')}>أكبر قدرة سنغل فيز: <bdi dir="ltr">3.68 kW · {kwp('1ph')} kWp</bdi></button>
    <button className={'b sm' + (b === 'max' && ph === '3ph' ? ' pri' : '')} onClick={() => ctl.setBasis('max', '3ph')}>أكبر قدرة 3 فاز: <bdi dir="ltr">10 kW · {kwp('3ph')} kWp</bdi></button>
    {b === 'kwp' && <div className="info" style={{ width: '100%' }}>التصميم على الحجم اللي كتبته ({fmt(ctl.kwpNow(), 2)} kWp): الفاتورة الشهرية صارت {fmt(+ctl.f.b0 || 0, 0)} ك.و.س عشان الهيئة تسمح فيه. {ctl.f.billsSave && ctl.f.billsSave.indexOf('"b":[""') < 0 ? 'فواتير العميل محفوظة وبترجع لما تختار "حسب استهلاك العميل".' : ''}</div>}
    {b === 'max' && <div className="info" style={{ width: '100%' }}>التصميم على أكبر قدرة بتسمح فيها الهيئة للمنزلي ({ph === '1ph' ? 'سنغل فيز 3.68 kW' : '3 فاز 10 kW'} AC). الفواتير صارت {fmt(ctl.maxBill(ph), 0)} ك.و.س/شهر (القدرة × 150 ك.و.س/ك.و)، والرسمة والمحاكاة عليها. {ctl.f.billsSave && ctl.f.billsSave.indexOf('"b":[""') < 0 ? 'فواتير العميل محفوظة وبترجع لما تختار "حسب استهلاك العميل".' : 'لما تدخل فواتير العميل، التصميم بيرجع على استهلاكه.'}</div>}</div>; }
function KwpCard({ ctl }) { const cur = ctl.kwpNow() ? String(Math.round(ctl.kwpNow() * 100) / 100) : '', [kw, setKw] = useState(cur), [msg, setMsg] = useState(''), [dirty, setDirty] = useState(false);
  useEffect(() => { if (!dirty) setKw(cur); }, [cur]); // eslint-disable-line
  const after = r => { setMsg(r.msg); setDirty(false); const k = ctl.kwpNow(); if (k) setKw(String(Math.round(k * 100) / 100)); }, go = () => after(ctl.designKWp(kw)), L = msg && ctl.out.kwLand;
  return <div className="card"><h2>حجم النظام المطلوب <small>Target size</small></h2>
    <div className="r2"><label style={{ margin: 0 }}>kWp<input type="number" step="0.1" min="0" value={kw} onChange={e => { setKw(e.target.value); setDirty(true); }} placeholder={ctl.kwpNow() ? fmt(ctl.kwpNow(), 2) : 'مثلاً 20'} onKeyDown={e => { if (e.key === 'Enter') go(); }} /></label>
      <button className="b pri" style={{ alignSelf: 'end' }} onClick={go}>صمّم على هالحجم</button></div>
    <div className="mute" style={{ marginTop: 6 }}>الخانة بتعرض الحجم الحالي، وبتتحدث لما تغيّر الرسمة أو التصميم. اكتب حجم جديد واضغط صمّم: الألواح والـ strings والانفيرتر والبطاريات والرسمة كلهم بيتبعوه.</div>
    <NameSize ctl={ctl} onKwp={k => after(ctl.designKWp(k))} />
    {msg && <div className={msg[0] === '✓' && !L ? 'info' : 'warn'}>{msg}</div>}
    {L && <div className="rf-row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
      <button className="b sm pri" onClick={() => after(ctl.kwpFitLand())}>✂ صمّم على أكبر حجم بتساعه {L.gnd ? 'الأرض' : 'الرسمة'}</button>
      {L.gnd && <button className="b sm" onClick={() => { if (ctl.plantLand()) { ctl.out.kwLand = null; setMsg('✓ الأرض اتكبّرت لتكفي التصميم كله (' + fmt(ctl.kwpNow(), 2) + ' kWp) على نفس المكان.'); ctl.emit(); } }}>📐 كبّر الأرض لتكفي {fmt(ctl.kwpNow(), 2)} kWp</button>}</div>}
    <EKLine ctl={ctl} /><BasisLine ctl={ctl} /></div>; }

/* grid / hybrid: how the system is connected to the distribution company (Regulation 58/2024), with its EMRC rules */
export const MECHS = [['netOn', 'صافي القيمة — نفس الموقع (صافي القياس)'], ['netOff', 'صافي القيمة — خارج الموقع (الوشاح، ≥30 ك.و)'], ['zero', 'التصدير الصفري'], ['sellAll', 'تصدير الكل واستجرار الكل']];
export function MechAuto({ ctl }) {
  return <>{ctl.mechMsg && <div className="info">{ctl.mechMsg}</div>}
    {ctl.f.mechMan === '1' && <button className="b sm" onClick={() => ctl.mechAuto()}>رجّعها على الأنسب للقطاع تلقائياً</button>}
    <div className="mute">العدادات: {J.meters(ctl.f.mech || 'netOn', ctl.subPh()).map(m => m.ar).join(' + ')} (بتطلع بالمخطط الكهربائي وبالرسم 3D).</div>
    <MechCheck ctl={ctl} /><MechApplies ctl={ctl} /></>;
}
export function MechApplies({ ctl }) {
  const A = J.mechApplies(ctl.f.mech || 'netOn', ctl.f.sector, ctl.subPh(), ctl.num('fee'), ctl.num('bb'));
  const on = A.filter(r => r.on).length;
  return <details className="mapp"><summary><b>شو بينطبق على هالتصميم وشو ما بينطبق</b> <span className="cnt" translate="no">{on} / {A.length}</span></summary><table><tbody>{A.map((r, i) => <tr key={i} className={r.on ? 'on' : 'offr'}><td>{r.on ? '✓' : '–'}</td><td><b>{r.k}</b></td><td>{r.v}<div className="mute">{r.src}</div></td></tr>)}</tbody></table></details>;
}
/* the scheme's conditions on this very design: ✓ met, ✗ broken, … waiting for the client's consumption */
export function MechCheck({ ctl }) {
  const A = ctl.mechCheck(); if (!A) return null; const bad = A.some(r => r.ok === false), wait = A.some(r => r.ok === null);
  return <div className={bad ? 'warn' : 'info'} translate="no"><b>{bad ? '⚠ التصميم مخالف لشروط آلية الربط' : wait ? 'شروط آلية الربط: ناقصها استهلاك العميل' : '✓ التصميم ضمن شروط آلية الربط'}</b>
    {A.map((r, i) => <div key={i}>{r.ok ? '✓' : r.ok === false ? '✗' : '…'} <b>{r.k}:</b> {r.v} <span className="mute">({r.src})</span></div>)}</div>;
}
export function MechRules({ mech, sector }) {
  return <details className="mrules"><summary><b>قواعد الهيئة لهالطريقة بالتفصيل</b></summary><table><tbody>{J.mechRules(mech || 'netOn', sector).map(([k, v, src], i) => <tr key={i}><td><b>{k}</b></td><td>{v}<div className="mute">{src}</div></td></tr>)}</tbody></table></details>;
}
/* 1 · project & site */
export function PSite({ ctl }) {
  return (
    <div className="cols">
      <div>
      <div className="card"><h2>نوع النظام <small>System type</small></h2>
        <Sel ctl={ctl} id="stype" bare options={[['grid', 'مربوط على الشبكة (On-grid)'], ['hybrid', 'هجين: شبكة + بطاريات (Hybrid)'], ['offgrid', 'منفصل عن الشبكة + بطاريات (Off-grid / Stand-alone)'], ['offgrid_nb', 'منفصل بدون بطاريات (Off-grid / PV direct)'], ['pump', '💧 ضخ مي من بير (Solar pumping)']]} />
        <div className="mute" style={{ marginTop: 6 }}>{STYPE_INFO[ctl.isPump() ? 'pump' : ctl.stype()]}</div>
        {!ctl.isOff() && <><label>طريقة الربط مع شركة الكهرباء</label><Sel ctl={ctl} id="mech" bare options={MECHS} /><MechAuto ctl={ctl} /><MechRules mech={ctl.f.mech} sector={ctl.f.sector} /></>}
        <div className="info">الخطوات: اختار نوع النظام والموقع هون، وبعدين الميل والاتجاه بتبويب 2، وبعدين الفواتير (kWh) أو الأحمال بتبويب 3، والبرنامج بيصمم لحاله. التعديل بتبويب 4، والمحاكاة بتبويب 6.</div>
      </div>
      <div className="card"><h2>بيانات الطقس <small>Meteo</small></h2>
        <div className="mute">PVGIS 5.3 TMY ساعي (SARAH3 + ERA5) لأي إحداثيات، بيوصل عن طريق سيرفر الموقع نفسه. النموذج معاير على تقرير PVsyst لمشروع مدامة يجوز 2 (VCZ)، والفرق +0.1٪ سنوياً.</div>
        <details className="more"><summary>شو بيصير إذا PVGIS ما رد؟</summary><div className="mute">إذا PVGIS ما رد: الأداة بتعيد المحاولة (3 مرات على السيرفر وبعدها عن طريق Supabase)، وبعدها بتجيب <b>NASA POWER</b> (سنة نموذجية من آخر 5 سنين ساعية، شبكة ~50 km، أقل دقة)، وإذا كمان ما رد بتستعمل بيانات مدمجة لأقرب مدينة أردنية (13 مدينة من PVGIS، معدل يوم لكل شهر، ±1–3٪). وبتكتب المصدر بالتقرير.</div></details>
        <Sel ctl={ctl} id="wxS" label="المصدر الأول (بدون ملف)" options={[['', 'PVGIS (الافتراضي) ← NASA POWER احتياط'], ['nasa', 'NASA POWER أولاً (للمقارنة)']]} />
        <label>ملف Meteonorm / PVsyst</label>
        <input type="file" accept=".json,.csv,.txt,.met,.MET,.tm2,.tm3,.epw,.dat,.prn" onChange={async e => { const f = e.target.files[0]; if (f) ctl.loadWeatherFile(f.name, await readFile(f)); e.target.value = ''; }} />
        <details className="more"><summary>كيف أجيب الملف؟</summary><div className="mute">عشان النتائج تطابق تقرير PVsyst: من PVsyst صدّر بيانات الطقس الساعية CSV (Meteo tables and graphs ← Export)، أو من Meteonorm بصيغة PVsyst / Standard / EPW / TMY3. كمان بيقبل PVGIS JSON/CSV وأي CSV ساعي فيه GHI + DHI — 8760 ساعة (سنة كبيسة بتنشال 29 شباط). الملف بينحفظ مع المشروع وبينستعمل بدل PVGIS.</div></details>
        <Html html={ctl.out.wInfo} className="mute" />
        {ctl.fileWeather && !ctl.viewOnly ? <button className="b" onClick={() => ctl.clearWeatherFile()}>شيل الملف وارجع لـ PVGIS</button> : null}
      </div>
      </div><div>
      <KwpCard ctl={ctl} />
      <div className="card"><h2>نوع المشروع <small>Building type</small></h2>
        <Sel ctl={ctl} id="btype" bare options={[['', '— اختار —']].concat(BTYPES.map(b => [b[0], b[1]]))} />
        <div className="mute" style={{ marginTop: 6 }}>بيحدد فئة التعرفة الافتراضية بتبويب 3 (بتقدر تغيّرها هناك).</div>
      </div>
      <div className="card"><h2>الموقع الجغرافي <small>Geographical site</small></h2>
        <Sel ctl={ctl} id="city" label="الموقع" options={CITIES.map((c, i) => [String(i), c[0]])} />
        <div className="r2"><Fd ctl={ctl} id="lat" label="خط العرض (°N)" step="0.0001" /><Fd ctl={ctl} id="lon" label="خط الطول (°E)" step="0.0001" /></div>
        <div className="r2"><Fd ctl={ctl} id="tz" label="المنطقة الزمنية" /><Fd ctl={ctl} id="alb" label="Albedo" step="0.05" /></div>
      </div>
      <div className="card"><h2>إعدادات المشروع <small>Project settings — design temperatures</small></h2>
        <div className="r2"><Fd ctl={ctl} id="tMin" label="أدنى حرارة لحد الجهد المطلق (Voc max) °C" /><Fd ctl={ctl} id="tWin" label="حرارة تشغيل الشتاء (Vmpp max) °C" /></div>
        <div className="r2"><Fd ctl={ctl} id="tSum" label="حرارة تشغيل الصيف (Vmpp min) °C" /><Fd ctl={ctl} id="vSys" label="أقصى جهد للنظام (V)" /></div>
        <div className="mute">{DESIGN_T_SRC}</div>
      </div>
      </div>
    </div>
  );
}

/* the tilt after a simulation or a weather calculation: said when it costs sun, with one click to the better one (never changed by itself once typed) */
function TiltNote({ ctl }) { const [A, setA] = useState(null), k = [ctl.f.tilt, ctl.f.az, ctl.f.stype, JSON.stringify(ctl.site())].join('|');
  useEffect(() => { let on = true; setA(null); if (ctl.num('tilt') == null || ctl.num('lat') == null) return; const h = setTimeout(() => { ctl.tiltNow().then(x => on && setA(x)).catch(() => {}); }, 600); return () => { on = false; clearTimeout(h); }; }, [k]); // eslint-disable-line
  if (!A || !A.warn) return null;
  return <><Html html={tiltHTML(A)} />{!ctl.viewOnly && <button className="b pri" style={{ marginTop: 8 }} onClick={() => ctl.input('tilt', String(A.rec.t))}>حط الميل {A.rec.t}°</button>}</>; }
/* the project's name says another size than the design */
function NameSize({ ctl, onKwp }) { const N = ctl.nameSize(); if (!N) return null;
  return <div className="warn" style={{ marginTop: 6 }}>اسم المشروع بيقول <b>{fmt(N.mw, 2)} ميجا</b> والتصميم الحالي <b>{fmt(N.now / 1000, 2)} ميجا</b> ألواح. {!ctl.viewOnly && <button className="b sm" onClick={() => onKwp(N.kWp)}>صمّم على {fmt(N.mw, 2)} ميجا</button>}</div>; }

/* 2 · orientation */
export function POrient({ ctl }) {
  return (<>
    <div className="grid">
      <div className="card"><h2>الاتجاه <small>Orientation — fixed tilted plane</small></h2>
        <div className="r2"><Fd ctl={ctl} id="tilt" label="ميل اللوح (Plane tilt) °" placeholder="مثلاً 20" /><Fd ctl={ctl} id="az" label="الاتجاه (Azimuth) ° — جنوب = 0، غرب +، شرق −" placeholder="جنوب = 0" /></div>
        <div className="mute" style={{ marginTop: 8 }}>نفس تعريف PVsyst. مشروع مدامة (VCZ): ميل 7.5° واتجاه −3.2°.</div>
        <button className="b" style={{ marginTop: 10 }} onClick={() => ctl.optTilt()}>احسب الميل الأمثل (يحتاج بيانات الطقس)</button>
        <Html html={ctl.out.optOut} className="mute" /><TiltNote ctl={ctl} />
      </div>
      <div className="card"><h2>Transposition</h2>
        <table><tbody><tr><td>نموذج النقل</td><td>Perez 1990 — circumsolar separate</td></tr><tr><td>Diffuse</td><td>من PVGIS (Gd(h))، Erbs لما ما يكون في DHI</td></tr><tr><td>Horizon (بعيد)</td><td>PVGIS DEM horizon مضمّن بالإشعاع</td></tr><tr><td>Near shadings</td><td>بتبويب الخسائر، بعد تصميم النظام</td></tr></tbody></table>
      </div>
    </div>
    <div className="card"><h2>رسم السطح لتحديد الاتجاه <small>Roof drawing — Azimuth</small></h2>
      <Roof ctl={ctl} part="az" />
      <BestCard ctl={ctl} />
    </div>
  </>);
}

/* 3 · consumption & tariff */
export function PLoads({ ctl }) {
  const [imp, setImp] = useState('');
  const off = ctl.isOff(), T = ctl.loadTotals(), jd = ctl.f.billU === 'jd';
  const onFile = async e => {
    const f = e.target.files[0]; if (!f) return; e.target.value = ''; setImp('<div class="mute">جاري قراءة ' + f.name + '…</div>');
    try {
      let rows;
      if (/\.(csv|txt)$/i.test(f.name)) rows = parseCSV(await readFile(f));
      else { await loadXLSX(); const wb = window.XLSX.read(new Uint8Array(await readFile(f, 'buffer')), { type: 'array' }); rows = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true }); }
      const r = importRows(rows); ctl.loads = r.loads; if (ctl.cmode !== 'loads') ctl.setCmode('loads'); ctl.loadsChanged();
      setImp('<div class="info">انقرأ ' + r.loads.length + ' حمل من الملف' + (r.bad ? ' (تجاهلنا ' + r.bad + ' سطر بدون قدرة)' : '') + '. راجع الجدول وعدّل إذا بدك.</div>' +
        (r.noH.length ? '<div class="warn">' + r.noH.length + ' حمل ما إلهم ساعات تشغيل بالملف (' + r.noH.join('، ') + ')، فحطيناهم شغالين 24 ساعة. عدّل "من" و"إلى" إلهم بالجدول.</div>' : ''));
      ctl.toast('انقرأ ' + r.loads.length + ' حمل ✓', 'ok');
    } catch (x) { setImp('<div class="warn">ما انقرأ الملف: ' + x.message + '</div>'); ctl.toast('ما انقرأ الملف', 'bad'); }
  };
  const tpl = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([TEMPLATE_CSV], { type: 'text/csv' })); a.download = 'sanam-loads-template.csv'; a.click(); ctl.toast('نزل النموذج — افتحه بالإكسل وعبّيه', 'ok'); };
  return (<>
    <div className="grid">
      {!off && <div className="card"><h2>آلية الربط والتعرفة</h2>
        <Sel ctl={ctl} id="mech" label="آلية الربط (طريقة الربط مع شركة الكهرباء)" options={MECHS} />
        <MechAuto ctl={ctl} />
        <MechRules mech={ctl.f.mech} sector={ctl.f.sector} />
        <Sel ctl={ctl} id="sector" label="فئة التعرفة" options={TARIFFS} />
        {!ctl.isOff() && ctl.f.sector && (ctl.f.sector.indexOf('dom_') === 0 || ctl.f.btype === 'farm') && <>
          <Sel ctl={ctl} id="sPh" label="اشتراك البيت (الطور)" options={[['auto', 'تلقائي حسب الحجم (سنغل لأقل من 4 kW، 3 فاز من 4 kW)'], ['3ph', 'العميل طالب 3 فاز'], ['1ph', 'العميل طالب سنغل فيز']]} />
          <div className={'phase-pill ' + (ctl.subPh() === '1ph' ? 'ph1' : 'ph3')}>{ctl.subPh() === '1ph' ? 'سنغل فيز · حد 3.68 kW · الألواح = الانفيرتر × 1.5' : '3 فاز · حد 10 kW · الألواح = الانفيرتر × 1.2'}</div>
          <div className="info" dangerouslySetInnerHTML={{ __html: ctl.phInfo() }} />
        </>}
        <Sel ctl={ctl} id="regime" label="القوانين المطبّقة بالحسابات" options={[['reg58', 'النافذة: نظام 58/2024 + تعرفة الهيئة الحالية'], ['draft26', 'سيناريو: مسودة أيلول 2026 (غير نافذة)']]} />
        {ctl.f.regime === 'draft26' && <div className="warn">مسودة النظام المعدّل (أيلول 2026) لسا مش نافذة لحد ما تنشر بالجريدة الرسمية. استعملها كسيناريو مقارنة بس: شراء الفائض المنزلي 70 فلس مع تخزين ≥ 50٪ من الإنتاج المتوقع (وبين 50 و70 إذا أقل)، وغير المنزلي 50 فلس مع تخزين أكثر من 50٪، وبدلات شبكة جديدة، وقدرة حتى 100٪ من الاستهلاك مع التخزين.</div>}
        <Fd ctl={ctl} id="bands" type="text" dir="ltr" label="شرائح التعرفة — حد:فلس، … (مثال 300:50, 600:100, inf:200)" />
        <div className="r2">{ctl.f.mech === 'zero' ? <div className="mute">سعر شراء الفائض: ما بينطبق بالتصدير الصفري، لأنه ما في ولا ك.و.س بيطلع عالشبكة.</div> : <Fd ctl={ctl} id="bb" label={ctl.f.mech === 'sellAll' ? 'سعر بيع الإنتاج (فلس/ك.و.س)' : 'سعر شراء الفائض (فلس/ك.و.س)'} />}
          {ctl.f.mech === 'sellAll' ? <div className="mute">بدل خدمات الشبكة: معفى بتصدير الكل (نظام 58/2024 م9/أ).</div> : <Fd ctl={ctl} id="fee" label="بدل خدمات الشبكة (دينار/ك.و AC/شهر)" step="0.5" />}</div>
        {ctl.f.mech !== 'sellAll' && <div className="mute">بدل الشبكة بالشهر = {fmt(ctl.num('fee'), 1)} دينار × قدرة الانفيرتر AC{ctl.lastC ? ' (' + fmt(ctl.lastC.kWac, 1) + ' kW) = ' + fmt(ctl.num('fee') * ctl.lastC.kWac, 1) + ' دينار' : ''}. المادة 9/أ بتطلبه من كل طرق الربط إلا تصدير الكل{ctl.f.mech === 'zero' ? '، فالتصدير الصفري بيدفعه لأنه النظام مربوط عالشبكة' : ''}.</div>}
        {(ctl.stype() === 'grid' || ctl.stype() === 'hybrid') && <div className="r2"><Fd ctl={ctl} id="bFix" label="رسوم ثابتة على فاتورة العميل (دينار/شهر)" step="0.5" placeholder="0" />
          <div className="mute">من فاتورة العميل نفسها: رسوم النفايات والعداد وأي مبلغ ثابت ما بيتغير مع الاستهلاك. بتنضاف على الفاتورة قبل وبعد النظام بكرت «فاتورتك الشهرية قبل وبعد».</div></div>}
        <div className="mute">{ctl.out.tarsrc}</div>
      </div>}
      {ctl.isPump() && <PumpCard ctl={ctl} />}
      <div className="card"><h2>الاستهلاك</h2>
        <div className="tabs"><button className={ctl.cmode === 'bills' ? 'on' : ''} onClick={() => ctl.setCmode('bills')}>12 فاتورة</button><button className={ctl.cmode === 'loads' ? 'on' : ''} onClick={() => ctl.setCmode('loads')}>جدول أحمال</button></div>
        <EKLine ctl={ctl} /><BasisLine ctl={ctl} />
        {ctl.cmode === 'bills' ? <div>
          {<div className="tabs" style={{ maxWidth: 320 }}><button className={jd ? '' : 'on'} onClick={() => ctl.input('billU', 'kwh')}>بالـ ك.و.س (kWh)</button><button className={jd ? 'on' : ''} onClick={() => ctl.input('billU', 'jd')}>بالدينار</button></div>}
          <div className="bills">{MON.map((m, i) => <div key={i}><label>{m}<Help text={HELP['b' + i]} /></label>
            <input type="number" placeholder=" " value={jd ? ctl.jdVal(i) : (ctl.f['b' + i] ?? '')} onChange={e => jd ? ctl.inputJD(i, e.target.value) : ctl.input('b' + i, e.target.value)}
              onPaste={i === 0 ? (e => { if (ctl.pasteBills((e.clipboardData || window.clipboardData).getData('text'), jd)) e.preventDefault(); }) : undefined} />
            {jd && ctl.f['b' + i] !== '' && <div className="mute" dir="ltr" style={{ textAlign: 'right' }}>≈ {fmt(+ctl.f['b' + i] || 0, 0)} kWh</div>}</div>)}</div>
          {jd ? <>
            <div className="r2" style={{ marginTop: 6 }}>{off && <Sel ctl={ctl} id="sector" label="فئة تعرفة الفاتورة" options={TARIFFS} />}<Fd ctl={ctl} id="jdFee" step="0.1" label="رسوم ثابتة بالفاتورة (دينار/شهر) — تلفزيون، نفايات… (اختياري)" /></div>
            <div className="mute" style={{ marginTop: 6 }}>أدخل قيمة الفاتورة بالدينار، والبرنامج بيقدّر الاستهلاك بالـ ك.و.س من شرائح التعرفة (<span dir="ltr">{ctl.f.bands}</span>) بعد ما يطرح الرسوم الثابتة. التقدير تقريبي: الفاتورة الفعلية فيها فروقات وضرائب. إذا معك الـ ك.و.س من الفاتورة، أدخله بالـ ك.و.س أدق.</div>
          </> : <div className="mute" style={{ marginTop: 6 }}>أدخل الاستهلاك بالـ <b>ك.و.س (kWh)</b> من الفاتورة، مش بالدينار. بتقدر تدخل فاتورة وحدة بس، أو أكثر، أو الـ 12. الأشهر الفاضية بتنحسب بمعدل الفواتير اللي دخلتها. ولصق 12 رقم من الإكسل بأول خانة بيعبّيهم كلهم.</div>}
          {ctl.out.billInfo && ctl.billsFilled() > 0 && <div className="info">{ctl.out.billInfo}</div>}
        </div> : <div>
          <table className="loadtbl"><thead><tr><th>الحمل</th><th>W</th><th>عدد</th><th title="نسبة وقت التشغيل الفعلي خلال الفترة (0–1): مكيف/ثلاجة ≈ 0.5–0.7، إنارة 1">معامل الحمل</th><th>من</th><th>إلى</th><th>حرج</th><th></th><th title="الطاقة اليومية لهذا الحمل">kWh/يوم</th></tr></thead>
            <tbody>{ctl.loads.map((l, i) => <tr key={i}>
              <td><input value={l.n} onChange={e => ctl.editLoad(i, 'n', e.target.value)} /></td>
              <td><input type="number" style={{ width: 70 }} value={l.W} onChange={e => ctl.editLoad(i, 'W', e.target.value)} /></td>
              <td><input type="number" style={{ width: 50 }} value={l.q} onChange={e => ctl.editLoad(i, 'q', e.target.value)} /></td>
              <td><input type="number" min="0" max="1" step="0.05" style={{ width: 55 }} value={l.f} onChange={e => ctl.editLoad(i, 'f', e.target.value)} /></td>
              <td><input type="number" min="0" max="24" style={{ width: 50 }} value={l.a} onChange={e => ctl.editLoad(i, 'a', e.target.value)} /></td>
              <td><input type="number" min="0" max="24" style={{ width: 50 }} value={l.b} onChange={e => ctl.editLoad(i, 'b', e.target.value)} /></td>
              <td><input type="checkbox" style={{ width: 'auto' }} checked={!!l.c} onChange={e => ctl.editLoad(i, 'c', e.target.checked)} /></td>
              <td><button className="sm" onClick={() => ctl.delLoad(i)}>×</button></td>
              <td className="n mute" style={{ whiteSpace: 'nowrap' }}>{fmt(T.rowKWh[i] || 0, 2)}</td></tr>)}</tbody>
            <tfoot><tr className="ltot"><th>المجموع</th><th className="n">{fmt(T.connW, 0)}</th><th className="n">{T.qty}</th><th colSpan="4"></th><th></th><th className="n">{fmt(T.d, 2)}</th></tr></tfoot></table>
          <button className="sm" onClick={() => ctl.addLoad()}>+ حمل</button>{' '}
          <label style={{ display: 'inline-flex', margin: 0 }}><span className="sm" style={{ padding: '3px 9px', border: '1px solid var(--line)', borderRadius: 7, cursor: 'pointer', background: '#fff', color: 'var(--ink)' }}>📥 استيراد ملف أحمال (Excel / CSV)</span>
            <input type="file" accept=".xlsx,.xls,.csv,.txt" className="hid" onChange={onFile} /></label>{' '}
          <button className="sm" onClick={tpl}>⬇ نموذج الملف</button>
          <div className="mute" style={{ marginTop: 4 }}>الملف لازم يكون فيه أعمدة: <b>الحمل، W، العدد، معامل الحمل، من، إلى، حرج</b> (بأي ترتيب، بالعربي أو الإنجليزي). لو بدل "من/إلى" في عمود <b>ساعات</b>، بنعتبر التشغيل من 5 المسا. نزّل النموذج وعبّيه.</div>
          <Html html={imp} />
          <div className="ltots">
            {[['القدرة الموصولة (مجموع W × العدد)', fmt(T.connW / 1000, 2) + ' kW', 'مجموع قدرات كل الأجهزة لو اشتغلت مع بعض. ما بنصمم عليه مباشرة لأنه نادراً ما بيصير، بس بيفيد بحجم القاطع الرئيسي والكوابل ومقارنته مع اشتراك العداد.'],
              ['أعلى حمل متزامن (الذروة)', [fmt(T.pk, 2) + ' kW', 'الساعة ' + T.pkH + ':00'], 'أعلى مجموع أحمال شغالة بنفس الساعة بعد معامل الحمل. هاد اللي بيحدد قدرة الانفيرتر (لازم يغطيه مع هامش 20–25٪ لتيار الإقلاع).'],
              ['الاستهلاك اليومي', fmt(T.d, 2) + ' kWh', 'مجموع W × العدد × الساعات × معامل الحمل. هاد اللي بيحدد عدد الألواح: kWp ≈ الاستهلاك اليومي ÷ (الإنتاج النوعي اليومي × كفاءة النظام).'],
              ['منها بالنهار (7–17)', fmt(T.day, 2) + ' kWh', 'بتنغطى مباشرة من الألواح بدون بطارية. كل ما زادت نسبتها، قلّت البطاريات اللازمة.'],
              ['منها بالليل (17–7)', fmt(T.night, 2) + ' kWh', 'هاي اللي لازم البطاريات تخزنها: السعة الصافية ≥ استهلاك الليل ÷ كفاءة التفريغ، والاسمية = الصافية ÷ (حد الشحن − أدنى SOC).'],
              ['الأحمال الحرجة', [fmt(T.dc, 2) + ' kWh/day', fmt(T.critW / 1000, 2) + ' kW موصول · ليل ' + fmt(T.nightC, 2) + ' kWh'], 'الأحمال اللي لازم تضل شغالة وقت انقطاع الكهرباء أو لما تنزل البطارية. بالهجين بتحدد سعة البطارية الاحتياطية، وبالمنفصل هي اللي بتضل لما تنفصل الأحمال غير الحرجة.'],
              ['شهري / سنوي', fmt(T.d * 30.4, 0) + ' / ' + fmt(T.d * 365, 0) + ' kWh', 'بنقارنه مع فواتير الكهرباء للتأكد إنه جدول الأحمال واقعي، ومنه بتنحسب حدود الهيئة (150 kWh/kW/شهر) والطور (552 kWh/شهر).']].map(([k, v, why]) =>
              <div key={k} className="lt"><div className="lt-k">{k}</div><div className="lt-v" dir="ltr">{Array.isArray(v) ? v[0] : v}</div>{Array.isArray(v) && <div className="lt-s">{v[1]}</div>}<div className="lt-w">{why}</div></div>)}
          </div>
        </div>}
        <Sel ctl={ctl} id="shape" label="شكل الحمل الساعي" options={[['auto', 'تلقائي حسب القطاع'], ['domestic', 'منزلي (ذروة مسائية)'], ['commercial', 'تجاري (نهاري)'], ['industrial', 'صناعي (ورديتين)'], ['flat', 'ثابت']]} />
        <button className="b" style={{ width: '100%', marginTop: 10 }} onClick={() => ctl.autoDesign()}>⚡ تصميم تلقائي: kWp + الانفيرتر + البطاريات</button>
        {ctl.stype() === 'offgrid' && ctl.optRes && ctl.optRes.list && ctl.optRes.list.length > 0 && ctl.optRes.applied == null && <div className="info">⚙ التحسين لقى تصميم أرخص بـ <b>{fmt(ctl.optRes.base.cost - ctl.optRes.list[0].cost, 0)} JD</b>: {ctl.optRes.list[0].nMods} لوح، {ctl.optRes.list[0].n} × {fmt(ctl.optRes.list[0].spec.Pac, 1)} kW، {ctl.optRes.list[0].nb} بطارية، بتغطية {fmt(ctl.optRes.list[0].Y.solFrac * 100, 1)}٪. <button className="sm" onClick={() => ctl.applyOpt(0)}>طبّقه</button> <button className="sm" onClick={() => ctl.go('3')}>شوف كل الخيارات</button></div>}
        <div key={ctl.autoFlash} className={ctl.out.autoRes && ctl.out.autoRes.indexOf('⚡') >= 0 ? 'flash' : ''}><Html html={ctl.out.autoRes} id="autoRes" /></div>
        {ctl.out.autoRes && ctl.out.autoRes.indexOf('⚡') >= 0 && <div style={{ marginTop: 8 }}>
          <button className="b" onClick={() => ctl.go('3')}>شوف/عدّل التصميم ←</button>{' '}
          <button className="b pri" onClick={() => { ctl.go('6'); ctl.run(); }}>شغّل المحاكاة ←</button></div>}
      </div>
    </div>
    <BestCard ctl={ctl} />
    {!off && <div className="card"><h2>التحجيم حسب أنظمة الهيئة <small>نظام 58/2024 — للمربوط والهجين المربوط فقط</small></h2><Html html={ctl.out.emrc} /></div>}
  </>);
}

/* 💧 the well in section, drawn from the numbers: static and pumping water levels, pump depth, the tank, and what adds up to the TDH */
export function PumpSketch({ r, well }) {
  const W = 640, H = 560, gy = 150, bot = 520, deep = Math.max(well || 0, r.depth + 8), k = (bot - gy) / deep, Y = m => gy + m * k, wx = 200, ww = 34;
  const tH = Math.max(28, Math.min(110, r.p.tank * 12)), tankY = gy - tH, ys = Y(r.p.swl), yd = Y(r.dyn), yp = Y(r.depth), f1 = x => fmt(x, 1);
  const l1 = (gy + ys) / 2, l2 = Math.max((ys + yd) / 2, l1 + 18), l3 = Math.max((yd + yp) / 2, l2 + 18);
  const dim = (x, y1, y2, t, c, side, ly) => <g stroke={c} fill={c}><line x1={x} y1={y1} x2={x} y2={y2} strokeWidth="1.6" markerStart="url(#pa)" markerEnd="url(#pa)" />
    <text x={x + (side < 0 ? -6 : 6)} y={(ly == null ? (y1 + y2) / 2 : ly) + 4} fontSize="12.5" stroke="none" direction="rtl" textAnchor={side < 0 ? 'start' : 'end'} fontWeight="700">{t}</text></g>;
  return <svg viewBox={'0 0 ' + W + ' ' + H} style={{ width: '100%', maxWidth: 640, display: 'block', margin: '10px auto', background: '#f8fafc', borderRadius: 10 }} direction="ltr" fontFamily="inherit" className="pump-sk">
    <defs><marker id="pa" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" /></marker>
      <pattern id="soil" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="#e7d9c3" /><circle cx="3" cy="3" r="1" fill="#cbb48f" /></pattern></defs>
    <rect x="0" y={gy} width={W} height={H - gy} fill="url(#soil)" />
    <path d={'M0 ' + ys + ' L' + (wx - 120) + ' ' + ys + ' Q' + (wx - 30) + ' ' + ys + ' ' + wx + ' ' + yd + ' L' + (wx + ww) + ' ' + yd + ' Q' + (wx + ww + 30) + ' ' + ys + ' ' + (wx + ww + 120) + ' ' + ys + ' L' + W + ' ' + ys + ' L' + W + ' ' + (H) + ' L0 ' + H + 'z'} fill="#93c5fd" opacity=".75" />
    <line x1="0" y1={ys} x2={W} y2={ys} stroke="#2563eb" strokeDasharray="6 4" />
    <rect x={wx} y={gy - 10} width={ww} height={bot - gy + 10} fill="#fff" stroke="#475569" strokeWidth="2" />
    <rect x={wx + 2} y={yd} width={ww - 4} height={bot - yd} fill="#60a5fa" />
    <line x1={wx - 20} y1={yd} x2={wx + ww + 20} y2={yd} stroke="#1d4ed8" strokeWidth="2" />
    <line x1={wx + ww / 2} y1={gy - 10} x2={wx + ww / 2} y2={yp} stroke="#334155" strokeWidth="3" />
    <rect x={wx + 7} y={yp} width={ww - 14} height="30" rx="4" fill="#f59e0b" stroke="#92400e" /><text x={wx + ww + 8} y={yp + 20} fontSize="12" direction="rtl" textAnchor="end" fontWeight="700">المضخة {r.motor} kW</text>
    {well > 0 && <><line x1={wx - 10} y1={bot} x2={wx + ww + 10} y2={bot} stroke="#475569" strokeWidth="3" /><text x={wx - 14} y={bot - 4} fontSize="11.5" direction="rtl" textAnchor="start">قاع البير ({f1(well)} m)</text></>}
    <line x1="0" y1={gy} x2={W} y2={gy} stroke="#78716c" strokeWidth="2" />
    <polyline points={(wx + ww / 2) + ',' + (gy - 10) + ' ' + (wx + ww / 2) + ',' + (gy - 22) + ' 420,' + (gy - 22) + ' 420,' + (tankY - 6) + ' 455,' + (tankY - 6)} fill="none" stroke="#334155" strokeWidth="3" />
    <rect x="440" y={tankY} width="90" height={40} rx="4" fill="#bfdbfe" stroke="#1e40af" strokeWidth="2" /><text x="485" y={tankY + 25} fontSize="12" direction="rtl" textAnchor="middle" fontWeight="700">الخزان</text>
    {tH > 0 && <><line x1="450" y1={tankY + 40} x2="450" y2={gy} stroke="#64748b" strokeWidth="3" /><line x1="520" y1={tankY + 40} x2="520" y2={gy} stroke="#64748b" strokeWidth="3" /></>}
    <text x="315" y={gy - 28} fontSize="11.5" textAnchor="middle">L = {f1(r.L)} m · ⌀ {fmt(r.p.d, 0)} mm · hf = {f1(r.hf)} m</text>
    <g transform="translate(40 20)"><polygon points="0,52 22,0 112,0 90,52" fill="#1e3a8a" stroke="#93c5fd" /><line x1="45" y1="0" x2="23" y2="52" stroke="#93c5fd" /><line x1="67" y1="0" x2="45" y2="52" stroke="#93c5fd" /><line x1="11" y1="26" x2="101" y2="26" stroke="#93c5fd" />
      <text x="56" y="70" fontSize="12" textAnchor="middle" fontWeight="700">{f1(r.kwpRule)} kWp</text></g>
    <rect x="215" y="40" width="70" height="40" rx="5" fill="#fff" stroke="#334155" /><text x="250" y="57" fontSize="11.5" direction="rtl" textAnchor="middle" fontWeight="700">VFD</text><text x="250" y="72" fontSize="11" textAnchor="middle">{r.vfd} kW</text>
    <polyline points="152,50 215,50" stroke="#dc2626" strokeWidth="2" fill="none" /><polyline points="250,80 250,110 217,110 217,140" stroke="#dc2626" strokeWidth="2" fill="none" />
    <text x={wx - 8} y={gy - 14} fontSize="11.5" direction="rtl" textAnchor="start">راس البير</text>
    {dim(wx - 40, gy, ys, 'المستوى الثابت ' + f1(r.p.swl) + ' m', '#2563eb', -1, l1)}
    {r.p.dd > 0 && dim(wx - 40, ys, yd, 'الهبوط ' + f1(r.p.dd) + ' m', '#1d4ed8', -1, l2)}
    {r.p.sub > 0 && dim(wx - 40, yd, yp, 'غمر المضخة ' + f1(r.p.sub) + ' m', '#92400e', -1, l3)}
    {dim(wx + ww + 40, gy, yd, 'من مستوى الضخ لراس البير ' + f1(r.dyn) + ' m', '#0f172a', 1)}
    {r.p.tank > 0 && dim(545, tankY, gy, 'الخزان ' + f1(r.p.tank) + ' m', '#1e40af', 1)}
    <g transform={'translate(300 ' + Math.min(H - 92, yd + 30) + ')'}><rect width="320" height="82" rx="8" fill="#fff" stroke="#16a34a" strokeWidth="2" />
      <text x="310" y="22" fontSize="13" direction="rtl" textAnchor="start" fontWeight="800" fill="#166534">الرفع الكلي (TDH)</text>
      <text x="160" y="46" fontSize="13.5" textAnchor="middle" fontWeight="800" fill="#166534">{f1(r.dyn)} + {f1(r.p.tank)} + {f1(r.hf)} = {f1(r.TDH)} m</text>
      <text x="160" y="69" fontSize="12" textAnchor="middle">{fmt(r.qh, 2)} m³/h  →  {r.motor} kW  →  {f1(r.Eday + r.Enight)} kWh/day</text></g>
  </svg>;
}

/* 💧 well pump: the hydraulics (TDH) → the pump → the load table, and the drive (VFD) and its string from the chosen module */
function PumpCard({ ctl }) {
  const r = ctl.pump(), f2 = (x, d) => fmt(x, d == null ? 2 : d), row = (k, v, why) => <tr key={k}><td>{k}</td><td className="n" dir="ltr" style={{ whiteSpace: 'nowrap' }}>{v}</td><td className="mute">{why}</td></tr>;
  const kw = ctl.f.pMode === 'kw', well = +ctl.f.pWell || 0, S2 = r.str, applied = ctl.loads.some(l => /^مضخة غاطسة/.test(l.n || ''));
  return <div className="card"><h2>حساب مضخة البير <small>Solar water pumping</small></h2>
    <div className="tabs"><button className={kw ? '' : 'on'} onClick={() => ctl.input('pMode', 'well')}>أحسبها من أرقام البير</button><button className={kw ? 'on' : ''} onClick={() => ctl.input('pMode', 'kw')}>عندي قدرة المضخة</button></div>
    {kw ? <>
      <div className="mute">المضخة موجودة أو مختارة: قدرتها من لوحة الموتور بتكفي لتصميم الألواح والـ VFD. (لو بدك تتأكد إنها بتعطي كمية المي، احسبها من أرقام البير.)</div>
      <div className="r2"><Fd ctl={ctl} id="pKW" step="0.1" label={'قدرة الموتور kW (من لوحة المضخة)' + (+ctl.f.pKW > 0 ? ' = ' + fmt(+ctl.f.pKW / 0.746, 1) + ' HP' : '')} /><Fd ctl={ctl} id="pEtaM" step="1" label="كفاءة الموتور % (75–85)" /></div>
    </> : <>
    <div className="mute">عمق البير لحاله نص القصة: المضخة بترفع المي من <b>مستوى المي وقت الضخ</b>، مش من قاع البير. عبّي أرقام الموقع، والبرنامج بيحسب الرفع الكلي وقدرة المضخة، وبعدها بيصمم الألواح عليها.</div>
    <div className="r2"><Fd ctl={ctl} id="pQ" step="1" label="كمية المي المطلوبة باليوم (m³/يوم)" /><Fd ctl={ctl} id="pWell" step="1" label="عمق البير الكلي m (للتأكد بس)" /></div>
    <div className="r2"><Fd ctl={ctl} id="pSWL" step="1" label="مستوى المي الثابت: من راس البير لسطح المي m" /><Fd ctl={ctl} id="pDD" step="1" label="الهبوط وقت الضخ (Drawdown) m" /></div>
    <div className="r2"><Fd ctl={ctl} id="pSub" step="1" label="المضخة تحت مستوى المي وقت الضخ m" /><Fd ctl={ctl} id="pTank" step="0.5" label="ارتفاع الخزان/البركة فوق راس البير m" /></div>
    <div className="r2"><Fd ctl={ctl} id="pLh" step="1" label="طول الماسورة من راس البير للخزان m" /><Fd ctl={ctl} id="pD" step="1" label="القطر الداخلي للماسورة mm (2 إنش ≈ 52)" /></div>
    <div className="r2"><Sel ctl={ctl} id="pC" label="مادة الماسورة" options={PIPE_C} /><Fd ctl={ctl} id="pFit" step="1" label="فقد الأكواع والمحابس والفلتر % (من فقد الماسورة)" /></div>
    <div className="r2"><Fd ctl={ctl} id="pEtaP" step="1" label="كفاءة المضخة % (الغاطسة 55–70)" /><Fd ctl={ctl} id="pEtaM" step="1" label="كفاءة الموتور % (75–85)" /></div></>}
    <Fd ctl={ctl} id="pNightH" step="1" label="ساعات ضخ بالليل (0 = بالنهار بس، بدون بطاريات)" />
    {r.miss.length ? <div className="warn">عبّي: {r.miss.join('، ')}.</div> : <>
      {!kw && <PumpSketch r={r} well={well} />}
      <table className="loadtbl" style={{ marginTop: 10 }}><thead><tr><th>البند</th><th>القيمة</th><th>من وين إجا</th></tr></thead><tbody>{!kw && <>
        {row('مستوى المي وقت الضخ', f2(r.dyn, 1) + ' m', 'المستوى الثابت ' + f2(r.p.swl, 1) + ' + الهبوط ' + f2(r.p.dd, 1) + '. هاد اللي فعلياً بترفع منه المضخة.')}
        {row('عمق تركيب المضخة', f2(r.depth, 1) + ' m', 'مستوى المي وقت الضخ + ' + f2(r.p.sub, 1) + ' m عشان المضخة تضل مغمورة وما تسحب هوا.')}
        {row('ساعات الضخ المكافئة', r.hrs + ' ساعة', SUN_EQ_H + ' ساعات شمس مكافئة (الانفيرتر بيبطّئ المضخة الصبح والعصر)' + (r.p.nightH ? ' + ' + r.p.nightH + ' ساعات بالليل من البطاريات' : '') + '.')}
        {row('التدفق', f2(r.qh, 2) + ' m³/h', f2(r.p.Q, 1) + ' m³ ÷ ' + r.hrs + ' ساعة.')}
        {row('سرعة المي بالماسورة', f2(r.v, 2) + ' m/s', 'التدفق ÷ مساحة مقطع الماسورة. المناسب 0.6–1.5 m/s.')}
        {row('طول الماسورة الكلي', f2(r.L, 0) + ' m', 'عمق المضخة ' + f2(r.depth, 0) + ' + الخزان ' + f2(r.p.tank, 1) + ' + الأفقي ' + f2(r.p.lh, 0) + '.')}
        {row('فقد الاحتكاك', f2(r.hf, 2) + ' m', 'هيزن-وليامز للماسورة ' + f2(r.hfP, 2) + ' m + ' + r.p.fit + '٪ للأكواع والمحابس. بيزيد كل ما طالت الماسورة أو ضاقت.')}
        {row('الرفع الكلي (TDH)', f2(r.TDH, 1) + ' m', 'مستوى المي وقت الضخ ' + f2(r.dyn, 1) + ' + الخزان ' + f2(r.p.tank, 1) + ' + الفقد ' + f2(r.hf, 1) + '. هاد الرقم اللي بتختار عليه المضخة من منحنى الشركة.')}
        {row('القدرة الهيدروليكية', f2(r.Ph, 2) + ' kW', 'ρ × g × Q × H = 1000 × 9.81 × ' + f2(r.Qs * 1000, 2) + ' L/s × ' + f2(r.TDH, 1) + ' m.')}
        {row('قدرة عمود المضخة', f2(r.P2, 2) + ' kW', 'الهيدروليكية ÷ كفاءة المضخة ' + r.p.etaP + '٪.')}</>}
        {row(kw ? 'الموتور' : 'الموتور القياسي', r.motor + ' kW (' + f2(r.motor / 0.746, 1) + ' HP)', (kw ? 'من لوحة المضخة. ' : 'أول مقاس قياسي أكبر من قدرة العمود. ') + (r.ph === '3ph' ? '3 فاز 380 V' : 'سنغل فيز 220 V') + '.')}
        {row('الكهربا اللي بتسحبها', f2(r.P1, 2) + ' kW', 'قدرة العمود ÷ كفاءة الموتور ' + r.p.etaM + '٪. هاي اللي بتنحط بجدول الأحمال.')}
        {row('الطاقة باليوم', f2(r.Eday + r.Enight, 1) + ' kWh', 'بالنهار ' + f2(r.Eday, 1) + (r.p.nightH ? ' + بالليل ' + f2(r.Enight, 1) : '') + (kw ? ' = القدرة × ' + SUN_EQ_H + ' ساعات شمس مكافئة' + (r.p.nightH ? ' + ' + r.p.nightH + ' ساعات ليل' : '') + '.' : '. (الطاقة اللي بتوصل للمي ' + f2(r.Ehyd, 1) + ' kWh، والباقي فواقد المضخة والموتور.)'))}
        {row('الألواح (تقدير أولي)', f2(r.kwpRule, 1) + ' kWp', '1.4 × قدرة الموتور، القاعدة المعتمدة للمضخات' + (r.p.nightH ? '، وزدناها لشحن بطاريات الليل' : '') + '. التصميم بتبويب 4 بيحسبها ساعة بساعة على أسوأ شهر.')}
        {row('انفيرتر المضخة (VFD)', r.vfd + ' kW ' + (r.ph === '3ph' ? '3ph 380 V' : '1ph 220 V'), 'انفيرتر مضخات شمسي فيه MPPT، بنفس قدرة الموتور أو مقاس أكبر. بيشغّل المضخة بسرعة متغيرة حسب الشمس.')}
      </tbody></table>
      {r.v > 1.5 && <div className="warn">سرعة المي عالية ({f2(r.v, 2)} m/s): الفقد بيكبر. الأنسب قطر داخلي ≈ {f2(r.dGood, 0)} mm.</div>}
      {r.v < 0.3 && <div className="info">الماسورة أكبر من اللازم (سرعة {f2(r.v, 2)} m/s): بتشتغل، بس قطر ≈ {f2(r.dGood, 0)} mm بيكفي وأرخص.</div>}
      {well > 0 && r.depth > well - 3 && <div className="warn">عمق تركيب المضخة ({f2(r.depth, 0)} m) قريب من قاع البير ({f2(well, 0)} m) أو أعمق منه. المضخة لازم تضل 3 m على الأقل فوق القاع عشان الرمل.</div>}
      {S2 && <div className={S2.ok ? 'info' : 'warn'}>🔌 السترنغ على انفيرتر المضخة (MPPT {S2.win.lo}–{S2.win.hi} V، أقصى Voc {S2.win.voc} V) باللوح المختار: <b>{S2.ns} لوح × {S2.np} سترنغ = {S2.n} لوح ({f2(S2.kwp, 2)} kWp)</b>، Vmp ≈ {f2(S2.vmp, 0)} V وVoc بالبرد ≈ {f2(S2.vocC, 0)} V.{!S2.ok && ' اللوح المختار ما بيركب على هالانفيرتر (المدى ' + S2.nMin + '–' + S2.nMax + ' لوح).'} الأرقام النهائية من تراجع لداتا شيت الانفيرتر.{S2.ok && S2.kwp > 2 * r.kwpRule && <b className="bad"> المضخة صغيرة على أقل سترنغ ({f2(S2.kwp, 1)} kWp مقابل {f2(r.kwpRule, 1)} المطلوبة): الأنسب مضخة DC أو انفيرتر مضخات بجهد DC أقل.</b>}</div>}
      <button className="b pri" style={{ width: '100%', marginTop: 10 }} onClick={() => ctl.pumpApply()}>💧 حط المضخة بجدول الأحمال وصمّم الألواح{r.p.nightH ? ' والبطاريات' : ''}</button>
      {applied && <div className="mute" style={{ marginTop: 6 }}>المضخة موجودة بجدول الأحمال تحت. إذا غيّرت أي رقم فوق، اضغط الزر مرة ثانية.</div>}
    </>}
  </div>;
}

/* 4 · system & strings */
export function PSystem({ ctl }) {
  const off = ctl.isOff();
  const OR = ctl.orRes, ob = OR && OR.top && OR.top[0];
  return (<>
    <BestCard ctl={ctl} />
    <div className="info" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}><span><b>مُحسِّن التصميم (بحوث العمليات)</b>: بيجرب كل لوح وانفيرتر بالقاعدة مع طول السلسلة والميل والمسافة بين الصفوف، وبيطلعلك أرخص 3 تصاميم للكيلوواط ساعة مع المعادلات.{ob && OR.base ? ' آخر نتيجة: الأفضل ' + fmt(ob.lcoe, 2) + ' فلس/kWh بدل ' + fmt(OR.base.lcoe, 2) + ' لتصميمك.' : ''}</span>
      <button className="b pri" onClick={() => ctl.orOpen(!ob)}>{OR && OR.busy ? 'جاري التجريب…' : ob ? 'شوف النتيجة ↓' : 'احسب أفضل تصميم'}</button></div>
    <div className="cols">
      <div>
      <div className="card"><h2>اللوح الشمسي <small>PV module — datasheet</small></h2>
        <Picker ctl={ctl} id="modP" />
        <LibraryPick ctl={ctl} id="modP" />
        <div className="r4"><Fd ctl={ctl} id="mP" label="Pmax W" /><Fd ctl={ctl} id="mVmp" label="Vmp V" step="0.01" /><Fd ctl={ctl} id="mImp" label="Imp A" step="0.01" /><Fd ctl={ctl} id="mVoc" label="Voc V" step="0.01" /></div>
        <div className="r4"><Fd ctl={ctl} id="mIsc" label="Isc A" step="0.01" /><Fd ctl={ctl} id="mB" label="βVoc %/°C" step="0.01" /><Fd ctl={ctl} id="mA" label="αIsc %/°C" step="0.001" /><Fd ctl={ctl} id="mG" label="γPmax %/°C" step="0.01" /></div>
        <div className="r3"><Fd ctl={ctl} id="mL" label="الطول m" step="0.001" /><Fd ctl={ctl} id="mW" label="العرض m" step="0.001" /><Fd ctl={ctl} id="mEff" label="الكفاءة" type="text" disabled value={ctl.modEff()} /></div>
        <div className="mute">القيم الجاهزة نموذجية. عدّلها من الداتا شيت قبل أي تصميم حقيقي.</div>
      </div>
      <div className="card"><h2>الانفيرتر <small>Inverter — datasheet</small></h2>
        <Picker ctl={ctl} id="invP" />
        <LibraryPick ctl={ctl} id="invP" />
        <div className="r4"><Fd ctl={ctl} id="iP" label="Pnom AC kW" step="0.01" /><Sel ctl={ctl} id="iPh" label="الطور" options={[['3ph', '3 فاز'], ['1ph', '1 فاز']]} /><Fd ctl={ctl} id="iVmax" label="Vmax DC V" /><Fd ctl={ctl} id="iN" label="عدد MPPT" /></div>
        <div className="r4"><Fd ctl={ctl} id="iVmin" label="Vmpp min V" /><Fd ctl={ctl} id="iVmpp" label="Vmpp max V" /><Fd ctl={ctl} id="iI" label="Imax/MPPT A" step="0.1" /><Fd ctl={ctl} id="iIsc" label="Isc max/MPPT A" step="0.1" /></div>
        <div className="r3"><Fd ctl={ctl} id="iMx" label="Max eff %" step="0.1" /><Fd ctl={ctl} id="iEu" label="EURO eff %" step="0.1" /><Fd ctl={ctl} id="iVac" label="جهد AC V" /></div>
      </div>
      {ctl.stype() === 'offgrid_nb' && !ctl.isPump() && <div className="card nobat-card"><h2>البطاريات <small>غير مستخدمة بهذا النوع</small></h2>
        <div className="nobat">🔋 النوع المختار <b>منفصل بدون بطاريات</b>، فحساب البطاريات (العدد، السعة، SOC، أيام الاستقلالية) متوقف ومش داخل بالمحاكاة ولا بالتكلفة. الأحمال بتشتغل من الألواح وقت الشمس بس.</div>
        <button className="b" style={{ marginTop: 8 }} onClick={() => ctl.input('stype', 'offgrid')}>حوّل لـ "منفصل + بطاريات"</button>
      </div>}
      {ctl.hasBat() && <div className="card"><h2>البطاريات <small>Storage — battery bank</small></h2>
        <Picker ctl={ctl} id="batP" />
        <LibraryPick ctl={ctl} id="batP" />
        <div className="r4"><Fd ctl={ctl} id="bV" label="جهد الوحدة V" step="0.1" /><Fd ctl={ctl} id="bK" label="سعة الوحدة kWh" step="0.01" /><Fd ctl={ctl} id="bD" label="DoD %" /><Fd ctl={ctl} id="bR" label="RTE %" /></div>
        <div className="r4"><Fd ctl={ctl} id="bI" label="Imax شحن/تفريغ A" /><Fd ctl={ctl} id="bN" label="عدد الوحدات" /><Fd ctl={ctl} id="bSmin" label="SOC أدنى %" /><Fd ctl={ctl} id="bSmax" label="إيقاف الشحن SOC %" /></div>
        <div className="r3"><Fd ctl={ctl} id="bShed" label="فصل غير الحرج تحت SOC %" placeholder="فاضي = بدون فصل" /><Fd ctl={ctl} id="bDays" label="أيام الاستقلالية" step="0.5" placeholder="1" />
          <div><label>&nbsp;</label><button className="b" style={{ width: '100%' }} onClick={() => ctl.batSug()}>اقترح عدد البطاريات</button></div></div>
        <div className="mute">SOC أدنى 10٪ وإيقاف الشحن 96٪ من تقرير PVsyst تبع مدامة. فصل الأحمال غير الحرجة وأيام الاستقلالية إنت بتحددهم (أيام الاستقلالية الفاضية = 1).</div>
        <Html html={ctl.out.batInfo} />
      </div>}
      </div><div>
      <KwpCard ctl={ctl} />
      <div className="card"><h2>المصفوفة <small>Array design</small></h2>
        <div className="r3"><Fd ctl={ctl} id="nInv" label="عدد الانفيرترات" /><Fd ctl={ctl} id="ns" label="ألواح بالـ string (Ns)" /><Fd ctl={ctl} id="nstr" label="strings لكل انفيرتر" /></div>
        <div className="r2"><Fd ctl={ctl} id="dcacT" label={off ? 'DC/AC المستهدف (بدون حد قانوني للمنفصل)' : 'DC/AC المستهدف'} step="0.05" />
          <div><label>&nbsp;</label><button className="b" style={{ width: '100%' }} onClick={() => { ctl.roofFollow(); ctl.autoS(); ctl.syncLater(); }}>توزيع تلقائي للـ strings</button></div></div>
        <button className="b" style={{ width: '100%', marginTop: 8 }} onClick={() => { ctl.roofFollow(); ctl.fromBills(); ctl.syncLater(); }}>{off ? 'حجّم من الأحمال (نظام منفصل — بدون قيود الهيئة)' : 'حجّم من الفواتير حسب أنظمة الهيئة (تبويب 3)'}</button>
        <Html html={ctl.out.sizeMsg} />
      </div>
      </div>
    </div>
    <div className="card"><h2>فحص الـ Strings <small>PVsyst sizing conditions</small></h2><Html html={ctl.out.sysChk} /></div>
    <div className="card diag-card"><h2>شكل النظام <small>Single-line diagram</small></h2><Html html={ctl.out.diagram || ''} /></div>
    <div className="card"><h2>إعدادات السعر التقديري</h2>
      <div className="r2"><Sel ctl={ctl} id="mount" label="نوع التركيب" options={[['roof', 'على السطح (هيكل عادي)'], ['elevated', 'على السطح — هيكل مرتفع'], ['ground', 'أرضي / مزرعة']]} />
        <Fd ctl={ctl} id="pk" label="معامل السوق (1 = نموذجي، 0.9 = أرخص 10٪)" step="0.05" /></div></div>
    <Html html={ctl.out.price || ''} />
    {(ctl.stype() === 'offgrid' || ctl.stype() === 'hybrid') && <BatCard ctl={ctl} />}
    {ctl.stype() === 'offgrid' && <OptCard ctl={ctl} />}
    <ORCard ctl={ctl} />
    <ORPlus ctl={ctl} />
  </>);
}


function BatCard({ ctl }) {
  const R = ctl.batRes, [busy, setBusy] = useState(false), go = async ap => { setBusy(true); await ctl.batBalance(ap); setBusy(false); if (ap && ctl.repData) ctl.run(); };
  const pct = x => fmt(x * 100, 1) + '%', cur = ctl.num('bN') || 1;
  return <div className="card"><h2>موازنة البطاريات <small>Battery balance — للألواح والانفيرتر الحاليين</small></h2>
    {R && R.hyb && <div className="info">نظام هجين: كل kWh بيطلع من البطارية بيوفّر سعر الكهرباء من الشبكة ({fmt(R.tariff * 1000, 0)} فلس) ناقص اللي كان رح ينحسبلك لو انصدّر. {R.mech === 'netOn' ? 'بصافي القياس الفائض المصدّر بينحسب بنفس السعر، فالبطارية تقريباً ما بتوفر فلوس: قيمتها احتياط وقت انقطاع الكهرباء. احسب حجمها على الأحمال الحرجة وساعات الانقطاع، مش على التوفير.' : 'قيمة الكيلوواط المخزّن هون = ' + fmt(R.V * 1000, 0) + ' فلس.'} هون الأداة بتنصح بس وما بتغيّر عدد البطاريات لحالها.</div>}
    <div className="mute">بتجرب كل أحجام البنك على نفس الألواح والانفيرتر سنة كاملة، وبتختار اللي بيعطي أعلى صافي: (الطاقة المفيدة بالسنة × عمر البطارية × قيمة الكيلوواط من البديل، متل المولد) ناقص سعر البطاريات، بشرط ما تنزل التغطية الشمسية عن الحد اللي بتحطه. يعني بتزيد بطارية بس إذا بتخزّن فائض بينصرف فعلاً وبتسدّ تمنها، وما بتزيد بطاريات بتخزّن فائض بيضيع.</div>
    <div className="rf-row" style={{ marginTop: 8 }}><label className="rf-f" style={{ maxWidth: 260 }} hidden={ctl.stype() === 'hybrid'}><span>قيمة الكيلوواط من البديل (مولد) JD</span><input type="number" step="0.01" min="0" value={ctl.f.vAlt || 0.3} onChange={e => ctl.input('vAlt', e.target.value)} /></label>
      <label className="rf-f" style={{ maxWidth: 200 }} hidden={ctl.stype() === 'hybrid'}><span>أقل تغطية مقبولة %</span><input type="number" step="0.5" min="50" max="100" value={ctl.f.solMin || 95} onChange={e => ctl.input('solMin', e.target.value)} /></label>
      <label className="rf-f" style={{ maxWidth: 200 }}><span>عمر البطارية (سنة)</span><input type="number" step="1" min="1" value={ctl.f.batLife || 10} onChange={e => ctl.input('batLife', e.target.value)} /></label>
      <button className="b" disabled={busy} onClick={() => go(false)}>{busy ? 'جاري الحساب…' : '⚖ احسب'}</button>
      {R && R.best && R.best.nb !== cur && <button className="b pri" disabled={busy} onClick={() => go(true)}>طبّق {R.best.nb} وحدة</button>}</div>
    {R && R.err && <div className="warn">{R.err}</div>}
    {R && R.best && <>
      <div className={R.best.nb === cur ? 'info' : 'warn'}>{R.best.nb === cur ? '✓ البطاريات الحالية (' + cur + ' وحدة) موزونة مع الألواح.' : 'الأوزن ' + R.best.nb + ' وحدة بدل ' + cur + '.'} بهالبنك: تغطية {pct(R.best.Y.solFrac)}، نقص {fmt(R.best.Y.eMiss, 0)} kWh، فائض ضايع {fmt(R.best.Y.eUnused, 0)} kWh بالسنة.
        {R.pvNeed && R.pvNeed < R.nMods * 0.9 ? <> <b>الألواح:</b> نفس التغطية بتطلع من حوالي {R.pvNeed} لوح بدل {R.nMods}؛ الزيادة بتضيع إلا إذا زدت أحمال نهارية.</> : null}</div>
      <div style={{ overflowX: 'auto' }}><table className="fn-table"><thead><tr><th className="n">البطاريات</th><th className="n">kWh</th><th className="n">التغطية</th><th className="n">E_Miss kWh</th><th className="n">E_Unused kWh</th><th className="n">{R.hyb ? 'توفير من الشبكة kWh' : 'E_User kWh'}</th><th className="n">السعر JD</th><th className="n">الصافي JD</th></tr></thead>
        <tbody>{R.rows.filter(r => r.nb <= Math.max(R.best.nb, cur) + 3).map(r => <tr key={r.nb} className={r === R.best ? 'opt-best' : r.nb === cur ? 'opt-base' : ''}><td className="n">{r.nb}{r === R.best ? ' ⭐' : ''}{r.nb === cur ? ' (الحالي)' : ''}</td><td className="n">{fmt(r.kWh, 1)}</td><td className="n">{pct(r.Y.solFrac)}</td>
          <td className="n">{fmt(r.Y.eMiss, 0)}</td><td className="n">{fmt(r.Y.eUnused, 0)}</td><td className="n">{fmt(R.hyb ? r.gain : r.Y.eUser, 0)}</td><td className="n">{fmt(r.cost, 0)}</td><td className="n">{fmt(r.net, 0)}</td></tr>)}</tbody></table></div></>}
  </div>;
}

function OptCard({ ctl }) {
  const tol = ctl.f.optTol || 1, setTol = x => ctl.input('optTol', x), R = ctl.optRes, win = ctl.num('bSmax') / 100 - ctl.num('bSmin') / 100;
  const pct = x => fmt(x * 100, 1) + '%', Yf = (Y, k) => fmt(Y[k], 0);
  const line = (r, i, isBase) => <tr key={isBase ? 'b' : i} className={isBase ? 'opt-base' : i === 0 ? 'opt-best' : ''}>
    <td>{isBase ? 'التصميم الحالي' : i === 0 ? '⭐ الأوفر' : 'خيار ' + (i + 1)}</td><td className="n">{r.nMods} لوح<div className="mute">{fmt(r.kWp, 2)} kWp</div></td><td>{r.n} × {r.name || '—'}<div className="mute">{fmt(r.kWac, 2)} kWac</div></td>
    <td className="n">{r.nb} × {fmt(r.kWh / r.nb, 2)}<div className="mute">{fmt(r.kWh, 1)} / صافي {fmt(r.kWh * win, 1)} kWh</div></td>
    <td className="n"><b>{fmt(r.cost, 0)}</b>{!isBase && <div className="okc">وفّر {fmt(R.base.cost - r.cost, 0)}</div>}</td>
    <td className="n">{pct(r.Y.solFrac)}</td><td className="n">{Yf(r.Y, 'eMiss')}</td><td className="n">{Yf(r.Y, 'eUnused')}</td><td className="n">{Yf(r.Y, 'eClip')}</td><td className="n">{r.w != null ? fmt(r.w * 100, 1) + '%' : '—'}{!isBase && r.w != null && R.base.w != null ? <div className="mute">{r.w >= R.base.w ? '+' : ''}{fmt((r.w - R.base.w) * 100, 1)}</div> : null}</td>
    <td className="n">{pct(r.Y.eDirect / Math.max(1, r.Y.eLoad))}</td><td className="n">{fmt(r.Y.cycles, 0)}</td>
    <td>{isBase ? '' : <button className="sm" onClick={() => ctl.applyOpt(i)}>{R.applied === i ? '✓ مطبّق' : 'طبّق'}</button>}</td></tr>;
  return <div className="card"><h2>تحسين التكلفة <small>Optimization — منفصل مع بطاريات</small></h2>
    <div className="mute">الأداة بتجرب انفيرترات أصغر، وعدد ألواح أقل (لحد 45٪)، وأصغر بنك بطاريات بيحافظ على التغطية لكل تركيبة، وبتقبل الـ Clipping (قص إنتاج الظهر) لأنه هالفائض أصلاً كان رايح هدر لما البطارية بتتعبّى. الشرط: نسبة التغطية الشمسية ما تنزل أكثر من الحد اللي بتحدده، والانفيرتر ما يقل عن أعلى حمل ساعي × 1.05. الأحمال النهارية بتنغذى من الألواح مباشرة قبل البطارية، فكل ما زادت الأحمال النهارية قلت البطاريات اللازمة.</div>
    <div className="rf-row" style={{ marginTop: 8 }}><label className="rf-f" style={{ maxWidth: 260 }}><span>أقصى نزول بالتغطية الشمسية (نقاط %)</span><input type="number" step="0.5" min="0" value={tol} onChange={e => setTol(e.target.value)} /></label>
      <label className="rf-f" style={{ maxWidth: 250 }}><span>أقصى زيادة بالطاقة الضايعة (نقاط %)</span><input type="number" step="1" min="0" value={ctl.f.wasteTol ?? 5} onChange={e => ctl.input('wasteTol', e.target.value)} /></label>
      <label className="rf-f" style={{ maxWidth: 220 }}><span>أقصى DC/AC مسموح (Clipping)</span><input type="number" step="0.1" min="1" value={ctl.f.dcMaxOG || 2} onChange={e => ctl.input('dcMaxOG', e.target.value)} /></label>
      <button className="b pri" disabled={R && R.busy} onClick={() => ctl.optimize(tol)}>{R && R.busy ? 'جاري التجريب…' : '⚙ احسب أرخص تصميم'}</button></div>
    {R && R.err && <div className="warn">{R.err}</div>}
    {R && R.base && <>
      {R.dropped > 0 && <div className="mute">⚖ استبعدنا {R.dropped} تركيبة أرخص لأنها بتزيد الطاقة الضايعة (الفائض اللي ما بينصرف + القص) أكثر من {fmt(R.wTol * 100, 0)} نقاط عن التصميم الحالي ({fmt(R.base.w * 100, 1)}%).</div>}
      <div className="info">جرّبنا {R.tried} تركيبة (انفيرتر × عدد × بطاريات). أعلى حمل ساعي {fmt(R.peak, 2)} kW، فأصغر انفيرتر مسموح {fmt(R.minAC, 2)} kW.
        {R.list.length ? ' أوفر خيار بيوفّر ' + fmt(R.base.cost - R.list[0].cost, 0) + ' JD (' + fmt((1 - R.list[0].cost / R.base.cost) * 100, 0) + '٪ من تكلفة الألواح والانفيرتر والبطاريات) بتغطية ' + pct(R.list[0].Y.solFrac) + ' بدل ' + pct(R.base.Y.solFrac) + '.' : ' ما في خيار أرخص بنفس التغطية، التصميم الحالي هو الأمثل ضمن الحد.'}</div>
      <div style={{ overflowX: 'auto' }}><table className="opt-t"><thead><tr><th></th><th className="n">الألواح</th><th>الانفيرتر</th><th className="n">البطاريات</th><th className="n">التكلفة JD</th><th className="n">التغطية SolFrac</th><th className="n">نقص E_Miss kWh</th><th className="n">فائض ضايع kWh</th><th className="n">قص دخل PV kWh</th><th className="n">الطاقة الضايعة %<div className="mute">فائض + قص</div></th><th className="n">الأحمال من الألواح مباشرة</th><th className="n">دورات/سنة</th><th></th></tr></thead>
        <tbody>{line(R.base, -1, true)}{R.list.map((r, i) => line(r, i))}</tbody></table></div>
      <div className="mute">التكلفة = الألواح (مع حصتها من الهيكل والكوابل ≈ 0.06 JD/W) + الانفيرتر + البطاريات، من قاعدة الأسعار إذا في سعر، وإلا تقدير السوق (لوح ≈ 0.115 JD/W، هجين ≈ 150 + 105 JD/kW، بطارية LV ≈ 190 وHV ≈ 250 JD/kWh). الانفيرتر بيقص الإنتاج فوق أقصى دخل PV إله (من الداتا شيت، أو 1.3 × قدرته إذا مش معروف)، ونسبة DC/AC مسموحة لحد الحد اللي فوق، والقص بيطلع بعمود "قص دخل PV". بعد ما تطبّق خيار، شغّل المحاكاة من جديد.</div>
      {R.shift && <div className="rf-box" style={{ marginTop: 10 }}><h4>استغلال الإنتاج النهاري للأحمال</h4>
        <div className="mute">بالتصميم الحالي بيضيع بالمعدل {fmt(R.shift.unusedDay, 1)} kWh باليوم من الإنتاج النهاري. أي حمل مرن (مش حرج) بينقل لساعات الشمس بيشتغل من الألواح مباشرة بدل البطارية، فبتقل البطاريات اللازمة.</div>
        {R.shift.list.length ? <><table><thead><tr><th>الحمل</th><th className="n">kWh/يوم</th><th>من</th><th>يصير</th></tr></thead><tbody>{R.shift.list.map(x => <tr key={x.i}><td>{x.n}</td><td className="n">{fmt(x.e, 2)}</td><td dir="ltr">{x.from}</td><td dir="ltr"><b>{x.to}</b></td></tr>)}</tbody></table>
          <button className="b" onClick={() => ctl.applyShift()}>انقل هالأحمال للنهار وأعد التصميم والتحسين</button></> : <div className="mute">ما في أحمال مرنة (غير حرجة، ≤ 7 ساعات، وشغالة برّا 9–16) بتتسع بالفائض. علّم الأحمال الحرجة صح بجدول الأحمال.</div>}
      </div>}
    </>}
  </div>;
}

/* 5 · losses */
export function PLosses({ ctl }) {
  return (<>
    <div className="card"><h2>الظلال القريبة <small>Near shadings — PVsyst method · بعد تصميم النظام</small></h2>
      <Roof ctl={ctl} part="shade" />
    </div>
    <div className="grid">
      <div className="card"><h2>Thermal & soiling</h2>
        <div className="r3"><Fd ctl={ctl} id="Uc" label="Uc W/m²K" step="0.5" /><Fd ctl={ctl} id="Uv" label="Uv W/m²K/(m/s)" step="0.1" /><Fd ctl={ctl} id="abs" label="Absorptance α" step="0.01" /></div>
        <Fd ctl={ctl} id="soil" label="Soiling %" step="0.1" />
      </div>
      <div className="card"><h2>Module & wiring</h2>
        <div className="r2"><Fd ctl={ctl} id="lid" label="LID %" step="0.1" /><Fd ctl={ctl} id="qual" label="Module quality % (سالب = ربح)" step="0.05" /></div>
        <div className="r2"><Fd ctl={ctl} id="mis" label="Mismatch % at MPP" step="0.1" /><Fd ctl={ctl} id="ohm" label="DC ohmic % at STC" step="0.05" /></div>
        <div className="r2"><Fd ctl={ctl} id="acOhm" label="AC ohmic % at STC" step="0.05" /><div className="mute" style={{ alignSelf: 'center' }}>{ctl.f.eAuto !== '0' && ctl.lastE ? 'محسوبة من مقاطع وأطوال الكوابل (تبويب التصميم الكلي)' : 'يدوي'}</div></div>
        <Fd ctl={ctl} id="kIrr" label="PV loss due to irradiance level — معامل k (ln)" step="0.001" />
      </div>
      <div className="card"><h2>IAM <small>Fresnel AR — n 1.526 / 1.290</small></h2>
        <table><tbody><tr><th>θ°</th>{IAM_ANG.map(a => <th key={a} className="n">{a}</th>)}</tr>
          <tr><td>IAM</td>{IAM_ANG.map((a, i) => <td key={a}><input type="number" step="0.001" style={{ width: 58 }} value={ctl.f['iam' + i] ?? ''} onChange={e => ctl.input('iam' + i, e.target.value)} /></td>)}</tr></tbody></table>
        <div className="mute">IAM للإشعاع المنتشر والمنعكس من الأرض: 0.955 (متوسط نصف الكرة لنفس الجدول)</div>
      </div>
    </div>
    <button className="b" onClick={() => { ctl.resetL(); ctl.emit(); }}>رجّع ثوابت PVsyst (مشروع مدامة VCZ)</button> <span className="mute">{LOSS_SRC}</span>
  </>);
}

/* 6 · simulation & report */
export function PReport({ ctl }) {
  return (<>
    <div className="noprint"><button className={'b pri' + (ctl.busy ? ' busy' : '')} disabled={ctl.busy} onClick={() => ctl.run()}>شغّل المحاكاة</button> <span id="status" dangerouslySetInnerHTML={{ __html: ctl.out.status || '' }} /></div>
    {ctl.out.rep ? <Html html={ctl.out.rep} id="rep" onRendered={() => ctl.drawCharts()} />
      : <div className="card mute">جهّز التبويبات 1–5 واضغط &quot;شغّل المحاكاة&quot;. التقرير بيطلع بنفس ترتيب تقرير PVsyst: ملخص المشروع، والنظام، والخسائر، والنتائج الرئيسية، والإنتاج المعياري، ومخطط الخسائر، وبعدها الفاتورة.</div>}
  </>);
}
