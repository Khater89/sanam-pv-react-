/* Sanam PV — protection coordination of a utility plant: settings of every over-current device from the inverter feeder up to the grid
   interface, and the check that each one trips before the one above it (selectivity), drawn as time–current curves (TCC).
   Chain (one block): inverter feeder MCCB (LV board) → LV main ACB (transformer LV incomer) → transformer relay 50/51 at the RMU (33 kV)
   → MV feeder relay 51 at the main 33 kV switchgear → incomer / grid interface relay 51 → NEPCO's upstream relay.
   Rules used:
   - IEC 60255-151 inverse curves: t = TMS × k / ((I/Is)^a − 1); SI k 0.14 a 0.02, VI k 13.5 a 1, EI k 80 a 2.
   - grading margin (CTI) 0.3 s between numerical relays / vacuum breakers (IEC 60255 practice, IEEE 242 0.2–0.4 s).
   - relay pickup Is ≥ 1.2 × load current (the plant can't overload, so 1.2 covers PF and measuring errors), CT primary ≥ 1.25 × load.
   - transformer relay: 51 graded above the LV ACB for a fault on the LV bus (seen at 33 kV as Ik,LV × V_LV / V_MV);
     50 (I>>) above 1.3 × that through-fault (so it never sees LV faults) and above the magnetising inrush ≈ 12 × In for 0.1 s,
     and below the smallest fault at the transformer's MV terminals (so those clear instantly).
   - transformer thermal withstand: the through-fault current for 2 s (IEC 60076-5 §4.1.3) → the relay must clear it within 2 s.
   - LV breakers IEC 60947-2 electronic trip (LSI): long time tr at 6 × Ir (I²t), short time Isd / tsd, instantaneous Ii;
     ACB selective over the feeder MCCB: Isd ≥ 1.2 × Ii of the MCCB and tsd 0.2 s, Ii OFF (Icw rated).
   - cable / breaker coordination IEC 60364-4-43 §433.1: Ib ≤ In ≤ Iz (and I2 ≤ 1.45 × Iz, met by IEC 60947-2 breakers, I2 = 1.3 × Ir).
   - fault currents IEC 60909-0: grid 33 kV level (assumption until the NEPCO study), c max 1.1, c min 1.0; MV cable R + jX per km.
   - earth faults: Dy11 → an LV earth fault does not show on the MV side, so 51N at the RMU can be fast; definite-time steps up to the grid.
   Only first settings: the final relay settings come from the protection study approved by NEPCO / the distribution company. */
import * as DR from './derate';

export const CURVES = { SI: { k: 0.14, a: 0.02, n: 'IEC Standard Inverse' }, VI: { k: 13.5, a: 1, n: 'IEC Very Inverse' }, EI: { k: 80, a: 2, n: 'IEC Extremely Inverse' } };
export const tIdmt = (c, tms, M) => M <= 1 + 1e-9 ? Infinity : tms * c.k / (Math.pow(M, c.a) - 1);
const CTP = [50, 75, 100, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1250, 1600, 2000, 2500, 3000, 4000];
const up = (L, x) => L.find(v => v >= x - 1e-9) || L[L.length - 1];
const ceilTo = (x, s) => Math.ceil(x / s - 1e-9) * s, r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100, r3 = x => Math.round(x * 1000) / 1000;
const X_MV = 0.12; // Ω/km, Al XLPE 3×1c trefoil 33 kV (≈ 0.10–0.15)

/* the feeder of a battery converter (PCS): its breaker and cable */
const pcsChk = (p, add) => { const ok = p.In >= p.Ib && p.In <= p.Iz + 1e-6; add('كابل وقاطع محوّل البطاريات PCS (IEC 60364-4-43)', 'Ib ≤ In ≤ Iz: ' + r1(p.Ib) + ' ≤ ' + p.In + ' ≤ ' + r1(p.Iz) + ' A', ok ? 'القاطع بيحمي الكابل' : 'Iz أقل من القاطع ⚠', ok); };

/* time of an LV electronic breaker (LSI) at current I (A at its own voltage) */
export function tLSI(b, I) { if (b.Ii && I >= b.Ii) return 0.02; if (b.Isd && I >= b.Isd) return b.tsd; if (I < 1.05 * b.Ir) return Infinity; return b.tr * Math.pow(6 * b.Ir / I, 2); }
/* time of a numerical relay (51 inverse + 50 definite) at current I (A primary) */
export function tRelay(r, I) { const t51 = tIdmt(CURVES[r.curve], r.tms, I / r.Is), t50 = r.I50 && I >= r.I50 ? r.t50 : Infinity; return Math.min(t51, t50); }

/* o.pcs (battery converters): { In (breaker A), Ib, Iz (cable A), kF, Imv (all of them, A at the MV side) } */
/* o: { trKVA, uk (%), vLV (V), mvKV, IkGrid (kA, max at the 33 kV bus), IkGridMin (kA), Ilv (transformer LV In, A), acb (A), mccb (A), Iinv (A),
        IkTrLV (kA, from the transformer at the LV bus), feeders [{f, I, L (m), A (mm² Al)}], Itot (A at 33 kV), tClr (s, short-circuit time of the MV cables),
        tUp (s, NEPCO upstream relay time at the bus fault), cti (s), curve ('SI'), lvCab: { Iz, np } (inverter AC cable), uMax: grid 'mv33' | 'hv132' } */
export function coord(o) {
  const cti = +o.cti || 0.3, cur = CURVES[o.curve] ? o.curve : 'SI', C = CURVES[cur], V = o.mvKV * 1000, rLV = o.vLV / V; // LV current → MV current
  const IkB = (+o.IkGrid || 25) * 1000, IkBmin = (+o.IkGridMin || 0.6 * (+o.IkGrid || 25)) * 1000;
  /* fault levels: at the 33 kV bus (grid), at the far RMU (end of the longest feeder), on the LV bus (seen at 33 kV) */
  const Zs = 1.1 * V / (Math.sqrt(3) * IkB), Zsm = 1.0 * V / (Math.sqrt(3) * IkBmin), xr = 10, sR = 1 / Math.sqrt(1 + xr * xr), sX = xr * sR;
  const fdL = (o.feeders || []).slice().sort((a, b) => b.L - a.L)[0] || { L: 0, A: 240, I: o.Itot }, Rk = DR.MV_R_AL.find(r => r[0] >= fdL.A) || DR.MV_R_AL[DR.MV_R_AL.length - 1];
  const Rc = Rk[1] * fdL.L / 1000, Xc = X_MV * fdL.L / 1000, IkRmuMin = 1.0 * V / (Math.sqrt(3) * Math.hypot(Zsm * sR + Rc, Zsm * sX + Xc)), IkRmuMax = IkB; // the nearest RMU sees almost the bus level
  const IkLV = (+o.IkTrLV || 0) * 1000, IkLVmin = 0.87 * IkLV, Ithr = IkLV * rLV; // 2-phase = √3/2 × 3-phase; LV through-fault at 33 kV
  /* 1 · inverter feeder MCCB (LV board) */
  const Ib = o.Iinv, mc = { id: 'MCCB', name: 'قاطع مخرج الانفيرتر (MCCB/ACB) بلوحة الـ LV', V: o.vLV, In: o.mccb, Ir: o.mccb, tr: 5, Ii: 10 * o.mccb, Isd: 0, tsd: 0 };
  /* 2 · LV main ACB: Ir ≥ 1.05 × In of the transformer, short time selective over the MCCB, instantaneous OFF */
  const acbIn = o.acb || ceilTo(o.Ilv * 1.1, 100), Ir = Math.min(acbIn, ceilTo(1.05 * o.Ilv / acbIn, 0.05) * acbIn);
  let mSd = 1.5; const iiMax = Math.max(mc.Ii, o.pcs ? 10 * o.pcs.In : 0); while (mSd < 10 && mSd * Ir < 1.2 * iiMax) mSd += 0.5; // over the largest feeder breaker (inverter or battery converter)
  const ac = { id: 'ACB', name: 'القاطع الرئيسي ACB (مدخل المحول)', V: o.vLV, In: acbIn, Ir, tr: 10, Isd: mSd * Ir, mSd, tsd: 0.2, Ii: 0 };
  /* 3 · transformer relay 50/51 at the RMU (vacuum breaker) */
  const Ihv = o.trKVA * 1000 / (Math.sqrt(3) * V), ctT = up(CTP, 1.25 * Ihv), IsT = ceilTo(1.2 * Ihv / ctT, 0.05) * ctT;
  const needT = ac.tsd + cti, tmsT = Math.max(0.05, ceilTo(needT / tIdmt(C, 1, Ithr / IsT), 0.01)), inr = 12 * Ihv;
  const I50T = ceilTo(Math.max(1.3 * Ithr, 1.1 * inr) / ctT, 0.5) * ctT;
  const tr = { id: 'TR', name: 'ريليه المحول 50/51 بالـ RMU', V, CT: ctT + '/1 A', ct: ctT, In: Ihv, Is: r2(IsT), curve: cur, tms: r3(tmsT), I50: I50T, t50: 0.05 };
  /* 4 · MV feeder relay at the main switchgear (51 inverse, 50 off: selectivity by time along the feeder) */
  const Ifd = Math.max(...(o.feeders || [{ I: o.Itot }]).map(x => x.I)), ctF = up(CTP, 1.25 * Ifd), IsF = Math.max(ceilTo(1.2 * Ifd / ctF, 0.05) * ctF, IsT * 1.1);
  const gA = Math.min(I50T * 0.999, IkRmuMax), needF = Math.max(tRelay(tr, gA) + cti, tr.t50 + cti), tmsF0 = Math.max(needF / tIdmt(C, 1, gA / IsF), (tr.t50 + cti) / tIdmt(C, 1, IkRmuMax / IsF));
  const fd = { id: 'FDR', name: 'ريليه خط الـ MV 51 بلوحة الـ ' + o.mvKV + ' kV', V, CT: ctF + '/1 A', ct: ctF, In: Ifd, Is: r2(IsF), curve: cur, tms: r3(Math.max(0.05, ceilTo(tmsF0, 0.01))), I50: 0, t50: 0 };
  /* 5 · incomer / grid interface relay 51, graded above the feeder at the bus fault */
  const ctI = up(CTP, 1.25 * o.Itot), IsI = Math.max(ceilTo(1.2 * o.Itot / ctI, 0.05) * ctI, IsF * 1.1), needI = tRelay(fd, IkB) + cti;
  const inc = { id: 'INC', name: 'ريليه المدخل / الربط مع الشبكة 51', V, CT: ctI + '/1 A', ct: ctI, In: o.Itot, Is: r2(IsI), curve: cur, tms: r3(Math.max(0.05, ceilTo(needI / tIdmt(C, 1, IkB / IsI), 0.01))), I50: 0, t50: 0 };
  const devs = [mc, ac, tr, fd, inc];
  if (!o.acb) ac.name += ' ⚠ أكبر من أكبر ACB قياسي (6300 A)';
  /* checks — each with its equation and numbers */
  const tAt = (d, I) => d.V === o.vLV ? tLSI(d, I) : tRelay(d, I), chk = [], add = (k, eq, res, ok) => chk.push({ k, eq, res, ok });
  const tMcLV = tLSI(mc, IkLV), tAcLV = tLSI(ac, IkLV), tTrThr = tRelay(tr, Ithr), tTrMin = tRelay(tr, IkRmuMin), tFdB = tRelay(fd, IkB), tInB = tRelay(inc, IkB);
  const tFdG = tRelay(fd, gA), tTrG = tRelay(tr, gA);
  if (!o.acb) add('قياس الـ ACB', 'In المحول × 1.1 = ' + r1(o.Ilv * 1.1) + ' A', 'أكبر من 6300 A ⚠ (صغّر البلوك أو ارفع جهد الـ LV)', false);
  if (o.lvCab) add('الكابل والقاطع (IEC 60364-4-43)', 'Ib ≤ In ≤ Iz: ' + r1(Ib) + ' ≤ ' + mc.In + ' ≤ ' + r1(o.lvCab.Iz) + ' A', mc.In >= Ib && mc.In <= o.lvCab.Iz ? 'القاطع بيحمي الكابل' : 'Iz أقل من القاطع ⚠', mc.In >= Ib && mc.In <= o.lvCab.Iz);
  if (o.pcs) pcsChk(o.pcs, add);
  add('MCCB ← ACB (قصر على مخرج انفيرتر)', 'Ik,LV = ' + r1(IkLV / 1000) + ' kA ≥ Ii = 10 × ' + mc.In + ' → MCCB ' + r2(tMcLV) + ' s؛ ACB: Isd = ' + mSd + ' × Ir = ' + Math.round(ac.Isd) + ' A ≥ 1.2 × Ii = ' + Math.round(1.2 * mc.Ii) + ' A، tsd ' + ac.tsd + ' s', 'فرق ' + r2(tAcLV - tMcLV) + ' s', ac.Isd >= 1.2 * mc.Ii - 1e-6 && tAcLV - tMcLV >= 0.1);
  add('ACB بيشوف أقل قصر على القضبان', 'Ik,min = 0.87 × Ik,tr = 0.87 × ' + r1(IkLV / 1000) + ' = ' + r1(IkLVmin / 1000) + ' kA ≥ Isd = ' + Math.round(ac.Isd) + ' A', IkLVmin >= ac.Isd ? 'بيفصل بـ ' + ac.tsd + ' s' : 'ما بيوصل Isd ⚠', IkLVmin >= ac.Isd);
  add('ACB ← ريليه المحول (قصر على قضبان الـ LV)', 'I بجهة الـ MV = Ik,LV × V_LV / V_MV = ' + Math.round(IkLV) + ' × ' + o.vLV + ' / ' + V + ' = ' + r1(Ithr) + ' A؛ t51 = TMS × ' + C.k + ' / ((' + r1(Ithr) + '/' + Math.round(IsT) + ')^' + C.a + ' − 1) = ' + r2(tTrThr) + ' s', r2(tTrThr) + ' − ' + ac.tsd + ' = ' + r2(tTrThr - ac.tsd) + ' s ≥ ' + cti + ' s', tTrThr - ac.tsd >= cti - 0.005);
  add('I>> المحول ما بيشوف قصر الـ LV', 'I>> = ' + Math.round(I50T) + ' A ≥ 1.3 × ' + r1(Ithr) + ' = ' + r1(1.3 * Ithr) + ' A', 'التمييز محفوظ', I50T >= 1.3 * Ithr - 1e-6);
  add('تيار الإنرش (تشغيل المحول)', 'I_inrush ≈ 12 × In = 12 × ' + r1(Ihv) + ' = ' + r1(inr) + ' A < I>> ' + Math.round(I50T) + ' A، و t51(' + r1(inr) + ' A) = ' + r2(tRelay(tr, inr)) + ' s > 0.1 s', 'ما بيفصل عالتشغيل', inr < I50T && tRelay(tr, inr) > 0.1);
  add('قصر على أطراف المحول (33 kV)', 'Ik,min عند أبعد RMU = c·U / (√3·|Zs + Zc|) = ' + r1(IkRmuMin / 1000) + ' kA ≥ I>> ' + Math.round(I50T) + ' A', IkRmuMin >= I50T ? 'بيفصل لحظي ' + tr.t50 + ' s' : 'بيفصل على 51 بـ ' + r2(tTrMin) + ' s ⚠', IkRmuMin >= I50T);
  add('تحمّل المحول للقصر (IEC 60076-5)', 't51(I_thr) = ' + r2(tTrThr) + ' s ≤ 2 s', 'المحول محمي', tTrThr <= 2);
  add('ريليه المحول ← ريليه الخط', 'عند I = ' + Math.round(gA) + ' A (تحت I>> المحول): t_خط − t_محول = ' + r2(tFdG) + ' − ' + r2(tTrG), r2(tFdG - tTrG) + ' s ≥ ' + cti + ' s', tFdG - tTrG >= cti - 0.005);
  add('الخط بيحمي كابله (قصر عند اللوحة)', 't_خط(' + r1(IkB / 1000) + ' kA) = ' + r2(tFdB) + ' s ≤ زمن تحمّل الكابل ' + (o.tClr || 0.5) + ' s', tFdB <= (o.tClr || 0.5) + 1e-6 ? 'الكابل محمي' : 'ارفع زمن التحمّل أو كبّر المقطع ⚠', tFdB <= (o.tClr || 0.5) + 1e-6);
  add('ريليه الخط ← ريليه المدخل', 'عند Ik الشبكة ' + r1(IkB / 1000) + ' kA: t_مدخل − t_خط = ' + r2(tInB) + ' − ' + r2(tFdB), r2(tInB - tFdB) + ' s ≥ ' + cti + ' s', tInB - tFdB >= cti - 0.005);
  const tUp = +o.tUp || 1.0; add('المدخل ← ريليه NEPCO فوق', 't_مدخل(' + r1(IkB / 1000) + ' kA) + CTI = ' + r2(tInB) + ' + ' + cti + ' ≤ ' + tUp + ' s (افتراض حتى تعطي NEPCO زمنها)', r2(tInB + cti) + ' s', tInB + cti <= tUp + 1e-6);
  const ef = [{ id: 'TR', k: '51N المحول (CBCT)', Io: ceilTo(0.1 * ctT, 1), t: 0.1, why: 'Dy11: قصر أرضي على الـ LV ما بيبين على الـ MV، فبيقدر يكون سريع' },
    { id: 'FDR', k: '51N الخط', Io: ceilTo(0.1 * ctF, 1), t: r2(0.1 + cti) }, { id: 'INC', k: '51N المدخل', Io: ceilTo(0.1 * ctI, 1), t: r2(0.1 + 2 * cti) }];
  const iface = ['27/59 (نقص/زيادة جهد)، 81U/81O (التردد)، 81R df/dt (ROCOF): القيم والأزمان حسب متطلبات NEPCO للربط (Grid Code / IRPP)', '67N أرضي اتجاهي و 59N إزاحة جهد الحيادي إذا شبكة الـ 33 kV مش مؤرضة مباشرة (طريقة التأريض من NEPCO)', '25 فحص التزامن على قاطع المدخل، 32 قدرة عكسية إذا التصدير محدود، 86 قفل بعد الفصل'];
  const lv = [{ k: 'ACB الرئيسي', s: 'Ir = ' + r2(Ir / acbIn) + ' × ' + acbIn + ' = ' + Math.round(Ir) + ' A · tr 10 s @6Ir · Isd ' + mSd + ' × Ir = ' + Math.round(ac.Isd) + ' A · tsd 0.2 s · Ii OFF · Ig 0.2 × Ir (أرضي)' },
    { k: 'MCCB مخرج انفيرتر', s: 'Ir = ' + mc.In + ' A (≥ 1.25 × ' + r1(Ib) + ' A) · tr 5 s @6Ir · Ii 10 × In = ' + mc.Ii + ' A' }];
  const ok = chk.every(c => c.ok);
  return { devs, chk, ok, ef, iface, lv, cti, curve: cur, C, Ik: { bus: r1(IkB / 1000), busMin: r1(IkBmin / 1000), rmuMin: r1(IkRmuMin / 1000), lv: r1(IkLV / 1000), lvMin: r1(IkLVmin / 1000), thr: r1(Ithr), inr: r1(inr), Lfd: fdL.L }, rLV, tUp,
    eqs: { idmt: 't = TMS × ' + C.k + ' / ((I/Is)^' + C.a + ' − 1)  (' + C.n + '، IEC 60255-151)', tms: 'TMS = t_مطلوب × ((I/Is)^' + C.a + ' − 1) / ' + C.k + '، و t_مطلوب = t_الحماية تحت + CTI ' + cti + ' s' } }; }

/* Off-grid plant: no grid stands behind the MV bus, so every fault is fed by the inverters alone, at about 1.2 × their rated current (electronic limit).
   An ordinary over-current relay (I> ≥ 1.2 × load) can't tell that from full load. So:
   - main protection: differential 87 (bus, feeder cables, transformers) and undervoltage 27, which don't need a large current.
   - backup: voltage-controlled over-current 51V — it only works while U < 80 %, so its pickup can sit below the load current (0.5 × CT-rounded load).
   - the sources are the blocks and the fault can be at the loads, so the order is: load feeder first, then the block feeders, then the transformers.
   - the 33 kV side of Dy11 transformers has no neutral: an earthing transformer on the main bus gives 51N its current.
   Same output shape as coord(), so the report, the drawings and the 3D read it the same way. First settings; the final ones come from the island's own protection study. */
export function coordOff(o) { const cti = +o.cti || 0.3, cur = CURVES[o.curve] ? o.curve : 'SI', C = CURVES[cur], V = o.mvKV * 1000, rLV = o.vLV / V, kI = 1.2, chk = [], add = (k, eq, res, ok) => chk.push({ k, eq, res, ok });
  const Ihv = o.trKVA * 1000 / (Math.sqrt(3) * V), Ifd = Math.max(...(o.feeders || [{ I: o.Itot }]).map(x => x.I)), p = o.pcs || null, IkP = p ? p.kF * p.Imv : 0, IkB = kI * o.Itot + IkP, /* at night the battery converters stand alone and give at least their full current: the smallest fault */ IkN = p ? Math.min(IkB, p.Imv) : IkB, sh = IkB / (kI * o.Itot), IkLV = (+o.IkTrLV || 0) * 1000, Ithr = IkLV * rLV, fdL = (o.feeders || []).slice().sort((a, b) => b.L - a.L)[0] || { L: 0 };
  const Ib = o.Iinv, mc = { id: 'MCCB', name: 'قاطع مخرج الانفيرتر (MCCB/ACB) بلوحة الـ LV', V: o.vLV, In: o.mccb, Ir: o.mccb, tr: 5, Ii: 10 * o.mccb, Isd: 0, tsd: 0 };
  const acbIn = o.acb || ceilTo(o.Ilv * 1.1, 100), Ir = Math.min(acbIn, ceilTo(1.05 * o.Ilv / acbIn, 0.05) * acbIn), ac = { id: 'ACB', name: 'القاطع الرئيسي ACB (مدخل المحول)' + (o.acb ? '' : ' ⚠ أكبر من أكبر ACB قياسي (6300 A)'), V: o.vLV, In: acbIn, Ir, tr: 10, Isd: 1.5 * Ir, mSd: 1.5, tsd: 0.2, Ii: 0 };
  const mk = (id, name, In, t) => { const ct = up(CTP, 1.25 * In), Imin = IkN * In / o.Itot, Is0 = ceilTo(0.5 * In / ct, 0.05) * ct, Is = Imin / Is0 >= 1.5 ? Is0 : Math.max(0.05, Math.floor(Imin / 1.5 / ct / 0.05 + 1e-9) * 0.05) * ct; return { id, name, V, CT: ct + '/1 A', ct, In, Is: r2(Is), curve: cur, tms: r3(Math.max(0.01, ceilTo(t / tIdmt(C, 1, kI * In * sh / Is), 0.005))), I50: 0, t50: 0, v51: true, Ik: kI * In * sh, Imin }; };
  const inc = mk('INC', 'ريليه مخرج الأحمال 51V + 87B/27', o.Itot, 0.3), t0 = tRelay(inc, inc.Ik), fd = mk('FDR', 'ريليه خط الـ MV 51V + 87L بلوحة الـ ' + o.mvKV + ' kV', Ifd, t0 + cti), t1 = tRelay(fd, fd.Ik), tr = mk('TR', 'ريليه المحول 51V + 87T بالـ RMU', Ihv, t1 + cti), t2 = tRelay(tr, tr.Ik);
  if (!o.acb) add('قياس الـ ACB', 'In المحول × 1.1 = ' + r1(o.Ilv * 1.1) + ' A', 'أكبر من 6300 A ⚠ (صغّر البلوك أو ارفع جهد الـ LV)', false);
  if (o.lvCab) { const ok = mc.In >= Ib && mc.In <= o.lvCab.Iz; add('الكابل والقاطع (IEC 60364-4-43)', 'Ib ≤ In ≤ Iz: ' + r1(Ib) + ' ≤ ' + mc.In + ' ≤ ' + r1(o.lvCab.Iz) + ' A', ok ? 'القاطع بيحمي الكابل' : 'Iz أقل من القاطع ⚠', ok); }
  if (p) pcsChk(p, add);
  add('تيار القصر بالشبكة المنفصلة', p ? 'Ik = 1.2 × تيار الانفيرترات + ' + p.kF + ' × تيار محوّلات البطاريات = 1.2 × ' + r1(o.Itot) + ' + ' + p.kF + ' × ' + r1(p.Imv) + ' = ' + r1(IkB) + ' A؛ أقل قصر بالليل (البطاريات لحالها) ≈ ' + r1(IkN) + ' A' : 'Ik = 1.2 × مجموع تيار الانفيرترات = 1.2 × ' + r1(o.Itot) + ' = ' + r1(IkB) + ' A', 'قريب من تيار الحمل: الحماية الأساسية تفاضلية 87 ونقص جهد 27، مش تيار زائد', true);
  [inc, fd, tr].forEach(d => { const M = d.Imin / d.Is; add('حساسية ' + d.id + ' (51V، شغال لما الجهد < 80٪)', (p ? 'أقل Ik' : 'Ik') + ' ÷ I> = ' + r1(d.Imin) + ' ÷ ' + r1(d.Is) + ' = ' + r2(M), M >= 1.5 ? 'بيشوف القصر (≥ 1.5)' : 'أقل من 1.5 ⚠', M >= 1.5); });
  add('مخرج الأحمال ← ريليه الخط (قصر عند الأحمال)', 't_خط − t_مخرج = ' + r2(t1) + ' − ' + r2(t0), r2(t1 - t0) + ' s ≥ ' + cti + ' s', t1 - t0 >= cti - 0.005);
  add('ريليه الخط ← ريليه المحول (قصر عند الأحمال)', 't_محول − t_خط = ' + r2(t2) + ' − ' + r2(t1), r2(t2 - t1) + ' s ≥ ' + cti + ' s', t2 - t1 >= cti - 0.005);
  add('تحمّل المحول للقصر (IEC 60076-5)', 't_محول = ' + r2(t2) + ' s ≤ 2 s', t2 <= 2 ? 'المحول محمي' : '⚠', t2 <= 2);
  const ef = [{ id: 'INC', k: '51N مخرج الأحمال', Io: ceilTo(0.1 * inc.ct, 1), t: 0.1, why: 'تيار الأرضي بييجي من محول التأريض على القضبان' }, { id: 'FDR', k: '51N الخط', Io: ceilTo(0.1 * fd.ct, 1), t: r2(0.1 + cti) }, { id: 'TR', k: '51N المحول (CBCT)', Io: ceilTo(0.1 * tr.ct, 1), t: r2(0.1 + 2 * cti) }];
  const iface = ['87T للمحولات و87L للخطوط و87B للقضبان: بتفصل فوراً بدون ما تحتاج تيار قصر كبير', '27/59 (الجهد) و81O/U (التردد) على كل انفيرتر وعلى القضبان، حسب حدود الأحمال', 'محول تأريض (Zig-zag) على قضبان الـ ' + o.mvKV + ' kV: دلتا المحولات ما فيها نقطة تعادل', 'تشغيل المحولات بالتدريج (soft start): الانفيرترات ما بتعطي تيار الإنرش 12 × In', 'لازم انفيرترات grid-forming ومتحكم EMS يوزع الحمل بينها'];
  const lv = [{ k: 'ACB الرئيسي', s: 'Ir = ' + r2(Ir / acbIn) + ' × ' + acbIn + ' = ' + Math.round(Ir) + ' A · tr 10 s @6Ir · Isd 1.5 × Ir = ' + Math.round(ac.Isd) + ' A · tsd 0.2 s · Ii OFF · فصل نقص جهد 27' }, { k: 'MCCB مخرج انفيرتر', s: 'Ir = ' + mc.In + ' A (≥ 1.25 × ' + r1(Ib) + ' A) · tr 5 s @6Ir · Ii 10 × In = ' + mc.Ii + ' A' }];
  return { off: true, devs: [mc, ac, tr, fd, inc], chk, ok: chk.every(c => c.ok), ef, iface, lv, cti, curve: cur, C, Ik: { bus: r2(IkB / 1000), busMin: r2(IkN / 1000), rmuMin: r2(IkN / 1000), lv: r1(IkLV / 1000), lvMin: r1(0.87 * IkLV / 1000), thr: r1(Ithr), inr: r1(12 * Ihv), Lfd: fdL.L }, rLV, tUp: 0,
    eqs: { idmt: 't = TMS × ' + C.k + ' / ((I/Is)^' + C.a + ' − 1)  (' + C.n + '، IEC 60255-151)', tms: 'TMS = t_مطلوب × ((I/Is)^' + C.a + ' − 1) / ' + C.k + '، و t_مطلوب = t_الحماية اللي بتفصل قبل + CTI ' + cti + ' s' } }; }

/* time–current curves on one sheet, every current referred to 33 kV (LV currents × V_LV / V_MV), log–log */
export function tccSVG(P, opt) { if (!P) return ''; opt = opt || {}; const W = opt.w || 720, H = opt.h || 460, L = 56, R = 16, T = 14, B = 40, iw = W - L - R, ih = H - T - B;
  const x0 = 1, x1 = 1e5, y0 = 0.01, y1 = 1000, X = I => L + (Math.log10(I) - Math.log10(x0)) / (Math.log10(x1) - Math.log10(x0)) * iw, Y = t => T + (Math.log10(y1) - Math.log10(Math.min(y1, Math.max(y0, t)))) / (Math.log10(y1) - Math.log10(y0)) * ih;
  const col = { MCCB: '#0891b2', ACB: '#2563eb', TR: '#ea580c', FDR: '#7c3aed', INC: '#16a34a' };
  let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;max-width:' + W + 'px;background:#fff;font:11px sans-serif" direction="ltr">';
  for (let e = 0; e <= 5; e++) for (let k = 1; k < 10; k++) { const v = Math.pow(10, e) * k; if (v > x1) break; s += '<line x1="' + X(v).toFixed(1) + '" y1="' + T + '" x2="' + X(v).toFixed(1) + '" y2="' + (T + ih) + '" stroke="' + (k === 1 ? '#cbd5e1' : '#f1f5f9') + '"/>'; if (k === 1) s += '<text x="' + X(v).toFixed(1) + '" y="' + (H - B + 14) + '" text-anchor="middle" fill="#475569">' + (v >= 1000 ? v / 1000 + 'k' : v) + '</text>'; }
  for (let e = -2; e <= 3; e++) for (let k = 1; k < 10; k++) { const v = Math.pow(10, e) * k; if (v > y1) break; s += '<line x1="' + L + '" y1="' + Y(v).toFixed(1) + '" x2="' + (L + iw) + '" y2="' + Y(v).toFixed(1) + '" stroke="' + (k === 1 ? '#cbd5e1' : '#f1f5f9') + '"/>'; if (k === 1) s += '<text x="' + (L - 4) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end" fill="#475569">' + v + '</text>'; }
  s += '<text x="' + (L + iw / 2) + '" y="' + (H - 6) + '" text-anchor="middle" fill="#0f172a">I (A) referred to ' + (P.devs[2].V / 1000) + ' kV</text><text x="12" y="' + (T + ih / 2) + '" transform="rotate(-90 12 ' + (T + ih / 2) + ')" text-anchor="middle" fill="#0f172a">t (s)</text>';
  const pts = d => { const out = [], lv = d.V !== P.devs[2].V, k = lv ? P.rLV : 1; for (let i = 0; i <= 260; i++) { const I = Math.pow(10, Math.log10(x0) + i / 260 * (Math.log10(x1) - Math.log10(x0))), Io = I / k, t = lv ? tLSI(d, Io) : tRelay(d, Io); if (isFinite(t) && t <= y1) out.push(X(I).toFixed(1) + ',' + Y(t).toFixed(1)); } return out; };
  P.devs.forEach((d, i) => { const p = pts(d); if (p.length) s += '<polyline fill="none" stroke="' + col[d.id] + '" stroke-width="2" points="' + p.join(' ') + '"/>'; s += '<rect x="' + (L + 8) + '" y="' + (T + 6 + i * 15) + '" width="14" height="3" fill="' + col[d.id] + '"/><text x="' + (L + 26) + '" y="' + (T + 11 + i * 15) + '" fill="#0f172a">' + d.id + (d.Is ? ' Is ' + Math.round(d.Is) + ' A TMS ' + d.tms + (d.I50 ? ' I>> ' + Math.round(d.I50) + ' A' : '') : ' Ir ' + Math.round(d.Ir) + ' A') + '</text>'; });
  const vline = (I, lab, c) => { if (I < x0 || I > x1) return; s += '<line x1="' + X(I).toFixed(1) + '" y1="' + T + '" x2="' + X(I).toFixed(1) + '" y2="' + (T + ih) + '" stroke="' + c + '" stroke-dasharray="4 3"/><text x="' + (X(I) + 3).toFixed(1) + '" y="' + (T + ih - 4) + '" fill="' + c + '" transform="rotate(-90 ' + (X(I) + 3).toFixed(1) + ' ' + (T + ih - 4) + ')">' + lab + '</text>'; };
  vline(P.Ik.thr, 'Ik LV ' + P.Ik.lv + ' kA', '#2563eb'); if (!P.off) vline(P.Ik.rmuMin * 1000, 'Ik RMU min ' + P.Ik.rmuMin + ' kA', '#ea580c'); vline(P.Ik.bus * 1000, 'Ik bus ' + P.Ik.bus + ' kA', '#16a34a');
  const dot = (I, t, lab, c) => { s += '<circle cx="' + X(I).toFixed(1) + '" cy="' + Y(t).toFixed(1) + '" r="4" fill="' + c + '"/><text x="' + (X(I) + 6).toFixed(1) + '" y="' + (Y(t) - 4).toFixed(1) + '" fill="' + c + '">' + lab + '</text>'; };
  if (!P.off) dot(P.Ik.inr, 0.1, 'inrush 12×In / 0.1 s', '#b45309'); dot(P.Ik.thr, 2, 'TR withstand 2 s', '#dc2626');
  return s + '<rect x="' + L + '" y="' + T + '" width="' + iw + '" height="' + ih + '" fill="none" stroke="#94a3b8"/></svg>'; }

/* HTML section: settings table, checks with their equations, earth fault and grid-interface functions, and the TCC */
export function coordHTML(P, H) { if (!P) return ''; const esc = H.esc, f = (x, d) => (Math.round(x * Math.pow(10, d || 0)) / Math.pow(10, d || 0)).toLocaleString('en-US');
  let h = '<table><thead><tr><th>الحماية</th><th>CT</th><th>التيار الاسمي</th><th>الضبط</th><th>المنحنى</th></tr></thead><tbody>';
  P.devs.forEach(d => { h += '<tr><td><b>' + d.id + '</b> · ' + esc(d.name) + '</td><td>' + (d.CT || '—') + '</td><td>' + f(d.In, 1) + ' A @ ' + (d.V >= 1000 ? d.V / 1000 + ' kV' : d.V + ' V') + '</td><td dir="auto">' +
    (d.Is ? 'I> = ' + f(d.Is) + ' A (' + f(d.Is / d.ct, 2) + ' × CT) · TMS ' + d.tms + (d.I50 ? ' · I>> = ' + f(d.I50) + ' A / ' + d.t50 + ' s' : ' · I>> OFF') : 'Ir ' + f(d.Ir) + ' A · tr ' + d.tr + ' s' + (d.Isd ? ' · Isd ' + f(d.Isd) + ' A / ' + d.tsd + ' s' : '') + (d.Ii ? ' · Ii ' + f(d.Ii) + ' A' : ' · Ii OFF')) + '</td><td>' + (d.curve ? CURVES[d.curve].n : 'LSI (IEC 60947-2)') + '</td></tr>'; });
  h += '</tbody></table><div class="mute" dir="auto">' + esc(P.eqs.idmt) + ' · ' + esc(P.eqs.tms) + '</div>';
  h += '<table><thead><tr><th>الفحص</th><th>المعادلة بالأرقام</th><th>النتيجة</th></tr></thead><tbody>' + P.chk.map(c => '<tr><td><b>' + esc(c.k) + '</b></td><td class="x-eq" dir="auto">' + esc(c.eq) + '</td><td><b>' + esc(c.res) + '</b> ' + (c.ok ? '✓' : '⚠') + '</td></tr>').join('') + '</tbody></table>';
  h += '<table><tbody>' + P.ef.map(e => '<tr><td><b>' + esc(e.k) + '</b></td><td>Io> = ' + e.Io + ' A (0.1 × CT) · ' + e.t + ' s (Definite time)</td><td class="mute">' + esc(e.why || 'درجة ' + P.cti + ' s فوق اللي تحته') + '</td></tr>').join('') +
    P.lv.map(x => '<tr><td><b>' + esc(x.k) + '</b></td><td colspan="2" dir="auto">' + esc(x.s) + '</td></tr>').join('') + '<tr><td><b>' + (P.off ? 'حماية الشبكة المنفصلة' : 'حماية الربط') + '</b></td><td colspan="2">' + P.iface.map(esc).join('<br>') + '</td></tr></tbody></table>';
  return h + '<div style="margin-top:8px">' + tccSVG(P) + '</div><div class="mute">منحنيات الزمن والتيار (TCC) لكل الحمايات على ورقة وحدة، والتيارات محوّلة لجهد الـ ' + (P.devs[2].V / 1000) + ' kV. كل منحنى لازم يكون فوق اللي تحته بـ ' + P.cti + ' s على الأقل عند تيار القصر اللي بيشوفوه الاثنين. ' +
    (P.off ? 'المشروع منفصل عن الشبكة: القصر من الانفيرترات بس (' + P.Ik.bus + ' kA)، والترتيب بيبدأ من مخرج الأحمال ثم الخطوط ثم المحولات. الإعدادات أولية، والنهائية من دراسة حمايات واستقرار للشبكة المنفصلة.</div>' : 'Ik الشبكة ' + P.Ik.bus + ' kA (أقل ' + P.Ik.busMin + ' kA) افتراض لحد ما تعطي NEPCO مستوى القصر بنقطة الربط. الإعدادات أولية، والنهائية من دراسة الحمايات المعتمدة من NEPCO.</div>'); }

/* small systems (rooftop / small ground / hybrid / off-grid): the inverter's AC breaker against its cable and the board above it
   - IEC 60364-4-43 §433.1: Ib ≤ In ≤ Iz
   - IEC 60364-4-41 §411.3.2 (TN, final circuit ≤ 32 A 0.4 s, distribution 5 s): the smallest fault at the far end of the cable must reach the breaker's
     magnetic trip (MCB B 5 × In, C 10 × In, D 20 × In; MCCB Ii ≈ 10 × In) → Ik,min = c_min × U0 / (Zs + 2 × L × ρ / A), c_min 0.95, ρ Cu 0.0225 Ω·mm²/m at 70 °C
   - selectivity with the main board breaker (several inverters): In,main ≥ 1.25 × Σ Iac and In,main / In ≥ 1.6 (current selectivity ratio, IEC 60947-2 Annex A / IEC 60898 practice) */
export function smallCoord(o) { const mag = { B: 5, C: 10, D: 20 }[o.curve] || 10, U0 = 230, Zs = U0 / ((+o.Ik || 6) * 1000), Zc = 2 * o.L * 0.0225 / o.A, Ikmin = 0.95 * U0 / (Zs + Zc), Im = mag * o.In;
  const out = [{ k: 'الكابل والقاطع (IEC 60364-4-43)', eq: 'Ib ≤ In ≤ Iz: ' + r1(o.Iac) + ' ≤ ' + o.In + ' ≤ ' + r1(o.Iz) + ' A', res: o.In >= o.Iac && o.In <= o.Iz + 1e-6 ? 'القاطع بيحمي الكابل' : '⚠', ok: o.In >= o.Iac && o.In <= o.Iz + 1e-6 },
    { k: 'الفصل التلقائي (IEC 60364-4-41)', eq: 'Ik,min آخر الكابل = 0.95 × 230 / (Zs + 2·L·ρ/A) = 0.95 × 230 / (' + r3(Zs) + ' + 2 × ' + r1(o.L) + ' × 0.0225 / ' + o.A + ') = ' + Math.round(Ikmin) + ' A ≥ ' + mag + ' × In = ' + Im + ' A', res: Ikmin >= Im ? 'بيفصل لحظي (< 0.1 s)' : 'ما بيوصل المغناطيسي ⚠', ok: Ikmin >= Im }];
  if ((o.n || 1) > 1) { const Im2 = [32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 320, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6300].find(x => x >= 1.25 * o.n * o.Iac && x >= 1.6 * o.In) || 0;
    out.push({ k: 'القاطع الرئيسي للانفيرترات (تمييز)', eq: 'In,main ≥ 1.25 × ' + o.n + ' × ' + r1(o.Iac) + ' = ' + r1(1.25 * o.n * o.Iac) + ' A، و In,main / In ≥ 1.6' + (Im2 ? ' → ' + Im2 + ' / ' + o.In + ' = ' + r2(Im2 / o.In) : ''), res: Im2 ? Im2 + ' A (' + (Im2 > 1600 ? 'ACB' : 'MCCB') + ')' : 'أكبر من 6300 A ⚠ (قسّم على أكثر من لوحة)', ok: !!Im2 && Im2 >= 1.25 * o.n * o.Iac && Im2 / o.In >= 1.6 }); }
  return out; }
