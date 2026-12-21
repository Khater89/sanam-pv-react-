'use client';
import { useEffect, useState } from 'react';
import { Eye, MapPin, Sun, Zap, BatteryCharging, ChevronLeft } from 'lucide-react';
import { CITIES, TYPE_INFO, BTYPES, fmt } from '@/lib/controller';

const SB = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ilmjdunufukrfbjwoyiz.supabase.co';
const KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY || 'sb_publishable_whv2zaT0zioCeqvnr141ag_MQvqiTMO';
const TONE = { blue: 'bg-blue-50 text-blue-700 ring-blue-200', violet: 'bg-violet-50 text-violet-700 ring-violet-200', green: 'bg-emerald-50 text-emerald-700 ring-emerald-200', orange: 'bg-orange-50 text-orange-700 ring-orange-200', slate: 'bg-slate-100 text-slate-600 ring-slate-200' };
const typeOf = t => TYPE_INFO[t] || [t || '—', 'slate'];
const cityOf = c => (c != null && c !== '' && CITIES[+c]) ? CITIES[+c][0] : null;
const btOf = b => (BTYPES.find(x => x[0] === b) || [])[1] || null;
const size = kw => +kw >= 1000 ? fmt(kw / 1000, 2) + ' MWp' : fmt(kw, 1) + ' kWp';

/* the visitor's list: every project with a design, biggest first, filter by system type, click → the read-only design with all its drawings and calculations */
export default function Folio({ token }) {
  const [st, setSt] = useState({ load: true }), [t, setT] = useState('');
  useEffect(() => {
    fetch(SB + '/rest/v1/rpc/shared_portfolio', { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ t: token }) })
      .then(r => r.json().then(j => { if (!r.ok) throw new Error(j && j.message || 'HTTP ' + r.status); return j; }))
      .then(j => setSt(j && j.projects ? { P: j.projects } : { err: 'الرابط مش صالح أو انلغى.' }))
      .catch(e => setSt({ err: 'ما قدرت أفتح المشاريع: ' + e.message }));
  }, [token]);
  const P = st.P || [], rows = P.filter(p => !t || p.system_type === t);
  const kwp = P.reduce((a, p) => a + (+p.kwp || 0), 0), types = [...new Set(P.map(p => p.system_type))];
  return <div className="min-h-screen bg-slate-50" dir="rtl">
    <header className="sticky top-0 z-40 flex h-14 items-center gap-3 bg-navy px-4 text-white">
      <img src="/logo.png" alt="" className="h-8 w-auto" />
      <span className="text-[17px] font-extrabold tracking-tight">Sanam PV</span>
      <span className="flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-bold text-amber-100 ring-1 ring-amber-300/40"><Eye className="size-3.5" />عرض فقط</span>
    </header>
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
      {st.load ? <div className="mt-16 text-center text-slate-500">جاري فتح المشاريع…</div> : null}
      {st.err ? <div className="mx-auto mt-16 max-w-md rounded-xl bg-white p-8 text-center text-slate-600 shadow">{st.err}</div> : null}
      {st.P ? <>
        <div><h1 className="text-2xl font-extrabold tracking-tight text-slate-900">مشاريع التصميم</h1>
          <p className="text-sm text-slate-500">اكبس على أي مشروع لتشوف رسوماته (2D و 3D والمخطط الكهربائي) وكل حساباته: المحاكاة، الـ Strings، الكوابل والحمايات، والإنتاج.</p></div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="عدد المشاريع" v={P.length} />
          <Stat label="مجموع القدرة" v={size(kwp)} />
          <Stat label="أكبر مشروع" v={P.length ? size(Math.max(...P.map(p => +p.kwp || 0))) : '—'} />
          <Stat label="أنواع الأنظمة" v={types.length} />
        </div>
        {types.length > 1 ? <div className="flex flex-wrap gap-1.5">{[''].concat(types).map(k => <button key={k || 'all'} onClick={() => setT(k)}
          className={'cursor-pointer rounded-full border px-3 py-1 text-[13px] ' + (t === k ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-brand-500')}>
          {k ? typeOf(k)[0] + ' (' + P.filter(p => p.system_type === k).length + ')' : 'الكل (' + P.length + ')'}</button>)}</div> : null}
        {!P.length ? <div className="rounded-xl bg-white p-8 text-center text-slate-500 shadow-sm">ما في مشاريع معروضة لهلأ.</div> : null}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{rows.map(p => { const ty = typeOf(p.system_type), c = cityOf(p.city), b = btOf(p.btype);
          return <a key={p.id} href={'/view/all/' + token + '/' + p.id} className="group flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-500 hover:shadow-lg">
            <div className="flex items-start justify-between gap-2">
              <div className="font-bold leading-snug text-slate-900" translate="no">{p.name}</div>
              <span className={'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ' + (TONE[ty[1]] || TONE.slate)}>{ty[0]}</span></div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-700">
              <span className="inline-flex items-center gap-1"><Sun className="size-4 text-amber-500" /><b dir="ltr">{size(p.kwp)}</b></span>
              {+p.kwac ? <span className="inline-flex items-center gap-1"><Zap className="size-4 text-sky-500" /><span dir="ltr">{fmt(p.kwac, 1)} kW AC</span></span> : null}
              {+p.battery_kwh ? <span className="inline-flex items-center gap-1"><BatteryCharging className="size-4 text-emerald-500" /><span dir="ltr">{fmt(p.battery_kwh, 1)} kWh</span></span> : null}</div>
            <div className="flex flex-wrap gap-x-3 text-xs text-slate-500">
              {b ? <span>{b}</span> : null}{p.mount ? <span>{p.mount === 'ground' ? 'أرضي' : 'على السطح'}</span> : null}
              {c ? <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{c}</span> : null}</div>
            <div className="mt-auto flex items-center gap-1 text-sm font-semibold text-brand-600">افتح التصميم والحسابات<ChevronLeft className="size-4 transition group-hover:-translate-x-0.5" /></div>
          </a>; })}</div>
      </> : null}
    </main>
  </div>;
}
function Stat({ label, v }) { return <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="text-xs text-slate-500">{label}</div><div className="mt-1 text-xl font-extrabold text-slate-900" dir="ltr" style={{ textAlign: 'right' }}>{v}</div></div>; }
