'use client';
import { useMemo, useState, useSyncExternalStore, useEffect, useRef } from 'react';
import { initI18n } from '@/lib/i18n';
import Controller from '@/lib/controller';
import { PSite, POrient, PLoads, PSystem, PLosses, PReport, FullDesign } from './Pages';
import DBPage from './DBPage';
import QuotePage from './Quote';
import ExecPage from './Exec';
import Assistant from './Assistant';
import { hookErrors } from '@/lib/assistant';
import Palette from './Palette';
import { Rail, MobileTop, BottomBar, ViewBar, StepPanel, StepFoot, Dashboard, ProjectsList, NewProject, ProjectHeader, paletteItems } from './Shell';

export default function App({ share, pid }) {
  const ctl = useMemo(() => new Controller(), []);
  useSyncExternalStore(ctl.subscribe, ctl.snapshot, ctl.snapshot);
  useEffect(() => { hookErrors(ctl); if (share) ctl.openShared(share, pid); else ctl.start(); initI18n(); if (typeof window !== 'undefined') window.__sanam = ctl; }, [ctl]);
  /* read-only link: every field, list and text box is locked (tabs, buttons that only show things and the 3D view still work; the controller puts back any change) */
  const mainRef = useRef(null);
  useEffect(() => { if (!share || !mainRef.current) return; const el = mainRef.current;
    const lock = () => el.querySelectorAll('input, select, textarea').forEach(x => { if (!x.disabled) x.disabled = true; });
    lock(); const mo = new MutationObserver(lock); mo.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] }); return () => mo.disconnect(); }, [share]);
  const [pal, setPal] = useState(false);
  useEffect(() => { if (share) return; const k = e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.code === 'KeyK') { e.preventDefault(); setPal(o => !o); } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [share]);
  /* the 3D labels are painted on canvases, which don't fetch a web font by themselves */
  useEffect(() => { if (document.fonts) ['500', '700', '800'].forEach(w => document.fonts.load(w + ' 30px Tajawal', 'سنام PV').catch(() => { })); }, []);
  const p = ctl.page, v = ctl.view, work = v === 'work' && !(ctl.viewOnly && ctl.out.shareMsg), search = () => setPal(true);
  return (
    <div className={'min-h-screen' + (ctl.viewOnly ? ' view-only' : '')}>
      {ctl.viewOnly ? <ViewBar ctl={ctl} /> : <MobileTop ctl={ctl} />}
      <div className="flex">
        {!ctl.viewOnly && <Rail ctl={ctl} onSearch={search} />}
        {work && <StepPanel ctl={ctl} />}
        <main ref={mainRef} className="fn-main min-w-0 flex-1 overflow-x-clip px-4 pb-24 sm:px-6 lg:px-8 lg:pb-8">
          <div className={'mx-auto max-w-[1400px]' + (work ? '' : ' pt-6 lg:pt-8')}>
            {v === 'gone' && <div className="mx-auto mt-16 max-w-md rounded-xl bg-white p-8 text-center text-slate-600 shadow" dangerouslySetInnerHTML={{ __html: ctl.out.shareMsg || '' }} />}
            {ctl.viewOnly && v === 'work' && ctl.out.shareMsg ? <div className="mt-16 text-center text-slate-500">{ctl.out.shareMsg}</div> : null}
            {!ctl.viewOnly && v === 'home' && <Dashboard ctl={ctl} />}
            {v === 'saved' && <ProjectsList ctl={ctl} />}
            {v === 'new' && <NewProject ctl={ctl} />}
            {v === 'db' && <div className="wo dbw"><h1 className="mb-4 text-2xl font-bold text-slate-900">المعدات والموردين</h1><DBPage ctl={ctl} /></div>}
            {work && <div className="wo">
              <ProjectHeader ctl={ctl} />
              <div className="page on" id={'p' + p} key={p}>
                {p === '1' && <PSite ctl={ctl} />}
                {p === '2' && <POrient ctl={ctl} />}
                {p === '5' && <PLoads ctl={ctl} />}
                {p === '3' && <PSystem ctl={ctl} />}
                {p === '4' && <PLosses ctl={ctl} />}
                {p === '6' && <PReport ctl={ctl} />}
                {p === '8' && <FullDesign ctl={ctl} />}
                {p === '9' && !ctl.viewOnly && <QuotePage ctl={ctl} />}
                {p === '10' && <ExecPage ctl={ctl} />}
                {p === '7' && !ctl.viewOnly && <DBPage ctl={ctl} />}
              </div>
              <StepFoot ctl={ctl} />
            </div>}
          </div>
        </main>
      </div>
      {!ctl.viewOnly && <BottomBar ctl={ctl} onSearch={search} />}
      {!ctl.viewOnly && <Assistant ctl={ctl} />}
      {pal && <Palette items={paletteItems(ctl)} onClose={() => setPal(false)} />}
      <div id="toasts" role="status" aria-live="polite">{ctl.toasts.map(t => <div key={t.id} className={'toast ' + t.k}>{t.t}</div>)}</div>
    </div>
  );
}
