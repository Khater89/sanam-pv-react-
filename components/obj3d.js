/* roof objects in their real shape for the 3D view, built to the object's own width × length × height: upright water tank, tanks on a steel stand, stair room
   with its door and roof slab, split AC outdoor unit with the fan, thermosyphon solar heater, dish. null = no special shape (the plain block is drawn). */
import * as THREE from 'three';
import { boxOf } from '@/lib/engine/objects';

export function obj3D(B, base, H, on) { const q = boxOf(B.pts); if (!q || !(H > 0.1)) return null; const g = new THREE.Group(), { w, l } = q, m = Math.min(w, l);
  const M = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: on ? '#f59e0b' : c, roughness: 0.75, emissive: on ? '#7c2d12' : '#000000', emissiveIntensity: on ? 0.25 : 0 }, o));
  const add = (geo, mat, x, y, z) => { const k = new THREE.Mesh(geo, mat); k.position.set(x || 0, y || 0, z || 0); k.castShadow = k.receiveShadow = true; g.add(k); return k; }, box = (a, h, d, mat, x, y, z) => add(new THREE.BoxGeometry(a, h, d), mat, x, y, z), cyl = (r0, r1, h, mat, x, y, z) => add(new THREE.CylinderGeometry(r0, r1, h, 28), mat, x, y, z);
  /* an upright polyethylene tank: ribbed body, domed shoulder, screwed lid */
  const tank = (r, h, x, y0, z) => { const mat = M('#f1f5f9', { roughness: 0.45 }), body = h * 0.8; cyl(r * 0.97, r * 0.97, body, mat, x, y0 + body / 2, z); for (let i = 0; i < 5; i++) cyl(r, r, body * 0.06, mat, x, y0 + body * (0.1 + i * 0.2), z);
    cyl(r * 0.36, r * 0.97, h * 0.14, mat, x, y0 + body + h * 0.07, z); cyl(r * 0.33, r * 0.33, h * 0.06, M('#334155'), x, y0 + h * 0.97, z); };
  const room = (h, door) => { const wall = M('#e7dcc6', { roughness: 0.95 }), slab = Math.min(0.2, h * 0.1); box(w - 0.12, h - slab, l - 0.12, wall, 0, (h - slab) / 2, 0); box(w, slab, l, M('#c9bda5'), 0, h - slab / 2, 0);
    if (door) { const dh = Math.min(2.1, h * 0.75), dw = Math.min(0.95, w * 0.5); box(dw + 0.12, dh + 0.06, 0.05, M('#94a3b8'), 0, (dh + 0.06) / 2, l / 2 - 0.05); box(dw, dh, 0.05, M('#64748b', { metalness: 0.4 }), 0, dh / 2, l / 2 - 0.02); box(0.05, 0.14, 0.05, M('#e2e8f0'), dw * 0.36, dh * 0.5, l / 2 + 0.02);
      box(0.03, 0.5, Math.min(0.9, l * 0.3), M('#bfdbfe', { roughness: 0.15, metalness: 0.2 }), w / 2 - 0.05, h * 0.62, 0); } };
  const onTop = h => { const n = Math.max(1, Math.floor(w / 1.4)), r = Math.min(w / n, l) * 0.42, y = H - h; for (let i = 0; i < n; i++) tank(Math.min(r, 0.7), h, -w / 2 + w / n * (i + 0.5), y, 0); };
  if (B.kind === 'tank') tank(m / 2, H, 0, 0, 0);
  else if (B.kind === 'stair' || B.kind === 'elev' || B.kind === 'room' || B.kind === 'laundry') room(H, true);
  else if ((B.kind === 'stairTank' || B.kind === 'roomTank') && H > 2.2) { room(H - 1.6, true); onTop(1.6); }
  else if (B.kind === 'tankStand' && H > 1.8) { const y = H - 1.6, st = M('#7c8794', { metalness: 0.7, roughness: 0.45 }); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => box(0.06, y, 0.06, st, a * (w / 2 - 0.05), y / 2, b * (l / 2 - 0.05))); box(w, 0.06, l, st, 0, y - 0.03, 0); const n = Math.max(1, Math.round(w / Math.max(0.8, l))); for (let i = 0; i < n; i++) tank(Math.min(w / n, l) * 0.46, 1.6, -w / 2 + w / n * (i + 0.5), y, 0); }
  else if (B.kind === 'ac') { const turn = l > w, a = turn ? l : w, d = turn ? w : l, k = new THREE.Group(), legs = Math.min(0.1, H * 0.15), body = M('#f3f4f6', { roughness: 0.5 }), dark = M('#374151'), h = H - legs; const R0 = g.children.length;
    box(a, h, d, body, 0, legs + h / 2, 0); [-1, 1].forEach(s => box(0.06, legs, d, dark, s * a * 0.36, legs / 2, 0)); const r = Math.min(h * 0.42, a * 0.34), x = -a * 0.12, z = d / 2 + 0.005, ring = add(new THREE.TorusGeometry(r, 0.02, 8, 32), dark, x, legs + h / 2, z); ring.castShadow = false;
    const disc = add(new THREE.CircleGeometry(r, 32), M('#9ca3af'), x, legs + h / 2, z); disc.castShadow = false; for (let i = 0; i < 4; i++) { const b = add(new THREE.BoxGeometry(r * 1.9, 0.02, 0.01), dark, x, legs + h / 2, z + 0.008); b.rotation.z = i * Math.PI / 4; b.castShadow = false; }
    box(0.04, h * 0.3, d * 0.6, dark, a / 2, legs + h * 0.3, 0); while (g.children.length > R0) k.add(g.children[R0]); if (turn) k.rotation.y = Math.PI / 2; g.add(k); }
  else if (B.kind === 'heater') { const r = Math.min(0.28, H * 0.2), st = M('#94a3b8', { metalness: 0.6 }), zb = -l / 2 + r, zf = l / 2, yb = H - 2 * r - 0.05, L = Math.hypot(yb - 0.15, zf - zb), t = add(new THREE.CylinderGeometry(r, r, w * 0.95, 24), M('#e5e7eb', { metalness: 0.5, roughness: 0.35 }), 0, H - r, zb); t.rotation.z = Math.PI / 2;
    const c = box(w * 0.92, 0.08, L, M('#1e3a8a', { roughness: 0.2, metalness: 0.3 }), 0, (yb + 0.15) / 2, (zb + zf) / 2); c.rotation.x = Math.atan2(yb - 0.15, zf - zb); [-1, 1].forEach(s => box(0.05, yb, 0.05, st, s * w * 0.42, yb / 2, zb)); }
  else if (B.kind === 'dish') { const r = m / 2, st = M('#94a3b8', { metalness: 0.6 }); cyl(0.04, 0.05, H * 0.6, st, 0, H * 0.3, 0); const d = add(new THREE.SphereGeometry(r * 1.15, 24, 8, 0, Math.PI * 2, 0, Math.PI / 3), M('#e5e7eb', { side: THREE.DoubleSide }), 0, H * 0.6, 0.1); d.rotation.x = -Math.PI * 0.75; d.position.z = -r * 0.5; d.position.y = Math.max(r, H - r); }
  else return null;
  g.position.set(q.cx, base, -q.cy); g.rotation.y = q.a; return g; }
