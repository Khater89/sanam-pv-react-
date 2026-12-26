'use client';
/* Sanam PV — the worked example as an illustrative 3D drawing: one string from its first module (+) and last module (−) on its table,
   its two cables into the combiner box (opened: a fuse holder on + and − for every string, busbars, SPD, load-break switch), the DC main
   through the wall of the electrical room into its inverter, the LV board, the transformer, the RMU, the 33 kV line, the main switchgear and the grid.
   Every box and cable carries its size and current; a click opens its full card. Data: lib/engine/sample3d.js. */
import { glossFor } from '@/lib/engine/gloss';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { makeRenderer, freeRenderer, savedTier } from '@/lib/gl3d';

const COL = { str: '#f97316', dcm: '#dc2626', dcb: '#dc2626', lv: '#2563eb', mv: '#7c3aed', ac: '#2563eb' };
const W_OF = { table: 0, cb: 1.4, inv: 1.4, room: 0, lvb: 1.6, tr: 3, rmu: 2, msw: 8, grid: 2, dcb: 1.4, board: 1.6, meter: 1.2, bat: 2 };

function txtSprite(lines, opt) { opt = opt || {}; const c = document.createElement('canvas'), x = c.getContext('2d'), lh = opt.big ? 50 : 42, H = 26 + lines.length * lh, F = i => (i === 0 && opt.big ? 'bold 42px' : '34px') + ' Tajawal, system-ui, sans-serif';
  const w = Math.min(1400, Math.max(60, ...lines.map((t, i) => { x.font = F(i); return x.measureText(t).width; })) + 44); c.width = Math.ceil(w); c.height = H; // the canvas fits the text, so short tags stay readable
  x.fillStyle = opt.bg || 'rgba(15,23,42,.88)'; x.beginPath(); x.roundRect(2, 2, w - 4, H - 4, 16); x.fill(); if (opt.edge) { x.strokeStyle = opt.edge; x.lineWidth = 4; x.stroke(); }
  x.textAlign = 'center'; x.textBaseline = 'middle'; lines.forEach((t, i) => { x.fillStyle = i === 0 && opt.big ? '#fde68a' : '#fff'; x.font = F(i); x.direction = /[\u0600-\u06FF]/.test(t) ? 'rtl' : 'ltr'; x.fillText(t, w / 2, 14 + lh * (i + 0.5)); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })), k = (opt.k || 1) * 0.011; s.scale.set(w * k, H * k, 1); s.renderOrder = 10; return s; }

/* builds the chain; returns the click targets (meshes with userData.card) */
export function buildChain(root, spec) { const flows = [], pick = [], M = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6, metalness: 0.1 }, o || {}));
  const box = (g, x, y, z, w, h, d, mat, card) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof mat === 'string' ? M(mat) : mat); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; if (card) { m.userData.card = card; pick.push(m); } g.add(m); return m; };
  const cyl = (g, x, y, z, r, h, col, card) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12), M(col)); m.position.set(x, y + h / 2, z); if (card) { m.userData.card = card; pick.push(m); } g.add(m); return m; };
  const tube = (pts, col, r, card) => { const cu = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.05), m = new THREE.Mesh(new THREE.TubeGeometry(cu, Math.max(16, pts.length * 12), r, 8, false), M(col, { emissive: col, emissiveIntensity: 0.25 })); flows.push({ cu, L: cu.getLength(), r }); if (card) { m.userData.card = card; pick.push(m); } root.add(m); return m; };
  let into = root; const tag = (lines, x, y, z, o) => { const s = txtSprite(lines, o); s.position.set(x, y, z); into.add(s); return s; };
  /* the collection boxes, opened: a see-through cover over the bars. DC: one red (+) and one black (−) bar; AC: L1 L2 L3 N and the green earth bar, breakers above */
  const glass = c => M(c, { transparent: true, opacity: 0.28, depthWrite: false });
  const dcBox = (g, x, y, w, h, n, card) => { box(g, x, y, -0.13, w, h, 0.03, '#d1d5db'); ['#dc2626', '#111827'].forEach((c, i) => box(g, x, y + h * (0.62 - i * 0.34), 0.02, w * 0.86, 0.05, 0.05, c, { title: 'قضيب ' + (i ? '−' : '+') + ' · DC', lines: n.lines })); box(g, x, y, 0, w, h, 0.3, glass('#fdba74'), card); };
  const acBoard = (g, x, y, w, h, d, n, card) => { box(g, x, y, -d / 2 + 0.02, w, h, 0.04, '#94a3b8'); const Bc = ['#92400e', '#1f2937', '#9ca3af', '#2563eb']; Bc.forEach((c, i) => box(g, x, y + h * (0.62 - i * 0.1), 0, w * 0.86, 0.06, 0.06, c, { title: 'قضيب ' + ['L1', 'L2', 'L3', 'N'][i], lines: n.lines })); box(g, x, y + h * 0.1, 0, w * 0.86, 0.05, 0.05, '#16a34a', { title: 'بار التأريض PE', lines: [] });
    for (let k = 0; k < 6; k++) box(g, x - w * 0.36 + k * w * 0.144, y + h * 0.76, 0, w * 0.1, h * 0.12, 0.12, '#334155'); box(g, x, y, 0, w, h, d, glass('#cbd5e1'), card); };
  let x = 0; const anch = []; // each node: { in: [x,y,z], out: [x,y,z] }
  spec.nodes.forEach((n, i) => { const g = new THREE.Group(); root.add(g); into = g; const card = { title: n.title, lines: n.lines }; let a; const br = n.branch != null && anch[n.branch], xKeep = x; if (br) x = br.in[0];
    if (n.kind === 'table') { /* a fixed-tilt table: nStr rows of ns modules (portrait), the highlighted string in blue, its modules numbered */
      const mw = 0.55, mh = 1.0, tilt = 0.45, nR = Math.max(1, Math.min(4, n.nStr)), w = n.ns * (mw + 0.03), x0 = x; const legs = M('#9ca3af'), pv = M('#1e3a5f', { metalness: 0.3, roughness: 0.3 }), pvH = M('#2563eb', { emissive: '#1d4ed8', emissiveIntensity: 0.35 });
      for (let r = 0; r < nR; r++) for (let j = 0; j < n.ns; j++) { const hi = r === (n.hi % nR), z = -r * mh * Math.cos(tilt), y = 0.6 + r * mh * Math.sin(tilt), m = new THREE.Mesh(new THREE.BoxGeometry(mw, 0.04, mh), hi ? pvH : pv);
        m.position.set(x0 + j * (mw + 0.03) + mw / 2, y + mh / 2 * Math.sin(tilt), z - mh / 2 * Math.cos(tilt)); m.rotation.x = tilt; m.castShadow = true; m.userData.card = hi ? { title: n.sid + ' · اللوح ' + (j + 1) + ' من ' + n.ns, lines: [j === 0 ? '🔴 بداية الـ string: طرف + من هون' : j === n.ns - 1 ? '⚫ نهاية الـ string: طرف − من هون' : 'موصول على التوالي مع اللي جنبه (MC4)'].concat(n.lines) } : card; pick.push(m); g.add(m);
        if (hi && (n.ns <= 30 || j === 0 || j === n.ns - 1 || (j + 1) % 5 === 0)) { const l = txtSprite([String(j + 1)], { k: 0.5 }); l.position.set(m.position.x, m.position.y + 0.35, m.position.z); g.add(l); } }
      for (let j = 0; j <= n.ns; j += Math.max(2, Math.round(n.ns / 6))) [0, -nR * mh * Math.cos(tilt)].forEach(z => box(g, x0 + j * (mw + 0.03), 0, z, 0.06, 0.6 + (z ? nR * mh * Math.sin(tilt) : 0), 0.06, legs));
      const hr = n.hi % nR, yS = 0.6 + hr * mh * Math.sin(tilt) + 0.15, zS = -hr * mh * Math.cos(tilt) - 0.2, p0 = [x0 + mw / 2, yS, zS], p1 = [x0 + w - mw / 2, yS, zS];
      const s0 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), M('#dc2626', { emissive: '#dc2626', emissiveIntensity: 0.5 })), s1 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), M('#111827'));
      s0.position.set(...p0); s1.position.set(...p1); [s0, s1].forEach((s, k) => { s.userData.card = { title: (k ? '⚫ نهاية ' : '🔴 بداية ') + n.sid + (k ? ' (−) · اللوح ' + n.ns : ' (+) · اللوح 1'), lines: n.lines }; pick.push(s); g.add(s); });
      tag(['🔴 بداية ' + n.sid + ' (+)'], p0[0], p0[1] + 0.9, p0[2], { k: 0.8, bg: 'rgba(185,28,28,.9)' }); tag(['⚫ نهاية ' + n.sid + ' (−)'], p1[0], p1[1] + 0.9, p1[2], { k: 0.8 });
      tag([n.title].concat(n.lines.slice(0, 1)), x0 + w / 2, 0.6 + nR * mh * Math.sin(tilt) + 1.6, -nR * mh * 0.5, { big: true, k: 1.1, edge: '#3b82f6' });
      a = { out: [p1[0] + 0.4, 0.25, 0.6], p0, p1, x0, w }; x = x0 + w + 5; }
    else if (n.kind === 'cb') { /* opened combiner: + fuses (red caps) top row, − fuses (black caps) bottom row, busbars, SPD, load-break switch */
      const nIn = Math.min(24, n.nIn), bw = Math.max(1.4, nIn * 0.1 + 0.6), x0 = x; box(g, x0 + bw / 2, 0, 0, 0.08, 0.9, 0.08, '#78716c'); const encl = box(g, x0 + bw / 2, 0.9, 0, bw, 1.3, 0.35, M('#e5e7eb', { transparent: true, opacity: 0.35 }), card);
      for (let j = 0; j < nIn; j++) { const xx = x0 + 0.3 + j * (bw - 0.6) / Math.max(1, nIn - 1); cyl(g, xx, 1.75, 0.05, 0.035, 0.2, n.fuse ? '#dc2626' : '#16a34a', { title: 'مدخل ' + (j + 1) + ' (+)' + (n.fuse ? ' · فيوز gPV ' + n.fuse + ' A' : ' · بدون فيوز'), lines: ['كل string إله فيوز على + وفيوز على − (IEC 62548)', 'افصل الفاصل قبل ما تفتح حامل الفيوز'] });
        cyl(g, xx, 1.2, 0.05, 0.035, 0.2, n.fuse ? '#111827' : '#16a34a', { title: 'مدخل ' + (j + 1) + ' (−)' + (n.fuse ? ' · فيوز gPV ' + n.fuse + ' A' : ''), lines: [] }); }
      box(g, x0 + bw / 2, 2.0, 0.05, bw - 0.4, 0.04, 0.04, '#b91c1c'); box(g, x0 + bw / 2, 1.1, 0.05, bw - 0.4, 0.04, 0.04, '#1f2937');
      box(g, x0 + bw - 0.25, 1.4, 0.06, 0.25, 0.25, 0.12, '#facc15', { title: 'SPD DC Type 2', lines: n.lines.filter(t => /SPD/.test(t)) }); box(g, x0 + 0.25, 1.4, 0.06, 0.25, 0.3, 0.14, '#334155', { title: 'فاصل بالحمل (DC-PV2)', lines: n.lines.filter(t => /فاصل/.test(t)) });
      tag(['📦 ' + n.title, n.nIn + ' مدخل · ' + (n.fuse ? 'فيوز ' + n.fuse + ' A على + و −' : 'بدون فيوزات')], x0 + bw / 2, 3.1, 0, { big: true, k: 1, edge: '#facc15' });
      a = { in: [x0 + 0.2, 0.9, 0.2], out: [x0 + bw - 0.2, 0.9, 0.2] }; x = x0 + bw + 6; }
    else if (n.kind === 'room') { /* the electrical room: see-through walls, inverters inside, the DC enters through the wall */
      const nI = Math.min(n.big ? 2 : 6, n.nInv), wI = n.big ? 2.4 : 0.9, L = nI * (wI + 0.3) + 2.2, D = n.big ? 3.6 : 2.6, x0 = x; box(g, x0 + L / 2, 0, 0, L + 0.6, 0.15, D + 0.6, '#d6d3d1');
      const wall = M('#e2e8f0', { transparent: true, opacity: 0.25, depthWrite: false }); box(g, x0 + L / 2, 0.15, -D / 2, L, 2.8, 0.1, wall); box(g, x0 + L / 2, 0.15, D / 2, L, 2.8, 0.1, wall); box(g, x0, 0.15, 0, 0.1, 2.8, D, wall); box(g, x0 + L, 0.15, 0, 0.1, 2.8, D, wall);
      for (let k = 0; k < nI; k++) box(g, x0 + 0.8 + k * (wI + 0.3) + wI / 2, 0.15, -D / 2 + 0.6, wI, n.big ? 2.3 : 1.0, n.big ? 1.2 : 0.4, '#f8fafc', card);
      if (n.nInv > nI) tag(['+ ' + (n.nInv - nI) + ' انفيرتر كمان'], x0 + L - 1, 1.6, -D / 2 + 0.6, { k: 0.7 });
      tag(['🏠 ' + n.title].concat(n.lines.slice(0, 1)), x0 + L / 2, 4.2, 0, { big: true, k: 1.1, edge: '#22c55e' }); a = { in: [x0, 0.6, -D / 2 + 0.6], out: [x0 + L - 0.1, 0.9, 0], dc: [x0 + 1.2, 0.6, D / 2], room: { x0, L, D } }; x = x0 + L + (spec.plant ? 1.5 : 5); }
    else { const w = W_OF[n.kind] || 1.6, x0 = x;
      if (n.kind === 'inv') { if (n.dc) dcBox(g, x0 + w / 2, 0.15, w * 0.7, 0.42, n, card); box(g, x0 + w / 2, 0, 0, 0.08, 0.6, 0.08, '#78716c'); box(g, x0 + w / 2, 0.6, 0, w * 0.7, 1.0, 0.35, '#f8fafc', card); }
      else if (n.kind === 'lvb') acBoard(g, x0 + w / 2, 0.15, w, 2.1, 0.8, n, card);
      else if (n.kind === 'tr') { const k = Math.cbrt(Math.max(0.3, (n.kva || 2500) / 2500)); box(g, x0 + w / 2, 0.2, 0, 2.2 * k, 2.0 * k, 1.5 * k, '#64748b', card); for (let j = 0; j < 6; j++) [-1, 1].forEach(sg => box(g, x0 + w / 2 - 1.1 * k + 0.25 + j * (2.2 * k - 0.5) / 5, 0.35, sg * (0.75 * k + 0.2), 0.06, 1.6 * k, 0.35, '#94a3b8')); }
      else if (n.kind === 'rmu') box(g, x0 + w / 2, 0.2, 0, 1.5, 1.9, 0.9, '#94a3b8', card);
      else if (n.kind === 'msw') { box(g, x0 + w / 2, 0.2, 0, w, 3.2, 3.6, '#e2e8f0', card); box(g, x0 + w / 2, 3.4, 0, w + 0.3, 0.12, 3.9, '#94a3b8'); }
      else if (n.kind === 'grid') { cyl(g, x0 + w / 2, 0, 0, 0.15, 10, '#a8a29e', card); box(g, x0 + w / 2, 9.4, 0, 0.15, 0.15, 3, '#57534e'); }
      else if (n.kind === 'board') { if (n.bars) acBoard(g, x0 + w / 2, 0.4, w, 1.6, 0.3, n, card); else box(g, x0 + w / 2, 0.4, 0, w, 1.6, 0.3, '#e5e7eb', card); }
      else if (n.kind === 'meter') box(g, x0 + w / 2, 0.8, 0, w, 0.9, 0.3, '#fef3c7', card);
      else if (n.kind === 'dcb') { box(g, x0 + w / 2, 0, 0, 0.08, 0.7, 0.08, '#78716c'); dcBox(g, x0 + w / 2, 0.7, w, 0.9, n, card); }
      else if (n.kind === 'bat') { box(g, x0 + w / 2, 0, 0, w, 1.6, 0.7, '#1f2937', card); if (n.dc) dcBox(g, x0 + w / 2, 1.65, w * 0.8, 0.5, n, card); }
      tag([n.title].concat(n.lines.slice(0, 1)), x0 + w / 2, n.kind === 'grid' ? 11.5 : n.kind === 'msw' ? 5 : 3.4 + (i % 2) * 1.3, 0, { big: true, k: 1, edge: '#94a3b8' });
      a = n.kind === 'grid' ? { in: [x0 + w / 2 - 0.2, 0.3, 0.1], out: [x0 + w, 0.6, 0.3] } : { in: [x0, 0.6, 0.3], out: [x0 + w, 0.6, 0.3] }; x = x0 + w + (spec.plant && (n.kind === 'lvb' || n.kind === 'tr') ? 3.5 : n.kind === 'rmu' ? 10 : 5); }
    if (br) { const dz = 7; g.position.z = dz; ['in', 'out'].forEach(k => { if (a[k]) a[k] = [a[k][0], a[k][1], a[k][2] + dz]; }); x = xKeep; } into = root; anch.push(a); });
  /* the cables between the nodes (a string: + red and − black from the string ends); a tag with size and current on each */
  spec.links.forEach((l, i) => { const A = anch[l.from != null ? l.from : i], B = anch[l.to != null ? l.to : i + 1]; if (!A || !B) return; const card = { title: l.title, lines: l.lines }, r = l.kind === 'str' ? 0.04 : l.kind === 'mv' ? 0.12 : 0.08;
    if (l.kind === 'str' && A.p0) { const yb = 0.25, zc = 0.6; tube([A.p0, [A.p0[0], yb, A.p0[2] + 0.2], [A.p0[0], yb, zc], [B.in[0], yb, zc], B.in], '#dc2626', r, card); tube([A.p1, [A.p1[0], yb - 0.06, A.p1[2] + 0.2], [A.p1[0], yb - 0.06, zc + 0.12], [B.in[0], yb - 0.06, zc + 0.12], [B.in[0], B.in[1] - 0.1, B.in[2]]], '#111827', r, card); }
    else if (l.from != null && A.dc) { const a = A.dc, b = B.in; tube([a, [a[0], 0.1, a[2]], [a[0], 0.1, b[2]], [b[0], 0.1, b[2]], b], COL[l.kind] || '#64748b', r, card); }
    else { const a = A.out, b = B.in, ym = l.kind === 'mv' || l.kind === 'dcm' ? 0.1 : a[1]; tube([a, [a[0] + 0.3, ym, a[2]], [b[0] - 0.3, ym, b[2]], b], COL[l.kind] || '#64748b', r, card); }
    if (l.tag) { const xa = (l.kind === 'str' && A.p1 ? A.p1[0] : l.from != null && A.dc ? A.dc[0] : A.out[0]), xb = B.in[0]; tag([l.id + ' · ' + l.tag], (xa + xb) / 2, 1.4 + (i % 2) * 0.5, l.from != null ? (B.in[2] + (A.dc || A.out)[2]) / 2 : 1.2, { k: 0.85, bg: 'rgba(30,41,59,.9)', edge: COL[l.kind] }); } });
  return { pick, len: x, flows }; }

export default function Sample3D({ spec, height = 440 }) { const box = useRef(null), st = useRef(null), [hand, setHand] = useState(false), [flow, setFlow] = useState(true), [info, setInfo] = useState(null), [err, setErr] = useState(''), key = spec ? JSON.stringify(spec) : '', sp = useRef(spec); sp.current = spec; // rebuilt only when the example's data change
  useEffect(() => { const spec = sp.current; if (!spec || !box.current) return; const el = box.current, W = el.clientWidth || 900; let R; try { R = makeRenderer(savedTier()); } catch (e) { setErr(e.message || 'WebGL'); return; }
    const { renderer, cfg } = R; renderer.setPixelRatio(Math.min(cfg.pr, window.devicePixelRatio || 1)); renderer.setSize(W, height); renderer.shadowMap.enabled = true; renderer.outputColorSpace = THREE.SRGBColorSpace; el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#eef2f7'); scene.add(new THREE.HemisphereLight('#ffffff', '#a8a29e', 1.1)); const sun = new THREE.DirectionalLight('#fff7e6', 1.8); sun.position.set(20, 40, 25); sun.castShadow = true; scene.add(sun);
    const root = new THREE.Group(); scene.add(root); const B = buildChain(root, spec), ground = new THREE.Mesh(new THREE.PlaneGeometry(B.len + 40, 40), new THREE.MeshStandardMaterial({ color: '#e7dcc6', roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.position.set(B.len / 2, 0, 0); ground.receiveShadow = true; scene.add(ground);
    const cam = new THREE.PerspectiveCamera(45, W / height, 0.1, 1000), ctr = new OrbitControls(cam, renderer.domElement); ctr.enableDamping = true; ctr.maxPolarAngle = Math.PI * 0.49;
    const home = () => { const x0 = Math.min(B.len, 18) / 2 + 0.5; ctr.target.set(x0, 1, 0); cam.position.set(x0 - 1.5, 7.5, 13.5); ctr.update(); }; home();
    ctr.zoomToCursor = true; const ray = new THREE.Raycaster(), S = { renderer, scene, cam, ctr, B, home, hl: null }; st.current = S; let alive = true;
    /* power flow: yellow arrows slide along every cable, from the string towards the grid */
    const FL = B.flows.map(f => ({ ...f, n: Math.max(2, Math.round(f.L / 0.9)) })), nA = FL.reduce((a, f) => a + f.n, 0), ag = new THREE.ConeGeometry(0.09, 0.26, 8); ag.rotateZ(-Math.PI / 2);
    const am = new THREE.InstancedMesh(ag, new THREE.MeshBasicMaterial({ color: '#facc15', depthTest: false, transparent: true }), Math.max(1, nA)); am.renderOrder = 5; am.frustumCulled = false; scene.add(am); S.flow = am;
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), X1 = new THREE.Vector3(1, 0, 0), ONE = new THREE.Vector3(1, 1, 1), ZERO = new THREE.Vector3(0, 0, 0), SC = new THREE.Vector3();
    const tick = t => { let k = 0; FL.forEach(f => { const sc = f.r > 0.1 ? ONE.clone().multiplyScalar(1.6) : ONE; for (let a = 0; a < f.n; a++) { const u = ((a / f.n) + t * 0.6 / f.L) % 1, p = f.cu.getPointAt(u), d = f.cu.getTangentAt(u), e = Math.min(0.4, 0.5 / f.L), fd = Math.min(1, u / e, (1 - u) / e), k2 = 0.25 + 0.75 * fd * fd * (3 - 2 * fd); Q.setFromUnitVectors(X1, d.normalize()); M4.compose(p, Q, S.flowOn === false ? ZERO : SC.copy(sc).multiplyScalar(k2)); /* arrows grow in at the start of a cable and shrink out at its end: no jump when they wrap round */ am.setMatrixAt(k++, M4); } }); am.instanceMatrix.needsUpdate = true; };
    const loop = () => { if (!alive) return; ctr.update(); tick(performance.now() / 1000); renderer.render(scene, cam); requestAnimationFrame(loop); }; loop();
    const onClick = e => { const r = renderer.domElement.getBoundingClientRect(), v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(v, cam);
      const h = ray.intersectObjects(B.pick, false)[0]; if (!h) return; const o = h.object; if (S.hl) { S.hl.material.emissive && S.hl.material.emissive.set(S.hl.userData.e0 || '#000000'); } if (o.material.emissive) { o.userData.e0 = o.userData.e0 || '#' + o.material.emissive.getHexString(); o.material = o.material.clone(); o.material.emissive.set('#facc15'); o.material.emissiveIntensity = 0.6; S.hl = o; }
      const p = h.point; ctr.target.copy(p); cam.position.set(p.x - 3, p.y + 4, p.z + 7); setInfo(o.userData.card); };
    renderer.domElement.addEventListener('click', onClick);
    const onR = () => { const w = el.clientWidth || W; renderer.setSize(w, height); cam.aspect = w / height; cam.updateProjectionMatrix(); }; window.addEventListener('resize', onR);
    return () => { alive = false; window.removeEventListener('resize', onR); renderer.domElement.removeEventListener('click', onClick); scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); freeRenderer(renderer); if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement); st.current = null; }; }, [key, height]);
  useEffect(() => { const S = st.current; if (!S) return; S.flowOn = flow; S.ctr.mouseButtons.LEFT = hand ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE; S.ctr.touches.ONE = hand ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE; S.renderer.domElement.style.cursor = hand ? 'grab' : ''; }, [hand, flow, key]); // eslint-disable-line
  const go = k => { const S = st.current; if (!S) return; const x = Math.max(0, Math.min(S.B.len, k)); S.ctr.target.set(x, 1, 0); S.cam.position.set(x - 3, 7, 12); S.ctr.update(); };
  if (!spec) return null;
  return <div className="x-s3d noprint" style={{ position: 'relative' }}>
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '4px 0' }}><button className="sm" onClick={() => st.current && st.current.home()}>🏠 من البداية</button>
      <button className="sm" onClick={() => go((st.current ? st.current.B.len : 0) * 0.35)}>⏩ النص</button><button className="sm" onClick={() => go((st.current ? st.current.B.len : 0) - 10)}>⏭ {spec && spec.off ? 'للأحمال' : 'لنقطة الربط'}</button>
      <button className="sm" style={{ background: hand ? '#1d4ed8' : '', color: hand ? '#fff' : '' }} onClick={() => setHand(h => !h)}>✋ {hand ? 'اليد شغالة' : 'اليد (سحب)'}</button>
      <button className="sm" style={{ background: flow ? '#ca8a04' : '', color: flow ? '#fff' : '' }} onClick={() => setFlow(f => !f)}>⚡ مسار الطاقة</button>
      <span className="mute" style={{ fontSize: 12 }}>لف بالماوس (أو ✋ اسحب)، وقرّب بالعجلة على مكان الماوس. الأسهم الصفرا بتمشي باتجاه الطاقة من الـ String {spec && spec.off ? 'للأحمال' : 'لحد الشبكة'}. اضغط على أي لوح أو فيوز أو كابل أو جهاز لمواصفاته.</span></div>
    {err ? <div className="mute">ما قدرت أشغّل الـ 3D هون ({err}).</div> : <div ref={box} style={{ width: '100%', height, borderRadius: 10, overflow: 'hidden', border: '1px solid #cbd5e1' }} />}
    {info ? <div style={{ position: 'absolute', top: 40, insetInlineEnd: 8, maxWidth: 440, maxHeight: 'calc(100% - 50px)', overflow: 'auto', background: 'rgba(15,23,42,.92)', color: '#fff', borderRadius: 10, padding: '10px 12px', fontSize: 13, lineHeight: 1.6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><b style={{ color: '#fde68a' }}>{info.title}</b><button className="sm" onClick={() => setInfo(null)}>✕</button></div>
      {(info.lines || []).filter(Boolean).map((t, i) => <div key={i} dir="auto">{t}</div>)}
      {(() => { const G = glossFor([info.title].concat(info.lines || [])); return G.length ? <details open style={{ marginTop: 6, borderTop: '1px solid #475569', paddingTop: 4 }}><summary style={{ cursor: 'pointer', fontWeight: 700 }}>📖 شو يعني كل اختصار ورقم هون</summary>
        {G.map((g, i) => <div key={i} style={{ padding: '3px 0', borderTop: i ? '1px dotted #475569' : 'none', fontSize: 12.5 }}><b>{g.k}</b>: {g.d}{g.eq ? <div dir="ltr" style={{ textAlign: 'right', opacity: 0.85 }}>📐 {g.eq}</div> : null}{g.src ? <div style={{ opacity: 0.7 }}>📚 {g.src}</div> : null}</div>)}</details> : null; })()}</div> : null}
  </div>; }
