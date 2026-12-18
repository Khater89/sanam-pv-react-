'use client';
/* 🏗 The site in 3D, day by day (like the project's own 3D drawing): what the crews have built so far in real materials (piles or concrete bases with
   cement blocks, steel frames, rails, modules, string cables, inverters, stations, MV trenches), what they build TODAY growing with the clock of the day
   (the rest of today's work shown as an orange ghost), the tables still ahead as pale outlines, and every crew at its spot: workers in hard hats and
   hi-vis vests with their machine or material (ramming machine, block pallet, steel bundle, module pallet, cable reel, forklift, crane, excavator).
   Geometry comes from lib/engine/build3d.js in the same order as the guided orders, so the 3D, the orders and the puzzle always agree. */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { makeRenderer, freeRenderer, savedTier } from '@/lib/gl3d';
import { parts3D, CAT, kitOf } from '@/lib/engine/build3d';
import { STG, crewCol } from '@/lib/engine/puzzle';

const V3 = q => new THREE.Vector3(q[0], q[2], -q[1]); /* world metres (z up) → three.js (y up) */
const UNIT = new THREE.BoxGeometry(1, 1, 1), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), YUP = new THREE.Vector3(0, 1, 0);
const matOf = {}; const mat = c => matOf[c] || (matOf[c] = new THREE.MeshStandardMaterial({ color: CAT[c] || c, roughness: c === 'mod' ? 0.3 : 0.65, metalness: c === 'steel' || c === 'rail' || c === 'pile' ? 0.55 : c === 'mod' ? 0.35 : 0.05 }));
const GHOST = new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.28, depthWrite: false });

/* all primitives of one kind go into one InstancedMesh, so a whole block of a plant stays fast */
function inst() { const L = {}; const pr = (r, ghost) => { const c = ghost ? '_g' : r.c; (L[c] = L[c] || []).push(r); };
  pr.build = (group, shadow) => Object.keys(L).forEach(c => { const A = L[c], im = new THREE.InstancedMesh(UNIT, c === '_g' ? GHOST : mat(c), A.length);
    A.forEach((r, i) => { if (r.k === 'bar') { const a = V3(r.a), b = V3(r.b), d = b.clone().sub(a), len = d.length() || 1e-3; Q.setFromUnitVectors(YUP, d.multiplyScalar(1 / len));
        M4.compose(a.add(b).multiplyScalar(0.5), Q, new THREE.Vector3(r.t, len, r.t)); }
      else { const x = V3(r.ax).sub(V3([0, 0, 0])).normalize(), z = new THREE.Vector3(r.az[0], r.az[2], -r.az[1]).normalize(); let y = new THREE.Vector3().crossVectors(z, x); if (y.y < 0) { z.negate(); y = new THREE.Vector3().crossVectors(z, x); }
        z.crossVectors(x, y); M4.makeBasis(x, y, z); Q.setFromRotationMatrix(M4); M4.compose(V3(r.p), Q, new THREE.Vector3(r.s[0], r.s[1], r.s[2])); }
      im.setMatrixAt(i, M4); });
    im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.castShadow = shadow && c !== '_g'; im.receiveShadow = shadow && c !== '_g'; group.add(im); });
  return pr; }

const box = (g, c, s, p, rot) => { const m = new THREE.Mesh(UNIT, mat(c)); m.scale.set(s[0], s[1], s[2]); m.position.set(p[0], p[1], p[2]); if (rot) m.rotation.z = rot; m.castShadow = true; g.add(m); return m; };
/* a site worker: boots + trousers, hi-vis vest, head and a yellow hard hat (1.8 m) */
function worker(col) { const g = new THREE.Group(); box(g, '#1e3a5f', [0.34, 0.85, 0.22], [0, 0.43, 0]); box(g, '#f97316', [0.46, 0.62, 0.28], [0, 1.16, 0]); box(g, '#e5e7eb', [0.47, 0.05, 0.29], [0, 1.2, 0]);
  const h = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), mat('#c68e5d')); h.position.y = 1.6; g.add(h);
  const hat = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#facc15')); hat.position.y = 1.64; g.add(hat);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 12), mat(col)); band.position.y = 1.64; g.add(band); return g; }
/* the machine or the material the crew works with */
function kit(k) { const g = new THREE.Group();
  if (k === 'pile') { box(g, '#1f2937', [2.6, 0.5, 1.6], [0, 0.25, 0]); box(g, '#eab308', [2.0, 1.2, 1.3], [-0.2, 1.1, 0]); box(g, '#334155', [0.6, 0.6, 1.0], [-0.6, 2.0, 0]); box(g, '#eab308', [0.25, 6, 0.25], [1.25, 3.3, 0]); box(g, '#475569', [0.5, 0.9, 0.5], [1.25, 4.6, 0]); }
  else if (k === 'blocks') { box(g, '#a16207', [1.2, 0.14, 1.0], [0, 0.07, 0]); box(g, 'blk', [1.1, 0.8, 0.9], [0, 0.55, 0]); box(g, '#a16207', [1.2, 0.14, 1.0], [1.8, 0.07, 0]); box(g, 'conc', [1.0, 0.5, 1.0], [1.8, 0.4, 0]); }
  else if (k === 'steel') { box(g, '#a16207', [0.15, 0.15, 1.2], [-2, 0.07, 0]); box(g, '#a16207', [0.15, 0.15, 1.2], [2, 0.07, 0]); box(g, 'steel', [6, 0.35, 0.8], [0, 0.32, 0]); }
  else if (k === 'mods') { box(g, '#a16207', [2.3, 0.14, 1.15], [0, 0.07, 0]); box(g, 'mod', [2.3, 1.2, 1.12], [0, 0.75, 0]); box(g, '#e2e8f0', [2.32, 0.05, 1.14], [0, 1.36, 0]); }
  else if (k === 'reel') { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.5, 20), mat('#111827')); c.rotation.x = Math.PI / 2; c.position.y = 0.6; g.add(c); box(g, '#dc2626', [0.2, 0.2, 0.52], [0, 0.6, 0]); }
  else if (k === 'fork') { box(g, '#eab308', [2.0, 1.1, 1.2], [0, 0.8, 0]); box(g, '#1f2937', [0.15, 2.4, 0.9], [1.1, 1.2, 0]); box(g, '#475569', [1.0, 0.06, 0.9], [1.6, 0.2, 0]); box(g, '#334155', [0.8, 0.9, 1.0], [-0.4, 1.8, 0]); }
  else if (k === 'crane') { box(g, '#e5e7eb', [7, 1.6, 2.4], [0, 1.2, 0]); box(g, '#dc2626', [1.8, 1.4, 2.4], [3.6, 1.9, 0]); box(g, '#eab308', [0.5, 11, 0.5], [-1, 6, 0], -0.55); }
  else if (k === 'dig') { box(g, '#1f2937', [3, 0.6, 2.2], [0, 0.3, 0]); box(g, '#eab308', [2.4, 1.4, 2.0], [0, 1.3, 0]); box(g, '#eab308', [0.35, 3.2, 0.35], [2.2, 2.2, 0], -0.7); box(g, '#475569', [0.8, 0.7, 0.9], [3.6, 0.6, 0]); }
  else if (k === 'tripod') { [0, 2.1, 4.2].forEach(a => box(g, '#facc15', [0.04, 1.6, 0.04], [Math.cos(a) * 0.3, 0.75, Math.sin(a) * 0.3], 0.18)); box(g, '#0f172a', [0.25, 0.2, 0.2], [0, 1.6, 0]); }
  else box(g, '#0f172a', [0.5, 0.3, 0.35], [0, 0.15, 0]);
  return g; }
/* a label that keeps the same size on screen (h = share of the view's height), so on a big plant it never covers the drawing; up = how many label-heights it sits above its point */
function sprite(txt, col, h, up = 0) { const c = document.createElement('canvas'), x = c.getContext('2d'), F = 'bold 42px Tajawal, system-ui, sans-serif'; x.font = F;
  const W = Math.max(110, Math.ceil(x.measureText(txt).width) + 60); c.width = W; c.height = 96; x.font = F;
  const w = x.measureText(txt).width + 40; x.fillStyle = col; x.beginPath(); x.roundRect((W - w) / 2, 8, w, 80, 20); x.fill(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl'; x.fillText(txt, W / 2, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, opacity: 0.92, sizeAttenuation: false }));
  s.scale.set(h * W / 96, h, 1); s.center.set(0.5, -up); s.renderOrder = 10; return s; }
function addGhost(g0, ghost, z0) { if (!ghost || !ghost.length) return; const P = []; ghost.forEach(T => { const c = T.poly; for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; P.push(a[0], z0 + 0.04, -a[1], b[0], z0 + 0.04, -b[1]); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g0.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }))); }
const free = g => g.children.slice().forEach(c => { g.remove(c); c.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && o.geometry !== UNIT) o.geometry.dispose(); if (o.material && o.material.isMaterial && o.material.map) { o.material.map.dispose(); o.material.dispose(); } }); });

/* props: X (the puzzle), z0 (roof height or 0), site (outline of the roof / land), roof (draw the building), view [x0,y0,x1,y1] in metres,
   full: pieces built, cur: [{ p, n, today }] pieces part-built (n actions shown; today's rest as ghost), now: { crew: { p, i } }, ghost: tables still empty,
   focus: { p, i, t } → the camera flies there, crewN: people per crew, labels: 'min' (a small crew number), 'full' (crew · stage · sizes) or 'off' */
export default function Build3D({ X, z0 = 0, site, roof, view, full, cur, now, ghost, focus, fit = 0, crewN = 6, height = 520, host = null, cName = k => 'طاقم ' + (k + 1), dimOf = null, labels = 'min' }) {
  const el = useRef(null), S = useRef(null);
  /* host: the project's own 3D (Roof3D) — the crews, today's work and the empty tables are added to ITS scene, nothing else is drawn here */
  useEffect(() => { if (!host) return; const base = new THREE.Group(), built = new THREE.Group(), live = new THREE.Group(); host.scene.add(base, built, live);
    const s = { scene: host.scene, cam: host.cam, ctr: host.ctr, base, built, live, fly: null, host: 1 }; S.current = s; let raf = 0;
    const loop = () => { raf = requestAnimationFrame(loop); if (s.fly) { const f = s.fly; f.k = Math.min(1, f.k + 0.06); s.ctr.target.lerpVectors(f.t0, f.t1, f.k); s.cam.position.lerpVectors(f.c0, f.c1, f.k); if (f.k >= 1) s.fly = null; } }; loop();
    return () => { cancelAnimationFrame(raf); [base, built, live].forEach(g => { free(g); host.scene.remove(g); }); S.current = null; }; }, [host]);
  useEffect(() => { if (host) return; /* own canvas */ const box = el.current, W = box.clientWidth || 900; const { renderer, cfg } = makeRenderer(savedTier());
    renderer.setPixelRatio(Math.min(cfg.pr, window.devicePixelRatio || 1)); renderer.setSize(W, height); renderer.shadowMap.enabled = cfg.shadow > 0; renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; box.appendChild(renderer.domElement);
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#cfe4f7'); scene.fog = new THREE.Fog('#cfe4f7', 400, 2500);
    const cam = new THREE.PerspectiveCamera(45, W / height, 0.1, 5000), ctr = new OrbitControls(cam, renderer.domElement); ctr.enableDamping = true; ctr.maxPolarAngle = Math.PI * 0.48; ctr.zoomToCursor = true;
    scene.add(new THREE.HemisphereLight('#e0efff', '#9a8466', 1.1)); const sun = new THREE.DirectionalLight('#fff3dc', 2.2); sun.castShadow = cfg.shadow > 0; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; scene.add(sun, sun.target);
    const base = new THREE.Group(), built = new THREE.Group(), live = new THREE.Group(); scene.add(base, built, live);
    const s = { renderer, scene, cam, ctr, sun, base, built, live, fly: null }; S.current = s; let raf = 0;
    const loop = () => { raf = requestAnimationFrame(loop); if (s.fly) { const f = s.fly; f.k = Math.min(1, f.k + 0.06); ctr.target.lerpVectors(f.t0, f.t1, f.k); cam.position.lerpVectors(f.c0, f.c1, f.k); if (f.k >= 1) s.fly = null; }
      ctr.update(); renderer.render(scene, cam); }; loop();
    const rs = () => { const w = box.clientWidth || W; renderer.setSize(w, height); cam.aspect = w / height; cam.updateProjectionMatrix(); }; window.addEventListener('resize', rs);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', rs); ctr.dispose(); [base, built, live].forEach(free); freeRenderer(renderer); if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement); S.current = null; }; }, [height, host]);
  /* the ground / the building, the tables still ahead (pale outlines) and the camera on the view */
  const vKey = (view || []).map(v => Math.round(v)).join(',') + '|' + z0 + '|' + (ghost || []).length + '|' + fit;
  useEffect(() => { const s = S.current; if (!s || !view) return; free(s.base); if (s.host) { addGhost(s.base, ghost, z0); return; } const [x0, y0, x1, y1] = view, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, span = Math.max(12, x1 - x0, y1 - y0);
    const gnd = new THREE.Mesh(new THREE.PlaneGeometry(span * 4, span * 4), mat(roof ? '#b9c2a8' : '#dcc9a3')); gnd.rotation.x = -Math.PI / 2; gnd.position.set(cx, 0, -cy); gnd.receiveShadow = true; s.base.add(gnd);
    if (roof && site && site.length > 2) { const sh = new THREE.Shape(site.map(q => new THREE.Vector2(q[0], q[1]))), g = new THREE.ExtrudeGeometry(sh, { depth: z0, bevelEnabled: false }); g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, [mat('#e7e5e4'), mat('#d6d3d1')]); m.castShadow = m.receiveShadow = true; s.base.add(m);
      const top = new THREE.Mesh(new THREE.ShapeGeometry(sh), mat('#cbd5e1')); top.rotation.x = -Math.PI / 2; top.position.y = z0 + 0.01; top.receiveShadow = true; s.base.add(top); }
    addGhost(s.base, ghost, z0);
    const r = span * 0.75; s.sun.position.set(cx - r * 0.5, z0 + r, -cy + r * 0.6); s.sun.target.position.set(cx, z0, -cy); const sc = s.sun.shadow.camera; sc.left = sc.bottom = -span * 0.75; sc.right = sc.top = span * 0.75; sc.near = 1; sc.far = r * 3; sc.updateProjectionMatrix();
    s.ctr.target.set(cx, z0, -cy); s.cam.position.set(cx - span * 0.35, z0 + span * 0.55, -cy + span * 0.75); s.cam.far = span * 10; s.cam.updateProjectionMatrix(); s.ctr.update(); }, [vKey, host]); // eslint-disable-line
  /* what is built: everything of the finished pieces */
  const fKey = (full || []).length + ':' + (full || []).reduce((a, p) => { for (let i = 0; i < p.id.length; i++) a = (a * 31 + p.id.charCodeAt(i)) % 1000000007; return a; }, 7) + '|' + z0; /* a hash of the real ids, so two blocks never share a key */
  useEffect(() => { const s = S.current; if (!s) return; free(s.built); const B = inst(), shadow = (full || []).length < 1500;
    (full || []).forEach(p => parts3D(p, X, z0).forEach(a => a.prims.forEach(r => B(r)))); B.build(s.built, shadow); }, [fKey, host]); // eslint-disable-line
  /* today: the part done so far (solid), the rest of today (orange ghost), the crews with their kit and a label */
  const cKey = JSON.stringify((cur || []).map(c => [c.p.id, c.n, c.today ? 1 : 0])) + JSON.stringify(Object.keys(now || {}).map(k => [k, now[k].p.id, now[k].i])) + '|' + z0 + '|' + crewN + '|' + labels;
  useEffect(() => { const s = S.current; if (!s) return; free(s.live); const B = inst(), span = view ? Math.max(12, view[2] - view[0], view[3] - view[1]) : 40;
    (cur || []).forEach(c => parts3D(c.p, X, z0).forEach((a, i) => { if (i < c.n) a.prims.forEach(r => B(r)); else if (c.today) a.prims.forEach(r => B(r, true)); }));
    B.build(s.live, true);
    Object.keys(now || {}).forEach(k => { const { p, i } = now[k], A = parts3D(p, X, z0), a = (A[Math.max(0, Math.min(A.length - 1, i))] || {}).at || (A.find(q => q.at) || {}).at; if (!a) return;
      const col = crewCol(+k), g = new THREE.Group(), n = Math.max(2, Math.min(10, Math.round(crewN))); g.position.copy(V3(a));
      for (let j = 0; j < n; j++) { const w = worker(col), ang = (j / n) * Math.PI * 1.4 - 0.7, rr = 1.2 + (j % 2) * 0.7; w.position.set(Math.cos(ang) * rr, 0, Math.sin(ang) * rr); w.rotation.y = -ang + Math.PI / 2; g.add(w); }
      const K = kit(kitOf(p.stg, X).eq); K.position.set(-3.5, 0, 2.5); g.add(K);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4, 8), mat(col)); pole.position.set(0, 2, 0); g.add(pole);
      if (labels !== 'off') { const full = labels === 'full', lab = sprite(full ? '👷 ' + cName(+k) + ' · ' + STG[p.stg].t : '👷 ' + (/[0-9]+/.exec(cName(+k)) || ['⚡'])[0], col, full ? 0.04 : 0.035); lab.position.set(0, 4.2, 0); g.add(lab);
        const dt = full && dimOf ? dimOf(p) : ''; if (dt) { const ds = sprite('📏 ' + dt, '#0f172a', 0.032, 1.25); ds.position.set(0, 4.2, 0); g.add(ds); } }
      s.live.add(g); }); }, [cKey, host]); // eslint-disable-line
  /* fly to a crew / a piece */
  useEffect(() => { const s = S.current; if (!s || !focus || !focus.p) return; const A = parts3D(focus.p, X, z0), a = (A[Math.max(0, Math.min(A.length - 1, focus.i || 0))] || {}).at || (A.find(q => q.at) || {}).at; if (!a) return;
    const t1 = V3(a), c1 = t1.clone().add(new THREE.Vector3(-9, 9, 13)); s.fly = { k: 0, t0: s.ctr.target.clone(), t1, c0: s.cam.position.clone(), c1 }; }, [focus && focus.t]); // eslint-disable-line
  if (host) return null;
  return <div ref={el} className="b3d" style={{ width: '100%', height, borderRadius: 10, overflow: 'hidden', background: '#cfe4f7' }} />;
}
