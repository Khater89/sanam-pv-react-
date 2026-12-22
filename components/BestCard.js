'use client';
import { useEffect } from 'react';
/* 🤖 «النظام الأنسب»: what the tool picked and why, the question when a bigger system suits another connection scheme, and the way back (lib/best.js).
   translate="no": numbers and Jordanian Arabic built at run time, not in the English dictionary (like the bill card) */
export default function BestCard({ ctl }) {
  const need = !ctl.isOff() && !ctl.bestRes && !!ctl.f.bestD && ctl.bestOn(); useEffect(() => { if (need) ctl.bestShow(); }, [ctl, need]);
  if (ctl.isOff() || ctl.utilOn()) return null; const A = ctl.mechAsk, h = ctl.bestHTML(), on = ctl.bestOn(), prev = ctl.bestPrevs().slice(-1)[0], ro = ctl.viewOnly || ctl.frozen;
  if (ro && !h) return null; const drawn = (ctl.roof() || { pts: [] }).pts.length > 2;
  return <div className="card best-card" translate="no"><h2>🤖 النظام الأنسب إلك</h2>
    {A && <div className="warn best-ask" role="status"><b>🔁 {A.msg}</b><ul>{A.why.map((t, i) => <li key={i}>{t}</li>)}</ul><div>بدك نعتمدها؟</div>
      <div className="best-btns"><button className="b pri" onClick={() => ctl.mechTake()}>✓ اعتمدها</button><button className="b" onClick={() => ctl.mechKeep()}>لأ، خلّيني على الحالية</button></div></div>}
    {ctl.bigNote && <div className="warn">⚠ {ctl.bigNote}</div>}
    {h ? <div dangerouslySetInnerHTML={{ __html: h }} /> : <div className="mute">{on ? (drawn ? 'النتيجة والتفسير بيطلعوا هون أول ما تخلص الحسبة. إذا تأخرت، اضغط الزر.' : 'ارسم السطح والأداة بتوزّع الألواح وبتبني النظام الأنسب لحالها.')
      : ctl.hasCons() || ctl.f.billsSave ? 'هلأ الحجم محطوط بالإيد. اضغط الزر والأداة بتختار الحجم وطريقة الربط الأنسب لاستهلاكك، وبتبنيهم على الرسمة.' : 'أدخل فواتيرك أو أحمالك، وارسم السطح: الأداة بتختار الحجم وطريقة الربط، وبتوزّع الألواح لحالها.'}</div>}
    {!ro && <div className="best-btns"><button className={'b' + (on ? '' : ' pri')} onClick={() => ctl.bestGo()}>🤖 {on ? 'احسبها من جديد' : 'اختار الأنسب إلي'}</button>
      {prev && <button className="b" onClick={() => ctl.bestBack()}>↩ رجّع التصميم السابق ({prev.t})</button>}</div>}
  </div>;
}
