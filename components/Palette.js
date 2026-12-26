'use client';
import { useState, useEffect, useRef } from 'react';
import { Search, CornerDownLeft } from 'lucide-react';
import { cn } from '@/lib/cn';
import { tr } from '@/lib/i18n';

const norm = s => String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

/* quick search (Ctrl+K): projects, the steps of the open project and the main actions, all from the keyboard.
   items: { id, group, label, hint, icon, run, raw } — raw = user data that must not be translated */
export default function Palette({ items, onClose }) {
  const [q, setQ] = useState(''), [i, setI] = useState(0), list = useRef(null), back = useRef(null);
  useEffect(() => { back.current = document.activeElement; return () => { const b = back.current; if (b && b.focus && document.contains(b)) b.focus({ preventScroll: true }); }; }, []);
  const words = norm(q).split(/\s+/).filter(Boolean);
  const shown = items.filter(x => { const t = norm(x.label + ' ' + (x.hint || '') + ' ' + (x.keys || '') + (x.raw ? '' : ' ' + tr(x.label))); return words.every(w => t.includes(w)); }).slice(0, 60);
  const at = Math.min(i, Math.max(0, shown.length - 1));
  useEffect(() => { const el = list.current && list.current.querySelector('[aria-selected=true]'); if (el) el.scrollIntoView({ block: 'nearest' }); }, [at, q]);
  const run = x => { onClose(); x.run(); };
  const key = e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setI(shown.length ? (at + 1) % shown.length : 0); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setI(shown.length ? (at - 1 + shown.length) % shown.length : 0); }
    else if (e.key === 'Enter') { e.preventDefault(); if (shown[at]) run(shown[at]); }
    else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    else if (e.key === 'Tab') e.preventDefault();
  };
  return <div className="noprint fixed inset-0 z-[80] flex items-start justify-center bg-slate-950/45 p-3 pt-[12vh]" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div role="dialog" aria-modal="true" aria-label="بحث سريع" className="flex max-h-[62vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" onKeyDown={key}>
      <div className="flex items-center gap-3 border-b border-slate-200 px-4">
        <Search className="size-5 shrink-0 text-slate-400" />
        <input autoFocus value={q} onChange={e => { setQ(e.target.value); setI(0); }} role="combobox" aria-expanded="true" aria-controls="pal-list" aria-activedescendant={shown[at] ? 'pal-' + shown[at].id : undefined}
          placeholder="ابحث عن مشروع أو خطوة أو أمر…" className="pal-in h-14 w-full border-0 bg-transparent p-0 text-base shadow-none focus:shadow-none" />
      </div>
      <div ref={list} id="pal-list" role="listbox" className="overflow-auto p-2">
        {shown.map((x, n) => { const I = x.icon, head = !n || shown[n - 1].group !== x.group; return <div key={x.id}>
          {head && <div className="px-3 pb-1 pt-2 text-xs font-semibold text-slate-500">{x.group}</div>}
          <button id={'pal-' + x.id} role="option" aria-selected={n === at} tabIndex={-1} onMouseMove={() => { if (n !== at) setI(n); }} onClick={() => run(x)}
            className={cn('flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-start text-sm', n === at ? 'bg-brand-50 text-brand-900' : 'text-slate-700')}>
            {I && <I className={cn('size-4 shrink-0', n === at ? 'text-brand-600' : 'text-slate-400')} />}
            <span className="min-w-0 truncate font-semibold" translate={x.raw ? 'no' : undefined}>{x.label}</span>
            {x.hint && <span className="min-w-0 truncate text-xs text-slate-500" translate={x.raw ? 'no' : undefined}>{x.hint}</span>}
            {n === at && <CornerDownLeft className="ms-auto size-4 shrink-0 text-brand-600" />}
          </button></div>; })}
        {!shown.length && <div className="px-3 py-10 text-center text-sm text-slate-500">ما في نتيجة. جرّب اسم المشروع أو العميل.</div>}
      </div>
    </div>
  </div>;
}
