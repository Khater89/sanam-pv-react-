/* Sanam PV — utility plant electrical details (phase 2): DC protection per MPPT / combiner, inverter derating, block LV board,
   short-circuit withstand of every cable, and the block-size × topology table.
   Standards used (as stated in each function):
   - IEC 62548-1:2023 §7.3 (overcurrent protection of strings): protection needed when (Np − 1) × Isc_max > the module's max series fuse rating,
     always when Np ≥ 3 strings share one point without per-string protection by the inverter; fuse In between 1.5 × Isc_mod and 2.4 × Isc_mod
     and ≤ the module max series fuse (IEC 62548 Table 4 / §7.3.5); fuses gPV to IEC 60269-6 on both poles of an ungrounded array.
   - IEC 62548 §7.3: Isc_max = 1.25 × Isc_STC (irradiance above 1000 W/m²); bifacial modules: Isc × (1 + bifaciality × rear irradiance ratio).
   - IEC 60364-7-712 / IEC 61643-32: DC SPD Type II at the array/inverter, Type I (+II) when an external LPS is fitted (separation distance not kept).
   - IEC 60364-4-43 §434.5.2 adiabatic equation: S ≥ I·√t / k, k = 143 Cu XLPE, 94 Al XLPE (Table 43A).
   - IEC 60909-0: transformer short-circuit current at the LV bus Ik = c·In / (uk + Sn/Sk_grid), c = 1.05 (LV max); inverters feed 1.1–1.5 × In (here 1.2, datasheet value preferred).
   - IEC 61439-1/-2 LV board: busbar ≥ main breaker rating; ACB per IEC 60947-2 with Icu/Icw ≥ the prospective fault current. */

const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;
const FUSES = [10, 12, 15, 16, 20, 25, 30, 32, 35, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630];
const ACB = [630, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6300];
export const ACB_MAX = ACB[ACB.length - 1];
const MCCB = [100, 125, 160, 200, 250, 315, 400, 500, 630, 800];
const BUS = [630, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6300, 7000];
const KA = [25, 36, 50, 65, 85, 100, 120, 150];
const up = (arr, v) => arr.find(x => x >= v - 1e-9) || null;

/* DC overcurrent protection of the strings that meet at one point (an inverter MPPT, or a combiner box)
   o: { Np (strings in parallel), Isc (module STC), fuseMax (module max series fuse A), bif (bifaciality 0–1), rear (rear/front irradiance ratio), selfProt (inverter protects each string input) } */
export function stringFuse(o) { const Np = Math.max(1, Math.round(o.Np || 1)), bifG = 1 + (+o.bif || 0) * (+o.rear || 0), IscMax = 1.25 * o.Isc * bifG, fuseMax = +o.fuseMax || 30;
  const rev = (Np - 1) * IscMax, need = !o.selfProt && (Np >= 3 || rev > fuseMax), lo = 1.5 * o.Isc * bifG, hi = Math.min(2.4 * o.Isc * bifG, fuseMax), In = need ? FUSES.find(f => f >= lo - 1e-9 && f <= hi + 1e-9) || null : null;
  return { Np, IscMax: r2(IscMax), bifG: r2(bifG), rev: r1(rev), fuseMax, need, In, lo: r1(lo), hi: r1(hi), ok: !need || In != null,
    why: need ? ('Np = ' + Np + (Np >= 3 ? ' ≥ 3' : '') + '، التيار العكسي (Np−1)×Isc_max = ' + r1(rev) + ' A' + (rev > fuseMax ? ' > ' : ' ≤ ') + 'أقصى فيوز للوح ' + fuseMax + ' A ← فيوز gPV على + و − لكل string: ' + (In ? In + ' A' : 'ما في قياس بين ' + r1(lo) + ' و ' + r1(hi) + ' A ⚠') + ' (1.5–2.4 × Isc، ≤ فيوز اللوح)')
      : o.selfProt && Np >= 3 ? 'الانفيرتر بيحمي كل مدخل string لحاله (داتا شيت)، فما بيلزم فيوز خارجي' : 'Np = ' + Np + '، التيار العكسي ' + r1(rev) + ' A ≤ فيوز اللوح ' + fuseMax + ' A ← ما بيلزم فيوز (IEC 62548 §7.3)' }; }

/* inverter output vs site temperature and altitude. Datasheet curve when given (o.curve = [[°C, fraction]], o.altMax m without derating),
   else the typical curve of the class: string inverters full power to 45 °C then ~2.5 %/K to 60 °C (e.g. SUN2000-330KTL-H2 275 kW at 50 °C = 0.917 of 300);
   central skids full to 50 °C (SG3125HV 3125 kVA at 50 °C, 3437 at 45). Altitude: string inverters to 4000 m, central to 1000 m then 1 %/100 m (typical). */
export function invDerate(o) { const t = +o.tAmb || 50, alt = +o.alt || 0, central = o.topo === 'central';
  const curve = o.curve || (central ? [[45, 1.1], [50, 1], [55, 0.9], [60, 0.8]] : [[40, 1], [45, 1], [50, 0.917], [55, 0.83], [60, 0.75]]);
  let kT = curve[curve.length - 1][1]; for (let i = 0; i < curve.length; i++) { if (t <= curve[i][0]) { if (i === 0) { kT = curve[0][1]; break; } const [a, fa] = curve[i - 1], [b, fb] = curve[i]; kT = fa + (fb - fa) * (t - a) / (b - a); break; } }
  kT = Math.min(1, kT); const altMax = o.altMax || (central ? 1000 : 4000), kA = alt > altMax ? Math.max(0.5, 1 - (alt - altMax) / 100 * 0.01) : 1;
  return { kT: r2(kT), kA: r2(kA), k: r2(kT * kA), tAmb: t, alt, altMax, PacSite: o.Pac ? r1(o.Pac * kT * kA) : null, src: o.curve ? 'داتا شيت' : (central ? 'منحنى نموذجي لانفيرتر مركزي (SG3125HV: 3125 kVA على 50°C)' : 'منحنى نموذجي لانفيرتر string (SUN2000-330KTL: 275/300 kW على 50°C)') }; }

/* the block's LV board (IEC 61439-2) and main breaker (IEC 60947-2)
   o: { trKVA, uk (%), vLV, nInv, Iinv (A rated per inverter), SkGrid (MVA at the MV bus, default √3·33·25), kInv (inverter fault contribution × In, default 1.2), nPcs / Ipcs / kPcs: the battery converters on this board, their maximum current and fault factor, invOCPDmax (A, datasheet) } */
export function lvBoard(o) { const In = o.trKVA * 1000 / (Math.sqrt(3) * o.vLV), Sk = o.SkGrid || Math.sqrt(3) * 33 * 25, zt = o.uk / 100 + o.trKVA / 1000 / Sk;
  const IkTr = 1.05 * In / zt / 1000, IkInv = (o.kInv || 1.2) * o.nInv * o.Iinv / 1000, IkPcs = (o.nPcs || 0) * (o.kPcs || 1.2) * (o.Ipcs || 0) / 1000, Ik = IkTr + IkInv + IkPcs, ip = Ik * Math.SQRT2 * 1.8; // peak with κ ≈ 1.8 (X/R of a large transformer)
  const acb = up(ACB, In * 1.1), bus = up(BUS, acb || In * 1.1), ka = up(KA, Ik), mccb = up(MCCB, 1.25 * o.Iinv) || up(ACB, 1.25 * o.Iinv), outType = 1.25 * o.Iinv > MCCB[MCCB.length - 1] ? 'ACB' : 'MCCB', /* central inverter outputs (~3000 A) take an ACB feeder */ capOk = !o.invOCPDmax || (mccb && mccb <= o.invOCPDmax);
  return { In: Math.round(In), acb, bus, busT: bus ? bus + ' A' : 'أكبر من 6300 A ⚠', Ik: r1(Ik), IkTr: r1(IkTr), IkInv: r1(IkInv), IkPcs: r1(IkPcs), nPcs: o.nPcs || 0, ip: r1(ip), Icu: ka, Icw: ka, mccb, outType, nOut: o.nInv, mccbOk: capOk, vLV: o.vLV,
    spd: 'SPD Type 1+2 (Iimp 12.5 kA/قطب، Up ≤ 2.5 kV) على القضبان، IEC 61643-11', earth: o.vLV > 690 ? 'IT (نقطة النجمة معزولة، مع جهاز مراقبة عزل IMD) — حسب متطلبات الانفيرتر 800 V' : 'TN-S (نقطة النجمة مؤرضة بمحطة البلوك)',
    aux: 'محول خدمات صغير (15–30 kVA) أو مخرج من القضبان: إنارة، تكييف غرفة المحطة، SCADA/اتصالات، UPS لـ 2 ساعة للريليهات والاتصالات', meter: 'محلل طاقة كلاس 0.5S على المدخل الرئيسي (CT 0.5S) لمراقبة البلوك',
    ok: !!acb && !!bus && !!ka && !!mccb && capOk }; }

/* short-circuit withstand of a cable (IEC 60364-4-43 adiabatic): S ≥ I·√t / k */
export function scCheck(o) { const k = o.k || (o.al ? 94 : 143), Smin = o.IkA * Math.sqrt(o.t) / k; return { k, Smin: r1(Smin), IkA: r1(o.IkA), t: o.t, ok: o.A * (o.np || 1) >= Smin - 1e-9, txt: 'S ≥ ' + r1(o.IkA) + ' A × √' + o.t + ' s ÷ ' + k + ' = ' + r1(Smin) + ' mm²' }; }
