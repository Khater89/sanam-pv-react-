'use client';
/* 🤖 design assistant: a chat panel on every page. It reads the open project, designs the system when asked, and finds and fixes design
   errors, through the tools in lib/assistant.js (run here on the controller); /api/assistant relays to Claude. */
import { Sparkles, Link2 } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { TOOLS, runTool, state, issues } from '@/lib/assistant';

const QUICK = ['صمّم النظام كامل على هالمشروع', 'افحص الأخطاء بالتصميم وصلّحها', 'اشرحلي التصميم الحالي بالأرقام', 'شو الناقص لأكمّل المشروع؟'];
const LBL = { get_state: '👀 قرأت المشروع', site_from_map: '🛰 صورة الموقع وتحليل السطح ورسمه', check_errors: '🔍 فحصت الأخطاء', new_project: '🆕 مشروع جديد', set_location: '📍 الموقع', set_fields: '✏️ عدّلت قيم', list_equipment: '📋 قائمة المعدات', set_bills: '🧾 الفواتير',
  set_loads: '🔌 الأحمال', draw_roof: '⬠ رسمت السطح', save_project: '💾 حفظت المشروع', list_projects: '📂 المشاريع المحفوظة', open_project: '📂 فتحت مشروع', add_object: '➕ أضفت جسم', edit_object: '✏️ عدّلت جسم', roof_layout: '🔲 ترتيب الألواح', run: '⚙ شغّلت', go_tab: '↪ فتحت تبويب', undo: '↶ تراجع' };

export default function Assistant({ ctl }) {
  const [open, setOpen] = useState(false), [msgs, setMsgs] = useState([]), [q, setQ] = useState(''), [busy, setBusy] = useState(''), hist = useRef([]), box = useRef(null), stop = useRef(false);
  useEffect(() => { if (typeof window !== 'undefined') window.__sanamAI = { runTool: (n, a) => runTool(ctl, n, a), state: () => state(ctl), issues: () => issues(ctl) }; }, [ctl]); // for checks from the browser console
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [msgs, busy, open]);
  const add = m => setMsgs(x => x.concat([m]));
  const post = body => fetch('/api/assistant', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
  const busyR = useRef(false), [eng, setEng] = useState({ on: false, st: '' }), engRef = useRef(null);
  /* one chat turn with the assistant (from the panel, or handed over by the Engineer): returns the assistant's own words */
  const send = async (text, from) => { text = (text || '').trim(); if (!text || busyR.current) return null; busyR.current = true; if (!from) setQ(''); stop.current = false; add({ r: 'u', t: (from ? '👷 المهندس: ' : '') + text });
    const said = [];
    let ctx = ''; try { ctx = JSON.stringify({ state: state(ctl), issues: issues(ctl) }); } catch (e) { }
    /* Claude keeps no chat state: the whole conversation (hist) goes with every request; a very long one starts over */
    let msgs = JSON.stringify(hist.current).length > 1.2e6 ? [] : hist.current.slice();
    const userMsg = text + (ctx ? '\n\n[current project snapshot, JSON]\n' + ctx.slice(0, 12000) : ''), last = msgs[msgs.length - 1];
    if (last && last.role === 'user') msgs[msgs.length - 1] = { role: 'user', content: [].concat(typeof last.content === 'string' ? [{ type: 'text', text: last.content }] : last.content, [{ type: 'text', text: userMsg }]) };
    else msgs.push({ role: 'user', content: userMsg });
    try { for (let round = 0; round < 24 && !stop.current; round++) { setBusy(round ? 'بشتغل على التصميم…' : 'بفكّر…');
        const j = await post({ messages: msgs, tools: TOOLS });
        if (stop.current) break; // stopped while waiting: don't run what came back
        if (j.error) { add({ r: 'e', t: j.error }); said.push('error: ' + j.error); break; }
        if (j.content && j.content.length) msgs.push({ role: 'assistant', content: j.content }); if (j.text) { add({ r: 'a', t: j.text }); said.push(j.text); }
        if (!j.calls || !j.calls.length) break;
        const results = [];
        for (const c of j.calls) { if (stop.current) { results.push({ type: 'tool_result', tool_use_id: c.call_id, content: 'stopped by the user', is_error: true }); continue; }
          let a = {}; try { a = JSON.parse(c.args || '{}'); } catch (e) { }
          setBusy((LBL[c.name] || c.name) + '…'); let res; try { res = await runTool(ctl, c.name, a); } catch (e) { res = { error: e.message }; }
          add({ r: 't', t: (LBL[c.name] || c.name) + (c.name === 'run' || c.name === 'roof_layout' ? ' · ' + a.action : c.name === 'go_tab' ? ' ' + a.tab : '') + (res && res.error ? ' ✗ ' + res.error : '') });
          let s = ''; try { s = JSON.stringify(res); } catch (e) { s = '{"error":"result not serialisable"}'; }
          results.push({ type: 'tool_result', tool_use_id: c.call_id, content: (s || '{}').slice(0, 20000), is_error: !!(res && res.error) }); }
        msgs.push({ role: 'user', content: results }); } }
    catch (e) { add({ r: 'e', t: 'صار خطأ: ' + e.message }); said.push('error: ' + e.message); }
    if (stop.current) said.push('(stopped by the user)');
    /* every tool call in the kept conversation needs its result, or the next request is refused */
    const end = msgs[msgs.length - 1];
    if (end && end.role === 'assistant' && Array.isArray(end.content)) { const pend = end.content.filter(c => c.type === 'tool_use');
      if (pend.length) msgs.push({ role: 'user', content: pend.map(c => ({ type: 'tool_result', tool_use_id: c.id, content: 'interrupted', is_error: true })) }); }
    hist.current = msgs;
    busyR.current = false; setBusy(''); ctl.emit && ctl.emit(); return said.join('\n\n'); };

  /* 🔗 the Engineer link: this tab runs the Engineer's tool calls (from /api/engineer) on the open project, and shows them here */
  const engRun = async c => { const a = c.args || {};
    if (c.name === 'tool_status') return { connected: true, project: ctl.f.pname, page: ctl.page, assistant_busy: busyR.current };
    if (c.name === 'ask_assistant') { if (busyR.current) return { error: 'the design assistant is busy with another request; try again in a minute' }; setOpen(true); const t = await send(String(a.message || ''), 'eng'); return t == null ? { error: 'not run' } : { answer: t, state: state(ctl) }; }
    add({ r: 't', t: '👷 ' + (LBL[c.name] || c.name) + (a.action ? ' · ' + a.action : '') });
    try { const r = await runTool(ctl, c.name, a); ctl.emit && ctl.emit(); return r; } catch (e) { return { error: e.message }; } };
  const engLoop = async key => { const me = { tab: 't' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36), ac: new AbortController() }; if (engRef.current) engRef.current.ac.abort(); engRef.current = me;
    const H = { Authorization: 'Bearer ' + key }, live = () => engRef.current === me, U = '/api/engineer/bridge?tab=' + me.tab;
    let first = true;
    while (live()) { let j; try { const r = await fetch(U + (first ? '&claim=1' : ''), { headers: H, cache: 'no-store', signal: me.ac.signal }); j = await r.json(); if (!r.ok) throw new Error(j.error || r.status); first = false;
        if (!live()) break; if (j.replaced) { engRef.current = null; setEng({ on: false, st: 'انربط بتاب ثانية' }); add({ r: 't', t: '🔗 المهندس انربط بتاب ثانية، فهالتاب انفصل' }); break; } if (!me.ok) { me.ok = true; add({ r: 't', t: '✅ المهندس مربوط: أي طلب منه بيشتغل هون على المشروع المفتوح' }); } setEng({ on: true, st: '' }); }
      catch (e) { if (!live()) break; if (/unauthorized|ENGINEER_TOKEN/.test(e.message)) { engRef.current = null; const m = e.message === 'unauthorized' ? 'المفتاح غلط' : 'ENGINEER_TOKEN مش مضاف على Railway'; setEng({ on: false, st: m }); add({ r: 'e', t: '🔗 ما انربط المهندس: ' + m + '. اضغط «🔗 ربط المهندس» وصحّح المفتاح.' }); try { localStorage.removeItem('sanam:engOn'); } catch (x) { } break; } setEng({ on: true, st: 'بحاول أوصل…' }); await new Promise(r => setTimeout(r, 4000)); continue; }
      for (const c of j.calls || []) { if (!live()) break; let res; try { res = await engRun(c); } catch (e) { res = { error: e.message }; } let s; try { s = JSON.parse(JSON.stringify(res)); } catch (e) { s = { error: 'result not serialisable' }; }
        await fetch(U, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: c.id, result: s }) }).catch(() => { }); } } };
  /* the key is typed in the panel itself (no browser prompt: some in-app browsers block it); the saved key is shown so it can be changed */
  const [engAsk, setEngAsk] = useState(null); // null = closed, else the key being typed
  const normKey = v => { v = String(v || '').trim(); const m = v.match(/[?&]key=([^&\s]+)/); if (m) { try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; } } return v.replace(/^Bearer\s+/i, ''); };
  const engStart = k => { k = normKey(k); if (!k) return; try { localStorage.setItem('sanam:engKey', k); localStorage.setItem('sanam:engOn', '1'); } catch (e) { } setEngAsk(null); setEng({ on: true, st: 'بحاول أوصل…' }); engLoop(k); };
  const engToggle = () => { if (eng.on) { if (engRef.current) engRef.current.ac.abort(); engRef.current = null; setEng({ on: false, st: '' }); try { localStorage.removeItem('sanam:engOn'); } catch (e) { } add({ r: 't', t: '🔌 فصلت المهندس عن هالتاب' }); return; }
    let k = ''; try { k = localStorage.getItem('sanam:engKey') || ''; } catch (e) { } setEngAsk(engAsk == null ? k : null); };
  const engClear = () => { try { localStorage.removeItem('sanam:engKey'); localStorage.removeItem('sanam:engOn'); } catch (e) { } setEngAsk(''); };
  useEffect(() => { let k = '', on = false; try { k = localStorage.getItem('sanam:engKey') || ''; on = localStorage.getItem('sanam:engOn') === '1'; } catch (e) { }
    if (k && on) { setEng({ on: true, st: '' }); engLoop(k); } return () => { if (engRef.current) engRef.current.ac.abort(); engRef.current = null; }; }, [ctl]); // stays linked after a reload
  const engBtn = <button className={'sm' + (eng.on ? ' ai-eng-on' : '')} onClick={engToggle} title={eng.on ? 'المهندس مربوط: اضغط لفصله' : 'اربط موظف المهندس (لوحة فريق سنام) بهالأداة'}>{eng.on ? '🔗 المهندس مربوط' : '🔗 ربط المهندس'}{eng.st ? ' · ' + eng.st : ''}</button>;

  useEffect(() => { const f = () => setOpen(o => !o); window.addEventListener('sanam:assistant', f); return () => window.removeEventListener('sanam:assistant', f); }, []); // the button in the side rail
  if (!open) return <button className={'ai-fab' + (eng.on ? ' eng' : '')} onClick={() => setOpen(true)} title="المساعد الذكي للتصميم"><Sparkles aria-hidden="true" />المساعد{eng.on ? <Link2 aria-label="المهندس مربوط" /> : null}</button>;
  return <div className="ai-pan" role="dialog" aria-label="المساعد الذكي">
    <div className="ai-hd"><Sparkles aria-hidden="true" /><b>مساعد التصميم</b><span className="ai-sp" />{engBtn}
      <button className="sm" onClick={() => { hist.current = []; setMsgs([]); }} title="محادثة جديدة">↺ جديد</button><button className="sm" onClick={() => setOpen(false)}>✕</button></div>
    {engAsk != null && <form className="ai-key" onSubmit={e => { e.preventDefault(); engStart(engAsk); }}>
      <label>🔑 مفتاح ربط المهندس (ENGINEER_TOKEN)</label>
      <input dir="ltr" autoFocus value={engAsk} onChange={e => setEngAsk(e.target.value)} placeholder="الصق المفتاح هون" />
      <div className="ai-q"><button className="b pri" disabled={!normKey(engAsk)}>ربط</button><button type="button" className="sm" onClick={() => setEngAsk(null)}>إلغاء</button>{engAsk && <button type="button" className="sm" onClick={engClear}>مسح المفتاح</button>}</div></form>}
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
