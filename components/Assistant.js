'use client';
/* 🤖 design assistant: a chat panel on every page. It reads the open project, designs the system when asked, and finds and fixes design
   errors, through the tools in lib/assistant.js (run here on the controller); /api/assistant relays to OpenAI. */
import { useState, useRef, useEffect } from 'react';
import { TOOLS, runTool, state, issues } from '@/lib/assistant';

const QUICK = ['صمّم النظام كامل على هالمشروع', 'افحص الأخطاء بالتصميم وصلّحها', 'اشرحلي التصميم الحالي بالأرقام', 'شو الناقص لأكمّل المشروع؟'];
const LBL = { get_state: '👀 قرأت المشروع', check_errors: '🔍 فحصت الأخطاء', new_project: '🆕 مشروع جديد', set_location: '📍 الموقع', set_fields: '✏️ عدّلت قيم', list_equipment: '📋 قائمة المعدات', set_bills: '🧾 الفواتير',
  set_loads: '🔌 الأحمال', draw_roof: '⬠ رسمت السطح', add_object: '➕ أضفت جسم', edit_object: '✏️ عدّلت جسم', roof_layout: '🔲 ترتيب الألواح', run: '⚙ شغّلت', go_tab: '↪ فتحت تبويب', undo: '↶ تراجع' };

export default function Assistant({ ctl }) {
  const [open, setOpen] = useState(false), [msgs, setMsgs] = useState([]), [q, setQ] = useState(''), [busy, setBusy] = useState(''), prev = useRef(null), box = useRef(null), stop = useRef(false);
  useEffect(() => { if (typeof window !== 'undefined') window.__sanamAI = { runTool: (n, a) => runTool(ctl, n, a), state: () => state(ctl), issues: () => issues(ctl) }; }, [ctl]); // for checks from the browser console
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [msgs, busy, open]);
  const add = m => setMsgs(x => x.concat([m]));
  const post = body => fetch('/api/assistant', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
  const send = async text => { text = (text || '').trim(); if (!text || busy) return; setQ(''); stop.current = false; add({ r: 'u', t: text });
    let ctx = ''; try { ctx = JSON.stringify({ state: state(ctl), issues: issues(ctl) }); } catch (e) { }
    let input = [{ role: 'user', content: text + (ctx ? '\n\n[current project snapshot, JSON]\n' + ctx.slice(0, 12000) : '') }];
    try { for (let round = 0; round < 24 && !stop.current; round++) { setBusy(round ? 'بشتغل على التصميم…' : 'بفكّر…');
        let j = await post({ input, prev: prev.current, tools: TOOLS });
        if (j.error && prev.current && /previous|not found/i.test(j.error)) { prev.current = null; j = await post({ input, tools: TOOLS }); } // the old chat expired on the server: start a fresh one
        if (stop.current) break; // stopped while waiting: don't run what came back
        if (j.error) { add({ r: 'e', t: j.error }); break; }
        prev.current = j.id; if (j.text) add({ r: 'a', t: j.text });
        if (!j.calls || !j.calls.length) break;
        input = [];
        for (const c of j.calls) { if (stop.current) break; let a = {}; try { a = JSON.parse(c.args || '{}'); } catch (e) { }
          setBusy((LBL[c.name] || c.name) + '…'); let res; try { res = await runTool(ctl, c.name, a); } catch (e) { res = { error: e.message }; }
          add({ r: 't', t: (LBL[c.name] || c.name) + (c.name === 'run' || c.name === 'roof_layout' ? ' · ' + a.action : c.name === 'go_tab' ? ' ' + a.tab : '') + (res && res.error ? ' ✗ ' + res.error : '') });
          let s = ''; try { s = JSON.stringify(res); } catch (e) { s = '{"error":"result not serialisable"}'; }
          input.push({ type: 'function_call_output', call_id: c.call_id, output: s.slice(0, 20000) }); } } }
    catch (e) { add({ r: 'e', t: 'صار خطأ: ' + e.message }); }
    setBusy(''); ctl.emit && ctl.emit(); };
  if (!open) return <button className="ai-fab" onClick={() => setOpen(true)} title="المساعد الذكي للتصميم">🤖 المساعد</button>;
  return <div className="ai-pan" role="dialog" aria-label="المساعد الذكي">
    <div className="ai-hd"><b>🤖 مساعد التصميم</b><span className="ai-sp" />
      <button className="sm" onClick={() => { prev.current = null; setMsgs([]); }} title="محادثة جديدة">↺ جديد</button><button className="sm" onClick={() => setOpen(false)}>✕</button></div>
    <div className="ai-msgs" ref={box}>
      {!msgs.length && <div className="ai-hi">اطلب مني أصمّم النظام (مثلاً: «منفصل بالرصيفة، سطح 20 × 12 m عليه بيت درج وخزانين، استهلاك 600 ك.و.س بالشهر»)، أو أفحص الأخطاء وأصلّحها، أو أشرحلك أي رقم. بشتغل على المشروع المفتوح، وكل تغيير بتقدر ترجعه بـ «↶ تراجع».
        <div className="ai-q">{QUICK.map(x => <button key={x} className="sm" onClick={() => send(x)}>{x}</button>)}</div></div>}
      {msgs.map((m, i) => <div key={i} className={'ai-m ai-' + m.r}>{m.t}</div>)}
      {busy && <div className="ai-m ai-t ai-busy">{busy} <button className="sm" onClick={() => { stop.current = true; }}>إيقاف</button></div>}
    </div>
    <form className="ai-in" onSubmit={e => { e.preventDefault(); send(q); }}>
      <textarea dir="auto" rows={2} value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(q); } }} placeholder="اكتب طلبك…" disabled={!!busy} />
      <button className="b pri" disabled={!!busy || !q.trim()}>إرسال</button></form>
  </div>;
}
