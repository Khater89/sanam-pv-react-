/* 🏗 Lightest / cheapest steel for the module tables, checked by hand-calculation formulas for every project (not a fixed 2 m frame spacing).
   It tries every frame spacing and number of legs, gives every member the lightest stock section that passes, and keeps the cheapest total
   (steel + one foundation per leg). Fewer frames = fewer piles and less steel in the drawing, until the members or the pile pull-out stop it.
   Loads   : wind EN 1991-1-4 Table 7.6 (monopitch canopy, open underneath): cf for frames and foundations, cp,net zone A for the purlins;
             own weight of the modules and steel; at least 0.40 kPa downward (snow / maintenance).
   Checks  : EN 1990 combinations 1.35 G + 1.5 W and 1.5 W − G; bending with an effective-section factor for thin cold-formed walls (and 0.75 for the
             unrestrained flange under uplift); deflection L/200; column buckling EN 1993-1-1 curve c; pile pull-out by skin friction.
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
const RAIL = kgUp([[41, 41, 7, 1.5], [41, 41, 7, 2], [60, 40, 12, 1.5], [70, 40, 15, 1.5], [80, 40, 15, 1.5], [80, 40, 15, 2], [100, 50, 15, 1.5], [100, 50, 15, 2], [120, 50, 20, 1.5], [120, 50, 20, 2], [140, 50, 20, 2], [160, 60, 20, 2], [180, 60, 20, 2], [200, 70, 20, 2], [200, 70, 20, 2.5]].map(a => secC(...a)));
const RAF = kgUp([[41, 41, 7, 2], [41, 41, 7, 2.5], [60, 40, 12, 2], [80, 40, 15, 2], [100, 50, 15, 2], [100, 50, 15, 2.5], [120, 50, 20, 2], [120, 50, 20, 2.5], [140, 60, 20, 2], [140, 60, 20, 2.5], [160, 60, 20, 2.5], [180, 70, 20, 2.5], [200, 70, 20, 2.5], [200, 70, 20, 3], [250, 75, 20, 3]].map(a => secC(...a)));
const PILES = kgUp([[100, 50, 15, 2.5], [120, 50, 20, 2.5], [120, 50, 20, 3], [140, 60, 20, 3], [160, 60, 20, 3], [180, 70, 20, 3], [200, 70, 20, 4]].map(a => secC(...a)));
const LEGS = kgUp([secC(41, 41, 7, 2), secC(41, 41, 7, 2.5), ...[[40, 2], [50, 2], [50, 3], [60, 3], [80, 3], [100, 3], [100, 4], [120, 4], [150, 5], [200, 6]].map(a => secSHS(...a))]);
const DIAG = kgUp([...[[60, 3], [80, 3], [100, 3], [120, 4], [150, 5]].map(a => secSHS(...a)), ...[[41, 41, 7, 1.5], [41, 41, 7, 2], [60, 40, 12, 2], [80, 40, 15, 2], [100, 50, 15, 2], [120, 50, 20, 2], [140, 60, 20, 2.5]].map(a => secC(...a))]);
export const XBR = { k: 'L', n: 'L 40×40×3 مجلفن', h: 40, b: 40, t: 3, kg: 1.84 }; /* X-brace: works in tension only */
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
const uRaf = (P, s, sp, e, a, nL) => { const f = nL > 2 ? 0.107 : 0.125, d = nL > 2 ? 0.0069 : 0.013, M = q => q * Math.max(e * e / 2, nL > 2 ? f * a * a : Math.abs(f * a * a - e * e / 2)), q1 = sp * Math.max(P.g + P.dn, P.up - P.g);
  return Math.max(M(sp * (1.35 * P.g + 1.5 * P.dn)) / mrd(s), M(sp * Math.max(0, 1.5 * P.up - P.g)) / mrd(s, 1), d * q1 * (a * 1000) ** 4 / (E * s.Ix) / (a * 5)); };
const frameF = (P, Y, sp, nL, run, hr) => { const A = sp * Y.S, cb = Math.cos(Y.b), sb = Math.sin(Y.b), sh = nL === 2 ? 0.5 : 1.15 / (nL - 1), W = Math.max(P.dn, P.up), H = 1.5 * W * A * sb; /* kN: the most loaded leg, the push of the wind on the frame */
  return { H, dn: sh * A * (1.35 * P.g + 1.5 * P.dn * cb) + H * hr * 0.5 / Math.max(0.5, run), up: Math.max(0, sh * A * (1.5 * P.up * cb - 0.9 * P.g)) }; };
const uLeg = (F, s, h, nL) => F.dn / buck(s, Math.max(0.5, h)) + F.H / nL * 0.3 / mrd(s); /* + bending at the foot below the diagonal (0.3 m arm) */
const uDiag = (F, s, l, run, nD) => Math.max(F.H / nD * l / Math.max(0.4, run) / buck(s, l), l * 1000 / s.i / 250);

/* pull-out of a driven / grouted post: the wind uplift of the leg ÷ the skin friction on its buried box perimeter */
const uPull = (F, s, k, L) => { const g = k === 'drill' ? 'rock' : L.soil || 'soil'; return F.up / (2 * (s.h + s.b) / 1000 * (PILE[g] || PILE.soil).emb * (FS[g] || FS.soil)); };

/* which leg bays carry the diagonal: the last (tallest) bay, and the first one too on wide planes */
export const diagBays = (nL, all) => nL < 2 ? [] : all ? Array.from({ length: nL - 1 }, (_, q) => q) : nL >= 5 ? [0, nL - 2] : [nL - 2];
/* X-braced bays along the table: one in the middle of a short table, both ends of a long one, and at most ~25 m between them */
export function xBays(nf, sp) { const nb = nf - 1; if (nb <= 0) return []; const Lb = nb * sp; if (Lb <= 14) return [Math.floor(nb / 2)]; const k = Math.max(1, Math.ceil(Lb / 25)); return [...new Set(Array.from({ length: k + 1 }, (_, i) => Math.round(i * (nb - 1) / k)))]; }
const OVR = [0.207, 0.145, 0.113, 0.092, 0.078, 0.067, 0.059]; /* overhang ÷ rafter length that balances the moments, by number of legs */
export const legLine = (S, nL, e) => Array.from({ length: nL }, (_, k) => e + (S - 2 * e) * k / Math.max(1, nL - 1));
export const framesOf = (Lt, ov, span) => { const nf = Math.max(2, Math.ceil(Math.max(0, Lt - 2 * ov) / span - 1e-6) + 1); return { nf, sp: (Lt - 2 * ov) / (nf - 1) }; };

function tableGroups(Y) { const m = {}; Y.tables.forEach(t => { const k = Math.round(t.len * 100), r = 2 * Math.min(Y.nr, Math.max(1, Math.round(t.mods.length / t.cols))) || 2 * Y.nr; const o = m[k + '|' + r] || (m[k + '|' + r] = { L: k / 100, r, n: 0 }); o.n++; }); return Object.values(m); }

/* check a given structure (typed by hand, or the result of the search) */
export function check(Y, L, D) { const P = loads(Y, L), run = D.e2 - D.e, a = run / (D.nL - 1), cb = Math.cos(Y.b), sb = Math.sin(Y.b), hr = Y.h1 + D.e2 * sb, F = frameF(P, Y, D.sp, D.nL, run * cb, hr), nD = diagBays(D.nL, D.dgAll).length, l = Math.hypot(a * cb, hr * 0.8), k = fixKind(L, Y.gnd), u = {};
  if (D.rail && D.rail.W) u.rail = uRail(P, D.rail, Y.mS / 2, D.sp, D.nf); if (D.raf && D.raf.W) u.raf = uRaf(P, D.raf, D.sp, D.e, a, D.nL); if (D.leg && D.leg.W) u.leg = uLeg(F, D.leg, hr, D.nL);
  if (D.br && D.br.i && nD) u.br = uDiag(F, D.br, l, a * cb, nD); if (k === 'pile' || k === 'drill') u.pull = uPull(F, D.leg || { h: 120, b: 50 }, k, L);
  return { P, F, u, l, nD, hr, a }; }

const MEMO = new Map();
/* the search: { span, nL, e, ov, rail, raf, leg, br, jd, u } */
export function optimize(Y, L) { const gr = tableGroups(Y), k = fixKind(L, Y.gnd), key = JSON.stringify([Y.S, Y.b, Y.h1, Y.mS, Y.mU, Y.nr, Y.gnd ? 1 : 0, Y.modKg || 0, L.wind || 0, L.soil || '', k, gr]); if (MEMO.has(key)) return MEMO.get(key);
  const S = Y.S, sb = Math.sin(Y.b), cb = Math.cos(Y.b), P = loads(Y, L), minL = Math.min(...gr.map(g => g.L)), emb = k === 'pile' || k === 'drill' ? (PILE[k === 'drill' ? 'rock' : L.soil || 'soil'] || PILE.soil).emb : 0, legSet = emb ? PILES : LEGS;
  const run0 = S * (1 - 2 * OVR[0]), nMin = Math.min(OVR.length + 1, Math.max(2, Math.ceil(run0 / 4.5 - 1e-9) + 1)), nMax = Math.min(OVR.length + 1, Math.max(nMin, Math.ceil(run0 / 2.2) + 1)); let soft = null; const ok = [];
  for (let nL = nMin; nL <= nMax; nL++) { const e = S * OVR[nL - 2], e2 = S - e, run = (e2 - e), a = run / (nL - 1), hr = Y.h1 + e2 * sb, legTot = legLine(S, nL, e).reduce((q, s) => q + Y.h1 + s * sb + emb, 0), nD = diagBays(nL).length, l = Math.hypot(a * cb, hr * 0.8);
    for (let span = 1.5; span <= (Y.gnd ? 4.51 : 3.51); span += 0.1) { const ov = Math.max(0.3, Math.min(0.8, 0.2 * span, 0.2 * minL)), T = gr.map(g => Object.assign({ g }, framesOf(g.L, ov, span))), w = T.reduce((q, t) => t.sp > q.sp ? t : q, T[0]), F = frameF(P, Y, w.sp, nL, run * cb, hr);
      const nfMin = Math.min(...T.filter(t => t.sp > w.sp * 0.95).map(t => t.nf)), pick = (A, u) => A.find(s => u(s) <= 1), rail = pick(RAIL, s => uRail(P, s, Y.mS / 2, w.sp, nfMin)), raf = pick(RAF, s => uRaf(P, s, w.sp, e, a, nL)), legOk = s => uLeg(F, s, hr, nL), leg = (emb && pick(legSet, s => Math.max(legOk(s), uPull(F, s, k, L)))) || pick(legSet, legOk), /* a bigger post also holds better in the ground */ br = pick(DIAG, s => uDiag(F, s, l, a * cb, nD)); if (!rail || !raf || !leg || !br) continue;
      const nf = T.reduce((q, t) => q + t.nf * t.g.n, 0), kg = nf * (legTot * leg.kg + (S + 0.05) * raf.kg + nD * l * br.kg) + gr.reduce((q, g) => q + g.n * g.r * (g.L + 0.1), 0) * rail.kg, jd = kg * 1.3 + nf * nL * FOOT_JD[k];
      const D = { span: Math.round(span * 10) / 10, nL, e, e2, ov, sp: w.sp, nf: nfMin, legs: nf * nL, rail, raf, leg, br, kg, jd }; D.u = check(Y, L, D).u; if (D.u.pull > 1) { if (!soft || D.u.pull < soft.u.pull - 1e-6) soft = D; continue; } ok.push(D); } }
  /* among designs within 3 % of the cheapest, the one with the fewest legs: less to install and a lighter-looking field */
  const jd0 = Math.min(...ok.map(d => d.jd)), out = ok.filter(d => d.jd <= jd0 * 1.03).sort((a, b) => a.legs - b.legs || a.jd - b.jd)[0] || soft; if (MEMO.size > 60) MEMO.clear(); MEMO.set(key, out); return out; }
