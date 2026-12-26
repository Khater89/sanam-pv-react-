/* Roof objects: presets with typical Jordanian sizes and heights above the roof (m), and a height guess from the object's name.
   Heights are estimates; the user can always overwrite them. */
export const OBJ_PRESETS = [
  { kind: 'stair', name: 'بيت درج', h: 3.0, w: 3, l: 4, color: '#94a3b8' },
  { kind: 'stairTank', name: 'بيت درج فوقه خزانات', h: 4.6, w: 3, l: 4, top: { h: 1.6, k: 0.7 }, color: '#94a3b8' },
  { kind: 'roomTank', name: 'غرفة فوقها خزانات', h: 4.4, w: 3, l: 3, top: { h: 1.6, k: 0.7 }, color: '#a8a29e' },
  { kind: 'tank', name: 'خزان ماء', h: 1.6, w: 1.3, l: 1.3, color: '#e2e8f0' },
  { kind: 'tankStand', name: 'خزانات على قاعدة حديد', h: 2.6, w: 2.6, l: 1.4, color: '#e2e8f0' },
  { kind: 'heater', name: 'سخان شمسي', h: 1.8, w: 2.0, l: 2.0, color: '#1e3a8a' },
  { kind: 'ac', name: 'وحدة مكيف خارجية', h: 0.9, w: 0.9, l: 0.4, color: '#f8fafc' },
  { kind: 'room', name: 'غرفة', h: 2.8, w: 3, l: 3, color: '#a8a29e' },
  { kind: 'laundry', name: 'غرفة غسيل', h: 2.6, w: 2.5, l: 2, color: '#a8a29e' },
  { kind: 'dish', name: 'صحن ستالايت', h: 1.2, w: 1, l: 1, color: '#cbd5e1' },
  { kind: 'wall', name: 'جدار', h: 1.0, w: 4, l: 0.2, color: '#d6d3d1' },
  { kind: 'vent', name: 'مدخنة / فتحة تهوية', h: 1.0, w: 0.5, l: 0.5, color: '#78716c' },
  { kind: 'elev', name: 'غرفة مصعد', h: 3.5, w: 2.5, l: 2.5, color: '#94a3b8' },
  { kind: 'opening', name: 'منور / فتحة بالسطح', h: 0, w: 3, l: 3, color: '#1f2937' },
  { kind: 'panels', name: 'ألواح شمسية موجودة', h: 1.5, w: 4, l: 2.5, block: true, color: '#1e3a8a' },
  { kind: 'keepout', name: 'منطقة ممنوعة (ممر)', h: 0, w: 4, l: 1, block: true, color: '#fca5a5' },
  { kind: 'slope', name: 'سقف قرميد مائل', h: 2.5, w: 6, l: 5, block: true, color: '#b45309' }, // a pitched (tile) roof part: no flat-roof structure over it; h = ridge above the flat roof (shade)
  { kind: 'neighbour', name: 'عمارة مجاورة', h: 6, w: 12, l: 15, ref: 'ground', color: '#64748b' },
];
export const presetOf = k => OBJ_PRESETS.find(p => p.kind === k) || null;

/* guess kind/height from a free-text name (Arabic or English); the more specific rules come first */
const RULES = [
  [/(درج|stair).*(خزان|tank)|(خزان|tank).*(درج|stair)/i, 'stairTank'],
  [/(غرف|غسيل|room|laundry).*(خزان|tank)|(خزان|tank).*(غرف|غسيل|room|laundry)/i, 'roomTank'],
  [/(منور|فتحة|سكاي|skylight|opening|courtyard)/i, 'opening'],
  [/(قرميد|مائل|جملون|tile roof|pitched|sloped)/i, 'slope'],
  [/(ممر|ممنوع|keep ?out|walkway)/i, 'keepout'],
  [/(ألواح|الواح|panel|pv)/i, 'panels'],
  [/(مصعد|elevator|lift)/i, 'elev'],
  [/(درج|stair)/i, 'stair'],
  [/(قاعدة|ستاند|stand|حديد).*(خزان|tank)|(خزان|tank).*(قاعدة|ستاند|stand|حديد)/i, 'tankStand'],
  [/(سخان|heater)/i, 'heater'],
  [/(خزان|tank)/i, 'tank'],
  [/(مكيف|كمبروسر|كمبريسر|ac\b|a\/c|condens)/i, 'ac'],
  [/(غسيل|laundry)/i, 'laundry'],
  [/(ستالايت|ستلايت|صحن|dish|satellite)/i, 'dish'],
  [/(مدخن|شفاط|تهوي|vent|chimney)/i, 'vent'],
  [/(جدار|سور|درابزين|wall|rail)/i, 'wall'],
  [/(عمار|بناي|مبنى مجاور|building|neighbo)/i, 'neighbour'],
  [/(غرف|room)/i, 'room'],
];
export function guessKind(name) { const s = String(name || ''); for (const [re, k] of RULES) if (re.test(s)) return k; return null; }

/* rectangle object → polygon (centre, width along x before rotation, length along y, rotation ° clockwise from North) */
export function rectPts(r) { const a = (+r.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), w = (+r.w || 1) / 2, l = (+r.l || 1) / 2;
  return [[-w, -l], [w, -l], [w, l], [-w, l]].map(([x, y]) => [Math.round((r.cx + x * c + y * s) * 1000) / 1000, Math.round((r.cy - x * s + y * c) * 1000) / 1000]); }

/* a four-corner right-angled object → its box: centre, width (first side), length, angle of the first side; null = drawn point by point */
export function boxOf(P) { if (!P || P.length !== 4) return null; const a = [P[1][0] - P[0][0], P[1][1] - P[0][1]], b = [P[3][0] - P[0][0], P[3][1] - P[0][1]], w = Math.hypot(a[0], a[1]), l = Math.hypot(b[0], b[1]);
  if (!(w > 0.05 && l > 0.05) || Math.abs(a[0] * b[0] + a[1] * b[1]) > 0.03 * w * l || Math.hypot(P[0][0] + P[2][0] - P[1][0] - P[3][0], P[0][1] + P[2][1] - P[1][1] - P[3][1]) > 0.05 * Math.max(w, l)) return null;
  return { cx: (P[0][0] + P[2][0]) / 2, cy: (P[0][1] + P[2][1]) / 2, w, l, a: Math.atan2(a[1], a[0]), x: [a[0] / w, a[1] / w], y: [b[0] / l, b[1] / l] }; }
/* the real shape seen from above, for the 2D plans: circles { c, r } and lines { a, b } in world metres */
export function objMarks(B) { const q = boxOf(B && B.pts); if (!q) return []; const at = (u, v) => [q.cx + q.x[0] * u + q.y[0] * v, q.cy + q.x[1] * u + q.y[1] * v], m = Math.min(q.w, q.l), row = (u0, v0, u1, v1) => ({ a: at(u0, v0), b: at(u1, v1) });
  if (B.kind === 'tank') return [{ c: at(0, 0), r: m / 2 }, { c: at(0, 0), r: m * 0.17 }];
  if (B.kind === 'ac') return [{ c: at(q.w > q.l ? -q.w * 0.12 : 0, q.w > q.l ? 0 : -q.l * 0.12), r: m * 0.4 }];
  if (B.kind === 'dish') return [{ c: at(0, 0), r: m / 2 }];
  if (B.kind === 'stair' || B.kind === 'stairTank') { const along = q.l >= q.w, L = along ? q.l : q.w, W = along ? q.w : q.l, n = Math.max(3, Math.round(L * 0.7 / 0.3)), T = []; // two flights: the treads and the line between them
    for (let i = 0; i <= n; i++) { const s = -L / 2 + 0.2 + i * (L * 0.7) / n; T.push(along ? row(-W / 2 + 0.2, s, W / 2 - 0.2, s) : row(s, -W / 2 + 0.2, s, W / 2 - 0.2)); } T.push(along ? row(0, -L / 2 + 0.2, 0, L * 0.2 + 0.2) : row(-L / 2 + 0.2, 0, L * 0.2 + 0.2, 0)); return T; }
  if (B.kind === 'tankStand') { const n = Math.max(1, Math.round(q.w / Math.max(0.8, q.l))), d = q.w / n; return Array.from({ length: n }, (_, i) => ({ c: at(-q.w / 2 + d * (i + 0.5), 0), r: Math.min(d, q.l) / 2 * 0.92 })); }
  if (B.kind === 'heater') return [row(-q.w / 2, q.l * 0.25, q.w / 2, q.l * 0.25)].concat([-0.25, 0, 0.25].map(k => row(q.w * k, -q.l / 2, q.w * k, q.l * 0.25)));
  return []; }

/* name labels of the objects on a drawing: three or more equal tanks / AC units share one label («10 × خزان ماء · 1.6 m») in the middle of the group; the selected one
   always shows its own. → for each object null (its own label), '' (none, the group carries it) or { t, at } */
export function groupLabels(L, sel) { const G = {}, out = (L || []).map(() => null); (L || []).forEach((b, i) => { if ((b.kind !== 'tank' && b.kind !== 'ac') || i === sel || !b.pts || b.pts.length < 3) return; const k = b.kind + '|' + (+b.h || 0) + '|' + (b.ref || ''); (G[k] = G[k] || []).push(i); });
  Object.values(G).forEach(g => { if (g.length < 3) return; const c = [0, 0]; g.forEach(i => { const P = L[i].pts; P.forEach(p => { c[0] += p[0] / P.length / g.length; c[1] += p[1] / P.length / g.length; }); out[i] = ''; }); out[g[0]] = { t: g.length + ' × ' + presetOf(L[g[0]].kind).name, at: c }; });
  return out; }
