'use client';
/* 🧾 client quotation page: the settings (margin, rates, terms) and the printable quote with every part of the project priced */
import { useState } from 'react';
import { buildQuote, QDEF } from '@/lib/quote';
import { billCompare, billHTML, BDEF } from '@/lib/billcard';
import { fmt, CITIES, STATUS } from '@/lib/controller';

const LS = 'sanam:quoteDefaults';
const loadDef = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch (e) { return {}; } };
const TYPE_AR = { grid: 'نظام مربوط على الشبكة (On-grid)', hybrid: 'نظام هجين: شبكة + بطاريات (Hybrid)', offgrid: 'نظام منفصل مع بطاريات (Off-grid)', offgrid_nb: 'نظام منفصل بدون بطاريات (PV direct)' };
const hash4 = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 + t.charCodeAt(i)) >>> 0; return h.toString(36).slice(-4); }; // a stable number for a project not saved yet
const j0 = x => fmt(Math.round(x), 0), j2 = x => fmt(x, 2);

export default function QuotePage({ ctl }) {
  const [inner, setInner] = useState(false), [, bump] = useState(0), D = loadDef();
  // a project field, else the user's saved default, else the tool's default
  const val = k => ctl.f[k] != null ? ctl.f[k] : (D[k] != null && D[k] !== '' ? D[k] : QDEF[k]);
  const Q = buildQuote(ctl, val);
  const In = ({ k, label, type = 'number', step, area }) => // called as a function (not a component) so the inputs keep focus while typing
    <div><label>{label}</label>{area ? <textarea dir="auto" rows={3} value={val(k)} onChange={e => ctl.input(k, e.target.value)} />
    : <input type={type} step={step} value={val(k)} onChange={e => ctl.input(k, e.target.value)} />}</div>;
  const saveDef = () => { const o = {}; Object.keys(QDEF).forEach(k => { o[k] = val(k); }); try { localStorage.setItem(LS, JSON.stringify(o)); ctl.toast('انحفظت كإعدادات افتراضية لكل عروض الأسعار ✓', 'ok'); } catch (e) { ctl.toast('ما انحفظت', 'bad'); } bump(x => x + 1); };
  const fix = () => { Object.keys(QDEF).forEach(k => { if (ctl.f[k] == null) ctl.f[k] = String(val(k)); }); }; // the quote as issued keeps its settings in the project (saved defaults can change later)
  const print = () => { fix(); document.body.classList.add('print-quote'); const off = () => { document.body.classList.remove('print-quote'); window.removeEventListener('afterprint', off); }; window.addEventListener('afterprint', off); setTimeout(() => window.print(), 300); };
  const today = new Date(), dStr = today.toLocaleDateString('en-GB'), valid = new Date(today.getTime() + (+val('qValid') || 14) * 864e5).toLocaleDateString('en-GB');
  const qNo = 'Q-' + today.toISOString().slice(0, 10).replace(/-/g, '') + '-' + (ctl.f.puid ? String(ctl.f.puid).slice(-4) : hash4((ctl.f.pname || '') + '|' + (ctl.f.client || ''))).toUpperCase();
  const R = ctl.lastR, y = R && R.sim ? R.sim.year : null, off = R && R.stor && (R.st === 'offgrid' || R.st === 'offgrid_nb'), eYear = y ? (off ? R.stor.year.eUser : y.eOut) : null, save = R && R.bill ? R.bill.year.saving : null;
  const city = (CITIES[+ctl.f.city || 0] || [''])[0], pump = ctl.isPump && ctl.isPump();
  const lbl = id => (ctl.optLabel(id) || '').split(' — ')[0];
  const bval = k => ctl.f[k] != null && ctl.f[k] !== '' ? ctl.f[k] : BDEF[k];
  const BIn = (k, label, step) => <div><label>{label}</label><input type="number" step={step} value={ctl.f[k] != null ? ctl.f[k] : (k === 'lnPrice' ? '' : BDEF[k])} placeholder={k === 'lnPrice' ? String(Math.round(Q.total || 0)) : ''} onChange={e => ctl.input(k, e.target.value)} /></div>;
  const BX = !Q.miss && R && R.bill && (R.st === 'grid' || R.st === 'hybrid') ? billCompare(R, bval, Q.total) : null;

  return <>
    <div className="grid noprint">
      <div className="card"><h2>إعدادات عرض السعر <small>بتنحفظ مع المشروع</small></h2>
        <div className="r4">{In({ k: "qMargin", label: "هامش الربح %", step: "0.5", })}{In({ k: "qCont", label: "احتياط (طوارئ) %", step: "0.5", })}{In({ k: "qTax", label: "ضريبة المبيعات %", step: "1", })}{In({ k: "qValid", label: "صلاحية العرض (يوم)", step: "1", })}</div>
        <div className="r4">{In({ k: "qLabor", label: "التركيب JD/kWp", step: "1" })}{In({ k: "qEng", label: "التصميم والإشراف JD", step: "10", })}{In({ k: "qPermit", label: "معاملات الربط JD (مربوط/هجين)", step: "10" })}{In({ k: "qTrans", label: "النقل والرفع JD", step: "10", })}</div>
        {ctl.isPump && ctl.isPump() && <div className="r2">{In({ k: "qPump", label: "سعر المضخة الغاطسة مع الموتور JD (0 = مش ضمن العرض)", step: "10" })}</div>}
        <div className="mute">هامش الربح والاحتياط بيتوزعوا على كل بند، فالعميل بيشوف سعر كل بند نهائي. ضريبة المبيعات: أنظمة الطاقة المتجددة بالأردن عادةً معفاة، تأكد من وضع مشروعك وعدّل النسبة.</div>
      </div>
      {(Q.st === 'grid' || Q.st === 'hybrid') && <div className="card"><h2>💡 الفاتورة الشهرية والتقسيط <small>للكرت «فاتورتك الشهرية قبل وبعد»</small></h2>
        <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><input type="checkbox" style={{ width: 'auto' }} checked={bval('lnOn') === '1'} onChange={e => ctl.input('lnOn', e.target.checked ? '1' : '0')} /> العميل بيشتري بالتقسيط (بيبيّن القسط + الفاتورة الجديدة)</label>
        {bval('lnOn') === '1' && <div className="r4">{BIn('lnPrice', 'سعر النظام JD (فاضي = مجموع العرض ' + j0(Q.total || 0) + ')', '10')}{BIn('lnDown', 'دفعة أولى %', '5')}{BIn('lnMonths', 'عدد الأشهر', '6')}{BIn('lnRate', 'مرابحة سنوية ثابتة %', '0.5')}</div>}
        <div className="r4">{BIn('bFix', 'رسوم ثابتة على الفاتورة JD/شهر', '0.5')}</div>
        <div className="mute">القسط = (السعر − الدفعة الأولى) × (1 + المرابحة × السنين) ÷ الأشهر، زي ما البنوك بتحسب قروض الطاقة الشمسية. الرسوم الثابتة (نفايات، عداد…) من فاتورة العميل، وبتنضاف قبل وبعد.</div>
      </div>}
      <div className="card"><h2>بيانات الشركة والشروط</h2>
        <div className="r2">{In({ k: "qCo", label: "اسم الشركة", type: "text", })}{In({ k: "qCoInfo", label: "هاتف / إيميل / عنوان", type: "text" })}</div>
        {In({ k: "qPay", label: "شروط الدفع", area: true, })}{In({ k: "qWarr", label: "الكفالات", area: true, })}{In({ k: "qExcl", label: "غير مشمول بالعرض", area: true, })}
        <div style={{ marginTop: 8 }}><button className="sm" onClick={saveDef}>💾 احفظها كإعدادات افتراضية لكل العروض</button></div>
      </div>
    </div>
    {Q.miss ? <div className="card warn">{Q.miss}</div> : <>
      <div className="noprint" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '12px 0' }}>
        <button className="b pri" onClick={print}>🖨 طباعة / PDF للعميل</button>
        <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', margin: 0 }}><input type="checkbox" style={{ width: 'auto' }} checked={inner} onChange={e => setInner(e.target.checked)} /> إظهار التكلفة والربح (داخلي، ما بينطبع)</label>
        {ctl.f.status !== 'quoted' && <button className="sm" onClick={() => { fix(); ctl.input('status', 'quoted'); }}>علّم المشروع: {STATUS.quoted[0]}</button>}
      </div>
      {inner && <div className="card noprint"><h2>ملخص داخلي</h2><table><tbody>
        <tr><td>تكلفة البنود</td><td className="n">{j0(Q.cost)} JD</td></tr>
        <tr><td>احتياط {Q.num('qCont')}٪</td><td className="n">{j0(Q.cont)} JD</td></tr>
        <tr><td>الربح {Q.num('qMargin')}٪</td><td className="n"><b>{j0(Q.profit)} JD</b></td></tr>
        <tr><td>السعر قبل الضريبة</td><td className="n">{j0(Q.sub)} JD = {fmt(Q.sub / (Q.kWp * 1000), 3)} JD/W</td></tr>
        {Q.market && <tr><td>سعر السوق التقديري لنفس الحجم</td><td className="n">{Q.market.map(j0).join(' / ')} JD (أدنى / نموذجي / أعلى)</td></tr>}
        <tr><td>نسبة البنود بسعر تقديري</td><td className="n">{fmt(Q.estShare * 100, 0)}٪ من التكلفة{Q.estShare > 0.3 ? ' — حدّث الأسعار بقاعدة البيانات عشان يكون العرض أدق' : ''}</td></tr>
      </tbody></table></div>}

      <div id="quote-doc" className="card quote-doc">
        <div className="q-head"><div><div className="q-co">{val('qCo')}</div><div className="mute">{val('qCoInfo')}</div></div>
          <div className="q-meta"><h1>عرض سعر</h1><div>رقم العرض: <b dir="ltr">{qNo}</b></div><div>التاريخ: <span dir="ltr">{dStr}</span></div><div>ساري لغاية: <span dir="ltr">{valid}</span></div></div></div>
        <div className="q-to"><div>السادة: <b>{ctl.f.client || '—'}</b></div><div>المشروع: <b>{ctl.f.pname || '—'}</b>{city ? ' · ' + city : ''}</div></div>

        <h3>النظام المقترح</h3>
        <table className="q-sum"><tbody>
          <tr><td>نوع النظام</td><td>{pump ? 'ضخ مي من بير بالطاقة الشمسية' + (ctl.hasBat() ? ' مع بطاريات' : '') : TYPE_AR[Q.st]} · {ctl.f.mount === 'ground' ? 'تركيب أرضي' : 'تركيب على السطح'}</td></tr>
          <tr><td>قدرة النظام</td><td dir="ltr" style={{ textAlign: 'right' }}>{fmt(Q.kWp, 2)} kWp DC / {Q.vfd && !ctl.hasBat() ? Q.vfd : fmt(Q.kWac, 2)} kW AC</td></tr>
          <tr><td>الألواح</td><td>{Q.nMod} × {lbl('modP')}</td></tr>
          {Q.pump && Q.PP && !Q.PP.miss.length && <tr><td>المضخة</td><td>{Q.PP.motor} kW ({fmt(Q.PP.motor / 0.746, 1)} HP) · {Q.PP.TDH ? 'رفع كلي ' + fmt(Q.PP.TDH, 0) + ' m، ' + fmt(Q.PP.qh, 1) + ' m³/h، ' + fmt(Q.PP.p.Q, 0) + ' m³/يوم' : 'التصميم حسب قدرة الموتور (بدون بيانات البير)'} · {fmt(Q.PP.Eday + Q.PP.Enight, 1)} kWh/يوم</td></tr>}
          <tr><td>{Q.vfd && !ctl.hasBat() ? 'انفيرتر المضخة' : 'الانفيرتر'}</td><td>{Q.vfd && !ctl.hasBat() ? '1 × VFD شمسي ' + Q.vfd + ' kW' : Q.nInv + ' × ' + lbl('invP') + (Q.vfd ? ' + مشغّل محرك VFD ' + Q.vfd + ' kW' : '')}</td></tr>
          {ctl.hasBat() && <tr><td>البطاريات</td><td>{ctl.num('bN')} × {lbl('batP')} = {fmt((ctl.num('bN') || 0) * (ctl.num('bK') || 0), 1)} kWh</td></tr>}
          {eYear != null && <tr><td>{off ? 'الطاقة المستخدمة المتوقعة' : 'الإنتاج السنوي المتوقع'}</td><td dir="ltr" style={{ textAlign: 'right' }}>{j0(eYear)} kWh / yr</td></tr>}
          {save > 0 && <tr><td>التوفير السنوي المتوقع</td><td>{j0(save)} JD · فترة الاسترداد ≈ {fmt(Q.total / save, 1)} سنة</td></tr>}
        </tbody></table>

        {BX && <><h3>💡 فاتورتك الشهرية قبل وبعد النظام</h3><div dangerouslySetInnerHTML={{ __html: billHTML(BX, { st: R.st, card: false, title: false, table: false }) }} /></>}
        {!BX && (Q.st === 'grid' || Q.st === 'hybrid') && <div className="mute noprint">شغّل المحاكاة (تبويب المحاكاة) عشان يطلع هون كرت «فاتورتك الشهرية قبل وبعد» للعميل.</div>}

        <h3>تفصيل السعر</h3>
        <table className="q-tbl"><thead><tr><th>#</th><th>البند</th><th>المواصفة</th><th className="n">الكمية</th><th className="n">سعر الوحدة JD</th><th className="n">المجموع JD</th>{inner && <th className="n noprint">التكلفة JD</th>}{inner && <th className="noprint">المصدر</th>}</tr></thead>
          <tbody>{Q.sections.map((s, si) => [<tr key={'s' + si} className="q-sec"><td colSpan={6}>{si + 1}. {s.k}</td>{inner && <td className="noprint" colSpan={2}></td>}</tr>].concat(s.items.map((i, ii) => <tr key={si + '-' + ii}>
              <td className="n">{si + 1}.{ii + 1}</td><td>{i.k}</td><td className="mute">{i.spec}</td><td className="n" style={{ whiteSpace: 'nowrap' }}>{fmt(i.qty, i.qty % 1 ? 1 : 0)} {i.unit}</td><td className="n">{j2(i.uSell)}</td><td className="n">{j0(i.sell)}</td>
              {inner && <td className="n noprint">{j0(i.cost)}</td>}{inner && <td className="noprint mute">{i.src}{i.est ? ' · تقديري' : ''}</td>}</tr>)).concat([<tr key={'t' + si} className="q-st"><td colSpan={5}>مجموع {s.k}</td><td className="n">{j0(s.sell)}</td>{inner && <td className="n noprint">{j0(s.cost)}</td>}{inner && <td className="noprint"></td>}</tr>]))}
            <tr><th colSpan={5}>المجموع قبل الضريبة</th><th className="n">{j0(Q.sub)}</th>{inner && <th className="noprint" colSpan={2}></th>}</tr>
            {Q.tax > 0 && <tr><th colSpan={5}>ضريبة المبيعات {Q.num('qTax')}٪</th><th className="n">{j0(Q.tax)}</th>{inner && <th className="noprint" colSpan={2}></th>}</tr>}
            <tr className="q-tot"><th colSpan={5}>المجموع الكلي (دينار أردني)</th><th className="n">{j0(Q.total)}</th>{inner && <th className="noprint" colSpan={2}></th>}</tr>
            <tr><td colSpan={6} className="mute">سعر الواط: {fmt(Q.perW, 3)} JD/W.{Q.tax > 0 ? '' : ' الأسعار غير شاملة ضريبة المبيعات (أنظمة الطاقة المتجددة معفاة حسب الأنظمة السارية).'}</td></tr>
          </tbody></table>

        <div className="q-terms">
          <div><h3>شروط الدفع</h3><p>{val('qPay')}</p></div>
          <div><h3>الكفالات</h3><p>{val('qWarr')}</p></div>
          <div><h3>غير مشمول</h3><p>{val('qExcl')}{Q.pump && !(+val('qPump') > 0) ? ' المضخة الغاطسة ومواسير البير والكوابل الغاطسة.' : ''}</p></div>
          <div><h3>ملاحظات</h3><p>الأسعار بالدينار الأردني وسارية لغاية {valid}. الكميات النهائية للكوابل والهيكل بتتأكد بعد الكشف على الموقع. الإنتاج والتوفير المتوقع من محاكاة ساعية بناءً على بيانات الطقس للموقع، والفعلي ممكن يختلف حسب الطقس والاستهلاك.</p></div>
        </div>
        <div className="q-sign"><div>توقيع الشركة<br /><br />..............................</div><div>موافقة العميل<br /><br />..............................</div></div>
      </div>
    </>}
  </>;
}

