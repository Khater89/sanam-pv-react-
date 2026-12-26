'use client';
import { useState, useEffect, useRef } from 'react';
import { LayoutDashboard, FolderKanban, Plus, Database, Search, LogIn, User, Sun, Zap, BatteryCharging, Gauge, ChevronLeft, ChevronRight, Droplets, Trash2, Filter, Save, Copy, Download, Upload, Printer, Check, MapPin, Undo2, Link2, Eye, EyeOff, LinkIcon, MoreHorizontal, Languages, PanelRightClose, PanelRightOpen, ListOrdered, Play, Cloud, CloudOff, House, Sprout, Sparkles } from 'lucide-react';
import * as DM from '@radix-ui/react-dropdown-menu';
import { fmt, CITIES, STATUS, statusOf, TYPE_INFO, BTYPES } from '@/lib/controller';
import { Button, Card, CardHeader, CardTitle, CardContent, Badge, Input, NativeSelect, Table } from './ui-kit';
import { readFile } from './ui';
import { noEmoji } from './Ti';
import { MECHS, MechRules } from './Pages';
import J from '@/lib/engine/jo-rules';
import { cn } from '@/lib/cn';
import { getLang, setLang } from '@/lib/i18n';

const go = (ctl, v) => { ctl.view = v; if (v === 'saved' || v === 'home') { if (ctl.sess) ctl.projList(); } ctl.emit(); };
const cityName = c => (c != null && c !== '' && CITIES[+c]) ? CITIES[+c][0] : '—';
const dateAr = d => d ? new Date(d).toLocaleDateString('en-GB') : '—';
export function TypeBadge({ t }) { const i = TYPE_INFO[t]; return i ? <Badge tone={i[1]}>{i[0]}</Badge> : null; }
export function StatusBadge({ s }) { const i = STATUS[s] || STATUS.draft; return <Badge tone={i[1]} dot>{i[0]}</Badge>; }

/* ---------- app frame: icon rail (desktop) / bottom bar (phone), and the project's steps beside the page ---------- */
const NAV = [['home', 'الرئيسية', LayoutDashboard], ['saved', 'المشاريع', FolderKanban], ['db', 'المعدات', Database]];
const navOn = (cur, k) => cur === k || (k === 'saved' && cur === 'work');
const who = ctl => ctl.sess ? ((ctl.sess.user && ctl.sess.user.email) || ctl.sess.email || 'مسجّل') : 'غير مسجّل';
const useLang = () => { const [lg, setLg] = useState('ar'); useEffect(() => setLg(getLang()), []); return lg; };
const flipLang = () => setLang(getLang() === 'en' ? 'ar' : 'en');

export function Rail({ ctl, onSearch }) {
  const lg = useLang(), item = 'flex w-full flex-col items-center gap-1 rounded-xl py-2.5 text-[11px] font-semibold transition-colors cursor-pointer';
  return <aside className="fn-shell-chrome noprint sticky top-0 z-40 hidden h-screen w-[84px] shrink-0 flex-col items-center gap-1 bg-navy p-2 text-white lg:flex">
    <button className="mb-2 mt-1 grid h-14 w-full place-items-center rounded-xl bg-white cursor-pointer" title="Sanam PV" aria-label="Sanam PV" onClick={() => go(ctl, 'home')}><img src="/logo.png" alt="" className="w-14" /></button>
    <button className={cn(item, 'bg-amber-400 text-navy hover:bg-amber-300')} onClick={() => go(ctl, 'new')}><Plus className="size-5" />مشروع جديد</button>
    <nav className="mt-2 flex w-full flex-col gap-1">
      {NAV.map(([k, t, I]) => <button key={k} aria-current={navOn(ctl.view, k) ? 'page' : undefined} onClick={() => go(ctl, k)} className={cn(item, navOn(ctl.view, k) ? 'bg-white/15 text-white' : 'text-white/75 hover:bg-white/10 hover:text-white')}><I className="size-5" />{t}</button>)}
      <button className={cn(item, 'text-white/75 hover:bg-white/10 hover:text-white')} title="بحث سريع (Ctrl+K)" onClick={onSearch}><Search className="size-5" />بحث<kbd className="rounded bg-white/10 px-1.5 font-sans text-[10px] font-medium" dir="ltr" translate="no">Ctrl K</kbd></button>
      <button className={cn(item, 'text-white/75 hover:bg-white/10 hover:text-white')} title="المساعد الذكي للتصميم" onClick={() => window.dispatchEvent(new Event('sanam:assistant'))}><Sparkles className="size-5 text-amber-400" />المساعد</button>
    </nav>
    <div className="mt-auto flex w-full flex-col items-center gap-1">
      <button translate="no" title="Language / اللغة" className={cn(item, 'text-white/75 hover:bg-white/10 hover:text-white')} onClick={flipLang}><Languages className="size-5" />{lg === 'en' ? 'عربي' : 'English'}</button>
      <button className={cn(item, 'text-white/75 hover:bg-white/10 hover:text-white')} title={who(ctl)} onClick={() => go(ctl, ctl.sess ? 'db' : 'home')}><span className={cn('grid size-6 place-items-center rounded-full', ctl.sess ? 'bg-brand-400 text-navy' : 'bg-white/15')}><User className="size-3.5" /></span>{ctl.sess ? 'حسابي' : 'دخول'}</button>
    </div>
  </aside>;
}

/* phone and tablet: logo + language on top (outside a project), the main pages at the bottom under the thumb */
export function MobileTop({ ctl }) {
  const lg = useLang(); if (ctl.view === 'work') return null;
  return <header className="fn-shell-chrome noprint flex h-14 items-center gap-2.5 border-b border-slate-200 bg-white px-4 lg:hidden">
    <img src="/logo.png" alt="" className="h-8 w-auto" /><span className="text-[17px] font-bold text-navy" translate="no">Sanam PV</span>
    <button translate="no" title="Language / اللغة" onClick={flipLang} className="ms-auto inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100"><Languages className="size-4" />{lg === 'en' ? 'عربي' : 'English'}</button>
  </header>;
}
export function BottomBar({ ctl, onSearch }) {
  const b = 'flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer', B = ([k, t, I]) => <button key={k} aria-current={navOn(ctl.view, k) ? 'page' : undefined} onClick={() => go(ctl, k)} className={cn(b, navOn(ctl.view, k) ? 'text-brand-700' : 'text-slate-500')}><I className="size-5" />{t}</button>;
  return <nav className="fn-shell-chrome noprint bottom-bar fixed inset-x-0 bottom-0 z-50 flex border-t border-slate-200 bg-white lg:hidden">
    {NAV.slice(0, 2).map(B)}
    <button aria-label="مشروع جديد" onClick={() => go(ctl, 'new')} className={b}><span className="grid h-9 w-12 place-items-center rounded-xl bg-amber-400 text-navy"><Plus className="size-5" /></span></button>
    {NAV.slice(2).map(B)}
    <button className={cn(b, 'text-slate-500')} onClick={onSearch}><Search className="size-5" />بحث</button>
  </nav>;
}

/* top bar of a read-only link (/view/<token>): no menu, no new project, only the language switch and a clear "view only" note */
export function ViewBar({ ctl }) {
  const lg = useLang();
  return (
    <header className="fn-shell-chrome noprint z-40 flex h-14 items-center gap-3 bg-navy px-4 text-white">
      <span className="grid h-9 place-items-center rounded-lg bg-white px-1.5"><img src="/logo.png" alt="" className="h-6 w-auto" /></span>
      <span className="whitespace-nowrap text-[17px] font-bold" translate="no">Sanam PV</span>
      <span className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/15 px-3 py-1 text-xs font-semibold"><Eye className="size-3.5" />عرض فقط</span>
      {ctl.folio ? <a href={'/view/all/' + ctl.folio} className="flex items-center gap-1 whitespace-nowrap rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/20"><ChevronRight className="size-3.5 ltr:rotate-180" />كل المشاريع</a> : null}
      <span className="hidden text-xs text-white/75 xl:inline">بتقدر تتنقل بين التبويبات وتشوف الرسومات والنتائج، وأي تغيير ما بينحفظ.</span>
      <button translate="no" title="Language / اللغة" onClick={flipLang} className="ms-auto inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-white hover:bg-white/10"><Languages className="size-4" />{lg === 'en' ? 'عربي' : 'EN'}</button>
    </header>
  );
}

/* ---------- the project's steps: a string of PV modules, wired in order. A finished step is a lit module. ---------- */
export const STEPS = [['1', 'المشروع والموقع'], ['2', 'الاتجاه والرسم'], ['5', 'الاستهلاك والتعرفة'], ['3', 'النظام والـ Strings'], ['4', 'الخسائر'], ['6', 'المحاكاة والتقرير'], ['8', 'التصميم الكلي'], ['9', 'عرض السعر'], ['10', 'تقرير التنفيذ']];
/* the steps in two groups: designing the system, then what goes out of it (drawings, quotation, site report) */
const STEP_GROUPS = [['التصميم الهندسي', ['1', '2', '5', '3', '4', '6']], ['التسليم للعميل والموقع', ['8', '9', '10']]];
const stepNo = k => STEPS.findIndex(x => x[0] === k) + 1;
const stepsOf = ctl => STEPS.filter(([k]) => !(ctl.viewOnly && k === '9'));
const curStep = ctl => ctl.page === '7' ? '1' : ctl.page;
function Cell({ n, on, done, bad }) { return <span className={cn('pv-cell', done && 'lit', on && 'on', bad && 'bad')}>{n}</span>; }

/* the cards of the open page, to jump to one of them (the report and the system pages are long) */
function useSections(ctl) {
  const [s, setS] = useState([]);
  useEffect(() => {
    let t = 0; const root = document.querySelector('.fn-main'); if (!root) return;
    const read = () => { const L = [...root.querySelectorAll('.page.on .card > h2')].filter(h => h.offsetParent).map(h => { const c = h.cloneNode(true); c.querySelectorAll('small,.h,button').forEach(x => x.remove()); return noEmoji(c.textContent.trim()).trim(); }).filter(Boolean);
      setS(o => o.join('|') === L.join('|') ? o : L); };
    const later = () => { clearTimeout(t); t = setTimeout(read, 150); };
    read(); const mo = new MutationObserver(later); mo.observe(root, { childList: true, subtree: true }); return () => { clearTimeout(t); mo.disconnect(); };
  }, [ctl]);
  return s;
}
const toSection = i => { const h = [...document.querySelectorAll('.page.on .card > h2')].filter(x => x.offsetParent && noEmoji(x.textContent.trim()))[i]; if (h) h.parentElement.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); };

const specs = ctl => { const bn = ctl.batNet(), one = ctl.isOff() ? ctl.f.iPh === '1ph' : ctl.subPh() === '1ph'; return [
  ['قدرة الألواح', ctl.kwpNow() ? fmt(ctl.kwpNow(), 2) + ' kWp' : '—'], ['الانفيرتر', ctl.num('iP') ? fmt((ctl.num('nInv') || 1) * ctl.num('iP'), 2) + ' kW' : '—'],
  ...(ctl.hasBat() ? [['البطاريات', bn && ctl.num('bN') ? fmt(bn.net, 1) + ' / ' + fmt(bn.nom, 1) + ' kWh' : '—']] : []), ['الطور', one ? 'سنغل فيز' : '3 فاز'], ['الموقع', cityName(ctl.f.city)]]; };
const ltr = v => /^[\d—]/.test(v) && !/[\u0600-\u06FF]/.test(v) ? 'ltr' : undefined;

export function StepPanel({ ctl }) {
  const [min, setMin] = useState(false), done = ctl.steps(), cur = curStep(ctl), secs = useSections(ctl), ks = stepsOf(ctl).map(x => x[0]);
  useEffect(() => { try { setMin(localStorage.getItem('sanam:panel') === 'min'); } catch (e) { } }, []);
  const flip = () => { const m = !min; setMin(m); try { localStorage.setItem('sanam:panel', m ? 'min' : ''); } catch (e) { } };
  return <aside className={cn('fn-shell-chrome noprint sticky top-0 hidden h-screen shrink-0 flex-col border-e border-slate-200 bg-white py-4 lg:flex', min ? 'w-[68px] items-center px-2' : 'w-[252px] px-3')}>
    <div className={cn('mb-3 flex items-center', min ? 'justify-center' : 'justify-between ps-2')}>
      {!min && <span className="text-sm font-bold text-slate-900">خطوات المشروع</span>}
      <button className="grid size-8 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-100" aria-expanded={!min} title={min ? 'وسّع الخطوات' : 'صغّر الخطوات'} aria-label={min ? 'وسّع الخطوات' : 'صغّر الخطوات'} onClick={flip}>{min ? <PanelRightOpen className="size-[18px] ltr:-scale-x-100" /> : <PanelRightClose className="size-[18px] ltr:-scale-x-100" />}</button>
    </div>
    <nav aria-label="خطوات المشروع" className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-3 [scrollbar-width:thin]">{STEP_GROUPS.map(([g, all], gi) => <div key={g} className={gi ? 'mt-4' : ''}>
      {!min && <div className="mb-1 px-2 text-xs font-medium text-slate-500">{g}</div>}
      <ol className="pv-string">{all.filter(k => ks.includes(k)).map(k => { const t = STEPS[stepNo(k) - 1][1], on = cur === k; return <li key={k} className={done[k] ? 'lit' : ''}>
        <button aria-current={on ? 'step' : undefined} title={done[k] ? t + ' ✓ مكتمل' : t} onClick={() => ctl.go(k)} className={cn('pv-step', on && 'on', min && 'min')}>
          <Cell n={stepNo(k)} on={on} done={done[k]} bad={k === '3' && ctl.sysOk === 'x'} />{!min && <span className="min-w-0 flex-1 truncate">{t}</span>}</button>
        {on && !min && secs.length > 1 && <ul className="pv-secs">{secs.map((s, i) => <li key={i}><button onClick={() => toSection(i)} title={s}>{s}</button></li>)}</ul>}
      </li>; })}</ol></div>)}</nav>
    {!min && <dl className="mb-0 mt-0 shrink-0 border-t border-slate-200 px-2 pt-3 text-[13px]">{specs(ctl).map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-2 py-[3px]" title={k === 'البطاريات' ? 'صافي / اسمي' : undefined}><dt className="text-slate-500">{k}</dt><dd className="m-0 truncate font-semibold tabular-nums text-slate-900" dir={ltr(v)}>{v}</dd></div>)}</dl>}
  </aside>;
}

/* previous / next step at the end of every page */
export function StepFoot({ ctl }) {
  const L = stepsOf(ctl), i = L.findIndex(x => x[0] === curStep(ctl)), p = L[i - 1], n = L[i + 1];
  return <div className="fn-shell-chrome noprint mt-2 flex items-center justify-between gap-3 border-t border-slate-200 py-5">
    {p ? <Button variant="ghost" onClick={() => ctl.go(p[0])}><ChevronRight className="ltr:rotate-180" />{p[1]}</Button> : <span />}
    {n ? <Button variant="dark" size="lg" onClick={() => ctl.go(n[0])}>{n[1]}<ChevronLeft className="ltr:rotate-180" /></Button> : <span />}
  </div>;
}

/* everything the quick search can open or run */
export function paletteItems(ctl) {
  const work = ctl.view === 'work', out = [];
  if (work) { out.push(...stepsOf(ctl).map(([k, t]) => ({ id: 's' + k, group: 'خطوات المشروع', label: t, hint: String(stepNo(k)), icon: ListOrdered, run: () => ctl.go(k) })),
    { id: 'a-or', group: 'أوامر المشروع', label: 'أفضل تصميم', keys: 'optimizer best', icon: Gauge, run: () => ctl.orOpen() },
    { id: 'a-run', group: 'أوامر المشروع', label: 'شغّل المحاكاة', keys: 'run simulation', icon: Play, run: () => { ctl.go('6'); ctl.run(); } },
    { id: 'a-save', group: 'أوامر المشروع', label: 'حفظ', keys: 'save', icon: Save, run: () => ctl.projSave(false) },
    { id: 'a-pdf', group: 'أوامر المشروع', label: 'تقرير PDF', keys: 'print طباعة', icon: Printer, run: () => ctl.printReport() }); }
  out.push({ id: 'g-new', group: 'انتقال', label: 'مشروع جديد', keys: 'new', icon: Plus, run: () => go(ctl, 'new') }, ...NAV.map(([k, t, I]) => ({ id: 'g-' + k, group: 'انتقال', label: t, icon: I, run: () => go(ctl, k) })));
  if (ctl.sess) out.push(...ctl.PJ.map(p => ({ id: 'p' + p.id, group: 'المشاريع', label: p.name || '#' + p.id, hint: [p.client, p.kwp ? fmt(p.kwp, 2) + ' kWp' : '', '#' + p.id].filter(Boolean).join('  '), icon: FolderKanban, raw: true, run: () => ctl.projOpen(p.id) })));
  return out;
}

/* ---------- login card (used when there is no session) ---------- */
function LoginCard({ ctl }) {
  const [e, setE] = useState(''), [p, setP] = useState('');
  return <Card className="mx-auto max-w-md"><CardHeader><CardTitle className="flex items-center gap-2"><LogIn className="size-4" />سجّل دخول عشان تشوف مشاريعك</CardTitle></CardHeader>
    <CardContent className="space-y-3">
      <div><label className="mb-1 block text-xs font-semibold text-slate-600">الإيميل</label><Input type="email" dir="ltr" value={e} onChange={x => setE(x.target.value)} /></div>
      <div><label className="mb-1 block text-xs font-semibold text-slate-600">كلمة السر</label><Input type="password" dir="ltr" value={p} onChange={x => setP(x.target.value)} onKeyDown={x => { if (x.key === 'Enter') ctl.login(e, p); }} /></div>
      <div className="flex items-center justify-between"><span className="text-xs text-slate-500" dangerouslySetInnerHTML={{ __html: ctl.out.lgMsg || '' }} /><Button onClick={() => ctl.login(e, p)}><LogIn />دخول</Button></div>
    </CardContent></Card>;
}

/* ---------- projects table (work-order list style) ---------- */
function ProjectsTable({ ctl, rows, compact }) {
  if (!rows.length) return <div className="px-5 py-12 text-center text-sm text-slate-500">ما في مشاريع بهالفلتر.</div>;
  return <Table>
    <thead><tr><th>المشروع</th><th className="max-sm:hidden">الحالة</th><th className="max-sm:hidden">النوع</th><th className="n">kWp</th>{!compact && <th className="n max-lg:hidden">AC kW</th>}{!compact && <th className="n max-lg:hidden">بطارية kWh</th>}<th className="max-md:hidden">الموقع</th><th className="max-md:hidden">آخر تعديل</th><th /></tr></thead>
    <tbody>{rows.map(pj => <tr key={pj.id} onClick={() => ctl.projOpen(pj.id)}>
      <td><div className="font-bold text-slate-900" translate="no">{pj.name}</div><div className="text-xs text-slate-500" translate="no">{pj.client || '—'} · #{pj.id}</div><div className="mt-1.5 flex flex-wrap gap-1 sm:hidden"><StatusBadge s={statusOf(pj)} /><TypeBadge t={pj.system_type} /></div></td>
      <td className="max-sm:hidden"><StatusBadge s={statusOf(pj)} /></td><td className="max-sm:hidden"><TypeBadge t={pj.system_type} /></td>
      <td className="n font-semibold text-slate-800">{pj.kwp ? fmt(pj.kwp, 2) : '—'}</td>
      {!compact && <td className="n max-lg:hidden">{pj.kwac ? fmt(pj.kwac, 2) : '—'}</td>}{!compact && <td className="n max-lg:hidden">{pj.battery_kwh ? fmt(pj.battery_kwh, 1) : '—'}</td>}
      <td className="text-slate-600 max-md:hidden"><span className="inline-flex items-center gap-1"><MapPin className="size-3.5 text-slate-400" />{cityName(pj.city)}</span></td>
      <td className="text-slate-500 max-md:hidden"><bdi>{dateAr(pj.updated_at)}</bdi></td>
      <td className={compact ? 'w-20' : 'w-28'}><div className="flex justify-end gap-1">
        {!compact && (+pj.kwp > 0 ? <Button variant="ghost" size="icon" title={pj.in_portfolio === false ? 'مخفي من رابط كل المشاريع: اكبس عشان يبين' : 'ظاهر برابط كل المشاريع: اكبس عشان تخفيه'} onClick={e => { e.stopPropagation(); ctl.folioShow(pj.id, pj.in_portfolio === false); }}>{pj.in_portfolio === false ? <EyeOff className="text-slate-300" /> : <Eye className="text-emerald-600" />}</Button>
          : <span className="inline-grid size-9 place-items-center" title="ما فيه تصميم (0 kWp)، فما بيبين برابط كل المشاريع"><EyeOff className="size-4 text-slate-200" /></span>)}
        <Button variant="danger" size="icon" title="حذف" onClick={e => { e.stopPropagation(); if (confirm('حذف المشروع "' + pj.name + '" نهائياً؟')) ctl.projDelete(pj.id); }}><Trash2 /></Button></div></td>
    </tr>)}</tbody>
  </Table>;
}

/* ---------- dashboard ---------- */
const TCOL = { grid: 'bg-blue-600', hybrid: 'bg-violet-600', offgrid: 'bg-emerald-600', offgrid_nb: 'bg-orange-500' };
const bigP = kw => kw >= 1000 ? fmt(kw / 1000, 2) + ' MWp' : fmt(kw, 1) + ' kWp';
export function Dashboard({ ctl }) {
  const P = ctl.PJ, kwp = P.reduce((a, x) => a + (+x.kwp || 0), 0), bat = P.reduce((a, x) => a + (+x.battery_kwh || 0), 0), types = Object.keys(TYPE_INFO).filter(k => P.some(x => x.system_type === k)), last = P[0];
  if (!ctl.sess) return <div className="mx-auto max-w-md space-y-4 pt-6 lg:pt-16">
    <div className="text-center"><img src="/logo.png" alt="" className="mx-auto mb-4 w-28" /><h1 className="text-2xl font-bold text-slate-900">صمّم نظامك الشمسي من السطح لعرض السعر</h1></div>
    <LoginCard ctl={ctl} />
    <div className="flex items-center justify-between gap-3 rounded-xl bg-white px-5 py-3 text-sm text-slate-600 ring-1 ring-slate-200"><span>بتقدر تصمّم بدون حساب وتحفظ المشروع كملف.</span><Button variant="outline" onClick={() => go(ctl, 'new')}><Plus />مشروع جديد</Button></div></div>;
  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-[28px] font-bold leading-tight text-slate-900">مشاريعك</h1>
        <p className="mt-1 text-[15px] text-slate-600"><b className="text-slate-900">{P.length}</b> مشروع بقدرة <b className="text-slate-900" dir="ltr">{bigP(kwp)}</b>{bat ? <> وبطاريات <b className="text-slate-900" dir="ltr">{fmt(bat, 1)} kWh</b></> : null}</p></div>
      {last && <Button variant="dark" size="lg" className="max-w-full" onClick={() => ctl.projOpen(last.id)}><span className="shrink-0">كمّل على</span><span className="truncate" translate="no">{last.name}</span><ChevronLeft className="ltr:rotate-180" /></Button>}
    </div>
    <Card className="overflow-hidden">
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6">
        {Object.keys(STATUS).map(k => { const L = P.filter(x => statusOf(x) === k); return <div key={k} className="-mb-px -me-px min-h-32 border-b border-e border-slate-200 p-4">
          <button className="flex w-full cursor-pointer items-baseline justify-between gap-2 text-start hover:text-brand-700" onClick={() => { ctl.filterS = k; go(ctl, 'saved'); }}><span className="text-sm font-semibold text-slate-600">{STATUS[k][0]}</span><span className={cn('text-2xl font-bold tabular-nums', L.length ? 'text-slate-900' : 'text-slate-300')}>{L.length}</span></button>
          <div className="mt-3 flex flex-wrap gap-1">{L.map(x => <button key={x.id} translate="no" title={x.name + (x.kwp ? ' · ' + bigP(+x.kwp) : '')} aria-label={x.name} onClick={() => ctl.projOpen(x.id)} className={cn('pj-cell', +x.kwp > 0 ? TCOL[x.system_type] || 'bg-slate-500' : 'empty')} />)}</div></div>; })}
      </div>
      {types.length > 0 && <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600"><span>كل خلية مشروع، اكبس عليها لتفتحه.</span>{types.map(k => <span key={k} className="inline-flex items-center gap-1.5"><i className={cn('size-2.5 rounded-sm', TCOL[k])} />{TYPE_INFO[k][0]}</span>)}{P.some(x => !(+x.kwp > 0)) && <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm border border-slate-400" />بدون تصميم</span>}</div>}
    </Card>
    <Card className="overflow-hidden"><CardHeader><CardTitle>آخر المشاريع</CardTitle><Button variant="ghost" size="sm" onClick={() => { ctl.filterS = ''; go(ctl, 'saved'); }}>عرض الكل<ChevronLeft className="ltr:rotate-180" /></Button></CardHeader>
      <ProjectsTable ctl={ctl} rows={P.slice(0, 8)} compact /></Card>
  </div>;
}

/* ---------- projects list with filters ---------- */
export function ProjectsList({ ctl }) {
  const [q, setQ] = useState(ctl.searchQ || ''), [t, setT] = useState(''), [s, setS] = useState(ctl.filterS || '');
  useEffect(() => { if (ctl.sess) ctl.folioGet(); }, [ctl, ctl.sess]);
  const shown = ctl.PJ.filter(pj => +pj.kwp > 0 && pj.in_portfolio !== false).length;
  const rows = ctl.PJ.filter(pj => (!q || ((pj.name || '') + ' ' + (pj.client || '') + ' ' + pj.id).toLowerCase().includes(q.toLowerCase())) && (!t || pj.system_type === t) && (!s || statusOf(pj) === s));
  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-bold text-slate-900">المشاريع</h1><p className="text-sm text-slate-500">{ctl.PJ.length} مشروع محفوظ.</p></div>
      <div className="flex flex-wrap items-center gap-2">
        {ctl.sess && <Button variant="outline" title="رابط واحد لكل المشاريع اللي فيها تصميم: بيفتح بدون كلمة سر، كل مشروع برسوماته وحساباته، وما حدا بيقدر يعدّل. اسم العميل وعرض السعر ما بيبينوا." onClick={() => ctl.folioMake()}><Link2 />{ctl.folioTok ? 'انسخ رابط كل المشاريع' : 'رابط كل المشاريع'}</Button>}
        <label className="m-0 inline-flex"><span className={cn('inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer')}><Upload className="size-4" />فتح ملف JSON</span>
          <input type="file" accept=".json" className="hidden" onChange={async e => { const f = e.target.files[0]; if (f) { ctl.openJSON(await readFile(f)); ctl.view = 'work'; ctl.emit(); } e.target.value = ''; }} /></label>
</div>
    </div>
    {ctl.sess && ctl.folioTok ? <div className="flex flex-wrap items-center gap-2 rounded-lg bg-emerald-50 px-4 py-2 text-xs text-emerald-800 ring-1 ring-emerald-200">
      <LinkIcon className="size-3.5" /><span>رابط كل المشاريع شغّال ({shown} مشروع ظاهر). المشاريع اللي بدون تصميم ما بتبين، وبتقدر تخفي أي مشروع من عين 👁 بالجدول.</span>
      <a className="font-mono underline" dir="ltr" href={ctl.folioUrl(ctl.folioTok)} target="_blank" rel="noreferrer">{ctl.folioUrl(ctl.folioTok)}</a>
      <button className="ms-auto cursor-pointer text-red-700 underline" onClick={() => { if (confirm('إلغاء رابط كل المشاريع؟ اللي معه الرابط ما عاد بيقدر يفتحه.')) ctl.folioStop(); }}>إلغاء الرابط</button></div> : null}
    {!ctl.sess ? <LoginCard ctl={ctl} /> : <Card>
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-3">
        <div className="relative min-w-60 flex-1"><Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /><Input className="ps-9" placeholder="بحث بالاسم أو العميل أو الرقم" value={q} onChange={e => { setQ(e.target.value); ctl.searchQ = e.target.value; }} /></div>
        <div className="flex items-center gap-2 max-sm:w-full"><Filter className="size-4 text-slate-400" />
          <NativeSelect className="min-w-0 sm:w-44" value={t} onChange={e => setT(e.target.value)}><option value="">كل الأنواع</option>{Object.keys(TYPE_INFO).map(k => <option key={k} value={k}>{TYPE_INFO[k][0]}</option>)}</NativeSelect>
          <NativeSelect className="min-w-0 sm:w-40" value={s} onChange={e => { setS(e.target.value); ctl.filterS = e.target.value; }}><option value="">كل المراحل</option>{Object.keys(STATUS).map(k => <option key={k} value={k}>{STATUS[k][0]}</option>)}</NativeSelect></div>
      </div>
      <ProjectsTable ctl={ctl} rows={rows} />
    </Card>}
  </div>;
}

/* ---------- new project wizard ---------- */
const TYPE_CARDS = [
  { k: 'grid', I: Zap, d: 'الألواح والشبكة مع بعض. التحجيم حسب أنظمة الهيئة، والفاتورة بصافي القيمة.', tags: [['شبكة'], ['حدود الهيئة'], ['بطاريات', 1]] },
  { k: 'hybrid', I: Gauge, d: 'شبكة + بطاريات. البطارية بتغطي المسا، والنقص من الشبكة.', tags: [['شبكة'], ['حدود الهيئة'], ['بطاريات']] },
  { k: 'offgrid', I: BatteryCharging, d: 'بدون شبكة متل مدامة. الألواح بتشحن البطاريات وبتغطي الليل.', tags: [['بدون شبكة'], ['أسوأ شهر'], ['بطاريات']] },
  { k: 'offgrid_nb', I: Sun, d: 'الأحمال من الألواح مباشرة وقت الشمس بس (مضخات، أحمال نهارية). حساب البطاريات متوقف.', tags: [['بدون شبكة'], ['نهاري بس'], ['بطاريات', 1]] },
  { k: 'pump', t: 'ضخ مي من بير', I: Droplets, d: 'مضخة غاطسة على الطاقة الشمسية: من كمية المي ومستوى المي والخزان والمواسير بنحسب الرفع الكلي وقدرة المضخة والألواح وانفيرتر المضخة.', tags: [['بدون شبكة'], ['TDH'], ['بطاريات للضخ الليلي بس']] }];
export function NewProject({ ctl }) {
  const [step, setStep] = useState(1), [mech, setMech] = useState('auto'), [name, setName] = useState(''), [client, setClient] = useState(''), [bt, setBt] = useState(''), [mt, setMt] = useState(''), [err, setErr] = useState('');
  const next = () => { if (!name.trim()) return setErr('اكتب اسم المشروع'); if (!client.trim()) return setErr('اكتب اسم العميل'); if (!bt) return setErr('حدد نوع المشروع: منه بتتحدد آلية الربط وحدودها'); if (!mt) return setErr('حدد التركيب: على السطح ولا أرضي'); setErr(''); setStep(2); };
  return <div className="mx-auto max-w-3xl space-y-5">
    <div><h1 className="text-2xl font-bold text-slate-900">مشروع جديد</h1>
      <div className="mt-3 flex items-center gap-3 text-sm">{[['1', 'بيانات المشروع'], ['2', 'نوع النظام']].map(([n, t], i) => <div key={n} className="flex items-center gap-2">
        <span className={cn('grid size-7 place-items-center rounded-full text-xs font-bold', step > i + 1 ? 'bg-emerald-500 text-white' : step === i + 1 ? 'bg-brand-600 text-white' : 'bg-slate-200 text-slate-500')}>{step > i + 1 ? <Check className="size-4" /> : n}</span>
        <span className={step === i + 1 ? 'font-bold text-slate-900' : 'text-slate-500'}>{t}</span>{i === 0 && <span className="mx-1 h-px w-10 bg-slate-300" />}</div>)}</div></div>
    {step === 1 ? <Card><CardContent className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="mb-1 block text-xs font-semibold text-slate-600">اسم المشروع *</label><Input autoFocus value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') next(); }} placeholder="مثلاً: فيلا الرابية 15 kWp" /></div>
        <div><label className="mb-1 block text-xs font-semibold text-slate-600">العميل *</label><Input value={client} onChange={e => setClient(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') next(); }} placeholder="اسم العميل أو الشركة" /></div>
      </div>
      <div><label className="mb-1 block text-xs font-semibold text-slate-600">نوع المشروع *</label>
        <div className="flex flex-wrap gap-1.5">{BTYPES.map(b => <button key={b[0]} type="button" onClick={() => setBt(bt === b[0] ? '' : b[0])} className={cn('inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium cursor-pointer [&_svg]:size-4', bt === b[0] ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-brand-500')}>{b[1]}</button>)}</div></div>
      <div><label className="mb-1 block text-xs font-semibold text-slate-600">التركيب * <span className="font-normal text-slate-400">(للتأكيد — حتى للبيوت)</span></label>
        <div className="flex flex-wrap gap-1.5">{[['roof', 'على السطح (Rooftop)', House], ['ground', 'أرضي (Ground)', Sprout]].map(b => <button key={b[0]} type="button" onClick={() => setMt(b[0])} className={cn('inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium cursor-pointer [&_svg]:size-4', mt === b[0] ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-brand-500')}>{(() => { const I = b[2]; return <I />; })()}{b[1]}</button>)}</div></div>
      {err && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">{err}</div>}
      <div className="flex justify-between"><Button variant="ghost" onClick={() => go(ctl, 'home')}>إلغاء</Button><Button onClick={next}>التالي: نوع النظام<ChevronLeft className="ltr:rotate-180" /></Button></div>
    </CardContent></Card> : <>
      <div className="text-sm text-slate-500"><b className="text-slate-800">{name}</b> · {client} <button className="ms-2 text-brand-600 hover:underline cursor-pointer" onClick={() => setStep(1)}>تعديل</button></div>
      <Card><CardContent className="space-y-2">
        <div className="text-sm font-bold text-slate-800">طريقة الربط مع شركة الكهرباء <span className="font-normal text-slate-400">(للمربوط والهجين، بتقدر تغيّرها بعدين)</span></div>
        <div className="flex flex-wrap gap-1.5">{[['auto', 'الأنسب للقطاع تلقائياً']].concat(MECHS).map(([k, t]) => <button key={k} type="button" onClick={() => setMech(k)} className={cn('inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium cursor-pointer [&_svg]:size-4', mech === k ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-brand-500')}>{t}</button>)}</div>
        {(() => { const sec = (BTYPES.find(b => b[0] === bt) || [])[2] || 'dom_nosub', B = J.bestMech(sec), m = mech === 'auto' ? B.mech : mech; return <>{mech === 'auto' && <div className="rounded-lg bg-sky-50 px-3 py-2 text-[13px] text-sky-900 ring-1 ring-sky-200">للقطاع ({J.TARIFF[sec].ar}): <b>{J.MECH[B.mech].ar}</b>. {B.why}</div>}{mech !== 'auto' && !J.mechOk(mech, sec) && <div className="rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-900 ring-1 ring-amber-200">هالطريقة مش مسموحة لقطاع ({J.TARIFF[sec].ar}) حسب الجدول 1، فبنختار {J.MECH[B.mech].ar} لما تعمل المشروع.</div>}<MechRules mech={m} sector={sec} /></>; })()}
      </CardContent></Card>
      <div className="grid gap-4 sm:grid-cols-2">{TYPE_CARDS.map(c => <button key={c.k} onClick={() => ctl.createProject(name.trim(), client.trim(), c.k, bt, mt, mech)}
        className="group rounded-xl border border-slate-200 bg-white p-5 text-start transition-colors hover:border-brand-500 hover:bg-brand-50/40 cursor-pointer">
        <div className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-lg bg-brand-50 text-brand-600 group-hover:bg-brand-600 group-hover:text-white"><c.I className="size-5" /></div><div><div className="font-bold text-slate-900">{c.t || TYPE_INFO[c.k][0]}</div></div></div>
        <p className="mt-3 text-[13px] leading-relaxed text-slate-500">{c.d}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">{c.tags.map(([x, no]) => <span key={x} className={cn('rounded-full px-2 py-0.5 text-[11px]', no ? 'bg-orange-50 text-orange-700 line-through' : 'bg-slate-100 text-slate-600')}>{x}</span>)}</div>
      </button>)}</div></>}
  </div>;
}

/* ---------- project detail: one bar that stays on top (name, state, actions); the steps are in StepPanel, or a strip under the bar on phones ---------- */
const menuItem = 'flex cursor-pointer select-none items-center gap-2 rounded-md px-2.5 py-2 text-sm font-medium text-slate-700 outline-none data-[highlighted]:bg-slate-100 [&_svg]:size-4 [&_svg]:text-slate-500';
function SaveState({ ctl }) {
  const a = ctl.out.autoSave || '', c = 'inline-flex items-center gap-1 whitespace-nowrap text-xs [&_svg]:size-3.5';
  if (a === 'nolog') return <span className={cn(c, 'text-amber-800')} title="المشاريع بتنحفظ على قاعدة البيانات: سجّل دخول من «قاعدة البيانات» وبيصير الحفظ تلقائي بعد كل تعديل"><CloudOff />الحفظ التلقائي بده تسجيل دخول</span>;
  if (a.indexOf('ok:') === 0) return <span className={cn(c, 'text-emerald-700')} title="كل تعديل بينحفظ لحاله بعد ثانيتين ونص من آخر تغيير"><Cloud />انحفظ تلقائياً {a.slice(3)}</span>;
  if (a) return <span className={cn(c, 'text-red-700')} title={a.slice(4)}><CloudOff />ما انحفظ تلقائياً، اضغط «حفظ»</span>;
  return ctl.curPid ? null : <span className={cn(c, 'text-amber-800')}><CloudOff />غير محفوظ</span>;
}
export function ProjectHeader({ ctl }) {
  const [dir, setDir] = useState('rtl'), strip = useRef(null), cur = curStep(ctl), ro = !!ctl.viewOnly;
  useEffect(() => setDir(getLang() === 'en' ? 'ltr' : 'rtl'), []);
  useEffect(() => { const k = e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'z' || e.key === 'Z')) { const t = e.target, tag = t && t.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA') return; e.preventDefault(); ctl.undo(); } };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [ctl]);
  useEffect(() => { const s = strip.current, b = s && s.querySelector('[aria-current]'); if (b) { const x = b.getBoundingClientRect(), y = s.getBoundingClientRect(); s.scrollBy({ left: x.left + x.width / 2 - y.left - y.width / 2 }); } }, [cur]);
  const st = ctl.f.status && STATUS[ctl.f.status] ? ctl.f.status : (ctl.kwpNow() ? 'designed' : 'draft'), done = ctl.steps(), wide = 'max-xl:hidden';
  const bare = 'rounded-md border-0 bg-transparent px-1.5 py-0.5 -mx-1.5 shadow-none hover:bg-slate-100 focus:bg-slate-100';
  const status = c => <select aria-label="حالة المشروع" value={st} onChange={e => ctl.input('status', e.target.value)} className={cn(bare, 'st-sel w-auto cursor-pointer text-xs font-semibold text-slate-700', c)}>{Object.keys(STATUS).map(k => <option key={k} value={k}>{STATUS[k][0]}</option>)}</select>;
  return <>
    <div className="fn-shell-chrome noprint pj-bar">
      <div className="flex items-center gap-2 py-2.5 sm:gap-3">
        {!ro && <button className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden" aria-label="المشاريع" onClick={() => go(ctl, 'saved')}><ChevronRight className="size-5 ltr:rotate-180" /></button>}
        <div className="min-w-0 flex-1">
          <input readOnly={ro} translate="no" aria-label="اسم المشروع" value={ctl.f.pname ?? ''} onChange={e => ctl.input('pname', e.target.value)} className={cn(bare, 'block w-full max-w-xl truncate text-[19px] font-bold text-slate-900')} />
          <div className="mt-0.5 flex items-center gap-3 overflow-hidden">
            {!ro && <input translate="no" aria-label="العميل" value={ctl.f.client ?? ''} onChange={e => ctl.input('client', e.target.value)} placeholder="العميل" className={cn(bare, 'w-32 text-[13px] text-slate-600 max-xl:hidden')} />}
            {ctl.isPump() ? <Badge tone="blue"><Droplets className="size-3" />ضخ مي{ctl.hasBat() ? ' + بطاريات' : ''}</Badge> : <TypeBadge t={ctl.stype()} />}
            {!ro && status('max-sm:hidden')}
            {!ro && <SaveState ctl={ctl} />}
          </div>
        </div>
        {ro ? <Button variant="outline" onClick={() => ctl.printReport()}><Printer />تقرير PDF</Button> : <div className="flex shrink-0 items-center gap-1.5">
          <Button variant="ghost" size="icon" className="max-sm:hidden" disabled={!ctl.canUndo()} aria-label="تراجع" title="تراجع عن آخر حركة (Ctrl+Z)" onClick={() => ctl.undo()}><Undo2 /></Button>
          {ctl.sess && <Button variant="ghost" className="max-md:hidden max-xl:px-2.5" aria-label="رابط عرض" title="رابط عرض فقط لهالمشروع: بيفتح بدون كلمة سر وبدون تسجيل دخول، وما حدا بيقدر يعدّل عليه. اسم العميل وعرض السعر ما بيبينوا." onClick={() => ctl.shareMake()}><Link2 /><span className={wide}>{ctl.shareCur() ? 'انسخ رابط العرض' : 'رابط عرض'}</span></Button>}
          <Button variant="ghost" className="max-md:hidden max-xl:px-2.5" aria-label="تقرير PDF" title="تقرير PDF" onClick={() => ctl.printReport()}><Printer /><span className={wide}>تقرير PDF</span></Button>
          <Button variant="outline" className="max-sm:px-2.5" aria-label="حفظ" onClick={() => ctl.projSave(false)}><Save /><span className="max-sm:hidden">حفظ</span></Button>
          <Button variant="accent" className="max-sm:px-2.5" aria-label="أفضل تصميم" title="مُحسِّن التصميم (بحوث العمليات): بيجرب كل لوح وانفيرتر وطول سلسلة وميل ومسافة صفوف وبيطلع أرخص 3 تصاميم للكيلوواط ساعة" onClick={() => ctl.orOpen()}><Gauge /><span className="max-sm:hidden">أفضل تصميم</span></Button>
          <DM.Root dir={dir}>
            <DM.Trigger asChild><Button variant="ghost" size="icon" aria-label="المزيد" title="المزيد"><MoreHorizontal /></Button></DM.Trigger>
            <DM.Portal><DM.Content align="end" sideOffset={6} className="z-[60] min-w-52 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
              <DM.Item className={cn(menuItem, 'sm:hidden')} disabled={!ctl.canUndo()} onSelect={() => ctl.undo()}><Undo2 />تراجع</DM.Item>
              {ctl.sess && <DM.Item className={cn(menuItem, 'md:hidden')} onSelect={() => ctl.shareMake()}><Link2 />{ctl.shareCur() ? 'انسخ رابط العرض' : 'رابط عرض'}</DM.Item>}
              <DM.Item className={cn(menuItem, 'md:hidden')} onSelect={() => ctl.printReport()}><Printer />تقرير PDF</DM.Item>
              <DM.Item className={menuItem} onSelect={() => ctl.projSave(true)}><Copy />حفظ كنسخة جديدة</DM.Item>
              <DM.Item className={menuItem} onSelect={() => ctl.downloadJSON()}><Download />تنزيل ملف JSON</DM.Item>
              <DM.Item className={cn(menuItem, 'lg:hidden')} translate="no" onSelect={flipLang}><Languages />{dir === 'ltr' ? 'عربي' : 'English'}</DM.Item>
            </DM.Content></DM.Portal>
          </DM.Root>
        </div>}
      </div>
      <nav ref={strip} aria-label="خطوات المشروع" className="step-strip lg:hidden">{stepsOf(ctl).map(([k, t]) => <button key={k} aria-current={cur === k ? 'step' : undefined} onClick={() => ctl.go(k)} className={cn('pv-step', cur === k && 'on')}><Cell n={stepNo(k)} on={cur === k} done={done[k]} bad={k === '3' && ctl.sysOk === 'x'} />{t}</button>)}</nav>
    </div>
    <div className="fn-shell-chrome noprint">
      {!ro && <div className="flex items-center gap-2 pt-3 xl:hidden">{/* the bar has no room for these on small screens */}
        <label className="flex min-w-0 flex-1 items-center gap-2 text-xs text-slate-500">العميل<input translate="no" value={ctl.f.client ?? ''} onChange={e => ctl.input('client', e.target.value)} className="min-w-0 max-w-xs flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800" /></label>
        {status('mx-0 sm:hidden')}</div>}
      {!ro && ctl.shareCur() ? <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-emerald-50 px-4 py-2 text-xs text-emerald-800">
        <LinkIcon className="size-3.5" />رابط العرض شغّال:<a className="break-all underline" dir="ltr" href={ctl.shareUrl(ctl.shareCur())} target="_blank" rel="noreferrer">{ctl.shareUrl(ctl.shareCur())}</a>
        <button className="ms-auto cursor-pointer text-red-700 underline" onClick={() => ctl.shareStop()}>إلغاء الرابط</button></div> : null}
      <div className="spec-strip lg:hidden">{specs(ctl).map(([k, v]) => <div key={k}><span>{k}</span><b dir={ltr(v)}>{v}</b></div>)}</div>
      {ctl.out.pjMsg ? <div className="pt-3 text-xs text-slate-500" dangerouslySetInnerHTML={{ __html: ctl.out.pjMsg }} /> : null}
    </div>
  </>;
}
