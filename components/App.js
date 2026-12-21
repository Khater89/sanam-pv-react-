'use client';
import { useMemo, useSyncExternalStore, useEffect, useRef } from 'react';
import { initI18n } from '@/lib/i18n';
import Controller from '@/lib/controller';
import { useRipple } from './ui';
import { PSite, POrient, PLoads, PSystem, PLosses, PReport, FullDesign } from './Pages';
import DBPage from './DBPage';
import QuotePage from './Quote';
import ExecPage from './Exec';
import Assistant from './Assistant';
import { hookErrors } from '@/lib/assistant';
import { TopBar, ViewBar, SideNav, Dashboard, ProjectsList, NewProject, ProjectHeader } from './Shell';

export default function App({ share, pid }) {
  const ctl = useMemo(() => new Controller(), []);
  useSyncExternalStore(ctl.subscribe, ctl.snapshot, ctl.snapshot);
  useEffect(() => { hookErrors(ctl); if (share) ctl.openShared(share, pid); else ctl.start(); initI18n(); if (typeof window !== 'undefined') window.__sanam = ctl; }, [ctl]);
  useRipple();
  /* read-only link: every field, list and text box is locked (tabs, buttons that only show things and the 3D view still work; the controller puts back any change) */
  const mainRef = useRef(null);
  useEffect(() => { if (!share || !mainRef.current) return; const el = mainRef.current;
    const lock = () => el.querySelectorAll('input, select, textarea').forEach(x => { if (!x.disabled) x.disabled = true; });
    lock(); const mo = new MutationObserver(lock); mo.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] }); return () => mo.disconnect(); }, [share]);
  const p = ctl.page, v = ctl.view;
  return (
    <div className={'min-h-screen' + (ctl.viewOnly ? ' view-only' : '')}>
      {ctl.viewOnly ? <ViewBar ctl={ctl} /> : <TopBar ctl={ctl} />}
      <div className="flex">
        {!ctl.viewOnly && <SideNav ctl={ctl} />}
        <main ref={mainRef} className="fn-main min-w-0 flex-1 overflow-x-clip px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1400px]">
            {v === 'gone' && <div className="mx-auto mt-16 max-w-md rounded-xl bg-white p-8 text-center text-slate-600 shadow" dangerouslySetInnerHTML={{ __html: ctl.out.shareMsg || '' }} />}
            {ctl.viewOnly && v === 'work' && ctl.out.shareMsg ? <div className="mt-16 text-center text-slate-500">{ctl.out.shareMsg}</div> : null}
            {!ctl.viewOnly && v === 'home' && <Dashboard ctl={ctl} />}
            {v === 'saved' && <ProjectsList ctl={ctl} />}
            {v === 'new' && <NewProject ctl={ctl} />}
            {v === 'db' && <div className="wo dbw"><h1 className="mb-4 text-2xl font-extrabold tracking-tight text-slate-900">المعدات والموردين</h1><DBPage ctl={ctl} /></div>}
            {v === 'work' && !(ctl.viewOnly && ctl.out.shareMsg) && <div className="wo">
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
            </div>}
          </div>
        </main>
      </div>
      {!ctl.viewOnly && <Assistant ctl={ctl} />}
      <div id="toasts">{ctl.toasts.map(t => <div key={t.id} className={'toast ' + t.k}>{t.t}</div>)}</div>
    </div>
  );
}
