'use client';
/* 3D view of the roof: the roof cut out of the site image (texture only inside the roof outline), building, parapet,
   objects (extruded with their heights), neighbouring buildings, trees and the module tables, with real sun shadows.
   Click an object to select it, drag it to move it on the roof; orbit with the mouse, wheel to zoom. */
import { BAR } from '@/lib/engine/busbar';
import { useEffect, useRef, useState } from 'react';
import { makeRenderer, freeRenderer, savedTier, saveTier, TIERS } from '@/lib/gl3d';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import * as RF from '@/lib/engine/roof';
import * as FX from '@/lib/engine/fixing';
import { diagBays } from '@/lib/engine/steel';
import { glossFor } from '@/lib/engine/gloss';
import { tabCard, cableCalc, pathOf, pathTab } from '@/lib/engine/utility';
import { presetOf, groupLabels } from '@/lib/engine/objects';
import { obj3D } from './obj3d';
import { kit, kitHit, frame, combinerBox, boxSize, stationRoom, roomKit, acBoard as acBoard3 } from './elec3d';
import { tr } from '@/lib/i18n';
import J from '@/lib/engine/jo-rules';

const wToImg = (I, x, y) => { const r = (I.rot || 0) * Math.PI / 180, dx = x * Math.cos(r) - y * Math.sin(r), dy = x * Math.sin(r) + y * Math.cos(r); return [dx / I.mpp + I.w / 2, -dy / I.mpp + I.h / 2]; };
const shapeOf = P => { const s = new THREE.Shape(); P.forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])); s.closePath(); return s; };
const extr = (P, depth, y0, mat) => { const g = new THREE.ExtrudeGeometry(shapeOf(P), { depth: Math.max(0.01, depth), bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, y0, 0);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m; };
const label = (t0) => { const t1 = tr(t0), txt = /[\u0600-\u06FF]/.test(t1) ? RF.ltrNum(t1) : t1; const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 512; c.height = 96; x.font = 'bold 44px Tajawal, system-ui, sans-serif';
  const tw = x.measureText(txt).width; if (tw > 464) x.font = 'bold ' + Math.max(20, Math.floor(44 * 464 / tw)) + 'px Tajawal, system-ui, sans-serif'; // a long text gets smaller, not cut
  x.fillStyle = 'rgba(15,23,42,.78)'; const w = Math.min(500, x.measureText(txt).width + 36); x.beginPath(); x.roundRect((512 - w) / 2, 8, w, 80, 18); x.fill();
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = /[\u0600-\u06FF]/.test(txt) ? 'rtl' : 'ltr'; x.fillText(txt, 256, 50);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })); s.scale.set(4, 0.75, 1); s.renderOrder = 10; return s; };
/* a spec card: title + lines (equipment data in the 3D) */
const card = (title, lines) => { const c = document.createElement('canvas'), x = c.getContext('2d'), W = 1024, lh = 40, H = 70 + lines.length * lh + 20; c.width = W; c.height = H;
  x.fillStyle = 'rgba(15,23,42,.86)'; x.beginPath(); x.roundRect(4, 4, W - 8, H - 8, 22); x.fill(); x.strokeStyle = '#fbbf24'; x.lineWidth = 4; x.stroke();
  x.textAlign = 'right'; x.direction = 'rtl'; x.textBaseline = 'middle'; x.fillStyle = '#fde68a'; x.font = 'bold 40px Tajawal, system-ui, sans-serif'; x.fillText(tr(title), W - 28, 44);
  x.fillStyle = '#fff'; x.font = '30px Tajawal, system-ui, sans-serif'; lines.forEach((t, i) => { const tt = tr(t); x.direction = /[\u0600-\u06FF]/.test(tt) ? 'rtl' : 'ltr'; x.textAlign = x.direction === 'rtl' ? 'right' : 'left'; x.fillText(tt, x.direction === 'rtl' ? W - 28 : 28, 70 + lh * (i + 0.5) + 10); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })); s.scale.set(22, 22 * H / W, 1); s.renderOrder = 11; s.userData.noPick = 1; return s; };
/* procedural textures (no downloads): noise over a base colour, repeated over metres */
const noiseTex = (base, spread, size, rep, dots) => { const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, size, size);
  const im = x.getImageData(0, 0, size, size), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * spread; d[i] += n; d[i + 1] += n; d[i + 2] += n * 0.9; } x.putImageData(im, 0, 0);
  (dots || []).forEach(([col, n, r]) => { x.fillStyle = col; for (let k = 0; k < n; k++) { x.beginPath(); x.arc(Math.random() * size, Math.random() * size, Math.random() * r + 0.5, 0, 7); x.fill(); } });
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(rep, rep); t.anisotropy = 8; return t; };
const skyTex = () => { const c = document.createElement('canvas'); c.width = 2; c.height = 256; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#5b8fd6'); g.addColorStop(0.55, '#a9c8ec'); g.addColorStop(0.8, '#e6eef6'); g.addColorStop(1, '#f1ece2'); x.fillStyle = g; x.fillRect(0, 0, 2, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const cen = P => [P.reduce((a, q) => a + q[0], 0) / P.length, P.reduce((a, q) => a + q[1], 0) / P.length];

/* a card line with every plant item (S12, CB3, DC-CB3, INV4, AC-INV4, MV2, ST1, B1-T03, MSW) as a link that jumps to it */
const ID_RE = /(?<![A-Za-z0-9-])(DC-CB\d+|AC-INV\d+|B\d+-T\d+|INV\d+|CB\d+|MV\d+|ST\d+|MSW|S\d+)(?![A-Za-z0-9])/g;
function linkify(t, go) { const s = String(t), out = []; let last = 0, m; ID_RE.lastIndex = 0; while ((m = ID_RE.exec(s))) { if (m.index > last) out.push(s.slice(last, m.index)); const id = m[1];
    out.push(<a key={m.index} href="#" onClick={e => { e.preventDefault(); go(id); }} style={{ color: '#1d4ed8', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer' }}>{id}</a>); last = m.index + id.length; }
  if (last < s.length) out.push(s.slice(last)); return out; }
export default function Roof3D({ R, img, Y, sun, sel, onSelect, onMove, tool = 'select', onDraw, onPush, onRotate, onModule, onShift, onDrawN, onContext, onPoint, el, focus, look, xray, floorSel = null, groundImg = true, height = 520, str = null, ut = null, utZone = 'all', utNet = true, onZone = null, locate = null, shot = null, bkey = '', onScene = null, keepView = false }) {
  const box = useRef(null), st = useRef(null);
  // boot.n restarts the renderer (after a lost GPU context that did not come back), boot.t is the settings tier to start from; rb rebuilds the model after a restored context
  const [hand, setHand] = useState(false), [flow, setFlow] = useState(true), [dimOn, setDimOn] = useState(true), [steelOn, setSteelOn] = useState(true), [info, setInfo] = useState(null), [boot, setBoot] = useState(() => ({ n: 0, t: savedTier() })), [lost, setLost] = useState(0), [rb, setRb] = useState(0), [fatal, setFatal] = useState(null);
  if (fatal) throw fatal; // the lightest settings lost the GPU too: hand over to the error box (it has a retry button) instead of looping
  // setup (again on each boot)
  useEffect(() => { const el = box.current, W = el.clientWidth || 900;
    const { renderer, tier, cfg } = makeRenderer(boot.t); renderer.setPixelRatio(Math.min(cfg.pr, window.devicePixelRatio || 1)); renderer.setSize(W, height);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; /* PCFSoft was removed in this three.js */ renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92; renderer.outputColorSpace = THREE.SRGBColorSpace; el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(); scene.background = skyTex(); // daylight sky, and a soft reflection environment for the glass and the steel
    try { const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.3; pm.dispose(); } catch (e) { } // reflections are a nice-to-have
    const cam = new THREE.PerspectiveCamera(45, W / height, 0.1, 2000); cam.position.set(-25, 30, 35);
    const ctr = new OrbitControls(cam, renderer.domElement); ctr.enableDamping = true; ctr.maxPolarAngle = Math.PI * 0.49; ctr.zoomToCursor = true; ctr.screenSpacePanning = false; // the wheel zooms towards the point under the cursor
    scene.add(new THREE.HemisphereLight('#cfe3ff', '#8a7a62', 0.85));
    const sunL = new THREE.DirectionalLight('#fff4e0', 2.6); sunL.castShadow = true; { const ms = Math.min(cfg.shadow, (renderer.capabilities && renderer.capabilities.maxTextureSize) || 2048); sunL.shadow.mapSize.set(ms, ms); } sunL.shadow.bias = -0.0003; sunL.shadow.normalBias = 0.02; sunL.shadow.radius = 3; scene.add(sunL); scene.add(sunL.target);
    const root = new THREE.Group(); scene.add(root);
    const S = { renderer, scene, cam, ctr, sunL, root, objs: [], drag: null, ray: new THREE.Raycaster(), cb: {}, kits: [], inner: {}, lod: null, lodN: 0 }; st.current = S; if (typeof window !== 'undefined') window.__sanam3d = { S, lod: () => lodTick(S, true), go: id => netGo(S, id), trace: k => traceStr(S, k) }; // for checks from the browser console
    if (onScene) onScene(S); /* the day-by-day execution adds its crews and today's work to this same scene */
    if (shot) shot.current = { take: view => takeShot(S, view) }; // the execution report takes its 3D pictures through this
    const ptr = e => { const r = renderer.domElement.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
    const planeHit = (e, y) => { S.ray.setFromCamera(ptr(e), cam); const p = new THREE.Vector3(); return S.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p) ? p : null; };
    const helper = new THREE.Group(); scene.add(helper); S.helper = helper; const lineMat = new THREE.LineBasicMaterial({ color: '#ea580c' });
    const drawLine = pts => { helper.children.slice().forEach(c => { helper.remove(c); c.geometry.dispose(); }); if (pts.length < 2) return;
      const g = new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(p[0], S.drawY + 0.03, -p[1]))); helper.add(new THREE.Line(g, lineMat)); };
    const snap = v => S.snap ? Math.round(v / S.snap) * S.snap : Math.round(v * 100) / 100, hitW = e => { const p = planeHit(e, S.drawY || 0); return p ? [snap(p.x), snap(-p.z)] : null; };
    const pick = (e, list) => { S.ray.setFromCamera(ptr(e), cam); const h = S.ray.intersectObjects(list, true)[0]; if (!h) return null; if (h.object.userData.keys && h.instanceId != null) return { userData: { mod: h.object.userData.keys[h.instanceId] } }; let o = h.object; while (o && o.userData.kind == null && o.userData.mod == null) o = o.parent; return o; };
    const down = e => { const T = S.tool || 'select';  if (e.button === 2) return; if (S.hand) { S.click = { x: e.clientX, y: e.clientY }; return; } // the hand: drag moves the view, a click still opens what is under it
      if (T === 'sys') { const o = pick(e, (S.mods || []).filter(m => !m.userData.ghost)); if (!o) return; const y = S.modY || 0, p0 = planeHit(e, y); if (!p0) return;
        S.drag = { t: 'sys', p0, y, last: 0, dx: 0, dy: 0 }; ctr.enabled = false; renderer.domElement.setPointerCapture(e.pointerId); S.cb.onShift && S.cb.onShift('start'); return; }
      if (T === 'rect' || T === 'nrect') { const p = hitW(e); if (!p) return; S.drag = { t: 'rect', p0: p, n: T === 'nrect' }; ctr.enabled = false; renderer.domElement.setPointerCapture(e.pointerId); return; }
      if ((T === 'load' || T === 'eroom') && S.drg) { const k = T === 'load' ? 'load' : 'room', m = S.drg[k]; S.ray.setFromCamera(ptr(e), cam); // grab the room / the loads board and slide it on its floor
        if (m && S.ray.intersectObject(m, false).length) { const y = S.drg[k + 'Y'], p0 = planeHit(e, y); if (p0) { S.drag = { t: 'drg', k, T, p0, y, ms: [m, k === 'room' ? S.drg.roomEdge : null].filter(Boolean).map(o => [o, o.position.clone()]), c0: S.drg[k + 'C'] }; ctr.enabled = false; renderer.domElement.setPointerCapture(e.pointerId); return; } } }
      if (T === 'poly' || T === 'load' || T === 'eroom') { S.click = { x: e.clientX, y: e.clientY }; return; }
      if (T === 'push') { const o = pick(e, S.objs.concat(S.body ? [S.body] : [])); if (!o) return; const k = o.userData.kind, i = o.userData.idx, h0 = k === 'building' ? S.hb : (k === 'tree' ? +(((S.R || {}).trees || [])[i] || {}).h : +(((S.R || {}).bld || [])[i] || {}).h) || 0;
        S.drag = { t: 'push', k, i, h0, y0: e.clientY, last: 0 }; ctr.enabled = false; renderer.domElement.setPointerCapture(e.pointerId); return; }
      if (T === 'rotate') { S.drag = { t: 'rot', x0: e.clientX, applied: 0, last: 0 }; ctr.enabled = false; renderer.domElement.setPointerCapture(e.pointerId); return; }
      if (T === 'delmod') { const o = pick(e, S.mods); if (o && o.userData.mod) S.cb.onModule && S.cb.onModule(o.userData.mod); return; }
      const o = pick(e, S.objs); if (!o || o.userData.idx == null) { S.click = { x: e.clientX, y: e.clientY }; return; }
      S.cb.onSelect && S.cb.onSelect(o.userData.kind, o.userData.idx); const p0 = planeHit(e, 0); if (!p0) return;
      S.drag = { t: 'move', o, p0, start: o.position.clone(), moved: false }; ctr.enabled = false; renderer.domElement.setPointerCapture(e.pointerId); };
    const move = e => { const d = S.drag, T = S.tool || 'select';
      if (T === 'poly' && S.poly && S.poly.length) { const p = hitW(e); if (p) drawLine(S.poly.concat([p])); }
      if (!d && S.net && !e.buttons) { const now = performance.now(); if (now - (S.hovT || 0) > 50) { S.hovT = now; netHover(S, ptr(e)); } }
      if (!d) return; const now = performance.now();
      if (d.t === 'drg') { const p = planeHit(e, d.y); if (!p) return; d.dx = p.x - d.p0.x; d.dz = p.z - d.p0.z; d.ms.forEach(([o, s0]) => o.position.set(s0.x + d.dx, s0.y, s0.z + d.dz)); return; }
      if (d.t === 'sys') { const p = planeHit(e, d.y); if (!p) return; d.dx = p.x - d.p0.x; d.dy = -(p.z - d.p0.z); if (now - d.last > 90) { d.last = now; S.cb.onShift && S.cb.onShift('move', d.dx, d.dy); } return; }
      if (d.t === 'rect') { const p = hitW(e); if (!p) return; d.p1 = p; const [a, c] = [d.p0, p]; drawLine([a, [c[0], a[1]], c, [a[0], c[1]], a]); return; }
      if (d.t === 'push') { const dh = (d.y0 - e.clientY) * (S.centre ? S.centre[2] : 20) / 450, h = Math.max(0.1, Math.round((d.h0 + dh) * 10) / 10); d.h = h; if (now - d.last > 90) { d.last = now; S.cb.onPush && S.cb.onPush(d.k, d.i, h); } return; }
      if (d.t === 'rot') { const ang = Math.round((e.clientX - d.x0) * 0.25 * 2) / 2; if (now - d.last > 90 && ang !== d.applied) { d.last = now; S.cb.onRotate && S.cb.onRotate(ang - d.applied); d.applied = ang; } return; }
      const p = planeHit(e, 0); if (!p) return; const dx = p.x - d.p0.x, dz = p.z - d.p0.z; if (Math.hypot(dx, dz) > 0.02) d.moved = true; d.o.position.set(d.start.x + dx, d.start.y, d.start.z + dz); };
    const up = e => { const d = S.drag, T = S.tool || 'select'; S.drag = null; ctr.enabled = true;
      if (S.hand) { const c = S.click; S.click = null; if (c && Math.hypot(e.clientX - c.x, e.clientY - c.y) < 4) kitPick(S, ptr(e)) || netPick(S, ptr(e)) || elPick(S, ptr(e)); return; } // the hand only looks: a click opens what is under it, never an editing tool
      if (d && d.t === 'drg') { if (d.dx != null && Math.hypot(d.dx, d.dz) > 0.05) S.cb.onPoint && S.cb.onPoint(d.T, [Math.round((d.c0[0] + d.dx) * 100) / 100, Math.round((d.c0[1] - d.dz) * 100) / 100]); return; }
      if (d && d.t === 'sys') { S.cb.onShift && S.cb.onShift('end', d.dx, d.dy); return; }
      if (d && d.t === 'rect') { drawLine([]); if (d.p1 && Math.abs(d.p1[0] - d.p0[0]) > 0.3 && Math.abs(d.p1[1] - d.p0[1]) > 0.3) { const [a, c] = [d.p0, d.p1], q = [a, [c[0], a[1]], c, [a[0], c[1]]], f = d.n ? S.cb.onDrawN : S.cb.onDraw; f && f(q); } return; }
      if (d && d.t === 'push') { if (d.h != null) S.cb.onPush && S.cb.onPush(d.k, d.i, d.h); return; }
      if (d && d.t === 'rot') { const ang = Math.round((e.clientX - d.x0) * 0.25 * 2) / 2; if (ang !== d.applied) S.cb.onRotate && S.cb.onRotate(ang - d.applied); return; }
      if (T === 'load' || T === 'eroom') { const c = S.click; S.click = null; if (!c || Math.hypot(e.clientX - c.x, e.clientY - c.y) > 4) return; S.ray.setFromCamera(ptr(e), cam); // the point on whatever was clicked (roof, ground), seen from above
        const h = S.flY != null ? null : S.ray.intersectObjects(S.root.children, true).find(x => x.object.isMesh && !x.object.userData.noPick), fp = S.flY != null ? planeHit(e, S.flY) : null, q = fp ? [Math.round(fp.x * 100) / 100, Math.round(-fp.z * 100) / 100] : h ? [Math.round(h.point.x * 100) / 100, Math.round(-h.point.z * 100) / 100] : hitW(e); if (q) S.cb.onPoint && S.cb.onPoint(T, q); return; }
      if (T === 'poly') { if (!S.click || Math.hypot(e.clientX - S.click.x, e.clientY - S.click.y) > 4) { S.click = null; return; } S.click = null; const p = hitW(e); if (!p) return; S.poly = S.poly || [];
        if (S.poly.length >= 3 && Math.hypot(p[0] - S.poly[0][0], p[1] - S.poly[0][1]) < Math.max(0.4, (S.centre ? S.centre[2] : 20) / 60)) { const P = S.poly; S.poly = []; drawLine([]); S.cb.onDraw && S.cb.onDraw(P); return; }
        S.poly.push(p); drawLine(S.poly); return; }
      if (d && d.moved) { const dx = d.o.position.x - d.start.x, dz = d.o.position.z - d.start.z; S.cb.onMove && S.cb.onMove(d.o.userData.kind, d.o.userData.idx, Math.round(dx * 100) / 100, Math.round(-dz * 100) / 100); }
      else if (!d && S.click && Math.hypot(e.clientX - S.click.x, e.clientY - S.click.y) < 4) { if (kitPick(S, ptr(e)) || netPick(S, ptr(e)) || elPick(S, ptr(e))) { S.click = null; return; } S.cb.onSelect && S.cb.onSelect(null, null); } S.click = null; };
    const dbl = e => { if (!S.hand && (S.tool || '') === 'poly' && S.poly && S.poly.length >= 3) { const P = S.poly; S.poly = []; drawLine([]); S.cb.onDraw && S.cb.onDraw(P); return; } if ((S.tool || 'select') !== 'select' && !S.hand) return;
      const p = planeHit(e, 0); if (!p) return; const dv = p.clone().sub(ctr.target); dv.y = 0; ctr.target.add(dv); cam.position.add(dv); ctr.update(); }; // a double click brings that point to the middle of the view
    renderer.domElement.addEventListener('dblclick', dbl);
    const ctx = e => { e.preventDefault(); if (S.net && netProps(S, ptr(e))) return; if (!S.cb.onContext) return; const o = pick(e, S.objs.concat(S.mods || [], S.body ? [S.body] : [])), g = planeHit(e, 0), p = g ? [Math.round(g.x * 100) / 100, Math.round(-g.z * 100) / 100] : null; // right-click: the object's menu
      if (o && o.userData.mod != null) S.cb.onContext('mods', 0, e.clientX, e.clientY, p); else if (o && o.userData.kind === 'building') S.cb.onContext('roof', 0, e.clientX, e.clientY, p); else if (o) S.cb.onContext(o.userData.kind, o.userData.idx, e.clientX, e.clientY, p); else S.cb.onContext('empty', 0, e.clientX, e.clientY, p); };
    renderer.domElement.addEventListener('contextmenu', ctx);
    const el2 = renderer.domElement; el2.addEventListener('pointerdown', down); el2.addEventListener('pointermove', move); el2.addEventListener('pointerup', up);
    const ro = new ResizeObserver(() => { const w = el.clientWidth || W; renderer.setSize(w, height); cam.aspect = w / height; cam.updateProjectionMatrix(); }); ro.observe(el);
    let raf; const loop = () => { raf = requestAnimationFrame(loop); if (S.lost) return; ctr.update(); if (++S.lodN % 10 === 0) { if (S.lod && S.lod.length) lodTick(S); if (S.drg && S.drg.klab) S.drg.klab.forEach(l => { l.visible = cam.position.distanceTo(l.position) < 3.2; }); } const fo = S.flowOn !== false, t = performance.now() / 1000; if (S.net && S.net.flow) { S.net.flow.im.visible = fo; if (fo) tickFlow(S.net.flow, t, !!S.dim, cam.position.distanceTo(ctr.target)); } if (S.drg && S.drg.flow) { S.drg.flow.im.visible = fo; if (fo) tickFlow(S.drg.flow, t, false, cam.position.distanceTo(ctr.target)); } if (S.hlFlow) { S.hlFlow.im.visible = fo; if (fo) tickFlow(S.hlFlow, t, false, cam.position.distanceTo(ctr.target)); } renderer.render(scene, cam); }; loop();
    /* the GPU dropped the context (driver reset, too heavy a scene, another tab): wait for it to come back, else restart on lighter settings */
    let lostT = null;
    const onLost = e => { e.preventDefault(); S.lost = true; setLost(1); try { console.warn('3D: WebGL context lost (tier ' + cfg.name + ')'); } catch (x) { } clearTimeout(lostT);
      lostT = setTimeout(() => { setLost(0); if (tier >= TIERS.length - 1) { const er = new Error('WebGL context lost on the lightest settings (the scene is too heavy for this graphics card, or the browser blocked WebGL)'); er.gl = 'lost'; setFatal(er); return; }
        const t = tier + 1; saveTier(t); setBoot(b => ({ n: b.n + 1, t })); }, 3500); };
    const onBack = () => { clearTimeout(lostT); S.lost = false; setLost(0); setRb(x => x + 1); };
    el2.addEventListener('webglcontextlost', onLost, false); el2.addEventListener('webglcontextrestored', onBack, false);
    return () => { cancelAnimationFrame(raf); clearTimeout(lostT); ro.disconnect(); el2.removeEventListener('webglcontextlost', onLost); el2.removeEventListener('webglcontextrestored', onBack);
      el2.removeEventListener('pointerdown', down); el2.removeEventListener('pointermove', move); el2.removeEventListener('pointerup', up); el2.removeEventListener('dblclick', dbl); el2.removeEventListener('contextmenu', ctx); ctr.dispose();
      try { if (scene.environment) scene.environment.dispose(); if (scene.background && scene.background.dispose) scene.background.dispose(); } catch (x) { }
      if (onScene) onScene(null); freeRenderer(renderer); if (el2.parentNode === el) el.removeChild(el2); st.current = null; if (shot && shot.current) shot.current = null; };
  }, [boot.n]); // eslint-disable-line
  useEffect(() => { const S = st.current; if (!S) return; S.cb = { onSelect, onMove, onDraw, onPush, onRotate, onModule, onShift, onDrawN, onContext, onPoint, onInfo: setInfo, onZone }; if (S.tool !== tool) { S.poly = []; S.helper && S.helper.children.slice().forEach(c => S.helper.remove(c)); } S.tool = tool; S.snap = 0.25; S.R = R; S.el = el; S.hb = +R.hb > 0 ? +R.hb : 3; S.drawY = R.pts && R.pts.length > 2 ? 0 : 0; });

  // (re)build the model when the roof, image or layout change
  const key = JSON.stringify([dimOn, steelOn, boot.n, rb, R.pts, R.bld, R.trees, R.hp, R.hb, R.img, R.lay, Y ? [Y.n, Y.pitch, Y.az, Y.tilt, Y.h1, Y.mS, Y.mU, Y.nr] : 0, sel, !!img, groundImg, el && el.cards ? Object.assign({}, el, { cards: hashStr(JSON.stringify(el.cards)) }) : el, !!xray, floorSel, str, ut ? [ut.nB, ut.cbs.length, ut.feeders.length, ut.trDC, ut.trMV, ut.roads, ut.grid, ut.bat ? ut.bat.n : 0, ut.net ? ut.net.cables.length : 0, utZone, utNet] : 0, bkey]);
  useEffect(() => { const S = st.current; if (!S) return; const { root } = S;
    root.children.slice().forEach(c => { root.remove(c); c.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => { if (m.map && !m.map.userData.keep) m.map.dispose(); m.dispose(); }); }); });
    S.objs = []; S.mods = []; S.body = null;
    const texOf = () => { if (!img) return null; if (S.tex && S.texSrc === img) return S.tex; if (S.tex) S.tex.dispose(); const tx = new THREE.TextureLoader().load(img); tx.colorSpace = THREE.SRGBColorSpace; tx.userData.keep = 1; S.tex = tx; S.texSrc = img; return tx; };
    const underlay = y => { if (!img || !R.img || !groundImg) return; const I = R.img, g = new THREE.PlaneGeometry(I.w * I.mpp, I.h * I.mpp); g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: texOf(), transparent: true, opacity: 0.9 })); m.rotation.y = -(I.rot || 0) * Math.PI / 180; m.position.y = y; m.receiveShadow = true; root.add(m); };
    if (!R.pts || R.pts.length < 3) { // empty: drawing board (ground at the drawing level, 1 m grid, site image underneath)
      const gr = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#e8eee2' })); gr.rotation.x = -Math.PI / 2; gr.position.y = -0.02; gr.receiveShadow = true; root.add(gr);
      const gh = new THREE.GridHelper(100, 100, '#94a3b8', '#cbd5e1'); gh.position.y = -0.01; root.add(gh); underlay(0);
      const nA = label('N ↑ شمال'); nA.position.set(0, 0.5, -26); root.add(nA); S.centre = [0, 0, 30]; S.ctr.target.set(0, 0, 0); if (!S.framed0) { S.cam.position.set(0, 45, 30); S.framed0 = true; } placeSun(S, sun); return; }
    const hb = +R.hb > 0 ? +R.hb : 3, hp = +R.hp || 0, b = R.pts.reduce((a, p) => [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
    const span = Math.max(b[2] - b[0], b[3] - b[1], 10), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    // ground
    const gSz = span * 14, soil = noiseTex('#b9a382', 38, 256, gSz / 6, [['rgba(120,100,72,.35)', 900, 1.6], ['rgba(235,225,205,.35)', 700, 1.2]]); soil.userData.keep = 0;
    const gr = new THREE.Mesh(new THREE.PlaneGeometry(gSz, gSz), new THREE.MeshStandardMaterial({ map: soil, roughness: 1 })); gr.rotation.x = -Math.PI / 2; gr.position.set(cx, -hb - 0.01, -cy); gr.receiveShadow = true; root.add(gr);
    S.scene.fog = new THREE.Fog('#e6eef6', span * 4, gSz * 0.55); // the far ground fades into the haze
    // compass on the ground next to the building: N/S/E/W, true south arrow (red) and the facade direction (green) with its deviation from south
    { const R0 = Math.max(3, span * 0.22), x0 = b[2] + R0 * 1.6, z0 = -b[1] + R0 * 1.6, y0 = -hb + 0.03, grp = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.RingGeometry(R0 * 0.96, R0, 64), new THREE.MeshBasicMaterial({ color: '#334155', side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; grp.add(ring);
      const arrow = (ang, len, col, w) => { const sh = new THREE.Shape(); sh.moveTo(-w, 0); sh.lineTo(w, 0); sh.lineTo(w, len * 0.78); sh.lineTo(w * 2.4, len * 0.78); sh.lineTo(0, len); sh.lineTo(-w * 2.4, len * 0.78); sh.lineTo(-w, len * 0.78); sh.lineTo(-w, 0);
        const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; const g2 = new THREE.Group(); g2.add(m); g2.rotation.y = ang; return g2; };
      // three: north = -z. Rotation about y by a turns +y(shape)→-z(north) after rotateX; south = PI
      grp.add(arrow(0, R0 * 0.9, '#64748b', R0 * 0.03)); const sA = arrow(Math.PI, R0 * 0.95, '#dc2626', R0 * 0.045); sA.position.y = 0.01; grp.add(sA);
      const fAz = R.pts.length > 2 && R.lay ? RF.edgeAz(R.pts, Math.min(R.lay.edge || 0, R.pts.length - 1)) : null, tAz = Y ? Y.az : null;
      if (fAz != null) { const fa = arrow(Math.PI - fAz * Math.PI / 180, R0 * 0.8, '#16a34a', R0 * 0.035); fa.position.y = 0.02; grp.add(fa); }
      if (tAz != null && Math.abs(tAz - (fAz || 0)) > 0.4) { const ta = arrow(Math.PI - tAz * Math.PI / 180, R0 * 0.7, '#2563eb', R0 * 0.03); ta.position.y = 0.03; grp.add(ta); }
      [['N شمال', 0, -1], ['S جنوب', 0, 1], ['E شرق', 1, 0], ['W غرب', -1, 0]].forEach(([t, dx, dz]) => { const l = label(t); l.scale.multiplyScalar(R0 / 3); l.position.set(dx * R0 * 1.35, 0.8, dz * R0 * 1.35); grp.add(l); });
      if (fAz != null) { const d = Math.round(fAz * 10) / 10, l = label(Math.abs(d) < 0.5 ? 'المبنى مواجه للجنوب' : 'المبنى منحرف ' + Math.abs(d) + '° ' + (d > 0 ? 'للغرب' : 'للشرق')); l.scale.multiplyScalar(R0 / 2.2); l.position.set(0, 0.8, R0 * 1.95); grp.add(l); }
      grp.position.set(x0, y0, z0); root.add(grp); }
    // building body + roof slab
    // see-through when the electrical room is inside
    const isGr = (el && el.G && el.G.gr) || hb < 0.1, fl = Math.max(1, Math.round(+R.floors > 0 ? +R.floors : hb / 3.2)), fh = hb / fl, fs = floorSel == null || isGr ? null : Math.max(0, Math.min(fl - 1, Math.round(+floorSel || 0)));
    const xr = !isGr && ((xray && el && el.G) || fs != null); S.flY = xr && fs != null ? -hb + fs * fh : null; // the building turns see-through while the loads / room tool is on, with the chosen floor in light blue
    const body = extr(R.pts, hb, -hb, xr ? new THREE.MeshStandardMaterial({ color: '#e7e1d6', transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ color: '#efe6d6', roughness: 0.92, map: noiseTex('#efe6d6', 14, 128, 1) })); body.userData = { kind: 'building', idx: 0 }; S.body = body; root.add(body); underlay(-hb + 0.005);
    // facades: windows on every floor (and a door on the first wall), so the building reads as a building
    if (xr && fl > 1) for (let k = 1; k < fl; k++) { const yk = -hb + k * fh, ln = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(R.pts.map(p => new THREE.Vector3(p[0], yk, -p[1]))), new THREE.LineBasicMaterial({ color: '#78716c' })); root.add(ln);
      const sl = extr(R.pts, 0.04, yk - 0.04, new THREE.MeshStandardMaterial({ color: '#a8a29e', transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide })); sl.userData.noPick = 1; sl.castShadow = false; root.add(sl); } // the floors, so the room and the loads read on theirs
    if (xr && fs != null) { const y0 = -hb + fs * fh, vol = extr(R.pts, Math.min(fh, hb) - 0.05, y0 + 0.02, new THREE.MeshStandardMaterial({ color: '#38bdf8', transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide })); vol.userData.noPick = 1; vol.castShadow = false; root.add(vol); // the chosen floor: a light-blue see-through volume with its slab
      const fl0 = extr(R.pts, 0.03, y0, new THREE.MeshStandardMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide })); fl0.userData.noPick = 1; fl0.castShadow = false; fl0.receiveShadow = false; root.add(fl0);
      [y0 + 0.04, y0 + Math.min(fh, hb) - 0.03].forEach(yy => root.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(R.pts.map(p => new THREE.Vector3(p[0], yy, -p[1]))), new THREE.LineBasicMaterial({ color: '#0284c7' }))));
      const cc = R.pts.reduce((q, p) => [q[0] + p[0] / R.pts.length, q[1] + p[1] / R.pts.length], [0, 0]), lb = label(fs > 0 ? 'الطابق ' + fs : 'الطابق الأرضي'); lb.scale.multiplyScalar(1.2); const e0 = R.pts.reduce((m, p) => p[1] < m[1] ? p : m, R.pts[0]); lb.position.set(cc[0], y0 + Math.min(fh, hb) * 0.6, -(e0[1] - 1.5)); root.add(lb); }
    if (!xr && hb > 2.2) { const glass = new THREE.MeshStandardMaterial({ color: '#2b3a4a', roughness: 0.08, metalness: 0.6 }), frameM = new THREE.MeshStandardMaterial({ color: '#d9d4ca', roughness: 0.6 }), sill = new THREE.MeshStandardMaterial({ color: '#cfc6b6', roughness: 0.8 });
      const nF = Math.max(1, Math.round(hb / 3.2)), fh = hb / nF, sgn = RF.area(R.pts) > 0 ? 1 : -1;
      R.pts.forEach((a, i) => { const c = R.pts[(i + 1) % R.pts.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 2.5) return; const ux = (c[0] - a[0]) / L, uy = (c[1] - a[1]) / L, nx = uy * sgn, ny = -ux * sgn, nW = Math.floor((L - 1) / 3), rot = Math.atan2(c[1] - a[1], c[0] - a[0]);
        for (let f = 0; f < nF; f++) for (let k = 0; k < nW; k++) { const t = (L - nW * 3) / 2 + 1.5 + k * 3; if (i === 0 && f === 0 && k === Math.floor(nW / 2)) { // the entrance
              const p = [a[0] + ux * t + nx * 0.03, a[1] + uy * t + ny * 0.03], dm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 0.06), new THREE.MeshStandardMaterial({ color: '#6b4f3a', roughness: 0.7 })); dm.position.set(p[0], -hb + 1.1, -p[1]); dm.rotation.y = rot; root.add(dm); continue; }
            const p = [a[0] + ux * t + nx * 0.04, a[1] + uy * t + ny * 0.04], y = -hb + f * fh + fh * 0.55;
            const fr = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.3, 0.06), frameM); fr.position.set(p[0], y, -p[1]); fr.rotation.y = rot; root.add(fr);
            const gl = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.16, 0.07), glass); gl.position.copy(fr.position); gl.rotation.y = rot; root.add(gl);
            const sl = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 0.18), sill); sl.position.set(p[0] + nx * 0.06, y - 0.68, -(p[1] + ny * 0.06)); sl.rotation.y = rot; root.add(sl); } }); }
    // 1 m grid on the roof (clipped to the outline) to place objects; drags snap to 25 cm
    { const segs = [], X = [R.pts.map(p => p[0]), R.pts.map(p => p[1])], cut = (ax, v) => { const xs = []; R.pts.forEach((p, i) => { const q = R.pts[(i + 1) % R.pts.length], a = ax ? p[1] : p[0], c = ax ? q[1] : q[0];
        if ((a > v) !== (c > v)) { const t = (v - a) / (c - a); xs.push(ax ? p[0] + t * (q[0] - p[0]) : p[1] + t * (q[1] - p[1])); } }); return xs.sort((m, n) => m - n); };
      for (let ax = 0; ax < 2; ax++) { const lo = Math.ceil(Math.min(...X[ax])), hi = Math.floor(Math.max(...X[ax])); for (let v = lo; v <= hi; v++) { const xs = cut(ax === 1, v + 1e-6);
        for (let k = 0; k + 1 < xs.length; k += 2) segs.push(ax === 0 ? [v, xs[k], v, xs[k + 1]] : [xs[k], v, xs[k + 1], v]); } }
      const g = new THREE.BufferGeometry().setFromPoints(segs.flatMap(([x1, y1, x2, y2]) => [new THREE.Vector3(x1, 0.012, -y1), new THREE.Vector3(x2, 0.012, -y2)]));
      root.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#64748b', transparent: true, opacity: 0.12 }))); }
    // roof top: the site image cut to the roof outline (UV from the image placement), else plain
    const tg = new THREE.ShapeGeometry(shapeOf(R.pts)); tg.rotateX(-Math.PI / 2); tg.translate(0, 0.005, 0);
    let tmat = hb < 0.1 ? new THREE.MeshStandardMaterial({ color: '#cfc3ad', roughness: 1, map: noiseTex('#cfc3ad', 34, 256, 0.3, [['rgba(110,95,75,.35)', 1400, 1.4], ['rgba(245,240,230,.4)', 900, 1.1]]) }) // ground mount: compacted gravel site
      : new THREE.MeshStandardMaterial({ color: '#d8d4cc', roughness: 0.95, map: noiseTex('#d8d4cc', 26, 256, 0.25, [['rgba(90,90,90,.18)', 500, 1.2]]) }); // concrete roof slab
    if (img && R.img) { const I = R.img, pos = tg.attributes.position, uv = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) { const q = wToImg(I, pos.getX(i), -pos.getZ(i)); uv[2 * i] = q[0] / I.w; uv[2 * i + 1] = 1 - q[1] / I.h; }
      tg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); tmat = new THREE.MeshStandardMaterial({ map: texOf() }); }
    if (xr) { tmat.transparent = true; tmat.opacity = 0.45; tmat.depthWrite = false; } // see the floors under the roof while placing the loads / the room
    const top = new THREE.Mesh(tg, tmat); top.receiveShadow = true; root.add(top);
    // parapet
    if (hp > 0) R.pts.forEach((a, i) => { const c = R.pts[(i + 1) % R.pts.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.05) return;
      const m = new THREE.Mesh(new THREE.BoxGeometry(L, hp, 0.2), new THREE.MeshStandardMaterial({ color: '#e9dfcd', roughness: 0.9 })); m.position.set((a[0] + c[0]) / 2, hp / 2, -(a[1] + c[1]) / 2);
      m.rotation.y = Math.atan2(c[1] - a[1], c[0] - a[0]); m.castShadow = m.receiveShadow = true; root.add(m);
      const cp = new THREE.Mesh(new THREE.BoxGeometry(L + 0.1, 0.06, 0.3), new THREE.MeshStandardMaterial({ color: '#cfc4b0', roughness: 0.7 })); cp.position.set(m.position.x, hp + 0.03, m.position.z); cp.rotation.y = m.rotation.y; cp.castShadow = true; root.add(cp); }); // coping stone
    // objects
    const gl = groupLabels(R.bld, sel && sel[0] === 'bld' ? sel[1] : -1);
    (R.bld || []).forEach((B, i) => { if (!B.pts || B.pts.length < 3) return; const g = new THREE.Group(), pr = presetOf(B.kind), on = sel && sel[0] === 'bld' && sel[1] === i;
      const ground = B.ref === 'ground', base = ground ? -hb : 0, H = Math.max(0.05, (+B.h || 0) + (ground ? hb : 0)), col = on ? '#f59e0b' : (pr && pr.color) || (ground ? '#64748b' : '#9ca3af');
      const mat = new THREE.MeshStandardMaterial({ color: col, emissive: on ? '#7c2d12' : '#000', emissiveIntensity: on ? 0.25 : 0 });
      const real = ground ? null : obj3D(B, base, H, on); // tanks, AC units, stair rooms… in their real shape
      if (real) g.add(real);
      else if (pr && pr.top && H > pr.top.h + 0.2) { g.add(extr(B.pts, H - pr.top.h, base, mat)); const c = cen(B.pts), k = pr.top.k;
        g.add(extr(B.pts.map(p => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k]), pr.top.h, base + H - pr.top.h, new THREE.MeshStandardMaterial({ color: on ? '#fbbf24' : '#e2e8f0' }))); }
      else g.add(extr(B.pts, H, base, mat));
      const q = gl[i], c = q ? q.at : cen(B.pts); if (q !== '') { const lb = label((q ? q.t : B.name || 'جسم') + ' · ' + (ground && B.hg !== '' && B.hg != null ? (Math.round(+B.hg * 10) / 10) + ' m من الأرض' : (Math.round((+B.h || 0) * 10) / 10) + ' m')); lb.position.set(c[0], base + H + 0.8, -c[1]); g.add(lb); }
      g.userData = { kind: 'bld', idx: i }; root.add(g); S.objs.push(g); });
    // trees
    (R.trees || []).forEach((t, i) => { const g = new THREE.Group(), ground = t.ref === 'ground', base = ground ? -hb : 0, top = (+t.h || 0) + (ground ? hb : 0), r = +t.r || 1, on = sel && sel[0] === 'tree' && sel[1] === i;
      if (top <= 0.1) return; const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, top * 0.35, 8), new THREE.MeshStandardMaterial({ color: '#7c5a3a' })); tr.position.set(+t.x, base + top * 0.175, -t.y); tr.castShadow = true; g.add(tr);
      const lm = new THREE.MeshStandardMaterial({ color: on ? '#f59e0b' : '#4a7c3a', roughness: 0.9, flatShading: true }), lm2 = new THREE.MeshStandardMaterial({ color: on ? '#fbbf24' : '#5f9346', roughness: 0.9, flatShading: true }), ry = Math.max(0.5, top * 0.33);
      [[0, 0, 0, 1], [0.45, 0.15, 0.2, 0.7], [-0.4, 0.1, -0.25, 0.72], [0.1, 0.45, -0.35, 0.6], [-0.15, -0.2, 0.4, 0.65]].forEach(([dx, dy, dz, k], q) => { // a crown of leaf clumps
        const cr = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), q % 2 ? lm2 : lm); cr.scale.set(r * k, ry * k, r * k); cr.position.set(+t.x + dx * r, base + top * 0.67 + dy * ry, -t.y + dz * r); cr.castShadow = true; g.add(cr); });
      const lb = label('شجرة · ' + (Math.round((+t.h || 0) * 10) / 10) + ' m'); lb.position.set(+t.x, base + top + 0.8, -t.y); g.add(lb);
      g.userData = { kind: 'tree', idx: i }; root.add(g); S.objs.push(g); });
    // module tables with real module dimensions + a simple steel structure: columns, inclined rafters, horizontal purlins, modules on top
    S.modY = Y && Y.n ? (+Y.h1 || 0) + 0.3 : 0;
    if (Y && Y.n) { const F = Y.F, b = Y.b, cb = Math.cos(b), sb = Math.sin(b), gp = (Y.S - Y.nr * Y.mS) / Math.max(1, Y.nr - 1), ST = RF.structure(Y, R.lay || {});
      const W3 = (u, v, z) => { const w = RF.toW(F, u, v); return new THREE.Vector3(w[0], z, -w[1]); }, P3 = (t, u, s, dz) => W3(u, t.vF - s * cb, Y.h1 + s * sb + (dz || 0));
      const steel = new THREE.MeshStandardMaterial({ color: '#b9c0c8', metalness: 0.85, roughness: 0.38 }), railM = new THREE.MeshStandardMaterial({ color: '#d5dae0', metalness: 0.85, roughness: 0.3 }); // hot-dip galvanised
      const big = Y.n > 400, bars = new Map(), mInst = [], dmy = new THREE.Object3D(); // big field: modules and steel as instanced meshes (thousands of separate meshes freeze the browser)
      const UP_Y = new THREE.Vector3(0, 1, 0);
      /* real sections: a member is an open C channel (web + two flanges) or a square tube of the size picked in ST.sec, not a solid square bar */
      const cShape = new THREE.Shape(); [[-0.5, -0.5], [0.5, -0.5], [0.5, -0.44], [-0.42, -0.44], [-0.42, 0.44], [0.5, 0.44], [0.5, 0.5], [-0.5, 0.5]].forEach(([x, y], i) => i ? cShape.lineTo(x, y) : cShape.moveTo(x, y));
      const cGeo = new THREE.ExtrudeGeometry(cShape, { depth: 1, bevelEnabled: false }); cGeo.translate(0, 0, -0.5); const bGeo = new THREE.BoxGeometry(1, 1, 1);
      const nUp = P3({ vF: 0 }, 0, 0, 0), nrmUp = P3({ vF: 0 }, 1, 0, 0).sub(nUp).cross(P3({ vF: 0 }, 0, 1, 0).sub(nUp)).normalize(); if (nrmUp.y < 0) nrmUp.negate(); // purlins stand square to the tilted plane
      const bar = (p1, p2, th, mat, sc) => { const L = p1.distanceTo(p2); if (L < 0.01) return; const open = sc && sc.k === 'C', w = sc ? sc.b / 1000 : th, h = sc ? (sc.k === 'L' ? 0.006 : sc.h / 1000) : th, geo = open ? cGeo : bGeo;
        dmy.position.copy(p1).add(p2).multiplyScalar(0.5); dmy.scale.set(w, h, L); dmy.up.copy(mat === railM ? nrmUp : UP_Y); dmy.lookAt(p2); dmy.updateMatrix();
        if (big) { const key = mat.uuid + (open ? 'C' : ''); if (!bars.has(key)) bars.set(key, { mat, geo, L: [] }); bars.get(key).L.push(dmy.matrix.clone()); return; }
        const m = new THREE.Mesh(geo, mat); m.position.copy(dmy.position); m.scale.copy(dmy.scale); m.quaternion.copy(dmy.quaternion); m.castShadow = m.receiveShadow = true; root.add(m); };
      /* 🔩 the foot of every leg shows how the structure is fixed (lib/engine/fixing.js): rooftop concrete base + cement blocks on it, a driven pile's collar in the ground, a cast footing */
      const SC = ST.sec || {}, hOf = (q, d) => SC[q] ? SC[q].h / 1000 : d, zRail = 0.012 - hOf('rail', 0.041) / 2, zRaf = 0.012 - hOf('rail', 0.041) - hOf('raf', 0.041) / 2, zLeg = zRaf - hOf('raf', 0.041) / 2 / Math.max(0.5, cb); // modules → purlins → rafter → legs, stacked with their real depths
      const FXo = FX.fixing(Y, ST, R.lay || {}, hb < 0.1), concM = new THREE.MeshStandardMaterial({ color: '#a8a29e', roughness: 0.95 }), blkM = new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 1 }), pileM = new THREE.MeshStandardMaterial({ color: '#57534e', metalness: 0.5, roughness: 0.5 });
      const foot = (u, v) => { if (!FXo) return; const k = FXo.k;
        if (k === 'ballast') { const B = FXo.base; bar(W3(u - B.a / 2, v, B.h / 2), W3(u + B.a / 2, v, B.h / 2), B.h, concM, { b: B.b * 1000, h: B.h * 1000 }); for (let i = 0; i < Math.min(FXo.extra, 4); i++) { const dv = (i % 2 ? 1 : -1) * 0.14, z = B.h + 0.1 + Math.floor(i / 2) * 0.2; bar(W3(u - 0.2, v + dv, z), W3(u + 0.2, v + dv, z), 0.2, blkM); } }
        else if (k === 'footing') bar(W3(u, v, -0.05), W3(u, v, 0.12), 0.4, concM);
        else if (k === 'anchor') bar(W3(u, v, 0), W3(u, v, 0.012), 0.2, pileM);
        else bar(W3(u, v, -0.02), W3(u, v, 0.1), 0.12, pileM); };
      // module texture: monocrystalline half-cut cells (dark, rounded corners, thin silver busbars), white gaps and the aluminium frame
      const cv = document.createElement('canvas'), cx2 = cv.getContext('2d'), port = Y.mS >= Y.mU, K = 3; cv.width = (port ? 192 : 384) * K; cv.height = (port ? 384 : 192) * K; cx2.fillStyle = '#3a4456'; cx2.fillRect(0, 0, cv.width, cv.height);
      const nc = port ? 6 : 24, nr2 = port ? 24 : 6, fw = 7 * K, cw = (cv.width - 2 * fw) / nc, ch = (cv.height - 2 * fw) / nr2;
      for (let i = 0; i < nc; i++) for (let j = 0; j < nr2; j++) { const x0 = fw + i * cw + K, y0 = fw + j * ch + K, w = cw - 2 * K, h = ch - 2 * K, g = cx2.createLinearGradient(x0, y0, x0 + w, y0 + h);
        g.addColorStop(0, '#1a2746'); g.addColorStop(1, '#0a1124'); cx2.fillStyle = g; cx2.beginPath(); cx2.roundRect(x0, y0, w, h, 2 * K); cx2.fill();
        cx2.fillStyle = 'rgba(150,165,190,.28)'; for (let b = 1; b <= 4; b++) { const bx = port ? x0 + w * b / 5 : x0, by = port ? y0 : y0 + h * b / 5; cx2.fillRect(bx, by, port ? K * 0.7 : w, port ? h : K * 0.7); } }
      cx2.fillStyle = '#3a4456'; if (port) cx2.fillRect(fw, cv.height / 2 - K, cv.width - 2 * fw, 2 * K); else cx2.fillRect(cv.width / 2 - K, fw, 2 * K, cv.height - 2 * fw); // half-cut split
      cx2.strokeStyle = '#c3c9d0'; cx2.lineWidth = 2 * fw; cx2.strokeRect(0, 0, cv.width, cv.height);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const modM = new THREE.MeshPhysicalMaterial({ map: tex, metalness: 0.15, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.12, envMapIntensity: 0.55 }), sideM = new THREE.MeshStandardMaterial({ color: '#c3c9d0', metalness: 0.8, roughness: 0.3 }), backM = new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.8 });
      const smods = []; // modules with their string (for the string colours, the jumpers and the S labels)
      Y.tables.forEach((t, ti) => { const T = ST && ST.tables[ti];
        t.mods.forEach(m => { if (m.bare) return; /* execution view: steel already up, modules not yet */ const a = m.j * (Y.mS + (Y.nr > 1 ? gp : 0)), c0 = P3(t, (m.u0 + m.u1) / 2, a + Y.mS / 2, 0.03), g = big ? null : new THREE.BoxGeometry(m.u1 - m.u0, 0.035, Y.mS);
          const mesh = big ? dmy : new THREE.Mesh(g, [sideM, sideM, modM, backM, sideM, sideM]); if (big) mesh.scale.set(1, 1, 1); mesh.position.copy(c0);
          const up = P3(t, (m.u0 + m.u1) / 2, a + Y.mS, 0.03).sub(P3(t, (m.u0 + m.u1) / 2, a, 0.03)).normalize(), ax = W3(1, 0, 0).sub(W3(0, 0, 0)).normalize(), nrm = new THREE.Vector3().crossVectors(up, ax).normalize();
          if (nrm.y < 0) nrm.negate(); const zAx = up.clone().negate(), xAx = new THREE.Vector3().crossVectors(nrm, zAx).normalize(); mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAx, nrm, zAx));
          if (big) { mesh.scale.set((m.u1 - m.u0) / Y.mU, 1, 1); mesh.updateMatrix(); mInst.push([mesh.matrix.clone(), m.key]); } else { mesh.castShadow = mesh.receiveShadow = true; mesh.userData = { mod: m.key }; S.mods.push(mesh); root.add(mesh); } if (str && str.ns && !m.noStr) smods.push({ k: Math.floor(m.idx / str.ns), p: c0, q: mesh.quaternion.clone(), w: m.u1 - m.u0 }); });
        if (ti === 0) (Y.ghost || []).forEach(gm => { const tg = { vF: gm.vF }, a = gm.j * (Y.mS + (Y.nr > 1 ? gp : 0)), c0 = P3(tg, (gm.u0 + gm.u1) / 2, a + Y.mS / 2, 0.03);
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(gm.u1 - gm.u0 - 0.04, 0.03, Y.mS - 0.04), new THREE.MeshBasicMaterial({ color: '#22c55e', transparent: true, opacity: 0.35, depthWrite: false })); mesh.position.copy(c0);
          const up = P3(tg, 0, a + Y.mS, 0.03).sub(P3(tg, 0, a, 0.03)).normalize(), ax = W3(1, 0, 0).sub(W3(0, 0, 0)).normalize(), nrm = new THREE.Vector3().crossVectors(up, ax).normalize(); if (nrm.y < 0) nrm.negate();
          const zAx = up.clone().negate(), xAx = new THREE.Vector3().crossVectors(nrm, zAx).normalize(); mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAx, nrm, zAx));
          mesh.userData = { mod: gm.key, ghost: 1 }; S.mods.push(mesh); root.add(mesh); });
        if (!T) return; const e = ST.e, pS = Y.mS + (Y.nr > 1 ? gp : 0), Ls0 = ST.legsS || [e, Y.S - e];
        // the steel follows the modules: each frame only under the modules it carries (a turned table or a plane with gaps has no steel in the air)
        const segAt = u => { const js = t.mods.filter(m => u >= m.u0 - 0.35 && u <= m.u1 + 0.35).map(m => m.j); if (!js.length) return null; return [Math.min(...js) * pS, Math.max(...js) * pS + Y.mS]; };
        const legsIn = sg => { let q = Ls0.filter(sd => sd >= sg[0] - 0.05 && sd <= sg[1] + 0.05); if (q.length < 2) { const len = sg[1] - sg[0], ee = Math.min(e, len * 0.2); q = len > 1.2 ? [sg[0] + ee, sg[1] - ee] : [sg[0] + len / 2]; } return q; };
        for (let k = 0; k < T.nf; k++) { const u = t.u0 + T.ov + k * T.sp; if (u > t.u1 + 0.01) break; const sg = segAt(u); if (!sg) continue;
          bar(P3(t, u, sg[0] - 0.03, zRaf), P3(t, u, sg[1] + 0.02, zRaf), 0.041, steel, SC.raf); // rafter
          const Ls = legsIn(sg); Ls.forEach(sd => { bar(W3(u, t.vF - sd * cb, 0), P3(t, u, sd, zLeg), 0.041, steel, SC.leg); foot(u, t.vF - sd * cb); }); // columns → rafter → purlins → modules
          if (Ls.length === Ls0.length && Ls.every((x, i) => Math.abs(x - Ls0[i]) < 1e-6)) (ST.br || []).forEach(q => bar(W3(u, t.vF - q.sa * cb, Math.max(0.1, q.za)), q.knee ? P3(t, u, q.sb, zLeg) : W3(u, t.vF - q.sb * cb, q.zb), 0.035, steel, SC.br)); // knee brace / diagonal in the frame
          else for (const q of diagBays(Ls.length)) bar(W3(u, t.vF - Ls[q] * cb, 0.1), W3(u, t.vF - Ls[q + 1] * cb, (Y.h1 + Ls[q + 1] * sb) * 0.8), 0.035, steel, SC.br); // diagonal in the frame
          if ((T.xb || []).indexOf(k) >= 0 && segAt(u + T.sp)) (ST.xL && ST.xL.length > 1 ? [Ls[0], Ls[Ls.length - 1]] : [Ls[Ls.length - 1]]).forEach(sd => { const zt = (Y.h1 + sd * sb) * 0.85, v = t.vF - sd * cb; // X-brace to the next frame
            bar(W3(u, v, 0.1), W3(u + T.sp, v, zt), 0.03, steel, SC.xb); bar(W3(u + T.sp, v, 0.1), W3(u, v, zt), 0.03, steel, SC.xb); }); }
        const rows = Math.max(1, Y.nr); for (let j = 0; j < rows; j++) { const row = t.mods.filter(m => m.j === j).sort((a, b) => a.u0 - b.u0); if (!row.length) continue; // rails only along the modules of the row, split at gaps
          const runs = []; row.forEach(m => { const r = runs[runs.length - 1]; if (r && m.u0 - r[1] < Y.mU * 0.5 + 0.1) r[1] = m.u1; else runs.push([m.u0, m.u1]); });
          runs.forEach(r => [0.25, 0.75].forEach(fr => { const sd = j * pS + fr * Y.mS; bar(P3(t, r[0] - 0.05, sd, zRail), P3(t, r[1] + 0.05, sd, zRail), 0.041, railM, SC.rail);
            if (!big) for (let x = r[0] + 5.95; x < r[1] - 0.3; x += 6) bar(P3(t, x - 0.2, sd, zRail), P3(t, x + 0.2, sd, zRail), hOf('rail', 0.041) + 0.012, steel); })); } // sleeve joint every 6 m bar
        if (!big && T.sp > 3.001) for (let k = 0; k + 1 < T.nf; k++) { const u = t.u0 + T.ov + (k + 0.5) * T.sp, sg = segAt(u); if (sg) bar(P3(t, u, sg[0] + Y.mS * 0.25, zRail), P3(t, u, sg[1] - Y.mS * 0.25, zRail), 0.014, steel); } }); // sag rods between the purlins
      if (big) { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(Y.mU, 0.035, Y.mS), [sideM, sideM, modM, backM, sideM, sideM], mInst.length); mInst.forEach(([mx], i) => im.setMatrixAt(i, mx)); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.castShadow = true; im.receiveShadow = true; im.userData.keys = mInst.map(x => x[1]); S.mods.push(im); root.add(im);
        bars.forEach(({ mat, geo, L }) => { const ib = new THREE.InstancedMesh(geo, mat, L.length); L.forEach((mx, i) => ib.setMatrixAt(i, mx)); ib.instanceMatrix.needsUpdate = true; ib.computeBoundingSphere(); ib.userData.noPick = 1; root.add(ib); }); }
      if (str && str.ns && smods.length) drawStrings(root, smods, str, Y.mS, !!(ut && ut.net)); }
    if (dimOn && Y && Y.n && !Y.single) drawDims(root, Y, R);
    S.steelAt = steelOn && Y && Y.n ? drawSteelDims(root, Y, RF.structure(Y, R.lay || {})) : null;
    S.kits = []; S.inner = {}; S.lod = null; S.inn = false; if (ut) S.lod = drawUtility(root, ut, Y, R); S.net = ut && utNet && ut.net ? drawNet(root, ut, utZone) : null; clearHL(S); setInfo(null);
    S.drg = el && el.G && !ut ? elecRoom(root, el, hb) : null; if (S.drg && S.drg.kits) S.kits.push(...S.drg.kits); // the room and the loads board can be dragged on their floor
    // camera target and shadow box
    if (!keepView || !S.framed) S.ctr.target.set(cx, 0, -cy); const sc = S.sunL.shadow.camera, ext = span * 1.6; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 0.5; sc.far = span * 12; sc.updateProjectionMatrix();
    S.centre = [cx, cy, span]; if (!S.framed) { S.cam.position.set(cx - span * 0.9, span * 1.1, -cy + span * 1.3); S.framed = true; }
    placeSun(S, sun);
  }, [key]); // eslint-disable-line
  useEffect(() => { const S = st.current; if (!S || !focus || !el || !el.G) return; focusRoom(S, R, el); }, [focus]); // eslint-disable-line
  useEffect(() => { const S = st.current; if (!S || !locate || !locate.pts) return; locateAt(S, locate); }, [locate && locate.k]); // eslint-disable-line
  useEffect(() => { const S = st.current; if (!S || !look || !look.p) return; const [x, y] = look.p, d = look.d || 30; S.ctr.target.set(x, 6, -y); S.cam.position.set(x - d * 0.75, d * 0.6, -y + d * 0.95); S.ctr.update(); }, [look && look.k]); // eslint-disable-line
  useEffect(() => { if (st.current) placeSun(st.current, sun); }, [sun && sun.el, sun && sun.az]); // eslint-disable-line
  useEffect(() => { const S = st.current; if (!S) return; S.hand = hand; S.flowOn = flow; S.ctr.mouseButtons.LEFT = hand ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE; S.ctr.touches.ONE = hand ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE; S.renderer.domElement.style.cursor = hand ? 'grab' : ''; }, [hand, flow, boot.n]); // eslint-disable-line
  return <div style={{ position: 'relative' }}><div ref={box} className="rf-3d" style={{ height }} />
    {info ? <div className="rf-info" dir="rtl" style={{ position: 'absolute', top: 8, right: 8, maxWidth: 380, maxHeight: height - 16, overflow: 'auto', background: 'rgba(255,255,255,.97)', border: '1px solid #cbd5e1', borderRadius: 10, padding: '10px 12px', boxShadow: '0 6px 20px rgba(15,23,42,.18)', fontSize: 13, lineHeight: 1.55 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'start' }}><b style={{ color: info.col || '#0f172a' }}>{info.title}</b><button className="sm" onClick={() => { setInfo(null); if (st.current) clearHL(st.current); }}>✕</button></div>
      {info.acts && info.acts.length ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '6px 0' }}>{info.acts.map((a, i) => <button key={i} className="sm" onClick={a.fn} style={{ background: a.main ? '#ea580c' : '#fff', color: a.main ? '#fff' : '#0f172a', border: '1px solid ' + (a.main ? '#ea580c' : '#94a3b8'), fontWeight: 700 }}>{a.t}</button>)}</div> : null}
      {info.lines.map((l, i) => <div key={i} style={{ borderTop: i ? '1px dashed #e2e8f0' : 'none', padding: '2px 0', background: info.cur === i ? '#fef3c7' : 'none', fontWeight: info.cur === i ? 700 : 'normal' }}>{linkify(l, id => { const S = st.current; if (S && S.net) netGo(S, id); })}</div>)}
      {(() => { const G = glossFor([info.title].concat(info.lines || [])); return G.length ? <details open style={{ marginTop: 6, borderTop: '1px solid #e2e8f0', paddingTop: 4 }}><summary style={{ cursor: 'pointer', fontWeight: 700 }}>📖 شو يعني كل اختصار ورقم هون</summary>
        {G.map((g, i) => <div key={i} style={{ padding: '3px 0', borderTop: i ? '1px dotted #e2e8f0' : 'none', fontSize: 12.5 }}><b>{g.k}</b>: {g.d}{g.eq ? <div dir="ltr" style={{ textAlign: 'right', opacity: 0.85 }}>📐 {g.eq}</div> : null}{g.src ? <div style={{ opacity: 0.7 }}>📚 {g.src}</div> : null}</div>)}</details> : null; })()}</div> : null}
    {lost ? <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(15,23,42,.55)', color: '#fff', textAlign: 'center', padding: 16, borderRadius: 12 }}>
      <div>كرت الشاشة وقّف العرض الثلاثي الأبعاد لحظة (ضغط على الرسوم). عم برجّعه، وإذا ما رجع بشغّله بإعدادات أخف…</div></div> : null}
    <div dir="rtl" style={{ position: 'absolute', left: 8, bottom: 8, display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
      <div style={{ display: 'flex', gap: 4 }}>
        <button className="sm" title="القياسات: المسافة بين الصفوف (Pitch)، الفراغ، عمق الطاولة، ارتفاع الحافة الأمامية والخلفية، والبعد عن حدود الأرض" style={{ background: dimOn ? '#fde68a' : '#fff' }} onClick={() => setDimOn(!dimOn)}>📏 القياسات</button>
        <button className="sm" title="قياسات الهيكل على أول طاولة: المسافة بين الإطارات، ارتفاع كل رجل، المسافة بين الأرجل، طول المدادة المائلة، والمسافة بين المدادات" style={{ background: steelOn ? '#fde68a' : '#fff' }} onClick={() => setSteelOn(!steelOn)}>🏗 قياسات الهيكل</button>
        {steelOn ? <button className="sm" title="قرّب الكاميرا على الطاولة اللي عليها القياسات" onClick={() => { const S = st.current, q = S && S.steelAt; if (!q) return; S.ctr.target.copy(q.at); S.cam.position.copy(q.from); S.ctr.update(); }}>🔍 قرّب عليها</button> : null}
        <button className="sm" title="اليد: اسحب الرسمة بالماوس لأي مكان (الكبسة اليمين أو Shift كمان بتسحب). دبل كليك على نقطة بيجيبها للنص، والعجلة بتقرّب على مكان الماوس" style={{ background: hand ? '#1d4ed8' : '#fff', color: hand ? '#fff' : '#0f172a', border: '1px solid #94a3b8' }} onClick={() => setHand(h => !h)}>✋ {hand ? 'اليد شغالة' : 'اليد (سحب)'}</button>
        {(ut && utNet) || (el && el.G) ? <button className="sm" title="أسهم بتمشي على الكوابل باتجاه الطاقة" style={{ background: flow ? '#ca8a04' : '#fff', color: flow ? '#fff' : '#0f172a', border: '1px solid #94a3b8' }} onClick={() => setFlow(f => !f)}>⚡ مسار الطاقة</button> : null}
      </div>
      {!ut && el && el.G && flow ? <div style={{ background: 'rgba(15,23,42,.85)', color: '#fff', borderRadius: 8, padding: '4px 8px', fontSize: 12, lineHeight: 1.5 }}>
        ⚡ الأسهم الصفرا بتمشي باتجاه الطاقة: الألواح ← <span style={{ color: '#fdba74' }}>String (DC)</span> ← {el.cb ? 'صندوق التجميع ← ' : ''}انفيرتر{el.bat ? <> ↔ <span style={{ color: '#fdba74' }}>البطاريات</span></> : null} ← <span style={{ color: '#93c5fd' }}>AC</span> ← اللوحة والأحمال{el.mech ? ' ← العداد والشبكة' : ''}</div> : null}
      {ut && utNet && flow ? <div style={{ background: 'rgba(15,23,42,.85)', color: '#fff', borderRadius: 8, padding: '4px 8px', fontSize: 12, lineHeight: 1.5 }}>
        ⚡ الأسهم الصفرا بتمشي باتجاه الطاقة: <span style={{ color: '#fdba74' }}>String</span> ← {ut.U && ut.U.topo === 'central' ? <><span style={{ color: '#fca5a5' }}>كومباينر ← DC رئيسي</span> ← انفيرتر بغرفة الكهرباء</> : <>انفيرتر ← <span style={{ color: '#93c5fd' }}>AC</span></>} ← محول ← <span style={{ color: '#c4b5fd' }}>33 kV</span> ← {ut.off ? 'أحمال المشروع' : 'NEPCO'}</div> : null}
    </div></div>;
}

/* 📏 spacing dimensions in the 3D: the same ones as the 2D drawing (pitch, clear gap, table depth, distance to the land edge, road) on the ground,
   plus the front and back edge heights of the first table, each with its value in metres */
function drawDims(root, Y, R) { const D = RF.rowDims(Y, R); if (!D) return; const v3 = (p, y) => new THREE.Vector3(p[0], y, -p[1]), g = new THREE.Group(); g.userData.noPick = 1;
  const COL = { pitch: '#7c3aed', gap: '#059669', depth: '#2563eb', sbF: '#b45309', sbS: '#b45309', road: '#475569', h: '#be123c' }, NM = { pitch: 'Pitch', gap: 'فراغ', depth: 'عمق الطاولة', sbF: 'عن الحد', sbS: 'عن الحد', road: 'طريق' };
  const k = Math.max(0.5, Math.min(3, Math.sqrt(Math.max(1, Y.pitch)) * 0.5)), seg = (A, B, col) => { const L = new THREE.Line(new THREE.BufferGeometry().setFromPoints([A, B]), new THREE.LineBasicMaterial({ color: col, depthTest: false })); L.renderOrder = 9; L.userData.noPick = 1; g.add(L); };
  const lab = (t, P, col) => { const l = label(t); l.scale.multiplyScalar((Y.n > 400 ? 1.3 : 0.7) * k); l.position.copy(P); l.material.color = new THREE.Color(col).lerp(new THREE.Color('#ffffff'), 0.55); l.userData.noPick = 1; g.add(l); };
  D.segs.forEach((d, i) => { const y = 0.06, A = v3(d.a, y), B = v3(d.b, y), col = d.k === 'gap' && D.shade ? '#dc2626' : COL[d.k]; seg(A, B, col);
    [A, B].forEach(P => seg(P.clone().setY(0), P.clone().setY(0.45 * k), col)); // ticks standing up at both ends
    lab(NM[d.k] + ' ' + (Math.round(d.v * 100) / 100) + ' m', A.clone().add(B).multiplyScalar(0.5).setY(0.5 * k + (i % 2) * 0.45 * k), col); });
  const t = Y.tables.slice().sort((a, b) => a.row - b.row || a.u0 - b.u0)[0]; if (t) { const F = Y.F, u = t.u0 - 0.25, f = RF.toW(F, u, t.vF), b = RF.toW(F, u, t.vF - Y.D), hf = Y.h1, hb = Y.h1 + Y.H;
    seg(v3(f, 0), v3(f, hf), COL.h); seg(v3(b, 0), v3(b, hb), COL.h); seg(v3(f, hf), v3(b, hb), COL.h);
    lab('الحافة الأمامية ' + (Math.round(hf * 100) / 100) + ' m', v3(f, hf / 2 + 0.2), COL.h); lab('الحافة الخلفية ' + (Math.round(hb * 100) / 100) + ' m · ميل ' + Math.round(Y.tilt) + '°', v3(b, hb + 0.35 * k), COL.h); }
  root.add(g); }

/* 🏗 dimensions of the steel under the first table: every bay between frames, the overhang, leg heights, leg to leg, the rafter and the purlins. Drawn at the back and at the far end, away from the row dimensions */
function drawSteelDims(root, Y, ST) { const Q = RF.steelDims(Y, ST); if (!Q) return null; const F = Y.F, cb = Math.cos(Y.b), g = new THREE.Group(), f2 = v => String(Math.round(v * 100) / 100), P = (u, s, z) => { const p = RF.toW(F, u, Q.t.vF - s * cb); return new THREE.Vector3(p[0], z, -p[1]); }; g.userData.noPick = 1;
  const seg = (A, B, col) => { const L = new THREE.Line(new THREE.BufferGeometry().setFromPoints([A, B]), new THREE.LineBasicMaterial({ color: col, depthTest: false })); L.renderOrder = 9; L.userData.noPick = 1; g.add(L); };
  const lab = (t, p, col, k = 1) => { const l = label(t); l.scale.multiplyScalar(0.42 * k); l.position.copy(p); l.material.color = new THREE.Color(col).lerp(new THREE.Color('#ffffff'), 0.6); l.userData.noPick = 1; g.add(l); };
  const dim = (A, B, t, col, tick, up = 0.16, k) => { seg(A, B, col); [A, B].forEach(q => seg(q.clone().sub(tick), q.clone().add(tick), col)); if (t) lab(t, A.clone().add(B).multiplyScalar(0.5).add(new THREE.Vector3(0, up, 0)), col, k); };
  const nF = Q.frames.length, uE = Q.t.u1, sB = Y.S + 0.45 / cb, tz = new THREE.Vector3(0, 0.12, 0), C = { sp: '#ea580c', leg: '#be123c', gap: '#0d9488', raf: '#2563eb', pur: '#7c3aed' }, y = 0.08;
  Q.frames.forEach((c, i) => dim(P(c.a, sB, y), P(c.b, sB, y), f2(c.v) + ' m', C.sp, tz)); // every bay along the back
  if (nF > 1) dim(P(Q.U[0], sB + 0.6, y), P(Q.U[nF], sB + 0.6, y), nF + ' × ' + f2(Q.sp) + ' = ' + f2(nF * Q.sp) + ' m', C.sp, tz, 0.16, 1.3);
  dim(P(Q.U[nF], sB, y), P(uE, sB, y), f2(Q.ov) + ' m', C.sp, tz);
  Q.legs.forEach((l, i) => dim(P(uE + 0.15, l.s, 0), P(uE + 0.15, l.s, l.h), (i === 0 ? 'رجل أمامية ' : i === Q.legs.length - 1 ? 'رجل خلفية ' : 'رجل ') + f2(l.h) + ' m', C.leg, P(0, 0.08, 0).sub(P(0, 0, 0)), 0.05)); // height of each leg above the floor
  Q.slope.forEach(c => dim(P(uE + 0.6, c.a, y), P(uE + 0.6, c.b, y), f2(c.v * cb) + ' m', C.gap, tz)); // on the floor: overhang, leg to leg, overhang
  const n = 0.35, up = s => P(uE + 0.15, s, Q.z(s) + n); dim(up(0), up(Y.S), 'المدادة المائلة ' + f2(Y.S) + ' m · ' + Math.round(Y.tilt * 10) / 10 + '°', C.raf, tz, 0.3, 1.2);
  const un = s => P(Q.U[nF] + (uE - Q.U[nF]) * 0.5, s, Q.z(s) - 0.12); Q.purGap.forEach(c => dim(un(c.a), un(c.b), f2(c.v) + ' m', C.pur, tz, -0.1, 0.85)); // purlin to purlin, under the modules
  root.add(g); const d = Math.max(5, Y.D * 1.6), at = P(uE - Math.min(3, Q.Lt / 3), Y.S / 2, Y.h1 + Y.H / 2), from = P(uE + d * 0.75, Y.S + d * 0.75 / cb, Y.h1 + Y.H + d * 0.22); return { at, from }; }

function placeSun(S, sun) { if (!S.centre) return; const [cx, cy, span] = S.centre, el = Math.max(2, sun ? sun.el : 45) * Math.PI / 180, az = (sun ? sun.az : 0) * Math.PI / 180, d = span * 5;
  // towards the sun: South = −y (three: +z), West = −x; azimuth from South, West +
  S.sunL.position.set(cx - Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, -cy + Math.cos(az) * Math.cos(el) * d); S.sunL.target.position.set(cx, 0, -cy);
  S.sunL.intensity = sun && sun.el > 0 ? 2.2 : 0.2; }

/* the cards of the parts of a small system's AC board, from the lines of its board card */
function acCards(C, el) { const L = (C.acb && C.acb.lines) || [], f = re => L.find(x => re.test(x)), one = (re, t, why) => ({ title: t, lines: [f(re) || '', why].filter(Boolean) });
  return { whole: C.acb, brk: one(/^قاطع AC/, 'قاطع AC للانفيرتر', 'بيحمي كابل الانفيرتر وبيفصله لحاله وقت الصيانة'), main: one(/^مفتاح فصل رئيسي/, 'المفتاح الرئيسي', 'بيفصل النظام كله عن اللوحة الرئيسية'), spd: one(/^مانعة صواعق AC/, 'مانعة صواعق AC', 'من كل فاز للأرض'), rcd: one(/^حماية تسرب/, 'حماية التسرب RCD', 'بتفصل إذا في تيار راجع بالأرض'), meter: { title: 'قياس الإنتاج', lines: ['عداد الإنتاج جوا اللوحة'] } }; }
/* ⚡ the electrical room with its equipment, the loads' main board and the cable runs (DC red, AC blue, battery orange, earth green) with their lengths */
function elecRoom(root, el, hb) { const G = el.G, rm = G.room, a = rm.a, U = [Math.cos(a), Math.sin(a)], V = [-Math.sin(a), Math.cos(a)], yg = -hb, yb = yg + (G.gr ? 0 : G.ry || 0), yl = yg + (G.ly || 0), r2 = x => Math.round(x * 10) / 10, FL = k => k > 0 ? 'الطابق ' + k : 'الأرضي';
  const at = (p, du, dv) => [p[0] + du * U[0] + dv * V[0], p[1] + du * U[1] + dv * V[1]], v3 = (p, y) => new THREE.Vector3(p[0], y, -p[1]);
  const M = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 });
  const C = el.cards || {}, pick = [], lp = [], li = []; // spec cards: a click on a cable, a device or a string input shows its card (cards from components/Roof.js elCards)
  const box = (p, y, w, h, d, col, rot, item) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof col === 'string' ? M(col) : col); m.position.copy(v3(p, y + h / 2)); m.rotation.y = rot == null ? a : rot; m.castShadow = true; m.userData.noPick = 1; if (item) { m.userData.item = item; pick.push(m); } root.add(m); return m; };
  const tag = (t, p, y, k) => { const l = label(t); l.scale.multiplyScalar((k || 0.7) * 1.5); l.position.copy(v3(p, y)); root.add(l); };
  const FLW = [], wire = (pts, col, r, item) => { if (col !== '#16a34a' && col !== '#0891b2' && pts.length > 1) { const c = [0]; for (let j = 1; j < pts.length; j++) c.push(c[j - 1] + pts[j].distanceTo(pts[j - 1])); if (c[c.length - 1] > 0.3) FLW.push({ v: pts.map(q => q.clone().add(new THREE.Vector3(0, r + 0.04, 0))), c, L: c[c.length - 1] }); } /* every power cable (not the earth or the data wires) also carries the power-flow arrows, in the direction it is drawn: array → inverter → loads / grid */
    const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.25 }); for (let i = 0; i + 1 < pts.length; i++) { const A = pts[i], B = pts[i + 1], L = A.distanceTo(B); if (L < 0.01) continue;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 8), mat); m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); m.userData.noPick = 1;
      if (item) { m.userData.item = item; m.userData.hl = pts; pick.push(m); lp.push(A.x, A.y, A.z, B.x, B.y, B.z); li.push([item, pts]); } root.add(m); } };
  const path = (p, q) => { const du = (q[0] - p[0]) * U[0] + (q[1] - p[1]) * U[1]; return [p, [p[0] + du * U[0], p[1] + du * U[1]], q]; }; // along the walls: first along the building, then across
  const mid = pts => { let best = pts[0], L = 0; for (let i = 0; i + 1 < pts.length; i++) { const d = pts[i].distanceTo(pts[i + 1]); if (d > L) { L = d; best = pts[i].clone().add(pts[i + 1]).multiplyScalar(0.5); } } return best; };
  // the room: floor, see-through walls, edges
  const h = rm.h, c = rm.c, wall = new THREE.MeshStandardMaterial({ color: '#fde68a', transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
  box(c, yb, rm.w, 0.06, rm.l, '#a8a29e'); if (G.gr) wall.opacity = 0.05; const wb = box(c, yb, rm.w, h, rm.l, wall); const eg = new THREE.LineSegments(new THREE.EdgesGeometry(wb.geometry), new THREE.LineBasicMaterial({ color: '#b45309' })); eg.position.copy(wb.position); eg.rotation.y = a; root.add(eg);
  wb.userData.drag = 'eroom'; const out = { room: wb, roomEdge: eg, roomC: c, roomY: yb, pick };
  tag('⚡ غرفة الكهرباء ' + rm.w + '×' + rm.l + ' m' + (G.gr ? '' : ' · ' + (G.onRoof ? 'على السطح' : FL(G.rF))), c, G.gr || G.onRoof ? yb + h + 1.7 : 1.6, 0.9);
  // equipment: inverters on the back wall, DC and AC boards on the side wall, batteries on the floor by the front wall, earth bar
  const inRoom = el.mode === 'room', nI = Math.min(4, el.nInv), invP = [];
  if (inRoom) for (let k = 0; k < nI; k++) { const p = at(c, -rm.w / 2 + 0.55 + k * Math.min(0.8, (rm.w - 1.1) / Math.max(1, nI - 1) || 0), rm.l / 2 - 0.2); invP.push(p); box(p, yb + 0.9, 0.5, 0.7, 0.22, '#f8fafc', null, C.inv); box(p, yb + 1.35, 0.3, 0.08, 0.23, '#0ea5e9'); }
  if (inRoom) tag('انفيرتر × ' + el.nInv, at(c, -rm.w / 4, rm.l / 2 - 0.2), yb + 2.05, 0.45);
  const dcB = at(c, rm.w / 2 - 0.15, rm.l / 4), acB = at(c, rm.w / 2 - 0.15, -rm.l / 4), ebar = at(c, rm.w / 2 - 0.12, -1.0);
  /* the DC and AC collection boxes, opened: a see-through cover over their busbars (DC + red, − black; AC L1 brown, L2 black, L3 grey, N blue; PE green) */
  const glass = c0 => new THREE.MeshStandardMaterial({ color: c0, transparent: true, opacity: 0.3, depthWrite: false, roughness: 0.4 }), BD = el.bd || null, acK = BD && !BD.ac.ph3 ? ['L1', 'N'] : ['L1', 'L2', 'L3', 'N'];
  /* every part inside is drawn and has its card: strings → fuse or terminal → + / − bars per MPPT → switch, SPD, PE; the AC board: a breaker per inverter → bars → main switch, SPD, meter */
  const K3 = kit(root), D3 = el.det, KP = [], ktag = (t, q, k) => { const l = label(t); l.scale.multiplyScalar(k); l.position.copy(q); l.userData.noPick = 1; l.userData.rl = 4; root.add(l); KP.push(l); }, onWall = (p, y, w, max) => new THREE.Matrix4().compose(v3(at(p, -0.02, 0), y), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a - Math.PI / 2), new THREE.Vector3(1, 1, 1).multiplyScalar(Math.min(1, max / w)));
  const half = rm.l / 2 - 0.12; if (D3) { const z = boxSize(D3.dcb); combinerBox(K3, onWall(dcB, yb + 0.95, z.w, half), Object.assign({}, D3.dcb, { card: C.dcb }), { y: 0, wall: true, noDoor: true, noName: true, noMon: true, tag: ktag }); }
  acBoard3(K3, onWall(acB, yb + 0.95, 0.62, half), { n: Math.min(12, el.nInv), ph3: !!(BD && BD.ac.ph3), bus: BD ? BD.ac.bus : '', rcd: !!(C.acb && C.acb.lines.some(x => /^حماية تسرب/.test(x))), w: 0.6, h: 0.8, d: 0.22, cards: acCards(C, el) }, { y: 0 });
  box(ebar, yb + 0.4, 0.08, 0.06, 0.35, '#16a34a');
  tag('صندوق DC · قضبان + / −' + (BD ? ' ' + BD.dc.bus + ' A' : ''), dcB, yb + 2.05, 0.4); tag('لوحة تجميع AC · قضبان ' + acK.join(' ').replace('L1 N', 'L N') + (BD ? ' ' + BD.ac.bus + ' A' : ''), acB, yb + 2.3, 0.4);
  if (el.nBat > 0) { const nB = Math.min(8, el.nBat); for (let k = 0; k < nB; k++) box(at(c, -rm.w / 2 + 0.4 + k * Math.min(0.62, (rm.w - 1.4) / Math.max(1, nB - 1) || 0), -rm.l / 2 + 0.35), yb + 0.05, 0.55, 1.0, 0.45, '#334155', null, C.bat);
    tag('بطاريات × ' + el.nBat, at(c, -rm.w / 4, -rm.l / 2 + 0.35), yb + 1.35, 0.45);
    if (BD && BD.bat && BD.bat.nU > 1) { const q = at(c, -rm.w / 2 + 0.75, -rm.l / 2 + 0.2); box(q, yb + 1.12, 0.6, 0.3, 0.02, '#9ca3af'); ['+', '-'].forEach((k, i) => box(at(q, 0, 0.05), yb + 1.32 - i * 0.12, 0.5, 0.03, 0.03, BAR[k])); box(at(q, 0, 0.05), yb + 1.12, 0.6, 0.3, 0.14, glass('#c4b5fd'), null, C.bat); tag('صندوق تجميع البطاريات · ' + BD.bat.bus + ' A', q, yb + 1.75, 0.36); }
    if (invP.length && el.bat) { const p0 = at(c, -rm.w / 2 + 0.4, -rm.l / 2 + 0.35); wire([v3(p0, yb + 1.05), v3(p0, yb + 2.3), v3(invP[0], yb + 2.3), v3(invP[0], yb + 1.6)], '#f97316', 0.025, C.bat); } }
  // earth rod outside the room, next to its side wall
  const rod = G.onRoof ? G.drop : at(c, rm.w / 2 + 0.8, -0.8); { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 8), M('#b45309')); m.position.copy(v3(rod, yg - 0.6)); root.add(m); const pit = box(rod, yg - 0.02, 0.4, 0.06, 0.4, '#57534e', null, C.earth); pit.userData.noPick = 1; }
  const ew = at(c, rm.w / 2 + 0.05, -1.0); wire(G.onRoof ? [v3(ebar, yb + 0.43), v3(ew, yb + 0.43), v3(ew, yb + 0.08)].concat(path(ew, rod).slice(1).map(q => v3(q, yb + 0.08))).concat([v3(rod, yg + 0.05)]) : [v3(ebar, yb + 0.43), v3(ew, yb + 0.43), v3(ew, yg + 0.05), v3(rod, yg + 0.05)], '#16a34a', 0.02); tag('قضيب تأريض ≤ 10 Ω', rod, yg + 0.6, 0.4);
  // loads: the main distribution board
  const Lp = G.loads, lb = box(Lp, yl + 0.9, 0.6, 0.9, 0.22, '#f97316', a, C.load); lb.userData.drag = 'load'; out.load = lb; out.loadC = Lp; out.loadY = yl; box(Lp, yl, 0.08, 0.9, 0.08, '#78716c', a);
  if (G.lF > 0) box(Lp, yl - 0.03, 1.6, 0.04, 1.2, '#d6d3d1', a); if (G.gr && G.lF > 0) { const col = box(Lp, yg, 0.25, yl - yg - 0.03, 0.25, '#a8a29e', a); col.userData.noPick = 1; } // ground mount: the loads' building is not drawn, a post marks the floor height // a patch of that floor's slab under the board
  tag('📍 الأحمال · اللوحة الرئيسية · ' + FL(G.lF), Lp, G.gr ? yl + 3.2 : Math.max(yl + 2.6, 1.6 + (G.lF === G.rF ? 1.4 : 0)), 0.7);
  roomKit(K3, new THREE.Matrix4().compose(v3(c, yb), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), new THREE.Vector3(1, 1, 1)), { L: rm.w, W: rm.l, H: h, cont: !!G.gr });
  // DC: strings → cable drop (on the roof) → down the wall → room; with the inverter on the roof the DC stays up there and the AC comes down instead
  const yR = G.gr ? 0.06 : 0.12, yC = yb + Math.min(2.4, h - 0.2), yCL = yl + Math.min(2.4, h - 0.2), D = G.drop, src = inRoom ? D : (el.inv || D), dcCol = '#dc2626', acCol = '#2563eb';
  /* the string cables, each its own pair (thin), to their combiner box or straight to the inverter side; the combiner boxes and their main DC pairs (thicker, one pair per MPPT) */
  const top = !!G.onRoof, dst = top && inRoom ? at(c, rm.w / 2 - 0.15, 0) : src, rW = n => Math.min(0.09, 0.016 + 0.006 * Math.sqrt(n)), CB = el.cb;
  (el.routes || []).slice(0, CB ? 400 : 60).forEach((p, k) => { const b = CB && CB.of[k] != null ? CB.boxes[CB.of[k]] : null; wire(path(p, b ? b.c : dst).map(q => v3(q, yR)), dcCol, 0.014, C.str && C.str[k]); });
  if (CB) CB.boxes.forEach((b, bi) => { const D = D3 && D3.boxes && D3.boxes[bi]; if (D) { const Bx = combinerBox(K3, frame(v3(b.c, 0), a), Object.assign({}, D, { card: C.cb && C.cb[bi] }), { y: yR + 0.3, noDoor: CB.boxes.length > 12, noName: true, noMon: true, tag: bi < 6 ? ktag : null }); Bx.ins.forEach(q => q.forEach((e, k) => K3.wire(new THREE.Matrix4(), [[e.x, e.y, e.z], [e.x, yR, e.z]], 0.006, k ? BAR['-'] : BAR['+']))); } const mp = path(b.c, dst).map(q => v3(q, yR + 0.25)); wire(mp, dcCol, rW(b.outs * 2), C.cb && C.cb[bi]);
    tag('📦 ' + b.id + ' · ' + b.n + ' string ← ' + b.outs * 2 + ' خط ' + (CB.sec || '') + (BD ? ' · قضبان ' + BD.dc.bus + ' A' : ''), b.c, yR + 1.2, 0.5); });
  if (top && inRoom) tag('DC ' + el.dcRuns + ' خط للغرفة على السطح · أطول string ' + r2(el.dc.L) + ' m', dst, yb + h + 0.6, 0.55);
  if (!inRoom && el.inv) { box(el.inv, yR, 0.5, 0.7, 0.22, '#f8fafc', null, C.inv); tag('انفيرتر (على السطح)', el.inv, yR + 1.3, 0.55); }
  const toRoom = path(D, at(c, rm.w / 2 - 0.15, 0)), yT = G.gr ? yR : yC, dcT = [v3(D, yR)].concat(G.gr ? [] : [v3(D, yC)]).concat(toRoom.slice(1).map(q => v3(q, yT))).concat([v3(dcB, yT), v3(dcB, G.gr ? yb + 0.95 : yb + 1.85)]); // ground: in a trench to the room, then up the wall
  if (inRoom && !top) { wire(dcT, dcCol, rW(el.dcRuns), C.dcT); tag('DC ' + (CB ? CB.sec + ' · ' + el.dcRuns + ' خط من ' + CB.boxes.length + ' صندوق تجميع' : el.dc.sec + ' · ' + el.dcRuns + ' خط') + ' · أطول string ' + r2(el.dc.L) + ' m', mid(dcT), mid(dcT).y + 0.6, 0.6); }
  // AC: room → main board (or inverter on the roof → drop → down → main board)
  const acPts = inRoom && top ? [v3(acB, yb + 0.94), v3(acB, yb + 0.3)].concat(path(acB, D).slice(1).map(q => v3(q, yb + 0.3))).concat([v3(D, yCL)]).concat(path(D, Lp).slice(1).map(q => v3(q, yCL))).concat([v3(Lp, yl + 1.8)])
    : inRoom ? [v3(acB, yb + 1.77), v3(acB, yC)].concat(path(acB, Lp).slice(1).map(q => v3(q, yC))).concat([v3(Lp, yl + 1.8)])
    : [v3(src, yR + 0.4), v3(D, yR + 0.4)].concat(G.gr ? [] : [v3(D, yCL)]).concat(path(D, Lp).slice(1).map(q => v3(q, yCL))).concat([v3(Lp, yl + 1.8)]);
  if (!(el.mech === 'sellAll' && inRoom)) { wire(acPts, acCol, rW(el.nInv) + 0.02, C.ac); tag('AC ' + el.nInv + ' × ' + el.ac.sec + ' · ' + r2(el.ac.L) + ' m', mid(acPts), mid(acPts).y + 0.6, 0.6); } // export-all: the inverter feeds its own generation meter, not the main board
  /* each string's input where its cable lands: under its inverter (MPPT input, orange = fuse holder) or on its combiner box (one fused input per string) */
  if (C.inp && C.inp.length) { const n = C.inp.length, per = Math.max(1, Math.ceil(n / Math.max(1, el.nInv))), fu = /^حامل فيوز/.test(C.inp[0].title), mat = M(fu ? '#ea580c' : '#16a34a'), byH = {};
    C.inp.slice(0, 400).forEach((it, k) => { const b = CB && CB.of[k] != null ? CB.of[k] : null, i = Math.floor(k / per), hk = b != null ? 'b' + b : 'i' + i; (byH[hk] = byH[hk] || []).push([it, k, b, i]); });
    Object.values(byH).forEach(L => L.forEach(([it, k, b, i], j) => { const nn = L.length, w = b != null ? 0.55 : 0.45, step = Math.min(0.06, w / nn), du = (j - (nn - 1) / 2) * step;
      const hp = b != null ? CB.boxes[b].c : inRoom ? (invP.length ? invP[Math.min(i, invP.length - 1)] : dcB) : (el.inv || D), y = b != null ? yR + (D3 ? 0.12 : 0.55) : inRoom && invP.length ? yb + 0.78 : inRoom ? yb + 0.9 : yR + 0.05;
      const m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.012, step * 0.7), 0.1, 0.06), mat); m.position.copy(v3(at(hp, du, 0), y)); m.rotation.y = a; m.userData.noPick = 1; m.userData.item = it; pick.push(m); root.add(m); })); }
  // earth from the array down to the rod
  const eP = [v3(D, yR + 0.05)].concat(G.gr ? [] : [v3(at(D, 0.15, 0), yR + 0.05), v3(at(D, 0.15, 0), yg + 0.05)]).concat(path(at(D, 0.15, 0), rod).slice(1).map(q => v3(q, yg + 0.05)));
  wire(eP, '#16a34a', 0.02);
  if (!G.gr) tag(top ? '⬇ نزول كابل الـ AC ' + r2(G.hb - (G.ly || 0)) + ' m' : '⬇ نزول الكوابل ' + r2(G.vert) + ' m', D, 1.1, 0.6);
  if (el.mech) meters3D(); out.kits = K3.flush(); out.klab = KP;
  if (lp.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); g.computeBoundingSphere(); const ls = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ visible: false })); ls.userData.noPick = 1; ls.userData.segs = li; root.add(ls); pick.push(ls); } // the thin cables as lines: picked with a tolerance
  if (FLW.length) { const TL = FLW.reduce((a, P) => a + P.L, 0), sp = Math.max(0.8, TL / 1500); out.flow = makeFlow(FLW, sp, Math.min(0.35, sp * 0.3)); if (out.flow) root.add(out.flow.im); } /* the same moving arrows as on the plant, for every rooftop / small / hybrid / off-grid / pump system */
  return out;
  /* the connection to the grid as the scheme has it (Regulation 58/2024): the meter cabinet(s) next to the main board, a utility pole for the grid,
     and for export-all / off-site a separate generation meter on its own line from the inverter */
  function meters3D() { const MS = J.meters(el.mech, el.ph), MM = J.MECH[el.mech] || J.MECH.netOn, cab = M('#e2e8f0'), mFace = M('#0f172a');
    // the service entrance: on the outside wall of the building nearest the main board (ground mount: next to the board), meters at ground level
    const P = el.pts || [], cen = P.length ? P.reduce((q, p) => [q[0] + p[0] / P.length, q[1] + p[1] / P.length], [0, 0]) : Lp; let E0 = Lp, nO = [1, 0], dB = Infinity;
    if (!G.gr) for (let i = 0; i < P.length; i++) { const A = P[i], B = P[(i + 1) % P.length], dx = B[0] - A[0], dy = B[1] - A[1], L2 = dx * dx + dy * dy || 1, t = Math.max(0.15, Math.min(0.85, ((Lp[0] - A[0]) * dx + (Lp[1] - A[1]) * dy) / L2)), q = [A[0] + t * dx, A[1] + t * dy], d = Math.hypot(q[0] - Lp[0], q[1] - Lp[1]);
      if (d < dB) { dB = d; E0 = q; let n = [dy, -dx]; const Ln = Math.hypot(n[0], n[1]) || 1; n = [n[0] / Ln, n[1] / Ln]; if ((cen[0] - q[0]) * n[0] + (cen[1] - q[1]) * n[1] > 0) n = [-n[0], -n[1]]; nO = n; } }
    const tU = [-nO[1], nO[0]], off = (p, a1, b1) => [p[0] + nO[0] * a1 + tU[0] * b1, p[1] + nO[1] * a1 + tU[1] * b1], ang = Math.atan2(nO[1], nO[0]) + Math.PI / 2, yM = G.gr ? yl : yg;
    const pole = off(E0, 4, 0); const pb = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 8, 10), M('#78716c')); pb.position.copy(v3(pole, yg + 4)); pb.userData.noPick = 1; root.add(pb); box(pole, yg + 7.6, 1.6, 0.1, 0.1, '#57534e', ang); tag('🔌 شبكة التوزيع', pole, yg + 9, 0.75);
    const meterBox = (p, y, t, col, k) => { box(p, y + 1.1, 0.4, 0.55, 0.2, col ? M(col) : cab, ang); box(off(p, 0.11, 0), y + 1.3, 0.22, 0.12, 0.02, mFace, ang); tag(t, off(p, 0.3, 0), y + 1.9 + (k || 0) * 0.55, 0.5); };
    const atE = MS.filter(m => m.id !== 'gen' && !(el.mech === 'netOff' && m.id === 'bi')), gen = MS.find(m => m.id === 'gen');
    const pos = atE.map((m, k) => off(E0, 0.12, (k - (atE.length - 1) / 2) * 0.55));
    atE.forEach((m, k) => meterBox(pos[k], yM, (m.id === 'lim' ? '📡 ' : '🔢 ') + m.sh, m.id === 'lim' ? '#67e8f9' : m.id === 'rpr' ? '#fcd34d' : null, k));
    const lp = pos.length ? pos[pos.length - 1] : E0; if (pos.length) { wire([v3(Lp, yl + 1.2), v3(Lp, yM + 2.6)].concat(path(Lp, pos[0]).slice(1).map(q => v3(q, yM + 2.6))).concat([v3(pos[0], yM + 1.4)]), '#1d4ed8', 0.03); wire([v3(lp, yM + 1.2), v3(lp, yM + 3.4), v3(pole, yg + 7.4)], '#1d4ed8', 0.03); }
    const li = atE.findIndex(m => m.id === 'lim'); if (li >= 0) wire([v3(pos[li], yM + 1.65), v3(pos[li], yC + 0.3)].concat(path(pos[li], inRoom ? acB : src).slice(1).map(q => v3(q, yC + 0.3))), '#0891b2', 0.014);
    if (gen) { const gp = inRoom ? at(c, -rm.w / 2 - 0.45, 0) : at(src, 0.8, 0), gy = inRoom ? yb : yR; meterBox(gp, gy, '🟢 ' + gen.sh, '#bbf7d0');
      wire([v3(gp, gy + 1.2), v3(gp, Math.max(gy + 3, yg + 3.5)), v3(pole, yg + 7.6)], '#16a34a', 0.03); tag(el.mech === 'sellAll' ? 'خط التصدير المستقل للشبكة' : 'الإنتاج بينتقل على الشبكة لموقعك الثاني', gp, Math.max(gy + 3, yg + 3.5) + 0.9, 0.5);
      if (inRoom && el.mech === 'sellAll') { wire([v3(acB, yb + 1.3), v3(acB, yb + 2.2), v3(gp, yb + 2.2), v3(gp, yb + 1.45)], '#1d4ed8', 0.04); tag('AC ' + el.ac.sec + ' ← عداد التوليد', gp, yb + 3.4, 0.5); } }
    tag('طريقة الربط: ' + MM.ar, off(E0, 8, 0), yg + 3, 0.65); } }

/* strings: each string gets its own colour over its modules, a jumper line from module to module in wiring order, and an S label;
   modules past the designed strings stay uncoloured. Works the same for every system type (grid, hybrid, off-grid, pump) and mount. */
const sColor = k => new THREE.Color().setHSL(((k * 0.618034) % 1), 0.85, 0.55);
/* look at the electrical room from outside the building, a bit above its floor */
function focusRoom(S, R, el) { const G = el.G, c = G.room.c, hb = G.gr ? 0 : +R.hb > 0 ? +R.hb : 3, y = -hb + (G.ry || 0) + 1.2;
  const P = R.pts || [], cen = P.length ? P.reduce((q, p) => [q[0] + p[0] / P.length, q[1] + p[1] / P.length], [0, 0]) : c, rad = P.reduce((m, p) => Math.max(m, Math.hypot(p[0] - cen[0], p[1] - cen[1])), 0);
  let dx = c[0] - cen[0], dy = c[1] - cen[1], d = Math.hypot(dx, dy); if (d < 0.5) { dx = 0; dy = -1; d = 1; } const k = G.gr ? 9 : rad - d + 7, cp = [c[0] + dx / d * k, c[1] + dy / d * k];
  S.ctr.target.set(c[0], y, -c[1]); S.cam.position.set(cp[0], y + 4, -cp[1]); S.ctr.update(); }
/* a picture of the scene from a standard view (iso = south-west above, iso2 = north-east, top = plan, south = front, room = the electrical room, cur = as it is now) */
function takeShot(S, view) { if (!S || !S.centre) return null; const [cx, cy, sp] = S.centre, span = Math.max(8, sp || 30), at = (x, y, z, tx, ty, tz) => { S.ctr.target.set(tx, ty, tz); S.cam.position.set(x, y, z); };
  if (view === 'iso') at(cx - span * 0.9, span * 1.1, -cy + span * 1.3, cx, 0, -cy);
  else if (view === 'iso2') at(cx + span * 1.15, span * 0.95, -cy - span * 1.1, cx, 0, -cy);
  else if (view === 'top') at(cx, span * 2.3, -cy + 0.01, cx, 0, -cy);
  else if (view === 'south') at(cx, span * 0.45 + 2, -cy + span * 1.8, cx, 0, -cy);
  else if (view === 'room') { if (!S.el || !S.el.G) return null; focusRoom(S, S.R || {}, S.el); }
  S.ctr.update(); lodTick(S, true); S.renderer.render(S.scene, S.cam); try { return S.renderer.domElement.toDataURL('image/jpeg', 0.88); } catch (e) { return null; } }
function drawStrings(root, smods, str, mS, plant) { /* plant: the utility network marks each string's ends from its own cable data (drawNet), so they are not drawn twice */ const nTot = str.nTot || Infinity, use = smods.filter(x => x.k < nTot); if (!use.length) return;
  const up = new THREE.Vector3(0, 1, 0), im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.004, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false }), use.length), M4 = new THREE.Matrix4();
  use.forEach((x, i) => { const n = up.clone().applyQuaternion(x.q); M4.compose(x.p.clone().addScaledVector(n, 0.03), x.q, new THREE.Vector3(x.w * 0.8, 1, mS * 0.8)); im.setMatrixAt(i, M4); im.setColorAt(i, sColor(x.k)); });
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.userData.noPick = 1; im.renderOrder = 2; root.add(im);
  // jumpers: + of one module to − of the next, in wiring order (one line per string)
  const by = {}; use.forEach(x => { (by[x.k] = by[x.k] || []).push(x); }); const pos = [], col = [];
  Object.keys(by).forEach(k => { const L = by[k], c = sColor(+k); for (let i = 0; i + 1 < L.length; i++) { const a = L[i].p.clone().addScaledVector(up.clone().applyQuaternion(L[i].q), 0.07), b = L[i + 1].p.clone().addScaledVector(up.clone().applyQuaternion(L[i + 1].q), 0.07);
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z); col.push(c.r, c.g, c.b, c.r, c.g, c.b); } });
  if (pos.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const ls = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: true })); ls.userData.noPick = 1; ls.renderOrder = 3; root.add(ls); }
  const keys = Object.keys(by), every = keys.length <= 400 ? 1 : Math.ceil(keys.length / 160); /* every string named; a big plant names each string in its block view (drawNet) */
  keys.forEach((k, i) => { if (i % every) return; const L = by[k], c = L.reduce((a, x) => a.add(x.p), new THREE.Vector3()).multiplyScalar(1 / L.length), l = label('S' + (+k + 1) + (str.invOf && str.invOf[+k] != null ? ' · INV' + (str.invOf[+k] + 1) : str.nstr ? ' · INV' + (Math.floor(+k / str.nstr) + 1) : ''));
    l.scale.multiplyScalar(0.5); l.position.copy(c).add(new THREE.Vector3(0, 0.6, 0)); root.add(l); });
  // + and − of each string (where its cable leaves): first and last module
  /* 🔴 start (+) and ⚫ end (−) of every string as small balls on its first and last module, with + / − tags while the count stays readable */
  if (!plant) { const r = Math.max(0.06, Math.min(0.2, mS * 0.09)), im = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }), keys.length * 2), RED = new THREE.Color('#dc2626'), BLK = new THREE.Color('#111827'); let n = 0;
    keys.forEach(k => { const L = by[k]; [[L[0], RED], [L[L.length - 1], BLK]].forEach(([x, c]) => { M4.compose(x.p.clone().addScaledVector(up.clone().applyQuaternion(x.q), 0.12), x.q, new THREE.Vector3(1, 1, 1)); im.setMatrixAt(n, M4); im.setColorAt(n++, c); }); });
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); im.userData.noPick = 1; im.renderOrder = 4; root.add(im); }
  if (!plant && keys.length <= 200) keys.forEach(k => { const L = by[k]; [[L[0], 'S' + (+k + 1) + ' +'], [L[L.length - 1], 'S' + (+k + 1) + ' −']].forEach(([x, t]) => { const l = label(t); l.scale.multiplyScalar(0.28); l.position.copy(x.p).add(new THREE.Vector3(0, 0.35, 0)); root.add(l); }); }); }

/* utility plant: roads, trenches (DC/LV brown, MV dark red), combiner boxes, inverter/MV stations, main 33 kV switchgear and the grid end */
function drawUtility(root, T, Y, R) { const v3 = (p, y) => new THREE.Vector3(p[0], y, -p[1]), M = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 });
  const box = (p, y, w, h, d, col, rot) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof col === 'string' ? M(col) : col); m.position.copy(v3(p, y + h / 2)); m.rotation.y = rot || 0; m.castShadow = m.receiveShadow = true; m.userData.noPick = 1; root.add(m); return m; };
  const tag = (t, p, y, k) => { const l = label(t); l.scale.multiplyScalar(k || 0.6); l.position.copy(v3(p, y)); root.add(l); };
  const strip = (a, b, w, y, mat) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) return; const m = new THREE.Mesh(new THREE.BoxGeometry(L, 0.04, w), mat); m.position.copy(v3([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], y)); m.rotation.y = Math.atan2(b[1] - a[1], b[0] - a[0]); m.receiveShadow = true; m.userData.noPick = 1; root.add(m); };
  const F = Y.F, P = R.pts || [], A = T.frameA;
  // roads: gravel bands across the rows, kept inside the land
  const gravel = M('#cbb994'); (Y.roads || []).forEach(rd => { const u = (rd[0] + rd[1]) / 2, w = rd[1] - rd[0], [v0, v1] = Y.vSpan || [-50, 50]; for (let v = v0; v < v1; v += 3) { const a = RF.toW(F, u, v), b = RF.toW(F, u, Math.min(v1, v + 3)), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (RF.inside(P, m[0], m[1])) strip(a, b, w, 0.0, gravel); } });
  if ((Y.roads || []).length) { const rd = Y.roads[0], [v0, v1] = Y.vSpan || [0, 0]; tag('🛣 ممر صيانة ' + Math.round((rd[1] - rd[0]) * 10) / 10 + ' m', RF.toW(F, (rd[0] + rd[1]) / 2, (v0 + v1) / 2), 2.2, 0.8); }
  const dcM = M('#8b5a2b'), mvM = M('#7f1d1d'); T.segs.forEach(sg => strip(sg.a, sg.b, sg.k === 'mv' ? 1.0 : 0.6, 0.03, sg.k === 'mv' ? mvM : dcM));
  // combiner boxes on a post in the corridor behind their row
  /* many equal boxes in one draw call (a plant has hundreds of inverters / combiners), each at a point of the plant, moved du along the row, dv up the field, h over the ground */
  const RQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), A), many = (ps, du, dv, y, w, h, d, mat) => { if (!ps.length) return; const im = new THREE.InstancedMesh(new THREE.BoxGeometry(w, h, d), typeof mat === 'string' ? M(mat) : mat, ps.length), M4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    ps.forEach((p, i) => { const q = [p[0] + F.u[0] * du + F.f[0] * dv, p[1] + F.u[1] * du + F.f[1] * dv]; M4.compose(v3(q, y + h / 2), RQ, one); im.setMatrixAt(i, M4); }); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.userData.noPick = 1; root.add(im); return im; };
  const glass = (c, o) => new THREE.MeshStandardMaterial({ color: c, transparent: true, opacity: o || 0.32, depthWrite: false, roughness: 0.4 }), cP = T.cbs.map(c => c.p), dcA = (T.dcBus || {}).bus, busA = dcA ? ' · قضبان ' + dcA + ' A' : '';
  /* from far: the box with its + and − bars. Close up the same box opens with every fuse, bar, switch and wire (components/elec3d.js), built when the camera comes near (lodTick) */
  const far = [many(cP, 0, 0, 0, 0.08, 0.7, 0.08, '#78716c'), many(cP, 0, 0.13, 0.7, 1.0, 0.86, 0.03, '#9ca3af'), many(cP, 0, 0, 1.44, 0.86, 0.05, 0.05, BAR['+']), many(cP, 0, 0, 1.2, 0.86, 0.05, 0.05, BAR['-']), many(cP, 0, 0, 0.7, 1.0, 0.86, 0.28, glass('#fde047', 0.4))].filter(Boolean), LOD = [];
  T.cbs.forEach((c, i) => { if (!c.box) return; const eq = T.net && T.net.eq.find(e => e.id === 'CB' + c.id); LOD.push({ p: v3(c.p, 1), r: 32, rl: 5, rin: 2.6, id: 'CB' + c.id, far: on => { const z = new THREE.Matrix4().makeScale(0, 0, 0); far.forEach(im => { const K0 = im.userData.m0 || (im.userData.m0 = im.instanceMatrix.array.slice()); im.setMatrixAt(i, on ? new THREE.Matrix4().fromArray(K0, i * 16) : z); im.instanceMatrix.needsUpdate = true; }); },
    build: (K, tag) => { const B = combinerBox(K, frame(v3(c.p, 0), A), Object.assign({ lines: eq ? eq.lines : null }, c.box), { tag }), n = B.ins.length, step = Math.min(0.1, 0.8 / Math.max(1, n)); // the string cables rise from the ground (where drawNet ends them) to their own glands
      B.ins.forEach((q, k) => { const off = (k - (n - 1) / 2) * step, g = v3([c.p[0] + F.u[0] * off, c.p[1] + F.u[1] * off], 0.18); q.forEach((e, j) => K.wire(new THREE.Matrix4(), [[g.x, g.y, g.z], [g.x, 0.42 + 0.004 * k, g.z], [e.x, 0.42 + 0.004 * k, e.z], [e.x, e.y, e.z]], 0.005, j ? BAR['-'] : BAR['+'])); });
      B.outs.forEach((e, k) => K.wire(new THREE.Matrix4(), [[e.x, e.y, e.z], [e.x, 0.14, e.z]], 0.03, '#57534e', { title: 'مواسير الخرج ' + (k + 1), lines: ['زوج + و − بماسورة لحاله لحد الخندق'] })); return B; } }); });
 if (T.cbs.length <= 80) T.cbs.forEach(c => tag('📦 CB' + c.id + ' · ' + c.n + ' str' + busA, c.p, 2.2, 0.7)); else if (T.cbs[0]) tag('صندوق تجميع (Combiner) · ' + T.cbs[0].n + ' string' + busA, T.cbs[0].p, 2.2, 0.5);
  if (T.U.topo !== 'central') { const iP = T.invs.map(x => x.p); many(iP, 0, 0, 0.92, 0.7, 0.62, 0.35, '#f8fafc'); /* the inverter; under it its DC input box with the + and − bars (one pair per MPPT) */
    many(iP, 0, 0.15, 0.5, 0.7, 0.42, 0.03, '#9ca3af'); many(iP, 0, 0, 0.77, 0.58, 0.035, 0.05, BAR['+']); many(iP, 0, 0, 0.62, 0.58, 0.035, 0.05, BAR['-']); many(iP, 0, 0, 0.5, 0.7, 0.42, 0.35, glass('#fdba74')); if (iP[0]) tag('📦 صندوق DC تحت كل انفيرتر' + busA, iP[0], 2.4, 0.5);
    if (T.bat && !T.bat.pcs) { many(iP, 1.75, 0, 0.1, 1.8, 1.6, 0.85, '#334155'); many(iP, 0.62, 0.1, 0.5, 0.36, 0.6, 0.03, '#9ca3af'); many(iP, 0.62, 0, 0.9, 0.28, 0.035, 0.05, BAR['+']); many(iP, 0.62, 0, 0.7, 0.28, 0.035, 0.05, BAR['-']); many(iP, 0.62, 0, 0.5, 0.36, 0.6, 0.28, glass('#c4b5fd'));
      if (iP[0]) tag('🔋 بطاريات ≈ ' + Math.round(T.bat.perInv * 10) / 10 + ' لكل انفيرتر · صندوق تجميع ' + T.bat.bus + ' A', [iP[0][0] + F.u[0] * 1.7, iP[0][1] + F.u[1] * 1.7], 3.3, 0.5); } }
  // inverter / MV stations on a concrete pad, fenced: central → inverter container + transformer + RMU; string inverters → LV AC panel + transformer + RMU
  const SP = T.spec || {}, at = (p, du, dv) => [p[0] + F.u[0] * du + F.f[0] * dv, p[1] + F.u[1] * du + F.f[1] * dv], fenceM = M('#9ca3af'), oilM = M('#64748b'), finM = M('#94a3b8');
  /* the AC collection board of a station, opened: outgoing breakers on top, L1 L2 L3 (N) and PE bars across the panel */
  const acBoard = (p, y, w, h, d, along) => { const g0 = (a1, b1) => along ? at(p, a1, b1) : at(p, b1, a1), bx = (a1, b1, yy, ww, hh, dd, m) => box(g0(a1, b1), yy, along ? ww : dd, hh, along ? dd : ww, m, A), ks = /^TN/.test((T.lvb || {}).earth || '') ? ['L1', 'L2', 'L3', 'N'] : ['L1', 'L2', 'L3'];
    bx(0, d / 2 - 0.02, y, w, h, 0.04, '#94a3b8'); ks.forEach((k, i) => bx(0, 0, y + h * (0.62 - i * 0.11), w * 0.88, 0.09, 0.07, BAR[k])); bx(0, 0, y + h * 0.1, w * 0.88, 0.07, 0.06, BAR.PE); for (let i = 0; i < 6; i++) bx(-w * 0.37 + i * w * 0.148, 0, y + h * 0.76, w * 0.1, h * 0.13, 0.16, '#334155'); bx(0, 0, y, w, h, d, glass('#cbd5e1')); };
  const lvTxt = 'لوحة تجميع AC (LV)' + (T.lvb ? ' · قضبان ' + T.lvb.busT + '' : '');
  const fence = (p, hu, hv) => [[-hu, -hv, hu, -hv], [hu, -hv, hu, hv], [hu, hv, -hu, hv], [-hu, hv, -hu, -hv]].forEach(([a1, b1, a2, b2]) => { strip(at(p, a1, b1), at(p, a2, b2), 0.05, 0.9, fenceM); strip(at(p, a1, b1), at(p, a2, b2), 0.05, 1.8, fenceM); });
  const trafo = (p, kva, ar) => { const AT = ar == null ? A : ar, tu = [Math.cos(AT), Math.sin(AT)], at = (p, du, dv) => [p[0] + tu[0] * du + tu[1] * dv, p[1] + tu[1] * du - tu[0] * dv], k = Math.cbrt(Math.max(0.3, kva / 2500)), w = 2.2 * k, d = 1.5 * k, h = 2.0 * k; box(p, 0.2, w, h, d, oilM, AT);
    for (let i = 0; i < 6; i++) { const du = -w / 2 + 0.25 + i * (w - 0.5) / 5; [-1, 1].forEach(sg => box(at(p, du, sg * (d / 2 + 0.22)), 0.35, 0.06, h * 0.8, 0.4, finM, AT)); } // radiator fins on both sides
    [-0.5, 0, 0.5].forEach(du => { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.55, 10), M('#a16207')); c.position.copy(v3(at(p, du * w * 0.8, -d * 0.2), 0.2 + h + 0.27)); c.userData.noPick = 1; root.add(c); }); // MV bushings
    const cs = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, w * 0.7, 14), oilM); cs.rotation.z = Math.PI / 2; cs.rotation.y = AT; cs.position.copy(v3(at(p, 0, d * 0.3), 0.2 + h + 0.45)); cs.userData.noPick = 1; root.add(cs); }; // conservator
  const central = T.U.topo === 'central';
  T.blocks.forEach(b => { const p = b.p, rm = (T.rooms || []).find(r => r.b === b.b);
    if (rm) { /* the electrical room: the container(s) with the inverters inside; along the road when the station stands on one. Opened (elec3d stationRoom) when the camera comes near */
      const rot = !!rm.rot, at2 = (s1, t1) => rot ? at(p, t1, s1) : at(p, s1, t1), AR = rot ? A - Math.PI / 2 : A, s0 = Math.min(...rm.conts.map(c => c.s - c.len / 2)) - 1.6, s1 = Math.max(6.4, ...rm.conts.map(c => c.s + c.len / 2 + 0.8)), hv = Math.max(rm.dep / 2 + 0.6, 1.8), pc = at2((s0 + s1) / 2, 0);
      box(pc, 0, s1 - s0, 0.2, 2 * hv, M('#d6d3d1'), AR); const cw = (a1, b1, a2, b2) => [0.9, 1.8].forEach(y => strip(at2(a1, b1), at2(a2, b2), 0.05, y, fenceM)), fh = hv + (rot ? 0 : 0.6); cw(s0, -fh, s1, -fh); cw(s0, fh, s1, fh); cw(s1, -fh, s1, fh); cw(s0, -fh, s0, -0.8); cw(s0, 0.8, s0, fh); // the gate faces the container door
      const fg = rm.conts.map(c => box(at2(c.s, 0), 0.55, c.len, 2.9, rm.dep, '#d6c7a1', AR));
      LOD.push({ p: v3(at2(rm.conts[0].s, 0), 1.5), r: rm.conts[0].len * 2.2 + 25, rl: 24, rin: rm.conts[0].len / 2 + 1, id: 'ST' + (b.b + 1), far: on => fg.forEach(m => { m.visible = on; }), build: (K, tag) => stationRoom(K, T, rm, A, { y: 0.55, tag }) });
      trafo(at2(1.7, 0), T.trKVA, AR); box(at2(5.2, 0), 0.2, 1.5, 1.9, 0.9, '#cbd5e1', AR);
      if (T.bat && T.bat.pcs) { /* off-grid plant: battery containers and their converters (PCS) in line behind the electrical room, on its AC board */ const nC = T.bat.n / Math.max(1, T.nB), k = Math.floor((b.b + 1) * nC + 1e-9) - Math.floor(b.b * nC + 1e-9), nP = Math.round((b.b + 1) * T.bat.pcs.n / T.nB) - Math.round(b.b * T.bat.pcs.n / T.nB), sP = s0 - 2, sB = sP - Math.ceil(nP / 4) * 1.4 - 1.6;
        for (let i = 0; i < nP; i++) box(at2(sP - Math.floor(i / 4) * 1.4, (i % 4 - 1.5) * 1.2), 0.3, 0.9, 1.1, 0.5, '#0f766e', AR); for (let i = 0; i < k; i++) box(at2(sB - i * 3.2, 0), 0.2, 2.44, 2.9, 6.06, '#e2e8f0', AR);
        if (k || nP) tag('🔋 ' + (k ? k + ' حاوية بطاريات · ' : '') + nP + ' محوّل PCS × ' + T.bat.pcs.kW + ' kW', at2(sB, 0), 4.2, 0.6); }
      else if (T.bat) { const q = at2(s0 - 5, 0); box(q, 0.1, 2.4, 2.6, 6, '#334155', rot ? A : A + Math.PI / 2); tag('🔋 حاوية بطاريات · صندوق تجميع DC ' + T.bat.bus + ' A', q, 3.6, 0.6); }
      tag('🏠 غرفة الكهرباء ' + (b.b + 1) + ' · ' + rm.inv.length + ' انفيرتر · ' + (rm.txt || ''), at2(rm.conts[0].s, 0), 4.6, 0.8); }
    else { box(p, 0, 15, 0.2, 7, M('#d6d3d1'), A); fence(p, 7.6, 3.6); acBoard(at(p, -4.2, 0), 0.2, 2.4, 2.2, 0.8, true); tag(lvTxt, at(p, -4.2, 0), 3.2, 0.5); }
    if (!rm) { trafo(at(p, 1.2, 0), T.trKVA); box(at(p, 5.2, 0), 0.2, 1.5, 1.9, 0.9, '#cbd5e1', A); } // RMU
    if (!rm && T.bat && T.bat.pcs) { /* off-grid plant: containers and their converters beside the station, on its AC board */ const nC = T.bat.n / Math.max(1, T.nB), k = Math.floor((b.b + 1) * nC + 1e-9) - Math.floor(b.b * nC + 1e-9), nP = Math.round((b.b + 1) * T.bat.pcs.n / T.nB) - Math.round(b.b * T.bat.pcs.n / T.nB);
      for (let i = 0; i < k; i++) box(at(p, i * 3.4 - (k - 1) * 1.7, 10), 0.2, 2.44, 2.9, 6.06, '#e2e8f0', A); for (let i = 0; i < nP; i++) box(at(p, i * 1.2 - (nP - 1) * 0.6, 5.4), 0.4, 0.9, 1.1, 0.5, '#0f766e', A);
      if (k || nP) tag('🔋 ' + (k ? k + ' حاوية بطاريات · ' : '') + nP + ' محوّل PCS × ' + T.bat.pcs.kW + ' kW', at(p, 0, 9), 4.2, 0.6); }
    tag('⚡ محطة ' + (b.b + 1) + ' · ' + b.nInv + ' انفيرتر · ' + T.trKVA + ' kVA', p, 6.2, 1.3); });
  if (T.blocks[0] && SP.tr) { const c = card('محطة المحول (كل محطة من ' + T.blocks.length + ')', [
      (central ? T.perB + ' انفيرتر بغرفة الكهرباء (Combiner ← كابل DC ← مدخل DC بالانفيرتر)' : b0inv(T)) + ' · خرج ' + SP.inv.V + ' V AC · ' + Math.round(SP.inv.Iac) + ' A لكل انفيرتر',
      'محول ' + SP.tr.kVA + ' kVA · ' + SP.tr.ratio + ' · ' + SP.tr.vg + ' · Uk ' + SP.tr.zk + '%',
      'تبريد ' + SP.tr.cool + ' · ' + SP.tr.tap, 'تيار LV ' + Math.round(SP.tr.Ilv) + ' A · قاطع ACB · عزل ' + SP.tr.ins,
      'RMU 36 kV · 630 A · 25 kA/3s · CCV (قاطع vacuum للمحول)', 'حرارة تصميم 50°C · ' + SP.tr.std]); c.position.copy(v3(T.blocks[0].p, 14)); root.add(c); }
  if (T.pocOff) return LOD; /* execution view: the main switchgear and the grid connection are not built yet */
  // main 33 kV switchgear (e-house) at the grid end, and the grid connection
  const pc = T.poc, od = T.pocOut || [-1, 0], ot = (p, k, s) => [p[0] + od[0] * k - od[1] * s, p[1] + od[1] * k + od[0] * s]; // outward from the field: kiosk, poles, cards
  box(pc, 0, 16, 0.2, 7, M('#d6d3d1'), A); box(pc, 0.2, 12, 3.4, 4, '#e2e8f0', A); box(pc, 3.6, 12.3, 0.12, 4.3, '#94a3b8', A); fence(pc, 8.5, 4); tag('🏭 لوحة MV الرئيسية ' + T.U.mvKV + ' kV · ' + T.feeders.length + ' خط', pc, 6, 1.4);
  if (SP.sw) { const c = card('لوحة الـ 33 kV الرئيسية (Main switchgear)', [SP.sw.type, SP.sw.V + ' kV · عزل ' + SP.sw.bil + ' · قضبان ' + SP.sw.bus + ' A · ' + SP.sw.Ik + ' kA/3s', SP.sw.panels, (T.off ? 'الحماية: ' : 'حماية الربط: ') + SP.sw.prot, SP.sw.std]); c.position.copy(v3(ot(pc, 4, 0), 14)); root.add(c); }
  if (T.off) { /* no utility: the site's own step-down transformer and its LV board */
    trafo(ot(pc, 12, 0), Math.min(6300, T.kWac)); tag('محول الأحمال ' + T.U.mvKV + '/0.4 kV', ot(pc, 12, 0), 4.6, 0.8); acBoard(ot(pc, 16, 0), 0.2, 2.4, 2.2, 0.8, true); tag('📍 لوحة أحمال المشروع · منفصل عن الشبكة', ot(pc, 16, 0), 3.4, 0.9);
    const c = card('تغذية أحمال المشروع', [SP.grid.txt, SP.grid.meter]); c.position.copy(v3(ot(pc, 30, 0), 16)); root.add(c); }
  else if (T.grid === 'hv132') { const off = (du, dv) => ot(pc, dv, du);
    [-6, 6].forEach(du => { const p = off(du, 14); trafo(p, 20000); tag('محول 33/132 kV · ' + T.exp.tr + ' MVA', p, 6, 0.55); });
    [[-14, 6, 14, 6], [14, 6, 14, 24], [14, 24, -14, 24], [-14, 24, -14, 6]].forEach(([a1, b1, a2, b2]) => strip(off(a1, b1), off(a2, b2), 0.06, 1.0, fenceM));
    tag('🔌 خط 132 kV لـ NEPCO · ' + T.U.pocKm + ' km', off(0, 30), 7, 0.8); }
  else { // metering kiosk, cable riser and the first spans of the 33 kV line toward the NEPCO substation
    box(ot(pc, 11, 3), 0.2, 2.2, 2.2, 1.2, '#fef3c7', A); tag('📟 عداد الربط 33 kV', ot(pc, 11, 3), 3.4, 0.6);
    const pole = M('#a8a29e'), wires = [], n = 4;
    for (let i = 0; i < n; i++) { const p = ot(pc, 16 + i * 30, 0), m = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 12, 10), pole); m.position.copy(v3(p, 6)); m.userData.noPick = 1; root.add(m);
      box(p, 11.2, 0.15, 0.15, 3.2, '#57534e', Math.atan2(od[1], od[0])); [-1.3, 0, 1.3].forEach(dv => { const q = ot(p, 0, dv); box(q, 11.35, 0.12, 0.35, 0.12, '#e7e5e4'); if (i) { const r = ot(ot(pc, 16 + (i - 1) * 30, 0), 0, dv); wires.push(v3(r, 11.7), v3(q, 11.7)); } }); }
    if (wires.length) { const g = new THREE.BufferGeometry().setFromPoints(wires), ls = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#1f2937' })); ls.userData.noPick = 1; root.add(ls); }
    tag('🔌 ' + (T.exp.n || 1) + ' خط 33 kV لمحطة NEPCO · ' + T.U.pocKm + ' km', ot(pc, 16 + (n - 1) * 30, 0), 14, 0.9);
    if (SP.grid) { const c = card('الربط مع شركة الكهرباء', [SP.grid.txt, SP.grid.A ? 'كابل/خط Al ' + SP.grid.A + ' mm² · ' + T.U.mvKV + ' kV' : T.U.mvKV + ' kV', SP.grid.meter || '', 'دراسة الربط النهائية من NEPCO / شركة التوزيع']); c.position.copy(v3(ot(pc, 60, 0), 22)); root.add(c); } }
  return LOD; }
const b0inv = T => T.nInv + ' انفيرتر string على الطاولات';

/* the detailed boxes and containers are built only when the camera comes near them (a plant has hundreds): the nearest one per call, all of them for a picture */
function lodTick(S, all) { const L = S.lod; if (!L || !L.length) return; const near = x => S.cam.position.distanceTo(x.p) / x.r;
  L.forEach(x => { if (x.lab) x.lab.visible = near(x) * x.r < x.rl; }); // the names of the parts, only from close
  /* inside a container (or right at an open box) the plant's own labels would show through its walls: they wait until the camera is out again */
  const inn = L.some(x => x.done && x.rin && S.cam.position.distanceTo(x.p) < x.rin && S.cam.position.y < 3.2); if (inn !== !!S.inn) { S.inn = inn; S.root.children.forEach(o => { if (o.isSprite) o.visible = !inn; }); }
  /* an opened box the camera has left (a bit further than where it opens) goes back to its simple shape, so a long tour doesn't pile up detail; it stays built for the next visit */
  L.forEach(x => { if (x.g) lodShow(S, x, near(x) < (x.g.visible ? 1.25 : 1)); });
  for (;;) { let best = null, bd = 1; L.forEach(x => { if (x.done) return; const d = near(x); if (d < bd) { bd = d; best = x; } }); if (!best) return; lodBuild(S, best); if (!all) return; } }
function lodShow(S, x, on) { if (x.g.visible === on) return; x.g.visible = on; x.far(!on); S.kits = on ? S.kits.concat(x.kits) : S.kits.filter(k => !x.kits.includes(k)); }
/* opens one box / container; returns its inside points (paths of the energy, where to stand to see it) */
function lodBuild(S, x) { if (!x) return null; if (x.done) { if (x.g) lodShow(S, x, true); return S.inner[x.id] || null; } x.done = true;
  const g = new THREE.Group(), lb = new THREE.Group(); g.userData.noPick = 1; g.add(lb); const K = kit(g), tag = (t, q, k) => { const l = label(t); l.scale.multiplyScalar(k); l.position.copy(q); l.userData.noPick = 1; lb.add(l); };
  try { S.inner[x.id] = x.build(K, tag); x.kits = K.flush(); S.kits.push(...x.kits); S.root.add(g); x.g = g; x.lab = lb; lb.visible = S.cam.position.distanceTo(x.p) < x.rl; x.far(false); } catch (e) { console.warn('3D detail ' + x.id, e); } return S.inner[x.id] || null; }
/* the trace inside a box: the string's own way through the combiner (fuse → bar → switch → output), or through the container (DC cabinet → inverter → tray → LV board); the camera stands in front of it */
function traceIn(S, g, ids, ks, colS, FP) { const N = S.net.N, q = N.eq.find(e => e.id === ids[0]); if (!q || !S.lod || (q.k !== 'cb' && q.k !== 'inv')) return false;
  const way = (P, r, col) => { const m = new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true, opacity: 0.9 }); for (let j = 1; j < P.length; j++) { const d = P[j].distanceTo(P[j - 1]); if (d < 1e-3) continue; const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d + r, 8), m); t.position.copy(P[j]).add(P[j - 1]).multiplyScalar(0.5); t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), P[j].clone().sub(P[j - 1]).normalize()); t.renderOrder = 4; g.add(t); }
    const c = [0]; for (let j = 1; j < P.length; j++) c.push(c[j - 1] + P[j].distanceTo(P[j - 1])); FP.push({ v: P, c, L: c[c.length - 1] }); };
  const B = lodBuild(S, S.lod.find(x => x.id === (q.k === 'cb' ? q.id : 'ST' + (q.b + 1)))), I = q.k === 'cb' ? B : B && B.inv && B.inv[q.id]; if (!I || !I.view) return false;
  if (q.k === 'cb') ks.forEach(k => { if (I.paths[k]) way(I.paths[k], 0.007, colS(k)); }); else { way(I.pathDC, 0.02, '#facc15'); way(I.pathAC, 0.03, '#60a5fa'); }
  S.ctr.target.copy(q.k === 'cb' ? I.c : I.look); S.cam.position.copy(I.view); S.ctr.update(); lodTick(S); return true; }
/* a click on a part inside an opened box or container: its own card, with a yellow frame round it. Only from close, so far clicks still open the block / table */
function kitPick(S, xy) { if (!S.kits || !S.kits.length) return false; S.ray.setFromCamera(xy, S.cam); const h = kitHit(S.ray, S.kits); if (!h || h.d > 28) return false;
  if (S.net) { const f = S.ray.intersectObjects(S.net.objs.filter(o => o.userData.tab || o.userData.strF), false)[0]; if (f && f.distance < h.d) return false; } // a table in front of it wins
  const g = hlStart(S), e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.06, 1.06, 1.06)), new THREE.LineBasicMaterial({ color: '#facc15', depthTest: false })); e.renderOrder = 9; e.applyMatrix4(h.m); g.add(e);
  S.cb.onInfo && S.cb.onInfo({ col: '#0f172a', title: h.card.title, lines: h.card.lines || [] }); return true; }

/* ---------- the cable network (utility plant): every cable on its own route, every device clickable ---------- */
const NETW = { str: 0.06, dcm: 0.25, lv: 0.25, mv: 0.45 }, NETC = { str: '#f97316', dcm: '#dc2626', lv: '#2563eb', mv: '#7c3aed' }, NETY = { str: 0.18, dcm: 0.12, lv: 0.1, mv: 0.14 }, NETN = { str: 'كابل String (DC)', dcm: 'كابل DC رئيسي', lv: 'كابل AC (LV)', mv: 'كابل MV' };
function drawNet(root, T, zone) { const N = T.net, all = zone === 'all' || zone == null, out = { N, objs: [], all };
  const use = N.cables.map((c, i) => [c, i]).filter(([c]) => all || c.k === 'mv' || c.b === +zone);
  Object.keys(NETC).forEach(k => { const L = use.filter(([c]) => c.k === k); if (!L.length) return; const pos = [], seg = [];
    L.forEach(([c, i]) => { for (let j = 1; j < c.pts.length; j++) { const a = c.pts[j - 1], b = c.pts[j]; pos.push(a[0], NETY[k], -a[1], b[0], NETY[k], -b[1]); seg.push(i); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeBoundingSphere();
    const ls = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: NETC[k], transparent: true, opacity: k === 'str' ? 0.85 : 1 })); ls.userData.seg = seg; ls.userData.op0 = k === 'str' ? 0.85 : 1; ls.userData.noPick = 1; root.add(ls); out.objs.push(ls);
    /* a flat band under each line so the route reads from far away (lines are 1 px in WebGL) */
    const w = NETW[k] / 2, rp = []; for (let j = 0; j < pos.length; j += 6) { const ax = pos[j], az = pos[j + 2], bx = pos[j + 3], bz = pos[j + 5], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, nx = -dz / l * w, nz = dx / l * w, y = NETY[k] - 0.02;
      rp.push(ax + nx, y, az + nz, bx + nx, y, bz + nz, bx - nx, y, bz - nz, ax + nx, y, az + nz, bx - nx, y, bz - nz, ax - nx, y, az - nz); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); const rb = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: NETC[k], side: THREE.DoubleSide, transparent: true, opacity: 0.8 })); rb.userData.noPick = 1; root.add(rb); (out.bands = out.bands || []).push(rb); });
  const prox = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), SZ = { inv: [1.4, 1.2, 0.8], cb: [1.2, 1.4, 0.8], st: [16, 4, 8], msw: [17, 5, 8] };
  N.eq.forEach((q, i) => { if (!all && q.b !== +zone && q.k !== 'msw') return; const z = SZ[q.k] || [2, 2, 2], m = new THREE.Mesh(new THREE.BoxGeometry(z[0], z[1], z[2]), prox); m.position.set(q.p[0], z[1] / 2, -q.p[1]); m.rotation.y = q.a || 0; m.userData.eq = i; m.userData.noPick = 1; root.add(m); out.objs.push(m); });
  /* each string's protection point where its cable lands, under the inverter / in the combiner: orange = fuse holder (+ and −), green = MPPT input with no fuse */
  const fh = (N.fh || []).map((f, i) => [f, i]).filter(([f]) => !all && f.b === +zone), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V1 = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  if (fh.length) { const need = N.fhC && N.fhC.need, im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.045, 0.12, 0.07), new THREE.MeshBasicMaterial({ color: need ? '#ea580c' : '#16a34a' }), fh.length);
    fh.forEach(([f], i) => { Q.setFromAxisAngle(up, (N.eq[0] && N.eq[0].a) || 0); M4.compose(new THREE.Vector3(f.p[0], 0.3, -f.p[1]), Q, V1); im.setMatrixAt(i, M4); });
    im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.userData.fh = fh.map(x => x[1]); im.userData.noPick = 1; root.add(im); out.objs.push(im); }
  /* the tables as click targets (invisible), with their build-order label when one block is shown */
  /* the whole plant: every block outlined with its number, a click opens it */
  if (all && (N.tabs || []).length) { const byB = {}; N.tabs.forEach(t => (byB[t.b] = byB[t.b] || []).push(t)); const a = N.tabs[0].a || 0, ca = Math.cos(a), sa = Math.sin(a), bl = [];
    Object.keys(byB).map(Number).sort((x, y) => x - y).forEach(b => { const T = byB[b]; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; T.forEach(t => { const u = t.p[0] * ca + t.p[1] * sa, v = -t.p[0] * sa + t.p[1] * ca; u0 = Math.min(u0, u - t.len / 2); u1 = Math.max(u1, u + t.len / 2); v0 = Math.min(v0, v - t.D); v1 = Math.max(v1, v + t.D); });
      u0 -= 1.5; u1 += 1.5; v0 -= 1.5; v1 += 1.5; const W = (u, v) => [u * ca - v * sa, u * sa + v * ca], cs = [W(u0, v0), W(u1, v0), W(u1, v1), W(u0, v1)], col = ['#0ea5e9', '#f59e0b', '#10b981', '#e11d48', '#8b5cf6', '#14b8a6'][b % 6];
      (out.blkR = out.blkR || {})[b] = cs; const lg = new THREE.BufferGeometry().setFromPoints(cs.concat([cs[0]]).map(p => new THREE.Vector3(p[0], 0.6, -p[1]))), ll = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: col })); ll.userData.noPick = 1; root.add(ll);
      const st2 = (A, B) => { const L = Math.hypot(B[0] - A[0], B[1] - A[1]), m = new THREE.Mesh(new THREE.BoxGeometry(L, 0.08, 0.8), new THREE.MeshBasicMaterial({ color: col })); m.position.set((A[0] + B[0]) / 2, 0.55, -(A[1] + B[1]) / 2); m.rotation.y = Math.atan2(B[1] - A[1], B[0] - A[0]); m.userData.noPick = 1; root.add(m); }; cs.forEach((p, i) => st2(p, cs[(i + 1) % 4]));
      const c = W((u0 + u1) / 2, (v0 + v1) / 2), l = label('بلوك ' + (b + 1) + ' · ' + T.length + ' طاولة'); l.scale.multiplyScalar(Math.max(2, Math.min(6, (u1 - u0) / 18))); l.position.set(c[0], 12, -c[1]); l.userData.noPick = 1; root.add(l);
      const pm = new THREE.Mesh(new THREE.BoxGeometry(u1 - u0, 0.5, v1 - v0), prox); pm.position.set(c[0], 0.3, -c[1]); pm.rotation.y = a; pm.userData.blk = [b]; pm.userData.noPick = 1; root.add(pm); bl.push(pm); });
    out.objs.push(...bl); }
  /* each table framed (white edge round the modules), so the tables read one by one; from far (whole plant) only the frames */
  { const ft = (N.tabs || []).filter(t => t.rc && (all || t.b === +zone)), fpos = []; ft.forEach(t => { const P = t.rc.map(p => [p[0], p[2] + 0.08, -p[1]]); for (let j = 0; j < 4; j++) { const a = P[j], b = P[(j + 1) % 4]; fpos.push(a[0], a[1], a[2], b[0], b[1], b[2]); } });
    if (fpos.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3)); const ls = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: all ? '#f8fafc' : '#ffffff', transparent: true, opacity: all ? 0.55 : 1 })); ls.userData.noPick = 1; root.add(ls); }
    if (!all) { const w = 0.07, bp = []; ft.forEach(t => { const P = t.rc.map(p => new THREE.Vector3(p[0], p[2] + 0.09, -p[1])); for (let j = 0; j < 4; j++) { const a = P[j], b = P[(j + 1) % 4], d = b.clone().sub(a), n = new THREE.Vector3(-d.z, 0, d.x).normalize().multiplyScalar(w), q = [a.clone().add(n), b.clone().add(n), b.clone().sub(n), a.clone().sub(n)]; [0, 1, 2, 0, 2, 3].forEach(i => bp.push(q[i].x, q[i].y, q[i].z)); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide })); m.userData.noPick = 1; root.add(m); } }
  const tb = (N.tabs || []).filter(t => !all && t.b === +zone);
  if (tb.length) { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), prox, tb.length); tb.forEach((t, i) => { Q.setFromAxisAngle(up, t.a || 0); M4.compose(new THREE.Vector3(t.p[0], t.h / 2, -t.p[1]), Q, new THREE.Vector3(t.len, t.h, t.D)); im.setMatrixAt(i, M4); });
    im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.userData.tab = tb; im.userData.noPick = 1; root.add(im); out.objs.push(im);
    /* every string of the block: 🔴 start (+) and ⚫ end (−) where its cable leaves the table, its name over the middle */
    const ss = []; tb.forEach(t => (t.ss || []).forEach(z => { const c = N.cables.find(q => q.k === 'str' && q.id === 'S' + z[0]); if (c && c.se) ss.push([z[0], c.se, t.h]); }));
    if (ss.length) { const sm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }), ss.length * 2), RED = new THREE.Color('#dc2626'), BLK = new THREE.Color('#111827'); let n = 0;
      ss.forEach(([, se, h]) => se.forEach((p, i) => { M4.compose(new THREE.Vector3(p[0], h + 0.25, -p[1]), Q.identity(), V1); sm.setMatrixAt(n, M4); sm.setColorAt(n++, i ? BLK : RED); }));
      sm.instanceMatrix.needsUpdate = true; if (sm.instanceColor) sm.instanceColor.needsUpdate = true; sm.computeBoundingSphere(); sm.userData.noPick = 1; root.add(sm);
      if (ss.length <= 600) ss.forEach(([k, se, h]) => { const l = label('S' + k + '  + → −'); l.scale.multiplyScalar(0.8); l.position.set((se[0][0] + se[1][0]) / 2, h + 0.75, -(se[0][1] + se[1][1]) / 2); l.userData.noPick = 1; root.add(l); }); }
    /* every string as its own framed area on its table (alternating colours along the table), so a table reads as "T07 = S19 + S20 + S21" */
    const SC = ['#f59e0b', '#0ea5e9', '#22c55e', '#e11d48', '#a855f7', '#14b8a6'].map(c => new THREE.Color(c)), fp = [], fc = [], sk = [], ol = [];
    tb.forEach(t => (t.ss || []).forEach((z, i) => { const c = N.cables.find(q => q.k === 'str' && q.id === 'S' + z[0]); if (!c || !c.rc) return; const col = SC[i % SC.length];
      c.rc.forEach(r => { const P = r.map(p => [p[0], p[2] + 0.05, -p[1]]); [0, 1, 2, 0, 2, 3].forEach(j => { fp.push(...P[j]); fc.push(col.r, col.g, col.b); }); sk.push(z[0]); sk.push(z[0]);
        for (let j = 0; j < 4; j++) { const a = P[j], b = P[(j + 1) % 4]; ol.push(a[0], a[1] + 0.02, a[2], b[0], b[1] + 0.02, b[2]); } }); }));
    if (fp.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3)); g.computeBoundingSphere();
      const fm = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); fm.userData.strF = sk; fm.userData.noPick = 1; fm.renderOrder = 2; root.add(fm); out.objs.push(fm); out.strMesh = fm;
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(ol, 3)); const ls = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#0f172a' })); ls.userData.noPick = 1; root.add(ls); }
    if (!all) tb.forEach(t => { const l = label('T' + String(t.n).padStart(2, '0')); l.scale.multiplyScalar(Math.max(0.5, Math.min(1.2, t.len / 14))); l.position.set(t.p[0], t.h + 0.9, -t.p[1]); l.userData.noPick = 1; root.add(l); }); }
  /* power-flow arrows on the cables (the whole plant: DC mains / AC / MV; one block: its strings too) */
  /* the strings' own arrows appear when a table, a string or an inverter is opened (500 strings at once only hide the way the energy goes) */
  const fk = ['dcm', 'lv', 'mv'], FP = use.filter(([c]) => fk.indexOf(c.k) >= 0 && c.pts && c.pts.length > 1).map(([c]) => flowPath(c.pts, NETY[c.k] + 0.2)).filter(P => P.L > 0.5), TL = FP.reduce((a, P) => a + P.L, 0);
  if (TL) { const sp = Math.max(all ? 12 : 3, TL / 2500); out.flow = makeFlow(FP, sp, sp * 0.3); if (out.flow) root.add(out.flow.im); }
  return out; }
/* the execution report asks to show an item: its cable / device card when the plant network has it, else its name; yellow highlight and the camera flies there */
function locateAt(S, L) { const N = S.net && S.net.N, id = (L.t || '').replace(/^(كابل|خط) /, '').split(' ')[0], c = N && N.cables.find(q => q.id === id), q = !c && N && N.eq.find(e => e.id === id || e.title === L.t);
  let item = { col: '#1d4ed8', title: L.t, lines: ['📍 مكانه بالرسمة (الأصفر). لف الكاميرا بالماوس، واضغط على أي كابل أو جهاز لمواصفاته.'] };
  if (c) item = cableItem(N, c);
  else if (q) item = { col: '#0f172a', title: q.title, lines: q.lines };
  const y = L.y == null ? 0.3 : L.y, P = L.pts.map(p => new THREE.Vector3(p[0], y, -p[1])); clearHL(S); const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.9 }); S.hl = g; S.scene.add(g);
  for (let j = 1; j < P.length; j++) { const A = P[j - 1], B = P[j], d = A.distanceTo(B); if (d < 0.01) continue; const m = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, d, 8), mat); m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); g.add(m); }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(P.length > 1 ? 0.5 : 1.2, 0.08, 8, 32), new THREE.MeshBasicMaterial({ color: '#dc2626' })); ring.rotation.x = Math.PI / 2; ring.position.copy(P[0]); g.add(ring);
  if (P.length > 1) { const e2 = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), new THREE.MeshBasicMaterial({ color: '#16a34a' })); e2.position.copy(P[P.length - 1]); g.add(e2); }
  const bb = new THREE.Box3().setFromPoints(P), cc = bb.getCenter(new THREE.Vector3()), ext = bb.getSize(new THREE.Vector3()).length(), dd = Math.max(8, ext * 1.15);
  S.ctr.target.copy(cc); S.cam.position.set(cc.x - dd * 0.5, cc.y + dd * 0.75, cc.z + dd * 0.8); S.ctr.update(); S.cb.onInfo && S.cb.onInfo(item); }
/* rooftop / small systems: a click on a cable, device or string input of the electrical drawing shows its card, highlights it and flies to it */
function elPick(S, xy) { const L = S.drg && S.drg.pick; if (!L || !L.length) return false; S.ray.setFromCamera(xy, S.cam); S.ray.params.Line = { threshold: Math.max(0.05, S.cam.position.distanceTo(S.ctr.target) / 300) };
  const h = S.ray.intersectObjects(L, false).find(x => x.object.userData.item || x.object.userData.segs); if (!h) return false;
  const o = h.object, sg = o.userData.segs ? o.userData.segs[Math.floor(h.index / 2)] : null, it = sg ? sg[0] : o.userData.item, P = sg ? sg[1] : o.userData.hl || [o.getWorldPosition(new THREE.Vector3())]; if (!it) return false; clearHL(S); const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.85 }); S.hl = g; S.scene.add(g);
  for (let j = 1; j < P.length; j++) { const A = P[j - 1], B = P[j], d = A.distanceTo(B); if (d < 0.01) continue; const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, d, 8), mat); m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); g.add(m); }
  [P[0], P[P.length - 1]].forEach((p, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(P.length > 1 ? (i ? 0.16 : 0.12) : 0.25, 16, 12), new THREE.MeshBasicMaterial({ color: P.length > 1 ? (i ? '#16a34a' : '#dc2626') : '#facc15', transparent: P.length < 2, opacity: 0.6 })); m.position.copy(p); g.add(m); });
  const bb = new THREE.Box3().setFromPoints(P), cc = bb.getCenter(new THREE.Vector3()), ext = bb.getSize(new THREE.Vector3()).length(), dd = Math.max(3.5, ext * 1.1);
  S.ctr.target.copy(cc); S.cam.position.set(cc.x - dd * 0.5, cc.y + dd * 0.7, cc.z + dd * 0.8); S.ctr.update(); S.cb.onInfo && S.cb.onInfo({ col: '#0f172a', title: it.title, lines: it.lines }); return true; }
/* a short signature of a long text (the spec cards change → the picked meshes are rebuilt with the new cards) */
const hashStr = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return h + ':' + t.length; };
function clearHL(S) { if (S && S.trace) { clearTimeout(S.trace.tm); S.trace = null; } if (S && S.dim) dimNet(S, false); if (S) S.hlFlow = null; if (!S || !S.hl) return; S.scene.remove(S.hl); S.hl.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); S.hl = null; }
const f2 = x => (Math.round(x * 100) / 100).toLocaleString('en-US');
/* ---------- the plant network: click → card, highlight and fly; drill-down block → tables → strings → one string's whole way to the grid ---------- */
const hlTubes = (g, pts, r, y, col) => { const mat = new THREE.MeshBasicMaterial({ color: col || '#facc15' }); for (let j = 1; j < pts.length; j++) { const a = new THREE.Vector3(pts[j - 1][0], y, -pts[j - 1][1]), b = new THREE.Vector3(pts[j][0], y, -pts[j][1]), L = a.distanceTo(b); if (L < 0.01) continue;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 8), mat); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); g.add(m); } };
const hlTag = (g, t, p, y, k) => { const l = label(t); l.scale.multiplyScalar(k || 0.55); l.position.set(p[0], y, -p[1]); g.add(l); };
function hlStart(S) { clearHL(S); const g = new THREE.Group(); S.hl = g; S.scene.add(g); return g; }
function flyTo(S, pts, min) { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, ext = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)), dd = Math.max(min || 12, ext * 1.1);
  S.ctr.target.set(cx, 0, -cy); S.cam.position.set(cx - dd * 0.5, dd * 0.75, -cy + dd * 0.8); S.ctr.update(); }
const dimNet = (S, on) => { (S.net && S.net.objs || []).forEach(o => { if (o.isLineSegments) { o.material.opacity = on ? 0.12 : (o.userData.op0 || 0.85); o.material.transparent = true; } }); (S.net && S.net.bands || []).forEach(m => { m.material.opacity = on ? 0.1 : 0.8; }); S.dim = on; };
function cableItem(N, c) { const ok = c.Iz >= c.Ib, lim = c.k === 'str' ? 1 : c.k === 'mv' ? 1.5 : 1.5;
  return { col: NETC[c.k], title: NETN[c.k] + ' ' + c.id, lines: ['من: ' + c.from, 'لـ: ' + c.to, 'النوع: ' + c.type, 'الفازات: ' + (c.k === 'str' || c.k === 'dcm' ? 'DC: قطبين + و − (كابلين منفصلين)' : c.k === 'mv' ? '3 فاز جهد متوسط: 3 كوابل مفردة L1 L2 L3 بشاشة مؤرضة، بدون نيوترال' : /N PE/.test(c.type) ? '3 فاز + N + PE' : '3 فاز بدون نيوترال: L1 L2 L3 + PE' + (c.np > 1 ? ' — ' + c.np + ' كوابل بالتوازي لكل فاز' : '')), 'الطول: ' + f2(c.L) + ' m' + (c.pair ? ' (كابل + وكابل −، المجموع ' + f2(2 * c.L) + ' m)' : ''),
    ...(c.se && c.k === 'str' ? ['🔴 البداية (+): اللوح 1 بالطاولة ' + c.tl + ' · ⚫ النهاية (−): اللوح ' + c.ns + ' بنفس الطاولة (السترينغ ما بيطلع من طاولته)'] : []),
    'التيار التصميمي Ib ' + f2(c.Ib) + ' A · تحمّل الكابل Iz ' + f2(c.Iz) + ' A ' + (ok ? '✓' : '⚠') + ' · هبوط الجهد ΔV ' + f2(c.dv) + '٪ ' + (c.dv <= lim ? '✓' : '⚠'), 'الحماية: ' + c.prot].concat(cableCalc(N, c)) }; }
function showCable(S, c) { const N = S.net.N, g = hlStart(S); hlTubes(g, c.pts, 0.12, 0.3); [c.pts[0], c.pts[c.pts.length - 1]].forEach((p, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(i ? 0.6 : 0.4, 16, 12), new THREE.MeshBasicMaterial({ color: i ? '#16a34a' : '#dc2626' })); m.position.set(p[0], 0.5, -p[1]); g.add(m); });
  flyTo(S, c.pts); S.cb.onInfo && S.cb.onInfo(cableItem(N, c)); }
function showEq(S, q) { const N = S.net.N, g = hlStart(S); const m = new THREE.Mesh(new THREE.TorusGeometry(q.k === 'st' || q.k === 'msw' ? 9 : 1.2, 0.12, 8, 40), new THREE.MeshBasicMaterial({ color: '#facc15' })); m.rotation.x = Math.PI / 2; m.position.set(q.p[0], 0.4, -q.p[1]); g.add(m);
  const rel = N.cables.filter(c => q.k === 'st' ? c.b === q.b && (c.k === 'lv' || c.k === 'dcm') : q.k === 'msw' ? c.k === 'mv' : c.to === q.id || c.to.startsWith(q.id + ' ') || c.from === q.id || c.from.startsWith(q.id + ' '));
  let more = []; if (q.k === 'inv' || q.k === 'cb') { const ss = N.cables.filter(c => c.k === 'str' && c.to.split(' ')[0] === q.id), FP = [];
    ss.forEach((c, i) => { const col = ['#f59e0b', '#0ea5e9', '#22c55e', '#e11d48', '#a855f7', '#14b8a6'][i % 6]; hlStrArea(g, c, col, ss.length <= 40 ? c.id : '', 0.45); hlTubes(g, c.pts, 0.06, 0.3, col); FP.push(flowPath(c.pts, 0.45)); });
    S.hlFlow = makeFlow(FP.filter(P => P.L > 0.2), 1.2, 0.35, '#b91c1c'); if (S.hlFlow) g.add(S.hlFlow.im);
    if (ss.length) { const on = pathOf(N, +ss[0].id.slice(1)).slice(2); more = ['🔗 كل السترنغات الموصولة فيه (' + ss.length + '، كل واحد بلون على طاولته):'].concat(ss.map(c => c.id + ' · الطاولة ' + c.tl + ' · ' + c.to.split(' ').slice(1).join(' ') + ' · ' + f2(c.L) + ' m'), on.length ? ['ومن هون الطاقة بتكمل: ' + q.id + ' ← ' + on.join(' ← ')] : []);
      const P = ss.flatMap(c => (c.rc || []).flat().map(p => [p[0], p[1]])).concat([q.p]); flyTo(S, P, 14); } }
  const item = { col: '#0f172a', title: q.title, lines: q.lines.concat(more, rel.length ? ['الكوابل الواصلة (اضغط عليها): ' + rel.slice(0, 24).map(c => c.id).join('، ') + (rel.length > 24 ? '… (' + rel.length + ')' : '')] : []) };
  if (!more.length) flyTo(S, [q.p, q.p], q.k === 'st' || q.k === 'msw' ? 30 : 12); S.cb.onInfo && S.cb.onInfo(item); }
/* a string's area on its table (its modules) as a yellow frame, and its name */
const strCab = (N, k) => N.cables.find(q => q.k === 'str' && q.id === 'S' + k);
function hlStrArea(g, c, col, lab, k) { (c.rc || []).forEach(r => { const P = r.concat([r[0]]).map(p => [p[0], p[1]]); for (let j = 1; j < P.length; j++) hlTubes(g, [P[j - 1], P[j]], 0.06, (r[j - 1][2] + r[j % 4][2]) / 2 + 0.12, col); });
  if (lab && c.rc && c.rc[0]) { const r = c.rc[0], m = [(r[0][0] + r[2][0]) / 2, (r[0][1] + r[2][1]) / 2]; hlTag(g, lab, m, r[2][2] + 0.9, k || 0.5); } }
function showTab(S, t) { const N = S.net.N, g = hlStart(S), cd = tabCard(N, t); S.selTab = t.id; if (t.rc) { const P = t.rc.concat([t.rc[0]]); for (let j = 1; j < P.length; j++) hlTubes(g, [P[j - 1], P[j]], 0.12, (P[j - 1][2] + P[j][2]) / 2 + 0.15, '#facc15'); }
  /* the strings of the table, each framed where its modules are, + and − ends, and its own arrows to its inverter / combiner */
  const SC = ['#f59e0b', '#0ea5e9', '#22c55e', '#e11d48', '#a855f7', '#14b8a6'], FP = [], ln = [];
  t.ss.forEach((z, i) => { const c = strCab(N, z[0]); if (!c) return; hlStrArea(g, c, SC[i % SC.length], 'S' + z[0] + ' → ' + z[1], 0.5); hlTubes(g, c.pts, 0.06, 0.3, SC[i % SC.length]); FP.push(flowPath(c.pts, 0.45));
    if (c.se) c.se.forEach((p, j) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), new THREE.MeshBasicMaterial({ color: j ? '#111827' : '#dc2626' })); m.position.set(p[0], t.h + 0.4, -p[1]); g.add(m); });
    ln.push('S' + z[0] + ': ' + c.ns + ' لوح · ' + c.to + ' · كابل ' + c.A + ' mm² ' + f2(c.L) + ' m'); });
  S.hlFlow = makeFlow(FP.filter(P => P.L > 0.2), 1.2, 0.35, '#b91c1c'); if (S.hlFlow) g.add(S.hlFlow.im);
  flyTo(S, t.rc ? t.rc : [t.p, t.p], 14);
  const hosts = {}; t.ss.forEach(z => { (hosts[z[1]] = hosts[z[1]] || []).push('S' + z[0]); }); const go = Object.keys(hosts).map(h => '🔗 ' + hosts[h].join('، ') + ' ← ' + pathOf(N, +hosts[h][0].slice(1)).slice(1).join(' ← '));
  S.cb.onInfo && S.cb.onInfo({ col: '#1d4ed8', title: cd.title, acts: [{ t: '🔎 تتبع الطاولة كاملة لآخر الخط', main: 1, fn: () => traceTab(S, t) }], lines: cd.lines.concat(['السترنغات على هالطاولة (كل واحد بلونه، اضغط عليه بالرسمة أو على اسمه):'], ln, ['وين رايحة خطوطها (' + (/^CB/.test(Object.keys(hosts)[0] || '') ? 'صندوق التجميع' : 'الانفيرتر') + ' ثم للمحطة والشبكة):'], go) }); }
/* one string: its modules, its cable to the combiner / inverter input, and a button that walks its way to the grid step by step */
function showStr(S, k) { const N = S.net.N, c = strCab(N, k); if (!c) return false; const g = hlStart(S), t = (N.tabs || []).find(x => x.lab === c.tl); S.selTab = t ? t.id : null;
  hlStrArea(g, c, '#facc15', 'S' + k, 0.7); hlTubes(g, c.pts, 0.1, 0.35, '#facc15'); S.hlFlow = makeFlow([flowPath(c.pts, 0.5)].filter(P => P.L > 0.2), 1, 0.4, '#b91c1c'); if (S.hlFlow) g.add(S.hlFlow.im);
  if (c.se) c.se.forEach((p, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshBasicMaterial({ color: i ? '#111827' : '#dc2626' })); m.position.set(p[0], (t ? t.h : 1.5) + 0.4, -p[1]); g.add(m); });
  const MI = N.modI || {}, II = N.invI || {}, host = c.to.split(' ')[0], ids = pathOf(N, k);
  flyTo(S, (c.rc || []).flat().map(p => [p[0], p[1]]).concat(c.pts), 12);
  S.cb.onInfo && S.cb.onInfo({ col: '#ea580c', title: 'String S' + k + ' · الطاولة ' + c.tl, acts: [...(t ? [{ t: '🔎 تتبع الطاولة كاملة لآخر الخط', main: 1, fn: () => traceTab(S, t) }] : []), { t: 'تتبع السترنغ لحاله', main: t ? 0 : 1, fn: () => traceStr(S, k) }, { t: 'كل المسار مرة وحدة', fn: () => showPath(S, k) }],
    lines: ['الألواح: ' + c.ns + ' لوح على التوالي (نفس Ns بالتصميم)، كلهم على الطاولة ' + c.tl + ' (الإطار الأصفر)', '🔴 البداية (+): اللوح 1 · ⚫ النهاية (−): اللوح ' + c.ns,
      ...(MI.Voc ? ['اللوح: ' + (MI.name || 'من التصميم') + ' · ' + MI.P + ' W · Voc ' + MI.Voc + ' V · Vmp ' + MI.Vmp + ' V · Isc ' + MI.Isc + ' A · ' + MI.L + ' × ' + MI.W + ' m',
        'قدرة السترنغ = ' + c.ns + ' × ' + MI.P + ' W = ' + f2(c.ns * MI.P / 1000) + ' kWp',
        'Voc السترنغ (STC) = ' + c.ns + ' × ' + MI.Voc + ' = ' + f2(c.ns * MI.Voc) + ' V · ببرد ' + MI.tMin + '°C: ' + c.ns + ' × ' + MI.Voc + ' × (1 + ' + MI.bVoc + '٪ × (' + MI.tMin + ' − 25)) = ' + f2(c.ns * MI.Voc * (1 + MI.bVoc / 100 * (MI.tMin - 25))) + ' V' + (II.Vmax ? (c.ns * MI.Voc * (1 + MI.bVoc / 100 * (MI.tMin - 25)) <= II.Vmax ? ' ≤ ' + II.Vmax + ' V ✓' : ' > ' + II.Vmax + ' V ⚠') : ''),
        'Vmp السترنغ = ' + c.ns + ' × ' + MI.Vmp + ' = ' + f2(c.ns * MI.Vmp) + ' V · Imp ' + MI.Imp + ' A'] : []),
      'بتوصل على: ' + c.to + (/^CB/.test(host) ? ' (صندوق التجميع)' : ' (الانفيرتر نفسه بيجمع السترنغات، ما في كومباينر بهالتصميم)'),
      'الكابل: ' + c.type + ' · ' + f2(c.L) + ' m (+ و −) · ΔV ' + f2(c.dv) + '٪', 'الحماية: ' + c.prot,
      'المسار لآخره: ' + ids.join(' ← ')] }); return true; }
/* the part of a cable this string's energy runs on: an MV feeder only from its own station to the switchgear */
function partPts(N, c, k) { if (c.k !== 'mv' || !c.bi || !c.bs) return c.pts; const s = strCab(N, k), i = s ? c.bs.indexOf(s.b) : -1; return i > 0 ? c.pts.slice(c.bi[i]) : c.pts; }
/* the trace: one step at a time (strings → combiner / inverter → DC main → inverter → AC → station → MV → switchgear), the camera goes to each, the card says what it is.
   T = { key, ks (string numbers), name }: a whole table with all its strings together, or one string alone. A step can hold several cables / devices (the table's strings, two inverters) */
const traceStr = (S, k, i0) => traceRun(S, { key: 'S' + k, ks: [k], name: 'السترنغ S' + k }, i0);
const traceTab = (S, t, i0) => traceRun(S, { key: 'T' + t.id, ks: t.ss.map(z => z[0]), rc: t.rc, name: 'الطاولة ' + t.lab + ' كاملة (' + t.ss.length + ' string)' }, i0);
function traceRun(S, T, i0) { const N = S.net && S.net.N; if (!N) return false; const steps = pathTab(N, T.ks); if (!steps.length) return false; const i = Math.max(0, Math.min(steps.length - 1, i0 || 0)), keep = S.trace && S.trace.key === T.key ? S.trace : null, one = T.ks.length === 1;
  const playing = keep ? keep.play : true, last = i === steps.length - 1; const g = hlStart(S); S.trace = { key: T.key, i, play: playing, tm: null };
  const SC = ['#f59e0b', '#0ea5e9', '#22c55e', '#e11d48', '#a855f7', '#14b8a6'], colS = k => one ? '#facc15' : SC[T.ks.indexOf(k) % SC.length], FP = [], all = [], lines = [], R = 0.18, cabOf = id => N.cables.find(q => q.id === id), eqOf = id => N.eq.find(e => e.id === id);
  T.ks.forEach(k => { const c = strCab(N, k); if (!c) return; hlStrArea(g, c, colS(k), 'S' + k, one ? 0.7 : 0.5); if (i === 0) (c.rc || []).flat().forEach(p => all.push([p[0], p[1]])); });
  if (T.rc) { const P = T.rc.concat([T.rc[0]]); for (let j = 1; j < P.length; j++) hlTubes(g, [P[j - 1], P[j]], 0.16, (P[j - 1][2] + P[j][2]) / 2 + 0.2, '#facc15'); } // the whole table framed, so it stands out from its neighbours
  /* the longest stretch of a feeder any of these strings uses */
  const part = c => T.ks.filter(k => pathOf(N, k).indexOf(c.id) >= 0).map(k => partPts(N, c, k)).sort((a, b) => b.length - a.length)[0] || c.pts;
  steps.forEach((ids, j) => { const on = j <= i, cur = j === i, mark = (cur ? '▶ ' : on ? '✓ ' : '') + (j + 1) + '. ';
    ids.forEach((id, n) => { const c = cabOf(id), q = !c && eqOf(id), pre = ids.length > 1 ? (n ? '   • ' : mark) : mark;
      if (c) { const P = part(c), str = c.k === 'str'; lines.push(pre + NETN[c.k] + ' ' + c.id + ': ' + c.A + ' mm²' + (c.np > 1 ? ' × ' + c.np : '') + ' · ' + f2(c.L) + ' m · ' + f2(c.Ib) + ' A' + (str && !one ? ' ← ' + c.to : ''));
        if (on) { const col = str && !one ? colS(+c.id.slice(1)) : cur ? '#facc15' : '#fde68a'; hlTubes(g, P, (cur ? R * 1.8 : R) * (str && !one ? 0.45 : 1), 0.4, col); FP.push(flowPath(P, 0.7)); if (cur) P.forEach(p => all.push(p)); } }
      else if (q) { lines.push(pre + q.title);
        if (on && !(cur && S.lod && (q.k === 'cb' || q.k === 'inv') && steps[i][0] === id)) { const big = q.k === 'st' || q.k === 'msw', m = new THREE.Mesh(new THREE.TorusGeometry(big ? 7 : 1.1, cur ? 0.25 : 0.12, 8, 32), new THREE.MeshBasicMaterial({ color: cur ? '#dc2626' : '#f59e0b' })); m.rotation.x = Math.PI / 2; m.position.set(q.p[0], 0.6, -q.p[1]); g.add(m); hlTag(g, (j + 1) + ' · ' + q.id, q.p, big ? 11 : 3.2, big ? 1.6 : 0.6); if (cur) { all.push(q.p); all.push([q.p[0] + (big ? 20 : 6), q.p[1] + (big ? 20 : 6)]); all.push([q.p[0] - (big ? 20 : 6), q.p[1] - (big ? 20 : 6)]); } } } }); });
  const inn = traceIn(S, g, steps[i], T.ks, colS, FP); // a box or an inverter inside the container: the energy's way through it
  S.hlFlow = makeFlow(FP.filter(P => P.L > 0.2), 1.5, 0.5, '#b91c1c'); if (S.hlFlow) g.add(S.hlFlow.im); dimNet(S, true); if (all.length && !inn) { const sp = a => Math.max(...all.map(p => p[a])) - Math.min(...all.map(p => p[a])); flyTo(S, all, one ? 10 : Math.max(10, 1.5 * Math.max(sp(0), sp(1)))); } // a table: further back, clear of the card
  const det = steps[i].slice(0, 6).flatMap(id => { const c = cabOf(id), q = !c && eqOf(id), many = steps[i].length > 1; return ['— ' + (c ? NETN[c.k] + ' ' + c.id : q ? q.title : id) + ' —'].concat(c ? cableItem(N, c).lines.slice(0, many ? 6 : 7) : q ? q.lines.slice(0, many ? 4 : 8) : []); });
  const go = (j, play) => { if (S.trace) { clearTimeout(S.trace.tm); S.trace.play = play; } traceRun(S, T, j); };
  S.cb.onInfo && S.cb.onInfo({ col: '#ea580c', title: '🔎 تتبع ' + T.name + ' · خطوة ' + (i + 1) + ' من ' + steps.length, cur: lines.findIndex(t => t[0] === '▶'),
    acts: [{ t: '⏮ السابق', fn: () => go(i - 1, false) }, playing && !last ? { t: '⏸ وقّف', fn: () => go(i, false) } : { t: last ? '↺ من الأول' : '▶ كمّل', main: 1, fn: () => go(last ? 0 : i + 1, true) }, { t: 'التالي ⏭', fn: () => go(i + 1, false) }],
    lines: lines.concat(det, last ? [N.off ? '🔌 هون الطاقة بتطلع من لوحة الـ 33 kV لأحمال المشروع (منفصل عن الشبكة)' : '🔌 هون الطاقة بتطلع من لوحة الـ 33 kV للشبكة (NEPCO) عند نقطة الربط'] : []) });
  if (playing && !last) S.trace.tm = setTimeout(() => { if (S.trace && S.trace.key === T.key && S.trace.play) traceRun(S, T, i + 1); }, inn ? 6000 : one ? 2600 : 3600);
  return true; }
/* one string, its whole way: string cable → combiner / inverter → DC main → inverter in the room → (LV) → station → MV feeder → main switchgear (NEPCO) */
function showPath(S, k) { const N = S.net.N, ids = pathOf(N, k); if (!ids.length) return false; const g = hlStart(S), all = [], steps = [];
  const P0 = []; ids.forEach(id => { const c = N.cables.find(q => q.id === id), q = !c && N.eq.find(e => e.id === id); (c ? c.pts : q ? [q.p] : []).forEach(p => P0.push(p)); });
  const ext = P0.length ? Math.max(Math.max(...P0.map(p => p[0])) - Math.min(...P0.map(p => p[0])), Math.max(...P0.map(p => p[1])) - Math.min(...P0.map(p => p[1]))) : 50, R = Math.max(0.12, ext / 300), TK = Math.max(0.55, ext / 120); // seen from far: thicker line, bigger tags
  { const FP2 = ids.map(id => N.cables.find(q => q.id === id)).filter(c => c && c.pts && c.pts.length > 1).map(c => flowPath(partPts(N, c, k), 0.35 + R * 2.2)).filter(P => P.L > 0.2); S.hlFlow = makeFlow(FP2, Math.max(1.5, ext / 40), Math.max(0.6, R * 6), '#b91c1c'); if (S.hlFlow) g.add(S.hlFlow.im); } // the energy running along this string's way
  ids.forEach((id, i) => { const c = N.cables.find(q => q.id === id), q = !c && N.eq.find(e => e.id === id);
    if (c) { const Pp = partPts(N, c, k); hlTubes(g, Pp, R, 0.35 + R, c.k === 'str' ? '#facc15' : '#fde047'); Pp.forEach(p => all.push(p)); const mp = c.pts[Math.floor(c.pts.length / 2)]; hlTag(g, (i + 1) + ' · ' + c.id + ' · ' + c.A + ' mm² · ' + f2(c.Ib) + ' A', mp, 2.4 + TK * 1.5, TK);
      steps.push((i + 1) + '. ' + c.id + ': ' + (c.mat || 'Cu') + ' ' + c.A + ' mm²' + (c.np > 1 ? ' × ' + c.np : '') + ' · ' + f2(c.L) + ' m · Ib ' + f2(c.Ib) + ' A · Iz ' + f2(c.Iz) + ' A · ΔV ' + f2(c.dv) + '٪'); }
    else if (q) { const m = new THREE.Mesh(new THREE.TorusGeometry(Math.max(q.k === 'st' || q.k === 'msw' ? 6 : 0.9, R * 6), R, 8, 32), new THREE.MeshBasicMaterial({ color: '#dc2626' })); m.rotation.x = Math.PI / 2; m.position.set(q.p[0], 0.5, -q.p[1]); g.add(m); all.push(q.p); hlTag(g, (i + 1) + ' · ' + q.id, q.p, (q.k === 'st' || q.k === 'msw' ? 8 : 3) + TK * 3, TK * 1.2);
      steps.push((i + 1) + '. ' + q.id + ': ' + q.title); } });
  const sc = N.cables.find(q => q.id === 'S' + k); if (sc && sc.se) sc.se.forEach((p, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), new THREE.MeshBasicMaterial({ color: i ? '#111827' : '#dc2626' })); m.position.set(p[0], 1.6, -p[1]); g.add(m); hlTag(g, (i ? '⚫ نهاية S' + k + ' (−)' : '🔴 بداية S' + k + ' (+)'), p, 2.7, 0.5); });
  const msw = N.eq.find(e => e.k === 'msw'); if (msw) hlTag(g, N.off ? '🔌 مخرج أحمال المشروع' : '🔌 نقطة الربط مع NEPCO', msw.p, 12 + TK * 6, TK * 2);
  dimNet(S, true); flyTo(S, all, 20);
  S.cb.onInfo && S.cb.onInfo({ col: '#ea580c', title: 'مسار السترينغ S' + k + (N.off ? ' كامل للأحمال' : ' كامل لنقطة الربط مع NEPCO'), acts: [{ t: '🔎 تتبع خطوة خطوة', main: 1, fn: () => traceStr(S, k) }], lines: ['اضغط على أي بند لتشوف مواصفاته ومعادلاته:'].concat(steps, [N.off ? '🔌 بعد لوحة الـ 33 kV: محول التنزيل ولوحة أحمال المشروع' : '🔌 بعد لوحة الـ 33 kV: خط الربط لمحطة NEPCO والعداد عند نقطة الربط'], sc ? ['— كابل السترينغ نفسه —'].concat(cableCalc(N, sc)) : []) }); return true; }
/* jump to any item by its id (from a card, the list in a card, or the report) */
function netGo(S, id) { const N = S.net && S.net.N; if (!N) return false; let m;
  if ((m = /^S(\d+)$/.exec(id))) return showStr(S, +m[1]);
  const c = N.cables.find(q => q.id === id); if (c) { showCable(S, c); return true; }
  const q = N.eq.find(e => e.id === id); if (q) { showEq(S, q); return true; }
  const t = (N.tabs || []).find(x => x.lab === id); if (t) { showTab(S, t); return true; }
  const b = /^B(\d+)$/.exec(id); if (b && S.cb.onZone) { S.cb.onZone(+b[1] - 1); return true; } return false; }
/* power flow: small arrows that glide along each cable from where it starts to where it ends (string → combiner → inverter → transformer → 33 kV → NEPCO).
   Moved on the GPU: each arrow belongs to one straight piece of cable, slides along it and fades in at its start and out at its end, so the motion stays smooth
   (no jump when an arrow wraps round or turns a corner, and no per-frame work on the CPU even with thousands of arrows) */
const FLOW_VS = 'attribute vec3 iA; attribute vec3 iB; attribute float iPh; uniform float uT; uniform float uV; uniform float uS; varying float vF;\n' +
  'void main() { vec3 d = iB - iA; float L = max(length(d), 1e-3); vec3 dir = d / L; float u = fract(iPh + uT * uV / L); float e = min(0.45, uS * 1.2 / L);\n' +
  '  vF = smoothstep(0.0, e, u) * smoothstep(1.0, 1.0 - e, u); vec3 up = abs(dir.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0); vec3 z = normalize(cross(dir, up)); vec3 y = cross(z, dir);\n' +
  '  vec3 p = position * uS * (0.35 + 0.65 * vF); vec3 w = iA + d * u + dir * p.x + y * p.y + z * p.z; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }';
const FLOW_FS = 'uniform vec3 uC; uniform float uO; varying float vF; void main() { gl_FragColor = vec4(uC, uO * vF); }';
function makeFlow(paths, sp, size, col) { const A = [], B = [], Ph = [];
  paths.forEach(P => { for (let j = 1; j < P.v.length; j++) { const a = P.v[j - 1], b = P.v[j], l = a.distanceTo(b); if (l < 0.05) continue; const n = Math.max(1, Math.round(l / sp)), o = ((sp - P.c[j - 1] % sp) % sp) / l; /* the phase carries on from the last piece, so the arrows look like one stream */
    for (let k = 0; k < n; k++) { A.push(a.x, a.y, a.z); B.push(b.x, b.y, b.z); Ph.push((k / n + o) % 1); } } });
  if (!Ph.length) return null; const cone = new THREE.ConeGeometry(0.45, 1, 10); cone.rotateZ(-Math.PI / 2); const geo = new THREE.InstancedBufferGeometry(); geo.index = cone.index; geo.setAttribute('position', cone.getAttribute('position'));
  geo.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 3)); geo.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 3)); geo.setAttribute('iPh', new THREE.InstancedBufferAttribute(new Float32Array(Ph), 1)); geo.instanceCount = Ph.length;
  const mat = new THREE.ShaderMaterial({ vertexShader: FLOW_VS, fragmentShader: FLOW_FS, transparent: true, depthTest: false, depthWrite: false, uniforms: { uT: { value: 0 }, uV: { value: sp * 0.8 }, uS: { value: size }, uC: { value: new THREE.Color(col || '#fde047') }, uO: { value: 0.95 } } });
  const im = new THREE.Mesh(geo, mat); im.renderOrder = 5; im.frustumCulled = false; im.userData.noPick = 1; im.raycast = () => {}; return { im, sp, size, n: Ph.length }; }
function tickFlow(f, t, hide, d) { if (!f) return; const U = f.im.material.uniforms; U.uT.value = t; U.uO.value = hide ? 0 : 0.95; U.uS.value = f.size * Math.max(0.12, Math.min(1, (d || 1e9) / (f.sp * 40))); /* close up, the arrows shrink with the camera distance */ }
const flowPath = (pts, y) => { const v = pts.map(p => new THREE.Vector3(p[0], y, -p[1])), c = [0]; for (let j = 1; j < v.length; j++) c.push(c[j - 1] + v[j].distanceTo(v[j - 1])); return { v, c, L: c[c.length - 1] || 0 }; };
/* the device or cable drawn nearest to the click on the screen (in pixels), so a click from far away still finds it: a device within 18 px, a cable within 9 px */
function screenPick(S, xy, withStr) { const N = S.net.N, el = S.renderer.domElement, W = el.clientWidth || 1, H = el.clientHeight || 1, cx = (xy.x + 1) / 2 * W, cy = (1 - xy.y) / 2 * H, V = new THREE.Vector3();
  const px = (x, y, z) => { V.set(x, y, z).project(S.cam); return V.z > 1 || V.z < -1 ? null : [(V.x + 1) / 2 * W, (1 - V.y) / 2 * H]; };
  const all = S.net.all, TOL = all ? { mv: 6, lv: 3, dcm: 3, str: 0 } : { mv: 9, lv: 8, dcm: 8, str: 6 }; // the whole plant: tighter, so a click between the lines still opens the block
  let eq = null, de = all ? 14 : 18, cab = null, dc = 1e9, dcr = 0;
  let der = 1; S.net.objs.forEach(o => { if (o.userData.eq == null) return; const p = px(o.position.x, o.position.y, o.position.z), q = p && px(o.position.x + 1, o.position.y, o.position.z); if (!p || !q) return; const pr = o.geometry.parameters || {}, tl = Math.min(de, Math.max(3, Math.hypot(q[0] - p[0], q[1] - p[1]) * Math.max(pr.width || 1, pr.depth || 1) * 1.2)), d = Math.hypot(p[0] - cx, p[1] - cy); /* its own size on the screen, a few pixels at least */ if (d < tl && d / tl < der) { der = d / tl; eq = o.userData.eq; } });
  S.net.objs.forEach(o => { const sg = o.userData.seg; if (!sg || !sg.length || (!withStr && N.cables[sg[0]].k === 'str')) return; const P = o.geometry.attributes.position.array;
    for (let j = 0; j < sg.length; j++) { const a = px(P[j * 6], P[j * 6 + 1], P[j * 6 + 2]), b = a && px(P[j * 6 + 3], P[j * 6 + 4], P[j * 6 + 5]); if (!a || !b) continue;
      const vx = b[0] - a[0], vy = b[1] - a[1], l2 = vx * vx + vy * vy || 1, u = Math.max(0, Math.min(1, ((cx - a[0]) * vx + (cy - a[1]) * vy) / l2)), d = Math.hypot(a[0] + u * vx - cx, a[1] + u * vy - cy), k = N.cables[sg[j]].k, wl = Math.hypot(P[j * 6 + 3] - P[j * 6], P[j * 6 + 5] - P[j * 6 + 2]) || 1, tl = Math.min(TOL[k] || 6, Math.max(2, Math.sqrt(l2) / wl * (NETW[k] || 0.3) * 6)); /* pixels per metre × a few band widths: from far the lines are dense, so the band itself must be hit */ if (d < tl && d / tl < (dcr || 1)) { dcr = d / tl; dc = d; cab = sg[j]; } } });
  if (eq != null && (cab == null || der <= dcr * 1.5)) { showEq(S, N.eq[eq]); return true; }
  if (cab != null) { const c = N.cables[cab]; if (c.k === 'str') return showStr(S, +c.id.slice(1)); showCable(S, c); return true; }
  return false; }
/* what is under the mouse at this zoom: the whole plant → a block (or the station / switchgear); one block → a table, and close up → one string of it; a device or cable wins where it is hit */
function netItemAt(S, xy) { const N = S.net.N; S.ray.setFromCamera(xy, S.cam); const hs = S.ray.intersectObjects(S.net.objs.filter(o => !o.isLineSegments), false); if (!hs.length) return null; const d = S.cam.position.distanceTo(S.ctr.target);
  const eq = hs.find(x => x.object.userData.eq != null && x.distance < hs[0].distance + 4 && (S.net.all ? ['st', 'msw'].indexOf(N.eq[x.object.userData.eq].k) >= 0 : N.eq[x.object.userData.eq].k !== 'st' || x === hs[0]));
  if (eq) return { k: 'eq', q: N.eq[eq.object.userData.eq] };
  if (S.net.all) { const b = hs.find(x => x.object.userData.blk); return b ? { k: 'blk', b: b.object.userData.blk[0] } : null; }
  const th = hs.find(x => x.object.userData.tab); if (!th) { const f = hs.find(x => x.object.userData.strF); return f ? { k: 'str', s: f.object.userData.strF[f.faceIndex] } : null; } const t = th.object.userData.tab[th.instanceId]; if (!t) return null;
  if (d < 60) { const f = hs.find(x => x.object.userData.strF && x.distance < th.distance + 4), sk = f && f.object.userData.strF[f.faceIndex]; if (sk && t.ss.some(z => z[0] === sk)) return { k: 'str', s: sk, t }; }
  return { k: 'tab', t }; }
function netHover(S, xy) { const it = netItemAt(S, xy), key = it ? it.k + ':' + (it.b ?? it.s ?? (it.t && it.t.id) ?? (it.q && it.q.id)) : ''; if (key === S.hovK) return; S.hovK = key; S.renderer.domElement.style.cursor = it ? 'pointer' : (S.hand ? 'grab' : '');
  if (S.hov) { S.scene.remove(S.hov); S.hov.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); S.hov = null; } if (!it) return; const g = new THREE.Group(); S.hov = g; S.scene.add(g); const N = S.net.N, col = '#22d3ee';
  if (it.k === 'blk') { const cs = S.net.blkR && S.net.blkR[it.b]; if (cs) { const r = Math.max(0.6, S.cam.position.distanceTo(S.ctr.target) / 250); hlTubes(g, cs.concat([cs[0]]), r, 1, col); hlTag(g, 'بلوك ' + (it.b + 1) + ' · كليك يمين لخصائصه، كليك ليفتح', cen(cs), 16, 3); } }
  else if (it.k === 'tab') { const P = it.t.rc.concat([it.t.rc[0]]); for (let j = 1; j < P.length; j++) hlTubes(g, [P[j - 1], P[j]], 0.1, (P[j - 1][2] + P[j][2]) / 2 + 0.2, col); hlTag(g, it.t.lab + ' · ' + it.t.ss.length + ' string', it.t.p, it.t.h + 1.6, 0.7); }
  else if (it.k === 'str') { const c = strCab(N, it.s); if (c) hlStrArea(g, c, col, 'S' + it.s + ' → ' + c.to.split(' ')[0], 0.55); }
  else if (it.k === 'eq') { const q = it.q, big = q.k === 'st' || q.k === 'msw', m = new THREE.Mesh(new THREE.TorusGeometry(big ? 9 : 1.2, big ? 0.5 : 0.1, 8, 32), new THREE.MeshBasicMaterial({ color: col })); m.rotation.x = Math.PI / 2; m.position.set(q.p[0], 0.6, -q.p[1]); g.add(m); hlTag(g, q.id, q.p, big ? 12 : 2.6, big ? 2 : 0.6); } }
/* right click: the properties of whatever is under the mouse, and where it is connected */
function netProps(S, xy) { const it = netItemAt(S, xy), N = S.net.N; if (!it) return screenPick(S, xy, true);
  if (it.k === 'str') return showStr(S, it.s); if (it.k === 'tab') { showTab(S, it.t); return true; } if (it.k === 'eq') { showEq(S, it.q); return true; }
  const b = it.b, tb = N.tabs.filter(t => t.b === b), inv = N.eq.filter(e => e.k === 'inv' && e.b === b), cb = N.eq.filter(e => e.k === 'cb' && e.b === b), st = N.eq.find(e => e.id === 'ST' + (b + 1)), mv = N.cables.find(c => c.k === 'mv' && (c.bs || []).indexOf(b) >= 0), ns = tb.reduce((a, t) => a + t.ss.length, 0);
  const g = hlStart(S), cs = S.net.blkR && S.net.blkR[b]; if (cs) hlTubes(g, cs.concat([cs[0]]), 0.8, 1, '#facc15'); if (mv) hlTubes(g, partPts(N, mv, (tb[0] && tb[0].ss[0] || [0])[0]), 0.8, 0.6, '#c4b5fd');
  S.cb.onInfo && S.cb.onInfo({ col: '#0f172a', title: 'بلوك ' + (b + 1), acts: S.cb.onZone ? [{ t: 'افتح البلوك (طاولاته وسترنغاته)', main: 1, fn: () => S.cb.onZone(b) }] : [],
    lines: [tb.length + ' طاولة · ' + ns + ' string · ' + tb.reduce((a, t) => a + t.nm, 0) + ' لوح', (cb.length ? cb.length + ' صندوق تجميع: ' + cb.map(e => e.id).join('، ') + ' · ' : '') + inv.length + ' انفيرتر: ' + inv.map(e => e.id).join('، '),
      st ? 'المحطة: ' + st.id + ' · ' + st.title : '', mv ? 'خط الـ MV: ' + mv.id + ' (' + mv.from + ') ← ' + mv.to + ' · ' + mv.type : '', 'الطاقة: السترنغات ← ' + (cb.length ? 'صناديق التجميع ← DC رئيسي ← ' : '') + 'الانفيرترات ← ' + (st ? st.id : 'المحطة') + ' ← ' + (mv ? mv.id : 'MV') + ' ← MSW'].filter(Boolean) }); return true; }
function netPick(S, xy) { if (!S.net || !S.net.objs.length) return false; S.ray.setFromCamera(xy, S.cam); const d = S.cam.position.distanceTo(S.ctr.target); S.ray.params.Line = { threshold: Math.max(0.15, d / 250) };
  if (S.net.all && screenPick(S, xy, false)) return true; // the whole plant: a device or cable under the cursor wins over the block around it
  const hs = S.ray.intersectObjects(S.net.objs, false); if (!hs.length) return screenPick(S, xy, true); const N = S.net.N;
  /* nearest hit, but a cable, device or input point just behind a table / device box wins over the box (they sit under or inside it) */
  const near = f => hs.find(x => f(x.object.userData) && x.distance < hs[0].distance + 3), u0 = hs[0].object.userData;
  const small = () => hs.find(x => x.object.userData.eq != null && N.eq[x.object.userData.eq].k !== 'st' && x.distance < hs[0].distance + 16);
  const h = u0.blk ? (near(u => u.eq != null && N.eq[u.eq].k === 'msw') || hs[0]) : u0.tab ? (near(u => u.fh) || near(u => u.eq != null) || near(u => u.seg) || hs[0]) : u0.eq != null ? (near(u => u.fh) || (N.eq[u0.eq].k === 'st' && small()) || hs[0]) : hs[0];
  const bh = S.net.all && hs.find(x => x.object.userData.blk), U = (bh && !(h.object.userData.eq != null && N.eq[h.object.userData.eq].k !== 'cb') ? bh : h).object.userData, h2 = bh && U === bh.object.userData ? bh : h;
  if (U.blk) { const b = U.blk[0]; if (b == null) return false; if (S.cb.onZone) S.cb.onZone(b); return true; } // the whole plant: a click on a block opens it (its tables numbered)
  if (U.fh) { const f = N.fh[U.fh[h2.instanceId]]; return f ? showStr(S, f.k) : false; }
  if (U.tab) { const t = U.tab[h2.instanceId]; if (!t) return false; const sh = S.selTab === t.id && hs.find(x => x.object.userData.strF && x.distance < h2.distance + 4); /* the table is already open: a click on one of its strings opens that string */
    if (sh) { const sk = sh.object.userData.strF[sh.faceIndex]; if (sk && t.ss.some(z => z[0] === sk)) return showStr(S, sk); } showTab(S, t); return true; }
  if (U.strF) { const sk = U.strF[h2.faceIndex]; if (sk) return showStr(S, sk); }
  if (U.seg) { const c = N.cables[U.seg[Math.floor(h2.index / 2)]]; if (!c) return false; if (c.k === 'str') return showStr(S, +c.id.slice(1)); showCable(S, c); return true; }
  if (U.eq != null) { showEq(S, N.eq[U.eq]); return true; } return false; }
