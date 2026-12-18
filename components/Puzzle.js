'use client';
/* 🧩 Installation puzzle (lib/engine/puzzle.js): the site plan at real scale with an empty slot for every piece of work, and a tray with the pieces of
   the chosen work day for every crew. When a crew finishes a piece the site engineer drags it from the tray onto its slot (or taps ✓); it snaps in and
   the plan fills up in the colour of the stage (foundations → steel → modules → strings). A piece only goes in once the pieces under it are done.
   Progress is kept with the project (field xPuz) and in this browser. */
import { useState, useEffect, useRef, useMemo } from 'react';
import { buildPuzzle, STG, ORD, crewCol, atomsOf, cmdOf } from '@/lib/engine/puzzle';
import { fixDetailSVG } from '@/lib/engine/fixing';
import dynamic from 'next/dynamic';
import { Safe3D, load3D, el3Of, sunAt } from './Roof';
import { dayProgress, kitOf, segIndex, strOwner, strBuildOrder, yBuilt, utBuilt, subProjects, workDate } from '@/lib/engine/build3d';
const Roof3D = dynamic(load3D, { ssr: false, loading: () => <div className="mute" style={{ height: 540, display: 'grid', placeItems: 'center' }}>جاري تحميل رسمة المشروع الـ 3D…</div> });
const Build3D = dynamic(() => import('./Build3D'), { ssr: false, loading: () => <div className="mute" style={{ height: 520, display: 'grid', placeItems: 'center' }}>جاري تحميل الـ 3D…</div> });

const EMPTY = () => ({ v: 1, done: {} });
const r2 = x => Math.round(x * 100) / 100;
const bbOf = P => P.reduce((a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[0]), Math.max(a[3], q[1])], [1e9, 1e9, -1e9, -1e9]);
const dPoly = P => 'M' + P.map(q => r2(q[0]) + ' ' + r2(-q[1])).join('L') + 'Z';
/* the world points of a piece (its tables' corners, its equipment footprint, its route) */
const ptsOf = p => (p.tabs ? p.tabs.flatMap(x => x.poly) : []).concat(p.eq ? p.eq.flatMap(e => { const [a, b] = e.sz || [1.6, 1.2]; return [[e.p[0] - a / 2, e.p[1] - b / 2], [e.p[0] + a / 2, e.p[1] + b / 2]]; }) : []).concat(p.line || []).concat(p.ropes ? p.ropes.flat() : []).concat(p.area || []);

function PieceSVG({ p, pxm, max, col }) { const P = ptsOf(p); if (!P.length) return <div className="pz-noshape">بدون قطعة على المخطط</div>;
  const b = bbOf(P), w = Math.max(0.5, b[2] - b[0]), h = Math.max(0.5, b[3] - b[1]), k = Math.min(1, max / Math.max(w * pxm, h * pxm)), W = Math.max(14, w * pxm * k), H = Math.max(14, h * pxm * k);
  return <svg width={W} height={H} viewBox={(b[0] - 0.2) + ' ' + (-b[3] - 0.2) + ' ' + (w + 0.4) + ' ' + (h + 0.4)} className="pz-mini" style={{ overflow: 'visible' }}>
    {(p.tabs || []).map(x => <path key={x.id} d={dPoly(x.poly)} fill={col} fillOpacity=".85" stroke="#0f172a" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
    {(p.eq || []).map(e => { const [a, c] = e.sz || [1.6, 1.2]; return <rect key={e.id} x={e.p[0] - a / 2} y={-e.p[1] - c / 2} width={a} height={c} fill={col} stroke="#0f172a" strokeWidth="1" vectorEffect="non-scaling-stroke" />; })}
    {p.line ? <polyline points={p.line.map(q => q[0] + ',' + -q[1]).join(' ')} fill="none" stroke={col} strokeWidth="4" vectorEffect="non-scaling-stroke" /> : null}
    {(p.ropes || []).map((l, i) => <line key={i} x1={l[0][0]} y1={-l[0][1]} x2={l[1][0]} y2={-l[1][1]} stroke={col} strokeWidth="2" vectorEffect="non-scaling-stroke" />)}
  </svg>; }

export default function Puzzle({ ctl }) {
  const val = k => ctl.f[k] != null && ctl.f[k] !== '' ? ctl.f[k] : '';
  const X = useMemo(() => buildPuzzle(ctl, val), [ctl.lastC, ctl.f.xMpd, ctl.f.xKgd, ctl.f.xSpd, ctl.f.xCrew, ctl.f.xPpd, ctl.f.xTpd, ctl.f.xTeams, ctl.f.roof, ctl.f.ns, ctl.f.nstr, ctl.f.nInv, ctl.f.mount]); // eslint-disable-line
  if (X.miss) return <div className="card noprint" id="x-puzzle"><h2>🧩 بزل التركيب</h2><div className="warn">{X.miss}</div></div>;
  return <PuzzleIn ctl={ctl} X={X} />;
}

function PuzzleIn({ ctl, X }) {
  const key = 'sanam.xpuz.' + (ctl.f.puid || ctl.f.pname || 'x'), saveT = useRef(null), board = useRef(null), [, bump] = useState(0);
  const [st, setSt] = useState(() => { let o = null; try { o = JSON.parse(ctl.f.xPuz || 'null'); } catch (e) { } if (!o) try { o = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { } return o && o.v ? o : EMPTY(); });
  const [day, setDay] = useState(null), [blk, setBlk] = useState(null), [sel, setSel] = useState(null), [drag, setDrag] = useState(null), [msg, setMsg] = useState(null), [bw, setBw] = useState(700), [flash, setFlash] = useState(null), [mode, setMode] = useState('3d'), [gCrew, setGCrew] = useState(0), [voice, setVoice] = useState(false);
  useEffect(() => { const el = board.current; if (!el || typeof ResizeObserver === 'undefined') return; const ro = new ResizeObserver(() => setBw(el.clientWidth || 700)); ro.observe(el); return () => ro.disconnect(); }, []);
  const put = o => { setSt(o); const j = JSON.stringify(o); try { localStorage.setItem(key, j); } catch (e) { } ctl.set('xPuz', j);
    clearTimeout(saveT.current); saveT.current = setTimeout(() => { if (ctl.sess && ctl.curPid && ctl.projSave) ctl.projSave(false); }, 4000); };
  useEffect(() => () => clearTimeout(saveT.current), []);
  const PC = X.pieces || [], byId = useMemo(() => { const m = {}; PC.forEach(p => { m[p.id] = p; }); return m; }, [PC]);
  const isD = id => !!st.done[id], todo = PC.filter(p => !isD(p.id)), curDay = todo.length ? Math.min(...todo.map(p => p.day)) : X.days - 1, d = day == null ? Math.max(0, curDay) : day;
  /* 📣 guided mode: the crew's next piece in build order whose work before it is done */
  const crewL = useMemo(() => PC.map((p, i) => [p, i]).filter(([p]) => p.crew === gCrew || (p.stg === 'C' && gCrew === 0) || (p.b === -1 && p.crew === gCrew)).sort((a, c) => a[0].day - c[0].day || a[1] - c[1]).map(z => z[0]), [PC, gCrew]);
  const gTodo = crewL.filter(p => !isD(p.id)), gp = mode === 'guide' ? gTodo.find(p => (p.need || []).every(isD)) || null : null, gWait = mode === 'guide' && !gp && gTodo.length ? gTodo[0] : null;
  const A = useMemo(() => gp ? atomsOf(gp, X) : [], [gp && gp.id]), C = gp ? cmdOf(gp, X) : null, aDone = gp ? (st.at && st.at[gp.id]) || [] : [], brought = gp ? !!(st.br && st.br[gp.id]) : false;
  const first = todo.find(p => p.day === curDay), b = mode === 'guide' && gp && X.plant ? (gp.b != null && gp.b >= 0 ? gp.b : 'all') : blk != null ? blk : X.plant ? (first && first.b != null && first.b >= 0 ? first.b : (X.blocks || [0])[0]) : null;
  /* what the board shows: one block of a plant (its tables + its equipment, the MV / commissioning pieces on "all"), or the whole small system */
  const tabs = useMemo(() => X.tabs.filter(x => !X.plant || b === 'all' || x.b === b), [X, b]);
  const inB = p => !X.plant || b === 'all' || p.b === b || (p.b === -1 && b === 'all');
  const view = useMemo(() => { const P = tabs.flatMap(x => x.poly).concat(X.plant ? PC.filter(p => inB(p) && (p.eq || p.line)).flatMap(ptsOf) : X.site);
    const B = P.length ? bbOf(P) : X.bb, pad = Math.max(2, (B[2] - B[0]) * 0.04); const hh = B[3] - B[1] + 2 * pad; return [B[0] - pad, -B[3] - pad, B[2] - B[0] + 2 * pad, hh + Math.max(3, hh * 0.08)]; } /* room under the plan for the scale bar */, [tabs, X, b]); // eslint-disable-line
  const gView = useMemo(() => { if (!gp) return null; const P = ptsOf(gp).concat(A.flatMap(a => a.k === 'pt' ? [a.g] : a.g || [])); if (!P.length) return null; const B = bbOf(P), w = B[2] - B[0], h = B[3] - B[1], pad = Math.max(4, Math.max(w, h) * 0.35);
    return [B[0] - pad, -B[3] - pad, w + 2 * pad, h + 2 * pad]; }, [gp && gp.id, A]); // eslint-disable-line
  const VB = gView || view, pxm = Math.min(bw / VB[2], 560 / VB[3]), H = VB[3] * pxm;
  /* the colour of every table: the last stage done on it */
  const top = {}; PC.forEach(p => { if (isD(p.id) && p.tabs) p.tabs.forEach(x => { const i = ORD.indexOf(p.stg); if (top[x.id] == null || i > top[x.id]) top[x.id] = i; }); });
  const today = PC.filter(p => p.day <= d && p.dEnd >= d), slots = today.filter(p => !isD(p.id) && inB(p));
  const lab1 = {}; { const seen = {}; slots.forEach(p => { const P = ptsOf(p); if (!P.length) return; const k = bbOf(P).map(v => Math.round(v)).join(','); if (seen[k]) lab1[seen[k]] += ' + ' + STG[p.stg].t; else { seen[k] = p.id; lab1[p.id] = 'ط' + (p.crew + 1) + ' · ' + STG[p.stg].t; } }); }
  const nD = PC.filter(p => isD(p.id)).length, wT = PC.reduce((a, p) => a + p.w, 0), wD = PC.filter(p => isD(p.id)).reduce((a, p) => a + p.w, 0), pct = wT ? Math.round(wD / wT * 100) : 0;
  const t0 = Object.values(st.done).length ? Math.min(...Object.values(st.done)) : null, gone = t0 ? Math.max(1, Math.ceil((Date.now() - t0) / 86400000)) : 0;
  const ahead = t0 ? Math.max(0, ...PC.filter(p => isD(p.id)).map(p => p.dEnd + 1)) : 0;
  const nm = p => STG[p.stg].t + ' · ' + p.lab;
  const place = (p, ok) => { if (isD(p.id)) return; const miss = (p.need || []).filter(id => !isD(id)).map(id => byId[id]).filter(Boolean);
    if (miss.length) { setMsg({ bad: 1, t: 'لسا ما بتركب: خلّص أول ' + miss.slice(0, 3).map(nm).join('، ') + (miss.length > 3 ? ' (+' + (miss.length - 3) + ')' : '') }); return; }
    if (ok === false) { setMsg({ bad: 1, t: 'مش مكانها 🙂 مكان «' + nm(p) + '» معلّم بخط أصفر متقطع على المخطط.' }); setFlash(p.id); setTimeout(() => setFlash(null), 1600); return; }
    const o = JSON.parse(JSON.stringify(st)); o.done[p.id] = Date.now(); put(o); setMsg({ t: '✓ انحطت: ' + nm(p) }); };
  const lift = p => { const o = JSON.parse(JSON.stringify(st)), after = PC.filter(q => isD(q.id) && (q.need || []).indexOf(p.id) >= 0); delete o.done[p.id]; after.forEach(q => { delete o.done[q.id]; }); put(o); setMsg({ t: '↩ رجعت للصينية: ' + nm(p) + (after.length ? ' (+' + after.length + ' قطعة فوقها)' : '') }); };
  /* 📣 guided actions: "I brought it", then every single action on the drawing; the last one closes the piece and the next order comes up */
  const say = t => { if (!voice || typeof window === 'undefined' || !window.speechSynthesis) return; try { window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'ar-JO'; window.speechSynthesis.speak(u); } catch (e) { } };
  const sayCmd = p => { if (!p) return; const c = cmdOf(p, X); say('اليوم ' + (p.day + 1) + '. ' + c.go + '. روح جيب: ' + c.bring.filter(Boolean).join('، ')); };
  useEffect(() => { if (gp) sayCmd(gp); }, [gp && gp.id, voice]); // eslint-disable-line
  const bring = () => { const o = JSON.parse(JSON.stringify(st)); (o.br = o.br || {})[gp.id] = Date.now(); put(o); setMsg({ t: '👍 تمام، هسا: ' + C.act }); say('هسا ' + C.act); };
  const tap = (i, all) => { if (!gp) return; if (!brought) { setMsg({ bad: 1, t: 'أول إشي جيب الأغراض واكبس «✓ جبتهم».' }); return; }
    const o = JSON.parse(JSON.stringify(st)), L = new Set(((o.at = o.at || {})[gp.id]) || []); if (all) A.forEach((_, k) => L.add(k)); else if (L.has(i)) L.delete(i); else L.add(i); o.at[gp.id] = [...L];
    if (L.size >= A.length) { o.done[gp.id] = Date.now(); const nx = crewL.find(q => q !== gp && !o.done[q.id] && (q.need || []).every(id => o.done[id])); setMsg({ t: '✓ خلصت «' + nm(gp) + '»' + (nx ? '. الأمر الجاي: ' + cmdOf(nx, X).go + ' · ' + nx.lab : '. خلص شغل الطاقم 🎉') }); }
    else if (!all && !L.has(i)) setMsg({ t: '↩ رجّعت: ' + A[i].lab }); else setMsg({ t: '✓ ' + A[i].lab + ' (' + L.size + '/' + A.length + ')' });
    put(o); };
  /* drag from the tray onto the board: the drop point (screen → metres) must fall on the piece's own place */
  const down = (e, p) => { if (isD(p.id) || !ptsOf(p).length) return; e.preventDefault(); setSel(p.id); setDrag({ id: p.id, x: e.clientX, y: e.clientY }); };
  useEffect(() => { if (!drag) return; const mv = e => setDrag(g => g && Object.assign({}, g, { x: e.clientX, y: e.clientY }));
    const up = e => { const p = byId[drag.id], sv = board.current && board.current.querySelector('svg'); setDrag(null); if (!p || !sv) return; const r = sv.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return; /* dropped outside the plan: back to the tray */
      const pt = sv.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const w = pt.matrixTransform(sv.getScreenCTM().inverse()), q = [w.x, -w.y], B = bbOf(ptsOf(p)), tol = Math.max(3, view[2] * 0.03);
      place(p, q[0] >= B[0] - tol && q[0] <= B[2] + tol && q[1] >= B[1] - tol && q[1] <= B[3] + tol); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); return () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); }; }); // eslint-disable-line
  const boardClick = e => { const sv = e.currentTarget, pt = sv.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const w = pt.matrixTransform(sv.getScreenCTM().inverse()), q = [w.x, -w.y];
    const inside = B => q[0] >= B[0] && q[0] <= B[2] && q[1] >= B[1] && q[1] <= B[3], tb = tabs.find(x => inside(bbOf(x.poly)));
    const L = tb ? PC.filter(p => p.tabs && p.tabs.some(x => x.id === tb.id)).sort((a, c) => ORD.indexOf(a.stg) - ORD.indexOf(c.stg)) : PC.filter(p => inB(p) && p.eq && inside(bbOf(ptsOf(p))));
    const hit = L.find(p => !isD(p.id)) || L[L.length - 1];
    if (hit) { setSel(hit.id); setDay(hit.day); } };
  const sp = sel && byId[sel], ST = X.ST, Y = X.Y, F = X.fix;
  const how = p => p.stg === 'F' ? (F ? F.lines : []) : p.stg === 'S' ? ['الأرجل ' + ST.nL + ' لكل إطار، أطوالها ' + ST.legH.map(r2).join(' / ') + ' m، والإطارات كل ' + r2(ST.tables[0].sp) + ' m تقريباً.', 'المائلة (Rafter) بميل ' + Math.round(Y.tilt) + '°، والتقوية المائلة بكل إطار، وتقوية X بالفتحات الطرفية.', 'المدادات الأفقية على ¼ و¾ طول اللوح، واستقامة ±5 mm قبل الألواح.']
    : p.stg === 'M' ? ['اللوح ' + r2(Y.mS) + ' × ' + r2(Y.mU) + ' m، ' + Y.nr + ' صف ألواح بالطاولة.', 'الملاقط بمنطقة التثبيت بدليل المصنّع، وعزم الشد حسب دليل الملاقط.', 'كل الطاولة بنفس اليوم عشان يتسكّر الـ string عليها.']
    : p.stg === 'E' ? ['كل string على طاولته: البداية (+) أول لوح والنهاية (−) آخر لوح حسب مخطط الـ Strings.', 'كونكترات MC4 أصلية بعدة الكبس، وملصق رقم الـ string على الطرفين.', 'فحص القطبية والـ Voc قبل ما يوصل على المدخل.']
    : p.stg === 'I' ? ['ثبّت الانفيرترات/الصناديق بالمكان المعلّم، بتهوية حسب الداتا شيت، ووصّل مداخل الـ Strings والتأريض.'] : p.stg === 'T' ? ['قاعدة خرسانية جاهزة، تنزيل بالكرين، توصيل LV/MV والتأريض.'] : p.stg === 'V' ? ['خندق ≈ 1.0 m، رمل وبلاط وشريط تحذير، نهايات 36 kV من فني معتمد، وفحص VLF.'] : ['تشغيل بلوك بلوك، فحص IEC 62446-1، التسليم والمخططات كما نُفّذت.'];
  const crews = Array.from({ length: X.teams }, (_, k) => k), maxMini = 230;
  return <div className="card noprint" id="x-puzzle" translate="no">
    <h2>🏗 التنفيذ يوم بيوم <small>خط زمني للمشروع ← بلوكاته ← أيام العمل · كل يوم: ▶ ابدأ ثم ✓ خلصنا · المقاسات حقيقية بالمتر</small></h2>
    {mode === '3d' ? null : <div className="xp-top">
      <div className="xp-clock"><div className="mute">📅 اليوم المخطط</div><b>{d + 1} / {X.days}</b><div className="mute">{X.teams} طاقم × {X.crew} أشخاص</div></div>
      <div className="xp-prog"><div className="mute">الإنجاز {nD} / {PC.length} قطعة · {pct}٪ من أيام العمل{t0 ? ' · بلّشت ' + new Date(t0).toLocaleDateString('en-GB') + ' (' + gone + ' يوم) والمنجز بيوصل لليوم ' + ahead + ' من الخطة' : ''}</div><div className="xp-bar"><i style={{ width: pct + '%' }} /></div>
        <div className="pz-leg">{ORD.filter(k => PC.some(p => p.stg === k)).map(k => <span key={k}><i style={{ background: STG[k].col }} />{k === 'F' && F ? STG.F.t + ' (' + F.short + ')' : STG[k].t}</span>)}</div></div>
      <div className="pz-nav"><button className={'sm' + (mode === '3d' ? ' pri' : '')} onClick={() => setMode('3d')}>🏗 3D يوم بيوم</button><button className={'sm' + (mode === 'guide' ? ' pri' : '')} onClick={() => setMode('guide')}>📣 وضع الأوامر</button><button className={'sm' + (mode === 'tray' ? ' pri' : '')} onClick={() => setMode('tray')}>🧩 البزل 2D</button><button className={'sm' + (voice ? ' on' : '')} onClick={() => setVoice(!voice)}>{voice ? '🔊' : '🔈'} صوت</button>{mode !== 'tray' ? null : <><button className="sm" disabled={d <= 0} onClick={() => setDay(Math.max(0, d - 1))}>‹ يوم قبل</button><button className="sm pri" onClick={() => setDay(null)}>اليوم الحالي</button><button className="sm" disabled={d >= X.days - 1} onClick={() => setDay(Math.min(X.days - 1, d + 1))}>يوم بعد ›</button>
        {X.plant ? <select value={String(b)} onChange={e => setBlk(e.target.value === 'all' ? 'all' : +e.target.value)}>{X.blocks.map(k => <option key={k} value={k}>بلوك {k + 1}</option>)}<option value="all">كل المحطة + MV</option></select> : null}</>}</div>
    </div>}
    {msg ? <div className={msg.bad ? 'warn' : 'ok'} style={{ margin: '4px 0' }}>{msg.t}</div> : null}
    {mode === '3d' ? <Day3D ctl={ctl} X={X} PC={PC} st={st} put={put} isD={isD} setMsg={setMsg} /> : <>
    <div className="pz-wrap">
      <div className="pz-board" ref={board}>
        <svg width="100%" height={H} viewBox={VB.join(' ')} onClick={gp ? undefined : boardClick} style={{ background: '#f8fafc', borderRadius: 8, touchAction: 'none' }}>
          {!X.plant ? <path d={dPoly(X.site)} fill="#eef2f7" stroke="#64748b" strokeWidth="1.5" vectorEffect="non-scaling-stroke" /> : null}
          {ORD.map((k, i) => { const T = tabs.filter(x => top[x.id] === i); return T.length ? <path key={k} d={T.map(x => dPoly(x.poly)).join('')} fill={STG[k].col} stroke="#0f172a" strokeWidth=".6" vectorEffect="non-scaling-stroke" /> : null; })}
          <path d={tabs.filter(x => top[x.id] == null).map(x => dPoly(x.poly)).join('')} fill="#fff" stroke="#94a3b8" strokeWidth=".8" vectorEffect="non-scaling-stroke" />
          {PC.filter(p => inB(p) && (p.eq || p.line)).map(p => <g key={p.id}>{(p.eq || []).map(e => { const [a, c] = e.sz || [1.6, 1.2]; return <rect key={e.id} x={e.p[0] - a / 2} y={-e.p[1] - c / 2} width={a} height={c} fill={isD(p.id) ? STG[p.stg].col : '#fff'} stroke={STG[p.stg].col} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />; })}
            {p.line ? <polyline points={p.line.map(q => q[0] + ',' + -q[1]).join(' ')} fill="none" stroke={STG.V.col} strokeOpacity={isD(p.id) ? 1 : 0.3} strokeWidth="3" vectorEffect="non-scaling-stroke" /> : null}</g>)}
          {!gp && slots.map(p => { const P = ptsOf(p); if (!P.length) return null; const B = bbOf(P), on = flash === p.id || sel === p.id; return <g key={'s' + p.id}><rect x={B[0] - 0.3} y={-B[3] - 0.3} width={B[2] - B[0] + 0.6} height={B[3] - B[1] + 0.6} fill={on ? 'rgba(250,204,21,.35)' : 'rgba(250,204,21,.12)'} stroke="#ca8a04" strokeWidth={on ? 3 : 2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
            {lab1[p.id] ? <text x={B[0]} y={-B[3] - 0.6} fontSize={Math.max(0.8, view[2] / 70)} fill={crewCol(p.crew)} fontWeight="700">{lab1[p.id]}</text> : null}</g>; })}
          {sp && ptsOf(sp).length ? (() => { const B = bbOf(ptsOf(sp)); return <rect x={B[0] - 0.5} y={-B[3] - 0.5} width={B[2] - B[0] + 1} height={B[3] - B[1] + 1} fill="none" stroke="#0ea5e9" strokeWidth="3" vectorEffect="non-scaling-stroke" />; })() : null}
          {gp ? A.map((a, i) => { const dn = aDone.indexOf(i) >= 0, nx = !dn && i === A.findIndex((_, k) => aDone.indexOf(k) < 0), col = STG[gp.stg].col, cls = 'pz-atom' + (nx ? ' pz-next' : '');
            const on = { onClick: e => { e.stopPropagation(); tap(i); }, style: { cursor: 'pointer' } }, tt = <title>{a.lab}</title>;
            if (a.k === 'pt') return <circle key={i} {...on} className={cls} cx={a.g[0]} cy={-a.g[1]} r={Math.max(a.r || 0.2, 7 / pxm)} fill={dn ? col : '#fff'} stroke={dn ? '#0f172a' : '#ea580c'} strokeWidth="2" vectorEffect="non-scaling-stroke">{tt}</circle>;
            if (a.k === 'line') return <g key={i} {...on} className={cls}><polyline points={a.g.map(q => q[0] + ',' + -q[1]).join(' ')} fill="none" stroke="transparent" strokeWidth="16" vectorEffect="non-scaling-stroke" /><polyline points={a.g.map(q => q[0] + ',' + -q[1]).join(' ')} fill="none" stroke={dn ? col : '#ea580c'} strokeWidth={dn ? 4 : 3} strokeDasharray={dn ? '' : '6 4'} vectorEffect="non-scaling-stroke" />{tt}</g>;
            if (a.k === 'poly') return <path key={i} {...on} className={cls} d={dPoly(a.g)} fill={dn ? col : 'rgba(255,255,255,.85)'} stroke={dn ? '#0f172a' : '#ea580c'} strokeWidth="1.5" strokeDasharray={dn ? '' : '5 3'} vectorEffect="non-scaling-stroke">{tt}</path>;
            return null; }) : null}
          {(() => { const L = [1, 2, 5, 10, 20, 50, 100, 200, 500].find(v => v * pxm > 80) || 1000, x0 = VB[0] + VB[2] * 0.03, y0 = VB[1] + VB[3] * 0.975; return <g><line x1={x0} y1={y0} x2={x0 + L} y2={y0} stroke="#0f172a" strokeWidth="3" vectorEffect="non-scaling-stroke" /><text x={x0 + L + VB[2] * 0.01} y={y0} fontSize={Math.max(0.3, VB[2] / 60)} fill="#0f172a">{L} m</text></g>; })()}
        </svg>
        <div className="mute" style={{ fontSize: 12 }}>{gp ? 'الرسم مكبّر على القطعة الحالية بمقياس حقيقي · البرتقالي المتقطع = لسا (اضغط عليه لما تخلصه) · الملوّن = خلص' : null}{gp ? null : <>المخطط بمقياس حقيقي ({r2(view[2])} m عرض تقريباً) · الأبيض = لسا · الأصفر المتقطع = قطع اليوم {d + 1} · اضغط على أي طاولة تشوف قطعتها.</>}</div>
      </div>
      {mode === 'guide' ? <div className="pz-tray pz-cmd">
        {X.teams > 1 ? <label className="mute">الطاقم: <select value={gCrew} onChange={e => setGCrew(+e.target.value)}>{crews.map(k => <option key={k} value={k}>طاقم {k + 1}</option>)}</select></label> : null}
        {gp ? <>
          <div className="pz-day" style={{ borderColor: STG[gp.stg].col }}>📣 اليوم {gp.day + 1}{gp.days > 1 ? '–' + (gp.dEnd + 1) : ''} · طاقم {gp.crew + 1}<div className="mute">القطعة {crewL.indexOf(gp) + 1} من {crewL.length} · {gp.lab}{gp.dims ? ' · ' + gp.dims : ''}</div></div>
          <div className={'pz-step' + (brought ? ' ok2' : ' now')}><b>1️⃣ يلا روح جيب:</b><ul>{C.bring.filter(Boolean).map((x, i) => <li key={i}>{x}</li>)}</ul>
            {brought ? <span className="ok">✓ جبتهم</span> : <button className="b pri" onClick={bring}>✓ جبتهم</button>}</div>
          <div className={'pz-step' + (brought ? ' now' : '')}><b>2️⃣ هسا {C.go}:</b> <div>{C.act}.</div>
            <div className="xp-bar" style={{ marginTop: 6 }}><i style={{ width: Math.round(aDone.length / Math.max(1, A.length) * 100) + '%' }} /></div>
            <div className="mute">{aDone.length} / {A.length} {C.unit} · المكان الجاي بيرمش بالبرتقالي بالرسم</div>
            {A.some(a => a.k === 'chk') ? <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>{A.map((a, i) => <label key={i}><input type="checkbox" checked={aDone.indexOf(i) >= 0} onChange={() => tap(i)} /> {a.lab}</label>)}</div> : null}
            <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}><button className="sm" disabled={!brought} onClick={() => tap(0, true)}>⏩ خلصت كلهم</button>{gp.stg === 'F' && F ? <button className="sm" onClick={() => setSel(sel === gp.id ? null : gp.id)}>🔩 طريقة التثبيت</button> : null}</div></div>
          <div className="mute">💡 {C.why}</div></>
          : gWait ? <div className="warn">⏳ الطاقم {gCrew + 1} مستني: لازم يخلص أول {(gWait.need || []).filter(id => !isD(id)).slice(0, 3).map(id => byId[id]).filter(Boolean).map(nm).join('، ')}</div>
          : <div className="ok">🎉 خلص شغل الطاقم {gCrew + 1} كامل.</div>}
      </div> : <div className="pz-tray">
        <div className="xp-k">🧰 صينية اليوم {d + 1}: القطع لكل طاقم</div>
        {crews.map(k => { const L = today.filter(p => p.crew === k); if (!L.length) return null; return <div key={k} className="pz-crew"><div className="pz-ch" style={{ color: crewCol(k) }}>● طاقم {k + 1}</div>
          {L.map(p => { const dn = isD(p.id), shape = ptsOf(p).length > 0; return <div key={p.id} className={'pz-pc' + (dn ? ' done' : '') + (sel === p.id ? ' sel' : '')} onClick={() => setSel(p.id)}>
            <div className="pz-pv" onPointerDown={e => down(e, p)} title={shape ? 'اسحبها لمكانها على المخطط' : ''} style={{ cursor: dn || !shape ? 'default' : 'grab' }}><PieceSVG p={p} pxm={pxm} max={maxMini} col={STG[p.stg].col} /></div>
            <div className="pz-tx"><b style={{ color: STG[p.stg].col }}>{STG[p.stg].t}</b> · {p.lab}<div className="mute">{p.qty ? p.qty + ' · ' : ''}{p.dims ? p.dims + ' · ' : ''}{p.h} ساعة عمل{p.days > 1 ? ' · ' + p.days + ' أيام (من ' + (p.day + 1) + ' لـ ' + (p.dEnd + 1) + ')' : ''}</div>
              {dn ? <span className="ok">✓ {new Date(st.done[p.id]).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })} <button className="sm" onClick={e => { e.stopPropagation(); lift(p); }}>↩ شيلها</button></span>
                : <button className="sm pri" onClick={e => { e.stopPropagation(); place(p, true); }}>✓ خلصت</button>}</div></div>; })}</div>; })}
        {!today.length ? <div className="mute">ما في قطع بهاليوم.</div> : null}
      </div>}
    </div>
    {sp ? <div className="pz-how"><div className="xp-k">📋 {STG[sp.stg].t} · {sp.lab} · طاقم {sp.crew + 1} · اليوم {sp.day + 1}{sp.days > 1 ? '–' + (sp.dEnd + 1) : ''}</div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}>{sp.stg === 'F' && F ? <div className="sldw" dangerouslySetInnerHTML={{ __html: fixDetailSVG(F, ST) }} /> : null}
        <ul style={{ flex: 1, minWidth: 240 }}>{sp.qty ? <li><b>الكمية:</b> {sp.qty}{sp.dims ? ' · المقاس الحقيقي ' + sp.dims : ''}</li> : null}{how(sp).map((x, i) => <li key={i}>{x}</li>)}
          {(sp.need || []).length ? <li className="mute">قبلها لازم تخلص: {sp.need.slice(0, 6).map(id => byId[id]).filter(Boolean).map(nm).join('، ')}{sp.need.length > 6 ? ' … (+' + (sp.need.length - 6) + ')' : ''}</li> : null}</ul></div></div> : null}
    </>}
    {drag && byId[drag.id] ? <div className="pz-ghost" style={{ left: drag.x, top: drag.y }}><PieceSVG p={byId[drag.id]} pxm={pxm} max={700} col={STG[byId[drag.id].stg].col} /></div> : null}
    {mode === '3d' ? <div className="mute tl-other">طرق عرض تانية لنفس الشغل: <button className="sm" onClick={() => setMode('guide')}>📣 وضع الأوامر</button> <button className="sm" onClick={() => setMode('tray')}>🧩 البزل 2D</button></div> : null}
    <div className="mute" style={{ marginTop: 6 }}>كل قطعة = شغل طاقم واحد بيوم عمل (أو أكثر إذا ذكرت)، بترتيب البناء من {X.plant ? 'بلوك 1' : 'أول طاولة'}: القواعد ← الهيكل ← الألواح ← الـ Strings. المعدلات من «معدلات الوقت» بخطة التنفيذ تحت{F && F.ppd ? '، والقواعد بمعدل ماكنة الدك ' + X.rates.ppd + ' عمود/يوم' : ''}.</div>
  </div>;
}

/* 🏗 the execution day by day in the project's OWN 3D drawing (Roof3D, the same as the design: tables, modules, steel, fixing, strings, cables,
   inverters, stations), cut to what is built on the day shown; the crews with their kit, today's work growing with the clock and the empty tables
   are added to that same scene (Build3D in host mode). The project has its timer, each sub-project (a block of a plant, a table of a small system)
   its own duration and countdown split into work days, and each day its own 8-hour clock. */
const hhmm = f => { const m = Math.round((7 + f * 8) * 60); return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); };
const dur = ms => { const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60, p = v => String(v).padStart(2, '0');
  return (d ? d + ' يوم و ' : '') + p(h) + ':' + p(m) + ':' + p(x); };
const SHIFT = 8 * 3600 * 1000;
function Day3D({ ctl, X, PC, st, put, isD, setMsg }) {
  const [d0, setD] = useState(null), [frac0, setFrac] = useState(1), [play, setPlay] = useState(false), [blk, setBlk] = useState(null), [focus, setFocus] = useState(null), [scene, setScene] = useState(null), [spSel, setSpSel] = useState(null), [tick, setTick] = useState(Date.now());
  /* 🏷 crew labels in the 3D: small number (default), full text, or hidden; remembered in this browser */
  const [labs, setLabs0] = useState(() => { try { return localStorage.getItem('sanamCrewLabs') || 'min'; } catch (e) { return 'min'; } }), setLabs = v => { setLabs0(v); try { localStorage.setItem('sanamCrewLabs', v); } catch (e) { } };
  const R0 = useMemo(() => ctl.roof(), [ctl.f.roof]), ground = ctl.f.mount === 'ground', Rv = ground ? Object.assign({}, R0, { hb: 0.02, hp: 0 }) : R0, z0 = ground ? 0 : +R0.hb || 0; // eslint-disable-line
  const nA = useMemo(() => { const m = {}; return p => m[p.id] != null ? m[p.id] : (m[p.id] = atomsOf(p, X).length); }, [X]);
  const I = useMemo(() => segIndex(X), [X]), own = useMemo(() => strOwner(X, I), [X, I]), ord = useMemo(() => strBuildOrder(X, own), [X, own]);
  const strOf = useMemo(() => { const m = {}; Object.keys(own).forEach(k => { (m[own[k].id] = m[own[k].id] || []).push(+k); }); return m; }, [own]);
  /* ── ONE state machine for the site: days go one after another. The day "now" is the first day whose work is not all in.
     It is either waiting for «▶ ابدأ» or running (its 8-hour clock ticking with the real time); «✓ خلصنا» closes it, and the next day waits for its own «▶ ابدأ».
     Looking at any other day (a click on the timeline) never builds or closes anything. ── */
  const dayOk = k => { const L = PC.filter(p => p.day <= k && p.dEnd >= k); return L.every(p => isD(p.id) || (p.dEnd > k && ((st.at || {})[p.id] || []).length >= Math.round(nA(p) * (k - p.day + 1) / Math.max(1, p.days)))); };
  /* a day is closed only by its own «✓ خلصنا» (st.closed); progress saved before that existed counts by its work (dayOk) */
  const legacy = !st.closed && Object.keys(st.done || {}).length > 0, isClosed = k => st.closed ? !!st.closed[k] : legacy && dayOk(k);
  let dNow = 0; while (dNow < X.days && isClosed(dNow)) dNow++;
  const allDone = dNow >= X.days, run = st.dayT && st.dayT.d === dNow ? st.dayT : null, live = !!(run || st.start);
  const d = d0 != null ? Math.max(0, Math.min(X.days - 1, d0)) : Math.min(X.days - 1, dNow);
  const kind = d < dNow ? 'done' : d === dNow ? (run ? 'run' : 'wait') : 'later';
  useEffect(() => { if (!live) return; const t = setInterval(() => setTick(Date.now()), 1000); return () => clearInterval(t); }, [live]);
  useEffect(() => { if (!play) return; const t = setInterval(() => setFrac(f => { if (f >= 1) { setPlay(false); return 1; } return Math.min(1, f + 0.0125); }), 150); return () => clearInterval(t); }, [play]);
  /* the clock of the day shown: the real one on the running day, 7:00 on a day not started, 15:00 on a closed day (or its replay) */
  const runF = run ? Math.max(0, Math.min(1, (tick - run.t0) / SHIFT)) : 0, frac = kind === 'run' ? runF : kind === 'done' ? frac0 : 0;
  const todayAll = PC.filter(p => p.day <= d && p.dEnd >= d), past = kind === 'done', open = past ? todayAll : todayAll.filter(p => !isD(p.id));
  const prog = useMemo(() => dayProgress(open, d, frac, nA), [open.map(p => p.id).join(), d, frac]); // eslint-disable-line
  const b = !X.plant ? null : blk != null ? blk : (() => { const q = todayAll.find(p => p.b != null && p.b >= 0); return q ? q.b : todayAll.some(p => p.b === -1) ? 'all' : X.blocks[0]; })();
  const inB = p => !X.plant || b === 'all' || p.b === b, vis = PC.filter(inB);
  /* what stands on the site: on a closed day, what the plan had built before it (its own work assembles again with the clock);
     on today or a later day, ONLY what is really done (a later day shows its work as orange, still to do) */
  const isB = p => past ? p.dEnd < d : isD(p.id), bk = d + '|' + (past ? 1 : 0) + '|' + Object.keys(st.done).length + '|' + Object.values(st.done).reduce((a, t) => (a + t) % 1e9, 0);
  const Yb = useMemo(() => yBuilt(X, isB, I, own), [bk, X]); // eslint-disable-line
  const Ub = useMemo(() => X.plant ? utBuilt(ctl.utilPlan(), X, isB, own) : null, [bk, X]); // eslint-disable-line
  const elB = useMemo(() => { const L = PC.filter(p => p.stg === 'I'); return !X.plant && L.length && L.every(isB) ? el3Of(ctl, R0, Yb) : null; }, [bk, X]); // eslint-disable-line
  const str = ctl.num('ns') > 0 ? { ns: ctl.num('ns'), nstr: ctl.num('nstr') || 0, nTot: (ctl.num('nstr') || 0) * (ctl.num('nInv') || 1) || null, invOf: X.plant ? (ctl.utilPlan() || {}).strInv || null : null } : null;
  const segS = id => { const P = I.by[id]; return P && P.S && isB(P.S); };
  const full = vis.filter(p => isB(p) && (p.stg === 'F' ? p.tabs.some(x => !segS(x.id)) : p.stg === 'O' ? PC.some(q => q.stg === 'F' && q.b === p.b && q.crew === p.crew && !isB(q)) : false));
  /* how much of a piece shows: the clock on a closed day (replay) or the running one; on a day not started only what is really in */
  const shownOf = p => kind === 'done' ? prog.shown[p.id] || 0 : Math.max(kind === 'run' ? prog.shown[p.id] || 0 : 0, ((st.at || {})[p.id] || []).length);
  const cur = open.filter(inB).map(p => ({ p, n: shownOf(p), today: true }));
  const ghost = X.tabs.filter(x => (!X.plant || b === 'all' || x.b === b) && !(I.by[x.id] && I.by[x.id].F && (isB(I.by[x.id].F) || open.indexOf(I.by[x.id].F) >= 0)));
  const now = {}; Object.keys(prog.now).forEach(k => { if (inB(prog.now[k].p)) now[k] = prog.now[k]; });
  /* 📏 the sizes the crew builds to, on the crew's label in the 3D and on the task */
  const r2 = v => Math.round(v * 100) / 100, dimOf = p => { const ST = X.ST, Y = X.Y; if (!ST || !Y) return p.dims || ''; const T = X.stT && p.tabs && p.tabs[0] && X.stT[p.tabs[0].tid] || ST.tables[0] || {};
    if (p.stg === 'S') return 'إطار كل ' + r2(T.sp || 0) + ' m · ' + ST.nL + ' أرجل ' + ST.legH.map(r2).join(' / ') + ' m · رافتر ' + r2(Y.S) + ' m · ميل ' + Math.round(Y.tilt) + '°';
    if (p.stg === 'F') return ST.nL + ' قواعد لكل إطار، بينها ' + r2(ST.legsS.length > 1 ? ST.legsS[1] - ST.legsS[0] : 0) + ' m · الإطارات كل ' + r2(T.sp || 0) + ' m';
    if (p.stg === 'M') return 'لوح ' + r2(Y.mS) + ' × ' + r2(Y.mU) + ' m · ' + Y.nr + ' صف بالطاولة';
    return ''; };
  const cName = k => X.plant && k === X.civil ? 'طاقم الكهرباء' : 'طاقم ' + (k + 1), crews = [...new Set(todayAll.map(p => p.crew))].sort((a, c) => a - c);
  useEffect(() => { const k = Object.keys(now)[0]; if (k != null) setFocus({ p: now[k].p, i: now[k].i, t: Date.now() }); }, [d, b, !!scene]); // eslint-disable-line
  /* ⏱ the timeline: the project → its blocks (sub-projects) → their work days */
  const SP = useMemo(() => subProjects(X), [X]), wD = p => isD(p.id) ? p.w : 0, wT = PC.reduce((a, p) => a + p.w, 0), wDone = PC.reduce((a, p) => a + wD(p), 0);
  const spNow = SP.find(s => s.id === spSel) || SP.find(s => s.d0 <= d && s.d1 >= d && (!X.plant || s.b === b)) || SP.find(s => s.d0 <= d && s.d1 >= d) || SP[0];
  const t0 = st.start || null, left = Math.max(0, X.days - dNow), eta = workDate(new Date(), left);
  const dayK = k => k < dNow ? 'done' : k === dNow ? (run ? 'run' : 'wait') : 'later';
  /* the one button that moves the site forward */
  const startDay = () => { const o = JSON.parse(JSON.stringify(st)); o.start = o.start || Date.now(); o.dayT = { d: dNow, t0: Date.now() }; put(o); setD(null); setPlay(false); setMsg({ t: '▶ بلّش شغل اليوم ' + (dNow + 1) + ' الساعة ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + '. العداد شغال والرسمة بتكبر مع الوقت. لما يخلص الدوام اكبس «✓ خلصنا شغل اليوم».' }); };
  const finish = () => { const k = dNow, o = JSON.parse(JSON.stringify(st)), t = Date.now(), L = PC.filter(p => p.dEnd <= k && !o.done[p.id]); let n = 0, ch = true;
    while (ch) { ch = false; L.forEach(p => { if (!o.done[p.id] && (p.need || []).every(id => o.done[id])) { o.done[p.id] = t; n++; ch = true; } }); }
    PC.filter(p => p.day <= k && p.dEnd > k && !o.done[p.id]).forEach(p => { const nn = nA(p), m = Math.round(nn * (k - p.day + 1) / Math.max(1, p.days)), A = new Set(((o.at = o.at || {})[p.id]) || []); for (let i = 0; i < m; i++) A.add(i); o.at[p.id] = [...A]; (o.br = o.br || {})[p.id] = o.br[p.id] || t; });
    if (!o.closed) { o.closed = {}; for (let j = 0; j < k; j++) o.closed[j] = t; } o.closed[k] = t;
    o.start = o.start || t; if (o.dayT && o.dayT.d === k) { (o.dayLog = o.dayLog || {})[k] = t - o.dayT.t0; } o.dayT = null;
    put(o); setD(k); setFrac(1); setPlay(false);
    setMsg({ t: '✓ خلص اليوم ' + (k + 1) + (o.dayLog && o.dayLog[k] ? ' بـ ' + dur(o.dayLog[k]) : '') + ' (' + n + ' شغلة خلصت). ' + (k + 1 < X.days ? 'اليوم ' + (k + 2) + ' مستني: اكبس «▶ ابدأ شغل اليوم ' + (k + 2) + '» لما تبلّشوا.' : 'خلص المشروع كامل 🎉') }); };
  /* ↩ re-open the last closed day (a mistake) */
  const undoLast = () => { const k = dNow - 1; if (k < 0) return; const o = JSON.parse(JSON.stringify(st)); PC.filter(p => p.dEnd >= k && o.done[p.id]).forEach(p => { delete o.done[p.id]; });
    PC.filter(p => p.day <= k && p.dEnd >= k && o.at && o.at[p.id]).forEach(p => { const m = Math.round(nA(p) * (k - p.day) / Math.max(1, p.days)); o.at[p.id] = o.at[p.id].filter(i => i < m); });
    if (o.dayLog) delete o.dayLog[k]; if (!o.closed) { o.closed = {}; for (let j = 0; j < k; j++) o.closed[j] = 1; } delete o.closed[k]; o.dayT = null; put(o); setD(k); setMsg({ t: '↩ رجع اليوم ' + (k + 1) + ' مش مخلّص. اكبس «▶ ابدأ» لما تشتغلوه.' }); };
  const go = p => { if (X.plant && p.b === -1 && b !== 'all') setBlk('all'); else if (X.plant && p.b != null && p.b >= 0 && p.b !== b) setBlk(p.b); setFocus({ p, i: Math.max(0, (prog.shown[p.id] || 0) - 1), t: Date.now() }); };
  const goDay = (k, s) => { setD(Math.max(0, Math.min(X.days - 1, k))); setFrac(1); setPlay(false); setBlk(s && X.plant && s.b != null ? s.b : null); };
  const strTxt = p => { const ks = (strOf[p.id] || []).sort((a, c) => ord[a] - ord[c]); if (!ks.length) return ''; const a = ord[ks[0]], z = ord[ks[ks.length - 1]];
    return 'String ' + a + (z !== a ? '–' + z : '') + ' بترتيب التنفيذ (بالتصميم S' + (ks[0] + 1) + (ks.length > 1 ? '…S' + (ks[ks.length - 1] + 1) : '') + ')'; };
  const spState = s => { const dn = s.pieces.every(p => isD(p.id)), pc = Math.round(s.pieces.reduce((a, p) => a + wD(p), 0) / Math.max(1e-6, s.w) * 100); return { dn, pc, cur: !dn && s.d0 <= dNow && s.d1 >= dNow, late: !dn && s.d1 < dNow }; };
  const N = X.days, pos = k => (k / N * 100) + '%', wid = n => (n / N * 100) + '%', pctAll = Math.round(wDone / Math.max(1e-6, wT) * 1000) / 10;
  /* a work day's counter: a closed day shows the time it took, the running day its live clock, the waiting one ▶ */
  const dayCtr = k => { const K = dayK(k); return K === 'done' ? '✓ ' + (st.dayLog && st.dayLog[k] ? dur(st.dayLog[k]).replace(/:\d\d$/, '') : '') : K === 'run' ? dur(tick - run.t0).replace(/:\d\d$/, '') : K === 'wait' ? '▶' : ''; };
  const dayFill = k => { const K = dayK(k); return K === 'done' ? 1 : K === 'run' ? runF : 0; };
  const kTxt = { done: '✓ خلص', run: '⏱ شغالين هسا', wait: '▶ مستني تبلّش', later: '⏳ لسا ما إجا دوره' };
  return <div className="b3-wrap">
    {/* ── 1. the project's timeline: one bar for the whole project, split into the blocks (each its own line), each block split into its work days ── */}
    <div className="tl">
      <div className="tl-head">
        <div><div className="mute">⏱ المشروع كامل</div><b className="tl-big">{N} يوم عمل</b></div>
        <div><div className="mute">خلص</div><b>{dNow} يوم</b></div>
        <div><div className="mute">باقي</div><b>{left} يوم</b>{left ? <div className="mute">بيخلص تقريباً {eta.toLocaleDateString('en-GB')}</div> : null}</div>
        <div><div className="mute">المنجز من الشغل</div><b>{pctAll}٪</b></div>
        <div><div className="mute">من أول يوم</div><b>{t0 ? dur(tick - t0) : '—'}</b>{t0 ? <div className="mute">بلّش {new Date(t0).toLocaleDateString('en-GB')} · الجمعة عطلة</div> : <div className="mute">بيبلّش مع أول «▶ ابدأ»</div>}</div>
      </div>
      <div className="tl-rows">
        <div className="tl-row tl-proj" title="المشروع كامل: اضغط على أي مكان لتروح على هاليوم" onClick={e => { const r = e.currentTarget.querySelector('.tl-track').getBoundingClientRect(); const f = (r.right - e.clientX) / r.width; if (f >= 0 && f <= 1) goDay(Math.floor(f * N)); }}>
          <span className="tl-lab">المشروع</span>
          <div className="tl-track"><i className="tl-fill" style={{ width: wid(dNow) }} />{run ? <i className="tl-runb" style={{ right: pos(dNow), width: wid(runF) }} /> : null}<i className="tl-now" style={{ right: pos(Math.min(dNow, N - 0.01)) }} /><i className="tl-view" style={{ right: pos(d), width: wid(1) }} /></div>
          <span className="tl-n">{dNow}/{N}</span></div>
        {SP.map(s => { const z = spState(s), on = spNow && spNow.id === s.id, dd = s.pieces.length ? Math.max(0, Math.min(s.days, dNow - s.d0)) : 0;
          return <div key={s.id} className={'tl-row' + (on ? ' on' : '') + (z.dn ? ' done' : '') + (z.cur ? ' cur' : '')} title={s.t + ' · من يوم ' + (s.d0 + 1) + ' لـ ' + (s.d1 + 1)} onClick={() => { setSpSel(s.id); goDay(z.dn || z.cur ? Math.max(s.d0, Math.min(s.d1, dNow)) : s.d0, s); }}>
            <span className="tl-lab">{s.t.split(':')[0]}</span>
            <div className="tl-track"><div className="tl-seg" style={{ right: pos(s.d0), width: wid(s.days) }}><i className="tl-fill" style={{ width: (dd / s.days * 100) + '%' }} /></div>{on ? <i className="tl-view" style={{ right: pos(d), width: wid(1) }} /> : null}</div>
            <span className="tl-n">{z.dn ? '✓' : dd + '/' + s.days}</span></div>; })}
      </div>
      {spNow ? <div className="tl-days"><div className="xp-k">📆 أيام «{spNow.t}» ({spNow.days} يوم، من يوم {spNow.d0 + 1} لـ {spNow.d1 + 1} بالمشروع) · اضغط على أي يوم تشوفه</div>
        <div className="tl-dlist">{Array.from({ length: spNow.days }, (_, i) => spNow.d0 + i).map((k, i) => { const K = dayK(k);
          return <button key={k} className={'tl-d ' + K + (k === d ? ' on' : '')} title={'يوم ' + (i + 1) + ' من «' + spNow.t + '» = يوم ' + (k + 1) + ' بالمشروع · ' + kTxt[K]} onClick={() => goDay(k)}>
            <b>{i + 1}</b><span>{dayCtr(k)}</span><i style={{ width: Math.round(dayFill(k) * 100) + '%' }} /></button>; })}</div></div> : null}
    </div>
    {/* ── 2. the day shown, and the ONE button that moves the site forward ── */}
    <div className={'b3-bar tl-bar ' + kind}>
      <div className="tl-dayt"><b>📅 اليوم {d + 1} من {N}</b><span className={'tl-k ' + kind}>{kTxt[kind]}</span>
        <span className="mute">🕖 {kind === 'run' ? hhmm(runF) + ' · مرّ ' + dur(tick - run.t0) + ' من 8 ساعات' : kind === 'done' ? (st.dayLog && st.dayLog[d] ? 'أخذ ' + dur(st.dayLog[d]) : 'خلص') : 'الدوام 7:00 – 15:00'}</span></div>
      {kind === 'run' ? <div className="xp-bar tl-dbar"><i style={{ width: Math.round(runF * 100) + '%', background: '#f97316' }} /></div> : null}
      <div className="tl-act">
        {allDone ? <span className="ok">🎉 خلص المشروع كامل</span>
          : run ? <button className="b tl-main tl-fin" onClick={finish}>✓ خلصنا شغل اليوم {dNow + 1}</button>
          : <button className="b pri tl-main" onClick={startDay}>▶ ابدأ شغل اليوم {dNow + 1}</button>}
        {kind !== 'run' && kind !== 'wait' && !allDone ? <button className="sm" onClick={() => goDay(dNow)}>↩ ارجع لليوم {dNow + 1}</button> : null}
        {kind === 'done' ? <button className="sm" onClick={() => { if (frac0 >= 1) setFrac(0); setPlay(!play); }}>{play ? '⏸ وقّف' : '🎬 أعد عرض هاليوم'}</button> : null}
        {kind === 'done' && d === dNow - 1 && !run ? <button className="sm" onClick={undoLast} title="إذا انكبست «خلصنا» بالغلط">↩ رجّع هاليوم مش مخلّص</button> : null}
      </div>
      {kind === 'later' ? <div className="mute tl-note">هاد يوم جاي: الرسمة بتوريك بس اللي خلص فعلاً، وشغل هاليوم بالبرتقالي (لسا). التقدم بيمشي بس بزر «▶ ابدأ» و«✓ خلصنا» لليوم الحالي.</div> : null}
    </div>
    <div className="b3-main">
      <div className="b3-view"><Safe3D onSave={() => ctl.projSave && ctl.projSave(false)}>
        <Roof3D R={Rv} img={ctl.f.roofImg} Y={Yb} sun={sunAt(ctl.num('lat') || 32, 80, 10)} sel={null} tool="select" el={elB} str={str} ut={Ub} utZone={X.plant ? String(b) : 'all'} height={540} bkey={bk} keepView onScene={setScene} onSelect={() => { }} onMove={() => { }} /></Safe3D>
        {scene ? <Build3D host={scene} X={X} z0={z0} full={full} cur={cur} now={now} ghost={ghost} focus={focus} crewN={X.crew} cName={cName} dimOf={dimOf} labels={labs} view={X.bb} /> : null}
        <div className="b3-leg"><span>🏗 نفس رسمة المشروع: اللي انبنى بس</span><span><i style={{ background: '#f97316', opacity: 0.5 }} />شغل اليوم اللي لسا</span><span><i style={{ background: '#fff', border: '1px solid #94a3b8' }} />طاولات لسا ما بلّشت</span><span>👷 الطاقم بخوذ صفرا مع ماكنته/أغراضه</span>
          <select style={{ width: 'auto' }} value={labs} title="لافتات الطواقم بالـ 3D" onChange={e => setLabs(e.target.value)}><option value="min">🏷 رقم الطاقم</option><option value="full">🏷 لافتات كاملة</option><option value="off">🚫 بدون لافتات</option></select></div></div>
      <div className="b3-tasks">
        <div className="xp-k">📋 مهام اليوم {d + 1} · {kTxt[kind]}</div>
        {crews.map(k => { const L = todayAll.filter(p => p.crew === k), cnow = kind === 'run' ? prog.now[k] : null; return <div key={k} className="b3-crew" style={{ borderColor: crewCol(k) }}>
          <div className="b3-ch" style={{ color: crewCol(k) }}>👷 {cName(k)} · {X.crew} عمال{cnow ? ' · 🧰 ' + kitOf(cnow.p.stg, X).t : ''}</div>
          {L.map(p => { const C = cmdOf(p, X), n = nA(p), dn = isD(p.id) && !past, sh = dn ? n : Math.min(n, shownOf(p)), on = cnow && cnow.p.id === p.id, sx = p.stg === 'E' ? strTxt(p) : '';
            return <div key={p.id} className={'b3-task' + (on ? ' on' : '') + (dn ? ' done' : '')} onClick={() => go(p)} title="اضغط عشان تروح عليها بالـ 3D">
              <div><b style={{ color: STG[p.stg].col }}>{C.go}</b> · {p.lab}{X.plant && p.b >= 0 ? ' (بلوك ' + (p.b + 1) + ')' : ''}{p.days > 1 ? ' · يوم ' + (d - p.day + 1) + ' من ' + p.days : ''}</div>
              {sx ? <div style={{ color: STG.E.col, fontWeight: 700 }}>{sx}</div> : null}
              {dimOf(p) ? <div style={{ fontWeight: 700 }}>📏 {dimOf(p)}</div> : null}
              {p.qty || p.dims ? <div className="mute">{p.qty || ''}{p.qty && p.dims ? ' · ' : ''}{p.dims || ''}</div> : null}
              <div className="mute">🧰 جيب: {C.bring.filter(Boolean).slice(0, 3).join('، ')}</div>
              <div className="xp-bar"><i style={{ width: Math.round(sh / Math.max(1, n) * 100) + '%', background: STG[p.stg].col }} /></div>
              <div className="mute">{dn ? '✓ خلصت' : sh + ' / ' + n + ' ' + C.unit + (on ? ' · شغالين هسا 👷' : '')}</div></div>; })}</div>; })}
        {!crews.length ? <div className="mute">ما في شغل بهاليوم.</div> : null}
      </div>
    </div>
  </div>;
}
