'use client';
import { useState, useEffect, useMemo, useRef } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';

const HINT = { modP: 'ماركة، موديل أو قدرة: jinko 620', invP: 'ماركة، موديل أو قدرة: deye 12', batP: 'ماركة، موديل أو سعة: pylontech 48' }, CAP = 60;
/* one searchable list over all the equipment: what suits this system, the user's database, the library, the generic templates */
export default function EquipPicker({ ctl, id }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(''), [at, setAt] = useState(0), box = useRef(null), list = useRef(null), btn = useRef(null);
  const cur = ctl.f[id] || '', close = back => { setOpen(false); setQ(''); setAt(0); if (back && btn.current) btn.current.focus(); };
  useEffect(() => { if (!open) return; ctl.loadLib && ctl.loadLib(); const f = e => { if (box.current && !box.current.contains(e.target)) close(); }; addEventListener('pointerdown', f); return () => removeEventListener('pointerdown', f); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const nLib = ctl.LIB ? ctl.LIB.modules.length : 0;
  const all = useMemo(() => { if (!open) return null; const o = ctl.pickerOptions(id), by = new Map(); [o.db, o.lib, o.presets].forEach(L => L.forEach(x => by.set(x.v, x))); return { ...o, best: ctl.pickerBest(id).map(v => by.get(v)).filter(Boolean) }; }, [open, id, nLib, ctl.DB[id === 'modP' ? 'modules' : id === 'invP' ? 'inverters' : 'batteries']]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = useMemo(() => { if (!all) return []; const w = q.toLowerCase().split(/\s+/).filter(Boolean), hit = x => { const s = x.t.toLowerCase(); return w.every(k => s.includes(k)); };
    return [['الأنسب لهالنظام', w.length ? [] : all.best], ['قاعدة بياناتك', all.db.filter(hit)], ['مكتبة المعدات', all.lib.filter(hit)], ['قوالب عامة (بدون إنترنت)', all.presets.filter(hit)]].filter(g => g[1].length).map(([t, L]) => ({ t, n: L.length, L: L.slice(0, CAP) })); }, [all, q]);
  const flat = useMemo(() => groups.flatMap(g => g.L), [groups]), total = all ? all.db.length + all.lib.length + all.presets.length : 0;
  const pick = x => { if (!x) return; ctl.input(id, x.v); close(true); };
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); close(true); } else if (e.key === 'Enter') { e.preventDefault(); pick(flat[at]); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt(i => Math.max(0, Math.min(flat.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))); } };
  useEffect(() => { const el = open && list.current && list.current.querySelector('[data-at="' + at + '"]'); if (el && at) el.scrollIntoView({ block: 'nearest' }); }, [at, open]);
  let i = -1;
  return <div className="eqp" ref={box}>
    <button type="button" id={id} ref={btn} className="eqp-btn" disabled={!!(ctl.frozen || ctl.viewOnly)} aria-haspopup="listbox" aria-expanded={open} onClick={() => open ? close() : setOpen(true)}>
      {cur ? <span translate="no" dir="auto">{ctl.optLabel(id)}</span> : <span>— اختار من القائمة —</span>}<ChevronDown className="ti" /></button>
    {open && <div className="eqp-pop">
      <div className="eqp-s"><Search className="ti" /><input autoFocus type="text" role="combobox" aria-expanded="true" aria-controls={id + '-list'} aria-label="ابحث بكل المعدات" placeholder={HINT[id]} value={q} onChange={e => { setQ(e.target.value); setAt(0); }} onKeyDown={key} />{q && <button type="button" aria-label="امسح البحث" onClick={() => setQ('')}><X className="ti" /></button>}</div>
      <div className="eqp-l" role="listbox" id={id + '-list'} ref={list}>
        {groups.map(g => <div key={g.t} role="group" aria-label={g.t}><div className="eqp-g"><span>{g.t}</span><bdi>{g.n}</bdi></div>
          {g.L.map(x => { i++; const k = i, [a, b] = x.t.split(' — '); return <button type="button" key={g.t + x.v} role="option" aria-selected={x.v === cur} data-at={k} className={'eqp-o' + (k === at ? ' at' : '') + (x.v === cur ? ' on' : '')} onPointerMove={() => { if (at !== k) setAt(k); }} onClick={() => pick(x)}><span translate="no" dir="ltr">{a}</span>{b && <small translate="no" dir="ltr">{b}</small>}</button>; })}
          {g.n > g.L.length && <div className="eqp-m">ظاهر أول {g.L.length}. اكتب بالبحث عشان توصل للباقي.</div>}</div>)}
        {!flat.length && <div className="eqp-m">ما في نتائج.</div>}
      </div>
      <div className="eqp-f">{q ? null : <span>كل اللائحة: <bdi>{total.toLocaleString('en-US')}</bdi></span>}<span>⚠ يعني لازم تراجع أرقامه مع الداتا شيت.</span></div>
    </div>}
  </div>;
}
