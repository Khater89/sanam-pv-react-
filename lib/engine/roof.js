/* Sanam PV — roof / site geometry, panel layout, near shading (PVsyst-style) and steel structure.
   Coordinates: metres, x = East, y = North, z = up, origin = site lat/lon. Heights are above OUR roof surface.
   Azimuth convention = PVsyst: from South, West positive, East negative.

   Near shading follows PVsyst's method:
   - beam shading factor table on a sun (azimuth × height) grid, from the 3D scene (PVsyst "Shading factor table"),
     interpolated hour by hour; circumsolar treated like beam;
   - diffuse shading factor = integral of the beam factor over the sky hemisphere, isotropic, weighted by the
     incidence on the plane (PVsyst "diffuse factor");
   - albedo factor (we use the diffuse factor for the ground part);
   - "linear" = shaded fraction of the module area; "according to strings" = fraction of strings touched by a shadow,
     weighted by the "fraction for electrical effect" (PVsyst default 100 %). */
import * as SL from './steel.js';
import { objMarks } from './objects.js';
import { fixKind, PILE } from './fixing.js';
const D2R = Math.PI / 180, R2D = 180 / Math.PI;

export const DEF_LAY = { azMode: 'edge', edge: 0, az: 0, orient: 'P', nr: 2, gapX: 0.02, gapY: 0.02, pitchMode: 'auto', pitch: '', h1: 0.5,
  setback: 0.8, fill: 'design', elec: 'linear', kEl: 100, span: 2.0, legPos: 0.2, tFrom: 10, tTo: 14,
  pRaf: 'C 41×41×2.5 مجلفن', pLeg: 'C 41×41×2.5 مجلفن', pRail: 'C 41×41×2 مجلفن', pBr: 'L 40×40×4 مجلفن', kgRaf: 2.4, kgLeg: 2.4, kgRail: 1.95, kgBr: 2.42 };
export function blankRoof() { return { v: 1, pts: [], hp: 1.0, bld: [], trees: [], lay: Object.assign({}, DEF_LAY), map: { on: 1 } }; }
export function parseRoof(s) { if (!s) return null; try { const r = typeof s === 'string' ? JSON.parse(s) : s; r.lay = Object.assign({}, DEF_LAY, r.lay || {}); if (!(+r.lay.gapX > 0)) r.lay.gapX = 0.02; if (!(+r.lay.gapY > 0)) r.lay.gapY = 0.02; /* 2 cm between modules (clamps and expansion) */ r.bld = r.bld || []; r.trees = r.trees || []; return r; } catch (e) { return null; } }

/* ---------- 2D helpers ---------- */
export function area(P) { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
export function inside(P, x, y) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j];
  if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
function segDist(x, y, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy; let t = L ? ((x - a[0]) * dx + (y - a[1]) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); }
function edgeDist(P, x, y) { let d = 1e9; for (let i = 0; i < P.length; i++) d = Math.min(d, segDist(x, y, P[i], P[(i + 1) % P.length])); return d; }
/* speed (big plants): a grid in world coordinates (1 m cells); a cell whose centre is far enough from every edge, object and tree passes every placement
   check for any point in it (exact: its points are within r of the centre), so the full test only runs near edges and objects */
function sureGrid(P, sb, Z, blk, trees) { const xs = P.map(p => p[0]), ys = P.map(p => p[1]), gx0 = Math.min(...xs), gy0 = Math.min(...ys); let gc = 1;
  while (((Math.max(...xs) - gx0) / gc + 1) * ((Math.max(...ys) - gy0) / gc + 1) > 2e7) gc *= 2;
  const gW = Math.floor((Math.max(...xs) - gx0) / gc) + 1, gH = Math.floor((Math.max(...ys) - gy0) / gc) + 1, gS = new Int8Array(gW * gH), gr = gc * Math.SQRT1_2 + 1e-6;
  return (x, y) => { const i = Math.floor((x - gx0) / gc), j = Math.floor((y - gy0) / gc); if (i < 0 || j < 0 || i >= gW || j >= gH) return false; const q = j * gW + i; if (gS[q]) return gS[q] === 1;
    const cx = gx0 + (i + 0.5) * gc, cy = gy0 + (j + 0.5) * gc; let r = inside(P, cx, cy) && edgeDist(P, cx, cy) >= Math.max(sb + 0.01, 0) + gr && (!Z || (inside(Z, cx, cy) && edgeDist(Z, cx, cy) >= gr));
    if (r) for (const B of blk) if (inside(B.q, cx, cy) || edgeDist(B.q, cx, cy) < 0.3 + gr) { r = false; break; }
    if (r) for (const t of trees) if (Math.hypot(cx - t.x, cy - t.y) < (+t.r || 0) + 0.3 + gr) { r = false; break; }
    gS[q] = r ? 1 : 2; return r; }; }
export const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/* azimuth (PVsyst) of the facing direction normal to roof edge i, the side closest to South */
export function edgeAz(P, i) { const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1];
  const n1 = [dy, -dx], n2 = [-dy, dx], az = n => Math.atan2(-n[0], -n[1]) * R2D, a1 = az(n1), a2 = az(n2);
  return Math.abs(a1) <= Math.abs(a2) ? a1 : a2; }
/* the edge the rows line up with by default: the side whose facing direction is closest to south. Short cut corners (under a quarter of the longest side)
   don't count, and of two parallel sides the southern one is taken */
export function frontEdge(P) { if (!P || P.length < 3) return 0; const E = P.map((a, i) => { const b = P[(i + 1) % P.length]; return { i, l: len(a, b), z: Math.abs(edgeAz(P, i)), y: (a[1] + b[1]) / 2 }; }), mx = Math.max(...E.map(e => e.l));
  return E.filter(e => e.l >= mx / 4).sort((a, b) => Math.abs(a.z - b.z) > 0.5 ? a.z - b.z : a.y - b.y)[0].i; }
export function layAz(R) { const L = R.lay; if (L.azMode === 'south') return 0; if (L.azMode === 'edge' && R.pts.length > 2) return Math.round(edgeAz(R.pts, Math.min(L.edge || 0, R.pts.length - 1)) * 10) / 10; return +L.az || 0; }

/* frame: u along the rows, f = facing direction (horizontal) */
export function frame(azDeg) { const a = azDeg * D2R; return { u: [Math.cos(a), -Math.sin(a)], f: [-Math.sin(a), -Math.cos(a)] }; }
const toF = (F, p) => [p[0] * F.u[0] + p[1] * F.u[1], p[0] * F.f[0] + p[1] * F.f[1]];
export const toW = (F, U, V) => [U * F.u[0] + V * F.f[0], U * F.u[1] + V * F.f[1]];

/* sun position from solar time (for row pitch and sun path) */
export function sunSolar(lat, decl, hSolar) { const la = lat * D2R, d = decl * D2R, w = (hSolar - 12) * 15 * D2R;
  const se = Math.sin(la) * Math.sin(d) + Math.cos(la) * Math.cos(d) * Math.cos(w), el = Math.asin(se);
  const az = Math.atan2(Math.sin(w), Math.cos(w) * Math.sin(la) - Math.tan(d) * Math.cos(la)); return { el: el * R2D, az: az * R2D }; }
export const declOf = doy => 23.44 * Math.sin(2 * Math.PI * (284 + doy) / 365);

/* ---------- layout ---------- */
/* «عبّي فوق كل السطح» (lay.over): modules over the whole drawn outline and over everything on it — no distance from the parapet, objects, openings
   and trees don't stop a module (overClash lists what the structure can't clear). Only while the drawing drives the count, on the roof-wide plane or the ground rows */
export const isOver = L => !!(L && L.over && ((L.fill || 'design') !== 'design' || L.fitD) && +L.cs !== 1); // fitD: the design's own count, seated on the cover because the free area can't take it
/* lay.over = 2: the same whole-surface cover, but what stands higher than the structure is left open (lower the canopy and it opens around the objects); 1 = over everything, whatever its height */
const overAll = L => isOver(L) && +L.over !== 2;
const blkOf = R => overAll(R.lay) ? [] : (R.bld || []).filter(x => x.pts && x.pts.length > 2).map(x => ({ q: x.pts, h: x.kind === 'opening' ? 0 : x.block || x.kind === 'keepout' || x.kind === 'panels' ? 999 : x.ref === 'ground' ? 0 : +x.h || 0 }));
/* back to the normal fill: the structure returns to the height it had before */
export function overOff(L) { if (!L || !L.over) return; if (L.overH0 != null) L.h1 = L.overH0; delete L.over; delete L.overH0; delete L.fitD; }
/* segment p–q passes through the open rectangle u0..u1 × v0..v1 (Liang–Barsky) */
function segRect(p, q, u0, u1, v0, v1) { let a = 0, b = 1; const du = q[0] - p[0], dv = q[1] - p[1]; for (const [d, s] of [[-du, p[0] - u0], [du, u1 - p[0]], [-dv, p[1] - v0], [dv, v1 - p[1]]]) { if (Math.abs(d) < 1e-12) { if (s <= 0) return false; continue; } const t = s / d; if (d < 0) a = Math.max(a, t); else b = Math.min(b, t); if (a >= b) return false; } return true; }
/* what is under the modules of an «over everything» layout: for each object / tree, the front-edge height that clears it (null = nothing to clear) */
export function overClash(R, Y, whole /* measure at the module's own front edge */) { if (!Y || !Y.n) return []; const F = Y.F, cb = Math.cos(Y.b), sn = Math.sin(Y.b), g = (Y.S - Y.nr * Y.mS) / Math.max(1, Y.nr - 1), CLR = 0.2, out = [];
  const things = (R.bld || []).filter(b => b.pts && b.pts.length > 2 && b.ref !== 'ground').map(b => ({ name: b.name || 'جسم', kind: b.kind, h: b.kind === 'opening' ? 0 : +b.h || 0, P: b.pts.map(p => toF(F, p)) }))
    .concat((R.trees || []).map(t => { const c = toF(F, [+t.x, +t.y]), q = +t.r || 0; return { name: 'شجرة', kind: 'tree', h: +t.h || 0, P: Array.from({ length: 12 }, (_, i) => [c[0] + q * Math.cos(i * Math.PI / 6), c[1] + q * Math.sin(i * Math.PI / 6)]) }; }));
  things.forEach(o => { const u0 = Math.min(...o.P.map(p => p[0])), u1 = Math.max(...o.P.map(p => p[0])), v0 = Math.min(...o.P.map(p => p[1])), v1 = Math.max(...o.P.map(p => p[1])); let n = 0, need = 0;
    Y.tables.forEach(t => t.mods.forEach(x => { const s0 = x.j * (Y.mS + (Y.nr > 1 ? g : 0)), a = t.vF - s0 * cb, b = a - Y.mS * cb; if (x.u1 <= u0 || x.u0 >= u1 || a <= v0 || b >= v1) return;
      const hit = o.P.some((p, i) => segRect(p, o.P[(i + 1) % o.P.length], x.u0, x.u1, b, a)) || inside(o.P, (x.u0 + x.u1) / 2, (a + b) / 2); // an edge of the object crosses the module, or the module lies wholly inside it
      if (!hit) return;
      n++; const sLow = whole ? s0 : Math.max(s0, (t.vF - v1) / Math.max(cb, 0.01)); need = Math.max(need, o.h + CLR - sLow * sn); })); // the lowest point of the module over the object
    if (n) out.push({ name: o.name, kind: o.kind, h: o.h, n, need: Math.max(0, need) }); });
  return out; }
/* the whole array moved as one rigid block (lay.shift = [dx, dy] world metres): the layout is made as usual, then every module moves by the
   same offset; a module that lands off the roof, inside the setback or on an object is dropped, so the block stays a block */
export function layout(R, o) { const Y = layoutA(R, o); if (Y && o) Y.gnd = !!o.gnd; return Y; } /* gnd: ground mount, for the steel and its foundations */
function layoutA(R, o) { const L = R.lay || {}, az1 = layAz(R), rig = L.az0 != null && L.azMode !== 'edge' && !o.regular && Math.abs(az1 - (+L.az0 || 0)) > 0.05;
  const Y = layout0(R, o, rig ? +L.az0 : null), sh = L.shift, hasSh = sh && (+sh[0] || +sh[1]); if (!Y || !Y.n || (!rig && !hasSh)) return Y;
  let d = [0, 0];
  // turning the table (±1°/±5°, south): the shape made along the building is kept and the whole block turns about its centre (steel, rows, strings with it)
  if (rig) { let a = [1e9, 1e9, -1e9, -1e9]; Y.tables.forEach(t => { a[0] = Math.min(a[0], t.u0); a[2] = Math.max(a[2], t.u1); a[1] = Math.min(a[1], t.vF - Y.D); a[3] = Math.max(a[3], t.vF); });
    const c0 = [(a[0] + a[2]) / 2, (a[1] + a[3]) / 2], F1 = frame(az1), c1 = toF(F1, toW(Y.F, c0[0], c0[1])); d = [c1[0] - c0[0], c1[1] - c0[1]]; Y.F = F1; Y.az = az1; Y.turned = Math.round((az1 - +L.az0) * 10) / 10; }
  const F = Y.F, P = R.pts, sb = isOver(L) ? 0 : +L.setback || 0, cb = Math.cos(Y.b), sn = Math.sin(Y.b), CLR = 0.2, g = (Y.S - Y.nr * Y.mS) / Math.max(1, Y.nr - 1);
  const blk = blkOf(R), trees = overAll(L) ? [] : R.trees || [];
  const Z = R.zone && R.zone.length > 2 ? R.zone : null; // allowed zone (a shop in a mall): modules only inside it
  const sure = sureGrid(P, sb, Z, blk, trees);
  const ok = (U, V, z) => { const w = toW(F, U, V); if (sure(w[0], w[1])) return true; if (!inside(P, w[0], w[1]) || edgeDist(P, w[0], w[1]) < sb - 0.01 || (Z && !inside(Z, w[0], w[1]))) return false;
    for (const B of blk) if (B.h + CLR > z && (inside(B.q, w[0], w[1]) || edgeDist(B.q, w[0], w[1]) < 0.3)) return false;
    for (const t of trees) if ((+t.h || 0) + CLR > z && Math.hypot(w[0] - t.x, w[1] - t.y) < (+t.r || 0) + 0.3) return false; return true; };
  const fit = (t, x, e) => { const s0 = x.j * (Y.mS + (Y.nr > 1 ? g : 0)), s1 = s0 + Y.mS, vF = t.vF + e[1], v0 = vF - s0 * cb, v1 = vF - s1 * cb, z0 = Y.h1 + s0 * sn, z1 = Y.h1 + s1 * sn, u0 = x.u0 + e[0], u1 = x.u1 + e[0];
    return ok(u0, v0, z0) && ok(u1, v0, z0) && ok(u0, v1, z1) && ok(u1, v1, z1) && ok((u0 + u1) / 2, (v0 + v1) / 2, (z0 + z1) / 2); };
  // a column of the table is kept only whole, and each table keeps its longest unbroken run of columns: the block stays a clean rectangle
  const runs = e => { let k = 0; const keep = new Set(); if (Y.plane) { for (const t of Y.tables) for (const x of t.mods) if (fit(t, x, e)) { keep.add(x); k++; } return { k, keep }; } // a canopy over the roof: each position on its own
    for (const t of Y.tables) { const cols = []; t.mods.forEach(x => { const c = cols.length && Math.abs(cols[cols.length - 1].u - x.u0) < 0.01 ? cols[cols.length - 1] : (cols.push({ u: x.u0, m: [], ok: true }), cols[cols.length - 1]); c.m.push(x); if (c.ok && !fit(t, x, e)) c.ok = false; });
      let bs = 0, bl = 0, bn = 0; for (let i = 0; i < cols.length; i++) { if (!cols[i].ok) continue; let j = i, nn = 0; while (j < cols.length && cols[j].ok) nn += cols[j++].m.length; if (nn > bn) { bn = nn; bs = i; bl = j - i; } i = j; }
      for (let i = bs; i < bs + bl; i++) cols[i].m.forEach(x => keep.add(x)); k += bn; } return { k, keep }; };
  let kept = null;
  // the turned block no longer fits where it was (a corner off the roof or on an object): slide it to the nearest spot where the whole block fits,
  // or, where it can't fit whole anywhere near, to the spot that keeps the most whole columns
  if (rig) { let r0 = runs(d); if (r0.k < Y.n) { let best = { e: d, r: r0, q: 0 };
      for (let r = 1; r <= 24 && best.r.k < Y.n; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        const e = [d[0] + i * 0.25, d[1] + j * 0.25], q = Math.hypot(i, j), rr = runs(e); if (rr.k > best.r.k || (rr.k === best.r.k && q < best.q)) best = { e, r: rr, q }; }
      d = best.e; r0 = best.r; if (r0.k < Y.n) Y.turnDrop = Y.n - r0.k; } if (!hasSh) kept = r0.keep; }
  if (hasSh) { const s2 = toF(F, [+sh[0] || 0, +sh[1] || 0]); d = [d[0] + s2[0], d[1] + s2[1]]; }
  const n0 = Y.n; let m = 0; Y.tables.forEach(t => { const keep = t.mods.filter(x => kept ? kept.has(x) : fit(t, x, d)); t.u0 += d[0]; t.u1 += d[0]; t.vF += d[1];
    t.mods = keep.map(x => Object.assign({}, x, { u0: x.u0 + d[0], u1: x.u1 + d[0] })); t.mods.forEach(x => { x.idx = m++; }); (t.ghost || []).forEach(x => { x.u0 += d[0]; x.u1 += d[0]; }); });
  (Y.ghost || []).forEach(x => { x.u0 += d[0]; x.u1 += d[0]; x.vF += d[1]; });
  // the design behind the moved block may use fewer (equal strings): keep the first nUse modules, hide the rest
  const mFit = m, nU = +L.nUse || 0; if (nU > 0 && m > nU) { let k = 0; Y.tables.forEach(t => { t.mods = t.mods.filter(() => k++ < nU); }); m = nU; }
  if (Y.nsT) { let k = 0; Y.tables.forEach(t => { t.mods = t.mods.slice(0, Math.floor(t.mods.length / Y.nsT) * Y.nsT); t.mods.forEach(x => { x.idx = k++; }); }); m = k; } // clipped tables keep whole strings only
  Y.tables = Y.tables.filter(t => t.mods.length); if (Y.nsT) Y.tables.forEach(t => { t.s0 = Math.floor(t.mods[0].idx / Y.nsT) + 1; t.s1 = Math.floor(t.mods[t.mods.length - 1].idx / Y.nsT) + 1; }); Y.n = m; Y.n0 = n0; Y.shiftDrop = Math.max(0, n0 - mFit); Y.shiftCut = Y.tables.length ? 0 : 1; if (Y.kWp != null && o.Pmax) Y.kWp = m * o.Pmax / 1000; return Y; }
function layout0(R, o, azF) { // o: { tilt, L (module long side m), W (short side), nTarget, lat }
  const L = R.lay, P = R.pts; if (!P || P.length < 3 || !o.L || !o.W) return null;
  const az = azF != null ? azF : layAz(R), F = frame(az), b = (o.tilt || 0) * D2R;
  const mS = L.orient === 'L' ? o.W : o.L, mU = L.orient === 'L' ? o.L : o.W, nr = Math.max(1, +L.nr || 1), mS0 = mS, mU0 = mU;
  const S = nr * mS + (nr - 1) * (+L.gapY || 0), D = S * Math.cos(b), H = S * Math.sin(b), h1 = +L.h1 || 0, cw = mU + (+L.gapX || 0);
  // pitch: shade-free between tFrom and tTo (solar time) on 21 December
  let pitch = +L.pitch, gapMin = 0, lim = null;
  { const dec = declOf(355); for (let t = +L.tFrom || 10; t <= (+L.tTo || 14) + 1e-9; t += 0.25) { // the shade-free gap is always worked out, so a pitch typed by hand can be checked against it
      const s = sunSolar(o.lat || 32, dec, t); if (s.el <= 1) continue; const g = H * Math.cos((s.az - az) * D2R) / Math.tan(s.el * D2R); if (g > gapMin) { gapMin = g; lim = s; } } }
  const pitchAuto = Math.max(D + gapMin, D + 0.05); if (L.pitchMode !== 'manual' || !pitch) pitch = D + gapMin;
  pitch = Math.max(pitch, D + 0.05);
  const PF = P.map(p => toF(F, p)), Us = PF.map(p => p[0]), Vs = PF.map(p => p[1]);
  const uMin = Math.min(...Us), uMax = Math.max(...Us), vMax = Math.max(...Vs), vMin = Math.min(...Vs), over = isOver(L), sb = over ? 0 : +L.setback || 0;
  // an object blocks a module only if it reaches the module's underside (+ clearance): raising the structure lets modules pass over low objects
  const CLR = 0.2, blk = blkOf(R), trees = overAll(L) ? [] : R.trees || [];
  const Z = R.zone && R.zone.length > 2 ? R.zone : null; // allowed zone (a shop in a mall): modules only inside it
  const sure = sureGrid(P, sb, Z, blk, trees);
  const ok = (U, V, z) => { const w = toW(F, U, V); if (sure(w[0], w[1])) return true; if (!inside(P, w[0], w[1]) || edgeDist(P, w[0], w[1]) < sb - 0.01 || (Z && !inside(Z, w[0], w[1]))) return false; z = z == null ? h1 : z;
    for (const B of blk) if (B.h + CLR > z && (inside(B.q, w[0], w[1]) || edgeDist(B.q, w[0], w[1]) < 0.3)) return false;
    for (const t of trees) if ((+t.h || 0) + CLR > z && Math.hypot(w[0] - t.x, w[1] - t.y) < (+t.r || 0) + 0.3) return false; return true; };
  const off = new Set(L.off || []), key = (u0, vF, j) => Math.round(u0 * 10) + ':' + Math.round(vF * 10) + ':' + j;
  const capN = +o.capN > 0 ? +o.capN : 0, // grid-tied: never more modules than the EMRC allows (fill max and the counter stop there)
    target0 = L.fill === 'max' ? 1e9 : L.fill === 'count' ? Math.max(0, Math.round(+L.nMan || 0)) : !o.nTarget ? 1e9 : o.nTarget, target = capN && target0 > capN ? capN : target0, capped = capN && target0 > capN, tables = []; let n = 0, row = 0, nOff = 0;
  // single structure (domestic / rooftop): all modules on ONE table. Fixed count → the fewest modules up the slope that fits, frontmost, centred;
  // fill = max (or a count bigger than fits) → the biggest single table the roof takes. Raising the structure lets the table pass over low objects, so it grows.
  if (o.single && (L.fill !== 'count' || L.cs || target >= 1e9)) {
    const PP = L.pos && L.pos.length === 2 ? toF(F, L.pos) : null; // a spot the user dragged the table to (world x, y): the table goes to the nearest place it fits
    const scan = (want) => { let best = null; // want: number of modules, or 0 = as many as fit
      for (const flip of [false, true]) { const mS = flip ? mU0 : mS0, mU = flip ? mS0 : mU0, cw = mU + (+L.gapX || 0);
        for (let k = flip ? 1 : nr; k <= 6; k++) { const S1 = k * mS + (k - 1) * (+L.gapY || 0), D1 = S1 * Math.cos(b), H1 = S1 * Math.sin(b), cols = want ? Math.ceil(want / k) : 0;
          if (want && best) break;
          for (let vF = vMax - sb - 0.05; vF - D1 >= vMin + sb - 0.01; vF -= 0.25) {
            const okc = []; for (let u0 = uMin + sb + 0.05; u0 + mU <= uMax - sb + 0.01; u0 += cw) { const u1 = u0 + mU; let g = ok(u0, vF, h1) && ok(u1, vF, h1) && ok(u0, vF - D1, h1 + H1) && ok(u1, vF - D1, h1 + H1);
              for (let q = 1; g && q < 4; q++) g = ok(u0, vF - D1 * q / 4, h1 + H1 * q / 4) && ok(u1, vF - D1 * q / 4, h1 + H1 * q / 4); okc.push({ u0, u1, g }); }
            if (want && PP) { let a = -1; okc.forEach((c, i) => { if (c.g) { if (a < 0) a = i; if (i - a + 1 >= cols) { const st = i - cols + 1, cu = (okc[st].u0 + c.u1) / 2, d = Math.hypot(cu - PP[0], vF - D1 / 2 - PP[1]); if (!best || d < best.d) best = { flip, k, mS, mU, cw, S1, D1, H1, vF, okc, st, cols, m: want, d }; } } else a = -1; }); }
            else if (want) { let pk = null, a = -1; okc.forEach((c, i) => { if (c.g) { if (a < 0) a = i; if (i - a + 1 >= cols) { const mid = (okc.length - 1) / 2, st = i - cols + 1, d = Math.abs(st + (cols - 1) / 2 - mid); if (!pk || d < pk.d) pk = { st, d }; } } else a = -1; });
              if (pk) { best = { flip, k, mS, mU, cw, S1, D1, H1, vF, okc, st: pk.st, cols, m: want }; break; } }
            else { let a = -1; okc.forEach((c, i) => { if (c.g) { if (a < 0) a = i; const len = i - a + 1, m = len * k; if (!best || m > best.m + 0.5) best = { flip, k, mS, mU, cw, S1, D1, H1, vF, okc, st: a, cols: len, m }; } else a = -1; }); } }
          if (want && best) break; } if (want && best) break; }
      return best; };
    // one tilted plane over the whole roof (one raised structure): every module position on the plane is checked on its own, so the plane skips only
    // the spots where an object reaches it (or an opening/keep-out) — raise the structure and it passes over more objects
    /* pack = the rows of the plane are filled one by one: a row whose own best start gives more modules than the common column grid slides along its purlins,
       so slanted edges and notches waste less. Off = one column grid for the whole roof (straight lines both ways) */
    const plane = pack => { let best = null; const V = pack ? PF.map(p => ({ p, h: 1e9, d: Math.max(0, sb - 0.01) })).concat(...blk.map(B => B.q.map(q => ({ p: toF(F, q), h: B.h, d: 0.3 })))) : [];
      const free = (u0, u1, v0, v1, z) => !V.some(q => q.h + CLR > z && Math.hypot(Math.max(u0 - q.p[0], 0, q.p[0] - u1), Math.max(v1 - q.p[1], 0, q.p[1] - v0)) < q.d + (q.d ? 0 : 1e-9) && (q.d || (q.p[0] > u0 + 0.01 && q.p[0] < u1 - 0.01 && q.p[1] > v1 + 0.01 && q.p[1] < v0 - 0.01))); // no corner of the outline or of an object under the module or too close to it
      for (const flip of [false, true]) { const mS = flip ? mU0 : mS0, mU = flip ? mS0 : mU0, cw = mU + (+L.gapX || 0), st = mS + (+L.gapY || 0), dv = st * Math.cos(b), dz = st * Math.sin(b), d1 = mS * Math.cos(b), z1 = mS * Math.sin(b), uA = uMin + sb + 0.05;
        const at = (u0, v0, za) => { const u1 = u0 + mU, v1 = v0 - d1, zb = za + z1, um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
          return ok(u0, v0, za) && ok(u1, v0, za) && ok(u0, v1, zb) && ok(u1, v1, zb) && ok(um, vm, (za + zb) / 2) && (!pack || (ok(um, v0, za) && ok(um, v1, zb) && ok(u0, vm, (za + zb) / 2) && ok(u1, vm, (za + zb) / 2) && free(u0, u1, v0, v1, za))); };
        for (let vF = vMax - sb - 0.05; vF > vMax - sb - 0.05 - dv && vF - d1 >= vMin + sb - 0.01; vF -= 0.2) {
          const k = Math.max(1, Math.floor((vF - d1 - (vMin + sb) + 0.01) / dv) + 1); // the plane runs over the whole roof depth (a canopy)
          const own = []; if (pack) for (let j = 0; j < k; j++) { const q = []; for (let u0 = uA; u0 + mU <= uMax - sb + 0.01;) { if (at(u0, vF - j * dv, h1 + j * dz)) { q.push(u0); u0 += cw; } else u0 += 0.05; } own.push(q); }
          for (let du = 0; du < cw - 0.001; du += 0.2) { const rows = Array.from({ length: k }, () => []); let m = 0;
            for (let u0 = uA + du; u0 + mU <= uMax - sb + 0.01; u0 += cw) for (let j = 0; j < k; j++) if (at(u0, vF - j * dv, h1 + j * dz)) rows[j].push(u0);
            for (let j = 0; j < k; j++) { if (pack && own[j].length > rows[j].length) rows[j] = own[j]; m += rows[j].length; }
            if (!best || m > best.m) best = { flip, mS, mU, cw, k, vF, uA: uA + du, nc: Math.floor((uMax - sb + 0.01 - mU - uA - du) / cw + 1e-9) + 1, rows, m, dv, dz }; } } }
      return best; };
    let B = target < 1e9 && (+L.cs !== 2 || capped) ? scan(target) : null; // the EMRC cap on a full-roof fill: a neat compact table, not a staircase over the plane // cs 2 = counter on the roof-wide plane (+/− add or remove one position at a time)
    if (B && B.m > 0) { const t = { row: 0, vF: B.vF, u0: B.okc[B.st].u0, cols: B.cols, mods: [], ghost: [] }; let m = 0, slot = 0;
      for (let c = 0; c < B.cols; c++) { const col = B.okc[B.st + c], kk = Math.min(B.k, target - slot); for (let j = 0; j < kk; j++) { const ky = key(col.u0, B.vF, j); if (off.has(ky)) { nOff++; t.ghost.push({ u0: col.u0, u1: col.u1, j, key: ky }); } else t.mods.push({ u0: col.u0, u1: col.u1, j, idx: m++, key: ky }); } slot += kk; t.u1 = col.u1; }
      t.id = 1; t.len = t.u1 - t.u0;
      return { az, F, tilt: o.tilt || 0, b, S: B.S1, D: B.D1, H: B.H1, h1, pitch: B.D1, gapMin: 0, lim: null, mS: B.mS, mU: B.mU, nr: B.k, cw: B.cw, tables: [t], n: m, nOff, rows: 1, gcr: 1, ghost: t.ghost.map(g => Object.assign({ vF: t.vF }, g)), single: true, flipped: B.flip,
        cap: 0, gridCapN: capped ? capN : 0, areaRoof: Math.abs(area(P)), kWp: o.Pmax ? m * o.Pmax / 1000 : null }; }
    const Pl = plane(over);
    if (Pl && Pl.m > 0) { // fixed count bigger than a compact table: the first N positions, front rows first, centred
      const all = []; Pl.rows.forEach((q, j) => q.forEach(u0 => all.push({ c: { u0, u1: u0 + Pl.mU }, ci: Math.round((u0 - Pl.uA) / Pl.cw), j })));
      const mid = (Pl.nc - 1) / 2, cap = all.length, want = target >= 1e9 ? cap : Math.min(cap, target);
      all.sort((x, y) => x.j - y.j || Math.abs(x.ci - mid) - Math.abs(y.ci - mid)); const use = all.slice(0, want);
      const used = use.map(x => x.ci), c0 = Math.min(...used), c1 = Math.max(...used), kUsed = Math.max(...use.map(x => x.j)) + 1;
      const t = { row: 0, vF: Pl.vF, u0: Math.min(...use.map(x => x.c.u0)), u1: Math.max(...use.map(x => x.c.u1)), cols: c1 - c0 + 1, mods: [], ghost: [] }; let m = 0;
      use.sort((x, y) => x.ci - y.ci || x.j - y.j || x.c.u0 - y.c.u0).forEach(x => { const ky = key(x.c.u0, Pl.vF, x.j); if (off.has(ky)) { nOff++; t.ghost.push({ u0: x.c.u0, u1: x.c.u1, j: x.j, key: ky }); } else t.mods.push({ u0: x.c.u0, u1: x.c.u1, j: x.j, idx: m++, key: ky }); });
      t.id = 1; t.len = t.u1 - t.u0; const S1 = kUsed * Pl.mS + (kUsed - 1) * (+L.gapY || 0);
      return { az, F, tilt: o.tilt || 0, b, S: S1, D: S1 * Math.cos(b), H: S1 * Math.sin(b), h1, pitch: S1 * Math.cos(b), gapMin: 0, lim: null, mS: Pl.mS, mU: Pl.mU, nr: kUsed, cw: Pl.cw, tables: [t], n: m, nOff, rows: 1, gcr: 1,
        ghost: t.ghost.map(g => Object.assign({ vF: t.vF }, g)), single: true, plane: true, over, flipped: Pl.flip, cap: target < 1e9 && target > cap ? cap : 0, gridCapN: capped ? capN : 0, areaRoof: Math.abs(area(P)), kWp: o.Pmax ? m * o.Pmax / 1000 : null }; } }
  // each row slides (10 cm steps, within one pitch) to where most modules fit, so slanted edges and objects waste less space; the next row keeps the shade-free pitch
  // maintenance roads (utility plants): bands across the rows, rd m wide every rdE m along the rows; no module sits on them
  /* ground / plant: physical tables that hold whole strings only (a string never jumps to another table). Table = a multiple of lcm(ns, nr) modules,
     up to ~tabMax m long (40 m, a usual fixed-tilt table); a short table at a row end or a road keeps only its whole strings */
  const nsT = o.regular && o.ns > 1 ? Math.round(o.ns) : 0, gcd = (a, c) => c ? gcd(c, a % c) : a, baseC = nsT ? nsT / gcd(nsT, nr) : 0,
    tabC = nsT ? baseC * Math.max(1, Math.floor((+o.tabMax || 40) / (baseC * cw) + 1e-9)) : 0;
  const rd = +L.road || 0, rdE0 = +L.roadEvery || 0, roads = []; let rdE = rdE0;
  /* with whole-string tables the roads fall between tables: road period = (k tables + g columns) × column pitch, so no table is cut short by a road */
  if (nsT && rd > 0 && rdE0 > 0) { const N = tabC * Math.max(1, Math.round(rdE0 / (tabC * cw))), g = Math.ceil((rd + 0.12) / cw); rdE = (N + g) * cw - rd - 0.01; }
  if (rd > 0 && rdE > 0) for (let u = uMin + sb + rdE; u + rd < uMax - sb; u += rdE + rd) roads.push([u, u + rd]);
  const onRoad = (a, c) => roads.some(r => c > r[0] - 0.05 && a < r[1] + 0.05), rdRows = Math.max(0, Math.round(+L.roadRows || 0));
  const colsAt = vF => { const cols = []; for (let u0 = uMin + sb + 0.05; u0 + mU <= uMax - sb + 0.01; u0 += cw) { const u1 = u0 + mU;
      if (onRoad(u0, u1)) { cols.push({ u0, u1, ok: false }); continue; }
      cols.push({ u0, u1, ok: ok(u0, vF, h1) && ok(u1, vF, h1) && ok(u0, vF - D, h1 + H) && ok(u1, vF - D, h1 + H) && ok((u0 + u1) / 2, vF - D / 2, h1 + H / 2) && ok(u0, vF - D / 2, h1 + H / 2) && ok(u1, vF - D / 2, h1 + H / 2) }); } return cols; };
  const tgt = nsT && target < 1e9 ? Math.floor(target / nsT) * nsT : target;
  for (let vS = vMax - sb - 0.05; vS - D >= vMin + sb - 0.01 && n < tgt; row++) {
    // slide only as far as needed: the first spot within ~5 % of the best row, so a row never slides almost a whole pitch and pushes the next row off the roof
    let vF = vS, cols = null, best = -1; const cand = []; for (let v = vS; v > vS - pitch + 0.001 && v - D >= vMin + sb - 0.01; v -= 0.1) { const c = colsAt(v), k = c.filter(x => x.ok).length; cand.push({ v, c, k }); if (k > best) best = k; }
    { const need = o.regular ? Math.max(1, Math.ceil(best * 0.6)) : best - Math.max(1, Math.floor(best * 0.05)), q = cand.find(x => x.k >= need && x.k > 0) || cand.find(x => x.k === best); if (q) { vF = q.v; cols = q.c; best = q.k; } }
    if (!cols || best <= 0) { vS -= pitch; continue; } vS = vF - pitch; if (rd > 0 && rdRows > 0 && (row + 1) % rdRows === 0) vS -= rd; // a road along the rows every rdRows rows
    const runs = []; let cur = null; cols.forEach((c, i) => { if (c.ok) { if (!cur) runs.push(cur = { a: i, b: i }); else cur.b = i; } else cur = null; });
    const cap = runs.reduce((x, r) => x + (r.b - r.a + 1), 0) * nr; let pick = null;
    if (n + cap > tgt) { const need = Math.ceil((tgt - n) / nr), mid = (cols.length - 1) / 2; // partial row: centre it
      runs.filter(r => r.b - r.a + 1 >= need).sort((x, y) => Math.abs((x.a + x.b) / 2 - mid) - Math.abs((y.a + y.b) / 2 - mid)).slice(0, 1).forEach(r => {
        const c0 = Math.round((r.a + r.b + 1 - need) / 2); pick = { a: Math.max(r.a, Math.min(r.b - need + 1, c0)), n: need }; }); }
    const use = i => !pick || (i >= pick.a && i < pick.a + pick.n);
    let run = null; const flush = () => { if (run && run.cols > 0 && nsT) { /* keep whole strings only; the order inside a table is row by row (serpentine) so each string runs along its module row */
          const M = run.mods.slice().sort((a, c) => a.j - c.j || (a.j % 2 ? c.u0 - a.u0 : a.u0 - c.u0)), keep = Math.floor(M.length / nsT) * nsT; n -= M.length - keep;
          run.mods = M.slice(0, keep); if (keep) { run.u0 = Math.min(...run.mods.map(x => x.u0)); run.u1 = Math.max(...run.mods.map(x => x.u1)); run.cols = new Set(run.mods.map(x => Math.round(x.u0 * 100))).size; } }
        if (run && run.cols > 0 && (!nsT || run.mods.length)) tables.push(run); run = null; };
    cols.forEach((c, i) => { if (n >= tgt) return; if (!c.ok || !use(i)) { flush(); return; }
      if (run && tabC && run.cols >= tabC) flush(); if (!run) run = { row, vF, u0: c.u0, cols: 0, mods: [], ghost: [] };
      const k = Math.min(nr, tgt - n); for (let j = 0; j < k; j++) { const ky = key(c.u0, vF, j); if (off.has(ky)) { nOff++; run.ghost.push({ u0: c.u0, u1: c.u1, j, key: ky }); } else run.mods.push({ u0: c.u0, u1: c.u1, j, idx: n++, key: ky }); } run.cols++; run.u1 = c.u1; });
    flush(); }
  const ghost = []; tables.forEach(t => t.ghost.forEach(g => ghost.push(Object.assign({ vF: t.vF }, g))));
  for (let i = tables.length - 1; i >= 0; i--) if (!tables[i].mods.length) tables.splice(i, 1);
  /* serpentine numbering: row 1 left → right, row 2 right → left, … so a string that runs past the end of a row continues on the next row at the same end
     (one pitch away), not ~a whole row back at the other end. Strings are consecutive module numbers (string k = modules k·ns … k·ns + ns − 1). */
  { const byRow = new Map(); tables.forEach(t => { if (!byRow.has(t.row)) byRow.set(t.row, []); byRow.get(t.row).push(t); }); const out = []; let ri = 0, k = 0;
    [...byRow.keys()].sort((a, b) => a - b).forEach(r => { const ts = byRow.get(r).sort((a, b) => a.u0 - b.u0); if (ri++ % 2) { ts.reverse(); if (!nsT) ts.forEach(t => t.mods.sort((a, b) => b.u0 - a.u0 || a.j - b.j)); } if (nsT) { const rv = (ri - 1) % 2; ts.forEach(t => t.mods.sort((a, b) => a.j - b.j || ((a.j % 2) ^ rv ? b.u0 - a.u0 : a.u0 - b.u0))); } out.push(...ts); });
    out.forEach(t => t.mods.forEach(x => { x.idx = k++; })); tables.length = 0; tables.push(...out); }
  tables.forEach((t, i) => { t.id = i + 1; t.len = t.u1 - t.u0; if (nsT && t.mods.length) { t.s0 = Math.floor(t.mods[0].idx / nsT) + 1; t.s1 = Math.floor(t.mods[t.mods.length - 1].idx / nsT) + 1; } });
  return { az, F, tilt: o.tilt || 0, b, S, D, H, h1, pitch, pitchAuto, gapMin, lim, tF: +L.tFrom || 10, tT: +L.tTo || 14, mS, mU, nr, cw, tables, n, nOff, rows: row, gcr: S / pitch, ghost, roads, roadW: rd, nsT, tabC, vSpan: [vMin + sb, vMax - sb], over, singleFail: !!o.single && target < 1e9,
    gridCapN: capped ? capN : 0, areaRoof: Math.abs(area(P)), kWp: o.Pmax ? n * o.Pmax / 1000 : null };
}

/* ---------- near shading ---------- */
export const SH_AZ = []; for (let a = -180; a <= 180; a += 10) SH_AZ.push(a);
export const SH_EL = [1, 3, 6, 10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 90];
function sceneOf(R, Y) { const F = Y.F, walls = [], trees = [], hp = +R.hp || 0;
  if (hp > 0) R.pts.forEach((p, i) => { const q = R.pts[(i + 1) % R.pts.length]; walls.push({ a: toF(F, p), b: toF(F, q), z1: hp }); });
  (R.bld || []).forEach(B => { if (!B.pts || B.pts.length < 3 || !(+B.h > 0)) return; B.pts.forEach((p, i) => { walls.push({ a: toF(F, p), b: toF(F, B.pts[(i + 1) % B.pts.length]), z1: +B.h }); }); });
  (R.trees || []).forEach(t => { if (!(+t.h > 0)) return; trees.push({ c: toF(F, [+t.x, +t.y]), r: +t.r || 1, z0: (+t.h) * 0.3, z1: +t.h, opq: 1 - Math.min(1, Math.max(0, (+t.tr || 0) / 100)) }); });
  const tabs = Y.tables.map(t => ({ u0: t.u0, u1: t.u1, vF: t.vF, vB: t.vF - Y.D, h1: Y.h1, tb: Math.tan(Y.b) }));
  /* big plants: tables in a 2D grid of cells, so a ray only tests the tables it passes over (was every table for every point and sun direction) */
  let grid = null; if (tabs.length > 40) { const cs = 8, m = new Map(); let zTop = 0;
    tabs.forEach((t, k) => { zTop = Math.max(zTop, t.h1 + (t.vF - t.vB) * t.tb); for (let i = Math.floor(t.u0 / cs); i <= Math.floor(t.u1 / cs); i++) for (let j = Math.floor(t.vB / cs); j <= Math.floor(t.vF / cs); j++) { const key = i * 100003 + j; let a = m.get(key); if (!a) m.set(key, a = []); a.push(k); } });
    grid = { cs, m, zTop, stamp: new Uint32Array(tabs.length), gen: 0 }; }
  return { walls, trees, tabs, grid }; }
function tabsOnRay(sc, p, d) { const G = sc.grid, [dU, dV, dz] = d; if (dz <= 1e-9) return null; const reach = (G.zTop - p.z) / dz; if (reach <= 0) return [];
  const h = Math.hypot(dU, dV), step = h > 1e-9 ? G.cs / 4 / h : reach, out = []; G.gen++; if (G.gen > 4e9) { G.stamp.fill(0); G.gen = 1; }
  for (let tt = 0; tt <= reach + step; tt += step) { const a = G.m.get(Math.floor((p.U + tt * dU) / G.cs) * 100003 + Math.floor((p.V + tt * dV) / G.cs)); if (!a) continue;
    for (const k of a) if (G.stamp[k] !== G.gen) { G.stamp[k] = G.gen; out.push(k); } if (h <= 1e-9) break; }
  return out; }
function pointsOf(Y, per) { const pts = [], cb = Math.cos(Y.b), sb = Math.sin(Y.b), g = (Y.S - Y.nr * Y.mS) / Math.max(1, Y.nr - 1);
  const fr = per >= 4 ? [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]] : per >= 2 ? [[0.5, 0.25], [0.5, 0.75]] : [[0.5, 0.5]];
  Y.tables.forEach((t, ti) => t.mods.forEach(m => { fr.forEach(([fu, fs]) => { const sd = m.j * (Y.mS + (Y.nr > 1 ? g : 0)) + fs * Y.mS;
    pts.push({ t: ti, m: m.idx, U: m.u0 + fu * (m.u1 - m.u0), V: t.vF - sd * cb, z: Y.h1 + sd * sb + 0.02 }); }); }));
  return pts; }
/* big plants: every n-th point is enough for the shade fractions (rows repeat); capped near 6000 points */
const sample = (pts, max) => { if (pts.length <= max) return pts; const f = max / pts.length; let x = 12345; /* fixed-seed random pick: a plain stride lines up with the table rows and biases the result */
  return pts.filter(() => { x = (x * 1103515245 + 12345) >>> 0; return (x >>> 8) / 16777216 < f; }); };
/* same, by whole strings, so the share of strings with a shaded module stays exact on the strings picked */
const sampleStr = (pts, max, ns) => { if (pts.length <= max) return pts; const f = max / pts.length, pick = new Map(); let x = 12345;
  return pts.filter(p => { const k = Math.floor(p.m / ns); let v = pick.get(k); if (v == null) { x = (x * 1103515245 + 12345) >>> 0; v = (x >>> 8) / 16777216 < f; pick.set(k, v); } return v; }); };
function hit(sc, p, d) { // returns opacity 0..1 of the first obstacle along direction d from point p
  let o = 0; const [dU, dV, dz] = d;
  const cand = sc.grid ? tabsOnRay(sc, p, d) : null, nT = cand ? cand.length : sc.tabs.length;
  for (let q = 0; q < nT; q++) { const k = cand ? cand[q] : q; if (k === p.t) continue; const t = sc.tabs[k], den = dz + dV * t.tb; if (Math.abs(den) < 1e-9) continue; const tt = (t.h1 + (t.vF - p.V) * t.tb - p.z) / den; if (tt <= 1e-4) continue;
    const U = p.U + tt * dU, V = p.V + tt * dV; if (U >= t.u0 && U <= t.u1 && V <= t.vF && V >= t.vB) return 1; }
  for (const w of sc.walls) { const ex = w.b[0] - w.a[0], ey = w.b[1] - w.a[1], den = dU * ey - dV * ex; if (Math.abs(den) < 1e-12) continue;
    const ax = w.a[0] - p.U, ay = w.a[1] - p.V, tt = (ax * ey - ay * ex) / den, s = (ax * dV - ay * dU) / den;
    if (tt > 1e-4 && s >= 0 && s <= 1 && p.z + tt * dz <= w.z1) return 1; }
  const h2 = dU * dU + dV * dV; if (h2 > 1e-12) for (const c of sc.trees) { const fx = p.U - c.c[0], fy = p.V - c.c[1], B = fx * dU + fy * dV, Cc = fx * fx + fy * fy - c.r * c.r, disc = B * B - h2 * Cc; if (disc < 0) continue;
    const s1 = (-B - Math.sqrt(disc)) / h2, s2 = (-B + Math.sqrt(disc)) / h2; if (s2 <= 0) continue; const za = p.z + Math.max(0, s1) * dz, zb = p.z + s2 * dz;
    if (za <= c.z1 && zb >= c.z0) o = Math.max(o, c.opq); }
  return o; }
function dirF(F, azDeg, elDeg) { const a = azDeg * D2R, e = elDeg * D2R, w = [-Math.sin(a) * Math.cos(e), -Math.cos(a) * Math.cos(e)];
  return [w[0] * F.u[0] + w[1] * F.u[1], w[0] * F.f[0] + w[1] * F.f[1], Math.sin(e)]; }

/* quick shade score of a layout: share of module points in shadow, averaged over the sun of 21 Dec / 21 Mar / 21 Jun, 8:00–16:00 solar,
   weighted by the sun's height (more sun → more weight). Used to compare spots for the table, not for the yield */
export function quickShade(R, Y, lat) { if (!Y || !Y.n) return 1; const sc = sceneOf(R, Y), pts = sample(pointsOf(Y, 1), 3000), F = Y.F; let s = 0, w = 0;
  for (const doy of [355, 80, 172]) { const dec = declOf(doy); for (let t = 8; t <= 16; t += 1) { const su = sunSolar(lat || 32, dec, t); if (su.el <= 3) continue; const d = dirF(F, su.az, su.el), k = Math.sin(su.el * D2R);
    let h = 0; for (const p of pts) h += hit(sc, p, d); s += k * h / pts.length; w += k; } }
  return w ? s / w : 0; }
export function shading(R, Y, o) { // o: { ns (modules per string) }
  if (!Y || !Y.n) return null; const t0 = Date.now(), sc = sceneOf(R, Y), per = Y.n <= 300 ? 4 : Y.n <= 1200 ? 2 : 1, ns = Math.max(1, o && o.ns || 1), pts = sampleStr(pointsOf(Y, per), 6000, ns), F = Y.F;
  const nStr = Math.ceil(Y.n / ns), seen = new Uint8Array(nStr); pts.forEach(p => { seen[Math.floor(p.m / ns)] = 1; });
  const evalDir = (az, el, wantStr) => { const d = dirF(F, az, el), mS = wantStr ? new Uint8Array(Y.n) : null; let s = 0;
    for (const p of pts) { const h = hit(sc, p, d); s += h; if (mS && h >= 0.5) mS[p.m] = 1; }
    let fs = 0; if (mS) { const st = new Uint8Array(nStr); for (let i = 0; i < Y.n; i++) if (mS[i]) st[Math.floor(i / ns)] = 1; let nS = 0; for (let i = 0; i < nStr; i++) if (seen[i]) { nS++; fs += st[i]; } fs /= nS || 1; } /* over the strings the sample reaches */
    return [s / pts.length, fs]; };
  const lin = [], str = []; SH_EL.forEach(el => { const a = [], b = []; SH_AZ.forEach(az => { const r = evalDir(az, el, true); a.push(r[0]); b.push(r[1]); }); lin.push(a); str.push(b); });
  // diffuse: isotropic sky seen by the tilted plane (PVsyst diffuse factor)
  const nrm = [0, Math.sin(Y.b), Math.cos(Y.b)]; let wS = 0, wSh = 0;
  for (let el = 5; el < 90; el += 10) for (let az = -170; az <= 180; az += 20) { const d = dirF(F, az, el), ci = d[0] * nrm[0] + d[1] * nrm[1] + d[2] * nrm[2]; if (ci <= 0) continue;
    const w = Math.cos(el * D2R) * ci; wS += w; wSh += w * evalDir(az, el, false)[0]; }
  const fd = wS ? wSh / wS : 0;
  return { tilt: Y.tilt, paz: Y.az, az: SH_AZ, el: SH_EL, lin, str, fd, fa: fd, elec: R.lay.elec, kEl: (+R.lay.kEl || 100) / 100, pts: pts.length, ms: Date.now() - t0 }; }

/* factor lookup for the hourly simulation; returns [linear fraction, strings fraction] */
export function shadeAt(T, azDeg, elDeg) { if (!T || elDeg <= 0) return [0, 0]; let a = ((azDeg + 180) % 360 + 360) % 360 - 180, e = Math.max(T.el[0], Math.min(90, elDeg));
  let i = Math.min(T.az.length - 2, Math.max(0, Math.floor((a + 180) / 10))), j = 0; while (j < T.el.length - 2 && e > T.el[j + 1]) j++;
  const ta = (a - T.az[i]) / (T.az[i + 1] - T.az[i]), te = (e - T.el[j]) / (T.el[j + 1] - T.el[j]);
  const f = M => (M[j][i] * (1 - ta) + M[j][i + 1] * ta) * (1 - te) + (M[j + 1][i] * (1 - ta) + M[j + 1][i + 1] * ta) * te;
  return [f(T.lin), f(T.str)]; }
/* adapter for PVCore.simulate opts.shade */
export function shadeAdapter(T) { if (!T) return null; return { fd: T.fd, fa: T.fa, beam: (az, el) => { const r = shadeAt(T, az, el), lin = r[0];
  const tot = T.elec === 'strings' ? Math.min(1, lin + T.kEl * Math.max(0, r[1] - lin)) : lin; return [lin, tot]; } }; }

/* horizon profile seen from the array centre (for PVsyst "Horizon" import) */
export function horizon(R, Y) { if (!Y || !Y.n) return null; const F = Y.F, c = [0, 0]; let k = 0; Y.tables.forEach(t => { c[0] += (t.u0 + t.u1) / 2; c[1] += t.vF - Y.D / 2; k++; }); c[0] /= k; c[1] /= k;
  const z0 = Y.h1 + Y.H / 2, prof = new Array(181).fill(0), add = (U, V, z) => { const dU = U - c[0], dV = V - c[1], d = Math.hypot(dU, dV); if (d < 0.5 || z <= z0) return;
    const w = toW(F, dU, dV), az = Math.atan2(-w[0], -w[1]) * R2D, el = Math.atan2(z - z0, d) * R2D, bin = Math.round((az + 180) / 2); prof[bin] = Math.max(prof[bin], el); };
  const edge = (p, q, h) => { const a = toF(F, p), b = toF(F, q), n = Math.max(2, Math.ceil(len(a, b) / 0.25)); for (let i = 0; i <= n; i++) add(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, h); };
  if (+R.hp > 0) R.pts.forEach((p, i) => edge(p, R.pts[(i + 1) % R.pts.length], +R.hp));
  (R.bld || []).forEach(B => (B.pts || []).forEach((p, i) => edge(p, B.pts[(i + 1) % B.pts.length], +B.h || 0)));
  (R.trees || []).forEach(t => { const cc = toF(F, [+t.x, +t.y]); for (let a = 0; a < 360; a += 15) add(cc[0] + Math.cos(a * D2R) * t.r, cc[1] + Math.sin(a * D2R) * t.r, +t.h); });
  return prof.map((el, i) => [i * 2 - 180, Math.round(el * 10) / 10]); }

/* ---------- steel structure ---------- */
/* simple steel frame: columns (legs) carrying inclined rafters, horizontal purlins (rails) on the rafters, modules on the purlins.
   One frame every `span` m (at most) along the table, `nL` columns on each frame, the end ones at e from the ends of the rafter. */
export const stAuto = L => { L = L || {}; return L.stMode ? L.stMode !== 'man' : ['span', 'legPos', 'kgRaf', 'kgLeg', 'kgRail', 'kgBr'].every(k => L[k] == null || L[k] === '' || +L[k] === DEF_LAY[k]) && ['pRaf', 'pLeg', 'pRail', 'pBr'].every(k => L[k] == null || L[k] === DEF_LAY[k]); }; /* projects saved with the old fixed values untouched are automatic too */
/* automatic (default): frame spacing, legs and sections come from lib/engine/steel.js — the cheapest that passes the wind checks. By hand (lay.stMode = 'man'): the typed spacing and sections. */
export function structure(Y, L) { if (!Y || !Y.n) return null; L = L || {}; const S = Y.S, b = Y.b, sb = Math.sin(b), cb = Math.cos(b), O = stAuto(L) && (Y.full || Y).tables.length ? SL.optimize(Y.full || Y, L) : null, auto = !!O;
  const e = auto ? O.e : (+L.legPos || 0.2) * Math.min(S, 3.5), ov = auto ? O.ov : 0.3, span = auto ? O.span : Math.max(0.8, +L.span || 2);
  const run = Math.max(0, S - 2 * e), nL = auto ? O.nL : Math.max(2, Math.ceil(run / 3 - 1e-9) + 1), legsS = SL.legLine(S, nL, e), legH = legsS.map(sd => Y.h1 + sd * sb);
  const hf = legH[0], hr = legH[nL - 1], hm = legH[Math.floor(nL / 2)], railsPer = 2 * Y.nr, kd = fixKind(L, Y.gnd), emb = kd === 'pile' || kd === 'drill' ? (PILE[kd === 'drill' ? 'rock' : L.soil || 'soil'] || PILE.soil).emb : 0;
  const sec = auto ? { raf: O.raf, leg: O.leg, rail: O.rail, br: O.br, xb: SL.XBR } : { raf: SL.parseSec(L.pRaf, L.kgRaf), leg: SL.parseSec(L.pLeg, L.kgLeg), rail: SL.parseSec(L.pRail, L.kgRail), br: SL.parseSec(L.pBr, L.kgBr) }; if (!auto) sec.xb = sec.br;
  const nm = (k, p) => (sec[k] && sec[k].n) || p || '', kg = (k, v) => auto ? sec[k].kg : +v || 0;
  const T = Y.tables.map(t => { const Lt = t.len, { nf, sp, ov: o1 } = SL.framesOf(Lt, ov, span), rl = Lt + 0.1;
    const rows = Math.max(1, Math.round(t.mods.length / t.cols)), rails = 2 * Math.min(Y.nr, rows) || railsPer;
    return { id: t.id, cols: t.cols, mods: t.mods.length, Lt, nf, sp, ov: o1, rails, rl, xb: SL.xBays(nf, sp, kd !== 'ballast' && kd !== 'anchor'), splices: rails * Math.max(0, Math.ceil(rl / 6) - 1), endC: rails * 2, midC: rails * Math.max(0, t.cols - 1) }; });
  const sum = k => T.reduce((a, t) => a + t[k], 0), nf = sum('nf'), legTot = legH.reduce((a, x) => a + x, 0);
  const items = [
    { k: 'أعمدة (أرجل) — ' + nL + ' لكل إطار، من ' + legH[0].toFixed(2) + ' لـ ' + legH[nL - 1].toFixed(2) + ' m', p: nm('leg', L.pLeg), n: nf * nL, l: null, tot: nf * legTot, kg: kg('leg', L.kgLeg) }];
  if (emb) items.push({ k: 'الجزء المدفون من الأعمدة', p: nm('leg', L.pLeg), n: nf * nL, l: emb, kg: kg('leg', L.kgLeg) });
  items.push({ k: 'رافتر مائل (Rafter)', p: nm('raf', L.pRaf), n: nf, l: S + 0.05, kg: kg('raf', L.kgRaf) },
    { k: 'مدادات أفقية للألواح (Purlins / Rails)', p: nm('rail', L.pRail), n: sum('rails'), l: null, tot: T.reduce((a, t) => a + t.rails * t.rl, 0), kg: kg('rail', L.kgRail) });
  // bracing: a short knee brace (or a diagonal in the tallest leg bay) in every frame, and X-braces along the table in a few bays only: on the rear legs, and on the front ones too when they are tall
  const full = auto ? O.full : true, br = SL.bracesOf(Y, nL, e, kd === 'ballast' || kd === 'anchor' ? 0.5 : 0.3, full), brL = br.reduce((a2, x) => a2 + Math.hypot((x.sb - x.sa) * cb, x.zb - x.za), 0), xL = hf > 1.2 ? [0, nL - 1] : [nL - 1];
  const xbN = sum0(T.map(t => t.xb.length)), xbL = T.reduce((a2, t) => a2 + t.xb.length * 2 * xL.reduce((q, i) => q + Math.hypot(t.sp, legH[i] * 0.85), 0), 0);
  if (br.length) items.push({ k: br[0].knee ? 'ركبة تقوية قصيرة بالإطار (Knee brace)' : 'تقوية مائلة بالإطار (Diagonal brace)', p: nm('br', L.pBr), n: nf * br.length, l: null, tot: nf * brL, kg: kg('br', L.kgBr) || 2.42 });
  if (xbN) items.push({ k: 'تقوية X طولية بين الإطارات (X-brace) — ' + xbN + ' فتحة', p: nm('xb', L.pBr), n: xbN * 2 * xL.length, l: null, tot: xbL, kg: kg('xb', L.kgBr) || 2.42 });
  const sag = T.some(t => t.sp > 3.001); if (sag) items.push({ k: 'قضبان شد بين المدادات (Sag rod)', p: 'قضيب Ø12 مجلفن', n: sum0(T.map(t => t.sp > 3.001 ? t.nf - 1 : 0)), l: S - Y.mS / 2, kg: 0.89 }); // purlins over 3 m are tied together at mid-span (MNRE rooftop specification)
  items.forEach(i => { if (i.tot == null) i.tot = i.n * i.l; i.w = i.tot * (i.kg || 0); });
  const acc = [{ k: 'قواعد/بليتات تثبيت (Base plate)', n: nf * nL }, { k: 'وصلات مدادات (Splice)', n: sum('splices') }, { k: 'ملاقط طرفية (End clamp)', n: sum('endC') }, { k: 'ملاقط وسطية (Mid clamp)', n: sum('midC') }];
  const w = T.reduce((q, t) => t.sp > q.sp ? t : q, T[0]), chk = w && nL > 1 && run > 0.1 ? SL.check(Y, L, Object.assign({ nL, e, e2: S - e, full, sp: w.sp, nf: Math.min(...T.filter(t => t.sp > w.sp * 0.95).map(t => t.nf)) }, sec)) : null;
  return { e, hf, hr, hm, midLeg: false, legsS, legH, nL, S, ov, items, acc, tables: T, auto, span, sec, br, xL, sag, emb, driven: kd !== 'ballast' && kd !== 'anchor', chk, steelM: items.reduce((a, i) => a + i.tot, 0), steelKg: items.reduce((a, i) => a + i.w, 0) }; }
const sum0 = A => A.reduce((a, x) => a + x, 0);

/* ---------- SVG drawings (strings, reused in the report) ---------- */
const f1 = (v, d) => (Math.round(v * Math.pow(10, d == null ? 2 : d)) / Math.pow(10, d == null ? 2 : d)).toString();
function bbox(pts) { let a = [1e9, 1e9, -1e9, -1e9]; pts.forEach(p => { a[0] = Math.min(a[0], p[0]); a[1] = Math.min(a[1], p[1]); a[2] = Math.max(a[2], p[0]); a[3] = Math.max(a[3], p[1]); }); return a; }
/* the spacing dimensions of a row layout, in world metres, for the drawings: pitch (front of a row → front of the next), clear gap between
   the rows, table depth on plan, distance of the first row from the land edge (in front and at the side) and the width of a road. Each one is
   measured on the real tables (rows can slide a little to dodge objects), so the numbers are what the site team will find on the ground. */
export function rowDims(Y, R) {
  if (!Y || !Y.n || Y.single || !Y.tables || !Y.tables.length) return null;
  const F = Y.F, T = Y.tables, ov = (a, b) => Math.min(a.u1, b.u1) - Math.max(a.u0, b.u0);
  let t0 = null, t1 = null; const byW = T.slice().sort((a, b) => a.row - b.row || (b.u1 - b.u0) - (a.u1 - a.u0));
  for (const a of byW) { const b = T.filter(t => t.row === a.row + 1 && ov(a, t) > 0.5).sort((x, y) => ov(a, y) - ov(a, x))[0]; if (b) { t0 = a; t1 = b; break; } }
  const r0 = t0 || byW[0], segs = [], W = (u, v) => toW(F, u, v);
  const out = { pitch: Y.pitch, pitchAuto: Y.pitchAuto, D: Y.D, gapMin: Y.gapMin, lim: Y.lim, manual: !!(R && R.lay && R.lay.pitchMode === 'manual'), segs };
  if (t0 && t1) { const o0 = Math.max(t0.u0, t1.u0), oL = ov(t0, t1), pM = t0.vF - t1.vF, U1 = o0 + Math.min(0.6, oL * 0.1), U2 = o0 + Math.min(oL * 0.5, Math.max(1.5, Y.mU * 2.5));
    out.pitch = pM; out.gap = pM - Y.D;
    segs.push({ k: 'pitch', a: W(U1, t0.vF), b: W(U1, t1.vF), v: pM });
    segs.push({ k: 'depth', a: W(U2, t0.vF), b: W(U2, t0.vF - Y.D), v: Y.D });
    segs.push({ k: 'gap', a: W(U2, t0.vF - Y.D), b: W(U2, t1.vF), v: pM - Y.D }); }
  const P = R && R.pts && R.pts.length > 2 ? R.pts.map(p => toF(F, p)) : null;
  if (P) { const cut = (fix, at, i0) => { const hits = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], d = b[i0] - a[i0]; if (Math.abs(d) < 1e-9) continue; const t = (at - a[i0]) / d; if (t >= 0 && t <= 1) hits.push(a[1 - i0] + t * (b[1 - i0] - a[1 - i0])); } return hits; };
    const Uf = (r0.u0 + r0.u1) / 2, vB = cut(0, Uf, 0).filter(v => v >= r0.vF - 1e-6).sort((a, b) => a - b)[0]; // the land edge in front of the first row
    if (vB != null) segs.push({ k: 'sbF', a: W(Uf, vB), b: W(Uf, r0.vF), v: vB - r0.vF });
    const Vs = r0.vF - Y.D / 2, uB = cut(1, Vs, 1).filter(u => u <= r0.u0 + 1e-6).sort((a, b) => b - a)[0]; // and at the side of it
    if (uB != null) segs.push({ k: 'sbS', a: W(uB, Vs), b: W(r0.u0, Vs), v: r0.u0 - uB }); }
  if (Y.roads && Y.roads.length && Y.roadW > 0) { const rd = Y.roads[0], vr = r0.vF - Y.D / 2; segs.push({ k: 'road', a: W(rd[0], vr), b: W(rd[1], vr), v: rd[1] - rd[0] }); }
  out.gap = out.gap != null ? out.gap : Y.pitch - Y.D; out.shade = out.gap < Y.gapMin - 0.02; // closer than the shade-free gap: the front row shades the next one in the chosen hours
  return out; }
/* the dimensions of the steel under one table, measured on the drawn structure (all of them in metres). The plan, the 3D and the detailed table plan show the same numbers.
   Positions: u along the row, s up the slope, z height; purlins only under the module rows that are there (one row of a table can be switched off). Table: the first row's first one, or the one asked for */
export function steelDims(Y, ST, tid) { if (!Y || !Y.n || !ST || !ST.tables.length) return null; const t = tid != null ? Y.tables.find(x => x.id === tid) : Y.tables.slice().sort((a, b) => a.row - b.row || a.u0 - b.u0)[0], T = t && ST.tables.find(x => x.id === t.id); if (!T) return null;
  const U = Array.from({ length: T.nf }, (_, i) => t.u0 + T.ov + i * T.sp), z = s => Y.h1 + s * Math.sin(Y.b), at = SL.purlinsAt(Y), pur = [...new Set(t.mods.map(m => m.j || 0))].sort((a, b) => a - b).flatMap(j => at.slice(2 * j, 2 * j + 2)), Ls = ST.legsS, sib = Y.tables.filter(x => x.row === t.row && x.u0 > t.u1 - 0.01).sort((a, b) => a.u0 - b.u0)[0];
  const chain = A => A.slice(1).map((v, i) => ({ a: A[i], b: v, v: v - A[i] })); /* each piece between two marks */
  return { t, T, U, Lt: T.Lt, D: Y.D, S: Y.S, ov: T.ov, sp: T.sp, frames: chain(U), legs: Ls.map(s => ({ s, h: z(s) })), slope: chain([0, ...Ls, Y.S]), pur, purGap: chain(pur), br: ST.br, z, side: sib ? { a: t.u1, b: sib.u0, v: sib.u0 - t.u1 } : null }; }
/* keeps «4.62 m» in reading order inside an Arabic label (left-to-right isolate) */
export const ltrNum = t => String(t).replace(/\d[\d.]*( ?(×|x) ?\d[\d.]*)?( ?= ?\d[\d.]*)?( ?(m|cm)(?![a-z])|°)/g, m => '\u2066' + m + '\u2069');
function dimLine(x1, y1, x2, y2, txt, off, cls) { const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, nx = -dy / L * off, ny = dx / L * off, mx = (x1 + x2) / 2 + nx * 1.6, my = (y1 + y2) / 2 + ny * 1.6;
  let ang = Math.atan2(dy, dx) * R2D; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
  return '<g class="' + (cls || 'dm') + '"><line x1="' + (x1 + nx) + '" y1="' + (y1 + ny) + '" x2="' + (x2 + nx) + '" y2="' + (y2 + ny) + '" marker-start="url(#ar)" marker-end="url(#ar)"/>' +
    '<line class="ext" x1="' + x1 + '" y1="' + y1 + '" x2="' + (x1 + nx * 1.2) + '" y2="' + (y1 + ny * 1.2) + '"/><line class="ext" x1="' + x2 + '" y1="' + y2 + '" x2="' + (x2 + nx * 1.2) + '" y2="' + (y2 + ny * 1.2) + '"/>' +
    '<text x="' + mx + '" y="' + my + '" transform="rotate(' + ang + ' ' + mx + ' ' + my + ')" text-anchor="middle" dominant-baseline="middle"' + (/[\u0600-\u06ff]/.test(txt) ? ' direction="rtl">' + ltrNum(txt) : '>' + txt) + '</text></g>'; }
const DEFS = '<defs><marker id="ar" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 2 L10 5 L0 8 z" fill="#334155"/></marker>' +
  '<pattern id="hb" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#94a3b8" stroke-width="1.5"/></pattern></defs>';
const STY = '<style>.dm line{stroke:#334155;stroke-width:1}.dm .ext{stroke:#94a3b8;stroke-dasharray:2 2}.dm text,.lb{font:600 11px system-ui,sans-serif;fill:#0f172a}.dm text{paint-order:stroke;stroke:#fff;stroke-width:4px}.sm{font:10px system-ui,sans-serif;fill:#475569}' +
  '.mod{fill:#1e3a8a;stroke:#93c5fd;stroke-width:.6}.frm{stroke:#ea580c;stroke-width:2}.rail{stroke:#f59e0b;stroke-width:1.2}.stl{stroke:#475569;stroke-width:4;stroke-linecap:round}.stl2{stroke:#64748b;stroke-width:3;stroke-linecap:round}</style>';

export const strCol = k => 'hsl(' + Math.round((k * 137.508) % 360) + ',72%,' + (k % 2 ? 42 : 52) + '%)'; // a different colour for every string (golden angle)
/* plan: roof, obstacles, panels (+ structure) with dimensions */
export function planSVG(R, Y, opt) { opt = opt || {}; const P = R.pts; if (!P || P.length < 3) return '';
  const all = P.concat(...(R.bld || []).map(b => b.pts || []), ...(R.trees || []).map(t => [[t.x - t.r, t.y - t.r], [t.x + t.r, t.y + t.r]])), bb = bbox(all), pad = 3.5;
  const Wm = bb[2] - bb[0] + 2 * pad, Hm = bb[3] - bb[1] + 2 * pad, W = opt.w || 900, s = Math.min(W / Wm, 640 / Hm), H = Hm * s;
  const X = x => (x - bb[0] + pad) * s, Yy = y => (bb[3] + pad - y) * s, pt = p => X(p[0]) + ',' + Yy(p[1]);
  let h = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="roofsvg" xmlns="http://www.w3.org/2000/svg" dir="ltr">' + DEFS + STY;
  h += '<polygon points="' + P.map(pt).join(' ') + '" fill="#f8fafc" stroke="#0f172a" stroke-width="' + (+R.hp > 0 ? 5 : 2) + '" stroke-linejoin="round"/>';
  (R.bld || []).forEach(B => { if (!B.pts || B.pts.length < 3) return; const c = B.pts.reduce((a, p) => [a[0] + p[0] / B.pts.length, a[1] + p[1] / B.pts.length], [0, 0]);
    h += '<polygon points="' + B.pts.map(pt).join(' ') + '" fill="url(#hb)" stroke="#64748b" stroke-width="1.5"/>' + objMarks(B).map(k => k.c ? '<circle cx="' + X(k.c[0]) + '" cy="' + Yy(k.c[1]) + '" r="' + k.r * s + '" fill="#fff" fill-opacity=".7" stroke="#475569"/>' : '<path d="M' + X(k.a[0]) + ' ' + Yy(k.a[1]) + 'L' + X(k.b[0]) + ' ' + Yy(k.b[1]) + '" stroke="#475569" fill="none"/>').join('') + (opt.labels === false ? '' : '<text class="lb" x="' + X(c[0]) + '" y="' + Yy(c[1]) + '" text-anchor="middle">' + (B.name || 'مبنى') + ' ' + f1(+B.h, 1) + 'm</text>'); });
  (R.trees || []).forEach(t => { h += '<circle cx="' + X(t.x) + '" cy="' + Yy(t.y) + '" r="' + t.r * s + '" fill="#86efac" fill-opacity=".55" stroke="#16a34a"/><text class="sm" x="' + X(t.x) + '" y="' + Yy(t.y) + '" text-anchor="middle">شجرة ' + f1(+t.h, 1) + 'm</text>'; });
  if (Y) { const F = Y.F, poly = (U0, U1, V0, V1) => [toW(F, U0, V0), toW(F, U1, V0), toW(F, U1, V1), toW(F, U0, V1)].map(pt).join(' '), g = (Y.S - Y.nr * Y.mS) / Math.max(1, Y.nr - 1), cb = Math.cos(Y.b);
    const SO = opt.strings && opt.strings.ns > 0 ? opt.strings : null, sAcc = {}, sEnd = {}; // strings: every module filled with its string's colour, the string number at its middle
    /* big plants: one bar per string (or per table row) instead of one polygon per module, so the page stays light (79,170 modules → ~5,000 bars) */
    const merge = Y.n > 4000, bars = t => { const G = new Map(); t.mods.forEach(m => { const k = SO && m.idx != null ? Math.floor(m.idx / SO.ns) : -1, key = k + ':' + m.j; let q = G.get(key); if (!q) G.set(key, q = { u0: m.u0, u1: m.u1, j: m.j, idx: m.idx }); else { q.u0 = Math.min(q.u0, m.u0); q.u1 = Math.max(q.u1, m.u1); } }); return [...G.values()]; };
    Y.tables.forEach(t => { (merge ? bars(t) : t.mods).forEach(m => { const a = m.j * (Y.mS + (Y.nr > 1 ? g : 0)) * cb, k = SO && m.idx != null ? Math.floor(m.idx / SO.ns) : -1, on = k >= 0 && (!SO.nTot || k < SO.nTot);
        h += '<polygon class="mod" points="' + poly(m.u0, m.u1, t.vF - a, t.vF - a - Y.mS * cb) + '"' + (SO ? ' style="fill:' + (on ? strCol(k) : '#cbd5e1') + '"' : '') + '/>';
        if (on) { const c = toW(F, (m.u0 + m.u1) / 2, t.vF - a - Y.mS * cb / 2), q = sAcc[k] || (sAcc[k] = [0, 0, 0]); q[0] += c[0]; q[1] += c[1]; q[2]++; } });
      if (opt.structure) { const ST = opt.st, T = ST && ST.tables.find(x => x.id === t.id); if (T) { for (let i = 0; i < T.nf; i++) { const U = t.u0 + T.ov + i * T.sp, a = toW(F, U, t.vF + 0.15), b = toW(F, U, t.vF - Y.D - 0.15);
          h += '<line class="frm" x1="' + X(a[0]) + '" y1="' + Yy(a[1]) + '" x2="' + X(b[0]) + '" y2="' + Yy(b[1]) + '"/>';
          if (opt.fix && s > 6 && opt.fix.k === 'ballast') (ST.legsS || []).forEach(sd => { const B = opt.fix.base, v = t.vF - sd * cb; h += '<polygon points="' + poly(U - B.a / 2, U + B.a / 2, v + B.b / 2, v - B.b / 2) + '" fill="#a8a29e" stroke="#57534e" stroke-width=".6"/>'; });
          else if (opt.fix && s > 6) (ST.legsS || []).forEach(sd => { const p = toW(F, U, t.vF - sd * cb), z = Math.max(2, 0.25 * s); h += opt.fix.gnd && opt.fix.k !== 'footing' ? '<circle cx="' + X(p[0]) + '" cy="' + Yy(p[1]) + '" r="' + z / 2 + '" fill="#475569"/>' : '<rect x="' + (X(p[0]) - z / 2) + '" y="' + (Yy(p[1]) - z / 2) + '" width="' + z + '" height="' + z + '" fill="#a8a29e" stroke="#57534e" stroke-width=".6"/>'; }); }
        for (let r = 0; r < Y.nr; r++) [0.25, 0.75].forEach(fr => { const sd = (r * (Y.mS + (Y.nr > 1 ? g : 0)) + fr * Y.mS) * cb, a = toW(F, t.u0 - 0.05, t.vF - sd), b = toW(F, t.u1 + 0.05, t.vF - sd);
          h += '<line class="rail" x1="' + X(a[0]) + '" y1="' + Yy(a[1]) + '" x2="' + X(b[0]) + '" y2="' + Yy(b[1]) + '"/>'; }); } }
      if (SO) t.mods.forEach(m => { if (m.idx == null) return; const k = Math.floor(m.idx / SO.ns), o = m.idx % SO.ns; if (k < 0 || (SO.nTot && k >= SO.nTot) || (o && o !== SO.ns - 1)) return; const a = m.j * (Y.mS + (Y.nr > 1 ? g : 0)) * cb, c = toW(F, (m.u0 + m.u1) / 2, t.vF - a - Y.mS * cb / 2), e = sEnd[k] || (sEnd[k] = {}); e[o ? 'b' : 'a'] = c; e.w = m.u1 - m.u0; }); /* each string's first module = start (+), last = end (−), in wiring order */
      const c = toW(F, (t.u0 + t.u1) / 2, t.vF - Y.D / 2); if (opt.labels !== false) { const TL = opt.tabLab || (opt.ut && opt.ut.tabLab), lb = (TL && TL[t.id] || 'T' + t.id) + (t.s0 ? ' · S' + t.s0 + (t.s1 > t.s0 ? '–' + t.s1 : '') : ''), fz = merge ? Math.max(0.6, Math.min(9, t.len * s / (lb.length * 0.58), Y.D * s * 0.45)) : 0; /* big plant: the label fits its table (zoom in to read) */
        h += '<text class="sm" x="' + X(c[0]) + '" y="' + Yy(c[1]) + '" text-anchor="middle" dominant-baseline="middle" fill="#fff" style="fill:#fff;paint-order:stroke;stroke:#0f172a;stroke-width:' + (merge ? fz * 0.18 : 0) + 'px' + (merge ? ';font-size:' + fz.toFixed(2) + 'px' : '') + '">' + lb + '</text>'; } });
    if (SO) { /* every string: its name (S#, and its inverter when there are several) at its middle, 🔴 + where it starts and ⚫ − where it ends; on big plants the marks shrink to the module (zoom in to read) */
      Object.keys(sAcc).forEach(k => { const q = sAcc[k], e = sEnd[k] || {}, mw = (e.w || 1) * s, x = X(q[0] / q[2]), y = Yy(q[1] / q[2]), inv = SO.invOf && SO.invOf[+k] != null ? SO.invOf[+k] : SO.nstr ? Math.floor(+k / SO.nstr) : null, nm = 'S' + (+k + 1) + (inv != null && SO.multi ? '/' + (inv + 1) : '');
        const r = merge ? Math.max(0.25, Math.min(5, mw * 0.32)) : Math.max(2.6, Math.min(6, mw * 0.3)), sc = merge ? Math.max(0.04, Math.min(1, SO.ns * mw / 40)) : Math.max(0.45, Math.min(1, SO.ns * mw / 40));
        [['a', '#dc2626', '+'], ['b', '#111827', '−']].forEach(([w, col, t]) => { const p = e[w]; if (!p) return; h += '<g class="se" transform="translate(' + X(p[0]) + ',' + Yy(p[1]) + ')"><circle r="' + r.toFixed(2) + '" fill="' + col + '" stroke="#fff" stroke-width="' + (r * 0.18).toFixed(2) + '"/><text text-anchor="middle" dominant-baseline="central" style="font:700 ' + (r * 1.5).toFixed(2) + 'px system-ui,sans-serif;fill:#fff">' + t + '</text></g>'; });
        const nl = nm + ' · ' + SO.ns + ' لوح'; // the string's name and how many modules it has in series
        h += '<g data-part="S' + (+k + 1) + '" style="cursor:pointer" transform="translate(' + x + ',' + y + ') scale(' + sc.toFixed(3) + ')"><rect x="' + (-(nl.length * 3.2 + 5)) + '" y="-7" width="' + (nl.length * 6.4 + 10) + '" height="14" rx="3" fill="#fff" fill-opacity=".92" stroke="' + strCol(+k) + '"/><text class="sm" text-anchor="middle" y="3.5" style="font-weight:700;fill:#0f172a">' + nl + '</text></g>'; });
      h += '<g transform="translate(' + (W - 250) + ',8)"><rect width="242" height="20" rx="4" fill="#fff" fill-opacity=".92" stroke="#e2e8f0"/><circle cx="12" cy="10" r="6" fill="#dc2626"/><text x="12" y="10" text-anchor="middle" dominant-baseline="central" style="font:700 9px system-ui;fill:#fff">+</text><text class="sm" x="22" y="14">بداية الـ string</text>' +
        '<circle cx="112" cy="10" r="6" fill="#111827"/><text x="112" y="10" text-anchor="middle" dominant-baseline="central" style="font:700 9px system-ui;fill:#fff">−</text><text class="sm" x="122" y="14">نهايته</text><text class="sm" x="168" y="14" style="font-weight:700">S# = اسمه</text></g>'; }
    const t0 = Y.tables[0], t1 = Y.tables.find(t => t.row === 1);
    if (t0 && t1 && opt.labels !== false) { const RD = rowDims(Y, R), NM = { pitch: 'Pitch', gap: 'فراغ', depth: 'عمق', sbF: 'عن الحد', sbS: 'عن الحد', road: 'طريق' }; // spacing dimensions, the same ones the editor shows
      if (RD) RD.segs.forEach(d => { const x1 = X(d.a[0]), y1 = Yy(d.a[1]), x2 = X(d.b[0]), y2 = Yy(d.b[1]); if (Math.hypot(x2 - x1, y2 - y1) < 10) return; h += dimLine(x1, y1, x2, y2, NM[d.k] + ' ' + f1(d.v) + ' m', d.k === 'pitch' ? -14 : 14); }); }
    if (opt.structure && opt.st && opt.labels !== false) { const Q = steelDims(Y, opt.st); if (Q && Q.sp * s >= 9) { const v = Q.t.vF - Y.D, W2 = u => { const p = toW(F, u, v); return [X(p[0]), Yy(p[1])]; }, all = Q.sp * s >= 34, D2 = (a, b, tx, off) => { const p = W2(a), q = W2(b); return dimLine(p[0], p[1], q[0], q[1], tx, off); }; // frame spacing behind the first table
        if (all) Q.frames.forEach(c => { h += D2(c.a, c.b, f1(c.v), -11); }); else h += D2(Q.U[0], Q.U[Q.U.length - 1], Q.frames.length + ' × ' + f1(Q.sp) + ' m', -11); } }
    if (t0 && opt.labels !== false) { const a = toW(F, t0.u0, t0.vF), b = toW(F, t0.u1, t0.vF); h += dimLine(X(a[0]), Yy(a[1]), X(b[0]), Yy(b[1]), f1(t0.len) + ' m', 14); } }
  if (opt.routes && opt.inv) { const iv = opt.inv, col = ['#dc2626', '#ea580c', '#db2777', '#9333ea', '#0891b2', '#65a30d'];
    const cbOf = {}; if (opt.cb) opt.cb.boxes.forEach(b => b.strs.forEach(k => { cbOf[k] = b; }));
    if (opt.cb) opt.cb.boxes.forEach(b => { const w = Math.min(9, 2 + Math.sqrt(b.outs * 2) * 0.9); h += '<polyline points="' + [b.c, [iv[0], b.c[1]], iv].map(pt).join(' ') + '" fill="none" stroke="#b91c1c" stroke-width="' + w.toFixed(1) + '" stroke-opacity=".75"/>'; });
    opt.routes.forEach((r, k) => { const t = cbOf[k] ? cbOf[k].c : iv, a = r.c, mid = [t[0], a[1]]; h += '<polyline points="' + [a, mid, t].map(pt).join(' ') + '" fill="none" stroke="' + col[k % col.length] + '" stroke-width="2" stroke-dasharray="' + (k % 2 ? '6 3' : '') + '" stroke-opacity=".9"/><circle cx="' + X(a[0]) + '" cy="' + Yy(a[1]) + '" r="3.5" fill="' + col[k % col.length] + '"/>' +
      (k < 12 ? '<text class="sm" x="' + (X(a[0]) + 6) + '" y="' + (Yy(a[1]) - 5) + '" style="fill:' + col[k % col.length] + ';font-weight:700">S' + (k + 1) + ' · ' + f1(r.L, 0) + 'm</text>' : ''); });
    if (opt.drop) h += '<g transform="translate(' + X(opt.drop[0]) + ',' + Yy(opt.drop[1]) + ')"><circle r="12" fill="#ecfdf5" stroke="#059669" stroke-width="2"/><text class="sm" text-anchor="middle" y="4" style="font-weight:700;fill:#047857">⬇</text><text class="sm" y="26" text-anchor="middle" style="fill:#047857;font-weight:700">نزول لغرفة الكهرباء</text></g>';
    if (opt.cb) opt.cb.boxes.forEach(b => { h += '<g transform="translate(' + X(b.c[0]) + ',' + Yy(b.c[1]) + ')"><rect x="-17" y="-11" width="34" height="22" rx="3" fill="#f1f5f9" stroke="#b91c1c" stroke-width="2"/><text class="sm" text-anchor="middle" y="4" style="font-weight:700">' + b.id + '</text><text class="sm" text-anchor="middle" y="24" style="fill:#991b1b;font-weight:700">' + b.strs.length + ' string ← ' + b.outs * 2 + ' خط</text></g>'; });
    if (opt.room) { const G = opt.room, U = [Math.cos(G.room.a), Math.sin(G.room.a)], path = (p, q) => { const du = (q[0] - p[0]) * U[0] + (q[1] - p[1]) * U[1]; return [p, [p[0] + du * U[0], p[1] + du * U[1]], q]; }, rc = G.room.c, D = G.drop, Lp = G.loads, wR = n => Math.min(9, 2 + Math.sqrt(n) * 0.9).toFixed(1);
      const midT = (ps, t, col, dy) => { let b = ps[0], bl = -1; for (let i = 0; i + 1 < ps.length; i++) { const d = len(ps[i], ps[i + 1]); if (d > bl) { bl = d; b = [(ps[i][0] + ps[i + 1][0]) / 2, (ps[i][1] + ps[i + 1][1]) / 2]; } } return '<text class="sm" text-anchor="middle" x="' + X(b[0]) + '" y="' + (Yy(b[1]) + (dy || -6)) + '" style="fill:' + col + ';font-weight:700;paint-order:stroke;stroke:#fff;stroke-width:3px">' + t + '</text>'; };
      const dcP = G.inRoom && !G.onRoof ? path(D, rc) : null, acP = G.inRoom ? (G.onRoof ? path(rc, D).concat(path(D, Lp).slice(1)) : path(rc, Lp)) : path(iv, D).concat(path(D, Lp).slice(1));
      if (dcP) h += '<polyline points="' + dcP.map(pt).join(' ') + '" fill="none" stroke="#dc2626" stroke-width="' + wR(G.dcRuns) + '" stroke-opacity=".75"/>' + midT(dcP, G.dcTxt, '#b91c1c', -22);
      h += '<polyline points="' + acP.map(pt).join(' ') + '" fill="none" stroke="#2563eb" stroke-width="' + wR(G.nInv) + '" stroke-dasharray="10 4" stroke-opacity=".8"/>' + midT(acP, G.acTxt, '#1d4ed8', 30);
      h += '<polygon points="' + G.room.corners.map(pt).join(' ') + '" fill="#fde68a" fill-opacity=".6" stroke="#b45309" stroke-width="2"/><text class="sm" text-anchor="middle" x="' + X(rc[0]) + '" y="' + (Yy(rc[1]) + 4) + '" style="font-weight:700">⚡ غرفة الكهرباء' + (G.onRoof ? ' (السطح)' : '') + '</text>';
      h += '<g transform="translate(' + X(Lp[0]) + ',' + Yy(Lp[1]) + ')"><rect x="-24" y="-13" width="48" height="26" rx="5" fill="#fff7ed" stroke="#ea580c" stroke-width="2"/><text class="sm" text-anchor="middle" y="4">📍 أحمال</text></g>'; }
    if (opt.tr) { const q = opt.room ? opt.room.loads : iv, w = Math.max(90, opt.tr.txt.length * 6.4); h += '<g transform="translate(' + X(q[0]) + ',' + (Yy(q[1]) - 34) + ')"><rect x="' + (-w / 2) + '" y="-13" width="' + w + '" height="24" rx="5" fill="#fef2f2" stroke="#b91c1c" stroke-width="2"/><text class="sm" text-anchor="middle" y="4" style="font-weight:700;fill:#991b1b">' + opt.tr.txt + '</text></g>'; } // step-up transformer at the grid point (lib/engine/trafo.js)
    if (!(opt.room && opt.room.inRoom)) h += '<g transform="translate(' + X(iv[0]) + ',' + Yy(iv[1]) + ')"><rect x="-22" y="-14" width="44" height="28" rx="5" fill="#eef2ff" stroke="#4f46e5" stroke-width="2"/><text class="sm" text-anchor="middle" y="4" style="font-weight:700;fill:#3730a3">INV</text></g>'; // in the room: the inverter is drawn as the room
    if (opt.cableTxt) h += '<g transform="translate(16,18)"><rect width="' + Math.min(W - 120, 9 + opt.cableTxt.length * 6.1) + '" height="20" rx="4" fill="#fff" fill-opacity=".9" stroke="#e2e8f0"/><text class="sm" x="8" y="14" style="font-weight:700">' + opt.cableTxt + '</text></g>'; }
  if (opt.labels !== false) P.forEach((p, i) => { const q = P[(i + 1) % P.length], c = area(P) > 0 ? 1 : -1; h += dimLine(X(p[0]), Yy(p[1]), X(q[0]), Yy(q[1]), f1(len(p, q)) + ' m', 16 * c); });
  if (opt.edge != null && P.length > 2) { const p = P[opt.edge], q = P[(opt.edge + 1) % P.length]; h += '<line x1="' + X(p[0]) + '" y1="' + Yy(p[1]) + '" x2="' + X(q[0]) + '" y2="' + Yy(q[1]) + '" stroke="#16a34a" stroke-width="5" stroke-opacity=".7"/>'; }
  if (opt.ut) { const U = opt.ut; (U.segs || []).forEach(q => { h += '<line x1="' + X(q.a[0]) + '" y1="' + Yy(q.a[1]) + '" x2="' + X(q.b[0]) + '" y2="' + Yy(q.b[1]) + '" stroke="' + (q.k === 'mv' ? '#7c3aed' : '#ea580c') + '" stroke-width="' + (q.k === 'mv' ? 2.6 : 1.6) + '" stroke-dasharray="' + (q.k === 'mv' ? '' : '5 3') + '"/>'; });
    if (U.net) { /* every string's own cable to its combiner input, every combiner's DC main to its inverter, with the boxes named: the field wiring as built */
      const N = U.net, big = N.cables.length > 1500, pl = (pts, st) => '<polyline points="' + pts.map(p => X(p[0]).toFixed(1) + ',' + Yy(p[1]).toFixed(1)).join(' ') + '" fill="none" ' + st + '/>';
      N.cables.forEach(c => { if (c.k === 'str') { const k = +String(c.id).slice(1) - 1; h += '<g data-part="' + c.id + '">' + pl(c.pts, 'stroke="' + strCol(k) + '" stroke-width="' + (big ? 0.6 : 1.3) + '" stroke-opacity=".9"') + '</g>'; }
        else if (c.k === 'dcm') h += '<g data-part="' + c.id + '" style="cursor:pointer">' + pl(c.pts, 'stroke="#b91c1c" stroke-width="' + (big ? 1.6 : 3) + '" stroke-opacity=".85"') + '</g>'; });
      N.eq.forEach(q => { if (!q.p) return; const x = X(q.p[0]), y = Yy(q.p[1]), n = q.k === 'cb' ? ((q.title.match(/(\d+) string/) || [])[1] || '') : '', t = q.k === 'cb' ? q.id + (n ? ' · ' + n + ' str' : '') : q.k === 'inv' ? q.id : q.k === 'st' ? q.id + ' محول' : q.k === 'msw' ? 'لوحة 33 kV' : q.id, w = t.length * 6 + 10, sc = big ? 0.55 : 1;
        const st = { cb: ['#fde68a', '#b45309'], inv: ['#e0e7ff', '#4338ca'], st: ['#ede9fe', '#6d28d9'], msw: ['#fae8ff', '#86198f'] }[q.k] || ['#f1f5f9', '#334155'];
        h += '<g data-part="' + q.id + '" style="cursor:pointer" transform="translate(' + x.toFixed(1) + ',' + y.toFixed(1) + ') scale(' + sc + ')"><rect x="' + (-w / 2) + '" y="-8" width="' + w + '" height="16" rx="3" fill="' + st[0] + '" stroke="' + st[1] + '" stroke-width="1.5"/><text class="sm" text-anchor="middle" y="4" style="font-weight:700;fill:' + st[1] + '">' + t + '</text></g>'; }); }
    else (U.cbs || []).forEach(c => { h += '<rect x="' + (X(c.p[0]) - 4) + '" y="' + (Yy(c.p[1]) - 4) + '" width="8" height="8" fill="#fde68a" stroke="#b45309"/>'; });
    (U.blocks || []).forEach(b => { h += '<g transform="translate(' + X(b.p[0]) + ',' + Yy(b.p[1]) + ')"><rect x="-13" y="-8" width="26" height="16" rx="2" fill="#ede9fe" stroke="#6d28d9" stroke-width="1.5"/><text class="sm" text-anchor="middle" y="4" style="font-weight:700;fill:#5b21b6">B' + (b.b + 1) + '</text></g>'; });
    if (U.poc) h += '<g transform="translate(' + X(U.poc[0]) + ',' + Yy(U.poc[1]) + ')"><rect x="-22" y="-10" width="44" height="20" rx="3" fill="#7c3aed"/><text class="sm" text-anchor="middle" y="4" style="font-weight:700;fill:#fff">33 kV</text></g>';
    h += '<g transform="translate(16,' + (H - 40) + ')"><rect width="560" height="18" rx="3" fill="#fff" fill-opacity=".9" stroke="#e2e8f0"/><text class="sm" x="6" y="13">خط ملوّن = كابل كل string لمدخله بالكومباينر · أحمر عريض = DC رئيسي كومباينر ← انفيرتر · أصفر = Combiner · B = محطة · بنفسجي = MV</text></g>'; }
  if (opt.hi && opt.hi.pts && opt.hi.pts.length) { const P = opt.hi.pts, q = P.map(p => X(p[0]).toFixed(1) + ',' + Yy(p[1]).toFixed(1)).join(' '), e = P[P.length - 1]; // 📍 the part picked on the SLD / plan
    h += '<g class="hi" pointer-events="none">' + (P.length > 1 ? '<polyline points="' + q + '" fill="none" stroke="#0f172a" stroke-width="9" stroke-opacity=".35"/><polyline points="' + q + '" fill="none" stroke="#facc15" stroke-width="5"/>' : '') +
      P.filter((_, i) => i === 0 || i === P.length - 1).map(p => '<circle cx="' + X(p[0]).toFixed(1) + '" cy="' + Yy(p[1]).toFixed(1) + '" r="11" fill="none" stroke="#facc15" stroke-width="4"><animate attributeName="r" values="8;16;8" dur="1.2s" repeatCount="indefinite"/></circle>').join('') +
      (opt.hi.lab ? '<text x="' + (X(e[0]) + 14).toFixed(1) + '" y="' + (Yy(e[1]) - 12).toFixed(1) + '" style="font:700 13px system-ui;fill:#0f172a;paint-order:stroke;stroke:#facc15;stroke-width:5px">📍 ' + opt.hi.lab + '</text>' : '') + '</g>'; }
  h += '<g transform="translate(' + (W - 40) + ',36)"><circle r="18" fill="#fff" stroke="#334155"/><path d="M0 -15 L6 4 L0 0 L-6 4 z" fill="#dc2626"/><text class="lb" y="-22" text-anchor="middle">N</text></g>';
  const sbm = Math.pow(10, Math.floor(Math.log10(Wm / 4))) * (Wm / 4 / Math.pow(10, Math.floor(Math.log10(Wm / 4))) >= 5 ? 5 : Wm / 4 / Math.pow(10, Math.floor(Math.log10(Wm / 4))) >= 2 ? 2 : 1);
  h += '<g transform="translate(16,' + (H - 16) + ')"><rect width="' + sbm * s + '" height="5" fill="#0f172a"/><text class="sm" y="-4">' + sbm + ' m</text></g>';
  if (Y) h += '<g transform="translate(' + (W - 40) + ',90)"><path d="' + (() => { const v = [-Math.sin(Y.az * D2R), -Math.cos(Y.az * D2R)]; return 'M0 0 L' + v[0] * 22 + ' ' + (-v[1] * 22); })() + '" stroke="#ea580c" stroke-width="3" marker-end="url(#ar)"/><text class="sm" y="34" text-anchor="middle">Az ' + f1(Y.az, 1) + '°</text></g>';
  return h + '</svg>'; }

/* side section through two rows: legs, rafter, rails, brace, all dimensions */
/* the foot of one leg in the side section: rooftop concrete base + cement blocks, a driven pile going into the ground, a cast footing … (lib/engine/fixing.js) */
function footSVG(F, x, g0, s) { if (!F) return '<rect x="' + (x - 9) + '" y="' + (g0 - 4) + '" width="18" height="5" fill="#334155"/>';
  if (F.k === 'ballast') { const w = F.base.b * s, hh = F.base.h * s, kw = F.blk.b * s, kh = F.blk.h * s; let h = '<rect x="' + (x - w / 2) + '" y="' + (g0 - hh) + '" width="' + w + '" height="' + hh + '" fill="#a8a29e" stroke="#57534e"/>';
    for (let i = 0; i < Math.min(F.extra, 4); i++) h += '<rect x="' + (i % 2 ? x + 3 : x - 3 - kw) + '" y="' + (g0 - hh - (Math.floor(i / 2) + 1) * kh) + '" width="' + kw + '" height="' + kh + '" fill="#e7e5e4" stroke="#78716c"/>';
    return h + '<rect x="' + (x - 9) + '" y="' + (g0 - hh - 3) + '" width="18" height="3" fill="#334155"/>'; }
  if (F.k === 'anchor') return '<rect x="' + (x - 9) + '" y="' + (g0 - 4) + '" width="18" height="5" fill="#334155"/><line x1="' + (x - 5) + '" y1="' + (g0 - 4) + '" x2="' + (x - 5) + '" y2="' + (g0 + 8) + '" stroke="#dc2626" stroke-width="2"/><line x1="' + (x + 5) + '" y1="' + (g0 - 4) + '" x2="' + (x + 5) + '" y2="' + (g0 + 8) + '" stroke="#dc2626" stroke-width="2"/>';
  if (F.k === 'footing') return '<rect x="' + (x - 0.2 * s) + '" y="' + g0 + '" width="' + 0.4 * s + '" height="' + Math.min(0.8 * s, 34) + '" fill="#a8a29e" stroke="#57534e"/>';
  const d = Math.min((F.emb || 1.5) * s, 34); return '<line x1="' + x + '" y1="' + g0 + '" x2="' + x + '" y2="' + (g0 + d) + '" stroke="#475569" stroke-width="4" stroke-dasharray="5 3"/><text class="sm" x="' + (x + 5) + '" y="' + (g0 + d) + '">↓' + F.emb + ' m</text>'; }
export function sectionSVG(Y, ST, FXo) { if (!Y || !ST) return ''; const s = Math.min(130, 760 / (Y.pitch + Y.D + 1.2)), W = 900, Hs = Math.max(260, (ST.hr + 1.6) * s + 88), g0 = Hs - 68, x0 = 70;
  const X = v => x0 + v * s, Z = z => g0 - z * s, b = Y.b; let h = '<svg viewBox="0 0 ' + W + ' ' + Hs + '" class="roofsvg" xmlns="http://www.w3.org/2000/svg" dir="ltr">' + DEFS + STY;
  h += '<line x1="20" y1="' + g0 + '" x2="' + (W - 20) + '" y2="' + g0 + '" stroke="#0f172a" stroke-width="2"/><rect x="20" y="' + g0 + '" width="' + (W - 40) + '" height="10" fill="url(#hb)"/>';
  (Y.single || Y.rows < 2 ? [0] : [0, 1]).forEach(k => { const o = k * Y.pitch, fx = o, bx = o + Y.D, fz = Y.h1, bz = Y.h1 + Y.H; // x grows toward the back (north)
    h += '<line x1="' + X(fx) + '" y1="' + Z(fz) + '" x2="' + X(bx) + '" y2="' + Z(bz) + '" stroke="#1e3a8a" stroke-width="7"/>';
    const lf = ST.e * Math.cos(b), lr = (Y.S - ST.e) * Math.cos(b);
    (ST.legsS || [ST.e, Y.S - ST.e]).forEach((sd, q) => { const lx = sd * Math.cos(b), lz = (ST.legH || [ST.hf, ST.hr])[q]; h += '<line class="stl" x1="' + X(fx + lx) + '" y1="' + Z(0) + '" x2="' + X(fx + lx) + '" y2="' + Z(lz) + '"/>' + footSVG(FXo, X(fx + lx), g0, s); });
    h += '<line x1="' + X(fx) + '" y1="' + Z(fz - 0.06) + '" x2="' + X(bx) + '" y2="' + Z(bz - 0.06) + '" stroke="#ea580c" stroke-width="3"/>';
    for (const q of ST.br || []) h += '<line class="stl2" x1="' + X(fx + q.sa * Math.cos(b)) + '" y1="' + Z(Math.max(0.1, q.za)) + '" x2="' + X(fx + q.sb * Math.cos(b)) + '" y2="' + Z(q.zb - (q.knee ? 0.06 : 0)) + '" style="stroke-width:2"/>';
    for (let r = 0; r < Y.nr; r++) [0.25, 0.75].forEach(fr => { const sd = r * (Y.mS + (Y.nr > 1 ? (Y.S - Y.nr * Y.mS) / (Y.nr - 1) : 0)) + fr * Y.mS; h += '<rect x="' + (X(fx + sd * Math.cos(b)) - 4) + '" y="' + (Z(fz + sd * Math.sin(b)) - 1) + '" width="8" height="6" fill="#f59e0b"/>'; });
    });
  const lf = ST.e * Math.cos(b), lr = (Y.S - ST.e) * Math.cos(b);
  h += dimLine(X(lf), Z(0), X(lf), Z(ST.hf), f1(ST.hf) + ' m', 34) + dimLine(X(lr), Z(0), X(lr), Z(ST.hr), f1(ST.hr) + ' m', 16);
  const cs = Math.cos(b), marks = (A, at, off) => A.slice(1).map((v, i) => { const p = at(A[i]), q = at(v), d = Math.hypot(q[0] - p[0], q[1] - p[1]); return d < 14 ? '' : dimLine(p[0], p[1], q[0], q[1], d < 30 ? '' : f1(at === hor ? (v - A[i]) * cs : v - A[i]) + (d < 52 ? '' : ' m'), off); }).join(''), hor = v => [X(v * cs), g0 + 22], slp = v => [X(v * cs), Z(Y.h1 + v * Math.sin(b))];
  h += marks([0, ...(ST.legsS || []), Y.S], hor, 0) + marks([0, ...SL.purlinsAt(Y), Y.S], slp, -16); // on the floor: overhang, leg to leg, overhang; along the slope: edge, purlin to purlin, edge
  { const k = (ST.br || [])[0]; if (k && k.knee) h += dimLine(X(k.sa * cs) - 12, Z(0), X(k.sa * cs) - 12, Z(k.za), f1(k.za) + ' m', 0); }
  h += dimLine(X(0), g0 + 40, X(Y.D), g0 + 40, 'عمق ' + f1(Y.D) + ' m', 0) + (Y.single || Y.rows < 2 ? '' : dimLine(X(0), g0 + 58, X(Y.pitch), g0 + 58, 'المسافة بين الصفوف ' + f1(Y.pitch) + ' m', 0));
  h += dimLine(X(0), Z(Y.h1), X(Y.D), Z(Y.h1 + Y.H), 'طول المدادة ' + f1(Y.S) + ' m', -38);
  h += dimLine(X(0) - 30, Z(0), X(0) - 30, Z(Y.h1), 'h ' + f1(Y.h1), 0);
  h += '<path d="M' + (X(0) + 46) + ' ' + Z(Y.h1) + ' A46 46 0 0 0 ' + (X(0) + 46 * Math.cos(b)) + ' ' + (Z(Y.h1) - 46 * Math.sin(b)) + '" fill="none" stroke="#dc2626"/><text class="lb" x="' + (X(0) + 52) + '" y="' + (Z(Y.h1) - 8) + '">' + f1(Y.tilt, 1) + '°</text>';
  if (Y.lim && !Y.single) h += '<line x1="' + X(Y.D) + '" y1="' + Z(Y.h1 + Y.H) + '" x2="' + X(Y.D + Y.gapMin) + '" y2="' + Z(Y.h1) + '" stroke="#f59e0b" stroke-dasharray="5 4"/><text class="sm" x="' + X(Y.D + Y.gapMin / 2) + '" y="' + (Z(Y.h1 + Y.H / 2) - 6) + '">ظل 21 ك1 (ارتفاع الشمس ' + f1(Y.lim.el, 1) + '°)</text>';
  h += '<text class="sm" x="' + (W - 20) + '" y="18" text-anchor="end">مقطع جانبي ← الجنوب على اليسار · الأبعاد بالمتر</text>';
  return h + '</svg>'; }

/* front elevation of the longest table: frames, spacing, rails */
export function elevSVG(Y, ST) { if (!Y || !ST || !ST.tables.length) return ''; const T = ST.tables.slice().sort((a, b) => b.Lt - a.Lt)[0], t = Y.tables.find(x => x.id === T.id);
  const W = 900, s = Math.min(70, 800 / (T.Lt + 1)), Hs = (ST.hr + 0.6) * s + 108, g0 = Hs - 64, x0 = (W - T.Lt * s) / 2, X = u => x0 + (u - t.u0) * s, Z = z => g0 - z * s;
  let h = '<svg viewBox="0 0 ' + W + ' ' + Hs + '" class="roofsvg" xmlns="http://www.w3.org/2000/svg" dir="ltr">' + DEFS + STY;
  h += '<line x1="20" y1="' + g0 + '" x2="' + (W - 20) + '" y2="' + g0 + '" stroke="#0f172a" stroke-width="2"/>';
  const top = Y.h1 + Y.H; for (let c = 0; c < T.cols; c++) { const u0 = t.u0 + c * Y.cw; h += '<rect class="mod" x="' + X(u0) + '" y="' + Z(top) + '" width="' + Y.mU * s + '" height="' + (Y.H + 0.01) * s + '"/>'; }
  for (let i = 0; i < T.nf; i++) { const u = t.u0 + T.ov + i * T.sp; h += '<line class="stl" x1="' + X(u) + '" y1="' + Z(0) + '" x2="' + X(u) + '" y2="' + Z(ST.hr) + '"/>'; }
  (T.xb || []).forEach(i => { const ua = t.u0 + T.ov + i * T.sp, ub = ua + T.sp, zt = ST.hr * 0.85; h += '<line class="stl2" x1="' + X(ua) + '" y1="' + Z(0.1) + '" x2="' + X(ub) + '" y2="' + Z(zt) + '" style="stroke-width:2"/><line class="stl2" x1="' + X(ub) + '" y1="' + Z(0.1) + '" x2="' + X(ua) + '" y2="' + Z(zt) + '" style="stroke-width:2"/>'; });
  if (T.nf > 1) { const U = i => X(t.u0 + T.ov + i * T.sp), px = T.sp * s; for (let i = 0; i + 1 < T.nf; i++) h += dimLine(U(i), g0 + 18, U(i + 1), g0 + 18, px >= 30 || !i ? f1(T.sp) + (px >= 48 ? ' m' : '') : '', 0); // every bay
    h += dimLine(U(0), g0 + 54, U(T.nf - 1), g0 + 54, (T.nf - 1) + ' × ' + f1(T.sp) + ' = ' + f1((T.nf - 1) * T.sp) + ' m', 0) + dimLine(X(t.u1) + 16, Z(0), X(t.u1) + 16, Z(ST.hr), f1(ST.hr) + ' m', 0); }
  h += dimLine(X(t.u0), Z(top) - 18, X(t.u1), Z(top) - 18, 'طول الطاولة T' + T.id + ': ' + f1(T.Lt) + ' m · ' + T.cols + ' عمود × ' + Y.nr + ' لوح', 0);
  h += dimLine(X(t.u0), g0 + 36, X(t.u0 + T.ov), g0 + 36, f1(T.ov), 0) + dimLine(X(t.u1 - T.ov), g0 + 36, X(t.u1), g0 + 36, f1(T.ov), 0);
  h += '<text class="sm" x="' + (W - 20) + '" y="16" text-anchor="end">واجهة أمامية · ' + T.nf + ' إطار · تقوية X بالفتحات: ' + (T.xb || []).map(i => i + 1).join('، ') + '</text>';
  return h + '</svg>'; }

/* 📏 plan of one table seen from above, drawn large: every frame, leg, base and purlin with its distances (on a plant the whole-field plan is too small to read them) */
export function tableSVG(Y, ST, FXo) { const Q = steelDims(Y, ST, ST && ST.tables.length ? ST.tables.reduce((a, t) => t.Lt > a.Lt ? t : a).id : null); if (!Q) return ''; const { t, T } = Q, W = 900, cb = Math.cos(Y.b), s = Math.min(90, 700 / (T.Lt + 0.4), 520 / Y.D), x0 = (W - T.Lt * s) / 2 + 14, y0 = 74, H = Y.D * s + y0 + 78, X = u => x0 + (u - t.u0) * s, V = q => y0 + (Y.S - q) * cb * s; // the high edge (north) on top
  let h = '<svg viewBox="0 0 ' + W + ' ' + H.toFixed(1) + '" class="roofsvg" xmlns="http://www.w3.org/2000/svg" dir="ltr">' + DEFS + STY; const g = Y.nr > 1 ? (Y.S - Y.nr * Y.mS) / (Y.nr - 1) : 0, F = FXo || {}, P0 = X(t.u0), P1 = X(t.u1), yB = V(0), yT = V(Y.S);
  t.mods.forEach(m => { const a = m.j * (Y.mS + g); h += '<rect x="' + X(m.u0) + '" y="' + V(a + Y.mS) + '" width="' + (m.u1 - m.u0) * s + '" height="' + Y.mS * cb * s + '" fill="#1e3a8a" fill-opacity=".1" stroke="#93c5fd" stroke-width=".8"/>'; });
  Q.pur.forEach(q => { h += '<line class="rail" x1="' + (P0 - 0.05 * s) + '" y1="' + V(q) + '" x2="' + (P1 + 0.05 * s) + '" y2="' + V(q) + '" style="stroke-width:2.5"/>'; });
  Q.U.forEach(u => { h += '<line class="frm" x1="' + X(u) + '" y1="' + yB + '" x2="' + X(u) + '" y2="' + yT + '"/>'; Q.legs.forEach(l => { if (F.k === 'ballast') h += '<rect x="' + (X(u) - F.base.a / 2 * s) + '" y="' + (V(l.s) - F.base.b / 2 * s) + '" width="' + F.base.a * s + '" height="' + F.base.b * s + '" fill="#a8a29e" fill-opacity=".6" stroke="#57534e"/>'; h += '<circle cx="' + X(u) + '" cy="' + V(l.s) + '" r="4" fill="#334155"/>'; }); });
  const px = T.sp * s; Q.frames.forEach((f, i) => { h += dimLine(X(f.a), yB + 24, X(f.b), yB + 24, px >= 30 || !i ? f1(f.v) + (px >= 48 ? ' m' : '') : '', 0); }); h += dimLine(P0, yB + 24, X(Q.U[0]), yB + 24, T.ov * s >= 24 ? f1(T.ov) : '', 0) + dimLine(X(Q.U[T.nf - 1]), yB + 24, P1, yB + 24, T.ov * s >= 24 ? f1(T.ov) : '', 0);
  h += dimLine(X(Q.U[0]), yB + 46, X(Q.U[T.nf - 1]), yB + 46, (T.nf - 1) + ' × ' + f1(T.sp) + ' = ' + f1((T.nf - 1) * T.sp) + ' m', 0) + dimLine(P0, yT - 20, P1, yT - 20, 'طول الطاولة T' + T.id + ': ' + f1(T.Lt) + ' m', 0);
  Q.slope.forEach(c => { const d = c.v * cb * s; h += dimLine(P0 - 24, V(c.a), P0 - 24, V(c.b), d >= 26 ? f1(c.v * cb) : '', 0); }); h += dimLine(P0 - 48, yB, P0 - 48, yT, f1(Y.D) + ' m', 0); // seen from above: overhang, leg to leg, overhang, and the whole depth
  Q.purGap.forEach(c => { const d = c.v * cb * s; h += dimLine(P1 + 24, V(c.a), P1 + 24, V(c.b), d >= 26 ? f1(c.v) : '', 0); });
  h += '<text class="sm" x="' + (W - 12) + '" y="16" text-anchor="end">مسقط الطاولة من فوق · الحافة العالية فوق · المسافات بين مراكز الأرجل</text><text class="sm" x="12" y="16">يسار: من فوق (أفقي) · يمين: بين المدادات على الميل</text>';
  h += '<text class="sm" x="' + W / 2 + '" y="' + (yB + 68) + '" text-anchor="middle" direction="rtl">' + ltrNum('برتقالي: الإطار · أصفر: المدادات · نقطة: رجل' + (F.k === 'ballast' ? ' · رمادي: القاعدة ' + Math.round(F.base.a * 100) + '×' + Math.round(F.base.b * 100) + ' cm' : '') + (T.ov * s < 24 ? ' · أول وآخر إطار على ' + f1(T.ov) + ' m من الطرف' : '') + (Q.purGap.length && Q.purGap[0].v * cb * s < 26 ? ' · المدادات كل ' + [...new Set(Q.purGap.map(c => f1(c.v)))].join(' / ') + ' متر' : '')) + '</text>';
  return h + '</svg>'; }

/* sun path diagram with the shading factor table (PVsyst "Iso-shadings") and the horizon line */
export function sunPathSVG(lat, T, hor) { const W = 900, H = 380, x0 = 50, y0 = H - 40, w = W - 80, hh = H - 70, X = a => x0 + (a + 180) / 360 * w, Yy = e => y0 - e / 90 * hh;
  let h = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="roofsvg" xmlns="http://www.w3.org/2000/svg" dir="ltr">' + STY;
  if (T) T.el.forEach((e, j) => { if (j === T.el.length - 1) return; T.az.forEach((a, i) => { if (i === T.az.length - 1) return; const v = (T.lin[j][i] + T.lin[j][i + 1] + T.lin[j + 1][i] + T.lin[j + 1][i + 1]) / 4; if (v < 0.005) return;
    const am = (a + 5) * D2R, em = (e + T.el[j + 1]) / 2 * D2R, bt = (T.tilt || 0) * D2R, ci = Math.sin(em) * Math.cos(bt) + Math.cos(em) * Math.sin(bt) * Math.cos(am - (T.paz || 0) * D2R); if (ci <= 0) return;
    h += '<rect x="' + X(a) + '" y="' + Yy(T.el[j + 1]) + '" width="' + (X(T.az[i + 1]) - X(a)) + '" height="' + (Yy(e) - Yy(T.el[j + 1])) + '" fill="#dc2626" fill-opacity="' + Math.min(0.85, 0.1 + v * 0.9).toFixed(2) + '"/>'; }); });
  for (let e = 0; e <= 90; e += 15) h += '<line x1="' + x0 + '" y1="' + Yy(e) + '" x2="' + (x0 + w) + '" y2="' + Yy(e) + '" stroke="#e2e8f0"/><text class="sm" x="' + (x0 - 6) + '" y="' + (Yy(e) + 4) + '" text-anchor="end">' + e + '°</text>';
  for (let a = -180; a <= 180; a += 30) h += '<line x1="' + X(a) + '" y1="' + y0 + '" x2="' + X(a) + '" y2="' + (y0 - hh) + '" stroke="#e2e8f0"/><text class="sm" x="' + X(a) + '" y="' + (y0 + 16) + '" text-anchor="middle">' + a + '°</text>';
  h += '<text class="sm" x="' + X(-90) + '" y="' + (y0 + 30) + '" text-anchor="middle">شرق</text><text class="sm" x="' + X(0) + '" y="' + (y0 + 30) + '" text-anchor="middle">جنوب</text><text class="sm" x="' + X(90) + '" y="' + (y0 + 30) + '" text-anchor="middle">غرب</text>';
  const days = [[172, '21 حزيران'], [141, '22 أيار'], [110, '20 نيسان'], [80, '20 آذار'], [52, '21 شباط'], [21, '21 ك2'], [355, '21 ك1']];
  days.forEach(([d, nm]) => { const dec = declOf(d), pts = []; for (let t = 4; t <= 20; t += 0.1) { const s = sunSolar(lat, dec, t); if (s.el > 0) pts.push(X(s.az) + ',' + Yy(s.el)); }
    if (pts.length) h += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="#2563eb" stroke-width="1.4"/><text class="sm" x="' + (+pts[Math.floor(pts.length / 2)].split(',')[0]) + '" y="' + (+pts[Math.floor(pts.length / 2)].split(',')[1] - 4) + '" text-anchor="middle">' + nm + '</text>'; });
  for (let t = 6; t <= 18; t++) { const pts = []; for (let d = 172; d <= 355; d += 6) { const s = sunSolar(lat, declOf(d), t); if (s.el > 0) pts.push(X(s.az) + ',' + Yy(s.el)); }
    if (pts.length > 1) h += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="#94a3b8" stroke-dasharray="3 3"/><text class="sm" x="' + pts[0].split(',')[0] + '" y="' + (+pts[0].split(',')[1] - 3) + '">' + t + 'h</text>'; }
  if (hor) h += '<polyline points="' + hor.map(p => X(p[0]) + ',' + Yy(p[1])).join(' ') + '" fill="#334155" fill-opacity=".12" stroke="#334155" stroke-width="1.5"/>';
  h += '<g transform="translate(' + (x0 + 8) + ',16)"><rect width="12" height="10" fill="#dc2626" fill-opacity=".6"/><text class="sm" x="16" y="9">نسبة الظل على الألواح (أغمق = أكثر)</text><line x1="230" y1="5" x2="250" y2="5" stroke="#334155" stroke-width="1.5"/><text class="sm" x="255" y="9">خط الأفق من العوائق</text></g>';
  return h + '</svg>'; }
