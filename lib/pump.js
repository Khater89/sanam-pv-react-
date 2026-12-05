/* 💧 Solar water pumping from a well: the hydraulics that set the pump, then the pump that sets the PV and the drive (VFD).
   Total dynamic head (TDH) = (static water level + drawdown) + tank height above the wellhead + pipe friction (Hazen–Williams) + fittings.
   Hydraulic power = ρ g Q H; shaft power = ÷ pump efficiency; electrical input = ÷ motor efficiency. */
export const MOTOR_KW = [0.37, 0.55, 0.75, 1.1, 1.5, 2.2, 3, 4, 5.5, 7.5, 9.2, 11, 15, 18.5, 22, 30, 37, 45, 55, 75, 90, 110, 132, 160];
export const PIPE_C = [['140', 'بولي إيثيلين HDPE (C = 140)'], ['150', 'PVC (C = 150)'], ['120', 'حديد مجلفن جديد (C = 120)'], ['100', 'حديد قديم / صدي (C = 100)']];
export const SUN_EQ_H = 6; // equivalent full-flow sun hours: the drive slows the pump in the morning and afternoon, so the day's water = rated flow × ~6 h
// the day shape of the pump on the load table: half speed 8–10 and 14–16, full speed 10–14 → 2×0.5 + 4 + 2×0.5 = 6 equivalent hours
export const DAY_ROWS = [[8, 10, 0.5], [10, 14, 1], [14, 16, 0.5]];
export const NIGHT_START = 18;

const num = (v, d) => { const x = parseFloat(v); return isFinite(x) ? x : d; };
export function pumpInputs(f) {
  return { Q: num(f.pQ, 0), swl: num(f.pSWL, 0), dd: num(f.pDD, 0), tank: num(f.pTank, 0), lh: num(f.pLh, 0), d: num(f.pD, 0), C: num(f.pC, 140), fit: num(f.pFit, 10),
    etaP: num(f.pEtaP, 60), etaM: num(f.pEtaM, 80), sub: num(f.pSub, 5), nightH: Math.max(0, Math.min(12, Math.round(num(f.pNightH, 0)))), mode: f.pMode === 'kw' ? 'kw' : 'well', kw: num(f.pKW, 0) };
}
export function missing(p) { const m = []; if (p.mode === 'kw') { if (!(p.kw > 0)) m.push('قدرة المضخة kW'); if (!(p.etaM > 0 && p.etaM <= 100)) m.push('كفاءة الموتور (1–100٪)'); return m; } if (!(p.Q > 0)) m.push('كمية المي باليوم'); if (!(p.swl > 0)) m.push('مستوى المي الثابت'); if (!(p.d > 0)) m.push('قطر الماسورة'); if (!(p.etaP > 0 && p.etaP <= 100)) m.push('كفاءة المضخة (1–100٪)'); if (!(p.etaM > 0 && p.etaM <= 100)) m.push('كفاءة الموتور (1–100٪)');
  if (p.dd < 0 || p.tank < 0 || p.lh < 0 || p.sub < 0 || p.fit < 0 || !(p.C > 0)) m.push('قيم موجبة للهبوط والخزان والماسورة والفواقد'); return m; }

/* Hazen–Williams head loss (m) for Q (m³/s), L (m), D (m) */
export const hw = (Q, L, D, C) => 10.67 * L * Math.pow(Q, 1.852) / (Math.pow(C, 1.852) * Math.pow(D, 4.87));

export function pumpCalc(p, mod) {
  const miss = missing(p); if (miss.length) return { miss };
  if (p.mode === 'kw') { const P1 = p.kw / (p.etaM / 100); return Object.assign({ miss, hrs: SUN_EQ_H + p.nightH, motor: p.kw, P1, Eday: P1 * SUN_EQ_H, Enight: P1 * p.nightH, p }, drive(p.kw, mod, p.nightH)); } // the pump is known: its nameplate kW sets the PV and the drive
  const hrs = SUN_EQ_H + p.nightH, qh = p.Q / hrs, Qs = qh / 3600, dyn = p.swl + p.dd, depth = dyn + p.sub, L = depth + p.tank + p.lh, D = p.d / 1000;
  const v = Qs / (Math.PI * D * D / 4), hfP = hw(Qs, L, D, p.C), hfF = hfP * p.fit / 100, hf = hfP + hfF, TDH = dyn + p.tank + hf;
  const Ph = 1000 * 9.81 * Qs * TDH / 1000, P2 = Ph / (p.etaP / 100), motor = MOTOR_KW.find(k => k >= P2 - 1e-9) || Math.ceil(P2), P1 = P2 / (p.etaM / 100);
  const Eday = P1 * SUN_EQ_H, Enight = P1 * p.nightH, Ehyd = 9.81 * p.Q * TDH / 3600; // kWh/day (ρ g V H, V in m³ → kWh)
  const dGood = Math.sqrt(4 * Qs / (Math.PI * 1.2)) * 1000; // the diameter that gives ~1.2 m/s
  return Object.assign({ miss, hrs, qh, Qs, dyn, depth, L, v, hfP, hfF, hf, TDH, Ph, P2, motor, P1, Eday, Enight, Ehyd, dGood, p }, drive(motor, mod, p.nightH));
}

/* the PV and the solar pump drive (VFD) for a motor of this kW, and the string on that drive from the chosen module */
function drive(motor, mod, nightH) {
  const ph = motor <= 2.2 ? '1ph' : '3ph', kwpRule = 1.4 * motor * (1 + (nightH || 0) / SUN_EQ_H / 0.85), vfd = MOTOR_KW.find(k => k >= motor - 1e-9) || motor; // the drive is rated by the motor kW (same size or one up); night hours: the sun also charges what the batteries give back (≈ 85 % round trip)
  // string on the solar pump drive: 3-ph 380 V drives need ~540 V MPP (MPPT ≈ 450–750 V, Voc ≤ 800 V); 1-ph 220 V drives ~310 V (MPPT ≈ 250–400 V, Voc ≤ 450 V)
  const win = ph === '3ph' ? { lo: 450, hi: 750, voc: 800, aim: 560 } : { lo: 250, hi: 400, voc: 450, aim: 320 };
  let str = null; if (mod && mod.Vmp > 0 && mod.Voc > 0 && mod.Pmax > 0) {
    const vocC = mod.Voc * 1.12, vmpH = mod.Vmp * 0.88, nMin = Math.ceil(win.lo / vmpH), nMax = Math.floor(win.voc / vocC), nAim = Math.round(win.aim / mod.Vmp);
    const need = Math.ceil(kwpRule * 1000 / mod.Pmax - 1e-9); let ns = Math.max(nMin, Math.min(nMax, nAim)), np = Math.max(1, Math.ceil(need / ns));
    for (let k = nMin; k <= nMax; k++) { const q = Math.ceil(need / k), n = k * q; if (n < ns * np || (n === ns * np && Math.abs(k - nAim) < Math.abs(ns - nAim))) { ns = k; np = q; } } // the smallest array that still meets the PV target
    str = { ok: nMin <= nMax, ns, np, n: ns * np, kwp: ns * np * mod.Pmax / 1000, vmp: ns * mod.Vmp, vocC: ns * vocC, nMin, nMax, win }; }
  return { ph, kwpRule, vfd, str };
}

/* the pump as rows of the load table (W per row = electrical input at the duty point) */
export function pumpLoads(r) {
  const W = Math.round(r.P1 * 1000), nm = 'مضخة غاطسة ' + r.motor + ' kW (بير)', rows = DAY_ROWS.map(([a, b, f]) => ({ n: nm, W, q: 1, f, a, b, c: false }));
  if (r.p.nightH > 0) rows.push({ n: nm + ' — ضخ ليلي', W, q: 1, f: 1, a: NIGHT_START, b: (NIGHT_START + r.p.nightH) % 24, c: false });
  return rows;
}
