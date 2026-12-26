/* The usual objects of a Jordanian roof, put on it by themselves the first time a roof is drawn: a stair room, ten water tanks and the air-conditioning
   outdoor units, in their typical sizes (OBJ_PRESETS). They stand in tidy blocks along the rear side of the roof (the side away from the sun), square to the
   building, so the free area in front stays in one piece and they shade it the least. Every one is an ordinary object: move, resize, delete, add. */
import * as RF from './roof';
import { presetOf, rectPts } from './objects';

export const STD = { tanks: 10, ac: 4 };
const r2 = x => Math.round(x * 100) / 100;

/* what the objects looked like when the tool placed them: equal = nobody touched them yet, so a redrawn outline may place them again */
export const roofObjs = R => (R.bld || []).filter(b => b.ref !== 'ground' && b.kind !== 'neighbour');
export function stdSig(R) { const s = JSON.stringify(roofObjs(R).map(b => [b.kind, b.name, b.h, b.pts])); let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }
export const stdKept = R => !!(R.lay && R.lay.stdK && roofObjs(R).length && R.lay.stdK === stdSig(R));

export function stdObjs(R) { const P = R.pts; if (!P || P.length < 3) return []; const A = Math.abs(RF.area(P)); if (A < 25) return [];
  const az = RF.layAz(R), F = RF.frame(az), PF = P.map(p => [p[0] * F.u[0] + p[1] * F.u[1], p[0] * F.f[0] + p[1] * F.f[1]]), us = PF.map(p => p[0]), vs = PF.map(p => p[1]), u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs), used = [];
  const segD = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0; return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
  const edge = (x, y) => PF.reduce((d, p, i) => Math.min(d, segD(x, y, p, PF[(i + 1) % PF.length])), 1e9);
  const free = (a, b, w, l, m) => { if (used.some(q => a < q[2] + 0.8 && a + w > q[0] - 0.8 && b < q[3] + 0.8 && b + l > q[1] - 0.8)) return false; // 0.8 m to walk between the blocks
    if (PF.some(p => p[0] > a && p[0] < a + w && p[1] > b && p[1] < b + l)) return false; const nu = Math.ceil(w / 0.5), nv = Math.ceil(l / 0.5);
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { if (i && j && i < nu && j < nv) continue; const x = a + w * i / nu, y = b + l * j / nv; if (!RF.inside(PF, x, y) || edge(x, y) < m - 1e-6) return false; } return true; };
  const spot = (w, l, m) => { for (let b = v0 + m; b + l <= v1 - m + 1e-6; b += 0.25) for (let a = u0 + m; a + w <= u1 - m + 1e-6; a += 0.25) if (free(a, b, w, l, m)) return [a, b]; return null; };
  const out = [], put = (k, name, a, b) => { const p = presetOf(k), c = RF.toW(F, a + p.w / 2, b + p.l / 2), rect = { cx: r2(c[0]), cy: r2(c[1]), w: p.w, l: p.l, rot: Math.round(az * 10) / 10 }; out.push({ hAuto: true, std: 1, name, kind: k, rect, pts: rectPts(rect), h: p.h, ref: 'roof', hg: '' }); };
  /* n equal objects as one block, in the shape that goes furthest back; fewer when the roof can't take them all */
  const block = (k, n, shapes, gap, most) => { const p = presetOf(k); for (let q = n; q >= 1; q -= q > 2 ? 2 : 1) { let best = null; if (q * p.w * p.l > A * most && q > 2) continue;
      for (const c of shapes(q)) { const rows = Math.ceil(q / c), w = c * p.w + (c - 1) * gap, l = rows * p.l + (rows - 1) * gap, s = spot(w, l, 0.4); if (s && (!best || s[1] + l < best.s[1] + best.l - 0.01)) best = { s, c, l }; }
      if (best) { const { s, c } = best, rows = Math.ceil(q / c); used.push([s[0], s[1], s[0] + c * p.w + (c - 1) * gap, s[1] + rows * p.l + (rows - 1) * gap]);
        for (let i = 0; i < q; i++) put(k, p.name + ' ' + (i + 1), s[0] + (i % c) * (p.w + gap), s[1] + Math.floor(i / c) * (p.l + gap)); return; } } };
  const st = presetOf('stair'), s = A >= 40 ? spot(st.w, st.l, 0.1) : null; if (s) { used.push([s[0], s[1], s[0] + st.w, s[1] + st.l]); put('stair', st.name, s[0], s[1]); }
  block('tank', STD.tanks, q => [Math.ceil(q / 2), q, 2, Math.ceil(q / 3)].filter((x, i, a) => x > 0 && a.indexOf(x) === i), 0.3, 0.2);
  block('ac', A < 80 ? 2 : STD.ac, q => [q, Math.ceil(q / 2), 1].filter((x, i, a) => a.indexOf(x) === i), 0.5, 0.1);
  return out; }
export const stdText = L => { const n = k => L.filter(b => b.kind === k).length; return [n('stair') ? 'بيت درج' : '', n('tank') ? n('tank') + ' خزانات' : '', n('ac') ? n('ac') + ' وحدات تكييف' : ''].filter(Boolean).join(' و'); };
