'use client';
/* 🧩 Installation puzzle (lib/engine/puzzle.js): the site plan at real scale with an empty slot for every piece of work, and a tray with the pieces of
   the chosen work day for every crew. When a crew finishes a piece the site engineer drags it from the tray onto its slot (or taps ✓); it snaps in and
   the plan fills up in the colour of the stage (foundations → steel → modules → strings). A piece only goes in once the pieces under it are done.
   Progress is kept with the project (field xPuz) and in this browser. */
import { useState, useEffect, useRef, useMemo } from 'react';
import { buildPuzzle, STG, ORD, crewCol } from '@/lib/engine/puzzle';
import { fixDetailSVG } from '@/lib/engine/fixing';

const EMPTY = () => ({ v: 1, done: {} });
const r2 = x => Math.round(x * 100) / 100;
const bbOf = P => P.reduce((a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[0]), Math.max(a[3], q[1])], [1e9, 1e9, -1e9, -1e9]);
const dPoly = P => 'M' + P.map(q => r2(q[0]) + ' ' + r2(-q[1])).join('L') + 'Z';
/* the world points of a piece (its tables' corners, its equipment footprint, its route) */
const ptsOf = p => (p.tabs ? p.tabs.flatMap(x => x.poly) : []).concat(p.eq ? p.eq.flatMap(e => { const [a, b] = e.sz || [1.6, 1.2]; return [[e.p[0] - a / 2, e.p[1] - b / 2], [e.p[0] + a / 2, e.p[1] + b / 2]]; }) : []).concat(p.line || []);

function PieceSVG({ p, pxm, max, col }) { const P = ptsOf(p); if (!P.length) return <div className="pz-noshape">بدون قطعة على المخطط</div>;
  const b = bbOf(P), w = Math.max(0.5, b[2] - b[0]), h = Math.max(0.5, b[3] - b[1]), k = Math.min(1, max / Math.max(w * pxm, h * pxm)), W = Math.max(14, w * pxm * k), H = Math.max(14, h * pxm * k);
  return <svg width={W} height={H} viewBox={(b[0] - 0.2) + ' ' + (-b[3] - 0.2) + ' ' + (w + 0.4) + ' ' + (h + 0.4)} className="pz-mini" style={{ overflow: 'visible' }}>
    {(p.tabs || []).map(x => <path key={x.id} d={dPoly(x.poly)} fill={col} fillOpacity=".85" stroke="#0f172a" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
    {(p.eq || []).map(e => { const [a, c] = e.sz || [1.6, 1.2]; return <rect key={e.id} x={e.p[0] - a / 2} y={-e.p[1] - c / 2} width={a} height={c} fill={col} stroke="#0f172a" strokeWidth="1" vectorEffect="non-scaling-stroke" />; })}
    {p.line ? <polyline points={p.line.map(q => q[0] + ',' + -q[1]).join(' ')} fill="none" stroke={col} strokeWidth="4" vectorEffect="non-scaling-stroke" /> : null}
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
  const [day, setDay] = useState(null), [blk, setBlk] = useState(null), [sel, setSel] = useState(null), [drag, setDrag] = useState(null), [msg, setMsg] = useState(null), [bw, setBw] = useState(700), [flash, setFlash] = useState(null);
  useEffect(() => { const el = board.current; if (!el || typeof ResizeObserver === 'undefined') return; const ro = new ResizeObserver(() => setBw(el.clientWidth || 700)); ro.observe(el); return () => ro.disconnect(); }, []);
  const put = o => { setSt(o); const j = JSON.stringify(o); try { localStorage.setItem(key, j); } catch (e) { } ctl.set('xPuz', j);
    clearTimeout(saveT.current); saveT.current = setTimeout(() => { if (ctl.sess && ctl.curPid && ctl.projSave) ctl.projSave(false); }, 4000); };
  useEffect(() => () => clearTimeout(saveT.current), []);
  const PC = X.pieces || [], byId = useMemo(() => { const m = {}; PC.forEach(p => { m[p.id] = p; }); return m; }, [PC]);
  const isD = id => !!st.done[id], todo = PC.filter(p => !isD(p.id)), curDay = todo.length ? Math.min(...todo.map(p => p.day)) : X.days - 1, d = day == null ? Math.max(0, curDay) : day;
  const first = todo.find(p => p.day === curDay), b = blk != null ? blk : X.plant ? (first && first.b != null && first.b >= 0 ? first.b : (X.blocks || [0])[0]) : null;
  /* what the board shows: one block of a plant (its tables + its equipment, the MV / commissioning pieces on "all"), or the whole small system */
  const tabs = useMemo(() => X.tabs.filter(x => !X.plant || b === 'all' || x.b === b), [X, b]);
  const inB = p => !X.plant || b === 'all' || p.b === b || (p.b === -1 && b === 'all');
  const view = useMemo(() => { const P = tabs.flatMap(x => x.poly).concat(X.plant ? PC.filter(p => inB(p) && (p.eq || p.line)).flatMap(ptsOf) : X.site);
    const B = P.length ? bbOf(P) : X.bb, pad = Math.max(2, (B[2] - B[0]) * 0.04); const hh = B[3] - B[1] + 2 * pad; return [B[0] - pad, -B[3] - pad, B[2] - B[0] + 2 * pad, hh + Math.max(3, hh * 0.08)]; } /* room under the plan for the scale bar */, [tabs, X, b]); // eslint-disable-line
  const pxm = Math.min(bw / view[2], 560 / view[3]), H = view[3] * pxm;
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
  return <div className="card noprint" id="x-puzzle">
    <h2>🧩 بزل التركيب: المشروع مقسّم أيام عمل حسب الطاقم <small>اسحب القطعة لمكانها على المخطط لما تخلص · المقاسات حقيقية بالمتر</small></h2>
    <div className="xp-top">
      <div className="xp-clock"><div className="mute">📅 اليوم المخطط</div><b>{d + 1} / {X.days}</b><div className="mute">{X.teams} طاقم × {X.crew} أشخاص</div></div>
      <div className="xp-prog"><div className="mute">الإنجاز {nD} / {PC.length} قطعة · {pct}٪ من أيام العمل{t0 ? ' · بلّشت ' + new Date(t0).toLocaleDateString('en-GB') + ' (' + gone + ' يوم) والمنجز بيوصل لليوم ' + ahead + ' من الخطة' : ''}</div><div className="xp-bar"><i style={{ width: pct + '%' }} /></div>
        <div className="pz-leg">{ORD.filter(k => PC.some(p => p.stg === k)).map(k => <span key={k}><i style={{ background: STG[k].col }} />{k === 'F' && F ? STG.F.t + ' (' + F.short + ')' : STG[k].t}</span>)}</div></div>
      <div className="pz-nav"><button className="sm" disabled={d <= 0} onClick={() => setDay(Math.max(0, d - 1))}>‹ يوم قبل</button><button className="sm pri" onClick={() => setDay(null)}>اليوم الحالي</button><button className="sm" disabled={d >= X.days - 1} onClick={() => setDay(Math.min(X.days - 1, d + 1))}>يوم بعد ›</button>
        {X.plant ? <select value={String(b)} onChange={e => setBlk(e.target.value === 'all' ? 'all' : +e.target.value)}>{X.blocks.map(k => <option key={k} value={k}>بلوك {k + 1}</option>)}<option value="all">كل المحطة + MV</option></select> : null}</div>
    </div>
    {msg ? <div className={msg.bad ? 'warn' : 'ok'} style={{ margin: '4px 0' }}>{msg.t}</div> : null}
    <div className="pz-wrap">
      <div className="pz-board" ref={board}>
        <svg width="100%" height={H} viewBox={view.join(' ')} onClick={boardClick} style={{ background: '#f8fafc', borderRadius: 8, touchAction: 'none' }}>
          {!X.plant ? <path d={dPoly(X.site)} fill="#eef2f7" stroke="#64748b" strokeWidth="1.5" vectorEffect="non-scaling-stroke" /> : null}
          {ORD.map((k, i) => { const T = tabs.filter(x => top[x.id] === i); return T.length ? <path key={k} d={T.map(x => dPoly(x.poly)).join('')} fill={STG[k].col} stroke="#0f172a" strokeWidth=".6" vectorEffect="non-scaling-stroke" /> : null; })}
          <path d={tabs.filter(x => top[x.id] == null).map(x => dPoly(x.poly)).join('')} fill="#fff" stroke="#94a3b8" strokeWidth=".8" vectorEffect="non-scaling-stroke" />
          {PC.filter(p => inB(p) && (p.eq || p.line)).map(p => <g key={p.id}>{(p.eq || []).map(e => { const [a, c] = e.sz || [1.6, 1.2]; return <rect key={e.id} x={e.p[0] - a / 2} y={-e.p[1] - c / 2} width={a} height={c} fill={isD(p.id) ? STG[p.stg].col : '#fff'} stroke={STG[p.stg].col} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />; })}
            {p.line ? <polyline points={p.line.map(q => q[0] + ',' + -q[1]).join(' ')} fill="none" stroke={STG.V.col} strokeOpacity={isD(p.id) ? 1 : 0.3} strokeWidth="3" vectorEffect="non-scaling-stroke" /> : null}</g>)}
          {slots.map(p => { const P = ptsOf(p); if (!P.length) return null; const B = bbOf(P), on = flash === p.id || sel === p.id; return <g key={'s' + p.id}><rect x={B[0] - 0.3} y={-B[3] - 0.3} width={B[2] - B[0] + 0.6} height={B[3] - B[1] + 0.6} fill={on ? 'rgba(250,204,21,.35)' : 'rgba(250,204,21,.12)'} stroke="#ca8a04" strokeWidth={on ? 3 : 2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
            {lab1[p.id] ? <text x={B[0]} y={-B[3] - 0.6} fontSize={Math.max(0.8, view[2] / 70)} fill={crewCol(p.crew)} fontWeight="700">{lab1[p.id]}</text> : null}</g>; })}
          {sp && ptsOf(sp).length ? (() => { const B = bbOf(ptsOf(sp)); return <rect x={B[0] - 0.5} y={-B[3] - 0.5} width={B[2] - B[0] + 1} height={B[3] - B[1] + 1} fill="none" stroke="#0ea5e9" strokeWidth="3" vectorEffect="non-scaling-stroke" />; })() : null}
          {(() => { const L = [1, 2, 5, 10, 20, 50, 100, 200, 500].find(v => v * pxm > 80) || 1000, x0 = view[0] + view[2] * 0.03, y0 = view[1] + view[3] * 0.975; return <g><line x1={x0} y1={y0} x2={x0 + L} y2={y0} stroke="#0f172a" strokeWidth="3" vectorEffect="non-scaling-stroke" /><text x={x0 + L + view[2] * 0.01} y={y0} fontSize={Math.max(0.8, view[2] / 60)} fill="#0f172a">{L} m</text></g>; })()}
        </svg>
        <div className="mute" style={{ fontSize: 12 }}>المخطط بمقياس حقيقي ({r2(view[2])} m عرض تقريباً) · الأبيض = لسا · الأصفر المتقطع = قطع اليوم {d + 1} · اضغط على أي طاولة تشوف قطعتها.</div>
      </div>
      <div className="pz-tray">
        <div className="xp-k">🧰 صينية اليوم {d + 1}: القطع لكل طاقم</div>
        {crews.map(k => { const L = today.filter(p => p.crew === k); if (!L.length) return null; return <div key={k} className="pz-crew"><div className="pz-ch" style={{ color: crewCol(k) }}>● طاقم {k + 1}</div>
          {L.map(p => { const dn = isD(p.id), shape = ptsOf(p).length > 0; return <div key={p.id} className={'pz-pc' + (dn ? ' done' : '') + (sel === p.id ? ' sel' : '')} onClick={() => setSel(p.id)}>
            <div className="pz-pv" onPointerDown={e => down(e, p)} title={shape ? 'اسحبها لمكانها على المخطط' : ''} style={{ cursor: dn || !shape ? 'default' : 'grab' }}><PieceSVG p={p} pxm={pxm} max={maxMini} col={STG[p.stg].col} /></div>
            <div className="pz-tx"><b style={{ color: STG[p.stg].col }}>{STG[p.stg].t}</b> · {p.lab}<div className="mute">{p.qty ? p.qty + ' · ' : ''}{p.dims ? p.dims + ' · ' : ''}{p.h} ساعة عمل{p.days > 1 ? ' · ' + p.days + ' أيام (من ' + (p.day + 1) + ' لـ ' + (p.dEnd + 1) + ')' : ''}</div>
              {dn ? <span className="ok">✓ {new Date(st.done[p.id]).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })} <button className="sm" onClick={e => { e.stopPropagation(); lift(p); }}>↩ شيلها</button></span>
                : <button className="sm pri" onClick={e => { e.stopPropagation(); place(p, true); }}>✓ خلصت</button>}</div></div>; })}</div>; })}
        {!today.length ? <div className="mute">ما في قطع بهاليوم.</div> : null}
      </div>
    </div>
    {sp ? <div className="pz-how"><div className="xp-k">📋 {STG[sp.stg].t} · {sp.lab} · طاقم {sp.crew + 1} · اليوم {sp.day + 1}{sp.days > 1 ? '–' + (sp.dEnd + 1) : ''}</div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}>{sp.stg === 'F' && F ? <div className="sldw" dangerouslySetInnerHTML={{ __html: fixDetailSVG(F, ST) }} /> : null}
        <ul style={{ flex: 1, minWidth: 240 }}>{sp.qty ? <li><b>الكمية:</b> {sp.qty}{sp.dims ? ' · المقاس الحقيقي ' + sp.dims : ''}</li> : null}{how(sp).map((x, i) => <li key={i}>{x}</li>)}
          {(sp.need || []).length ? <li className="mute">قبلها لازم تخلص: {sp.need.slice(0, 6).map(id => byId[id]).filter(Boolean).map(nm).join('، ')}{sp.need.length > 6 ? ' … (+' + (sp.need.length - 6) + ')' : ''}</li> : null}</ul></div></div> : null}
    {drag && byId[drag.id] ? <div className="pz-ghost" style={{ left: drag.x, top: drag.y }}><PieceSVG p={byId[drag.id]} pxm={pxm} max={700} col={STG[byId[drag.id].stg].col} /></div> : null}
    <div className="mute" style={{ marginTop: 6 }}>كل قطعة = شغل طاقم واحد بيوم عمل (أو أكثر إذا ذكرت)، بترتيب البناء من {X.plant ? 'بلوك 1' : 'أول طاولة'}: القواعد ← الهيكل ← الألواح ← الـ Strings. المعدلات من «معدلات الوقت» بخطة التنفيذ تحت{F && F.ppd ? '، والقواعد بمعدل ماكنة الدك ' + X.rates.ppd + ' عمود/يوم' : ''}.</div>
  </div>;
}
