/* Sanam PV — cable derating (correction) factors, for every design type (rooftop, ground, utility; DC, AC, battery, MV).
   Iz (what the cable carries where it is laid) = I0 (table value at the reference conditions) × k_temperature × k_grouping × k_soil × k_depth.
   Sources (values as published in the cable makers' technical data that reproduce the standards):
   - IEC 60364-5-52 Annex B (LV, XLPE 90 °C): ambient air B.52.14, ground B.52.15, soil resistivity B.52.16, grouping B.52.17 / B.52.18 / B.52.19,
     method D ratings B.52.3 — as tabulated in EUPEN "Technical data for LV power cables 0.6/1 kV" ed. 05-2022.
   - EN 50618 / H1Z2Z2-K (120 °C conductor, 60 °C reference ambient): ratings and the ambient factor — EUPEN "Technical data for harmonised cables" ed. 03-2024.
   - IEC 60502-2 / IEC 60287 MV XLPE single core (18/30 kV, 90 °C, ground 20 °C, 0.8 m, 1.5 K·m/W): EUPEN "Technical data for MV XLPE cables" ed. 09-2023.
   - Design ambient for utility plants in Jordan: 50 °C (MEMR IRPP template for PV plants, §3.4.2.4). */

const lerp = (T, x) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const [a, fa] = T[i - 1], [b, fb] = T[i]; return fa + (fb - fa) * (x - a) / (b - a); } return T[T.length - 1][1]; };
const step = (T, n) => { for (const [k, f] of T) if (k >= n) return f; return T[T.length - 1][1]; }; // grouping: the factor of the next listed count at or above n (safe side: more circuits = lower factor)
const r2 = x => Math.round(x * 100) / 100;

export const TAB = {
  airXLPE: [[10, 1.15], [15, 1.12], [20, 1.08], [25, 1.04], [30, 1], [35, 0.96], [40, 0.91], [45, 0.87], [50, 0.82], [55, 0.76], [60, 0.71], [65, 0.65], [70, 0.58], [75, 0.5], [80, 0.41]], // B.52.14, ref 30 °C
  gndXLPE: [[10, 1.07], [15, 1.04], [20, 1], [25, 0.96], [30, 0.93], [35, 0.89], [40, 0.85], [45, 0.8], [50, 0.76]], // B.52.15, ref 20 °C
  pv: [[60, 1], [70, 0.92], [80, 0.84], [90, 0.75]], // EN 50618 H1Z2Z2-K, ref 60 °C
  soilDuct: [[0.5, 1.28], [0.7, 1.2], [1, 1.18], [1.5, 1.1], [2, 1.05], [2.5, 1], [3, 0.96]], // B.52.16, cables in buried ducts, ref 2.5 K·m/W
  soilDirect: [[0.5, 1.88], [0.7, 1.62], [1, 1.5], [1.5, 1.28], [2, 1.12], [2.5, 1], [3, 0.9]], // B.52.16, direct buried
  grpBunch: [[1, 1], [2, 0.8], [3, 0.7], [4, 0.65], [5, 0.6], [6, 0.57], [7, 0.54], [8, 0.52], [9, 0.5], [12, 0.45], [16, 0.41], [20, 0.38]], // B.52.17 item 1: bunched / in conduit
  grpTray: [[1, 1], [2, 0.85], [3, 0.79], [4, 0.75], [5, 0.73], [6, 0.72], [7, 0.72], [8, 0.71], [9, 0.7]], // B.52.17 item 2: single layer on a wall / tray, touching
  grpDuct: [[1, 1], [2, 0.85], [4, 0.7], [6, 0.6], [10, 0.49], [20, 0.34]], // B.52.19: multi-core in single-way ducts, touching
  grpDuct25: [[1, 1], [2, 0.9], [4, 0.8], [6, 0.8], [10, 0.72], [20, 0.63]], // same, ducts 0.25 m apart
  grpDirect: [[1, 1], [2, 0.75], [3, 0.65], [4, 0.6], [6, 0.5], [12, 0.36], [20, 0.29]], // B.52.18: direct buried, touching
  grpDirect25: [[1, 1], [2, 0.9], [3, 0.8], [4, 0.75], [6, 0.7], [12, 0.59], [20, 0.53]], // same, 0.25 m apart
  mvGnd: [[10, 1.07], [15, 1.04], [20, 1], [25, 0.96], [30, 0.93], [35, 0.89], [40, 0.85], [45, 0.8], [50, 0.76]], // MV XLPE ground temperature, ref 20 °C
  mvDepth: [[0.5, 1.04], [0.8, 1], [1, 0.98], [1.5, 0.95], [2, 0.93], [3, 0.9]], // MV single core direct buried ≤ 185 mm², ref 0.8 m
  mvSoil: [[0.7, 1.32], [0.8, 1.26], [0.9, 1.21], [1, 1.16], [1.5, 1], [2, 0.89], [2.5, 0.81], [3, 0.74]], // MV single core direct buried, ref 1.5 K·m/W
  mvGrp: [[1, 1], [2, 0.83], [3, 0.73], [4, 0.68], [5, 0.64], [6, 0.6]] // MV trefoil circuits direct in ground, 0.2 m apart (2: 0.83, 3: 0.73 published; 4–6 extrapolated on the safe side)
};
export const SRC = {
  air: 'IEC 60364-5-52 جدول B.52.14 (XLPE، مرجع 30°C)', gnd: 'IEC 60364-5-52 جدول B.52.15 (مرجع 20°C)', pv: 'EN 50618 (كابل H1Z2Z2-K، مرجع 60°C)',
  soil: 'IEC 60364-5-52 جدول B.52.16 (مرجع 2.5 K·m/W)', grpB: 'IEC 60364-5-52 جدول B.52.17 بند 1 (مجمّعة / بماسورة)', grpT: 'IEC 60364-5-52 جدول B.52.17 بند 2 (طبقة وحدة على حامل)',
  grpD: 'IEC 60364-5-52 جدول B.52.19 (مواسير مدفونة)', grpDD: 'IEC 60364-5-52 جدول B.52.18 (دفن مباشر)', mv: 'IEC 60502-2 / IEC 60287 (MV XLPE 18/30 kV، مرجع أرض 20°C، 0.8 m، 1.5 K·m/W)',
  irpp: 'وثيقة IRPP لمحطات PV — وزارة الطاقة الأردنية: حرارة تصميم المعدات 50°C' };

/* the base ampacity tables the factors apply to (A, single circuit at the reference conditions) */
export const BASE = {
  pvAir: [[4, 55], [6, 70], [10, 98], [16, 132], [25, 176], [35, 218], [50, 276], [70, 347], [95, 416], [120, 488], [150, 566], [185, 644], [240, 775]], // H1Z2Z2-K single in free air, 60 °C
  pvSurf2: [[4, 44], [6, 57], [10, 79], [16, 107], [25, 142], [35, 176], [50, 221], [70, 278], [95, 333], [120, 390], [150, 453], [185, 515], [240, 620]], // H1Z2Z2-K two loaded touching on a surface (tray, under the modules)
  acWall: [[10, 70], [16, 94], [25, 119], [35, 148], [50, 180], [70, 232], [95, 282], [120, 328], [150, 379], [185, 434], [240, 514]], // Cu XLPE multicore, 3 loaded, on a wall / tray (method C), 30 °C
  d1two: [[4, 43], [6, 53], [10, 71], [16, 91], [25, 116], [35, 139], [50, 164], [70, 203], [95, 239], [120, 271], [150, 306], [185, 343], [240, 395], [300, 446]], // Cu XLPE, 2 loaded, in buried duct (D1), 20 °C — used for buried DC (safe: rated as a 90 °C cable)
  d2three: [[2.5, 30], [4, 39], [6, 49], [10, 65], [16, 84], [25, 107], [35, 129], [50, 153], [70, 188], [95, 226], [120, 257], [150, 287], [185, 324], [240, 375], [300, 419]], // Cu XLPE, 3 loaded, direct buried (D2)
  d1three: [[2.5, 28], [4, 36], [6, 44], [10, 58], [16, 75], [25, 96], [35, 115], [50, 135], [70, 167], [95, 197], [120, 223], [150, 251], [185, 281], [240, 324], [300, 365]], // Cu XLPE, 3 loaded, in buried duct (D1)
  mvAl: [[50, 152], [70, 186], [95, 221], [120, 252], [150, 281], [185, 317], [240, 367], [300, 414], [400, 470], [500, 530], [630, 600]], // Al XLPE 18/30 kV single core, trefoil, direct buried
  mvCu: [[50, 196], [70, 239], [95, 285], [120, 323], [150, 361], [185, 406], [240, 469], [300, 526], [400, 590], [500, 650], [630, 730]]
};
export const MV_X = [[50, 0.145], [70, 0.136], [95, 0.129], [120, 0.124], [150, 0.121], [185, 0.117], [240, 0.112], [300, 0.109], [400, 0.105], [500, 0.101], [630, 0.098]]; // Ω/km trefoil 18/30 kV (630: extrapolated)
export const MV_R_AL = [[50, 0.825], [70, 0.568], [95, 0.411], [120, 0.325], [150, 0.265], [185, 0.211], [240, 0.166], [300, 0.13], [400, 0.102], [500, 0.08], [630, 0.064]]; // Ω/km Al at 90 °C AC (50 and 240 mm² from EUPEN MV table 1.3, the rest IEC 60228 DC × 1.28, approx.)

/* Jordan defaults (editable): what each one assumes */
export const JO = {
  tAir: 45, tAirUtil: 50, tRoofDC: 70, tGnd: 30, rho: 2.5, depth: 0.8, depthMV: 1.0,
  why: { tAir: 'أعلى حرارة هواء صيفية تقريبية بمعظم مناطق الأردن (افتراض قابل للتعديل)', tAirUtil: SRC.irpp, tRoofDC: 'كابل الـ DC تحت الألواح بالصيف بيوصل حرارة محيطه ~70°C (افتراض تصميم محافظ)',
    tGnd: 'حرارة التربة على عمق 0.7–1 m بصيف الأردن (افتراض محافظ، المرجع 20°C)', rho: 'تربة صحراوية جافة: 2.5 K·m/W (المرجع نفسه، والرمل الجاف ممكن يوصل 3)', depth: 'عمق خندق الـ LV المرجعي 0.7–0.8 m', depthMV: 'خندق الـ MV عادة 1.0 m مع شريط تحذير' } };

/* o: { cable: 'pv'|'lv'|'mv', method: 'air'|'tray'|'conduit'|'duct'|'buried', tAir, tGnd, rho, n (circuits laid together), spaced (0.25 m apart), depth }
   returns { k, parts: [{ k: name, v: factor, why, src }], base: table key, txt: one-line explanation } */
export function factors(o) { const parts = [], m = o.method || 'air', n = Math.max(1, Math.round(+o.n || 1)), cab = o.cable || 'lv';
  const push = (k, v, why, src) => parts.push({ k, v: r2(v), why, src });
  if (cab === 'mv') { const tg = +o.tGnd || JO.tGnd, rho = +o.rho || JO.rho, d = +o.depth || JO.depthMV;
    push('حرارة الأرض', lerp(TAB.mvGnd, tg), tg + '°C', SRC.mv); push('مقاومة التربة الحرارية', lerp(TAB.mvSoil, rho), rho + ' K·m/W', SRC.mv); push('عمق الدفن', lerp(TAB.mvDepth, d), d + ' m', SRC.mv);
    if (n > 1) push('تجميع الدوائر', step(TAB.mvGrp, n), n + ' دوائر trefoil بالخندق، 0.2 m بينهم', SRC.mv); }
  else if (m === 'buried' || m === 'duct') { const tg = +o.tGnd || JO.tGnd, rho = +o.rho || JO.rho;
    push('حرارة الأرض', lerp(TAB.gndXLPE, tg), tg + '°C (المرجع 20°C)', SRC.gnd);
    push('مقاومة التربة الحرارية', lerp(m === 'duct' ? TAB.soilDuct : TAB.soilDirect, rho), rho + ' K·m/W' + (m === 'duct' ? ' (مواسير)' : ' (دفن مباشر)'), SRC.soil);
    if (n > 1) push('تجميع الدوائر', step(m === 'duct' ? (o.spaced ? TAB.grpDuct25 : TAB.grpDuct) : (o.spaced ? TAB.grpDirect25 : TAB.grpDirect), n), n + ' دوائر بنفس الخندق' + (o.spaced ? '، 0.25 m بينهم' : '، متلاصقة'), m === 'duct' ? SRC.grpD : SRC.grpDD); }
  else { const t = +o.tAir || JO.tAir;
    if (cab === 'pv') push('حرارة المحيط', lerp(TAB.pv, t), t + '°C (المرجع 60°C)', SRC.pv); else push('حرارة المحيط', lerp(TAB.airXLPE, t), t + '°C (المرجع 30°C)', SRC.air);
    if (n > 1) push('تجميع الدوائر', step(m === 'conduit' ? TAB.grpBunch : TAB.grpTray, n), n + ' دوائر ' + (m === 'conduit' ? 'بنفس الماسورة/المجرى' : 'جنب بعض على الحامل'), m === 'conduit' ? SRC.grpB : SRC.grpT); }
  const k = r2(parts.reduce((a, p) => a * p.v, 1));
  return { k, parts, method: m, txt: 'معامل التخفيض = ' + (parts.length ? parts.map(p => p.v).join(' × ') + ' = ' + k : '1') + ' (' + parts.map(p => p.k + ' ' + p.why).join('، ') + ')' }; }

/* which base table a cable uses for its laying method */
export function baseFor(cable, method) { if (cable === 'mv') return BASE.mvAl;
  if (cable === 'pv') return method === 'buried' || method === 'duct' ? BASE.d1two : method === 'air' ? BASE.pvAir : BASE.pvSurf2;
  return method === 'buried' ? BASE.d2three : method === 'duct' ? BASE.d1three : null; } // null: keep the caller's air table (method C)

export const METHODS = { air: 'بالهواء (معلّق/على حامل مفتوح)', tray: 'على حامل/تحت الألواح، متلاصقة', conduit: 'بماسورة أو مجرى', duct: 'مواسير مدفونة', buried: 'دفن مباشر بخندق' };
