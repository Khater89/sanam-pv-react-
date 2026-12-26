/* Sanam PV — cable cross-sections at true size (1:1) for the execution report, and why each cable was chosen.
   For every cable the project installs: what it connects (from → to), its construction drawn layer by layer at real size,
   and the sizing: design current Ib → table rating I0 (reference conditions) × derating factors (each with its value, condition
   and source, lib/engine/derate.js) = Iz ≥ Ib, voltage drop ≤ limit, and why the next smaller standard size fails.
   Dimensions are nominal values from the construction standards (typical; the maker's datasheet is final):
   - conductor diameters: IEC 60228 class 2 (compacted, Cu and Al) and class 5 (flexible, tinned Cu), typical maker values;
   - PV cable H1Z2Z2-K: EN 50618 Table B.1 insulation / sheath thickness (typical OD of makers' datasheets);
   - LV 0.6/1 kV XLPE: IEC 60502-1 Table 5 (insulation) and §12.3.4 (PVC sheath = 0.035·D + 1.0, ≥ 1.8 mm multi-core, ≥ 1.4 mm single core);
     1.8/3 kV XLPE (1.5 kV DC mains): IEC 60502-1 Table 5;
   - MV 18/30(36) kV XLPE: IEC 60502-2 (insulation 8.0 mm), typical semicon screens and Cu wire screen;
   - PE conductor size: IEC 60364-5-54 Table 54.2 (S ≤ 16 → S, 16 < S ≤ 35 → 16, S > 35 → S/2);
   - core colours: IEC 60445 (L1 brown, L2 black, L3 grey, N blue, PE green/yellow). */
import * as DR from './derate';
import { AMP, SEC } from './elec';

const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;
const lerpT = (T, A) => { const e = T.find(r => r[0] === A); if (e) return e[1]; let a = T[0], b = T[T.length - 1]; for (let i = 1; i < T.length; i++) if (T[i][0] >= A) { a = T[i - 1]; b = T[i]; break; } return a[1] + (b[1] - a[1]) * (A - a[0]) / ((b[0] - a[0]) || 1); };

/* conductor diameter, mm */
const D_C2 = [[1.5, 1.4], [2.5, 1.8], [4, 2.3], [6, 2.8], [10, 3.6], [16, 4.6], [25, 5.8], [35, 6.9], [50, 8.1], [70, 9.7], [95, 11.4], [120, 12.8], [150, 14.2], [185, 15.9], [240, 18.2], [300, 20.4], [400, 23.2], [500, 26.4], [630, 30.0]];
const D_C5 = [[1.5, 1.6], [2.5, 2.0], [4, 2.6], [6, 3.2], [10, 4.2], [16, 5.4], [25, 6.8], [35, 8.2], [50, 9.8], [70, 11.6], [95, 13.6], [120, 15.2], [150, 17.0], [185, 18.8], [240, 21.4], [300, 24.0]];
/* insulation / sheath thickness, mm */
const T_PV = [[1.5, 0.7, 0.8], [2.5, 0.7, 0.8], [4, 0.7, 0.8], [6, 0.7, 0.8], [10, 0.7, 0.8], [16, 0.7, 0.9], [25, 0.9, 1.0], [35, 0.9, 1.1], [50, 1.0, 1.2], [70, 1.1, 1.2], [95, 1.1, 1.3], [120, 1.2, 1.3], [150, 1.4, 1.4], [185, 1.6, 1.6], [240, 1.7, 1.7], [300, 1.8, 1.8]]; // EN 50618
const T_LV = [[1.5, 0.7], [2.5, 0.7], [4, 0.7], [6, 0.7], [10, 0.7], [16, 0.7], [25, 0.9], [35, 0.9], [50, 1.0], [70, 1.1], [95, 1.1], [120, 1.2], [150, 1.4], [185, 1.6], [240, 1.7], [300, 1.8], [400, 2.0]]; // IEC 60502-1 0.6/1 kV XLPE
const T_3KV = [[10, 2.0], [16, 2.0], [25, 2.0], [35, 2.0], [50, 2.0], [70, 2.0], [95, 2.0], [120, 2.0], [150, 2.0], [185, 2.2], [240, 2.4], [300, 2.6], [400, 2.8]]; // IEC 60502-1 1.8/3 kV XLPE
const T_PE = [[1.5, 0.7], [2.5, 0.8], [4, 0.8], [6, 0.8], [10, 1.0], [16, 1.0], [25, 1.2], [35, 1.2], [50, 1.4], [70, 1.4], [95, 1.6]]; // H07V-K (EN 50525-2-31)
const at = (T, A, i) => { const r = T.find(x => x[0] >= A) || T[T.length - 1]; return r[i || 1]; };
const sheathT = (D, single) => Math.max(single ? 1.4 : 1.8, r1(0.035 * D + 1.0));
/* fuse ambient derating (gPV fuse in an outdoor box): Mersen derating curve as read in the lesson (≈ 0.9 at 50 °C); 1 up to 40 °C */
export const fuseK = t => Math.round(lerpT([[40, 1], [50, 0.9], [60, 0.82], [70, 0.74]], Math.max(40, Math.min(70, +t || 40))) * 100) / 100;
export const peSize = S => S <= 16 ? S : S <= 35 ? 16 : S / 2;

const COL = { cu: '#c2763a', al: '#b6bcc4', L1: '#8b5a2b', L2: '#1f2937', L3: '#9ca3af', L: '#8b5a2b', N: '#2563eb', PE: '#16a34a', red: '#dc2626', blk: '#111827', xlpe: '#eef2f7', semi: '#262626', scr: '#d18b4b' };
const COND_TXT = { L1: 'L1 بني', L2: 'L2 أسود', L3: 'L3 رمادي', L: 'L بني', N: 'N أزرق', PE: 'PE أخضر/أصفر' };

/* geometry of one cable kind at real size (mm): { bodies: [{ x, y, layers: [{ r, fill, stroke?, stripe? }] }], W, H, OD, dims: [[label, mm]] }
   kind: 'pv' (H1Z2Z2-K, pair + −), 'dc3' (1.5 kV DC single core Cu XLPE, pair), 'lv' (multi-core 0.6/1 kV XLPE), 'mv' (3 × single core trefoil), 'bat' (flexible pair), 'pe' (H07V-K single) */
export function geom(kind, A, o) { o = o || {}; const mat = o.mat || 'Cu', cond = mat === 'Al' ? COL.al : COL.cu, bodies = [], dims = [];
  const flex = kind === 'pv' || kind === 'bat' || kind === 'pe', dC = lerpT(flex ? D_C5 : D_C2, A), r0 = dC / 2;
  const pair = (layersOf, cols) => { const L0 = layersOf(cols[0]), OD = 2 * L0[L0.length - 1].r, g = 2; cols.forEach((c, i) => bodies.push({ x: OD / 2 + i * (OD + g), y: OD / 2, layers: layersOf(c), tag: i ? '−' : '+' })); return { W: 2 * OD + g, H: OD, OD }; };
  let box;
  if (kind === 'pv' || kind === 'bat') { const ti = at(T_PV, A, 1), ts = at(T_PV, A, 2) + (kind === 'bat' ? 0.4 : 0);
    box = pair(c => [{ r: r0, fill: cond, strand: true }, { r: r0 + ti, fill: '#f3f4f6' }, { r: r0 + ti + ts, fill: c }], [COL.red, COL.blk]);
    dims.push(['قطر الموصل (نحاس مقصدر مرن Class 5)', dC], ['سماكة العزل', ti], ['سماكة الغلاف الخارجي', ts], ['القطر الخارجي لكل كابل', box.OD]); }
  else if (kind === 'dc3') { const ti = at(T_3KV, A), ts = sheathT(dC + 2 * ti, true);
    box = pair(c => [{ r: r0, fill: cond }, { r: r0 + ti, fill: COL.xlpe }, { r: r0 + ti + ts, fill: c }], [COL.red, COL.blk]);
    dims.push(['قطر الموصل (Class 2 مضغوط)', dC], ['عزل XLPE (1.8/3 kV)', ti], ['غلاف PVC', ts], ['القطر الخارجي لكل كابل', box.OD]); }
  else if (kind === 'pe') { const ti = at(T_PE, A); bodies.push({ x: r0 + ti, y: r0 + ti, layers: [{ r: r0, fill: cond, strand: true }, { r: r0 + ti, fill: COL.PE, stripe: '#facc15' }] }); box = { W: dC + 2 * ti, H: dC + 2 * ti, OD: dC + 2 * ti };
    dims.push(['قطر الموصل', dC], ['عزل PVC أخضر/أصفر', ti], ['القطر الخارجي', box.OD]); }
  else if (kind === 'lv') { const cores = o.cores || ['L1', 'L2', 'L3', 'N', 'PE'], Ape = o.Ape || A, n = cores.length;
    const rc = A0 => lerpT(D_C2, A0) / 2 + at(T_LV, A0), rcM = rc(A), R = n === 1 ? 0 : n === 2 ? rcM : rcM / Math.sin(Math.PI / n), tb = R + rcM > 15 ? 1.2 : 1.0, Du = 2 * (R + rcM + tb), ts = sheathT(Du), OD = Du + 2 * ts, c0 = OD / 2;
    const ly = [{ r: OD / 2, fill: COL.blk }, { r: Du / 2, fill: '#d6d3d1' }]; bodies.push({ x: c0, y: c0, layers: ly });
    cores.forEach((t, i) => { const a = -Math.PI / 2 + 2 * Math.PI * i / n, A0 = t === 'PE' ? Ape : A; bodies.push({ x: c0 + R * Math.cos(a), y: c0 + R * Math.sin(a), layers: [{ r: lerpT(D_C2, A0) / 2, fill: cond }, { r: rc(A0), fill: COL[t] || '#888', stripe: t === 'PE' ? '#facc15' : null }], tag: t }); });
    box = { W: OD, H: OD, OD }; dims.push(['قطر الموصل (Class 2)', dC], ['عزل XLPE لكل عرق', at(T_LV, A)], ['حشوة / غلاف داخلي', tb], ['غلاف PVC خارجي', ts], ['القطر الخارجي للكابل', OD]);
    if (Ape !== A) dims.splice(1, 0, ['قطر موصل الأرضي PE ' + Ape + ' mm²', lerpT(D_C2, Ape)]); }
  else { /* mv: one single core, three of them in trefoil */ const sc = 0.8, ti = 8.0, is = 1.0, cu = 0.8, tp = 0.2, d1 = dC + 2 * (sc + ti + is + cu + tp), ts = sheathT(d1, true), OD = d1 + 2 * ts;
    const ly = () => { let r = r0; const L = [{ r, fill: cond }]; r += sc; L.push({ r, fill: COL.semi }); r += ti; L.push({ r, fill: COL.xlpe }); r += is; L.push({ r, fill: COL.semi }); r += cu; L.push({ r, fill: COL.scr, dash: true }); r += tp; L.push({ r, fill: '#e5e7eb' }); r += ts; L.push({ r, fill: COL.blk }); return L; };
    const R = OD / Math.sqrt(3), cx = OD; [0, 1, 2].forEach(i => { const a = -Math.PI / 2 + 2 * Math.PI * i / 3; bodies.push({ x: cx + R * Math.cos(a), y: R + R * Math.sin(a), layers: ly(), tag: 'ABC'[i] }); }); // three touching cables: centres OD apart
    const ys = bodies.map(b => b.y), y0 = Math.min(...ys) - OD / 2; bodies.forEach(b => { b.y -= y0; }); const W = 2 * OD, H = Math.max(...bodies.map(b => b.y)) + OD / 2;
    box = { W, H, OD }; dims.push(['قطر الموصل (' + (mat === 'Al' ? 'ألمنيوم' : 'نحاس') + ' Class 2 مضغوط)', dC], ['شاشة الموصل (نصف موصل)', sc], ['عزل XLPE (18/30 kV)', ti], ['شاشة العزل (نصف موصل)', is], ['شاشة نحاس (أسلاك + شريط)', cu], ['غلاف PE/PVC خارجي', ts], ['القطر الخارجي لكل كابل', OD], ['عرض مجموعة الـ trefoil', W]); }
  return { kind, A, mat, bodies, W: box.W, H: box.H, OD: box.OD, dims: dims.map(([k, v]) => [k, r1(v)]) }; }

/* SVG of a geometry. scale: 'real' → width/height in mm (true size on print at 100 %), or a number = screen px per mm */
export function xsSVG(G, scale) { const real = scale === 'real', pad = real ? 0.5 : 1.5, W = G.W + 2 * pad, H = G.H + 2 * pad, k = real ? 1 : scale;
  let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + (-pad) + ' ' + (-pad) + ' ' + r2(W) + ' ' + r2(H) + '" ' + (real ? 'width="' + r2(W) + 'mm" height="' + r2(H) + 'mm"' : 'width="' + Math.round(W * k) + '" height="' + Math.round(H * k) + '"') + ' style="display:inline-block;vertical-align:middle;background:#fff">';
  const lw = real ? 0.05 : 0.6 / k;
  G.bodies.forEach(b => { b.layers.slice().reverse().forEach(L => { s += '<circle cx="' + r2(b.x) + '" cy="' + r2(b.y) + '" r="' + r2(L.r) + '" fill="' + L.fill + '" stroke="#475569" stroke-width="' + lw + '"' + (L.dash ? ' stroke-dasharray="' + (real ? 0.3 : 1.2 / k * 3) + '"' : '') + '/>';
      if (L.stripe) s += '<path d="M' + r2(b.x - L.r * 0.35) + ' ' + r2(b.y - L.r * 0.94) + ' A' + r2(L.r) + ' ' + r2(L.r) + ' 0 0 1 ' + r2(b.x + L.r * 0.35) + ' ' + r2(b.y - L.r * 0.94) + '" stroke="' + L.stripe + '" stroke-width="' + r2(L.r * 0.35) + '" fill="none"/>'; });
    const c = b.layers[0]; if (c.strand && !real && c.r > 1) { const n = c.r < 2 ? 7 : 19, rs = c.r / (n === 7 ? 3 : 5); const pts = [[0, 0]]; for (let i = 0; i < 6; i++) pts.push([2 * rs * Math.cos(i * Math.PI / 3), 2 * rs * Math.sin(i * Math.PI / 3)]); if (n === 19) for (let i = 0; i < 12; i++) pts.push([4 * rs * Math.cos(i * Math.PI / 6), 4 * rs * Math.sin(i * Math.PI / 6)]);
      pts.forEach(([x, y]) => { s += '<circle cx="' + r2(b.x + x) + '" cy="' + r2(b.y + y) + '" r="' + r2(rs * 0.95) + '" fill="none" stroke="#7c2d12" stroke-width="' + lw + '"/>'; }); }
    if (b.tag && !real) { const rr = b.layers[b.layers.length - 1].r, fs = Math.max(1.2, Math.min(rr * 0.55, 11 / k)); s += '<text x="' + r2(b.x) + '" y="' + r2(b.y + (b.layers.length > 2 ? 0 : rr * 0.15)) + '" font-size="' + r2(fs) + '" text-anchor="middle" dominant-baseline="central" fill="#fff" stroke="#000" stroke-width="' + r2(fs * 0.12) + '" paint-order="stroke" font-weight="700">' + b.tag + '</text>'; } });
  return s + '</svg>'; }

/* the cables of the project, each with its sizing story. Works for small systems (ctl.lastE) and plants (utility.plan()) */
export function xsItems(ctl) { const out = [], U = ctl.utilOn && ctl.utilOn() ? ctl.utilPlan() : null, E = ctl.lastE, m = (ctl.mod && ctl.mod()) || {};
  const prev = (T, A) => { const s = T.map(r => r[0]).filter(x => x < A); return s.length ? s[s.length - 1] : null; };
  const check = (it, T) => { const k = (it.der && it.der.k) || 1, np = it.np || 1, Ap = prev(T, it.A); it.tab = T; it.IzTab = it.IzTab || lerpT(T, it.A);
    if (Ap == null) { it.smaller = null; it.gov = it.minWhy || (it.man ? 'اخترت هالمقطع يدوياً' : 'أصغر مقطع مسموح بالجدول لهالاستعمال، وهو بيحقق التحمّل وهبوط الجهد'); return it; }
    const Iz = lerpT(T, Ap) * k * np, dv = it.dv * it.A / Ap; it.smaller = { A: Ap, I0: lerpT(T, Ap), Iz, dv, failI: Iz < it.Ib - 1e-9, failV: it.dvLim != null && dv > it.dvLim + 1e-9 };
    it.gov = it.smaller.failI ? 'التحمّل الحراري بعد معاملات التخفيض هو اللي حدّد المقطع' : it.smaller.failV ? 'هبوط الجهد هو اللي حدّد المقطع (التحمّل كان بيكفي بمقطع أصغر، بس الهبوط بيطلع فوق الحد)'
      : it.man ? 'اخترت هالمقطع يدوياً' : it.minWhy || 'حد أدنى بالممارسة / تحمّل تيار القصر'; return it; };
  const why = { pv: 'H1Z2Z2-K حسب EN 50618: نحاس مقصدر مرن مطلي قصدير (Class 5)، عزل وغلاف مطاط مشبّك بدون هالوجين، مقاوم للشمس (UV) والأوزون، حرارة موصل لحد 120°C، 1.5 kV DC. هو كابل مصفوفات الـ PV المطلوب بـ IEC 60364-7-712 وIEC 62548، وكابل لكل قطب (+ و −) عشان ما يصير قصر بين القطبين.',
    dc3: 'كابل نحاس مفرد، عزل XLPE (90°C) بدرجة 1.8/3 kV وغلاف PVC، مناسب للدفن بمواسير بجهد 1.5 kV DC. كابل للموجب وكابل للسالب.',
    lv: 'Cu XLPE/PVC 0.6/1 kV حسب IEC 60502-1: موصل نحاس، عزل XLPE (حرارة تشغيل 90°C)، غلاف PVC. كل عرق بلونه حسب IEC 60445. للدفن المباشر خذه مسلّح (SWA/STA) أو داخل ماسورة.',
    mv: 'Al XLPE 18/30(36) kV حسب IEC 60502-2: نظام 33 kV بيحتاج كابل Um = 36 kV. ألمنيوم لأنه أرخص وأخف بالمقاطع الكبيرة، وشاشة النحاس بتحمل تيار العطل الأرضي وبتنربط بالأرض. 3 كوابل مفردة بشكل مثلث (trefoil).',
    bat: 'كابل نحاس مرن جداً (Class 5) 1 kV بعزل مطاطي: بيتحمل الانحناء عند أطراف البطارية والانفيرتر، وكابل للموجب وكابل للسالب.',
    pe: 'H07V-K أخضر/أصفر حسب EN 50525 وIEC 60364-5-54: موصل الحماية (التأريض). مقاسه من جدول 54.2 أو حسب الحد الأدنى للتأريض الإضافي.' };
  if (U && U.cables) { const UU = U.U || {}, central = UU.topo === 'central', B = DR.BASE;
    U.cables.forEach(x => { let it = null;
      if (x.id === 'string') it = check({ id: 'S', kind: 'pv', title: 'كابل الـ String (DC)', from: 'String (الألواح على الطاولة: + اللوح الأول و − اللوح الأخير)', to: central ? 'صندوق التجميع (Combiner) — مدخل الـ string' : 'الانفيرتر على الطاولة — مدخل MPPT', A: x.A, np: 1, n: x.n + ' string × 2 كابل', Lmax: x.Lmax, Ib: x.Ib, IbTxt: 'Ib = 1.25 × Isc = 1.25 × ' + m.Isc + ' A', Isc: m.Isc, prot: U.dcProt && U.dcProt.fuse && U.dcProt.fuse.need && U.dcProt.fuse.In ? { In: U.dcProt.fuse.In, k: 'فيوز gPV للـ string', fuse: true, out: true, tAmb: DR.JO.tAirUtil } : null, der: x.der, dv: x.dv, dvLim: 1.0, why: why.pv }, B.pvSurf2.filter(r => r[0] <= 10));
      else if (x.id === 'dc_main') it = check({ id: 'DCM', kind: 'dc3', title: 'الكابل الرئيسي DC', from: 'صندوق التجميع (قضيب + وقضيب −)', to: 'الانفيرتر المركزي بغرفة الكهرباء — مدخل DC', A: x.A, np: x.np, n: x.n + ' صندوق × 2 كابل' + (x.np > 1 ? ' × ' + x.np + ' بالتوازي' : ''), Lmax: x.Lmax, Ib: x.Ib, IbTxt: 'Ib = 1.25 × Isc × عدد الـ strings بالصندوق', der: x.der, dv: x.dv, dvLim: UU.dvMain, why: why.dc3 }, B.d1two.filter(r => r[0] >= 16));
      else if (x.id === 'lv_ac') { const pe = peSize(x.A); it = check({ id: 'AC', kind: 'lv', cores: ['L1', 'L2', 'L3', 'PE'], Ape: pe, title: 'كابل AC للانفيرتر (LV)', from: 'الانفيرتر (مخرج AC: L1 L2 L3 + PE)', to: 'لوحة الـ LV بالمحطة — قاطع MCCB الانفيرتر', A: x.A, np: x.np, n: x.n + ' كابل' + (x.np > 1 ? ' × ' + x.np + ' بالتوازي' : ''), Lmax: x.Lmax, Ib: x.Ib, IbTxt: 'Ib = 1.25 × Iac = 1.25 × Pac ÷ (√3 × ' + (UU.vLV || 400) + ' V × PF)', prot: U.lvb && U.lvb.mccb ? { In: U.lvb.mccb, k: 'قاطع MCCB الانفيرتر' + (x.np > 1 ? ' (بيحمي الكوابل المتوازية مع بعض: In ≤ مجموع Iz، IEC 60364-4-43 §433.4)' : '') } : null, der: x.der, dv: x.dv, dvLim: UU.dvMain, why: why.lv + ' الأرضي PE ' + pe + ' mm² حسب IEC 60364-5-54 جدول 54.2.' }, B.d2three.filter(r => r[0] >= 16)); }
      else if (x.id === 'pcs_ac') { const pe = peSize(x.A), p = U.bat.pcs; it = check({ id: 'PCSAC', kind: 'lv', cores: ['L1', 'L2', 'L3', 'PE'], Ape: pe, title: 'كابل محوّل البطاريات AC (PCS)', from: 'محوّل البطاريات ' + p.model + ' (مخرج AC)', to: 'لوحة الـ LV بالمحطة — قاطع MCCB المحوّل', A: x.A, np: x.np, n: x.n + ' كابل' + (x.np > 1 ? ' × ' + x.np + ' بالتوازي' : ''), Lmax: x.Lmax, Ib: x.Ib, IbTxt: 'Ib = أقصى تيار AC للمحوّل من الداتا شيت، والكابل ≥ القاطع ' + x.In + ' A', prot: { In: x.In, k: 'قاطع MCCB محوّل البطاريات' }, der: x.der, dv: x.dv, dvLim: UU.dvMain, why: why.lv + ' الأرضي PE ' + pe + ' mm² حسب IEC 60364-5-54 جدول 54.2.', minWhy: 'الكابل لازم يتحمّل تيار القاطع ' + x.In + ' A وتيار القصر على اللوحة (IEC 60364-4-43)' }, B.d2three.filter(r => r[0] >= 16)); }
      else if (x.id === 'pcs_dc') it = check({ id: 'PCSDC', kind: 'dc3', title: 'كابل البطاريات DC (الحاوية ← المحوّل)', from: 'حاوية البطاريات (مخرج + و −)', to: 'محوّل البطاريات PCS — مدخل DC', A: x.A, np: x.np, n: x.n + ' محوّل × 2 كابل' + (x.np > 1 ? ' × ' + x.np + ' بالتوازي' : ''), Lmax: x.Lmax, Ib: x.Ib, IbTxt: 'Ib = أقصى تيار DC للمحوّل من الداتا شيت، والكابل ≥ الفيوز ' + x.In + ' A', prot: { In: x.In, k: 'فيوز gBat بمخرج الحاوية' }, der: x.der, dv: x.dv, dvLim: UU.dvMain, why: why.dc3, minWhy: 'الكابل لازم يتحمّل تيار الفيوز ' + x.In + ' A' }, B.d1two.filter(r => r[0] >= 16));
      else if (/^mv_feeder/.test(x.id)) { const f = +x.id.split('_').pop(), fd = (U.feeders || [])[f - 1]; it = check({ id: 'MV' + f, kind: 'mv', mat: 'Al', title: 'خط الـ MV رقم ' + f + ' (' + (UU.mvKV || 33) + ' kV)', from: 'محطات البلوكات ' + (fd && U.net ? (U.net.cables.find(c => c.id === 'MV' + f) || {}).from || '' : '') + ' (RMU كل محطة)', to: 'لوحة الـ ' + (UU.mvKV || 33) + ' kV الرئيسية — خلية الخط', A: x.A, np: 1, n: '1 خط (3 كوابل مفردة A B C)', Lmax: x.Lmax, Ib: x.Ib, IbTxt: 'Ib = S ÷ (√3 × ' + (UU.mvKV || 33) + ' kV) لكل المحطات على الخط', der: x.der, dv: x.dv, dvLim: UU.dvMV, why: why.mv, minWhy: 'الحد الأدنى: تحمّل تيار القصر من الشبكة لحد ما يفصل الريليه (IEC 60364-4-43، k = 94 للألمنيوم XLPE) و ≥ 95 mm² ممارسة' }, B.mvAl.filter(r => r[0] >= 95)); }
      if (it) out.push(it); });
    const X = U.exp; if (X && X.grid === 'mv33' && X.sz) out.push(check({ id: 'EXP', kind: 'mv', mat: 'Al', title: 'خط التصدير ' + (UU.mvKV || 33) + ' kV للشبكة', from: 'لوحة الـ ' + (UU.mvKV || 33) + ' kV الرئيسية — خلية المخرج', to: 'محطة التحويل التابعة لشركة الكهرباء (نقطة الربط)', A: X.sz.A, np: 1, n: X.n + ' خط × 3 كوابل', Lmax: X.L, Ib: X.I, IbTxt: 'Ib = S المحطة ÷ (عدد الخطوط × √3 × ' + (UU.mvKV || 33) + ' kV)', der: X.der, dv: X.sz.dv, dvLim: 3, why: why.mv, minWhy: 'الحد الأدنى: تحمّل تيار القصر و ≥ 95 mm²' }, DR.BASE.mvAl.filter(r => r[0] >= 95)));
    out.push(check({ id: 'PE', kind: 'pe', title: 'موصل تأريض الهياكل', from: 'هيكل كل طاولة وإطارات الألواح', to: 'شبكة التأريض / بار الـ PE بالمحطة', A: 16, n: 'حسب عدد الطاولات', Lmax: null, Ib: null, der: null, dv: 0, why: why.pe, minWhy: 'موصل ربط تساوي الجهد للهياكل 16 mm² Cu (IEC 60364-5-54 §544، والهيكل نفسه جزء من المسار)' }, [[16, 0]]));
    return out; }
  if (!E || !E.cab) return out; const P = E.P || {}, CB = E.cb && E.cb.boxes && E.cb.boxes.length, off = ctl.isOff && ctl.isOff(), ph3 = (ctl.isOff && ctl.isOff() ? ctl.f.iPh === '3ph' : (ctl.subPh ? ctl.subPh() : '3ph') === '3ph');
  const secA = s => +((String(s).match(/×\s*([\d.]+) mm²/) || [0, 0])[1]);
  const onSec = (T, secs) => T.filter(r => secs.indexOf(r[0]) >= 0);
  E.cab.forEach(x => { const A = secA(x.spec), meth = x.der && x.der.method, it0 = { A, np: 1, Lmax: x.Lmax, Ib: x.Ireq, der: x.der, dv: x.dv, man: x.man, warn: x.warn, whyCalc: x.why };
    const sf = (E.prot || []).find(q => /^(فيوز String|قاطع String)/.test(q.k)), sfIn = sf ? +((sf.spec.match(/^([\d.]+) A/) || [0, 0])[1]) : 0;
    if (x.id === 'dc') out.push(check(Object.assign(it0, { prot: sfIn ? { In: sfIn, k: sf.k, fuse: /فيوز/.test(sf.k), out: !!CB, tAmb: +P.tAir || DR.JO.tAir } : null, id: 'DC', kind: 'pv', title: 'كابل الـ String (DC)', from: 'String (+ اللوح الأول و − اللوح الأخير)', to: CB ? 'صندوق التجميع — مدخل الـ string' : 'لوحة حماية DC ثم الانفيرتر — مدخل MPPT', n: x.n, IbTxt: 'Ib = 1.25 × Isc = 1.25 × ' + m.Isc + ' A (IEC 62548)', Isc: m.Isc, dvLim: +P.dvDC, why: why.pv }), onSec(DR.baseFor('pv', meth), SEC.dc)));
    else if (x.id === 'dcm') { const dcI = E.cab.find(q => q.id === 'dc'); out.push(check(Object.assign(it0, { id: 'DCM', kind: 'pv', title: 'كابل DC الرئيسي', from: 'صندوق التجميع (مخرج + و −)', to: 'الانفيرتر — مدخل MPPT', n: x.n, IbTxt: 'Ib = 1.25 × Isc × عدد الـ strings على المخرج', dvLim: Math.max(0.5, +P.dvDC - (dcI ? dcI.dv : 0)), why: why.pv }), onSec(DR.baseFor('pv', meth), SEC.dc))); }
    else if (x.id === 'bat') out.push(check(Object.assign(it0, { id: 'BAT', kind: 'bat', title: 'كابل البطارية (DC)', from: 'البطارية (B+ و B−) عبر حمايتها', to: 'الانفيرتر — مدخل البطارية', n: x.n, IbTxt: 'المطلوب = حماية البطارية In ≥ 1.25 × تيار البطارية', dvLim: +P.dvBat, why: why.bat }), AMP.bat));
    else if (x.id === 'ac') { const cores = ph3 ? ['L1', 'L2', 'L3', 'N', 'PE'] : ['L', 'N', 'PE']; out.push(check(Object.assign(it0, { id: 'AC', kind: 'lv', cores, title: 'كابل الـ AC', from: 'الانفيرتر (مخرج AC: ' + cores.join(' ') + ')', to: off ? 'لوحة الأحمال' : 'لوحة حماية AC ثم العداد ولوحة التوزيع', n: x.n + ' كابل', IbTxt: 'المطلوب = القاطع In ≥ 1.25 × Iac (والكابل لازم يتحمّل أكثر من القاطع)', dvLim: +P.dvAC, why: why.lv }), onSec(DR.baseFor('lv', meth) || AMP.ac, SEC.ac))); } });
  out.push(check({ id: 'PE6', kind: 'pe', title: 'موصل تأريض الهياكل', from: 'هيكل الألواح وإطاراتها', to: 'بار التأريض بلوحة الحماية', A: 6, n: 1, Lmax: null, Ib: null, der: null, dv: 0, why: why.pe, minWhy: 'تأريض حماية لهياكل الـ PV ≥ 6 mm² Cu (IEC 60364-7-712 §712.54)' }, [[6, 0]]));
  out.push(check({ id: 'PE16', kind: 'pe', title: 'موصل التأريض الرئيسي', from: 'بار التأريض', to: 'قضيب التأريض', A: 16, n: 1, Lmax: null, Ib: null, der: null, dv: 0, why: why.pe, minWhy: 'موصل التأريض الرئيسي النحاسي المحمي ≥ 16 mm² (IEC 60364-5-54 جدول 54.1)' }, [[16, 0]]));
  return out; }

/* HTML of the report section */
export function xsHTML(items, o) { const esc = (o && o.esc) || (x => String(x)), f = (x, d) => x == null || !isFinite(x) ? '—' : (+x).toFixed(d == null ? 1 : d);
  let h = '';
  items.forEach((it, i) => { const G = geom(it.kind, it.A, { cores: it.cores, Ape: it.Ape, mat: it.mat }), zoom = Math.max(4, Math.min(14, 300 / G.W));
    h += '<div class="x-xs" style="break-inside:avoid;border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;margin:10px 0">';
    h += '<h3 style="margin:0 0 4px">' + (i + 1) + '. ' + esc(it.title) + ' — ' + (it.kind === 'lv' ? it.cores.length + '×' : it.kind === 'mv' ? '3×1×' : '1×') + it.A + ' mm²' + (it.Ape && it.Ape !== it.A ? ' (PE ' + it.Ape + ')' : '') + (it.np > 1 ? ' × ' + it.np + ' بالتوازي' : '') + '</h3>';
    h += '<div><b>من:</b> ' + esc(it.from) + ' &nbsp;←&nbsp; <b>إلى:</b> ' + esc(it.to) + (it.n ? ' &nbsp;·&nbsp; <b>العدد:</b> ' + esc(it.n) : '') + (it.Lmax ? ' &nbsp;·&nbsp; <b>أطول مسار:</b> ' + f(it.Lmax, 0) + ' m' : '') + '</div>';
    h += '<div style="display:flex;gap:16px;align-items:flex-end;flex-wrap:wrap;margin:8px 0"><figure style="margin:0;text-align:center">' + xsSVG(G, zoom) + '<figcaption class="mute">مكبّر × ' + Math.round(zoom * 25.4 / 96 * 10) / 10 + ' تقريباً (بالطبقات)</figcaption></figure>'
      + '<figure style="margin:0;text-align:center">' + xsSVG(G, 'real') + '<figcaption class="mute"><b>الحجم الحقيقي 1:1</b></figcaption></figure>'
      + '<table style="width:auto"><tbody>' + G.dims.map(([k, v]) => '<tr><td>' + k + '</td><td class="n" dir="ltr">' + v + ' mm</td></tr>').join('') + (it.cores ? '<tr><td>ألوان العروق (IEC 60445)</td><td>' + it.cores.map(t => COND_TXT[t] || t).join('، ') + '</td></tr>' : '') + '</tbody></table></div>';
    h += '<p style="margin:4px 0"><b>ليش هالنوع:</b> ' + esc(it.why) + '</p>';
    if (it.Ib != null && it.der) { const d = it.der, np = it.np || 1, Iz = it.IzTab * d.k * np;
      h += '<table><thead><tr><th>الخطوة</th><th>القيمة</th><th>كيف / المصدر</th></tr></thead><tbody>'
        + '<tr><td>1. التيار التصميمي المطلوب</td><td class="n">' + f(it.Ib, 1) + ' A</td><td>' + esc(it.IbTxt || '') + '</td></tr>'
        + '<tr><td>1ب. المطلوب من جدول الكابل = Ib ÷ k</td><td class="n">' + f(it.Ib / d.k / np, 1) + ' A</td><td>' + f(it.Ib, 1) + ' ÷ ' + d.k + (np > 1 ? ' ÷ ' + np + ' (بالتوازي)' : '') + ' = ' + f(it.Ib / d.k / np, 1) + ' A ← بندوّر بالكتالوج على أصغر مقطع تحمّله ≥ هالرقم</td></tr>'
        + (it.Isc ? '<tr><td>1ج. فحص بطريقة NEC 690.8 (للمقارنة)</td><td class="n">' + f(1.56 * it.Isc, 1) + ' A</td><td>1.56 × Isc = 1.25 (إشعاع زيادة) × 1.25 (تشغيل مستمر &gt; 3 ساعات) × ' + it.Isc + ' = ' + f(1.56 * it.Isc, 1) + ' A ÷ ' + d.k + ' = ' + f(1.56 * it.Isc / d.k, 1) + ' A مطلوب من الجدول ' + (it.IzTab * np >= 1.56 * it.Isc / d.k - 1e-9 ? '≤ ' + f(it.IzTab, 0) + ' A ✓ نفس المقطع بيمشي' : '&gt; ' + f(it.IzTab, 0) + ' A ⚠ بطريقة NEC بدك المقطع الأكبر') + '. بالأردن التصميم على IEC 62548 (1.25 × Isc).</td></tr>' : '')
        + '<tr><td>2. تحمّل الكابل بالجدول (الظروف المرجعية) I₀</td><td class="n">' + f(it.IzTab, 0) + ' A' + (np > 1 ? ' × ' + np : '') + '</td><td>' + esc(it.A + ' mm² — ' + (it.kind === 'mv' ? 'دفن مباشر بشكل trefoil، 20°C، 0.8 m، 1.5 K·m/W — IEC 60502-2 / IEC 60287' : DR.METHODS[d.method] || '')) + '</td></tr>'
        + d.parts.map((p, j) => '<tr><td>3.' + (j + 1) + ' معامل تخفيض: ' + esc(p.k) + '</td><td class="n">× ' + p.v + '</td><td>' + esc(p.why) + ' — ' + esc(p.src) + '</td></tr>').join('')
        + '<tr><td><b>معامل التخفيض الكلي k</b></td><td class="n"><b>' + d.k + '</b></td><td>' + (d.parts.length ? d.parts.map(p => p.v).join(' × ') + ' = ' + d.k : 'ما في تخفيض (ظروف مرجعية)') + '</td></tr>'
        + '<tr><td><b>4. التحمّل الفعلي بالموقع Iz = I₀ × k</b></td><td class="n"><b>' + f(Iz, 1) + ' A</b></td><td>' + f(it.IzTab, 0) + (np > 1 ? ' × ' + np : '') + ' × ' + d.k + ' = ' + f(Iz, 1) + ' A ' + (Iz >= it.Ib - 1e-9 ? '≥' : '<') + ' ' + f(it.Ib, 1) + ' A ' + (Iz >= it.Ib - 1e-9 ? '✓' : '✗') + '</td></tr>'
        + '<tr><td>5. هبوط الجهد على أطول مسار</td><td class="n">' + f(it.dv, 2) + '٪</td><td>' + (it.kind === 'mv' ? 'ΔV = √3 × I × L × (R cosφ + X sinφ) ÷ V، R للألمنيوم على 90°C' : (it.kind === 'lv' ? 'ΔV = √3 × L × I × ρθ × cosφ ÷ A ÷ V' : 'ΔV = 2 × L × Imp × ρθ ÷ A ÷ Vmp (الطول ذهاب + رجوع: الموجب والسالب)') + '، والمقاومة مصححة للحرارة: Rθ = R20 × (1 + 0.00393 × (θ − 20)) ← ρθ = 0.0214 Ω·mm²/m (نحاس على ~70°C بدل 0.0178 على 20°C)') + '. ' + (it.dvLim != null ? 'الحد ' + f(it.dvLim, 2) + '٪ ' + (it.dv <= it.dvLim + 1e-9 ? '✓' : '✗') : '') + '</td></tr>';
      if (it.prot && it.prot.In) { const pr = it.prot, kT = pr.out ? fuseK(pr.tAmb) : 1, IzC = it.IzTab * d.k * (pr.per ? 1 : np), need = it.Isc ? 1.56 * it.Isc / kT : null;
        h += '<tr><td>7. الحماية اللي قبل الكيبل: ' + esc(pr.k) + '</td><td class="n">' + pr.In + ' A</td><td>' + (need ? 'بطريقة الدرس: 1.56 × Isc' + (kT < 1 ? ' ÷ ' + kT + ' (تخفيض الفيوز بحرارة ' + pr.tAmb + '°C برا، منحنى Mersen)' : '') + ' = ' + f(need, 1) + ' A ' + (pr.In >= need - 1e-9 ? '≤ ' + pr.In + ' A ✓' : '&gt; ' + pr.In + ' A ⚠ (IEC 62548 بتسمح 1.5–2.4 × Isc)') + '. ' : '') + 'والكيبل لازم يتحمّل أكثر من الحماية: Iz ' + f(IzC, 1) + ' A ' + (IzC >= pr.In - 1e-9 ? '≥ ' + pr.In + ' A ✓' : '&lt; ' + pr.In + ' A ✗') + '</td></tr>'; }
      if (it.smaller) { const s = it.smaller; h += '<tr><td>6. ليش مش المقطع الأصغر ' + s.A + ' mm²؟</td><td class="n">' + f(s.Iz, 1) + ' A · ' + f(s.dv, 2) + '٪</td><td>' + f(s.I0, 0) + (np > 1 ? ' × ' + np : '') + ' × ' + d.k + ' = ' + f(s.Iz, 1) + ' A ' + (s.failI ? '< ' + f(it.Ib, 1) + ' A ✗ ما بيتحمّل' : '✓ بيتحمّل') + '؛ الهبوط ≈ ' + f(it.dv, 2) + ' × ' + it.A + '/' + s.A + ' = ' + f(s.dv, 2) + '٪ ' + (s.failV ? '> الحد ✗' : '✓') + '</td></tr>'; }
      h += '</tbody></table>'; }
    h += '<p style="margin:6px 0 0"><b>النتيجة:</b> ' + esc(it.gov) + '.' + (it.warn ? ' <span style="color:#b91c1c">' + esc(it.warn) + '</span>' : '') + (it.whyCalc ? '<br><span class="mute">' + esc(it.whyCalc) + '</span>' : '') + '</p></div>'; });
  return h; }

/* the cable that a detailed-wiring link carries (lib/engine/wiring.js spec): its geometry for the report and the 3D */
export function linkXS(W, items) { const by = id => items.find(x => x.id === id), plant = W.sys === 'plant';
  const map = plant ? { 'pv>cb': 'S', 'pv>inv': 'S', 'cb>dci': 'DCM', 'inv>lvb': 'AC', 'tr>rmu': 'MV1', 'rmu>msw': 'MV1', 'msw>grid': 'EXP' }
    : { 'pv>cb': 'DC', 'pv>dcb': 'DC', 'cb>dcb': 'DCM', 'dcb>inv': W.panels.some(p => p.id === 'cb') ? 'DCM' : 'DC', 'bat>inv': 'BAT', 'inv>acb': 'AC', 'acb>grid': 'AC' };
  W.links.forEach(L => { const it = by(map[L.a + '>' + L.b]); if (!it) return;
    /* the cable this link actually draws (plant: one inverter's / combiner's / feeder's own run, which can be smaller than the plant-wide maximum in the item) */
    const A = L.cab && L.cab.A ? L.cab.A : it.A, np = L.cab && L.cab.np ? L.cab.np : it.np || 1, Ape = it.cores && it.cores.indexOf('PE') >= 0 && it.Ape !== undefined ? (A === it.A ? it.Ape : peSize(A)) : it.Ape;
    const G = geom(it.kind, A, { cores: it.cores, Ape, mat: it.mat }); L.xs = { id: it.id, kind: it.kind, A, Ape, np, OD: G.OD, dC: G.dims[0][1], G }; });
  return W; }
