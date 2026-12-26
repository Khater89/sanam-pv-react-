/* Which equipment suits the system: one ranking over the whole list (the project's database + the library), used by the automatic design.
   Modules: what the system really costs per kWh (price, area, heat). Inverters: how many may run in parallel, price, losses.
   Batteries: confirmed to work with the inverter first, then the size that fits the need.
   Sources: Deye SG01HP3 / SG04LP3 / SG05LP1 datasheets (max parallel units), Deye, Fronius, Solis, Dyness and Pylontech compatibility lists,
   Huawei LUNA2000 container datasheet (PCS and power). */

const low = s => String(s || '').toLowerCase(), brandOf = s => low(s).trim().split(/\s+/)[0];

/* ---------- inverters in parallel (no grid to follow: the units have to share one AC bus) ---------- */
const PAR = [[/\bSUN-?[\d.]+K.*LP1/i, 16], [/\bSUN-?[\d.]+K.*[HL]P3/i, 10], [/\bSPF\s*\d+/i, 6]];
/* { max, known }: known = the datasheet's own limit; else the 10 units the tool has always stopped at */
export function parMax(name) { const p = PAR.find(x => x[0].test(String(name || ''))); return p ? { max: p[1], known: true } : { max: 10, known: false }; }

/* ---------- plant storage: battery containers behind their own grid-forming converters (PCS) on the AC board ---------- */
/* Iac, Idc: the datasheet's maximum AC and DC currents (A) */
const PCS = [[/LUNA2000-(1\.0|2\.0)MWH/i, { model: 'Huawei LUNA2000-200KTL-H1', kW: 200, V: 800, Iac: 173.2, Idc: 207.6 }], [/LUNA2000-4472-2S/i, { model: 'Huawei LUNA2000-213KTL-H0', kW: 213, V: 800, Iac: 170.6, Idc: 218.5 }]];
export function pcsOf(name) { const p = PCS.find(x => x[0].test(String(name || ''))); return p ? p[1] : null; }
export const PCS_ETA = 0.99; // Huawei datasheet: 99.01 % maximum, each way
/* a grid inverter that can feed the PCS's 800 V board */
export const plantInv = s => !!s && (s.kind || 'grid') === 'grid' && s.phase === '3ph' && s.Pac >= 100 && s.Pac < 500 && +s.Vac === 800;

/* ---------- battery with inverter: 2 = in the maker's list (or the same maker), 1 = not confirmed, 0 = the maker doesn't list it ---------- */
const OWN = ['huawei', 'sungrow', 'solax', 'foxess'];
const LIST = { deye: { hv: ['dyness', 'byd', 'pylontech'], lv: ['dyness', 'byd', 'pylontech'] }, solis: { hv: ['byd', 'pylontech', 'dyness'], lv: ['byd', 'pylontech', 'dyness', 'felicity'] },
  goodwe: { hv: ['dyness'], lv: ['dyness', 'pylontech'] }, growatt: { hv: ['dyness'], lv: ['dyness', 'pylontech'] }, sofar: { hv: [], lv: ['dyness', 'pylontech'] } };
export function batFit(inv, bat, hv) { const i = brandOf(inv), b = brandOf(bat), m = String(bat || ''); if (!i || !b || i === 'generic') return 1;
  if (i === 'fronius') { if (b !== 'byd' || !/HV[SM] \d/.test(m)) return 0; const primo = /primo/i.test(inv); return /HVM 8\.3/.test(m) || primo && /HVS (10\.2|12\.8)|HVM 22\.1/.test(m) ? 0 : 2; }
  if (i === b) return 2; if (OWN.includes(i)) return 0; const L = LIST[i]; if (!L) return 1; if (L[hv ? 'hv' : 'lv'].includes(b)) return 2; return i === 'deye' ? 0 : 1; }
export const FIT_AR = { 2: 'متوافقة حسب الشركة المصنّعة', 1: 'توافقها مش مؤكد: اسأل المورّد قبل الشراء', 0: 'مش موجودة بلائحة البطاريات المتوافقة مع هالانفيرتر' };

/* ---------- modules ---------- */
const KNOWN = /^(jinko|longi|ja solar|ja\b|trina|canadian|risen|astronergy|philadelphia|huasun|tongwei|tw solar|das solar|qcells|hanwha|talesun|phono|znshine|suntech|yingli|gcl|aiko|boviet|vsun|seraphim|jolywood)/i;
const PREMIUM = /^(rec\b|maxeon|sunpower|panasonic|meyer burger|solaria|silfab|mission solar)/i; // sold well above the market price per watt
export const knownBrand = b => KNOWN.test(String(b || '').trim());
export const MKT_W = 0.115; // JD/W, the market price the tool uses when there is no quote
const REST_W = 0.17, AREA = 14, AREA_TIGHT = 100, DT = 25; // the rest of the system JD/W; steel, clamps and labour JD per m² of modules; what a m² is worth when the drawn area can't hold the size needed; mean cell heat over 25 °C while producing
/* rows: { val, r, lib, jw (quoted JD/W or null) }; tight: the drawing can't hold the size the consumption needs. → the same objects + score / eff / why, best first */
export function rankModules(rows, o) { const tight = !!(o && o.tight), out = [];
  rows.forEach(x => { const r = x.r, A = (+r.length_m || 2.382) * (+r.width_m || 1.134), eff = r.pmax_w / (A * 1000); if (!(r.pmax_w > 0) || !(eff > 0.1) || (x.lib && eff > 0.248)) return; // above 24.8 % a listed size is an area error, not a module on sale
    const kn = knownBrand(r.brand), doubt = x.jw != null || r.verified ? 0 : PREMIUM.test(r.brand) ? 0.6 : !kn ? 0.12 : x.lib ? 0.03 : 0.02, p = x.jw != null ? x.jw : MKT_W * (1 + doubt), g = +r.gamma_p || -0.35;
    const score = (p + REST_W + (tight ? AREA_TIGHT : AREA) / (eff * 1000)) / (1 + g / 100 * DT); out.push(Object.assign({}, x, { score, eff, why: whyMod(x, eff, g, tight) })); });
  return out.sort((a, b) => a.score - b.score || b.r.pmax_w - a.r.pmax_w || String(a.val).localeCompare(String(b.val))); }
const d1 = v => (Math.round(v * 10) / 10).toString();
function whyMod(x, eff, g, tight) { return (tight ? 'المساحة المرسومة ضيقة، وهو من أعلى الألواح كفاءة (' + d1(eff * 100) + '٪)' : 'أقل كلفة على كل kWh من بين كل الألواح باللائحة: كفاءة ' + d1(eff * 100) + '٪ وخسارة حرارة ' + d1(-g * 100) / 100 + '٪ لكل درجة') + (x.jw != null ? '، وسعره عندك ' + d1(x.jw * 1000) + ' فلس/W' : '، والسعر تقديري (ما إله عرض سعر عندك)'); }
/* a short list for the design loops: the best ones, and the best of each current class (an inverter with small MPPT inputs needs a low-current module) */
export function shortModules(ranked, n) { const out = ranked.slice(0, n || 40), S = new Set(out); for (const [lo, hi] of [[0, 11], [11, 13], [13, 14], [14, 16], [16, 18.5], [18.5, 99]]) ranked.filter(x => x.r.imp > lo && x.r.imp <= hi).slice(0, 3).forEach(x => { if (!S.has(x)) { S.add(x); out.push(x); } }); return out; }

/* ---------- inverters: among the ones that fit equally well ---------- */
/* x: { val, s, name, lib, verified }; imp: the module's current (an inverter whose MPPT inputs cut it loses energy); lower is better: losses, and a little doubt for numbers nobody checked */
export function invPenalty(x, imp) { const gen = String(x.val).startsWith('p:'); return (gen ? 0.3 : x.verified ? 0 : x.lib ? 0.03 : 0.02) + Math.max(0, 0.99 - (x.s.euroEff || 0.96)) * 3 + (imp > 0 && x.s.ImaxMPPT && imp > x.s.ImaxMPPT + 1e-6 ? 0.2 : 0); }
