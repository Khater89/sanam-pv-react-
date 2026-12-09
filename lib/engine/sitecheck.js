/* Sanam PV — checks and merging for the roof drawn from the satellite map (pure functions, no DOM).
   - pickBuilding: the OpenStreetMap building that contains the site point (the subject), the others become neighbours
   - mergeObjects: several AI passes → one list: detections grouped by overlap (IoU), median position/size, a detection seen by one pass only is dropped,
     and every object keeps how many passes agreed on it (agree 0..1)
   - validateSite: neighbours must be outside the roof, objects inside it, every object has a known type (else keepout), sizes must make sense
   - shadowHeights: heights from shadow length, h = L × tan(sun elevation), the sun elevation calibrated on objects of known height
   - aiDiff / fixHints: what the user corrected after an automatic drawing, and a short summary sent back to the AI prompt */
import { guessKind, presetOf } from './objects';

export function inside(P, x, y) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j];
  if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1] || 1e-12) + a[0]) c = !c; } return c; }
export function area(P) { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a / 2); }
export const centroid = P => P.reduce((q, p) => [q[0] + p[0] / P.length, q[1] + p[1] / P.length], [0, 0]);
const bbox = P => P.reduce((a, p) => [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])], [1e18, 1e18, -1e18, -1e18]);
const median = a => { const v = a.filter(x => Number.isFinite(x)).sort((p, q) => p - q); if (!v.length) return 0; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const edgeDist = (P, x, y) => { let d = 1e18; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  let u = L2 ? ((x - a[0]) * dx + (y - a[1]) * dy) / L2 : 0; u = Math.max(0, Math.min(1, u)); d = Math.min(d, Math.hypot(x - a[0] - u * dx, y - a[1] - u * dy)); } return d; };

/* share of polygon A that lies inside polygon B (sampled on a grid over A) */
export function fracInside(A, B, N) { N = N || 24; const b = bbox(A); let n = 0, k = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const x = b[0] + (i + 0.5) * (b[2] - b[0]) / N, y = b[1] + (j + 0.5) * (b[3] - b[1]) / N; if (!inside(A, x, y)) continue; n++; if (inside(B, x, y)) k++; }
  return n ? k / n : 0; }
export function polyIoU(A, B, N) { N = N || 32; const b = bbox(A.concat(B)); let i = 0, u = 0;
  for (let a = 0; a < N; a++) for (let c = 0; c < N; c++) { const x = b[0] + (a + 0.5) * (b[2] - b[0]) / N, y = b[1] + (c + 0.5) * (b[3] - b[1]) / N, p = inside(A, x, y), q = inside(B, x, y); if (p && q) i++; if (p || q) u++; }
  return u ? i / u : 0; }

/* oriented box in image pixels (y down, angle clockwise) → polygon */
export function boxPoly(cx, cy, w, l, angDeg) { const a = (+angDeg || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return [[-w / 2, -l / 2], [w / 2, -l / 2], [w / 2, l / 2], [-w / 2, l / 2]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]); }

/* ---------- OpenStreetMap footprints ---------- */
/* buildings: [{ id, pts (world metres, site point at 0,0), levels, height, name }] → { subject, neighbours } */
export function pickBuilding(buildings, o) { o = o || {}; const near = o.near != null ? o.near : 4, range = o.range || 75;
  const B = (buildings || []).filter(b => b.pts && b.pts.length >= 3 && area(b.pts) > 4);
  let subject = B.filter(b => inside(b.pts, 0, 0)).sort((a, b) => area(a.pts) - area(b.pts))[0] || null; // the smallest one containing the point (a building inside a block)
  if (!subject) { const c = B.map(b => ({ b, d: edgeDist(b.pts, 0, 0) })).filter(x => x.d <= near).sort((a, b) => a.d - b.d)[0]; subject = c ? c.b : null; }
  const parent = subject ? B.filter(b => b !== subject && inside(b.pts, ...centroid(subject.pts)) && area(b.pts) > area(subject.pts)).sort((a, b) => area(a.pts) - area(b.pts))[0] || null : null; // a mall / block the subject is part of
  const neighbours = B.filter(b => b !== subject && b !== parent && !(subject && inside(b.pts, ...centroid(subject.pts))) && b.pts.some(p => Math.hypot(p[0], p[1]) <= range) && !(subject && fracInside(b.pts, subject.pts) > 0.5));
  return { subject, neighbours, parent }; }
export const floorsOf = b => b ? (+b.levels > 0 ? Math.round(+b.levels) : +b.height > 0 ? Math.max(1, Math.round(+b.height / 3.2)) : 0) : 0;
export const heightOf = b => b ? (+b.height > 0 ? +b.height : +b.levels > 0 ? Math.round(+b.levels * 3.2 * 10) / 10 : 0) : 0;

/* ---------- merging several AI passes ---------- */
/* rs: [{ objects: [{ kind, name, cx, cy, w, l, angle, h, conf, shadow }], tank_px, notes }], dims: { W, H } of the crop in px (w, cx are fractions of W; l, cy of H) */
export function mergeObjects(rs0, dims) { const rs = (rs0 || []).filter(r => r && !r.error && Array.isArray(r.objects)); if (!rs.length) return (rs0 || []).find(r => r && r.error) || { error: 'ما رجع ولا تحليل للأجسام' };
  const W = (dims && dims.W) || 1, H = (dims && dims.H) || 1, NP = rs.length, det = [];
  rs.forEach((r, ri) => r.objects.forEach(o => det.push(Object.assign({ ri, poly: boxPoly(o.cx * W, o.cy * H, Math.max(1, o.w * W), Math.max(1, o.l * H), o.angle) }, o))));
  det.sort((a, b) => (+b.conf || 0) - (+a.conf || 0)); const groups = [];
  det.forEach(d => { let best = null, bs = 0; groups.forEach(g => { if (g.some(x => x.ri === d.ri)) return; const r = g[0], iou = polyIoU(r.poly, d.poly, 20), dist = Math.hypot((r.cx - d.cx) * W, (r.cy - d.cy) * H), rad = 0.5 * Math.max(r.w * W, r.l * H, d.w * W, d.l * H);
      const s = iou >= 0.25 ? iou : dist <= rad * 0.6 ? 0.25 : 0; if (s > bs) { bs = s; best = g; } }); // overlap, or small objects whose centres almost coincide
    if (best) best.push(d); else groups.push([d]); });
  const need = NP > 1 ? 2 : 1, out = [], dropped = [];
  groups.forEach(g => { if (g.length < need) { dropped.push({ kind: g[0].kind, name: g[0].name, why: 'ظهر بتحليل واحد بس من ' + NP }); return; }
    const kinds = {}; g.forEach(x => { kinds[x.kind] = (kinds[x.kind] || 0) + 1; }); const kind = Object.keys(kinds).sort((a, b) => kinds[b] - kinds[a])[0], md = k => median(g.map(x => +x[k]));
    const ang = Math.atan2(g.reduce((a, x) => a + Math.sin((+x.angle || 0) * Math.PI / 90), 0), g.reduce((a, x) => a + Math.cos((+x.angle || 0) * Math.PI / 90), 0)) * 90 / Math.PI; // a box repeats every 180°
    out.push({ kind, name: (g.find(x => x.kind === kind) || g[0]).name, cx: md('cx'), cy: md('cy'), w: md('w'), l: md('l'), angle: ang, h: md('h'), shadow: md('shadow'), conf: md('conf'), agree: g.length / NP, seen: g.length, passes: NP }); });
  return { objects: out, dropped, tank_px: median(rs.map(r => +r.tank_px || 0).filter(x => x > 0)), notes: rs.map(r => r.notes).filter(Boolean)[0] || '', passes: NP }; }

/* ---------- checks before drawing ---------- */
/* [min, max] of the longer side (m) for each object type; the shorter side has to be at least 0.15 m */
export const SIZE = { tank: [0.5, 3.5], tankStand: [0.8, 9], heater: [0.8, 5], ac: [0.3, 2.5], dish: [0.3, 2], vent: [0.15, 2.5], stair: [1.5, 9], stairTank: [1.5, 9], roomTank: [1.5, 12],
  room: [1.2, 15], laundry: [1, 7], elev: [1.2, 6], wall: [0.5, 60], opening: [0.5, 20], panels: [0.8, 80], keepout: [0.2, 200], slope: [1.5, 200] };
export function kindFix(o) { if (o.kind && presetOf(o.kind) && o.kind !== 'neighbour') return o.kind; const g = guessKind(o.name); return g && g !== 'neighbour' ? g : /(قرميد|مائل|جملون|tile|pitched|sloped)/i.test(o.name || '') ? 'slope' : 'keepout'; }
/* roof: polygon (m); objs: [{ name, kind, rect: { w, l }, pts }]; nbs: [{ name, pts }] → { objs, nbs, rejected: [{ name, why }], warn: [] } */
export function validateSite(roof, objs, nbs, o) { o = o || {}; const rejected = [], warn = [], A = area(roof || []);
  if (!roof || roof.length < 3) return { objs: [], nbs: nbs || [], rejected, warn: ['ما في حدود سطح'] };
  if (A > (o.bigRoof || 2500)) warn.push('مساحة السطح ' + Math.round(A) + ' m² كبيرة لسطح وحد: غالباً أخذ مبنى كامل أو بلوك (مول/مجمّع). إذا المشروع محل أو جزء من المبنى، ارسم «المنطقة المسموحة» بس.');
  if (A < 12) warn.push('مساحة السطح ' + A.toFixed(1) + ' m² صغيرة كثير: تأكد من المقياس.');
  if (o.centre && !inside(roof, 0, 0) && edgeDist(roof, 0, 0) > 2) warn.push('نقطة الإحداثيات مش جوّا السطح المرسوم: تأكد إنه أخذ المبنى الصح.');
  const keep = [];
  (objs || []).forEach(b => { const kind = kindFix(b), x = Object.assign({}, b, { kind }); if (kind !== b.kind) { const pr = presetOf(kind); x.typed = b.kind || 'فاضي'; if (pr && b.hAuto !== false && !(+b.h > 0 && kind === 'keepout')) x.h = pr.h; }
    const r = x.rect || {}, lo = Math.min(+r.w || 0, +r.l || 0), hi = Math.max(+r.w || 0, +r.l || 0), lim = SIZE[kind];
    if (x.rect && lim && (hi < lim[0] || hi > lim[1] || lo < 0.15)) return rejected.push({ name: x.name, why: 'حجمه ' + (+r.w).toFixed(1) + '×' + (+r.l).toFixed(1) + ' m مش منطقي لـ' + ((presetOf(kind) || {}).name || kind) + ' (' + lim[0] + '–' + lim[1] + ' m)' });
    const pa = area(x.pts || []); if (kind !== 'slope' && kind !== 'keepout' && pa > 0.5 * A) return rejected.push({ name: x.name, why: 'أكبر من نص السطح (' + Math.round(pa) + ' m²)' });
    const fin = fracInside(x.pts, roof); if (fin < 0.7) return rejected.push({ name: x.name, why: 'مش جوّا السطح (' + Math.round(fin * 100) + '٪ منه بس جوّا)' });
    keep.push(x); });
  const nOut = [];
  (nbs || []).forEach(b => { const fin = fracInside(b.pts, roof), rin = fracInside(roof, b.pts);
    if (inside(b.pts, 0, 0) && o.centre) return rejected.push({ name: b.name, why: 'فيها نقطة الإحداثيات: هاي المبنى نفسه مش جار' });
    if (fin > 0.15 || rin > 0.15) return rejected.push({ name: b.name, why: 'طالعة جوّا السطح (' + Math.round(Math.max(fin, rin) * 100) + '٪ تداخل)' });
    nOut.push(b); });
  return { objs: keep, nbs: nOut, rejected, warn }; }

/* ---------- heights from shadows ---------- */
/* items: [{ shadow (m), h, ref (true when h is known: the reference) }] → tan(sun elevation) (median over the references) or 0 */
export function sunTan(refs) { const v = (refs || []).filter(r => +r.shadow > 0.3 && +r.h > 0).map(r => +r.h / +r.shadow).filter(t => t > 0.15 && t < 12); return v.length ? median(v) : 0; }
export const hFromShadow = (L, tanE) => tanE > 0 && +L > 0 ? Math.round(+L * tanE * 10) / 10 : 0;
export const sunElevDeg = tanE => tanE > 0 ? Math.round(Math.atan(tanE) * 180 / Math.PI * 10) / 10 : 0;

/* ---------- learning from corrections ---------- */
/* ref: what the AI drew (stored on the roof when applied); R: the roof as it is now → one correction record */
export function aiRef(R) { return { t: Date.now(), area: area(R.pts || []), nPts: (R.pts || []).length,
  objs: (R.bld || []).filter(b => b.kind !== 'neighbour').map(b => ({ kind: b.kind || '', c: centroid(b.pts || [[0, 0]]), a: area(b.pts || []), h: +b.h || 0 })),
  nbs: (R.bld || []).filter(b => b.kind === 'neighbour').map(b => ({ c: centroid(b.pts || [[0, 0]]), hg: +b.hg || 0 })) }; }
export function aiDiff(ref, R) { if (!ref || !R) return null; const now = aiRef(R), near = (a, list, d) => list.findIndex(b => Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1]) < d);
  const removed = {}, added = {}, retyped = {}, used = new Set(); let moved = 0, hCh = 0;
  ref.objs.forEach(a => { let k = -1, bd = 1.5; now.objs.forEach((b, i) => { const d = Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1]); if (!used.has(i) && d < bd) { bd = d; k = i; } });
    if (k < 0) { removed[a.kind || '?'] = (removed[a.kind || '?'] || 0) + 1; return; } used.add(k); const b = now.objs[k];
    if (b.kind !== a.kind) { const key = (a.kind || '?') + '→' + (b.kind || '?'); retyped[key] = (retyped[key] || 0) + 1; }
    if (Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1]) > 0.3 || Math.abs(a.a - b.a) > 0.2 * Math.max(a.a, 0.5)) moved++; if (Math.abs(a.h - b.h) > 0.2) hCh++; });
  now.objs.forEach((b, k) => { if (!used.has(k)) added[b.kind || '?'] = (added[b.kind || '?'] || 0) + 1; });
  const nbRemoved = ref.nbs.filter(a => near(a, now.nbs, 3) < 0).length, nbAdded = now.nbs.filter(b => near(b, ref.nbs, 3) < 0).length;
  const out = { t: ref.t, at: Date.now(), roofArea: [Math.round(ref.area), Math.round(now.area)], roofPts: [ref.nPts, now.nPts], removed, added, retyped, moved, heights: hCh, nbRemoved, nbAdded };
  out.changed = Math.abs(now.area - ref.area) > 0.03 * Math.max(ref.area, 1) || ref.nPts !== now.nPts || Object.keys(removed).length + Object.keys(added).length + Object.keys(retyped).length > 0 || moved + hCh + nbRemoved + nbAdded > 0;
  return out; }
/* the user's past corrections → a few lines for the AI prompt */
export function fixHints(log) { const L = (log || []).filter(x => x && x.changed); if (L.length < 2) return ''; const sum = (k) => { const s = {}; L.forEach(x => Object.entries(x[k] || {}).forEach(([a, n]) => { s[a] = (s[a] || 0) + n; })); return s; };
  const rem = sum('removed'), add = sum('added'), ret = sum('retyped'), top = s => Object.entries(s).sort((a, b) => b[1] - a[1]).slice(0, 3).filter(x => x[1] >= 2);
  const shrink = L.filter(x => x.roofArea[1] < 0.85 * x.roofArea[0]).length, grow = L.filter(x => x.roofArea[1] > 1.15 * x.roofArea[0]).length, nbR = L.reduce((a, x) => a + (x.nbRemoved || 0), 0), out = [];
  if (shrink >= 2 && shrink > grow) out.push('In ' + shrink + ' of ' + L.length + ' past drawings the user made the roof SMALLER: trace only the subject roof, not the whole block.');
  if (grow >= 2 && grow > shrink) out.push('In ' + grow + ' of ' + L.length + ' past drawings the user made the roof BIGGER: do not cut parts of the roof off.');
  top(rem).forEach(([k, n]) => out.push('Users deleted ' + n + ' detections of kind "' + k + '": only report it when clearly visible.'));
  top(add).forEach(([k, n]) => out.push('Users added ' + n + ' missed objects of kind "' + k + '": look for them carefully.'));
  top(ret).forEach(([k, n]) => out.push('Users changed type ' + k + ' ' + n + ' times.'));
  if (nbR >= 2) out.push('Users deleted ' + nbR + ' neighbour buildings: list only separate buildings outside the subject roof.');
  return out.join('\n').slice(0, 900); }
