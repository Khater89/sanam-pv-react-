/* Sanam PV — the electrical equipment drawn from the inside, for every 3D view (main 3D, execution tracing), at real sizes in metres:
   - combinerBox: the string collection box. Each string's + and − come in by their gland, through a gPV fuse holder (or a terminal when IEC 62548 needs no fuse),
     onto the + and − bars of their own group (a string inverter: one group per MPPT; a central inverter: one group), then the load-break switch and the output pair;
     SPD, string monitoring, PE bar, cover and open door.
   - container: the station's ISO container with the inverters back to the walls, a DC cabinet under each one (switch per MPPT, or NH fuses for a central inverter, SPD),
     the AC cable tray, the LV board (a breaker per inverter, bars, SPD, CTs + meter, main ACB), ventilation, auxiliary board, fire detection and earthing.
   - dcBoard / acBoard: the same boards for small systems.
   Sizes: Sungrow PVS-16…24MH box 0.95 × 0.73 × 0.275 m, IP65; SG3125HV-MV / MVS stations 6.058 × 2.438 × 2.896 m.
   Everything goes through a kit() that draws equal shapes in one call each, so a plant with hundreds of boxes stays light. Every part can carry a card
   { title, lines } opened by a click: kit meshes have userData.cards[instanceId]. */
import * as THREE from 'three';
import { BAR } from '@/lib/engine/busbar';

const UP = new THREE.Vector3(0, 1, 0);
/* a frame: origin (THREE.Vector3) and yaw. Local x = along the equipment, y = up, z = its front */
export const frame = (o, a) => new THREE.Matrix4().compose(o, new THREE.Quaternion().setFromAxisAngle(UP, a || 0), new THREE.Vector3(1, 1, 1));
const at = (F, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(F);

export function kit(root) { const L = { box: [], cyl: [], glass: [] }, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();
  const put = (l, F, x, y, z, w, h, d, col, card, rot) => { P.set(x, y, z); Q.setFromEuler(rot ? E.set(rot[0] || 0, rot[1] || 0, rot[2] || 0) : E.set(0, 0, 0)); S.set(w, h, d); M.compose(P, Q, S); l.push([new THREE.Matrix4().multiplyMatrices(F, M), col, card || null]); };
  const K = {
    /* y = the bottom of the part, like the other drawings */
    box: (F, x, y, z, w, h, d, col, card, rot) => put(L.box, F, x, y + h / 2, z, w, h, d, col, card, rot),
    glass: (F, x, y, z, w, h, d, col, card, rot) => put(L.glass, F, x, y + h / 2, z, w, h, d, col, card, rot),
    cyl: (F, x, y, z, r, h, col, card, rot) => put(L.cyl, F, x, y + h / 2, z, 2 * r, h, 2 * r, col, card, rot),
    /* a cable along straight legs in the frame */
    wire: (F, pts, r, col, card) => { for (let i = 1; i < pts.length; i++) { const a = at(F, ...pts[i - 1]), b = at(F, ...pts[i]), n = a.distanceTo(b); if (n < 1e-3) continue;
      M.compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), new THREE.Vector3(2 * r, n + r, 2 * r)); L.cyl.push([M.clone(), col, card || null]); } },
    count: () => L.box.length + L.cyl.length + L.glass.length,
    flush: () => { const out = [], mk = (l, geo, mat, sh) => { if (!l.length) return; const im = new THREE.InstancedMesh(geo, mat, l.length), c = new THREE.Color(); l.forEach(([m, col], i) => { im.setMatrixAt(i, m); im.setColorAt(i, c.set(col)); });
        im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); im.castShadow = sh; im.receiveShadow = sh; im.userData.noPick = 1; im.userData.cards = l.map(x => x[2]); root.add(im); out.push(im); };
      mk(L.box, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.1 }), true);
      mk(L.cyl, new THREE.CylinderGeometry(0.5, 0.5, 1, 10), new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.1 }), true);
      mk(L.glass, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.16, depthWrite: false, roughness: 0.3 }), false);
      L.box = []; L.cyl = []; L.glass = []; return out; } };
  return K; }

/* the card under a click on the kit meshes: a solid part wins over the cover in front of it; null when nothing with a card is hit */
export function kitHit(ray, meshes) { const hs = ray.intersectObjects(meshes, false).filter(h => h.object.userData.cards && h.object.userData.cards[h.instanceId]); if (!hs.length) return null;
  const h = hs.find(q => !q.object.material.transparent) || hs[0], m = new THREE.Matrix4(); h.object.getMatrixAt(h.instanceId, m); return { card: h.object.userData.cards[h.instanceId], m, p: h.point, d: h.distance }; }

const n1 = x => Math.round(x * 10) / 10, CU = '#b87333';
const SPDT = { title: 'مانعة الصواعق SPD DC Type 2', lines: ['موصولة من قضيب + للأرض ومن قضيب − للأرض', 'لما يصير جهد زايد من صاعقة قريبة بتحوّله للأرض قبل ما يوصل للانفيرتر', 'الشباك الأخضر = سليمة، الأحمر = بدها تبديل'] };

/* the outside size of a box from its strings: 10 × 85 mm fuse holders are ~36 mm wide each */
export const boxSize = b => { const n = b.groups.reduce((a, g) => a + g.ss.length, 0), G = b.groups.length; return { n, G, w: Math.max(0.62, Math.max(n * 0.04 + (G - 1) * 0.03, G * 0.115) + 0.3), h: 0.86, d: 0.28 }; };

/* b: { id, groups: [{ mp, ss: [string numbers] }], fuse (A, 0 = none), why, iso (A), bus (A), Io (A), ucpv (V), A (mm²), np, inv (number) }
   o: { y: height of its bottom, wall: true = no posts, lite: true = only the box, the bars and the switch (whole plant from far) }
   → { ins: [[+ point, − point]], out: point, paths: { string: points through the box }, w, h } in world coordinates */
export function combinerBox(K, F, b, o) { o = o || {}; const z = boxSize(b), y0 = o.y == null ? 0.7 : o.y, W = z.w, H = z.h, D = z.d, R = { ins: [], paths: {}, w: W, h: H }, Y = f => y0 + H * f, nm = 'صندوق التجميع ' + b.id;
  const SN = k => typeof k === 'number' ? 'S' + k : k, whole = b.card || { title: '📦 ' + nm + ' · ' + z.n + ' string', lines: b.lines || [b.groups.length > 1 ? b.groups.length + ' مجموعات، كل مجموعة لـ MPPT لحاله' : 'كل الـ strings على زوج قضبان واحد', 'صندوق ' + W.toFixed(2) + ' × ' + H.toFixed(2) + ' × ' + D.toFixed(2) + ' m، IP65'] };
  if (!o.wall) { [-W * 0.36, W * 0.36].forEach(x => K.box(F, x, y0 - (o.y == null ? 0.7 : Math.min(0.7, o.y)), -D / 2 - 0.03, 0.05, H + Math.min(0.7, y0), 0.05, '#78716c')); K.box(F, 0, Y(1) + 0.06, 0.03, W + 0.16, 0.02, D + 0.2, '#94a3b8', { title: 'مظلة', lines: ['بتحمي الصندوق من الشمس المباشرة: الفيوز بيتحمل أقل كل ما سخن'] }); }
  K.box(F, 0, y0, -D / 2, W, H, 0.015, '#d1d5db', whole); K.box(F, 0, y0, 0, W, 0.012, D, '#cbd5e1', whole); K.box(F, 0, Y(1), 0, W, 0.012, D, '#cbd5e1', whole); [-1, 1].forEach(s => K.box(F, s * W / 2, y0, 0, 0.012, H, D, '#cbd5e1', whole));
  K.glass(F, 0, y0, D / 2, W, H, 0.01, '#fde68a', whole);
  /* groups side by side; the SPD, the monitoring and the PE bar on the right */
  const x0 = -W / 2 + 0.07, xr = W / 2 - 0.12, use = xr - 0.09 - x0, step = use / (z.n + (z.G - 1) * 0.7), zf = -0.05; let x = x0 + step / 2, i = 0;
  b.groups.forEach((g, gi) => { const n = g.ss.length, a = x - step * 0.45, e = x + (n - 1) * step + step * 0.45, gm = (a + e) / 2, gw = Math.max(0.05, e - a), lab = g.mp ? 'MPPT' + g.mp : nm, sum = g.ss.map(SN).join(' + ');
    const cb = p => ({ title: 'قضيب ' + p + ' · ' + lab, lines: ['نحاس ' + b.bus + ' A: عليه ' + n + ' string (' + sum + ')', 'التيار التصميمي = 1.25 × Isc × ' + n + ' ≤ ' + n1(b.Io) + ' A', g.mp ? 'قضبان كل MPPT لحالها: ممنوع تنربط مع قضبان MPPT ثاني' : 'كل الـ strings بتتجمع هون'] });
    K.box(F, gm, Y(0.86), zf, gw, 0.03, 0.03, BAR['+'], cb('+')); K.box(F, gm, Y(0.6), zf, gw, 0.03, 0.03, BAR['-'], cb('−'));
    const sw = { title: 'فاصل DC بالحمل ' + b.iso + ' A · ' + lab, lines: ['قطبين (+ و −) مع بعض، 1500 V DC، DC-PV2 (IEC 60947-3)', 'افصله قبل ما تفتح أي حامل فيوز بهالمجموعة', 'قياسه ≥ 1.25 × ' + n1(b.Io) + ' A'] }, sx = gm, swW = Math.min(0.13, Math.max(0.07, gw * 0.7));
    K.box(F, sx, Y(0.2), zf, swW, 0.12, 0.09, '#334155', sw); K.box(F, sx, Y(0.2) + 0.045, zf + 0.06, 0.02, 0.05, 0.03, '#dc2626', sw);
    const xp = a + 0.004, xm = e - 0.004; // the bars go down to the switch at the two sides of the group
    K.wire(F, [[xp, Y(0.86), zf + 0.02], [xp, Y(0.38), zf + 0.02], [sx - 0.02, Y(0.38), zf + 0.02], [sx - 0.02, Y(0.2) + 0.12, zf]], 0.006, BAR['+']); K.wire(F, [[xm, Y(0.6), zf + 0.02], [xm, Y(0.36), zf + 0.02], [sx + 0.02, Y(0.36), zf + 0.02], [sx + 0.02, Y(0.2) + 0.12, zf]], 0.006, BAR['-']);
    const outC = { title: 'كابل الخرج · ' + lab, lines: ['زوج + و − ' + (b.A ? b.A + ' mm² Cu' : '') + (b.np > 1 ? ' × ' + b.np : '') + ' لـ INV' + (b.inv || 1) + (g.mp ? ' MPPT' + g.mp : ''), 'بينزل بالجلاند ومنه بالخندق للحاوية'] };
    [-0.02, 0.02].forEach((q, j) => { K.wire(F, [[sx + q, Y(0.2), zf], [sx + q, y0 - 0.1, zf]], 0.009, j ? BAR['-'] : BAR['+'], outC); K.cyl(F, sx + q, y0 - 0.03, zf, 0.014, 0.03, '#1f2937', outC); });
    if (gi === 0) R.out = at(F, sx, y0 - 0.1, zf); (R.outs = R.outs || []).push(at(F, sx, y0 - 0.1, zf));
    g.ss.forEach((s, j) => { const xs = x + j * step, zi = 0.06, w = Math.min(0.03, step * 0.72), f = p => b.fuse ? { title: 'فيوز gPV ' + b.fuse + ' A · ' + SN(s) + ' (' + p + ')', lines: ['خرطوشة 10 × 85 mm، 1500 V DC (IEC 60269-6) بحامل بينفتح', 'بيحمي الـ string ' + SN(s) + ' وألواحه: لو صار فيه قصر، باقي الـ strings على نفس القضيب بترجّع تيارها عليه والفيوز بيقطع', 'المدخل ' + (i + 1) + ' ← ' + lab] } : { title: 'ترمنال ' + SN(s) + ' (' + p + ')', lines: ['بدون فيوز: ' + (b.why || 'التيار العكسي أقل من تحمّل اللوح'), 'المدخل ' + (i + 1) + ' ← ' + lab] };
      if (!o.lite) { [['+', 0.7, 0.86, -0.006], ['−', 0.44, 0.6, 0.006]].forEach(([p, yf, yb, dx]) => { const c = f(p), col = p === '+' ? BAR['+'] : BAR['-']; K.box(F, xs, Y(yf), zf + 0.01, w, 0.11, 0.05, b.fuse ? '#f8fafc' : '#9ca3af', c); K.box(F, xs, Y(yf) + 0.04, zf + 0.04, w * 0.7, 0.045, 0.012, b.fuse ? (p === '+' ? '#ef4444' : '#111827') : '#16a34a', c);
          K.wire(F, [[xs, Y(yf) + 0.11, zf], [xs, Y(yb), zf]], 0.003, col); K.wire(F, [[xs + dx, y0 - 0.06, zi], [xs + dx, Y(yf) - 0.02, zi], [xs + dx, Y(yf), zf]], 0.003, col, { title: 'كابل ' + SN(s) + ' (' + p + ')', lines: ['H1Z2Z2-K من الطاولة، داخل بجلاند M16 لكل كابل'] }); });
        K.cyl(F, xs - 0.006, y0 - 0.025, zi, 0.008, 0.025, '#1f2937'); K.cyl(F, xs + 0.006, y0 - 0.025, zi, 0.008, 0.025, '#1f2937'); }
      R.ins[i++] = [at(F, xs - 0.006, y0 - 0.06, zi), at(F, xs + 0.006, y0 - 0.06, zi)];
      R.paths[s] = [[xs, y0 - 0.06, zi], [xs, Y(0.7), zi], [xs, Y(0.86), zf + 0.03], [xp, Y(0.86), zf + 0.03], [xp, Y(0.38), zf + 0.03], [sx, Y(0.38), zf + 0.03], [sx, y0 - 0.1, zf + 0.03]].map(p => at(F, ...p)); });
    x += n * step + step * 0.7; });
  const sp = { title: SPDT.title, lines: SPDT.lines.concat(b.ucpv ? ['Ucpv ≥ ' + b.ucpv + ' V'] : []) };
  K.box(F, xr, Y(0.42), zf, 0.09, 0.12, 0.08, '#facc15', sp); K.box(F, xr, Y(0.42) + 0.08, zf + 0.045, 0.05, 0.02, 0.01, '#16a34a', sp); K.wire(F, [[xr, Y(0.42), zf], [xr, Y(0.08), zf]], 0.004, BAR.PE, sp);
  if (!o.noMon) K.box(F, xr, Y(0.68), zf, 0.1, 0.14, 0.03, '#166534', { title: 'لوحة مراقبة الـ strings', lines: ['بتقيس تيار كل string وحالة الفاصل والـ SPD وبتبعتها RS485 لغرفة التحكم', 'string تياره أقل من جيرانه = لوح مظلل أو فيوز محروق (إضافة موصى فيها بالمحطات)'] });
  K.box(F, 0, Y(0.07), -D / 2 + 0.03, W * 0.8, 0.02, 0.02, BAR.PE, { title: 'بار الأرضي PE', lines: ['عليه أرضي الـ SPD وجسم الصندوق والباب، ومنه لشبكة التأريض'] });
  if (!o.lite && !o.noDoor) K.box(F, -W / 2 - Math.sin(0.5) * W * 0.2, y0, D / 2 + Math.cos(0.5) * W * 0.2, 0.015, H, W * 0.42, '#e5e7eb', { title: 'باب الصندوق', lines: ['بقفل ولافتة خطر DC: المصفوفة بتضل مكهربة طول ما في شمس حتى لو الفاصل مفصول'] }, [0, -0.5, 0]);
  if (o.tag) { const zl = D / 2 + 0.02, k = 0.09, xl = -W / 2 - 0.02, T = (t, x, y) => o.tag(t, at(F, x, y, zl), k); if (!o.noName) T(whole.title, 0, Y(1) + 0.17); T('قضيب + (نحاس ' + b.bus + ' A)', xl, Y(0.88)); T((b.fuse ? 'فيوزات + · gPV ' + b.fuse + ' A' : 'ترمنالات + (بدون فيوز)'), xl, Y(0.77)); T('قضيب − ', xl, Y(0.62)); T((b.fuse ? 'فيوزات − · gPV ' + b.fuse + ' A' : 'ترمنالات −'), xl, Y(0.5)); T('فاصل DC ' + b.iso + ' A' + (z.G > 1 ? ' لكل MPPT' : ''), xl, Y(0.27));
    if (!o.noMon) T('مراقبة الـ strings', W / 2, Y(0.86)); T('SPD', xr + 0.02, Y(0.36)); T('بار PE', W / 2 - 0.05, Y(0.12)); T('مداخل الـ strings', -W * 0.25, y0 - 0.09); T(b.groups.length > 1 ? 'الخرج: زوج لكل MPPT' : 'الخرج للحاوية', W * 0.25, y0 - 0.17); b.groups.forEach((g, i) => { if (g.mp && R.outs[i]) { const q = R.outs[i].clone(); q.y = Y(0.93); o.tag('MPPT' + g.mp, q, 0.04); } }); }
  R.top = at(F, 0, Y(1) + 0.1, 0); R.c = at(F, 0, Y(0.5), 0); return R; }

/* small systems: the DC board next to the inverter. b as for the combiner (one group per MPPT) */
export const dcBoard = (K, F, b, o) => combinerBox(K, F, b, Object.assign({ wall: true }, o));

/* the AC collection board. a: { n (inverters), brk (label of each breaker), main (label of the main switch), rcd, ph3, N, bus (A), w, h, d, cards: { brk, main, spd, whole } } */
export function acBoard(K, F, a, o) { o = o || {}; const y0 = o.y == null ? 0.1 : o.y, W = a.w || 0.6, H = a.h || 0.8, D = a.d || 0.25, Y = f => y0 + H * f, C = a.cards || {}, bars = a.ph3 === false ? ['L1', 'N'] : a.N === false ? ['L1', 'L2', 'L3'] : ['L1', 'L2', 'L3', 'N'], zb = -D / 2 + 0.05;
  K.box(F, 0, y0, -D / 2, W, H, 0.02, '#cbd5e1', C.whole); K.box(F, 0, Y(1), 0, W, 0.015, D, '#94a3b8', C.whole); K.box(F, 0, y0 - 0.015, 0, W, 0.015, D, '#94a3b8', C.whole); [-1, 1].forEach(s => K.box(F, s * W / 2, y0, 0, 0.015, H, D, '#94a3b8', C.whole)); K.glass(F, 0, y0, D / 2, W, H, 0.01, '#bfdbfe', C.whole);
  const n = Math.max(1, a.n), rows = n > 14 ? 2 : 1, per = Math.ceil(n / rows), bw = Math.min(W * 0.12, W * 0.84 / per), R = { brk: [], bars: Y(0.5) }, hb = H * (rows > 1 ? 0.12 : 0.15);
  const yb = i => Y(0.52 - i * 0.055); bars.forEach((k, i) => K.box(F, 0, yb(i), zb, W * 0.88, Math.min(0.04, H * 0.035), Math.min(0.03, D * 0.12), BAR[k], { title: 'قضيب ' + k, lines: ['نحاس ' + (a.bus || '') + ' A، بيجمع مخارج ' + n + ' انفيرتر'] }));
  for (let i = 0; i < n; i++) { const r = Math.floor(i / per), nr = r === rows - 1 ? n - per * r : per, x = (i % per - (nr - 1) / 2) * (W * 0.86 / per), y = Y(rows > 1 ? 0.84 - r * 0.16 : 0.76), c = C.brk ? { title: C.brk.title + (n > 1 ? ' · INV' + ((a.first || 1) + i) : ''), lines: C.brk.lines } : null;
    K.box(F, x, y, zb + 0.03, bw * 0.8, hb, Math.min(0.12, D * 0.4), '#1f2937', c); K.box(F, x, y + hb * 0.4, zb + 0.03 + Math.min(0.07, D * 0.24), bw * 0.25, hb * 0.35, 0.02, '#f59e0b', c); if (!o.lite) bars.slice(0, 3).forEach((k, j) => K.wire(F, [[x + (j - 1) * bw * 0.22, y, zb + 0.02], [x + (j - 1) * bw * 0.22, yb(j), zb + 0.02]], Math.min(0.006, bw * 0.05), BAR[k])); R.brk.push(at(F, x, y + hb, zb + 0.05)); }
  const mw = Math.min(W * 0.34, 0.6), ym = Y(0.07), hm = H * 0.21; K.box(F, 0, ym, zb + 0.05, mw, hm, Math.min(0.35, D * 0.6), '#334155', C.main); K.box(F, 0, ym + hm * 0.55, zb + 0.06 + Math.min(0.18, D * 0.31), mw * 0.4, hm * 0.25, 0.02, '#e2e8f0', C.main); K.box(F, mw * 0.3, ym + hm * 0.2, zb + 0.06 + Math.min(0.18, D * 0.31), mw * 0.12, hm * 0.2, 0.02, '#dc2626', C.main);
  bars.slice(0, 3).forEach((k, j) => K.wire(F, [[(j - 1) * mw * 0.3, yb(j), zb + 0.02], [(j - 1) * mw * 0.3, ym + hm, zb + 0.04]], Math.min(0.012, W * 0.012), BAR[k]));
  K.box(F, W * 0.36, ym, zb + 0.03, W * 0.13, H * 0.16, Math.min(0.1, D * 0.35), '#facc15', C.spd || { title: 'مانعة صواعق AC', lines: ['من كل فاز للأرض'] }); K.box(F, -W * 0.36, ym + H * 0.05, zb + 0.03, W * 0.14, H * 0.12, Math.min(0.1, D * 0.35), a.rcd ? '#f8fafc' : '#0f172a', C.rcd || C.meter); if (!a.rcd) K.box(F, -W * 0.36, ym + H * 0.09, zb + 0.04 + Math.min(0.06, D * 0.2), W * 0.09, H * 0.05, 0.01, '#4ade80', C.meter);
  K.box(F, 0, Y(0.02), zb, W * 0.88, 0.02, 0.03, BAR.PE, { title: 'بار الأرضي PE', lines: ['أرضي كل انفيرتر وكل الأجسام المعدنية'] });
  R.bus = at(F, 0, yb(0), zb + 0.06); R.main = at(F, 0, ym + hm / 2, zb + 0.3); R.out = at(F, 0, y0, zb + 0.1); return R; }

/* the container's own body: floor, corner posts, rails, ribbed see-through walls, roof. L along x, W across, H high; ends: door at −x, transformer side at +x */
export function shell(K, F, L, W, H, y0, card, o) { o = o || {}; const col = o.col || '#d6c7a1', p = 0.12; K.box(F, 0, y0, 0, L, 0.12, W, '#57534e', card);
  [-1, 1].forEach(sx => [-1, 1].forEach(sz => K.box(F, sx * (L / 2 - p / 2), y0, sz * (W / 2 - p / 2), p, H, p, col, card)));
  [y0, y0 + H - p].forEach(y => { [-1, 1].forEach(s => { K.box(F, 0, y, s * (W / 2 - 0.04), L, p, 0.08, col, card); K.box(F, s * (L / 2 - 0.04), y, 0, 0.08, p, W, col, card); }); });
  [-1, 1].forEach(s => { K.glass(F, 0, y0 + 0.1, s * (W / 2 - 0.02), L - 0.2, H - 0.2, 0.03, col, card); const n = Math.round(L / 0.4); for (let i = 1; i < n; i++) K.glass(F, -L / 2 + i * L / n, y0 + 0.1, s * W / 2, 0.12, H - 0.2, 0.035, col); });
  K.glass(F, 0, y0 + H - 0.03, 0, L, 0.03, W, '#e2e8f0', card); K.glass(F, L / 2 - 0.02, y0 + 0.1, 0, 0.03, H - 0.2, W - 0.2, col, card);
  /* the door end: one leaf closed, one open */
  const dc = { title: 'باب الحاوية', lines: ['بيفتح لبرا وبقفل ذعر من جوا، ولافتة خطر الجهد', 'الممر بين الانفيرترات أكثر من 0.7 m (IEC 60364-7-729)'] };
  K.glass(F, -L / 2 + 0.02, y0 + 0.12, -W / 4, 0.04, H - 0.3, W / 2 - 0.12, '#e7e5e4', dc); K.box(F, -L / 2 - Math.sin(0.6) * W / 4, y0 + 0.12, W / 2 - 0.05 + 0.02, 0.04, H - 0.3, 0.02, '#a8a29e', dc); K.box(F, -L / 2 - W / 4 * 0.92, y0 + 0.12, W / 2 - 0.02, W / 2 - 0.15, H - 0.3, 0.04, '#e7e5e4', dc); K.box(F, -L / 2 - W / 4 * 0.92, y0 + 1.5, W / 2 - 0.05, 0.22, 0.22, 0.012, '#facc15', dc, [0, 0, Math.PI / 4]); }

/* the room of a small system: on the ground a container (prefab cabin), in or on a building only its services: fan high, louvre low, light, smoke detector, extinguisher */
export function roomKit(K, F, r) { const { L, W, H } = r; if (r.cont) shell(K, F, L, W, H, 0, { title: '🏠 غرفة الكهرباء (حاوية)', lines: ['كابينة جاهزة ' + L + ' × ' + W + ' × ' + H + ' m، معزولة ومقفولة', 'فيها الانفيرتر وصندوق الـ DC ولوحة الـ AC: بتحميهم من الشمس والغبار والأطفال'] });
  const vn = { title: 'مروحة طرد الهوا', lines: ['الانفيرتر بيضيّع ≈ 2٪ من قدرته حرارة، والمروحة بتطردها لبرا', 'بتشتغل لحالها بثيرموستات على ≈ 35 درجة'] }; K.cyl(F, -L / 4, H - 0.45, -W / 2 + 0.03, 0.15, 0.06, '#475569', vn, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++) K.box(F, L / 4, 0.2 + i * 0.05, -W / 2 + 0.02, 0.45, 0.012, 0.04, '#64748b', { title: 'فتحة هوا بفلتر', lines: ['الهوا البارد بيدخل من تحت'] });
  K.box(F, 0, H - 0.08, 0, 0.8, 0.03, 0.08, '#fef9c3', { title: 'إنارة LED', lines: [] }); K.cyl(F, L / 4, H - 0.08, 0, 0.06, 0.04, '#f8fafc', { title: 'كاشف دخان', lines: [] }); K.cyl(F, -L / 2 + 0.2, 0.07, W / 2 - 0.7 > 0 ? -W / 2 + 0.2 : 0, 0.07, 0.5, '#dc2626', { title: 'طفاية CO₂', lines: ['مناسبة للكهرباء، جنب الباب'] }); }

/* one container of a station.
   c: { L, W, H, big, lv (true: the LV board stands at its +x end), inv: [{ x (along), w (±1: the wall, +1 = +z), id, title, lines, dcf: [{ id, n, I, A, outs, mp0, nh, iso }] }],
        n (inverters on the LV board), ph (N on the LV bars?), txt: { cont, heat, air, brk, main, spd, meter, earth, V, bus }, spm }
   → { inv: { id: { in, path } }, lvOut, top } */
export function container(K, F, c, o) { o = o || {}; const y0 = o.y == null ? 0.35 : o.y, { L, W, H } = c, T = c.txt || {}, R = { inv: {} }, lite = !!o.lite, fl = y0 + 0.12, whole = { title: '🏠 ' + (T.name || 'غرفة الكهرباء (حاوية)'), lines: [T.cont, 'جواتها: ' + c.inv.length + ' انفيرتر، خزانة DC لكل واحد' + (c.lv ? '، ولوحة تجميع AC' : ''), 'الحرارة ≈ ' + T.heat + ' kW ← هوا ' + (T.air || 0).toLocaleString('en-US') + ' m³/h للمحطة كلها (فرق 5 درجات)'].filter(Boolean) };
  if (y0 > 0.1) for (let i = 0; i < (L > 8 ? 4 : 3); i++) { const x = -L / 2 + 0.3 + i * (L - 0.6) / (L > 8 ? 3 : 2); K.box(F, x, 0, 0, 0.4, y0, W, '#a8a29e', { title: 'قاعدة بيتون', lines: ['الحاوية مرفوعة ' + Math.round(y0 * 100) + ' cm: الكوابل بتدخل من تحت، والمي ما بتوصل للأجهزة'] }); }
  shell(K, F, L, W, H, y0, whole, o); const yT = y0 + H - 0.42;
  /* the AC cable tray over the aisle, from the inverters to the LV board */
  const xE = c.lv ? L / 2 - 0.75 : L / 2, tray = { title: 'حامل كوابل AC', lines: ['كابل كل انفيرتر بيمشي هون للقاطع تبعه بلوحة الـ LV' + (c.lv ? '' : ' (اللوحة بالحاوية الثانية)')] }; K.box(F, (-L / 2 + 0.8 + xE) / 2, yT, 0, xE + L / 2 - 0.8, 0.02, 0.3, '#94a3b8', tray); [-1, 1].forEach(s => K.box(F, (-L / 2 + 0.8 + xE) / 2, yT, s * 0.15, xE + L / 2 - 0.8, 0.07, 0.01, '#94a3b8', tray)); K.wire(F, [[-L / 2 + 1, yT + 0.05, 0], [xE, yT + 0.05, 0]], 0.04, '#2563eb', tray);
  c.inv.forEach((v, k) => { const big = c.big, w = big ? 2.28 : 0.98, h = big ? 1.95 : 0.66, d = big ? 1.25 : 0.34, zw = v.w * (W / 2 - 0.06), zc = v.w * (W / 2 - 0.08 - d / 2), zf = v.w * (W / 2 - 0.08 - d), y = big ? fl + 0.1 : fl + 1.12, cv = { title: v.title, lines: v.lines }, X = v.x, nF = v.dcf.reduce((a, q) => a + q.outs, 0);
    /* the inverter */
    if (big) { K.box(F, X + 0.35, y, zc, w - 0.7, h, d, '#f1f5f9', cv); K.box(F, X + 0.35, y + h * 0.7, zf - v.w * 0.01, 0.5, 0.25, 0.015, '#0f172a', cv); [-0.3, 0.15, 0.6].forEach(q => K.box(F, X + 0.35 + q - 0.15, y + 0.05, zf - v.w * 0.005, 0.012, h - 0.1, 0.012, '#94a3b8', cv)); }
    else { K.box(F, X, y, zc, w, h, d, '#f8fafc', cv); K.box(F, X, y + h * 0.62, zf - v.w * 0.008, 0.2, 0.1, 0.012, '#0f172a', cv); K.box(F, X, y + 0.06, zf - v.w * 0.008, w * 0.9, 0.03, 0.012, '#0ea5e9', cv); if (!lite) for (let q = 0; q < 8; q++) K.box(F, X - w * 0.42 + q * w * 0.12, y + h, zc, 0.012, 0.03, d * 0.9, '#94a3b8', cv);
      const ds = { title: 'مفتاح DC المدمج بالانفيرتر', lines: ['بيفصل كل مداخل الانفيرتر قبل الصيانة'] }; K.cyl(F, X + w * 0.4, y + 0.12, zf - v.w * 0.02, 0.03, 0.04, '#dc2626', ds, [Math.PI / 2, 0, 0]); }
    /* its DC cabinet: the pairs from the field boxes come up through the floor; string inverter: a switch per MPPT; central: NH fuses on + and − of each feeder; then the SPD */
    const cw = big ? 0.68 : 0.98, ch = big ? h : 0.72, cy = big ? y : fl + 0.25, cx = big ? X - w / 2 + 0.36 : X, cd = big ? d : 0.24, z0 = v.w * (W / 2 - 0.08), zc2 = z0 - v.w * cd / 2, z1 = z0 - v.w * cd, zi = z0 - v.w * Math.min(0.1, cd * 0.4), dcC = { title: 'خزانة DC · ' + v.id, lines: ['بين صناديق التجميع والانفيرتر: ' + v.dcf.map(q => q.id + ' (' + q.n + ' string)').join('، '), big ? 'فيوز NH على + و − لكل كابل، بعدها قضبان الانفيرتر، و SPD' : 'فاصل DC لكل MPPT (' + nF + ')، و SPD، وبعدها مداخل الانفيرتر'] };
    K.box(F, cx, cy, z0, cw, ch, 0.015, '#cbd5e1', dcC); K.box(F, cx, cy + ch, zc2, cw, 0.012, cd, '#94a3b8', dcC); K.box(F, cx, cy, zc2, cw, 0.012, cd, '#94a3b8', dcC); [-1, 1].forEach(s => K.box(F, cx + s * cw / 2, cy, zc2, 0.012, ch, cd, '#94a3b8', dcC)); K.glass(F, cx, cy, z1, cw, ch, 0.01, '#fdba74', dcC);
    let q = 0; const uw = cw - 0.24, x0 = cx - cw / 2 + 0.04, slot = i => x0 + (i + 0.5) * uw / Math.max(1, nF), first = [];
    v.dcf.forEach(f => { for (let j = 0; j < f.outs; j++, q++) { const xs = slot(q), wS = Math.min(0.13, uw / nF * 0.78), mp = f.nh ? '' : 'MPPT' + (f.mp0 + j + 1), cd1 = f.nh ? { title: 'فيوز NH gPV ' + f.nh + ' A · من ' + f.id, lines: ['واحد على + وواحد على −، 1500 V DC (IEC 60269-6)', 'بيحمي كابل ' + f.id + ' (' + f.A + ' mm²، ' + f.I + ' A) من تيار باقي الصناديق لو صار فيه قصر'] } : { title: 'فاصل DC ' + f.iso + ' A · ' + mp + ' ← ' + f.id, lines: ['قطبين + و −، 1500 V DC، DC-PV2 (IEC 60947-3)، بيفصل هالـ MPPT لحاله', 'زوج واحد من ' + f.id + ' (' + f.A + ' mm²، ' + f.I + ' A): ما في مصدر ثاني على نفس الـ MPPT، فما بيلزم فيوز هون'] }, ys = cy + ch * 0.42;
        if (f.nh) [['+', -1], ['-', 1]].forEach(([p, s]) => { K.box(F, xs + s * wS * 0.24, ys, zi, wS * 0.4, 0.26, 0.08, '#f8fafc', cd1); K.box(F, xs + s * wS * 0.24, ys + 0.09, zi - v.w * 0.045, wS * 0.3, 0.08, 0.02, BAR[p], cd1); });
        else { K.box(F, xs, ys, zi, wS, 0.13, 0.09, '#334155', cd1); K.box(F, xs, ys + 0.05, zi - v.w * 0.06, 0.02, 0.05, 0.03, '#dc2626', cd1); }
        const cb = { title: 'كابل DC من ' + f.id + (mp ? ' · ' + mp : ''), lines: [f.A + ' mm² Cu، + أحمر و − أسود، ' + f.I + ' A', 'داخل من تحت الحاوية بجلاند محكم'] }, tail = { title: 'من الخزانة لمداخل الانفيرتر' + (mp ? ' · ' + mp : ''), lines: [mp && c.spm > 1 ? 'الزوج بيتفرع على ' + c.spm + ' مدخل MC4 لنفس الـ MPPT، لأن كونكتر واحد ما بيحمل تيار الزوج كله' : 'على ترمنالات الـ DC'] };
        [[-0.018, '+'], [0.018, '-']].forEach(([dx, p]) => { if (!lite || j === 0) K.wire(F, [[xs + dx, 0.12, zi], [xs + dx, ys, zi]], big ? 0.016 : 0.01, BAR[p], cb); if (!lite) K.wire(F, big ? [[xs + dx, ys + 0.26, zi], [xs + dx, cy + ch * 0.85, zi], [X - w / 2 + 0.72, cy + ch * 0.85, zi]] : [[xs + dx, ys + 0.13, zi], [xs + dx, y, zi]], big ? 0.012 : 0.007, BAR[p], tail); });
        first.push([xs, ys]); } });
    const sx = cx + cw / 2 - 0.1, sp = { title: SPDT.title + ' · خزانة ' + v.id, lines: SPDT.lines.concat(['لازم وحدة هون كمان لأن الكابل من الصندوق أطول من 10 m']) }; K.box(F, sx, cy + ch * 0.4, zi, 0.1, 0.13, 0.08, '#facc15', sp); K.box(F, sx, cy + ch * 0.4 + 0.09, zi - v.w * 0.045, 0.06, 0.02, 0.01, '#16a34a', sp); K.wire(F, [[sx, cy + ch * 0.4, zi], [sx, fl + 0.12, zi]], 0.004, BAR.PE, sp);
    /* its AC cable up to the tray */
    const ax = big ? X + 0.9 : X - w * 0.32, ac = { title: 'كابل AC · ' + v.id, lines: [(T.V || '') + ' V، ' + (T.acTxt || 'L1 L2 L3 + PE'), 'لـ ' + (T.brk || 'القاطع') + ' بلوحة الـ LV'] }, y1 = big ? y + h : y + h; K.wire(F, [[ax, y1, zc], [ax, yT + 0.06, zc], [ax, yT + 0.06, 0]], big ? 0.05 : 0.022, '#2563eb', ac);
    /* fan / exhaust above it, fresh air louvre below */
    if (!lite || k % 2 === 0) { const vn = { title: 'طرد الهوا السخن', lines: ['مروحة ودكت فوق الانفيرتر بتطلّع هواه السخن لبرا مباشرة', 'بدونها حرارة الحاوية بتعلى والانفيرتر بيخفّض قدرته'] }; K.cyl(F, X, y0 + H - 0.38, zw, big ? 0.22 : 0.15, 0.05, '#475569', vn, [Math.PI / 2, 0, 0]); K.box(F, X, y0 + H - 0.42, v.w * (W / 2 + 0.06), big ? 0.6 : 0.42, 0.04, 0.16, '#94a3b8', vn, [v.w * 0.5, 0, 0]);
      for (let i = 0; i < 3; i++) K.box(F, X, y0 + 0.2 + i * 0.05, v.w * (W / 2 + 0.02), 0.5, 0.012, 0.03, '#64748b', { title: 'فتحة هوا بفلتر رمل', lines: ['الهوا النظيف بيدخل من تحت، والفلتر بيوقف الغبار (مهم بالصحرا)'] }); }
    if (!lite && o.tag) o.tag(v.id, at(F, X, big ? y + h * 0.5 : y + h * 0.45, zf - v.w * 0.12), 0.22);
    const fx = first[0] || [X, cy]; R.inv[v.id] = { in: at(F, fx[0], 0.12, zi), c: at(F, X, y + h * 0.4, zc), front: at(F, X, cy + ch, zf - v.w * 1.2), pathDC: [[fx[0], 0.12, zi - v.w * 0.02], [fx[0], cy + ch * 0.85, zi - v.w * 0.02], [X, y + h * 0.4, zf - v.w * 0.03]].map(p => at(F, ...p)), pathAC: [[X, y + h * 0.4, zf - v.w * 0.03], [ax, y1, zf - v.w * 0.03], [ax, yT + 0.12, 0], [xE, yT + 0.12, 0]].map(p => at(F, ...p)) }; });
  /* the LV board across the transformer end, its front to the aisle */
  if (c.lv) { const F2 = F.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(L / 2 - 0.5, 0, 0), new THREE.Quaternion().setFromAxisAngle(UP, -Math.PI / 2), new THREE.Vector3(1, 1, 1)));
    const B = acBoard(K, F2, { n: c.n, first: c.first, ph3: true, N: !!c.N, bus: T.busA, w: Math.min(2.1, W - 0.3), h: 2.0, d: 0.7, cards: { whole: { title: 'لوحة تجميع AC (LV)', lines: ['بتجمع مخارج كل الانفيرترات على قضبان ' + (T.bus || ''), T.main, T.brk, T.spd, T.earth].filter(Boolean) }, brk: { title: T.brk || 'قاطع الانفيرتر', lines: ['بيحمي كابل الانفيرتر وبيفصله لحاله بدون ما توقف الباقي', T.brkL].filter(Boolean) }, main: { title: T.main || 'القاطع الرئيسي ACB', lines: ['بين القضبان والمحول: بيفصل المحطة كلها', T.mainL].filter(Boolean) }, spd: { title: 'SPD AC', lines: [T.spd || ''] }, meter: { title: 'محلل الطاقة والـ CTs', lines: [T.meter || ''] } } }, { y: fl + 0.05, lite });
    const ob = { title: 'من القاطع الرئيسي للمحول', lines: ['قضبان مغلفة أو كوابل مفردة متوازية لكل فاز، طالعة من حيط الحاوية للمحول'] }; [-0.12, 0, 0.12].forEach((z, i) => K.box(F, L / 2 + 0.3, fl + 0.5, z, 1.3, 0.05, 0.04, BAR[['L1', 'L2', 'L3'][i]], ob)); K.glass(F, L / 2 + 0.3, fl + 0.44, 0, 1.3, 0.2, 0.4, '#cbd5e1', ob);
    R.pathLV = [at(F, L / 2 - 0.75, yT + 0.12, 0), at(F, L / 2 - 0.75, fl + 1.6, 0), B.bus, B.main, at(F, L / 2 - 0.4, fl + 0.55, 0), at(F, L / 2 + 0.9, fl + 0.55, 0)]; R.lv = at(F, L / 2 - 0.9, fl + 1.1, 0); if (o.tag) o.tag('لوحة تجميع AC · ' + (T.bus || ''), at(F, L / 2 - 0.5, y0 + H + 0.25, 0), 0.4); }
  else K.wire(F, [[xE, yT + 0.05, 0], [L / 2 + 0.05, yT + 0.05, 0], [L / 2 + 0.05, 0.05, 0]], 0.05, '#2563eb', { title: 'كوابل AC للحاوية الأولى', lines: ['كوابل انفيرترات هالحاوية بتنزل بالخندق للوحة الـ LV بالحاوية الأولى'] });
  /* the entrance end: auxiliary board, communication cabinet, fire panel, extinguisher, light, smoke detectors */
  const xa = -L / 2 + 0.42; K.box(F, xa, fl + 0.9, W / 2 - 0.2, 0.45, 0.7, 0.2, '#e2e8f0', { title: 'لوحة الخدمات + UPS', lines: ['إنارة ومراوح ومقابس، و UPS للريليهات والاتصالات'] }); K.box(F, xa, fl + 0.05, -W / 2 + 0.32, 0.5, 1.6, 0.45, '#1e293b', { title: 'خزانة الاتصالات والمراقبة (SCADA)', lines: ['بتجمع قراءات الانفيرترات وصناديق التجميع والقواطع وبتبعتها لغرفة التحكم'] }); K.box(F, xa, fl + 1.2, -W / 2 + 0.55, 0.3, 0.02, 0.01, '#22c55e');
  K.box(F, xa, fl + 1.75, W / 2 - 0.13, 0.25, 0.25, 0.08, '#dc2626', { title: 'لوحة إنذار الحريق', lines: ['بتاخد إشارة كواشف الدخان والحرارة وبتوقف المراوح والقواطع'] }); K.cyl(F, xa + 0.38, fl + 0.05, W / 2 - 0.16, 0.07, 0.5, '#dc2626', { title: 'طفاية CO₂', lines: ['مناسبة للكهرباء، جنب الباب'] });
  for (let i = 0; i < Math.max(2, Math.round(L / 3)); i++) { const x = -L / 2 + (i + 0.5) * L / Math.max(2, Math.round(L / 3)); K.cyl(F, x, y0 + H - 0.1, 0.35, 0.06, 0.04, '#f8fafc', { title: 'كاشف دخان', lines: ['موصول على لوحة إنذار الحريق'] }); K.box(F, x, y0 + H - 0.09, -0.35, 0.8, 0.03, 0.08, '#fef9c3', { title: 'إنارة LED', lines: [] }); }
  /* earthing: a copper bar round the walls, down to the earth rods outside */
  const eC = { title: 'بار التأريض المحيطي', lines: ['نحاس حوالين الحاوية: عليه أجسام الانفيرترات والخزائن واللوحة والحاوية نفسها', 'منه لقضبان التأريض برا وشبكة تأريض المحطة'] }; [-1, 1].forEach(s => { K.box(F, 0, fl + 0.1, s * (W / 2 - 0.045), L - 0.3, 0.03, 0.01, CU, eC); K.wire(F, [[-L / 2 + 0.2, fl + 0.1, s * (W / 2 + 0.03)], [-L / 2 + 0.2, 0.03, s * (W / 2 + 0.03)], [-L / 2 - 0.1, 0.03, s * (W / 2 + 0.2)]], 0.012, BAR.PE, eC); K.cyl(F, -L / 2 - 0.1, 0, s * (W / 2 + 0.2), 0.012, 0.25, CU, { title: 'قضيب تأريض', lines: [T.earth || ''] }); });
  if (o.tag) { const TX = c.txt || {}, T = (t, x, y, z, k) => o.tag(t, at(F, x, y, z), k || 0.16);
    T('🏠 ' + (TX.name || 'غرفة الكهرباء'), 0, y0 + H + 0.35, 0, 0.7); T('حامل كوابل AC', 0, yT + 0.2, 0); T('لوحة خدمات + UPS', xa, fl + 1.5, W / 2 - 0.35); T('مراقبة SCADA', xa, fl + 1.75, -W / 2 + 0.4); T('إنذار حريق', xa, fl + 2.1, W / 2 - 0.2, 0.12); T('طفاية CO₂', xa + 0.38, fl + 0.7, W / 2 - 0.25, 0.12); T('الباب', -L / 2 - 0.5, y0 + H - 0.4, W / 2);
    c.inv.slice(0, c.big ? 1 : 2).forEach(q => { const z = q.w * (W / 2 - (c.big ? 1.5 : 0.42)); T(c.big ? 'خزانة DC · فيوز NH + SPD' : 'خزانة DC · فاصل لكل MPPT + SPD', c.big ? q.x - 0.78 : q.x, fl + 0.2, z, 0.14); T('طرد هوا سخن', q.x, y0 + H - 0.2, q.w * (W / 2 + 0.1), 0.14); T('مدخل هوا بفلتر', q.x, y0 + 0.4, q.w * (W / 2 + 0.1), 0.12); }); T('بار تأريض', L / 4, fl + 0.02, W / 2 - 0.1, 0.12); }
  R.top = at(F, 0, y0 + H + 0.6, 0); return R; }

/* the station of a plant: every container of the block on its own side of the transformer. T = utility.plan(), rm = T.rooms[i] */
export function stationRoom(K, T, rm, frameA, o) { const N = T.net, lvb = T.lvb || {}, U = T.U || {}, D = ((T.prot || {}).devs) || [], dv = id => D.find(d => d.id === id), acb = dv('ACB'), mc = dv('MCCB'), a = frameA - (rm.rot ? Math.PI / 2 : 0) /* a station on a road runs along the road, down the field (+v) */, ca = Math.cos(a), sa = Math.sin(a), out = { inv: {}, a };
  const ids = rm.inv.map(x => x.i + 1).sort((x, y) => x - y);
  rm.conts.forEach((c, k) => { const px = rm.p[0] + ca * c.s, py = rm.p[1] + sa * c.s, F = frame(new THREE.Vector3(px, 0, -py), a + (c.dir < 0 ? Math.PI : 0)), zs = (rm.rot ? -1 : 1) * c.dir;
    const inv = rm.inv.filter(x => x.c === k).map(x => { const q = N.eq.find(e => e.id === 'INV' + (x.i + 1)) || {}; return { x: (x.s - c.s) * c.dir, w: x.w * zs, id: 'INV' + (x.i + 1), title: q.title || 'INV' + (x.i + 1), lines: q.lines || [], dcf: q.dcf || [] }; });
    const R = container(K, F, { L: c.len, W: rm.dep, H: 2.896, big: rm.big, lv: c.lv, inv, n: rm.inv.length, first: ids[0], N: /^TN/.test(lvb.earth || ''), spm: T.spm,
      txt: { name: 'غرفة الكهرباء ' + (rm.b + 1) + (rm.conts.length > 1 ? ' · الحاوية ' + (k + 1) : ''), cont: 'حاوية ' + c.ft + ' قدم (' + c.len.toFixed(2) + ' × 2.44 × 2.90 m)', heat: rm.heat, air: rm.air, V: U.vLV, bus: lvb.busT, busA: lvb.bus, brk: (lvb.outType || 'MCCB') + ' ' + lvb.mccb + ' A', brkL: mc ? 'Ir ' + mc.Ir + ' A' : '', main: 'ACB ' + (lvb.acb || '>6300') + ' A', mainL: acb ? 'Ir ' + Math.round(acb.Ir) + ' A · Isd ' + Math.round(acb.Isd) + ' A / ' + acb.tsd + ' s · Icu ' + lvb.Icu + ' kA' : '', spd: lvb.spd, meter: lvb.meter, earth: lvb.earth } }, o);
    Object.assign(out.inv, R.inv); if (R.pathLV) { out.pathLV = R.pathLV; out.lv = R.lv; } });
  return out; }
