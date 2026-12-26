/* Sanam PV — the collection boxes and their busbars, one source for the SLD, the 3D views and the wiring detail, for every system type:
   - DC: the combiner box when the strings are grouped (one + / − bar pair per output: each output feeds one MPPT), else the DC board at the inverter
     (one + / − pair per MPPT: strings of different MPPTs are never tied together).
   - battery DC: the bank's own + / − bars when several units feed one inverter.
   - AC: every inverter's breaker lands on L1 L2 L3 N PE bars, then one cable goes to the loads / the meter.
   Bar rating: the next standard size ≥ the design current (IEC 61439-1/-2; copper bars by the panel builder's table). */
export const BUS_STD = [63, 100, 125, 160, 200, 250, 400, 630, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6300];
export const busPick = I => BUS_STD.find(b => b >= I - 1e-6) || Math.ceil(I / 100) * 100;
const r1 = x => Math.round(x * 10) / 10;

/* E: the electrical design (elec.js); o: { nInv, perM (strings per MPPT), nBat, nMPPT } */
export function boards(E, o) { if (!E || !E.cab) return null; const cab = id => E.cab.find(x => x.id === id), dc = cab('dc'), bc = cab('bat'), nInv = Math.max(1, o.nInv || 1), perM = Math.max(1, o.perM || 1), Is = dc ? +dc.Ireq || 0 : 0;
  const nMax = E.cb && E.cb.boxes ? Math.max(1, E.cb.gMax || Math.max(...E.cb.outs || [1])) : 0;
  const Idc = nMax ? Is * nMax : Is * perM, Iac = 1.25 * nInv * (+E.Iac || 0), nU = o.nBat ? Math.ceil(o.nBat / nInv) : 0;
  return { dc: { comb: !!nMax, n: nMax ? E.cb.boxes.length : 1, nIn: nMax || perM, I: r1(Idc), bus: busPick(Idc) },
    ac: { nIn: nInv, I: r1(Iac), bus: busPick(Iac), over: Iac > BUS_STD[BUS_STD.length - 1], ph3: o.ph3 !== false },
    bat: bc && nU ? { nU, n: nInv, I: r1(+bc.Ireq || 0), bus: busPick(+bc.Ireq || 0) } : null }; }
/* conductor colours (IEC 60445): L1 brown, L2 black, L3 grey, N blue, PE green */
export const BAR = { '+': '#dc2626', '-': '#111827', L1: '#92400e', L2: '#1f2937', L3: '#9ca3af', N: '#2563eb', PE: '#16a34a' };
