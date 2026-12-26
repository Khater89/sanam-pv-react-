/* 🤖 The tool picks the most suitable system: when the roof / land is drawn (or the consumption changes) the size and the connection scheme with the
   highest net gain are chosen, the auto design builds them on the drawing, and a card says why in plain Arabic (controller side; maths in lib/engine/best.js).
   Hands off when the client's side decides: a typed kWp, inverters / strings set by hand, a roof filled or counted by hand, a scheme picked by hand.
   When a system gets bigger and another scheme suits it better, the tool says so and asks before switching (ctl.mechAsk). */
import C from './engine/pv-core';
import PG from './engine/pvgis';
import J from './engine/jo-rules';
import * as PR from './engine/price';
import * as RF from './engine/roof';
import * as BE from './engine/best';
import * as CN from './canopy';
import { fmt } from './controller';

const j0 = x => fmt(Math.round(x), 0), MECH_AR = { netOn: 'صافي القيمة (نفس الموقع)', netOff: 'صافي القيمة (خارج الموقع)', zero: 'التصدير الصفري', sellAll: 'تصدير الكل واستجرار الكل' };
export const mechAr = m => MECH_AR[m] || m;

/* is the tool the one choosing the size? */
export function bestOn(ctl, R) { const f = ctl.f; if (ctl.isOff() || ctl.viewOnly || ctl.frozen || +f.kwpT > 0 || f.sizeMan === '1' || !ctl.hasCons() || ctl.utilOn()) return false;
  R = R || ctl.roof(); return !(R && R.pts && R.pts.length > 2 && R.lay && R.lay.fill && R.lay.fill !== 'design') || !!ctl.eChg; }

/* the client's own consumption, also after a typed / drawn size replaced the bills */
function realCons(ctl, fn) { if (ctl.hasCons()) return fn(); let s = null; try { s = JSON.parse(ctl.f.billsSave || 'null'); } catch (e) { s = null; } if (!s || !(s.cm === 'loads' || (s.b || []).some(x => x !== '' && x != null))) return null;
  const f0 = {}, cm = ctl.cmode, info = ctl.out.billInfo; ['dBasis', 'dPh'].concat(Array.from({ length: 12 }, (_, i) => 'b' + i)).forEach(k => { f0[k] = ctl.f[k]; });
  try { for (let i = 0; i < 12; i++) ctl.f['b' + i] = s.b[i] ?? ''; ctl.f.dBasis = 'cons'; ctl.f.dPh = ''; ctl.cmode = s.cm || 'bills'; return ctl.hasCons() ? fn() : null; } finally { Object.assign(ctl.f, f0); ctl.cmode = cm; ctl.out.billInfo = info; } }
const withMech = (ctl, m, fn) => { const m0 = ctl.f.mech; ctl.f.mech = m; try { return fn(); } finally { ctl.f.mech = m0; } };

/* schemes on the table: the hand-picked one alone, else every scheme the sector may use on its own site (wheeling needs a second site; the bill of a
   hybrid that sells everything isn't modelled) */
export function mechsFor(ctl) { const f = ctl.f; return f.mechMan === '1' ? [f.mech || 'netOn'] : ['netOn', 'zero', 'sellAll'].filter(m => J.mechOk(m, f.sector) && !(m === 'sellAll' && ctl.stype() === 'hybrid')); }
/* most modules the drawn outline holds (no scheme cap), null = nothing drawn */
function roofMods(ctl) { const R = ctl.roof(), m = ctl.mod(); if (!R || R.pts.length < 3 || !m.Pmax) return null; const q = JSON.parse(JSON.stringify(R)); Object.assign(q.lay, { fill: 'max', off: [] }); ['nMan', 'nReq', 'nUse', 'cs', 'pitchFit', 'keepD'].forEach(k => delete q.lay[k]);
  try { const k = CN.holds(ctl, m, ctl.num('tilt') || 0); if (k != null) return k; const Y = ctl.layoutOf(q, m, null, ctl.num('tilt') || 0, null); return Y ? Y.n : 0; } catch (e) { return null; } }

/* synchronous snapshot of what every scheme allows, then the hourly comparison */
function gather(ctl) { const f = ctl.f, b = ctl.bills().slice(), load0 = ctl.cmode === 'loads' ? ctl.dailyProfile().slice() : null, phs = {}, mechs = mechsFor(ctl);
  mechs.forEach(m => { phs[m] = withMech(ctl, m, () => { const z = ctl.emrcSize(); return z ? { kw: ctl.kwAllowed(z), dc: ctl.dcacLim(), ph: ctl.subPh(), monthly: z.monthly } : null; }); });
  return { b, load0, mechs, lim: phs, sector: f.sector, shape: f.shape === 'auto' ? J.shapeFor(f.sector) : f.shape, bands: ctl.parseBands(f.bands || '') || J.TARIFF[f.sector].bands, st: ctl.stype(), crit: ctl.cmode === 'loads' ? ctl.dailyProfile(true).slice() : null, prof: ctl.dailyProfile().slice() }; }
async function series(ctl, G) { const json = await ctl.getWeather(), W = PG.fromJSON(json, ctl.num('tz')), rows = W.rows, m = ctl.mod(), v = ctl.inv(), conv = C.fitConv(v.maxEff || 0.98, v.euroEff || 0.97), sims = {};
  const load = G.load0 ? rows.map(r => G.load0[Math.floor(r.hour) % 24]) : J.loadProfile(rows, G.b, G.shape);
  const sim = dc => { const k = Math.round(dc * 50) / 50; return sims[k] || (sims[k] = C.simulate({ weather: rows, module: { Pmax: 1000, gammaP: m.gammaP || -0.3, eff: isFinite(m.eff) ? m.eff : 0.21 }, nModules: 1, tilt: ctl.num('tilt') || 0, azimuth: ctl.num('az') || 0, convKW: 1 / k, converter: conv, site: ctl.site(), losses: ctl.losses(), lowIrrK: ctl.num('kIrr') }).hourly); };
  const night = G.prof.reduce((a, x, h) => a + (h < 7 || h >= 17 ? x : 0), 0), hyb = G.st === 'hybrid';
  const batKWh = c => hyb ? Math.min(night * (ctl.num('bDays') || 1) / 0.8 / 0.95, Math.min(c.kac, c.kwp) * 3) : 0; // same rule as the battery the auto design picks (batNeed)
  return { rows, load, sector: G.sector, bands: G.bands, batKWh, series: c => { const H = sim(c.kwp / c.kac), k = c.kwp; if (!hyb) return { pv: H.map(h => Math.max(0, h.eout) * k), load };
    const kWh = Math.max(0.1, batKWh(c)), S = C.simulateStorage({ pdc: H.map(h => h.pdc * k), load, critical: G.crit && rows.map(r => G.crit[Math.floor(r.hour) % 24]), months: rows.map(r => r.month), kWac: c.kac, converter: conv, battery: { kWh, socMin: (ctl.num('bSmin') || 10) / 100, chargeStop: (ctl.num('bSmax') || 96) / 100, rte: (ctl.num('bR') || 95) / 100, maxChargeKW: kWh / 2, maxDischargeKW: kWh / 2 }, mode: 'hybrid', exportAllowed: c.mech !== 'zero', acLimit: true, pvMaxKW: c.kwp * 1.3 });
    const prod = H.reduce((a, h) => a + Math.max(0, h.eout) * k, 0); return { pv: Array.from(S.exp), load: Array.from(S.imp), base: load, prod, waste: prod > 0 ? Math.max(0, S.year.eUnused / prod) : 0 }; } }; }
function priced(ctl, c, S, ph) { const e = PR.estimate({ kWp: c.kwp, kWac: c.kac, stype: ctl.stype(), phase: ph, sector: ctl.f.sector, batKWh: S.batKWh(c), batHV: false, mount: ctl.f.mount || 'roof', k: ctl.num('pk') || 1 });
  return Object.assign(c, { capex: e.tot[1], bb: ctl.num('bb'), fee: ctl.num('fee') }); }
const econ = ctl => { const E = ctl.or2E(); return { wacc: E.wacc, years: E.years, deg: E.deg }; };

/* compare every real inverter size (one kind of inverter, up to 10) up to each scheme's limit and to what the roof holds */
export async function bestCalc(ctl) { const P = ctl.mod().Pmax; if (!P) return null;
  const G = gather(ctl), nRoof = roofMods(ctl), cands = cap => { const roofKW = cap && nRoof != null ? nRoof * P / 1000 : Infinity, out = [];
    G.mechs.forEach(m => { const z = G.lim[m]; if (!z || !(z.kw > 0)) return; let any = null;
      const walk = top => { for (let t = top, i = 0; t > top / 40 && i < 200; i++) { const q = withMech(ctl, m, () => ctl.pickInv(t, 'cap')); if (!q || q.over) break; const kac = Math.round(q.n * q.x.s.Pac * 100) / 100; t = kac - Math.max(0.01, kac * 0.02); // the next real size down; sizes within 2 % of each other count as one
        const n = Math.floor(Math.min(kac * z.dc, roofKW) * 1000 / P + 1e-9); if (n < 1) continue; const c = { mech: m, kac, n, kwp: n * P / 1000, ph: z.ph }; if (c.kwp / kac < 0.9) { any = c; continue; } out.push(c); } };
      walk(Math.min(z.kw, roofKW / 0.9)); if (!out.some(c => c.mech === m)) walk(z.kw); // start at the largest inverter the roof can load; when none is that small, the smallest there is
      if (any && !out.some(c => c.mech === m)) out.push(any); }); return out; };
  const L = cands(true); if (!L.length) return { none: nRoof === 0 ? 'roof' : 'inv', nRoof };
  const S = await series(ctl, G), E = econ(ctl), rows = L.map(c => BE.evalOne(priced(ctl, c, S, c.ph), S, E)), def = J.bestMech(ctl.f.sector).mech, r = BE.choose(rows, def, E); if (!r) return null;
  let free = null; if (nRoof != null && r.pick.n >= nRoof - 1) { const f = BE.choose(cands(false).map(c => BE.evalOne(priced(ctl, c, S, c.ph), S, E)), def, E); if (f && f.pick.kwp > r.pick.kwp * 1.1) free = f.pick; } // the roof is what stops it: how big would it be?
  return Object.assign(r, { rows, nRoof, P, free, lim: G.lim, mechs: G.mechs, monthly: G.b.reduce((a, x) => a + x, 0) / 12, def }); }

/* what the choice depends on. The tilt and azimuth are left out on purpose: they never change the module count (his rule, 2026-12-17) */
function keyOf(ctl) { const R = ctl.roof() || { pts: [] }, f = ctl.f, L = R.lay || {}, s = JSON.stringify([ctl.stype(), f.sector, f.btype, f.regime, f.bands, f.bb, f.fee, f.sPh, f.shape, f.mechMan === '1' ? f.mech : '', f.mount, f.modP, f.pk, ctl.bills().map(Math.round), ctl.cmode === 'loads' ? ctl.dailyProfile() : 0, R.pts, R.bld, R.trees, R.zone, L.setback, L.orient, L.struct, CN.managed(ctl, R) && !L.hMan ? 'auto' : L.h1]);
  let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }
/* what the ranking also rests on besides the design inputs: site, weather, losses, money. Kept apart from the key so sealing a design never hides a change made meanwhile (coordinates to ~1 km: nudging the pin isn't a new site). The cable losses are left out: the design writes them itself */
export function envOf(ctl) { const E = econ(ctl), r2 = k => { const x = ctl.num(k); return x == null ? '' : x.toFixed(2); }, w = ctl.fileWeather; return JSON.stringify([r2('lat'), r2('lon'), ctl.num('tz'), ctl.num('alb'), ctl.num('kIrr'), ctl.f.wxS || '', w ? (w.src && (w.src.name || w.src.label)) || 'file' : '', E.wacc, E.years, E.deg, Object.assign(ctl.losses(), { ohmicSTC: 0, acOhmSTC: 0 })]); }
/* the shown figures rest on a site or money setting that was changed since */
export const bestStale = ctl => !!(ctl.bestRes && ctl.bestRes.env && ctl.bestRes.env !== envOf(ctl));
export function bestSaved(ctl) { try { return JSON.parse(ctl.f.bestD || 'null'); } catch (e) { return null; } }

/* for the auto design: { kac, n } to build, with the scheme set; null = not the tool's call. A first choice (or a new consumption / sector) sets the scheme;
   once a system stands, a redrawn roof that suits another scheme better only asks */
export async function bestPick(ctl, again) { if (!bestOn(ctl)) return null; if (!ctl.mod().Pmax) { const c = ctl.modCands()[0]; if (c && c.val) { ctl.set('modP', c.val); ctl.setMod(); ctl.modAuto = true; } } const k = keyOf(ctl), env = envOf(ctl), D = bestSaved(ctl); if (D && D.k === k && D.e === env && D.kac > 0 && (ctl.f.mech || 'netOn') === D.mech) return D;
  const B = await bestCalc(ctl); if (!bestOn(ctl)) return null; if ((keyOf(ctl) !== k || envOf(ctl) !== env) && !again) return bestPick(ctl, 1); /* edited while the weather was loading: once more on the new inputs */ if (!B || B.none) { ctl.bestRes = B; return null; }
  let p = B.pick; const cur = ctl.f.mech || 'netOn'; ctl.mechAsk = null;
  if (D && !ctl.eChg && D.sec === ctl.f.sector && p.mech !== cur && B.best[cur]) { if (ctl.f.askNo !== cur + '>' + p.mech) { ctl.mechAsk = askOf(cur, p.mech, B.best[cur], p, 'draw'); askToast(ctl); } p = B.best[cur]; }
  if (ctl.eChg) ctl.f.askNo = '';
  if (p.mech !== cur) ctl.set('mech', p.mech);
  const N = { k: keyOf(ctl), e: env, sec: ctl.f.sector, mech: p.mech, kac: p.kac, n: p.n, w: B.P }; ctl.bestRes = Object.assign({}, B, { pick: p, env }); ctl.set('bestD', JSON.stringify(N)); ctl.fixMech(); return N; }
/* the explanation of a choice that already stands (project reopened, or back to an earlier system): computed for the card only, nothing in the design changes */
export async function bestShow(ctl) { const D = bestSaved(ctl); if (ctl.showBusy || ctl.bestRes || !D || !bestOn(ctl) || !ctl.lastC || ctl.num('tilt') == null) return; ctl.showBusy = true;
  try { const env = envOf(ctl), B = await bestCalc(ctl), p = B && B.rows && B.rows.find(x => x.mech === D.mech && Math.abs(x.kac - D.kac) < 0.01); if (!ctl.bestRes && p && bestOn(ctl)) ctl.bestRes = Object.assign({}, B, { pick: p, env }); else if (!ctl.bestRes) ctl.bestRes = {}; } catch (e) { if (!ctl.bestRes) ctl.bestRes = {}; } finally { ctl.showBusy = false; } ctl.emit(); }
/* the auto design finished (it may have taken another module): the choice now stands for these inputs */
export function bestSeal(ctl) { const D = bestSaved(ctl); if (D) { D.k = keyOf(ctl); ctl.set('bestD', JSON.stringify(D)); } }
/* the tilt that suits the system: on the grid the one with the most sun over the year; off-grid the design rests on the weakest month, so the lowest tilt that
   still gets 98 % of the best sun of that month (steeper adds wind load, steel and row spacing for almost nothing). Sun on the plane, before row shading. */
const MDAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export function tiltAdvice(ctl, W) { const az = ctl.num('az') || 0, off = ctl.isOff(), at = t => { const r = C.simulate({ weather: W, module: { Pmax: 1000, gammaP: -0.3, eff: 0.21 }, nModules: 1, tilt: t, azimuth: az, site: ctl.site() }); let wm = Infinity, m = 0; r.monthly.forEach((x, i) => { const d = x.globEff / MDAYS[i]; if (d < wm) { wm = d; m = i; } }); return { t, yr: r.year.globEff, wm, m }; };
  const key = [az, off, JSON.stringify(ctl.site()), W.length, W[4000] && JSON.stringify(W[4000])].join('|'); let L = ctl.TLT && ctl.TLT.key === key ? ctl.TLT.L : null; if (!L) { L = []; for (let t = 10; t <= (off ? 55 : 45); t += 5) L.push(at(t)); ctl.TLT = { key, L }; }
  const top = Math.max(...L.map(x => x.wm)), rec = off ? L.find(x => x.wm >= 0.98 * top) : L.reduce((a, x) => x.yr > a.yr ? x : a), t = ctl.num('tilt'), cur = t == null ? null : L.find(x => x.t === t) || at(t);
  return { off, rec, cur, yr: cur ? 1 - cur.yr / rec.yr : 0, wm: cur ? 1 - cur.wm / rec.wm : 0, warn: !!cur && (off ? cur.wm < 0.97 * rec.wm || (cur.t > rec.t + 4 && cur.yr < 0.98 * rec.yr) : cur.yr < 0.97 * rec.yr) }; }
export async function bestTilt(ctl) { return tiltAdvice(ctl, PG.fromJSON(await ctl.getWeather(), ctl.num('tz')).rows).rec.t; }
const pc1 = x => fmt(Math.abs(x) * 100, 1) + '٪';
export function tiltHTML(A) { if (!A || !A.warn) return ''; const r = A.rec, c = A.cur, side = x => pc1(x) + (x >= 0 ? ' أقل' : ' أكثر');
  return '<div class="warn">📐 <b>الميل ' + c.t + '° مش الأنسب، والأحسن ' + r.t + '°.</b> على ' + c.t + '° الشمس على الألواح ' + side(A.yr) + ' بالسنة' + (A.off ? '، و' + side(A.wm) + ' بأضعف شهر (' + fmt(c.wm, 2) + ' مقابل ' + fmt(r.wm, 2) + ' kWh/m² باليوم)' : '') + '.' + (c.t > r.t ? ' والميل العالي بيزيد حمل الهوا على الهيكل.' : '') + ' بتغيّره بخطوة «الاتجاه والرسم».</div>'; }

const askToast = ctl => ctl.toast('🔁 صار في طريقة ربط أنسب: «' + mechAr(ctl.mechAsk.to) + '». شوف كرت «النظام الأنسب» وجاوب إذا بدك تعتمدها'); // the card may be off screen
function askOf(cur, to, a, b, how) { const kw = fmt(b.kwp, 1); return { cur, to, how, kwp: b.kwp, kac: b.kac, a, b,
  msg: how === 'draw' ? 'بعد ما تغيّرت الرسمة، الأنسب صار «' + mechAr(to) + '» على ' + kw + ' kWp بدل «' + mechAr(cur) + '» على ' + fmt(a.kwp, 1) + ' kWp.' : 'النظام صار ' + kw + ' kWp، وبهالحجم في طريقة ربط ثانية صارت أنسب: «' + mechAr(to) + '» بدل «' + mechAr(cur) + '».',
  why: whyMech(cur, to, a, b) }; }
function whyMech(cur, to, a, b) { const t = []; if (a.allow != null && a.kac > a.allow + 0.01) t.push('«' + mechAr(cur) + '» مسموح فيها لحد ' + fmt(a.allow, 1) + ' kW بس على استهلاكك، ونظامك صار ' + fmt(a.kac, 1) + ' kW.');
  t.push('توفيرك بالشهر على «' + mechAr(to) + '» حوالي ' + j0(b.save) + ' دينار' + (a.allow != null && a.kac > a.allow + 0.01 ? '.' : '، وعلى «' + mechAr(cur) + '» حوالي ' + j0(a.save) + '.'));
  if (to === 'sellAll') t.push('كل إنتاجك بينباع لشركة الكهربا بـ ' + fmt(b.bb, 0) + ' فلس للكيلو، واستهلاكك بتشتريه عادي، وما بتدفع بدل شبكة' + (a.fee12 > 1 ? ' (هسا بتدفع ' + j0(a.fee12) + ' دينار بالشهر)' : '') + '.');
  else if (to === 'zero') t.push('الألواح بتغذي أحمالك بس، وما بيطلع إشي عالشبكة، وبيلزم جهاز منع تصدير.'); else if (to === 'netOn') t.push('الزيادة بتطلع عالشبكة وبتنزل من فاتورتك.'); return t; }

/* a size set by hand (typed kWp, roof filled / counted, + modules): does another scheme suit it better on the client's own consumption? → ask, never switch alone */
export async function sizeAsk(ctl) { const c = ctl.lastC; if (ctl.isOff() || ctl.viewOnly || ctl.frozen || !c || !c.nModules || !(c.kWac > 0) || ctl.utilOn() || bestOn(ctl)) return null; const f = ctl.f, cur = f.mech || 'netOn', key = [c.nModules, c.kWac, cur].join('|');
  const G = realCons(ctl, () => { const m0 = f.mechMan; f.mechMan = ''; try { const g = gather(ctl); if (!g.lim[cur]) return null; return g; } finally { f.mechMan = m0; } }); ctl.mechAsk = null; ctl.bigNote = ''; if (!G) { ctl.emit(); return null; }
  const S = await series(ctl, G), E = econ(ctl); if (!ctl.lastC || [ctl.lastC.nModules, ctl.lastC.kWac, f.mech || 'netOn'].join('|') !== key) return null; // the size moved on meanwhile: its own check follows
  const rows = G.mechs.map(m => { const z = G.lim[m]; return Object.assign(BE.evalOne(priced(ctl, { mech: m, kac: c.kWac, kwp: c.kWp, n: c.nModules }, S, z.ph), S, E), { allow: z.kw }); }), ok = rows.filter(r => r.kac <= r.allow * 1.005 + 0.01), a = rows.find(r => r.mech === cur);
  if (!ok.length) { const mx = Math.max(...rows.map(r => r.allow)); ctl.bigNote = 'هالحجم (' + fmt(c.kWac, 1) + ' kW) أكبر من المسموح على استهلاكك بكل طرق الربط: أكثر إشي ' + fmt(mx, 1) + ' kW. شركة الكهربا ممكن ترفضه.'; ctl.emit(); return null; }
  const b = ok.reduce((x, r) => r.save > x.save ? r : x), curOk = ok.includes(a); if (b.mech !== cur && (!curOk || b.save > a.save + Math.max(5, Math.abs(a.save) * 0.03)) && f.askNo !== cur + '>' + b.mech) { ctl.mechAsk = askOf(cur, b.mech, a, b, 'size'); askToast(ctl); }
  ctl.emit(); return ctl.mechAsk; }

/* the card */
export function bestHTML(ctl) { const B = ctl.bestRes; if (!B || !bestOn(ctl) || !(B.pick || B.none)) return ''; if (B.none) return '<div class="warn">⚠ ' + (B.none === 'roof' ? 'المساحة المرسومة ما بتساع ولا لوح: كبّر الرسمة أو شيل عائق.' : 'ما لقيت انفيرتر بيناسب المسموح على استهلاكك.') + '</div>'; const p = B.pick, c = ctl.lastC, box = (t, v, s) => '<div class="bc-box ok"><div>' + t + '</div><b>' + v + '</b>' + (s ? '<small>' + s + '</small>' : '') + '</div>', ex = [];
  const same = B.rows.filter(r => r.mech === p.mech), big = same.reduce((a, r) => r.kwp > a.kwp ? r : a, same[0]), oth = Object.keys(B.best).filter(m => m !== p.mech).map(m => B.best[m]);
  let h = '<div class="bc-row">' + box('حجم النظام', fmt(c && c.kWp ? c.kWp : p.kwp, 1) + ' kWp', (c && c.nModules ? c.nModules : p.n) + ' لوح · انفيرتر ' + fmt(c && c.kWac ? c.kWac : p.kac, 1) + ' kW') + box('طريقة الربط', mechAr(p.mech)) + box('توفيرك بالشهر', '≈ ' + j0(p.save) + ' JD', 'من ' + j0(p.before) + ' لـ ' + j0(p.after)) + box('السعر التقديري', '≈ ' + j0(p.capex) + ' JD', p.payback ? 'بيرجّع حقه بـ ' + fmt(p.payback, 1) + ' سنة' : '') + '</div>';
  if (bestStale(ctl)) h = '<div class="warn">⚠ تغيّر الموقع أو الطقس أو الفواقد أو الإعدادات المالية بعد هالحسبة، فالأرقام تحت قديمة. اضغط «احسبها من جديد».</div>' + h;
  if (!B.pays) h += '<div class="warn">⚠ على تعرفتك واستهلاكك ما في حجم بيربّح على 25 سنة (بعد حساب قيمة المصاري مع الوقت). اخترنا أكثر واحد بينزّل الفاتورة، بس فكّر فيها قبل ما تركّب.</div>';
  if (big.kwp > p.kwp * 1.03) ex.push('<b>ليش مش أكبر؟</b> لو كبّرناه لـ ' + fmt(big.kwp, 1) + ' kWp بيزيد السعر ' + j0(big.capex - p.capex) + ' دينار، و' + (big.save < p.save - 1 ? 'التوفير <b>بينزل</b> لـ ' + j0(big.save) + ' دينار بالشهر' : big.save < p.save + 1 ? 'التوفير بيضل نفسه' : 'التوفير بيزيد ' + j0(big.save - p.save) + ' دينار بالشهر بس') + '.' + (big.fee12 > p.fee12 + 1 ? ' السبب: شركة الكهربا بتاخد ' + fmt(p.fee, 1) + ' دينار بالشهر على كل كيلو واط انفيرتر.' : '') + (big.waste > p.waste + 0.03 ? ' و' + fmt(big.waste * 100, 0) + '٪ من كهربته بتضيع لأنه ما في مين يستهلكها.' : ''));
  else if (B.free) ex.push('<b>ليش مش أكبر؟</b> ' + (ctl.f.mount === 'ground' ? 'الأرض' : 'السطح') + ' ما بيساع أكثر من ' + B.nRoof + ' لوح. لو في مساحة زيادة، الأنسب بيصير حوالي ' + fmt(B.free.kwp, 1) + ' kWp.');
  else ex.push('<b>ليش مش أكبر؟</b> هاد أكبر حجم بتسمح فيه الهيئة على استهلاكك (' + j0(B.monthly) + ' كيلو بالشهر)، وكله بيوفّي.');
  const sm = same.filter(r => r.kwp < p.kwp * 0.75).sort((a, b) => b.kwp - a.kwp)[0]; if (sm) ex.push('<b>ليش مش أصغر؟</b> على ' + fmt(sm.kwp, 1) + ' kWp بتوفّر ' + j0(sm.save) + ' دينار بالشهر بس.');
  if (ctl.f.mechMan === '1') ex.push('<b>طريقة الربط</b> إنت اخترتها بإيدك، فالأداة اختارت الحجم الأنسب إلها بس.');
  else oth.forEach(o => ex.push('<b>ليش مش «' + mechAr(o.mech) + '»؟</b> أحسن حجم إلها ' + fmt(o.kwp, 1) + ' kWp بـ ' + j0(o.capex) + ' دينار، وبتوفّر ' + j0(o.save) + ' دينار بالشهر، وعلى 25 سنة ' + (o.npv > p.npv ? 'فرقها عن المختار بسيط، فخلّينا الطريقة المعتادة لقطاعك.' : 'ربحها أقل من المختار.')));
  h += '<ul class="bc-ex">' + ex.map(x => '<li>' + x + '</li>').join('') + '</ul>';
  if (c && c.nModules && c.nModules !== p.n) h += '<div class="mute">الحسبة على ' + p.n + ' لوح (' + fmt(p.kwp, 1) + ' kWp)، والمبني ' + c.nModules + ' لأنه أقرب عدد بيعطي strings متساوية على الانفيرتر.</div>';
  return h + '<div class="mute">الأرقام تقريبية قبل حساب الظل، والسعر تقدير سوق مش عرض سعر. الفاتورة الدقيقة بتطلع بعد المحاكاة.</div>'; }

/* ↩ back to the system before the last change (size, scheme, equipment, drawing, bills): the last 3, saved with the project. Only design fields are
   kept: a project shared by link hides the client's name and the quotation, so they must not travel inside this copy */
const PREV_KEYS = /^(m[A-Z].*|i[A-Z].*|b\d+|b[A-Z].*|mech|mechMan|sizeMan|bestD|askNo|kwpT|eK|kBase|dBasis|dPh|sPh|billsSave|modP|invP|batP|nInv|ns|nstr|dcacT|tilt|az|roof|mount)$/;
export function prevList(ctl) { try { const L = JSON.parse(ctl.f.bestPrev || '[]'); return Array.isArray(L) ? L : []; } catch (e) { return []; } }
export function prevPush(ctl, was) { const c = ctl.lastC; if (ctl.isOff() || !c || !c.nModules) return; const f = {}; Object.keys(ctl.f).forEach(k => { if (PREV_KEYS.test(k) && k !== 'bFix') f[k] = ctl.f[k]; }); Object.assign(f, was || {});
  const L = prevList(ctl), x = { t: fmt(c.kWp, 1) + ' kWp · ' + mechAr(ctl.f.mech || 'netOn'), cm: ctl.cmode, f }, l = L[L.length - 1]; if (l && JSON.stringify(l) === JSON.stringify(x)) return; ctl.set('bestPrev', JSON.stringify(L.concat([x]).slice(-3))); }
export function bestBack(ctl) { if (ctl.frozen) { ctl.lockMsg(); return; } const L = prevList(ctl), x = L.pop(); if (!x) return; ctl.snap(); const now = ctl.f.mech || 'netOn'; ['adT', 'syT', 'akT'].forEach(k => clearTimeout(ctl[k])); ctl.backN = (ctl.backN || 0) + 1; // a design still being computed must not land on the restored one
  ctl.set('modP', x.f.modP); ctl.setMod(); ctl.set('invP', x.f.invP); ctl.setInv(); Object.assign(ctl.f, x.f); ctl.cmode = x.cm || ctl.cmode; ctl.set('bestPrev', JSON.stringify(L)); ctl.eChg = false; ctl.mechAsk = null; ctl.bigNote = ''; ctl.bestRes = null;
  if ((x.f.mech || 'netOn') !== now) ctl.set('askNo', (x.f.mech || 'netOn') + '>' + now); // they chose to come back: the same switch isn't offered again
  ctl.RC = null; ctl.UTC = null; ctl.out.syncMsg = ''; ctl.out.sizeMsg = ''; ctl.out.autoRes = ''; ctl.fixMech(); ctl.batUpd(); ctl.sysCheck(); ctl.emrc(); ctl.simLater(); ctl.toast('↩ رجعنا للتصميم السابق: ' + x.t + ' ✓', 'ok'); ctl.emit(); }

/* the person's answers */
export function mechTake(ctl) { const A = ctl.mechAsk; if (!A) return; ctl.snap(); prevPush(ctl); ctl.mechAsk = null; ctl.f.askNo = ''; ctl.set('mech', A.to);
  if (A.how === 'draw') { const D = bestSaved(ctl) || {}; ctl.set('bestD', JSON.stringify(Object.assign(D, { k: '', sec: ctl.f.sector, mech: A.to }))); ctl.fixMech(); ctl.toast('تمام، اعتمدنا «' + mechAr(A.to) + '» ✓', 'ok'); return ctl.autoDesign(); }
  ctl.set('mechMan', '1'); ctl.fixMech(); if (ctl.f.dBasis === 'kwp' && !ctl.domGrid() && ctl.lastC) ctl.billsSet(ctl.lastC.kWac); // the consumption that stands for this size, at the new scheme's share
  ctl.RC = null; ctl.emrc(); ctl.sysCheck(); ctl.simLater(); ctl.toast('تمام، اعتمدنا «' + mechAr(A.to) + '» ✓', 'ok'); ctl.emit(); }
export function mechKeep(ctl) { const A = ctl.mechAsk; if (!A) return; ctl.set('askNo', A.cur + '>' + A.to); ctl.mechAsk = null; ctl.emit(); }
/* the button: back to the client's consumption, the tool picks everything */
export function bestGo(ctl) { if (ctl.frozen) { ctl.lockMsg(); return Promise.resolve(); } const f = ctl.f; ctl.snap(); let s = null; try { s = JSON.parse(f.billsSave || 'null'); } catch (e) { s = null; }
  const restored = !ctl.hasCons(); if (restored && s) prevPush(ctl);
  if (!ctl.hasCons() && s && (s.cm === 'loads' || (s.b || []).some(x => x !== '' && x != null))) { for (let i = 0; i < 12; i++) f['b' + i] = s.b[i] ?? ''; ctl.cmode = s.cm || 'bills'; ctl.set('dBasis', 'cons'); ctl.set('dPh', ''); ctl.set('billsSave', ''); if (ctl.cmode === 'loads') ctl.sumLoads(); }
  if (!ctl.hasCons()) { ctl.toast('أدخل فواتيرك أو أحمالك أول (تبويب الاستهلاك)، وبعدها بختار النظام الأنسب', 'bad'); return Promise.resolve(); }
  if (!restored) prevPush(ctl); ['kwpT', 'sizeMan', 'mechMan', 'bestD', 'askNo'].forEach(k => ctl.set(k, '')); ctl.mechAsk = null; ctl.bigNote = ''; ctl.eChg = true; ctl.roofFollow(); ctl.emrc(); return ctl.autoDesign(); }
