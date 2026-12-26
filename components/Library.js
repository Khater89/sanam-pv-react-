'use client';
import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Search, X, Plus, Check, ExternalLink, Library as LibIcon } from 'lucide-react';
import { Button, Input, NativeSelect } from './ui-kit';
import { fmt } from '@/lib/controller';
import { loadLibrary, searchLibrary, inDB, addFromLibrary, libVal, LIB_TITLE } from '@/lib/library';

const MAX = 150, KIND = { grid: 'مربوط', hybrid: 'هجين' };
const HEAD = { modules: ['الماركة', 'الموديل', 'Pmax W', 'Vmp V', 'Imp A', 'Voc V', 'Isc A', 'γPmax', 'المقاس m', 'وجهين'], inverters: ['الماركة', 'الموديل', 'النوع', 'الطور', 'AC kW', 'Vmax DC', 'مدى MPPT V', 'MPPT', 'Imax/MPPT', 'Isc/MPPT', 'داتا شيت'],
  batteries: ['الماركة', 'الموديل', 'الكيمياء', 'الجهد V', 'السعة kWh', 'المتاح kWh', 'شحن A', 'DoD %', 'دورات', 'داتا شيت'] };
const L = x => <span dir="ltr">{x}</span>;
const DS = r => <a key="d" href={r.datasheet_url} target="_blank" rel="noreferrer" aria-label="داتا شيت" className="inline-flex text-brand-600"><ExternalLink className="size-4" /></a>;
const nz = (x, d) => x == null ? '—' : fmt(x, d);
const cells = (t, r) => t === 'batteries' ? [r.brand, <b key="m">{L(r.model)}</b>, r.chemistry, fmt(r.voltage_nom, 1), fmt(r.capacity_kwh, 2), nz(r.usable_kwh ?? (r.dod_pct ? r.capacity_kwh * r.dod_pct / 100 : null), 2), nz(r.max_charge_a, 0), nz(r.dod_pct, 0), nz(r.cycles, 0), DS(r)] : t === 'modules'
  ? [r.brand, <b key="m">{L(r.model)}</b>, fmt(r.pmax_w, 0), fmt(r.vmp, 2), fmt(r.imp, 2), fmt(r.voc, 2), fmt(r.isc, 2), fmt(r.gamma_p, 3), L(fmt(r.length_m, 3) + ' × ' + fmt(r.width_m, 3)), r.bifacial ? '✓' : '']
  : [r.brand, <b key="m">{L(r.model)}</b>, KIND[r.kind] || r.kind, r.phase === '1ph' ? '1 فاز' : '3 فاز', fmt(r.pac_kw, 2), fmt(r.vmax_dc, 0), L(r.vmpp_min + '–' + r.vmpp_max), r.n_mppt, fmt(r.imax_mppt, 1), fmt(r.isc_mppt, 1),
    DS(r)];

/* onPick(value): the item's value for the selection list (the database row when the user already has it, else the library's); without it the item is added to the database */
export default function Library({ ctl, t, onPick, onClose }) {
  const [rows, setRows] = useState(null), [err, setErr] = useState(''), [f, setF] = useState({}), [busy, setBusy] = useState(null);
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  useEffect(() => { let on = true; loadLibrary(t).then(r => { if (on) setRows(r); }).catch(e => { if (on) setErr('ما قدرت أفتح المكتبة: ' + e.message); }); return () => { on = false; }; }, [t]);
  useEffect(() => { const k = e => { if (e.key === 'Escape') onClose(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  const brands = useMemo(() => [...new Set((rows || []).map(r => r.brand))].sort((a, b) => a.localeCompare(b)), [rows]);
  const list = useMemo(() => rows ? searchLibrary(t, rows, f) : [], [rows, f, t]);
  const act = async r => { if (busy) return; if (onPick) { const have = inDB(ctl.DB[t], r), v = have ? 'd:' + have.id : libVal(r); if (!have) ctl.eq[v] = r; onPick(v); onClose(); return; } setBusy(r); setErr('');
    try { await addFromLibrary(ctl, t, r); } catch (e) { setErr('خطأ: ' + e.message); } finally { setBusy(null); } };
  const unit = t === 'modules' ? 'W' : t === 'batteries' ? 'kWh' : 'kW';
  return createPortal(<div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-2 sm:p-6" onClick={onClose}>
    <div role="dialog" aria-modal="true" aria-label={LIB_TITLE[t]} className="flex h-full max-h-[860px] w-full max-w-6xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl" onClick={e => e.stopPropagation()}>
      <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3"><LibIcon className="size-5 text-brand-600" /><div className="text-lg font-bold text-slate-900">{LIB_TITLE[t]}</div>
        <span className="text-xs text-slate-500">{rows ? fmt(list.length, 0) + ' من ' + fmt(rows.length, 0) : ''}</span><Button variant="ghost" size="icon" className="ms-auto" aria-label="إغلاق" onClick={onClose}><X /></Button></div>
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/50 p-3">
        <div className="relative min-w-52 flex-1"><Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /><Input autoFocus className="ps-9" placeholder="ماركة، موديل أو قدرة" value={f.q || ''} onChange={e => set('q', e.target.value)} /></div>
        <NativeSelect className="w-44" aria-label="الماركة" value={f.brand || ''} onChange={e => set('brand', e.target.value)}><option value="">كل الماركات</option>{brands.map(b => <option key={b}>{b}</option>)}</NativeSelect>
        <Input type="number" className="w-24" dir="ltr" placeholder={'من ' + unit} value={f.lo || ''} onChange={e => set('lo', e.target.value)} /><Input type="number" className="w-24" dir="ltr" placeholder={'لحد ' + unit} value={f.hi || ''} onChange={e => set('hi', e.target.value)} />
        {t === 'inverters' && <><NativeSelect className="w-28" aria-label="النوع" value={f.kind || ''} onChange={e => set('kind', e.target.value)}><option value="">كل الأنواع</option><option value="grid">مربوط</option><option value="hybrid">هجين</option></NativeSelect>
          <NativeSelect className="w-28" aria-label="الطور" value={f.phase || ''} onChange={e => set('phase', e.target.value)}><option value="">كل الأطوار</option><option value="1ph">1 فاز</option><option value="3ph">3 فاز</option></NativeSelect></>}
        {t === 'batteries' && <NativeSelect className="w-40" aria-label="النوع" value={f.bat || ''} onChange={e => set('bat', e.target.value)}><option value="">كل الأنواع</option><option value="lv">ليثيوم 24–48V</option><option value="hv">ليثيوم جهد عالي</option><option value="lead">رصاص (GEL / AGM / OPzV)</option></NativeSelect>}
        {t === 'batteries' && <NativeSelect className="w-40" aria-label="الترتيب" value={f.sort || ''} onChange={e => set('sort', e.target.value)}><option value="">ترتيب: الماركة</option><option value="v">ترتيب: الجهد</option><option value="k">ترتيب: السعة</option></NativeSelect>}
      </div>
      {err && <div role="alert" className="border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{err}</div>}
      <div className="flex-1 overflow-auto">
        {!rows && !err && <div className="py-12 text-center text-sm text-slate-500">جاري فتح المكتبة…</div>}
        {rows && <table className="fn-table w-full text-[13px]"><thead className="sticky top-0 z-10"><tr><th />{HEAD[t].map((h, i) => <th key={h} className={i ? '' : 'max-sm:hidden'}>{h}</th>)}</tr></thead>
          <tbody>{list.slice(0, MAX).map(r => { const have = inDB(ctl.DB[t], r); return <tr key={r.brand + r.model}>
            <td className="whitespace-nowrap">{have && !onPick ? <span className="inline-flex items-center gap-1 text-xs text-emerald-600"><Check className="size-4" />عندك</span>
              : <Button size="sm" variant="outline" disabled={!!busy} onClick={() => act(r)}>{onPick ? <Check /> : <Plus />}{busy === r ? '…' : onPick ? 'اختار' : 'أضف'}</Button>}</td>
            {cells(t, r).map((c, i) => <td key={i} className={'whitespace-nowrap' + (i ? '' : ' max-sm:hidden')}>{c}{i === 1 && <div className="text-xs text-slate-500 sm:hidden">{r.brand}</div>}</td>)}</tr>; })}</tbody></table>}
        {rows && !list.length && <div className="py-12 text-center text-sm text-slate-500">ما في نتائج.</div>}
        {list.length > MAX && <div className="py-3 text-center text-xs text-slate-500">ظاهر أول {MAX} نتيجة. ضيّق البحث عشان تشوف الباقي.</div>}
      </div>
      <div className="border-t border-slate-200 px-4 py-2 text-xs text-slate-500">{t === 'modules' ? 'المصدر: قائمة CEC (كاليفورنيا) من برنامج SAM. المقاس محسوب من المساحة.' : 'المصدر: الداتا شيت، والرابط جنب كل موديل.'} {onPick ? 'كل اللي هون داخل بلائحة الاختيار وبالتصميم التلقائي، بدون ما تضيفه.' : 'التصميم التلقائي بيختار من كل المكتبة. أضف الموديل لقاعدتك إذا بدك تحطله سعر أو تعدّل أرقامه.'}</div>
    </div>
  </div>, document.body);
}

const T = { modP: 'modules', invP: 'inverters', batP: 'batteries' };
/* button under the module / inverter / battery picker of the design page */
export function LibraryPick({ ctl, id }) {
  const [open, setOpen] = useState(false); if (!T[id] || ctl.viewOnly || ctl.frozen) return null;
  return <><button type="button" className="b" style={{ margin: '6px 0' }} onClick={() => setOpen(true)}>بحث متقدم بالمواصفات</button>
    {open && <Library ctl={ctl} t={T[id]} onPick={v => ctl.input(id, v)} onClose={() => setOpen(false)} />}</>;
}
