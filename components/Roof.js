'use client';
import { boards } from '@/lib/engine/busbar';
import { elCards } from '@/lib/engine/elcards';
import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import * as RF from '@/lib/engine/roof';
import * as FX from '@/lib/engine/fixing';
import * as EL from '@/lib/engine/elec';
import J from '@/lib/engine/jo-rules';
import * as DR from '@/lib/engine/derate';
import { detectRoof, orthogonalize } from '@/lib/engine/vision';
import { toRuby } from '@/lib/engine/sketchup';
import { stdKept } from '@/lib/engine/stdobj';
import { OBJ_PRESETS, presetOf, guessKind, rectPts, objMarks, groupLabels } from '@/lib/engine/objects';
import * as SC from '@/lib/engine/sitecheck';
import dynamic from 'next/dynamic';
import { wiringSpec } from '@/lib/engine/wiring';
import { Ti } from './Ti';
import { Search, Undo2, Crosshair, Box as BoxI, Map as MapI, Shapes, Plus, Minus, Blend } from 'lucide-react';
import { partAtClick, partFind } from '@/lib/engine/parts';
const Wiring3D = dynamic(() => import('./Wiring3D'), { ssr: false, loading: () => <div className="mute" style={{ height: 520, display: 'grid', placeItems: 'center' }}>جاري تحميل رسمة التوصيلات…</div> });
export const load3D = () => import('./Roof3D');
const Roof3D = dynamic(load3D, { ssr: false, loading: () => <div className="rf-3d mute" style={{ height: 520, display: 'grid', placeItems: 'center' }}>جاري تحميل العرض الثلاثي الأبعاد…</div> });
import { fmt, CITIES } from '@/lib/controller';
import { Component } from 'react';

/* any 3D failure (old page after a site update → missing file, no WebGL, a bad shape) stays inside this box instead of taking the whole page down */
const GL_STEPS = [
  'بمتصفح Chrome: الإعدادات ← النظام ← شغّل «استخدام تسريع الرسومات عند توفره» ← اكبس «إعادة التشغيل».',
  'بمتصفح Edge: الإعدادات ← النظام والأداء ← شغّل «استخدام تسريع الرسومات عند توفره» ← اكبس «إعادة التشغيل».',
  'إذا التسريع شغّال أصلاً: سكّر كل نوافذ المتصفح وافتحه من جديد (كروم بيوقف WebGL للموقع بعد ما كرت الشاشة يعلّق، ولا يرجع إلا بعد إعادة التشغيل).',
  'للتأكد: اكتب chrome://gpu (أو edge://gpu) بشريط العنوان، لازم يكون جنب WebGL2 مكتوب Hardware accelerated.',
  'إذا لسا ما زبط: حدّث المتصفح وتعريف كرت الشاشة (Windows Update أو موقع Intel/NVIDIA/AMD).'];
export class Safe3D extends Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { try { console.warn('3D view failed:', err); } catch (e) { } }
  render() {
    const e = this.state.err; if (!e) return this.props.children;
    const m = String((e && (e.message || e.name)) || e), chunk = /chunk|loading.*(module|css)|failed to fetch|importing a module/i.test(m), gl = /webgl/i.test(m), gk = e && e.gl;
    return <div className="rf-3d" style={{ minHeight: 520, display: 'grid', placeItems: 'center', textAlign: 'center', padding: 24 }}><div>
      <div className="warn" style={{ marginBottom: 12 }}>{chunk ? 'الموقع انعمله تحديث وهاي الصفحة مفتوحة من قبل التحديث، فملف العرض الثلاثي الأبعاد القديم ما عاد موجود. احفظ المشروع وحدّث الصفحة.' : gl ? (gk === 'gl1' ? 'المتصفح أو تعريف كرت الشاشة قديم (بيدعم WebGL 1 بس)، والعرض الثلاثي الأبعاد بدّه WebGL 2. الرسمة 2D وكل الحسابات شغالة عادي.' : 'المتصفح ما شغّل WebGL حتى بأخف الإعدادات (تسريع الرسومات مطفي أو المتصفح وقّفه)، فالعرض الثلاثي الأبعاد مش متاح هون. الرسمة 2D وكل الحسابات شغالة عادي.') : 'صار خطأ بالعرض الثلاثي الأبعاد. شغلك ما راح، ارجع للرسمة 2D أو جرّب مرة ثانية.'}</div>
      {gl && <ol dir="rtl" style={{ textAlign: 'right', margin: '0 auto 12px', maxWidth: 560, fontSize: 13, lineHeight: 1.7, paddingInlineStart: 20 }}>{GL_STEPS.map((t, i) => <li key={i}>{t}</li>)}</ol>}
      <div className="mute" style={{ fontSize: 12, marginBottom: 12, direction: 'ltr' }} translate="no">{m.slice(0, 200)}</div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
        {chunk && <button className="on" onClick={async () => { try { await this.props.onSave(); } catch (x) { } location.reload(); }}>💾 احفظ وحدّث الصفحة</button>}
        {!chunk && <button onClick={() => this.setState({ err: null })}>↻ جرّب مرة ثانية</button>}
        {this.props.onBack && <button onClick={() => { this.setState({ err: null }); this.props.onBack(); }}>🗺 رجوع للرسمة 2D</button>}
      </div></div></div>;
  }
}

const MODES_AZ = [['pan', '✋ تحريك'], ['sys', '✥ حرّك المنظومة'], ['loc', '📍 حدد الموقع'], ['wand', '🪄 كشف السطح من الصورة'], ['roof', '⬠ رسم سطح الألواح (PV)'], ['zone', '🟩 المنطقة المسموحة (محل)'], ['nbr', '🏙 رسم مبنى مجاور (للظل)'], ['bld', '📦 جسم/غرفة على السطح'], ['tree', '🌳 شجرة'], ['edge', '📐 حافة الاتجاه'], ['scale', '📏 مقياس الرسم'], ['move', '↔ تعديل/إضافة نقاط'], ['del', '🗑 حذف']];
const MODES_SH = [['pan', '✋ تحريك'], ['sys', '✥ حرّك المنظومة'], ['nbr', '🏙 رسم مبنى مجاور (للظل)'], ['bld', '📦 جسم/غرفة على السطح'], ['tree', '🌳 شجرة'], ['drop', '⬇ نزول الكوابل (الدرج)'], ['inv', '🔌 مكان الانفيرتر'], ['load', '📍 مكان الأحمال (اللوحة الرئيسية)'], ['eroom', '⚡ غرفة الكهرباء (يدوي)'], ['move', '↔ تعديل/إضافة نقاط'], ['del', '🗑 حذف']];
const M_LAT = 110574, mLon = lat => 111320 * Math.cos(lat * Math.PI / 180);

function tiles(lat0, lon0, view, z, g, cap) { // satellite tiles covering the view (world metres): Google (Map Tiles API through /api/gtile) or Esri World Imagery
  if (lat0 == null || lon0 == null) return []; const n = Math.pow(2, z), toLon = x => lon0 + x / mLon(lat0), toLat = y => lat0 + y / M_LAT;
  const tx = lon => Math.floor((lon + 180) / 360 * n), ty = lat => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n); };
  const x0 = tx(toLon(view[0])), x1 = tx(toLon(view[2])), y0 = ty(toLat(view[3])), y1 = ty(toLat(view[1])), out = [];
  if ((x1 - x0 + 1) * (y1 - y0 + 1) > (cap || 64)) return [];
  const lonOf = x => x / n * 360 - 180, latOf = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI;
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push({ k: (g ? 'g' : 'e') + z + '/' + y + '/' + x, url: g ? '/api/gtile?z=' + z + '&x=' + x + '&y=' + y : 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/' + z + '/' + y + '/' + x,
    x: (lonOf(x) - lon0) * mLon(lat0), y: (latOf(y) - lat0) * M_LAT, w: (lonOf(x + 1) - lonOf(x)) * mLon(lat0), h: (latOf(y) - latOf(y + 1)) * M_LAT });
  return out; }


/* several AI passes on the same image → one answer: the roof outline most passes agree on (highest mean overlap), objects seen by most passes (averaged) */
const polyIoU = (A, B) => { const xs = A.concat(B).map(p => p[0]), ys = A.concat(B).map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), N = 40; let i = 0, u = 0;
  for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const x = x0 + (a + 0.5) * (x1 - x0) / N, y = y0 + (b + 0.5) * (y1 - y0) / N, p = RF.inside(A, x, y), q = RF.inside(B, x, y); if (p && q) i++; if (p || q) u++; } return u ? i / u : 0; };
const pickRoof = (rs, centre) => { let ok = rs.filter(r => r && r.found && r.roof && r.roof.length >= 3); if (centre) { const c = ok.filter(r => RF.inside(r.roof, 0.5, 0.5)); if (c.length) ok = c; } if (!ok.length) return rs.find(r => r && !r.error) || rs[0];
  const sc = ok.map(r => ok.reduce((a, q) => a + (q === r ? 0 : polyIoU(r.roof, q.roof)), 0)), k = sc.indexOf(Math.max(...sc)), med = a => { const v = a.filter(x => x > 0).sort((p, q) => p - q); return v.length ? v[Math.floor(v.length / 2)] : 0; };
  return Object.assign({}, ok[k], { mpp: med(ok.map(r => r.mpp)) || ok[k].mpp, agree: ok.length > 1 ? Math.round(sc[k] / (ok.length - 1) * 100) : 100, passes: ok.length }); };
/* objects from several passes are merged in lib/engine/sitecheck.js (overlap IoU, medians, one-pass detections dropped) */
/* image placement: centre at world (0,0), I = { w, h, mpp, rot (image "up" azimuth, ° clockwise from North) } */
const imgToW = (I, px, py) => { const r = (I.rot || 0) * Math.PI / 180, dx = (px - I.w / 2) * I.mpp, dy = -(py - I.h / 2) * I.mpp; return [dx * Math.cos(r) + dy * Math.sin(r), -dx * Math.sin(r) + dy * Math.cos(r)]; };
const wToImg = (I, x, y) => { const r = (I.rot || 0) * Math.PI / 180, dx = x * Math.cos(r) - y * Math.sin(r), dy = x * Math.sin(r) + y * Math.cos(r); return [dx / I.mpp + I.w / 2, -dy / I.mpp + I.h / 2]; };
/* sun position (solar time): elevation and azimuth from South, West + (PVsyst convention) */
export const sunAt = (lat, doy, hr) => { const d = 23.45 * Math.sin(2 * Math.PI * (284 + doy) / 365) * Math.PI / 180, f = lat * Math.PI / 180, w = 15 * (hr - 12) * Math.PI / 180;
  const se = Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(w), el = Math.asin(se); return { el: el * 180 / Math.PI, az: Math.atan2(Math.sin(w), Math.cos(w) * Math.sin(f) - Math.tan(d) * Math.cos(f)) * 180 / Math.PI }; };
const hull = P => { const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); } return lo.slice(0, -1).concat(up.slice(0, -1)); };
/* snapping a box object to the roof: its rotation to the roof edges' directions (within 4°), its sides flush with a parallel roof edge (within 35 cm) */
const snapAng = (a, P) => { for (let i = 0; P && i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], e = Math.atan2(q[0] - p[0], q[1] - p[1]) * 180 / Math.PI;
    for (let k = 0; k < 4; k++) { const c = e + k * 90, d = ((a - c) % 360 + 540) % 360 - 180; if (Math.abs(d) < 4) return ((c % 360) + 360) % 360; } } return a; };
const snapEdge = (b, P) => { if (!b || !b.rect || !P || P.length < 3 || b.ref === 'ground') return; const r = b.rect, a = (+r.rot || 0) * Math.PI / 180, ax = [[Math.cos(a), -Math.sin(a)], [Math.sin(a), Math.cos(a)]], C = P.reduce((q, p) => [q[0] + p[0] / P.length, q[1] + p[1] / P.length], [0, 0]);
  for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 0.5) continue; const u = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], nn = [-u[1], u[0]];
    if (!ax.some(d => Math.abs(d[0] * u[1] - d[1] * u[0]) < 0.05)) continue; const t = (r.cx - p[0]) * u[0] + (r.cy - p[1]) * u[1]; if (t < -0.5 || t > L + 0.5) continue;
    const pts = rectPts(r), ds = pts.map(z => (z[0] - p[0]) * nn[0] + (z[1] - p[1]) * nn[1]), inn = (C[0] - p[0]) * nn[0] + (C[1] - p[1]) * nn[1] > 0, gap = inn ? Math.min(...ds) : Math.max(...ds);
    if (Math.abs(gap) < 0.35 && Math.abs(gap) > 1e-4) { r.cx = Math.round((r.cx - gap * nn[0]) * 1000) / 1000; r.cy = Math.round((r.cy - gap * nn[1]) * 1000) / 1000; } }
  b.pts = rectPts(r); };
const cen = P => [P.reduce((a, q) => a + q[0], 0) / P.length, P.reduce((a, q) => a + q[1], 0) / P.length];
/* obstacle heights: "roof" = height above your roof; "ground" = height from the ground, minus your building height */
/* a neighbouring building (for the shading): height from the ground = its floors × 3.2 m, default 2 floors */
const nbrOf = (n, pts, rect) => { const fl = 2, hg = Math.round(fl * 3.2 * 10) / 10; return Object.assign({ name: 'مبنى مجاور ' + (n.bld.filter(b => b.kind === 'neighbour').length + 1), kind: 'neighbour', pts, ref: 'ground', hg, h: Math.max(0, Math.round((hg - (+n.hb || 0)) * 100) / 100), floors: fl, hAuto: false }, rect ? { rect } : {}); };
/* raise & grow stops: from the start height up to the limit (5 cm steps), keep the lowest height of each new, bigger module count */
let GS = { k: '', v: [] };
function growStops(ctl, R, b0, lim) { const q0 = JSON.parse(JSON.stringify(R)); ['h1', 'fill', 'nMan', 'nReq', 'cs', 'off', 'grow', 'shift', 'nUse', 'over', 'overH0'].forEach(k => { delete q0.lay[k]; });
  const k = [JSON.stringify(q0), b0, lim, ctl.f.tilt, ctl.f.modP, ctl.f.mount, ctl.f.city].join('|'); if (GS.k === k) return GS.v; const out = [];
  for (let i = 0, N = Math.round((lim - b0) / 0.05); i <= N; i++) { const h = Math.round((b0 + i * 0.05) * 100) / 100, q = JSON.parse(JSON.stringify(q0)); if (q.lay.struct !== 'multi') q.lay.struct = 'auto'; Object.assign(q.lay, { h1: h, fill: 'max', cs: 2, off: [] });
    const y = ctl.layoutNC(q), n = y ? y.n : 0; if (!out.length || n > out[out.length - 1].n) out.push({ h, n }); }
  GS = { k, v: out.length ? out : [{ h: b0, n: 0 }] }; return GS.v; }
/* objects found on the photo replace the usual ones the tool had put, unless somebody edited those */
const dropStd = n => { if (stdKept(n)) n.bld = n.bld.filter(b => !b.std); };
const fixH = n => { const hb = +n.hb || 0; (n.bld || []).forEach(b => { if (b.ref === 'ground' && b.hg !== '' && b.hg != null) b.h = Math.max(0, Math.round((+b.hg - hb) * 100) / 100); });
  (n.trees || []).forEach(t => { if (t.ref === 'ground' && t.hg !== '' && t.hg != null) t.h = Math.max(0, Math.round((+t.hg - hb) * 100) / 100); }); };
const loadImg = (src, cors) => new Promise((res, rej) => { const im = new Image(); if (cors) im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = rej; im.src = src; });
function downscale(file, max) { return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => loadImg(fr.result).then(im => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas');
  c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res({ src: c.toDataURL('image/jpeg', 0.82), w: c.width, h: c.height, ow: im.width }); }).catch(rej); fr.onerror = rej; fr.readAsDataURL(file); }); }

/* the electrical room, the loads and the cable runs for the 3D view (from the electrical design) */
/* what stands inside the DC boxes of a rooftop / small ground system, for the detailed 3D (components/elec3d.js combinerBox): the strings on each + / − bar pair (one pair per MPPT),
   the string fuse (0 = not needed), the DC switch and the busbar. boxes = the field combiner boxes, dcb = the box beside the inverters */
function elDet(ctl, E) { const P = re => (E.prot || []).find(x => re.test(x.k)), A = x => { const m = x && x.spec.match(/(\d+(?:\.\d+)?)\s*A/); return m ? +m[1] : 0; }, m = ctl.mod() || {}, nS = (E.routes || []).length, nI = ctl.num('nInv') || 1, nstr = ctl.num('nstr') || 1, perM = Math.max(1, (ctl.lastC && ctl.lastC.perMPPT) || 1); if (!nS) return null;
  const fuse = A(P(/^(فيوز String|قاطع String)/)), Io = 1.25 * (m.Isc || 0) * perM, bd = boards(E, { nInv: nI, perM, nBat: 0, ph3: true }), iso = Math.max(A(P(/^مفتاح فصل DC/)), [16, 25, 32, 40, 63, 80, 100, 125, 160, 200, 250, 400].find(x => x >= Io) || 630), dm = E.cab.find(x => x.id === 'dcm'), dc = E.cab.find(x => x.id === 'dc'), sq = x => x ? +((x.spec.match(/([\d.]+) mm²/) || [])[1] || 0) : 0;
  const base = { fuse, why: perM + ' string على كل MPPT، التيار العكسي ≤ تحمّل اللوح (IEC 62548)', iso, bus: bd ? bd.dc.bus : 63, Io, ucpv: Math.round(1.2 * (ctl.num('ns') || 1) * (m.Voc || 0)), A: sq(dm || dc), np: 1 }, chunk = (L, n) => { const o = []; for (let i = 0; i < L.length; i += n) o.push(L.slice(i, i + n)); return o; };
  const boxes = E.cb ? E.cb.boxes.map(b => { const k0 = b.strs[0] || 0; return Object.assign({}, base, { id: b.id, inv: Math.floor(k0 / nstr) + 1, groups: chunk(b.strs, Math.max(1, Math.ceil(b.strs.length / Math.max(1, b.outs)))).map(L => ({ mp: Math.floor((L[0] % nstr) / perM) + 1, ss: L.map(k => k + 1) })) }); }) : null;
  const all = E.cb ? boxes.flatMap(b => b.groups.map((g, i) => ({ mp: g.mp, ss: [b.id + ' خرج ' + (i + 1)] }))) : chunk(Array.from({ length: Math.min(nS, nstr) }, (_, k) => k), perM).map((L, i) => ({ mp: i + 1, ss: L.map(k => k + 1) }));
  return { boxes, nInv: nI, dcb: Object.assign({}, base, { id: 'DC', inv: 1, groups: all.slice(0, 14) }, E.cb ? { fuse: 0, why: 'الفيوزات بصناديق التجميع على رأس الـ strings' } : null) }; }
export function el3Of(ctl, R, Yv) { const E = ctl.lastE, G = E && E.geo; if (!G) return null; const ac = E.cab.find(x => x.id === 'ac'), dc = E.cab.find(x => x.id === 'dc'), bc = E.cab.find(x => x.id === 'bat'), sec = x => x ? x.spec.match(/(\d+×)?[\d.]+ mm²/) && x.spec.match(/(\d+×)?[\d.]+ mm²/)[0] : '';
    const dm = E.cab.find(x => x.id === 'dcm'), cbOf = []; if (E.cb) E.cb.boxes.forEach((b, i) => b.strs.forEach(k => { cbOf[k] = i; }));
    return { G, mode: E.mode, inv: E.invAt, nInv: ctl.num('nInv') || 1, nBat: ctl.hasBat() ? ctl.num('bN') || 0 : 0, routes: (E.routes || []).map(r => r.c), nStr: (E.routes || []).length, dcRuns: E.dcRuns || (E.routes || []).length * 2,
      cb: E.cb ? { boxes: E.cb.boxes.map(b => ({ id: b.id, c: b.c, n: b.strs.length, outs: b.outs })), of: cbOf, sec: sec(dm) } : null,
      dc: { sec: sec(dc), L: dc ? dc.Lmax : 0 }, ac: { sec: sec(ac), L: ac ? ac.L : 0 }, bat: bc ? { sec: sec(bc), L: bc.L } : null, h1: Yv ? +Yv.h1 || 0.5 : 0.5, pts: R && R.pts, mech: ctl.isOff() ? null : (ctl.f.mech || 'netOn'), ph: ctl.isOff() ? ctl.f.iPh : ctl.subPh(),
      bd: boards(E, { nInv: ctl.num('nInv') || 1, perM: (ctl.lastC && ctl.lastC.perMPPT) || 1, nBat: ctl.hasBat() ? ctl.num('bN') || 1 : 0, ph3: (ctl.isOff() ? ctl.f.iPh : ctl.subPh()) === '3ph' }), det: elDet(ctl, E), cards: elCards(ctl, E, Yv) }; }


export default function Roof({ ctl, part }) {
  const AZ = part !== 'shade', MODES = AZ ? MODES_AZ : MODES_SH;
  const R0 = ctl.roof() || RF.blankRoof(), [mode, setMode] = useState(!ctl.viewOnly && AZ && R0.pts.length < 3 ? 'roof' : 'pan'), [draft, setDraft] = useState([]), [hover, setHover] = useState(null);
  const [wir3, setWir3] = useState(false);
  const [locQ, setLocQ] = useState(''), [siteA, setSiteA] = useState(''), [altOpen, setAltOpen] = useState(false);
  const [utZ, setUtZ] = useState('all'), [utN, setUtN] = useState(true);
  const [rcMsg, setRcMsg] = useState(''), [qAdd, setQAdd] = useState(1), [secS, setSecS] = useState(null), [tool3, setTool3] = useState('select'), [foc3, setFoc3] = useState(0), [lk3, setLk3] = useState(null), [xr3, setXr3] = useState(false), [gimg, setGimg] = useState(true), [pick, setPick] = useState(null), nPrev = useRef(null), [nDelta, setNDelta] = useState(0), [view3, setView3] = useState(false), [str3, setStr3] = useState(true), [sh, setSh] = useState({ on: 1, doy: 355, hr: 10 }), [full, setFull] = useState(false), [v, setV] = useState({ cx: 0, cy: 0, s: 12 }), [sel, setSel] = useState(null), [rect, setRect] = useState({ a: 20, b: 12, r: 0 }), [shd, setShd] = useState(null), [busy, setBusy] = useState(false);
  const svg = useRef(null), drag = useRef(null), Wpx = 900, Hpx = 520, R = R0, L = R.lay;
  const I = ctl.f.roofImg && R.img ? R.img : null, [sc, setSc] = useState([]), [scD, setScD] = useState(''), [tol, setTol] = useState(32), [vmsg, setVmsg] = useState('');
  const lat = ctl.num('lat'), lon = ctl.num('lon'), tilt = ctl.num('tilt');
  const E2 = ctl.lastE;
  const setRoomAt = p => { commit(n => { n.lay.roomPos = p; }); setVmsg('⚡ غرفة الكهرباء انحطت هون. اسحبها لتغيّر مكانها، واختار طابقها تحت. «غرفة الكهرباء تلقائي» من قائمة الكليك اليمين بترجّعها لأقرب مكان للأحمال.'); };
  const setLoadAt = p => { commit(n => { n.lay.loadPos = p; }); setVmsg('📍 انحدد مكان الأحمال (اللوحة الرئيسية). غرفة الكهرباء انحطت لحالها ' + (ctl.f.mount === 'ground' ? 'جنب الأحمال من جهة الألواح' : 'جوّا المبنى أقرب ما يكون للأحمال') + '، والكوابل بتنحسب منها. اختار تحت بأي طابق الأحمال وبأي طابق الغرفة.'); };
  const commit = (fn, o) => { const R1 = ctl.roof() || R, n = JSON.parse(JSON.stringify(R1)); fn(n); if (n.lay.nMan !== R1.lay.nMan || n.lay.fill !== R1.lay.fill) delete n.lay.nReq; /* from the roof as it is now, not as it was at this render: a delayed call (goBest after an analysis) must not bring back an older drawing */ ctl.roofDraw(n, o); setShd(null); }; // a count the user picks replaces the remembered one
  const Y = AZ ? null : ctl.roofLayout(R), Yv = Y || (R.pts.length > 2 ? ctl.roofLayout(R) : null);
  useEffect(() => { const t = setTimeout(() => { load3D().catch(() => { }); }, 1200); return () => clearTimeout(t); }, []); // fetch the 3D file with this page version, so a later site update can't break it
  useEffect(() => { const n = Yv ? Yv.n : null; if (nPrev.current != null && n != null && n !== nPrev.current) setNDelta(n - nPrev.current); nPrev.current = n; }, [Yv && Yv.n]); // eslint-disable-line
  /* near-shading loss of this drawing (updates when the roof, objects, tilt or structure height change) */
  const [sloss, setSloss] = useState(null), lkey = Yv && Yv.n ? [ctl.f.roof, ctl.f.tilt, ctl.f.ns, Yv.n].join('|') : '';
  useEffect(() => { if (!lkey) { setSloss(null); return; } setSloss('…'); const t = setTimeout(() => { ctl.shadeLoss().then(x => setSloss(x || null)).catch(e => setSloss({ err: e.message })); }, 600); return () => clearTimeout(t); }, [lkey]); // eslint-disable-line
  useEffect(() => { if (!AZ && Y && Y.n && !shd) calc(); }, [ctl.f.roof, ctl.f.tilt, Y && Y.n]); // eslint-disable-line
  /* 🎯 back to the drawing: fits the roof (and the objects around it) in the view, wherever the map was moved to */
  const fitDraw = () => { const P = R.pts.concat(...(R.bld || []).map(b => b.pts || [])); if (P.length < 2) { setV(o => ({ ...o, cx: 0, cy: 0, s: Math.max(o.s, 4) })); return; }
    const b = P.reduce((a, p) => [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
    setV({ cx: (b[0] + b[2]) / 2, cy: (b[1] + b[3]) / 2, s: Math.max(1, Math.min(200, Wpx / (b[2] - b[0] + 8), Hpx / (b[3] - b[1] + 8))) }); };
  useEffect(() => { if (R.pts.length > 2) fitDraw(); }, []); // eslint-disable-line
  /* Google satellite (same imagery as Google Maps) when the server has a key, else Esri */
  const [gOn, setGOn] = useState(false), [gAttr, setGAttr] = useState('Google');
  useEffect(() => { fetch('/api/gtile?status=1').then(r => r.json()).then(j => setGOn(!!j.on)).catch(() => setGOn(false)); }, []);

  const SX = x => Wpx / 2 + (x - v.cx) * v.s, SY = y => Hpx / 2 - (y - v.cy) * v.s;
  const GL = groupLabels(R.bld, sel && sel[0] === 'bld' ? sel[1] : -1); // equal tanks / AC units share one label
  const toW = e => { const r = svg.current.getBoundingClientRect(), px = (e.clientX - r.left) * Wpx / r.width, py = (e.clientY - r.top) * Hpx / r.height;
    return [Math.round(((px - Wpx / 2) / v.s + v.cx) * 20) / 20, Math.round((-(py - Hpx / 2) / v.s + v.cy) * 20) / 20]; };
  const ortho = (p, e) => { const d = draft; if (!e.shiftKey || !d.length) return p; const q = d[d.length - 1]; return Math.abs(p[0] - q[0]) > Math.abs(p[1] - q[1]) ? [p[0], q[1]] : [q[0], p[1]]; };
  const nearVert = (p, tol) => { let best = null; const t = tol / v.s, chk = (arr, kind, i) => arr.forEach((q, j) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < t && (!best || d < best.d)) best = { kind, i, j, d }; });
    chk(R.pts, 'roof', 0); R.bld.forEach((b, i) => chk(b.pts, 'bld', i)); R.trees.forEach((t, i) => chk([[t.x, t.y]], 'tree', i)); return best; };

  const nearEdge = p => { const t = 10 / v.s; let best = null; const chk = arr => arr.forEach((a, j) => { const b = arr[(j + 1) % arr.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy; let u = L2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2 : 0; u = Math.max(0, Math.min(1, u));
      const d = Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy); if (d < t && (!best || d < best.d)) best = { a, b, d }; }); if (R.pts.length > 2) chk(R.pts); R.bld.forEach(b => chk(b.pts)); return best; };
  /* objects: find, move, edit (shared by the 2D editor, the 3D view and the side panel) */
  const objAt = p => { for (let i = R.trees.length - 1; i >= 0; i--) { const t = R.trees[i]; if (Math.hypot(t.x - p[0], t.y - p[1]) < Math.max(+t.r || 1, 8 / v.s)) return ['tree', i]; }
    for (let i = R.bld.length - 1; i >= 0; i--) if (RF.inside(R.bld[i].pts, p[0], p[1])) return ['bld', i]; return null; };
  const shift = (n, kind, i, dx, dy) => { if (kind === 'tree') { n.trees[i].x = Math.round((+n.trees[i].x + dx) * 100) / 100; n.trees[i].y = Math.round((+n.trees[i].y + dy) * 100) / 100; return; }
    const b = n.bld[i]; b.pts = b.pts.map(q => [Math.round((q[0] + dx) * 1000) / 1000, Math.round((q[1] + dy) * 1000) / 1000]); if (b.rect) { b.rect.cx += dx; b.rect.cy += dy; } };
  const moveObj = (kind, i, dx, dy) => commit(n => { shift(n, kind, i, dx, dy); const b = kind === 'bld' ? n.bld[i] : null; // snap to the 25 cm roof grid
    if (b && b.rect) { const sx = Math.round(b.rect.cx * 4) / 4 - b.rect.cx, sy = Math.round(b.rect.cy * 4) / 4 - b.rect.cy; b.rect.cx += sx; b.rect.cy += sy; b.pts = rectPts(b.rect); snapEdge(b, n.pts); } });
  /* SketchUp-style: draw the footprint, push/pull heights, rotate the building to its true orientation */
  const southEdge = P => { let bi = 0, ba = 1e9; P.forEach((_, i) => { const z = Math.abs(RF.edgeAz(P, i)); if (z < ba) { ba = z; bi = i; } }); return bi; };
  const onDraw = pts => { commit(n => { n.pts = pts.map(p => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]); if (!(+n.hb > 0)) n.hb = 3; n.lay.edge = southEdge(n.pts); n.lay.azMode = 'edge'; fixH(n); });
    setTool3('push'); setVmsg('✓ انرسمت حدود المبنى (' + fmt(Math.abs(RF.area(pts)), 1) + ' m²). هلق ⬆ اسحب سطح المبنى لفوق لترفع ارتفاعه، وبعدين ⟳ دوّره ليطابق اتجاهه الحقيقي.'); };
  const onPush = (k, i, h) => commit(n => { if (k === 'building') { n.hb = h; fixH(n); return; } const o = k === 'tree' ? n.trees[i] : n.bld[i]; if (!o) return;
    if (o.ref === 'ground') { o.hg = Math.round((h + (+n.hb || 0)) * 10) / 10; o.h = h; } else o.h = h; o.hAuto = false; });
  const rotAll = deg => commit(n => { if (n.pts.length < 3) return; const c = cen(n.pts), a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), r = q => { const dx = q[0] - c[0], dy = q[1] - c[1]; return [Math.round((c[0] + dx * ca + dy * sa) * 1000) / 1000, Math.round((c[1] - dx * sa + dy * ca) * 1000) / 1000]; };
    n.pts = n.pts.map(r); if (n.zone) n.zone = n.zone.map(r); n.bld.forEach(b => { if (b.rect) { const q = r([b.rect.cx, b.rect.cy]); b.rect.cx = q[0]; b.rect.cy = q[1]; b.rect.rot = Math.round(((+b.rect.rot || 0) + deg) * 10) / 10; b.pts = rectPts(b.rect); } else b.pts = b.pts.map(r); });
    n.trees.forEach(t => { const q = r([t.x, t.y]); t.x = q[0]; t.y = q[1]; }); if (n.lay.invPos) n.lay.invPos = r(n.lay.invPos); if (n.lay.loadPos) n.lay.loadPos = r(n.lay.loadPos); if (n.lay.roomPos) n.lay.roomPos = r(n.lay.roomPos); if (n.lay.dbPos) n.lay.dbPos = r(n.lay.dbPos); });
  const sys3 = useRef(null);
  const onShift = (ph, dx, dy) => { if (ph === 'start') { sys3.current = { R0: JSON.parse(JSON.stringify(R)), s0: ((R.lay && R.lay.shift) || [0, 0]).slice() }; return; } const d = sys3.current; if (!d) return;
    if (Math.hypot(+dx || 0, +dy || 0) < 0.3) { if (ph === 'end') { if (d.moved) { ctl.roofSet(d.R0); setShd(null); } sys3.current = null; } return; } // a click or a hand tremor (< 30 cm) never moves the array
    const n = JSON.parse(JSON.stringify(d.R0)), st = 0.1; n.lay.shift = [Math.round((d.s0[0] + dx) / st) * st, Math.round((d.s0[1] + dy) / st) * st].map(x => Math.round(x * 100) / 100); delete n.lay.nUse; d.moved = true; ctl.roofSet(n); setShd(null);
    if (ph === 'end') { sys3.current = null; setTool3('select'); setVmsg('✥ المنظومة انزاحت (' + fmt(n.lay.shift[0], 1) + ' m شرق، ' + fmt(n.lay.shift[1], 1) + ' m شمال). الأداة رجعت للاختيار عشان تدوير الكاميرا ما يحرّكها بالغلط.'); } };
  const onDrawN = pts => { commit(n => { n.bld.push(nbrOf(n, pts.map(p => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]))); fixH(n); setSel(['bld', n.bld.length - 1]); }); setVmsg('🏙 انضاف مبنى مجاور بارتفاع طابقين (6.4 m من الأرض). عدّل طوابقه أو ارتفاعه من لوحة الجسم.'); };
  const onModule = k => commit(n => { const off = new Set(n.lay.off || []); if (off.has(k)) off.delete(k); else off.add(k); n.lay.off = [...off]; });
  const addPicked = () => { const rows = Object.entries(pick || {}).filter(([, x]) => x.on && +x.q > 0); if (!rows.length) return;
    const b = R.pts.length > 2 ? R.pts.reduce((a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[0]), Math.max(a[3], q[1])], [1e9, 1e9, -1e9, -1e9]) : [v.cx - 5, v.cy - 5, v.cx + 5, v.cy + 5];
    let x = b[2] + 2, y = b[3], col = 0, made = 0;
    commit(n => { rows.forEach(([k, o]) => { const pr = presetOf(k); for (let i = 0; i < +o.q; i++) { const w = +o.w || pr.w, l = +o.l || pr.l, r = { cx: Math.round((x + w / 2) * 4) / 4, cy: Math.round((y - l / 2) * 4) / 4, w, l, rot: 0 };
      n.bld.push({ hAuto: true, name: pr.name + (+o.q > 1 ? ' ' + (i + 1) : ''), kind: k, rect: r, pts: rectPts(r), h: +o.h || pr.h, ref: 'roof', hg: '', block: pr.block ? true : undefined }); made++;
      y -= l + 1; if (++col >= 4) { col = 0; y = b[3]; x += 5; } } }); fixH(n); });
    setPick(null); setVmsg('➕ انضاف ' + made + ' جسم جنب المبنى. اسحب كل واحد لمكانه على السطح (بيلتصق على شبكة 25 cm).'); };
  const setKind = (n, i, k) => { const b = n.bld[i], pr = presetOf(k); b.kind = k; if (pr && pr.block) b.block = true; else delete b.block; /* a corrected type keeps or drops the full-height block with it */ if (!pr) return; b.h = pr.h; if (pr.ref === 'ground') { b.ref = 'ground'; b.hg = Math.round(((+n.hb || 0) + pr.h) * 100) / 100; } else { b.ref = 'roof'; b.hg = ''; } fixH(n); };
  const addPreset = k => { const pr = presetOf(k), q = Math.max(1, Math.min(50, Math.round(+qAdd) || 1)), c0 = R.pts.length > 2 ? cen(R.pts) : [v.cx, v.cy], nb = R.bld.length, c = [c0[0] + ((nb % 3) - 1) * 3.5, c0[1] + ((Math.floor(nb / 3) % 3) - 1) * 3.5];
    if (pr.ref === 'ground') { const b = R.pts.length > 2 ? R.pts.reduce((a, q2) => Math.max(a, q2[0]), -1e9) : c[0]; c[0] = b + pr.w / 2 + 4; }
    commit(n => { for (let i = 0; i < q; i++) { const r = { cx: Math.round((c[0] + i * (pr.w + 0.5)) * 4) / 4, cy: c[1], w: pr.w, l: pr.l, rot: 0 }; // copies side by side, 0.5 m apart
        n.bld.push({ hAuto: true, name: pr.name + (q > 1 ? ' ' + (i + 1) : ''), kind: k, rect: r, pts: rectPts(r), h: pr.h, ref: pr.ref || 'roof', hg: pr.ref === 'ground' ? Math.round(((+n.hb || 0) + pr.h) * 100) / 100 : '', block: pr.block ? true : undefined }); }
      fixH(n); setSel(['bld', n.bld.length - 1]); });
    setVmsg('➕ انضاف ' + (q > 1 ? q + ' × ' : '') + '"' + pr.name + '" بنص السطح بارتفاع تقديري ' + pr.h + ' m. اسحب كل واحد لمكانه (بالـ 3D أو بوضع ↔ بالرسمة)، وعدّل أبعاده وارتفاعه من لوحة الجسم.'); };
  const dupSel = () => { const q = Math.max(1, Math.min(50, Math.round(+qAdd) || 1)); commit(n => { const b0 = n.bld[sel[1]]; for (let i = 1; i <= q; i++) { const b = JSON.parse(JSON.stringify(b0)); b.name = (b0.name || 'جسم') + ' ' + (i + 1);
      if (b.rect) { b.rect.cx = Math.round((b0.rect.cx + i * (b0.rect.w + 0.5)) * 4) / 4; b.pts = rectPts(b.rect); } else { const dx = i * 2; b.pts = b0.pts.map(p => [p[0] + dx, p[1]]); } n.bld.push(b); } fixH(n); });
    setVmsg('➕ انعمل ' + q + ' نسخة من الجسم جنبه. اسحب كل وحدة لمكانها.'); };
  const roofRot = () => { if (R.pts.length < 3) return 0; const i = Math.min(L.edge || 0, R.pts.length - 1), a = R.pts[i], b = R.pts[(i + 1) % R.pts.length]; return -Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; };
  const [brect, setBrect] = useState(null);
  const rectFrom = (p0, p1) => { const rot = roofRot(), a = rot * Math.PI / 180, c = Math.cos(a), s2 = Math.sin(a), loc = p => [p[0] * c - p[1] * s2, p[0] * s2 + p[1] * c];
    const A = loc(p0), B = loc(p1), m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], cx = m[0] * c + m[1] * s2, cy = -m[0] * s2 + m[1] * c;
    return { cx: Math.round(cx * 100) / 100, cy: Math.round(cy * 100) / 100, w: Math.max(0.2, Math.round(Math.abs(B[0] - A[0]) * 100) / 100), l: Math.max(0.2, Math.round(Math.abs(B[1] - A[1]) * 100) / 100), rot: Math.round(rot * 10) / 10 }; };
  /* pick the site on the satellite map: the clicked point becomes the project location (lat/lon) and the drawing's origin, so the drawing stays on the same ground */
  const setLocAt = p => { if (lat == null || lon == null) return; const la = lat + p[1] / M_LAT, lo = lon + p[0] / mLon(lat), mi = CITIES.length - 1;
    ctl.input('city', String(mi)); ctl.input('lat', la.toFixed(6)); ctl.input('lon', lo.toFixed(6));
    const sh = q => [Math.round((q[0] - p[0]) * 100) / 100, Math.round((q[1] - p[1]) * 100) / 100];
    commit(n => { n.pts = n.pts.map(sh); if (n.zone) n.zone = n.zone.map(sh); n.bld.forEach(b => { b.pts = (b.pts || []).map(sh); if (b.rect) { b.rect.cx -= p[0]; b.rect.cy -= p[1]; } }); n.trees.forEach(t => { const q = sh([t.x, t.y]); t.x = q[0]; t.y = q[1]; });
      if (n.lay.invPos) n.lay.invPos = sh(n.lay.invPos); if (n.lay.loadPos) n.lay.loadPos = sh(n.lay.loadPos); if (n.lay.roomPos) n.lay.roomPos = sh(n.lay.roomPos); if (n.lay.dbPos) n.lay.dbPos = sh(n.lay.dbPos); n.map = { ...(n.map || {}), on: 1 }; });
    setV(o => ({ ...o, cx: 0, cy: 0 })); setVmsg('📍 الموقع صار ' + la.toFixed(5) + ', ' + lo.toFixed(5) + ' — الرسمة ضلت على نفس المكان.'); setMode('pan'); };
  const findPlace = async () => { const q = (locQ || '').trim(); if (!q) return; const g3 = q.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/), gat = q.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/), mm = g3 || gat || q.match(/(-?\d+\.\d+)\s*[, ]\s*(-?\d+\.\d+)/); // coordinates, a Google Maps link, or a place name
    try { let la, lo; if (mm) { la = +mm[1]; lo = +mm[2]; } else { const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=jo&q=' + encodeURIComponent(q)).then(x => x.json()); if (!r || !r[0]) return setVmsg('ما لقيت "' + q + '". جرّب اسم منطقة أو احداثيات lat, lon.'); la = +r[0].lat; lo = +r[0].lon; }
      ctl.input('city', String(CITIES.length - 1)); ctl.input('lat', la.toFixed(6)); ctl.input('lon', lo.toFixed(6)); commit(n => { n.map = { ...(n.map || {}), on: 1 }; }); setV(o => ({ ...o, cx: 0, cy: 0, s: Math.max(o.s, 8) }));
      setVmsg('📍 رحت على ' + la.toFixed(5) + ', ' + lo.toFixed(5) + '. حرّك الخريطة، واضغط "📍 حدد الموقع" على المبنى بالضبط.'); } catch (e) { setVmsg('ما قدرت أبحث: ' + e.message); } };
  const modPts = () => { const Y = Yv; if (!Y || !Y.n) return []; const F = Y.F, cb = Math.cos(Y.b), g = (Y.S - Y.nr * Y.mS) / Math.max(1, Y.nr - 1), out = [];
    Y.tables.forEach(t => t.mods.forEach(m => { const a = m.j * (Y.mS + (Y.nr > 1 ? g : 0)) * cb; out.push(RF.toW(F, (m.u0 + m.u1) / 2, t.vF - a - Y.mS * cb / 2)); })); return out; };
  const onMods = p => modPts().some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1.0);
  /* ↔ mode: the selected box object gets a rotate handle (green, above it) and a resize handle (corner); rotation snaps to the roof edges */
  const SB0 = sel && sel[0] === 'bld' && R.bld[sel[1]] && R.bld[sel[1]].rect ? R.bld[sel[1]] : null;
  const hdPos = b => { const r = b.rect, a = (+r.rot || 0) * Math.PI / 180, xd = [Math.cos(a), -Math.sin(a)], yd = [Math.sin(a), Math.cos(a)], k = 14 / v.s;
    return { rot: [r.cx + yd[0] * (r.l / 2 + 2 * k), r.cy + yd[1] * (r.l / 2 + 2 * k)], size: [r.cx + xd[0] * (r.w / 2 + k) - yd[0] * (r.l / 2 + k), r.cy + xd[1] * (r.w / 2 + k) - yd[1] * (r.l / 2 + k)], top: [r.cx + yd[0] * r.l / 2, r.cy + yd[1] * r.l / 2] }; };
  const handleAt = p => { if (mode !== 'move' || !SB0) return null; const H = hdPos(SB0); for (const k of ['rot', 'size']) if (Math.hypot(H[k][0] - p[0], H[k][1] - p[1]) * v.s < 11) return k; return null; };
  const down = e => { if (e.button === 2) return; e.currentTarget.setPointerCapture(e.pointerId); const p = toW(e); const hd = handleAt(p); if (hd) { drag.current = { x: e.clientX, y: e.clientY, moved: false, hd, i: sel[1] }; return; } const vt = mode === 'move' ? nearVert(p, 12) : null, ob = mode === 'move' && !vt ? objAt(p) : null; const tb = mode === 'sys' && Yv && Yv.n && onMods(p) ? ((R.lay && R.lay.shift) || [0, 0]).slice() : null; // grab the whole array as one block: only with ✥ and only on the modules, so dragging to pan or move an object never shifts the array by itself
    const G2 = ctl.lastE && ctl.lastE.geo, elG = G2 && (mode === 'pan' || mode === 'eroom' || mode === 'load') ? (() => { const dL = Math.hypot(p[0] - G2.loads[0], p[1] - G2.loads[1]) * v.s, dR = Math.hypot(p[0] - G2.room.c[0], p[1] - G2.room.c[1]) * v.s, inR = RF.inside(G2.room.corners, p[0], p[1]) || dR < 26; return inR && dR <= dL ? 'roomPos' : dL < 24 ? 'loadPos' : inR ? 'roomPos' : null; })() : null; // grab the room or the loads board and slide it
    if (elG) { drag.current = { x: e.clientX, y: e.clientY, cx: v.cx, cy: v.cy, moved: false, elG, p0: p, c0: (elG === 'loadPos' ? G2.loads : G2.room.c).slice() }; return; }
    drag.current = { x: e.clientX, y: e.clientY, cx: v.cx, cy: v.cy, moved: false, vert: vt, obj: ob, p0: p, R0: ob || tb ? JSON.parse(JSON.stringify(R)) : null, box: (mode === 'bld' || mode === 'nbr') && !draft.length, tb, n0: Yv ? Yv.n : 0 }; };
  const move = e => { const p = toW(e); setHover(ortho(p, e)); const d = drag.current; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.hypot(dx, dy) > 4) d.moved = true; if (!d.moved) return;
    if (d.hd) { const n = JSON.parse(JSON.stringify(ctl.roof() || R)), b = n.bld[d.i]; if (!b || !b.rect) return; const r = b.rect;
      if (d.hd === 'rot') r.rot = Math.round(snapAng(Math.atan2(p[0] - r.cx, p[1] - r.cy) * 180 / Math.PI, n.pts) * 10) / 10;
      else { const a = (+r.rot || 0) * Math.PI / 180, dx = p[0] - r.cx, dy = p[1] - r.cy; r.w = Math.max(0.2, Math.round(2 * Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) * 20) / 20); r.l = Math.max(0.2, Math.round(2 * Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) * 20) / 20); }
      b.pts = rectPts(r); ctl.roofSet(n); setShd(null); return; }
    if (d.box) { setBrect(rectFrom(d.p0, p)); return; }
    if (d.elG) { const R1 = ctl.roof() || R, n = JSON.parse(JSON.stringify(R1)), q = [d.c0[0] + p[0] - d.p0[0], d.c0[1] + p[1] - d.p0[1]].map(x => Math.round(x * 4) / 4); n.lay[d.elG] = q; ctl.roofSet(n); return; }
    if (d.obj) { const n = JSON.parse(JSON.stringify(d.R0)); shift(n, d.obj[0], d.obj[1], p[0] - d.p0[0], p[1] - d.p0[1]); if (d.obj[0] === 'bld') snapEdge(n.bld[d.obj[1]], n.pts); ctl.roofSet(n); setShd(null); return; }
    if (d.tb) { if (Math.hypot(p[0] - d.p0[0], p[1] - d.p0[1]) < 0.3) return; const n = JSON.parse(JSON.stringify(d.R0)), st = 0.1; n.lay.shift = [Math.round((d.tb[0] + p[0] - d.p0[0]) / st) * st, Math.round((d.tb[1] + p[1] - d.p0[1]) / st) * st].map(x => Math.round(x * 100) / 100); // the whole array moves rigidly
      delete n.lay.nUse; ctl.roofSet(n); setShd(null); return; }
    if (d.vert) { const V = d.vert; commit(n => { if (V.kind === 'roof') n.pts[V.j] = p; else if (V.kind === 'bld') n.bld[V.i].pts[V.j] = p; else { n.trees[V.i].x = p[0]; n.trees[V.i].y = p[1]; } }); return; }
    const r = svg.current.getBoundingClientRect(), k = Wpx / r.width; setV(o => ({ ...o, cx: d.cx - dx * k / o.s, cy: d.cy + dy * k / o.s })); };
  const up = e => { const d = drag.current; drag.current = null; if (d && d.hd) return; if (d && d.obj) setSel(d.obj);
    if (d && d.tb) { const s2 = ((ctl.roof() || R).lay || {}).shift || [0, 0]; if (d.moved && (Math.abs((+s2[0] || 0) - (+d.tb[0] || 0)) > 0.01 || Math.abs((+s2[1] || 0) - (+d.tb[1] || 0)) > 0.01)) { setMode('pan'); setVmsg('✥ المنظومة انزاحت (' + fmt(+s2[0] || 0, 1) + ' m شرق، ' + fmt(+s2[1] || 0, 1) + ' m شمال). الأداة رجعت ✋ تحريك عشان ما تنزاح بالغلط. «↺ رجّع المنظومة لمكانها» بترجّعها.'); } return; }
    if (d && d.elG) { if (d.moved) setVmsg(d.elG === 'roomPos' ? '⚡ غرفة الكهرباء انحطت بالمكان اللي سحبتها عليه، والكوابل انحسبت من جديد. «↺ غرفة الكهرباء تلقائي» (كليك يمين) بترجّعها لأرخص مكان.' : '📍 الأحمال انحطت هون، والغرفة والكوابل انحسبوا من جديد.'); else if (mode === 'pan') setSel(null); if (d.moved || mode === 'pan') return; }
    if (d && d.box && d.moved && mode === 'nbr') { const r = rectFrom(d.p0, toW(e)); setBrect(null); if (r.w < 0.5 || r.l < 0.5) return;
      commit(n => { n.bld.push(nbrOf(n, rectPts(r), r)); fixH(n); setSel(['bld', n.bld.length - 1]); });
      setVmsg('🏙 انضاف مبنى مجاور ' + fmt(r.w, 1) + ' × ' + fmt(r.l, 1) + ' m بارتفاع طابقين (6.4 m من الأرض). عدّل عدد طوابقه أو ارتفاعه من لوحة الجسم تحت، والظل بيتحسب لحاله.'); return; }
    if (d && d.box && d.moved) { const r = rectFrom(d.p0, toW(e)); setBrect(null); if (r.w < 0.3 || r.l < 0.3) return;
      commit(n => { const inR = n.pts.length > 2 && RF.inside(n.pts, r.cx, r.cy); n.bld.push({ name: inR ? 'جسم ' + (n.bld.length + 1) : 'مبنى مجاور ' + (n.bld.length + 1), kind: '', rect: r, pts: rectPts(r), h: inR ? 1.5 : 3, ref: inR ? 'roof' : 'ground', hg: inR ? '' : (+n.hb || 0) + 3, hAuto: true }); fixH(n); setSel(['bld', n.bld.length - 1]); });
      setVmsg('▭ انضاف جسم ' + fmt(r.w, 2) + ' × ' + fmt(r.l, 2) + ' m. اختار نوعه من لوحة الجسم تحت (الارتفاع بيتعبّى لحاله)، أو اسحب مستطيل ثاني.'); return; }
    if (!d || d.moved) return; const p = ortho(toW(e), e);
    if (mode === 'pan') { setSel(objAt(p)); return; }
    if (mode === 'roof' || mode === 'zone' || mode === 'bld' || mode === 'nbr') { if (draft.length >= 3 && Math.hypot(p[0] - draft[0][0], p[1] - draft[0][1]) * v.s < 12) return finish(); setDraft(draft.concat([p])); }
    else if (mode === 'tree') { commit(n => { const inR = n.pts.length > 2 && RF.inside(n.pts, p[0], p[1]); n.trees.push({ x: p[0], y: p[1], r: 2, h: 5, tr: 20, ref: inR ? 'roof' : 'ground', hg: inR ? '' : (+n.hb || 0) + 5 }); fixH(n); }); setVmsg('🌳 انضافت شجرة. عدّل ارتفاعها ونصف قطرها بجدول الأجسام والارتفاعات تحت.'); }
    else if (mode === 'inv') commit(n => { n.lay.invPos = p; });
    else if (mode === 'load') { setLoadAt(p); }
    else if (mode === 'eroom') { commit(n => { n.lay.roomPos = p; }); setVmsg('⚡ انحطت غرفة الكهرباء مكان ما ضغطت. «غرفة الكهرباء تلقائي» من القائمة بترجّعها لأقرب مكان للأحمال.'); }
    else if (mode === 'loc') setLocAt(p);
    else if (mode === 'scale') { const vt = nearVert(p, 12), q = vt ? (vt.kind === 'roof' ? R.pts[vt.j] : vt.kind === 'bld' ? R.bld[vt.i].pts[vt.j] : p) : p;
      if (!vt && sc.length !== 1) { const e = nearEdge(p); if (e) { setSc([e.a, e.b]); return; } }
      setSc(sc.length >= 2 ? [q] : sc.concat([q])); }
    else if (mode === 'drop') commit(n => { n.lay.dbPos = p; });
    else if (mode === 'del') delAt(p);
    else if (mode === 'move') insertAt(p);
    else if (mode === 'wand') wand(p);
    else if (mode === 'edge' && R.pts.length > 2) { let bi = 0, bd = 1e9; R.pts.forEach((a, i) => { const b = R.pts[(i + 1) % R.pts.length], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], dd = Math.hypot(m[0] - p[0], m[1] - p[1]); if (dd < bd) { bd = dd; bi = i; } });
      commit(n => { n.lay.edge = bi; n.lay.azMode = 'edge'; }); } };
  const finish = () => { if (draft.length < 3) return; if (mode === 'zone') { commit(n => { n.zone = draft; }); setVmsg('🟩 انرسمت المنطقة المسموحة (' + fmt(Math.abs(RF.area(draft)), 1) + ' m²): الألواح بتنحط جوّاها بس، والمبنى كله بيضل للظل والـ 3D.'); setDraft([]); setMode('pan'); return; } if (mode === 'roof') commit(n => { n.pts = draft; }); else if (mode === 'nbr') { commit(n => { n.bld.push(nbrOf(n, draft)); fixH(n); setSel(['bld', n.bld.length - 1]); }); setVmsg('🏙 انضاف مبنى مجاور بارتفاع طابقين (6.4 m من الأرض). عدّل طوابقه أو ارتفاعه من لوحة الجسم تحت.'); } else commit(n => { const c = cen(draft), inR = n.pts.length > 2 && RF.inside(n.pts, c[0], c[1]); n.bld.push({ ref: inR ? 'roof' : 'ground', hg: inR ? '' : (+n.hb || 0) + 3, pts: draft, h: 3, name: (inR ? 'جسم ' : 'مبنى مجاور ') + (n.bld.length + 1) }); fixH(n); }); if (mode === 'roof' && I) setVmsg('✓ انحدد السطح: الأداة بتستعمل اللي جوّا الخط بس، والباقي من الصورة بيتعتّم. هلق ارسم الأجسام والمباني المجاورة وحط ارتفاعاتها.'); if (mode === 'bld') setVmsg('📦 انضاف. اكتب ارتفاعه بجدول الأجسام والارتفاعات تحت.'); setDraft([]); setMode('pan'); };
  const wheel = e => { e.preventDefault(); const p = toW(e), k = e.deltaY < 0 ? 1.15 : 1 / 1.15; setV(o => ({ s: Math.max(1, Math.min(200, o.s * k)), cx: p[0] - (p[0] - o.cx) / k, cy: p[1] - (p[1] - o.cy) / k })); };
  useEffect(() => { const el = svg.current; if (!el) return; el.addEventListener('wheel', wheel, { passive: false }); return () => el.removeEventListener('wheel', wheel); });
  useEffect(() => { const k = e => { if (e.key === 'Enter') finish(); if (e.key === 'Escape') setDraft([]); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });

  const view = [v.cx - Wpx / 2 / v.s, v.cy - Hpx / 2 / v.s, v.cx + Wpx / 2 / v.s, v.cy + Hpx / 2 / v.s], gm = gOn && !(R.map && R.map.src === 'e'), z = gm ? (v.s > 14 ? 21 : v.s > 7 ? 20 : v.s > 3.5 ? 19 : v.s > 1.8 ? 18 : 17) : v.s > 6 ? 19 : v.s > 3 ? 18 : 17;
  useEffect(() => { if (!gm || lat == null || lon == null || !(R.map && R.map.on)) return; const t = setTimeout(() => { const q = 'zoom=' + z + '&n=' + (lat + view[3] / M_LAT) + '&s=' + (lat + view[1] / M_LAT) + '&e=' + (lon + view[2] / mLon(lat)) + '&w=' + (lon + view[0] / mLon(lat));
    fetch('/api/gtile?attr=1&' + q).then(r => r.json()).then(j => setGAttr(j.copyright || 'Google')).catch(() => {}); }, 800); return () => clearTimeout(t); }, [gm, z, Math.round(v.cx / 60), Math.round(v.cy / 60), lat, lon, R.map && R.map.on]); // eslint-disable-line
  const T = R.map && R.map.on ? tiles(lat, lon, view, z, gm) : [], pp = a => a.map(p => SX(p[0]) + ',' + SY(p[1])).join(' ');
  const quickRect = () => { const a = +rect.a / 2, b = +rect.b / 2, r = (+rect.r || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    commit(n => { n.pts = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([x, y]) => [Math.round((x * c + y * s) * 100) / 100, Math.round((-x * s + y * c) * 100) / 100]); n.lay.edge = 0; });
    setV({ cx: 0, cy: 0, s: Math.min(Wpx / (+rect.a + 8), Hpx / (+rect.b + 8)) }); };
  /* delete: a vertex (roof keeps ≥ 3), an object, a tree, the inverter / drop markers */
  const delAt = p => { const t = 12 / v.s, vt = nearVert(p, 12);
    if (vt && vt.kind === 'roof' && R.pts.length > 3) return commit(n => { n.pts.splice(vt.j, 1); n.lay.edge = Math.min(n.lay.edge || 0, n.pts.length - 1); });
    if (vt && vt.kind === 'bld' && R.bld[vt.i].pts.length > 3) return commit(n => { n.bld[vt.i].pts.splice(vt.j, 1); });
    const ti = R.trees.findIndex(tr => Math.hypot(tr.x - p[0], tr.y - p[1]) < Math.max(+tr.r, t)); if (ti >= 0) return commit(n => { n.trees.splice(ti, 1); });
    const bi = R.bld.findIndex(b => RF.inside(b.pts, p[0], p[1])); if (bi >= 0) return commit(n => { n.bld.splice(bi, 1); });
    if (L.invPos && Math.hypot(L.invPos[0] - p[0], L.invPos[1] - p[1]) < 2 * t) return commit(n => { delete n.lay.invPos; });
    if (L.dbPos && Math.hypot(L.dbPos[0] - p[0], L.dbPos[1] - p[1]) < 2 * t) return commit(n => { delete n.lay.dbPos; });
    if (L.loadPos && Math.hypot(L.loadPos[0] - p[0], L.loadPos[1] - p[1]) < 2 * t) return commit(n => { delete n.lay.loadPos; delete n.lay.roomPos; });
    if (L.roomPos && Math.hypot(L.roomPos[0] - p[0], L.roomPos[1] - p[1]) < 3 * t) return commit(n => { delete n.lay.roomPos; });
    setVmsg('اضغط على نقطة زاوية، أو جوّا جسم أو شجرة لحذفها.'); };
  /* add a vertex on the nearest edge (roof or object) when clicking on it in "move" mode */
  const insertAt = p => { const t = 10 / v.s, segD = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy; let u = L2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2 : 0; u = Math.max(0, Math.min(1, u)); return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy); };
    let best = null; const chk = (arr, kind, i) => arr.forEach((a, j) => { const d = segD(a, arr[(j + 1) % arr.length]); if (d < t && (!best || d < best.d)) best = { kind, i, j, d }; });
    chk(R.pts, 'roof', 0); R.bld.forEach((b, i) => chk(b.pts, 'bld', i)); if (!best) return;
    commit(n => { const arr = best.kind === 'roof' ? n.pts : n.bld[best.i].pts; arr.splice(best.j + 1, 0, p); }); };
  const restart = () => { if (!confirm('بدك تمسح الصورة والسطح وكل الأجسام وتبدأ من جديد؟')) return; ctl.set('roofImg', ''); commit(n => { delete n.img; n.pts = []; n.bld = []; n.trees = []; delete n.lay.invPos; delete n.lay.dbPos; }); setSc([]); setVmsg(''); setMode('roof'); };
  /* Google Maps scale: metres per pixel = 156543.03392 × cos(lat) / 2^zoom / devicePixelRatio */
  const [gz, setGz] = useState(''), [gdpr, setGdpr] = useState(typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1), [glink, setGlink] = useState('');
  const gLat = () => lat || 32;
  const applyGoogle = (z, latX) => { if (!I || !(z > 0)) return; const mpp = 156543.03392 * Math.cos((latX || gLat()) * Math.PI / 180) / Math.pow(2, z) / (+gdpr || 1) * (I.k0 || 1), k = mpp / I.mpp;
    commit(n => { n.img.mpp = mpp; n.img.calOK = 1; n.pts = n.pts.map(q => [q[0] * k, q[1] * k]); if (n.zone) n.zone = n.zone.map(q => [q[0] * k, q[1] * k]); n.bld = n.bld.map(b => ({ ...b, pts: b.pts.map(q => [q[0] * k, q[1] * k]) })); n.trees = n.trees.map(tr => ({ ...tr, x: tr.x * k, y: tr.y * k, r: tr.r * k })); });
    setV(o => ({ cx: o.cx * k, cy: o.cy * k, s: o.s / k })); setVmsg('✓ مقياس Google Maps: zoom ' + z + ' → ' + fmt(mpp * 100, 2) + ' cm/px. تأكد بقياس حافة معروفة إذا بدك دقة أعلى.'); };
  const parseLink = () => { const m = glink.match(/@(-?\d+\.\d+),(-?\d+\.\d+),(\d+(?:\.\d+)?)(z|m)/); if (!m) return setVmsg('ما لقيت @lat,lng,zoom بالرابط. انسخ الرابط من شريط العنوان بعد ما تفتح الموقع على Google Maps.');
    const la = +m[1], lo = +m[2]; if (!lat) { ctl.input('lat', la); ctl.input('lon', lo); }
    if (m[4] === 'm') { setMode('scale'); return setVmsg('هالرابط من عرض القمر الصناعي (فيه m بدل z) وما بيعطي مقياس دقيق. أخذت الإحداثيات بس. حدّد المقياس بنقطتين: اضغط على حافة معروفة واكتب طولها الحقيقي.'); }
    const z = +m[3]; setGz(z.toFixed(2)); applyGoogle(z, la); };
  /* AI scan (Claude vision via the server route) */
  const [aiBusy, setAiBusy] = useState(false);
  /* 🔬 analysis option: (1) the whole image → building roof outline, parapet, scale estimate, neighbours; (2) a crop of that roof → every object
     with its type; then the roof is redrawn clean with its dimensions and area, objects as editable boxes with heights from their type */
  const [ana, setAna] = useState(null), [anaBusy, setAnaBusy] = useState('');
  const fpRef = useRef(null); // OpenStreetMap footprints fetched with the last map snapshot: { src, list: [{ pts (world m), levels, height, name }] }
  const fixLog = () => { try { return JSON.parse(localStorage.getItem('sanam.aiFix') || '[]'); } catch (e) { return []; } };
  const analyze = async opts => { opts = opts && (opts.passes || opts.centre) ? opts : {}; const NP = Math.max(1, Math.min(4, +opts.passes || (I && I.map ? 3 : 1))), many = f => Promise.all(Array.from({ length: NP }, f)); // several passes, merged (the map snapshot: 3 by default)
    if (!I) { setVmsg('ارفع صورة الموقع أول.'); return { error: 'no site image' }; }
    try { const im = await loadImg(ctl.f.roofImg), cal = !!(R.cal || I.calOK), toCanvas = (x0, y0, bw, bh, max) => { const k = Math.min(1, max / Math.max(bw, bh)), c = document.createElement('canvas'); c.width = Math.round(bw * k); c.height = Math.round(bh * k);
        const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, x0, y0, bw, bh, 0, 0, c.width, c.height); return { c, k }; };
      const centre = !!opts.centre || !!I.map, fp = I.map && fpRef.current && fpRef.current.src === ctl.f.roofImg ? fpRef.current : null, hints = SC.fixHints(fixLog());
      const pick = fp ? SC.pickBuilding(fp.list) : { subject: null, neighbours: [] }, subj = pick.subject, toImg = q => wToImg(I, q[0], q[1]);
      const post = body => fetch('/api/roof-analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(x => x.json());
      setAnaBusy('1/2 بحدد المبنى وسطحه' + (subj ? ' (حدوده من OpenStreetMap)' : '') + (NP > 1 ? ' (' + NP + ' مرات)' : '') + '…'); const A = toCanvas(0, 0, I.w, I.h, 1568), imA = A.c.toDataURL('image/jpeg', 0.9);
      const known = subj ? subj.pts.map(toImg).map(([x, y]) => [x / I.w, y / I.h]) : null;
      let r1 = pickRoof(await many(() => post({ step: 'roof', image: imA, w: A.c.width, h: A.c.height, mpp: cal ? I.mpp / A.k : 0, centre, known, hints }).catch(e => ({ error: e.message }))), centre);
      if (r1.error || !r1.found) { if (!subj) throw new Error(r1.error || ('ما قدرت أميّز سطح مبنى واضح بالصورة.' + (r1.notes ? ' ' + r1.notes : ''))); r1 = { found: true, roof: known, parapet_m: 0, mpp: 0, floors: 0, neighbours: [], notes: r1.notes || '', agree: 100 }; } // OSM has the outline: the drawing goes on without the AI's roof answer
      if (!subj && r1.roof.length < 3) throw new Error('ما قدرت أميّز سطح مبنى واضح بالصورة.');
      let rp = subj ? subj.pts.map(toImg) : orthogonalize(r1.roof.map(([x, y]) => [x * I.w, y * I.h]), 12).P; // OSM outline as mapped (exact corners), the AI outline squared up
      // crop of the roof only, enlarged, for the objects
      const bx = rp.reduce((a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[0]), Math.max(a[3], q[1])], [1e9, 1e9, -1e9, -1e9]), pad = 0.06 * Math.max(bx[2] - bx[0], bx[3] - bx[1]);
      const x0 = Math.max(0, bx[0] - pad), y0 = Math.max(0, bx[1] - pad), bw = Math.min(I.w, bx[2] + pad) - x0, bh = Math.min(I.h, bx[3] + pad) - y0;
      setAnaBusy('2/2 بحلل الأجسام على السطح' + (NP > 1 ? ' (' + NP + ' مرات)' : '') + '…'); const B = toCanvas(x0, y0, bw, bh, 1568); const up = Math.max(1, 1024 / Math.max(bw, bh)); if (up > 1) { const c2 = document.createElement('canvas'); c2.width = Math.round(bw * up); c2.height = Math.round(bh * up); const g2 = c2.getContext('2d'); g2.imageSmoothingQuality = 'high'; g2.drawImage(im, x0, y0, bw, bh, 0, 0, c2.width, c2.height); B.c = c2; }
      const imB = B.c.toDataURL('image/jpeg', 0.92), rr2 = await many(() => post({ step: 'objects', image: imB, w: B.c.width, h: B.c.height, hints }).catch(e => ({ error: e.message }))), r2 = SC.mergeObjects(rr2, { W: B.c.width, H: B.c.height }); if (r2.error) throw new Error(r2.error);
      // scale: the user's calibration / the map tiles, else the water tanks (one tank ≈ 1.25 m across — most reliable on Jordanian roofs), else the AI's estimate
      const tankPx = r2.tank_px > 0 ? r2.tank_px * bw / B.c.width : 0, mTank = tankPx >= 3 ? 1.25 / tankPx : 0, mAI = r1.mpp > 0 ? r1.mpp * A.k : 0;
      const mpp = cal ? I.mpp : mTank || mAI || I.mpp, basis = cal ? (I.map ? 'من الخريطة: 156543.03 × cos(lat) / 2^zoom' : 'معاير') : mTank ? 'من قطر الخزان (' + fmt(tankPx, 1) + ' px = 1.25 m)' : r1.mpp_basis;
      const Ic = { ...I, mpp }, W = (x, y) => imgToW(Ic, x, y).map(v => Math.round(v * 100) / 100), roofW = rp.map(([x, y]) => W(x, y));
      const hOSM = SC.heightOf(subj), flOSM = SC.floorsOf(subj), hbKnown = +R.hb > 0 ? +R.hb : hOSM > 0 ? hOSM : 0, floors = flOSM || r1.floors;
      const hb = hbKnown || (r1.floors > 0 ? Math.round(r1.floors * 3.2 * 10) / 10 : '');
      let objs = r2.objects.map(o => { const c = W(x0 + o.cx * bw, y0 + o.cy * bh), pr = presetOf(o.kind), rect = { cx: c[0], cy: c[1], w: Math.max(0.3, Math.round(o.w * bw * mpp * 100) / 100), l: Math.max(0.3, Math.round(o.l * bh * mpp * 100) / 100), rot: Math.round(((o.angle || 0) + (I.rot || 0)) * 10) / 10 };
        return { name: o.name || (pr ? pr.name : 'جسم'), kind: o.kind, rect, pts: rectPts(rect), h: pr ? pr.h : (o.h || 1.5), ref: 'roof', hg: '', hAuto: true, conf: o.conf, agree: o.agree, shadow: (+o.shadow || 0) * bw * mpp, ai: 1 }; });
      // neighbours: OpenStreetMap footprints (exact) when there are any, else the AI's; heights from OSM levels, else the AI's floors / the shadow
      const nbAI = (r1.neighbours || []).map(nb => ({ pts: orthogonalize(nb.poly.map(([x, y]) => [x * I.w, y * I.h]), 12).P.map(([x, y]) => W(x, y)), floors: nb.floors, shadow: (+nb.shadow || 0) * I.w * mpp }));
      let nbs = (pick.neighbours.length ? pick.neighbours.map(b => { const m = nbAI.find(a => SC.polyIoU(a.pts, b.pts, 20) > 0.2) || {}, fl = SC.floorsOf(b); return { pts: b.pts, floors: fl || m.floors || 0, hgOSM: SC.heightOf(b), shadow: m.shadow || 0, osm: 1 }; })
        .sort((a, b) => Math.min(...a.pts.map(p => Math.hypot(p[0], p[1]))) - Math.min(...b.pts.map(p => Math.hypot(p[0], p[1])))).slice(0, 14) : nbAI);
      nbs = nbs.map((nb, i) => Object.assign({ name: 'عمارة مجاورة ' + (i + 1), kind: 'neighbour', ref: 'ground', hAuto: true, ai: 1 }, nb));
      const V = SC.validateSite(roofW, objs, nbs, { centre }); if (pick.parent) V.warn.push('المبنى جزء من مبنى أكبر على OpenStreetMap' + (pick.parent.name ? ' («' + pick.parent.name + '»)' : '') + ' مساحته ' + Math.round(SC.area(pick.parent.pts)) + ' m²: السطح انرسم على حدود المبنى اللي فيه النقطة بس. إذا المسموح لك جزء منه، ارسم «🟩 المنطقة المسموحة».'); // neighbours outside the roof, objects inside, every object typed (else keepout), sizes that make sense
      // sun elevation at the time of the image from objects of known height that passed the checks (stair / elevator rooms, the building itself when its height is known): h = L × tan(elevation)
      const refs = V.objs.filter(o => ['stair', 'elev', 'room'].includes(o.kind) && !o.typed).map(o => ({ shadow: o.shadow, h: o.h })).concat(hbKnown && r1.shadow ? [{ shadow: r1.shadow * I.w * mpp, h: hbKnown }] : []), tanE = SC.sunTan(refs);
      const nbOut = V.nbs.map((nb, i) => { let hg = nb.hgOSM || 0, hB = nb.hgOSM ? 'OSM' : ''; if (!hg && tanE && nb.shadow > 1) { hg = Math.max(3, Math.min(120, SC.hFromShadow(nb.shadow, tanE))); hB = 'من الظل'; } if (!hg && nb.floors > 0) { hg = Math.round(nb.floors * 3.2 * 10) / 10; hB = 'طوابق تقديري'; } if (!hg) { hg = (+hb || 0) + 3; hB = 'افتراضي'; }
        const fl = nb.floors || Math.max(1, Math.round(hg / 3.2)); return { name: 'عمارة مجاورة ' + (i + 1) + ' (' + fl + ' طوابق' + (nb.osm ? ' · OSM' : '') + ')', kind: 'neighbour', pts: nb.pts, ref: 'ground', hg, h: Math.max(0, Math.round((hg - (+hb || 0)) * 100) / 100), hAuto: !hB || hB === 'افتراضي', ai: 1, hBasis: hB }; });
      objs = V.objs.map(o => { const pr = presetOf(o.kind), x = Object.assign({}, o, { block: pr && pr.block ? true : undefined }); if (tanE && o.shadow > 0.3 && (o.kind === 'keepout' || o.kind === 'slope' || o.typed)) { x.h = Math.max(0.3, Math.min(15, SC.hFromShadow(o.shadow, tanE))); x.hBasis = 'من الظل'; x.hAuto = false; } delete x.shadow; return x; });
      const wid = Math.max(...roofW.map(p => p[0])) - Math.min(...roofW.map(p => p[0])), dep = Math.max(...roofW.map(p => p[1])) - Math.min(...roofW.map(p => p[1])), odd = wid > 120 || dep > 120 || wid < 4 || dep < 4;
      const out = { roof: roofW, objs, nbs: nbOut, hp: r1.parapet_m, hb, mpp, cal, odd, size: [wid, dep], mppAI: mAI, basis, floors, passes: NP, agree: subj ? 100 : r1.agree, src: subj ? 'osm' : 'ai',
        osm: fp ? { buildings: fp.list.length, subject: !!subj, name: subj ? subj.name : '', floors: flOSM, neighbours: pick.neighbours.length } : null, rejected: V.rejected, dropped: r2.dropped || [], warn: V.warn, sunEl: SC.sunElevDeg(tanE), zoom: I.zoom || null,
        notes: [r1.notes, r2.notes].filter(Boolean).join(' · ') }; setAna(out); setAnaBusy(''); return out;
    } catch (e) { setAnaBusy(''); setVmsg('🔬 ' + e.message); return { error: e.message }; } };
  /* 🛰 the satellite map at the project location → one image with an exact scale (from the map tiles), then the same AI analysis finds the roof, its objects
     and the neighbouring buildings; "neighbours only" keeps the user's drawing and just adds the buildings around, then the table goes to the least-shade spot */
  const [pendAna, setPendAna] = useState(null);
  useEffect(() => { if (pendAna && I && ctl.f.roofImg === pendAna) { setPendAna(null); analyze(); } }, [pendAna, I]); // eslint-disable-line
  /* the highest zoom the imagery has at the site (Google 21 → 19, Esri 20 → 18): Esri says so in its tile map, Google by serving the tile */
  const bestZoom = async g => { for (const z of g ? [21, 20, 19] : [20, 19, 18]) { const t = tiles(lat, lon, [-1, -1, 1, 1], z, g)[0]; if (!t) continue; const [, ty, tx] = t.k.slice(1).split('/').map(Number);
      const ok = g ? await loadImg(t.url).then(() => true, () => false) : await fetch('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tilemap/' + z + '/' + ty + '/' + tx + '/1/1').then(r => r.json()).then(j => !!(j && j.data && j.data[0])).catch(() => z <= 19);
      if (ok) return z; } return g ? 19 : 18; };
  const mapSnap = async auto => { auto = auto === true; if (lat == null || lon == null) { setVmsg('حدد موقع المشروع أول (📍 أو البحث).'); return { error: 'no location' }; } setAnaBusy('🛰 بجمّع صورة القمر الصناعي حوالين الموقع…');
    try { const c0 = R.pts.length > 2 ? R.pts.reduce((q, p) => [q[0] + p[0] / R.pts.length, q[1] + p[1] / R.pts.length], [0, 0]) : [0, 0], A = 70, la2 = lat + c0[1] / M_LAT, lo2 = lon + c0[0] / mLon(lat);
      const fpP = fetch('/api/footprint?lat=' + la2.toFixed(7) + '&lon=' + lo2.toFixed(7) + '&r=100').then(r => r.json()).catch(e => ({ ok: false, error: e.message })); // OSM building outlines, fetched while the tiles load
      const z = await bestZoom(!!gOn), native = 156543.03392 * Math.cos(la2 * Math.PI / 180) / Math.pow(2, z), PX = Math.max(1400, Math.min(2600, Math.round(2 * A / native))), mpp = 2 * A / PX; // one image pixel ≈ one map pixel at that zoom
      const view = [c0[0] - A, c0[1] - A, c0[0] + A, c0[1] + A], T = tiles(lat, lon, view, z, gOn, 160); if (!T.length) throw new Error('ما قدرت أجيب صور الخريطة لهالمنطقة.');
      setAnaBusy('🛰 بركّب ' + T.length + ' صورة (zoom ' + z + ') حوالين الموقع…');
      const cv = document.createElement('canvas'); cv.width = PX; cv.height = PX; const g = cv.getContext('2d'); g.fillStyle = '#888'; g.fillRect(0, 0, PX, PX);
      await Promise.all(T.map(t => new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { g.drawImage(im, (t.x - view[0]) / mpp, (view[3] - t.y) / mpp, t.w / mpp, t.h / mpp); res(); }; im.onerror = () => res(); im.src = t.url; })));
      let src; try { src = cv.toDataURL('image/jpeg', 0.9); } catch (e) { throw new Error('المتصفح منع قراءة صور الخريطة (CORS). ارفع صورة للموقع بدالها.'); }
      // the image sits centred on world (0,0): shift the drawing so its centre is the image centre (the drawing stays on the same ground)
      ctl.set('roofImg', src); commit(n => { const sh = q => [Math.round((q[0] - c0[0]) * 100) / 100, Math.round((q[1] - c0[1]) * 100) / 100];
        if (c0[0] || c0[1]) { n.pts = n.pts.map(sh); if (n.zone) n.zone = n.zone.map(sh); n.bld.forEach(b => { b.pts = (b.pts || []).map(sh); if (b.rect) { b.rect.cx -= c0[0]; b.rect.cy -= c0[1]; } }); n.trees.forEach(t => { const q = sh([t.x, t.y]); t.x = q[0]; t.y = q[1]; }); if (n.lay.pos) n.lay.pos = sh(n.lay.pos); }
        n.img = { w: PX, h: PX, mpp, rot: 0, k0: 1, calOK: 1, map: 1, zoom: z }; n.map = { ...(n.map || {}), on: 0 }; n.cal = 1; });
      if (c0[0] || c0[1]) { ctl.input('lat', la2.toFixed(6)); ctl.input('lon', lo2.toFixed(6)); }
      const fj = await fpP, toW2 = ([a, b]) => [Math.round((b - lo2) * mLon(la2) * 100) / 100, Math.round((a - la2) * M_LAT * 100) / 100];
      fpRef.current = { src, list: fj && fj.ok ? fj.buildings.map(b => { const pts = b.poly.map(toW2); if (pts.length > 3 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.05) pts.pop(); return { pts, levels: b.levels, height: b.height, name: b.name, type: b.type }; }) : [], err: fj && !fj.ok ? fj.error : '' };
      setAnaBusy(''); if (!auto) setPendAna(src); return { src, google: !!gOn, zoom: z, osm: fpRef.current.list.length, osmError: fpRef.current.err || undefined }; } catch (e) { setAnaBusy(''); setVmsg('🛰 ' + e.message); return { error: e.message }; } };
  const addNbs = () => { const a = ana; if (!a) return; commit(n => { n.bld = (n.bld || []).filter(b => !(b.ai && b.kind === 'neighbour')).concat(a.nbs); fixH(n); }); setAna(null);
    setVmsg('✓ انضافت ' + a.nbs.length + ' عمارة مجاورة، والرسمة تبعتك ضلت زي ما هي. هلأ بحط الطاولة بأقل ظل…'); setTimeout(() => goBest(), 400); };
  const applyAna = (a0, auto) => { const a = a0 && a0.roof ? a0 : ana; if (!a) return; commit(n => { if (n.img) { n.img.mpp = a.mpp; if (!a.cal) n.img.calOK = 0; } n.pts = a.roof; n.bld = a.objs.concat(a.nbs).map(({ conf, typed, ...o }) => o); n.trees = n.trees || [];
      if (a.hp > 0) n.hp = a.hp; if (a.hb !== '' && !(+n.hb > 0)) n.hb = a.hb; if (a.floors > 0 && !(+n.floors > 0)) n.floors = a.floors; let bi = 0, ba = 1e9; a.roof.forEach((_, i) => { const z = Math.abs(RF.edgeAz(a.roof, i)); if (z < ba) { ba = z; bi = i; } }); n.lay.edge = bi; n.lay.azMode = 'edge'; delete n.cal; fixH(n); n.aiRef = SC.aiRef(n); /* what the AI drew: the user's corrections are logged against it */ }, { noObj: true });
    const b = a.roof.reduce((q, p) => [Math.min(q[0], p[0]), Math.min(q[1], p[1]), Math.max(q[2], p[0]), Math.max(q[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
    setV({ cx: (b[0] + b[2]) / 2, cy: (b[1] + b[3]) / 2, s: Math.min(Wpx / (b[2] - b[0] + 8), Hpx / (b[3] - b[1] + 8)) }); setAna(null); setMode('pan'); if (ctl.lastC && !auto) setTimeout(() => goBest(), 600); /* the assistant lays the modules itself */
    setVmsg('✓ انرسم السطح من جديد مع ' + a.objs.length + ' جسم و' + a.nbs.length + ' عمارة مجاورة. راجع الأجسام بالـ 3D واسحب أي جسم لمكانه أو عدّل ارتفاعه.' + (a.cal ? '' : ' المقياس تقديري من الذكاء الاصطناعي: تأكد منه بـ "📏 مقياس الرسم" على ضلع معروف.')); };
  /* every change after an automatic drawing is compared with what the AI drew and kept in this browser (one record per drawing, updated as the user edits);
     the summary goes back into the AI's instructions, so the drawings learn from the engineer's corrections */
  const [nFix, setNFix] = useState(0);
  useEffect(() => { setNFix(fixLog().filter(x => x.changed).length); }, []); // eslint-disable-line
  useEffect(() => { if (!R.aiRef) return; const t = setTimeout(() => { const d = SC.aiDiff(R.aiRef, R); if (!d) return; try { const Lg = fixLog().filter(x => x.t !== d.t); Lg.push(d); localStorage.setItem('sanam.aiFix', JSON.stringify(Lg.slice(-200))); setNFix(Lg.filter(x => x.changed).length); } catch (e) { } }, 1500); return () => clearTimeout(t); }, [ctl.f.roof]); // eslint-disable-line
  const dlFix = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ log: fixLog(), hints: SC.fixHints(fixLog()) }, null, 1)], { type: 'application/json' })); a.download = 'sanam-ai-corrections.json'; a.click(); };
  const [imgOp, setImgOp] = useState(0.95);
  const solarCheck = async () => { setVmsg('☀ بفحص Google Solar API على الموقع…'); try { const j = await fetch('/api/solar?lat=' + lat + '&lon=' + lon).then(r => r.json());
      if (!j.on) return setVmsg('☀ ' + j.note); if (!j.covered) return setVmsg('☀ Google Solar API: الموقع مش مغطّى. ' + (j.note || ''));
      setVmsg('✓ Google Solar API بتغطي الموقع: جودة ' + j.quality + (j.imageryDate ? '، صورة ' + j.imageryDate : '') + '، مساحة السطح عندهم ' + j.roofArea_m2 + ' m²، ' + j.roofSegments.length + ' أسطح (' + j.roofSegments.slice(0, 4).map(x => 'ميل ' + x.pitch + '° اتجاه ' + x.azimuth + '°').join('، ') + ')، أقصى ' + j.maxPanels + ' لوح.'); } catch (e) { setVmsg('☀ ' + e.message); } };
  /* the assistant drives the site analysis through this (it runs here, where the map image and the AI analysis live); refreshed every render */
  if (AZ) ctl.roofApi = { lat, lon, npts: R.pts.length, mapSnap: () => mapSnap(true), hasImg: src => !!I && ctl.f.roofImg === src, analyze, apply: a => applyAna(a, true), clear: () => commit(n => { n.pts = []; n.bld = []; n.trees = []; delete n.zone; delete n.aiRef; delete n.lay.shift; delete n.lay.pos; delete n.lay.loadPos; delete n.lay.roomPos; delete n.lay.dbPos; delete n.lay.invPos; n.lay.off = []; }) };
  const dlRuby = () => { const Yr = Y || (ctl.lastC ? ctl.roofLayout(R) : null), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([toRuby(R, Yr && Yr.n ? Yr : null)], { type: 'text/plain' }));
    a.download = 'sanam-roof-' + ((ctl.f.pname || 'project').replace(/[^\w\u0600-\u06FF-]+/g, '_')) + '.rb'; a.click(); };
  const aiScan = async () => { if (!I) return setVmsg('ارفع صورة الموقع أول.'); setAiBusy(true); setVmsg('🤖 جاري المسح بالذكاء الاصطناعي…');
    try { const im = await loadImg(ctl.f.roofImg), k = Math.min(1, 1024 / Math.max(I.w, I.h)), c = document.createElement('canvas'); c.width = Math.round(I.w * k); c.height = Math.round(I.h * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      const r = await fetch('/api/ai-roof', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: c.toDataURL('image/jpeg', 0.85), w: c.width, h: c.height, mpp: I.mpp / k }) }).then(x => x.json());
      if (r.error) throw new Error(r.error); const toWorld = (x, y) => imgToW(I, x * I.w, y * I.h).map(q => Math.round(q * 100) / 100);
      if (!r.roof || r.roof.length < 3) throw new Error('الذكاء الاصطناعي ما لقى سطح واضح بالصورة.');
      const pts = r.roof.map(([x, y]) => toWorld(x, y));
      commit(n => { n.pts = pts; dropStd(n); n.bld = (n.bld || []).filter(b => !b.auto).concat((r.objects || []).filter(o => o.poly && o.poly.length >= 3).map((o, i) => ({ pts: o.poly.map(([x, y]) => toWorld(x, y)), h: +o.height_m || 1.5, name: (o.type || 'جسم') + ' ' + (i + 1), auto: 1 })));
        if (r.parapet_m > 0) n.hp = +r.parapet_m; let bi = 0, ba = 1e9; pts.forEach((_, i) => { const a = Math.abs(RF.edgeAz(pts, i)); if (a < ba) { ba = a; bi = i; } }); n.lay.edge = bi; n.lay.azMode = 'edge'; }, { noObj: true });
      setVmsg('✓ الذكاء الاصطناعي لقى سطح ' + fmt(Math.abs(RF.area(pts)), 1) + ' m² و' + (r.objects || []).length + ' جسم' + (r.notes ? ' — ' + r.notes : '') + '. راجع الرسمة وعدّلها إذا لازم.');
    } catch (e) { setVmsg('🤖 ' + e.message); } setAiBusy(false); };
  /* auto detection: region growing from the click on the uploaded image (or the satellite view) */
  const applyDetect = (r, toWorld) => { if (r.err) { setVmsg(r.err); return; } const pts = r.outer.map(([x, y]) => toWorld(x, y).map(v => Math.round(v * 100) / 100));
    commit(n => { n.pts = pts; if (r.holes.length) dropStd(n); n.bld = (n.bld || []).filter(b => !b.auto).concat(r.holes.map((hh, i) => ({ pts: hh.rect.map(([x, y]) => toWorld(x, y).map(v => Math.round(v * 100) / 100)), h: 1.5, name: 'جسم ' + (i + 1), auto: 1 })));
      let bi = 0, ba = 1e9; pts.forEach((_, i) => { const a = Math.abs(RF.edgeAz(pts, i)); if (a < ba) { ba = a; bi = i; } }); n.lay.edge = bi; n.lay.azMode = 'edge'; }, { noObj: r.holes.length > 0 });
    setVmsg('✓ لقيت سطح ' + fmt(Math.abs(RF.area(pts)), 1) + ' m² (' + pts.length + ' زوايا' + (r.ortho ? '، زوايا قائمة' : '') + ') و' + r.holes.length + ' جسم عليه (ارتفاعهم 1.5 m، عدّلها بتبويب الخسائر). الاتجاه من الحافة الأقرب للجنوب.'); setMode('pan'); };
  const wand = async p => { setVmsg('جاري الكشف…');
    try {
      if (I) { const im = await loadImg(ctl.f.roofImg), k = Math.min(1, 1000 / Math.max(I.w, I.h)), c = document.createElement('canvas'); c.width = Math.round(I.w * k); c.height = Math.round(I.h * k);
        const g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height), q = wToImg(I, p[0], p[1]);
        return applyDetect(detectRoof(d, q[0] * k, q[1] * k, { mpp: I.mpp / k, tol }), (x, y) => imgToW(I, x / k, y / k)); }
      if (!T.length) return setVmsg('ارفع صورة الموقع أو شغّل صورة القمر الصناعي أول.');
      const pxm = Math.min(10, 1100 / (view[2] - view[0])), c = document.createElement('canvas'); c.width = Math.round((view[2] - view[0]) * pxm); c.height = Math.round((view[3] - view[1]) * pxm); const g = c.getContext('2d');
      const ims = await Promise.all(T.map(t => loadImg(t.url, true).then(im => ({ t, im }))));
      ims.forEach(({ t, im }) => g.drawImage(im, (t.x - view[0]) * pxm, (view[3] - t.y) * pxm, t.w * pxm, t.h * pxm));
      const d = g.getImageData(0, 0, c.width, c.height);
      applyDetect(detectRoof(d, (p[0] - view[0]) * pxm, (view[3] - p[1]) * pxm, { mpp: 1 / pxm, tol }), (x, y) => [view[0] + x / pxm, view[3] - y / pxm]);
    } catch (e) { setVmsg('ما قدرت أقرأ الصورة' + (I ? '' : ' (القمر الصناعي ممكن يمنع القراءة)') + '. نزّل لقطة شاشة للسطح وارفعها من "📷 صورة الموقع".'); } };
  const onImg = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; setVmsg('جاري تجهيز الصورة…');
    try { const r = await downscale(f, 1600); ctl.set('roofImg', r.src); commit(n => { n.img = { w: r.w, h: r.h, mpp: 0.05, rot: 0, k0: r.ow / r.w }; n.map = { ...(n.map || {}), on: 0 }; delete n.cal; });
      setV({ cx: 0, cy: 0, s: Math.min(Wpx / (r.w * 0.05 + 4), Hpx / (r.h * 0.05 + 4)) }); setMode('scale'); setVmsg('الصورة انرفعت. الخطوة 1: حدد المقياس — اضغط نقطتين مسافتهم معروفة (مثلاً طول حافة السطح) واكتب المسافة الحقيقية. الخطوة 2: ارسم حدود السطح بالخطوط (⬠).'); }
    catch (er) { setVmsg('ما قدرت أفتح الصورة.'); } };
  /* two-point calibration: real length ÷ length on the drawing = factor for the whole drawing (image, roof, objects, trees, markers) */
  const applyScale = () => { const dReal = +scD; if (sc.length < 2 || !(dReal > 0)) return setVmsg('اضغط نقطتين واكتب المسافة الحقيقية بالمتر.'); const dm = RF.len(sc[0], sc[1]); if (!(dm > 0.01)) return setVmsg('النقطتين فوق بعض، اختار نقطتين متباعدات.');
    // on the satellite map (fixed real-world tiles) scale about the roof's own centre so the drawing stays on the same roof; with an uploaded image the image scales too, about (0,0)
    const onMap = !I && R.map && R.map.on, c = onMap && R.pts.length > 2 ? R.pts.reduce((q, p) => [q[0] + p[0] / R.pts.length, q[1] + p[1] / R.pts.length], [0, 0]) : onMap ? [(sc[0][0] + sc[1][0]) / 2, (sc[0][1] + sc[1][1]) / 2] : [0, 0];
    const k = dReal / dm, S = q => [Math.round((c[0] + (q[0] - c[0]) * k) * 1000) / 1000, Math.round((c[1] + (q[1] - c[1]) * k) * 1000) / 1000];
    commit(n => { if (n.img) n.img.mpp = n.img.mpp * k; n.pts = n.pts.map(S); if (n.zone) n.zone = n.zone.map(S); n.bld = n.bld.map(b => ({ ...b, pts: b.pts.map(S) })); n.trees = n.trees.map(t => { const q = S([t.x, t.y]); return { ...t, x: q[0], y: q[1], r: t.r * k }; });
      if (n.lay.invPos) n.lay.invPos = S(n.lay.invPos); if (n.lay.loadPos) n.lay.loadPos = S(n.lay.loadPos); if (n.lay.roomPos) n.lay.roomPos = S(n.lay.roomPos); if (n.lay.dbPos) n.lay.dbPos = S(n.lay.dbPos); n.cal = { len: dReal, a: S(sc[0]), b: S(sc[1]) }; });
    if (!onMap) setV(o => ({ cx: o.cx * k, cy: o.cy * k, s: o.s / k })); setSc([]); setScD(''); setMode(I && R.pts.length < 3 ? 'roof' : 'pan');
    setVmsg('✓ المقياس اتطبّق على كل الرسمة (×' + fmt(k, 3) + '): الخط اللي حددته صار ' + fmt(dReal, 2) + ' m، وكل الأطوال والمساحات انحسبت على نفس النسبة' + (I ? ' (' + fmt(I.mpp * k * 100, 2) + ' cm للبكسل)' : '') + (onMap ? '. الرسمة اتكبّرت/اتصغّرت حول نصّها وظلّت على نفس السطح بصورة القمر الصناعي.' : '.')); };
  const calc = () => { setBusy(true); setTimeout(() => { const t = ctl.roofShade(); setShd(t ? { T: t, hor: RF.horizon(R, Y) } : null); setBusy(false); }, 30); };
  const horCSV = () => { const h = RF.horizon(R, Y); if (!h) return; const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['# Sanam PV horizon — Azimuth from South, West positive (PVsyst convention); Height in degrees\nAzimuth;Height\n' + h.map(p => p[0] + ';' + p[1]).join('\n')], { type: 'text/csv' }));
    a.download = 'horizon-pvsyst.csv'; a.click(); };
  const set = (k, x) => commit(n => { n.lay[k] = x; if (k === 'orient' || k === 'nr') n.lay.arrAuto = '0'; }); // picked by hand: the ground auto-arrangement stops
  const num = (lbl, val, on, step, w) => <label className="rf-f" style={w ? { width: w } : null}><span>{lbl}</span><input type="number" step={step || 'any'} value={val ?? ''} onChange={e => on(e.target.value === '' ? '' : +e.target.value)} /></label>;

  /* modules + frames in the editor */
  let mods = null; { const Y = Yv; if (Y && Y.n) { const F = Y.F, g = (Y.S - Y.nr * Y.mS) / Math.max(1, Y.nr - 1), cb = Math.cos(Y.b), poly = (u0, u1, v0, v1) => pp([RF.toW(F, u0, v0), RF.toW(F, u1, v0), RF.toW(F, u1, v1), RF.toW(F, u0, v1)]);
    const ns = Math.max(1, ctl.num('ns') || 0), SCOL = ['#1e3a8a', '#7c2d12', '#065f46', '#6b21a8', '#9f1239', '#155e75', '#854d0e', '#3f6212', '#831843', '#1e40af', '#92400e', '#134e4a'], sC = {};
    mods = Y.tables.map(t => <g key={t.id}>{t.mods.map(m => { const a = m.j * (Y.mS + (Y.nr > 1 ? g : 0)) * cb, k = Math.floor(m.idx / ns), c = RF.toW(F, (m.u0 + m.u1) / 2, t.vF - a - Y.mS * cb / 2); (sC[k] = sC[k] || []).push(c);
      return <polygon key={m.idx} points={poly(m.u0, m.u1, t.vF - a, t.vF - a - Y.mS * cb)} fill={ctl.num('ns') ? SCOL[k % SCOL.length] : '#1e3a8a'} fillOpacity=".85" stroke="#93c5fd" strokeWidth=".6" />; })}</g>)
      .concat(ctl.num('ns') && v.s > 3 ? Object.keys(sC).map(k => { const q = sC[k], c = q.reduce((a, p) => [a[0] + p[0] / q.length, a[1] + p[1] / q.length], [0, 0]); return <text key={'s' + k} x={SX(c[0])} y={SY(c[1]) + 4} textAnchor="middle" className="rf-dim" style={{ fill: '#fff', fontWeight: 700, paintOrder: 'stroke', stroke: SCOL[k % SCOL.length], strokeWidth: 3 }}>S{+k + 1}</text>; }) : [])
      .concat((() => { const E = ctl.lastE; if (!E || !E.routes || !E.invAt) return []; const iv = E.invAt;
        const CB = E.cb, cbOf = {}; if (CB) CB.boxes.forEach(b => b.strs.forEach(k => { cbOf[k] = b; })); const wR = n => Math.min(9, 2 + Math.sqrt(n) * 0.9); // line width grows with the number of cables in the run
        return E.routes.map((r, k) => { const t = cbOf[k] ? cbOf[k].c : iv; return <polyline key={'r' + k} points={pp([r.c, [t[0], r.c[1]], t])} fill="none" stroke={SCOL[k % SCOL.length]} strokeWidth={CB ? 1.4 : 2} strokeDasharray={k % 2 ? '6 3' : ''} />; })
          .concat(CB ? CB.boxes.map(b => <g key={'cb' + b.id}><polyline points={pp([b.c, [iv[0], b.c[1]], iv])} fill="none" stroke="#b91c1c" strokeWidth={wR(b.outs * 2)} strokeOpacity=".8" />
            <g transform={'translate(' + SX(b.c[0]) + ',' + SY(b.c[1]) + ')'}><rect x="-17" y="-11" width="34" height="22" rx="3" fill="#f1f5f9" stroke="#b91c1c" strokeWidth="2" /><text y="4" textAnchor="middle" className="rf-dim" style={{ fontWeight: 700 }}>{b.id}</text>
              <text y="24" textAnchor="middle" className="rf-dim" style={{ fill: '#991b1b', paintOrder: 'stroke', stroke: '#fff', strokeWidth: 3 }}>{b.strs.length + ' string ← ' + b.outs * 2 + ' خط'}</text></g></g>) : [])
          .concat([<g key="inv" transform={'translate(' + SX(iv[0]) + ',' + SY(iv[1]) + ')'}><rect x="-22" y="-12" width="44" height="24" rx="5" fill="#eef2ff" stroke="#4f46e5" strokeWidth="2" /><text y="4" textAnchor="middle" className="rf-dim" style={{ fontWeight: 700 }}>INV</text><text y="24" textAnchor="middle" className="rf-dim" style={{ fill: '#3730a3', paintOrder: 'stroke', stroke: '#fff', strokeWidth: 3 }}>{(E.mode === 'room' ? (E.geo && E.geo.onRoof ? '⚡ غرفة الكهرباء على السطح' : '⬇ نزول لغرفة الكهرباء') : E.mode === 'best' ? 'أرخص مكان' : '') + ' · ' + E.dcRuns + ' خط DC'}</text></g>]); })()).concat((Y.ghost || []).map(m => { const a = m.j * (Y.mS + (Y.nr > 1 ? g : 0)) * cb; return <polygon key={'g' + m.key} points={poly(m.u0, m.u1, m.vF - a, m.vF - a - Y.mS * cb)} fill="#22c55e" fillOpacity=".15" stroke="#16a34a" strokeDasharray="3 2" strokeWidth=".8" />; })); } }

  /* spacing dimensions on the drawing (pitch, clear gap, table depth, distance from the land edge, road): each label is a button that opens its
     edit row under the drawing, and the drawing follows the new value at once */
  const [dimEd, setDimEd] = useState(null), [dimOn, setDimOn] = useState(true), [dimV, setDimV] = useState('');
  const DIMS = !AZ && !view3 && Yv ? RF.rowDims(Yv, R) : null;
  const DLAB = { pitch: 'Pitch', gap: 'فراغ', depth: 'عمق الطاولة', sbF: 'عن الحد', sbS: 'عن الحد', road: 'طريق' }, DCOL = { pitch: '#7c3aed', gap: '#059669', depth: '#2563eb', sbF: '#b45309', sbS: '#b45309', road: '#475569' };
  const dimsG = DIMS && dimOn && DIMS.segs.length ? (() => { const boxes = []; /* labels never sit on each other: each one slides along its line's normal to the first free spot, with a leader back to its line */
    return <g>{DIMS.segs.map(d => { const x1 = SX(d.a[0]), y1 = SY(d.a[1]), x2 = SX(d.b[0]), y2 = SY(d.b[1]), Lp = Math.hypot(x2 - x1, y2 - y1); if (Lp < 6) return null;
      const col = d.k === 'gap' && DIMS.shade ? '#dc2626' : DCOL[d.k], tx = DLAB[d.k] + ' ' + fmt(d.v, 2) + ' m', cx0 = (x1 + x2) / 2, cy0 = (y1 + y2) / 2, w = tx.length * 6.2 + 22, on = dimEd === d.k;
      const ux = (x2 - x1) / Lp, uy = (y2 - y1) / Lp, tk = (x, y) => <line x1={x - uy * 6} y1={y + ux * 6} x2={x + uy * 6} y2={y - ux * 6} stroke={col} strokeWidth="2" />;
      const hit = (x, y) => boxes.some(b => Math.abs(b[0] - x) < (b[2] + w) / 2 + 3 && Math.abs(b[1] - y) < 23); let mx = cx0, my = cy0;
      for (const n of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) { const px = cx0 + uy * n * 24, py = cy0 - ux * n * 24, qx = cx0 + ux * n * 24, qy = cy0 + uy * n * 24; // across the line first, then along it
        if (!hit(px, py)) { mx = px; my = py; break; } if (!hit(qx, qy)) { mx = qx; my = qy; break; } }
      boxes.push([mx, my, w]);
      return <g key={d.k} data-dim={d.k}><line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#fff" strokeWidth="5" strokeOpacity=".8" /><line x1={x1} y1={y1} x2={x2} y2={y2} stroke={col} strokeWidth="2" />{tk(x1, y1)}{tk(x2, y2)}
        {(mx !== cx0 || my !== cy0) && <line x1={cx0} y1={cy0} x2={mx} y2={my} stroke={col} strokeWidth="1" strokeDasharray="3 2" />}
        <g transform={'translate(' + mx + ',' + my + ')'} style={{ cursor: ctl.viewOnly ? 'default' : 'pointer' }} onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); if (ctl.viewOnly) return; setDimEd(on ? null : d.k); setDimV(String(d.k === 'depth' ? (+L.nr || 1) : Math.round(d.v * 100) / 100)); }}>
          <title>{ctl.viewOnly ? tx : 'اكبس لتعدّل ' + DLAB[d.k]}</title><rect x={-w / 2} y="-10" width={w} height="20" rx="10" fill={on ? col : '#fff'} stroke={col} strokeWidth="1.5" />
          <text y="4" textAnchor="middle" style={{ font: '700 11px system-ui', fill: on ? '#fff' : col }}>{tx}{ctl.viewOnly ? '' : ' ✎'}</text></g></g>; })}</g>; })() : null;
  const dimApply = k => { const x = +dimV; if (!(x >= 0) || !DIMS) return; const D = DIMS.D;
    if (k === 'pitch' || k === 'gap') { const P = k === 'pitch' ? x : D + x; if (P < D + 0.05) return; commit(n => { n.lay.pitchMode = 'manual'; n.lay.pitch = Math.round(P * 100) / 100; delete n.lay.pitchFit; }); }
    else if (k === 'sbF' || k === 'sbS') set('setback', x);
    else if (k === 'road') { if (ctl.utilOn && ctl.utilOn(R)) ctl.input('uRoad', String(x)); else set('road', x); } // a plant takes its road width from the plant settings
    else if (k === 'depth') set('nr', Math.max(1, Math.round(x))); };
  const dimRow = DIMS && DIMS.segs.length ? (() => { const k = dimEd, d = k && DIMS.segs.find(q => q.k === k), H = Yv.H, lim = DIMS.lim, tF = Yv.tF || 10, tT = Yv.tT || 14;
    const why = 'بدون ظل يوم 21 ك1 من الساعة ' + tF + ' لـ ' + tT + ' (توقيت شمسي)' + (lim ? ': أوطى شمس ' + fmt(lim.el, 1) + '°، فالفراغ = ارتفاع اللوح ' + fmt(H, 2) + ' m × cos(الفرق بالاتجاه) ÷ tan(' + fmt(lim.el, 1) + '°) = ' + fmt(DIMS.gapMin, 2) + ' m' : '');
    return <div className="rf-row rf-imgrow" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
      <label className="rf-ck"><input type="checkbox" checked={dimOn} onChange={e => setDimOn(e.target.checked)} /> 📏 القياسات على الرسمة</label>
      <span className="mute">Pitch <b>{fmt(DIMS.pitch, 2)}</b> m = عمق الطاولة {fmt(DIMS.D, 2)} + فراغ <b style={{ color: DIMS.shade ? '#dc2626' : undefined }}>{fmt(DIMS.gap, 2)}</b> m · {DIMS.manual ? 'يدوي' : 'محسوب تلقائي'} · الحد الأدنى بدون ظل: فراغ {fmt(DIMS.gapMin, 2)} m (Pitch {fmt(DIMS.pitchAuto, 2)} m)</span>
      {DIMS.manual && !ctl.viewOnly && <button className="b" onClick={() => { commit(n => { n.lay.pitchMode = 'auto'; }); setDimEd(null); }}>↺ رجّع المسافة المحسوبة</button>}
      {DIMS.shade && <div className="warn" style={{ width: '100%' }}>الفراغ {fmt(DIMS.gap, 2)} m أقل من {fmt(DIMS.gapMin, 2)} m: الصف الأمامي رح يظلل اللي وراه بالشتا بالساعات المختارة. بتربح مساحة وبتخسر إنتاج.</div>}
      {d && <div className="info" style={{ width: '100%' }}>
        <b>{DLAB[k]}</b>: {k === 'pitch' ? 'من أول صف لأول الصف اللي بعده. ' + why : k === 'gap' ? 'الفراغ الصافي بين آخر الطاولة وأول الطاولة اللي وراها (ممر الصيانة والتنظيف). ' + why : k === 'depth' ? 'عمق الطاولة على الأرض = عدد الألواح فوق بعض × طول اللوح × cos(الميل ' + fmt(Yv.tilt, 0) + '°). بتغيّره بعدد الألواح فوق بعض (اكتبه هون) أو بالميل من تبويب النظام.' : k === 'road' ? 'عرض طريق الصيانة بين الطاولات.' : 'أقل بُعد بين الألواح وحدود الأرض (البعد الفعلي بيطلع أكبر شوي لما الصف ينزاح عن العوائق).'}
        <div className="rf-row" style={{ marginTop: 6 }}><label className="rf-f" style={{ width: 160 }}><span>{k === 'depth' ? 'ألواح فوق بعض' : k === 'sbF' || k === 'sbS' ? 'البعد الأدنى عن الحد m' : DLAB[k] + ' m'}</span>
          <input type="number" step={k === 'depth' ? 1 : 0.05} value={dimV} onChange={e => setDimV(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') dimApply(k); }} autoFocus /></label>
          <button className="b pri" onClick={() => dimApply(k)}>طبّق</button><button className="b" onClick={() => setDimEd(null)}>سكّر</button>
          {(k === 'pitch' || k === 'gap') && <span className="mute">أقل شي ممكن: {k === 'pitch' ? 'Pitch ' + fmt(DIMS.D + 0.05, 2) : 'فراغ 0.05'} m</span>}</div></div>}</div>; })() : null;

  /* live shadow preview of the parapet, objects, neighbouring buildings and trees on the roof (sun at the chosen date/hour) */
  const sun = sunAt(lat || 32, sh.doy, sh.hr), kS = sun.el > 1 ? 1 / Math.tan(sun.el * Math.PI / 180) : 0, ux = Math.sin(sun.az * Math.PI / 180), uy = Math.cos(sun.az * Math.PI / 180);
  const off = (q, h) => [q[0] + ux * h * kS, q[1] + uy * h * kS], shPolys = [];
  if (sh.on && kS > 0 && R.pts.length > 2) {
    if (+R.hp > 0) R.pts.forEach((a, i) => { const b = R.pts[(i + 1) % R.pts.length]; shPolys.push([a, b, off(b, +R.hp), off(a, +R.hp)]); });
    R.bld.forEach(b => { if (+b.h > 0 && b.pts.length > 2) shPolys.push(hull(b.pts.concat(b.pts.map(q => off(q, +b.h))))); });
    R.trees.forEach(t => { if (!(+t.h > 0)) return; const ring = []; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; ring.push([+t.x + t.r * Math.cos(a), +t.y + t.r * Math.sin(a)]); }
      shPolys.push(hull(ring.map(q => off(q, 0.3 * t.h)).concat(ring.map(q => off(q, +t.h))))); }); }
  const clipId = 'rfclip' + (AZ ? 'a' : 's'), shadows = shPolys.length ? <g pointerEvents="none"><defs><clipPath id={clipId}><polygon points={pp(R.pts)} /></clipPath></defs>
    <g clipPath={'url(#' + clipId + ')'}>{shPolys.map((P, i) => <polygon key={i} points={pp(P)} fill="#020617" fillOpacity=".38" />)}</g></g> : null;
  const DAYS = [[355, '21 ك1 (أسوأ يوم)'], [80, '21 آذار'], [172, '21 حزيران']];
  const sunBar = <div className="rf-row rf-imgrow"><label className="rf-ck"><input type="checkbox" checked={!!sh.on} onChange={e => setSh({ ...sh, on: e.target.checked ? 1 : 0 })} /> ☀ اعرض الظل على السطح</label>
    <select value={sh.doy} onChange={e => setSh({ ...sh, doy: +e.target.value })} style={{ width: 150 }}>{DAYS.map(([d, l]) => <option key={d} value={d}>{l}</option>)}</select>
    <label className="rf-f" style={{ minWidth: 220 }}><span>الساعة (توقيت شمسي) {fmt(sh.hr, 1)}</span><input type="range" min="6" max="18" step="0.5" value={sh.hr} onChange={e => setSh({ ...sh, hr: +e.target.value })} /></label>
    <span className="mute">{sun.el > 1 ? 'ارتفاع الشمس ' + fmt(sun.el, 1) + '° · اتجاهها ' + fmt(sun.az, 0) + '° · ظل جسم ارتفاعه 1 m = ' + fmt(kS, 2) + ' m' : 'الشمس تحت الأفق بهالساعة'}</span>
    {I && R.pts.length > 2 && <label className="rf-ck"><input type="checkbox" checked={full} onChange={e => setFull(e.target.checked)} /> أظهر الصورة كاملة</label>}</div>;
  /* analysis result: clean redraw of the roof with dimensions, area and objects, before applying it */
  const anaView = ana && (() => { const all = ana.roof.concat(...ana.objs.map(o => o.pts), ...ana.nbs.map(o => o.pts)), b = all.reduce((q, p) => [Math.min(q[0], p[0]), Math.min(q[1], p[1]), Math.max(q[2], p[0]), Math.max(q[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
    const Wv = 900, Hv = 460, k = Math.min((Wv - 80) / (b[2] - b[0] || 1), (Hv - 80) / (b[3] - b[1] || 1)), X = x => 40 + (x - b[0]) * k, Yv = y => Hv - 40 - (y - b[1]) * k, ps = P => P.map(p => X(p[0]) + ',' + Yv(p[1])).join(' ');
    const area = Math.abs(RF.area(ana.roof)), PR = ana.roof;
    return <div className="rf-box rf-ana"><h4>🔬 نتيجة التحليل — راجعها قبل ما تعتمدها <span><button className="b pri" onClick={applyAna}>✓ اعتمد الرسمة</button> {ana.nbs.length > 0 && R.pts.length > 2 && <button className="b" onClick={addNbs}>➕ ضيف العمارات المجاورة بس (خلّي رسمتي)</button>} <button className="sm" onClick={() => setAna(null)}>إلغاء</button></span></h4>
      <div className="kpis">{[['مساحة السطح', fmt(area, 1) + ' m²'], ['الأضلاع', PR.length], ['الأجسام على السطح', ana.objs.length], ['المباني المجاورة', ana.nbs.length], ['التصوينة', fmt(ana.hp, 1) + ' m'], ['المقياس', fmt(ana.mpp * 100, 2) + ' cm/px' + (ana.cal ? ' (معاير)' : ' (تقدير)')]].map(([a, x]) => <div key={a} className="kpi"><div>{a}</div><b>{x}</b></div>)}</div>
      {ana.odd && <div className="bad">⚠ أبعاد السطح ({fmt(ana.size[0], 1)} × {fmt(ana.size[1], 1)} m) مش منطقية: المقياس غالباً غلط. اعتمد وصحّحه فوراً بـ "📏 مقياس الرسم".</div>}
      <div className="info">{ana.src === 'osm' ? '🗺 حدود السطح من OpenStreetMap (المبنى اللي فيه نقطة الإحداثيات)' + (ana.osm && ana.osm.name ? ': ' + ana.osm.name : '') + (ana.osm && ana.osm.floors ? ' · ' + ana.osm.floors + ' طوابق' : '') : '🤖 حدود السطح من الذكاء الاصطناعي' + (ana.osm ? (ana.osm.buildings ? ' (OpenStreetMap فيه ' + ana.osm.buildings + ' مبنى حوالين الموقع بس ولا واحد فيه النقطة)' : ' (ما في مباني مرسومة على OpenStreetMap هون)') : '')}
        {' · المقياس ' + (ana.basis || '—')}{ana.zoom ? ' · zoom ' + ana.zoom : ''}{ana.passes > 1 ? ' · ' + ana.passes + ' تحليلات، اتفاق السطح ' + ana.agree + '٪' : ''}{ana.sunEl ? ' · ارتفاع الشمس وقت التصوير ≈ ' + ana.sunEl + '° (من ظلال أجسام معروفة الارتفاع)' : ''}</div>
      {(ana.warn || []).map((w, i) => <div key={'w' + i} className="bad">⚠ {w}</div>)}
      {(ana.rejected || []).length > 0 && <div className="warn">🚫 انشال {ana.rejected.length} عنصر ما نجح بالتحقق: {ana.rejected.map(x => x.name + ' (' + x.why + ')').join('، ')}</div>}
      {(ana.dropped || []).length > 0 && <div className="mute">🗑 انحذف {ana.dropped.length} عنصر ظهر بتحليل واحد بس: {ana.dropped.map(x => x.name || x.kind).join('، ')}</div>}
      {!ana.cal && <div className="warn">المقياس تقدير من الذكاء الاصطناعي ({ana.basis || '—'}). بعد ما تعتمد، صحّحه بـ "📏 مقياس الرسم" على ضلع طوله معروف، وكل الأبعاد بتتعدّل مع بعض.</div>}
      <svg viewBox={'0 0 ' + Wv + ' ' + Hv} className="rf-svg" dir="ltr" style={{ background: '#fff' }}>
        {ana.nbs.map((o, i) => <g key={'n' + i}><polygon points={ps(o.pts)} fill="#cbd5e1" stroke="#64748b" strokeDasharray="5 4" /><text x={X(cen(o.pts)[0])} y={Yv(cen(o.pts)[1])} textAnchor="middle" className="rf-dim">{o.name} · {fmt(o.hg, 1)} m</text></g>)}
        <polygon points={ps(PR)} fill="#f8fafc" stroke="#0f172a" strokeWidth={ana.hp > 0 ? 5 : 2.5} strokeLinejoin="round" />
        {PR.map((a, i) => { const c = PR[(i + 1) % PR.length]; return <text key={i} x={(X(a[0]) + X(c[0])) / 2} y={(Yv(a[1]) + Yv(c[1])) / 2 - 7} textAnchor="middle" className="rf-dim">{fmt(RF.len(a, c), 2)} m</text>; })}
        {ana.objs.map((o, i) => { const pr = presetOf(o.kind); return <g key={i}><polygon points={ps(o.pts)} fill={(pr && pr.color) || '#9ca3af'} fillOpacity=".85" stroke={o.agree != null && o.agree < 0.67 ? '#dc2626' : '#334155'} strokeWidth={o.agree != null && o.agree < 0.67 ? 3 : 1} strokeDasharray={o.agree != null && o.agree < 0.67 ? '5 3' : ''} /><text x={X(o.rect.cx)} y={Yv(o.rect.cy) + 4} textAnchor="middle" className="rf-dim rf-dim2">{o.name} · {o.h} m</text></g>; })}
        <text x={Wv / 2} y={Hv - 12} textAnchor="middle" className="rf-dim">مساحة السطح {fmt(area, 1)} m²</text>
      </svg>
      <table className="fn-table"><thead><tr><th>#</th><th>الجسم</th><th>النوع</th><th className="n">الأبعاد m</th><th className="n">الارتفاع m</th><th className="n">الثقة</th><th className="n">اتفاق التحليلات</th></tr></thead>
        <tbody>{ana.objs.map((o, i) => <tr key={i}><td>{i + 1}</td><td>{o.name}</td><td>{(presetOf(o.kind) || {}).name || '—'}{o.typed ? ' (كان ' + o.typed + ')' : ''}</td><td className="n">{fmt(o.rect.w, 2)} × {fmt(o.rect.l, 2)}</td><td className="n">{o.h}{o.hBasis ? ' (' + o.hBasis + ')' : ''}</td><td className="n">{o.conf != null ? fmt(o.conf * 100, 0) + '%' : '—'}</td><td className={'n' + (o.agree != null && o.agree < 0.67 ? ' bad' : '')}>{o.agree != null ? fmt(o.agree * 100, 0) + '%' + (o.agree < 0.67 ? ' راجعه' : '') : '—'}</td></tr>)}
          {ana.nbs.map((o, i) => <tr key={'n' + i}><td>—</td><td>{o.name}</td><td>عمارة مجاورة</td><td className="n">{fmt(Math.abs(RF.area(o.pts)), 0)} m²</td><td className="n">{fmt(o.hg, 1)} من الأرض{o.hBasis ? ' (' + o.hBasis + ')' : ''}</td><td className="n">—</td><td className="n">—</td></tr>)}</tbody></table>
      {ana.notes && <div className="mute">🤖 {ana.notes}</div>}
      <div className="mute">الارتفاعات من نوع كل جسم (تقديرية). بعد الاعتماد بتقدر تعدّل أي جسم: مكانه وأبعاده وارتفاعه واسمه، وتشوفه بالـ 3D، وتنزّله لـ SketchUp كملف Ruby.</div>
    </div>; })();
  /* modules + steel structure: tilt, front/rear heights, rows, orientation → layout, 3D, shading and losses all follow */
  const T3 = [['select', '👆 اختيار وسحب'], ['load', '📍 مكان الأحمال'], ['eroom', '⚡ غرفة الكهرباء'], ['sys', '✥ حرّك المنظومة'], ['rect', '▭ سطح PV مستطيل'], ['poly', '⬠ سطح PV مضلع'], ['nrect', '🏙 مبنى مجاور'], ['push', '⬆ دفع/سحب الارتفاع'], ['rotate', '⟳ تدوير المبنى'], ['delmod', '🗑➕ حذف/إضافة لوح']];
  useEffect(() => { if (sel && (sel[0] === 'bld' || sel[0] === 'tree')) setSecS('objs'); }, [sel && sel[0], sel && sel[1]]); // picking an object opens its panel
  /* option sections under the drawing: one open at a time instead of everything scattered on the page */
  const sec = secS || (R.pts.length > 2 ? 'mods' : 'img'), setSec = setSecS;
  const SECS = [['img', '📷 الصورة والمقياس'], ['roof', '🏠 السطح والمبنى'], ['objs', '📦 الأجسام', R.bld.length + R.trees.length], ['mods', '🔲 الألواح والهيكل والاتجاه', Yv ? Yv.n : 0], ['sun', '☀ الشمس والظل']];
  /* rotate the PV table on the roof (the building stays); the project azimuth follows */
  const fAz = R.pts.length > 2 ? RF.edgeAz(R.pts, Math.min(L.edge || 0, R.pts.length - 1)) : 0, tAz = R.pts.length > 2 ? RF.layAz(R) : 0, dirTxt = a => Math.abs(a) < 0.5 ? 'جنوب تماماً' : fmt(Math.abs(a), 1) + '° ' + (a > 0 ? 'للغرب' : 'للشرق');
  const rotTable = d => commit(n => { if (n.lay.azMode === 'edge' || n.lay.az0 == null) n.lay.az0 = tAz; n.lay.azMode = 'manual'; n.lay.az = Math.round((tAz + d) * 10) / 10; }); // the whole block turns, its shape stays
  const tableRot = <div className="rf-row rf-trot"><b>🧭 الشمال والجنوب:</b><span className="mute">المبنى (الضلع الأخضر): {dirTxt(fAz)}</span>
    <span className="rf-rot"><b>↻ تدوير طاولة الألواح</b>{[-5, -1, 1, 5].map(d => <button key={d} className="sm" onClick={() => rotTable(d)}>{d > 0 ? '+' : ''}{d}°</button>)}
      <button className={'sm' + (L.azMode === 'edge' ? ' on' : '')} onClick={() => commit(n => { n.lay.azMode = 'edge'; delete n.lay.az0; })}>مع المبنى</button>
      <button className={'sm' + (L.azMode === 'south' ? ' on' : '')} onClick={() => commit(n => { if (n.lay.azMode === 'edge' || n.lay.az0 == null) n.lay.az0 = tAz; n.lay.azMode = 'south'; })}>جنوب تماماً</button></span>
    <span className="rf-big2">الألواح: Az {fmt(tAz, 1)}° ({dirTxt(tAz)})</span></div>;
  const H3 = { load: 'اضغط مكان الأحمال (اللوحة الرئيسية) على السطح فوقها أو على الأرض، واختار طابقها تحت. غرفة الكهرباء بتنرسم لحالها أقرب ما يكون إلها، ومعها خطوط الـ DC والـ AC وأطوالها. اللوحة البرتقالية بتنسحب بالماوس.', eroom: 'امسك غرفة الكهرباء واسحبها لوين ما بدك على طابقها، أو اضغط بمكان جديد. اختار طابقها تحت. «غرفة الكهرباء تلقائي» من قائمة الكليك اليمين بترجّعها.', sys: 'امسك أي لوح واسحبه: كل الألواح والهيكل بيتحركوا مع بعض كبلوك واحد. اللوح اللي بيطلع برّا السطح أو فوق جسم بيختفي لحد ما ترجّعها. لف الكاميرا بالسحب على أي مكان فاضي.', nrect: 'اضغط واسحب على الأرض جنب مبناك لترسم مبنى مجاور كمستطيل (للظل). بينحط بارتفاع طابقين، وبتعدّله من لوحة الجسم.', select: 'اضغط على جسم لتختاره واسحبه لمكانه (بيلتصق على شبكة 25 cm). لف بالماوس وكبّر بالعجلة.', rect: 'اضغط واسحب على الأرض لترسم حدود المبنى كمستطيل (بيلتصق كل 25 cm).', poly: 'اضغط زوايا المبنى وحدة وحدة، وارجع اضغط على أول نقطة (أو دبل كليك) لتسكّره.',
    push: 'اسحب لفوق أو لتحت على المبنى لتغيّر ارتفاعه، أو على أي جسم لتغيّر ارتفاعه.', rotate: 'اسحب يمين أو يسار لتدوير المبنى وكل اللي عليه حوالين نصّه، لحتى يطابق اتجاهه الحقيقي.', delmod: 'اضغط على أي لوح لتحذفه، وبيضل مكانه أخضر شفاف. اضغط على المكان الأخضر ليرجع اللوح.' };
  /* the electrical room, the loads and the cable runs for the 3D view (from the electrical design) */
  const el3 = el3Of(ctl, R, Yv);
  /* which floor the loads (main board) and the electrical room are on: 0 = ground floor */
  const gMount = ctl.f.mount === 'ground', nFl = gMount ? 10 : Math.max(1, Math.round(+R.floors > 0 ? +R.floors : (+R.hb > 0 ? +R.hb : 3) / 3.2)), flName = k => k > 0 ? 'الطابق ' + k : 'الأرضي';
  const flSel = (lab, k, mx) => { const room = k === 'roomFl', cur = room ? (L[k] === 'roof' ? 'roof' : L[k] == null || L[k] === '' ? '' : String(Math.min(mx - 1, +L[k] || 0))) : String(Math.min(mx - 1, +L[k] || 0)), Ga = E2 && E2.geo;
    return <label className="rf-fl">{lab} <select value={cur} onChange={e => { const t = e.target.value, x = t === 'roof' || t === '' ? t : +t; commit(n => { if (x === '') delete n.lay[k]; else n.lay[k] = x; if (room && x !== '' && n.lay.roomPos && (x === 'roof') !== (L[k] === 'roof')) delete n.lay.roomPos; }); setVmsg((k === 'loadFl' ? '📍 الأحمال صارت ب' : '⚡ غرفة الكهرباء صارت ') + (x === 'roof' ? 'على السطح جنب الألواح (بأرخص مكان فاضي من الألواح)' : x === '' ? 'على أرخص طابق تلقائياً' : (room ? 'ب' : '') + flName(x)) + '. الكوابل وأطوالها انحسبت من جديد.'); }}>
      {room && <option value="">تلقائي (أرخص كوابل){Ga && Ga.fAuto && !Ga.onRoof ? ' — ' + flName(Ga.rF) : ''}</option>}{Array.from({ length: mx }, (_, i) => <option key={i} value={i}>{flName(i)}</option>)}{room && <option value="roof">☀ السطح</option>}</select></label>; };
  const flRow = (E2 && E2.geo) || tool3 === 'load' || tool3 === 'eroom' ? <div className="rf-row">{flSel(gMount ? '📍 الأحمال بأي طابق من مبناها' : '📍 الأحمال بأي طابق', 'loadFl', nFl)}{!gMount && flSel('⚡ غرفة الكهرباء بأي طابق', 'roomFl', nFl)}
    <span className="mute">الغرفة والأحمال انحطوا لحالهم بأرخص مكان للكوابل (الخط المتقطع = تلقائي). امسك الغرفة أو لوحة الأحمال واسحبها، أو اضغط بمكان جديد بأداة «⚡ غرفة الكهرباء» أو «📍 مكان الأحمال».</span>{E2 && E2.geo && E2.geo.roofAlt && <span className="mute" style={{ color: '#92400e' }}>☀ على السطح بتوفر تقريباً {fmt(E2.geo.roofAlt.save, 0)} JD كوابل{E2.geo.roofAlt.bat ? ' (بس البطاريات لازم جوّا)' : ''}.</span>}</div> : null;
  const tools3 = <div className="rf-3dbar"><div className="rf-row">{T3.filter(([k]) => !ctl.viewOnly || k === 'select').map(([k, l]) => <button key={k} className={'sm' + (tool3 === k ? ' on' : '')} onClick={() => setTool3(k)}><Ti k={k} l={l} /></button>)}
      <button className={'sm' + (wir3 ? ' on' : '')} title="كل موصل من الـ strings لحد الشبكة: كيف بيدخل وبيطلع من كل فيوز ومفتاح وقاطع ومحول" onClick={() => setWir3(w => !w)}>🔌 التوصيلات بالتفصيل</button>
      {(() => { const T = ctl.utilOn() ? ctl.utilPlan() : null; if (!T || !T.blocks.length) return null; const go = (p, d) => setLk3(o => ({ p, d, k: ((o && o.k) || 0) + 1 })); return <><button className="sm" onClick={() => go(T.blocks[0].p, 28)}>⚡ قرّب على محطة المحول</button><button className="sm" onClick={() => go(T.poc, 45)}>🏭 لوحة 33 kV والربط مع الكهرباء</button>
        {T.net && <><label className="rf-ck"><input type="checkbox" checked={utN} onChange={e => setUtN(e.target.checked)} /> الكوابل</label>
          <select value={utZ} title="التنفيذ بلوك بلوك: بيورجي كوابل البلوك وأجهزته بس" onChange={e => { const z = e.target.value; setUtZ(z); setUtN(true); if (z !== 'all') { const b = T.blocks.find(x => x.b === +z); if (b) go(b.p, 70); } }}>
            <option value="all">📍 كل المحطة</option>{T.blocks.map(b => <option key={b.b} value={b.b}>بلوك {b.b + 1} · {b.nInv} انفيرتر</option>)}</select>
          {utN && <span className="mute" style={{ fontSize: 12 }}><b style={{ color: '#f97316' }}>━</b> String DC <b style={{ color: '#2563eb' }}>━</b> AC <b style={{ color: '#dc2626' }}>━</b> DC رئيسي <b style={{ color: '#7c3aed' }}>━</b> MV · اضغط على أي كابل أو جهاز لمواصفاته</span>}</>}</>; })()}{el3 && <button className={'sm' + (xr3 ? ' on' : '')} onClick={() => { if (!xr3) setFoc3(x => x + 1); setXr3(!xr3); }}>{xr3 ? '🏠 رجّع المبنى' : '🔎 قرّب على غرفة الكهرباء'}</button>}{img3toggle()}<button className={'sm' + (str3 ? ' on' : '')} onClick={() => setStr3(!str3)} title="كل string بلون، وخط الوصلات بين ألواحه، ورقمه ورقم الانفيرتر">{str3 ? '🎨 إخفاء السترنغات' : '🎨 إظهار السترنغات'}</button></div>
    <div className="rf-row">{num('عدد الطوابق', R.floors, x => commit(n => { n.floors = x; if (+x > 0) n.hb = Math.round(+x * 3.2 * 10) / 10; fixH(n); }), 1, 100)}{num('ارتفاع المبنى m', R.hb, x => commit(n => { n.hb = x; fixH(n); }), 0.1, 120)}
      <span className="rf-rot"><b>⟳</b>{[-15, -1, 1, 15].map(d => <button key={d} className="sm" onClick={() => rotAll(d)}>{d > 0 ? '+' : ''}{d}°</button>)}
        <button className="sm" title="تدوير ليصير الضلع الأخضر مواجه للجنوب تماماً" onClick={() => rotAll(-RF.layAz(R))}>واجهة للجنوب</button></span>
      {R.pts.length > 2 && <span className="mute">{fmt(Math.abs(RF.area(R.pts)), 1)} m²</span>}</div>
    {R.pts.length > 2 && tableRot}{flRow}
    <div className="rf-hint">{H3[tool3]}</div>{vmsg && (tool3 === 'load' || tool3 === 'eroom') && <div className={vmsg[0] === '✓' ? 'okc' : 'rf-hint'}>{vmsg}</div>}</div>;
  function img3toggle() { return I ? <label className="rf-ck"><input type="checkbox" checked={gimg} onChange={e => setGimg(e.target.checked)} /> صورة الموقع على الأرض</label> : null; }
  /* + module: bring back the last deleted one; else the next free spot on the structure; when the roof is full, raise the structure (up to 4 m) until one more fits */
  function addMod() { setRcMsg(''); const off = L.off || []; if (off.length) { set('off', off.slice(0, -1)); return; }
    const gc = ctl.gridCap(Math.max(1, (Yv.kWp || 0) * 1000 / Math.max(1, Yv.n)));
    if (gc && Yv.n >= gc.n) { const ph = gc.ph === '1ph' ? 'سنغل فيز' : '3 فاز';
      setRcMsg(gc.ac < gc.kw - 0.05
        ? 'هذا أقصى عدد ألواح للانفيرتر الحالي: ' + gc.n + ' لوح = ' + fmt(gc.ac, 2) + ' kW × ' + gc.dc + ' DC/AC. حد الهيئة لهالاشتراك (' + ph + ') هو ' + fmt(gc.kw, 2) + ' kW، وما في بالداتا بيز انفيرتر أكبر من ' + fmt(gc.ac, 2) + ' kW وما بيتجاوز هالحد. لتزيد ألواح: ضيف انفيرتر بقدرة بين ' + fmt(gc.ac, 2) + ' و ' + fmt(gc.kw, 2) + ' kW.'
        : 'وصلت لحد الهيئة لهالاشتراك (' + ph + '): ' + gc.n + ' لوح = ' + fmt(gc.kw, 2) + ' kW × ' + gc.dc + ' DC/AC. ما بينفع تزيد ألواح بنظام مربوط على الشبكة.'); return; }
    const n = JSON.parse(JSON.stringify(R)), want = ctl.lastC ? ctl.nextCount(Yv.n, 1) : Yv.n + 1; n.lay.fill = 'count'; n.lay.cs = Yv.single ? 2 : 0; n.lay.nMan = want; delete n.lay.nReq;
    const fits = () => { const y = ctl.roofLayout(n); return y && y.n >= want; };
    if (!fits()) { const h0 = +n.lay.h1 || 0; let ok = false; for (let h = Math.round(h0 * 10) / 10 + 0.1; h <= ctl.hLim(R).f + 0.001; h += 0.1) { n.lay.h1 = Math.round(h * 10) / 10; if (fits()) { ok = true; break; } }
      if (!ok) { // the next equal-strings count is bigger than the roof: take the biggest equal-strings count that still fits between now and the roof capacity
        n.lay.h1 = h0; const nm = JSON.parse(JSON.stringify(n)); nm.lay.fill = 'max'; delete nm.lay.nMan; const capY = ctl.roofLayout(nm), cap = capY ? capY.n : Yv.n; let alt = 0;
        if (ctl.lastC) for (let N = cap; N > Yv.n; N--) { const b = ctl.pickCfg(N); if (b && b.a.nModules === N) { alt = N; break; } }
        if (alt) { n.lay.nMan = alt; setRcMsg('✓ زدت لـ ' + alt + ' لوح: هاد أكبر عدد بيعطي strings متساوية وبيساعه السطح (السطح بيساع ' + cap + ' مكان).'); commit(x => { x.lay = n.lay; }); return; }
        setRcMsg('السطح بيساع ' + cap + ' مكان بس، وأقرب عدد بيعطي strings متساوية بعد ' + Yv.n + ' هو ' + want + ' لوح (أكبر من السطح، حتى لو رفعنا الهيكل لـ ' + ctl.hLim(R).f + ' m). قلّل البعد عن التصوينة، احذف عائق، أو غيّر اللوح.'); return; }
      setRcMsg('✓ رفعت الهيكل لـ ' + n.lay.h1 + ' m ليمرّ فوق جسم ويتسع لوح زيادة.'); }
    commit(x => { x.lay = n.lay; }); }
  /* raise-and-grow: lift the structure just above the tallest object on the roof and fill the whole roof, so the modules cover the objects' places */
  const HL = ctl.hLim(R), growH = Math.min(HL.f, Math.max(+L.h1 || 0, R.bld.filter(b => b.ref !== 'ground' && b.kind !== 'opening' && b.kind !== 'keepout' && !(b.block)).reduce((a, b) => Math.max(a, +b.h || 0), 0) + 0.3));
  /* fill the whole roof: from the tool's own placement — an old drag or turn would only push modules off and leave part of the roof empty */
  const fillMax = () => commit(n => { RF.overOff(n.lay); n.lay.fill = 'max'; ['nMan', 'nReq', 'shift', 'nUse', 'az0'].forEach(k => { delete n.lay[k]; }); }), fillOver = () => { setRcMsg(''); setShd(null); ctl.fillOver(); };
  const overOn = RF.isOver(L) && !L.fitD, OV = overOn ? ctl.overInfo() : null, nm = c => c.name + ' (' + fmt(c.h, 1) + ' m)';
  const raiseGrow = () => { setRcMsg(''); const h0 = +L.h1 || 0, lim = ctl.hLim(R).f, h = h0 < growH - 0.01 ? growH : Math.min(lim, h0 + 0.5);
    const at = hh => { const q = JSON.parse(JSON.stringify(R)); Object.assign(q.lay, { h1: hh, fill: 'max', cs: 2, off: [] }); delete q.lay.nMan; delete q.lay.nReq; if (q.lay.struct !== 'multi') q.lay.struct = 'auto'; const y = ctl.roofLayout(q); return y ? y.n : 0; };
    if (h0 >= growH - 0.01) { const nNow = at(h0), nUp = h > h0 + 0.01 ? at(h) : nNow; if (nUp <= nNow && Yv.n >= nNow) { setRcMsg('✓ السطح كله مغطّى (' + nNow + ' لوح على ' + fmt(h0, 2) + ' m): الرفع أكثر ما بيزيد ولا لوح، فخلّيناه على هالارتفاع.'); return; } if (nUp <= nNow) { commit(n => { Object.assign(n.lay, { fill: 'max', cs: 2, off: [] }); delete n.lay.nMan; delete n.lay.nReq; }); return; } }
    commit(n => { n.lay.h1 = Math.round(h * 20) / 20; n.lay.fill = 'max'; delete n.lay.nMan; delete n.lay.nReq; n.lay.cs = 2; n.lay.off = []; if (n.lay.struct !== 'multi') n.lay.struct = 'auto'; }); }; // one structure over the whole roof
  /* the same module count in other array shapes (one / several tables, portrait / landscape, low / raised over the objects): the user picks */
  const [spot, setSpot] = useState(''), goBest = () => { setSpot('⏳ بجرّب أماكن على كل السطح…'); setTimeout(() => { const r = ctl.bestSpot(); if (!r) return setSpot('ما لقيت مكان تاني بيساع كل الألواح بطاولة وحدة.');
      commit(n => { RF.overOff(n.lay); Object.assign(n.lay, { fill: 'count', nMan: ctl.lastC.nModules, cs: 1, pos: r.best.pos, off: [] }); delete n.lay.shift; if (n.lay.struct === 'multi') n.lay.struct = 'auto'; });
      setSpot('✓ جرّبت ' + r.n + ' مكان، وحطيت الطاولة بأقل ظل: ' + fmt(r.best.sh * 100, 1) + '٪' + (r.sh0 != null ? ' (كانت ' + fmt(r.sh0 * 100, 1) + '٪)' : '') + ' — ظل الأجسام والتصوينة والعمارات المجاورة بشمس كانون الأول وآذار وحزيران. بتقدر تسحبها بإيدك بوضع "✥ حرّك المنظومة".'); }, 20); };
  const spotPanel = Yv && Yv.n && ctl.lastC ? <div className="rf-row">{lat != null && lon != null && <button className="sm" onClick={mapSnap} disabled={!!anaBusy}>{anaBusy || '🛰 حلّل الخريطة والعمارات المجاورة'}</button>}<button className="sm" onClick={goBest}>☀ حط الطاولة بأبعد مكان عن الظل</button>{(L.pos || L.shift) && <button className="sm" onClick={() => commit(n => { delete n.lay.pos; delete n.lay.shift; })}>↺ رجّعها لمكانها التلقائي</button>}
    <span className="mute">أو اختار "✥ حرّك المنظومة" واسحبها كبلوك واحد.</span>{spot && <div className={spot[0] === '✓' ? 'info' : 'mute'}>{spot}</div>}</div> : null;
  const altPanel = Yv && Yv.n && ctl.lastC ? <div className="rf-box"><h4>📐 أشكال بديلة لنفس العدد ({ctl.lastC.nModules} لوح) <button className="sm" onClick={() => setAltOpen(!altOpen)}>{altOpen ? 'إخفاء' : 'اعرض الاقتراحات'}</button></h4>
    {!altOpen ? <div className="mute">طاولة وحدة، أو كذا طاولة، طولي أو عرضي، واطي أو مرفوع فوق الأجسام: بقارنهم بوزن الحديد وبتختار.</div> : (() => { const A = ctl.layoutAlts(), curK = [Yv.tables.length, Yv.nr, L.orient || 'P', Yv.single ? 1 : 0].join('|');
      if (!A.length) return <div className="mute">ما في شكل ثاني بيساع كل الألواح ضمن حدود الارتفاع.</div>;
      return <div className="rf-alts">{A.map((o, i) => { const on = o.key.indexOf(curK + '|') === 0 && Math.abs(o.lay.h1 - (+L.h1 || 0)) < 0.06; return <div key={o.key} className={'rf-alt' + (on ? ' on' : '')}>
        <div dangerouslySetInnerHTML={{ __html: RF.planSVG(o.R, o.Y, { w: 300, labels: false }) }} />
        <b>{i === 0 ? '⭐ ' : ''}{o.Y.single ? 'طاولة وحدة' : o.tables + ' طاولات (ARRAYS)'}{o.over ? ' — مرفوعة فوق الأجسام' : ''}</b>
        <div className="mute">{o.lay.orient === 'L' ? 'عرضي' : 'طولي'} · {o.Y.nr} لوح فوق بعض · أمامية {fmt(o.Y.h1, 2)} / خلفية {fmt(o.rear, 2)} m · حديد {fmt(o.kg, 0)} kg</div>
        {on ? <span className="okc">✓ الحالي</span> : <button className="sm" onClick={() => ctl.useAlt(o)}>اختار هاد الشكل</button>}</div>; })}</div>; })()}</div> : null;
  const stPanel = Yv && Yv.n ? (() => { const STv = RF.structure(Yv, L), SE = ctl.structEcon(Yv, STv), hr = Yv.h1 + Yv.S * Math.sin(Yv.b), T0 = Yv.tables[0];
    return <div className="rf-box rf-st"><h4>🏗 الألواح والهيكل الحديدي <small className="mute">أبعاد حقيقية من الداتا شيت</small></h4>
      <div className="rf-row">
        <label className="rf-f" style={{ width: 110 }}><span>الميل °</span><input type="number" step="0.5" value={ctl.f.tilt ?? ''} onChange={e => ctl.input('tilt', e.target.value)} /></label>
        {num('ارتفاع الحافة الأمامية m', L.h1, x => set('h1', x === '' ? '' : Math.max(0, +x)), 0.05, 160)}
        {num('ارتفاع الحافة الخلفية m', Math.round(hr * 100) / 100, x => set('h1', Math.max(0, Math.round(((+x || 0) - Yv.S * Math.sin(Yv.b)) * 100) / 100)), 0.05, 160)}
        {num('ألواح فوق بعض', L.nr, x => set('nr', Math.max(1, Math.round(x || 1))), 1, 110)}
        <label className="rf-f"><span>الوضع</span><select value={L.orient} onChange={e => set('orient', e.target.value)}><option value="P">طولي Portrait</option><option value="L">عرضي Landscape</option></select></label>
        {num('البعد عن التصوينة m', L.setback, x => set('setback', x), 0.1, 130)}</div>
      <div className="rf-row"><label className="rf-f"><span>حدود ارتفاع الهيكل</span><select value={L.hLim === 'custom' ? 'custom' : 'auto'} onChange={e => set('hLim', e.target.value)}>
        <option value="auto">{HL.src === 'ground' ? 'تلقائي — أرضي/مزرعة: أمامية ≤ 2 m، خلفية ≤ 3 m' : HL.src === 'amman' ? 'تلقائي — سطح داخل عمّان: أمامية ≤ 2 m، خلفية ≤ 3 m' : 'تلقائي — سطح خارج عمّان: طاولة وحدة لحد خلفية 4 m'}</option><option value="custom">CUSTOMIZED — بحددها أنا</option></select></label>
        {L.hLim === 'custom' && <>{num('أقصى أمامية m', L.hF ?? 2, x => set('hF', x), 0.1, 120)}{num('أقصى خلفية m', L.hR ?? 3, x => set('hR', x), 0.1, 120)}</>}</div>
      {Yv.split ? <div className="info">📐 الطاولة الوحدة كانت حافتها الخلفية {fmt(Yv.split.r0, 2)} m وهاد فوق الحد ({fmt(HL.r, 2)} m)، فانقسم النظام لـ {Yv.tables.length} ARRAYS ({Yv.rows} صف × {Yv.nr} لوح فوق بعض، الخلفية {fmt(Yv.rear, 2)} m، والمسافة بين الصفوف {fmt(Yv.pitch, 2)} m بلا ظل من 10 لـ 2 بالشتا).</div>
        : <div className="mute">📐 الحافة الأمامية {fmt(Yv.h1, 2)} m (الحد {fmt(HL.f, 2)}) · الخلفية {fmt(Yv.rear, 2)} m (الحد {fmt(HL.r, 2)}){Yv.tables.length > 1 ? ' · ' + Yv.tables.length + ' ARRAYS' : ' · طاولة وحدة'}.</div>}
      {ctl.f.mount !== 'ground' && <div className="rf-row">{L.struct === 'multi'
        ? <button className="sm" onClick={() => commit(n => { n.lay.struct = 'auto'; })}>▭ رجّعهم على هيكل واحد</button>
        : <button className="sm" onClick={() => commit(n => { n.lay.struct = 'multi'; n.lay.cs = 0; })}>▤ قسّم على عدة طاولات (ARRAYS)</button>}
        {Yv.overLim && <span className="warn" style={{ margin: 0 }}>⚠ الحافة الخلفية {fmt(Yv.rear, 2)} m فوق الحد ({fmt(HL.r, 2)} m). خلّيه هيكل واحد على مسؤوليتك، أو قسّمه على طاولات.</span>}</div>}
      {Yv.h1Cut && <div className="warn">الحافة الأمامية اللي حطيتها ({fmt(+L.h1, 2)} m) أعلى من الحد، فالرسمة مشت على {fmt(HL.f, 2)} m.</div>}
      <div className="rf-cnt"><span className="rf-cnt-n">{Yv.n}</span><span>لوح على السطح{Yv.kWp ? ' = ' + fmt(Yv.kWp, 2) + ' kWp' : ''}{nDelta ? <b className={nDelta > 0 ? 'okc' : 'bad'}> ({nDelta > 0 ? '+' : ''}{nDelta})</b> : null}{ctl.lastC ? <span className="mute"> · التصميم {ctl.lastC.nModules}</span> : null}{Yv.nOff ? <span className="mute"> · محذوف {Yv.nOff}</span> : null}</span>
        <button className="sm" onClick={() => { setRcMsg(''); const t = ctl.lastC ? ctl.nextCount(Yv.n, -1) : Yv.n - 1; commit(n => { n.lay.fill = 'count'; n.lay.cs = Yv.single ? 2 : 0; n.lay.nMan = Math.max(0, t + (n.lay.off || []).length); }); }}>− لوح</button><button className="sm" onClick={addMod}>+ لوح</button>
        <button className={'sm' + (L.fill === 'max' && !overOn ? ' on' : '')} title="كل السطح ما عدا البعد عن التصوينة والأجسام العالية" onClick={fillMax}>املأ السطح كامل</button><button className={'sm' + (overOn ? ' on' : '')} title="ألواح فوق كل الرسمة وفوق كل الأجسام، لحد الحافة" onClick={fillOver}>⬛ عبّي فوق كل السطح</button>{ctl.lastC && <button className={'sm' + (L.fill === 'design' ? ' on' : '')} onClick={() => commit(n => { RF.overOff(n.lay); n.lay.fill = 'design'; })}>حسب التصميم</button>}
        {ctl.lastC && Yv.n !== ctl.lastC.nModules && <button className="b pri" onClick={() => setRcMsg(ctl.useRoofCount().msg)}>✓ اعتمد عدد السطح بالتصميم ({Yv.n} لوح)</button>}
        <button className={'sm' + ((view3 ? tool3 === 'sys' : mode === 'sys') ? ' on' : '')} title="امسك الألواح بالماوس واسحبها: المنظومة كلها بتتحرك كبلوك واحد" onClick={() => { if (view3) setTool3('sys'); else { setMode('sys'); setDraft([]); } }}>✥ امسك المنظومة وحرّكها</button>{L.shift && (+L.shift[0] || +L.shift[1]) ? <button className="sm" onClick={() => commit(n => { delete n.lay.shift; delete n.lay.nUse; })}>↺ رجّع المنظومة لمكانها</button> : null}
        <button className={'sm' + (tool3 === 'delmod' && view3 ? ' on' : '')} onClick={() => { setView3(true); setTool3('delmod'); }}>🗑➕ احذف/أضف ألواح بالنقر</button>{(L.off || []).length > 0 && <button className="sm" onClick={() => set('off', [])}>استرجع المحذوفة ({(L.off || []).length})</button>}</div>
      {rcMsg && <div className={rcMsg[0] === '✓' ? 'info' : 'warn'}>{rcMsg}</div>}
      {ctl.out.syncMsg && <div className={/⚠/.test(ctl.out.syncMsg) ? 'warn' : 'info'}>🔗 {ctl.out.syncMsg}</div>}
      {OV && <div className="info">⬛ التعبئة فوق كل السطح شغّالة: {OV.n} لوح مغطيين {fmt(OV.pct, 0)}٪ من مساحة الرسمة ({fmt(OV.A, 0)} m²)، بدون بعد عن الحافة{OV.ground ? '. الصفوف ضلت على المسافة الخالية من الظل' : '، والهيكل على ارتفاع ' + fmt(OV.h1, 2) + ' m'}. {OV.capped ? 'السطح كله بيساع ' + OV.full + ' لوح، بس حد الهيئة لهالاشتراك ' + OV.capped + ' لوح.' : (OV.full > OV.n ? 'السطح كله بيساع ' + OV.full + ' لوح، والفرق ألواح محذوفة أو لأن الـ strings لازم تكون متساوية. ' : '') + 'الباقي زوايا أصغر من لوح كامل، وما بيضل ممر للصيانة.'} <button className="sm" onClick={fillMax}>↺ رجّع التعبئة العادية</button></div>}
      {OV && OV.around.length > 0 && <div className="info">⛶ الألواح فاتحة حوالين: {OV.around.map(nm).join('، ')}، لأنها أعلى من الهيكل بهالمكان.</div>}
      {OV && OV.hit.length > 0 && <div className="warn">⚠ في أجسام أعلى من الهيكل والألواح مرسومة فوقها: {OV.hit.map(nm).join('، ')}. لازم تنشال أو تنزل، أو احذف الألواح اللي فوقها بالنقر.</div>}
      {OV && OV.open.length > 0 && <div className="warn">⚠ الألواح غطّت كمان: {OV.open.map(c => c.name).join('، ')}. تأكد إنه مسموح تتغطى.</div>}
      {ctl.tightNote() && <div className="info">📐 {ctl.tightNote()}</div>}
      <PlantGap ctl={ctl} />
      {Yv.single && !Yv.split && !overOn && <div className="mute">🏗 هيكل واحد مرفوع فوق السطح: {Yv.nr} لوح فوق بعض × {Yv.tables[0].cols} عمود ({fmt(Yv.tables[0].len, 1)} × {fmt(Yv.D, 1)} m). الهيكل بيتخطى بس الأماكن اللي فيها جسم أعلى منه أو منور.</div>}
      {Yv.gridCapN > 0 && (() => { const g = ctl.mod().Pmax ? ctl.gridCap(ctl.mod().Pmax) : null, mA = (J.MECH[ctl.f.mech] || {}).ar || '';
        if (g && g.by === 'inverter') return <div className="info">⚡ الألواح وقفت عند {Yv.gridCapN} لوح بسبب <b>الانفيرترات المختارة</b> مش السطح: قدرتها {fmt(g.ac, 2)} kW AC، والألواح بتوصل لحد {g.dc} × قدرة الانفيرتر. آلية الربط «{mA}» بتسمح لحد <b>{fmt(g.kw, 2)} kW AC</b>، فإذا اخترت انفيرترات مجموعها أقرب لهالرقم (بدون ما تتجاوزه) بتقدر تحط ألواح أكثر.</div>;
        return <div className="info">⚡ نظام مربوط على الشبكة: الألواح وقفت عند الحد المسموح من الهيئة ({Yv.gridCapN} لوح، {ctl.subPh() === '1ph' ? 'سنغل فيز' : '3 فاز'}{g && g.by !== 'amp' ? '، آلية «' + mA + '» بتسمح بـ ' + fmt(g.kw, 2) + ' kW AC' : ''}). السطح بيساع أكثر، بس الزيادة ممنوعة.</div>; })()}
      {L.fill === 'count' && +L.nReq > +L.nMan && +L.nReq - (L.off || []).length > Yv.n ? <div className="warn">بهالاتجاه/الوضع السطح بيساع {Yv.n} لوح بس من {+L.nReq - (L.off || []).length}، فالتصميم نزل مؤقتاً. رجّع التدوير (أو مكان الجسم) وبيرجع العدد لحاله، أو اضغط +/− لتثبّت عدد جديد.</div>
        : L.fill === 'count' && +L.nMan - (L.off || []).length > Yv.n && <div className="warn">بهالارتفاع ({fmt(+L.h1 || 0, 2)} m) السطح بيساع {Yv.n} لوح بس من {+L.nMan - (L.off || []).length}: في أجسام أعلى من الهيكل. ارفعه، أو اضغط "⬆ ارفع وكبّر فوق الأجسام".</div>}
      {Yv.cap > 0 && <div className="warn">السطح ما بيساع أكثر من {Yv.cap} لوح على هيكل واحد بهالارتفاع. ارفع الهيكل ليمرّ فوق الأجسام، أو احذف عوائق.</div>}
      {ctl.canopySay(R, Yv) && <div className="info">{ctl.canopySay(R, Yv)} {L.hMan ? <button className="sm" onClick={() => ctl.autoHeight()}>↺ ارتفاع تلقائي</button> : null}</div>}
      <label className="rf-f rf-slide"><span>ارتفاع الهيكل (الحافة الأمامية) {fmt(+L.h1 || 0, 2)} m — {overOn || ctl.canopyOn(R) ? 'إذا نزل تحت جسم، الألواح بتفتح حواليه' : 'بيغيّر الارتفاع بس، وعدد الألواح بيضل نفسه'}</span><input type="range" min="0" max={HL.f} step="0.05" value={Math.min(+L.h1 || 0, HL.f)} onChange={e => commit(n => { n.lay.h1 = +e.target.value; if (n.lay.fill === 'max') { n.lay.fill = 'count'; n.lay.nMan = Yv.n + (n.lay.off || []).length; n.lay.cs = Yv.plane ? 2 : Yv.single ? 1 : 0; } })} /></label>
      {(() => { /* ⬆ raise & grow slider: right = higher structure and more modules (around the objects first, then over them), left = back down and fewer, back to where it started */
        const G = L.grow && +L.cs === 2 ? L.grow : null, b0 = G ? +G.h1 || 0 : +L.h1 || 0, hOb = R.bld.filter(b => b.ref !== 'ground' && b.kind !== 'opening' && b.kind !== 'keepout' && !b.block).reduce((a, b) => Math.max(a, +b.h || 0), 0), lim = Math.max(b0, Math.min(HL.f, Math.round((hOb + 0.35) * 20) / 20));
        // the slider's stops are only the heights where the module count changes: every step right adds modules, every step left takes back the ones it added
        const stops = growStops(ctl, R, b0, lim), K = stops.length, hNow = +L.h1 || 0;
        let pos = 0; if (G) { pos = 1; stops.forEach((s2, i) => { if (s2.h <= hNow + 1e-6) pos = i + 1; }); }
        const go = v => { v = Math.max(0, Math.min(K, Math.round(+v))); commit(n => { if (v <= 0) { if (n.lay.grow) { Object.assign(n.lay, n.lay.grow); ['nMan', 'nReq', 'cs'].forEach(k => { if (n.lay.grow[k] == null) delete n.lay[k]; }); delete n.lay.grow; } return; }
            if (!n.lay.grow || +n.lay.cs !== 2) RF.overOff(n.lay), n.lay.grow = { h1: +n.lay.h1 || 0, fill: n.lay.fill, nMan: n.lay.nMan, nReq: n.lay.nReq, cs: n.lay.cs, struct: n.lay.struct };
            n.lay.h1 = stops[v - 1].h; n.lay.fill = 'max'; n.lay.cs = 2; n.lay.off = []; delete n.lay.nMan; delete n.lay.nReq; delete n.lay.shift; delete n.lay.nUse; if (n.lay.struct !== 'multi') n.lay.struct = 'auto'; }); };
        if (!ctl.isOff() || ctl.f.mount === 'ground') return null; // raise & grow: off-grid rooftops only (grid-tied is held at the EMRC cap)
        if (!(hOb > 0) && !G) return <div className="rf-box rf-grow mute">⬆ ارفع وكبّر: ما في أجسام على السطح، فرفع الهيكل ما بيزيد ولا لوح. الألواح بتاخد السطح كله على الارتفاع الحالي ("املأ السطح كامل").</div>;
        return <div className="rf-box rf-grow"><label className="rf-f rf-slide"><span><b>⬆ ارفع وكبّر</b> — {G ? 'الخطوة ' + pos + ' من ' + K + ': الهيكل ' + fmt(+L.h1 || 0, 2) + ' m · ' + Yv.n + ' لوح (بدأت من ' + fmt(b0, 2) + ' m)' : 'اسحب لليمين: بيرفع الهيكل وبيزيد الألواح (' + K + (K === 1 ? ' خطوة' : ' خطوات') + ')'}</span>
          <span className="rf-gr"><button className="sm" disabled={pos <= 0} onClick={() => go(pos - 1)}>−</button><input type="range" min="0" max={K} step="1" value={pos} onChange={e => go(e.target.value)} /><button className="sm" disabled={pos >= K} onClick={() => go(pos + 1)}>+</button></span></label>
          <div className="mute">كل خطوة لليمين بترفع الهيكل للارتفاع اللي بيزيد فيه عدد الألواح ({stops.map(x => fmt(x.h, 2) + ' m → ' + x.n).join(' · ')}). كل خطوة لليسار بتنزّله وبتشيل الألواح اللي زادتها نفس الخطوة، وأول السحّاب بيرجعك للتصميم اللي كان. الحد المسموح {fmt(lim, 2)} m.</div></div>; })()}
      <div className="kpis">{[['اللوح', fmt(Math.max(Yv.mU, Yv.mS), 3) + ' × ' + fmt(Math.min(Yv.mU, Yv.mS), 3) + ' m · فراغ ' + fmt((+L.gapX || 0) * 100, 0) + ' cm'], ['الألواح', Yv.n + ' · ' + Yv.tables.length + ' طاولة'], ['طول الطاولة × عمقها', fmt(T0.len, 2) + ' × ' + fmt(Yv.D, 2) + ' m'],
        ['الأرجل أمامية / خلفية', fmt(STv.hf, 2) + ' / ' + fmt(STv.hr, 2) + ' m'], ['الإطارات', STv.tables.reduce((a, t) => a + t.nf, 0) + ' إطار'], ['الحديد', fmt(STv.steelKg, 0) + ' kg'], ...(SE ? [['سعر الهيكل (تقدير)', fmt(SE.steelJD, 0) + ' JD · ' + fmt(SE.rng[1], 0) + ' JD/kWp'], ['وزن النظام على السطح', fmt(SE.totKg, 0) + ' kg · ' + fmt(SE.kgM2Array, 1) + ' kg/m²']] : [])].map(([a, x]) => <div key={a} className="kpi"><div>{a}</div><b>{x}</b></div>)}</div>
      <div className={sloss && sloss.near > 0.03 ? 'warn' : 'info'}>{!sloss ? 'خسارة الظل بتنحسب بعد تحميل بيانات الطقس.' : sloss === '…' ? '☀ جاري حساب خسارة الظل…' : sloss.err ? 'ما قدرت أحسب خسارة الظل: ' + sloss.err :
        <>☀ خسارة الظل القريب على هالرسمة: <b>{fmt(sloss.near * 100, 2)}٪</b> من الإشعاع{sloss.elec > 0.0005 ? <> + <b>{fmt(sloss.elec * 100, 2)}٪</b> أثر كهربائي</> : null}، يعني الإنتاج بيقل <b>{fmt(sloss.tot * 100, 2)}٪</b>. معامل ظل المنتشر {fmt(sloss.fd * 100, 1)}٪. هاد الرقم نفسه بيدخل المحاكاة ومخطط الخسائر (Near Shadings).</>}</div>
      <div className="mute">غيّر الميل أو ارتفاع الهيكل أو حرّك الأجسام: الرسمة والـ 3D والظل والخسائر بيتحدّثوا لحالهم. رفع الهيكل فوق التصوينة بيقلل ظلها، بس بيزيد طول الأرجل ووزن الحديد.</div>
    </div>; })() : null;
  /* right-click menu on anything in the drawing (2D and 3D): the object's actions in one place */
  const [cm, setCm] = useState(null);
  useEffect(() => { if (!cm) return; const off = e => { if (!e.target.closest || !e.target.closest('.rf-cm')) setCm(null); }, k = e => { if (e.key === 'Escape') setCm(null); };
    const t = setTimeout(() => { addEventListener('pointerdown', off); addEventListener('keydown', k); addEventListener('scroll', off, true); }, 0); return () => { clearTimeout(t); removeEventListener('pointerdown', off); removeEventListener('keydown', k); removeEventListener('scroll', off, true); }; }, [cm]);
  const openCm = (cx, cy, k, i, p) => { setCm({ x: cx, y: cy, k, i, p }); if (k === 'bld' || k === 'tree') setSel([k, i]); };
  const hitAt = p => objAt(p) || (onMods(p) ? ['mods', 0] : R.pts.length > 2 && RF.inside(R.pts, p[0], p[1]) ? ['roof', 0] : ['empty', 0]);
  const onCtx3 = (k, i, cx, cy, p) => openCm(cx, cy, k, i, p);
  /* the object as a rectangle along the building's direction (its footprint measured on the roof axes) */
  const toRoofRect = b => { const rot = roofRot(), a = rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), Lc = b.pts.map(p => [p[0] * c - p[1] * s, p[0] * s + p[1] * c]);
    const bx = Lc.reduce((q, p) => [Math.min(q[0], p[0]), Math.min(q[1], p[1]), Math.max(q[2], p[0]), Math.max(q[3], p[1])], [1e9, 1e9, -1e9, -1e9]), back = (x, y) => [x * c + y * s, -x * s + y * c];
    return rectFrom(back(bx[0], bx[1]), back(bx[2], bx[3])); };
  const cmEdit = fn => { const i = cm.i; commit(n => { const b = n.bld[i]; if (!b) return; fn(b, n); if (b.rect) b.pts = rectPts(b.rect); fixH(n); }); };
  const addAt = (k, p) => { const pr = presetOf(k); if (!pr) return; const r = { cx: Math.round(p[0] * 4) / 4, cy: Math.round(p[1] * 4) / 4, w: pr.w, l: pr.l, rot: Math.round(roofRot() * 10) / 10 };
    commit(n => { n.bld.push({ hAuto: true, name: pr.name, kind: k, rect: r, pts: rectPts(r), h: pr.h, ref: pr.ref || 'roof', hg: pr.ref === 'ground' ? Math.round(((+n.hb || 0) + pr.h) * 100) / 100 : '' }); fixH(n); setSel(['bld', n.bld.length - 1]); }); setCm(null); };
  const cmMenu = cm && (() => { const W2 = 290, left = Math.max(8, Math.min(cm.x, (typeof window !== 'undefined' ? innerWidth : 1200) - W2 - 8)), top = Math.max(8, Math.min(cm.y, (typeof window !== 'undefined' ? innerHeight : 800) - 240)), maxH = (typeof window !== 'undefined' ? innerHeight : 800) - top - 8;
    const it = (t, fn, cls) => <button className={'rf-cmi' + (cls ? ' ' + cls : '')} onClick={() => { fn(); setCm(null); }}>{t}</button>;
    const B = cm.k === 'bld' ? R.bld[cm.i] : null, T = cm.k === 'tree' ? R.trees[cm.i] : null; let body = null;
    if (B) body = <>
      <div className="rf-cmh">{B.name || 'جسم'} <span className="mute">· {fmt(Math.abs(RF.area(B.pts)), 2)} m²</span></div>
      <label className="rf-f"><span>النوع</span><select value={B.kind || ''} onChange={e => cmEdit((b, n) => { setKind(n, cm.i, e.target.value); const pr = presetOf(e.target.value); if (pr && (!b.name || /^(جسم|مبنى مجاور) \d+$/.test(b.name))) b.name = pr.name; b.hAuto = true; })}><option value="">— غير محدد —</option>{OBJ_PRESETS.map(pr => <option key={pr.kind} value={pr.kind}>{pr.name}</option>)}</select></label>
      {B.rect ? <div className="rf-cmr">{num('العرض m', B.rect.w, x => cmEdit(b => { b.rect.w = +x || 0.1; }), 0.05)}{num('الطول m', B.rect.l, x => cmEdit(b => { b.rect.l = +x || 0.1; }), 0.05)}{num('الدوران °', B.rect.rot, x => cmEdit(b => { b.rect.rot = +x || 0; }), 1)}</div>
        : <div className="mute" style={{ fontSize: 12 }}>شكل مرسوم بالنقاط: «بنفس اتجاه المبنى» بيحوّله لمستطيل بأبعاده عشان تكتب أبعاده.</div>}
      <div className="rf-cmr">{B.ref === 'ground' ? <>{num('الطوابق', B.floors, x => cmEdit(b => { b.floors = x; if (+x > 0) b.hg = Math.round(+x * 3.2 * 10) / 10; b.hAuto = false; }), 1)}{num('الارتفاع من الأرض m', B.hg, x => cmEdit(b => { b.hg = x; b.hAuto = false; }), 0.1)}</>
        : num('الارتفاع فوق السطح m', B.h, x => cmEdit(b => { b.h = x; b.hAuto = false; }), 0.1)}</div>
      {it('🧭 بنفس اتجاه المبنى', () => cmEdit(b => { b.rect = toRoofRect(b); }))}
      {it('⟳ دوّره 90°', () => cmEdit(b => { if (b.rect) b.rect.rot = Math.round(((+b.rect.rot || 0) + 90) % 360 * 10) / 10; else { const c = cen(b.pts); b.pts = b.pts.map(q => [Math.round((c[0] - (q[1] - c[1])) * 1000) / 1000, Math.round((c[1] + (q[0] - c[0])) * 1000) / 1000]); } }))}
      <div className="rf-cmr rf-cmn"><span className="mute">تحريك 25 cm</span>{[['⬅', -0.25, 0], ['➡', 0.25, 0], ['⬆', 0, 0.25], ['⬇', 0, -0.25]].map(([t, dx, dy]) => <button key={t} className="sm" onClick={() => moveObj('bld', cm.i, dx, dy)}>{t}</button>)}</div>
      {it('⧉ نسخة جنبه', () => commit(n => { const b0 = n.bld[cm.i], b = JSON.parse(JSON.stringify(b0)); b.name = (b0.name || 'جسم') + ' 2'; if (b.rect) { b.rect.cx = Math.round((b0.rect.cx + b0.rect.w + 0.5) * 4) / 4; b.pts = rectPts(b.rect); } else b.pts = b0.pts.map(p => [p[0] + 2, p[1]]); n.bld.push(b); setSel(['bld', n.bld.length - 1]); }))}
      {it(B.ref === 'ground' ? '🏠 خلّيه جسم على سطحي' : '🏙 خلّيه مبنى مجاور (من الأرض)', () => cmEdit((b, n) => { if (b.ref === 'ground') { b.ref = 'roof'; b.hg = ''; } else { b.ref = 'ground'; b.hg = Math.round(((+n.hb || 0) + (+b.h || 0)) * 100) / 100; } }))}
      {it('✏️ افتح لوحة الجسم', () => { setSel(['bld', cm.i]); setSecS('objs'); })}
      {it('🗑 حذف', () => { commit(n => { n.bld.splice(cm.i, 1); }); setSel(null); }, 'bad')}</>;
    else if (T) body = <>
      <div className="rf-cmh">🌳 شجرة {cm.i + 1}</div>
      <div className="rf-cmr">{T.ref === 'ground' ? num('الارتفاع من الأرض m', T.hg, x => commit(n => { n.trees[cm.i].hg = x; fixH(n); }), 0.1) : num('الارتفاع فوق السطح m', T.h, x => commit(n => { n.trees[cm.i].h = x; }), 0.1)}{num('نصف القطر m', T.r, x => commit(n => { n.trees[cm.i].r = x; }), 0.1)}</div>
      {it('⧉ نسخة جنبها', () => commit(n => { const t = JSON.parse(JSON.stringify(n.trees[cm.i])); t.x = +t.x + 2 * (+t.r || 1) + 0.5; n.trees.push(t); }))}
      {it('🗑 حذف', () => { commit(n => { n.trees.splice(cm.i, 1); }); setSel(null); }, 'bad')}</>;
    else if (cm.k === 'mods') body = <>
      <div className="rf-cmh">🔲 الألواح {Yv ? '· ' + Yv.n + ' لوح' : ''}</div>
      {it('✥ امسك المنظومة وحرّكها', () => { if (view3) setTool3('sys'); else { setMode('sys'); setDraft([]); } })}
      {L.shift && (+L.shift[0] || +L.shift[1]) ? it('↺ رجّع المنظومة لمكانها', () => commit(n => { delete n.lay.shift; delete n.lay.nUse; })) : null}
      {it('🗑➕ احذف/أضف ألواح بالنقر', () => { setView3(true); setTool3('delmod'); })}
      {(L.off || []).length > 0 && it('↩ استرجع المحذوفة (' + (L.off || []).length + ')', () => commit(n => { n.lay.off = []; }))}
      {it('املأ السطح كامل', fillMax)}
      {it('⬛ عبّي فوق كل السطح', fillOver)}
      {it('🔲 افتح إعدادات الألواح والهيكل', () => setSecS('mods'))}</>;
    else body = <>
      <div className="rf-cmh">{cm.k === 'roof' ? '🏠 السطح · ' + fmt(Math.abs(RF.area(R.pts)), 1) + ' m²' : '➕ هون'}</div>
      {cm.k === 'roof' && <div className="rf-cmr">{num('ارتفاع المبنى m', R.hb, x => commit(n => { n.hb = x; n.bld.forEach(b => { if (b.ref === 'ground' && b.hAuto !== false) b.hg = Math.round(((+x || 0) + (+b.h || 0)) * 100) / 100; }); fixH(n); }), 0.1)}{num('التصوينة m', R.hp, x => commit(n => { n.hp = x; }), 0.05)}</div>}
      {cm.p && <div className="rf-cmr rf-cmn"><span className="mute">أضف هون:</span>{(cm.k === 'roof' ? ['tank', 'stair', 'heater', 'ac', 'tankStand', 'room'] : ['neighbour']).map(k => { const pr = presetOf(k); return pr ? <button key={k} className="sm" onClick={() => addAt(k, cm.p)}>{pr.name}</button> : null; })}</div>}
      {cm.p && it('📍 الأحمال (اللوحة الرئيسية) هون', () => setLoadAt(cm.p))}
      {cm.p && it('⚡ غرفة الكهرباء هون', () => commit(n => { n.lay.roomPos = cm.p; }))}
      {L.roomPos && it('↺ غرفة الكهرباء تلقائي (أرخص كوابل)', () => commit(n => { delete n.lay.roomPos; }))}
      {cm.p && it('⬇ نزول الكوابل من هون', () => commit(n => { n.lay.dbPos = cm.p; }))}
      {cm.k === 'roof' && it('⟳ دوّر المبنى ليواجه الجنوب', () => rotAll(-RF.layAz(R)))}
      {cm.k === 'roof' && it('📐 اختار حافة الاتجاه', () => { setView3(false); setMode('edge'); setDraft([]); })}
      {it('🏙 ارسم مبنى مجاور', () => { if (view3) setTool3('nrect'); else { setMode('nbr'); setDraft([]); } })}</>;
    const el = <div className="rf-cm" dir="rtl" style={{ left, top, width: W2, maxHeight: maxH }} onContextMenu={e => e.preventDefault()}>{body}</div>; return typeof document !== 'undefined' ? createPortal(el, document.body) : el; })(); // on <body>: a transformed parent would shift a fixed menu
  /* quick add + the selected object's panel */
  const SB = sel && sel[0] === 'bld' ? R.bld[sel[1]] : null, ST = sel && sel[0] === 'tree' ? R.trees[sel[1]] : null;
  const editB = fn => commit(n => { const b = n.bld[sel[1]]; fn(b, n); if (b.rect) b.pts = rectPts(b.rect); fixH(n); });
  const objPanel = <div className="rf-objs">
    <div className="rf-row">{ctl.f.mount !== 'ground' && R.pts.length > 2 && <button className="b" title="بيت درج و10 خزانات ووحدات تكييف بأبعادها المعتادة، مرتبين من جهة السطح الخلفية. بيبدلوا الأجسام اللي على السطح." onClick={() => { if (R.bld.some(b => b.ref !== 'ground' && b.kind !== 'neighbour') && !confirm('الأجسام اللي على السطح هلق رح تتبدل بالأجسام المعتادة. نكمل؟')) return; setSel(null); setVmsg(ctl.usualObjs()); }}>🏠 حط الأجسام المعتادة</button>}
      {R.bld.some(b => b.ref !== 'ground' && b.kind !== 'neighbour') && <button className="b" onClick={() => { if (!confirm('نحذف كل الأجسام اللي على السطح؟')) return; setSel(null); commit(n => { n.bld = n.bld.filter(b => b.ref === 'ground' || b.kind === 'neighbour'); }); }}>🗑 احذف كل أجسام السطح</button>}
      <button className="b" onClick={() => setPick(pick ? null : Object.fromEntries(OBJ_PRESETS.filter(p => p.kind !== 'neighbour').map(p => [p.kind, { on: false, q: 1, w: p.w, l: p.l, h: p.h }])))}>{pick ? 'إغلاق القائمة' : '☑ اختيار أجسام متعددة بأبعادها'}</button></div>
    {pick && <div className="rf-box rf-pick"><table className="fn-table"><thead><tr><th></th><th>الجسم</th><th className="n">العدد</th><th className="n">العرض m</th><th className="n">الطول m</th><th className="n">الارتفاع m</th></tr></thead><tbody>
      {OBJ_PRESETS.filter(p => p.kind !== 'neighbour').map(p => { const o = pick[p.kind], up = (k, x) => setPick({ ...pick, [p.kind]: { ...o, [k]: x, on: k === 'on' ? x : true } });
        return <tr key={p.kind} className={o.on ? 'rf-on' : ''}><td><input type="checkbox" checked={o.on} onChange={e => up('on', e.target.checked)} /></td><td>{p.name}</td>
          {['q', 'w', 'l', 'h'].map(k => <td key={k} className="n"><input type="number" step={k === 'q' ? 1 : 0.1} min="0" value={o[k]} onChange={e => up(k, e.target.value)} style={{ width: 70 }} /></td>)}</tr>; })}</tbody></table>
      <button className="b pri" onClick={addPicked}>أضف المختار ({Object.values(pick).filter(x => x.on).reduce((a, x) => a + (+x.q || 0), 0)})</button> <span className="mute">بينضافوا جنب المبنى، وبعدين بتسحب كل واحد لمكانه على السطح.</span></div>}
    <div className="rf-row rf-add"><b>➕ أضف جسم جاهز:</b><label className="rf-f rf-q"><span>العدد</span><input type="number" min="1" max="50" step="1" value={qAdd} onChange={e => setQAdd(e.target.value)} style={{ width: 60 }} /></label>{OBJ_PRESETS.map(pr => <button key={pr.kind} className="sm" onClick={() => addPreset(pr.kind)}>{pr.name} <span className="mute">{pr.h}m</span></button>)}</div>
    {SB && <div className="rf-box rf-sel"><h4>✏️ الجسم المختار <button className="sm" onClick={dupSel}>⧉ كرّر × {Math.max(1, Math.round(+qAdd) || 1)}</button> <button className="sm" onClick={() => setSel(null)}>إغلاق</button></h4>
      <div className="rf-row">
        <label className="rf-f" style={{ minWidth: 200 }}><span>الاسم (الارتفاع بيتقدّر من الاسم)</span><input list="rf-names" value={SB.name || ''} onChange={e => { const nm = e.target.value, k = guessKind(nm); editB((b, n) => { b.name = nm; if (k && b.hAuto !== false && k !== b.kind) setKind(n, sel[1], k); }); }} />
          <datalist id="rf-names">{OBJ_PRESETS.map(pr => <option key={pr.kind} value={pr.name} />)}</datalist></label>
        <label className="rf-f"><span>النوع</span><select value={SB.kind || ''} onChange={e => editB((b, n) => { setKind(n, sel[1], e.target.value); const pr = presetOf(e.target.value); if (pr && (!b.name || /^(جسم|مبنى مجاور) \d+$/.test(b.name))) b.name = pr.name; b.hAuto = true; })}><option value="">— غير محدد —</option>{OBJ_PRESETS.map(pr => <option key={pr.kind} value={pr.kind}>{pr.name} ({pr.h} m)</option>)}</select></label>
        <label className="rf-f"><span>المرجع</span><select value={SB.ref || 'roof'} onChange={e => editB((b, n) => { b.ref = e.target.value; if (b.ref === 'ground' && (b.hg === '' || b.hg == null)) b.hg = Math.round(((+n.hb || 0) + (+b.h || 0)) * 100) / 100; })}><option value="roof">على سطحي</option><option value="ground">من الأرض (مجاور)</option></select></label>
        {SB.ref === 'ground' && num('عدد الطوابق', SB.floors, x => editB(b => { b.floors = x; if (+x > 0) b.hg = Math.round(+x * 3.2 * 10) / 10; b.hAuto = false; }), 1, 90)}
        {SB.ref === 'ground' ? num('الارتفاع من الأرض m', SB.hg, x => editB(b => { b.hg = x; b.hAuto = false; }), 0.1, 140) : num('الارتفاع فوق السطح m', SB.h, x => editB(b => { b.h = x; b.hAuto = false; }), 0.1, 140)}
      </div>
      <div className="rf-row">{SB.rect ? <>{num('العرض m', SB.rect.w, x => editB(b => { b.rect.w = +x || 0.1; }), 0.1, 100)}{num('الطول m', SB.rect.l, x => editB(b => { b.rect.l = +x || 0.1; }), 0.1, 100)}{num('الدوران °', SB.rect.rot, x => editB(b => { b.rect.rot = +x || 0; }), 5, 100)}</>
        : <span className="mute">شكل مرسوم بالنقاط: عدّل زواياه بوضع "↔ تعديل/إضافة نقاط".</span>}
        <span className="mute">{fmt(Math.abs(RF.area(SB.pts)), 2)} m² · فوق سطحك {fmt(+SB.h || 0, 2)} m</span>
        {[['⬅', -0.25, 0], ['➡', 0.25, 0], ['⬆', 0, 0.25], ['⬇', 0, -0.25]].map(([t, dx, dy]) => <button key={t} className="sm" title="تحريك 25 cm" onClick={() => moveObj('bld', sel[1], dx, dy)}>{t}</button>)}
        <button className="sm" onClick={() => commit(n => { const c = JSON.parse(JSON.stringify(n.bld[sel[1]])); c.name = (c.name || '') + ' 2'; c.pts = c.pts.map(q => [q[0] + 1, q[1] - 1]); if (c.rect) { c.rect.cx += 1; c.rect.cy -= 1; } n.bld.push(c); setSel(['bld', n.bld.length - 1]); })}>نسخ</button>
        <button className="sm" onClick={() => { commit(n => { n.bld.splice(sel[1], 1); }); setSel(null); }}>🗑 حذف</button></div></div>}
    {ST && <div className="rf-box rf-sel"><h4>🌳 الشجرة المختارة <button className="sm" onClick={() => setSel(null)}>إغلاق</button></h4>
      <div className="rf-row"><label className="rf-f"><span>المرجع</span><select value={ST.ref || 'roof'} onChange={e => commit(n => { const t = n.trees[sel[1]]; t.ref = e.target.value; if (t.ref === 'ground' && (t.hg === '' || t.hg == null)) t.hg = Math.round(((+n.hb || 0) + (+t.h || 0)) * 100) / 100; fixH(n); })}><option value="roof">على سطحي</option><option value="ground">من الأرض</option></select></label>
        {ST.ref === 'ground' ? num('الارتفاع من الأرض m', ST.hg, x => commit(n => { n.trees[sel[1]].hg = x; fixH(n); }), 0.1, 140) : num('الارتفاع فوق السطح m', ST.h, x => commit(n => { n.trees[sel[1]].h = x; }), 0.1, 140)}
        {num('نصف القطر m', ST.r, x => commit(n => { n.trees[sel[1]].r = x; }), 0.1, 100)}
        <button className="sm" onClick={() => { commit(n => { n.trees.splice(sel[1], 1); }); setSel(null); }}>🗑 حذف</button></div></div>}
    {!SB && !ST && <div className="mute">اضغط على أي جسم (بالرسمة بوضع ✋ أو بالـ 3D) لتختاره وتعدّل اسمه وارتفاعه ومكانه. بالـ 3D بتسحب الجسم بالماوس لمكانه، وبتلف حوالين السطح بالماوس وبتكبّر بالعجلة.</div>}
  </div>;
  /* obstacles and their heights (shared by both tabs) */
  const hb = R.hb, refSel = (o, on) => <select value={o.ref || 'roof'} onChange={e => on(e.target.value)} style={{ width: 150 }}><option value="roof">على سطحي (فوق السطح)</option><option value="ground">من الأرض (مبنى/شجرة مجاورة)</option></select>;
  const hIn = (o, on, onG) => o.ref === 'ground' ? <>{num('الارتفاع من الأرض m', o.hg, onG, 0.1, 140)}<span className="mute">= {fmt(+o.h || 0, 2)} m فوق سطحك</span></> : num('الارتفاع فوق سطحك m', o.h, on, 0.1, 140);
  const obsBox = <div className="rf-box"><h4>الأجسام والارتفاعات</h4>
    <div className="rf-row">{num('عدد الطوابق', R.floors, x => commit(n => { n.floors = x; if (+x > 0) { n.hb = Math.round(+x * 3.2 * 10) / 10; n.bld.forEach(b => { if (b.ref === 'ground' && b.hAuto !== false) b.hg = Math.round((n.hb + (+b.h || 0)) * 100) / 100; }); } fixH(n); }), 1, 110)}{num('ارتفاع مبناك من الأرض للسطح m', hb, x => commit(n => { n.hb = x; n.bld.forEach(b => { if (b.ref === 'ground' && b.hAuto !== false) b.hg = Math.round(((+x || 0) + (+b.h || 0)) * 100) / 100; }); fixH(n); }), 0.1, 200)}{num('ارتفاع التصوينة m', R.hp, x => commit(n => { n.hp = x; }), 0.05, 140)}</div>
    {!(+hb > 0) && (R.bld.some(b => b.ref === 'ground') || R.trees.some(t => t.ref === 'ground')) && <div className="warn">اكتب ارتفاع مبناك، عشان نطرحه من ارتفاع المباني والأشجار المجاورة ونعرف قديش أعلى من سطحك.</div>}
    {!R.bld.length && !R.trees.length && <div className="mute">ما في أجسام. ارسم بـ "🏢" بيت الدرج والخزانات والعمارات المجاورة، وبـ "🌳" الأشجار، وبعدين اكتب ارتفاعاتها هون.</div>}
    {R.bld.map((b, i) => <div key={'b' + i} className={'rf-row' + (sel && sel[0] === 'bld' && sel[1] === i ? ' rf-on' : '')}><input value={b.name || ''} onChange={e => { const nm = e.target.value, k = guessKind(nm); commit(n => { n.bld[i].name = nm; if (k && n.bld[i].hAuto !== false && k !== n.bld[i].kind) setKind(n, i, k); }); }} style={{ width: 140 }} />
      {refSel(b, x => commit(n => { const o = n.bld[i]; o.ref = x; if (x === 'ground' && (o.hg === '' || o.hg == null)) o.hg = Math.round(((+n.hb || 0) + (+o.h || 0)) * 100) / 100; fixH(n); }))}
      {hIn(b, x => commit(n => { n.bld[i].h = x; n.bld[i].hAuto = false; }), x => commit(n => { n.bld[i].hg = x; n.bld[i].hAuto = false; fixH(n); }))}
      <span className="mute">{fmt(Math.abs(RF.area(b.pts)), 1)} m²</span><button className="sm" onClick={() => commit(n => { n.bld.splice(i, 1); })}>×</button></div>)}
    {R.trees.map((t, i) => <div key={'t' + i} className="rf-row"><b style={{ width: 120 }}>🌳 شجرة {i + 1}</b>
      {refSel(t, x => commit(n => { const o = n.trees[i]; o.ref = x; if (x === 'ground' && (o.hg === '' || o.hg == null)) o.hg = Math.round(((+n.hb || 0) + (+o.h || 0)) * 100) / 100; fixH(n); }))}
      {hIn(t, x => commit(n => { n.trees[i].h = x; }), x => commit(n => { n.trees[i].hg = x; fixH(n); }))}
      {num('نصف القطر m', t.r, x => commit(n => { n.trees[i].r = x; }), 0.1, 100)}{num('شفافية %', t.tr, x => commit(n => { n.trees[i].tr = x; }), 5, 90)}<button className="sm" onClick={() => commit(n => { n.trees.splice(i, 1); })}>×</button></div>)}
    <div className="mute">الأجسام على سطحك: ارتفاعها فوق السطح. المباني والأشجار المجاورة: اكتب ارتفاعها من الأرض، والأداة بتطرح ارتفاع مبناك. أي جسم أوطى من سطحك ما بيعمل ظل. الظل الكامل (طريقة PVsyst) بينحسب بتبويب الخسائر بعد تصميم النظام.</div></div>;
  if (!AZ && R.pts.length < 3) return <div className="warn">ارسم السطح أول بتبويب "الاتجاه"، وبعدها بتنرسم الألواح هون لحالها وبنحسب الظل.</div>;
  if (!AZ && !ctl.lastC) return <div className="warn">صمّم النظام أول (تبويب الاستهلاك ثم النظام)، وبعدها الألواح بتنرسم على السطح لحالها.</div>;
  return <div className="roofed">
    <div className="rf-bar">{MODES.filter(([k]) => !ctl.viewOnly || k === 'pan').map(([k, l]) => <button key={k} className={(view3 && (k === 'load' || k === 'eroom') ? tool3 === k : mode === k) ? 'on' : ''} onClick={() => { if (view3 && (k === 'load' || k === 'eroom')) { setTool3(k); return; } setMode(k); setDraft([]); if (k === 'scale') setSecS('img'); }}><Ti k={k} l={l} /></button>)}</div>
    <div className="rf-bar rf-view">
      {AZ && <span className="rf-loc"><input dir="auto" value={locQ} onChange={e => setLocQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') findPlace(); }} placeholder="ابحث عن منطقة أو lat, lon" /><button onClick={findPlace} aria-label="ابحث"><Search className="ti" /></button></span>}
      {!ctl.viewOnly && <button disabled={!ctl.canUndo()} onClick={() => ctl.undo()} aria-label="تراجع" title="تراجع (Ctrl+Z)"><Undo2 className="ti" /></button>}
      <label className="rf-ck"><input type="checkbox" checked={!!(R.map && R.map.on)} onChange={e => commit(n => { n.map = { ...(n.map || {}), on: e.target.checked ? 1 : 0 }; })} /> صورة القمر الصناعي</label>
      {gOn && R.map && R.map.on ? <select value={gm ? 'g' : 'e'} onChange={e => commit(n => { n.map = { ...(n.map || {}), src: e.target.value }; })}><option value="g">Google</option><option value="e">Esri</option></select> : null}
      {(I || (R.map && R.map.on)) && <label className="rf-ck" title="شفافية صورة القمر الصناعي تحت الرسمة: خففها لتقارن الرسمة مع الصورة"><Blend className="ti" /><input aria-label="شفافية الصورة" type="range" min="0" max="1" step="0.05" value={imgOp} onChange={e => setImgOp(+e.target.value)} style={{ width: 80 }} /></label>}
      <span className="inline-flex gap-1"><button onClick={() => setV(o => ({ ...o, s: o.s * 1.3 }))} aria-label="تكبير" title="تكبير"><Plus className="ti" /></button><button onClick={() => setV(o => ({ ...o, s: o.s / 1.3 }))} aria-label="تصغير" title="تصغير"><Minus className="ti" /></button></span>
      <button onClick={fitDraw} title="رجّع الشاشة على رسمة المشروع إذا ضاعت بالخريطة"><Crosshair className="ti" />ارجع للرسمة</button>
      {!ctl.viewOnly && <button onClick={() => { setView3(true); setTool3(R.pts.length > 2 ? 'push' : 'rect'); }}><Shapes className="ti" />رسم زي SketchUp</button>}
      {R.pts.length > 2 && <button onClick={dlRuby} title="SketchUp: Window → Ruby Console → load">⬇ SketchUp (Ruby)</button>}
      <button className={view3 ? 'on' : ''} onClick={() => setView3(!view3)}>{view3 ? <><MapI className="ti" />رجوع للرسمة 2D</> : <><BoxI className="ti" />عرض ثلاثي الأبعاد 3D</>}</button></div>
    {R.zone && R.zone.length > 2 && <div className="rf-row"><span className="okc">🟩 الألواح محصورة بالمنطقة المسموحة ({fmt(Math.abs(RF.area(R.zone)), 1)} m² من {fmt(Math.abs(RF.area(R.pts)), 1)} m²)</span><button className="sm" onClick={() => commit(n => { delete n.zone; })}>× شيل المنطقة المسموحة</button></div>}
    <div className="rf-hint">{mode === 'zone' ? 'للمحلات بالمولات والمباني المشتركة: ارسم بالنقاط الجزء من السطح المسموح لك (Enter أو كبسة على أول نقطة لتسكّر). الألواح بتنحط جوّاه بس.' : mode === 'sys' ? 'امسك المنظومة واسحبها: كل الألواح والهيكل بيتحركوا مع بعض كبلوك واحد. اللوح اللي بيطلع برّا السطح أو فوق جسم بيختفي لحد ما ترجّعها.' : mode === 'loc' ? 'شغّل صورة القمر الصناعي، حرّك الخريطة لمكان المبنى أو الأرض، واضغط عليه: بيصير هو موقع المشروع (الإحداثيات ومركز الرسمة).' : mode === 'del' ? 'اضغط على نقطة زاوية لحذفها، أو جوّا جسم أو شجرة لحذفها.' : mode === 'move' ? 'اسحب أي نقطة لتحرّكها، أو اضغط على ضلع لتضيف نقطة جديدة عليه.' : mode === 'drop' ? 'اضغط مكان نزول الكوابل من السطح (الدرج أو الشفت). منه بنحسب الطريق لغرفة الكهرباء.' : mode === 'wand' ? 'اضغط بنص السطح بالصورة: الأداة بتلقى حدود السطح والأجسام اللي عليه (خزانات، بيت درج، مكيفات) لحالها. إذا طلع أكبر أو أصغر غيّر التسامح.' : mode === 'scale' ? 'اضغط على ضلع معروف طوله (أو نقطتين — بتلتصق بالزوايا)، واكتب الطول الحقيقي. الأداة بتكبّر أو بتصغّر الرسمة كلها بنفس النسبة.' : mode === 'nbr' ? 'ارسم المبنى المجاور اللي ممكن يعمل ظل على الألواح: اسحب مستطيل فوقه، أو اضغط زواياه نقطة نقطة وسكّره على أول نقطة (أو Enter). بينحط بارتفاع طابقين من الأرض، وبتعدّل طوابقه من لوحة الجسم.' : mode === 'roof' ? 'ارسم حدود السطح اللي رح تنحط عليه الألواح: اضغط لتضيف نقاط الزوايا، وارجع اضغط على أول نقطة (أو Enter) لتسكّر الشكل. Shift = خطوط مستقيمة 90°. Esc يلغي.' : mode === 'bld' ? (mode === 'bld' ? 'اسحب مستطيل فوق الجسم (بينحاذى مع حافة السطح) — أسرع طريقة للخزانات والغرف. أو ارسمه نقطة نقطة: ' : '') + 'اضغط لتضيف نقاط الزوايا، وارجع اضغط على أول نقطة (أو Enter) لتسكّر الشكل. Shift = خطوط مستقيمة 90°. Esc يلغي.' : mode === 'inv' ? 'اضغط مكان الانفيرتر (أو نقطة نزول الكوابل من السطح). منه بتنحسب أطوال كوابل الـ DC.' : mode === 'tree' ? 'اضغط مكان الشجرة، وبعدين عدّل نصف القطر والارتفاع من القائمة تحت.' : mode === 'edge' ? 'اضغط على حافة السطح اللي بدك الصفوف تكون موازية إلها، والأداة بتحسب الـ Azimuth لحالها.' : mode === 'move' ? 'اسحب أي نقطة لتعدّلها.' : 'اسحب لتحرك الخريطة، وعجلة الماوس للتكبير.'}
      {!lat && <b className="bad"> · حدد إحداثيات الموقع بتبويب 1 عشان تظهر صورة القمر الصناعي.</b>}</div>
    {AZ && I && <div className="rf-steps">{[['1', 'المقياس', !!R.cal || I.mpp !== 0.05, 'scale'], ['2', 'حدود السطح بالخطوط', R.pts.length > 2, 'roof'], ['3', 'الأجسام والمباني المجاورة', R.bld.length + R.trees.length > 0, 'bld'], ['4', 'الارتفاعات (تحت)', R.bld.length + R.trees.length > 0 && (!R.bld.concat(R.trees).some(o => o.ref === 'ground') || +R.hb > 0), null]].map(([k, l, ok, m]) =>
      <button key={k} className={'rf-step' + (ok ? ' ok' : '')} onClick={() => { if (m) { setMode(m); setDraft([]); } setSecS(m === 'scale' ? 'img' : m === 'bld' ? 'objs' : 'roof'); }}><b>{ok ? '✓' : k}</b> {l}</button>)}</div>}
    {view3 ? <>{tools3}<Safe3D onSave={() => ctl.projSave(false)} onBack={() => setView3(false)}><Roof3D R={ctl.f.mount === 'ground' ? Object.assign({}, R, { hb: 0.02, hp: 0 }) : R} img={ctl.f.roofImg} Y={Yv} sun={sun} sel={sel} tool={ctl.viewOnly ? 'select' : tool3} groundImg={gimg} onSelect={(k, i) => setSel(k ? [k, i] : null)} onMove={moveObj} onDraw={onDraw} onPush={onPush} onRotate={rotAll} onModule={onModule} onShift={onShift} onDrawN={onDrawN} onContext={onCtx3} el={el3} str={str3 && ctl.num('ns') > 0 ? { ns: ctl.num('ns'), nstr: ctl.num('nstr') || 0, nTot: (ctl.num('nstr') || 0) * (ctl.num('nInv') || 1) || null, invOf: (ctl.utilPlan() || {}).strInv || null } : null} ut={ctl.utilPlan()} utZone={utZ} utNet={utN} onZone={b => { setUtZ(String(b)); setUtN(true); const T = ctl.utilPlan(), bb = T && T.blocks.find(x => x.b === b); if (bb) setLk3(o => ({ p: bb.p, d: 70, k: ((o && o.k) || 0) + 1 })); }} focus={foc3} look={lk3} xray={xr3} floorSel={ctl.f.mount === 'ground' ? null : tool3 === 'load' ? +L.loadFl || 0 : tool3 === 'eroom' ? +L.roomFl || 0 : null} onPoint={(k, p) => { if (k === 'load') setLoadAt(p); else setRoomAt(p); }} /></Safe3D>
      {wir3 && <div style={{ marginTop: 8 }}><Safe3D><Wiring3D spec={wiringSpec(ctl)} /></Safe3D></div>}</> :
    <svg ref={svg} viewBox={'0 0 ' + Wpx + ' ' + Hpx} className="rf-svg" dir="ltr" onPointerDown={down} onPointerMove={move} onPointerUp={up} onDoubleClick={finish} onContextMenu={e => { e.preventDefault(); drag.current = null; if (draft.length) return; const p = toW(e), h = hitAt(p); openCm(e.clientX, e.clientY, h[0], h[1], p); }} style={{ cursor: mode === 'pan' ? 'grab' : mode === 'wand' ? 'cell' : 'crosshair' }}>
      <rect width={Wpx} height={Hpx} fill="#e2e8f0" />
      {T.map(t => <image key={t.k} href={t.url} x={SX(t.x)} y={SY(t.y)} width={t.w * v.s + 0.5} height={t.h * v.s + 0.5} preserveAspectRatio="none" opacity={imgOp} />)}
      {I && (() => { const c = [SX(0), SY(0)], w = I.w * I.mpp * v.s, h = I.h * I.mpp * v.s; return <image href={ctl.f.roofImg} x={c[0] - w / 2} y={c[1] - h / 2} width={w} height={h} transform={'rotate(' + (I.rot || 0) + ' ' + c[0] + ' ' + c[1] + ')'} opacity={imgOp} />; })()}
      {sc.length > 0 && (() => { const L3 = hover && sc.length === 1 ? sc.concat([hover]) : sc; return <><polyline points={pp(L3)} fill="none" stroke="#e11d48" strokeWidth="3" />{sc.map((p, i) => <circle key={i} cx={SX(p[0])} cy={SY(p[1])} r="5" fill="#e11d48" />)}
        {L3.length === 2 && <text x={(SX(L3[0][0]) + SX(L3[1][0])) / 2} y={(SY(L3[0][1]) + SY(L3[1][1])) / 2 + 16} className="rf-dim" fill="#e11d48">{fmt(RF.len(L3[0], L3[1]), 2)} m</text>}</>; })()}
      {(() => { const st = v.s > 20 ? 1 : v.s > 6 ? 5 : 10, L2 = []; for (let x = Math.ceil(view[0] / st) * st; x < view[2]; x += st) L2.push(<line key={'x' + x} x1={SX(x)} x2={SX(x)} y1="0" y2={Hpx} stroke="#fff" strokeOpacity={T.length ? 0.12 : 0.7} />);
        for (let y = Math.ceil(view[1] / st) * st; y < view[3]; y += st) L2.push(<line key={'y' + y} y1={SY(y)} y2={SY(y)} x1="0" x2={Wpx} stroke="#fff" strokeOpacity={T.length ? 0.12 : 0.7} />); return L2; })()}
      {R.pts.length > 2 && <polygon points={pp(R.pts)} fill="#fff" fillOpacity={T.length || I ? 0.22 : 0.9} stroke="#0f172a" strokeWidth={+R.hp > 0 ? 4 : 2} />}
      {R.pts.length > 2 && (() => { const c = R.pts.reduce((q, p) => [q[0] + p[0] / R.pts.length, q[1] + p[1] / R.pts.length], [0, 0]); return <text x={SX(c[0])} y={SY(c[1]) - 26} textAnchor="middle" className="rf-dim" pointerEvents="none" style={{ fontWeight: 700, fontSize: 13, paintOrder: 'stroke', stroke: '#fff', strokeWidth: 4 }}>{ctl.f.mount === 'ground' ? 'مساحة الموقع' : 'مساحة السطح'} {fmt(Math.abs(RF.area(R.pts)), 1)} m²{R.cal || (I && I.calOK) ? ' ✓' : ''}</text>; })()}
      {R.pts.length > 2 && L.azMode === 'edge' && (() => { const i = Math.min(L.edge || 0, R.pts.length - 1), a = R.pts[i], b = R.pts[(i + 1) % R.pts.length]; return <line x1={SX(a[0])} y1={SY(a[1])} x2={SX(b[0])} y2={SY(b[1])} stroke="#16a34a" strokeWidth="6" strokeOpacity=".8" />; })()}
      {R.pts.length > 2 && R.pts.map((a, i) => { const b = R.pts[(i + 1) % R.pts.length]; return <text key={i} x={(SX(a[0]) + SX(b[0])) / 2} y={(SY(a[1]) + SY(b[1])) / 2 - 6} className="rf-dim">{fmt(RF.len(a, b), 2)} m</text>; })}
      {R.zone && R.zone.length > 2 && <g pointerEvents="none"><polygon points={pp(R.zone)} fill="#22c55e" fillOpacity=".18" stroke="#15803d" strokeWidth="3" strokeDasharray="8 4" /><text x={SX(cen(R.zone)[0])} y={SY(cen(R.zone)[1]) + 18} textAnchor="middle" className="rf-dim" style={{ fontWeight: 700 }}>🟩 المسموح {fmt(Math.abs(RF.area(R.zone)), 1)} m²</text></g>}
      {R.bld.map((b, i) => <g key={i} onClick={() => setSel(['bld', i])}><polygon points={pp(b.pts)} fill={sel && sel[0] === 'bld' && sel[1] === i ? '#f59e0b' : b.ref === 'ground' ? '#334155' : '#64748b'} fillOpacity=".5" stroke={sel && sel[0] === 'bld' && sel[1] === i ? '#b45309' : '#334155'} strokeWidth={sel && sel[0] === 'bld' && sel[1] === i ? 3 : 1.5} />{objMarks(b).map((k, j) => k.c ? <circle key={j} cx={SX(k.c[0])} cy={SY(k.c[1])} r={k.r * v.s} fill="#fff" fillOpacity=".55" stroke="#334155" pointerEvents="none" /> : <line key={j} x1={SX(k.a[0])} y1={SY(k.a[1])} x2={SX(k.b[0])} y2={SY(k.b[1])} stroke="#334155" pointerEvents="none" />)}{GL[i] === '' ? null : GL[i] ? <text x={SX(GL[i].at[0])} y={SY(GL[i].at[1]) + 4} textAnchor="middle" className="rf-dim">{GL[i].t} · {b.h}m</text> : <text x={SX(b.pts[0][0])} y={SY(b.pts[0][1]) - 4} className="rf-dim">{b.name} · {b.h}m</text>}
        {v.s > 4 && b.pts.map((a, j) => { const c2 = b.pts[(j + 1) % b.pts.length], d = RF.len(a, c2); return d * v.s > 28 ? <text key={j} x={(SX(a[0]) + SX(c2[0])) / 2} y={(SY(a[1]) + SY(c2[1])) / 2 + 4} textAnchor="middle" className="rf-dim rf-dim2">{fmt(d, 2)}</text> : null; })}</g>)}
      {R.trees.map((t, i) => v.s > 4 && <text key={'td' + i} x={SX(t.x)} y={SY(t.y) + 14} textAnchor="middle" className="rf-dim rf-dim2">⌀ {fmt(2 * t.r, 1)} m</text>)}
      {R.trees.map((t, i) => <g key={i}><circle cx={SX(t.x)} cy={SY(t.y)} r={t.r * v.s} fill="#22c55e" fillOpacity=".45" stroke="#15803d" /><text x={SX(t.x)} y={SY(t.y)} className="rf-dim" textAnchor="middle">{t.h}m</text></g>)}
      {I && R.pts.length > 2 && !full && <path d={'M0 0H' + Wpx + 'V' + Hpx + 'H0Z M' + R.pts.map(p => SX(p[0]) + ' ' + SY(p[1])).join(' L') + 'Z'} fillRule="evenodd" fill="#0f172a" fillOpacity=".62" pointerEvents="none" />}
      {shadows}
      {mods}
      {dimsG}
      {!AZ && L.dbPos && <g transform={'translate(' + SX(L.dbPos[0]) + ',' + SY(L.dbPos[1]) + ')'}><circle r="11" fill="#ecfdf5" stroke="#059669" strokeWidth="2" /><text y="4" textAnchor="middle" className="rf-dim">⬇</text></g>}
      {(() => { const target = 120 / v.s, p10 = Math.pow(10, Math.floor(Math.log10(target))), st = [1, 2, 5, 10].map(k => k * p10).filter(x => x <= target).pop() || p10; return <g transform={'translate(' + (Wpx - 20 - st * v.s) + ',' + (Hpx - 22) + ')'}><rect width={st * v.s} height="5" fill="#0f172a" /><rect width={st * v.s / 2} height="5" fill="#fff" stroke="#0f172a" /><text y="-4" className="rf-dim">{st >= 1 ? st + ' m' : st * 100 + ' cm'}</text></g>; })()}
      {E2 && E2.geo && R.pts.length > 2 && (() => { const G = E2.geo, rc = G.room.c, D = G.drop, Lp = G.loads, U = [Math.cos(G.room.a), Math.sin(G.room.a)], path = (p, q) => { const du = (q[0] - p[0]) * U[0] + (q[1] - p[1]) * U[1]; return [p, [p[0] + du * U[0], p[1] + du * U[1]], q]; };
        const ac = E2.cab.find(x => x.id === 'ac'), dm = E2.cab.find(x => x.id === 'dcm') || E2.cab.find(x => x.id === 'dc'), sec = x => x ? (x.spec.match(/(\d+×)?[\d.]+ mm²/) || [''])[0] : '', nI = ctl.num('nInv') || 1, wR = n => Math.min(9, 2 + Math.sqrt(n) * 0.9);
        const lab = (pts, t, col, dy) => { let b = pts[0], bL = -1; for (let i = 0; i + 1 < pts.length; i++) { const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); if (d > bL) { bL = d; b = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]; } } return <text x={SX(b[0])} y={SY(b[1]) + (dy || -6)} textAnchor="middle" className="rf-dim" style={{ fill: col, fontWeight: 700, paintOrder: 'stroke', stroke: '#fff', strokeWidth: 3 }}>{t}</text>; };
        const inRoom = E2.mode === 'room', dcP = inRoom && !G.onRoof ? path(D, rc) : null, acP = inRoom ? (G.onRoof ? path(rc, D).concat(path(D, Lp).slice(1)) : path(rc, Lp)) : path(E2.invAt || D, D).concat(path(D, Lp).slice(1));
        return <g>{dcP && <><polyline points={pp(dcP)} fill="none" stroke="#dc2626" strokeWidth={wR(E2.dcRuns)} strokeOpacity=".75" />{lab(dcP, 'DC ' + E2.dcRuns + ' خط × ' + sec(dm) + (G.gr ? ' · خندق' : ' · نزول ' + fmt(G.vert, 1) + ' m'), '#b91c1c', -22)}</>}
          {!(E2.mode === 'room' && ctl.f.mech === 'sellAll') && <><polyline points={pp(acP)} fill="none" stroke="#2563eb" strokeWidth={wR(nI)} strokeOpacity=".8" strokeDasharray="10 4" />{lab(acP, 'AC ' + nI + ' × ' + sec(ac) + ' · ' + fmt(ac ? ac.L : 0, 1) + ' m', '#1d4ed8', 30)}</>}
          <polygon points={pp(G.room.corners)} fill="#fde68a" fillOpacity=".55" stroke="#b45309" strokeWidth="2" strokeDasharray={G.room.auto ? '6 3' : ''} /><text x={SX(rc[0])} y={SY(rc[1]) + 4} textAnchor="middle" className="rf-dim" style={{ fontWeight: 700, cursor: 'move' }}>⚡ غرفة الكهرباء{G.onRoof ? ' (السطح)' : ''}</text>
          <g transform={'translate(' + SX(Lp[0]) + ',' + SY(Lp[1]) + ')'} style={{ cursor: 'move' }}><rect x="-24" y="-13" width="48" height="26" rx="5" fill="#fff7ed" stroke="#ea580c" strokeWidth="2" strokeDasharray={G.lAuto ? '5 3' : ''} /><text y="4" textAnchor="middle" className="rf-dim">📍 أحمال{G.lAuto ? ' ✱' : ''}</text></g></g>; })()}
      {!AZ && L.invPos && <g transform={'translate(' + SX(L.invPos[0]) + ',' + SY(L.invPos[1]) + ')'}><rect x="-20" y="-12" width="40" height="24" rx="5" fill="#eef2ff" stroke="#4f46e5" strokeWidth="2" /><text y="4" textAnchor="middle" className="rf-dim">INV</text></g>}
      {brect && <polygon points={pp(rectPts(brect))} fill="#f59e0b" fillOpacity=".35" stroke="#b45309" strokeWidth="2" strokeDasharray="5 3" />}
      {draft.length > 0 && <polyline points={pp(hover ? draft.concat([hover]) : draft)} fill="none" stroke="#ea580c" strokeWidth="2" strokeDasharray="6 4" />}
      {draft.map((p, i) => <circle key={i} cx={SX(p[0])} cy={SY(p[1])} r={i === 0 ? 7 : 4} fill={i === 0 ? '#ea580c' : '#fff'} stroke="#ea580c" strokeWidth="2" />)}
      {mode === 'move' && R.pts.concat(...R.bld.map(b => b.pts)).map((p, i) => <circle key={'v' + i} cx={SX(p[0])} cy={SY(p[1])} r="5" fill="#fff" stroke="#2563eb" strokeWidth="2" />)}
      {mode === 'move' && SB0 && (() => { const H = hdPos(SB0); return <g><line x1={SX(H.top[0])} y1={SY(H.top[1])} x2={SX(H.rot[0])} y2={SY(H.rot[1])} stroke="#16a34a" strokeWidth="2" /><circle cx={SX(H.rot[0])} cy={SY(H.rot[1])} r="8" fill="#16a34a" stroke="#fff" strokeWidth="2" style={{ cursor: 'grab' }}><title>دوّر (بيلتصق على اتجاه حواف السطح)</title></circle>
        <rect x={SX(H.size[0]) - 7} y={SY(H.size[1]) - 7} width="14" height="14" fill="#2563eb" stroke="#fff" strokeWidth="2" style={{ cursor: 'nwse-resize' }}><title>كبّر/صغّر</title></rect><text x={SX(H.rot[0]) + 12} y={SY(H.rot[1]) + 4} className="rf-dim">{fmt(SB0.rect.rot || 0, 1)}° · {fmt(SB0.rect.w, 2)}×{fmt(SB0.rect.l, 2)} m</text></g>; })()}
      <g transform={'translate(' + (Wpx - 36) + ',36)'}><circle r="18" fill="#fff" stroke="#334155" /><path d="M0 -15 L6 4 L0 0 L-6 4 z" fill="#dc2626" /><text y="-22" textAnchor="middle" className="rf-dim">N</text></g>
      {hover && <text x="10" y={Hpx - 10} className="rf-dim">x {fmt(hover[0], 2)} · y {fmt(hover[1], 2)} m</text>}
      {T.length > 0 && <text x={Wpx / 2} y={Hpx - 6} textAnchor="middle" className="rf-att">{gm ? 'Google · ' + gAttr : 'Imagery © Esri, Maxar, Earthstar Geographics'}</text>}
    </svg>}
    {cmMenu}
    {ana && anaView}
    {!view3 && !AZ && dimRow}{!view3 && !AZ && flRow}{!view3 && !AZ && vmsg && (mode === 'load' || mode === 'eroom') && <div className="rf-hint">{vmsg}</div>}
    {AZ ? <>
    <div className="rf-secs">{SECS.map(([k, l, n]) => <button key={k} className={'rf-sec' + (sec === k ? ' on' : '')} onClick={() => setSec(k)}><Ti k={k === 'roof' ? 'bldg' : k} l={l} />{n ? <span className="rf-secn">{n}</span> : null}</button>)}</div>
    {vmsg && sec !== 'img' && <div className="rf-row rf-imgrow"><span className={vmsg[0] === '✓' ? 'okc' : 'mute'}>{vmsg}</span></div>}
    {sec === 'img' && <div className="rf-secb">
    {AZ && <div className="rf-row rf-imgrow">
      <label className="b sm-file">📷 صورة الموقع<input type="file" accept="image/*" className="hid" onChange={onImg} /></label>
      {I && <>{num('اتجاه أعلى الصورة عن الشمال °', I.rot || 0, x => commit(n => { n.img.rot = +x || 0; }), 1, 150)}<span className="mute">المقياس {fmt(I.mpp * 100, 2)} cm/px</span>
        <button className="sm" onClick={() => { ctl.set('roofImg', ''); commit(n => { delete n.img; }); }}>حذف الصورة</button></>}
      {I && <button className="b pri" onClick={analyze} disabled={!!anaBusy}>{anaBusy || '🔬 تحليل الصورة وإعادة الرسم'}</button>}
      {lat != null && lon != null && <button className="b" onClick={mapSnap} disabled={!!anaBusy} title="بياخد صورة القمر الصناعي حوالين الموقع بمقياس دقيق، وبيحلّلها بالذكاء الاصطناعي: السطح والأجسام والعمارات المجاورة">🛰 حلّل الخريطة والعمارات المجاورة</button>}
      {lat != null && lon != null && <button className="sm" onClick={solarCheck} title="بيفحص إذا Google Solar API بتغطي هالموقع (نموذج ارتفاعات وأسطح جاهزة). بدها GOOGLE_MAPS_KEY على السيرفر مع Solar API مفعّلة">☀ فحص Google Solar</button>}
      {nFix > 0 && <button className="sm" onClick={dlFix} title="التعديلات اللي عملتها بعد الرسم الآلي محفوظة بهالمتصفح، وملخصها بيروح مع كل تحليل جديد للذكاء الاصطناعي">📒 {nFix} تصحيح محفوظ ⬇</button>}
      {I && <button className="b" onClick={aiScan} disabled={aiBusy}>{aiBusy ? '🤖 جاري المسح…' : '🤖 مسح بالذكاء الاصطناعي (Claude)'}</button>}
      {num('تسامح الألوان للكشف', tol, x => setTol(+x || 32), 2, 120)}
      <button className="sm" onClick={restart}>↺ ابدأ من جديد (امسح الصورة والرسمة)</button>
    </div>}
    {AZ && I && <div className="rf-row rf-imgrow">
      <b className="mute">مقياس Google Maps:</b>
      <label className="rf-f" style={{ minWidth: 260 }}><span>الصق رابط Google Maps (فيه @lat,lng,zoom)</span><input dir="ltr" value={glink} onChange={e => setGlink(e.target.value)} placeholder="https://www.google.com/maps/@31.95,35.91,20z" /></label>
      <button className="sm" onClick={parseLink}>خذ المقياس من الرابط</button>
      {num('أو Zoom', gz, x => setGz(x), 0.5, 90)}{num('دقة الشاشة (DPR)', gdpr, x => setGdpr(x), 0.25, 110)}<button className="sm" onClick={() => applyGoogle(+gz)}>طبّق Zoom</button>
    </div>}
    {AZ && (mode === 'scale' || vmsg || R.cal) && <div className="rf-row rf-imgrow">
      {mode === 'scale' && <><b>📏 مقياس الرسم:</b>
        <span className="mute">{sc.length === 0 ? 'اضغط على ضلع (بياخذ طوله كامل) أو على نقطتين بينهم مسافة معروفة.' : sc.length === 1 ? 'اضغط النقطة الثانية.' : 'الطول على الرسمة ' + fmt(RF.len(sc[0], sc[1]), 2) + ' m'}</span>
        {sc.length === 2 && <>{num('الطول الحقيقي m', scD, x => setScD(x), 0.01, 130)}<button className="b pri" onClick={applyScale}>طبّق على كل الرسمة</button></>}
        {sc.length > 0 && <button className="sm" onClick={() => setSc([])}>إلغاء النقاط</button>}</>}
      {R.cal && mode !== 'scale' && <span className="okc">✓ الرسمة معايرة على خط طوله {fmt(R.cal.len, 2)} m</span>}
      {vmsg && <span className={vmsg[0] === '✓' ? 'okc' : 'mute'}>{vmsg}</span>}
    </div>}
    </div>}
    {sec === 'roof' && <div className="rf-secb"><div className="rf-grid">
      <div className="rf-box"><h4>السطح</h4>
        <div className="rf-row">{num('طول السطح m', rect.a, x => setRect({ ...rect, a: x }), 0.1)}{num('عرض السطح m', rect.b, x => setRect({ ...rect, b: x }), 0.1)}{num('دوران عن الشمال °', rect.r, x => setRect({ ...rect, r: x }), 1)}</div>
        <button className="sm" onClick={quickRect}>⬛ ارسم سطح مستطيل بهالأبعاد</button>
        <div className="rf-row">{num('أو مساحة الموقع m²', siteA, x => setSiteA(x), 1, 150)}<button className="sm" onClick={() => { const A = +siteA; if (!(A > 0)) return; const k = (+rect.a > 0 && +rect.b > 0) ? +rect.a / +rect.b : 1.5, a = Math.round(Math.sqrt(A * k) * 100) / 100, b = Math.round(A / a * 100) / 100; setRect({ ...rect, a, b });
          const r = (+rect.r || 0) * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r), ha = a / 2, hb2 = b / 2; commit(n => { n.pts = [[-ha, -hb2], [ha, -hb2], [ha, hb2], [-ha, hb2]].map(([x, y]) => [Math.round((x * c + y * sn) * 100) / 100, Math.round((-x * sn + y * c) * 100) / 100]); n.lay.edge = 0; }); setV({ cx: 0, cy: 0, s: Math.min(Wpx / (a + 8), Hpx / (b + 8)) }); }}>⬛ ارسم موقع بهالمساحة</button>
          <span className="mute">بنفس نسبة الطول للعرض فوق ({fmt(+rect.a / +rect.b || 1.5, 2)}).</span></div>
        <div className="mute">السطح: {fmt(Math.abs(RF.area(R.pts)), 1)} m² · {R.pts.length} زوايا {R.pts.length > 2 && <button className="sm" onClick={() => commit(n => { n.pts = []; })}>مسح السطح</button>}</div>
      </div>
    </div>{obsBox}</div>}
    {sec === 'objs' && <div className="rf-secb">{objPanel}
    {AZ && (R.bld.length > 0 || R.trees.length > 0) && <div className="rf-row rf-chips">{R.bld.map((b, i) => <span key={'b' + i} className="rf-chip">🏢 {b.name} · {b.h} m <button onClick={() => commit(n => { n.bld.splice(i, 1); })}>×</button></span>)}
      {R.trees.map((t2, i) => <span key={'t' + i} className="rf-chip">🌳 {i + 1} · {t2.h} m <button onClick={() => commit(n => { n.trees.splice(i, 1); })}>×</button></span>)}
      <button className="sm" onClick={() => commit(n => { n.bld = []; n.trees = []; })}>حذف كل الأجسام</button></div>}
    </div>}
    {sec === 'mods' && <div className="rf-secb">{!view3 && R.pts.length > 2 && tableRot}{spotPanel}{stPanel}{altPanel}<div className="rf-grid">
      <div className="rf-box"><h4>الاتجاه (Azimuth)</h4>
        <select value={L.azMode} onChange={e => set('azMode', e.target.value)}><option value="edge">موازي لحافة السطح المختارة (الخضرا)</option><option value="south">جنوب تماماً (0°)</option><option value="manual">يدوي</option></select>
        {L.azMode === 'manual' && num('Azimuth °', L.az, x => set('az', x), 0.5)}
        <div className="rf-big">Az = {fmt(RF.layAz(R), 1)}°</div>
        <div className="mute">نفس تعريف PVsyst: جنوب 0، غرب +، شرق −. بيتحدّث بحقل الاتجاه فوق لحاله. الميل (Tilt) من حقل الميل: {tilt == null ? <b className="bad">ما في ميل، حطه فوق</b> : tilt + '°'}.</div>
      </div>
    </div></div>}
    {sec === 'sun' && <div className="rf-secb">{sunBar}</div>}
    </> : <>
    {sunBar}
    {stPanel}
    {objPanel}
    {obsBox}
    <div className="rf-grid">
      <div className="rf-box"><h4>التصوينة</h4>
        <div className="rf-row">{num('ارتفاع التصوينة m', R.hp, x => commit(n => { n.hp = x; }), 0.05)}{num('بُعد الألواح عن التصوينة m', L.setback, x => set('setback', x), 0.1)}</div>
        <div className="mute">السطح والاتجاه من تبويب الاتجاه. هون بتضيف العوائق، والألواح بتنرسم لحالها من التصميم.</div>
      </div>
      <div className="rf-box"><h4>ترتيب الألواح</h4>
        <div className="rf-row"><label className="rf-f"><span>الهيكل</span><select value={L.struct || 'auto'} onChange={e => set('struct', e.target.value)}><option value="auto">تلقائي: هيكل واحد للأسطح، صفوف للأرضي</option><option value="single">هيكل واحد لكل الألواح</option><option value="multi">صفوف (هياكل منفصلة)</option></select></label></div>
        {Y && Y.single && <div className="info">هيكل واحد: كل الألواح ({Y.n}) على طاولة وحدة، {Y.nr} لوح فوق بعض × {Y.tables[0].cols} عمود، طولها {fmt(Y.tables[0].len, 2)} m وعمقها {fmt(Y.D, 2)} m.</div>}
        {Y && Y.singleFail && <div className="warn">ما زبط هيكل واحد بيتسع كل الألواح لحد 6 ألواح فوق بعض، فوزعتهم على صفوف. صغّر البُعد عن التصوينة أو العوائق، أو قلل الميل.</div>}
        <div className="rf-row"><label className="rf-f"><span>الوضع</span><select value={L.orient} onChange={e => set('orient', e.target.value)}><option value="P">طولي Portrait</option><option value="L">عرضي Landscape</option></select></label>
          {num('ألواح فوق بعض', L.nr, x => set('nr', Math.max(1, Math.round(x || 1))), 1)}{num('ارتفاع الحافة السفلى m', L.h1, x => set('h1', x), 0.05)}</div>
        <div className="rf-row"><label className="rf-f"><span>المسافة بين الصفوف</span><select value={L.pitchMode} onChange={e => set('pitchMode', e.target.value)}><option value="auto">تلقائي: بدون ظل 21 ك1</option><option value="manual">يدوي</option></select></label>
          {L.pitchMode === 'manual' ? num('Pitch m', L.pitch, x => set('pitch', x), 0.05) : <>{num('من الساعة', L.tFrom, x => set('tFrom', x), 0.5)}{num('للساعة', L.tTo, x => set('tTo', x), 0.5)}</>}</div>
        <div className="rf-row"><label className="rf-f"><span>عدد الألواح</span><select value={L.fill} onChange={e => e.target.value === 'max' ? fillMax() : set('fill', e.target.value)}><option value="design">حسب التصميم ({ctl.lastC ? ctl.lastC.nModules : '—'})</option><option value="max">أقصى عدد بيتسع</option></select></label></div>
        {Y && <div className={Y.n < (ctl.lastC ? ctl.lastC.nModules : 0) && L.fill === 'design' ? 'warn' : 'info'}>انحطّ <b>{Y.n}</b> لوح{Y.kWp ? ' = ' + fmt(Y.kWp, 2) + ' kWp' : ''} على {Y.rows} صف و{Y.tables.length} طاولة. Pitch {fmt(Y.pitch, 2)} m، GCR {fmt(Y.gcr * 100, 0)}٪{Y.lim ? '، زاوية الحد ' + fmt(Y.lim.el, 1) + '°' : ''}.
          {Y.n < (ctl.lastC ? ctl.lastC.nModules : 0) && L.fill === 'design' ? ' السطح ما بيتسع لكل ألواح التصميم: صغّر البُعد عن التصوينة أو الـ Pitch، أو قلل الميل.' : ''}</div>}
      </div>
    </div>
    <div className="rf-box"><h4>الظلال القريبة (طريقة PVsyst)</h4>
      <div className="rf-row"><label className="rf-f"><span>الحساب الكهربائي</span><select value={L.elec} onChange={e => set('elec', e.target.value)}><option value="linear">خطي (Linear)</option><option value="strings">حسب السلاسل (According to strings)</option></select></label>
        {L.elec === 'strings' && num('Fraction for electrical effect %', L.kEl, x => set('kEl', x), 5)}
        <button className="b pri" onClick={calc} disabled={!Y || !Y.n || busy}>{busy ? 'جاري الحساب…' : '☀ احسب الظل ومسار الشمس'}</button>
        <button className="sm" onClick={horCSV} disabled={!Y || !Y.n}>⬇ خط الأفق لـ PVsyst (CSV)</button></div>
      <div className="mute">بنبني مشهد 3D (السطح والتصوينة والمباني والأشجار وصفوف الألواح نفسها)، وبنحسب نسبة الظل على الألواح لكل اتجاه شمس (جدول Azimuth × ارتفاع، متل PVsyst)، ومعامل ظل الإشعاع المنتشر. المحاكاة بتطبّقهم ساعة بساعة، وبيطلعوا بمخطط الخسائر كـ "Near Shadings".</div>
      {shd && <><div className="kpis">{[['معامل ظل المنتشر', fmt(shd.T.fd * 100, 1) + ' %'], ['نقاط الحساب', shd.T.pts], ['وقت الحساب', shd.T.ms + ' ms']].map(([k, x]) => <div key={k} className="kpi"><div>{k}</div><b>{x}</b></div>)}</div>
        <div className="sldw" dangerouslySetInnerHTML={{ __html: RF.sunPathSVG(lat || 32, shd.T, shd.hor) }} /></>}
    </div>

    </>}
  </div>;
}

/* last tab: full design — structure + complete system drawings */
export function FullDesign({ ctl }) {
  const [pick, setPick] = useState(null), [hi, setHi] = useState(null), planRef = useRef(null); // 🔎 a part clicked on the SLD or the plan, and its place on the plan
  const R = ctl.roof(), Y = R ? ctl.roofLayout(R) : null, L = R ? R.lay : null;
  if (!R || R.pts.length < 3) return <div className="card"><div className="warn">ارسم السطح بتبويب "الاتجاه" عشان يطلع التصميم الكلي.</div></div>;
  if (!ctl.lastC || !Y || !Y.n) return <div className="card"><div className="warn">صمّم النظام أول (تبويب الاستهلاك ثم النظام)، وبعدها الهيكل والرسومات بيطلعوا هون لحالهم.</div></div>;
  const ST = RF.structure(Y, L), FXo = ctl.fixOf(R), gnd = ctl.f.mount === 'ground', set = (k, x) => { const n = JSON.parse(JSON.stringify(R)); n.lay[k] = x; if (k === 'orient' || k === 'nr') n.lay.arrAuto = '0'; ctl.roofSet(n); };
  const setMany = o => { const n = JSON.parse(JSON.stringify(R)); Object.assign(n.lay, o); ctl.roofSet(n); }, sc = ST.sec || {}; // by hand starts from the automatic design
  const seed = { stMode: 'man', span: ST.span, legPos: Math.round(ST.e / Math.min(ST.S, 3.5) * 1000) / 1000, ...Object.fromEntries([['raf', 'pRaf', 'kgRaf'], ['leg', 'pLeg', 'kgLeg'], ['rail', 'pRail', 'kgRail'], ['br', 'pBr', 'kgBr']].flatMap(([q, p, k]) => sc[q] ? [[p, sc[q].n], [k, sc[q].kg]] : [])) };
  const num = (lbl, val, on, step, w) => <label className="rf-f" style={w ? { width: w } : null}><span>{lbl}</span><input type="number" step={step || 'any'} value={val ?? ''} onChange={e => on(e.target.value === '' ? '' : +e.target.value)} /></label>;
  const c = ctl.lastC, E = ctl.lastE, fd = (id, lbl, step) => <label className="rf-f"><span>{lbl}</span><input type="number" step={step || 'any'} value={ctl.f[id] ?? ''} onChange={e => ctl.input(id, e.target.value)} /></label>;
  return <>
    <div className="card"><h2>ملخص التصميم <small>Full design</small></h2>
      <div className="kpis">{[['قدرة الألواح', fmt(c.kWp, 2) + ' kWp'], ['الانفيرتر', fmt(c.kWac, 2) + ' kWac'], ['الألواح على السطح', Y.n + ' لوح · ' + Y.tables.length + ' طاولة · ' + Y.rows + ' صف'], ['الاتجاه / الميل', 'Az ' + fmt(Y.az, 1) + '° · ' + fmt(Y.tilt, 1) + '°'], ['المسافة بين الصفوف', fmt(Y.pitch, 2) + ' m · GCR ' + fmt(Y.gcr * 100, 0) + '%'], ['الحديد', fmt(ST.steelM, 0) + ' m · ' + fmt(ST.steelKg, 0) + ' kg']].map(([k, x]) => <div key={k} className="kpi"><div>{k}</div><b>{x}</b></div>)}</div>
    </div>
    <div className="card"><h2>الرسمة الكاملة: الألواح والهيكل والكوابل على السطح</h2>
      <div className="noprint" style={{ margin: '4px 0' }}><button className="sm" onClick={e => { const w = e.currentTarget.parentNode.nextSibling; ctl.dxfDownload(w && w.innerHTML, 'PLAN'); }}>⬇ تنزيل الرسمة DXF (أوتوكاد)</button></div>
      <div className="sldw" ref={planRef} style={{ cursor: 'pointer' }} title="اكبس على أي string أو صندوق تجميع أو انفيرتر لتشوف معلوماته" onClick={e => { const p = partAtClick(ctl, e.target); if (p) { setPick(p); setHi({ pts: p.pts, lab: p.lab }); } }} dangerouslySetInnerHTML={{ __html: RF.planSVG(R, Y, { hi, structure: true, st: ST, fix: FXo, ...ctl.planEl(), strings: ctl.strOpt(R), ut: ctl.utilOn && ctl.utilOn(R) ? ctl.utilPlan() : null, tabLab: ctl.utilOn && ctl.utilOn(R) ? (ctl.utilPlan() || {}).tabLab : null, routes: E && E.routes, inv: (E && E.invAt) || L.invPos || R.pts[0], drop: E && E.dropPos, cableTxt: E ? (E.nRuns + ' خط كابل · DC: ' + E.cab[0].spec.split('،')[0] + ' · AC: ' + E.cab.find(x => x.id === 'ac').spec.split('،')[0].replace(/ \(.*\)/, '') + ' × ' + fmt(E.cab.find(x => x.id === 'ac').L, 0) + ' m · الانفيرتر: ' + (E.mode === 'room' ? 'غرفة الكهرباء' : E.mode === 'roof' ? 'السطح' : 'مكانك')) : '' }) }} />
      {E && !E.routes && <div className="mute">أطوال كوابل الـ DC من الحقل اليدوي. لتنحسب من الرسمة: امسح الطول اليدوي، وحط مكان الانفيرتر بتبويب الخسائر (🔌).</div>}
      <div className="mute">البرتقالي = الإطارات (مدادة مائلة + رجلين + دعامة)، والأصفر = المدادات الأفقية اللي بتنقط عليها الألواح (على ربع وثلاث أرباع طول اللوح).</div></div>
    <div className="card"><h2>الهيكل المعدني <small>Steel structure</small></h2>
      <div className="rf-row"><label className="rf-f"><span>تصميم الهيكل</span><select value={ST.auto ? 'auto' : 'man'} onChange={e => e.target.value === 'auto' ? setMany({ stMode: 'auto' }) : setMany(seed)}><option value="auto">تلقائي: أرخص هيكل بيتحمل الريح</option><option value="man">يدوي</option></select></label>
        {num('ارتفاع الحافة السفلى m', L.h1, x => set('h1', x), 0.05)}
        {ST.auto ? null : <>{num('أقصى بُعد بين الإطارات m', L.span, x => setMany({ stMode: 'man', span: x }), 0.1)}{num('مكان الأرجل من طرف المدادة (نسبة)', L.legPos, x => setMany({ stMode: 'man', legPos: x }), 0.05)}</>}</div>
      {ST.auto ? null : <div className="rf-row">{[['pRaf', 'مقطع المدادة المائلة', 'kgRaf'], ['pLeg', 'مقطع الأرجل', 'kgLeg'], ['pRail', 'مقطع المدادات الأفقية', 'kgRail'], ['pBr', 'مقطع الدعامات', 'kgBr']].map(([k, l, kg]) => <span key={k} className="rf-prof">
        <label className="rf-f"><span>{l}</span><input value={L[k] ?? ''} onChange={e => setMany({ stMode: 'man', [k]: e.target.value })} /></label>{num('kg/m', L[kg], x => setMany({ stMode: 'man', [kg]: x }), 0.05, 70)}</span>)}</div>}
      <div dangerouslySetInnerHTML={{ __html: ctl.steelCard(Y, ST) }} />
      <div className="noprint" style={{ margin: '6px 0' }}><button className="sm" onClick={() => ctl.staadDownload(Y, ST)}>⬇ تنزيل ملف STAAD.Pro للمهندس الإنشائي</button> <span className="mute">أطول طاولة كاملة: المقاطع والأحمال وتركيبات الأحمال، جاهزة للفحص والتوقيع.</span></div>
      <h4>🔩 طريقة تثبيت الهيكل <small>{FXo ? FXo.t : ''}</small></h4>
      <div className="rf-row"><label className="rf-f"><span>طريقة التثبيت</span><select value={L.fix || 'auto'} onChange={e => set('fix', e.target.value)}><option value="auto">تلقائي ({gnd ? 'حسب التربة' : 'بلوكات اسمنتية على قواعد'})</option>{Object.entries(FX.FIX).filter(([, v]) => !!v.roof === !gnd).map(([k, v]) => <option key={k} value={k}>{v.t}</option>)}</select></label>
        {gnd ? <label className="rf-f"><span>نوع الأرض بالموقع</span><select value={L.soil || 'soil'} onChange={e => set('soil', e.target.value)}>{Object.entries(FX.SOIL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label> : null}
        {num('سرعة الريح التصميمية m/s', L.wind || '', x => set('wind', x), 1)}</div>
      {FXo ? <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}><div className="sldw" dangerouslySetInnerHTML={{ __html: FX.fixDetailSVG(FXo, ST) }} />
        <ul style={{ flex: 1, minWidth: 260 }}>{FXo.lines.map((x, i) => <li key={i}>{x}</li>)}<li className="mute">الريح {FXo.wind} m/s → ضغط {FXo.q} Pa × معامل {FXo.cf} (EN 1991-1-4) على مساحة إطار {FXo.A} m²: رفع ≈ {FXo.up} kg، دفع ≈ {FXo.slide} kg، وزن الإطار مع ألواحه ≈ {FXo.dead} kg. أرقام أولية، والمهندس الإنشائي وفحص الموقع بيأكدوها.</li></ul></div> : null}
      <h4>مقطع جانبي</h4><div className="sldw" dangerouslySetInnerHTML={{ __html: RF.sectionSVG(Y, ST, FXo) }} />
      <h4>مسقط الطاولة بالقياسات</h4><div className="sldw" dangerouslySetInnerHTML={{ __html: RF.tableSVG(Y, ST, FXo) }} />
      <h4>واجهة أمامية</h4><div className="sldw" dangerouslySetInnerHTML={{ __html: RF.elevSVG(Y, ST) }} />
      <h4>جدول الكميات</h4><div dangerouslySetInnerHTML={{ __html: ctl.bomTable(ST) }} />
      <div className="mute">الأبعاد تقديرية للتصميم الأولي، والمقاطع لازم يتحقق منها مهندس إنشائي حسب أحمال الرياح.</div></div>
    <div className="card"><h2>الكوابل والحمايات <small>Cables & protections — DC / AC</small></h2>
      <div className="rf-row"><label className="rf-f"><span>مكان الانفيرتر</span><select value={ctl.f.eInvAt || 'auto'} onChange={e => ctl.input('eInvAt', e.target.value)}><option value="auto">اقترح الأفضل</option><option value="roof">على السطح عند نزول الكوابل</option><option value="best">بأرخص نقطة بين الـ strings ونزول الكوابل</option><option value="room">بغرفة الكهرباء</option><option value="manual">المكان اللي حطيته (🔌)</option></select></label>
        {fd('eFloors', 'عدد الطوابق من السطح لغرفة الكهرباء', 1)}{fd('eRoomH', 'المسافة الأفقية من نزول الكوابل للغرفة m', 1)}{fd('eRoomAC', 'كابل AC إذا الانفيرتر بالغرفة m', 1)}{fd('eIk', 'تيار القصر المتوقع باللوحة kA (فاضي = تلقائي)', 1)}</div>
      <div className="rf-row"><label className="rf-f"><span>📦 صناديق التجميع (Combiner)</span><select value={ctl.f.eCB || 'auto'} onChange={e => ctl.input('eCB', e.target.value)}><option value="auto">تلقائي (إذا لازمة أو أرخص){E ? ' — ' + (E.cb ? E.cb.boxes.length + ' صندوق' : 'بدون') : ''}</option><option value="1">دايماً</option><option value="0">لا (كل string لحاله للانفيرتر)</option></select></label>
        {fd('eCBmin', 'أقل عدد strings لتجربة الصناديق (فاضي = 8)', 1)}{fd('eCBmax', 'أقصى مداخل الصندوق (فاضي = 16)', 1)}
        {E && E.cb ? <span className="mute">📦 {E.cb.boxes.length} صندوق: {E.cb.total} string ← {E.dcRuns} خط DC للانفيرتر ({E.cbWhy}).</span> : E && E.cbCmp ? <span className="mute">كل string لحاله أرخص: {fmt(E.cbCmp.home, 0)} JD مقابل {fmt(E.cbCmp.cb, 0)} JD بالصناديق.</span> : null}</div>
      {E && E.geo ? <div className="mute" style={{ color: "#166534" }}>📍 الأحمال {E.geo.lAuto ? 'انحطت تلقائياً جنب حيط المبنى الأقرب للألواح (اسحبها لمكان اللوحة الحقيقي)' : 'بالمكان اللي حددته'}، وغرفة الكهرباء {E.geo.room.auto ? 'انحطت تلقائياً بأرخص مكان للكوابل' + (E.geo.gr ? ' برّا حقل الألواح' : '') : 'بالمكان اللي اخترته'}{E.geo.gr ? '' : E.geo.onRoof ? ' على السطح' : ' ب' + (E.geo.rF ? 'الطابق ' + E.geo.rF : 'الطابق الأرضي')}، والأحمال ب{E.geo.lF ? 'الطابق ' + E.geo.lF : 'الطابق الأرضي'}. الأطوال من الرسمة: نزول {fmt(E.geo.vert, 1)} m، من نزول الكوابل للغرفة {fmt(E.geo.hor, 1)} m، ومن الغرفة للوحة الأحمال {fmt(E.geo.roomLoad, 1)} m. (عدد الطوابق والمسافات اليدوية هون ما بتنستعمل.)</div>
        : <div className="mute">📍 حدد مكان الأحمال (اللوحة الرئيسية) على الرسمة بتبويب الخسائر أو بالـ 3D (كليك يمين ← «الأحمال هون»): غرفة الكهرباء بتنرسم لحالها أقرب ما يكون للأحمال، وأطوال الكوابل بتطلع من الرسمة. لحد ما تحددها، الأطوال من عدد الطوابق والمسافة اللي هون.</div>}
      <div className="rf-row">{[['eSecDC', 'مقطع كابل الـ Strings (DC)', 'dc', 'dc'], ['eSecAC', 'مقطع كابل الـ AC', 'ac', 'ac'], ctl.hasBat() ? ['eSecBat', 'مقطع كابل البطارية', 'bat', 'bat'] : null].filter(Boolean).map(([k, l, t, id]) => { const cb = E && E.cab.find(x => x.id === id);
        return <label key={k} className="rf-f"><span>{l}</span><select value={ctl.f[k] || ''} onChange={e => ctl.input(k, e.target.value)}><option value="">تلقائي{cb && !cb.man ? ' (' + (cb.spec.match(/[\d.]+ mm²/) || [''])[0] + ')' : ''}</option>{EL.SEC[t].map(A => <option key={A} value={A}>{A} mm²</option>)}</select>{cb && cb.warn ? <small className="bad">⚠ {cb.warn}</small> : null}</label>; })}</div>
      <div className="rf-row">{fd('eLDC', 'طول كابل String يدوي m (فاضي = من الرسمة)', 1)}{fd('eDrop', 'نزول الكابل من السطح m', 0.5)}{fd('eLAC', 'طول كابل AC m', 1)}{ctl.hasBat() && fd('eLBat', 'طول كابل البطارية m', 0.5)}</div>
      <h4>ظروف التمديد ومعاملات التخفيض (Derating) — لكل أنواع التصاميم</h4>
      <div className="rf-row"><label className="rf-f"><span>تمديد كابل الـ DC</span><select value={ctl.f.eMDC || ''} onChange={e => ctl.input('eMDC', e.target.value)}><option value="">تلقائي ({ctl.f.mount === 'ground' && !ctl.utilOn() ? DR.METHODS.duct : DR.METHODS.tray})</option>{Object.entries(DR.METHODS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className="rf-f"><span>تمديد كابل الـ AC</span><select value={ctl.f.eMAC || ''} onChange={e => ctl.input('eMAC', e.target.value)}><option value="">تلقائي ({ctl.f.mount === 'ground' ? DR.METHODS.buried : DR.METHODS.air})</option>{Object.entries(DR.METHODS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        {fd('eTAir', 'حرارة الهواء °C (فاضي = ' + (ctl.utilOn() ? DR.JO.tAirUtil : DR.JO.tAir) + ')', 1)}{fd('eTDC', 'حرارة محيط كابل DC °C (فاضي = ' + (ctl.f.mount === 'ground' ? 'الهواء + 15' : DR.JO.tRoofDC) + ')', 1)}{fd('eTRoom', 'حرارة غرفة البطاريات °C (فاضي = 40)', 1)}</div>
      <div className="rf-row">{fd('eTGnd', 'حرارة الأرض °C (فاضي = ' + DR.JO.tGnd + ')', 1)}{fd('eRho', 'مقاومة التربة الحرارية K·m/W (فاضي = ' + DR.JO.rho + ')', 0.1)}{fd('eNDC', 'عدد دوائر DC مع بعض (فاضي = تلقائي)', 1)}{fd('eNAC', 'عدد دوائر AC مع بعض (فاضي = عدد الانفيرترات)', 1)}</div>
      <div className="mute">التلقائي: الـ DC تحت الألواح بحرارة {DR.JO.tRoofDC}°C ({DR.JO.why.tRoofDC})؛ الهواء {DR.JO.tAir}°C ({DR.JO.why.tAir})؛ المحطات الكبيرة {DR.JO.tAirUtil}°C ({DR.JO.why.tAirUtil})؛ الأرض {DR.JO.tGnd}°C ({DR.JO.why.tGnd})؛ التربة {DR.JO.rho} ({DR.JO.why.rho}). جدول «معاملات التخفيض» تحت بيشرح كل رقم ومصدره.</div>
      <div className="rf-row">{fd('eDvDC', 'أقصى هبوط جهد DC %', 0.1)}{fd('eDvAC', 'أقصى هبوط جهد AC %', 0.1)}{fd('eFuse', 'أقصى فيوز للوح (Max series fuse) A', 1)}
        <label className="rf-ck"><input type="checkbox" checked={ctl.f.eAuto !== '0'} onChange={e => ctl.input('eAuto', e.target.checked ? '1' : '0')} /> خسائر الكوابل بالمحاكاة من هالحساب</label></div>
      {E ? <><div className="mute">🔎 المخطط تفاعلي: اكبس على أي جزء فيه (string، صندوق تجميع، انفيرتر، كابل، حماية، محول…) بتطلعلك كل معلوماته وزر «📍 وين بالرسمة».</div>
        <div className="sldw" style={{ cursor: 'pointer' }} onClick={e => { if (e.target.closest && e.target.closest('a,summary,button')) return; const p = partAtClick(ctl, e.target); if (p) setPick(p); }} dangerouslySetInnerHTML={{ __html: ctl.sldFull() }} /><div dangerouslySetInnerHTML={{ __html: ctl.elecTables() }} /></> : <div className="warn">صمّم النظام (اللوح والانفيرتر والـ strings) عشان تنحسب الكوابل والحمايات.</div>}
    </div>
    {pick && <div className="card" style={{ position: 'fixed', insetInlineStart: 12, bottom: 12, zIndex: 60, maxWidth: 460, maxHeight: '60vh', overflow: 'auto', boxShadow: '0 8px 30px rgba(0,0,0,.25)', border: '2px solid #facc15' }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><b style={{ flex: 1 }}>{pick.title}</b><button className="sm" onClick={() => setPick(null)}>✕</button></div>
      <ul style={{ margin: '6px 0', paddingInlineStart: 18 }}>{pick.lines.map((x, i) => <li key={i}>{x}</li>)}</ul>
      {pick.pts && pick.pts.length ? <button className="b pri" onClick={() => { setHi({ pts: pick.pts, lab: pick.lab }); const el = planRef.current; if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}>📍 وين بالرسمة</button> : <span className="mute">ما إله مكان محدد على الرسمة.</span>}
      {hi && <button className="b" style={{ marginInlineStart: 6 }} onClick={() => setHi(null)}>شيل التحديد</button>}</div>}
    {ctl.trafo() && <TrafoCard ctl={ctl} fd={fd} />}
    {ctl.f.mount === 'ground' && <UtilityCard ctl={ctl} fd={fd} />}
  </>;
}

/* utility-scale ground plant: settings and the full electrical chain (lib/engine/utility.js) */
/* 🔌 does the project need its own step-up transformer? (lib/engine/trafo.js) — every grid / hybrid project decides from its own numbers */
function TrafoCard({ ctl, fd }) { const T = ctl.trafo(); if (!T) return null;
  return <div className="card"><h2>هل المشروع بده محول؟ <small>القرار من أرقام المشروع نفسه: الحجم، محول الزبون، الاستهلاك بالموقع، المسافة، والكلفة</small></h2>
    <div className="rf-row">{fd('cTrKVA', 'محول الزبون الموجود kVA (فاضي = ما عنده، على 400 V)', 50)}{fd('tLvMax', 'حد الربط على 400 V kW (فاضي = 250)', 10)}{fd('tLen', 'المسافة لنقطة الربط m (فاضي = طول كابل الـ AC)', 5)}
      <label className="rf-f"><span>جهد شبكة التوزيع بالموقع</span><select value={ctl.f.tMV || ''} onChange={e => ctl.input('tMV', e.target.value)}>{[['', 'تلقائي (11 kV لحد 3 MW، بعدها 33 kV)'], ['11', '11 kV'], ['33', '33 kV'], ['6.6', '6.6 kV']].map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label></div>
    <div dangerouslySetInnerHTML={{ __html: ctl.trafoHTML() }} /></div>; }

/* a MW plant whose land is drawn too small: the plant (blocks, stations, SLD, 3D, execution) only covers what is drawn → one click draws land that holds the whole design */
export function PlantGap({ ctl }) { if (ctl.ltFresh) ctl.ltFresh(); const G = ctl.plantGap && ctl.plantGap(), R = ctl.roof(), A = R && R.lay && R.lay.arrWas, L = R && R.lay; if (!G && !ctl.out.landMod) return null; const best = ctl.LT && ctl.LT.best;
  return <div className="warn noprint">{G ? <>⚠ الأرض المرسومة ({fmt(G.ha, 2)} هكتار) بتساع {G.drawn} لوح ({fmt(G.kwDrawn / 1000, 2)} MWp) من التصميم {fmt(G.kwNeed / 1000, 2)} MWp ({G.need} لوح){ctl.utilOn() ? '. البلوكات ومحطات الـ MV والـ SLD والـ 3D وتقرير التنفيذ بتطلع للجزء المرسوم بس' : ''}.</> : null}
    {ctl.out.landMod ? <div dangerouslySetInnerHTML={{ __html: ctl.out.landMod }} /> : null}
    {A && L ? <div>🧩 رتبت الألواح على الطاولات {L.orient === 'L' ? 'عرضي' : 'طولي'} × {L.nr} فوق بعض بدل {A.orient === 'L' ? 'عرضي' : 'طولي'} × {A.nr} ({A.n} لوح): هيك بتساع أكثر بنفس الميل ومسافة الصفوف. بتقدر تغيّرها من «الألواح والهيكل» وبيوقف الترتيب التلقائي.</div> : null}
    {G ? <div style={{ marginTop: 6 }}><button className="b pri" onClick={() => { if (ctl.plantLand()) ctl.emit(); }}>📐 ارسم أرض تكفي التصميم كله</button> <button className="b" onClick={() => ctl.landTilts()}>🔎 قارن الميل: كم لوح وكم إنتاج</button>
      {best && best.t !== ctl.num('tilt') ? <> <button className="b" onClick={() => ctl.input('tilt', String(best.t))}>طبّق الميل {best.t}°</button></> : null}
      {L && L.arrAuto === '0' ? <> <button className="sm" onClick={() => { const n = JSON.parse(JSON.stringify(R)); delete n.lay.arrAuto; ctl.roofSet(n); ctl.emit(); }}>🧩 رجّع الترتيب التلقائي</button></> : null}
      {ctl.f.modBig === '0' ? <> <button className="sm" onClick={() => { ctl.set('modBig', ''); ctl.LMK = null; ctl.landMax(); }}>🔆 خذ أكبر لوح</button></> : null}
      {' '}<small className="mute">(الأرض بتنرسم مستطيل بنفس المكان؛ بتقدر ترجع بـ «تراجع»)</small></div> : null}
    {ctl.out.landTilt ? <div style={{ marginTop: 6 }} dangerouslySetInnerHTML={{ __html: ctl.out.landTilt }} /> : null}</div>; }

function UtilityCard({ ctl, fd }) { const on = ctl.utilOn(), T = on ? ctl.utilPlan() : null, sel = (k, l, opts) => <label className="rf-f"><span>{l}</span><select value={ctl.f[k] || ''} onChange={e => ctl.input(k, e.target.value)}>{opts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>;
  return <div className="card"><h2>المحطة الكبيرة (Utility-scale) <small>ممرات، خنادق، Combiner، محطات MV، لوحة 33 kV</small></h2>
    <div className="rf-row">{sel('uMode', 'تصميم المحطة الكبيرة', [['', 'تلقائي (أرض ≥ 1 هكتار أو ≥ 1 MWp، وبدها محول رفع)'], ['1', 'شغّال'], ['0', 'مطفي']])}
      {sel('uTopo', 'طريقة التجميع', [['', 'تلقائي حسب الانفيرتر (مركزي ≥ 500 kW → غرفة كهرباء)'], ['central', 'Combiner boxes ← كوابل DC ← الانفيرترات بغرفة الكهرباء'], ['string', 'انفيرترات string على الطاولات']])}
      {sel('uShade', 'ساعات بدون ظل بين الصفوف (21 ك1)', [['', '9:00–15:00 (المعتاد للمحطات)'], ['10', '10:00–14:00 (صفوف أقرب، ألواح أكثر)']])}
      {ctl.isOff() ? <div className="mute">المشروع منفصل عن الشبكة: ما في ربط ولا عداد بيع، والمحطة بتغذي أحمال المشروع مباشرة.</div> : sel('uGrid', 'الربط مع الشبكة', [['', 'تلقائي (فوق حد الـ MW ← 132 kV)'], ['mv33', '33 kV لمحطة شركة الكهرباء'], ['hv132', 'محطة تحويل للمشروع 33/132 kV']])}</div>
    {on ? <>
      <PlantGap ctl={ctl} />
      <div className="rf-row">{fd('uCbIn', 'strings لكل Combiner (فاضي = 20)', 1)}{fd('uBlk', 'قدرة البلوك MVA (فاضي = 3.15)', 0.05)}{fd('uVLV', 'جهد خرج الانفيرتر V (فاضي = 800)', 10)}{fd('uFdr', 'أقصى قدرة لخط MV واحد MVA (فاضي = 15)', 1)}{ctl.isOff() ? null : fd('uPocKm', 'المسافة لمحطة NEPCO km (فاضي = 5)', 0.5)}</div>
      <div className="rf-row">{fd('uRoad', 'عرض ممر الصيانة m (0 = بدون، فاضي = 6)', 0.5)}{fd('uRoadEvery', 'ممر كل كم متر على طول الصفوف (فاضي = 120)', 5)}{fd('uRoadRows', 'ممر بالعرض كل كم صف (فاضي/0 = بدون)', 1)}{fd('uDvMain', 'أقصى هبوط بالكابل الرئيسي % (فاضي = 1)', 0.1)}{fd('uDvMV', 'أقصى هبوط بخطوط MV % (فاضي = 1.5)', 0.1)}</div>
      <div className="rf-row">{ctl.isOff() ? null : fd('uHvMW', 'حد اقتراح 132 kV MW (فاضي = 15، كود MV-DCC)', 1)}{fd('uTrMax', 'أقصى تحميل للمحول بعد التخفيض % (فاضي = 90)', 1)}{fd('uThd', 'THDi الانفيرتر % (فاضي = 3)', 0.5)}</div>
      <div className="rf-row">{(() => { const S = ctl.utilSite(); return <>{fd('uTmax', 'أعلى حرارة هواء °C (فاضي = ' + S.tMax + ')', 1)}{fd('uTmon', 'معدل أحر شهر °C (فاضي = ' + S.tMon + ')', 0.5)}{fd('uTyr', 'المعدل السنوي °C (فاضي = ' + S.tYr + ')', 0.5)}{fd('uAlt', 'الارتفاع عن البحر m (فاضي = ' + S.alt + ')', 10)}</>; })()}</div>
      <div className="rf-row">{fd('mFuse', 'أقصى فيوز للوح A (داتا شيت، فاضي = 30)', 1)}{fd('mBif', 'Bifaciality % (0 = لوح عادي)', 1)}{fd('uRear', 'نسبة إشعاع الخلف % (فاضي = 10)', 1)}{fd('iOCPD', 'أقصى قاطع AC للانفيرتر A (داتا شيت)', 1)}{ctl.isOff() ? null : fd('uIk', 'قصر الشبكة على 33 kV kA (فاضي = 25)', 1)}{fd('uTclr', 'زمن فصل الحماية MV s (فاضي = 0.5)', 0.05)}{sel('uLPS', 'مانعة صواعق خارجية فوق المصفوفة', [['', 'لا (SPD Type 2)'], ['1', 'نعم (SPD Type 1+2)']])}</div>
      <div className="rf-row">{ctl.isOff() ? null : <>{fd('uIkMin', 'أقل قصر للشبكة kA (فاضي = 60٪ من الأعلى)', 1)}{fd('uTup', 'زمن ريليه NEPCO فوق المدخل s (فاضي = 1)', 0.05)}</>}{fd('uCti', 'فرق التمييز CTI s (فاضي = 0.3)', 0.05)}{sel('uCurve', 'منحنى الريليهات (IEC 60255)', [['', 'Standard Inverse'], ['VI', 'Very Inverse'], ['EI', 'Extremely Inverse']])}</div>
      <div className="mute">ثوابت الموقع لتخفيض المحول (IEC 60076-2/-7): الفاضي بياخذ أقرب مدينة من بيانات PVGIS المدمجة (لحد 60 km)، والحرارة العظمى 50°C حسب IRPP.</div>
      <div className="mute">{ctl.isOff() ? 'لوحة الـ MV الرئيسية' : 'نقطة الربط (لوحة الـ MV الرئيسية)'} = مكان «📍 الأحمال» على الرسمة؛ إذا مش محدد بتنحط على طرف الأرض. شوف المحطات والخنادق والصناديق بالـ 3D.</div>
      {T ? <div dangerouslySetInnerHTML={{ __html: ctl.utilReport() }} /> : <div className="warn">صمّم النظام أول (اللوح والانفيرتر والـ strings) عشان تطلع البلوكات والخنادق.</div>}</>
      : <div className="mute">مطفي: الأرض أصغر من هكتار والتصميم أصغر من 1 MWp، أو المشروع ما بده محول رفع (شوف «هل بدها محول؟» فوق)، أو اخترت «مطفي».</div>}
  </div>; }
