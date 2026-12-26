/* Sanam PV — cables, voltage drop, ohmic losses and protections (DC + AC), and the detailed single-line diagram.
   References: IEC 62548 (PV array design: string cable ≥ 1.25 Isc, fuses 1.5–2.4 Isc when ≥ 3 strings in parallel, Voc
   margin 1.2), IEC 60364-7-712, EN 50618 / H1Z2Z2-K (PV cable ampacity), IEC 60364-5-52 (AC cable ampacity, method C,
   XLPE Cu), IEC 61643-31/-11 (SPD), PVsyst "Ohmic losses" (loss fraction at STC). Values are for preliminary design. */
import { boards, BAR } from './busbar';
import { selectAC, selectDC, cmpTable } from './protect';
import J from './jo-rules';
import * as DR from './derate';
export { cmpTable };
const RHO = 0.0214; // Ω·mm²/m, copper at ~60 °C
const PV_AMP = [[4, 55], [6, 70], [10, 98], [16, 132], [25, 176], [35, 218]];                 // H1Z2Z2-K, single core in free air, 60 °C
const BAT_AMP = [[6, 54], [10, 75], [16, 100], [25, 135], [35, 170], [50, 210], [70, 260], [95, 320], [120, 370], [150, 425], [185, 490], [240, 580]]; // flexible Cu 90 °C, in air
const AC_AMP = [[2.5, 30], [4, 40], [6, 51], [10, 70], [16, 94], [25, 119], [35, 148], [50, 180], [70, 232], [95, 282], [120, 328], [150, 379], [185, 434], [240, 514]]; // Cu XLPE, method C, 30 °C
const FUSE = [10, 12, 15, 16, 20, 25, 30, 32, 40];
const MCB = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 320, 400, 500, 630, 800];
const DCBRK = [32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630];
const ISO_I = [16, 20, 25, 32, 40, 50, 63, 80, 100, 125];
const pick = (arr, v) => arr.find(x => x >= v - 1e-9) || arr[arr.length - 1];
const manTxt = s => s.man ? (s.A === s.auto ? ' (اخترته يدوياً، وهو نفس التلقائي.)' : ' ✍ اخترته يدوياً ' + s.A + ' mm² بدل التلقائي ' + s.auto + ' mm².' + (s.warn ? ' ⚠ ' + s.warn + '.' : ' ✓ بيحقق التيار وهبوط الجهد.')) : '';
const vClass = v => [600, 800, 1000, 1100, 1200, 1500].find(x => x >= v) || 1500;
export const AMP = { pv: PV_AMP, bat: BAT_AMP, ac: AC_AMP };
export const SEC = { dc: PV_AMP.map(x => x[0]), ac: AC_AMP.map(x => x[0]), bat: BAT_AMP.map(x => x[0]) };
export const DEF_ELEC = { Ik: 6, dvDC: 1.5, dvAC: 1.5, dvBat: 1, lDC: '', lAC: 10, lBat: 2, drop: 3, cosphi: 1, fuseMax: 25, auto: 1 };

/* manual section (mm²) from the user, kept even when it fails: the table then warns (Iz below the design current, or the drop above the limit) */
function size(table, Ireq, dvFn, dvMax, man) { if (+man > 0) { const r = table.find(x => x[0] === +man); if (r) { const ok = r[1] >= Ireq, okV = dvFn(r[0]) <= dvMax, auto = size(table, Ireq, dvFn, dvMax);
    return { A: r[0], Iz: r[1], man: true, auto: auto.A, warn: !ok ? 'أصغر من المطلوب: تحمّله ' + Math.round(r[1]) + ' A أقل من ' + Ireq.toFixed(1) + ' A' : !okV ? 'هبوط الجهد ' + dvFn(r[0]).toFixed(2) + '٪ أعلى من الحد ' + dvMax + '٪' : '' }; } }
  for (const [A, Iz] of table) if (Iz >= Ireq && dvFn(A) <= dvMax) return { A, Iz }; const L = table[table.length - 1]; return { A: L[0], Iz: L[1], over: true }; }

/* o: { m, inv, nInv, ns, nstr (per inverter), perMPPT, V (S.check V), kWp, kWac, stype, phase ('1ph'|'3ph'), bat: {V, maxA, hv} | null, P (DEF_ELEC overrides), lenDC: [one-way m per string] } */
export function design(o) {
  let protCostCB = 0; const P = Object.assign({}, DEF_ELEC, o.P || {}), m = o.m, v = o.inv, nStr = o.ns ? o.nstr * o.nInv : 0, vmp = o.ns * m.Vmp, cab = [], prot = [], notes = [];
  if (!m.Isc || !o.ns || !nStr) return null;
  // ---------- DC strings ----------
  const lens = o.lenDC && o.lenDC.length ? o.lenDC : new Array(nStr).fill(+P.lDC || 20), Lmax = Math.max(...lens), Lavg = lens.reduce((a, b) => a + b, 0) / lens.length;
  const Idc = 1.25 * m.Isc, Iz = A => A, dvS = A => 2 * Lmax * m.Imp * RHO / A / vmp * 100;
  /* derating: where and how each cable is laid (every design type) — lib/engine/derate.js */
  const gr = o.mount === 'ground', util = !!o.util, tAir = +P.tAir || (util ? DR.JO.tAirUtil : DR.JO.tAir), nPI = Math.max(1, o.nstr || 1);
  const mDC = P.mDC || (gr && !util ? 'duct' : 'tray'), nDC = +P.nDC || (mDC === 'duct' || mDC === 'buried' ? Math.ceil(nPI / 2) : nPI);
  const kD = DR.factors({ cable: 'pv', method: mDC, tAir: +P.tDC || (gr ? tAir + 15 : DR.JO.tRoofDC), tGnd: P.tGnd, rho: P.rho, n: nDC });
  const onSec = (T, secs) => T.filter(r => secs.indexOf(r[0]) >= 0);
  const sDC = size(onSec(DR.baseFor('pv', mDC), SEC.dc).map(([A, I]) => [A, I * kD.k]), Idc, dvS, +P.dvDC, P.secDC);
  const pDC = lens.reduce((a, L) => a + 2 * L * RHO / sDC.A * m.Imp * m.Imp, 0), pctDC = pDC / (o.kWp * 1000);
  cab.push({ id: 'dc', der: kD, warn: sDC.warn || '', man: !!sDC.man, k: 'كابل الـ Strings (DC)', spec: 'H1Z2Z2-K 1×' + sDC.A + ' mm² (+ و −)، EN 50618، 1.5 kV DC', n: nStr + ' string × 2', L: Lavg, Lmax, Ireq: Idc, Iz: sDC.Iz, dv: dvS(sDC.A), loss: pctDC,
    why: 'التيار التصميمي = 1.25 × Isc = 1.25 × ' + m.Isc + ' = ' + Idc.toFixed(1) + ' A (IEC 62548). التمديد: ' + DR.METHODS[mDC] + '، ' + kD.txt + '، فتحمّل الكابل = تحمّله بالجدول × ' + kD.k + '. هبوط الجهد لأطول string (' + Lmax.toFixed(0) + ' m) = 2·L·Imp·ρ/A ÷ Vmp ≤ ' + P.dvDC + '٪.' + (sDC.over ? ' ⚠ ما في مقطع بيحقق الشرطين، قلل الطول.' : '') + manTxt(sDC) });
  // ---------- DC main (combiner box → inverter) — only when the strings are grouped in combiner boxes (o.cb, from cbPlan) ----------
  const CB = o.cb && o.cb.boxes && o.cb.boxes.length ? o.cb : null; let sDM = null, pctDM = 0;
  if (CB) { const g = CB.gMax, Ig = 1.25 * m.Isc * g, LmA = CB.lenMain, Lm = Math.max(...LmA), nOut = Math.max(1, Math.round(LmA.length / Math.max(1, o.nInv)));
    const kM = DR.factors({ cable: 'pv', method: mDC, tAir: +P.tDC || (gr ? tAir + 15 : DR.JO.tRoofDC), tGnd: P.tGnd, rho: P.rho, n: nOut });
    const dvLim = Math.max(0.5, +P.dvDC - dvS(sDC.A)), dvM = A => 2 * Lm * m.Imp * g * RHO / A / vmp * 100;
    sDM = size(onSec(DR.baseFor('pv', mDC), SEC.dc).map(([A, I]) => [A, I * kM.k]), Ig, dvM, dvLim, P.secDM);
    const pM = CB.outs.reduce((a, x, i) => a + 2 * LmA[i] * RHO / sDM.A * (x * m.Imp) * (x * m.Imp), 0); pctDM = pM / (o.kWp * 1000);
    cab.push({ id: 'dcm', der: kM, warn: sDM.warn || '', man: !!sDM.man, k: 'كابل DC رئيسي (صندوق التجميع ← الانفيرتر)', spec: 'H1Z2Z2-K 1×' + sDM.A + ' mm² (+ و −)، EN 50618، 1.5 kV DC', n: LmA.length + ' خرج × 2', L: LmA.reduce((a, b) => a + b, 0) / LmA.length, Lmax: Lm, Ireq: Ig, Iz: sDM.Iz, dv: dvM(sDM.A), loss: pctDM,
      why: 'كل خرج من الصندوق بيحمل ' + g + ' strings على نفس الـ MPPT: التيار التصميمي = 1.25 × Isc × ' + g + ' = ' + Ig.toFixed(1) + ' A (IEC 62548، كابل الـ sub-array ≥ 1.25 × Isc تبعه). هبوط الجهد على أطول خرج (' + Lm.toFixed(0) + ' m) ≤ ' + dvLim.toFixed(2) + '٪ (اللي ضايل من ' + P.dvDC + '٪ بعد كابل الـ string). التمديد: ' + DR.METHODS[mDC] + '، ' + kM.txt + '.' + (sDM.over ? ' ⚠ ما في مقطع PV بيكفي، قرّب الصندوق من الانفيرتر أو قسّمه.' : '') });
    notes.push(CB.why); }
  const pctDCall = pctDC + pctDM;
  // ---------- DC protections ----------
  const perM = o.perMPPT || 1, VocMax = o.V ? o.V.vocMin : o.ns * m.Voc * 1.15, Ue = vClass(VocMax * 1.0), Ucpv = vClass(1.2 * o.ns * m.Voc);
  const SF = selectDC({ app: 'string', nPar: perM, Isc: m.Isc, V: VocMax, price: o.pprice });
  if (SF.need && SF.pick) prot.push({ side: 'DC', k: SF.pick.id === 'gPV' ? 'فيوز String (gPV)' : 'قاطع String (DC MCB)', spec: SF.In + ' A ' + (SF.pick.id === 'gPV' ? 'gPV' : 'DC 2P') + '، ' + Ue + ' V DC، ' + SF.pick.std, n: nStr * 2 + ' (على + و −)' + (CB ? '، داخل صناديق التجميع' : ''), why: perM + ' strings على نفس الـ MPPT: التيار العكسي ممكن يتجاوز تحمّل اللوح. 1.5 × Isc ≤ In ≤ 2.4 × Isc. انختار الأرخص المناسب.', cmp: [['حماية الـ Strings', SF.rows, SF.pick.id]], db: { kind: SF.pick.id, In: SF.In, poles: SF.pick.id === 'gPV' ? 1 : 2, V: VocMax, q: nStr * (SF.pick.id === 'gPV' ? 2 : 1) } });
  else notes.push('ما في حاجة لفيوزات String: عدد الـ strings على كل MPPT ' + perM + ' (أقل من 3، IEC 62548).');
  const Iiso = 1.25 * m.Isc * perM, isoI = pick(ISO_I, Iiso), nMppt = Math.ceil(nStr / perM);
  prot.push({ side: 'DC', k: 'مفتاح فصل DC (DC Isolator)', spec: isoI + ' A، ' + Ue + ' V DC، DC-PV2، IEC 60947-3، قابل للقفل', n: nMppt + ' (واحد لكل MPPT، قطبين)', db: { kind: 'ISO_DC', In: isoI, poles: 2, V: VocMax, q: nMppt }, why: 'Ie ≥ 1.25 × Isc × ' + perM + ' = ' + Iiso.toFixed(1) + ' A، Ue ≥ Voc عند أقل حرارة = ' + VocMax.toFixed(0) + ' V.' });
  prot.push({ side: 'DC', k: 'مانعة صواعق DC (SPD Type 2)', spec: 'Ucpv ' + Ucpv + ' V DC، In 20 kA، Imax 40 kA، Up ≤ 4 kV، IEC 61643-31', n: o.nInv + ' (عند مدخل الانفيرتر)', db: { kind: 'SPD_DC', V: Ucpv, q: o.nInv }, why: 'Ucpv ≥ 1.2 × Voc(STC) × Ns = ' + (1.2 * o.ns * m.Voc).toFixed(0) + ' V. لو الكابل من الألواح أطول من 10 m بتنحط وحدة كمان جنب الألواح.' });
  if (CB) { const nIn = CB.boxes.reduce((a, b) => a + b.strs.length, 0), mx = Math.max(...CB.boxes.map(b => b.strs.length)), fuse = perM >= 3;
    const unit = b => Math.round(90 + 7 * b.strs.length + 25 * b.outs), cbJD = CB.boxes.reduce((a, b) => a + unit(b), 0);
    prot.push({ side: 'DC', k: 'صندوق تجميع DC (PV Combiner Box)', spec: 'حتى ' + mx + ' مدخل string، ' + (fuse ? 'فيوزات gPV على + و − لكل string، ' : 'بدون فيوزات (string أو اثنين لكل MPPT)، ') + 'مفتاح فصل DC-PV2 لكل خرج، SPD Type 2 DC، ' + Ue + ' V DC، IP65، عزل مزدوج (Class II)، IEC 61439-2 / IEC 62548', n: CB.boxes.length + ' (' + nIn + ' string)', unit: Math.round(cbJD / CB.boxes.length), cost: cbJD, est: true, model: 'تقدير سوق', sup: 'تقديري',
      why: CB.why + ' الصندوق جنب الألواح، وكل MPPT إله خرج لحاله (ما بنجمع strings من MPPTs مختلفة). السعر تقديري: 90 JD للعلبة + 7 JD لكل مدخل + 25 JD لكل خرج (فصل وSPD).' });
    protCostCB = cbJD; }
  // ---------- battery ----------
  if (o.bat && o.bat.V) { const Vb = o.bat.V, Ib = Math.max(o.bat.maxA || 0, v.Pac * 1000 / (Vb * 0.95)), Lb = +P.lBat || 2, dvB = A => 2 * Lb * Ib * RHO / A / Vb * 100;
    const SB = selectDC({ app: 'battery', I: Ib, V: Vb, price: o.pprice }), In = SB.In, kB = DR.factors({ cable: 'lv', method: 'air', tAir: +P.tRoom || 40, n: 1 }), sB = size(BAT_AMP.map(([A, I]) => [A, I * kB.k]), In, dvB, +P.dvBat, P.secBat);
    cab.push({ id: 'bat', der: kB, warn: sB.warn || '', man: !!sB.man, k: 'كابل البطارية (DC)', spec: 'Cu مرن 1×' + sB.A + ' mm² (+ و −)، 1 kV', n: o.nInv + ' × 2', L: Lb, Lmax: Lb, Ireq: In, Iz: sB.Iz, dv: dvB(sB.A), loss: null,
      why: 'التيار = max(أقصى تيار البطارية، Pac ÷ (Vbat × 0.95)) = ' + Ib.toFixed(0) + ' A. الحماية ≥ 1.25 × التيار = ' + In + ' A، وتحمّل الكابل ≥ الحماية بعد معامل حرارة الغرفة ' + (+P.tRoom || 40) + '°C. هبوط الجهد ≤ ' + P.dvBat + '٪ على ' + Vb + ' V.' + manTxt(sB) });
    prot.push({ side: 'DC', k: 'حماية البطارية — ' + SB.pick.ar, spec: In + ' A DC، ' + (Vb > 100 ? vClass(Vb * 1.25) : 125) + ' V DC، قدرة قطع ≥ 20 kA DC، ' + SB.pick.std, n: o.nInv, why: 'In ≥ 1.25 × ' + Ib.toFixed(0) + ' A. لازم تكون DC وقريبة من البطارية قدر الإمكان.' + (Vb < 150 && In > 125 ? ' فوق 125 A ببطارية ليثيوم LV الفيوز أضمن لأنه تيار القصر DC عالي جداً.' : ''), cmp: [['حماية البطارية', SB.rows, SB.pick.id]], db: { kind: SB.pick.id, In, poles: 2, V: Vb * 1.25, q: o.nInv } });
  }
  // ---------- AC ----------
  const ph3 = o.phase === '3ph', Vn = ph3 ? 400 : 230, Iac = v.Pac * 1000 / (ph3 ? Math.sqrt(3) * 400 * P.cosphi : 230 * P.cosphi), Lac = +P.lAC || 10;
  const SA = selectAC({ I: Iac, Ik: +P.Ik || 6, ph3, app: 'inverter', price: o.pprice }), In = SA.In, dvA = A => (ph3 ? Math.sqrt(3) * Lac * Iac * RHO * P.cosphi : 2 * Lac * Iac * RHO) / A / Vn * 100;
  const mAC = P.mAC || (gr && !o.inRoom ? 'buried' : 'air'), kA = DR.factors({ cable: 'lv', method: mAC, tAir, tGnd: P.tGnd, rho: P.rho, n: +P.nAC || o.nInv || 1 }), bA = DR.baseFor('lv', mAC) || AC_AMP;
  const sA = size(onSec(bA, SEC.ac).map(([A, I]) => [A, I * kA.k]), In, dvA, +P.dvAC, P.secAC), pA = (ph3 ? 3 : 2) * Lac * RHO / sA.A * Iac * Iac * o.nInv, pctAC = pA / (o.kWac * 1000);
  const core = ph3 ? '5×' : '3×';
  cab.push({ id: 'ac', der: kA, warn: sA.warn || '', man: !!sA.man, k: 'كابل AC (انفيرتر ← اللوحة)', spec: 'Cu XLPE ' + core + sA.A + ' mm² (' + (ph3 ? 'L1 L2 L3 N PE' : 'L N PE') + ')، 0.6/1 kV', n: o.nInv, L: Lac, Lmax: Lac, Ireq: In, Iz: sA.Iz, dv: dvA(sA.A), loss: pctAC,
    why: 'Iac = ' + (ph3 ? 'Pac ÷ (√3 × 400)' : 'Pac ÷ 230') + ' = ' + Iac.toFixed(1) + ' A. القاطع ≥ 1.25 × Iac، والكابل ≥ القاطع بعد التخفيض. التمديد: ' + DR.METHODS[mAC] + '، ' + kA.txt + '. هبوط الجهد ≤ ' + P.dvAC + '٪.' + manTxt(sA) });
  const rcbo = SA.rcd && SA.rcd.id === 'RCBO', poles = ph3 ? '4P' : '2P';
  prot.push({ side: 'AC', k: rcbo ? 'قاطع AC مع حماية تسرب (RCBO)' : 'قاطع AC (' + SA.pick.id + ')', spec: In + ' A، ' + poles + '، ' + (SA.pick.id === 'MCB' ? 'منحنى ' + SA.curve : 'تريب قابل للضبط Ir = ' + (1.25 * Iac / In).toFixed(2) + ' × In') + '، Icu ≥ ' + SA.icu + ' kA (تيار القصر ' + SA.Ik + ' kA)' + (rcbo ? '، IΔn ' + SA.idn + ' mA Type A' : '') + '، ' + SA.pick.std, n: o.nInv,
    why: 'In ≥ 1.25 × Iac = ' + (1.25 * Iac).toFixed(1) + ' A، وIn ≤ Iz للكابل. قدرة القطع لازم تكون أكبر من تيار القصر المتوقع بنقطة التركيب. انختار الأرخص من الأنواع المناسبة.', cmp: [['قاطع الـ AC', SA.rows, SA.pick.id]].concat(SA.rcdRows.length ? [['حماية التسرب', SA.rcdRows, SA.rcd && SA.rcd.id]] : []), db: { kind: rcbo ? 'RCBO' : SA.pick.id, In, poles: ph3 ? 4 : 2, icu: SA.Ik, q: o.nInv } });
  if (SA.rcd && !rcbo) prot.push({ side: 'AC', k: 'حماية تسرب — ' + SA.rcd.ar, spec: 'Type A، ' + SA.idn + ' mA، ' + poles + ' ' + (SA.rcd.id === 'ELR' ? 'مع ملف فصل على الـ ' + SA.pick.id : pick([25, 40, 63, 80, 100, 125], In) + ' A') + '، ' + SA.rcd.std, n: o.nInv, db: { kind: SA.rcd.id, In: SA.rcd.id === 'ELR' ? 0 : pick([25, 40, 63, 80, 100, 125], In), poles: ph3 ? 4 : 2, rcd: 1, q: o.nInv }, why: 'Type A بيكفي إذا الانفيرتر بيمنع تيار DC المتسرب (مكتوب بالداتا شيت أو فيه عازل)، وإلا Type B (IEC 60364-7-712).' });
  prot.push({ side: 'AC', k: 'مانعة صواعق AC (SPD Type 2)', spec: 'Uc 275 V، In 20 kA، Imax 40 kA، ' + (ph3 ? '3P+N' : '1P+N') + '، IEC 61643-11', n: 1, db: { kind: 'SPD_AC', poles: ph3 ? 4 : 2, q: 1 }, why: 'عند لوحة التوزيع الرئيسية، وبتتأرض مع المانعة الـ DC على نفس قضيب التأريض.' });
  if (o.stype === 'grid' || o.stype === 'hybrid') { const mech = o.mech || 'netOn', MM = J.MECH[mech] || J.MECH.netOn; // the meters of the connection scheme (Regulation 58/2024)
    J.meters(mech, ph3 ? '3ph' : '1ph').forEach(mt => prot.push({ side: 'AC', k: mt.ar, spec: mt.spec + ' — ' + mt.where, n: 1, why: 'آلية "' + MM.ar + '": ' + mt.who + '. (' + MM.src + ')' }));
    prot.push({ side: 'AC', k: 'مفتاح فصل رئيسي قابل للقفل', spec: (ph3 ? '4P' : '2P') + '، عند نقطة الربط مع الشبكة', n: 1, why: 'شرط هيئة تنظيم قطاع الطاقة لأي نظام مربوط: تفصل منه شركة التوزيع النظام عن الشبكة.' }); }
  prot.push({ side: 'AC', k: 'التأريض', spec: 'PE أصفر/أخضر 6 mm² لكل هيكل، موصل ربط 16 mm² للقضيب، مقاومة أرضي ≤ 10 Ω', n: 1, why: 'ربط كل الهياكل المعدنية وإطارات الألواح ومانعات الصواعق على نقطة تأريض وحدة (IEC 60364-5-54).' });
  // protection prices (DB rows via o.pprice, else none)
  let protCost = protCostCB; prot.forEach(x => { if (!x.db || !o.pprice) return; const q = o.pprice(x.db.kind, x.db.In || 0, x.db.poles || 0, x.db); if (!q) return;
    x.model = q.model; x.sup = q.sup; x.unit = q.jd; x.cost = Math.round(q.jd * (x.db.q || 1) * 100) / 100; x.est = !q.verified; protCost += x.cost; });
  // cable schedule (runs × length × price)
  const pr = o.price || ((kind, A, c) => Math.round((0.075 * A * (c || 1) + (kind === 'ac' ? 0.3 : kind === 'battery' ? 0.25 : kind === 'earth' ? 0.08 : 0.15)) * 100) / 100), sch = [];
  sch.push({ k: 'DC Strings (+/−)', from: 'الألواح', to: CB ? 'صندوق التجميع' : 'الانفيرتر', spec: 'H1Z2Z2-K 1×' + sDC.A + ' mm²', runs: nStr * 2, L: Lavg, tot: 2 * lens.reduce((a, b) => a + b, 0), pm: pr('dc_pv', sDC.A, 1) });
  if (CB) sch.push({ k: 'DC رئيسي (+/−)', from: 'صندوق التجميع', to: 'الانفيرتر', spec: 'H1Z2Z2-K 1×' + sDM.A + ' mm²', runs: CB.lenMain.length * 2, L: CB.lenMain.reduce((a, b) => a + b, 0) / CB.lenMain.length, tot: 2 * CB.lenMain.reduce((a, b) => a + b, 0), pm: pr('dc_pv', sDM.A, 1) });
  const bc = cab.find(x => x.id === 'bat'); if (bc) sch.push({ k: 'البطارية (+/−)', from: 'البطاريات', to: 'الانفيرتر', spec: bc.spec.split('،')[0], runs: 2 * o.nInv, L: bc.L, tot: 2 * o.nInv * bc.L, pm: pr('battery', +bc.spec.match(/1×(\d+)/)[1], 1) });
  sch.push({ k: 'AC', from: 'الانفيرتر', to: 'لوحة التوزيع', spec: (ph3 ? '5×' : '3×') + sA.A + ' mm² XLPE', runs: o.nInv, L: Lac, tot: o.nInv * Lac, pm: pr('ac', sA.A, ph3 ? 5 : 3) });
  sch.push({ k: 'تأريض الهياكل (PE)', from: 'الهيكل والألواح', to: 'قضيب التأريض', spec: 'H07V-K 1×6 mm² أصفر/أخضر', runs: 1, L: Lmax + (+o.earthExtra || 0), tot: Lmax + (+o.earthExtra || 0), pm: pr('earth', 6, 1) });
  sch.push({ k: 'موصل التأريض الرئيسي', from: 'بار التأريض', to: 'القضيب', spec: 'H07V-K 1×16 mm²', runs: 1, L: 5 + (+o.earthExtra || 0), tot: 5 + (+o.earthExtra || 0), pm: pr('earth', 16, 1) });
  sch.forEach(r => { r.cost = r.tot * r.pm; }); const cabCost = sch.reduce((a, r) => a + r.cost, 0);
  const warns = cab.filter(x => x.warn).length;
  return { warns, cab, prot, notes, pctDC: pctDCall, pctAC, cb: CB, cbCost: protCostCB, dcRuns: CB ? CB.lenMain.length * 2 : nStr * 2, Iac, In, sDC, sA, P, sch, cabCost, protCost, nRuns: sch.reduce((a, r) => a + r.runs, 0) }; }

/* string routes: one-way length per string from its modules' centre to the inverter (Manhattan in the array frame + vertical drop + 2 m slack) */
export function routes(Y, toW, invPos, ns, drop) { if (!Y || !Y.n || !invPos) return null; const g = (Y.S - Y.nr * Y.mS) / Math.max(1, Y.nr - 1), cb = Math.cos(Y.b), pts = [];
  Y.tables.forEach(t => t.mods.forEach(m => { const a = m.j * (Y.mS + (Y.nr > 1 ? g : 0)) * cb + Y.mS * cb / 2; pts[m.idx] = toW(Y.F, (m.u0 + m.u1) / 2, t.vF - a); }));
  const out = []; for (let k = 0; k * ns < Y.n; k++) { const ms = pts.slice(k * ns, (k + 1) * ns).filter(Boolean); if (!ms.length) break; const c = ms.reduce((a, p) => [a[0] + p[0] / ms.length, a[1] + p[1] / ms.length], [0, 0]);
    const L = Math.abs(c[0] - invPos[0]) + Math.abs(c[1] - invPos[1]) + (+drop || 0) + 2; out.push({ k, c, L, first: ms[0], last: ms[ms.length - 1] }); }
  return out; }

/* 📦 DC combiner boxes (PV array junction boxes) for many strings — when they are needed and how the strings are grouped.
   Research (2026-12): IEC 62548 / IEC 60364-7-712: a string fuse is needed when (Np − 1) × Isc > the module's reverse-current rating, in practice
   from 3 strings in parallel on one MPPT; fuses 1.5–2.4 × Isc; a sub-array cable ≥ 1.25 × its Isc; DC boxes double-insulated (Class II), IEC 61439,
   IP5x outdoors, with a load-break switch because fuses don't break load. Grouping sizes in practice 6/8/12/16/24 inputs (no universal threshold:
   it follows the inverter's inputs and the layout). So here:
   • required: the strings per MPPT are more than the inverter's terminals per MPPT (≈ ⌊Isc_MPPT ÷ Isc_module⌋, 1–4) → they must be paralleled outside, in a box;
   • by cost: from cbMin strings (8) with 2+ strings per MPPT, when strings → box (short) + one pair per MPPT → inverter + the box is cheaper than every string home-run;
   • never across MPPTs or inverters: every MPPT keeps its own output pair. A box takes whole MPPTs, up to cbMax (16) inputs.
   rt: string routes (routes()), pos: where the DC enters the inverter side, drop: extra one-way metres from pos (down to the room). */
export function inPerMPPT(inv, m) { const I = +inv.IscMPPT || (+inv.ImaxMPPT ? inv.ImaxMPPT * 1.25 : 0); return I && m.Isc ? Math.max(1, Math.min(4, Math.floor(I / m.Isc + 1e-6))) : 2; }
export function cbPlan(rt, o) { if (!rt || !rt.length || !o.pos) return null; const nstr = Math.max(1, o.nstr || 1), nI = Math.max(1, o.nInv || 1), perM = Math.max(1, o.perMPPT || 1), nM = Math.max(1, Math.ceil(nstr / perM)), cbMax = Math.max(4, o.cbMax || 16), inP = o.inPer || 2;
  const need = perM > inP, total = rt.length; const pos = o.pos, d1 = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
  const boxes = []; for (let i = 0; i < nI; i++) { let cur = null; for (let j = 0; j < nM; j++) { const ks = []; for (let q = 0; q < perM; q++) { const k = i * nstr + j * perM + q; if (j * perM + q < nstr && k < total) ks.push(k); } if (!ks.length) continue;
      if (!cur || cur.strs.length + ks.length > cbMax) { cur = { inv: i, strs: [], g: [] }; boxes.push(cur); } cur.strs.push(...ks); cur.g.push(ks.length); } }
  const lenStr = new Array(total).fill(0), lenMain = [], outs = [];
  boxes.forEach((b, n) => { b.id = 'CB' + (n + 1); const cs = b.strs.map(k => rt[k].c); b.c = cs.slice().sort((p, q) => d1(p, pos) - d1(q, pos))[0].map(x => Math.round(x * 10) / 10); // at the edge of its strings nearest the inverter
    b.outs = b.g.length; b.strs.forEach(k => { lenStr[k] = d1(rt[k].c, b.c) + 2; }); const Lm = d1(b.c, pos) + (+o.drop || 0) + 2; b.L = Math.round(Lm * 10) / 10; b.g.forEach(x => { lenMain.push(Lm); outs.push(x); }); });
  const gMax = Math.max(...outs), why = need ? 'لازم صناديق تجميع: كل MPPT عليه ' + perM + ' strings والانفيرتر إله ' + inP + ' مدخل بس لكل MPPT (تيار Isc للـ MPPT ÷ Isc اللوح)، فالـ strings لازم تنجمع بالتوازي برّا الانفيرتر.'
    : total + ' string (' + perM + ' على كل MPPT): بدل ما كل string ينزل بكابله للانفيرتر، بنجمعهم بصندوق جنب الألواح وبطلع خط واحد (+/−) لكل MPPT.';
  return { boxes, lenStr, lenMain, outs, gMax, need, why, perM, inP, total }; }

/* detailed single-line diagram with protections and cable sizes */
export function sldSVG(E, o) { if (!E) return ''; const X = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'), bat = o.bat && o.bat.V, grid = o.stype === 'grid' || o.stype === 'hybrid';
  const BD = boards(E, { nInv: o.nInv, perM: o.perM, nBat: bat ? o.nBat : 0, ph3: o.ph3 }), W = 1480 + (E.cb ? 190 : 0), H = bat ? 560 : 430, y0 = 150; let g = ''; // the combiner stage and its main cable add ~130 px
  const box = (x, y, w, h, t1, t2, fill, stroke) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="10" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.5"/><text x="' + (x + w / 2) + '" y="' + (y + h / 2 - 4) + '" class="t1">' + X(t1) + '</text><text x="' + (x + w / 2) + '" y="' + (y + h / 2 + 13) + '" class="t2">' + X(t2) + '</text>';
  const wire = (x1, y1, x2, y2, col, lbl, dy) => '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + col + '" stroke-width="3"/>' + (lbl ? '<text x="' + ((x1 + x2) / 2) + '" y="' + ((y1 + y2) / 2 + (dy || -8)) + '" class="t3">' + X(lbl) + '</text>' : '');
  const dev = (x, y, t1, t2, sym) => { let s = '<g transform="translate(' + x + ',' + y + ')">';
    if (sym === 'fuse') s += '<rect x="-16" y="-8" width="32" height="16" rx="3" fill="#fff" stroke="#334155" stroke-width="1.5"/><line x1="-16" y1="0" x2="16" y2="0" stroke="#334155"/>';
    else if (sym === 'iso') s += '<circle cx="-14" cy="0" r="3" fill="#334155"/><circle cx="14" cy="0" r="3" fill="#334155"/><line x1="-14" y1="0" x2="12" y2="-12" stroke="#334155" stroke-width="2"/>';
    else if (sym === 'brk') s += '<rect x="-16" y="-12" width="32" height="24" rx="4" fill="#fff" stroke="#334155" stroke-width="1.5"/><path d="M-8 6 L0 -6 L8 6" fill="none" stroke="#334155" stroke-width="2"/>';
    else if (sym === 'rcd') s += '<rect x="-16" y="-12" width="32" height="24" rx="4" fill="#fff" stroke="#334155" stroke-width="1.5"/><text y="4" class="t3" style="font-size:9px">RCD</text>';
    else if (sym === 'meter') s += '<circle r="16" fill="#fff" stroke="#334155" stroke-width="1.5"/><text y="4" class="t3">kWh</text>';
    s += '<text y="-20" class="t2">' + X(t1) + '</text><text y="30" class="t3">' + X(t2) + '</text></g>'; return s; };
  const spd = (x, y, t) => '<g transform="translate(' + x + ',' + y + ')"><line x1="0" y1="0" x2="0" y2="22" stroke="#334155" stroke-width="2"/><rect x="-10" y="22" width="20" height="26" rx="3" fill="#fef3c7" stroke="#b45309"/><path d="M-4 28 L2 35 L-2 35 L4 43" fill="none" stroke="#b45309" stroke-width="1.5"/><line x1="0" y1="48" x2="0" y2="62" stroke="#16a34a" stroke-width="2"/><text y="76" class="t3">' + X(t) + '</text></g>';
  /* a collection box's busbars: one vertical bar per pole, with the standard rating */
  const bars = (x, y, ks, t, b) => ks.map((k, i) => '<rect x="' + (x + i * 8) + '" y="' + (y - 34) + '" width="5" height="68" fill="' + BAR[k] + '"/>').join('') + '<text x="' + (x + ks.length * 4) + '" y="' + (y - 39) + '" class="t3" style="font-weight:700">' + X(t) + '</text><text x="' + (x + ks.length * 4) + '" y="' + (y + 46) + '" class="t3">' + X(b) + '</text>';
  const encl = (x1, x2, y, t, col, h) => '<rect x="' + x1 + '" y="' + (y - 54) + '" width="' + (x2 - x1) + '" height="' + (h || 108) + '" rx="8" fill="' + col + '" fill-opacity=".05" stroke="' + col + '" stroke-dasharray="5 3"/><text x="' + ((x1 + x2) / 2) + '" y="' + (y - 60) + '" class="t3" style="font-weight:700">' + X(t) + '</text>';
  const c = k => E.cab.find(x => x.id === k), pr = k => E.prot.find(x => x.k.indexOf(k) === 0);
  // PV array
  g += box(20, y0 - 60, 190, 120, 'الألواح ' + o.kWp.toFixed(2) + ' kWp', o.nStr + ' string × ' + o.ns + ' لوح', '#fff8e6', '#f59e0b');
  let x = 210; const dcCol = '#dc2626';
  g += wire(x, y0, x + 130, y0, dcCol, (o.nStr * 2) + ' × ' + c('dc').spec.split('،')[0].replace(' (+ و −)', ''), -10) + '<text x="' + (x + 65) + '" y="' + (y0 + 18) + '" class="t3">' + c('dc').L.toFixed(0) + ' m · ΔV ' + c('dc').dv.toFixed(2) + '%</text>' + (c('dc').phS ? '<text x="' + (x + 65) + '" y="' + (y0 + 62) + '" class="t3" fill="#9a3412">⚡ ' + X(c('dc').phS) + '</text>' : ''); x += 130;
  if (E.cb) { g += wire(x, y0, x + 40, y0, dcCol); x += 40; } const xf = x, fz = E.prot.find(x => /^(فيوز String|قاطع String)/.test(x.k)); if (fz) { g += dev(x + 25, y0, fz.k.indexOf('فيوز') === 0 ? 'فيوز gPV' : 'DC MCB', fz.spec.split('،')[0], fz.k.indexOf('فيوز') === 0 ? 'fuse' : 'brk'); g += wire(x + 41, y0, x + 70, y0, dcCol); x += 70; }
  g += wire(x, y0, x + 40, y0, dcCol) + bars(x + 14, y0, ['+', '-'], '+ / −', BD.dc.bus + ' A'); x += 40; /* the strings of one MPPT meet on its pair of DC bars */
  if (E.cb) { const dm = c('dcm'); g += encl(xf - 6, x + 6, y0, E.cb.boxes.length + ' × صندوق تجميع DC (Combiner)', '#b91c1c');
    g += wire(x, y0, x + 150, y0, dcCol, E.dcRuns + ' × ' + dm.spec.split('،')[0].replace(' (+ و −)', ''), -10) + '<text x="' + (x + 75) + '" y="' + (y0 + 18) + '" class="t3">' + dm.Lmax.toFixed(0) + ' m · ΔV ' + dm.dv.toFixed(2) + '%</text>'; x += 150; }
  g += dev(x + 45, y0, 'DC Isolator', (E.prot.find(x => x.k.indexOf('مفتاح فصل DC') === 0) || { spec: '' }).spec.split('،').slice(0, 2).join(' '), 'iso'); g += wire(x, y0, x + 29, y0, dcCol) + wire(x + 61, y0, x + 160, y0, dcCol); g += spd(x + 106, y0, 'SPD DC ' + (E.prot.find(x => x.k.indexOf('مانعة صواعق DC') === 0) || { spec: '' }).spec.split('،')[0].replace('Ucpv ', '')); x += 160; if (!E.cb) g += encl(xf - 6, x - 4, y0, 'صندوق تجميع DC (قضبان لكل MPPT)', '#b91c1c', 138);
  // inverter
  const ix = x, iw = 170; g += box(ix, y0 - 55, iw, 110, (o.nInv > 1 ? o.nInv + ' × ' : '') + 'الانفيرتر', o.invName + ' · ' + o.kWac.toFixed(1) + ' kW', '#eef2ff', '#6366f1'); x += iw;
  // battery
  if (bat) { const bc = c('bat'), bp = E.prot.find(x => x.k.indexOf('حماية البطارية') === 0) || { spec: '' }, bx = ix + iw / 2; g += wire(bx, y0 + 55, bx, y0 + 140, '#7c3aed', '', 0) + '<text x="' + (bx + 10) + '" y="' + (y0 + 90) + '" class="t3" style="text-anchor:start">' + X(bc.spec.split('،')[0]) + (bc.phS ? ' · ' + bc.phS : '') + ' · ' + bc.L + ' m</text>';
    g += '<text x="' + (bx + 24) + '" y="' + (y0 + 164) + '" class="t3" style="text-anchor:start">' + X(bp.spec.split('،')[0]) + '</text>' + wire(bx, y0 + 140, bx, y0 + 150, '#7c3aed') + dev(bx, y0 + 160, '', '', 'brk') + wire(bx, y0 + 172, bx, y0 + 220, '#7c3aed'); if (BD.bat && BD.bat.nU > 1) g += ['+', '-'].map((k, i) => '<rect x="' + (bx - 60) + '" y="' + (y0 + 200 + i * 8) + '" width="120" height="5" fill="' + BAR[k] + '"/>').join('') + '<text x="' + (bx + 66) + '" y="' + (y0 + 209) + '" class="t3" style="text-anchor:start;font-weight:700">' + X('صندوق تجميع البطاريات · ' + BD.bat.bus + ' A') + '</text>'; g += box(bx - 95, y0 + 220, 190, 80, 'البطاريات', o.batTxt, '#f5f3ff', '#7c3aed'); }
  // AC chain
  const acCol = '#1d4ed8', ac = c('ac'); g += wire(x, y0, x + 130, y0, acCol, o.nInv + ' × ' + ac.spec.split('،')[0].replace('Cu XLPE ', '').replace(/ \(.*\)/, ''), -10) + '<text x="' + (x + 60) + '" y="' + (y0 + 18) + '" class="t3">' + ac.L + ' m · ΔV ' + ac.dv.toFixed(2) + '%</text>' + (ac.phS ? '<text x="' + (x + 60) + '" y="' + (y0 + 40) + '" class="t3" fill="#9a3412">⚡ ' + X(ac.phS) + '</text>' : ''); x += 130;
  const br = E.prot.find(x => x.k.indexOf('قاطع AC') === 0) || { k: '', spec: '' }; g += dev(x + 18, y0, br.k.replace('قاطع AC ', '').replace('مع حماية تسرب ', ''), br.spec.split('،').slice(0, 2).join(' '), 'brk'); g += wire(x + 34, y0, x + 70, y0, acCol); const xa = x; x += 70;
  const rc = E.prot.find(x => x.k.indexOf('حماية تسرب') === 0); if (rc) { g += dev(x + 18, y0, 'RCD' + (rc.phS ? ' ' + rc.phS : ''), rc.spec.split('،').slice(0, 2).join(' '), 'rcd'); } g += wire(x + (rc ? 34 : 0), y0, x + 185, y0, acCol); const p3 = /4P|3P|3~/.test((ac.phS || '') + br.spec); g += bars(x + 68, y0, p3 ? ['L1', 'L2', 'L3', 'N'] : ['L1', 'N'], p3 ? 'L1 L2 L3 N' : 'L N', BD.ac.bus + ' A' + (BD.ac.over ? ' ⚠' : '')); g += spd(x + 130, y0, 'SPD AC 275V' + ((E.prot.find(z => z.k.indexOf('مانعة صواعق AC') === 0) || {}).phS ? ' ' + E.prot.find(z => z.k.indexOf('مانعة صواعق AC') === 0).phS : '')); x += 185; g += encl(xa - 8, x - 4, y0, 'لوحة تجميع AC (' + (o.nInv > 1 ? o.nInv + ' انفيرتر على القضبان' : 'القضبان') + ')', '#1d4ed8', 138);
  const sep = grid && (o.mech === 'sellAll' || o.mech === 'netOff'); // export-all / off-site: the inverter's AC board is not the loads' board
  g += sep ? box(x, y0 - 45, 120, 90, 'لوحة AC للألواح', o.mech === 'netOff' ? 'بموقع الألواح' : 'خط التصدير', '#eff6ff', '#1d4ed8') : box(x, y0 - 45, 120, 90, 'لوحة التوزيع', 'الأحمال' + (o.stype === 'offgrid' ? ' (منفصل)' : ''), '#f0fdf4', '#16a34a'); x += 120;
  if (grid) { const mech = o.mech || 'netOn', MM = J.MECH[mech] || J.MECH.netOn, gTxt = (xx, yy, t) => '<text x="' + xx + '" y="' + yy + '" class="t1">' + X(t) + '</text>';
    const mtr = (xx, yy, t1, t2, col) => '<g transform="translate(' + xx + ',' + yy + ')"><rect x="-22" y="-16" width="44" height="32" rx="5" fill="#fff" stroke="' + (col || '#334155') + '" stroke-width="1.8"/><text y="-2" class="t3" style="font-size:9px">kWh</text><text y="10" class="t3" style="font-size:9px">' + X(t2 || '') + '</text><text y="-22" class="t2">' + X(t1) + '</text></g>';
    if (mech === 'netOn') { g += wire(x, y0, x + 40, y0, acCol); g += mtr(x + 62, y0, 'عداد ثنائي الاتجاه', '⇄'); g += wire(x + 84, y0, x + 115, y0, acCol); g += gTxt(x + 140, y0 + 4, 'الشبكة'); g += '<text x="' + (x + 62) + '" y="' + (y0 + 34) + '" class="t3">استجرار / تصدير · 3 فترات</text>'; }
    else if (mech === 'zero') { g += wire(x, y0, x + 115, y0, acCol); g += '<circle cx="' + (x + 30) + '" cy="' + y0 + '" r="8" fill="none" stroke="#0891b2" stroke-width="2"/><text x="' + (x + 30) + '" y="' + (y0 + 24) + '" class="t3">CT</text>';
      g += mtr(x + 80, y0, 'عداد الاستهلاك', '→'); g += gTxt(x + 140, y0 + 4, 'الشبكة');
      g += mtr(x + 30, y0 - 70, 'عداد ذكي (منع تصدير)', 'Smart', '#0891b2') + '<line x1="' + (x + 30) + '" y1="' + (y0 - 8) + '" x2="' + (x + 30) + '" y2="' + (y0 - 54) + '" stroke="#0891b2" stroke-width="1.5" stroke-dasharray="4 3"/>' + '<path d="M' + (x + 8) + ' ' + (y0 - 70) + ' C ' + (x - 60) + ' ' + (y0 - 120) + ', ' + (ix + iw / 2) + ' ' + (y0 - 120) + ', ' + (ix + iw / 2) + ' ' + (y0 - 55) + '" fill="none" stroke="#0891b2" stroke-width="1.5" stroke-dasharray="5 4"/><text x="' + ((x + ix + iw / 2) / 2) + '" y="' + (y0 - 108) + '" class="t3" style="fill:#0891b2">RS485: الانفيرتر بيخفض إنتاجه لحد ما يصير التصدير صفر</text>'; }
    else if (mech === 'sellAll') { const y2 = y0 + 105; g += wire(x, y0, x + 40, y0, acCol) + mtr(x + 62, y0, 'عداد التوليد (تصدير)', '←', '#16a34a') + wire(x + 84, y0, x + 115, y0, acCol) + gTxt(x + 140, y0 + 4, 'الشبكة');
      g += box(x - 120, y2 - 32, 120, 64, 'لوحة التوزيع', 'الأحمال كلها من الشبكة', '#f0fdf4', '#16a34a') + wire(x, y2, x + 40, y2, acCol) + mtr(x + 62, y2, 'عداد الاستهلاك', '→') + wire(x + 84, y2, x + 115, y2, acCol) + gTxt(x + 140, y2 + 4, 'الشبكة');
      g += '<text x="' + (x + 62) + '" y="' + (y0 + 34) + '" class="t3">كل الإنتاج بينباع (الجدول 3)</text>'; }
    else { g += wire(x, y0, x + 40, y0, acCol); g += mtr(x + 62, y0, 'عداد موقع الألواح', '⇄', '#16a34a'); g += wire(x + 84, y0, x + 115, y0, acCol); g += gTxt(x + 140, y0 + 4, 'الشبكة');
      g += '<text x="' + (x + 100) + '" y="' + (y0 + 40) + '" class="t3">⇢ نقل على شبكة التوزيع (6 فلس + فاقد 7٪)</text>' + mtr(x + 62, y0 + 85, 'عداد موقع الاستهلاك', '⇄') + '<text x="' + (x + 62) + '" y="' + (y0 + 120) + '" class="t3">بموقعك الثاني، بيتقاص مع المنقول</text>'; }
    g += '<text x="' + (W - 20) + '" y="' + (H - 10) + '" class="t2" style="text-anchor:end">طريقة الربط: ' + X(MM.ar) + ' · العدادات حسب نظام 58/2024</text>'; }
  // earthing bar
  const ey = bat ? H - 40 : H - 60; g += '<line x1="40" y1="' + ey + '" x2="' + (W - 40) + '" y2="' + ey + '" stroke="#16a34a" stroke-width="3" stroke-dasharray="8 5"/><text x="' + (W / 2) + '" y="' + (ey + 20) + '" class="t3">قضيب التأريض ≤ 10 Ω · PE 6 mm² للهياكل · 16 mm² للقضيب</text>';
  [115, ix + iw / 2 - 40].forEach(xx => { g = '<line x1="' + xx + '" y1="' + (xx === 115 ? y0 + 60 : y0 + 55) + '" x2="' + xx + '" y2="' + ey + '" stroke="#16a34a" stroke-width="1.5" stroke-dasharray="4 4"/>' + g; });
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="sld" xmlns="http://www.w3.org/2000/svg" dir="ltr"><style>.t1{font:700 13px system-ui;fill:#0f172a;text-anchor:middle}.t2{font:600 11px system-ui;fill:#334155;text-anchor:middle}.t3{font:10.5px system-ui;fill:#475569;text-anchor:middle}text{direction:ltr;unicode-bidi:plaintext}</style>' +
    '<text x="20" y="24" class="t1" style="text-anchor:start">المخطط الأحادي الخط مع الحمايات والكوابل</text><text x="20" y="42" class="t3" style="text-anchor:start">أحمر = DC الألواح · بنفسجي = DC البطارية · أزرق = AC · أخضر = التأريض</text>' + g + '</svg>'; }
