'use client';
/* Sanam PV — detailed wiring in 3D, conductor by conductor (spec from lib/engine/wiring.js):
   each box is drawn opened with its devices in order, every conductor (+ red, − black, L1 brown, L2 black, L3 grey, N blue, PE green/yellow)
   enters a terminal on the left of a device and leaves from its right; cables between boxes run in the trench, through the room wall.
   Click a device or a wire: its card, and the whole conductor it belongs to lights up (through fuses, switches and breakers, up to the busbar). */
import { glossFor } from '@/lib/engine/gloss';
import { COND, COND_AR, panelNet, linkNet, tOf } from '@/lib/engine/wiring';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { makeRenderer, freeRenderer, savedTier } from '@/lib/gl3d';

const DY = 0.15, Y0 = 0.6, TORD = ['+', '-', 'B+', 'B-', 'L', 'L1', 'L2', 'L3', 'N', 'A', 'B', 'C', 'PE'];
const W_OF = { pvstr: 1.3, term: 0.3, fuse: 0.35, bus: 0.4, iso: 0.45, mcb: 0.35, mccb: 0.5, rcbo: 0.4, rcd: 0.4, acb: 0.7, vcb: 0.8, ct: 0.3, inv: 1.3, tr: 1.6, pebar: 0.5, nbar: 0.35, earth: 0.4, grid: 1.2, load: 0.9, meter: 0.6, bat: 1.0, spd: 0.4, relay: 0.35 };
const ZCOL = ['#e7dcc6', '#dbeafe', '#ede9fe', '#dcfce7', '#fee2e2', '#fef3c7', '#e0f2fe'];

function txt(lines, o) { o = o || {}; const c = document.createElement('canvas'), x = c.getContext('2d'), lh = 40, F = i => (i === 0 && o.big ? 'bold 38px' : '30px') + ' Tajawal, system-ui, sans-serif';
  const L = [].concat(lines), w = Math.min(1600, Math.max(40, ...L.map((t, i) => { x.font = F(i); return x.measureText(t).width; })) + 30), H = 16 + L.length * lh; c.width = Math.ceil(w); c.height = H;
  x.fillStyle = o.bg || 'rgba(15,23,42,.85)'; x.beginPath(); x.roundRect(2, 2, w - 4, H - 4, 12); x.fill(); x.textAlign = 'center'; x.textBaseline = 'middle';
  L.forEach((t, i) => { x.fillStyle = o.fg || (i === 0 && o.big ? '#fde68a' : '#fff'); x.font = F(i); x.direction = /[؀-ۿ]/.test(t) ? 'rtl' : 'ltr'; x.fillText(t, w / 2, 8 + lh * (i + 0.5)); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })), k = (o.k || 1) * 0.0042; s.scale.set(w * k, H * k, 1); s.renderOrder = 10; return s; }

const rowKey = p => { const [t, i] = String(p).split('#'), ti = TORD.indexOf(t); return i != null ? [0, +i, ti] : [1, ti, 0]; };
const cmpRow = (a, b) => { const A = rowKey(a), B = rowKey(b); return A[0] - B[0] || A[1] - B[1] || A[2] - B[2]; };

/* lays out and draws the whole spec; returns pick targets, wires (with their conductor id), zone centres */
export function buildWiring(root, spec) { const pick = [], wires = [], zc = {}, M = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.55, metalness: 0.15 }, o || {}));
  const add = (m, card) => { if (card) { m.userData.card = card; pick.push(m); } root.add(m); return m; };
  const box = (x, y, z, w, h, d, col, card, o) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof col === 'string' ? M(col, o) : col); m.position.set(x, y, z); m.castShadow = true; return add(m, card); };
  const tag = (t, x, y, z, o) => { const s = txt(t, o); s.position.set(x, y, z); root.add(s); return s; };
  /* union-find over terminals, so a click lights the whole conductor */
  const UF = {}, f = k => { if (UF[k] === undefined) UF[k] = k; while (UF[k] !== k) { UF[k] = UF[UF[k]]; k = UF[k]; } return k; }, un = (a, b) => { UF[f(a)] = f(b); };
  const tube = (pts, t, r, card, key) => { if (pts.length < 2) return; const cp = new THREE.CurvePath(); for (let i = 1; i < pts.length; i++) { const a = new THREE.Vector3(...pts[i - 1]), b = new THREE.Vector3(...pts[i]); if (a.distanceTo(b) > 1e-4) cp.add(new THREE.LineCurve3(a, b)); }
    if (!cp.curves.length) return; const col = COND[t] || '#64748b', m = new THREE.Mesh(new THREE.TubeGeometry(cp, Math.max(8, cp.curves.length * 6), r, 6, false), M(col, { emissive: col, emissiveIntensity: 0.12 }));
    m.userData.key = key; m.userData.col = col; wires.push(m); add(m, card); if (t === 'PE') { /* green/yellow: a yellow stripe twisted round the green */ const s = new THREE.Mesh(new THREE.TubeGeometry(cp, Math.max(8, cp.curves.length * 6), r * 1.04, 6, false), new THREE.MeshBasicMaterial({ color: '#facc15', wireframe: true, transparent: true, opacity: 0.55 })); root.add(s); } return m; };
  const P = {}; spec.panels.forEach(p => { P[p.id] = p; }); let x = 0, zPrev = null; const zi = {}; spec.zones.forEach((z, i) => { zi[z.id] = i; });
  /* 1) positions: series devices left → right, taps under the device they hang on */
  spec.panels.forEach(p => { if (zPrev != null && zPrev !== p.zone) x += 2.2; zPrev = p.zone; p.x0 = x; const rows = [...new Set(p.els.filter(e => !e.par).flatMap(e => (e.pin || []).concat(e.pout || [])))].sort(cmpRow);
    p.rowY = {}; const nR = rows.length; rows.forEach((r, i) => { p.rowY[r] = Y0 + (nR - 1 - i) * DY; }); p.yTop = Y0 + (nR - 1) * DY; p.yBot = Y0;
    let cx = x + 0.35, lastSer = null; p.els.forEach(e => { const w = W_OF[e.k] || 0.4; if (e.par) { e.x = (lastSer ? lastSer.x + lastSer.w : cx) + 0.05; e.w = w; e.y = p.yBot - 0.55; return; } e.x = cx; e.w = w; cx += w + 0.38; lastSer = e; });
    p.x1 = cx; x = cx + 0.9; const z = zc[p.zone] = zc[p.zone] || { x0: p.x0, x1: p.x1, top: p.yTop, title: (spec.zones.find(q => q.id === p.zone) || {}).title }; z.x1 = p.x1; z.top = Math.max(z.top, p.yTop); });
  const yOf = (p, e, pole) => e.par ? e.y + 0.18 + (e.pin || []).indexOf(pole) * 0.07 : p.rowY[pole] != null ? p.rowY[pole] : p.yBot;
  const pinAt = (p, e, pole) => [e.x, yOf(p, e, pole), 0.12], poutAt = (p, e, pole) => e.par ? [e.x + e.w, e.y + 0.1, 0.12] : [e.x + e.w, yOf(p, e, pole), 0.12];
  const K = (p, i, pole, s) => p.id + '|' + i + '|' + pole + '|' + s;
  /* 2) zones: floor slabs with their names */
  Object.entries(zc).forEach(([id, z]) => { const w = z.x1 - z.x0 + 1.4, col = ZCOL[(zi[id] || 0) % ZCOL.length]; box((z.x0 + z.x1) / 2, -0.03, 0, w, 0.06, 4.2, col); tag([z.title], (z.x0 + z.x1) / 2, z.top + 1.5, -1.6, { big: true, k: 1.4 }); z.cx = (z.x0 + z.x1) / 2; });
  { const rz = Object.entries(zc).find(([id]) => id === 'r'); if (rz) { const z = rz[1], w = z.x1 - z.x0 + 1.4, h = z.top + 1.2, g = M('#94a3b8', { transparent: true, opacity: 0.16, depthWrite: false });
      [[z.x0 - 0.7, 0.05], [z.x1 + 0.7, 0.05]].forEach(([wx]) => box(wx, h / 2, 0, 0.12, h, 4.2, g)); box((z.x0 + z.x1) / 2, h / 2, -2.1, w, h, 0.08, g); } }
  /* 3) devices */
  spec.panels.forEach(p => { const cab = p.kind === 'box' || p.kind === 'mv' || p.kind === 'dev', h = p.yTop - p.yBot + 1.0, cy = (p.yTop + p.yBot) / 2;
    if (cab) { box((p.x0 + p.x1) / 2, cy, -0.12, p.x1 - p.x0, h, 0.06, p.kind === 'mv' ? '#cbd5e1' : '#e5e7eb', p.card || { title: p.title, lines: [] });
      box((p.x0 + p.x1) / 2, cy + h / 2, -0.02, p.x1 - p.x0, 0.05, 0.25, '#94a3b8'); box((p.x0 + p.x1) / 2, cy - h / 2, -0.02, p.x1 - p.x0, 0.05, 0.25, '#94a3b8');
      const door = box(p.x0 - 0.02, cy, 0.4, 0.04, h, 0.8, M('#d1d5db', { transparent: true, opacity: 0.5 })); door.rotation.y = 0.4; }
    if (p.kind === 'out') box((p.x0 + p.x1) / 2, 0.08, 0, p.x1 - p.x0, 0.16, 2.2, '#a8a29e');
    tag([p.title], (p.x0 + p.x1) / 2, p.yTop + 0.75, 0.1, { k: 1.0, bg: 'rgba(30,64,175,.9)' });
    p.els.forEach((e, i) => { const pins = e.pin || [], pouts = e.pout || [], ys = pins.concat(pouts).map(q => yOf(p, e, q)), y0 = e.par ? e.y : Math.min(...ys, p.yBot), y1 = e.par ? e.y + 0.4 : Math.max(...ys, p.yBot), cx = e.x + e.w / 2, hh = Math.max(0.22, y1 - y0 + 0.16), my = (y0 + y1) / 2, card = e.card || { title: e.lab || e.id, lines: [] };
      const K1 = e.k;
      if (K1 === 'pvstr') { const n = Math.min(e.ns || 1, 6); for (let j = 0; j < n; j++) box(e.x + 0.1 + j * 0.19, my, 0, 0.17, hh, 0.03, '#1e3a8a', card, { metalness: 0.4 }); tag([e.lab + (e.ns > 6 ? ' (' + e.ns + ' لوح)' : '')], cx, y1 + 0.22, 0.1, { k: 0.75 }); }
      else if (K1 === 'term' || K1 === 'nbar') { pins.forEach(q => box(cx, yOf(p, e, q), 0.06, e.w * 0.7, 0.1, 0.12, K1 === 'nbar' ? '#2563eb' : '#9ca3af', card)); }
      else if (K1 === 'fuse') { pins.forEach(q => { const y = yOf(p, e, q); box(cx, y, 0.05, e.w * 0.85, 0.11, 0.14, '#f8fafc', card); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, e.w * 0.6, 10), M('#475569')); c.rotation.z = Math.PI / 2; c.position.set(cx, y, 0.14); root.add(c); }); }
      else if (K1 === 'bus' && e.grp > 1) { const T = [...new Set(pins.map(tOf))]; e.at = {}; /* one bar pair per group (MPPT): each bar spans its own inputs only, its output leaves from the middle */
        T.forEach((t, j) => { const I = pins.filter(q => tOf(q) === t), O = pouts.filter(q => tOf(q) === t), bx = e.x + 0.08 + j * 0.12, gI = k => Math.floor(k * e.grp / I.length); for (let g = 0; g < e.grp; g++) { const yy = I.filter((q, k) => gI(k) === g).map(q => yOf(p, e, q)); if (!yy.length) continue; const lo = Math.min(...yy), hi = Math.max(...yy); e.at['o' + O[g]] = [bx, (lo + hi) / 2]; box(bx, (lo + hi) / 2, 0.12, 0.05, hi - lo + 0.07, 0.05, '#b87333', card, { metalness: 0.8, roughness: 0.3 }); }
          I.forEach((q, k) => { e.at['i' + q] = [bx, yOf(p, e, q), gI(k)]; }); }); }
      else if (K1 === 'bus') { const T = [...new Set(pins.concat(pouts).map(tOf))]; T.forEach((t, j) => { const yy = pins.concat(pouts).filter(q => tOf(q) === t).map(q => yOf(p, e, q)), bx = e.x + 0.08 + j * Math.min(0.12, (e.w - 0.1) / Math.max(1, T.length));
          box(bx, (Math.min(...yy) + Math.max(...yy)) / 2, 0.12, 0.05, Math.max(0.08, Math.max(...yy) - Math.min(...yy) + 0.08), 0.05, '#b87333', card, { metalness: 0.8, roughness: 0.3 }); e['bx_' + t] = bx; }); }
      else if (K1 === 'ct') { pins.forEach(q => { const r = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.018, 8, 16), M('#334155')); r.rotation.y = Math.PI / 2; r.position.set(cx, yOf(p, e, q), 0.12); add(r, card); }); }
      else if (K1 === 'spd') { pins.forEach((q, j) => box(e.x + 0.06 + j * 0.08, e.y + 0.2, 0.05, 0.07, 0.3, 0.14, '#cbd5e1', card)); box(e.x + e.w - 0.05, e.y + 0.1, 0.05, 0.06, 0.12, 0.14, '#16a34a', card); }
      else if (K1 === 'meter' || K1 === 'relay') { box(cx, e.par ? e.y + 0.2 : my, 0.05, e.w * 0.9, e.par ? 0.4 : hh, 0.16, '#f1f5f9', card); box(cx, (e.par ? e.y + 0.28 : my + hh * 0.2), 0.14, e.w * 0.6, 0.1, 0.01, '#0f172a'); }
      else if (K1 === 'inv') { box(cx, my, 0.02, e.w, hh + 0.2, 0.35, '#f8fafc', card); box(cx, my + hh * 0.3, 0.2, e.w * 0.4, 0.12, 0.01, '#0f172a'); box(cx, my - hh * 0.25, 0.2, e.w * 0.7, 0.02, 0.01, '#94a3b8'); }
      else if (K1 === 'tr') { box(cx, my, 0, e.w, hh + 0.4, 0.9, '#64748b', card, { metalness: 0.4 }); for (let j = 0; j < 6; j++) box(e.x + 0.1 + j * (e.w - 0.2) / 5, my, 0.47, 0.03, hh + 0.3, 0.06, '#475569'); }
      else if (K1 === 'pebar') { box(cx, p.yBot - 0.3, 0.08, e.w, 0.05, 0.06, '#b87333', card, { metalness: 0.8 }); box(cx, p.yBot - 0.24, 0.08, e.w, 0.015, 0.065, '#16a34a'); e.peY = p.yBot - 0.3; }
      else if (K1 === 'earth') { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 10), M('#b87333', { metalness: 0.8 })); c.position.set(cx, -0.5, 0.12); add(c, card); }
      else if (K1 === 'grid') { box(cx, 1.6, 0, 0.12, 3.2, 0.12, '#475569', card); box(cx, 3.0, 0, 1.0, 0.08, 0.08, '#475569'); }
      else if (K1 === 'bat') { box(cx, my, 0, e.w, hh + 0.2, 0.5, '#0f766e', card); }
      else if (K1 === 'load') { box(cx, my, 0, e.w, hh, 0.4, '#fde68a', card); }
      else { const big = K1 === 'acb' || K1 === 'vcb'; box(cx, my, 0.04, e.w * 0.85, hh, big ? 0.45 : 0.2, big ? '#334155' : K1 === 'iso' ? '#e5e7eb' : '#1f2937', card); box(cx, my, big ? 0.3 : 0.16, 0.06, 0.16, 0.06, K1 === 'iso' ? '#dc2626' : '#f59e0b'); }
      if (K1 !== 'pvstr') tag([e.lab || e.id], cx, (e.par ? e.y : y1) + (e.par ? 0.62 : 0.24), 0.2, { k: 0.62 });
      /* studs: inputs on the left, outputs on the right, in the conductor's colour */
      if (!e.par && K1 !== 'bus' && K1 !== 'pebar') { pins.forEach(q => { const s = box(e.x, yOf(p, e, q), 0.12, 0.04, 0.04, 0.04, COND[tOf(q)] || '#64748b'); s.castShadow = false; }); pouts.forEach(q => { box(e.x + e.w, yOf(p, e, q), 0.12, 0.04, 0.04, 0.04, COND[tOf(q)] || '#64748b'); }); }
      /* names of the conductors on the first device of a box and on the inverter / transformer */
      if ((i === 0 || K1 === 'inv' || K1 === 'tr') && !e.par && K1 !== 'pebar') { pins.forEach(q => tag([q.replace('#', '')], e.x - 0.12, yOf(p, e, q), 0.2, { k: 0.4, bg: COND[tOf(q)] || '#334155', fg: tOf(q) === 'L3' || tOf(q) === 'PE' ? '#0f172a' : '#fff' })); if (K1 === 'inv' || K1 === 'tr') pouts.forEach(q => tag([q], e.x + e.w + 0.12, yOf(p, e, q), 0.2, { k: 0.4, bg: COND[tOf(q)] || '#334155', fg: tOf(q) === 'L3' ? '#0f172a' : '#fff' })); }
      /* pass-through: a pole in = the same pole out (fuse, switch, breaker, CT, terminal); a busbar joins all poles of a type */
      if (K1 === 'bus' && e.grp > 1) pins.forEach(q => { const t = tOf(q), o = pouts.filter(z => tOf(z) === t)[(e.at['i' + q] || [])[2]], nd = p.id + '|' + i + '|bus' + o; un(K(p, i, q, 'i'), nd); un(K(p, i, o, 'o'), nd); });
      else if (K1 === 'bus') pins.concat(pouts).forEach(q => { const t = tOf(q); un(K(p, i, q, 'i'), p.id + '|' + i + '|bus' + t); un(K(p, i, q, 'o'), p.id + '|' + i + '|bus' + t); });
      else if (K1 !== 'inv' && K1 !== 'tr') pins.forEach(q => { if (pouts.indexOf(q) >= 0) un(K(p, i, q, 'i'), K(p, i, q, 'o')); }); }); });
  /* 4) wires inside each box: right-angle jogs, each conductor type on its own lane */
  spec.panels.forEach(p => { const n = panelNet(p); n.segs.forEach(s => { const ea = p.els[s.a[0]], eb = p.els[s.b[0]], t = s.t; let a = poutAt(p, ea, s.a[1]), b = pinAt(p, eb, s.b[1]); const lane = TORD.indexOf(t) * 0.022 + (ea.at && !s.tap ? ea.pout.filter(q => tOf(q) === t).indexOf(s.a[1]) * 0.05 : 0);
      if (ea.k === 'bus') a = ea.at && ea.at['o' + s.a[1]] ? [...ea.at['o' + s.a[1]], a[2]] : [ea['bx_' + t] || ea.x + ea.w, a[1], a[2]]; if (eb.k === 'bus') b = [eb.at && eb.at['i' + s.b[1]] ? eb.at['i' + s.b[1]][0] : eb['bx_' + t] || eb.x, b[1], b[2]];
      if (eb.k === 'pebar') b = [eb.x + 0.05 + (s.tap ? 0.15 : 0), eb.peY, 0.12]; if (ea.k === 'pebar') a = [ea.x + ea.w - 0.05, ea.peY, 0.12];
      const cd = { title: COND_AR[t] || t, lines: [ (ea.lab || ea.id) + ' → ' + (eb.lab || eb.id), 'الموصل ' + s.a[1].replace('#', '') + ' يطلع من ' + (ea.lab || ea.id) + ' ويدخل على ' + s.b[1].replace('#', '') + ' بـ ' + (eb.lab || eb.id), p.title] };
      let pts; if (s.tap) { const yb = eb.par ? b[1] : b[1]; pts = [a, [a[0] + 0.06 + lane, a[1], a[2]], [a[0] + 0.06 + lane, yb, a[2]], b]; }
      else { const mx = (a[0] + b[0]) / 2 + lane - 0.1; pts = [a, [mx, a[1], a[2]], [mx, b[1], b[2]], b]; }
      const key = K(p, s.a[0], s.a[1], 'o'); un(key, K(p, s.b[0], s.b[1], 'i')); tube(pts, t, 0.011, cd, key); }); });
  /* 5) cables between boxes: down into the trench, along, and up (one lane per conductor) */
  spec.links.forEach(L => { const A = P[L.a], B = P[L.b]; if (!A || !B) return; const w = linkNet(L, A, B), nW = w.length;
    /* true size: each conductor's tube is as thick as its real insulated core (lib/engine/xsect.js), 1 mm = 0.0011 scene units; the lanes open up to fit */
    const xs = L.xs, coreD = xs ? (xs.kind === 'lv' && xs.G.bodies[1] ? 2 * xs.G.bodies[1].layers[1].r : xs.OD) : 0, rW = xs ? Math.max(0.004, coreD * 0.0011) : 0.018, gap = Math.max(0.035, 2.4 * rW);
    const xsLine = xs ? ['المقطع الحقيقي: ' + xs.A + ' mm²' + (xs.np > 1 ? ' × ' + xs.np + ' بالتوازي' : '') + '، قطر الموصل ' + xs.dC + ' mm، القطر الخارجي ' + xs.OD.toFixed(1) + ' mm (سماكة السلك بالرسمة بنفس النسبة)'] : [];
    w.forEach((c, j) => { const ea = A.els[c.a[0]], eb = B.els[c.b[0]], t = c.t; let a = poutAt(A, ea, c.a[1]), b = pinAt(B, eb, c.b[1]); if (ea.k === 'pebar') a = [ea.x + ea.w, ea.peY, 0.12]; if (eb.k === 'pebar') b = [eb.x + 0.05, eb.peY, 0.12];
      if (ea.k === 'bus') a = [ea['bx_' + t] || a[0], a[1], a[2]];
      const zl = 0.25 + (j - nW / 2) * gap, yT = -0.08, xa = A.x1 + 0.08 + (j % 8) * 0.03, xb = B.x0 - 0.12 - (j % 8) * 0.03;
      const pts = [a, [a[0] + 0.05, a[1], zl], [xa, a[1], zl], [xa, yT, zl], [xb, yT, zl], [xb, b[1], zl], [b[0] - 0.05, b[1], zl], b];
      const key = K(A, c.a[0], c.a[1], 'o'); un(key, K(B, c.b[0], c.b[1], 'i'));
      tube(pts, t, rW, Object.assign({}, L.card || { title: L.lab, lines: [] }, { title: (L.card ? L.card.title : L.lab) + ' — ' + (COND_AR[t] || t), lines: ['الموصل ' + c.a[1].replace('#', '') + ' ← ' + c.b[1].replace('#', '')].concat(xsLine, (L.card && L.card.lines) || []) }), key); });
    const mx = (A.x1 + B.x0) / 2; tag([L.lab || ''], mx, 0.35, 0.9, { k: 0.6, bg: 'rgba(124,45,18,.9)' });
    if (L.wall) { box(mx, 0.6, 0.25, 0.1, 1.3, 1.0, M('#a8a29e', { transparent: true, opacity: 0.35 })); tag(['جدار / جلاند'], mx, 1.4, 0.3, { k: 0.45 }); } });
  wires.forEach(m => { m.userData.net = f(m.userData.key); });
  return { pick, wires, zc, len: x }; }

export default function Wiring3D({ spec, height = 520 }) { const box = useRef(null), st = useRef(null), [info, setInfo] = useState(null), [err, setErr] = useState(''), [hand, setHand] = useState(false), key = spec ? JSON.stringify(spec) : '', sp = useRef(spec); sp.current = spec;
  useEffect(() => { if (!sp.current || sp.current.err || !box.current) return; const spec = JSON.parse(JSON.stringify(sp.current)); /* the layout writes positions on its copy: the key of the props stays the same, so a click doesn't rebuild the scene */ const el = box.current, W = el.clientWidth || 900; let R; try { R = makeRenderer(savedTier()); } catch (e) { setErr(e.message || 'WebGL'); return; }
    const { renderer, cfg } = R; renderer.setPixelRatio(Math.min(cfg.pr, window.devicePixelRatio || 1)); renderer.setSize(W, height); renderer.shadowMap.enabled = true; renderer.outputColorSpace = THREE.SRGBColorSpace; el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#f1f5f9'); scene.add(new THREE.HemisphereLight('#ffffff', '#a8a29e', 1.2)); const sun = new THREE.DirectionalLight('#fff7e6', 1.5); sun.position.set(10, 25, 20); sun.castShadow = true; scene.add(sun);
    const root = new THREE.Group(); scene.add(root); const B = buildWiring(root, spec), cam = new THREE.PerspectiveCamera(42, W / height, 0.05, 500), ctr = new OrbitControls(cam, renderer.domElement); ctr.enableDamping = true; ctr.zoomToCursor = true; ctr.maxPolarAngle = Math.PI * 0.55;
    const look = (x, y, d) => { ctr.target.set(x, y, 0); cam.position.set(x + d * 0.15, y + d * 0.35, d); ctr.update(); }, first = Object.values(B.zc)[0]; look(first ? first.cx : 0, 1.2, 7);
    const S = { renderer, scene, cam, ctr, B, look, lit: [] }; st.current = S; let alive = true; const ray = new THREE.Raycaster();
    const loop = () => { if (!alive) return; ctr.update(); const t = performance.now() / 1000; S.lit.forEach(m => { m.material.emissiveIntensity = 0.5 + 0.4 * Math.sin(t * 5); }); renderer.render(scene, cam); requestAnimationFrame(loop); }; loop();
    const unlit = () => { S.lit.forEach(m => { m.material.emissive.set(m.userData.col); m.material.emissiveIntensity = 0.12; m.scale.set(1, 1, 1); }); S.lit = []; };
    const onClick = e => { const r = renderer.domElement.getBoundingClientRect(), v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(v, cam);
      const h = ray.intersectObjects(B.pick, false)[0]; unlit(); if (!h) { setInfo(null); return; } const o = h.object;
      if (o.userData.net) { B.wires.filter(m => m.userData.net === o.userData.net).forEach(m => { m.material = m.material.clone(); m.material.emissive.set('#facc15'); S.lit.push(m); }); }
      setInfo(Object.assign({}, o.userData.card, o.userData.net ? { n: S.lit.length } : {})); };
    renderer.domElement.addEventListener('click', onClick);
    const onR = () => { const w = el.clientWidth || W; renderer.setSize(w, height); cam.aspect = w / height; cam.updateProjectionMatrix(); }; window.addEventListener('resize', onR);
    if (typeof window !== 'undefined') window.__sanamWiring = { zones: Object.keys(B.zc), go: id => { const z = B.zc[id]; if (z) look(z.cx, 1.2, Math.max(4, (z.x1 - z.x0) * 0.9)); }, n: B.wires.length };
    return () => { alive = false; window.removeEventListener('resize', onR); renderer.domElement.removeEventListener('click', onClick); scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); freeRenderer(renderer); if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement); st.current = null; }; }, [key, height]);
  useEffect(() => { const S = st.current; if (!S) return; S.ctr.mouseButtons.LEFT = hand ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE; S.ctr.touches.ONE = hand ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE; S.renderer.domElement.style.cursor = hand ? 'grab' : ''; }, [hand, key]);
  if (!spec) return <div className="mute">صمّم النظام أول (الألواح والانفيرتر والـ strings) عشان تطلع التوصيلات.</div>;
  if (spec.err) return <div className="mute">ما قدرت أبني رسمة التوصيلات: {spec.err}</div>;
  const go = id => { const S = st.current, z = S && S.B.zc[id]; if (z) S.look(z.cx, 1.2, Math.max(4, (z.x1 - z.x0) * 0.9)); };
  const used = [...new Set(spec.panels.flatMap(p => p.els.flatMap(e => (e.pin || []).concat(e.pout || []).map(tOf))))].filter(t => COND[t]);
  return <div className="x-w3d" style={{ position: 'relative' }}>
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '4px 0', alignItems: 'center' }}><b style={{ fontSize: 13 }}>{spec.title}</b></div>
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '4px 0' }}>{spec.zones.map(z => <button key={z.id} className="sm" onClick={() => go(z.id)}>📍 {z.title}</button>)}
      <button className="sm" style={{ background: hand ? '#1d4ed8' : '', color: hand ? '#fff' : '' }} onClick={() => setHand(h => !h)}>✋ {hand ? 'اليد شغالة' : 'اليد (سحب)'}</button></div>
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 12, margin: '2px 0 6px' }}>{used.map(t => <span key={t} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><i style={{ width: 22, height: 6, borderRadius: 3, background: t === 'PE' ? 'repeating-linear-gradient(90deg,#16a34a 0 6px,#facc15 6px 10px)' : COND[t], display: 'inline-block' }} />{COND_AR[t] || t}</span>)}</div>
    {err ? <div className="mute">ما قدرت أشغّل الـ 3D هون ({err}).</div> : <div ref={box} style={{ width: '100%', height, borderRadius: 10, overflow: 'hidden', border: '1px solid #cbd5e1' }} />}
    <div className="mute" style={{ fontSize: 12 }}>كل جهاز مرسوم مفتوح: الموصل بيدخل على البرغي الشمال ويطلع من اليمين. اضغط على أي سلك: بيضوي الموصل كله من أول ما يدخل لحد ما يوصل (عبر الفيوز والمفتاح والقاطع لحد القضيب). اضغط على أي جهاز لمواصفاته.</div>
    {info ? <div style={{ position: 'absolute', top: 70, insetInlineEnd: 8, maxWidth: 420, maxHeight: 'calc(100% - 80px)', overflow: 'auto', background: 'rgba(15,23,42,.92)', color: '#fff', borderRadius: 10, padding: '10px 12px', fontSize: 13, lineHeight: 1.6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><b style={{ color: '#fde68a' }}>{info.title}</b><button className="sm" onClick={() => setInfo(null)}>✕</button></div>
      {(info.lines || []).filter(Boolean).map((t, i) => <div key={i} dir="auto">{t}</div>)}
      {info.n ? <div style={{ opacity: 0.8 }}>💡 {info.n} قطعة سلك مضوية على نفس الموصل</div> : null}
      {(() => { const G = glossFor([info.title].concat(info.lines || [])); return G.length ? <details style={{ marginTop: 6, borderTop: '1px solid #475569', paddingTop: 4 }}><summary style={{ cursor: 'pointer', fontWeight: 700 }}>📖 شو يعني كل اختصار</summary>
        {G.map((g, i) => <div key={i} style={{ padding: '3px 0', fontSize: 12.5 }}><b>{g.k}</b>: {g.d}</div>)}</details> : null; })()}</div> : null}
  </div>; }
