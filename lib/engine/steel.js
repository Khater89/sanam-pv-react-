/* 🏗 Lightest / cheapest steel for the module tables, checked by hand-calculation formulas for every project (not a fixed 2 m frame spacing).
   It tries every frame spacing and number of legs, gives every member the lightest stock section that passes, and keeps the cheapest total
   (steel + one foundation per leg). Fewer frames = fewer piles and less steel in the drawing, until the members or the pile pull-out stop it.
   Loads   : wind EN 1991-1-4 Table 7.6 (monopitch canopy, open underneath): cf for frames and foundations, cp,net zone A for the purlins;
             own weight of the modules and steel; at least 0.40 kPa downward (snow / maintenance).
   Checks  : EN 1990 combinations 1.35 G + 1.5 W and 1.5 W − G; bending with an effective-section factor for thin cold-formed walls (and 0.75 for the
             unrestrained flange under uplift); deflection L/200; column buckling EN 1993-1-1 curve c; pile pull-out by skin friction.
   Frame   : solved as a plane frame by the stiffness method (what STAAD.Pro does): rafter continuous, bolted joints pinned, driven posts fixed 0.5 m below ground,
             legs on roof bases pinned. Shape from real products: two posts per frame and a short knee brace from the rear post up to the rafter
             (Solarport twin-post manual); tall or wide frames get a full diagonal instead. Rooftop minimum sizes: MNRE rooftop specification (India).
   A first design for quantities and price. The structural engineer and the site pull-out tests confirm it before fabrication. */
import { fixKind, PILE } from './fixing.js';

const G = 9.81, E = 210000, RHO = 1.25, D2R = Math.PI / 180;
const X6 = [0, 5, 10, 15, 20, 25, 30]; /* EN 1991-1-4 Table 7.6: tilt → [cf down, cf up (φ = 0), cp zone A down, cp zone A up] */
const T76 = [[0.2, 0.5, 0.5, 0.6], [0.4, 0.7, 0.8, 1.1], [0.5, 0.9, 1.2, 1.5], [0.7, 1.1, 1.4, 1.8], [0.8, 1.3, 1.7, 2.2], [1.0, 1.6, 2.0, 2.6], [1.2, 1.8, 2.2, 3.0]];
export function windCf(tilt) { const t = Math.max(0, Math.min(30, +tilt || 0)), i = Math.min(X6.length - 2, Math.floor(t / 5)), f = (t - X6[i]) / 5, v = T76[i].map((a, k) => a + (T76[i + 1][k] - a) * f);
  return { dn: v[0], up: v[1], pDn: v[2], pUp: v[3] }; }

/* section properties from the geometry (mid-line, mm → mm², mm⁴, mm³, mm, kg/m) */
export function secC(h, b, c, t) { const H = h - t, B = b - t, C = Math.max(0, c - t / 2), A = t * (H + 2 * B + 2 * C), x = (B * B + 2 * C * B) * t / A;
  const Ix = t * H ** 3 / 12 + 2 * t * B * (H / 2) ** 2 + 2 * (t * C ** 3 / 12 + t * C * (H / 2 - C / 2) ** 2), Iy = t * (H * x * x + 2 * (B ** 3 / 12 + B * (B / 2 - x) ** 2) + 2 * C * (B - x) ** 2);
  return { k: 'C', n: 'C ' + h + '×' + b + '×' + c + '×' + t + ' مجلفن', h, b, t, A, Ix, W: Ix / (h / 2), i: Math.sqrt(Math.min(Ix, Iy) / A), fy: 350, eff: h / t <= 60 ? 0.9 : h / t <= 90 ? 0.8 : 0.7, kg: Math.round(A * 0.785) / 100 }; }
export function secSHS(b, t) { const a = b - t, A = 4 * a * t, I = 2 * a ** 3 * t / 3; return { k: 'S', n: 'مربع ' + b + '×' + b + '×' + t + ' مجلفن', h: b, b, t, A, Ix: I, W: I / (b / 2), i: Math.sqrt(I / A), fy: 235, eff: 1, kg: Math.round(A * 0.785) / 100 }; }
export function secL(h, b, t) { const A = t * (h + b - t); return { k: 'L', n: 'L ' + h + '×' + b + '×' + t + ' مجلفن', h, b, t, A, i: 0.195 * Math.min(h, b), fy: 235, eff: 1, kg: Math.round(A * 0.785) / 100 }; } /* angle: braces only; i = weakest axis ≈ 0.195 × leg */
const kgUp = L => L.sort((a, b) => a.kg - b.kg);
/* stock cold-formed sizes */
const RAIL = kgUp([[41, 41, 7, 1.5], [41, 41, 7, 2], [60, 40, 12, 1.5], [60, 40, 15, 2], [70, 40, 15, 1.5], [70, 40, 15, 2], [80, 50, 15, 2], [80, 40, 15, 1.5], [80, 40, 15, 2], [100, 50, 15, 1.5], [100, 50, 15, 2], [120, 50, 20, 1.5], [120, 50, 20, 2], [140, 50, 20, 2], [160, 60, 20, 2], [180, 60, 20, 2], [200, 70, 20, 2], [200, 70, 20, 2.5]].map(a => secC(...a)));
const RAF = kgUp([[41, 41, 7, 2], [41, 41, 7, 2.5], [60, 40, 12, 2], [70, 40, 15, 2], [80, 40, 15, 2], [80, 50, 15, 2], [100, 50, 15, 2], [100, 50, 15, 2.5], [120, 50, 20, 2], [120, 50, 20, 2.5], [140, 60, 20, 2], [140, 60, 20, 2.5], [160, 60, 20, 2.5], [180, 70, 20, 2.5], [200, 70, 20, 2.5], [200, 70, 20, 3], [250, 75, 20, 3]].map(a => secC(...a)));
const PILES = kgUp([[100, 50, 15, 2.5], [120, 50, 20, 2.5], [120, 50, 20, 3], [140, 60, 20, 3], [160, 60, 20, 3], [180, 70, 20, 3], [200, 70, 20, 4]].map(a => secC(...a)).concat([[150, 5], [200, 6], [250, 8]].map(a => secSHS(...a))));
const LEGS = kgUp([...[[70, 40, 15, 2], [80, 40, 15, 2], [80, 50, 15, 2], [100, 50, 15, 2], [100, 50, 15, 2.5], [120, 50, 20, 2.5]].map(a => secC(...a)), ...[[40, 2], [50, 2], [50, 3], [60, 3], [80, 3], [100, 3], [100, 4], [120, 4], [150, 5], [200, 6], [250, 8]].map(a => secSHS(...a))]);
const DIAG = kgUp([...[[60, 3], [80, 3], [100, 3], [120, 4], [150, 5]].map(a => secSHS(...a)), ...[[41, 41, 7, 1.5], [41, 41, 7, 2], [60, 40, 12, 2], [80, 40, 15, 2], [100, 50, 15, 2], [120, 50, 20, 2], [140, 60, 20, 2.5]].map(a => secC(...a))]);
export const XBR = Object.assign(secL(40, 40, 3), { kg: 1.84 }); /* X-brace: works in tension only */
/* cost of one foundation next to the steel (JD, first estimates: machine + labour + concrete, without the buried steel), only to weigh "more frames" against "heavier members" */
export const FOOT_JD = { ballast: 12, anchor: 8, pile: 6, drill: 18, screw: 22, footing: 15 };
const FS = { soil: 20, sand: 12, gravel: 25, rock: 100, fill: 10 }; /* skin friction of a driven / grouted post, kPa (to be confirmed by pull-out tests) */

/* a typed profile name → its section («C 41×41×2.5», «C 100×50×15×2», «مربع 60×60×3»), null when it cannot be read */
export function parseSec(s, kg) { const m = String(s || '').replace(/[xX*]/g, '×').match(/\d+(\.\d+)?/g); if (!m || m.length < 3) return null; const a = m.slice(0, 4).map(Number), t = a.length > 3 ? a[3] : a[2]; if (!(t > 0 && t <= 12 && a[0] >= 20 && a[1] >= 15)) return null;
  const sec = /مربع|SHS|RHS|تيوب/i.test(s) ? secSHS(a[0], t) : /^\s*L|زاوية/i.test(s) ? secL(a[0], a[1], t) : secC(a[0], a[1], a.length > 3 ? a[2] : 7, t); return Object.assign(sec, { n: s }, +kg > 0 ? { kg: +kg } : {}); }

const buck = (s, L) => { const lam = L * 1000 / s.i / (Math.PI * Math.sqrt(E / s.fy)), ph = 0.5 * (1 + 0.49 * (lam - 0.2) + lam * lam), chi = lam <= 0.2 ? 1 : 1 / (ph + Math.sqrt(ph * ph - lam * lam)); return chi * s.A * s.eff * s.fy / 1.1 / 1000; }; /* kN */
const mrd = (s, up) => s.W * s.eff * s.fy * (up ? 0.75 : 1) / 1e6; /* kNm */

/* the loads on the tilted plane, kPa */
export function loads(Y, L) { const v = +L.wind > 0 ? +L.wind : 32, q = 0.5 * RHO * v * v / 1000, cf = windCf(Y.tilt != null ? Y.tilt : Y.b / D2R), cb = Math.cos(Y.b), g = ((+Y.modKg > 0 ? Y.modKg / (Y.mS * Y.mU) : 12.2) + 4) * G / 1000;
  return { v, q, cf, g, dn: Math.max(q * cf.dn, 0.4 * cb), up: q * cf.up, pDn: Math.max(q * cf.pDn, 0.4 * cb), pUp: q * cf.pUp }; }

/* utilisation (demand ÷ capacity, ≤ 1 passes) of each member for a frame spacing sp */
const uRail = (P, s, w, sp, nf) => { const m = nf > 2 ? 0.1 : 0.125, d = nf > 2 ? 0.0069 : 0.013, ld = w * (1.35 * P.g + 1.5 * P.pDn), lu = w * Math.max(0, 1.5 * P.pUp - P.g), q1 = w * Math.max(P.g + P.pDn, P.pUp - P.g);
  return Math.max(m * ld * sp * sp / mrd(s), m * lu * sp * sp / mrd(s, 1), d * q1 * (sp * 1000) ** 4 / (E * s.Ix) / (sp * 5)); };
/* rooftop minimum sizes by the clearance under the modules (MNRE "Technical Specifications for Rooftop Solar", open C sections; square tubes from 2 m up) */
const minRoof = h1 => h1 >= 3 ? { leg: [60, 60, 3, 'S'], raf: [80, 50, 2], rail: [80, 50, 2] } : h1 >= 2 ? { leg: [50, 50, 3, 'S'], raf: [80, 50, 2], rail: [80, 50, 2] } : h1 >= 1 ? { leg: [80, 50, 2], raf: [70, 40, 2], rail: [70, 40, 2] } : { leg: [70, 40, 2], raf: [70, 40, 2], rail: [60, 40, 2] };
const atLeast = (A, m) => !m ? A : A.filter(s => s.t >= m[2] && (s.k === 'S' ? s.b >= 50 : s.h >= m[0] && s.b >= m[1]) && (!m[3] || s.k === m[3]));

/* ── plane frame by the stiffness method. nodes [x, z] m; els { a, b, g: group, s: section, pa, pb: pinned ends }; sup { node: 'pin' | 'fix' }; cases: one list of nodal loads [node, Fx, Fz] kN per load case ──
   Returns for each case u (displacements, m), R (reactions) and els { g, L, N (+ = compression), Ma, Mb }; null when the frame is a mechanism. Loads act at nodes only, so the largest moment of a member is at one of its ends. */
export function solveFrame(nodes, els, sup, cases) { let nd = 2 * nodes.length; const nc = cases.length, rot = {}, dof = els.map(e => [[e.a, e.pa], [e.b, e.pb]].map(([n, pin]) => pin ? nd++ : rot[n] != null ? rot[n] : (rot[n] = nd++))), K = Array.from({ length: nd }, () => new Float64Array(nd + nc)), fix = new Set();
  Object.keys(sup).forEach(n => { fix.add(2 * n); fix.add(2 * n + 1); if (sup[n] === 'fix' && rot[n] != null) fix.add(rot[n]); });
  const M = els.map((e, i) => { const [x1, z1] = nodes[e.a], [x2, z2] = nodes[e.b], L = Math.hypot(x2 - x1, z2 - z1), c = (x2 - x1) / L, q = (z2 - z1) / L, EI = 2.1e8 * (e.s.Ix || e.s.A * e.s.i * e.s.i) * 1e-12, a = 2.1e8 * e.s.A * 1e-6 / L, k1 = 12 * EI / L ** 3, k2 = 6 * EI / L ** 2, k3 = 4 * EI / L, k4 = 2 * EI / L;
    const k = [[a, 0, 0, -a, 0, 0], [0, k1, k2, 0, -k1, k2], [0, k2, k3, 0, -k2, k4], [-a, 0, 0, a, 0, 0], [0, -k1, -k2, 0, k1, -k2], [0, k2, k4, 0, -k2, k3]], T = [[c, q, 0, 0, 0, 0], [-q, c, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0], [0, 0, 0, c, q, 0], [0, 0, 0, -q, c, 0], [0, 0, 0, 0, 0, 1]];
    const id = [2 * e.a, 2 * e.a + 1, dof[i][0], 2 * e.b, 2 * e.b + 1, dof[i][1]], kT = k.map(row => T[0].map((_, j) => row.reduce((v, x, m) => v + x * T[m][j], 0))); for (let r = 0; r < 6; r++) for (let j = 0; j < 6; j++) K[id[r]][id[j]] += T.reduce((v, t, m) => v + t[r] * kT[m][j], 0); return { L, kT, id }; });
  cases.forEach((P, q) => P.forEach(([n, fx, fz]) => { K[2 * n][nd + q] += fx; K[2 * n + 1][nd + q] += fz; }));
  const A = K.map(r => r.slice()); fix.forEach(i => { A[i].fill(0); for (let j = 0; j < nd; j++) A[j][i] = 0; A[i][i] = 1; });
  for (let i = 0; i < nd; i++) { let p = i; for (let j = i + 1; j < nd; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j; if (Math.abs(A[p][i]) < 1e-9) return null; /* a mechanism */ [A[i], A[p]] = [A[p], A[i]]; for (let j = i + 1; j < nd; j++) { const m = A[j][i] / A[i][i]; if (m) for (let k = i; k < nd + nc; k++) A[j][k] -= m * A[i][k]; } }
  return cases.map((_, q) => { const u = new Float64Array(nd); for (let i = nd - 1; i >= 0; i--) { let v = A[i][nd + q]; for (let j = i + 1; j < nd; j++) v -= A[i][j] * u[j]; u[i] = v / A[i][i]; }
    const R = {}; Object.keys(sup).forEach(n => { R[n] = [0, 1].map(d => { const r = K[2 * n + d]; let v = -r[nd + q]; for (let j = 0; j < nd; j++) v += r[j] * u[j]; return v; }); });
    return { u, R, els: M.map((m, i) => { const F = m.kT.map(row => row.reduce((v, x, j) => v + x * u[m.id[j]], 0)); return { g: els[i].g, L: m.L, N: F[0], Ma: F[2], Mb: F[5] }; }) }; }); }

/* the braces of a frame, as lines in its side plane: from (sa up the slope, height za) to (sb, zb) */
export function bracesOf(Y, nL, e, foot, full) { const S = Y.S, sb = Math.sin(Y.b), cb = Math.cos(Y.b), ls = legLine(S, nL, e), hr = Y.h1 + ls[nL - 1] * sb, z = s => Y.h1 + s * sb;
  if (!full && nL === 2 && hr <= 2.4) { const hk = Math.min(hr * 0.5, Math.max(foot, hr * 0.3)), run = (ls[1] - ls[0]) * cb, d = Math.min(run * 0.5, (hr - hk) / (0.577 + Math.tan(Y.b))), s = ls[1] - d / cb; return [{ knee: 1, q: 1, sa: ls[1], za: hk, sb: s, zb: z(s) }]; } /* knee brace: rear post → rafter, 30° or steeper */
  return diagBays(nL).map(q => ({ q: q + 1, sa: ls[q], za: 0, sb: ls[q + 1], zb: z(ls[q + 1]) * 0.8 })); }

/* purlin positions up the slope: at ¼ and ¾ of every module row */
export const purlinsAt = Y => { const nr = Math.max(1, Y.nr || 1), gp = nr > 1 ? (Y.S - nr * Y.mS) / (nr - 1) : 0; return Array.from({ length: nr }, (_, r) => [0.25, 0.75].map(f => r * (Y.mS + gp) + f * Y.mS)).flat(); };

/* a frame inside the table carries 10 % more than its share, because the purlins run over it without a joint (continuous beam) */
const CONT = 1.1;
/* forces in every member group for 1 m of table, loaded where the purlins sit (they grow in proportion to the frame spacing); null = unstable */
function frameForces(Y, P, nL, e, k, sec, full) { const cb = Math.cos(Y.b), sb = Math.sin(Y.b), driven = k !== 'ballast' && k !== 'anchor', rd = x => Math.round(x * 1e4) / 1e4, ls = legLine(Y.S, nL, e).map(rd), br = bracesOf(Y, nL, e, driven ? 0.3 : 0.5, full).map(b => ({ ...b, sa: rd(b.sa), sb: rd(b.sb) })), z = s => Y.h1 + s * sb, zb = driven ? -0.5 : 0, nodes = [], sup = {}, els = [];
  const N = (x, y) => { let i = nodes.findIndex(n => Math.hypot(n[0] - x, n[1] - y) < 1e-6); if (i < 0) { i = nodes.length; nodes.push([x, y]); } return i; }, at = s => N(s * cb, z(s));
  const pur = purlinsAt(Y).map(rd), held = [...ls, ...br.filter(b => b.knee).map(b => b.sb)].sort((a, b) => a - b), pts = [...new Set([0, ...held, ...pur, Y.S].map(rd))].sort((a, b) => a - b); for (let i = 0; i + 1 < pts.length; i++) els.push({ g: 'raf', a: at(pts[i]), b: at(pts[i + 1]), s: sec.raf });
  ls.forEach((s, q) => { const x = s * cb, base = N(x, zb), mid = br.filter(b => b.q === q).map(b => b.knee ? b.za : b.zb)[0]; sup[base] = driven ? 'fix' : 'pin'; const tp = at(s);
    if (mid != null) { const m = N(x, mid); els.push({ g: 'leg', a: base, b: m, s: sec.leg, pa: !driven, q }, { g: 'leg', a: m, b: tp, s: sec.leg, pb: 1, q }); } else els.push({ g: 'leg', a: base, b: tp, s: sec.leg, pa: !driven, pb: 1, q }); });
  br.forEach(b => els.push({ g: 'br', a: b.knee ? N(b.sa * cb, b.za) : N(b.sa * cb, zb), b: b.knee ? at(b.sb) : N(b.sb * cb, b.zb), s: sec.br, pa: 1, pb: 1 }));
  /* two unit cases, 1 kPa of weight and 1 kPa of wind lift; every combination is a sum of the two */
  const a = CONT * Y.S / pur.length, U = solveFrame(nodes, els, sup, [pur.map(s => [at(s), 0, -a]), pur.map(s => [at(s), -sb * a, cb * a])]); if (!U) return null; const [D, W] = U, legs = Object.keys(sup), tops = pts.map(at);
  const run = (g, w) => { const m = { raf: { M: 0, C: 0 }, leg: { M: 0, C: 0 }, br: { M: 0, C: 0, T: 0, L: 0 } }; D.els.forEach((d, i) => { const e = W.els[i], q = m[d.g], N = g * d.N + w * e.N; q.M = Math.max(q.M, Math.abs(g * d.Ma + w * e.Ma), Math.abs(g * d.Mb + w * e.Mb)); q.C = Math.max(q.C, N); if (q.T != null) { q.T = Math.max(q.T, -N); q.L = Math.max(q.L, d.L); } });
    m.pull = Math.max(0, ...legs.map(n => -(g * D.R[n][1] + w * W.R[n][1]))); m.sway = Math.max(...tops.map(n => Math.abs(g * D.u[2 * n] + w * W.u[2 * n]))); return m; }; /* w: wind normal to the modules, + = uplift */
  const F = { dn: run(1.35 * P.g, -1.5 * P.dn), up: run(P.g, 1.5 * P.up), ex: run(0.9 * P.g, 1.5 * P.up), sD: run(P.g, -P.dn), sU: run(P.g, P.up) };
  F.a = Math.max(held[0], ...held.slice(1).map((p, i) => p - held[i])); return F; }
const uRaf = (F, P, s, sp) => Math.max(sp * (F.dn.raf.M / mrd(s) + F.dn.raf.C * 1.1e3 / (s.A * s.eff * s.fy)), sp * (F.up.raf.M / mrd(s, 1) + F.up.raf.C * 1.1e3 / (s.A * s.eff * s.fy)), 0.0092 * sp * Math.max(P.g + P.dn, P.up - P.g) * (F.a * 1000) ** 4 / (E * s.Ix) / (F.a * 5));
const uLeg = (F, s, h, sp) => Math.max(...[F.dn, F.up].map(f => sp * (f.leg.C / buck(s, Math.max(0.5, h)) + f.leg.M / mrd(s))));
const uDiag = (F, s, sp) => { const l = F.dn.br.L; return Math.max(...[F.dn, F.up].map(f => sp * Math.max(f.br.C / buck(s, l), f.br.T * 1.1e3 / (s.A * 0.75 * s.fy))), l * 1000 / s.i / 200); }; /* tension on the section less its bolt holes */

/* pull-out of a driven / grouted post: the uplift of the worst leg ÷ the skin friction on its buried box perimeter */
const uPull = (F, s, k, L, sp) => { const g = k === 'drill' ? 'rock' : L.soil || 'soil'; return sp * F.ex.pull / (2 * (s.h + s.b) / 1000 * (PILE[g] || PILE.soil).emb * (FS[g] || FS.soil)); };

/* which leg bays carry the diagonal: the last (tallest) bay, and the first one too on wide planes */
export const diagBays = nL => nL < 2 ? [] : nL >= 5 ? [0, nL - 2] : [nL - 2];
/* X-braced bays along the table. Driven posts hold themselves, so one bay near the middle for every ~40 m (Solarport manual). On roof bases: one in the middle of a short table, both ends of a long one, at most ~25 m apart */
export function xBays(nf, sp, driven) { const nb = nf - 1; if (nb <= 0) return []; const Lb = nb * sp; if (driven) { const k = Math.max(1, Math.round(Lb / 40)); return [...new Set(Array.from({ length: k }, (_, i) => Math.min(nb - 1, Math.floor((i + 0.5) * nb / k))))]; }
  if (Lb <= 14) return [Math.floor(nb / 2)]; const k = Math.max(1, Math.ceil(Lb / 25)); return [...new Set(Array.from({ length: k + 1 }, (_, i) => Math.round(i * (nb - 1) / k)))]; }
const OVR = [0.207, 0.145, 0.113, 0.092, 0.078, 0.067, 0.059]; /* overhang ÷ rafter length that balances the moments, by number of legs */
export const legLine = (S, nL, e) => Array.from({ length: nL }, (_, k) => e + (S - 2 * e) * k / Math.max(1, nL - 1));
/* frames of one table. The spacing is rounded down to 5 cm so the site measures 3.00 and not 3.03 m, and the ends take the rest while the purlin overhang stays ≤ 0.35 × spacing */
export const framesOf = (Lt, ov, span) => { const nf = Math.max(2, Math.ceil(Math.max(0, Lt - 2 * ov) / span - 1e-6) + 1), s0 = (Lt - 2 * ov) / (nf - 1), s1 = Math.floor(s0 * 20 + 1e-6) / 20, o1 = (Lt - (nf - 1) * s1) / 2; return s1 > 0.5 && o1 <= Math.max(ov, 0.35 * s1) ? { nf, sp: s1, ov: o1 } : { nf, sp: s0, ov }; };

function tableGroups(Y) { const m = {}; Y.tables.forEach(t => { const k = Math.round(t.len * 100), r = 2 * Math.min(Y.nr, Math.max(1, Math.round(t.mods.length / t.cols))) || 2 * Y.nr; const o = m[k + '|' + r] || (m[k + '|' + r] = { L: k / 100, r, n: 0 }); o.n++; }); return Object.values(m); }

/* check a given structure (typed by hand, or the result of the search); FF: the frame solver, or a remembering one during the search */
export function check(Y, L, D, FF = frameForces) { const P = loads(Y, L), sb = Math.sin(Y.b), hr = Y.h1 + D.e2 * sb, k = fixKind(L, Y.gnd), u = {}, any = PILES[1], F = FF(Y, P, D.nL, D.e, k, { raf: D.raf || any, leg: D.leg || any, br: D.br || any }, D.full); if (!F) return null;
  if (D.rail && D.rail.W) u.rail = uRail(P, D.rail, Y.mS / 2, D.sp, D.nf); if (D.raf && D.raf.W) u.raf = uRaf(F, P, D.raf, D.sp); if (D.leg && D.leg.W) u.leg = uLeg(F, D.leg, hr, D.sp); if (D.br && D.br.i) u.br = uDiag(F, D.br, D.sp);
  if (k === 'pile' || k === 'drill') u.pull = uPull(F, D.leg || any, k, L, D.sp); u.sway = Math.max(F.sD.sway, F.sU.sway) * D.sp / (hr / 100); /* sideways ≤ height/100 */
  return { P, F, u, hr }; }

const MEMO = new Map();
/* the search: { span, nL, e, ov, rail, raf, leg, br, jd, u } */
export function optimize(Y, L) { const gr = tableGroups(Y), k = fixKind(L, Y.gnd), key = JSON.stringify([Y.S, Y.b, Y.h1, Y.mS, Y.mU, Y.nr, Y.gnd ? 1 : 0, Y.modKg || 0, L.wind || 0, L.soil || '', k, gr]); if (MEMO.has(key)) return MEMO.get(key);
  const S = Y.S, sb = Math.sin(Y.b), cb = Math.cos(Y.b), P = loads(Y, L), minL = Math.min(...gr.map(g => g.L)), emb = k === 'pile' || k === 'drill' ? (PILE[k === 'drill' ? 'rock' : L.soil || 'soil'] || PILE.soil).emb : 0, mn = Y.gnd ? {} : minRoof(Y.h1), legSet = atLeast(emb ? PILES : LEGS, mn.leg), rafSet = atLeast(RAF, mn.raf), railSet = atLeast(RAIL, mn.rail);
  const run0 = S * (1 - 2 * OVR[0]), nMin = Math.min(OVR.length + 1, Math.max(2, Math.ceil(run0 / 4.5 - 1e-9) + 1)), nMax = Math.min(OVR.length + 1, Math.max(nMin, Math.ceil(run0 / 2.2) + 1)); let soft = null; const ok = [];
  for (let nL = nMin; nL <= nMax; nL++) for (const full of nL === 2 && !emb ? [false, true] : [false]) for (const fe of [1, 0.85, 0.7, 0.55]) { /* legs further apart hold the push of the wind better, legs closer in bend the rafter less; on roof bases a full diagonal is tried too, because the bases do not hold a moment */ const e = S * OVR[nL - 2] * fe, e2 = S - e, hr = Y.h1 + e2 * sb, legTot = legLine(S, nL, e).reduce((q, s) => q + Y.h1 + s * sb + emb, 0), seen = new Map(), FF = (y, p, n, x, q, c, fu) => { const id = c.raf.n + c.leg.n + c.br.n; if (!seen.has(id)) seen.set(id, frameForces(y, p, n, x, q, c, fu)); return seen.get(id); }, /* forces per metre of table do not depend on the spacing */ F = FF(Y, P, nL, e, k, { raf: rafSet[2], leg: legSet[1], br: DIAG[2] }, full); if (!F) continue;
    const brL = bracesOf(Y, nL, e, emb ? 0.3 : 0.5, full).reduce((q, b) => q + Math.hypot((b.sb - b.sa) * cb, b.zb - b.za), 0);
    for (let span = 1.5; span <= (Y.gnd ? 4.51 : 3.51); span += 0.1) { const ov = Math.max(0.3, Math.min(0.8, 0.2 * span, 0.2 * minL)), T = gr.map(g => Object.assign({ g }, framesOf(g.L, ov, span))), w = T.reduce((q, t) => t.sp > q.sp ? t : q, T[0]), sp = w.sp;
      const nfMin = Math.min(...T.filter(t => t.sp > sp * 0.95).map(t => t.nf)), rail = railSet.find(s => uRail(P, s, Y.mS / 2, sp, nfMin) <= 1), nf = T.reduce((q, t) => q + t.nf * t.g.n, 0); if (!rail) continue;
      let D = null, G = F, W0 = 0; for (let it = 0; it < 6; it++) { const f = G, m = it ? 0.97 : 1, stiff = legSet.filter(s => s.Ix > W0), last = A => A[A.length - 1], raf = rafSet.find(s => uRaf(f, P, s, sp) <= m) || last(rafSet), legOk = s => uLeg(f, s, hr, sp), leg = (emb && stiff.find(s => Math.max(legOk(s), uPull(f, s, k, L, sp)) <= m)) || stiff.find(s => legOk(s) <= m) || last(legSet), /* a bigger post also holds better in the ground */ br = DIAG.find(s => uDiag(f, s, sp) <= m) || last(DIAG);
        const kg = nf * (legTot * leg.kg + (S + 0.05) * raf.kg + brL * br.kg) + gr.reduce((q, g) => q + g.n * g.r * (g.L + 0.1), 0) * rail.kg; D = { span: Math.round(span * 10) / 10, nL, e, e2, full, ov, sp, nf: nfMin, legs: nf * nL, rail, raf, leg, br, kg, jd: kg * 1.3 + nf * nL * FOOT_JD[k] };
        const c = check(Y, L, D, FF); if (!c) { D = null; break; } D.u = c.u; if (['raf', 'leg', 'br', 'sway'].every(q => D.u[q] <= 1)) break; if (D.u.sway > 1) W0 = leg.Ix; G = c.F; } /* forces of the chosen sections, not of the guess */
      if (!D) continue; const mx = Math.max(...Object.values(D.u)); if (mx <= 1) ok.push(D); else if (!soft || mx < Math.max(...Object.values(soft.u)) - 1e-6) soft = D; /* nothing passes: the closest one, and the card says what is over */ } }
  /* among designs within 3 % of the cheapest, the one with the fewest legs: less to install and a lighter-looking field */
  const jd0 = Math.min(...ok.map(d => d.jd)), out = ok.filter(d => d.jd <= jd0 * 1.03).sort((a, b) => a.legs - b.legs || a.jd - b.jd)[0] || soft; if (MEMO.size > 60) MEMO.clear(); MEMO.set(key, out); return out; }
