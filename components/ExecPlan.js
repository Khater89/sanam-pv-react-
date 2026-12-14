'use client';
/* 🏁 Interactive execution plan (lib/engine/xplan.js): parts in build order from block 1, a Done tick per step and per part, a timer per part and one for the
   whole project, and for every step what to bring, where (a click shows it on the 3D above), the sizes and why. Progress is kept with the project
   (field xProg, saved with it) and in this browser, so the site team can close the page and carry on. */
import { useState, useEffect, useRef, useMemo } from 'react';
import { buildPlan, XP_RATES } from '@/lib/engine/xplan';

const now = () => Date.now();
const hms = ms => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' : '') + String(m).padStart(h ? 2 : 1, '0') + ':' + String(x).padStart(2, '0'); };
const hTxt = h => h >= 8 ? (Math.round(h / 8 * 10) / 10) + ' يوم عمل (' + Math.round(h) + ' ساعة)' : (Math.round(h * 10) / 10) + ' ساعة';
const EMPTY = () => ({ v: 1, proj: { run: null, acc: 0 }, parts: {}, steps: {} });
const elapsed = t => (t ? t.acc + (t.run ? now() - t.run : 0) : 0);

export default function ExecPlan({ ctl }) {
  const key = 'sanam.xprog.' + (ctl.f.puid || ctl.f.pname || 'x'), [, tick] = useState(0), [, bump] = useState(0), [open, setOpen] = useState(null), saveT = useRef(null);
  const [st, setSt] = useState(() => { let o = null; try { o = JSON.parse(ctl.f.xProg || 'null'); } catch (e) { } if (!o) try { o = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { } return o && o.v ? o : EMPTY(); });
  const val = k => ctl.f[k] != null && ctl.f[k] !== '' ? ctl.f[k] : '';
  const X = useMemo(() => buildPlan(ctl, val), [ctl.lastC, ctl.f.xMpd, ctl.f.xKgd, ctl.f.xSpd, ctl.f.xCrew, ctl.f.xPpd, ctl.f.xTpd, ctl.f.xTeams, ctl.f.roof, ctl.f.ns, ctl.f.nstr, ctl.f.nInv]); // eslint-disable-line
  const running = st.proj.run || Object.values(st.parts).some(p => p.run);
  useEffect(() => { if (!running) return; const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, [running]);
  /* keep it: in this browser at once, and with the project (saved to the database a few seconds later when the project is already saved there) */
  const put = o => { setSt(o); const j = JSON.stringify(o); try { localStorage.setItem(key, j); } catch (e) { } ctl.set('xProg', j);
    clearTimeout(saveT.current); saveT.current = setTimeout(() => { if (ctl.sess && ctl.curPid && ctl.projSave) ctl.projSave(false); }, 4000); };
  useEffect(() => () => clearTimeout(saveT.current), []);
  if (X.miss) return null;
  const P = X.parts, doneS = id => !!st.steps[id], partDone = p => p.steps.every(s => doneS(s.id)), nS = P.reduce((a, p) => a + p.steps.length, 0), nD = P.reduce((a, p) => a + p.steps.filter(s => doneS(s.id)).length, 0);
  const hDone = P.reduce((a, p) => a + p.steps.filter(s => doneS(s.id)).reduce((b, s) => b + s.h, 0), 0), cur = P.find(p => !partDone(p)), op = open == null ? (cur ? cur.id : null) : open;
  const clone = () => JSON.parse(JSON.stringify(st));
  const startP = id => { const o = clone(), t = now(); Object.keys(o.parts).forEach(k => { const q = o.parts[k]; if (q.run && k !== id) { q.acc += t - q.run; q.run = null; } }); const q = o.parts[id] || (o.parts[id] = { run: null, acc: 0 }); if (!q.run) q.run = t; if (!o.proj.run) o.proj.run = t; put(o); };
  const stopP = (o, id) => { const q = o.parts[id]; if (q && q.run) { q.acc += now() - q.run; q.run = null; } };
  const togStep = (p, s) => { const o = clone(); if (o.steps[s.id]) delete o.steps[s.id]; else { o.steps[s.id] = now(); if (!o.parts[p.id] || !o.parts[p.id].run) { const q = o.parts[p.id] || (o.parts[p.id] = { run: null, acc: 0 }); if (!q.acc) { q.run = now(); if (!o.proj.run) o.proj.run = now(); } } }
    const all = p.steps.every(x => o.steps[x.id]); if (all) { stopP(o, p.id); o.parts[p.id].done = now(); const nx = P.find(x => x !== p && !x.steps.every(y => o.steps[y.id])); setOpen(nx ? nx.id : null); if (!nx) { if (o.proj.run) { o.proj.acc += now() - o.proj.run; o.proj.run = null; } } }
    else if (o.parts[p.id]) delete o.parts[p.id].done; put(o); };
  const partAll = p => { const o = clone(), t = now(), on = !partDone(p); p.steps.forEach(s => { if (on) o.steps[s.id] = o.steps[s.id] || t; else delete o.steps[s.id]; }); const q = o.parts[p.id] || (o.parts[p.id] = { run: null, acc: 0 }); if (on) { stopP(o, p.id); q.done = t; const nx = P.find(x => x !== p && !x.steps.every(y => o.steps[y.id])); setOpen(nx ? nx.id : null); } else delete q.done; put(o); };
  const projTog = () => { const o = clone(); if (o.proj.run) { o.proj.acc += now() - o.proj.run; o.proj.run = null; Object.keys(o.parts).forEach(k => stopP(o, k)); } else o.proj.run = now(); put(o); };
  const reset = () => { if (typeof window !== 'undefined' && !window.confirm('أكيد بدك تمسح كل التقدم والعدادات؟')) return; put(EMPTY()); setOpen(null); };
  const In = (k, label, step) => <div><label>{label}</label><input type="number" step={step} value={ctl.f[k] != null && ctl.f[k] !== '' ? ctl.f[k] : ''} placeholder={String(k === 'xTeams' ? X.rates.teams : XP_RATES[k])} onChange={e => { ctl.set(k, e.target.value); bump(x => x + 1); ctl.emit(); }} /></div>;
  const pct = nS ? Math.round(nD / nS * 100) : 0, pT = elapsed(st.proj);
  return <div className="card noprint" id="x-plan">
    <h2>🏁 خطة التنفيذ خطوة بخطوة <small>من أول بلوك بالرسم · علّم ✓ Done على كل جزء بتخلصه</small></h2>
    <div className="xp-top">
      <div className="xp-clock"><div className="mute">⏱ عداد المشروع كامل</div><b>{hms(pT)}</b><div className="mute">المخطط: {hTxt(X.totH)}</div></div>
      <div className="xp-prog"><div className="mute">الإنجاز {nD} / {nS} خطوة · {pct}٪ · من الوقت المخطط {Math.round(hDone)} / {Math.round(X.totH)} ساعة</div><div className="xp-bar"><i style={{ width: pct + '%' }} /></div>
        {cur ? <div className="mute">الحين: <b>{cur.t}</b></div> : <div className="ok">✓ خلص المشروع كامل</div>}</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}><button className={'b ' + (st.proj.run ? '' : 'pri')} onClick={projTog}>{st.proj.run ? '⏸ وقّف عداد المشروع' : pT ? '▶ كمّل العداد' : '▶ ابدأ المشروع'}</button><button className="sm" onClick={reset}>↺ صفّر</button></div>
    </div>
    <details className="xp-rates"><summary>معدلات الوقت (بتنحفظ مع المشروع)</summary>
      <div className="r4">{In('xTeams', 'عدد الفرق بنفس الوقت', 1)}{In('xCrew', 'أشخاص بالفرقة', 1)}{In('xMpd', 'ألواح/يوم للفرقة', 5)}{In('xKgd', 'kg حديد/يوم للفرقة', 50)}{In('xSpd', 'strings/يوم للفرقة', 1)}{In('xPpd', 'قواعد/يوم للفرقة', 5)}{In('xTpd', 'm خندق/يوم للفرقة', 10)}</div>
      <div className="mute">الوقت المخطط لكل خطوة = الكمية ÷ (المعدل × عدد الفرق)، واليوم {X.day} ساعات. المجموع على التوالي؛ لما تشتغل الفرق على أكثر من بلوك بنفس الوقت المدة الفعلية بتقصر.</div></details>
    <div className="xp-parts">{P.map((p, i) => { const pd = partDone(p), q = st.parts[p.id], e = elapsed(q), run = q && q.run, isO = op === p.id, nd = p.steps.filter(s => doneS(s.id)).length;
      return <div key={p.id} className={'xp-part' + (pd ? ' done' : '') + (cur === p ? ' cur' : '')}>
        <div className="xp-ph" onClick={() => setOpen(isO ? '' : p.id)}>
          <label className="xp-ck" onClick={ev => ev.stopPropagation()}><input type="checkbox" checked={pd} onChange={() => partAll(p)} /> Done</label>
          <span className="xp-n">{i + 1}</span><b>{p.t}</b><span className="mute"> · {p.sub}</span>
          <span className="xp-pt">{nd}/{p.steps.length} · ⏱ <b className={run ? 'xp-run' : ''}>{hms(e)}</b> / {hTxt(p.h)}{e > p.h * 3600e3 ? <span className="bad"> ⚠ أطول من المخطط</span> : null}</span>
          <span onClick={ev => ev.stopPropagation()}>{pd ? null : run ? <button className="sm" onClick={() => { const o = clone(); stopP(o, p.id); put(o); }}>⏸</button> : <button className="sm pri" onClick={() => startP(p.id)}>▶ ابدأ</button>}</span>
          <span className="xp-car">{isO ? '▾' : '▸'}</span></div>
        {isO ? <ol className="xp-steps">{p.steps.map(s => <li key={s.id} className={doneS(s.id) ? 'done' : ''}>
          <div className="xp-sh"><label className="xp-ck"><input type="checkbox" checked={doneS(s.id)} onChange={() => togStep(p, s)} /> Done</label><b>{s.t}</b><span className="mute"> · مخطط {hTxt(s.h)}</span>
            {doneS(s.id) ? <span className="ok"> ✓ {new Date(st.steps[s.id]).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}</span> : null}
            {s.loc ? <button className="sm" data-loc={JSON.stringify(s.loc)} style={{ marginInlineStart: 6 }}>📍 وين بالرسمة</button> : null}</div>
          <div className="xp-g">
            <div><div className="xp-k">🧰 شو تجيب</div><ul>{s.bring.map((x, k) => <li key={k}>{x}</li>)}</ul></div>
            <div><div className="xp-k">📍 وين تركّب</div><div>{s.where}</div>{s.dims.length ? <><div className="xp-k">📏 المقاسات والأبعاد</div><ul>{s.dims.map((x, k) => <li key={k}>{x}</li>)}</ul></> : null}</div>
            <div><div className="xp-k">💡 ليش هيك</div>{s.why.map((x, k) => <div key={k}>{x}</div>)}</div></div></li>)}</ol> : null}
      </div>; })}</div>
  </div>;
}
