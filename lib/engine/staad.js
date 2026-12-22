/* 📐 The designed structure as a STAAD.Pro input file (.std), so the structural engineer opens the same frame, sections and loads and signs it off instead of modelling it again.
   One table is written: the longest one. X runs along the table, Y is up, Z is the plan direction up the slope. Units: metre, kN.
   Commands follow the STAAD.Pro Technical Reference (joint coordinates, member incidences, prismatic properties, releases, truss members, member loads in local / global axes, combinations).
   Every line stays under 79 characters, plain ASCII. */
import { loads, legLine, purlinsAt } from './steel.js';

const num = (v, d = 4) => String(+(+v).toFixed(d)), sci = v => v.toExponential(4).replace('e-', 'E-').replace('e+', 'E+');
/* 1 2 3 5 → «1 TO 3 5», split over several lines with the continuation mark */
export function idList(A) { const a = [...A].sort((x, y) => x - y), out = []; for (let i = 0; i < a.length;) { let j = i; while (a[j + 1] === a[j] + 1) j++; out.push(j > i + 1 ? a[i] + ' TO ' + a[j] : j > i ? a[i] + ' ' + a[j] : '' + a[i]); i = j + 1; } return out.join(' '); }
function wrap(ids, tail) { const L = []; let q = ''; (idList(ids).match(/\d+ TO \d+|\d+/g) || []).concat(tail.match(/[A-Z]+ [-\d.]\S*|\S+/g) || []).forEach(w => { if (q.length + w.length + 1 > 72) { L.push(q + ' -'); q = ''; } q += (q ? ' ' : '') + w; }); L.push(q); return L; }

/* the space frame of one table: nodes [x, y, z], members { a, b, g, s, truss, relB, beta } and supports */
export function model(Y, ST, tid) { const T = tid != null ? ST.tables.find(t => t.id === tid) : ST.tables.reduce((q, t) => t.Lt > q.Lt ? t : q, ST.tables[0]), cb = Math.cos(Y.b), sb = Math.sin(Y.b), rd = v => Math.round(v * 1e4) / 1e4, driven = ST.driven, y0 = driven ? -0.5 : 0;
  const N = [], key = new Map(), M = [], sup = [], node = (x, y, z) => { const p = [rd(x), rd(y), rd(z)], k = p.join(); if (!key.has(k)) { N.push(p); key.set(k, N.length - 1); } return key.get(k); }, on = (x, s) => node(x, Y.h1 + s * sb, s * cb), add = (g, a, b, o) => { if (a !== b) M.push(Object.assign({ g, a, b, s: ST.sec[g] }, o)); };
  const gp = Y.nr > 1 ? (Y.S - Y.nr * Y.mS) / (Y.nr - 1) : 0, rows = Math.max(1, Math.round(T.rails / 2)), pur = purlinsAt(Y).slice(0, 2 * rows).map(rd), S = rows < Y.nr ? rows * (Y.mS + gp) - gp : Y.S;
  const Ls = legLine(Y.S, ST.nL, ST.e).map(rd), br = (ST.br || []).map(b => Object.assign({}, b, { sa: rd(b.sa), sb: rd(b.sb) })), X = Array.from({ length: T.nf }, (_, i) => T.ov + i * T.sp), H = Ls.map(s => Y.h1 + s * sb), xz = q => H[q] * 0.85;
  const S1 = Math.max(S, Ls[Ls.length - 1]), pts = [...new Set([0, ...Ls, ...br.filter(b => b.knee).map(b => b.sb), ...pur, rd(S1)])].sort((a, b) => a - b), braced = i => (T.xb || []).some(q => q === i || q + 1 === i);
  X.forEach((x, i) => { for (let k = 0; k + 1 < pts.length; k++) add('raf', on(x, pts[k]), on(x, pts[k + 1]));
    Ls.forEach((s, q) => { const z = s * cb, mid = br.filter(b => b.q === q).map(b => b.knee ? b.za : b.zb); if (braced(i) && (ST.xL || []).includes(q)) mid.push(xz(q)); const hs = [...new Set(mid.map(rd))].sort((a, b) => a - b), id = [node(x, y0, z), ...hs.map(h => node(x, h, z)), on(x, s)]; sup.push(id[0]);
      for (let k = 0; k + 1 < id.length; k++) add('leg', id[k], id[k + 1], k + 2 === id.length ? { relB: 1, beta: 90 } : { beta: 90 }); });
    br.forEach(b => add('br', b.knee ? node(x, b.za, b.sa * cb) : node(x, y0, b.sa * cb), b.knee ? on(x, b.sb) : node(x, b.zb, b.sb * cb), { truss: 1 })); });
  (T.xb || []).forEach(i => (ST.xL || []).forEach(q => { const z = Ls[q] * cb, h = xz(q); add('xb', node(X[i], y0, z), node(X[i + 1], h, z), { truss: 1 }); add('xb', node(X[i + 1], y0, z), node(X[i], h, z), { truss: 1 }); }));
  const ends = [-0.05, ...X, T.Lt + 0.05]; pur.forEach(s => { for (let i = 0; i + 1 < ends.length; i++) add('rail', on(ends[i], s), on(ends[i + 1], s), { beta: -num(Y.b * 180 / Math.PI, 3), w: 1 }); });
  return { T, N, M, sup, driven }; }

const J = s => s.k === 'S' ? (s.b - s.t) ** 3 * s.t : s.A * s.t * s.t / 3; /* torsion constant, mm⁴: closed square tube / open section */
const EN = { rail: 'PURLINS', raf: 'RAFTERS', leg: 'POSTS', br: 'FRAME BRACES', xb: 'X BRACES' }, prof = s => s.n.replace(/×/g, 'x').replace(/مربع/, 'SHS').replace(/[^\x20-\x7e]/g, '').trim();
/* the .std text; '' when a section typed by hand cannot be read */
export function staadFile(Y, L, ST, date) { if (!Y || !ST || !ST.tables.length || !['rail', 'raf', 'leg'].every(k => ST.sec[k] && ST.sec[k].Ix) || (ST.br.length && !(ST.sec.br && ST.sec.br.A)) || (!ST.sec.xb && ST.tables.some(t => t.xb.length))) return '';
  const D = model(Y, ST), P = loads(Y, L), w = Y.mS / 2, mod = (+Y.modKg > 0 ? Y.modKg / (Y.mS * Y.mU) : 12.2) * 9.81 / 1000, ids = f => D.M.map((m, i) => f(m) ? i + 1 : 0).filter(Boolean), pu = ids(m => m.w), rows = A => { const o = []; let q = ''; A.forEach(t => { if (q.length + t.length > 72) { o.push(q.trim()); q = ''; } q += t + '; '; }); if (q) o.push(q.trim()); return o; };
  const xA = s => s.A * 1e-6, sec = s => { const Iy = s.Ix ? Math.min(s.Ix, s.A * s.i * s.i) : s.A * (s.i || 0.195 * s.b) ** 2; return 'PRIS AX ' + sci(xA(s)) + ' IX ' + sci(J(s) * 1e-12) + ' IY ' + sci(Iy * 1e-12) + ' IZ ' + sci((s.Ix || Iy) * 1e-12) + ' YD ' + num(s.h / 1000) + ' ZD ' + num(s.b / 1000); };
  const o = ['STAAD SPACE', 'START JOB INFORMATION', ...(date ? ['ENGINEER DATE ' + date] : []), 'END JOB INFORMATION', 'INPUT WIDTH 79',
    '* PV TABLE ' + D.T.id + ': ' + num(D.T.Lt, 2) + ' M LONG, TILT ' + num(Y.b * 180 / Math.PI, 1) + ' DEG, ' + D.T.nf + ' FRAMES AT ' + num(D.T.sp, 2) + ' M',
    '* PRELIMINARY MODEL - TO BE CHECKED BY THE STRUCTURAL ENGINEER', ...Object.keys(EN).filter(k => ids(m => m.g === k).length).map(k => '* ' + EN[k] + ': ' + prof(ST.sec[k])),
    'UNIT METER KN', 'JOINT COORDINATES', ...rows(D.N.map((p, i) => (i + 1) + ' ' + p.map(v => num(v)).join(' '))), 'MEMBER INCIDENCES', ...rows(D.M.map((m, i) => (i + 1) + ' ' + (m.a + 1) + ' ' + (m.b + 1))),
    'DEFINE MATERIAL START', 'ISOTROPIC STEEL', 'E 2.1E+08', 'POISSON 0.3', 'DENSITY 78.5', 'ALPHA 1.2E-05', 'DAMP 0.03', 'END DEFINE MATERIAL', 'MEMBER PROPERTY'];
  Object.keys(EN).forEach(k => { const a = ids(m => m.g === k); if (a.length) o.push(...wrap(a, sec(ST.sec[k]))); });
  o.push('CONSTANTS', 'MATERIAL STEEL ALL', ...[...new Set(D.M.map(m => m.beta || 0))].filter(Boolean).flatMap(b => { const a = idList(ids(m => (m.beta || 0) === b)); return a.length < 60 ? ['BETA ' + num(b, 3) + ' MEMB ' + a] : splitBeta(b, ids(m => (m.beta || 0) === b)); }));
  o.push('SUPPORTS', ...wrap(D.sup.map(i => i + 1), D.driven ? 'FIXED' : 'PINNED'), '* POST HEADS ARE BOLTED: NO MOMENT PASSES TO THE RAFTER', 'MEMBER RELEASE', ...wrap(ids(m => m.relB), 'END MY MZ')); const tr = ids(m => m.truss); if (tr.length) o.push('MEMBER TRUSS', ...wrap(tr, ''));
  const lc = (n, t, name, body) => o.push('LOAD ' + n + ' LOADTYPE ' + t + ' TITLE ' + name, ...body), wind = v => ['MEMBER LOAD', ...wrap(pu, 'UNI Y ' + num(v * w, 4))];
  o.push('* WIND ' + num(P.v, 1) + ' M/S, Q = ' + num(P.q, 3) + ' KPA, EN 1991-1-4 TABLE 7.6 (OPEN CANOPY)', '* + LOCAL Y POINTS OUT OF THE MODULE FACE, SO A PLUS IS UPLIFT');
  lc(1, 'Dead', 'MODULES AND STEEL', ['SELFWEIGHT Y -1', 'MEMBER LOAD', ...wrap(pu, 'UNI GY ' + num(-mod * w, 4))]); lc(2, 'Wind', 'WIND DOWN (FRAMES)', wind(-P.dn)); lc(3, 'Wind', 'WIND UP (FRAMES)', wind(P.up)); lc(4, 'Wind', 'WIND DOWN (LOCAL, PURLINS ONLY)', wind(-P.pDn)); lc(5, 'Wind', 'WIND UP (LOCAL, PURLINS ONLY)', wind(P.pUp));
  [[11, '1.35D + 1.5W DOWN', '1 1.35 2 1.5'], [12, '1.0D + 1.5W UP', '1 1.0 3 1.5'], [13, '0.9D + 1.5W UP (FOUNDATIONS)', '1 0.9 3 1.5'], [14, '1.35D + 1.5W LOCAL DOWN (PURLINS)', '1 1.35 4 1.5'], [15, '1.0D + 1.5W LOCAL UP (PURLINS)', '1 1.0 5 1.5'], [21, 'SERVICE D + W DOWN', '1 1.0 2 1.0'], [22, 'SERVICE D + W UP', '1 1.0 3 1.0']].forEach(([n, t, f]) => o.push('LOAD COMB ' + n + ' ' + t, f));
  o.push('PERFORM ANALYSIS PRINT STATICS CHECK', 'LOAD LIST 11 TO 13', 'PRINT SUPPORT REACTION', 'PRINT MAXFORCE ENVELOPE NSECTION 10', 'LOAD LIST 21 22', 'PRINT JOINT DISPLACEMENTS', 'FINISH'); return o.join('\r\n') + '\r\n'; }
/* BETA has its member list at the end, so a long list becomes several commands */
function splitBeta(b, ids) { const out = []; let q = []; idList(ids).match(/\d+ TO \d+|\d+/g).forEach(w => { if (q.concat(w).join(' ').length > 55) { out.push(q); q = []; } q.push(w); }); if (q.length) out.push(q); return out.map(x => 'BETA ' + num(b, 3) + ' MEMB ' + x.join(' ')); }
