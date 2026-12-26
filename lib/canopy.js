/* 🏠 Rooftop projects drawn from now on (lay.auto): the usual roof objects are put on the roof with the first outline, and the canopy looks after itself:
   - nothing entered yet → the modules cover the whole roof, over the objects (as high as needed, inside the height limits);
   - a size is known (kWh bills, JD bills, loads or a typed kWp) → the design's modules stand low, around the objects, when that fits; when it doesn't,
     the structure goes up only as far as needed so they pass over the objects;
   - the structure lowered by hand → it opens up around whatever is higher than it, and the hand-set height is kept (lay.hMan).
   Ground mounts, pumps and projects drawn before this are left alone. Controller side; the objects are lib/engine/stdobj.js, the layout lib/engine/roof.js. */
import * as RF from './engine/roof';
import * as SO from './engine/stdobj';

/* a layout on its area alone: n modules wanted (null = as many as fit), no scheme limit */
const area = (ctl, R, n) => { const m0 = ctl.mod(), m = m0.L && m0.W ? m0 : (ctl.getModSpec(ctl.f.modP) || { L: 2.382, W: 1.134, Pmax: 620 }); return ctl.layoutOf(R, m, n || null, tiltOf(ctl, R), null); };
const LOW = 0.5, cp = R => JSON.parse(JSON.stringify(R)), up5 = h => Math.ceil(h * 20 - 1e-6) / 20;
export const onRoof = ctl => ctl.f.mount !== 'ground' && !ctl.isPump();
export const managed = (ctl, R) => !!(R && R.pts && R.pts.length > 2 && R.lay && R.lay.auto && onRoof(ctl));
/* the first drawing, before any size is known: the whole roof is shown covered. Off-grid has no scheme; shops, factories, farms… on the grid have no fixed kW limit,
   only a share of their consumption (the design says how much it takes) */
export const isFirst = (ctl, R) => !ctl.domGrid() /* a home on the grid is never shown past its scheme's limit */ && managed(ctl, R) && !!R.lay.first && !ctl.userSized() && !ctl.lastC;

/* a new or changed outline, before it is stored: the usual objects go on it, or are placed again while nobody touched them. An outline that comes with its
   own objects (traced from a photo) and objects somebody edited or removed are respected */
export function prepare(ctl, R0, R, o) { if (R0 && R.pts && R.pts.length < 3 && !SO.roofObjs(R).length && SO.roofObjs(R0).length) delete R.lay.stdK; /* everything wiped to start again */ if (!onRoof(ctl) || !R.pts || R.pts.length < 3) return ''; const L = R.lay, was = !!(R0 && R0.pts && R0.pts.length > 2), moved = !was || JSON.stringify(R0.pts) !== JSON.stringify(R.pts); let made = null;
  if (!was) { L.auto = 1; delete L.hMan; if (+L.over === 2) { RF.overOff(L); L.fill = 'design'; ['nMan', 'nReq', 'cs'].forEach(k => delete L[k]); } if (!ctl.userSized() && !ctl.lastC) L.first = 1; else delete L.first; }
  const own = SO.roofObjs(R), again = SO.stdKept(R) && (!R0 || JSON.stringify(R0.bld) === JSON.stringify(R.bld));
  if (!(o && o.noObj) && moved && L.auto && (again || (!was && !own.length && !L.stdK))) { R.bld = (R.bld || []).filter(b => !own.includes(b)).concat(made = SO.stdObjs(R)); if (made.length) L.stdK = SO.stdSig(R); }
  return made && !was && made.length ? '🏠 حطينا على السطح الأجسام المعتادة: ' + SO.stdText(made) + '. اسحبها أو عدّل أبعادها أو احذفها من «📦 الأجسام».' : ''; }
/* the button: the usual objects (again), also on an older project */
export function usual(ctl) { const R = ctl.roof(); if (!onRoof(ctl) || !R || R.pts.length < 3) return ''; const n = cp(R), own = SO.roofObjs(n); n.bld = (n.bld || []).filter(b => !own.includes(b)); const L = SO.stdObjs(n); n.bld = n.bld.concat(L); n.lay.auto = 1; delete n.lay.hMan; n.lay.stdK = SO.stdSig(n); ctl.roofSet(n);
  return L.length ? '✓ ' + SO.stdText(L) + ' انحطوا على السطح.' : 'السطح أصغر من إنه يساع الأجسام المعتادة.'; }
/* the project switched between roof and ground: untouched usual objects belong to the roof only */
export function mountSwap(ctl) { const R = ctl.roof(); if (!R || R.pts.length < 3) return; const n = cp(R), L = n.lay;
  if (onRoof(ctl)) { if (L.auto || SO.roofObjs(n).length) return; prepare(ctl, null, n); }
  else { if (!L.auto) return; if (SO.stdKept(n)) { const own = SO.roofObjs(n); n.bld = n.bld.filter(b => !own.includes(b)); delete L.stdK; } if (RF.isOver(L)) { RF.overOff(L); L.fill = 'design'; delete L.nMan; delete L.cs; } ['auto', 'first', 'hMan', 'cTilt'].forEach(k => delete L[k]); L.h1 = LOW; }
  ctl.roofSet(n); }
/* the height was changed by a person: keep it; a cover goes on as a canopy that opens around what it no longer clears */
export function byHand(R0, R) { const a = R0 && R0.lay, L = R.lay; if (!a || !L || !R0.pts || R0.pts.length < 3 || (+a.h1 || 0) === (+L.h1 || 0) || (a.over || 0) !== (L.over || 0)) return; if (L.auto) L.hMan = 1; if (L.over) { L.over = 2; L.overH0 = +L.h1 || 0; } }

/* the tilt of a drawing that has none typed yet: only the first cover uses one of its own, so a deep roof stays inside the height limits */
export const tiltOf = (ctl, R) => { const t = ctl.num('tilt'); return t != null ? t : RF.isOver(R && R.lay) && R.lay.cTilt > 0 && managed(ctl, R) ? +R.lay.cTilt : 0; };
/* the objects with the 0.3 m the layout keeps around them */
const wide = R => { const q = cp(R); q.bld = (q.bld || []).map(b => { if (!b.pts || b.pts.length < 3 || !b.h) return b; const n = b.pts.length, x = b.pts.reduce((s, p) => s + p[0], 0) / n, y = b.pts.reduce((s, p) => s + p[1], 0) / n; return Object.assign({}, b, { pts: b.pts.map(p => { const d = Math.hypot(p[0] - x, p[1] - y) || 1, k = 1 + 0.5 / d; return [x + (p[0] - x) * k, y + (p[1] - y) * k]; }) }); }); return q; };
/* structure height that clears the parapet and every object it can within the limit (the front edge) */
export function clearH(ctl, R) { const H = ctl.hLim(R), q = cp(R); Object.assign(q.lay, { over: 1, fill: 'max', cs: 2, off: [], h1: LOW }); ['nMan', 'nReq', 'shift', 'nUse', 'pos'].forEach(k => delete q.lay[k]); const Y = area(ctl, q), up = [LOW, (+q.hp || 0) + 0.1].concat(RF.overClash(wide(q), Y, true).map(c => c.need)).filter(h => h <= H.f + 1e-6);
  const h = Math.min(H.f, up5(Math.max(...up))); return { h, rear: Y && Y.n ? h + Y.S * Math.sin(Y.b) : 0, lim: H }; }
/* the cover over the whole roof */
function cover(ctl, R) { const L = R.lay, keepN = L.over && L.fill === 'count'; if (!L.over) L.overH0 = L.hMan ? +L.h1 || 0 : LOW; L.over = 2; L.cs = 2; if (L.struct === 'multi') L.struct = 'auto'; if (!keepN) { L.fill = 'max'; delete L.nMan; delete L.nReq; }
  if (ctl.num('tilt') == null) { let b = null; for (const t of [15, 12, 10, 8, 5]) { L.cTilt = t; const x = clearH(ctl, R); if (!b || x.rear < b.rear - 0.01) b = Object.assign({ t }, x); if (x.rear <= x.lim.r + 1e-6) break; } L.cTilt = b.t; if (!L.hMan) L.h1 = b.h; } else if (!L.hMan) L.h1 = clearH(ctl, R).h; }

/* put the canopy where the present inputs want it; true = the drawing changed */
export function place(ctl) { const R = ctl.roof(); if (!managed(ctl, R) || ctl.viewOnly || ctl.frozen) return false; const L = R.lay, was = JSON.stringify(R), N = ctl.lastC ? ctl.lastC.nModules : 0;
  if (L.first && (ctl.userSized() || ctl.lastC)) { delete L.first; if (ctl.userSized() && +L.over === 2) { RF.overOff(L); L.fill = 'design'; ['nMan', 'nReq', 'cs'].forEach(k => delete L[k]); } } // the first input: from the cover to the design's own modules
  if (L.fitD && !L.hMan) { RF.overOff(L); delete L.cs; }
  if ((L.fill || 'design') !== 'design') { if (+L.over === 2 && !ctl.userSized()) cover(ctl, R); }
  else if (N > 0 && !L.hMan) { const at = h => { const q = cp(R); q.lay.h1 = h; const Y = area(ctl, q, N); return Y ? Y.n : 0; }, H = ctl.hLim(R), top = Math.min(H.f, up5(Math.max(0, ...SO.roofObjs(R).filter(b => b.kind !== 'opening' && b.kind !== 'keepout' && !b.block).map(b => +b.h || 0)) + 0.25)); L.h1 = LOW;
    if (at(LOW) < N) { if (top > LOW && at(top) >= N) { let a = Math.round(LOW * 20), b = Math.round(top * 20); while (b - a > 1) { const m = (a + b) >> 1; if (at(m / 20) >= N) b = m; else a = m; } L.h1 = b / 20; } // the lowest height that seats them all
      else { const q = cp(R); cover(ctl, q); Object.assign(q.lay, { fill: 'design', fitD: 1 }); const Y = area(ctl, q, N); // up to the edge, over the objects: what is still short needs more area
        if (Y && Y.n > at(LOW)) Object.assign(L, q.lay); } } }
  const now = JSON.stringify(R); if (now === was) return false; ctl.set('roof', now); ctl.RC = null; return true; }
/* what the roof can hold for the tool's own pick: the cover, objects included */
export function holds(ctl, m, tilt) { const R = ctl.roof(); if (!managed(ctl, R) || R.lay.hMan) return null; const q = cp(R); RF.overOff(q.lay); q.lay.off = []; cover(ctl, q); const Y = ctl.layoutOf(q, m, null, tilt, null); return Y ? Y.n : 0; }
export function autoHeight(ctl) { const R = ctl.roof(); if (!R || !R.lay.hMan) return; ctl.snap(); delete R.lay.hMan; ctl.set('roof', JSON.stringify(R)); ctl.RC = null; place(ctl); ctl.syncLater(); ctl.emit(); }
/* one line for the drawing tab: where the modules are now and why */
export function say(ctl, R, Y) { if (!managed(ctl, R) || !Y || !Y.n) return ''; const L = R.lay, objs = SO.roofObjs(R), h = Math.round(Y.h1 * 100) / 100 + ' m'; if (!objs.length && !L.first) return '';
  if (L.hMan) return '✋ ارتفاع الهيكل ' + h + ' حطيته بإيدك، والألواح فاتحة حوالين أي جسم أعلى منه.';
  if (isFirst(ctl, R)) return '🏠 الألواح مغطية السطح كله: ' + Y.n + ' لوح على هيكل بارتفاع ' + h + (+L.cTilt > 0 && ctl.num('tilt') == null ? ' وميل مؤقت ' + L.cTilt + '°' : '') + '. دخّل فاتورتك (دينار أو kWh) أو أحمالك أو حجم النظام kWp، والأداة بتوزّع العدد المطلوب بس' + '.';
  if ((L.fill || 'design') === 'design') return Y.h1 <= LOW + 0.01 ? '🏠 المساحة بتكفي: الألواح موزّعة حوالين الأجسام على هيكل واطي (' + h + ').' : '🏠 المساحة حوالين الأجسام ما بتكفي، فارتفع الهيكل لـ ' + h + ' عشان الألواح تمر فوقها' + (L.fitD ? '، لحد حافة السطح' : '') + '.';
  return RF.isOver(L) ? '🏠 الألواح فوق الأجسام على هيكل بارتفاع ' + h + '. إذا نزّلته، بتفتح حوالين الأجسام.' : ''; }
