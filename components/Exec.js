'use client';
/* 🏗 execution report page: settings, the live 3D model that takes the report's pictures, and the printable report (lib/exec.js) */
import { useState, useRef, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { buildExec, XDEF } from '@/lib/exec';
import { fmt, CITIES } from '@/lib/controller';
import { load3D, el3Of, sunAt, Safe3D, PlantGap } from './Roof';
import { PumpSketch } from './Pages';
import InstallClips from './InstallClips';
import ExecPlan from './ExecPlan';
import Puzzle from './Puzzle';
const Wiring3D = dynamic(() => import('./Wiring3D'), { ssr: false, loading: () => <div className="mute" style={{ height: 520, display: 'grid', placeItems: 'center' }}>جاري تحميل رسمة التوصيلات…</div> });
const Sample3D = dynamic(() => import('./Sample3D'), { ssr: false, loading: () => <div className="mute" style={{ height: 440, display: 'grid', placeItems: 'center' }}>جاري تحميل الرسمة الثلاثية…</div> });

const Roof3D = dynamic(load3D, { ssr: false, loading: () => <div className="mute" style={{ height: 460, display: 'grid', placeItems: 'center' }}>جاري تحميل الـ 3D…</div> });
const VIEWS = [['iso', 'منظر عام من الجنوب الغربي'], ['iso2', 'منظر من الشمال الشرقي (خلف الألواح والهيكل)'], ['top', 'منظر من فوق (مخطط)'], ['south', 'واجهة جنوبية'], ['room', 'غرفة الكهرباء والكوابل']];
const wait = ms => new Promise(r => setTimeout(r, ms));

function Shots3D({ ctl, shots, setShots, paused, loc }) {
  const R0 = ctl.roof(), R = R0 && ctl.f.mount === 'ground' ? Object.assign({}, R0, { hb: 0.02, hp: 0 }) : R0, Y = R0 && R0.pts.length > 2 ? ctl.roofLayout(R0) : null;
  const shot = useRef(null), [zone, setZone] = useState('all'), [xray, setXray] = useState(false), [gimg, setGimg] = useState(true), [busy, setBusy] = useState(false), ran = useRef('');
  const el = R0 ? el3Of(ctl, R0, Y) : null, U = ctl.utilPlan(), lat = ctl.num('lat') || 32;
  const str = ctl.num('ns') > 0 ? { ns: ctl.num('ns'), nstr: ctl.num('nstr') || 0, nTot: (ctl.num('nstr') || 0) * (ctl.num('nInv') || 1) || null, invOf: (U || {}).strInv || null } : null;
  const auto = async () => { if (busy) return; setBusy(true); try {
    for (let k = 0; k < 40 && !shot.current; k++) await wait(250); // the 3D file is still loading
    await wait(1500); let out = [], g = true;
    for (const [v, t] of VIEWS) { if (v === 'room') { if (!el || U) continue; setXray(true); await wait(900); }
      let u = shot.current && shot.current.take(v); if (!u && g && v !== 'room') { g = false; setGimg(false); await wait(1200); u = shot.current && shot.current.take(v); } // a satellite picture that blocks the export → without it
      if (u) out.push({ v, t, u }); }
    setXray(false); setShots(s => out.concat(s.filter(x => x.v === 'cur'))); } finally { setBusy(false); } };
  const sig = JSON.stringify([ctl.f.puid || ctl.f.pname, R0 && R0.pts, R0 && R0.lay && [R0.lay.loadPos, R0.lay.roomPos], Y && Y.n, str && [str.ns, str.nTot], ctl.f.mount]); // a new project or a changed design → new pictures
  useEffect(() => { if (ran.current === sig || !Y || !Y.n) return; ran.current = sig; setShots([]); const t = setTimeout(auto, 300); return () => clearTimeout(t); }, [sig]); // eslint-disable-line
  if (!R0 || !Y || !Y.n) return <div className="warn">ارسم السطح/الأرض بتبويب «الاتجاه والرسم» عشان تطلع صور الـ 3D.</div>;
  return <div className="noprint card" id="x-3d"><h2>صور الـ 3D للتقرير <small>لف الكاميرا بالماوس وأضف أي زاوية</small></h2>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
      <button className={'b pri' + (busy ? ' busy' : '')} disabled={busy} onClick={auto}>🔄 صوّر الزوايا القياسية من جديد</button>
      <button className="sm" disabled={busy} onClick={() => { const u = shot.current && shot.current.take('cur'); if (u) setShots(s => s.concat([{ v: 'cur', t: 'زاوية مختارة ' + (s.filter(x => x.v === 'cur').length + 1), u }])); else ctl.toast('ما قدرت آخذ صورة', 'bad'); }}>➕ أضف الزاوية الحالية</button>
      {el && <button className={'sm' + (xray ? ' on' : '')} onClick={() => setXray(!xray)}>{xray ? '🏠 رجّع المبنى' : '🔎 المبنى شفاف (غرفة الكهرباء)'}</button>}
    </div>
    {paused ? <div className="mute" style={{ height: 460, display: 'grid', placeItems: 'center' }}>الـ 3D موقّف لحد ما يخلص تسجيل الفيديو…</div> : <>{U && U.blocks && U.blocks.length ? <div className="noprint" style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', margin: '4px 0' }}><select value={zone} onChange={e => setZone(e.target.value)}><option value="all">📍 كل المحطة (البلوكات)</option>{U.blocks.map(b => <option key={b.b} value={b.b}>بلوك {b.b + 1}</option>)}</select><span className="mute" style={{ fontSize: 12 }}>اضغط على بلوك ← طاولاته مرقمة · على طاولة ← سترينغاتها · على سترينغ ← خطه كامل {U.off ? 'للأحمال' : 'لنقطة الربط مع NEPCO'}</span></div> : null}<Safe3D onSave={() => ctl.projSave(false)}><Roof3D R={R} img={ctl.f.roofImg} Y={Y} sun={sunAt(lat, 80, 10)} sel={null} tool="select" groundImg={gimg} el={el} xray={xray} str={str} ut={U} utZone={zone} onZone={b => setZone(String(b))} shot={shot} height={460} locate={loc} onSelect={() => { }} onMove={() => { }} /></Safe3D></>}
    {!el && <div className="mute" style={{ marginTop: 6 }}>📍 حدد مكان الأحمال على الرسمة (تبويب الخسائر أو الـ 3D) عشان تنرسم غرفة الكهرباء والكوابل وتطلع صورتها.</div>}
  </div>;
}

export default function ExecPage({ ctl }) {
  const [shots, setShots] = useState([]), [, bump] = useState(0), [recV, setRecV] = useState(false), [loc, setLoc] = useState(null), from = useRef(null);
  /* interactive report: a click on any row / step that has a place in the drawing shows it in the 3D above (zoom + highlight + its card), with a way back */
  const onDoc = e => { const t = e.target.closest && e.target.closest('[data-loc]'); if (!t || e.target.closest('a')) return; let L = null; try { L = JSON.parse(t.getAttribute('data-loc')); } catch (er) { return; }
    document.querySelectorAll('.x-locon').forEach(x => x.classList.remove('x-locon')); t.classList.add('x-locon'); from.current = t; setLoc(Object.assign({ k: Date.now() }, L));
    const v = document.getElementById('x-3d'); if (v) v.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const back = () => { if (from.current) from.current.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  const val = k => ctl.f[k] != null && ctl.f[k] !== '' ? ctl.f[k] : XDEF[k];
  const X = buildExec(ctl, val);
  const print = () => { document.body.classList.add('print-exec'); const off = () => { document.body.classList.remove('print-exec'); window.removeEventListener('afterprint', off); }; window.addEventListener('afterprint', off); setTimeout(() => window.print(), 300); };
  const In = (k, label, step) => <div><label>{label}</label><input type="number" step={step} value={val(k)} onChange={e => { ctl.input(k, e.target.value); bump(x => x + 1); }} /></div>;
  const today = new Date().toLocaleDateString('en-GB'), city = (CITIES[+ctl.f.city || 0] || [''])[0];
  if (X.miss) return <div className="card warn">{X.miss}</div>;
  return <>
    <PlantGap ctl={ctl} />
    <div className="grid noprint">
      <div className="card"><h2>تقرير التنفيذ <small>كل اللي بيلزم فريق الموقع</small></h2>
        <div className="mute">التقرير بيتجمّع لحاله من التصميم: المخططات 2D وصور الـ 3D ومواصفات كل عنصر وطرق التركيب والمقاسات وجدول الـ Strings وقائمة المواد والعدة والفحص والتسليم. أي تعديل بالتصميم بيتحدّث هون فوراً.</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}><button className="b pri" onClick={print}>🖨 طباعة / PDF</button></div></div>
      <div className="card"><h2>معدلات البرنامج الزمني <small>افتراضات، بتنحفظ مع المشروع</small></h2>
        <div className="r4">{In('xMpd', 'ألواح باليوم', 5)}{In('xKgd', 'kg حديد باليوم', 50)}{In('xSpd', 'strings باليوم', 1)}{In('xCrew', 'عدد الفريق', 1)}</div></div>
    </div>
    <Shots3D ctl={ctl} shots={shots} setShots={setShots} paused={recV} loc={loc} />
    {loc ? <div className="noprint" style={{ position: 'sticky', bottom: 8, zIndex: 20, display: 'flex', justifyContent: 'center' }}><button className="b pri" onClick={back}>↩ رجوع للبند بالتقرير ({loc.t})</button></div> : null}
    <Puzzle key={'pz' + (ctl.f.puid || ctl.f.pname || 'x')} ctl={ctl} />
    <div onClick={onDoc}><ExecPlan key={ctl.f.puid || ctl.f.pname || 'x'} ctl={ctl} /></div>
    <InstallClips ctl={ctl} onRec={setRecV} />
    <div className="card exec-doc" id="exec-doc" onClick={onDoc}>
      <div className="x-cover">
        <div className="x-brand">{ctl.f.qCo || 'Sanam PV'}</div>
        <h1>تقرير التنفيذ والتركيب</h1>
        <div className="x-sub">Construction &amp; Installation Report</div>
        <table className="x-meta"><tbody>
          <tr><td>المشروع</td><td><b>{ctl.f.pname || '—'}</b></td></tr>{ctl.f.client ? <tr><td>العميل</td><td>{ctl.f.client}</td></tr> : null}
          <tr><td>الموقع</td><td>{city} · {fmt(ctl.num('lat'), 4)}, {fmt(ctl.num('lon'), 4)}</td></tr>
          <tr><td>القدرة</td><td>{fmt(X.kWp, 2)} kWp</td></tr><tr><td>التاريخ</td><td>{today}</td></tr></tbody></table>
        <h3>المحتويات</h3><ol className="x-toc">{X.sections.map(s => <li key={s.id}><a href={'#x-' + s.id}>{s.t}</a></li>)}</ol>
      </div>
      {X.sections.map((s, i) => <section key={s.id} id={'x-' + s.id} className="x-sec">
        <h2>{i + 1}. {s.t}</h2>
        {s.react === 'wir3d' && X.wir3d ? <><h3>رسمة التوصيلات ثلاثية الأبعاد</h3><Safe3D><Wiring3D spec={X.wir3d} /></Safe3D></> : null}
        {s.react === 'smp3d' && X.smp3d ? <><h3>الرسمة التوضيحية ثلاثية الأبعاد (المثال نفسه)</h3><Safe3D><Sample3D spec={X.smp3d} /></Safe3D></> : null}
        <div dangerouslySetInnerHTML={{ __html: s.html }} />
        {s.react === 'pump' && <><h3>2.7 رسمة البير والمضخة</h3><div className="x-dwg"><PumpSketch r={X.PP} well={+ctl.f.pWell || 0} /></div></>}
        {s.react === 'shots' && (shots.length ? <div className="x-shots">{shots.map((p, k) => <figure key={k}><img src={p.u} alt={p.t} /><figcaption>{p.t}{p.v !== 'cur' ? '' : <button className="sm noprint" style={{ marginInlineStart: 8 }} onClick={() => setShots(a => a.filter(x => x !== p))}>✕</button>}</figcaption></figure>)}</div>
          : <div className="mute">الصور بتطلع لحالها بعد ما يحمّل الـ 3D فوق (أو اضغط «صوّر الزوايا القياسية»).</div>)}
      </section>)}
    </div>
  </>;
}
