/* Sanam PV — app controller.
   All design logic of the single-file version (sanam-pv.html v0.6), ported 1:1:
   DOM reads/writes became a field store (this.f) and HTML outputs (this.out) that React renders.
   The calculation engine (lib/engine) is unchanged. */
import C from './engine/pv-core';
import PG from './engine/pvgis';
import J from './engine/jo-rules';
import S from './engine/pv-system';
import * as PR from './engine/price';
import * as RF from './engine/roof';
import * as FX from './engine/fixing';
import { staadFile } from './engine/staad';
import * as EL from './engine/elec';
import * as DR from './engine/derate';
import * as UT from './engine/utility';
import * as TF from './engine/trafo';
import * as TMY from './engine/jo-tmy';
import * as WX from './engine/wxfile';
import * as PU from './pump';
import * as OR from './engine/orsolve';
import * as O2 from './engine/or2';
import * as BS from './best';
import * as SU from './suit';
import * as LB from './library';
import * as CN from './canopy';
import { buildExec } from './exec';
import { billCompare, billHTML, BDEF } from './billcard';
import { buildQuote } from './quote';
import { busPick, boards } from './engine/busbar';
import { plantSLD, svgToDXF, sheetOut, sheetsDXF, plantBlockModel } from './engine/plantsld';

const PICK = { modP: [S.MODULES, 'modules'], invP: [S.INVERTERS, 'inverters'], batP: [S.BATTERIES, 'batteries'] };
export const MON = ['ك2', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'ت1', 'ت2', 'ك1'];
export const MD = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const CITIES = [['الرصيفة (مدامة)', 32.0175, 36.0435], ['عمّان', 31.9539, 35.9106], ['الزرقاء', 32.0728, 36.0880], ['إربد', 32.5556, 35.8500], ['المفرق', 32.3429, 36.2080],
  ['السلط', 32.0392, 35.7272], ['مادبا', 31.7160, 35.7939], ['الكرك', 31.1853, 35.7048], ['الطفيلة', 30.8375, 35.6044], ['معان', 30.1962, 35.7341],
  ['العقبة', 29.5321, 35.0063], ['الأغوار — دير علا', 32.1960, 35.6200], ['الأزرق', 31.8800, 36.8300], ['يدوي…', null, null]];
export const STYPE_INFO = {
  pump: 'ضخ مي من بير بالطاقة الشمسية: بتدخل كمية المي باليوم ومستوى المي والخزان والمواسير، والبرنامج بيحسب الرفع الكلي (TDH) وقدرة المضخة، وبيحطها بجدول الأحمال وبيصمم الألواح عليها. الضخ بالنهار بدون بطاريات (PV direct عبر انفيرتر مضخات VFD)، وإذا بدك تضخ بالليل البطاريات بتدخل بالتصميم. ما بتنطبق عليه أنظمة الهيئة.',
  grid: 'نظام مربوط: الفائض بيتعامل حسب آلية الربط (صافي القيمة، أو التصدير الصفري، أو غيرها) والتعرفة بتبويب 3.',
  hybrid: 'هجين: البطاريات بتغطي الاستهلاك المسائي، والنقص من الشبكة. الفائض بعد شحن البطارية بيتصدّر حسب آلية الربط، وبالتصدير الصفري بينقطع. الهيئة ما بتحسب سعة البطارية من الاستطاعة المسموحة.',
  offgrid_nb: 'منفصل بدون بطاريات (PV direct): الأحمال بتشتغل من الألواح مباشرة وقت الشمس بس، متل مضخات المياه والأحمال النهارية. ما في بطاريات، فكل حمل بالليل أو وقت الغيم بيطلع E_Miss. ما بتنطبق عليه أنظمة الهيئة. التحجيم على الأحمال النهارية (7:00–17:00) بأسوأ شهر.',
  offgrid: 'منفصل (Stand-alone) متل مدامة: الأحمال من الألواح والبطاريات بس. ما بتنطبق عليه أنظمة الهيئة (حد الاستطاعة، 16 أمبير، DC/AC، بدل الشبكة) لأنه مش مربوط. المحاكاة بتحسب E_Miss وE_Unused ونسبة التغطية الشمسية وفصل الأحمال غير الحرجة. جدول الأحمال بتبويب 3 لازم يكون فيه ساعات التشغيل.'
};
export const COLS = {
  modules: [['brand', 'الماركة'], ['model', 'الموديل'], ['pmax_w', 'Pmax W', 'n'], ['vmp', 'Vmp V', 'n'], ['imp', 'Imp A', 'n'], ['voc', 'Voc V', 'n'], ['isc', 'Isc A', 'n'], ['beta_voc', 'βVoc %/°C', 'n'], ['alpha_isc', 'αIsc %/°C', 'n'], ['gamma_p', 'γPmax %/°C', 'n'], ['length_m', 'الطول m', 'n'], ['width_m', 'العرض m', 'n'], ['technology', 'التقنية'], ['bifacial', 'Bifacial', 'b'], ['datasheet_url', 'رابط الداتا شيت'], ['verified', 'متحقق من الداتا شيت', 'b'], ['notes', 'ملاحظات']],
  inverters: [['brand', 'الماركة'], ['model', 'الموديل'], ['kind', 'النوع', 's', ['grid', 'hybrid', 'offgrid']], ['phase', 'الطور', 's', ['3ph', '1ph']], ['pac_kw', 'Pnom AC kW', 'n'], ['pdc_max_kw', 'أقصى قدرة PV kW', 'n'], ['vmax_dc', 'Vmax DC', 'n'], ['vmpp_min', 'Vmpp min', 'n'], ['vmpp_max', 'Vmpp max', 'n'], ['n_mppt', 'عدد MPPT', 'n'], ['imax_mppt', 'Imax/MPPT A', 'n'], ['isc_mppt', 'Isc/MPPT A', 'n'], ['max_eff', 'Max eff %', 'n'], ['euro_eff', 'EURO eff %', 'n'], ['vac_v', 'جهد AC V', 'n'], ['batt_v_min', 'بطارية V min', 'n'], ['batt_v_max', 'بطارية V max', 'n'], ['batt_i_max', 'بطارية I max A', 'n'], ['datasheet_url', 'رابط الداتا شيت'], ['verified', 'متحقق', 'b'], ['notes', 'ملاحظات']],
  batteries: [['brand', 'الماركة'], ['model', 'الموديل'], ['chemistry', 'الكيمياء'], ['voltage_nom', 'الجهد V', 'n'], ['capacity_kwh', 'السعة kWh', 'n'], ['usable_kwh', 'المتاح kWh', 'n'], ['capacity_ah', 'Ah', 'n'], ['max_charge_a', 'شحن max A', 'n'], ['max_discharge_a', 'تفريغ max A', 'n'], ['dod_pct', 'DoD %', 'n'], ['cycles', 'دورات', 'n'], ['rte_pct', 'RTE %', 'n'], ['hv', 'جهد عالي HV', 'b'], ['datasheet_url', 'رابط الداتا شيت'], ['verified', 'متحقق', 'b'], ['notes', 'ملاحظات']],
  structures: [['kind', 'النوع', 's', ['tilt', 'elevated', 'carport', 'ground', 'steel_kg']], ['name', 'الوصف'], ['material', 'المادة'], ['supplier_id', 'المورد/الورشة', 'sup'], ['jd_per_kwp_lo', 'JD/kWp أدنى', 'n'], ['jd_per_kwp', 'JD/kWp نموذجي', 'n'], ['jd_per_kwp_hi', 'JD/kWp أعلى', 'n'], ['kg_per_kwp', 'الوزن kg/kWp', 'n'], ['jd_per_kg', 'JD/kg حديد', 'n'], ['quoted_on', 'تاريخ السعر', 'd'], ['source', 'المصدر'], ['source_url', 'رابط المصدر'], ['verified', 'متحقق', 'b'], ['notes', 'ملاحظات']],
  protections: [['kind', 'النوع', 's', ['MCB', 'MCCB', 'ACB', 'RCBO', 'RCCB', 'ELR', 'gPV', 'DCMCB', 'DCMCCB', 'NH', 'SPD_AC', 'SPD_DC', 'ISO_DC', 'ISO_AC']], ['brand', 'الماركة'], ['model', 'الموديل'], ['poles', 'عدد الأقطاب', 'n'], ['rated_a', 'التيار In A', 'n'], ['icu_ka', 'قدرة القطع kA', 'n'], ['voltage', 'الجهد'], ['curve', 'المنحنى'], ['sens_ma', 'حساسية mA', 'n'], ['rcd_type', 'نوع التسرب (AC/A/B)'], ['spd_class', 'صنف SPD'], ['standard', 'المعيار'], ['supplier_id', 'المورد', 'sup'], ['price_jod', 'السعر JD', 'n'], ['quoted_on', 'تاريخ السعر', 'd'], ['source', 'المصدر'], ['verified', 'متحقق', 'b'], ['notes', 'ملاحظات']],
  cables: [['kind', 'النوع', 's', ['dc_pv', 'ac', 'battery', 'earth']], ['type', 'نوع الكابل'], ['cores', 'عدد الأقطاب', 'n'], ['size_mm2', 'المقطع mm²', 'n'], ['voltage', 'الجهد'], ['conductor', 'الموصل'], ['insulation', 'العزل'], ['brand', 'الماركة'], ['supplier_id', 'المورد', 'sup'], ['price_jod_m', 'السعر JD/m', 'n'], ['ampacity_a', 'التحمّل A', 'n'], ['standard', 'المعيار'], ['quoted_on', 'تاريخ السعر', 'd'], ['source', 'المصدر'], ['verified', 'متحقق', 'b'], ['notes', 'ملاحظات']],
  suppliers: [['name', 'اسم المورد'], ['city', 'المدينة'], ['address', 'العنوان'], ['phone', 'الهاتف'], ['contact', 'الشخص المسؤول'], ['website', 'الموقع'], ['brands', 'الماركات'], ['notes', 'ملاحظات']],
  prices: [['item_kind', 'نوع البند', 's', ['module', 'inverter', 'battery', 'other']], ['item_id', 'البند', 'fk'], ['item_label', 'وصف (لنوع other)'], ['supplier_id', 'المورد', 'sup'], ['price_jod', 'السعر JD', 'n'], ['unit', 'الوحدة', 's', ['unit', 'W', 'kWh', 'm', 'set']], ['incl_tax', 'شامل الضريبة', 'b'], ['quoted_on', 'تاريخ عرض السعر', 'd'], ['notes', 'ملاحظات']]
};
export const TITLES = { modules: 'الألواح', inverters: 'الانفيرترات', batteries: 'البطاريات', cables: 'الكوابل', protections: 'الحمايات', structures: 'الهياكل المعدنية', suppliers: 'الموردين المحليين', prices: 'الأسعار' };
export const KIND2T = { module: 'modules', inverter: 'inverters', battery: 'batteries' };
 /* project pipeline status (stored in data.fields.status) */
export const STATUS = { draft: ['مسودة', 'slate'], designed: ['تم التصميم', 'blue'], quoted: ['عرض سعر مُرسل', 'violet'], won: ['تم الاتفاق', 'teal'], installed: ['تم التركيب', 'green'], lost: ['ملغي', 'red'] };
export function statusOf(pj) { return pj.status && STATUS[pj.status] ? pj.status : (pj.kwp ? 'designed' : 'draft'); }
export const TYPE_INFO = { grid: ['مربوط', 'blue'], hybrid: ['هجين', 'violet'], offgrid: ['منفصل + بطاريات', 'green'], offgrid_nb: ['منفصل بدون بطاريات', 'orange'] };
export const TARIFFS = Object.keys(J.TARIFF).map(k => [k, J.TARIFF[k].ar]);
/* building / project type → its default tariff category (the user can still change the tariff in tab 3) */
export const BTYPES = [
  ['house', 'منزل', 'dom_nosub'], ['apt', 'شقة', 'dom_nosub'], ['villa', 'فيلا', 'dom_nosub'], ['palace', 'قصر', 'dom_nosub'], ['rescomplex', 'مجمع سكني (خدمات مشتركة)', 'dom_nosub'], ['chalet', 'شاليه / استراحة', 'dom_nosub'],
  ['farm', 'مزرعة', 'agri'], ['well', 'بئر / ضخ مياه', 'water'], ['mall', 'مجمع تجاري', 'commercial'], ['shop', 'محل تجاري', 'commercial'], ['office', 'مكتب / شركة', 'commercial'], ['restaurant', 'مطعم / مقهى', 'commercial'],
  ['hotel', 'فندق', 'hotel'], ['hospital', 'مستشفى خاص', 'hospital'], ['clinic', 'عيادة / مركز طبي', 'commercial'], ['school', 'مدرسة / جامعة', 'commercial'], ['worship', 'مسجد / كنيسة', 'commercial'],
  ['gov', 'مبنى حكومي / مؤسسة', 'commercial'], ['factory', 'مصنع', 'ind_small'], ['warehouse', 'مستودع', 'commercial'], ['fuel', 'محطة وقود', 'commercial'], ['ev', 'محطة شحن سيارات', 'ev_public'], ['telecom', 'برج اتصالات', 'telecom'], ['other', 'أخرى', '']];
export const LOSS_SRC = C.PVSYST.losses.src + ' · PVsyst 8.1.6';
export const IAM_ANG = C.PVSYST.losses.iam.ang;
export const DESIGN_T_SRC = S.DESIGN_T.src;

export function fmt(v, d) { if (v == null || v === '' || isNaN(v)) return '—'; if (!isFinite(v)) return '∞'; return (+v).toLocaleString('en-US', { maximumFractionDigits: d == null ? 1 : d, minimumFractionDigits: 0 }); }
export function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

const SB = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ilmjdunufukrfbjwoyiz.supabase.co';
const KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY || 'sb_publishable_whv2zaT0zioCeqvnr141ag_MQvqiTMO';
const EDGE = SB + '/functions/v1/pvgis-tmy';
const MF = [['mP', 'Pmax'], ['mVmp', 'Vmp'], ['mImp', 'Imp'], ['mVoc', 'Voc'], ['mIsc', 'Isc'], ['mB', 'betaVoc'], ['mA', 'alphaIsc'], ['mG', 'gammaP'], ['mL', 'L'], ['mW', 'W']];
const IF = [['iP', 'Pac'], ['iVmax', 'Vmax'], ['iN', 'nMPPT'], ['iVmin', 'VmppMin'], ['iVmpp', 'VmppMax'], ['iI', 'ImaxMPPT'], ['iIsc', 'IscMPPT'], ['iVac', 'Vac']]; // Vac: the inverter's AC output voltage (line-to-line), from the datasheet
const BF = [['bV', 'V'], ['bK', 'kWh'], ['bD', 'dod'], ['bR', 'rte'], ['bI', 'Ich']];
const LF = [['Uc', 'Uc', 1], ['Uv', 'Uv', 1], ['abs', 'absorptance', 1], ['soil', 'soiling', 100], ['lid', 'LID', 100], ['qual', 'quality', 100], ['mis', 'mismatch', 100], ['ohm', 'ohmicSTC', 100], ['acOhm', 'acOhmSTC', 100]];
const NOT_PROJECT = { lgE: 1, lgP: 1, pjQ: 1, dbQ: 1 };
const SYS_FIELDS = /^(m[A-Z]|i[A-Z]|b[A-Z]|nInv$|ns$|nstr$|dcacT$|iPh$)/;

export default class Controller {
  constructor() {
    this.f = {}; this.out = {}; this.loads = []; this.cmode = 'bills'; this.page = '1'; this.view = 'home';
    this.DB = { modules: [], inverters: [], batteries: [], cables: [], protections: [], structures: [], suppliers: [], prices: [] };
    this.LIB = { modules: [], inverters: [], batteries: [] }; this.LIX = { modules: {}, inverters: {}, batteries: {} }; this.eq = {}; // the equipment library next to the database: its rows are picked as 'l:<brand>|<model>', and the ones a project uses are saved inside it (eq)
    this.sess = null; this.PJ = []; this.curPid = null; this.DEFAULTS = null; this.toasts = []; this.busy = false;
    this.curInv = {}; this.weatherCache = {}; this.fileWeather = null; this.wxPack = null; this.modAuto = false; this.NEEDMOD = null;
    this.YC = {}; this.LASTOG = null; this.LASTB = null; this.repData = null; this.ver = 0; this.subs = new Set(); this.adT = null;
    this.init();
  }
  /* ---------- store ---------- */
  subscribe = (fn) => { this.subs.add(fn); return () => this.subs.delete(fn); };
  snapshot = () => this.ver;
  emit() { if (this.frozen && !this.thawing && this.unfreeze()) return; this.ver++; this.subs.forEach(fn => fn()); this.autoSaveLater(); }
  /* read-only link: the project is frozen once it is open. Any change (a typed value, a drag in 2D/3D, a button that edits) is put back at once. */
  unfreeze() { let d; try { d = JSON.stringify(this.collect()); } catch (e) { return false; } if (d === this.frozen) return false;
    this.thawing = true; try { this.applyData(JSON.parse(this.frozen)); this.set('client', ''); } finally { this.thawing = false; }
    try { this.frozen = JSON.stringify(this.collect()); } catch (e) { }
    this.lockMsg(); this.ver++; this.subs.forEach(fn => fn()); return true; }
  lockMsg() { const now = Date.now(); if (!this.lockT || now - this.lockT > 4000) { this.lockT = now; this.toast('👁 هاد رابط عرض فقط: ما بتقدر تعدّل على المشروع'); } }
  freeze() { try { this.frozen = JSON.stringify(this.collect()); } catch (e) { } }
  /* autosave: every edit (any input, drawing, load row, kWp, undo…) is saved to the projects DB a few seconds after the last change.
     Only the project data is compared, so redraws and simulations that change nothing are not saved again. Needs the DB login (projects live there). */
  autoSaveLater() { if (typeof window === 'undefined' || this.view !== 'work' || this.noAuto) return; clearTimeout(this.asT); this.asT = setTimeout(() => this.autoSave(), 2500); }
  autoSave() { if (this.view !== 'work') return Promise.resolve(null); let d; try { d = JSON.stringify(this.collect()); } catch (e) { return Promise.resolve(null); }
    if (d === this.asJ) return Promise.resolve(null);
    if (!this.sess) { if (this.out.autoSave !== 'nolog') { this.out.autoSave = 'nolog'; this.ver++; this.subs.forEach(fn => fn()); } return Promise.resolve(null); }
    if (this.saving) { this.autoSaveLater(); return Promise.resolve(null); }
    if (!this.curPid && !(this.lastC && this.lastC.nModules > 0) && !this.billsFilled() && !(this.roof() && this.roof().pts.length > 2)) return Promise.resolve(null); // a blank new project isn't stored until it has something in it
    return this.projSave(false, true).then(r => { this.out.autoSave = r && r.ok ? 'ok:' + new Date().toTimeString().slice(0, 5) : 'err:' + ((r && r.error) || ''); if (r && r.ok) this.asJ = d; this.ver++; this.subs.forEach(fn => fn()); return r; }); }
  num(id) { const v = this.f[id]; return v == null || v === '' ? null : +v; }
  set(id, v) { this.f[id] = v == null ? '' : String(v); }
  toast(t, k) { const id = Math.random(); this.toasts = this.toasts.concat([{ id, t, k: k || '' }]); this.emit(); setTimeout(() => { this.toasts = this.toasts.filter(x => x.id !== id); this.emit(); }, 3100); }
  stype() { const t = this.f.stype || 'grid'; return t === 'pump' ? (+this.f.pNA > 0 ? 'offgrid' : 'offgrid_nb') : t; } // a well pump runs as off-grid: PV direct, or with batteries when it also pumps at night
  isPump() { return this.f.stype === 'pump'; }
  pump() { return PU.pumpCalc(PU.pumpInputs(this.f), this.mod()); }
  /* the pump goes on the load table (its day shape + the night hours), then the off-grid design sizes the PV (and the batteries for the night) on it */
  pumpApply() { const r = this.pump(); if (r.miss.length) { this.toast('ناقص: ' + r.miss.join('، '), 'bad'); return null; } this.snap();
    this.set('pNA', r.p.nightH); this.loads = PU.pumpLoads(r); this.cmode = 'loads'; this.set('dBasis', 'cons'); this.set('billsSave', ''); this.set('eK', ''); this.set('kwpT', '');
    this.applyType(true); this.sumLoads(); this.eChg = true; this.emrc(); this.emit(); this.toast('💧 المضخة ' + r.motor + ' kW انحطت بجدول الأحمال، وبصمم عليها', 'ok'); return this.autoDesign(); }
  /* an off-grid plant above what battery inverters can do in parallel: PV inverters of the 800 V class and battery containers on their own grid-forming converters (PCS), all on the AC board */
  acPlant() { return this.isOff() && SU.plantInv(this.curInv); }
  /* the converters of the containers: enough for the peak load × 1.25 and to take the PV power the bank can store */
  pcsPlan() { if (!this.acPlant() || !this.hasBat()) return null; const p = SU.pcsOf(this.optLabel('batP')); if (!p) return null; const B = this.bank(), pk = Math.max(0, ...this.dailyProfile()) * 1.25, kac = (this.num('nInv') || 1) * (this.num('iP') || 0), need = Math.max(pk, Math.min(B.pKW, kac)), n = Math.max(1, Math.ceil(need / p.kW - 1e-9)); return Object.assign({ n, need, peak: pk, tot: n * p.kW }, p); }
  /* a hand design with more battery inverters in parallel than the datasheet allows */
  parWarn() { if (!this.isOff() || this.acPlant()) return ''; const n = this.num('nInv') || 1, P = SU.parMax(this.optLabel('invP')); return P.known && n > P.max ? '⚠ عدد الانفيرترات <bdi>' + n + '</bdi>، والداتا شيت بتسمح بـ <bdi>' + P.max + '</bdi> بس على التوازي. اختار انفيرتر أكبر، أو اكبس "صمّم تلقائي" والأداة بتحوّل النظام لانفيرترات محطات مع حاويات بطاريات.' : ''; }
  isOff() { const t = this.stype(); return t === 'offgrid' || t === 'offgrid_nb'; }
  hasBat() { const t = this.stype(); return t === 'hybrid' || t === 'offgrid'; }
  monthlyAvg() { const b = this.bills(); return b.reduce((a, x) => a + x, 0) / 12; }
  /* subscription phase: off-grid follows the inverter; non-domestic is 3-phase; domestic is chosen (auto = by consumption) */
  subPh() { if (this.isOff()) return this.f.iPh; if (!J.isDomestic(this.f.sector)) return this.farmPh() || '3ph'; if (this.f.dBasis === 'max' && this.f.dPh) return this.f.dPh; // the one-click EMRC max decides its own phase
    if (this.f.sPh === '1ph' || this.f.sPh === '3ph') return this.f.sPh; // the client asked for this phase
    if (this.f.dBasis && this.f.dBasis !== 'cons' && this.f.dPh) return this.f.dPh; // sized on the drawing / kWp / the EMRC max: the phase that size needs
    return J.suggestPhase(this.monthlyAvg()); }
  /* a farm on the grid (agricultural tariff, 50 % of consumption, no 16 A rule): the phase still follows the size like a home —
     under 4 kW AC single phase (a single-phase supply carries 3.68 kW at most), from 4 kW 3-phase — unless the client asked for one */
  farmPh() { if (this.isOff() || this.f.btype !== 'farm' || J.isDomestic(this.f.sector)) return null; if (this.f.sPh === '1ph' || this.f.sPh === '3ph') return this.f.sPh;
    const kw = this.farmKW(); return kw > 0 && kw < J.PHASE_SWITCH_KW ? '1ph' : '3ph'; }
  farmShare() { const mech = this.f.mech || 'netOn', M = J.MECH[mech] || J.MECH.netOn; let cp = (M.capPct && M.capPct.other) || 0.5; if (this.f.regime === 'draft26' && this.hasBat() && (mech === 'netOn' || mech === 'netOff')) cp = 1; return cp; } // same share as the EMRC sizing (draft 2026 with storage: up to 100 %)
  farmKW() { return this.monthlyAvg() * this.farmShare() / J.SIZING.kWhPerKWMonth; }
  /* homes and villas on the grid: design on the client's consumption, or on the biggest system the EMRC allows (3.68 kW 1-ph / 10 kW 3-ph).
     The biggest system is reached through the bills: every month = cap kW × 150 kWh/kW ÷ the mechanism's share, so the EMRC sizing, the drawing
     and the simulation all land on it; the client's own bills are kept and come back with "on consumption". */
  domGrid() { return !this.isOff() && J.isDomestic(this.f.sector) && !this.utilOn(); } // a utility plant (ground ≥ 1 ha) is never sized like a home, whatever tariff the project started with
  basis() { return this.domGrid() && (this.f.dBasis === 'max' || this.f.dBasis === 'kwp') ? this.f.dBasis : 'cons'; }
  maxBill(ph) { const m = J.MECH[this.f.mech || 'netOn'] || J.MECH.netOn, cap = (m.capPct && m.capPct.domestic) || 1; return Math.ceil(J.ampLimitKW(ph) * J.SIZING.kWhPerKWMonth / cap); }
  setBasis(b, ph) { if (!this.domGrid()) return; this.snap();
    if (b === 'max') { ph = ph || this.f.dPh || (this.f.btype === 'apt' ? '1ph' : '3ph');
      if (this.basis() === 'cons') this.set('billsSave', JSON.stringify({ cm: this.cmode, b: Array.from({ length: 12 }, (_, i) => this.f['b' + i] ?? '') }));
      this.set('dBasis', 'max'); this.set('dPh', ph); this.cmode = 'bills'; const v = String(this.maxBill(ph)); for (let i = 0; i < 12; i++) this.f['b' + i] = v; }
    else { let S0 = null; try { S0 = JSON.parse(this.f.billsSave || 'null'); } catch (e) { S0 = null; }
      this.set('dBasis', 'cons'); this.set('dPh', ''); if (S0) { for (let i = 0; i < 12; i++) this.f['b' + i] = S0.b[i] ?? ''; if (S0.cm) this.cmode = S0.cm; } this.set('billsSave', ''); }
    this.set('kwpT', ''); this.eChg = true; this.emrc(); this.autoLater(); this.emit(); }
  /* the size set by the drawing or the kWp → the consumption it stands for (homes and villas on the grid): the AC that takes these modules
     (next standard inverter size, up to the EMRC cap) × 150 kWh/kW ÷ the mechanism's share; the client's own bills are kept to come back to */
  billsFor(kwDC) { if (this.isOff() || !(kwDC > 0)) return null;
    if (!this.domGrid()) { if (!this.f.dBasis || this.f.dBasis === 'cons') this.set('billsSave', JSON.stringify({ cm: this.cmode, b: Array.from({ length: 12 }, (_, i) => this.f['b' + i] ?? '') }));
      this.set('dBasis', 'kwp'); this.billsSet(kwDC); return null; } // hospitals, shops, factories, farms…: no fixed cap, so open the EMRC size to the drawn / typed DC (AC ≥ DC / 1.2 fits under it); billsAt() then sets the bills to the AC the design took
    const ph0 = this.f.sPh === '1ph' || this.f.sPh === '3ph' ? this.f.sPh : J.phaseForKWp(kwDC); // the size decides the phase every time (under 6 kWp → single phase, clamped at 3.68 kW × 1.5; from 6 kWp → 3-phase), unless the client asked for a phase
    if (!this.f.dBasis || this.f.dBasis === 'cons') this.set('billsSave', JSON.stringify({ cm: this.cmode, b: Array.from({ length: 12 }, (_, i) => this.f['b' + i] ?? '') }));
    this.set('dPh', ph0); this.set('dBasis', 'kwp'); this.billsSet(J.ampLimitKW(ph0)); return ph0; } // first open the EMRC cap for that phase: the design picks the inverter, then billsAt() sets the bills to the AC it took
  capShare() { if (this.utilOn()) return 1; /* utility plant: no share cap */ const M = J.MECH[this.f.mech || 'netOn'] || J.MECH.netOn; if (this.domGrid()) return (M.capPct && M.capPct.domestic) || 1; return this.farmShare(); } // share of the average consumption the EMRC lets the system cover (homes 100 %, others by mechanism: on-site net value 50 %, zero export / export-all 100 %)
  billsSet(kac) { const cp = this.capShare() || 1, bill = Math.ceil(kac * J.SIZING.kWhPerKWMonth / cp - 1e-9); this.cmode = 'bills'; for (let i = 0; i < 12; i++) this.f['b' + i] = String(bill); this.emrc(); return bill; }
  billsAt(kwDC) { if (this.isOff() || this.f.dBasis !== 'kwp' || !this.lastC) return '';
    if (!this.domGrid()) { const kac = this.lastC.kWac || 0; if (!(kac > 0)) return ''; const bill = this.billsSet(kac), cp = this.capShare(); this.sysCheck();
      return ' 🧾 الاستهلاك اللي بيقابل هالحجم: ' + bill + ' ك.و.س/شهر (' + fmt(kac, 2) + ' kW AC × 150' + (cp < 1 ? ' ÷ ' + Math.round(cp * 100) + '٪ المسموح لهالقطاع' : '') + ')، والفواتير اتعدلت عليه. اكتب فواتير العميل الحقيقية وبيرجع التصميم عليها.'; } const ph0 = this.f.dPh || '3ph', cap = J.ampLimitKW(ph0), kac = Math.min(cap, this.lastC.kWac || cap), bill = this.billsSet(kac);
    if (kac >= cap - 1e-6 && ph0 === '3ph' && kwDC >= cap * J.SIZING.dcacMax[ph0] * 0.95) this.set('dBasis', 'max'); this.sysCheck(); // single phase at its cap stays a typed size, so the drawing can still grow back to 3-phase
    return ' 🧾 الاستهلاك اللي بيقابل هالحجم: ' + bill + ' ك.و.س/شهر (' + fmt(kac, 2) + ' kW AC × 150)' + (kwDC > cap * J.SIZING.dcacMax[ph0] + 0.01 ? '، وهاد أكبر حد للمنزلي ' + fmt(cap, 1) + ' kW' : '') + '، والفواتير اتعدلت عليه.'; }
  /* off-grid drawn before any consumption: the consumption this PV can carry on the worst month becomes the design energy (bills), and the batteries follow */
  deriveOG() { if (!this.isOff() || this.isPump() || !this.lastC || !this.lastC.nModules) return Promise.resolve(''); return this.yieldSpec().then(Yd => { const nb = this.stype() === 'offgrid_nb', kwp = this.kwpNow(), d = kwp * Yd.yw * (nb ? 0.93 : 0.88), bill = Math.max(1, Math.round(d * 30.4));
      this.cmode = 'bills'; for (let i = 0; i < 12; i++) this.f['b' + i] = String(bill); this.set('dBasis', 'draw'); this.set('kBase', kwp); this.set('eK', ''); this.LASTOG = null;
      if (this.hasBat()) { this.pickBat(); this.batSug(); } this.sysCheck(); this.simLater && this.simLater(); this.emit();
      return ' 🧾 الاستهلاك اللي بتقدر هالألواح تغطيه بأسوأ شهر: ' + bill + ' ك.و.س/شهر (' + fmt(d, 1) + ' باليوم)' + (this.hasBat() ? '، والبطاريات صارت ' + this.num('bN') + ' × ' + fmt(this.num('bK'), 2) + ' kWh' : '') + '.'; }).catch(() => ''); }
  dcacLim() { return J.SIZING.dcacMax[this.isOff() ? (this.f.iPh || '3ph') : this.subPh()]; } // 1ph 1.5 / 3ph 1.2 (REG58 art.9/ج)
  /* homes / villas / farms on the grid: the phase follows the size. Says so when it changed (3-phase ↔ single phase) */
  phSwitchMsg(ph0) { if (!ph0 || !this.domGrid()) return ''; const ph = this.subPh(); if (ph === ph0) return '';
    return ph === '1ph' ? '🔁 النظام تحوّل لسنغل فيز: الحجم أقل من 4 kW AC (أقل من 600 ك.و.س/شهر أو 6 kWp)، فالانفيرتر والكوابل (3×) والقواطع (2P) والعداد صاروا سنغل فيز، وأعلى حد 3.68 kW AC. '
      : '🔁 النظام تحوّل لـ 3 فاز: الحجم 4 kW AC أو أكثر (600 ك.و.س/شهر أو 6 kWp)، فالانفيرتر والكوابل (5×) والقواطع (4P) والعداد صاروا 3 فاز، والحد الأعلى 10 kW AC. '; }
  phInfo() { if (this.farmPh()) { const kw = this.farmKW(); return 'مزرعة على التعرفة الزراعية: المسموح ' + Math.round(this.farmShare() * 100) + '٪ من معدل الاستهلاك ÷ 150 = <b>' + fmt(kw, 2) + ' kW AC</b> (نظام 58/2024 م5/ب)، وما عليها حد 16 أمبير المنزلي. الطور بيمشي مع الحجم: أقل من 4 kW <b>سنغل فيز</b> (وأعلى إشي 3.68 kW على خط سنغل)، ومن 4 kW <b>3 فاز</b> بدون حد 10 kW.'; }
    if (this.isOff() || !J.isDomestic(this.f.sector)) return ''; const avg = this.monthlyAvg(), cur = this.subPh(), th = J.PHASE_SWITCH_KWH, kw = avg / J.SIZING.kWhPerKWMonth;
    if (!(avg > 0)) return 'لما تدخل الفاتورة (ك.و.س أو دينار) أو حجم kWp: أقل من 4 kW AC (600 ك.و.س/شهر أو 6 kWp) بيصير <b>سنغل فيز</b> وأعلى حد 3.68 kW، ومن 4 kW وطالع <b>3 فاز</b> لحد 10 kW. وأزرار "أكبر قدرة" تحت بتصمم على الحد بضغطة.';
    let h = 'معدل استهلاكك <b>' + fmt(avg, 0) + '</b> ك.و.س/شهر، يعني نظام <b>' + fmt(kw, 2) + ' kW AC</b> (÷ 150 ك.و.س لكل ك.و، نظام 58/2024 م8). ';
    if (this.basis() === 'max') h += 'التصميم على أكبر قدرة اخترتها بالزر، فالطور حسب الزر. ';
    else if (this.f.sPh === '3ph') h += 'العميل طالب <b>3 فاز</b>، فالتصميم 3 فاز (حد 10 kW). ';
    else if (this.f.sPh === '1ph') h += 'العميل طالب <b>سنغل فيز</b>، فالتصميم سنغل فيز وأعلى حد 3.68 kW. ';
    else h += kw < 3.68 - 1e-6 ? 'أقل من حد السنغل فيز (3.68 kW)، فالنظام <b>سنغل فيز</b> على قد استهلاكك. '
      : avg < th ? 'شوي فوق حد السنغل فيز (3.68 kW) بس أقل من 4 kW (' + fmt(th, 0) + ' ك.و.س/شهر)، فضلّ <b>سنغل فيز</b> على الحد 3.68 kW. إذا العميل بده 3 فاز اختارها تحت. '
      : '4 kW أو أكثر (' + fmt(th, 0) + ' ك.و.س/شهر وفوق)، فالنظام <b>3 فاز</b> على قد استهلاكك، وأعلى حد 10 kW. ';
    return h + 'الألواح = الانفيرتر × <b>' + (cur === '1ph' ? '1.5' : '1.2') + '</b> (DC/AC للـ' + (cur === '1ph' ? 'سنغل فيز' : '3 فاز') + '، نظام 58/2024 م9/ج). حد 16 أمبير لكل طور من م5/ج: سنغل 1 × 230 × 16 = 3.68 kW.'; }
  init() {
    try { this.sess = JSON.parse(localStorage.getItem('sanam:sess') || 'null'); } catch (e) { }
    const f = this.f;
    Object.assign(f, { mount: 'roof', pk: '1', optTol: '1', dcMaxOG: '2', roof: '', roofImg: '', acOhm: '0', eAuto: '1', eLAC: '10', eLBat: '2', eLDC: '', eDrop: '3', eDvDC: '1.5', eDvAC: '1.5', eFuse: '25', eIk: '', eCB: 'auto', eCBmin: '', eCBmax: '', eInvAt: 'auto', eSecDC: '', eSecAC: '', eSecBat: '', eFloors: '2', eRoomH: '5', eRoomAC: '3', puid: '', pname: 'مشروع جديد', client: '', stype: 'grid', city: '0', tz: '3', alb: '0.2', tilt: '', az: '', modP: '', invP: '', batP: '', iPh: '3ph',
      bSmin: '10', bSmax: '96', bShed: '', bDays: '', bN: '', nInv: '1', ns: '', nstr: '', dcacT: '1.2', mech: 'netOn', sector: 'dom_nosub', btype: '', vAlt: '0.3', batLife: '10', solMin: '95', wasteTol: '5', shape: 'auto', sPh: 'auto', mechMan: '', sizeMan: '', bestD: '', askNo: '', bestPrev: '', regime: 'reg58', status: 'draft',
      tMin: S.DESIGN_T.tMin, tWin: S.DESIGN_T.tWinterOp, tSum: S.DESIGN_T.tSummerOp, vSys: S.DESIGN_T.vSysMax });
    for (let i = 0; i < 12; i++) { f['b' + i] = ''; f['jd' + i] = ''; } f.billU = 'kwh'; f.jdFee = '';
    Object.assign(f, { pQ: '', pWell: '', pSWL: '', pDD: '', pTank: '', pLh: '', pD: '', pC: '140', pFit: '10', pEtaP: '60', pEtaM: '80', pSub: '5', pNightH: '0', pNA: '', pMode: 'well', pKW: '' }); // well pump: site numbers start empty, the constants are the usual ones
    Object.keys(f).forEach(k => { f[k] = String(f[k]); });
    this.setCity(); this.setMod(); this.setInv(); this.setBat(); this.resetL(); this.setTariff();
    this.loads = [{ n: '', W: '', q: 1, f: 1, a: '', b: '', c: false }];
    this.applyType(); this.auto(); this.emrc(); this.DEFAULTS = this.collect();
  }
  /* the library joins the selection lists and the automatic design; without it (no connection) both work with the database alone */
  loadLib() { return this.libP || (this.libP = Promise.all(Object.keys(this.LIB).map(t => LB.loadLibrary(t).then(L => this.setLib(t, L)))).then(() => { this.emit(); return true; }).catch(() => { setTimeout(() => { this.libP = null; }, 30000).unref?.(); return false; })); }
  setLib(t, L) { if (!Array.isArray(L)) return; const ix = {}; L.forEach(r => { ix[LB.libVal(r)] = r; }); this.LIX[t] = ix; this.LIB[t] = L; this.libMemo = null; this.MRK = null; }
  /* library rows the user doesn't already have in the database */
  libRows(t) { const D = this.DB[t] || [], M = this.libMemo = this.libMemo || {}, m = M[t]; if (m && m.D === D && m.n === D.length) return m.L; const L = LB.notInDB(D, this.LIB[t]); M[t] = { D, n: D.length, L }; return L; }
  /* the whole list: database first, then the library: { val, r, lib } */
  allRows(t) { return (this.DB[t] || []).map(r => ({ val: 'd:' + r.id, r, lib: false })).concat(this.libRows(t).map(r => ({ val: LB.libVal(r), r, lib: true }))); }
  start() { if (this.viewOnly) return; this.loadLib(); if (this.sess) this.loadDB(); else this.projList(); }

  /* ---------- input routing (what the DOM listeners did) ---------- */
  input(id, v) { if (this.frozen) { this.lockMsg(); return; } this.snap(); const ph0 = (/^b\d+$/.test(id) || id === 'sPh') && this.domGrid() ? this.subPh() : null; if (id === 'batP') this.batManual = true; const jdK = /^(sector|bands|jdFee|btype|regime)$/.test(id) ? this.jdKeep() : null;
    this.f[id] = v == null ? '' : String(v);
    if (id === 'city') this.setCity();
    else if (id === 'modP') { this.modAuto = false; this.set('modBig', '0'); this.setMod(); this.roofFollow(); this.sysCheck(); this.syncLater(); this.balLater(); }
    else if (id === 'invP') { this.set('sizeMan', '1'); this.setInv(); this.roofFollow(); this.sysCheck(); this.syncLater(); this.balLater(); }
    else if (id === 'batP') this.setBat();
    else if (id === 'sector') { this.setTariff(); if (!this.reDraw() && BS.bestOn(this)) this.autoLater(); }
    else if (id === 'btype') { const t = BTYPES.find(x => x[0] === v); if (t && t[2] && J.TARIFF[t[2]]) { this.f.sector = t[2]; this.setTariff(); if (!this.reDraw()) this.autoLater(); } } // off-grid too: the sector sets the hourly load shape (a factory works by day, a home peaks in the evening), and so the batteries
    else if (id === 'mech') { this.set('mechMan', '1'); this.fixMech(); this.reShare(); this.emrc(); this.autoLater(); } // the scheme must suit the tariff sector (EMRC table 1); the design follows its share of consumption
    else if (id === 'sPh') { if (this.basis() === 'max' && (v === '1ph' || v === '3ph')) { this.setBasis('max', v); } else { this.emrc(); this.autoLater(); } } // the client asked for a phase: the design follows (a typed kWp stays)
    else if (id === 'regime') { this.setTariff(); this.autoLater(); }
    else if (id === 'stype') { this.eChg = true; this.applyType(); this.autoLater(); }
    else if (id === 'az') { const R = this.roof(); if (R && R.pts.length > 2 && this.f.mount !== 'ground' && +v !== RF.layAz(R)) { if (R.lay.azMode === 'edge' || R.lay.az0 == null) R.lay.az0 = RF.layAz(R); R.lay.azMode = 'manual'; R.lay.az = +v; this.set('roof', JSON.stringify(R)); this.RC = null; } this.autoLater(); } // typed azimuth turns the table on the roof
    else if (id === 'tilt') { const R = this.roof(); if (R && R.pts.length > 2 && R.lay.fill === 'design' && !R.lay.pitchFit) { R.lay.pitchFit = 1; this.set('roof', JSON.stringify(R)); this.RC = null; } this.out.syncMsg = ''; this.autoLater(); if (R && CN.managed(this, R)) this.syncLater(); /* the canopy's height follows the tilt */ } // the tilt changes neither the area nor the module count: the drawn outline stays and only the row spacing follows (layoutOf)
    else if (id === 'cTrKVA' || id === 'tLvMax' || id === 'tLen' || id === 'tMV') { this.TFC = null; this.RC = null; this.UTC = null; this.sysCheck(); this.syncLater(); } // the transformer decision can switch the plant layout on/off and add/remove the transformer: redo the layout and the electrical design
    else if (id === 'ns' || id === 'nstr' || id === 'nInv') { this.set('sizeMan', '1'); this.roofFollow(); this.sysCheck(); this.handCount(); this.askLater(); this.syncLater(); this.balLater(); } // the design was edited by hand: the roof shows it
    else if (id === 'mount') { CN.mountSwap(this); this.sysCheck(); }
    else if (id === 'pk' || id === 'dcMaxOG' || /^e(LDC|Drop|LAC|LBat|DvDC|DvAC|Fuse|Auto|Ik|InvAt|Floors|RoomH|RoomAC|CB|CBmin|CBmax|Sec[A-Za-z]+|M[DA]C|N[DA]C|T[A-Z][A-Za-z]*|Rho)$/.test(id)) this.sysCheck();
    else if (/^b\d+$/.test(id)) { if (this.f.dBasis && this.f.dBasis !== 'cons') { for (let i = 0; i < 12; i++) if ('b' + i !== id) this.f['b' + i] = ''; this.set('dBasis', 'cons'); this.set('billsSave', ''); } this.eChg = true; this.emrc(); this.autoLater(); }
    else if (/^u(Mode|Road|RoadEvery|RoadRows|Shade)$/.test(id)) { this.RC = null; this.syncLater(); } // plant roads / row spacing changed: the land layout and the design follow
    else if (SYS_FIELDS.test(id)) { this.sysCheck(); if (/^b[A-Z]/.test(id)) this.batUpd(); }
    if (this.repData && /^(ns|nstr|nInv|bN|invP|modP|batP|tilt|az|bSmin|bSmax|bShed)$/.test(id)) this.simLater(); // a design value changed after a simulation: re-run it so every number agrees
    if (this.lastR && (/^(bFix|lnOn|lnPrice|lnDown|lnMonths|lnRate)$/.test(id) || /^q[A-Z]/.test(id))) { try { this.report(this.lastR); } catch (e) { } } // the bill card in the report follows the fixed charges / installment / quotation price
    if (id === 'vAlt' || id === 'batLife' || id === 'solMin') this.batRes = null;
    if (jdK) this.reJD(jdK);
    if (ph0) { const t = this.phSwitchMsg(ph0); if (t) this.toast(t, 'ok'); }
    this.emit();
  }
  balLater() { if (this.stype() !== 'offgrid') return; clearTimeout(this.blT); this.blT = setTimeout(() => { const b0 = this.num('bN'); this.batBalance(true).then(r => { if (r && r.best && r.best.nb !== b0) { this.toast('⚖ البطاريات صارت ' + r.best.nb + ' وحدة بحسب الموازنة', 'ok'); this.simLater(); } }); }, 900); } // panels/inverter edited by hand: the bank follows
  simLater(k) { k = k || 0; clearTimeout(this.smT); this.smT = setTimeout(() => { if (!this.repData) return; if (this.sysOk === 'ok' && !this.busy) this.run(); else if (k < 8) this.simLater(k + 1); }, 1200); } // the results always follow the design (retries while the design is still settling)
  pasteBills(text, jd) { const v = text.split(/[\s,;\t]+/).filter(Boolean).map(Number).filter(x => !isNaN(x)); if (v.length < 2) return false; if (this.f.dBasis && this.f.dBasis !== 'cons') { this.set('dBasis', 'cons'); this.set('billsSave', ''); }
    for (let i = 0; i < 12 && i < v.length; i++) { if (jd) this.f['jd' + i] = String(v[i]); this.f['b' + i] = String(jd ? this.kwhOfJD(v[i]) : v[i]); } this.eChg = true; this.emrc(); this.autoLater(); this.emit(); return true; }
  go(p) { this.page = p; if (p === '3' || p === '10') this.sysCheck(); if (p === '5') this.emrc(); this.emit(); if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' }); }
  setCmode(m) { this.cmode = m; if (m === 'loads') this.sumLoads(); this.emrc(); this.emit(); }

  /* ---------- Supabase: auth + REST ---------- */
  saveSess() { try { localStorage.setItem('sanam:sess', JSON.stringify(this.sess)); } catch (e) { } }
  auth(path, body) { return fetch(SB + '/auth/v1/' + path, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(r => r.json().then(j => { if (!r.ok) throw new Error(j.error_description || j.msg || j.message || ('HTTP ' + r.status)); return j; })); }
  refresh() { if (!this.sess) return Promise.reject(new Error('سجّل دخول أولاً'));
    if (this.sess.expires_at && this.sess.expires_at * 1000 > Date.now() + 60000) return Promise.resolve();
    return this.auth('token?grant_type=refresh_token', { refresh_token: this.sess.refresh_token }).then(j => { this.sess = j; this.saveSess(); }); }
  rest(path, opt) { opt = opt || {}; return this.refresh().then(() => fetch(SB + '/rest/v1/' + path, { method: opt.method || 'GET',
    headers: { apikey: KEY, Authorization: 'Bearer ' + this.sess.access_token, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: opt.body ? JSON.stringify(opt.body) : undefined }))
    .then(r => r.text().then(t => { const j = t ? JSON.parse(t) : null; if (!r.ok) throw new Error((j && (j.message || j.hint)) || ('HTTP ' + r.status)); return j; })); }
  loadDB() { return Promise.all(Object.keys(this.DB).map(t => this.rest(t + '?select=*&order=id').then(r => { this.DB[t] = r || []; })))
    .then(() => { this.projList(); const n = this.DB.modules.length + this.DB.inverters.length + this.DB.batteries.length; this.dbOk = n ? 'ok' : 'x';
      this.out.lgMsg = n ? 'متصل: ' + this.DB.modules.length + ' لوح، و' + this.DB.inverters.length + ' انفيرتر، و' + this.DB.batteries.length + ' بطارية، و' + this.DB.suppliers.length + ' مورد، و' + this.DB.prices.length + ' سعر.'
        : '<b class="bad">دخلت، بس حسابك لسا مش مفعّل على قاعدة البيانات.</b> ابعت لـ Claude إنك سجلت عشان يفعّله.'; this.emit(); })
    .catch(e => { this.dbOk = ''; this.out.lgMsg = 'قاعدة البيانات: ' + esc(e.message); this.emit(); }); }
  login(email, pw) { this.out.lgMsg = 'جاري الدخول…'; this.emit(); return this.auth('token?grant_type=password', { email: email.trim(), password: pw }).then(j => { this.sess = j; this.saveSess(); return this.loadDB(); }).catch(e => { this.out.lgMsg = 'خطأ: ' + esc(e.message); this.emit(); }); }
  signup(email, pw) { return this.auth('signup', { email: email.trim(), password: pw }).then(j => { if (j.access_token) { this.sess = j; this.saveSess(); return this.loadDB(); }
    this.out.lgMsg = 'انعمل الحساب. إذا وصلك إيميل تأكيد أكّده، وبعدين ادخل. وابعت لـ Claude إنك سجلت عشان يفعّل الحساب على قاعدة البيانات.'; this.emit(); }).catch(e => { this.out.lgMsg = 'خطأ: ' + esc(e.message); this.emit(); }); }
  logout() { this.sess = null; this.saveSess(); Object.keys(this.DB).forEach(k => { this.DB[k] = []; }); this.dbOk = ''; this.out.lgMsg = 'تم الخروج'; this.curPid = null; this.PJ = []; this.projList(); this.emit(); }

  /* ---------- 1 project ---------- */
  setCity() { const c = CITIES[+this.f.city || 0]; if (c && c[1] != null) { this.set('lat', c[1]); this.set('lon', c[2]); } }
  T() { return { tMin: this.num('tMin'), tWinterOp: this.num('tWin'), tSummerOp: this.num('tSum'), vSysMax: this.num('vSys'), dcMax: this.isOff() ? (this.acPlant() ? 1.35 : this.num('dcMaxOG') || 2) : (this.dcacLim() || 1.3) }; } // dcMax: the DC/AC the design rules allow (EMRC 1.5 single-phase / 1.2 three-phase, off-grid setting)
  /* a Meteonorm / PVsyst / EPW / TMY3 / PVGIS hourly file: used instead of PVGIS for this project only, and kept inside the saved project (o.wx) */
  loadWeatherFile(name, text) { try { const j = WX.parseWeatherFile(name, text, this.site()), p = WX.pack(j); this.fileWeather = j; this.wxPack = p; this.wxInfo(); this.resetRun(); this.out.rep = ''; this.repData = null; this.autoSaveLater(); }
    catch (x) { this.out.wInfo = 'ملف غير صالح: ' + esc(x.message); } this.emit(); }
  clearWeatherFile() { this.fileWeather = null; this.wxPack = null; this.wxSrc = null; this.out.wInfo = 'رجعنا لـ PVGIS (وNASA POWER احتياط)'; this.resetRun(); this.out.rep = ''; this.repData = null; this.autoSaveLater(); this.emit(); }
  wxInfo() { const j = this.fileWeather; if (!j) { this.out.wInfo = ''; return; } const R = j.outputs.tmy_hourly, s = j.src || {}, g = R.reduce((a, r) => a + r['G(h)'], 0) / 1000, d = R.reduce((a, r) => a + r['Gd(h)'], 0) / 1000;
    this.out.wInfo = '✓ <b>' + esc(s.label || 'ملف') + '</b> — ' + esc(s.name || '') + ': GHI ' + fmt(g, 0) + ' kWh/m²/سنة، منتشر ' + fmt(d / g * 100, 0) + '٪. بينستعمل بدل PVGIS لهالمشروع وبينحفظ معه.' +
      (s.tz != null ? ' توقيت الملف UTC' + (s.tz >= 0 ? '+' : '') + s.tz + (s.hourEnd ? ' (ساعة نهاية الفترة)' : '') + '.' : '') + (s.kScale && s.kScale !== 1 ? ' الوحدات حوّلناها من kWh/m² لـ W/m².' : '') +
      (s.km != null && s.km > 30 ? ' <span style="color:var(--bad)">⚠ إحداثيات الملف بعيدة ' + s.km + ' km عن موقع المشروع.</span>' : ''); }

  /* ---------- 3 system ---------- */
  eqLabel(t, r) { return r.brand + ' ' + r.model + ' — ' + (t === 'modules' ? r.pmax_w + ' W' : t === 'inverters' ? r.pac_kw + ' kW ' + r.phase + ' (' + r.kind + ')' : r.capacity_kwh + ' kWh / ' + r.voltage_nom + ' V'); }
  /* db = the user's rows, lib = the rest of the library, presets = generic templates */
  pickerOptions(id) { const [P, t] = PICK[id];
    return { db: this.DB[t].map(r => ({ v: 'd:' + r.id, t: this.eqLabel(t, r) + (r.verified ? '' : ' ⚠') })), lib: this.libRows(t).map(r => ({ v: LB.libVal(r), t: this.eqLabel(t, r) + ' ⚠' })), presets: Object.keys(P).map(k => ({ v: 'p:' + k, t: P[k].name })) }; }
  /* the few that suit this system best, for the top of the list */
  pickerBest(id) { try { if (id === 'modP') return this.modCands().filter(x => x.r).slice(0, 5).map(x => x.val); if (id === 'batP') return this.hasBat() ? this.batRank().filter(x => x.fit > 0).slice(0, 5).map(x => x.val) : [];
      const v = this.inv(), kac = (this.num('nInv') || 1) * (v.Pac || 0); if (!(kac > 0) || !this.num('mP')) return []; const c = this.acPlant() ? this.plantCands() : this.invCands().filter(x => this.compatInv(x.s) && (!x.s.phase || x.s.phase === (this.isOff() ? this.f.iPh : this.subPh()))); return this.rankInv(c, kac * 1.0001, 'cap').slice(0, 5).map(q => q.x.val); } catch (e) { return []; } }
  optLabel(id) { const v = this.f[id]; if (id === 'city') return (CITIES[+v] || [''])[0]; if (!v || !PICK[id]) return '— اختار من القائمة —'; const [P, t] = PICK[id];
    if (/^[dl]:/.test(v)) { const r = this.dbRow(t, v); return r ? this.eqLabel(t, r) + (r.verified ? '' : ' ⚠') : v[0] === 'l' ? v.slice(2).replace('|', ' ') : v; } return P[v.slice(2)] ? P[v.slice(2)].name : v; }
  dbRow(t, v) { v = String(v); if (v[0] === 'l') return this.eq[v] || this.LIX[t][v]; const id = +v.slice(2); return this.DB[t].filter(r => r.id === id)[0]; }
  getModSpec(v) { if (!v) return null; if (/^[dl]:/.test(v)) { const r = this.dbRow('modules', v); if (!r) return null; return { Pmax: r.pmax_w, Vmp: r.vmp, Imp: r.imp, Voc: r.voc, Isc: r.isc, betaVoc: r.beta_voc, alphaIsc: r.alpha_isc, gammaP: r.gamma_p, L: r.length_m || 2.382, W: r.width_m || 1.134 }; } return S.MODULES[v.slice(2)] || null; }
  getInvSpec(v) { if (!v) return null; if (/^[dl]:/.test(v)) { const r = this.dbRow('inverters', v); if (!r) return null; return { Pac: r.pac_kw, Vmax: r.vmax_dc, VmppMin: r.vmpp_min, VmppMax: r.vmpp_max, nMPPT: r.n_mppt, ImaxMPPT: r.imax_mppt, IscMPPT: r.isc_mppt || +(r.imax_mppt * 1.25).toFixed(1), Vac: r.vac_v || '',
    maxEff: (r.max_eff || 98) / 100, euroEff: (r.euro_eff || 97) / 100, Pdc: r.pdc_max_kw, phase: r.phase, kind: r.kind, bVmin: r.batt_v_min, bVmax: r.batt_v_max, bImax: r.batt_i_max }; } return S.INVERTERS[v.slice(2)] || null; }
  // battery voltage as the inverter sees it: HV stacks like Huawei LUNA2000-S0 run at 450 V on single-phase and 600 V on three-phase inverters (from the notes "600 V (3-ph")
  batV(r) { const m = /(\d{3})\s*V\s*\(3-ph/.exec(r.notes || r.note || ''), ph = this.isOff() ? this.f.iPh : (this.inv().phase || this.subPh()); return m && ph === '3ph' ? +m[1] : +r.voltage_nom; }
  getBatSpec(v) { if (!v) return null; if (/^[dl]:/.test(v)) { const r = this.dbRow('batteries', v); if (!r) return null; return { V: this.batV(r), kWh: r.capacity_kwh, usable: r.usable_kwh, Ich: r.max_charge_a, dod: r.dod_pct || 90, rte: r.rte_pct || (SU.pcsOf(r.model) ? +(95 * SU.PCS_ETA * SU.PCS_ETA).toFixed(1) : 95), hv: r.hv, pcs: SU.pcsOf(r.model) }; } return S.BATTERIES[v.slice(2)] || null; }
  setMod() { const m = this.getModSpec(this.f.modP); MF.forEach(f => this.set(f[0], m ? m[f[1]] : '')); }
  setInv() { const v = this.getInvSpec(this.f.invP); if (!v) { this.curInv = {}; IF.forEach(f => this.set(f[0], '')); this.set('iMx', ''); this.set('iEu', ''); this.batUpd(); return; }
    this.curInv = v; IF.forEach(f => this.set(f[0], v[f[1]])); this.set('iPh', v.phase); this.set('iMx', +(v.maxEff * 100).toFixed(2)); this.set('iEu', +(v.euroEff * 100).toFixed(2)); this.batUpd(); }
  mod() { const m = {}; MF.forEach(f => { m[f[1]] = this.num(f[0]); }); m.eff = m.Pmax / 1000 / (m.L * m.W); return m; }
  modEff() { const m = this.mod(); return isFinite(m.eff) ? (m.eff * 100).toFixed(2) + ' %' : ''; }
  inv() { const v = {}; IF.forEach(f => { v[f[1]] = this.num(f[0]); }); v.phase = this.f.iPh; v.maxEff = this.num('iMx') / 100; v.euroEff = this.num('iEu') / 100;
    const c = this.curInv; v.kind = c.kind || 'grid'; v.bVmin = c.bVmin; v.bVmax = c.bVmax; v.bImax = c.bImax; v.Pdc = c.Pdc; return v; }
  setBat() { const b = this.getBatSpec(this.f.batP); if (!b) { BF.forEach(f => this.set(f[0], '')); this.batUpd(); return; }
    BF.forEach(f => this.set(f[0], b[f[1]] != null ? b[f[1]] : '')); this.set('bSmin', Math.max(10, Math.round(100 - b.dod))); this.batUpd(); }
  bank() { const n = this.num('bN') || 1, V = this.num('bV'), k = this.num('bK'), I = this.num('bI'), kWh = n * k, p = I ? n * I * V / 1000 : kWh * 0.5;
    return { n, kWh, pKW: p, socMin: this.num('bSmin') / 100, chargeStop: this.num('bSmax') / 100, shedSOC: this.num('bShed') / 100, rte: this.num('bR') / 100, V }; }
  /* battery net (usable) energy: nominal × SOC window, and what reaches the loads after discharge + inverter losses */
  batNet() { if (!this.hasBat() || !this.num('bK')) return null; const B = this.bank(), win = Math.max(0, B.chargeStop - B.socMin), net = B.kWh * win,
      v = this.inv(), eta = Math.sqrt(B.rte || 0.95) * (v.euroEff || 0.96);
    return { n: B.n, unit: this.num('bK'), nom: B.kWh, net, win, toLoad: net * eta, eta }; }
  batUpd() { if (!this.hasBat()) { this.out.batInfo = ''; return; } if (!this.num('bK')) { this.out.batInfo = '<div class="mute">اختار بطارية من القائمة أو عبّي بياناتها من الداتا شيت.</div>'; return; }
    const B = this.bank(), v = this.inv(), msg = [];
    const N = this.batNet();
    msg.push('<div class="batnet"><div><span>السعة الاسمية</span><b>' + fmt(N.nom, 2) + ' kWh</b><i>' + B.n + ' × ' + this.num('bK') + ' kWh</i></div><div class="hl"><span>الصافي (المتاح)</span><b>' + fmt(N.net, 2) + ' kWh</b><i>× نافذة SOC ' + fmt(B.socMin * 100, 0) + '–' + fmt(B.chargeStop * 100, 0) + '٪ = ' + fmt(N.win * 100, 0) + '٪</i></div><div><span>الواصل للأحمال</span><b>' + fmt(N.toLoad, 2) + ' kWh</b><i>× كفاءة التفريغ والانفيرتر ' + fmt(N.eta * 100, 0) + '٪</i></div></div>');
    msg.push('البنك: ' + B.n + ' × ' + this.num('bK') + ' kWh = <b>' + fmt(B.kWh, 2) + ' kWh</b> اسمي، والصافي بين SOC ' + fmt(B.socMin * 100, 0) + '٪ و' + fmt(B.chargeStop * 100, 0) + '٪ = <b>' + fmt(N.net, 2) + ' kWh</b>. أقصى شحن/تفريغ ≈ ' + fmt(B.pKW, 1) + ' kW.');
    if (v.bVmin && (B.V < v.bVmin || B.V > v.bVmax)) msg.push('<b class="bad">جهد البطارية ' + B.V + ' V خارج مدى بطارية الانفيرتر ' + v.bVmin + '–' + v.bVmax + ' V.</b>');
    if (v.bImax && B.V < 100 && B.pKW * 1000 / B.V > v.bImax) msg.push('تيار البنك أعلى من حد شحن الانفيرتر (' + v.bImax + ' A)، فالمحاكاة بتحدده عند ' + fmt(v.bImax * B.V / 1000, 1) + ' kW.');
    const pcs = this.pcsPlan(); if (pcs) msg.push('🔌 البطاريات حاويات على لوحة الـ AC: <b><bdi>' + pcs.n + ' × ' + esc(pcs.model) + '</bdi></b> (محوّل PCS، كل واحد <bdi>' + pcs.kW + ' kW</bdi> على <bdi>' + pcs.V + ' V</bdi>) هي اللي بتبني الشبكة، والانفيرترات الشمسية بتمشي عليها.' + (B.pKW < pcs.peak - 1e-6 ? ' <b class="bad">قدرة الحاويات أقل من أعلى حمل × 1.25 (' + fmt(pcs.peak, 0) + ' kW): زيد عددها.</b>' : ''));
    else if (this.acPlant()) msg.push('<b class="bad">هاي البطارية ما بتركب على انفيرترات المحطات. اختار حاوية (مثلاً Huawei LUNA2000-2.0MWH) بتشتغل مع PCS.</b>');
    else { const fit = this.f.invP && this.f.batP ? SU.batFit(this.optLabel('invP'), this.optLabel('batP'), B.V > 100) : 2; if (fit < 2) msg.push('<b class="' + (fit ? '' : 'bad') + '">⚠ ' + SU.FIT_AR[fit] + '.</b>'); }
    if (this.isOff() && !this.acPlant() && v.kind !== 'offgrid') msg.push('<b class="bad">الانفيرتر المختار مش off-grid. اختار انفيرتر هجين بيشتغل منفصل (مثلاً Deye SG04LP3 / SG03LP1).</b>');
    if (!v.bVmin && !this.acPlant()) msg.push('<span class="mute">الانفيرتر المختار ما إله بيانات بطارية بالقاعدة، فما في فحص توافق جهد.</span>');
    this.out.batInfo = '<div class="info">' + msg.join('<br>') + '</div>'; }
  batSug() { const prof = this.dailyProfile(); let night = 0; prof.forEach((x, h) => { if (h < 7 || h >= 17) night += x; });
    const B = this.bank(), unit = this.num('bK'), win = B.chargeStop - B.socMin, d = this.num('bDays') || 1;
    let need = night * d / win / 0.95; const hy = this.stype() === 'hybrid', kac = Math.min((this.num('nInv') || 1) * (this.inv().Pac || 0), this.kwpNow() || Infinity); const capd = hy && kac > 0 && need > kac * 3; if (capd) need = kac * 3; // hybrid: backup ≈ 3 h at the inverter's power (under net metering a bigger bank pays nothing back)
    const uKW = this.acPlant() ? (this.num('bI') || 0) * (this.num('bV') || 0) / 1000 : 0, n = Math.max(1, Math.ceil(need / unit), uKW > 0 ? Math.ceil(Math.max(0, ...prof) * 1.25 / uKW - 1e-9) : 1); /* containers also have to carry the peak load */ this.LASTB = { night, d, win, need, unit, n }; this.set('bN', n); this.batUpd();
    this.out.batInfo += '<div class="mute">الاقتراح: استهلاك الليل (17:00–07:00) ' + fmt(night, 1) + ' kWh/يوم × ' + d + ' يوم ÷ نافذة SOC ' + fmt(win * 100, 0) + '٪ ÷ كفاءة الانفيرتر 95٪ = ' + fmt(need, 1) + ' kWh' + (capd ? ' — بالهجين مقيّدة بـ 3 ساعات على قدرة النظام (' + fmt(kac, 1) + ' kW × 3 = ' + fmt(need, 1) + ' kWh)، لأنه بصافي القياس البطارية الأكبر ما بترجّع ثمنها' : '') + '، يعني ' + n + ' وحدة. المحاكاة بتتأكد من النتيجة.</div>';
    if (unit >= 2.5 * need && need > 0) this.out.batInfo += '<div class="warn">⚠ أصغر بطارية متوافقة مع جهد هالانفيرتر بالقاعدة (' + esc(this.optLabel('batP')) + ') سعتها ' + fmt(unit, 1) + ' kWh، وهاد أكثر من ضعف الحاجة (' + fmt(need, 1) + ' kWh). جرّب انفيرتر هجين بجهد بطارية تاني، أو ضيف بطارية أصغر متوافقة بالقاعدة.</div>';
    this.emit(); }
  auto(target) { const m = this.mod(), v = this.inv(), n = Math.max(1, this.num('nInv') || 1); if (!m.Pmax || !v.Pac) { this.set('ns', ''); this.set('nstr', ''); this.sysCheck(); return { ok: false }; }
    target = target || Math.floor(n * v.Pac * (this.num('dcacT') || 1.2) * 1000 / m.Pmax + 1e-9);
    const a = S.autoLayout(m, v, n, target, this.T()); if (a.ok) { this.set('ns', a.ns); this.set('nstr', a.nstrPerInv); } else this.out.sizeMsg = '<div class="warn">' + esc(a.msg) + '</div>'; this.sysCheck(); return a; }
  autoS() { this.out.sizeMsg = ''; this.auto(); this.emit(); }
  kwAllowed(z) { return this.utilOn() && z && z.monthly > 0 ? z.monthly / J.SIZING.kWhPerKWMonth : z ? z.kwAllowed : 0; } // AC the design may take: the EMRC allowance, or for a utility plant (ground ≥ 1 ha, NEPCO PPA / wheeling) the whole consumption at 150 kWh per kW
  fromBills() { if (!this.num('mP') || !this.num('iP')) { this.out.sizeMsg = '<div class="warn">اختار اللوح والانفيرتر أولاً.</div>'; this.emit(); return; }
    if (this.isOff()) { return this.offgridSize(); }
    const z = this.emrcSize(); if (!z) return; const v = this.inv(), m = this.mod(), kwA = this.kwAllowed(z);
    const n = Math.max(1, Math.floor(kwA / v.Pac + 1e-9)); this.set('nInv', n);
    const dc = z.dcacMax; this.set('dcacT', dc); const target = Math.floor(Math.min(n * v.Pac, kwA) * dc * 1000 / m.Pmax + 1e-9);
    const a = this.auto(target), kac = n * v.Pac;
    this.out.sizeMsg = '<div class="info">' + (this.utilOn() ? 'محطة كبيرة (أرض ≥ 1 هكتار): الحجم على الاستهلاك كله، ' + fmt(z.monthly, 0) + ' ÷ 150 = <b>' + fmt(kwA, 2) + ' kW AC</b> بدون حدود الأسطح (' + esc(J.MECH[this.f.mech].ar) + ')' : 'الهيئة بتسمح بـ <b>' + fmt(kwA, 2) + ' kW AC</b> (' + esc(J.MECH[this.f.mech].ar) + ')') + '. يعني ' + n + ' × ' + v.Pac + ' = ' + fmt(kac, 2) + ' kW، والمستهدف ' + target + ' لوح (<span dir="ltr">DC/AC ≤ ' + z.dcacMax + '</span>)، والتوزيع ' + (a.ok ? a.ns + ' × ' + a.nstrPerInv + ' × ' + n + ' = ' + a.nModules + ' لوح' : 'غير ممكن') + '.' +
      (kwA < v.Pac ? ' <b class="bad">الانفيرتر المختار أكبر من المسموح، اختار انفيرتر أصغر.</b>' : '') + '</div>'; this.emit(); }
  sysCheck() {
    const m = this.mod(), v = this.inv(), n = this.num('nInv') || 1, ns = this.num('ns'), ps = this.num('nstr');
    if (!m.Pmax || !v.Pac) { this.out.sysChk = '<div class="mute">اختار اللوح والانفيرتر من القائمة (أو عبّي بياناتهم من الداتا شيت).</div>'; this.sysOk = ''; return null; }
    if (!ns || !ps) { this.out.sysChk = '<div class="mute">حدد Ns وعدد الـ strings، أو اضغط توزيع تلقائي.</div>'; this.sysOk = ''; return null; }
    const c = S.check(m, v, n, ns, ps, this.T()), w = c.win;
    if (this.stype() === 'offgrid' && !this.acPlant()) { const r = c.rows[c.rows.length - 1], q = c.kWp / c.kWac, mx = this.num('dcMaxOG') || 2;
      if (r && !r.ok && q >= 0.8 && q <= mx + 1e-9) { r.ok = true; r.warn = 'أعلى من 1.3: الانفيرتر بيقص (Clipping) الإنتاج فوق أقصى دخل PV إله، والمحاكاة بتحسب القص. مقبول بالمنفصل لأنه فائض الظهر أصلاً بيضيع لما البطارية تتعبّى (الحد ' + mx + ')'; c.ok = c.rows.every(x => x.ok); } }
    let h = '<div class="kpis">' + kpi('عدد الألواح', c.nModules + ' = ' + ns + ' × ' + ps + ' × ' + n) + kpi('قدرة DC', fmt(c.kWp, 2) + ' kWp') + kpi('قدرة AC', fmt(c.kWac, 2) + ' kW') + kpi('Pnom ratio', fmt(c.kWp / c.kWac, 2)) + kpi('مساحة الألواح', fmt(c.area, 1) + ' m²') + kpi('strings / MPPT', c.perMPPT) + '</div>';
    h += '<div class="info"><b>شو هاد الفحص؟</b> الألواح بتنربط ورا بعض بسلاسل (string). جهد السلسلة = جهد اللوح × عدد الألواح فيها (Ns)، وتيارها = تيار اللوح. جهد اللوح بيتغير مع الحرارة: بيرتفع بالبرد وبينزل بالحر، فبنفحص السلسلة بأسوأ حالتين (برد −10° وحر 70°) ونتأكد إنها ضمن حدود الانفيرتر من الداتا شيت. الأرقام: جهد وتيار اللوح ومعاملات الحرارة من الداتا شيت تبع اللوح (فوق)، وحدود الجهد والتيار من الداتا شيت تبع الانفيرتر، ودرجات الحرارة من إعدادات المشروع بتبويب 1. ✓ يعني تمام، ⚠ تحذير، ✗ لازم تغيّر عدد الألواح بالسلسلة.</div>';
    h += '<div class="mute">نطاق Ns المسموح لهذا اللوح والانفيرتر: <b>' + w.nsMin + ' – ' + w.nsMax + '</b> (حد Voc: ' + w.nsVoc + '، حد Vmpp max: ' + w.nsMppMax + ')، وأقصى strings على التوازي لكل MPPT: <b>' + w.npMaxMPPT + '</b> (حسب Isc؛ وبدون تقليم تيار: ' + w.npNoClip + ')</div>';
    h += '<table><thead><tr><th>الشرط</th><th class="n">القيمة</th><th>الحد</th><th>الحالة</th><th>المعادلة</th></tr></thead><tbody>';
    const D = ['أعلى جهد ممكن: بأبرد صبح (−10°) الألواح بتعطي أعلى جهد وهي بدون حمل (Voc). مجموع جهد السلسلة لازم ما يتعدى أقصى جهد DC للانفيرتر، وإلا بيخرب. هاد شرط إجباري.',
      'أقل جهد تشغيل: بالصيف الألواح بتسخن لـ 70° وجهدها بينزل. لازم يضل أعلى من أقل جهد MPPT للانفيرتر، وإلا الانفيرتر بيطفي أو بيخسر إنتاج بعز الشمس.',
      'أعلى جهد تشغيل: بالشتا (20° للوح) جهد التشغيل بيرتفع. لازم يضل ضمن مدى الـ MPPT عشان الانفيرتر يلاحق أعلى قدرة.',
      'تيار التشغيل لكل مدخل MPPT = عدد السلاسل على المدخل × Imp للوح. إذا أعلى من حد الانفيرتر، الانفيرتر بيقص التيار الزايد (خسارة صغيرة) بس ما بيخرب، فهاد تحذير مش منع.',
      'تيار القصر لكل مدخل MPPT (Isc عند 70°، لأنه التيار بيزيد مع الحرارة). لازم ما يتعدى أقصى Isc للانفيرتر. هاد شرط سلامة إجباري.',
      'نسبة قدرة الألواح لقدرة الانفيرتر. PVsyst بيعتبر 1.0–1.3 مرجع طبيعي. بالأردن الحد القانوني 1.2 للـ 3 فاز و1.5 للسنغل فيز.'];
    c.rows.forEach((r, i) => { h += '<tr><td>' + esc(r.k) + (D[i] ? '<div class="ex">' + D[i] + '</div>' : '') + '</td><td class="n">' + fmt(r.v, 1) + '</td><td dir="ltr" style="text-align:right">' + esc(r.lim) + '</td><td class="' + (r.warn ? '' : r.ok ? 'okc' : 'bad') + '" title="' + esc(r.warn || '') + '">' + (r.warn ? '⚠' : r.ok ? '✓' : '✗') + '</td><td class="f">' + esc(r.f) + (r.warn ? ' — ' + esc(r.warn) : '') + '</td></tr>'; });
    h += '</tbody></table><div class="mute">معامل حرارة Vmpp ≈ γPmax − αIsc (تقريب قياسي). PVsyst بيستخدم نموذج one-diode، فالفرق بيكون بحدود ±1٪ بالجهد.</div>';
    { const w2 = this.parWarn(); if (w2) h = '<div class="warn">' + w2 + '</div>' + h; }
    this.out.sysChk = h; this.sysOk = c.ok ? 'ok' : 'x'; this.lastC = c; this.elecUpd(c); this.landMaxLater(); this.out.diagram = this.diagram(c); this.out.price = this.priceCard(c); return c; }
  /* ---------- single-line diagram (SVG) ---------- */
  diagram(c) { if (this.utilOn && this.utilOn() && this.lastE && this.lastE.util) { const p = this.plantSldHTML(); if (p) return p; } /* a plant: the detailed SLD */
    const m = this.mod(), v = this.inv(), st = this.stype(), ns = this.num('ns') || 0, np = this.num('nstr') || 0, ni = this.num('nInv') || 1;
    if (!m.Pmax || !v.Pac || !ns || !np) return '<div class="mute">الشكل بيطلع لما تختار اللوح والانفيرتر وتوزيع الـ strings.</div>';
    const bat = this.hasBat(), grid = st === 'grid' || st === 'hybrid', B = bat ? this.bank() : null, mech = this.f.mech;
    const X = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const W = grid ? 1110 : 950, H = (bat ? 420 : 330) + 70, rows = Math.min(np, 4), cols = Math.min(ns, 7);
    let g = '';
    // PV array
    const ax = 20, ay = 40, aw = 250, ah = 40 + rows * 34 + 30;
    g += '<rect x="' + ax + '" y="' + ay + '" width="' + aw + '" height="' + ah + '" rx="12" fill="#fff8e6" stroke="#f59e0b" stroke-width="1.5"/>';
    g += '<text x="' + (ax + aw / 2) + '" y="' + (ay + 22) + '" class="t1">مصفوفة الألواح · ' + fmt(c.kWp, 2) + ' kWp</text>';
    for (let r = 0; r < rows; r++) { const y = ay + 36 + r * 34;
      for (let k = 0; k < cols; k++) g += '<rect x="' + (ax + 14 + k * 26) + '" y="' + y + '" width="22" height="26" rx="2" fill="#1e3a5f" stroke="#60a5fa" stroke-width=".8"/><line x1="' + (ax + 14 + k * 26) + '" y1="' + (y + 13) + '" x2="' + (ax + 36 + k * 26) + '" y2="' + (y + 13) + '" stroke="#60a5fa" stroke-width=".5"/>';
      g += '<text x="' + (ax + 22 + cols * 26) + '" y="' + (y + 18) + '" class="t3" text-anchor="start">' + (ns > cols ? '… ' : '') + ns + ' لوح</text>'; }
    g += '<text x="' + (ax + aw / 2) + '" y="' + (ay + ah - 10) + '" class="t3">' + (np > rows ? '… ' : '') + np + ' string × ' + ns + ' لوح' + (ni > 1 ? ' × ' + ni + ' انفيرتر' : '') + ' = ' + c.nModules + ' × ' + m.Pmax + ' W</text>';
    // DC protection
    const dx = 310, dy = ay + ah / 2 - 30;
    g += '<rect x="' + dx + '" y="' + dy + '" width="110" height="60" rx="10" fill="#fff" stroke="#94a3b8"/><text x="' + (dx + 55) + '" y="' + (dy + 25) + '" class="t2">حماية DC</text><text x="' + (dx + 55) + '" y="' + (dy + 44) + '" class="t3">فيوز · SPD · عازل</text>';
    g += '<path d="M' + (ax + aw) + ' ' + (dy + 30) + ' H' + dx + '" class="dc"/><text x="' + ((ax + aw + dx) / 2) + '" y="' + (dy + 22) + '" class="t3">DC</text>';
    // inverter
    const ix = 460, iy = dy - 15, iw = 170;
    g += '<rect x="' + ix + '" y="' + iy + '" width="' + iw + '" height="90" rx="12" fill="#eef4ff" stroke="#2563eb" stroke-width="1.5"/>';
    g += '<text x="' + (ix + iw / 2) + '" y="' + (iy + 24) + '" class="t1">' + (ni > 1 ? ni + ' × ' : '') + 'انفيرتر ' + fmt(v.Pac, 2) + ' kW</text>';
    g += '<text x="' + (ix + iw / 2) + '" y="' + (iy + 44) + '" class="t3">' + X((this.optLabel('invP') || '').split(' — ')[0].slice(0, 30)) + '</text>';
    g += '<text x="' + (ix + iw / 2) + '" y="' + (iy + 62) + '" class="t3">' + (v.phase === '1ph' ? 'سنغل فيز' : '3 فاز') + ' · ' + v.nMPPT + ' MPPT · DC/AC ' + fmt(c.kWp / c.kWac, 2) + '</text>';
    g += '<text x="' + (ix + iw / 2) + '" y="' + (iy + 80) + '" class="t3">' + (this.isPump() ? 'ضخ مي' + (st === 'offgrid' ? ' + بطاريات' : '') : ({ grid: 'مربوط', hybrid: 'هجين', offgrid: 'منفصل', offgrid_nb: 'منفصل بدون بطاريات' })[st]) + '</text>';
    g += '<path d="M' + (dx + 110) + ' ' + (dy + 30) + ' H' + ix + '" class="dc"/>';
    // battery
    if (bat) { const bx = ix + 10, by = iy + 150;
      g += '<rect x="' + bx + '" y="' + by + '" width="' + (iw - 20) + '" height="70" rx="10" fill="#ecfdf5" stroke="#16a34a" stroke-width="1.5"/>';
      for (let k = 0; k < Math.min(B.n, 6); k++) g += '<rect x="' + (bx + 12 + k * 22) + '" y="' + (by + 10) + '" width="16" height="22" rx="2" fill="#16a34a"/><rect x="' + (bx + 17 + k * 22) + '" y="' + (by + 7) + '" width="6" height="3" fill="#16a34a"/>';
      g += '<text x="' + (bx + (iw - 20) / 2) + '" y="' + (by + 50) + '" class="t2">' + B.n + ' × ' + fmt(this.num('bK'), 2) + ' = ' + fmt(B.kWh, 1) + ' kWh · صافي ' + fmt(B.kWh * (B.chargeStop - B.socMin), 1) + '</text>';
      g += '<text x="' + (bx + (iw - 20) / 2) + '" y="' + (by + 64) + '" class="t3">' + fmt(B.V, 1) + ' V · SOC ' + fmt(B.socMin * 100, 0) + '–' + fmt(B.chargeStop * 100, 0) + '٪</text>';
      g += '<path d="M' + (ix + iw / 2) + ' ' + (iy + 90) + ' V' + by + '" class="dc bat"/><text x="' + (ix + iw / 2 + 8) + '" y="' + (iy + 125) + '" class="t3" text-anchor="start">DC بطارية</text>'; }
    // AC side — grid / hybrid in series: inverter → AC protection → main board (loads) → CT/smart meter → bi-directional utility meter → grid;
    // hybrid adds the backup (EPS) output that keeps the essential loads on during an outage. Off-grid: inverter → AC protection → loads.
    const acx = 670, acy = dy;
    g += '<rect x="' + acx + '" y="' + acy + '" width="100" height="60" rx="10" fill="#fff" stroke="#94a3b8"/><text x="' + (acx + 50) + '" y="' + (acy + 25) + '" class="t2">حماية AC</text><text x="' + (acx + 50) + '" y="' + (acy + 44) + '" class="t3">قاطع · SPD · RCD</text>';
    g += '<path d="M' + (ix + iw) + ' ' + (dy + 30) + ' H' + acx + '" class="ac"/><text x="' + ((ix + iw + acx) / 2) + '" y="' + (dy + 22) + '" class="t3">AC</text>';
    const lx = 810, ly = acy;
    g += '<rect x="' + lx + '" y="' + ly + '" width="120" height="60" rx="10" fill="#f8fafc" stroke="#475569"/><text x="' + (lx + 60) + '" y="' + (ly + 26) + '" class="t2">' + (this.isPump() ? 'مضخة البير' : st === 'offgrid_nb' ? 'أحمال نهارية' : grid ? 'اللوحة الرئيسية' : 'الأحمال') + '</text><text x="' + (lx + 60) + '" y="' + (ly + 44) + '" class="t3">' + (grid ? 'كل الأحمال العادية' : 'لوحة التوزيع') + '</text>';
    g += '<path d="M' + (acx + 100) + ' ' + (acy + 30) + ' H' + lx + '" class="ac"/>';
    if (grid) { const mx = 985, my = acy, cx = 957;
      g += '<path d="M' + (lx + 120) + ' ' + (acy + 30) + ' H' + mx + '" class="ac"/>';
      if (st === 'hybrid' || mech === 'zero') g += '<circle cx="' + cx + '" cy="' + (acy + 30) + '" r="9" fill="#fff" stroke="#7c3aed" stroke-width="2"/><text x="' + cx + '" y="' + (acy + 34) + '" class="t3" style="fill:#7c3aed;font-weight:700">CT</text><text x="' + cx + '" y="' + (acy + 76) + '" class="t3" style="fill:#7c3aed">عداد ذكي</text>';
      g += '<rect x="' + mx + '" y="' + my + '" width="115" height="60" rx="10" fill="#fff" stroke="#475569"/><text x="' + (mx + 57) + '" y="' + (my + 24) + '" class="t2">عداد ثنائي الاتجاه</text><text x="' + (mx + 57) + '" y="' + (my + 42) + '" class="t3">' + X(J.MECH[mech] ? J.MECH[mech].ar.split(' — ')[0] : '') + '</text>';
      const gy = my + 90; g += '<path d="M' + (mx + 55) + ' ' + (my + 60) + ' V' + gy + '" class="ac"/>';
      g += '<g transform="translate(' + (mx + 55) + ',' + (gy + 4) + ')"><path d="M-18 40 L0 0 L18 40 M-12 14 H12 M-15 26 H15" fill="none" stroke="#475569" stroke-width="1.6"/></g>';
      g += '<text x="' + (mx + 55) + '" y="' + (gy + 58) + '" class="t2">شبكة ' + (this.subPh() === '1ph' ? 'سنغل فيز' : '3 فاز') + (mech === 'zero' ? ' (تصدير صفري)' : '') + '</text>';
      if (st === 'hybrid') { const bx2 = acx - 10, by2 = iy - 100;
        g += '<rect x="' + bx2 + '" y="' + by2 + '" width="150" height="60" rx="10" fill="#fff7ed" stroke="#ea580c" stroke-width="1.5"/><text x="' + (bx2 + 75) + '" y="' + (by2 + 24) + '" class="t2">أحمال احتياطية (Backup)</text><text x="' + (bx2 + 75) + '" y="' + (by2 + 42) + '" class="t3">بتضل شغالة وقت انقطاع الشبكة</text>';
        g += '<path d="M' + (ix + iw - 30) + ' ' + iy + ' V' + (by2 + 30) + ' H' + bx2 + '" class="ac" style="stroke:#ea580c"/><text x="' + (ix + iw - 24) + '" y="' + (iy - 8) + '" class="t3" text-anchor="start" style="fill:#ea580c">Backup / EPS</text>'; } }
    const css = '<style>.sld .t1{font:800 13px Tajawal,Tahoma,sans-serif;fill:#0f2a44;text-anchor:middle}.sld .t2{font:700 12px Tajawal,Tahoma,sans-serif;fill:#0f2a44;text-anchor:middle}.sld .t3{font:500 10.5px Tajawal,Tahoma,sans-serif;fill:#64748b;text-anchor:middle}' +
      '.sld .dc{stroke:#f59e0b;stroke-width:3;fill:none;stroke-dasharray:8 5;animation:flow 1.2s linear infinite}.sld .dc.bat{stroke:#16a34a}.sld .ac{stroke:#2563eb;stroke-width:3;fill:none;stroke-dasharray:8 5;animation:flow 1.2s linear infinite}@keyframes flow{to{stroke-dashoffset:-26}}@media print{.sld .dc,.sld .ac{animation:none}}</style>';
    return '<div class="sldw" dir="ltr"><svg class="sld" viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="single-line diagram">' + css + '<g transform="translate(0,70)">' + g + '</g></svg></div>'; }

  /* ---------- 4 losses ---------- */
  resetL() { const P = C.PVSYST.losses; LF.forEach(f => this.set(f[0], +(P[f[1]] * f[2]).toFixed(4))); this.set('kIrr', 0.010); P.iam.val.forEach((v, i) => this.set('iam' + i, v)); }
  losses() { const L = {}; LF.forEach(f => { L[f[1]] = this.num(f[0]) / f[2]; }); const t = C.PVSYST.losses.iam; L.iam = { ang: t.ang.slice(), val: t.ang.map((a, i) => this.num('iam' + i)) }; return L; }

  /* ---------- 5 consumption / tariff ---------- */
  /* the connection mechanism must be one the EMRC allows for this sector (table 1): if not, take the first allowed one and say so */
  /* the connection scheme: picked automatically for the sector (J.bestMech) until the user chooses one by hand; a hand choice the sector may not use falls back */
  fixMech() { const k = this.f.sector, M = J.MECH; if (!k) { this.mechMsg = ''; return; } const cur = this.f.mech || 'netOn', D = BS.bestSaved(this);
    if (this.f.mechMan !== '1' && D && D.sec === k && D.mech === cur && J.mechOk(cur, k)) { this.mechMsg = '🤖 اخترنا "' + M[cur].ar + '" لأنها الأوفر على استهلاكك (التفصيل بكرت «النظام الأنسب»). بتقدر تغيّرها.'; return; } // picked on the client's own numbers
    if (this.f.mechMan !== '1') { const b = J.bestMech(k); this.set('mech', b.mech); this.mechMsg = '🤖 اخترنا "' + M[b.mech].ar + '" تلقائياً للقطاع (' + (J.TARIFF[k] || {}).ar + '): ' + b.why + ' بتقدر تغيّرها.'; return; }
    if (J.mechOk(cur, k)) { this.mechMsg = ''; return; } const b = J.bestMech(k);
    this.set('mech', b.mech); this.mechMsg = 'القطاع (' + (J.TARIFF[k] || {}).ar + ') مش مشمول بآلية "' + M[cur].ar + '" (تعليمات الهيئة، الجدول 1)، فاخترنا "' + M[b.mech].ar + '": ' + b.why; }
  /* 🤖 the most suitable system (lib/best.js) */
  bestOn() { return BS.bestOn(this); }
  bestGo() { return BS.bestGo(this); }
  bestShow() { return BS.bestShow(this); }
  bestHTML() { return BS.bestHTML(this); }
  mechTake() { return BS.mechTake(this); }
  bestBack() { return BS.bestBack(this); }
  bestPrevs() { return BS.prevList(this); }
  mechKeep() { BS.mechKeep(this); }
  askLater() { clearTimeout(this.akT); if (this.viewOnly) return; this.akT = setTimeout(() => { BS.sizeAsk(this).catch(() => {}); }, 900); } // a size set by hand: would another connection scheme suit it better?
  mechAuto() { this.snap(); this.set('bestD', ''); this.set('mechMan', ''); this.fixMech(); this.emrc(); this.autoLater(); this.emit(); }
  /* off-grid projects saved while the building type did not set the sector: a factory left on the default home sector was designed on a home's evening peak */
  sectorFix() { const t = BTYPES.find(x => x[0] === this.f.btype); if (!this.isOff() || !t || !J.TARIFF[t[2]] || J.isDomestic(t[2]) || this.f.sector !== 'dom_nosub') return false; this.f.sector = t[2]; this.setTariff(); return true; }
  /* the size written in the project's name («محطة 30 ميجا», "Maan 50MW") when it is far from the design: { mw, kWp, now } */
  nameSize() { const s = String(this.f.pname || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)), U = '(?:mw(?:p|ac)?|mg|mega(?:watt)?|ميجا(?:واط)?|ميغا(?:واط)?)', L = 'a-zء-ي0-9', m = new RegExp('(\\d+(?:\\.\\d+)?)\\s*' + U + '(?![' + L + '])', 'i').exec(s) || new RegExp('(?<![' + L + '])' + U + '\\s*(\\d+(?:\\.\\d+)?)', 'i').exec(s);
    const mw = m ? +m[1] : 0, now = this.kwpNow() || 0, ac = (this.num('nInv') || 0) * ((this.inv() || {}).Pac || 0); if (!(mw > 0) || !(now > 0) || [now, ac].some(x => x > 0 && Math.abs(x / 1000 / mw - 1) <= 0.15)) return null; return { mw, kWp: mw * 1000, now }; }
  /* sized by the drawing with nothing entered: another application (home ↔ shop, factory…) has another scheme and other limits, so the drawing is designed again from
     the start. Bills the client gave before are kept in billsSave and come back instead. true = done here */
  reDraw() { const R = this.roof(), b = this.f.dBasis; if (this.isOff() || !R || R.pts.length < 3 || +this.f.kwpT > 0 || (b !== 'max' && b !== 'kwp') || (b === 'max' && this.domGrid())) return false; if (b === 'kwp' && !this.domGrid()) { this.reShare(); this.emrc(); return false; } // shop → factory: the same modules, the new scheme's share
    let own = false; try { const S0 = JSON.parse(this.f.billsSave || 'null'); own = !!S0 && (S0.cm === 'loads' ? this.loads.some(l => +l.W > 0) : (S0.b || []).some(x => x !== '' && x != null)); } catch (e) { own = false; } if (own) { this.restoreCons(); return true; }
    for (let i = 0; i < 12; i++) this.f['b' + i] = ''; ['dBasis', 'dPh', 'billsSave', 'nInv', 'ns', 'nstr', 'bestD', 'sizeMan'].forEach(k => this.set(k, '')); this.set('nInv', '1'); this.lastC = null; this.cmode = 'bills'; clearTimeout(this.adT);
    RF.overOff(R.lay); R.lay.fill = 'design'; R.lay.off = []; ['nMan', 'nReq', 'nUse', 'keepD', 'cs'].forEach(k => delete R.lay[k]); if (R.lay.auto) R.lay.first = 1; this.roofSet(R); return true; }
  /* the consumption that stands for a drawn / typed size depends on the scheme's share (50 % net value, 100 % zero export): a new scheme, the same size, the new consumption */
  reShare() { if (this.isOff() || this.f.dBasis !== 'kwp' || this.domGrid() || !this.lastC || !(this.lastC.kWac > 0)) return; this.billsSet(this.lastC.kWac); }
  /* the scheme's conditions, checked on the design as it stands */
  mechCheck() { const c = this.lastC; if (this.isOff() || this.utilOn() || !c || !(c.kWac > 0)) return null; const z = this.emrcSize(); return J.mechCheck({ mech: this.f.mech || 'netOn', sector: this.f.sector, ph: this.subPh(), kWac: c.kWac, kWp: c.kWp, cap: z ? z.capPct : this.capShare(), monthly: this.hasCons() && z ? z.monthly : null }); }
  setTariff() { const k = this.f.sector, Tt = J.TARIFF[k], dom = J.isDomestic(k);
    this.set('bands', Tt.bands.map(x => (x[0] === Infinity ? 'inf' : x[0]) + ':' + x[1]).join(', '));
    this.fixMech(); const rg = this.f.regime || 'reg58';
    this.set('bb', J.buybackFor(k, rg, 0)); this.set('fee', J.gridFeeFor(k, rg, this.subPh() === '1ph'));
    this.out.tarsrc = 'التعرفة: ' + Tt.src + (Tt.tou ? ' · تعرفة حسب الزمن: ذروة 17–23 = ' + Tt.tou.peak + '، جزئية 14–17 و23–05 = ' + Tt.tou.part + '، خارج الذروة 05–14 = ' + Tt.tou.off + ' فلس (الشرائح تحت ما بتنطبق)' : '') +
      ' · الشراء والبدل: ' + (rg === 'draft26' ? J.DRAFT26.src + (this.hasBat() ? '. سعر الشراء مع التخزين بينحسب بالمحاكاة حسب سعة البطارية.' : '') : J.BUYBACK.src + ' ؛ ' + J.GRIDFEE.src); this.emrc(); }
  parseBands(s) { try { const b = s.split(',').map(p => { const q = p.split(':'); return [/inf/i.test(q[0]) ? Infinity : +q[0], +q[1]]; }); return b.every(x => !isNaN(x[1]) && !isNaN(x[0])) ? b : null; } catch (e) { return null; } }
  addLoad(l) { this.loads = this.loads.concat([Object.assign({ n: '', W: '', q: 1, f: 1, a: '', b: '', c: false }, l || {})]); this.loadsChanged(); }
  delLoad(i) { this.loads = this.loads.filter((x, j) => j !== i); this.loadsChanged(); }
  editLoad(i, k, v) { this.loads = this.loads.map((x, j) => j === i ? Object.assign({}, x, { [k]: v }) : x); this.loadsChanged(); }
  loadsChanged() { if (this.f.dBasis && this.f.dBasis !== 'cons') { this.set('dBasis', 'cons'); this.set('billsSave', ''); this.cmode = 'loads'; } this.sumLoads(); this.eChg = true; this.emrc(); this.autoLater(); this.emit(); }
  loadRows() { return this.loads.map(r => { const f = r.f === '' || r.f == null ? 1 : Math.max(0, Math.min(1, +r.f)); return { n: r.n, W: +r.W || 0, q: +r.q || 0, f, a: +r.a || 0, b: +r.b || 0, c: !!r.c }; }); }
  hoursOf(a, b) { a = ((a % 24) + 24) % 24; b = ((b % 24) + 24) % 24; const h = []; let k; if (a === b) { for (k = 0; k < 24; k++) h.push(k); return h; } for (k = a; k !== b; k = (k + 1) % 24) h.push(k); return h; }
  /* off-grid: the design energy follows the PV size the user set by the drawing or the kWp (fill the roof → the system is sized for what that roof makes):
     eK = PV size ÷ the size the entered consumption needs; the battery, the inverter checks and the simulation all use consumption × eK. A new consumption resets it. */
  eK() { return this.isOff() && !this.isPump() && +this.f.eK > 0 ? +this.f.eK : 1; } // a well pump draws what its motor draws, whatever the PV size
  dailyProfile(critOnly, raw) { const p = new Array(24).fill(0), k = raw ? 1 : this.eK();
    if (this.cmode !== 'loads') { const b = this.bills(raw), avg = b.reduce((x, y) => x + y, 0) / 365, sh = J.SHAPES[this.f.shape === 'auto' ? J.shapeFor(this.f.sector) : this.f.shape], t = sh.reduce((x, y) => x + y, 0);
      return sh.map(w => avg * w / t); }
    this.loadRows().forEach(r => { if (critOnly && !r.c) return; this.hoursOf(r.a, r.b).forEach(h => { p[h] += r.W * r.q * r.f / 1000 * k; }); }); return p; }
  loadsDaily() { return this.dailyProfile().reduce((a, b) => a + b, 0); }
  loadTotals() { const R = this.loadRows(), p = this.dailyProfile(false, true), pc = this.dailyProfile(true, true), sum = a => a.reduce((x, y) => x + y, 0), day = h => h >= 7 && h < 17;
    const pk = Math.max.apply(null, p), pkH = p.indexOf(pk);
    return { connW: sum(R.map(r => r.W * r.q)), critW: sum(R.filter(r => r.c).map(r => r.W * r.q)), qty: sum(R.map(r => r.q)),
      rowKWh: R.map(r => r.W * r.q * r.f * this.hoursOf(r.a, r.b).length / 1000), rowH: R.map(r => this.hoursOf(r.a, r.b).length),
      d: sum(p), dc: sum(pc), day: sum(p.filter((x, h) => day(h))), night: sum(p.filter((x, h) => !day(h))), nightC: sum(pc.filter((x, h) => !day(h))), pk, pkH, pkC: Math.max.apply(null, pc) }; }
  sumLoads() { if (this.cmode !== 'loads') return; const p = this.dailyProfile(false, true), pc = this.dailyProfile(true, true), d = p.reduce((a, b) => a + b, 0), dc = pc.reduce((a, b) => a + b, 0);
    this.out.loadSum = 'يومي <b>' + fmt(d) + '</b> ك.و.س (منها حرج ' + fmt(dc) + ')، شهري ≈ ' + fmt(d * 30.4, 0) + '، سنوي ≈ ' + fmt(d * 365, 0) + '. أعلى حمل ساعي ' + fmt(Math.max.apply(null, p), 2) + ' kW. الطاقة = W × العدد × الساعات × معامل الحمل. من/إلى بالساعات (0–24)، و16 إلى 2 يعني من 4 العصر لـ 2 الفجر.'; }
  autoLater() { clearTimeout(this.adT); this.adT = setTimeout(() => { if (this.loadsDaily() > 0) this.autoDesign(); else { this.out.autoRes = ''; this.emit(); } }, 700); }
  autoDesign() { if (this.eChg) { this.set('kwpT', ''); this.set('sizeMan', ''); this.set('eK', ''); } return this.autoD().then(() => { if (+this.f.kwpT > 0) { this.designKWp(this.f.kwpT, true); return; } if (this.stype() === 'offgrid' && this.sysOk === 'ok') return this.batBalance(true).then(() => this.optimize(this.num('optTol'))); }); } // a size the user typed stays until the consumption changes
  /* bills in JD: the kWh is read back from the tariff's block bands (tab 3, or the sector's) after the bill's fixed fees */
  jdBands() { return this.parseBands(this.f.bands || '') || (J.TARIFF[this.f.sector] || { bands: [[Infinity, 120]] }).bands; }
  kwhOfJD(jd) { const v = (+jd || 0) - (+this.f.jdFee || 0); return v > 0 ? Math.round(J.kwhFromCharge(v, null, this.jdBands())) : 0; }
  jdOfKWh(k) { return +k > 0 ? J.energyCharge(+k, null, this.jdBands()) + (+this.f.jdFee || 0) : 0; }
  jdVal(i) { const j = this.f['jd' + i], b = this.f['b' + i]; if (j !== '' && j != null && String(this.kwhOfJD(j)) === String(b)) return j; return b === '' || b == null ? '' : String(Math.round(this.jdOfKWh(b) * 10) / 10); } // the JD typed, or (bills set another way) what those kWh cost
  inputJD(i, v) { this.f['jd' + i] = v == null ? '' : String(v); this.input('b' + i, v === '' || v == null ? '' : String(this.kwhOfJD(v))); }
  jdKeep() { const k = []; for (let i = 0; i < 12; i++) { const j = this.f['jd' + i]; if (j !== '' && j != null && String(this.kwhOfJD(j)) === String(this.f['b' + i])) k.push(i); } return k; } // months whose kWh came from a JD bill
  reJD(ix) { if (!ix.length || (this.f.dBasis && this.f.dBasis !== 'cons')) return; let ch = false; ix.forEach(i => { const k = String(this.kwhOfJD(this.f['jd' + i])); if (k !== this.f['b' + i]) { this.f['b' + i] = k; ch = true; } }); if (ch) { this.eChg = true; this.emrc(); this.autoLater(); } } // tariff or fees changed: the same JD bills are a different kWh
  billsFilled() { let n = 0; for (let i = 0; i < 12; i++) if (this.f['b' + i] !== '' && this.f['b' + i] != null) n++; return n; }
  bills(raw) { const k = raw ? 1 : this.eK(); if (this.cmode === 'bills') { const b = [], f = []; for (let i = 0; i < 12; i++) { const v = this.f['b' + i]; b.push(v === '' || v == null ? null : +v || 0); if (v !== '' && v != null) f.push(+v || 0); }
      const avg = f.length ? f.reduce((a, x) => a + x, 0) / f.length : 0;
      this.out.billInfo = f.length && f.length < 12 ? 'دخلت ' + f.length + ' فاتورة، ومعدلها ' + fmt(avg, 0) + ' ك.و.س/شهر. الـ ' + (12 - f.length) + ' شهر الباقيين انحسبوا بنفس المعدل، يعني السنة ≈ ' + fmt(avg * 12, 0) + ' ك.و.س.' : '';
      return b.map(x => (x == null ? avg : x) * k); }
    const d = this.dailyProfile(false, raw).reduce((a, x) => a + x, 0); return MD.map(n => d * n); }
  emrcSize(b0) { const b = b0 || this.bills(); if (b.reduce((a, x) => a + x, 0) <= 0) return null;
    return J.sizeFromBills({ bills: b, sector: this.f.sector, phase: this.isOff() ? this.f.iPh : this.subPh(), regime: this.f.regime, storage: this.hasBat(), mech: this.f.mech, moduleW: this.num('mP'), dcac: this.isOff() ? this.num('dcacT') : null, inverterKW: (this.num('nInv') || 1) * this.num('iP'), cap1ph: !!this.farmPh() }); }
  emrc() { const z = this.emrcSize(); if (!z) { this.out.emrc = '<div class="mute">أدخل الاستهلاك</div>'; return; }
    let h = z.warnings.length ? '<div class="warn">⚠ ' + z.warnings.map(esc).join('<br>⚠ ') + '</div>' : '';
    h += '<table><thead><tr><th>البند</th><th class="n">القيمة</th><th>المعادلة</th><th>المصدر</th></tr></thead><tbody>';
    z.steps.forEach(s => { h += '<tr><td>' + esc(s.k) + '</td><td class="n">' + fmt(s.v, 2) + ' ' + esc(s.u) + '</td><td class="f">' + esc(s.f) + '</td><td class="s">' + esc(s.s || '') + '</td></tr>'; });
    this.out.emrc = h + '</tbody></table><div class="mute">الانفيرتر هنا = (عدد × قدرة) من تبويب 4. زر "حجّم من الفواتير" بتبويب 4 بيختار العدد والـ strings لحاله.</div>'; }

  /* ---------- off-grid sizing ---------- */
  dayNight(prof) { let day = 0, night = 0; prof.forEach((x, h) => { if (h >= 7 && h < 17) day += x; else night += x; }); return { day, night }; }
  offgridSize() { const prof = this.dailyProfile(), nb = this.stype() === 'offgrid_nb', dn = this.dayNight(prof), Ed = nb ? dn.day : prof.reduce((a, b) => a + b, 0), peak = nb ? Math.max.apply(null, prof.slice(7, 17)) : Math.max.apply(null, prof);
    if (Ed <= 0) { this.out.sizeMsg = '<div class="warn">أدخل الأحمال بتبويب 3</div>'; this.emit(); return Promise.resolve(); }
    this.out.sizeMsg = '<div class="mute">جاري حساب إنتاج أسوأ شهر من بيانات الطقس…</div>'; this.emit();
    return this.getWeather().then(j => { const W = PG.fromJSON(j, this.num('tz')).rows, m = this.mod(), v = this.inv();
      const r = C.simulate({ weather: W, module: { Pmax: 1000, gammaP: m.gammaP, eff: m.eff }, nModules: 1, tilt: this.num('tilt'), azimuth: this.num('az'), site: this.site(), losses: this.losses(), lowIrrK: this.num('kIrr') });
      let yw = Infinity, wm = 0; r.monthly.forEach((x, i) => { const y = x.eArray / MD[i]; if (y < yw) { yw = y; wm = i; } });
      const eta = nb ? 0.93 : 0.88, kE = Ed / (yw * eta); let kWp = kE, hr = null;
      if (nb) { // no battery: every hour has to be covered by that same hour's sun — size hour by hour on the worst month
        const pv = Array(24).fill(0), nd = Array(24).fill(0); const base = r.hourly.some(x => x.month === 12) ? 1 : 0; r.hourly.forEach(x => { if (x.month === wm + base) { const h = x.i % 24; pv[h] += x.pdc; nd[h]++; } });
        for (let h = 0; h < 24; h++) pv[h] = nd[h] ? pv[h] / nd[h] : 0;
        const cov = k => prof.reduce((a2, L, h) => a2 + Math.min(L, k * pv[h] * eta), 0), full = prof.reduce((a2, L, h) => a2 + (pv[h] > 0.02 ? L : 0), 0), goal = Math.min((this.num('solMin') || 95) / 100 * Ed, 0.97 * full);
        // grow from the daily-energy size while each extra kWp still covers at least half of what a kWp makes in that month (beyond that the weak morning/afternoon hours cost more than they give)
        let k = kE; for (let it = 0; it < 200 && cov(k) < goal; it++) { const k2 = k * 1.02, g = (cov(k2) - cov(k)) / (k2 - k); if (g < 0.5 * yw * eta) break; k = k2; }
        let lo = k, hi = Math.max(k, kE * 10); for (let it = 0; it < 40; it++) { const md = (lo + hi) / 2; if (cov(md) >= goal) hi = md; else lo = md; }
        kWp = k; hr = { goal: cov(k) / Ed * 100, cov0: cov(kE) / Ed * 100, kE, kG: hi, gG: goal / Ed * 100 }; }
      this.LASTOG = { Ed, yw, wm, kWp, peak, eta, nb, night: dn.night, hr, eK: this.eK() }; this.set('kBase', +(kWp / this.eK()).toFixed(3)); // the size the entered consumption needs (kept with the project and undo)
      const acp = this.acPlant(), nInv = Math.max(1, acp ? 1 : Math.ceil(peak * 1.25 / v.Pac), Math.ceil(Math.ceil(kWp * 1000 / m.Pmax - 1e-9) / this.capMods(v) - 1e-9)), target = Math.ceil(kWp * 1000 / m.Pmax);
      this.set('nInv', nInv); let a = this.auto(target);
      if (a.ok && a.nModules < target) { let up = null; for (let t2 = target + 1; t2 <= target + 24 && !up; t2++) { const a2 = this.auto(t2); if (a2.ok && a2.nModules >= target) up = a2; } if (!up && nInv > 24) { const a3 = this.auto(target + a.ns * nInv); if (a3.ok && a3.nModules >= target && a3.nModules * m.Pmax / 1000 <= nInv * v.Pac * this.T().dcMax) up = a3; } a = up || this.auto(target); } // never less than required: the next equal-strings count up
      this.out.sizeMsg = '<div class="info">تحجيم منفصل' + (nb ? ' بدون بطاريات' : '') + ' (بدون قيود الهيئة): الاستهلاك ' + (nb ? 'النهاري (7:00–17:00)' : 'اليومي') + ' <b>' + fmt(Ed, 1) + ' kWh</b>، وأعلى حمل ' + fmt(peak, 2) + ' kW. أسوأ شهر (' + MON[wm] + ') بيعطي ' + fmt(yw, 2) + ' kWh/kWp/يوم على الميل والاتجاه الحاليين. ' +
        (hr ? 'المعادلة اليومية <span dir="ltr">' + fmt(Ed, 1) + ' / (' + fmt(yw, 2) + ' × ' + eta + ') = ' + fmt(hr.kE, 2) + '</span> kWp. بدون بطارية كل ساعة بتتغطى من شمس نفس الساعة، فحسبناها ساعة بساعة على ' + MON[wm] + ': <b>' + fmt(kWp, 2) + ' kWp</b> بتغطي ' + fmt(hr.goal, 0) + '٪ من حمل النهار' + (hr.kG > kWp * 1.05 ? ' (لتوصل ' + fmt(hr.gG, 0) + '٪ بدك ' + fmt(hr.kG, 1) + ' kWp، والزيادة بتروح على ساعات الصبح والعصر الضعيفة فما بتوفّي)' : '') + '، وهاد ' + target + ' لوح. ' : 'يعني <span dir="ltr">kWp = ' + fmt(Ed, 1) + ' / (' + fmt(yw, 2) + ' × ' + eta + ')</span> = <b>' + fmt(kWp, 2) + ' kWp</b>، وهاد ' + target + ' لوح. ') + 'الـ ' + eta + (nb ? ' هي كفاءة الانفيرتر (ما في بطارية). ' : ' هي كفاءة مسار الانفيرتر والبطارية. ') +
        'الانفيرتر: ' + nInv + ' × ' + v.Pac + ' kW، ' + (acp ? 'انفيرترات محطات على قد الألواح (الحمل بتغطيه محوّلات البطاريات PCS)' : 'بحيث يغطي أعلى حمل × 1.25 وكل الألواح') + '. التوزيع: ' + (a.ok ? a.ns + ' × ' + a.nstrPerInv + ' × ' + nInv + ' = ' + a.nModules + ' لوح' : 'غير ممكن') + '.' +
        (a.ok && a.nModules < target * 0.9 ? ' <b class="bad">الانفيرتر ما بيستوعب كل الألواح (' + a.nModules + ' من ' + target + ')، زيّد عدد الانفيرترات أو اختار أكبر.</b>' : a.ok && a.nModules < target ? ' (أقل بشوي من المطلوب بسبب تقسيم الـ strings المتساوية.)' : '') +
        (acp ? (nb ? ' <b class="bad">هالانفيرترات بدها شبكة تمشي عليها: لازم بطاريات مع PCS أو مولّد. غيّر النوع لـ "منفصل + بطاريات".</b>' : '') : v.kind !== 'offgrid' ? ' <b class="bad">الانفيرتر المختار مش off-grid.</b>' : '') + (nb ? (dn.night > 0 ? ' <b class="bad">أحمال الليل (' + fmt(dn.night, 1) + ' kWh/يوم) ما رح تتغطى لأنه ما في بطاريات.</b>' : '') + ' المحاكاة بتحسب E_Miss.</div>' : ' بعدها اضغط "اقترح عدد البطاريات"، والمحاكاة بتأكد E_Miss.</div>'); this.emit();
    }).catch(e => { this.out.sizeMsg = '<div class="warn">خطأ بالطقس: ' + esc(e.message) + '</div>'; this.emit(); }); }

  /* ---------- system type ---------- */
  applyType(keepMode) { this.out.sizeMsg = ''; if (!keepMode && this.isOff() && this.cmode !== 'loads') { this.cmode = 'loads'; this.sumLoads(); this.emrc(); } this.batUpd(); }

  /* ---------- save / load ---------- */
  collect() { const o = { v: 1, fields: {}, cmode: this.cmode, loads: [] }; Object.keys(PICK).forEach(k => { const v = this.f[k]; if (/^l:/.test(v || '')) { const r = this.dbRow(PICK[k][1], v); if (r) (o.eq = o.eq || {})[v] = r; } }); // library equipment travels with the project (shared links have no library)
    Object.keys(this.f).forEach(k => { if (!NOT_PROJECT[k]) o.fields[k] = this.f[k]; }); if (this.wxPack) o.wx = this.wxPack;
    this.loadRows().forEach(r => o.loads.push([r.n, r.W, r.q, r.a, r.b, r.c, r.f])); return o; }
  applyData(o) {
    Object.keys(o.eq || {}).forEach(v => { if (/^l:/.test(v) && o.eq[v] && o.eq[v].model) this.eq[v] = o.eq[v]; });
    this.f.modBig = ''; this.LT = null; this.out.landTilt = ''; // per project: an older project without these must not inherit the last one's module opt-out or tilt table
    this.f.roof = ''; this.f.roofImg = ''; this.f.mount = 'roof'; this.f.pk = '1'; this.f.optTol = '1'; this.f.dcMaxOG = '2'; this.f.acOhm = '0'; this.f.eAuto = '1'; this.f.eLAC = '10'; this.f.eLBat = '2'; this.f.eLDC = ''; this.f.eDrop = '3'; this.f.eDvDC = '1.5'; this.f.eDvAC = '1.5'; this.f.eFuse = '25'; this.f.eIk = ''; this.f.eInvAt = 'auto'; this.f.eCB = 'auto'; this.f.eSecDC = ''; this.f.eSecAC = ''; this.f.eSecBat = ''; this.f.eFloors = '2'; this.f.eRoomH = '5'; this.f.eRoomAC = '3'; this.f.puid = ''; this.RC = null; this.optRes = null; // project-specific, so a project without them doesn't inherit the previous one's
    this.f.billU = 'kwh'; this.f.jdFee = ''; for (let i = 0; i < 12; i++) this.f['jd' + i] = '';
    Object.keys(this.f).forEach(k => { if (/^q[A-Z]/.test(k) || /^(bFix|lnOn|lnPrice|lnDown|lnMonths|lnRate)$/.test(k)) delete this.f[k]; }); // quote settings: each project keeps its own (else the saved defaults)
    Object.assign(this.f, { pQ: '', pWell: '', pSWL: '', pDD: '', pTank: '', pLh: '', pD: '', pC: '140', pFit: '10', pEtaP: '60', pEtaM: '80', pSub: '5', pNightH: '0', pNA: '', pMode: 'well', pKW: '' });
    this.f.mechMan = ''; this.f.wxS = ''; this.f.sizeMan = ''; this.f.bestD = ''; this.f.askNo = ''; this.f.bestPrev = ''; this.bestRes = null; this.mechAsk = null; this.bigNote = '';
    this.wxPack = o.wx && o.wx.g ? o.wx : null; this.fileWeather = null; this.wxSrc = null; try { this.fileWeather = WX.unpack(this.wxPack); } catch (e) { this.wxPack = null; } this.wxInfo(); // each project its own weather file (or none → PVGIS)
    Object.keys(o.fields || {}).forEach(k => { if (!NOT_PROJECT[k]) this.f[k] = o.fields[k] == null ? '' : String(o.fields[k]); });
    if (o.fields && o.fields.mechMan == null && o.fields.mech && o.fields.mech !== 'netOn') this.f.mechMan = '1'; // older projects: a scheme other than the default was a hand choice
    if (o.fields && o.fields.sizeMan == null && +o.fields.ns > 0) this.f.sizeMan = '1'; // a design saved before the tool chose the system itself stays as it is until the consumption changes or the button is pressed
    this.loads = (o.loads || []).map(l => ({ n: l[0], W: l[1], q: l[2], a: l[3], b: l[4], c: !!l[5], f: l[6] == null ? 1 : l[6] }));
    if (!this.loads.length) this.loads = [{ n: '', W: '', q: 1, f: 1, a: '', b: '', c: false }];
    this.cmode = o.cmode === 'loads' ? 'loads' : 'bills';
    const keep = {}; ['ns', 'nstr', 'nInv', 'bN', 'iVac'].forEach(k => { if (o.fields && o.fields[k] != null) keep[k] = o.fields[k]; });
    this.setInv(); Object.keys(keep).forEach(k => this.set(k, keep[k]));
    this.sectorFix();
    { const R = this.roof(); if (this.unGrow(R)) this.set('roof', JSON.stringify(R)); } // saved while the roof / land was auto-enlarged: back to the drawn outline
    this.applyType(true); this.sysCheck(); this.emrc(); this.sumLoads(); this.bills(); this.emit(); }
  downloadJSON() { const b = new Blob([JSON.stringify(this.collect(), null, 1)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = (this.f.pname || 'project').replace(/[^\w؀-ۿ-]+/g, '_') + '.sanam.json'; a.click(); }
  openJSON(text) { try { this.applyData(JSON.parse(text)); this.curPid = null; this.pjMsg('اتفتح من ملف، "حفظ" بيعمله مشروع جديد على القاعدة.'); } catch (x) { this.toast('ملف غير صالح', 'bad'); } }

  /* ---------- cloud projects ---------- */
  pjMsg(t, k) { this.out.pjMsg = t; if (k !== false) this.toast(t.replace(/<[^>]+>/g, ''), /ما انحفظ|خطأ/.test(t) ? 'bad' : 'ok'); this.emit(); }
  kwpNow() { return (this.num('ns') || 0) * (this.num('nstr') || 0) * (this.num('nInv') || 1) * this.num('mP') / 1000; }
  projList() { if (!this.sess) { this.PJ = []; this.pjMsg('سجّل دخول من "قاعدة البيانات" تحت عشان تحفظ أكثر من مشروع. حفظ JSON شغال بدون حساب.', false); return; }
    this.rest('projects?select=id,name,client,system_type,kwp,kwac,battery_kwh,updated_at,created_at,status:data->fields->>status,city:data->fields->>city,phase:data->fields->>iPh,in_portfolio&order=updated_at.desc').then(r => { this.PJ = r || []; this.emit(); }).catch(e => this.pjMsg('المشاريع: ' + esc(e.message))); }
  projSave(asNew, quiet) { if (this.viewOnly) return Promise.resolve({ ok: false, error: 'view only' }); if (!this.sess) { this.projList(); this.toast('سجّل دخول أولاً عشان تحفظ على القاعدة', 'bad'); return Promise.resolve({ ok: false, error: 'login' }); } const d = this.collect(), t = this.stype();
    const body = { name: this.f.pname || 'مشروع بدون اسم', client: this.f.client || null, system_type: t, site: this.num('lat').toFixed(4) + ',' + this.num('lon').toFixed(4), data: d, kwp: +this.kwpNow().toFixed(3), kwac: +((this.num('nInv') || 1) * this.num('iP')).toFixed(2), battery_kwh: !this.hasBat() ? null : +((this.num('bN') || 0) * this.num('bK')).toFixed(2) };
    if (asNew && this.PJ.some(x => x.name === body.name)) body.name += ' (نسخة)';
    if (this.saving) return Promise.resolve({ ok: false, error: 'busy' }); this.saving = true; if (!this.f.puid || asNew) { this.set('puid', 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)); body.data = this.collect(); } body.puid = this.f.puid;
    const pr = (this.curPid && !asNew ? Promise.resolve([{ id: this.curPid }]) : this.rest('projects?puid=eq.' + encodeURIComponent(this.f.puid) + '&select=id')).then(ex => ex && ex.length
      ? this.rest('projects?id=eq.' + ex[0].id, { method: 'PATCH', body }) : this.rest('projects', { method: 'POST', body }));
    pr.finally(() => { this.saving = false; this.emit(); });
    return pr.then(r => { if (!r || !r[0]) throw new Error('ما رجع رد من القاعدة'); const was = this.curPid; this.curPid = r[0].id; if (asNew) this.set('pname', body.name); if (quiet) { if (was !== this.curPid) this.projList(); } else { this.pjMsg('انحفظ ✓ (' + esc(body.name) + ')'); this.projList(); } if (!quiet) { try { this.asJ = JSON.stringify(this.collect()); } catch (e) { } } return { ok: true, id: this.curPid, name: body.name, kwp: body.kwp, kwac: body.kwac }; }).catch(e => { this.pjMsg('ما انحفظ: ' + esc(e.message), quiet ? false : undefined); return { ok: false, error: e.message }; }); }
  projOpen(id) { return this.rest('projects?id=eq.' + id + '&select=data,name').then(r => { this.resetRun(); this.U = []; this.batManual = true; this.applyData(r[0].data); this.curPid = id; this.view = 'work'; this.modAuto = false; try { this.asJ = JSON.stringify(this.collect()); } catch (e) { } this.out.autoRes = ''; this.out.rep = ''; this.repData = null; this.page = '1'; this.shareTok = null; this.shareGet(); this.pjMsg('فتحت "' + esc(r[0].name) + '"'); return { ok: true, name: r[0].name }; }).catch(e => { this.pjMsg('خطأ: ' + esc(e.message)); return { ok: false, error: e.message }; }); }
  /* ---------- read-only share links (/view/<token>) ----------
     The owner puts a random token on a saved project (column projects.share_token); the Supabase function shared_project(token) hands that one
     project, plus its module / inverter / battery rows, to anyone with the link, without the tool's password or a DB login. The viewer opens it in
     viewOnly mode: nothing is saved, the client's name, the quotation (prices) and the equipment DB are hidden, and the assistant is off. */
  shareCur() { return this.shareTok && this.shareFor === this.curPid && this.curPid ? this.shareTok : null; } // the link of the project open now (not a cached one from the last project)
  shareUrl(t) { return (typeof window !== 'undefined' ? window.location.origin : '') + '/view/' + t; }
  shareGet() { if (!this.sess || !this.curPid) { this.shareTok = null; return Promise.resolve(null); } const id = this.curPid;
    return this.rest('projects?id=eq.' + id + '&select=share_token').then(r => { if (this.curPid === id) { this.shareTok = (r && r[0] && r[0].share_token) || null; this.shareFor = id; this.emit(); } return this.shareTok; }).catch(() => null); }
  shareMake() { if (this.viewOnly) return Promise.resolve(null); if (!this.sess) { this.toast('سجّل دخول على قاعدة البيانات أولاً', 'bad'); return Promise.resolve(null); }
    const save = this.curPid ? Promise.resolve({ ok: true }) : this.projSave(false);
    return save.then(s => { if (!s || !s.ok || !this.curPid) throw new Error('احفظ المشروع أولاً');
      if (this.shareTok && this.shareFor === this.curPid) return this.shareTok; const id = this.curPid;
      const a = new Uint8Array(18); crypto.getRandomValues(a); const t = Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
      return this.rest('projects?id=eq.' + id, { method: 'PATCH', body: { share_token: t } }).then(() => { this.shareTok = t; this.shareFor = id; return t; }); })
      .then(t => { const u = this.shareUrl(t); try { navigator.clipboard.writeText(u); } catch (e) { } this.toast('🔗 رابط العرض انسخ: أي حدا معه الرابط بيشوف هالمشروع بس، بدون تعديل', 'ok'); this.emit(); return u; })
      .catch(e => { this.toast('ما انعمل الرابط: ' + e.message, 'bad'); return null; }); }
  shareStop() { if (!this.sess || !this.curPid || this.shareFor !== this.curPid) return Promise.resolve(); return this.rest('projects?id=eq.' + this.curPid, { method: 'PATCH', body: { share_token: null } })
    .then(() => { this.shareTok = null; this.toast('الرابط انلغى: ما عاد بيفتح عند حدا', 'ok'); this.emit(); }).catch(e => this.toast('خطأ: ' + e.message, 'bad')); }
  /* ---------- one read-only link to ALL projects (/view/all/<token>) ----------
     A token in table portfolio_links; shared_portfolio(token) lists every project with a design (kWp > 0) that is not hidden (projects.in_portfolio),
     and portfolio_project(token, id) hands one of them to the same viewer as a single-project link. */
  folioUrl(t) { return (typeof window !== 'undefined' ? window.location.origin : '') + '/view/all/' + t; }
  folioGet() { if (!this.sess) { this.folioTok = null; return Promise.resolve(null); }
    return this.rest('portfolio_links?select=token&order=created_at.desc&limit=1').then(r => { this.folioTok = (r && r[0] && r[0].token) || null; this.emit(); return this.folioTok; }).catch(() => null); }
  folioMake() { if (this.viewOnly || !this.sess) return Promise.resolve(null); if (this.folioBusy) return this.folioBusy; // two quick clicks make one link
    /* the DB holds one link at most (unique index on portfolio_links); if another tab made it first, the insert fails and we read that one */
    const have = this.folioTok ? Promise.resolve(this.folioTok) : (() => { const a = new Uint8Array(18); crypto.getRandomValues(a); const t = Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
      return this.rest('portfolio_links', { method: 'POST', body: { token: t } }).then(() => { this.folioTok = t; return t; })
        .catch(e => this.folioGet().then(x => { if (!x) throw e; return x; })); })();
    this.folioBusy = have.then(t => { const u = this.folioUrl(t); try { navigator.clipboard.writeText(u); } catch (e) { } this.toast('🔗 رابط كل المشاريع انسخ: بيعرض كل مشروع فيه تصميم، بدون تعديل وبدون اسم العميل أو الأسعار', 'ok'); this.emit(); return u; })
      .catch(e => { this.toast('ما انعمل الرابط: ' + e.message, 'bad'); return null; }).finally(() => { this.folioBusy = null; }); return this.folioBusy; }
  folioStop() { if (!this.sess) return Promise.resolve(); return this.rest('portfolio_links?token=not.is.null', { method: 'DELETE' }) // every all-projects link, not only the one this tab knows
    .then(() => { this.folioTok = null; this.toast('رابط كل المشاريع انلغى: ما عاد بيفتح عند حدا', 'ok'); this.emit(); }).catch(e => this.toast('خطأ: ' + e.message, 'bad')); }
  folioShow(id, on) { if (!this.sess) return Promise.resolve(); const pj = this.PJ.find(x => x.id === id); if (pj) { pj.in_portfolio = on; this.emit(); }
    return this.rest('projects?id=eq.' + id, { method: 'PATCH', body: { in_portfolio: on } }).catch(e => { if (pj) pj.in_portfolio = !on; this.toast('خطأ: ' + e.message, 'bad'); this.emit(); }); }
  openShared(t, pid) { this.viewOnly = true; this.folio = pid != null ? String(t || '') : null; this.noAuto = true; this.sess = null; this.view = 'work'; // sess off: the viewer never writes, even when the owner opens his own link while logged in
    this.out.shareMsg = 'جاري فتح المشروع…'; this.emit();
    return fetch(SB + '/rest/v1/rpc/' + (pid != null ? 'portfolio_project' : 'shared_project'), { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(pid != null ? { t: String(t || ''), pid: +pid || 0 } : { t: String(t || '') }) })
      .then(r => r.json().then(j => { if (!r.ok) throw new Error(j && j.message || 'HTTP ' + r.status); return j; }))
      .then(j => { if (!j || !j.data) { this.out.shareMsg = 'الرابط مش صالح أو انلغى.'; this.view = 'gone'; this.emit(); return { ok: false }; }
        const db = j.db || {}; ['modules', 'inverters', 'batteries'].forEach(k => { this.DB[k] = db[k] || []; });
        this.resetRun(); this.U = []; this.batManual = true; this.applyData(j.data); this.set('client', ''); this.curPid = null; this.page = '8'; this.shareName = j.name; this.out.shareMsg = '';
        this.emit(); this.freeze(); try { const p = this.run(); if (p && p.then) p.then(() => this.freeze(), () => this.freeze()); } catch (e) { } return { ok: true, name: j.name }; })
      .catch(e => { this.out.shareMsg = 'ما قدرت أفتح المشروع: ' + esc(e.message); this.view = 'gone'; this.emit(); return { ok: false }; }); }
  projDelete(id) { if (this.viewOnly) return Promise.resolve(); return this.rest('projects?id=eq.' + id, { method: 'DELETE' }).then(() => { if (this.curPid === id) this.curPid = null; this.pjMsg('انحذف المشروع'); this.projList(); }).catch(e => this.pjMsg('خطأ: ' + esc(e.message))); }
  resetRun() { this.lastC = null; this.lastE = null; this.lastR = null; this.batRes = null; this.optRes = null; this.RC = null; this.ALT = null; this.NEEDMOD = null; this.noClip = null; ['syncMsg', 'batInfo', 'optOut', 'diagram', 'price', 'sysChk', 'emrc'].forEach(k => { this.out[k] = ''; }); }
  projNew() { this.resetRun(); ['dBasis', 'dPh', 'billsSave', 'eK', 'kBase', 'kwpT', 'mechMan'].forEach(k => { this.f[k] = ''; }); this.U = []; this.batManual = false; if (this.DEFAULTS) this.applyData(JSON.parse(JSON.stringify(this.DEFAULTS))); this.set('pname', 'مشروع جديد'); this.set('client', ''); this.curPid = null; this.modAuto = false;
    this.out.autoRes = ''; this.out.rep = ''; this.out.sizeMsg = ''; this.repData = null; this.LASTOG = null; this.LASTB = null; this.page = '1'; this.pjMsg('مشروع جديد ✓ ابدأ بنوع النظام والموقع'); }
  createProject(name, client, type, btype, mount, mech) { this.projNew(); this.set('pname', name); this.set('client', client); this.set('stype', type); this.applyType(); if (btype) this.input('btype', btype); if (mount) this.input('mount', mount); if (mech && mech !== 'auto' && (type === 'grid' || type === 'hybrid')) this.input('mech', mech);
    this.U = []; this.view = 'work'; this.page = '1'; this.pjMsg('انعمل "' + esc(name) + '" ✓ كمّل بالموقع والاتجاه'); }
  printReport() { const go = () => { if (typeof window !== 'undefined') setTimeout(() => window.print(), 350); };
    if (!this.out.rep) { this.page = '6'; this.emit(); this.toast('شغّل المحاكاة أول، وبعدين اطبع التقرير', 'bad'); return; }
    if (this.page !== '6') { this.page = '6'; this.emit(); } go(); }
  steps() { return { 1: this.num('lat') != null && this.num('lon') != null, 2: this.num('tilt') != null && this.num('az') != null, 5: this.loadsDaily() > 0, 3: this.sysOk === 'ok', 4: true, 6: !!this.repData, 8: !!(this.lastC && this.roof() && this.roof().pts.length > 2), 9: this.f.status === 'quoted' }; }

  /* ---------- weather ---------- */
  /* weather of the project: an uploaded file (Meteonorm / PVsyst …) when the project has one; else PVGIS → NASA POWER → built-in Jordan TMY.
     Field wxS = 'nasa' asks for NASA POWER first (to compare). Every answer carries its source in j.src so a cache hit reports it right. */
  getWeather() {
    const lat = this.num('lat'), lon = this.num('lon');
    if (this.fileWeather) { this.wxSrc = Object.assign({ kind: 'file' }, this.fileWeather.src || {}); return Promise.resolve(this.fileWeather); }
    if (lat == null || lon == null) return Promise.reject(new Error('حدد الموقع (lat/lon) بتبويب 1'));
    const k = lat.toFixed(3) + ',' + lon.toFixed(3), nasaFirst = this.f.wxS === 'nasa', ck = (nasaFirst ? 'nasa:' : '') + k;
    const hit = j => { this.wxSrc = Object.assign({ kind: 'pvgis' }, j.src || {}); return j; };
    if (this.weatherCache[ck]) return Promise.resolve(hit(this.weatherCache[ck]));
    try { const s = localStorage.getItem((nasaFirst ? 'nasa:' : 'pvgis:') + k); if (s) { const j = JSON.parse(s); this.weatherCache[ck] = j; hit(j); this.wxSrc.cache = 1; return Promise.resolve(j); } } catch (e) { }
    if (this.wxPending && this.wxPending.k === ck) return this.wxPending.p; // optimal tilt + simulation asked together: one request
    const q = '?lat=' + lat.toFixed(4) + '&lon=' + lon.toFixed(4), errs = [];
    const get = (url, h, ms, who) => { const ac = typeof AbortController !== 'undefined' ? new AbortController() : null, to = ac ? setTimeout(() => ac.abort(), ms || 120000) : null;
      return fetch(url, { headers: h || {}, signal: ac ? ac.signal : undefined }).then(r => { if (!r.ok) return r.text().then(t => { let m = t; try { m = JSON.parse(t).message || t; } catch (e) { } throw new Error(who + ' ' + r.status + ': ' + String(m).slice(0, 160)); }); return r.json(); })
        .then(j => { if (!j.outputs) throw new Error(j.message || 'رد غير متوقع من ' + who); return j; }).finally(() => { if (to) clearTimeout(to); }); };
    const why = e => e.name === 'AbortError' ? 'انتهى الوقت' : e.message === 'Failed to fetch' ? 'ما في اتصال' : e.message;
    /* PVGIS sometimes answers 429/5xx or drops the connection: our server tries PVGIS 3 times with backoff (90 s cap), then the Supabase proxy */
    const pvgis = async () => { try { return await get('/api/pvgis' + q, null, 90000, 'PVGIS'); } catch (e) { errs.push('PVGIS (خادم الأداة): ' + why(e)); }
      try { return await get(EDGE + q, { apikey: KEY, Authorization: 'Bearer ' + KEY }, 40000, 'PVGIS'); } catch (e) { errs.push('PVGIS (Supabase): ' + why(e)); }
      return null; };
    /* NASA POWER: our server fetches 5 years of hourly data and keeps a typical year (app/api/nasa) */
    const nasa = async () => { try { const j = await get('/api/nasa' + q, null, 120000, 'NASA POWER'); j.src = Object.assign({ kind: 'nasa' }, j.src || {}, { errs: errs.slice() }); return j; } catch (e) { errs.push('NASA POWER: ' + why(e)); return null; } };
    const p = (async () => {
      let j = nasaFirst ? await nasa() : await pvgis(), store = nasaFirst ? 'nasa:' : 'pvgis:';
      if (j && !nasaFirst) j.src = { kind: 'pvgis' };
      if (!j) { j = nasaFirst ? await pvgis() : await nasa(); store = nasaFirst ? 'pvgis:' : 'nasa:'; if (j && nasaFirst) j.src = { kind: 'pvgis' }; else if (j) this.toast('PVGIS مش متاح الآن: استعملت بيانات NASA POWER (أقل دقة)', 'bad'); }
      if (j) { this.weatherCache[ck] = j; if (store === (nasaFirst ? 'nasa:' : 'pvgis:')) { try { localStorage.setItem(store + k, JSON.stringify(j)); } catch (e) { } } return hit(j); } // a fallback answer isn't kept across sessions: the first choice is tried again next time
      /* never leave a design without a yield: the built-in average-day TMY of the nearest Jordanian city (lib/engine/jo-tmy.js) */
      const n = TMY.nearest(lat, lon); if (!n || n.km > 150) throw new Error('ما قدرت أوصل PVGIS ولا NASA POWER (' + errs.join(' · ') + ') والموقع بعيد عن المدن المدمجة. حمّل ملف طقس (Meteonorm / PVsyst / PVGIS / EPW) بتبويب 1');
      const fj = TMY.tmyJSON(n.c); fj.src = { kind: 'builtin', city: n.c.key, km: Math.round(n.km), errs }; this.weatherCache[ck] = fj; // not saved to localStorage
      this.toast('PVGIS وNASA POWER مش متاحين الآن: استعملت بيانات الطقس المدمجة لـ ' + n.c.key + ' (' + Math.round(n.km) + ' km)', 'bad'); return hit(fj); })()
      .finally(() => { this.wxPending = null; });
    this.wxPending = { k: ck, p }; return p;
  }
  wxNote() { const w = this.wxSrc; if (!w) return ''; if (w.kind === 'builtin') return '⚠ بيانات طقس مدمجة (معدل يوم لكل شهر من PVGIS-SARAH3 لمدينة ' + w.city + '، ' + w.km + ' km عن الموقع) لأن PVGIS وNASA POWER ما ردوا: ' + (w.errs || []).join(' · ') + '. الإنتاج السنوي ±1–3٪؛ أعد المحاكاة لما يرجع PVGIS.';
    if (w.kind === 'nasa') return (this.f.wxS === 'nasa' ? '' : '⚠ ') + 'بيانات NASA POWER (سنة نموذجية من ' + (w.years || []).length + ' سنين ساعية، شبكة ~50 km)' + (this.f.wxS === 'nasa' ? '' : ' لأن PVGIS ما رد') + '. أقل دقة من PVGIS: الإنتاج ممكن يختلف ±3–6٪.';
    if (w.kind === 'file') return 'بيانات طقس من ملف ' + (w.label || '') + ' (' + (w.name || '') + ')'; return ''; }
  site() { return { lat: this.num('lat'), lon: this.num('lon'), tz: this.num('tz'), albedo: this.num('alb') }; }
  tiltNow() { return this.getWeather().then(j => BS.tiltAdvice(this, PG.fromJSON(j, this.num('tz')).rows)); }
  optTilt() { this.out.optOut = 'جاري الحساب…'; this.emit(); this.getWeather().then(j => { const A = BS.tiltAdvice(this, PG.fromJSON(j, this.num('tz')).rows);
    this.out.optOut = 'الميل الأنسب على هالاتجاه: <b>' + A.rec.t + '°</b> (' + fmt(A.rec.yr, 0) + ' kWh/m² بالسنة، و' + fmt(A.rec.wm, 2) + ' باليوم بأضعف شهر). ' + (A.off ? 'النظام منفصل، فاخترناه على أضعف شهر: أقل ميل بيعطي 98٪ من أحسن شمس فيه.' : 'اخترناه على أكثر شمس بالسنة.');
    this.emit(); }).catch(e => { this.out.optOut = 'خطأ: ' + esc(e.message); this.emit(); }); }

  /* ---------- 6 run ---------- */
  status(t, ok) { this.out.status = t ? '<span style="color:' + (ok === false ? 'var(--bad)' : ok ? 'var(--ok)' : 'var(--mute)') + '">' + t + '</span>' : ''; this.emit(); }
  run() {
    if (this.num('tilt') == null || this.num('az') == null) { this.status('أدخل الميل والاتجاه بتبويب 2', false); return; }
    const c = this.sysCheck(); if (!c) { this.status('حدد تصميم المصفوفة بتبويب 4', false); return; }
    const bands = this.parseBands(this.f.bands || ''); if (!bands) { this.status('صيغة الشرائح غير صحيحة (تبويب 3)', false); return; }
    this.busy = true; this.status('جلب بيانات الطقس من PVGIS…');
    return this.getWeather().then(json => {
      this.status('محاكاة 8760 ساعة…');
      const W = PG.fromJSON(json, this.num('tz')), m = this.mod(), v = this.inv(), L = this.losses(), conv = C.fitConv(v.maxEff, v.euroEff); this.tiltA = BS.tiltAdvice(this, W.rows);
      const sim = C.simulate({ weather: W.rows, module: { Pmax: m.Pmax, gammaP: m.gammaP, eff: m.eff }, nModules: c.nModules, tilt: this.num('tilt'), azimuth: this.num('az'),
        convKW: c.kWac, converter: conv, site: this.site(), losses: L, lowIrrK: this.num('kIrr'), shade: this.shadeSim() });
      const b = this.bills(), sector = this.f.sector, mech = this.f.mech, shp = this.f.shape === 'auto' ? J.shapeFor(sector) : this.f.shape, z = this.emrcSize();
      const st = this.stype(); let load = null, crit = null, stor = null, over = 0, bill = null;
      if (this.cmode === 'loads') { const pf = this.dailyProfile(), pc = this.dailyProfile(true); load = W.rows.map(r => pf[Math.floor(r.hour) % 24]); crit = W.rows.map(r => pc[Math.floor(r.hour) % 24]); }
      else if (b.reduce((a, x) => a + x, 0) > 0) load = J.loadProfile(W.rows, b, shp);
      if (load) load.forEach(x => { if (x > c.kWac) over++; });
      if (st !== 'grid') { if (!load) throw new Error('أدخل الأحمال أو الفواتير (تبويب 3)');
        const nb = st === 'offgrid_nb', B = nb ? { n: 0, kWh: 1e-9, socMin: 0.1, chargeStop: 0.96, shedSOC: null, rte: 1, pKW: 0, V: 0 } : this.bank(),
          lim = (!nb && v.bImax && B.V < 100) ? v.bImax * B.V / 1000 : Infinity, pB = nb ? 1e-12 : Math.min(B.pKW, lim);
        stor = C.simulateStorage({ pdc: sim.hourly.map(h => h.pdc), load, critical: crit, months: W.rows.map(r => r.month), kWac: c.kWac, converter: conv,
          battery: { kWh: B.kWh, socMin: B.socMin, chargeStop: B.chargeStop, shedSOC: B.shedSOC, rte: B.rte, maxChargeKW: pB, maxDischargeKW: pB }, mode: nb ? 'offgrid' : st, exportAllowed: mech !== 'zero', acLimit: true, pvMaxKW: (v.Pdc || v.Pac * 1.3) * (this.num('nInv') || 1) });
        stor.bank = B; stor.pB = pB; stor.nb = nb; }
      if (st === 'grid' && load) bill = J.netValueYear({ rows: W.rows, pvKWh: sim.hourly.map(h => h.eout), loadKWh: load, sector, bands, buyback: this.num('bb'), gridFee: this.num('fee'), kWac: c.kWac, mech });
      let bbH = this.num('bb'); if (st === 'hybrid' && this.f.regime === 'draft26') { const share = stor.bank.kWh / Math.max(1, sim.year.eOut / 365); bbH = J.buybackFor(sector, 'draft26', share); this.set('bb', bbH); }
      if (st === 'hybrid') bill = J.netValueYear({ rows: W.rows, pvKWh: Array.from(stor.exp), loadKWh: Array.from(stor.imp), baseLoadKWh: load, sector, bands, buyback: bbH, gridFee: this.num('fee'), kWac: c.kWac, mech: mech === 'sellAll' ? 'netOn' : mech });
      this.report({ sim, c, m, v, L, conv, W, bill, z, mech, sector, shp, stor, st, over });
      this.toast('المحاكاة خلصت ✓ ' + fmt(sim.year.eOut / 1000, 2) + ' MWh/سنة', 'ok'); this.status((this.wxSrc && (this.wxSrc.kind === 'builtin' || (this.wxSrc.kind === 'nasa' && this.f.wxS !== 'nasa')) ? '⚠ ' : '') + 'تم ✓ — ' + W.meta.radDb + ' + ' + W.meta.meteoDb + ' (' + W.meta.years.join('–') + ')', true);
    }).catch(e => { this.status('خطأ: ' + esc(e.message) + ' — جرّب تحميل ملف PVGIS يدوياً بتبويب 1', false); })
      .then(() => { this.busy = false; this.emit(); });
  }
  report(R) {
    const s = R.sim, y = s.year, c = R.c, L = R.L; let h = '';
    h += '<div class="rep-h"><h1 style="margin:0;font-size:20px">Sanam PV Design Tool — تقرير المحاكاة</h1><div>' + esc(this.f.pname) + (this.f.client ? ' · ' + esc(this.f.client) : '') + ' · ' + new Date().toLocaleDateString('en-GB') + '</div></div>';
    if (R.stor && (R.st === 'offgrid' || R.st === 'offgrid_nb')) { const TY = R.stor.year, prSA = TY.eUser / (y.globInc * s.kWp);
      h += '<div class="kpis">' + kpi('الطاقة المستخدمة فعلياً (E_User)', fmt(TY.eUser / 1000, 2) + ' MWh/yr') + kpi('الإنتاج النوعي المفيد', fmt(TY.eUser / s.kWp, 0) + ' kWh/kWp/yr') + kpi('PR (منفصل، على المستخدم)', fmt(prSA * 100, 1) + ' %') +
        kpi('نسبة التغطية الشمسية', fmt(TY.solFrac * 100, 1) + ' %') + kpi('فائض ضايع (E_Unused)', fmt(TY.eUnused, 0) + ' kWh · ' + fmt(TY.eUnused / Math.max(1, TY.eAvail) * 100, 0) + '%') + kpi('قدرة النظام', fmt(c.kWp, 2) + ' kWp / ' + fmt(c.kWac, 2) + ' kWac') + '</div>' +
        '<div class="mute">بالنظام المنفصل، الإنتاج الممكن من الانفيرتر ' + fmt(y.eOut, 0) + ' kWh/سنة (' + fmt(y.eOut / s.kWp, 0) + ' kWh/kWp، PR ' + fmt(y.norm.PR * 100, 1) + '٪)، بس اللي بينستهلك فعلاً ' + fmt(TY.eUser, 0) + ' kWh. الباقي بيضيع لأنه ما في شبكة تاخده والبطارية مليانة. هاد طبيعي للمنفصل لأنه محجّم على أسوأ شهر. PR هون بتعريف PVsyst للأنظمة المنفصلة (على الطاقة المستخدمة).</div>'; }
    else h += '<div class="kpis">' + kpi('الطاقة المنتجة (E_Grid)', fmt(y.eOut / 1000, 2) + ' MWh/yr') + kpi('الإنتاج النوعي', fmt(y.eOut / s.kWp, 0) + ' kWh/kWp/yr') + kpi('Performance Ratio', fmt(y.norm.PR * 100, 2) + ' %') +
      kpi('قدرة النظام', fmt(c.kWp, 2) + ' kWp / ' + fmt(c.kWac, 2) + ' kWac') + (R.bill ? kpi('التوفير السنوي', fmt(R.bill.year.saving, 0) + ' JD') : '') + '</div>';
    h += '<div class="card diag-card"><h2>شكل النظام <small>Single-line diagram</small></h2>' + this.diagram(c) + '</div>';
    h += '<div class="grid"><div class="card"><h2>ملخص المشروع <small>Project summary</small></h2><table>' +
      tr('الموقع', esc(this.optLabel('city')) + ' — <span dir="ltr">' + this.num('lat') + '°N, ' + this.num('lon') + '°E, UTC+' + this.num('tz') + '</span>') +
      tr('بيانات الطقس', (this.wxNote() ? this.wxNote() + ' — ' : 'PVGIS 5.3 TMY — ') + R.W.meta.radDb + ' + ' + R.W.meta.meteoDb + ' ' + R.W.meta.years.join('–') + ' (offset ' + fmt(R.W.meta.offset, 3) + ' h)') +
      tr('Albedo', this.num('alb')) + tr('Transposition', 'Perez, circumsolar separate') + tr('الاتجاه', 'Tilt ' + this.num('tilt') + '° / Azimuth ' + this.num('az') + '°') +
      tr('حرارة التصميم', 'Voc: ' + this.num('tMin') + '°C · Vmpp max: ' + this.num('tWin') + '°C · Vmpp min: ' + this.num('tSum') + '°C') + '</table></div>';
    h += '<div class="card"><h2>خصائص النظام <small>System information</small></h2><table>' +
      tr('اللوح', esc(this.optLabel('modP')) + ' — ' + R.m.Pmax + ' Wp, η ' + fmt(R.m.eff * 100, 2) + '%') +
      tr('عدد الألواح', c.nModules + ' = ' + this.num('ns') + ' بالسلسلة × ' + this.num('nstr') + ' strings × ' + this.num('nInv') + ' انفيرتر') +
      tr('قدرة المصفوفة', fmt(c.kWp, 2) + ' kWp · ' + fmt(c.area, 1) + ' m²') +
      tr('الانفيرتر', this.num('nInv') + ' × ' + esc(this.optLabel('invP')) + ' — ' + R.v.Pac + ' kWac, ' + R.v.nMPPT + ' MPPT') +
      tr('Pnom ratio', fmt(c.kWp / c.kWac, 2)) + tr('كفاءة الانفيرتر', 'Max ' + fmt(R.v.maxEff * 100, 1) + '% / EURO ' + fmt(R.v.euroEff * 100, 1) + '% ← ' + esc(R.conv.src)) +
      tr('Array losses', 'Soiling ' + fmt(L.soiling * 100, 2) + '% · Uc ' + L.Uc + ' Uv ' + L.Uv + ' · LID ' + fmt(L.LID * 100, 2) + '% · Quality ' + fmt(L.quality * 100, 2) + '% · Mismatch ' + fmt(L.mismatch * 100, 2) + '% · Ohmic ' + fmt(L.ohmicSTC * 100, 2) + '% @STC') + '</table></div></div>';
    h += '<div class="card"><h2>شروط الـ Strings</h2><table><thead><tr><th>الشرط</th><th class="n">القيمة</th><th>الحد</th><th></th></tr></thead><tbody>';
    c.rows.forEach(r => { h += '<tr><td>' + esc(r.k) + '</td><td class="n">' + fmt(r.v, 1) + '</td><td dir="ltr" style="text-align:right">' + esc(r.lim) + '</td><td class="' + (r.warn ? '' : r.ok ? 'okc' : 'bad') + '">' + (r.warn ? '⚠ ' + esc(r.warn) : r.ok ? '✓' : '✗') + '</td></tr>'; });
    h += '</tbody></table></div>';
    h += '<div class="card"><h2>النتائج الرئيسية <small>Balances and main results</small></h2><table><thead><tr><th></th><th class="n">GlobHor<br>kWh/m²</th><th class="n">DiffHor<br>kWh/m²</th><th class="n">T_Amb<br>°C</th><th class="n">GlobInc<br>kWh/m²</th><th class="n">GlobEff<br>kWh/m²</th><th class="n">EArray<br>kWh</th><th class="n">E_Grid<br>kWh</th><th class="n">PR</th></tr></thead><tbody>';
    s.monthly.forEach((m, i) => { h += '<tr><td>' + MON[i] + '</td><td class="n">' + fmt(m.globHor) + '</td><td class="n">' + fmt(m.diffHor) + '</td><td class="n">' + fmt(m.tAmb, 2) + '</td><td class="n">' + fmt(m.globInc) + '</td><td class="n">' + fmt(m.globEff) + '</td><td class="n">' + fmt(m.eArray, 0) + '</td><td class="n">' + fmt(m.eOut, 0) + '</td><td class="n">' + fmt(m.norm.PR, 3) + '</td></tr>'; });
    h += '<tr><th>السنة</th><th class="n">' + fmt(y.globHor) + '</th><th class="n">' + fmt(y.diffHor) + '</th><th class="n">' + fmt(y.tAmb, 2) + '</th><th class="n">' + fmt(y.globInc) + '</th><th class="n">' + fmt(y.globEff) + '</th><th class="n">' + fmt(y.eArray, 0) + '</th><th class="n">' + fmt(y.eOut, 0) + '</th><th class="n">' + fmt(y.norm.PR, 3) + '</th></tr></tbody></table>' +
      '<div class="mute">نفس تعاريف PVsyst: GlobEff بعد IAM والغبار، وEArray طاقة المصفوفة على MPP، وE_Grid الطاقة بعد الانفيرتر، وPR = Yf / Yr.</div></div>';
    h += '<div class="grid"><div class="card"><h2>الإنتاج المعياري <small>Normalized productions (per kWp)</small></h2><canvas id="cN" width="640" height="260" dir="ltr"></canvas>' +
      '<div class="mute">Yf = ' + fmt(y.norm.Yf, 2) + ' · Ls (system) = ' + fmt(y.norm.Ls, 2) + ' · Lc (array) = ' + fmt(y.norm.Lc, 2) + ' kWh/kWp/day</div></div>';
    h += '<div class="card"><h2>Performance Ratio</h2><canvas id="cP" width="640" height="260" dir="ltr"></canvas></div></div>';
    h += '<div class="card"><h2>مخطط الخسائر <small>Loss diagram over the whole year</small></h2>' + lossDiagram(s, c) + '</div>';
    if (R.stor && R.stor.nb) { const TY = R.stor.year;
      h += '<div class="card"><h2>النظام المنفصل بدون بطاريات <small>Stand-alone, PV direct — no storage</small></h2>';
      h += '<div class="kpis">' + kpi('نسبة التغطية الشمسية (SolFrac)', fmt(TY.solFrac * 100, 1) + ' %') + kpi('E_Load', fmt(TY.eLoad, 0) + ' kWh') + kpi('E_User من الشمس مباشرة', fmt(TY.eUser, 0) + ' kWh') +
        kpi('E_Miss (نقص)', fmt(TY.eMiss, 0) + ' kWh · ' + TY.hMiss + ' ساعة') + kpi('E_Unused (فائض ضايع)', fmt(TY.eUnused, 0) + ' kWh') + '</div>';
      h += '<div class="nobat">🔋 البطاريات غير محسوبة بهذا التقرير: النظام بدون تخزين. كل حمل خارج ساعات الشمس، أو أكبر من إنتاج الألواح بنفس الساعة، بيطلع ضمن E_Miss.' + (R.over ? ' <b class="bad">في ' + R.over + ' ساعة الحمل أعلى من قدرة الانفيرتر ' + fmt(c.kWac, 1) + ' kW.</b>' : '') + '</div>';
      h += '<table><thead><tr><th></th><th class="n">E_Avail</th><th class="n">E_Load</th><th class="n">E_User</th><th class="n">E_Miss</th><th class="n">E_Unused</th><th class="n">SolFrac</th></tr></thead><tbody>';
      R.stor.monthly.forEach((m, i) => { h += '<tr><td>' + MON[i] + '</td><td class="n">' + fmt(m.eAvail, 0) + '</td><td class="n">' + fmt(m.eLoad, 0) + '</td><td class="n">' + fmt(m.eUser, 0) + '</td><td class="n">' + fmt(m.eMiss, 0) + '</td><td class="n">' + fmt(m.eUnused, 0) + '</td><td class="n">' + fmt(m.solFrac * 100, 1) + '%</td></tr>'; });
      h += '<tr><th>السنة</th><th class="n">' + fmt(TY.eAvail, 0) + '</th><th class="n">' + fmt(TY.eLoad, 0) + '</th><th class="n">' + fmt(TY.eUser, 0) + '</th><th class="n">' + fmt(TY.eMiss, 0) + '</th><th class="n">' + fmt(TY.eUnused, 0) + '</th><th class="n">' + fmt(TY.solFrac * 100, 1) + '%</th></tr></tbody></table></div>'; }
    else if (R.stor) { const T = R.stor, TY = T.year, BK = T.bank, isOff = R.st === 'offgrid';
      h += '<div class="card"><h2>' + (isOff ? 'النظام المنفصل والبطاريات <small>Stand-alone system — PVsyst balances</small>' : 'الهجين والبطاريات <small>Grid + storage</small>') + '</h2>';
      h += '<div class="kpis">' + kpi('نسبة التغطية الشمسية (SolFrac)', fmt(TY.solFrac * 100, 1) + ' %') + kpi('E_Load', fmt(TY.eLoad, 0) + ' kWh') + kpi('E_User من الشمس والبطارية', fmt(TY.eUser, 0) + ' kWh') +
        (isOff ? kpi('E_Miss (نقص)', fmt(TY.eMiss, 0) + ' kWh · ' + TY.hMiss + ' ساعة') + kpi('أحمال مفصولة (غير حرجة)', fmt(TY.eShed, 0) + ' kWh') + kpi('E_Unused (فائض ضايع)', fmt(TY.eUnused, 0) + ' kWh')
          : kpi('استجرار من الشبكة', fmt(TY.eImport, 0) + ' kWh') + kpi('تصدير للشبكة', fmt(TY.eExport, 0) + ' kWh') + kpi('فائض منقطع', fmt(TY.eUnused, 0) + ' kWh')) +
        kpi('البطاريات: صافي / اسمي', fmt(BK.kWh * (BK.chargeStop - BK.socMin), 1) + ' / ' + fmt(BK.kWh, 1) + ' kWh') + kpi('دورات البطارية/سنة', fmt(TY.cycles, 0)) + '</div>';
      h += '<div class="mute">البنك: ' + BK.n + ' وحدة = ' + fmt(BK.kWh, 2) + ' kWh، SOC بين ' + fmt(BK.socMin * 100, 0) + '٪ و' + fmt(BK.chargeStop * 100, 0) + '٪، كفاءة الشحن والتفريغ ' + fmt(BK.rte * 100, 0) + '٪، وحد القدرة ' + fmt(T.pB, 1) + ' kW. الأحمال غير الحرجة بتنفصل تحت SOC ' + fmt(BK.shedSOC * 100, 0) + '٪.' + (R.over ? ' <b class="bad">في ' + R.over + ' ساعة الحمل أعلى من قدرة الانفيرتر ' + fmt(c.kWac, 1) + ' kW.</b>' : '') + '</div>';
      h += '<table><thead><tr><th></th><th class="n">E_Avail</th><th class="n">E_Load</th><th class="n">E_User</th>' + (isOff ? '<th class="n">E_Miss</th><th class="n">مفصول</th><th class="n">E_Unused</th>' : '<th class="n">من الشبكة</th><th class="n">للشبكة</th><th class="n">منقطع</th>') + '<th class="n">شحن</th><th class="n">تفريغ</th><th class="n">SOC أدنى</th><th class="n">SolFrac</th></tr></thead><tbody>';
      T.monthly.forEach((m, i) => { h += '<tr><td>' + MON[i] + '</td><td class="n">' + fmt(m.eAvail, 0) + '</td><td class="n">' + fmt(m.eLoad, 0) + '</td><td class="n">' + fmt(m.eUser, 0) + '</td>' +
        (isOff ? '<td class="n">' + fmt(m.eMiss, 0) + '</td><td class="n">' + fmt(m.eShed, 0) + '</td><td class="n">' + fmt(m.eUnused, 0) + '</td>' : '<td class="n">' + fmt(m.eImport, 0) + '</td><td class="n">' + fmt(m.eExport, 0) + '</td><td class="n">' + fmt(m.eUnused, 0) + '</td>') +
        '<td class="n">' + fmt(m.eBatIn, 0) + '</td><td class="n">' + fmt(m.eBatOut, 0) + '</td><td class="n">' + fmt(m.socMin * 100, 0) + '%</td><td class="n">' + fmt(m.solFrac * 100, 1) + '%</td></tr>'; });
      h += '<tr><th>السنة</th><th class="n">' + fmt(TY.eAvail, 0) + '</th><th class="n">' + fmt(TY.eLoad, 0) + '</th><th class="n">' + fmt(TY.eUser, 0) + '</th>' + (isOff ? '<th class="n">' + fmt(TY.eMiss, 0) + '</th><th class="n">' + fmt(TY.eShed, 0) + '</th><th class="n">' + fmt(TY.eUnused, 0) + '</th>' : '<th class="n">' + fmt(TY.eImport, 0) + '</th><th class="n">' + fmt(TY.eExport, 0) + '</th><th class="n">' + fmt(TY.eUnused, 0) + '</th>') +
        '<th class="n">' + fmt(TY.eBatIn, 0) + '</th><th class="n">' + fmt(TY.eBatOut, 0) + '</th><th></th><th class="n">' + fmt(TY.solFrac * 100, 1) + '%</th></tr></tbody></table>';
      if (isOff) { const wr = (TY.eUnused + TY.eClip) / Math.max(1, TY.eAvail + TY.eClip); h += '<div class="' + (wr > 0.1 ? 'warn' : 'mute') + '">الإنتاج اللي ما انستعمل: فائض ضايع ' + fmt(TY.eUnused, 0) + ' kWh + قص الانفيرتر (Clipping) ' + fmt(TY.eClip, 0) + ' kWh = ' + fmt(wr * 100, 0) + '٪. الأحمال من الألواح مباشرة ' + fmt(TY.eDirect / Math.max(1, TY.eLoad) * 100, 0) + '٪، وحمل فوق قدرة الانفيرتر ' + fmt(TY.eOverAC, 0) + ' kWh.' + (wr > 0.1 ? ' في فائض كبير: جرّب "تحسين التكلفة" بتبويب النظام لتصغير الانفيرتر والبطاريات.' : '') + '</div>'; }
      h += '<canvas id="cS" width="1200" height="200" dir="ltr"></canvas><div class="mute">SOC اليومي (أدنى وأعلى) على مدار السنة. خسائر البطارية ' + fmt(TY.lBat, 0) + ' kWh، وخسائر الانفيرتر ' + fmt(TY.lInv, 0) + ' kWh. ' + (isOff ? 'بالنظام المنفصل، عمود E_Grid بجدول النتائج الرئيسية هو اللي ممكن يطلع من الانفيرتر لو انستهلك كله. الطاقة المستخدمة فعلياً هي E_User.' : '') + '</div></div>'; }
    h += this.billCard(R);
    if (R.bill) { const B = R.bill, Y = B.year;
      h += '<div class="card"><h2>الفاتورة الشهرية — ' + esc(J.MECH[R.mech].ar) + ' <small>' + esc(J.TARIFF[R.sector].ar) + '</small></h2>';
      if (R.z && R.z.warnings.length) h += '<div class="warn">⚠ ' + R.z.warnings.map(esc).join('<br>⚠ ') + '</div>';
      if (R.sector === 'dom_sub') h += '<div class="info">مالكو أنظمة الطاقة المتجددة المنزلية بيتحولوا عادةً للتعرفة غير المدعومة (هيكلة 2022). تأكد من الشركة الموزعة.</div>';
      h += '<table><thead><tr><th>الشهر</th><th class="n">استهلاك</th><th class="n">إنتاج</th><th class="n">استهلاك ذاتي</th><th class="n">مستجر ف1/ف2/ف3</th><th class="n">مصدّر ف1/ف2/ف3</th><th class="n">قبل JD</th><th class="n">طاقة JD</th><th class="n">فائض JD</th><th class="n">مدوّر</th><th class="n">بدل شبكة</th><th class="n">المستحق JD</th></tr></thead><tbody>';
      B.months.forEach((r, i) => { h += '<tr><td>' + MON[i] + '</td><td class="n">' + fmt(r.load, 0) + '</td><td class="n">' + fmt(r.pv, 0) + '</td><td class="n">' + fmt(r.selfUse / Math.max(1, r.pv) * 100, 0) + '%</td><td class="n">' + r.imp.map(x => fmt(x, 0)).join('/') + '</td><td class="n">' + r.exp.map(x => fmt(x, 0)).join('/') + '</td><td class="n">' + fmt(r.before, 1) + '</td><td class="n">' + fmt(r.charge, 1) + '</td><td class="n">' + fmt(r.credit, 1) + '</td><td class="n">' + fmt(r.carryIn, 1) + '</td><td class="n">' + fmt(r.gridFee, 1) + '</td><td class="n"><b>' + fmt(r.pay, 1) + '</b></td></tr>'; });
      h += '<tr><th>السنة</th><th class="n">' + fmt(Y.load, 0) + '</th><th class="n">' + fmt(Y.pv, 0) + '</th><th class="n">' + fmt(Y.selfUse / Y.pv * 100, 0) + '%</th><th></th><th></th><th class="n">' + fmt(Y.before, 0) + '</th><th></th><th class="n">' + fmt(Y.credit, 0) + '</th><th></th><th class="n">' + fmt(Y.gridFee, 0) + '</th><th class="n">' + fmt(Y.pay, 0) + '</th></tr></tbody></table>' +
        '<div class="mute">' + (R.mech === 'zero' ? 'التصدير الصفري: ما في تصدير، فعمود المصدّر والفائض والمدوّر صفر، وسعر شراء الفائض ما بيدخل بالحساب. اللي ما بتستهلكه بنفس اللحظة بيتقص. بدل الشبكة (' + fmt(B.fee, 1) + ' JD/ك.و AC/شهر) بينطبق لأن المادة 9/أ بتستثني تصدير الكل بس.' : R.mech === 'sellAll' ? 'تصدير الكل: كل الإنتاج بينباع بسعر ' + B.buyback + ' فلس وكل الاستهلاك بينشرى بالتعرفة، وما في بدل شبكة (م9/أ).' : 'الفترات: ف1 05–17، ف2 17–23، ف3 23–05 (' + esc(J.PERIODS.src) + '). بكل فترة الفائض بيترصّد بسعر ' + B.buyback + ' فلس، والصافي المستجر بيتحاسب على التعرفة. الرصيد بالدينار بيتدوّر وبيتصفّر آخر السنة (دليل الهيئة م10). الفائض ما بيغطي بدل الشبكة (' + fmt(B.fee, 1) + ' JD/ك.و/شهر).') + (B.wheel ? ' صافي القيمة خارج الموقع: كل إنتاج الألواح بينتقل على الشبكة لعدادك، فبينخصم منه فاقد ' + fmt(B.wheel.loss * 100, 1) + '٪ وبتدفع ' + B.wheel.fils + ' فلس/ك.و.س بدل نقل (' + fmt(Y.wheel, 0) + ' JD بالسنة، داخل عمود بدل الشبكة)، وما في استهلاك ذاتي (' + esc(J.WHEEL.src) + ').' : '') + ' شكل الحمل: ' + esc(R.shp) + '، وهو افتراضي.</div></div>'; }
    if (this.lastE) h += '<div class="card"><h2>الكوابل والحمايات <small>Cables & protections</small></h2><div class="sldw">' + this.sldFull() + '</div>' + this.elecTables() + '</div>';
    h += this.utilReport() + this.roofReport() + this.costCard(R) + this.priceCard(c);
    this.out.rep = BS.tiltHTML(this.tiltA) + h; this.lastR = R; this.repData = { sim: s, soc: R.stor && !R.stor.nb ? R.stor.soc : null, id: Math.random() };
  }
  /* 💡 client card: monthly bill before / after (+ installment), lib/billcard.js */
  billGet(k) { const v = this.f[k]; return v != null && v !== '' ? v : BDEF[k]; }
  billX(R) { R = R || this.lastR; if (!R || !R.bill) return null; let price = 0; try { const Q = buildQuote(this); price = Q && Q.total || 0; } catch (e) { }
    return billCompare(R, k => this.billGet(k), price); }
  billCard(R) { try { return billHTML(this.billX(R), { st: R.st }); } catch (e) { return ''; } }
  drawCharts() { if (!this.repData) return; drawNorm(this.repData.sim); drawPR(this.repData.sim); if (this.repData.soc) drawSOC(this.repData.soc); }
  bestPrice(kind, id) { const ps = this.DB.prices.filter(p => p.item_kind === kind && p.item_id === id); if (!ps.length) return null;
    ps.sort((a, b) => a.price_jod - b.price_jod); const p = ps[0], sp = this.DB.suppliers.filter(x => x.id === p.supplier_id)[0]; return { p, sup: sp ? sp.name : '—' }; }
  /* cables + protections (lib/engine/elec.js); with eAuto the DC/AC ohmic losses follow the cable sizing */
  cablePrice(kind, A, cores) { const r = (this.DB.cables || []).filter(x => x.kind === kind && +x.size_mm2 === +A && (kind !== 'ac' || +x.cores === +cores) && x.price_jod_m != null)[0];
    return r ? +r.price_jod_m : Math.round((0.075 * A * (cores || 1) + (kind === 'ac' ? 0.3 : kind === 'battery' ? 0.25 : kind === 'earth' ? 0.08 : 0.15)) * 100) / 100; }
  /* protection device price from the DB: smallest rating that fits (In, poles, breaking capacity, voltage), then the cheapest */
  protPrice(kind, In, poles, x) { x = x || {}; const vNum = t => { const m = String(t || '').match(/\d+(\.\d+)?/); return m ? +m[0] : null; };
    const rs = (this.DB.protections || []).filter(r => r.kind === kind && r.price_jod != null && (!In || r.rated_a == null || +r.rated_a >= In - 1e-9) && (!poles || r.poles == null || +r.poles >= poles - (/^(MCB|MCCB|ACB)$/.test(kind) && poles > 2 ? 1 : 0))
      && (!x.icu || r.icu_ka == null || +r.icu_ka >= x.icu) && (!x.V || vNum(r.voltage) == null || vNum(r.voltage) >= x.V - 1e-9));
    if (!rs.length) return null; rs.sort((a, b) => (+a.rated_a || 0) - (+b.rated_a || 0) || (+a.poles || 0) - (+b.poles || 0) || a.price_jod - b.price_jod || (b.verified ? 1 : 0) - (a.verified ? 1 : 0));
    const r = rs[0], sp = (this.DB.suppliers || []).find(z => z.id === r.supplier_id);
    return { jd: +r.price_jod, model: [r.brand, r.model].filter(Boolean).join(' '), sup: sp ? sp.name.split(' — ')[0] : 'تقدير سوق', verified: !!r.verified }; }
  /* cheapest inverter spot on the roof: weighted median (Manhattan) of the string centres (one DC pair each) and the cable drop (the AC run, weight = AC/DC price per m) */
  invBest(Y, ns, drop) { if (!Y || !Y.n || !drop || !ns) return null; const rt = EL.routes(Y, RF.toW, drop, ns, 0); if (!rt || !rt.length) return null;
    const pD = this.cablePrice('dc_pv', 6, 2) || 1, pA = this.cablePrice('ac', 10, 4) || 2, wA = Math.max(1, Math.min(8, pA / pD)), pts = rt.map(r => [r.c, 1]).concat([[drop, wA]]);
    const med = k => { const q = pts.slice().sort((a, b) => a[0][k] - b[0][k]), W = q.reduce((a, x) => a + x[1], 0); let acc = 0; for (const x of q) { acc += x[1]; if (acc >= W / 2) return x[0][k]; } return q[q.length - 1][0][k]; };
    let p = [med(0), med(1)]; const R = this.roof(); if (R && !RF.inside(R.pts, p[0], p[1])) p = rt.map(r => r.c).sort((a, b) => Math.hypot(a[0] - p[0], a[1] - p[1]) - Math.hypot(b[0] - p[0], b[1] - p[1]))[0];
    return [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]; }
  /* 🏠⚡ the electrical room from where the loads are: inside the building on the ground floor (rooftop), or on the ground next to the loads (ground mount).
     Distances run along the building's walls (Manhattan in the frame of the roof's first edge). Returns null until the loads are placed on the drawing. */
  /* 🏠⚡ the electrical room and the loads (main board), placed by themselves where the cables cost least, and draggable (lay.loadPos / lay.roomPos).
     Loads not placed: on the ground floor by the building's wall nearest the array (ground mount: just outside the site, on the side nearest the array).
     Room not placed: every spot where the 3 × 2.5 m room fits is tried, on every floor of the building (or outside the array, ground mount), and the one with the
     cheapest DC (2 runs per string × its length × JD/m) + AC (one run per inverter) wins. On the roof only when you pick «السطح» (lay.roomFl = 'roof'):
     the auto choice stays indoors (heat on the inverters, batteries indoors), and the saving a roof room would bring is shown.
     Distances run along the building's walls (Manhattan in the frame of the roof's first edge). Utility plants keep their own layout (loads only when placed). */
  elecGeo(R, Y) { if (!R || !R.pts || R.pts.length < 3 || !R.lay) return null; if (!R.lay.loadPos && this.utilOn(R)) return null;
    const ns = this.num('ns') || 1, nInv = this.num('nInv') || 1, key = JSON.stringify([R.pts, R.lay.loadPos, R.lay.roomPos, R.lay.loadFl, R.lay.roomFl, R.lay.dbPos, R.hb, R.floors, this.f.mount, Y ? Y.n : 0, Y && Y.tables ? Y.tables.length : 0, R.lay.shift, ns, nInv, this.hasBat() ? 1 : 0]);
    if (this.EGC && this.EGC.k === key && this.EGC.Y === Y) return this.EGC.v; const v = this.elecGeo0(R, Y, ns, nInv); this.EGC = { k: key, Y, v }; return v; } // Y is a new object whenever the module layout changes (roofLayout cache)
  elecGeo0(R, Y, ns, nInv) {
    const P = R.pts, gr = this.f.mount === 'ground', hb = gr ? 0 : (+R.hb > 0 ? +R.hb : 3), a = Math.atan2(P[1][1] - P[0][1], P[1][0] - P[0][0]), ca = Math.cos(a), sa = Math.sin(a);
    const man = (p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1]; return Math.abs(dx * ca + dy * sa) + Math.abs(-dx * sa + dy * ca); };
    const cen = P.reduce((q, p) => [q[0] + p[0] / P.length, q[1] + p[1] / P.length], [0, 0]), w = 3, l = 2.5, r2 = x => Math.round(x * 100) / 100;
    const corners = c => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [c[0] + (i * w / 2) * ca - (j * l / 2) * sa, c[1] + (i * w / 2) * sa + (j * l / 2) * ca]);
    const fits = c => corners(c).every(q => RF.inside(P, q[0], q[1]));
    const near = (p, list) => { let best = null, bd = 1e9; for (let i = 0; i < list.length; i++) { const A = list[i], B = list[(i + 1) % list.length], dx = B[0] - A[0], dy = B[1] - A[1], t = Math.max(0, Math.min(1, ((p[0] - A[0]) * dx + (p[1] - A[1]) * dy) / (dx * dx + dy * dy || 1))), q = [A[0] + t * dx, A[1] + t * dy], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = q; } } return best; };
    /* the strings (their centres) and every module: the DC side of the cost, and where a room on the roof may not stand */
    const rt = Y && Y.n ? EL.routes(Y, RF.toW, cen, ns, 0) : null, src = rt && rt.length ? rt.map(r => r.c) : [cen], nS = rt && rt.length ? rt.length : Math.max(1, (this.num('nstr') || 1) * nInv);
    const mods = []; if (Y && Y.n) { const g = (Y.S - Y.nr * Y.mS) / Math.max(1, Y.nr - 1), cb = Math.cos(Y.b); Y.tables.forEach(t => t.mods.forEach(m => { const q = m.j * (Y.mS + (Y.nr > 1 ? g : 0)) * cb + Y.mS * cb / 2; mods.push(RF.toW(Y.F, (m.u0 + m.u1) / 2, t.vF - q)); })); }
    const sc = src.reduce((q, p) => [q[0] + p[0] / src.length, q[1] + p[1] / src.length], [0, 0]);
    /* the loads: placed, or by the wall nearest the array */
    let L = R.lay.loadPos, lAuto = !L;
    if (!L) { const q = near(sc, P), d = Math.hypot(q[0] - cen[0], q[1] - cen[1]) || 1, u = [(q[0] - cen[0]) / d, (q[1] - cen[1]) / d]; L = gr ? [q[0] + u[0] * 4, q[1] + u[1] * 4] : [q[0] - u[0] * 0.6, q[1] - u[1] * 0.6]; if (!gr && !RF.inside(P, L[0], L[1])) L = q.slice(); L = [r2(L[0]), r2(L[1])]; }
    const fl = gr ? 0 : Math.max(1, Math.round(+R.floors > 0 ? +R.floors : hb / 3.2)), fh = gr ? 3.2 : hb / fl, clampF = (x, mx) => Math.max(0, Math.min(mx, Math.round(+x || 0)));
    const lF = clampF(R.lay.loadFl, gr ? 30 : fl - 1), ly = lF * fh, bat = this.hasBat();
    const pD = 2 * (this.cablePrice('dc_pv', 6, 1) || 1), pA = this.cablePrice('ac', 16, this.f.iPh === '3ph' ? 5 : 3) || 3;
    /* the cable cost of a room at c on floor f ('roof' = on the roof): DC from every string + AC from every inverter */
    const lens = (c, f) => { const top = f === 'roof', ry = top ? hb : f * fh, d = R.lay.dbPos || near(top ? L : c, P); // room on the roof: the AC goes down at the edge over the loads
      let dc = 0; for (const s of src) dc += top ? man(s, c) + 2 : man(s, d) + (gr ? 0 : hb - ry) + man(d, c) + 2; if (!rt) dc *= nS;
      const ac = top ? man(c, d) + (hb - ly) + man(d, L) + 2 : gr ? man(c, L) + ly + 2 : man(c, L) + Math.abs(ly - ry) + 2;
      return { dc: dc / nS, ac, cost: dc * pD + ac * pA * nInv }; };
    const okAt = (c, f) => gr ? !RF.inside(P, c[0], c[1]) && corners(c).every(q => !RF.inside(P, q[0], q[1])) : fits(c) && (f !== 'roof' || !mods.some(q => { const dx = q[0] - c[0], dy = q[1] - c[1]; return Math.abs(dx * ca + dy * sa) < w / 2 + 1.3 && Math.abs(-dx * sa + dy * ca) < l / 2 + 1.3; })); // on the roof: clear of every module (≥ 0.2 m past its half-length)
    const xs = P.map(p => p[0]), ys = P.map(p => p[1]), mg = gr ? 8 : 0, x0 = Math.min(...xs) - mg, x1 = Math.max(...xs) + mg, y0 = Math.min(...ys) - mg, y1 = Math.max(...ys) + mg, st = Math.max(0.5, Math.max(x1 - x0, y1 - y0) / 28);
    const search = fs => { let best = null; for (const f of fs) for (let x = x0; x <= x1 + 1e-9; x += st) for (let y = y0; y <= y1 + 1e-9; y += st) { const c = [x, y]; if (!okAt(c, f)) continue; const z = lens(c, f); if (!best || z.cost < best.z.cost - 1e-6) best = { c, f, z }; } return best; };
    const rf0 = R.lay.roomFl, fMan = rf0 === 'roof' ? 'roof' : rf0 != null && rf0 !== '' ? clampF(rf0, fl - 1) : null, fAuto = fMan == null;
    const indoor = gr ? [0] : Array.from({ length: fl }, (_, i) => i);
    let c = R.lay.roomPos ? R.lay.roomPos.slice() : null, auto = !c, rF = fAuto ? (gr ? 0 : lF) : fMan, best = null, roofAlt = null;
    let roofNoFit = false;
    if (!c) { best = search(fAuto ? indoor : [fMan]); if (!best && fMan === 'roof') { roofNoFit = true; best = search(indoor); } if (best) { c = best.c; rF = best.f; } } // the roof is full of modules: no clear footprint up there, so the room stays indoors (and says so)
    else if (rF === 'roof' && !okAt(c, 'roof')) { roofNoFit = true; const b2 = search(['roof']); if (b2) { c = b2.c; auto = true; } else { rF = lF; } } // dragged onto the modules: the cheapest clear spot on the roof, else indoors
    else if (fAuto && !gr) { let bf = rF, bz = null; for (const f of indoor) { const z = lens(c, f); if (!bz || z.cost < bz.cost) { bz = z; bf = f; } } rF = bf; } // placed by hand, floor auto: the cheapest floor under it
    if (!c && rF === 'roof') { roofNoFit = true; rF = gr ? 0 : lF; }
    if (!c) { // nowhere fits: the old rule (next to the loads)
      if (!gr) { c = cen.slice(); } else { const d = Math.hypot(cen[0] - L[0], cen[1] - L[1]) || 1; c = [L[0] + (cen[0] - L[0]) / d * 3, L[1] + (cen[1] - L[1]) / d * 3]; } }
    if (!gr && fAuto && rF !== 'roof') { const rb = search(['roof']), cur = lens(c, rF); if (rb && rb.z.cost < cur.cost - 5) roofAlt = { c: rb.c, save: Math.round(cur.cost - rb.z.cost), bat }; }
    c = [r2(c[0]), r2(c[1])];
    const top = rF === 'roof', ry = top ? hb : (gr ? 0 : rF * fh), drop = R.lay.dbPos || near(top ? L : c, P), dr = [r2(drop[0]), r2(drop[1])], Z = lens(c, rF);
    return { room: { c, w, l, a, h: gr ? 2.6 : Math.min(3, fh), auto, corners: corners(c) }, loads: L, lAuto, fAuto, onRoof: top, roofAlt, roofNoFit, drop: dr, gr, hb, fl, fh, rF: top ? fl : rF, lF, ry, ly, vert: Math.round((gr || top ? 0 : hb - ry) * 10) / 10, hor: top ? 0 : Math.round(man(dr, c) * 10) / 10 + (gr ? 0 : 1),
      roomLoad: Math.round(Z.ac * 10) / 10, dropLoad: Math.round(man(dr, L) * 10) / 10, toLoads: Math.round(((gr ? ly : hb - ly) + man(dr, L)) * 10) / 10, cost: Math.round(Z.cost), dcAvg: Math.round(Z.dc * 10) / 10 }; }
  elecUpd(c) { try { const m = this.mod(), v = this.inv(), ns = this.num('ns'), np = this.num('nstr'), ni = this.num('nInv') || 1; if (!c || !m.Isc || !v.Pac || !ns || !np) { this.lastE = null; return null; }
      const R = this.roof(), Y = R && R.pts.length > 2 ? this.roofLayout(R) : null, B = this.hasBat() ? this.bank() : null, dom = (this.f.sector || '').indexOf('dom') === 0;
      const G = this.elecGeo(R, Y); // the loads are placed on the drawing: the room, the cable drop and every length come from the drawing
      const drop = G ? G.drop : R && R.lay.dbPos ? R.lay.dbPos : (R && R.pts.length ? R.pts[0] : null), vert = G ? G.vert : (this.num('eFloors') || 0) * 3, hor = G ? G.hor : this.num('eRoomH') || 0;
      const base = { m, inv: v, nInv: ni, ns, nstr: np, perMPPT: c.perMPPT, V: c.V, kWp: c.kWp, kWac: c.kWac, stype: this.stype(), phase: this.f.iPh, mech: this.f.mech || 'netOn', price: (k, A, n) => this.cablePrice(k, A, n), pprice: (k, In, p, x) => this.protPrice(k, In, p, x),
        bat: B ? { V: B.V, maxA: v.bImax || (B.pKW * 1000 / Math.max(1, B.V) / ni) } : null };
      const P0 = { Ik: this.num('eIk') || (dom ? 6 : 10), dvDC: this.num('eDvDC') || 1.5, dvAC: this.num('eDvAC') || 1.5, fuseMax: this.num('eFuse') || 25, lBat: this.num('eLBat') || 2, secDC: this.num('eSecDC') || 0, secAC: this.num('eSecAC') || 0, secBat: this.num('eSecBat') || 0,
        tAir: this.num('eTAir') || 0, tDC: this.num('eTDC') || 0, tGnd: this.num('eTGnd') || 0, rho: this.num('eRho') || 0, tRoom: this.num('eTRoom') || 0, mDC: this.f.eMDC || '', mAC: this.f.eMAC || '', nDC: this.num('eNDC') || 0, nAC: this.num('eNAC') || 0 }; // derating (lib/engine/derate.js): empty = the Jordan defaults
      const manualL = this.num('eLDC'), run = (mode) => { // inverter on the roof next to the cable drop, in the electrical room, or where the user put it
        let pos = drop, dDC = 0, lAC = this.num('eLAC') || 10, lBat = P0.lBat;
        const toLoads = G ? G.toLoads + 3 : vert + hor + 3; // inverter up at the array: AC down and across to the main board
        if (mode === 'roof') { dDC = 0; lAC = toLoads; if (B) lBat = vert + hor + 2; }
        else if (mode === 'room') { if (G && G.onRoof) { pos = G.room.c; dDC = 1; } else dDC = vert + hor; lAC = G ? G.roomLoad : this.num('eRoomAC') || 3; if (B && G && G.onRoof) lBat = P0.lBat; }
        else if (mode === 'best') { pos = this.invBest(Y, ns, drop); if (!pos) return null; const dd = Math.abs(pos[0] - drop[0]) + Math.abs(pos[1] - drop[1]); dDC = 0; lAC = dd + toLoads; if (B) lBat = dd + vert + hor + 2; }
        else { pos = R && R.lay.invPos ? R.lay.invPos : drop; dDC = this.num('eDrop') || 0; }
        const UP = this.utilOn(R) ? this.utilPlan() : null; // utility plant: the strings run to their combiner / string inverter, not to one point
        const rt = UP ? UP.strL.map((L, k) => ({ k, L })) : Y && Y.n && pos && !manualL ? EL.routes(Y, RF.toW, pos, ns, dDC) : null;
        const o1 = Object.assign({}, base, { mount: this.f.mount, util: this.utilOn(R), inRoom: mode === 'room' && !!G, lenDC: rt ? rt.map(r => r.L) : null, earthExtra: mode === 'room' && G && !G.gr ? G.ry : 0, P: Object.assign({}, P0, { lAC, lBat, lDC: manualL || (20 + dDC) }) });
        let E = EL.design(o1); if (!E) return null;
        /* 📦 combiner boxes (lib/engine/elec.js cbPlan): required when the strings per MPPT are more than the inverter's terminals, else when there are many strings and it's cheaper */
        const cbW = this.f.eCB || 'auto', CP = !UP && rt && pos && cbW !== '0' ? EL.cbPlan(rt, { pos, drop: dDC, nstr: np, nInv: ni, perMPPT: c.perMPPT, inPer: EL.inPerMPPT(v, m), cbMax: this.num('eCBmax') || 16 }) : null;
        if (CP && (CP.need || cbW === '1' || (rt.length >= (this.num('eCBmin') || 8) && CP.perM >= 2))) { const E1 = EL.design(Object.assign({}, o1, { lenDC: CP.lenStr, cb: CP }));
          const tot = x => x.cabCost + x.cbCost + (x.pctDC * 0.6 * c.kWp * 1700 + x.pctAC * 0.6 * c.kWp * 1650) * 0.08 * 15;
          if (E1) { const t0 = tot(E), t1 = tot(E1); E1.cbCmp = { home: Math.round(t0), cb: Math.round(t1), need: CP.need, forced: cbW === '1' }; if (CP.need || cbW === '1' || t1 < t0) { E = E1; E.cbWhy = CP.need ? 'إجباري' : cbW === '1' ? 'اخترته يدوياً' : 'أرخص بـ ' + Math.round(t0 - t1) + ' JD (كوابل + خسائر 15 سنة + الصناديق)'; } else E.cbCmp = E1.cbCmp; } }
        else if (CP && CP.need === false && rt) E.cbCmp = null; if (UP) { const L = UP.loss, cen = UP.U.topo === 'central'; E.pctDC = L.str + (cen ? L.main : 0); E.pctAC = (cen ? 0 : L.main) + L.mv; } // utility: the collection network (strings, DC mains or LV AC, MV feeders) is what goes into the simulation
        E.routes = UP ? null : rt; E.util = !!UP; E.invAt = pos; E.mode = mode; E.lossVal = (E.pctDC * 0.6 * c.kWp * 1700 + E.pctAC * 0.6 * c.kWp * 1650) * 0.08 * 15; E.total = E.cabCost + (E.cbCost || 0) + E.lossVal; return E; };
      const want = this.f.eInvAt || 'auto', opts = ['roof', 'best', 'room'].concat(R && R.lay.invPos ? ['manual'] : []).map(run).filter(Boolean);
      let E = want === 'auto' ? (B || G ? opts.find(x => x.mode === 'room') : opts.slice().sort((a, b) => a.total - b.total)[0]) : opts.find(x => x.mode === want) || opts[0];
      if (!E) { this.lastE = null; return null; }
      E.opts = opts; E.dropPos = drop; E.vert = vert; E.hor = hor; E.geo = G;
      E.why = want !== 'auto' ? 'المكان اللي اخترته.' : B ? 'في بطاريات: الانفيرتر والبطاريات بغرفة الكهرباء (البطارية لازم بمكان داخلي مهوّى وكابلها قصير).' : G ? (G.lAuto ? 'مكان الأحمال انحط تلقائياً (اسحبه لمكان اللوحة الرئيسية الحقيقي): ' : 'حددت مكان الأحمال: ') + 'الانفيرتر والحمايات بغرفة الكهرباء' + (G.onRoof ? ' على السطح جنب الألواح، فكوابل الـ DC قصيرة والـ AC بس اللي بينزل.' : '، وكابل الـ AC قصير والصيانة من تحت.') : 'الأرخص بتكلفة الكوابل + قيمة خسائرها على 15 سنة.';
      if (E.util) this.plantCab(E); this.TFC = null; this.lastE = E; this.trafoAdd(E); this.tagPhases(E); /* tagPhases: every cable and protection says how many phases / poles / conductors it is */ /* utility plant: the cards, the SLD, the report and the quote take the cables from the plant calculation, not from the rooftop-style one */
      this.lastE = E;
      if (this.f.eAuto !== '0') { const d = +(E.pctDC * 100).toFixed(2), a = +(E.pctAC * 100).toFixed(2); if (this.num('ohm') !== d) this.set('ohm', d); if (this.num('acOhm') !== a) this.set('acOhm', a); }
      return E; } catch (e) { this.lastE = null; return null; } }
  /* the electrical room, the loads, the combiner boxes and the DC/AC trunks with their real number of cables, for the 2D plans (RF.planSVG) */
  /* 🏭 a utility plant's cables (utility.plan().cables: strings, DC mains, LV AC, MV feeders, each sized with the plant's derating and voltage-drop limits)
     replace the rooftop-style sizing in lastE, so every page (cables card, SLD, simulation report, execution report, quote) shows one and the same section */
  plantCab(E) { const T = this.utilPlan(); if (!T || !T.cables) return; const pr = (k, A, n) => this.cablePrice ? this.cablePrice(k, A, n) : 0, sec = t => +((t.match(/×\s*([\d.]+) mm²/) || [0, 0])[1]);
    const q = id => T.cables.find(x => x.id === id), s = q('string'), dm = q('dc_main'), lv = q('lv_ac') || q('lv_in'), lvT = q('lv_in') ? 'لوحة الـ LV بالحاوية' : 'لوحة الـ LV بالمحطة', mv = T.cables.filter(x => /^mv_feeder/.test(x.id)), ns = this.num('ns');
    const row = (x, k, src) => ({ id: k, der: x.der, warn: x.ok === false ? '⚠ ' + (x.sc && x.sc.txt || 'راجع الكابل') : '', man: false, k: src, spec: x.type, n: x.n + (x.ac ? ' كابل' : ' × 2'), L: x.Lsum / Math.max(1, x.runs || x.n * (x.ac ? x.np || 1 : 2)), Lmax: x.Lmax, Ireq: x.Ib, Iz: x.Iz, dv: x.dv, loss: x.lossPct / 100, plant: true,
      why: 'من حساب المحطة (utility): التيار التصميمي Ib = ' + fmt(x.Ib, 2) + ' A، تحمّل الكابل بالجدول ' + x.IzTab + ' A × معامل التخفيض ' + fmt(x.der.k, 2) + ' = ' + fmt(x.Iz, 1) + ' A ≥ Ib، وهبوط الجهد لأطول خط (' + fmt(x.Lmax, 1) + ' m) = ' + fmt(x.dv, 2) + '٪. ' + x.der.txt });
    const put = (id, r) => { const i = E.cab.findIndex(c => c.id === id); if (i >= 0) E.cab[i] = r; else E.cab.push(r); };
    if (s) { put('dc', Object.assign(row(s, 'dc', 'كابل الـ Strings (DC)'), { spec: 'H1Z2Z2-K 1×' + s.A + ' mm² (+ و −)، EN 50618، 1.5 kV DC', n: s.n + ' string × 2' })); E.sDC = { A: s.A, Iz: s.Iz }; }
    if (dm) put('dcm', row(dm, 'dcm', 'الكابل الرئيسي DC (صندوق التجميع ← الانفيرتر)')); else E.cab = E.cab.filter(c => c.id !== 'dcm');
    if (lv) { put('ac', row(lv, 'ac', 'كابل الـ AC (الانفيرتر ← ' + lvT + ')')); E.sA = { A: lv.A, Iz: lv.Iz }; }
    else { const iv = T.spec && T.spec.inv; put('ac', { id: 'ac', der: { k: 1, txt: '' }, warn: '', man: false, k: 'AC (الانفيرتر المركزي ← المحول)', spec: 'قضبان/كوابل داخل محطة الانفيرتر، ' + (iv ? iv.V : '') + ' V (من المورّد مع المحطة)', n: (T.nInv || '') + '', L: 3, Lmax: 3, Ireq: iv ? iv.Iac : 0, Iz: iv ? iv.Iac * 1.25 : 0, dv: 0, loss: 0, plant: true, why: 'الانفيرتر المركزي والمحول بنفس المحطة (Skid)، فالوصلة قصيرة وبتيجي مع المحطة.' }); E.sA = null; }
    mv.forEach(x => put(x.id, row(x, x.id, 'كابل الـ MV ' + x.id.replace('mv_feeder_', 'F') + ' (المحطات ← لوحة 33 kV)')));
    const sch = []; if (s) sch.push({ k: 'DC Strings (+/−)', from: 'الألواح', to: dm ? 'صندوق التجميع' : 'الانفيرتر', spec: 'H1Z2Z2-K 1×' + s.A + ' mm²', runs: s.n * 2, L: s.Lsum / s.n / 2, tot: s.Lsum, /* Lsum of the DC groups already counts + and − */ pm: pr('dc_pv', s.A, 1) });
    if (dm) sch.push({ k: 'DC رئيسي (+/−)', from: 'صندوق التجميع', to: 'الانفيرتر', spec: dm.type.split(',')[0], runs: dm.runs, L: dm.Lsum / dm.runs, tot: dm.Lsum, pm: pr('dc_pv', dm.A, 1) });
    if (lv) sch.push({ k: 'AC (LV)', from: 'الانفيرتر', to: lvT, spec: lv.type.split(',')[0], runs: lv.n * (lv.np || 1), L: lv.Lsum / lv.n / (lv.np || 1), tot: lv.Lsum, pm: pr('ac', lv.A, 4) });
    mv.forEach(x => sch.push({ k: 'MV ' + x.id.replace('mv_feeder_', 'F'), from: 'المحطات', to: 'لوحة 33 kV', spec: x.type.split(',')[0], runs: 3 * (x.np || 1), L: x.Lsum / Math.max(1, x.n), tot: 3 * x.Lsum * (x.np || 1), pm: pr('ac', x.A, 1) }));
    const fz = T.dcProt && T.dcProt.fuse; if (fz) { E.prot = (E.prot || []).filter(x => !/^(فيوز|قاطع) String/.test(x.k)); /* the string fuse from the plant check (IEC 62548 §7.3 with the plant's strings per input) */
      if (fz.need) E.prot.unshift({ side: 'DC', k: 'فيوز String (gPV)', spec: fz.In + ' A gPV، 1500 V DC، 10×85 mm (IEC 60269-6) على + و −', n: (s ? s.n * 2 : '') + ' (' + (T.dcProt.at === 'combiner' ? 'بصناديق التجميع' : 'بمداخل الانفيرتر') + ')', why: fz.why, plant: true }); }
    E.sch = sch.concat((E.sch || []).filter(r => /تأريض|التأريض/.test(r.k))); E.sch.forEach(r => { r.cost = r.tot * r.pm; }); E.cabCost = E.sch.reduce((a, r) => a + r.cost, 0); E.nRuns = E.sch.reduce((a, r) => a + r.runs, 0); E.plant = true; }
  /* ⚡ how many phases, poles and conductors each cable and protection is, in plain words (ph) and short on the drawings (phS): DC + and −, 1 phase L N PE, 3 phase L1 L2 L3 (N) PE, MV 3 single cores */
  tagPhases(E) { if (!E) return; const ph3 = this.isOff() ? this.f.iPh === '3ph' : this.subPh() === '3ph';
    (E.cab || []).forEach(x => { const t = x.spec || '', np = +(t.match(/×\s*(\d+)\s*بالتوازي/) || [0, 1])[1], par = np > 1 ? ' — ' + np + ' كوابل بالتوازي لكل فاز' : '';
      if (/^(dc|dcm|bat)$/.test(x.id)) { x.ph = 'DC: قطبين + و − (كابلين منفصلين، أحمر للموجب وأسود للسالب)' + (x.id === 'bat' ? '، من البطارية للانفيرتر' : ''); x.phS = 'DC +/−'; }
      else if (/^mv_/.test(x.id)) { x.ph = '3 فاز جهد متوسط: 3 كوابل مفردة L1 L2 L3 (trefoil) بشاشة نحاس مؤرضة، بدون نيوترال'; x.phS = '3~ MV 3×1C'; }
      else if (/L1 L2 L3 N PE/.test(t)) { x.ph = '3 فاز + نيوترال + أرضي: L1 L2 L3 N PE (5 أسلاك)'; x.phS = '3~ L1 L2 L3 N PE'; }
      else if (/L N PE/.test(t)) { x.ph = '1 فاز (سنغل فيز): L + N + PE (3 أسلاك)'; x.phS = '1~ L N PE'; }
      else if (/3×[\d.]+ mm² \+ PE/.test(t)) { x.ph = '3 فاز بدون نيوترال: L1 L2 L3 + PE (4 موصلات)' + par; x.phS = '3~ L1 L2 L3 PE' + (np > 1 ? ' ×' + np : ''); }
      else if (x.id === 'ac') { x.ph = ph3 || x.plant ? '3 فاز: L1 L2 L3' + (x.plant ? ' (قضبان داخل المحطة)' : ' N PE') : '1 فاز: L N PE'; x.phS = ph3 || x.plant ? '3~' : '1~'; } });
    (E.prot || []).forEach(x => { const t = (x.spec || '') + ' ' + (x.k || '');
      if (x.side === 'DC') { x.ph = /SPD|مانعة/.test(t) ? 'DC: بتحمي + و − للأرض' : /فيوز/.test(t) ? 'DC: فيوز على + وفيوز على − لكل string' : 'DC: قطبين (+ و −) بيفصلوا مع بعض'; x.phS = 'DC 2P'; }
      else if (/4P/.test(t)) { x.ph = '3 فاز + N: 4 أقطاب (L1 L2 L3 N) بيفصلوا مع بعض'; x.phS = '4P'; }
      else if (/3P\+N/.test(t)) { x.ph = '3 فاز + N: حماية لكل فاز وللنيوترال'; x.phS = '3P+N'; }
      else if (/\b3P\b/.test(t)) { x.ph = '3 فاز: 3 أقطاب (L1 L2 L3)'; x.phS = '3P'; }
      else if (/2P/.test(t)) { x.ph = '1 فاز + N: قطبين (L و N) بيفصلوا مع بعض'; x.phS = '2P'; }
      else if (/1P\+N/.test(t)) { x.ph = '1 فاز: L + N'; x.phS = '1P+N'; }
      else if (/التأريض/.test(x.k || '')) { x.ph = 'أرضي PE (أصفر/أخضر)، مش فاز'; x.phS = 'PE'; }
      else if (/سنغل فيز/.test(t)) { x.ph = '1 فاز'; x.phS = '1~'; } else if (/3 فاز/.test(t)) { x.ph = '3 فاز'; x.phS = '3~'; }
      else { x.ph = ph3 ? '3 فاز' : '1 فاز'; x.phS = ph3 ? '3~' : '1~'; } }); }
  planEl() { const E = this.lastE; if (!E) return {}; const G = E.geo, sec = x => x ? (x.spec.match(/(\d+×)?[\d.]+ mm²/) || [''])[0] : '', ac = E.cab.find(x => x.id === 'ac'), dm = E.cab.find(x => x.id === 'dcm') || E.cab.find(x => x.id === 'dc'), nI = this.num('nInv') || 1;
    const T = !E.util && E.trafo && E.trafo.need ? E.trafo : null; return { tr: T ? { txt: '🔌 محول ' + T.trKVA + ' kVA · ' + T.vLV + '/' + T.mv.kV + ' kV' } : null, cb: E.cb || null, room: G ? Object.assign({}, G, { inRoom: E.mode === 'room', dcRuns: E.dcRuns, nInv: nI, dcTxt: 'DC ' + E.dcRuns + ' خط × ' + sec(dm) + (G.gr ? ' · خندق' : ' · نزول ' + fmt(G.vert, 1) + ' m'), acTxt: 'AC ' + nI + ' × ' + sec(ac) + ' · ' + fmt(ac ? ac.L : 0, 1) + ' m' }) : null }; }
  /* 🏭 utility plant: the detailed SLD from the plant calculation, with a DXF file for AutoCAD */
  plantSldHTML() { const T = this.utilOn() ? this.utilPlan() : null, c = this.lastC; if (!T || !c) return ''; let r; const lb = id => { const t = (this.optLabel(id) || '').split(' — ')[0]; return /^[a-z]:\d+$/.test(t) ? '' : t; }; /* no DB label (only an id) → none */ try { r = plantSLD(T, { m: this.mod(), ns: this.num('ns'), kWp: c.kWp, name: (this.f.pname || '').replace(/[^\x20-\x7e]/g, '').trim() || 'PV PLANT', invName: lb('invP'), modName: lb('modP') }); } catch (e) { return ''; } if (!r) return '';
    const d = r.dxf(), b64 = typeof btoa === 'function' ? btoa(d) : Buffer.from(d).toString('base64'), fn = 'SLD-' + ((this.f.pname || 'plant').replace(/[^\w\u0600-\u06FF-]+/g, '_').slice(0, 40)) + '.dxf';
    return '<div class="psldw" dir="ltr">' + r.svg + '</div><div class="noprint" style="margin:6px 0"><a class="b sm" download="' + esc(fn) + '" href="data:application/dxf;base64,' + b64 + '">⬇ تنزيل المخطط DXF (أوتوكاد)</a> <span class="mute">بلوك نموذجي كامل + كل خطوط الـ 33 kV ومحطاتها + ' + (T.off ? 'مخرج أحمال المشروع (منفصل عن الشبكة)' : 'الربط مع NEPCO') + '. المقاطع والحمايات من حساب المحطة وتنسيق الحمايات، والاختصارات مشروحة بالقاموس.</span></div>' + this.sheetsHTML(); }
  /* a DXF download for any drawing (small-system SLD, plans): same CAD file as the plant SLD */
  dxfLink(svg, name, note) { if (!svg) return ''; let d; try { d = svgToDXF(svg); } catch (e) { return ''; } const b64 = typeof btoa === 'function' ? btoa(d) : Buffer.from(d).toString('base64'), fn = name + '-' + ((this.f.pname || 'project').replace(/[^\w\u0600-\u06FF-]+/g, '_').slice(0, 40)) + '.dxf';
    return '<div class="noprint" style="margin:6px 0"><a class="b sm" download="' + esc(fn) + '" href="data:application/dxf;base64,' + b64 + '">⬇ تنزيل DXF (أوتوكاد)</a>' + (note ? ' <span class="mute">' + note + '</span>' : '') + '</div>'; }
  dxfDownload(svg, name) { if (typeof document === 'undefined' || !svg) return; let d; try { d = svgToDXF(svg); } catch (e) { this.toast && this.toast('ما قدرت أعمل ملف DXF', 'bad'); return; } /* built on the click only: a big plant plan is heavy */
    const u = URL.createObjectURL(new Blob([d], { type: 'application/dxf' })), a = document.createElement('a'); a.href = u; a.download = name + '-' + ((this.f.pname || 'project').replace(/[^\w\u0600-\u06FF-]+/g, '_').slice(0, 40)) + '.dxf'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
  sldFull() { const E = this.lastE, c = this.lastC; if (!E || !c) return ''; if (E.util) { const p = this.plantSldHTML(); if (p) return p; } const sv = this.sldSmall(); return sv + this.dxfLink(sv, 'SLD', 'نفس المخطط بالمقاطع والحمايات، للأوتوكاد.') + this.sheetsHTML(); }
  /* the detailed sheets: every block (a rooftop = one block) with every string, cable and length to the end of the drawing */
  sheetModels() { const E = this.lastE; if (!E) return []; const lb = id => { const t = (this.optLabel(id) || '').split(' — ')[0]; return /^[a-z]:\d+$/.test(t) ? '' : t; };
    if (E.util) { const T = this.utilOn() ? this.utilPlan() : null; if (!T || !T.net) return []; const o = { ns: this.num('ns'), invName: lb('invP') }, out = []; for (let b = 0; b < (T.nB || 0); b++) out.push(() => plantBlockModel(T, b, o)); return out; }
    return [() => this.smallSheet()]; }
  smallSheet() { const E = this.lastE, c = this.lastC || {}; if (!E || !E.routes || !E.routes.length) return null; const nstr = this.num('nstr') || 1, nI = this.num('nInv') || 1, perM = Math.max(1, c.perMPPT || 1), v = this.inv() || {}, f1 = x => Math.round(x * 10) / 10;
    const cab = id => E.cab.find(x => x.id === id), dc = cab('dc'), dm = cab('dcm'), ac = cab('ac'), bc = cab('bat'), P = k => E.prot.find(x => x.k.indexOf(k) === 0), brk = P('قاطع AC'), rcd = P('حماية تسرب'), fz = E.prot.find(x => /^(فيوز String|قاطع String)/.test(x.k));
    const sh = t => String(t || '').split('،')[0].replace(/\s*\(.*?\)/g, '').replace(/[\u0600-\u06FF]+/g, '').replace(/\s+/g, ' ').trim(), cbOf = []; if (E.cb) E.cb.boxes.forEach((b, i) => b.strs.forEach((k, j) => { cbOf[k] = [i, j + 1]; }));
    const tabOf = [], Y = this.roofLayout ? this.roofLayout(this.roof()) : null, ns = this.num('ns') || 1; if (Y && Y.tables) Y.tables.forEach(t => t.mods.forEach(q => { if (q.idx != null) tabOf[Math.floor(q.idx / ns)] = 'T' + t.id; }));
    const strs = E.routes.map((r, k) => { const i = Math.floor(k / nstr), b = cbOf[k], L = E.cb && E.cb.lenStr ? E.cb.lenStr[k] : r.L; if (!b && i >= nI) return null;
      return { id: 'S' + (k + 1), lab: tabOf[k] || '', L, cab: sh(dc && dc.spec) + ' DC +/-', dv: dc && dc.Lmax ? dc.dv * L / dc.Lmax : null, host: b ? E.cb.boxes[b[0]].id : 'INV' + (i + 1), port: b ? 'in ' + b[1] : 'MPPT' + (Math.floor((k % nstr) / perM) + 1), fuse: !!fz }; }).filter(Boolean);
    const invName = (this.optLabel('invP') || '').split(' — ')[0], iL = [/^[a-z]:\d+$/.test(invName) ? '' : invName, (v.Pac || '') + ' kW · ' + (this.subPh && this.subPh() === '1ph' ? '1~' : '3~')], hosts = {}, invs = {};
    const aOut = () => ({ lab: sh(ac && ac.spec) + (ac && ac.phS ? ' · ' + ac.phS : ''), L: ac ? ac.L : null, dv: ac ? ac.dv : null, brk: brk ? brk.k.replace(/[\u0600-\u06FF()]+/g, '').trim() + ' ' + sh(brk.spec) + (brk.phS ? ' ' + brk.phS : '') : '' });
    strs.forEach(s => { if (hosts[s.host]) return; if (E.cb && /^CB/.test(s.host)) { const bx = E.cb.boxes.find(b => b.id === s.host), inv = 'INV' + (bx.inv + 1); hosts[s.host] = { inv, lines: [bx.strs.length + ' strings', fz ? sh(fz.spec) : 'no string fuse', '+/- bus ' + boards(E, { nInv: nI, perM }).dc.bus + ' A'], out: { lab: bx.outs + ' x ' + sh(dm && dm.spec) + ' · DC +/-', L: bx.L, dv: dm && dm.Lmax ? dm.dv * bx.L / dm.Lmax : null } }; if (!invs[inv]) invs[inv] = { lines: iL, out: aOut() }; }
      else hosts[s.host] = { lines: iL.concat([strs.filter(z => z.host === s.host).length + ' strings']), out: aOut() }; });
    const st = this.stype(), grid = st === 'grid' || st === 'hybrid', tail = [];
    if (rcd) tail.push({ k: 'brk', title: 'RCD ' + (rcd.phS || ''), lines: ['', sh(rcd.spec)], w: 120 });
    tail.push({ k: 'box', title: grid ? 'kWh METER' : 'LOADS', lines: [grid ? 'bi-directional' : 'distribution board'], w: 40, c: grid ? 'ok' : 'eq' }); if (grid) tail.push({ k: 'box', title: 'GRID', lines: [this.subPh && this.subPh() === '1ph' ? '230 V 1~' : '400 V 3~'], w: 30, c: 'ok' });
    return { title: 'EVERY STRING TO THE END - ' + strs.length + ' strings x ' + ns + ' modules · ' + nI + ' inverter(s)' + (E.cb ? ' · ' + E.cb.boxes.length + ' combiner boxes' : ''), sub: 'one-way cable length of each string from the layout · ' + (bc ? 'battery cable ' + sh(bc.spec) + ' ' + f1(bc.L) + ' m · ' : '') + 'AC to the board',
      strs, hosts, invs, bus: { title: 'AC COMBINER BOARD', lines: [(() => { const b = boards(E, { nInv: nI, perM, nBat: 0 }); return b ? 'busbar ' + b.ac.bus + ' A' + (this.subPh && this.subPh() === '1ph' && !this.isOff() ? '' : ' · L1 L2 L3 N') : ''; })()] }, tail }; }
  sheetsHTML() { const Ms = this.sheetModels(); if (!Ms.length) return ''; this.hookSheets(); const first = Ms[0](); if (!first) return ''; const one = Ms.length === 1, r = sheetOut(first);
    return '<h3 style="margin-top:14px">' + (one ? 'المخطط الأحادي المفصّل: كل string لآخر الرسمة' : 'المخطط الأحادي لكل بلوك: كل string وكل كابل بطوله') + '</h3><div class="mute">كل string بخط لحاله: اسمه، طاولته، مقطع كابله، طوله (اتجاه واحد من الرسمة)، هبوط الجهد، والمدخل اللي بيوصل عليه' + (one ? '' : '، وبعدها الكومباينر والانفيرتر وكابل الـ AC بطوله، لوحة الـ LV، المحول، الـ RMU، وخط الـ 33 kV اللي عليه البلوك لحد اللوحة الرئيسية') + '.</div>' +
      '<div class="noprint" style="margin:6px 0"><a class="b sm" href="#" data-sheetdxf="1">⬇ DXF ' + (one ? 'للمخطط المفصّل' : 'لكل البلوكات (' + Ms.length + ' لوحة جنب بعض)') + '</a></div>' +
      '<details open class="sheetb" data-blk="0"><summary>' + (one ? 'المخطط' : 'بلوك 1') + '</summary><div class="sheetw" dir="ltr">' + r.svg + '</div></details>' +
      Ms.slice(1).map((_, i) => '<details class="sheetb" data-blk="' + (i + 1) + '"><summary>بلوك ' + (i + 2) + '</summary><div class="sheetw" dir="ltr"></div></details>').join(''); }
  hookSheets() { if (typeof document === 'undefined' || (typeof window !== 'undefined' && window.__sanamSheets)) return; window.__sanamSheets = 1; const self = this;
    document.addEventListener('click', e => { const t = e.target; if (!t || !t.closest) return; const a = t.closest('[data-sheetdxf]');
      if (a) { e.preventDefault(); const Ms = self.sheetModels().map(f => f()).filter(Boolean); if (!Ms.length) return; const d = sheetsDXF(Ms), u = URL.createObjectURL(new Blob([d], { type: 'application/dxf' })), l = document.createElement('a'); l.href = u; l.download = 'SLD-BLOCKS-' + ((self.f.pname || 'project').replace(/[^\w\u0600-\u06FF-]+/g, '_').slice(0, 40)) + '.dxf'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); return; }
      const s = t.closest('details.sheetb > summary'); if (s) { const dt = s.parentElement, w = dt.querySelector('.sheetw'); if (w && !w.firstChild) { const M = (self.sheetModels()[+dt.dataset.blk] || (() => null))(); if (M) w.innerHTML = sheetOut(M).svg; } } }, true); }
  sldSmall() { const E = this.lastE, c = this.lastC; if (!E || !c) return ''; const B = this.hasBat() ? this.bank() : null;
    return EL.sldSVG(E, { perM: c.perMPPT || 1, nBat: this.hasBat() ? this.num('bN') || 1 : 0, mech: this.f.mech || 'netOn', stype: this.stype(), kWp: c.kWp, kWac: c.kWac, nInv: this.num('nInv') || 1, ns: this.num('ns'), nStr: this.num('nstr') * (this.num('nInv') || 1), invName: (this.optLabel('invP') || '').split(' — ')[0], bat: B, batTxt: B ? (this.num('bN') + ' × ' + fmt(this.num('bK'), 2) + ' kWh · ' + fmt(B.V, 1) + ' V') : '' }); }
  elecTables() { const E = this.lastE; if (!E) return ''; let h = '<h3>الكوابل</h3><table><thead><tr><th>الكابل</th><th>المواصفة</th><th class="n">العدد</th><th class="n">الطول m</th><th class="n">التيار التصميمي A</th><th class="n">تحمّل الكابل Iz A</th><th class="n">هبوط الجهد</th><th class="n">خسارة عند STC</th></tr></thead><tbody>';
    const ML = { roof: 'على السطح عند نزول الكوابل', best: 'بأرخص نقطة بين الـ strings ونزول الكوابل', room: 'بغرفة الكهرباء', manual: 'المكان اللي حطيته' };
    const G = E.geo; let hr = '';
    if (G) { const FLn = k => G.onRoof ? 'السطح' : k > 0 ? 'الطابق ' + k : 'الأرضي';
      hr = '<h3>مكان غرفة الكهرباء والأحمال</h3><div class="mute">📍 الأحمال (اللوحة الرئيسية): ' + (G.lAuto ? 'انحطت تلقائياً ' + (G.gr ? 'برّا الموقع من الجهة الأقرب للألواح (4 m عن الحد)' : 'بالطابق ' + (G.lF ? G.lF : 'الأرضي') + ' جنب حيط المبنى الأقرب للألواح') + '. اسحبها لمكان اللوحة الحقيقي والكوابل بتنحسب من جديد.' : 'بالمكان اللي حددته، ' + FLn(G.lF) + '.') +
        '<br>⚡ غرفة الكهرباء (3 × 2.5 m): ' + (G.room.auto ? 'انحطت تلقائياً بأرخص مكان للكوابل: جربت كل مكان بتساع فيه الغرفة' + (G.gr ? ' برّا حقل الألواح' : ' جوّا المبنى') + (G.fAuto && !G.gr ? ' وعلى كل طابق (' + G.fl + ')' : '') + '، وحسبت لكل مكان: كوابل DC = 2 × عدد الـ strings × طول كل string (لنزول الكوابل، النزول، وللغرفة) × سعر المتر + كوابل AC = عدد الانفيرترات × الطول للوحة الأحمال × سعر المتر.' : 'بالمكان اللي حطيته.') +
        ' النتيجة: ' + FLn(G.rF) + '، متوسط طول خط الـ DC ' + fmt(G.dcAvg, 1) + ' m، وخط الـ AC ' + fmt(G.roomLoad, 1) + ' m، وتكلفة هالكوابل تقريباً ' + fmt(G.cost, 0) + ' JD (بمقطع 6 mm² DC و16 mm² AC للمقارنة بس).' +
        (G.roofNoFit ? '<br>⚠ اخترت السطح بس ما في مكان فاضي من الألواح بيساع الغرفة (3 × 2.5 m مع 1.3 m حواليها)' + (G.onRoof ? '، فانحطت بأرخص مكان فاضي على السطح.' : '، فضلت جوّا المبنى. شيل ألواح أو صغّر المنظومة إذا بدك إياها فوق.') : '') + (G.roofAlt ? '<br>☀ لو حطيت الغرفة على السطح بتوفر تقريباً ' + fmt(G.roofAlt.save, 0) + ' JD كوابل' + (G.roofAlt.bat ? '، بس في بطاريات: البطارية لازم بمكان داخلي مهوّى وحرارة السطح بالصيف بتقصّر عمرها' : '، بس حرارة السطح بالصيف (فوق 45°C) بتخفّض قدرة الانفيرتر وبدها غرفة/مظلة مهوّاة') + '. اختار «السطح» من طابق الغرفة إذا بدك.' : '') + '</div>'; }
    if (E.cb) { const CB = E.cb; hr += '<h3>📦 صناديق التجميع (Combiner boxes): ' + CB.boxes.length + '</h3><div class="mute">' + esc(CB.why) + ' (' + esc(E.cbWhy || '') + ').<br>كل صندوق: ' + CB.boxes.map(b => b.id + ' = ' + b.strs.length + ' string ← ' + b.outs + ' خرج، ' + fmt(b.L, 0) + ' m للانفيرتر').join('؛ ') + '.<br>عدد خطوط الـ DC اللي بتوصل الانفيرتر: ' + E.dcRuns + ' بدل ' + CB.total * 2 + '. مقارنة: كل string لحاله ' + fmt(E.cbCmp.home, 0) + ' JD مقابل الصناديق ' + fmt(E.cbCmp.cb, 0) + ' JD (كوابل + قيمة خسائر 15 سنة + الصناديق).<br>المرجع: IEC 62548 و IEC 60364-7-712 (فيوز لكل string من 3 strings بالتوازي، 1.5–2.4 × Isc؛ كابل الخرج ≥ 1.25 × Isc تبع المجموعة؛ علبة DC بعزل مزدوج IP65 حسب IEC 61439 ومعها مفتاح فصل لأنه الفيوز ما بيفصل حمل). أحجام الصناديق الشائعة 6/8/12/16/24 مدخل؛ هون الحد ' + (this.num('eCBmax') || 16) + ' مدخل، وما بنجمع MPPTs مع بعض.</div>'; }
    else if (E.cbCmp) hr += '<div class="mute">📦 صناديق التجميع: جربتها (' + fmt(E.cbCmp.cb, 0) + ' JD) بس كل string لحاله للانفيرتر أرخص (' + fmt(E.cbCmp.home, 0) + ' JD)، فما انحطت. بتقدر تفرضها من «صناديق التجميع».</div>';
    h = hr + '<h3>مكان الانفيرتر المقترح: ' + ML[E.mode] + '</h3><div class="mute">' + esc(E.why) + ' نزول من السطح ' + fmt(E.vert, 0) + ' m + مسافة أفقية للغرفة ' + fmt(E.hor, 0) + ' m.</div><table><thead><tr><th>الخيار</th><th class="n">الكوابل JD</th><th class="n">قيمة الخسائر 15 سنة JD</th><th class="n">المجموع JD</th><th class="n">DC / AC خسارة</th></tr></thead><tbody>' +
      E.opts.map(o => '<tr class="' + (o.mode === E.mode ? 'pk' : '') + '"><td>' + (o.mode === E.mode ? '⭐ ' : '') + ML[o.mode] + '</td><td class="n">' + fmt(o.cabCost, 0) + '</td><td class="n">' + fmt(o.lossVal, 0) + '</td><td class="n"><b>' + fmt(o.total, 0) + '</b></td><td class="n">' + fmt(o.pctDC * 100, 2) + '% / ' + fmt(o.pctAC * 100, 2) + '%</td></tr>').join('') + '</tbody></table>';
    h += '<h3>جدول الكوابل (العدد والأطوال والتكلفة)</h3><table><thead><tr><th>الكابل</th><th>من ← إلى</th><th>المواصفة</th><th class="n">عدد الخطوط</th><th class="n">طول الخط m</th><th class="n">الطول الكلي m</th><th class="n">JD/m</th><th class="n">التكلفة JD</th></tr></thead><tbody>' +
      E.sch.map(r => '<tr><td><b>' + r.k + '</b></td><td>' + r.from + ' ← ' + r.to + '</td><td>' + esc(r.spec) + '</td><td class="n">' + r.runs + '</td><td class="n">' + fmt(r.L, 1) + '</td><td class="n">' + fmt(r.tot, 0) + '</td><td class="n">' + fmt(r.pm, 2) + '</td><td class="n">' + fmt(r.cost, 0) + '</td></tr>').join('') +
      '<tr><th colspan="3">المجموع</th><th class="n">' + E.nRuns + '</th><th></th><th class="n">' + fmt(E.sch.reduce((a, r) => a + r.tot, 0), 0) + '</th><th></th><th class="n">' + fmt(E.cabCost, 0) + '</th></tr></tbody></table><div class="mute">الأسعار من جدول الكوابل بقاعدة البيانات (تقديرية لحد ما يتحدّث بعروض أسعار).</div>' + h;
    E.cab.forEach(x => { h += '<tr><td><b>' + x.k + '</b><div class="mute">' + esc(x.why) + '</div></td><td>' + esc(x.spec) + (x.ph ? '<div class="phz">⚡ ' + esc(x.ph) + '</div>' : '') + '</td><td class="n">' + x.n + '</td><td class="n">' + fmt(x.L, 1) + (x.Lmax > x.L + 0.5 ? ' (أطول ' + fmt(x.Lmax, 0) + ')' : '') + '</td><td class="n">' + fmt(x.Ireq, 1) + '</td><td class="n">' + fmt(x.Iz, 0) + '</td><td class="n">' + fmt(x.dv, 2) + '%</td><td class="n">' + (x.loss == null ? '—' : fmt(x.loss * 100, 2) + '%') + '</td></tr>'; });
    h += '</tbody></table><h3>معاملات التخفيض (Derating) لكل كابل</h3><table><thead><tr><th>الكابل</th><th>التمديد</th><th>العامل</th><th class="n">القيمة</th><th>ليش هالرقم</th><th>المصدر</th></tr></thead><tbody>' +
      E.cab.filter(x => x.der && x.der.parts).map(x => x.der.parts.map((p, i) => '<tr>' + (i ? '<td></td><td></td>' : '<td rowspan="1"><b>' + x.k + '</b></td><td>' + esc(DR.METHODS[x.der.method] || '') + '</td>') + '<td>' + esc(p.k) + '</td><td class="n">' + p.v + '</td><td>' + esc(p.why) + '</td><td class="mute">' + esc(p.src) + '</td></tr>').join('') + '<tr class="pk"><td></td><td></td><td><b>المعامل الكلي</b></td><td class="n"><b>' + x.der.k + '</b></td><td colspan="2" class="mute">تحمّل الكابل الفعلي Iz = تحمّله بالجدول × ' + x.der.k + ' = ' + fmt(x.Iz, 0) + ' A ≥ ' + fmt(x.Ireq, 1) + ' A المطلوبة</td></tr>').join('') +
      '</tbody></table><div class="mute">كل المعاملات بتنضرب ببعض. الحرارة والتربة والتجميع بتتغير من خانات «ظروف التمديد» تحت؛ الفاضي = افتراضات الأردن المكتوبة جنب كل رقم.</div>';
    h += '<h3>الحمايات</h3><table><thead><tr><th>الجهة</th><th>العنصر</th><th>المواصفة الفنية</th><th class="n">العدد</th><th>الموديل · المورد</th><th class="n">سعر الوحدة JD</th><th class="n">التكلفة JD</th><th>ليش</th></tr></thead><tbody>';
    E.prot.forEach(x => { h += '<tr><td>' + x.side + '</td><td><b>' + x.k + '</b></td><td>' + esc(x.spec) + (x.ph ? '<div class="phz">⚡ ' + esc(x.ph) + '</div>' : '') + '</td><td class="n">' + x.n + '</td><td>' + (x.model ? esc(x.model) + '<div class="mute">' + esc(x.sup) + (x.est ? ' · تقديري' : ' · سعر منشور') + '</div>' : '<span class="mute">—</span>') + '</td><td class="n">' + (x.unit != null ? fmt(x.unit, 2) : '—') + '</td><td class="n">' + (x.cost != null ? fmt(x.cost, 1) : '—') + '</td><td class="mute">' + esc(x.why) + '</td></tr>'; });
    h += '<tr><th colspan="6">مجموع الحمايات</th><th class="n">' + fmt(E.protCost || 0, 0) + '</th><th></th></tr></tbody></table><div class="mute">الأسعار من جدول الحمايات بقاعدة البيانات: "سعر منشور" من موقع المورد، و"تقديري" لحد ما يتحدّث بعرض سعر. العداد من شركة التوزيع والتأريض مش داخلين بالمجموع.</div>';
    h += '<h3>مقارنة أنواع الحمايات واختيار الأمثل</h3><div class="pcmps">' + E.prot.filter(x => x.cmp).map(x => x.cmp.map(([t, rows, pk]) => EL.cmpTable(t, rows, pk, esc)).join('')).join('') + '</div>';
    h += (E.notes.length ? '<div class="mute">' + E.notes.map(esc).join('<br>') + '</div>' : '') + '<div class="mute">خسارة الكوابل: DC ' + fmt(E.pctDC * 100, 2) + '٪ وAC ' + fmt(E.pctAC * 100, 2) + '٪ عند STC' + (this.f.eAuto !== '0' ? '، وهي اللي داخلة بالمحاكاة (Ohmic wiring loss و AC ohmic loss).' : '. (الحساب التلقائي للخسائر مطفي، المحاكاة بتستعمل القيم اليدوية.)') + '</div>';
    return h; }
  roof() { return RF.parseRoof(this.f.roof); }
  /* an edit of the drawing made by a person (or the assistant): a first outline on a rooftop gets the usual objects, then it is stored */
  roofDraw(R, o) { if (R.pts && R.pts.length > 2 && !((this.roof() || {}).pts || []).length) { R.lay.gEdge = 1; if ((R.lay.azMode || 'edge') === 'edge') R.lay.edge = RF.frontEdge(R.pts); } /* a new outline: rows along its south-facing edge, land included */ const m = CN.prepare(this, this.roof(), R, o); this.roofSet(R); if (m) this.toast(m, 'ok'); return m; }
  usualObjs() { return CN.usual(this); }
  autoHeight() { CN.autoHeight(this); }
  canopySay(R, Y) { return CN.say(this, R, Y); }
  canopyOn(R) { return CN.managed(this, R || this.roof()); }
  roofSet(R) { this.snap(); if (!this.hBusy) CN.byHand(this.roof(), R); /* redrawn: the land, its objects or the row set-up changed */ const R0 = this.roof(), redrawn = !R0 || JSON.stringify(R0.pts) !== JSON.stringify(R.pts) || JSON.stringify(R0.bld) !== JSON.stringify(R.bld) || (R0.lay || {}).pitch !== R.lay.pitch || (R0.lay || {}).nr !== R.lay.nr || (R0.lay || {}).orient !== R.lay.orient; if (R.lay && R.lay.fill === 'count' && +R.lay.nReq > +R.lay.nMan) R.lay.nMan = +R.lay.nReq; // the roof cut the count (turned table, moved object): try the full count again on every change
    if (redrawn && R.lay) delete R.lay.pitchFit; // outline redrawn: rows back at the shade-free spacing
    if (R.lay && R.lay.over && !R.lay.fitD && (R.lay.fill || 'design') === 'design') RF.overOff(R.lay); // back to the design's own count
    if (R.lay && R.lay.fill === 'max') delete R.lay.keepD; // fill the land: the design follows the land again
    if (R.lay && R.lay.grow && R.lay.grow.a0 != null) delete R.lay.grow; // an old auto-grow record: the outline is the user's from now on
    this.set('roof', JSON.stringify(R)); this.RC = null;
    const keepN = !this.isOff() && this.lastC && this.lastC.nModules > 0 && (!R0 || !R0.pts || R0.pts.length < 3 || ((R0.lay || {}).fill || 'design') === 'design') ? this.lastC.nModules : 0; // a design made before the land was drawn (typed inverters × strings): the land takes that design, it isn't redesigned from the bills
    const usG = R.pts.length > 2 && this.groundFill() && this.userSized() && ((this.lastC && this.lastC.nModules > 0) || BS.bestOn(this, { pts: [] })) && (R.lay.fill || 'design') === 'design'; // land drawn or edited after the bills / loads / kWp: the land shows that design (the land is never enlarged: what doesn't fit needs more area)
    if (usG) { R.lay.fill = 'design'; delete R.lay.nMan; delete R.lay.nReq; this.set('roof', JSON.stringify(R)); }
    else if (R.pts.length > 2 && this.groundFill() && keepN && (R.lay.fill || 'design') === 'design') { R.lay.fill = 'count'; R.lay.nMan = keepN + (R.lay.off || []).length; R.lay.keepD = 1; delete R.lay.nReq; this.set('roof', JSON.stringify(R)); }
    else if (R.pts.length > 2 && this.groundFill() && ((R.lay.fill || 'design') === 'design' || (redrawn && R.lay.fill === 'count' && !R.lay.keepD /* the count is the design kept from before the land or typed by hand: editing the land keeps it */))) { R.lay.fill = 'max'; delete R.lay.nMan; delete R.lay.nReq; this.set('roof', JSON.stringify(R)); if (this.isOff() && !this.f.dBasis) this.set('dBasis', 'draw'); } // ground mount: the drawn land is filled completely, rows at the shade-free spacing (grid-tied still stops at the EMRC cap)
    if (CN.isFirst(this, R)) { if (this.isOff() && !this.f.dBasis) this.set('dBasis', 'draw'); if ((R.lay.fill || 'design') === 'design') { R.lay.fill = 'max'; R.lay.over = 2; R.lay.overH0 = 0.5; R.lay.cs = 2; } this.set('roof', JSON.stringify(R)); CN.place(this); R.lay = this.roof().lay; } // first drawing, nothing entered yet: the whole roof covered, over its objects
    else if (redrawn && +R.lay.over === 2 && !R.lay.fitD && CN.managed(this, R) && !this.userSized()) { R.lay.fill = 'max'; delete R.lay.nMan; delete R.lay.nReq; this.set('roof', JSON.stringify(R)); CN.place(this); R.lay = this.roof().lay; } // still sized by the drawing: a new outline or object, a new cover
    if (R.pts.length > 2 && this.isOff() && !this.isPump() && !this.f.dBasis && !(this.dailyProfile(false, true).reduce((a, b) => a + b, 0) > 0) && R.lay.fill === 'design') { R.lay.fill = 'max'; this.set('roof', JSON.stringify(R)); this.set('dBasis', 'draw'); } // off-grid drawn before any consumption: as much PV as the area takes
    if (R.pts.length > 2 && !CN.isFirst(this, R) && this.domGrid() && this.f.dBasis !== 'cons' && this.f.dBasis !== 'max' && !this.billsFilled() && !(this.cmode === 'loads' && this.loadsDaily() > 0)) this.setBasis('max'); // drawn before any consumption: the biggest system the EMRC allows
    else if (R.pts.length > 2 && !this.isOff() && !this.domGrid() && R.lay.fill === 'design' && !this.billsFilled() && !(this.cmode === 'loads' && this.loadsDaily() > 0) && !(+this.f.kwpT > 0)) { R.lay.fill = 'max'; this.set('roof', JSON.stringify(R)); this.RC = null; } // hospital, shop, factory… drawn before any consumption: no fixed cap, so the roof is filled and the bills follow what it holds
    if (R.pts.length > 2) { const a = RF.layAz(R); if (this.num('az') !== a) { this.set('az', a); this.autoLater(); } }
    if (redrawn && R.pts.length > 2 && BS.bestOn(this)) this.autoLater(); // the roof / land was drawn or changed: the tool picks the system for it and builds it
    if (this.lastC) this.elecUpd(this.lastC); // the loads, the room or their floors moved: the cable runs follow at once
    this.syncLater(); this.emit(); }
  /* the drawing and the system design stay one design:
     - roof-driven (fill = max / count: fill-the-roof, +/−, height, delete/add) → the design takes the roof's module count (strings, inverter) and the simulation re-runs
     - design-driven (fill = design: tab 4, auto design) → the roof shows the design's count; if the roof can't fit it, the design is cut to what fits */
  /* the roof / land is never enlarged by the tool any more (his call, 2026-12-18): the outline stays as drawn. A project saved while the old
     auto-grow was on (lay.grow with a0 / k: every side × k around the centre) gets its drawn outline back: the same centre, every side ÷ k. */
  unGrow(R) { const G = R && R.lay && R.lay.grow; if (!G || !(+G.a0 > 0) || R.pts.length < 3) return false; const a = Math.abs(RF.area(R.pts)); if (!(a > 0)) return false;
    const k = Math.sqrt(a / +G.a0); /* the whole enlargement: an outline grown twice kept the first a0 but only the last step's k */ if (!(k > 1.0001)) { delete R.lay.grow; return true; }
    const cx = R.pts.reduce((a, p) => a + p[0], 0) / R.pts.length, cy = R.pts.reduce((a, p) => a + p[1], 0) / R.pts.length, sc = P => P.map(p => [Math.round((cx + (p[0] - cx) / k) * 100) / 100, Math.round((cy + (p[1] - cy) / k) * 100) / 100]);
    R.pts = sc(R.pts); if (R.zone && R.zone.length > 2) R.zone = sc(R.zone); delete R.lay.grow; return true; }
  pitchFree() { const R = this.roof(); if (R && R.lay && R.lay.pitchFit) { delete R.lay.pitchFit; this.set('roof', JSON.stringify(R)); this.RC = null; } } // a new size: rows back at the shade-free spacing
  tightNote() { const Y = this.roofLayout(); if (!Y || !Y.tight) return ''; return 'الميل ما بغيّر المساحة ولا عدد الألواح: ضل ' + Y.n + ' لوح على نفس ' + (this.f.mount === 'ground' ? 'الأرض' : 'السطح') + '، والمسافة بين الصفوف صارت ' + fmt(Y.tight.p, 2) + ' m بدل ' + fmt(Y.tight.p0, 2) + ' m (الخالية من الظل 21 ديسمبر ' + Y.tight.tf + '). يعني الصفوف بتظلل بعض شوي بالشتاء، والمحاكاة بتحسبه. بدك صفوف بلا ظل؟ كبّر الرسمة أو قلّل الميل.'; }
  syncLater() { clearTimeout(this.syT); this.syT = setTimeout(() => this.syncRoof(), 600); }
  syncRoof() { CN.place(this); const R = this.roof(); if (!R || R.pts.length < 3) return; if (this.eChg && this.hasCons() && this.lastC && !this.isOff()) return; /* the client's bills were just entered and their design is on its way: the old drawing must not overwrite them */
    if (!this.lastC && !this.isOff() && R.lay.fill !== 'design') { const r = this.useRoofCount(); this.out.syncMsg = r.ok ? r.msg.replace(' شغّل المحاكاة من جديد.', '') : '<div class="warn">⚠ ' + esc(r.msg) + '</div>'; if (r.ok) { this.toast(r.msg.split('.')[0], 'ok'); this.simLater && this.simLater(); if (this.num('tilt') == null) this.autoLater(); /* the auto design fills the best tilt */ } this.emit(); return; } // grid-tied drawn before any design (no bills yet): the design is made on the drawn modules
    if (!this.lastC) { if (this.isOff() && this.f.dBasis === 'draw' && R.lay.fill !== 'design') { const r = this.useRoofCount(); if (r.ok) { this.sysCheck(); this.deriveOG().then(x => { this.out.syncMsg = r.msg.replace(' شغّل المحاكاة من جديد.', '') + x; this.emit(); }); } } return; } const Y = this.roofLayout(R); if (!Y || !Y.n || Y.n === this.lastC.nModules) return;
    if (R.lay.fill === 'design' && Y.n > this.lastC.nModules) return; // design-driven and it fits: nothing to do
    if (R.lay.fill === 'design' && this.userSized() && !(Y.gridCapN && Y.n >= Y.gridCapN)) { const land = this.f.mount === 'ground', n0 = this.lastC.nModules; // the client's size wins over the drawn area, and the outline stays as drawn (never enlarged): the rest needs more area
      this.out.syncMsg = 'ℹ ' + (land ? 'الأرض المرسومة بتساع ' : 'السطح المرسوم بيساع ') + Y.n + ' لوح من ' + n0 + (+this.f.kwpT > 0 ? ' (الحجم اللي كتبته ' + fmt(+this.f.kwpT, 2) + ' kWp)' : '') + '. التصميم ضل على حجم العميل، والـ ' + (n0 - Y.n) + ' الباقيين بدهم مساحة ثانية (سطح ثاني أو أرض)، أو ارفع الهيكل ("⬆ ارفع وكبّر").'; this.emit(); return; }
    const short = R.lay.fill === 'design', n0 = this.lastC.nModules, r = this.useRoofCount(); if (!r.ok) { this.out.syncMsg = '<div class="warn">⚠ الرسمة فيها ' + Y.n + ' لوح والتصميم ' + n0 + ': ' + esc(r.msg) + ' ما في تصميم بيشتغل على هالعدد (جهد الـ string أو حدود الانفيرتر). رجّع الألواح المحذوفة أو غيّر العدد.</div>'; this.emit(); return; }
    let msg = (short ? (Y.gridCapN && Y.n >= Y.gridCapN ? '⚠ حد الهيئة لهالاستهلاك ' + Y.gridCapN + ' لوح (مش السطح)، فالتصميم نزل لـ ' : '⚠ السطح ما بيساع ' + n0 + ' لوح، فالتصميم نزل لـ ') + (this.lastC ? this.lastC.nModules : Y.n) + '. ' : '') + r.msg.replace(' شغّل المحاكاة من جديد.', '');
    msg += this.sizeFollow();
    this.out.syncMsg = msg; this.toast(msg.split('.')[0], short ? 'bad' : 'ok');
    this.askLater(); if (this.repData) this.run(); this.emit(); }
  /* the PV size changed by the drawing or the kWp: off-grid → the design energy follows (eK) and the battery is sized again for it; hybrid → the battery follows the inverter */
  sizeFollow() { if (!this.lastC || !this.lastC.nModules) return ''; const st = this.stype(), kw = this.kwpNow(); let msg = '';
    if (this.isOff() && this.f.dBasis === 'draw') { this.deriveOG().then(x => { if (x) { this.out.syncMsg = (this.out.syncMsg || '') + x; this.emit(); } }); return ''; }
    const base = +this.f.kBase > 0 ? +this.f.kBase : this.LASTOG && this.LASTOG.kWp > 0 ? this.LASTOG.kWp / (this.LASTOG.eK || 1) : 0;
    if (this.isOff() && !this.isPump() && base > 0) { const k0 = this.eK(), k = Math.round(kw / base * 1000) / 1000;
      if (Math.abs(k - k0) > 0.01) { this.set('eK', Math.abs(k - 1) < 0.01 ? '' : String(k)); const E0 = this.dailyProfile(false, true).reduce((a, b) => a + b, 0);
        msg = ' ⚡ الطاقة المصمّم عليها صارت ' + fmt(E0 * this.eK() * 30.4, 0) + ' ك.و.س/شهر (' + fmt(E0 * this.eK(), 1) + ' باليوم) = استهلاكك ' + fmt(E0 * 30.4, 0) + ' × ' + fmt(this.eK(), 2) + ' بحسب حجم الألواح.'; } }
    if (this.hasBat() && st !== 'offgrid_nb') { const b0 = this.num('bN'), k0 = this.num('bK'); this.pickBat(); this.batSug(); if (this.num('bN') !== b0 || this.num('bK') !== k0) msg += ' 🔋 البطاريات صارت ' + this.num('bN') + ' × ' + fmt(this.num('bK'), 2) + ' kWh = ' + fmt(this.num('bN') * this.num('bK'), 1) + ' kWh (كانت ' + fmt(b0 * k0, 1) + ').'; }
    this.sysCheck(); return msg; }
  restoreCons() { let S0 = null; try { S0 = JSON.parse(this.f.billsSave || 'null'); } catch (e) { S0 = null; } if (!S0) return; this.snap(); for (let i = 0; i < 12; i++) this.f['b' + i] = S0.b[i] ?? ''; if (S0.cm) this.cmode = S0.cm; if (this.cmode === 'loads') this.sumLoads();
    this.set('billsSave', ''); this.set('dBasis', 'cons'); this.set('kwpT', ''); this.set('kBase', ''); this.eChg = true; this.roofFollow(); this.emrc(); this.autoLater(); this.emit(); } // off-grid: back from a typed size to the client's own consumption
  resetEK() { this.snap(); this.set('eK', ''); this.set('kwpT', ''); this.roofFollow(); this.autoDesign(); this.emit(); }
  handCount() { const R = this.roof(), c = this.lastC; if (!R || R.pts.length < 3 || !this.groundFill() || !c || !(c.nModules > 0) || R.lay.fill === 'design' || this.userSized()) return; // ground: inverters × strings typed by hand → the land shows that many modules (the drawing doesn't pull the design back to the land's count)
    const n = c.nModules + (R.lay.off || []).length; if (R.lay.fill === 'count' && +R.lay.nMan === n) return; R.lay.fill = 'count'; R.lay.nMan = n; R.lay.keepD = 1; delete R.lay.nReq; delete R.lay.nUse; this.set('roof', JSON.stringify(R)); this.RC = null; }
  groundFill() { return this.f.mount === 'ground' && !this.isPump(); } // ground mount: the drawn land is always filled, the design follows the drawing
  /* who sets the size: the client's own consumption (load table / kWh bills / JD bills) or a typed kWp → true; the drawing (fill the roof / land,
     EMRC max button, bills derived from the drawing) → false. Every system type, roof or land. */
  userSized() { if (+this.f.kwpT > 0) return true; const b = this.f.dBasis || 'cons'; if (b !== 'cons') return false; return this.billsFilled() > 0 || (this.cmode === 'loads' && this.loadsDaily() > 0); }
  roofFollow() { const R = this.roof(); if (!R || R.pts.length < 3 || R.lay.fill === 'design' || (this.groundFill() && !this.userSized())) return; R.lay.fill = 'design'; RF.overOff(R.lay); delete R.lay.first; delete R.lay.nMan; delete R.lay.cs; this.set('roof', JSON.stringify(R)); this.RC = null; }
  /* grid / hybrid: the most modules the EMRC allows on this subscription (consumption cap and the 1-phase/3-phase amp cap) × the max DC/AC */
  /* utility-scale plant (lib/engine/utility.js): ground mount on ≥ 1 ha (10,000 m²), or forced on/off with uMode */
  utilOn(R) { const md = this.f.uMode || 'auto'; if (md === '0' || this.f.mount !== 'ground' || this.isPump()) return false; if (md === '1') return true; R = R || this.roof(); const big = (R && R.pts && R.pts.length > 2 && Math.abs(RF.area(R.pts)) >= 10000) || this.megaSize(); if (!big) return false;
    const tf = this.trafo(); return !tf || tf.need; } // auto: a big ground project is designed as a plant (blocks + MV stations) only when it needs its own step-up transformer (lib/engine/trafo.js)
  megaSize() { return !this.isOff() && (+this.f.kwpT > 0 ? +this.f.kwpT >= 1000 : (this.lastC && this.lastC.kWp >= 1000) || this.bills().reduce((a, x) => a + x, 0) / 12 >= 150000); } // a typed size decides alone (the design before it must not make 400 kWp a plant); else a design of 1 MWp or more (typed, designed, or ≥ 150,000 kWh/month = 1 MW AC) is a plant like Ma'an, whatever land is drawn // land not drawn yet: a ground design of 1 MWp or more (or ≥ 150,000 kWh/month = 1 MW AC) is a plant too, so it isn't capped like a home before the land is drawn
  /* 🔌 does this project need its own step-up transformer, and at which voltage? (lib/engine/trafo.js) — every grid / hybrid project, its own numbers */
  hasCons() { return (this.f.dBasis || 'cons') === 'cons' && (this.billsFilled() > 0 || (this.cmode === 'loads' && this.loadsDaily() > 0)); } // the client's own consumption was entered (not bills derived from a typed size or the drawing)
  trafo() { if (this.isOff() || this.isPump()) return null; const v = this.inv(); if (!v || !(v.Pac > 0)) return null; const kWac = (this.num('nInv') || 1) * v.Pac, E = this.lastE, ac = E && !E.util && E.cab ? E.cab.find(x => x.id === 'ac') : null;
    const k = [kWac, this.f.cTrKVA, this.f.tLvMax, this.f.tMV, this.f.tLen, this.f.mech, this.f.dBasis, this.cmode, this.billsFilled(), ac ? Math.round(ac.L) : '', this.f.eLAC, this.f.uPocKm].join('|'); if (this.TFC && this.TFC.k === k) return this.TFC.v;
    const L = this.num('tLen') || (ac ? ac.L : 0) || this.num('eLAC') || 10, T = TF.trafoNeed({ kWac, own: this.num('cTrKVA') || 0, vLV: v.Vac, export: this.f.mech === 'netOff' || !this.hasCons(), L, lvMax: this.num('tLvMax'), mvNet: this.f.tMV || 'auto' });
    this.TFC = { k, v: T }; return T; }
  trafoHTML() { let T = this.trafo(); const U0 = T && T.need && this.utilOn() ? this.utilPlan() : null;
    if (U0) { const X = U0.exp, hv = X && X.grid === 'hv132'; T = Object.assign({}, T, { why: 'بدها محولات: ' + fmt(T.kW, 0) + ' kW أكبر من حد الـ 400 V (' + T.lvMax + ' kW). ' + U0.nB + ' محول بلوك × ' + U0.trKVA + ' kVA (' + U0.U.vLV + ' V / ' + U0.U.mvKV + ' kV)' + (hv ? ' ومحطة رفع 2 × ' + X.tr + ' MVA (33/132 kV)' : '') + '، والربط ' + T.mv.txt + '. التفاصيل تحت.',
      steps: T.steps.filter(x => !/فبتنقسم|محول رفع ≥/.test(x)).concat(['محولات البلوكات من تصميم المحطة: كل بلوك ' + U0.perB + ' انفيرتر = ' + fmt(U0.kVAblk, 0) + ' kVA، بعد تخفيض الحرارة والتوافقيات → ' + U0.trKVA + ' kVA (شوف «كل محول» تحت)']) }); }
    return TF.trafoHTML(T, esc) + this.trafoAll(); }
  /* every transformer of the project, why it is there and how it was chosen: size, derating, ratio, vector group, impedance, cooling — with equations and sources */
  trafoAll() { const TF0 = this.trafo(); if (!TF0) return ''; const U0 = this.utilOn() ? this.utilPlan() : null, li = (t, b) => '<li><b>' + t + ':</b> ' + b + '</li>', zk = k => k <= 630 ? 4 : k <= 1250 ? 5 : k <= 2500 ? 6 : 7;
    const vg = 'Dyn11: الدلتا على جهة الجهد المتوسط بتحبس توافقيات الثالثة والتيار الصفري (ما بتطلع على شبكة الكهرباء)، والنجمة على جهة الـ LV بتعطي نقطة تعادل للتأريض والحماية؛ وهو الترتيب المعتمد بمحولات التوزيع بالأردن. الساعة 11 = فرق زاوية 30° بين الجهتين، لازم كل محولات المحطة تكون نفس المجموعة عشان تشتغل على نفس اللوحة.';
    const uk = k => 'Uk ' + zk(k) + '٪ (ممانعة القصر): كل ما زادت بيقل تيار القصر على لوحة الـ LV وبيرخص القواطع، وكل ما قلت بيقل هبوط الجهد؛ القيم المعتادة IEC 60076-5: ≤ 630 kVA → 4٪، ≤ 1250 → 5٪، ≤ 2500 → 6٪، أكبر → 7٪.';
    const cool = 'ONAN (زيت طبيعي وهواء طبيعي، بدون مراوح): ما في قطع بتخرب بالصحراء، والتخفيض للحرارة محسوب فوق. مُغيّر جهد بدون حمل ±2×2.5٪ على جهة الـ MV عشان يظبط مع جهد الشبكة بالموقع.';
    let h = '<h3 style="margin:10px 0 4px">كل محول بالمشروع: ليش موجود وكيف انختار</h3>';
    if (!TF0.need) return h + '<div class="mute">ما في محولات جديدة: ' + esc(TF0.why) + '</div>';
    if (U0) { const d = U0.trD || {}, U = U0.U, Pac = U0.kVAblk / Math.max(1, U0.perB) * U.pf;
      h += '<div class="card" style="margin:6px 0;padding:8px"><b>1) محولات البلوكات: ' + U0.nB + ' × ' + U0.trKVA + ' kVA، ' + U.vLV + ' V / ' + U.mvKV + ' kV</b><ul style="margin:4px 0">'
        + li('ليش', 'الانفيرترات بتطلع على ' + U.vLV + ' V (من الداتا شيت). على هالجهد ' + fmt(U0.kVAblk, 0) + ' kVA بيعطي ' + fmt(U0.kVAblk * 1000 / (Math.sqrt(3) * U.vLV), 0) + ' A، وما بينقل لمسافات المحطة؛ فكل بلوك إله محول بيرفع لـ ' + U.mvKV + ' kV (التيار بيصير ' + fmt(U0.kVAblk * 1000 / (Math.sqrt(3) * U.mvKV * 1000), 1) + ' A بس).')
        + li('كم واحد', 'البلوك ≤ ' + U.blockMVA + ' MVA (الممارسة 2.5–6.3 MVA): ' + U0.perB + ' انفيرتر بالبلوك، فـ ' + U0.nB + ' بلوك = ' + U0.nB + ' محول.')
        + li('القدرة', 'S البلوك = n × Pac ÷ PF = ' + U0.perB + ' × ' + fmt(Pac, 0) + ' ÷ ' + U.pf + ' = <b>' + fmt(U0.kVAblk, 0) + ' kVA</b>.')
        + li('التخفيض بالموقع', 'حرارة الموقع (أعلى ' + d.tMax + '°C، أحر شهر ' + d.tMon + '°C، سنوي ' + d.tYr + '°C، ارتفاع ' + d.alt + ' m) أعلى من شروط المحول القياسية (40/30/20°C) → معامل الحرارة kT = ' + d.kT + '؛ توافقيات الانفيرتر THDi ' + d.thdi + '٪ بتسخن الملفات → kH = ' + d.kH + '. المجموع k = kT × kH = <b>' + d.k + '</b> (' + esc(UT.TR_SRC) + ').')
        + li('الحجم', 'S_tr ≥ S ÷ (k × ' + U.trMax + '٪) = ' + fmt(U0.kVAblk, 0) + ' ÷ (' + d.k + ' × ' + U.trMax / 100 + ') = ' + fmt(U0.kVAblk / (d.k * U.trMax / 100), 0) + ' kVA → أقرب حجم قياسي IEC 60076 = <b>' + U0.trKVA + ' kVA</b>' + (U0.trKVA > U0.trKVA0 ? ' (بدون التخفيض كان بيكفي ' + U0.trKVA0 + ' kVA، بس بالحرارة بيسخن)' : '') + '. التحميل الفعلي ' + fmt(U0.trLoad, 1) + '٪ بعد التخفيض.')
        + li('النسبة', U.vLV + ' V / ' + U.mvKV + ' kV: جهة الـ LV = جهد خرج الانفيرتر، وجهة الـ MV = ' + U.mvKV + ' kV ' + (TF0.mv && TF0.mv.kV <= 33 ? '(' + esc(TF0.mv.txt) + ')' : '(تجميع المحطة على 33 kV قبل محطة الرفع)') + '.')
        + li('مجموعة التوصيل', vg) + li('الممانعة', uk(U0.trKVA)) + li('التبريد', cool)
        + li('نوعه', 'Inverter-duty: شاشة بين الملفات وتصميم لتوافقيات الانفيرتر (IEEE C57.110)، hermetic بزيت إستر طبيعي أبعد عن الحريق.') + '</ul></div>';
      const X = U0.exp; if (X && X.grid === 'hv132') h += '<div class="card" style="margin:6px 0;padding:8px"><b>2) محولات محطة الرفع: 2 × ' + X.tr + ' MVA، 33 / 132 kV</b><ul style="margin:4px 0">'
        + li('ليش', 'المحطة ' + fmt(U0.kWac / 1000, 2) + ' MW، أكبر من 15 MW اللي بيقبلها الربط على التوزيع (EMRC MV-DCC-IRR جدول 2-1)، فلازم ترتبط على شبكة النقل 132 kV عن طريق NEPCO.')
        + li('القدرة', 'S = P ÷ PF = ' + fmt(U0.kWac / 1000, 2) + ' ÷ ' + U.pf + ' = ' + fmt(X.S, 2) + ' MVA → أقرب حجم قياسي ' + X.tr + ' MVA.')
        + li('ليش اثنين', 'كل محول بيحمل كل إنتاج المحطة لحاله (N-1): إذا واحد خرب أو بالصيانة المحطة بتضل شغالة (MEMR IRPP §3.4.1.6).')
        + li('مجموعة التوصيل', 'YNd11: نجمة مؤرضة على 132 kV حسب شروط NEPCO للتأريض، ودلتا على 33 kV.') + li('التبريد', 'ONAN/ONAF: مراوح بتشتغل بالحمل العالي، مع مغيّر جهد تحت الحمل OLTC (شرط MV-DCC بند 5.7).') + '</ul></div>';
      else if (X) h += '<div class="mute">الربط ' + esc(X.txt || '') + ': ما في محول ثاني، لوحة الـ 33 kV بتطلع مباشرة لشركة الكهرباء.</div>';
      return h; }
    const T = TF0, k = T.trKVA, kV = T.mv.kV;
    return h + '<div class="card" style="margin:6px 0;padding:8px"><b>محول الرفع: ' + (T.nTr > 1 ? T.nTr + ' × ' : '') + k + ' kVA، ' + T.vLV + ' / ' + Math.min(33, kV) + ' kV</b><ul style="margin:4px 0">'
      + li('ليش', esc(T.why)) + li('القدرة', 'S = ' + fmt(T.kW, 1) + ' kW ÷ PF 0.95 = ' + fmt(T.kVA, 1) + ' kVA؛ المحول ما بيتحمّل أكثر من 90٪ (حرارة الصيف) → ' + fmt(T.kVA / 0.9, 0) + ' kVA → أقرب حجم قياسي IEC 60076 = <b>' + k + ' kVA</b>.')
      + li('النسبة', T.vLV + ' kV (خرج الانفيرتر) / ' + Math.min(33, kV) + ' kV (' + esc(T.mv.txt) + ').') + li('مجموعة التوصيل', vg) + li('الممانعة', uk(k)) + li('التبريد', cool)
      + li('الحماية', 'خلية RMU ' + Math.min(33, kV) + ' kV بقاطع وريليه 50/51 و50N/51N' + (T.kW >= 100 ? '، وريليه 99G عند نقطة الربط (IDECO)' : '') + '.') + '</ul></div>'; }
  /* a project that needs a step-up transformer but isn't laid out as a plant (roof, small land): the transformer, its MV switchgear and the MV cable join the electrical chain */
  trafoAdd(E) { const T = this.trafo(); if (!E || E.util || !T || !T.need) return; const kV = T.mv.kV, Imv = T.kVA * 1000 / (Math.sqrt(3) * kV * 1000);
    const nT = T.nTr || 1, trJD = Math.round(T.trKVA * 13), rmuJD = 15000; E.trafo = T; E.prot.push({ side: 'AC', k: 'محول رفع (Step-up)', spec: T.trKVA + ' kVA، ' + T.vLV + '/' + kV + ' kV، Dyn11، ONAN، Uk 4–6٪، IEC 60076', n: nT, unit: trJD, cost: trJD * nT, est: true, why: T.why + ' السعر تقديري: 13 JD لكل kVA (نفس تقدير المحطات).' });
    E.prot.push({ side: 'AC', k: 'خلية جهد متوسط (RMU) مع قاطع', spec: kV + ' kV، قاطع SF6/فراغ مع ريليه 50/51 + 50N/51N' + (T.kW >= 100 ? ' + ريليه 99G' : '') + '، IEC 62271-200', n: nT, unit: rmuJD, cost: rmuJD * nT, est: true, why: 'السعر تقديري ' + rmuJD + ' JD للخلية مع التركيب. حماية المحول والربط على ' + kV + ' kV (' + T.mv.txt + '). التيار على الجهد المتوسط = ' + fmt(T.kVA, 0) + ' kVA ÷ (√3 × ' + kV + ' kV) = ' + fmt(Imv, 1) + ' A.' });
    E.protCost = (E.protCost || 0) + (trJD + rmuJD) * nT; E.notes.push('🔌 ' + T.why); }
  /* ground land too small for the size asked: the tool takes the module with the most watts (fewer modules for the same kWp, less land),
     designs the same kWp again, and the layout then tries every table arrangement (groundArr). Stops once a module is picked by hand (modBig '0'). */
  landBigMod() { const cur = this.mod(), L = this.allRows('modules').filter(x => !x.lib || SU.knownBrand(x.r.brand) && x.r.pmax_w / (x.r.length_m * x.r.width_m) < 248).map(x => Object.assign({ val: x.val }, x.r)).filter(r => +r.pmax_w > 0 && +r.length_m > 0 && +r.width_m > 0); if (!L.length) return null;
    const best = L.slice().sort((a, b) => b.pmax_w - a.pmax_w || b.pmax_w / (b.length_m * b.width_m) - a.pmax_w / (a.length_m * a.width_m) || (b.verified ? 1 : 0) - (a.verified ? 1 : 0))[0];
    return best && +best.pmax_w > (cur.Pmax || 0) + 1e-6 ? best : null; }
  landMaxLater() { if (this.LMbusy || this.f.modBig === '0' || this.viewOnly || this.frozen || !this.groundFill() || !this.userSized()) return; const G = this.plantGap(); if (!G) return;
    const k = [this.f.roof, this.f.kwpT, this.f.modP].join('|'); if (this.LMK === k) return; this.LMK = k; const b = this.landBigMod(); if (!b) return;
    const go = () => { this.landMax(b); }; if (typeof setTimeout !== 'undefined') setTimeout(go, 0); else go(); }
  landMax(b) { b = b || this.landBigMod(); if (!b || this.LMbusy) return false; const kw = +this.f.kwpT || (this.lastC && this.lastC.kWp) || 0; if (!(kw > 0)) return false; this.LMbusy = true;
    try { const was = this.optLabel ? (this.optLabel('modP') || '').split(' — ')[0] : ''; this.set('modP', b.val || 'd:' + b.id); this.setMod(); this.modAuto = true; const d = this.designKWp(kw, true);
      this.out.landMod = '🔆 الأرض ما بتساع ' + fmt(kw / 1000, 2) + ' MWp باللوح ' + esc(was) + '، فاخترت أكبر لوح بالقاعدة: <b>' + esc(b.brand + ' ' + b.model) + '</b> (' + b.pmax_w + ' W): نفس القدرة بألواح أقل. ' + (d && d.ok ? '' : esc(String((d && d.msg) || '').replace(/<[^>]+>/g, '')).slice(0, 200));
      this.emit(); return true; } finally { this.LMbusy = false; } }
  /* how many modules the land holds at each tilt (best table arrangement each) and the yearly energy, so the engineer can trade tilt for land */
  async landTilts() { const R = this.roof(), m = this.mod(); if (!R || !m.Pmax) return null; this.LT = null; this.out.landTilt = '<div class="mute">جاري الحساب…</div>'; this.emit(); let W = null;
    try { const j = await this.getWeather(); W = PG.fromJSON(j, this.num('tz')).rows; } catch (e) { W = null; }
    const rows = [], q0 = JSON.parse(JSON.stringify(R)); Object.assign(q0.lay, { fill: 'max', arrAuto: '1' }); delete q0.lay.nMan; delete q0.lay.shift; delete q0.lay.nUse;
    for (let t = 10; t <= 45; t += 5) { let best = null; for (const orient of R.lay.gEdge ? [q0.lay.orient || 'P'] : ['P', 'L']) for (let nr = 1; nr <= 4; nr++) { const q = JSON.parse(JSON.stringify(q0)); q.lay.orient = orient; q.lay.nr = nr; const Y = this.layoutOf(q, m, null, t, null); if (Y && Y.nr === nr && (!best || Y.n > best.n)) best = { n: Y.n, orient, nr }; }
      if (!best) continue; const ys = W ? C.simulate({ weather: W, module: { Pmax: 1000, gammaP: m.gammaP || -0.3, eff: 0.21 }, nModules: 1, tilt: t, azimuth: this.num('az') || 0, site: this.site() }).year.globEff : null;
      rows.push(Object.assign(best, { t, kWp: best.n * m.Pmax / 1000, ys, E: ys ? best.n * m.Pmax / 1000 * ys * 0.8 / 1000 : null })); }
    const cur = this.num('tilt'), bE = rows.filter(r => r.E).sort((a, b) => b.E - a.E)[0];
    this.out.landTilt = '<table><thead><tr><th>الميل</th><th>الترتيب</th><th class="n">ألواح</th><th class="n">MWp</th><th class="n">إشعاع على اللوح kWh/m²/سنة</th><th class="n">إنتاج تقريبي MWh/سنة (PR 0.8)</th></tr></thead><tbody>'
      + rows.map(r => '<tr' + (r === bE ? ' style="background:#dcfce7"' : r.t === cur ? ' style="background:#eef2ff"' : '') + '><td>' + r.t + '°' + (r.t === cur ? ' (الحالي)' : '') + '</td><td>' + (r.orient === 'L' ? 'عرضي' : 'طولي') + ' × ' + r.nr + '</td><td class="n">' + r.n + '</td><td class="n">' + fmt(r.kWp / 1000, 2) + '</td><td class="n">' + (r.ys ? fmt(r.ys, 0) : '—') + '</td><td class="n">' + (r.E ? fmt(r.E, 0) : '—') + '</td></tr>').join('') + '</tbody></table>'
      + (bE ? '<div class="mute">الأخضر = أكثر إنتاج من نفس الأرض. ميل أقل = صفوف أقرب وألواح أكثر، بس كل لوح بينتج أقل شوي؛ أقل من 10° الغبار بيقعد على الألواح. الحساب للمقارنة بس، والمحاكاة الكاملة بتبويب 6.</div>' : '');
    this.LT = { rows, best: bE, key: this.ltKey() }; this.emit(); return this.LT; }
  /* the tilt table belongs to the land, module and site it was worked out for: any change to those drops it (no stale numbers, no stale apply button) */
  ltKey() { const R = this.roof(); return JSON.stringify([R && R.pts, this.f.modP, this.f.lat, this.f.lon, this.f.ns, this.f.mount]); }
  ltFresh() { if (this.LT && this.LT.key !== this.ltKey()) { this.LT = null; this.out.landTilt = ''; } return this.LT; }
  /* a MW plant whose drawn land holds fewer modules than the design: the plant (blocks, stations, SLD, 3D, execution) would only cover the drawn part */
  plantGap(R) { R = R || this.roof(); const c = this.lastC; if (!R || !R.pts || R.pts.length < 3 || !c || !(c.nModules > 0) || !this.groundFill()) return null; const Y = this.roofLayout(R); const n = Y ? Y.n || 0 : 0; if (n >= c.nModules) return null;
    const P = (this.mod() || {}).Pmax || 0; return { drawn: n, need: c.nModules, kwDrawn: n * P / 1000, kwNeed: c.kWp, ha: Math.abs(RF.area(R.pts)) / 10000 }; }
  /* the smallest rectangle (aspect w/l, turned rot rad) that holds N modules at the plant's row spacing and roads → { w, l, n } (same search the assistant's draw_roof for_kwp uses) */
  landFit(N, asp, rot, R0) { asp = asp > 0 ? asp : 1.5; rot = rot || 0; R0 = R0 || this.roof() || RF.blankRoof(); const m = this.mod(), rc = Math.cos(rot), rs = Math.sin(rot), r2 = v => Math.round(v * 100) / 100;
    const rect = (W, Lh) => [[-W / 2, -Lh / 2], [W / 2, -Lh / 2], [W / 2, Lh / 2], [-W / 2, Lh / 2]].map(([x, y]) => [r2(x * rc - y * rs), r2(x * rs + y * rc)]);
    const fitWL = (W, Lh) => { const q = JSON.parse(JSON.stringify(R0)); q.pts = rect(W, Lh); Object.assign(q.lay, { fill: 'max', off: [], edge: RF.frontEdge(q.pts), azMode: 'edge' }); if (!R0.pts.length) q.lay.gEdge = 1; delete q.lay.nMan; delete q.lay.nReq; delete q.lay.shift; delete q.lay.nUse; const Y = this.layoutNC(q); return Y ? Y.n : 0; }, fit = A => fitWL(Math.sqrt(A * asp), Math.sqrt(A / asp));
    let A = Math.max(10000, N * (m.L || 2.4) * (m.W || 1.13) / 0.45), n = fit(A); for (let k = 0; k < 6 && !(n >= N && n <= N * 1.03); k++) { A *= n > 0 ? (N / n) * 1.01 : 1.5; n = fit(A); }
    for (let k = 0; k < 12 && n < N; k++) { A *= 1.02; n = fit(A); }
    let w = Math.ceil(Math.sqrt(A * asp)), l = Math.ceil(Math.sqrt(A / asp)); n = fitWL(w, l); for (let k = 0; k < 40 && n < N; k++) { w += 1; l = Math.ceil(w / asp); n = fitWL(w, l); } // check the rounded outline itself
    return { w, l, n, pts: rect(w, l) }; }
  /* «ارسم أرض تكفي المحطة»: the drawn land is replaced (one click, his choice — the land never grows by itself) by the smallest rectangle that holds the whole design, on the same spot */
  plantLand() { const R = this.roof(), c = this.lastC; if (!R || !c || !(c.nModules > 0)) return false; const N = c.nModules, L = this.landFit(N, 1.5, 0, R); if (!(L.n >= N)) { this.toast && this.toast('ما لقيت أرض بتكفي ' + N + ' لوح'); return false; }
    const cx = R.pts.length ? R.pts.reduce((a, p) => a + p[0], 0) / R.pts.length : 0, cy = R.pts.length ? R.pts.reduce((a, p) => a + p[1], 0) / R.pts.length : 0, n = JSON.parse(JSON.stringify(R));
    n.pts = L.pts.map(([x, y]) => [Math.round((x + cx) * 100) / 100, Math.round((y + cy) * 100) / 100]); n.lay.edge = 0; n.lay.azMode = 'edge'; Object.assign(n.lay, { fill: 'count', nMan: N, keepD: 1, off: [] }); delete n.lay.nReq; delete n.lay.shift; delete n.lay.nUse; delete n.lay.grow;
    this.roofSet(n); return true; }
  utilU() { const n = (k, d) => { const x = this.num(k); return x > 0 ? x : d; }, D = UT.DEF_UT, Pac = (this.inv() || {}).Pac || 0, topo = this.f.uTopo || (Pac >= 500 || (this.inv() || {}).nMPPT > 1 ? 'central' : 'string') /* auto: the inverters stand in the station's container, fed by the field boxes */, vAc = (this.inv() || {}).Vac, vA = vAc > 100 && (this.inv() || {}).phase !== '1ph' ? vAc : Pac >= 2000 ? 630 : Pac > 175 ? 800 : 400; // the inverter's own AC voltage from its datasheet, else by size: // auto: string inverters (≤ 175 kW like SUN2000-150K-MG0 → 400 V; 185–350 kW → 800 V) on the tables, central (≥ 500 kW) in the station
    return { vSrc: this.num('uVLV') > 0 ? 'typed' : 'auto', topo, cbIn: n('uCbIn', D.cbIn), blockMVA: n('uBlk', D.blockMVA), mvKV: n('uKV', (() => { const tf = this.trafo(); return tf && tf.need && tf.mv && tf.mv.kV <= 33 ? tf.mv.kV : D.mvKV; })()), feederMVA: n('uFdr', D.feederMVA), grid: this.f.uGrid || D.grid, pocKm: n('uPocKm', D.pocKm),
    road: this.f.uRoad === '0' ? 0 : n('uRoad', D.road), roadEvery: n('uRoadEvery', D.roadEvery), roadRows: this.f.uRoadRows === '' || this.f.uRoadRows == null ? D.roadRows : this.num('uRoadRows'), vLV: n('uVLV', vA), dvMain: n('uDvMain', D.dvMain), dvMV: n('uDvMV', D.dvMV), pf: D.pf, hvMW: n('uHvMW', D.hvMW), trMax: n('uTrMax', D.trMax), thdi: n('uThd', D.thdi) }; }
  /* site constants for the plant (editable; empty = defaults): ambient max (IRPP 50 °C), hottest-month and yearly mean air temperature and altitude from the
     nearest built-in PVGIS city (lib/engine/jo-tmy.js) when the site is within 60 km, else 35 °C / 22 °C / 0 m */
  utilSite() { const lat = this.num('lat'), lon = this.num('lon'), nc = lat != null && lon != null ? TMY.nearest(lat, lon) : null, c = nc && nc.km <= 60 ? nc.c : null, x = k => { const v = this.num(k); return v == null || this.f[k] === '' ? null : v; };
    const r1 = v => Math.round(v * 10) / 10, tMon0 = c ? r1(Math.max(...c.Tm)) : 35, tYr0 = c ? r1(c.Tm.reduce((a, b) => a + b, 0) / 12) : 22, alt0 = c ? c.el : 0;
    return { tMax: x('uTmax') != null ? x('uTmax') : DR.JO.tAirUtil, tMon: x('uTmon') != null ? x('uTmon') : tMon0, tYr: x('uTyr') != null ? x('uTyr') : tYr0, alt: x('uAlt') != null ? x('uAlt') : alt0, src: c ? c.key + ' (PVGIS, ' + Math.round(nc.km) + ' km)' : 'افتراضي' }; }
  /* a plant with batteries (hybrid or off-grid): the bank as it is entered, shared by the inverters; its cable current comes from the electrical design, else Pac ÷ (V × 0.95) × 1.25 */
  utilBat(v) { if (!this.hasBat()) return null; const n = this.num('bN') || 0, V = this.num('bV') || 0, k = this.num('bK') || 0; if (!(n > 0)) return null; const nI = this.num('nInv') || 1, Ib = V > 0 ? 1.25 * (v.Pac || 0) * 1000 / (V * 0.95) : 0, nm = ((this.optLabel && this.optLabel('batP')) || '').split(' — ')[0];
    return { n, perInv: n / nI, V, kWh: n * k, kWhInv: n * k / nI, name: /^([a-z]:\d+$|—|$)/.test(nm) ? '' : nm, Ib: Math.round(Ib), bus: busPick(Ib), pcs: this.pcsPlan() }; }
  utilPlan() { try { const R = this.roof(), c = this.lastC; if (!R || !c || !this.utilOn(R)) return null; const Y = this.roofLayout(R), m = this.mod(), v = this.inv(); if (!Y || !Y.n || !m.Isc || !v.Pac) return null;
      const U = this.utilU(), off = this.isOff() ? { nb: !this.hasBat() } : null, bat = this.utilBat(v), P = { tGnd: this.num('eTGnd') || 0, rho: this.num('eRho') || 0, tDC: this.num('eTDC') || 0 }, k = [this.RC && this.RC.k, JSON.stringify(U), JSON.stringify(P), JSON.stringify(this.utilSite()), [this.f.mFuse, this.f.mBif, this.f.uRear, this.f.uLPS, this.f.uIk, this.f.uTclr, this.f.uIkMin, this.f.uTup, this.f.uCti, this.f.uCurve, this.f.iOCPD, v.nMPPT].join(','), this.f.mech, this.f.sector, this.bills().join(','), this.repData ? this.repData.id : 0, this.num('ns'), this.num('nstr'), this.num('nInv'), v.Pac, (R.lay.loadPos || []).join(','), off ? 'off' : '', bat ? JSON.stringify(bat) : ''].join('|');
      if (this.UTC && this.UTC.k === k) return this.UTC.v; const site = this.utilSite(), dc = { fuseMax: this.num('mFuse') || 30, bif: (this.num('mBif') || 0) / 100, rear: this.f.uRear === '' || this.f.uRear == null ? 0.1 : this.num('uRear') / 100, lps: this.f.uLPS === '1', IkGrid: this.num('uIk') || 25, IkGridMin: this.num('uIkMin') || 0, tUp: this.num('uTup') || 1, cti: this.num('uCti') || 0.3, relCurve: this.f.uCurve || 'SI', tClr: this.num('uTclr') || 0.5, invOCPD: this.num('iOCPD') || 0 }, o = { dc, nMPPT: v.nMPPT, IscMPPT: v.IscMPPT || v.ImaxMPPT || 0, Y, toW: RF.toW, ns: this.num('ns'), nstr: this.num('nstr'), nInv: this.num('nInv') || 1, m, Pac: v.Pac, kWp: c.kWp, poc: R.lay.loadPos || null, U, P, site, off, bat }, T = UT.plan(o);
      if (T) { const LR = this.repData, Ysp = LR && LR.sim && LR.sim.kWp ? LR.sim.year.eOut / LR.sim.kWp : null;
        try { T.cmp = UT.compare(Object.assign({}, o, { Voc: m.Voc, betaVoc: m.betaVoc, tMin: this.num('tMin'), Ysp }), T); } catch (e) { T.cmp = null; }
        T.site = site; T.wheel = this.wheelCheck(T); if (T.net) { const nm = l => { const t = (this.optLabel && this.optLabel(l) || '').split(' — ')[0]; return /^[a-z]:\d+$/.test(t) ? '' : t; }; T.net.modI = { name: nm('modP'), P: m.Pmax, Voc: m.Voc, Vmp: m.Vmp, Isc: m.Isc, Imp: m.Imp, L: m.L, W: m.W, bVoc: m.betaVoc, tMin: this.num('tMin') }; T.net.invI = { name: nm('invP'), Pac: v.Pac, nMPPT: v.nMPPT, Vmax: v.Vmax }; } }
      this.UTC = { k, v: T }; return T; } catch (e) { return null; } }
  utilReport() { return UT.report(this.utilPlan(), fmt, esc); }
  /* wheeling (off-site net value, mech netOff) on a plant: REG 58/2024 art.3–4 — allowed sectors, ≥ 30 kW, and AC ≤ the sector's share (50 % for non-domestic)
     of the last 12 months' average consumption at 150 kWh per kW. A plant bigger than that can't be wheeled as one system: warn. */
  wheelCheck(T) { if (this.isOff() || this.f.mech !== 'netOff') return null; const M = J.MECH.netOff, sec = this.f.sector, dom = J.isDomestic(sec), cp = M.capPct[dom ? 'domestic' : 'other'];
    const b = this.bills(), avg = b.reduce((a, x) => a + x, 0) / 12, capKW = avg * cp / J.SIZING.kWhPerKWMonth, okSec = M.sectors.indexOf(sec) >= 0, kw = T.kWac;
    const over = capKW > 0 ? kw > capKW + 1e-6 : null, tr = T.grid === 'hv132';
    return { sector: sec, sector_ok: okSec, cap_pct: cp, avg_kwh_month: Math.round(avg), cap_kW_ac: Math.round(capKW), plant_kW_ac: Math.round(kw), over, ratio: capKW > 0 ? Math.round(kw / capKW * 100) / 100 : null,
      charge: tr ? J.WHEEL.v.t2d : J.WHEEL.v.dist, src: M.src,
      msg: !okSec ? '⚠ الوشاح (صافي القيمة خارج الموقع) مش مسموح لقطاع «' + sec + '»: بس صناعي صغير/متوسط، زراعي، فنادق (REG58 م3)'
        : !(capKW > 0) ? '⚠ أدخل استهلاك آخر 12 شهر عشان نتحقق من حد الوشاح' : over ? '⚠ قدرة المحطة ' + fmt(kw / 1000, 2) + ' MWac أعلى من حد الوشاح ' + fmt(capKW / 1000, 2) + ' MWac (' + Math.round(cp * 100) + '٪ من معدل الاستهلاك الشهري ' + fmt(avg, 0) + ' ك.و.س ÷ 150): صغّر المحطة للحد، أو بيع الباقي باتفاقية شراء مع NEPCO (تصدير الكل)'
        : '✓ قدرة المحطة ضمن حد الوشاح (' + fmt(capKW / 1000, 2) + ' MWac)' }; }
  gridCap(Pmax, R) { if (this.isOff() || !(Pmax > 0)) return null; if (CN.isFirst(this, R || this.roof())) return null; /* nothing entered yet: the first drawing shows what the roof holds */ if (this.utilOn()) return null; /* a utility plant sells under a NEPCO PPA (IPP): the Reg 58 rooftop/net-metering caps don't apply */ if (this.domGrid()) { const b = this.basis(), ph = (b === 'max' && this.f.dPh) || (b === 'kwp' || this.f.btype !== 'apt' ? '3ph' : this.hasCons() ? this.subPh() /* an apartment with its own bills: the phase those bills give, like its design */ : '1ph'), /* the drawing may grow to the 3-phase cap (house / villa / farm, or any typed / drawn size, apartments too, so it can switch back up) unless the user chose the single-phase max */ kw = J.ampLimitKW(ph), dc = J.SIZING.dcacMax[ph]; return { n: Math.floor(1000 * kw * dc / Pmax + 1e-9), kw, ac: kw, dc, ph, by: 'amp' }; } // homes/villas: the drawing goes up to the EMRC cap; the bills follow what is drawn
    /* covering the whole surface: bills the tool itself set to an earlier drawn / typed size are not the client's consumption, so they don't limit it; the client's own (kept in billsSave) do */
    let own = null; if (this.f.dBasis === 'kwp' && RF.isOver((this.roof() || {}).lay)) { try { const S0 = JSON.parse(this.f.billsSave || 'null'), v = ((S0 && S0.b) || []).filter(x => x !== '' && x != null).map(x => +x || 0); /* a month entered as 0 counts in the average, a blank one doesn't, like bills() */ if (v.length) { const a = v.reduce((p, x) => p + x, 0) / v.length; own = S0.b.map(x => x === '' || x == null ? a : +x || 0); } } catch (e) { own = null; } if (!own) return null; }
    const ph = this.subPh(), z = this.emrcSize(own), kw = z && z.kwAllowed > 0 && isFinite(z.kwAllowed) ? z.kwAllowed : J.isDomestic(this.f.sector) ? J.ampLimitKW(ph) : null;
    if (!kw) return null; const dc = J.SIZING.dcacMax[ph] || 1.2, ac = this.lastC && this.lastC.kWac > 0 && !RF.isOver((this.roof() || {}).lay) /* covering the whole surface: the inverters follow the modules, only the scheme's own limit stays */ ? Math.min(kw, this.lastC.kWac) : kw; return { n: Math.floor(1000 * ac * dc / Pmax + 1e-9), kw, ac, dc, ph, by: ac < kw - 1e-6 ? 'inverter' : 'emrc', mech: this.f.mech, cons: z ? z.kwByConsumption < z.kwAmp : false }; } // panels follow the AC the EMRC allows and the inverter installed
  // structure height limits: ground/farm and rooftops in Amman → front 2 m, rear 3 m; rooftops elsewhere → one table up to a 4 m rear edge; or the user's own values
  hLim(R) { R = R || this.roof(); const L = (R && R.lay) || {}, g = this.f.mount === 'ground', amm = +this.f.city === 1;
    if (L.hLim === 'custom') return { f: +L.hF > 0 ? +L.hF : 2, r: +L.hR > 0 ? +L.hR : 3, src: 'custom', g };
    return g ? { f: 2, r: 3, src: 'ground', g } : amm ? { f: 2, r: 3, src: 'amman', g } : { f: 4, r: 4, src: 'out', g }; }
  roofLayout(R) { R = R || this.roof(); if (!R || R.pts.length < 3) return null; const m0 = this.mod(), m = m0.L && m0.W ? m0 : (this.getModSpec(this.f.modP) || { L: 2.382, W: 1.134, Pmax: 620 }), n = this.lastC ? this.lastC.nModules : null, t = CN.tiltOf(this, R),
      gc = this.gridCap(m.Pmax, R), k = [JSON.stringify(R), t, m.L, m.W, m.Pmax, n, this.num('lat'), this.f.mount, this.f.city, gc ? gc.n : '', this.f.uMode, this.f.uRoad, this.f.uRoadEvery, this.f.uRoadRows, this.f.uShade, this.f.ns].join('|'); this.RC = this.RC || {};
    if (this.RC.k !== k) { let Y = this.layoutOf(R, m, n, t, gc); const A = this.groundArr(R, Y, m, n, t, gc);
      if (A && JSON.stringify(R) === JSON.stringify(this.roof())) { R.lay.orient = A.orient; R.lay.nr = A.nr; R.lay.arrWas = A.was; this.f.roof = JSON.stringify(R); Y = A.Y; // saved quietly with the project (no undo step: the drawing just found a fuller arrangement)
        const k2 = [JSON.stringify(R)].concat(k.split('|').slice(1)).join('|'); this.RC = { k: k2, Y }; return Y; }
      this.RC = { k, Y }; }
    return this.RC.Y; }
  /* ground: when the land can't hold the design (or is filled to the max), try every number of modules up the slope (land drawn from now on stays portrait, landscape is only picked by hand; older land also tried landscape),
     1 to as many modules up the slope as the height limit allows — at the same tilt and row spacing rules, and keep the one with the most modules.
     Stops once the engineer picks the orientation or rows by hand (lay.arrAuto '0'). */
  groundArr(R, Y, m, n, t, gc) { if (!R || !R.lay || R.lay.arrAuto === '0' || !Y || !this.groundFill() || !this.hLim(R).g) return null; const full = R.lay.fill === 'max' || (R.lay.fill === 'count' && !(+R.lay.nMan > Y.n));
      if (!(n > Y.n) && !full) return null; if ((n || Y.n) > 40000) return null; // a big plant on big land already fits; don't redo a 100k-module layout 8 times
      let best = { n: Y.n, Y, orient: R.lay.orient || 'P', nr: +R.lay.nr || 2 };
      for (const orient of R.lay.gEdge ? [best.orient] : ['P', 'L']) for (let nr = 1; nr <= 4; nr++) { if (orient === best.orient && nr === best.nr) continue; const q = JSON.parse(JSON.stringify(R)); q.lay.orient = orient; q.lay.nr = nr; const Yq = this.layoutOf(q, m, n, t, gc);
        if (Yq && Yq.n > best.n && Yq.nr === nr) best = { n: Yq.n, Y: Yq, orient, nr }; }
      if (best.Y === Y) return null; return { orient: best.orient, nr: best.nr, Y: best.Y, was: { orient: R.lay.orient || 'P', nr: +R.lay.nr || 2, n: Y.n } }; }
  layoutNC(R) { const m0 = this.mod(), m = m0.L && m0.W ? m0 : (this.getModSpec(this.f.modP) || { L: 2.382, W: 1.134, Pmax: 620 }), t = CN.tiltOf(this, R); return this.layoutOf(R, m, this.lastC ? this.lastC.nModules : null, t, this.gridCap(m.Pmax, R)); } // a layout without touching the cache
  layoutOf(R, m, n, t, gc) { const H = this.hLim(R), o = { tilt: t, L: Math.max(m.L || 0, m.W || 0), W: Math.min(m.L || 0, m.W || 0), Pmax: m.Pmax, nTarget: n, capN: gc ? gc.n : 0, lat: this.num('lat') || 32, regular: H.g, gnd: this.f.mount === 'ground', ns: H.g ? this.num('ns') || 0 : 0 }; // ground: tables hold whole strings
      // height rules: front edge ≤ H.f always; one table while its rear edge stays ≤ H.r, else split into arrays (rows) whose rear edge stays ≤ H.r
      const R1 = JSON.parse(JSON.stringify(R)); if ((+R1.lay.h1 || 0) > H.f) R1.lay.h1 = H.f;
      if (this.utilOn(R)) { const U = this.utilU(); R1.lay.road = U.road; R1.lay.roadEvery = U.roadEvery; R1.lay.roadRows = U.roadRows; if (this.f.uShade !== '10' && (+R1.lay.tFrom || 10) === 10 && (+R1.lay.tTo || 14) === 14) { R1.lay.tFrom = 9; R1.lay.tTo = 15; } } // utility plant: rows shade-free 9:00–15:00 on 21 Dec (the usual IPP spacing, GCR ≈ 0.5; 10–14 packs them at ≈ 0.63) // utility plant: maintenance roads through the field
      if (H.g && (R1.lay.azMode || 'edge') === 'edge' && !R1.lay.gEdge) R1.lay.azMode = 'south'; // land drawn before the rows followed its edge: due south, as it was designed
      const rear = Y => Y && Y.n ? Y.h1 + Y.S * Math.sin(Y.b) : 0, sb = Math.sin(t * Math.PI / 180), mS = R1.lay.orient === 'L' ? o.W : o.L, gY = +R1.lay.gapY || 0;
      const nrMax = sb > 0 ? Math.max(1, Math.floor((H.r - (+R1.lay.h1 || 0) + gY * sb) / ((mS + gY) * sb) + 1e-9)) : 6;
      const st = R1.lay.struct || 'auto', one = st === 'single' ? true : st === 'multi' ? false : !H.g;
      R1.lay.nr = Math.min(Math.max(1, +R1.lay.nr || 2), nrMax); // arrays: modules up the slope only as many as keep the rear edge ≤ the limit
      if (one && R1.lay.fill === 'count' && !+R1.lay.cs) R1.lay.cs = 1; // a count on a rooftop stays on one structure (older drawings saved cs 0 = rows)
      let Y = RF.layout(R1, Object.assign({ single: one }, o)), split = null;
      if (Y && Y.n && Y.single && rear(Y) > H.r + 1e-6 && H.g && st !== 'single') { const r0 = rear(Y), Y2 = RF.layout(R1, Object.assign({ single: false }, o)); if (Y2 && Y2.n) { split = { r0, nr: R1.lay.nr }; Y = Y2; } }
      if (Y && R.lay.pitchFit && R1.lay.fill === 'design' && n > 0 && Y.n < n && !Y.single && R1.lay.pitchMode !== 'manual') { // after a tilt change: same outline, same count → the rows close up as far as needed (never closer than the module depth + 5 cm)
        const at = p => { const R2 = JSON.parse(JSON.stringify(R1)); R2.lay.pitchMode = 'manual'; R2.lay.pitch = p; return RF.layout(R2, Object.assign({ single: false }, o)); }, p0 = Y.pitch; let lo = Y.D + 0.05, hi = p0, best = null; const Ylo = at(lo);
        if (Ylo && Ylo.n >= n) { best = Ylo; for (let i = 0; i < 9 && hi - lo > 0.02; i++) { const md = (lo + hi) / 2, Ym = at(md); if (Ym && Ym.n >= n) { lo = md; best = Ym; } else hi = md; }
          Y = best; Y.tight = { p0: Math.round(p0 * 100) / 100, p: Math.round(Y.pitch * 100) / 100, tf: (+R1.lay.tFrom || 10) + '–' + (+R1.lay.tTo || 14) }; } }
      if (Y && H.g && !R.lay.pitchFit && R1.lay.fill === 'design' && n > 0 && Y.n >= n && !Y.single && R1.lay.pitchMode !== 'manual' && !R1.lay.noSpread) { // ground, the design fits with land to spare: the rows spread over the whole land (wider spacing = less shade), up to twice the shade-free spacing
        const at = p => { const R2 = JSON.parse(JSON.stringify(R1)); R2.lay.pitchMode = 'manual'; R2.lay.pitch = Math.round(p * 100) / 100; return RF.layout(R2, Object.assign({ single: false }, o)); }, p0 = Y.pitch;
        if (n <= 30000) for (let k = 2; k >= 1.1 - 1e-9; k -= 0.1) { const Yk = at(p0 * k); if (Yk && Yk.n >= n) { Yk.pitchAuto = Y.pitchAuto; Y = Yk; Y.spread = { p0: Math.round(p0 * 100) / 100, p: Math.round(Y.pitch * 100) / 100 }; break; } } } // whole-string tables and roads make the count jump with the spacing: widest spacing that still takes every module
      if (Y) { Y.hLim = H; Y.rear = rear(Y); Y.split = split; Y.h1Cut = (+R.lay.h1 || 0) > H.f; Y.overLim = !!(Y.n && Y.single && Y.rear > H.r + 1e-6); }
      return Y; }
  /* best spot for the table on the roof: try spots over the whole roof (same count, one compact table), keep the one with the least shade from the
     parapet, the objects, the neighbouring buildings and the trees (sun of Dec / Mar / Jun), front-most on a tie */
  bestSpot() { const R = this.roof(); if (!R || R.pts.length < 3 || !this.lastC) return null; const m0 = this.mod(), m = m0.L && m0.W ? m0 : null; if (!m) return null;
    const N = this.lastC.nModules, t = this.num('tilt') || 0, lat = this.num('lat') || 32, xs = R.pts.map(p => p[0]), ys = R.pts.map(p => p[1]), bb = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const st = Math.max(1, Math.max(bb[2] - bb[0], bb[3] - bb[1]) / 12), seen = {}, out = [];
    for (let x = bb[0]; x <= bb[2] + 1e-6; x += st) for (let y = bb[1]; y <= bb[3] + 1e-6; y += st) { if (!RF.inside(R.pts, x, y)) continue;
      const R2 = JSON.parse(JSON.stringify(R)); Object.assign(R2.lay, { fill: 'count', nMan: N, cs: 1, pos: [Math.round(x * 100) / 100, Math.round(y * 100) / 100], off: [] }); delete R2.lay.shift; if (R2.lay.struct === 'multi') R2.lay.struct = 'auto'; delete R2.lay.nReq;
      const Y = this.layoutOf(R2, m, N, t, null); if (!Y || Y.n < N || !Y.tables.length) continue; const tb = Y.tables[0], kk = Math.round(tb.u0 * 4) + ':' + Math.round(tb.vF * 4); if (seen[kk]) continue; seen[kk] = 1;
      out.push({ pos: R2.lay.pos, sh: RF.quickShade(R2, Y, lat), vF: tb.vF, Y }); if (out.length > 60) break; }
    if (!out.length) return null; const vMax = Math.max(...out.map(o => o.vF)); out.sort((a, b) => a.sh - b.sh + (vMax - a.vF - (vMax - b.vF)) * 0.002);
    const cur = this.roofLayout(R), sh0 = cur && cur.n ? RF.quickShade(R, cur, lat) : null; return { best: out[0], sh0, n: out.length }; }
  /* several array shapes for the same module count: one table / several tables, portrait / landscape, low / raised over the objects — cheapest steel first */
  layoutAlts() { const R = this.roof(); if (!R || R.pts.length < 3 || !this.lastC) return []; const m0 = this.mod(), m = m0.L && m0.W ? m0 : null; if (!m) return [];
    const N = this.lastC.nModules, t = this.num('tilt') || 0, H = this.hLim(R), k = JSON.stringify([R.pts, R.bld, R.trees, R.lay.setback, R.lay.az, R.lay.azMode, R.lay.az0, R.lay.edge, N, t, m.L, m.W, this.f.mount, this.f.city, R.lay.hLim, R.lay.hF, R.lay.hR]);
    if (this.ALT && this.ALT.k === k) return this.ALT.v;
    const ob = (R.bld || []).filter(b => b.ref !== 'ground' && b.kind !== 'opening' && b.kind !== 'keepout' && !b.block), hObj = ob.reduce((a, b) => Math.max(a, +b.h || 0), 0), hi = hObj > 0 ? Math.min(H.f, Math.round((hObj + 0.3) * 20) / 20) : 0;
    const hs = [Math.min(H.f, 0.5)].concat(hi > 0.6 ? [hi] : []), out = [];
    for (const st of ['single', 'multi']) for (const orient of ['P', 'L']) for (const h1 of hs) for (const nr of st === 'single' ? [0] : [1, 2, 3, 4]) {
      const R2 = JSON.parse(JSON.stringify(R)); delete R2.lay.over; Object.assign(R2.lay, { struct: st, orient, h1, fill: 'count', nMan: N, off: [] }); delete R2.lay.nReq; if (st === 'single') R2.lay.cs = h1 > 0.6 ? 2 : 1; else { R2.lay.cs = 0; R2.lay.nr = nr; }
      const Y = this.layoutOf(R2, m, N, t, null); if (!Y || Y.n < N || Y.rear > H.r + 1e-6) continue; if (st === 'multi' && Y.nr !== nr) continue;
      const key = [Y.tables.length, Y.nr, orient, Y.single ? 1 : 0, h1].join('|'); if (out.some(o => o.key === key)) continue;
      const ST = RF.structure(Y, R2.lay); out.push({ key, lay: { struct: st, orient, h1, nr: st === 'single' ? (+R.lay.nr || 2) : nr, cs: R2.lay.cs }, R: R2, Y, kg: ST ? ST.steelKg : 0, tables: Y.tables.length, rear: Y.rear, over: h1 > 0.6 }); }
    out.sort((a, b) => a.kg - b.kg); const v = out.slice(0, 6); this.ALT = { k, v }; return v; }
  useAlt(o) { const R = this.roof(); if (!R || !o) return; this.snap(); RF.overOff(R.lay); Object.assign(R.lay, o.lay, { fill: 'count', nMan: this.lastC ? this.lastC.nModules : R.lay.nMan, off: [] }); delete R.lay.nReq; this.roofSet(R); }
  /* system size typed before drawing (e.g. 20 kWp): the closest module count that gives equal strings on a real inverter design */
  designKWp(kw, keep) { kw = +kw; const kT0 = this.f.kwpT; if (!keep) this.set('kwpT', kw > 0 ? String(kw) : ''); if (!this.mod().Pmax) { const c = this.modCands()[0]; if (c && c.val) { this.set('modP', c.val); this.setMod(); this.modAuto = true; } } const m = this.mod(); if (!m.Pmax) return { ok: false, msg: 'اختار اللوح أول (تبويب النظام).' }; if (!(kw > 0)) return { ok: false, msg: 'اكتب حجم النظام بالـ kWp.' };
    if (!keep) { this.snap(); if (this.lastC && Math.abs(this.kwpNow() - kw) > 0.05) BS.prevPush(this, { kwpT: kT0 }); this.eChg = false; this.pitchFree(); } // the typed size replaces any consumption edit still waiting for the auto design: a later tilt / azimuth / scheme change must keep this size, not redesign from the bills
    if (this.isOff() && !this.isPump() && this.f.dBasis !== 'draw' && !keep) { const has = this.loadsDaily() > 0 || this.billsFilled() > 0; if (has && !this.f.billsSave) this.set('billsSave', JSON.stringify({ cm: this.cmode, b: Array.from({ length: 12 }, (_, i) => this.f['b' + i] ?? '') })); this.set('dBasis', 'draw'); this.set('eK', ''); } // off-grid: the typed size drives, the bills follow it (the client's are kept)
    const ph1 = this.domGrid() ? this.subPh() : null; this.billsFor(Math.min(kw, Math.max(1, Math.round(kw * 1000 / m.Pmax)) * m.Pmax / 1000)); const phMsg = this.phSwitchMsg(ph1);
    const N0 = Math.max(1, Math.round(kw * 1000 / m.Pmax)); let best = null;
    const apply = b => { if (b.val !== this.f.invP) { this.set('invP', b.val); this.setInv(); } this.set('nInv', b.n); this.set('ns', b.a.ns); this.set('nstr', b.a.nstrPerInv); this.RC = null; this.sysCheck(); return this.sysOk === 'ok'; };
    // nearest count first, and only a design that passes the full string check (voltages hot and cold inside the inverter window)
    // the closest real design to the typed size, from below or above (equal strings on every inverter makes steps), the same answer every time it is typed
    const seen = {}, C = []; for (const k of [1, 1.003, 1.006, 1.01, 1.02, 1.035, 1.05]) { const b = this.pickCfg(Math.max(1, Math.ceil(N0 * k)), N0), key = b && b.val + '|' + b.n + '|' + b.a.nModules; if (!b || seen[key]) continue; seen[key] = 1; C.push(b); }
    const gp = b => Math.round(Math.abs(b.a.nModules - N0) / Math.max(1, N0 * 0.01)), rr = b => b.dcac >= 1 - 1e-6 ? 0 : 1 + Math.round((1 - b.dcac) / 0.05); C.sort((a, b) => gp(a) - gp(b) || (String(a.val).startsWith('p:') ? 1 : 0) - (String(b.val).startsWith('p:') ? 1 : 0) || rr(a) - rr(b) || a.n - b.n || a.kac - b.kac || Math.abs(a.a.nModules - N0) - Math.abs(b.a.nModules - N0));
    for (const b of C) if (apply(b)) { best = b; break; }
    if (!best) for (let d = 1; d <= N0 && !best; d++) for (const N of [N0 + d, N0 - d]) { if (N < 1 || best) continue; const b = this.pickCfg(N, N0); if (!b || seen[b.val + '|' + b.n + '|' + b.a.nModules]) continue; seen[b.val + '|' + b.n + '|' + b.a.nModules] = 1; if (apply(b)) best = b; if (Object.keys(seen).length > 40) break; }
    if (!best) { best = this.pickCfg(N0, N0); if (!best) return { ok: false, msg: 'ما لقيت انفيرتر بيستوعب ' + N0 + ' لوح بهاللوح.' }; apply(best); }
    this.roofFollow(); { const R1 = this.roof(); if (R1 && R1.lay && (R1.lay.off || []).length) { R1.lay.off = []; this.set('roof', JSON.stringify(R1)); } } this.RC = null; this.sysCheck(); CN.place(this); const fmsg = this.sizeFollow();
    // the drawing follows the typed size: it shows as many modules as the roof takes; the design keeps the typed kWp (the rest needs more area)
    let rmsg = '', land = null; const R = this.roof(); if (R && R.pts.length > 2) { const Y = this.roofLayout(R), want = best.a.nModules;
      if (Y && Y.gridCapN && Y.n >= Y.gridCapN && Y.n < want) { this.inKwp = true; try { this.syncRoof(); } finally { this.inKwp = false; } rmsg = ' ⚠ حد الهيئة لهالاستهلاك ' + Y.gridCapN + ' لوح بس، فالتصميم ' + (this.lastC ? this.lastC.nModules : Y.n) + ' لوح.'; }
      else if (Y && Y.n < want) { const gnd = this.f.mount === 'ground', A = Math.abs(RF.area(R.pts)), mL = Math.max(m.L || 0, m.W || 0), mW = Math.min(m.L || 0, m.W || 0), needA = A * want / Math.max(1, Y.n);
        land = { cap: Y.n, kw: Y.n * m.Pmax / 1000, want, A, needA, gnd };
        rmsg = ' ⚠ ' + (gnd ? 'الأرض المرسومة ' : 'السطح المرسوم ') + fmt(A, 0) + ' m²' + (gnd ? ' (' + fmt(A / 10000, 2) + ' هكتار)' : '') + (gnd ? ' بتساع' : ' بيساع') + ' بالحد الأقصى ' + Y.n + ' لوح = ' + fmt(land.kw, 2) + ' kWp'
          + ' بطول الـ string الحالي ' + best.a.ns + ' لوح (اللوح ' + fmt(mL, 2) + ' × ' + fmt(mW, 2) + ' m بـ ' + m.Pmax + ' W، الميل ' + fmt(this.num('tilt') || 0, 0) + '°' + (Y.pitch && !Y.single ? '، الصفوف كل ' + fmt(Y.pitch, 2) + ' m بدون ظل' : '') + '، وكل طاولة strings كاملة).'
          + ' الحجم اللي طلبته ' + want + ' لوح بده ' + (gnd ? 'أرض' : 'مساحة') + ' تقريباً ' + (gnd && needA >= 10000 ? fmt(needA / 10000, 2) + ' هكتار' : fmt(needA, 0) + ' m²') + '. التصميم ضل على حجمك، والـ ' + (want - Y.n) + ' لوح الباقيين ما إلهم مكان: ' + (gnd ? 'كبّر الأرض' : 'كبّر الرسمة أو ارفع الهيكل ("⬆ ارفع وكبّر")') + '، أو اضغط "صمّم على أكبر حجم بتساعه" وبجرّب كل أطوال الـ strings.' + this.landscapeHint(R, m, want, Y.n); }
      else if (Y) rmsg = ' ✓ الرسمة اتحدثت: ' + Y.n + ' لوح على ' + Y.tables.length + (Y.tables.length > 1 ? ' طاولات' : ' طاولة') + (Y.spread ? '، موزعين على الأرض كلها (الصفوف كل ' + fmt(Y.spread.p, 2) + ' m بدل ' + fmt(Y.spread.p0, 2) + ' m، يعني ظل أقل)' : '') + '.'; }
    this.out.kwLand = land;
    this.simLater && this.simLater(); if (!keep) this.askLater(); this.emit();
    const kwp = (this.lastC ? this.lastC.nModules : best.a.nModules) * m.Pmax / 1000; return { ok: true, land, msg: phMsg + '✓ النظام صار ' + best.a.nModules + ' لوح = ' + fmt(kwp, 2) + ' kWp (طلبت ' + fmt(kw, 2) + '): ' + best.a.ns + ' × ' + best.a.nstrPerInv + ' string × ' + best.n + ' انفيرتر ' + (this.optName(best.val) || '') + '.' + (Math.abs(kwp - kw) > kw * 0.08 ? (isFinite(best.allow) && kwp < kw && Math.floor(best.allow * (this.dcacLim() || 1.2) * 1000 / m.Pmax + 1e-9) < N0 ? ' ⚠ حد الهيئة لهالاشتراك ' + fmt(best.allow, 2) + ' kW AC × DC/AC ' + (this.dcacLim() || 1.2) + '، فما بينفع أكبر من هيك بنظام مربوط على الشبكة (إلا بنظام منفصل).' : ' ⚠ هاد أقرب ترتيب بالانفيرترات اللي بالقاعدة (strings متساوية و DC/AC ≤ ' + (this.isOff() ? (this.num('dcMaxOG') || 2) : (this.dcacLim() || 1.3)) + ').') : '') + (rmsg || ' ارسم السطح وبيتوزع عليه.') + (fmsg || '') + this.billsAt(kw) }; }
  /* land kept portrait that is too small for the size: says how many more the same land takes with the modules laid landscape (his to pick, never switched alone) */
  landscapeHint(R, m, want, n0) { if (this.f.mount !== 'ground' || !R.lay.gEdge || (R.lay.orient || 'P') !== 'P' || want > 40000) return ''; let b = 0;
    for (let nr = 1; nr <= 4; nr++) { const q = JSON.parse(JSON.stringify(R)); q.lay.orient = 'L'; q.lay.nr = nr; const Y = this.layoutOf(q, m, want, this.num('tilt') || 0, this.gridCap(m.Pmax, q)); if (Y && Y.nr === nr && Y.n > b) b = Y.n; }
    return b > n0 * 1.03 ? ' ولو قلبت الألواح عرضي (Landscape) من «الألواح والهيكل»، نفس الأرض بتساع ' + b + ' لوح.' : ''; }
  /* «صمّم على اللي بتساعه الأرض»: the biggest real design whose modules all fit on the drawn land / roof (string length changes the whole-string tables, so a few tries) */
  kwpFitLand() { const L = this.out.kwLand, P = this.mod().Pmax, R = this.roof(); if (!L || !P || !R) return { ok: false, msg: 'ما في حساب للأرض.' };
    const capAt = ns => { const ns0 = this.f.ns, q = JSON.parse(JSON.stringify(R)); this.f.ns = String(ns); Object.assign(q.lay, { fill: 'max' }); delete q.lay.nMan; delete q.lay.nReq; try { const Y = this.layoutNC(q); return Y ? Y.n : 0; } finally { this.f.ns = ns0; } }, memo = {}, cap = ns => memo[ns] ?? (memo[ns] = capAt(ns));
    const top = Math.max(L.cap, ...[10, 12, 14, 16, 18, 20, 22, 24, 26, 28].map(cap)); let d = null; // the land holds a different count for each string length (tables carry whole strings)
    for (let k = 1; k >= (R.lay.gEdge ? 0.4 : 0.7) - 1e-9; k -= 0.01) { const N = Math.floor(top * k); if (N < 1) break; const b = this.pickCfg(N, N, c => c.a.nModules <= cap(c.a.ns)); if (!b || b.a.nModules > cap(b.a.ns)) continue; // a design whose strings fill whole tables on this land
      d = this.designKWp(Math.round(b.a.nModules * P / 10) / 100); const Y = this.roofLayout(this.roof()), n = this.lastC ? this.lastC.nModules : 0; if (d.ok && Y && n && Y.n >= n) { this.out.kwLand = null; return d; } }
    return d || this.designKWp(L.kw); }
  /* undo: snapshots of the inputs and the drawing before each change (a burst of quick changes, e.g. a slider drag, is one step) */
  snap() { if (this.noSnap) return; const now = Date.now(), U = this.U = this.U || []; if (now - (this.uT || 0) < 600) { this.uT = now; return; } this.uT = now;
    const x = JSON.stringify({ f: this.f, loads: this.loads || [] }); if (U[U.length - 1] !== x) U.push(x); if (U.length > 80) U.shift(); }
  canUndo() { return !!(this.U && this.U.length); }
  undo() { const U = this.U || []; if (!U.length) return false; const o = JSON.parse(U.pop()); this.noSnap = true;
    try { Object.keys(o.f).forEach(k => { this.f[k] = o.f[k]; }); if (o.loads) this.loads = o.loads; this.RC = null; this.ALT = null; this.out.syncMsg = ''; this.sysCheck(); } finally { this.noSnap = false; this.uT = 0; } this.simLater(); this.emit(); return true; }
  roofShade() { const R = this.roof(), Y = this.roofLayout(R); if (!Y || !Y.n) return null; const k = this.RC.k + '|' + this.num('ns');
    if (this.RC.sk !== k) { this.RC.sk = k; this.RC.T = RF.shading(R, Y, { ns: this.num('ns') || 1 }); } return this.RC.T; }
  /* use the module count drawn on the roof in the system design: strings re-balanced, the inverter kept if it can take them,
     else more units of it, else the smallest suitable inverter (same phase; within the DC/AC limit; EMRC allowance for grid/hybrid) */
  /* best design for N modules on the roof: equal strings, within the inverter limits; keeps the current inverter if it uses (almost) all the modules, else the smallest AC */
  pickCfg(N, tgt, keep, most) { /* most = the design that uses the most of the N modules comes first (covering the whole surface) */ const m = this.mod(), T = this.T(), off = this.isOff(), lim0 = off ? (this.num('dcMaxOG') || 2) : (this.dcacLim() || 1.3), ph = off ? this.f.iPh : this.subPh(), cur = this.f.invP, curN = this.num('nInv') || 1;
    const z = off || this.utilOn() ? null : this.emrcSize(), allow = z && z.kwAllowed > 0 ? z.kwAllowed : Infinity, minAC0 = off ? Math.max(0, ...this.dailyProfile()) * 1.25 : 0; // off-grid: the inverter must still carry the peak load × 1.25
    const plant = sp => off && SU.plantInv(sp), cfg = (val, sp, n) => { if (!sp || !sp.Pac) return null; const lim = plant(sp) ? 1.35 : lim0, minAC = plant(sp) ? 0 : minAC0; const Nn = off || !isFinite(allow) ? N : Math.min(N, Math.floor(Math.min(n * sp.Pac, allow) * lim * 1000 / m.Pmax + 1e-9)); if (Nn < 1) return null; // grid-tied: never more modules than this inverter may carry under the EMRC allowance
      const a = S.autoLayout(m, sp, n, Nn, T); if (!a.ok || !a.nModules) return null;
      const kac = n * sp.Pac, dcac = a.nModules * m.Pmax / 1000 / kac, pdc = (sp.Pdc || sp.Pac * lim) * n;
      return { val, sp, n, a, kac, dcac, ok: a.nModules <= N && a.nModules >= Math.ceil(N * 0.9) && dcac <= lim + 1e-6 && a.nModules * m.Pmax / 1000 <= pdc + 1e-6 && kac >= minAC - 1e-6, emrc: kac <= allow + 1e-6 }; };
    const nsOf = (sp, small, max) => { const lim = plant(sp) ? 1.35 : lim0; const o = new Set(); for (let n = 1; n <= small; n++) o.add(n); if (sp && sp.Pac > 0) { const k = N * m.Pmax / 1000 / sp.Pac, lo = Math.max(1, Math.floor(k / lim) - 1), hi = Math.ceil(k / (off ? 0.5 : 0.8)) + 1; if (hi <= 600) for (let n = lo; n <= hi; n++) o.add(n); } return [...o].filter(n => !(max > 0) || n <= max).sort((a, b) => a - b); }, par = (sp, name) => off && !plant(sp) ? SU.parMax(name).max : 0; // battery inverters off the grid: never more in parallel than the datasheet allows // big plants: also the unit counts around the DC/AC window (a 5 MW field needs tens of inverters)
    const L = []; const curSp = this.inv(); if (!plant(curSp) && (!ph || !curSp.phase || curSp.phase === ph)) for (const n of nsOf(curSp, tgt > 0 ? 6 : curN + 8, par(curSp, this.optLabel('invP')))) { const c = cfg(cur, curSp, n); if (c) L.push(c); } // the current inverter only while it has the subscription's phase (a typed size can switch 3-phase ↔ single phase)
    this.invCands(this.stype() === 'grid' ? ['grid', 'hybrid'] : null).filter(x => x.val !== cur && this.compatInv(x.s) && (!ph || !x.s.phase || x.s.phase === ph)).forEach(x => { for (const n of nsOf(x.s, 6, par(x.s, x.name))) { const c = cfg(x.val, x.s, n); if (c) L.push(c); } });
    if (off && !L.some(c => c.ok && (!keep || keep(c)))) this.plantCands().forEach(x => { for (const n of nsOf(x.s, 6)) { const c = cfg(x.val, x.s, n); if (c) L.push(c); } }); // bigger than battery inverters can do in parallel
    if (keep) { const K = L.filter(keep); L.length = 0; L.push(...K); } // e.g. only designs whose strings fit the land
    const good = L.filter(c => c.ok && c.emrc);
    // grid-tied: never above the EMRC allowance; if the roof has more modules than any allowed design takes, use the allowed design with the most modules
    const legal = L.filter(c => c.emrc && c.a.nModules <= N && c.dcac <= lim0 + 1e-6 && c.a.nModules * m.Pmax / 1000 <= (c.sp.Pdc || c.sp.Pac * lim0) * c.n + 1e-6 && c.kac >= minAC0 - 1e-6).sort((a, b) => b.a.nModules - a.a.nModules || (a.val === cur ? 0 : 1) - (b.val === cur ? 0 : 1) || a.kac - b.kac);
    const pickFrom = good.length ? good : !off && legal.length ? legal.slice(0, 1) : L.filter(c => c.ok);
    const tol = Math.max(2, Math.ceil(N * 0.1)), u = c => N - c.a.nModules, same = c => c.val === cur ? (c.n === curN ? 0 : 1) : 2;
    const big = c => !off && c.dcac < (this.domGrid() ? 1 : 0.85) ? 1 : 0; // homes on the grid: an inverter bigger than the panels raises the EMRC allowance and the grid fee for nothing // grid-tied: an inverter far bigger than the array (DC/AC < 0.85) only if nothing else fits
    const gap = c => Math.round(Math.abs(c.a.nModules - tgt) / Math.max(1, tgt * 0.01)), gen = c => String(c.val).startsWith('p:') ? 1 : 0, rat = c => c.dcac >= 1 - 1e-6 ? 0 : 1 + Math.round((1 - c.dcac) / 0.05); // DC/AC between 1 and the limit all count as good, then the fewest inverters // within ±0.5 % of the typed size counts as the same; then a real inverter from the database before a generic one, then the fewest inverter units
    if (tgt > 0) pickFrom.sort((a, b) => big(a) - big(b) || gap(a) - gap(b) || gen(a) - gen(b) || rat(a) - rat(b) || a.n - b.n || a.kac - b.kac || Math.abs(a.a.nModules - tgt) - Math.abs(b.a.nModules - tgt) || String(a.val).localeCompare(String(b.val)));
    else if (most) pickFrom.sort((a, b) => big(a) - big(b) || u(a) - u(b) || (a.val === cur ? 0 : 1) - (b.val === cur ? 0 : 1) || gen(a) - gen(b) || a.n - b.n || a.kac - b.kac);
    else pickFrom.sort((a, b) => (u(a) <= tol ? 0 : 1) - (u(b) <= tol ? 0 : 1) || big(a) - big(b) || (big(a) && big(b) ? a.kac - b.kac : 0) || (a.val === cur ? 0 : 1) - (b.val === cur ? 0 : 1) || a.kac - b.kac || u(a) - u(b) || same(a) - same(b));
    const best = pickFrom[0] || L.filter(c => c.a.nModules <= N).sort((a, b) => b.a.nModules - a.a.nModules)[0]; return best ? Object.assign(best, { allow }) : null; }
  /* «عبّي فوق كل السطح»: modules over the whole drawn outline and over everything on it. The structure goes up just enough to clear the parapet and the
     objects it can clear within the height limit; what it can't clear is still covered, and overInfo() names it */
  fillOver() { const R = this.roof(); if (!R || R.pts.length < 3) return; const L = R.lay, H = this.hLim(R); delete L.hMan; delete L.fitD; if (!L.over) L.overH0 = +L.h1 || 0; L.over = 1; L.fill = 'max'; L.cs = 2; L.off = []; if (L.struct === 'multi' && !H.g) L.struct = 'auto';
    ['nMan', 'nReq', 'shift', 'nUse', 'pos', 'az0', 'grow', 'keepD', 'pitchFit'].forEach(k => { delete L[k]; });
    if (!H.g) { L.h1 = L.overH0; const Y = this.layoutNC(R), up = [+L.h1 || 0, (+R.hp || 0) + 0.1].concat(RF.overClash(R, Y).map(c => c.need)).filter(h => h <= H.f + 1e-6); L.h1 = Math.min(H.f, Math.ceil(Math.max(...up) * 20 - 1e-6) / 20); }
    this.hBusy = true; try { this.roofSet(R); } finally { this.hBusy = false; } }
  overInfo() { const R = this.roof(); if (!R || !RF.isOver(R.lay)) return null; const Y = this.roofLayout(R); if (!Y || !Y.n) return null; if (this.RC.ok === this.RC.k) return this.RC.ov; const A = Math.abs(RF.area(R.pts)), under = RF.overClash(R, Y), m = this.mod(), gc = this.gridCap(m.Pmax);
    const q = JSON.parse(JSON.stringify(R)); q.lay.fill = 'max'; q.lay.off = []; const Yf = this.layoutOf(q, m.L && m.W ? m : (this.getModSpec(this.f.modP) || { L: 2.382, W: 1.134, Pmax: 620 }), null, CN.tiltOf(this, R), null), full = Math.max(Y.n, Yf ? Yf.n : 0), open2 = +R.lay.over === 2; if (open2) q.lay.over = 1; const Yo = open2 ? this.layoutNC(q) : null; // what the whole surface takes, before the scheme's limit and the equal strings
    this.RC.ok = this.RC.k; return this.RC.ov = { n: Y.n, full, A, pct: A > 0 ? Y.n * Y.mU * Y.mS * Math.cos(Y.b) / A * 100 : 0, h1: Y.h1, ground: !!Y.gnd, capped: gc && full > gc.n ? gc.n : 0, around: Yo ? RF.overClash(q, Yo).filter(c => c.need > Y.h1 + 0.01) : [], hit: open2 ? [] : under.filter(c => c.need > Y.h1 + 0.01), open: under.filter(c => ['opening', 'keepout', 'panels'].includes(c.kind) && c.need <= Y.h1 + 0.01) }; }
  useRoofCount() { { const R0 = this.roof(); if (R0 && R0.lay && R0.lay.fill !== 'design' && !this.inKwp && this.f.kwpT) this.set('kwpT', ''); } // the drawing now drives the size
    const R = this.roof(); let m = this.mod(); if (!m.Pmax) { const c0 = this.modCands()[0]; if (c0 && c0.val) { this.set('modP', c0.val); this.setMod(); this.modAuto = true; m = this.mod(); } } let Y = R && R.pts.length > 2 ? this.roofLayout(R) : null;
    if (Y && R.lay.nUse && !(Y.shiftDrop > 0)) { delete R.lay.nUse; this.set('roof', JSON.stringify(R)); this.RC = null; Y = this.roofLayout(R); } // the block fits whole again (moved or turned back): the design takes all of it
    if (!Y || !Y.n) return { ok: false, msg: 'ما في ألواح على السطح.' }; if (!m.Pmax) return { ok: false, msg: 'اختار اللوح أول (تبويب النظام).' };
    const ph1 = this.domGrid() ? this.subPh() : null; if (R.lay.fill !== 'design') this.billsFor(Y.n * m.Pmax / 1000); // the drawing drives: the consumption follows it (bills set after the inverter is picked)
    const N = Y.n, cur = this.f.invP, best = this.pickCfg(N, 0, null, RF.isOver(R.lay)); if (!best) return { ok: false, msg: 'ما لقيت انفيرتر بيستوعب ' + N + ' لوح بهاللوح المختار.' }; const allow = best.allow;
    const changed = best.val !== cur;
    if (changed) { this.set('invP', best.val); this.setInv(); } this.set('nInv', best.n); this.set('ns', best.a.ns); this.set('nstr', best.a.nstrPerInv);
    const n2 = JSON.parse(this.f.roof); if (Y.shiftDrop > 0) { n2.lay.nUse = best.a.nModules; if (n2.lay.fill !== 'count') { n2.lay.fill = 'count'; n2.lay.nMan = (Y.n0 || Y.n + Y.shiftDrop) + (Y.nOff || 0); } this.set('roof', JSON.stringify(n2)); this.RC = null; this.sysCheck(); this.emit(); return { ok: true, msg: Y.turned && !(R.lay.shift && (+R.lay.shift[0] || +R.lay.shift[1])) ? '✓ المنظومة لفّت ' + Math.abs(Y.turned) + '° بنفس شكلها: ' + best.a.nModules + ' لوح (' + Y.shiftDrop + ' ما بيتسعوا على السطح بعد اللف، فشلت أعمدة كاملة من الطرف). رجّعها وبيرجعوا.' : '✓ المنظومة انزاحت: ' + best.a.nModules + ' لوح ظاهرين (' + Y.shiftDrop + ' طلعوا برّا السطح أو فوق جسم). رجّعها وبيرجعوا.' }; } // a moved block keeps its size; the design takes what is visible
    delete n2.lay.nUse; if (n2.lay.fill === 'count' && Y.n + (Y.nOff || 0) < +n2.lay.nMan) n2.lay.nReq = Math.max(+n2.lay.nReq || 0, +n2.lay.nMan); n2.lay.fill = 'count'; n2.lay.nMan = best.a.nModules + (Y.nOff || 0); n2.lay.cs = Y.plane || n2.lay.cs === 2 ? 2 : Y.single ? 1 : 0; this.set('roof', JSON.stringify(n2));
    this.sysCheck(); const bm = R.lay.fill !== 'design' ? this.billsAt(Y.n * m.Pmax / 1000) : ''; this.emit();
    const msg = this.phSwitchMsg(ph1) + '✓ التصميم صار ' + best.a.nModules + ' لوح = ' + fmt(best.a.nModules * m.Pmax / 1000, 2) + ' kWp: ' + best.a.ns + ' لوح بالـ string × ' + best.a.nstrPerInv + ' string × ' + best.n + ' انفيرتر' +
      (changed ? ' (انفيرتر جديد: ' + (this.optName(best.val) || best.val) + ')' : '') + ' — DC/AC ' + fmt(best.dcac, 2) + '.' + (best.a.nModules < N ? ' انشال ' + (N - best.a.nModules) + ' لوح لأن الـ strings لازم تكون متساوية.' : '') +
      (!best.ok ? ' ⚠ ما في انفيرتر بيستوعب كل الألواح ضمن الحدود؛ هاد أقرب خيار.' : !best.emrc ? ' ⚠ قدرة الانفيرتر فوق المسموح من الهيئة (' + fmt(allow, 2) + ' kW).' : '') + bm + ' شغّل المحاكاة من جديد.';
    return { ok: true, msg }; }
  /* +/− on the roof counter: the next module count that a real design can take exactly (equal strings, inverter limits), so the counter never shows a count the design can't build */
  nextCount(cur, dir) { if (!this.mod().Pmax) return cur + dir; for (let N = cur + dir, k = 0; N > 0 && k < 80; N += dir, k++) { const b = this.pickCfg(N); if (b && b.a.nModules === N) return N; } return dir > 0 ? cur + 1 : Math.max(1, cur - 1); }
  /* annual near-shading loss for the current roof drawing (same PVsyst shading table and hourly simulation; 1 kWp reference) */
  shadeLoss() { const T = this.roofShade(), Y = this.RC && this.RC.Y; if (!T || !Y) return Promise.resolve(null); const k = this.RC.sk + '|' + this.num('lat') + '|' + this.num('lon');
    if (this.RC.lk === k && this.RC.loss) return Promise.resolve(this.RC.loss);
    return this.getWeather().then(json => { const W = PG.fromJSON(json, this.num('tz')).rows, base = { weather: W, module: { Pmax: 1000, gammaP: -0.35, eff: 0.21 }, nModules: 1, tilt: Y.tilt, azimuth: Y.az, site: this.site() };
      const a = C.simulate(base).year, b = C.simulate(Object.assign({}, base, { shade: RF.shadeAdapter(T) })).year;
      const out = { near: a.globInc > 0 ? (b.globInc - b.globShd) / b.globInc : 0, elec: b.eNom > 0 ? b.lShdEl / b.eNom : 0, yA: a.eOut, yB: b.eOut, tot: a.eOut > 0 ? 1 - b.eOut / a.eOut : 0, fd: T.fd };
      this.RC.lk = k; this.RC.loss = out; return out; }); }
  /* every string on the 2D drawings: its name, 🔴 start (+) and ⚫ end (−) */
  strOpt(R) { const ns = this.num('ns'); if (!(ns > 0)) return null; const np = this.num('nstr') || 0, nI = this.num('nInv') || 1, U = this.utilOn && this.utilOn(R || this.roof()) ? this.utilPlan() : null;
    return { ns, nstr: np, nTot: np * nI || null, invOf: U ? U.strInv : null, multi: nI > 1 }; }
  shadeSim() { try { return RF.shadeAdapter(this.roofShade()); } catch (e) { return null; } }
  roofReport() { const R = this.roof(), Y = this.roofLayout(R); if (!Y || !Y.n) return ''; const ST = RF.structure(Y, R.lay), T = this.roofShade(), hor = RF.horizon(R, Y);
    let h = '<div class="card"><h2>مخطط السطح والألواح والهيكل <small>' + Y.n + ' لوح · ' + Y.tables.length + ' طاولة · ' + Y.rows + ' صف · Az ' + fmt(Y.az, 1) + '° · Tilt ' + fmt(Y.tilt, 1) + '°</small></h2>' +
      '<div class="sldw">' + RF.planSVG(R, Y, { structure: true, st: ST, strings: this.strOpt(R) }) + '</div></div>';
    h += '<div class="card"><h2>مقطع الهيكل المعدني <small>Section</small></h2><div class="sldw">' + RF.sectionSVG(Y, ST) + '</div><div class="sldw">' + RF.elevSVG(Y, ST) + '</div><div class="sldw">' + RF.tableSVG(Y, ST, this.fixOf(R)) + '</div>' + this.steelCard(Y, ST) + this.bomTable(ST) + '</div>';
    h += this.structCard(Y, ST);
    if (T) h += '<div class="card"><h2>الظلال القريبة <small>Near shadings — PVsyst method</small></h2><div class="sldw">' + RF.sunPathSVG(this.num('lat') || 32, T, hor) + '</div>' +
      '<div class="mute">معامل ظل الإشعاع المنتشر (diffuse) ' + fmt(T.fd * 100, 1) + '٪، والانعكاس الأرضي ' + fmt(T.fa * 100, 1) + '٪. الطريقة: ' + (T.elec === 'strings' ? 'حسب السلاسل (fraction for electrical effect ' + fmt(T.kEl * 100, 0) + '٪)' : 'خطية (Linear)') + '.</div></div>';
    return h; }
  /* structure price and system weight: steel from the drawing's BOM × JD/kg, and the JD/kWp market range for this structure type (DB → structures);
     roof load = modules (datasheet weight) + steel + clamps/bolts */
  /* 🔩 how the structure is fixed (rooftop: concrete bases + cement blocks; ground: by the soil, piles driven by a ramming machine …), lib/engine/fixing.js */
  fixOf(R) { R = R || this.roof(); if (!R || !R.pts || R.pts.length < 3) return null; const Y = this.roofLayout(R); if (!Y || !Y.n) return null; const ST = RF.structure(Y, R.lay), m = this.mod();
    const mr = this.f.modP && this.f.modP.indexOf('d:') === 0 ? this.dbRow('modules', this.f.modP) : null, kg = mr && +mr.weight_kg > 0 ? +mr.weight_kg : ((m.L || 2.38) * (m.W || 1.13)) * 12.2;
    return FX.fixing(Y, ST, R.lay, this.f.mount === 'ground', { modKg: kg }); }
  structEcon(Y, ST) { if (!Y || !Y.n || !ST) return null; const m = this.mod(), kWp = Y.n * (m.Pmax || 0) / 1000, D = this.DB.structures || [], h1 = +(this.roof() || { lay: {} }).lay.h1 || 0;
    const kind = this.f.mount === 'ground' ? 'ground' : h1 >= 1.5 ? 'elevated' : 'tilt', row = D.find(r => r.kind === kind && r.jd_per_kwp != null), sk = D.find(r => r.kind === 'steel_kg' && r.jd_per_kg != null);
    const DEF = { tilt: [43, 60, 85, 25], elevated: [100, 140, 210, 45], ground: [40, 55, 85, 40] }[kind], rng = row ? [+row.jd_per_kwp_lo || +row.jd_per_kwp, +row.jd_per_kwp, +row.jd_per_kwp_hi || +row.jd_per_kwp] : DEF.slice(0, 3);
    const jdKg = sk ? +sk.jd_per_kg : 1.3, mr = this.f.modP && this.f.modP.indexOf('d:') === 0 ? this.dbRow('modules', this.f.modP) : null, area1 = (m.L || 2.38) * (m.W || 1.13);
    const w1 = mr && +mr.weight_kg > 0 ? +mr.weight_kg : area1 * 12.2, modKg = Y.n * w1, accKg = ST.steelKg * 0.06 + Y.n * 0.6, totKg = modKg + ST.steelKg + accKg;
    return { kind, kWp, steelKg: ST.steelKg, jdKg, steelJD: ST.steelKg * jdKg, rng, estJD: rng.map(v => v * kWp), kgKWpRef: row && row.kg_per_kwp != null ? +row.kg_per_kwp : DEF[3], src: row ? row.source : 'تقدير', w1, w1src: mr && +mr.weight_kg > 0 ? 'داتا شيت' : 'تقدير 12.2 kg/m²',
      modKg, accKg, totKg, kgPerKWp: totKg / Math.max(1e-9, kWp), kgM2Array: totKg / Math.max(1e-9, Y.n * area1), kgM2Roof: totKg / Math.max(1e-9, Y.areaRoof || 1) }; }
  structCard(Y, ST) { const E = this.structEcon(Y, ST); if (!E) return ''; const K = { tilt: 'سطح مائل عادي', elevated: 'مرفوع فوق السطح', ground: 'أرضي' }[E.kind];
    return '<div class="card"><h2>سعر الهيكل ووزن النظام <small>' + K + ' · ' + fmt(E.kWp, 2) + ' kWp</small></h2><table><tbody>' +
      '<tr><td>الحديد من الرسمة (BOM)</td><td class="n">' + fmt(E.steelKg, 0) + ' kg × ' + fmt(E.jdKg, 2) + ' JD/kg = <b>' + fmt(E.steelJD, 0) + ' JD</b><div class="ex">↳ ' + fmt(E.steelKg / Math.max(1e-9, E.kWp), 1) + ' kg/kWp (المرجع لهالنوع ≈ ' + fmt(E.kgKWpRef, 0) + ' kg/kWp)</div></td></tr>' +
      '<tr><td>سعر السوق لهالنوع</td><td class="n">' + E.rng.map(v => fmt(v, 0)).join(' / ') + ' JD/kWp → ' + E.estJD.map(v => fmt(v, 0)).join(' / ') + ' JD<div class="ex">↳ أدنى / نموذجي / أعلى. ' + esc(E.src || '') + '</div></td></tr>' +
      '<tr><td>وزن الألواح</td><td class="n">' + fmt(E.modKg, 0) + ' kg <div class="ex">↳ ' + fmt(E.w1, 1) + ' kg للوح (' + E.w1src + ')</div></td></tr>' +
      '<tr><td>ملاقط وبراغي ووصلات</td><td class="n">' + fmt(E.accKg, 0) + ' kg</td></tr>' +
      '<tr><td><b>وزن النظام على السطح</b></td><td class="n"><b>' + fmt(E.totKg, 0) + ' kg</b> = ' + fmt(E.kgPerKWp, 0) + ' kg/kWp<div class="ex">↳ ' + fmt(E.kgM2Array, 1) + ' kg/m² تحت الألواح، و' + fmt(E.kgM2Roof, 1) + ' kg/m² موزّع على السطح كامل. قارنها بتحمّل السقف من المهندس الإنشائي (عادةً بلاطات السكن مصممة لأحمال حية 150–200 kg/m²).</div></td></tr>' +
      '</tbody></table><div class="mute">الأسعار تقديرية لحد ما توصل عروض من الورش (قاعدة البيانات ← الهياكل المعدنية). الحديد المحسوب بيشمل الأعمدة والمدادات المائلة (Rafters) والمدادات الأفقية والدعامات.</div></div>'; }
  /* the steel members with how much of their strength is used (lib/engine/steel.js) */
  steelCard(Y, ST) { if (!Y || !ST || !ST.chk) return ''; const C = ST.chk, u = C.u, P = C.P, m = this.mod(), kWp = Y.n * (m.Pmax || 0) / 1000, nf = ST.tables.reduce((a, t) => a + t.nf, 0), bad = Object.values(u).some(v => v > 1.001), sp = ST.tables.reduce((a, t) => Math.max(a, t.sp), 0);
    const row = (k, id, n) => u[id] == null ? '' : '<tr><td>' + k + '</td><td>' + esc(n) + '</td><td class="n ' + (u[id] > 1.001 ? 'bad' : 'okc') + '">' + fmt(u[id] * 100, 0) + '٪ ' + (u[id] > 1.001 ? '✗' : '✓') + '</td></tr>', N = k => ST.sec[k] ? ST.sec[k].n : '—';
    return '<div class="' + (bad ? 'warn' : 'info') + '">' + (bad ? '⚠ في عنصر استعماله فوق 100٪: ' + (ST.auto ? 'غيّر طريقة التثبيت أو قلّل الميل.' : 'كبّر المقطع أو قرّب الإطارات، أو رجّع التصميم تلقائي.') : 'الهيكل ناجح بالحساب الأولي') + '. إطار كل <bdi>' + fmt(sp, 2) + ' m</bdi>، عدد الأرجل بكل إطار <bdi>' + ST.nL + '</bdi>، المجموع <bdi>' + fmt(nf * ST.nL, 0) + '</bdi> رجل، والحديد <bdi>' + fmt(ST.steelKg / Math.max(1e-9, kWp), 1) + ' kg/kWp</bdi></div>' +
      '<table><thead><tr><th>العنصر</th><th>المقطع</th><th class="n">نسبة الاستعمال من قدرته</th></tr></thead><tbody>' + row('مدادات أفقية', 'rail', N('rail')) + row('رافتر مائل', 'raf', N('raf')) + row('أرجل', 'leg', N('leg')) + row('دعامة مائلة', 'br', N('br')) + row('ميلان الهيكل من دفع الريح', 'sway', 'المسموح: الارتفاع ÷ 100') + row('شد العمود من الأرض', 'pull', 'عمق الدك ' + fmt(ST.emb, 1) + ' m') + '</tbody></table>' +
      '<div class="mute">الحمل: ريح ' + fmt(P.v, 0) + ' m/s = ' + fmt(P.q, 2) + ' kPa، رفع ' + fmt(P.up, 2) + ' وضغط ' + fmt(P.dn, 2) + ' kPa على الطاولة (EN 1991-1-4 جدول 7.6). الترخيم المسموح L/200. القوى محسوبة بتحليل إطار (Stiffness method، نفس مبدأ STAAD.Pro) والحمل بمكان المدادات. تصميم أولي، والمهندس الإنشائي وفحص السحب بالموقع لازم يأكدوه قبل التصنيع.</div>'; }
  /* 📐 the designed table as a STAAD.Pro input file for the structural engineer (lib/engine/staad.js) */
  staadDownload(Y, ST) { if (typeof document === 'undefined') return; const M = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '), d = new Date(), t = staadFile(Y, this.roof().lay, ST, String(d.getDate()).padStart(2, '0') + '-' + M[d.getMonth()] + '-' + String(d.getFullYear()).slice(2)); if (!t) { this.toast('ما قدرت أقرأ أبعاد مقطع مكتوب بإيدك. اكتبه زي C 100×50×15×2 وجرّب كمان مرة', 'bad'); return; }
    const u = URL.createObjectURL(new Blob([t], { type: 'text/plain' })), a = document.createElement('a'); a.href = u; a.download = 'structure-' + ((this.f.pname || 'project').replace(/[^\w-]+/g, '_').slice(0, 40)) + '.std'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
  bomTable(ST) { if (!ST) return ''; let h = '<table><thead><tr><th>العنصر</th><th>المقطع</th><th class="n">العدد</th><th class="n">طول القطعة m</th><th class="n">الطول الكلي m</th><th class="n">الوزن kg</th></tr></thead><tbody>';
    ST.items.forEach(i => { h += '<tr><td>' + i.k + '</td><td>' + esc(i.p || '') + '</td><td class="n">' + i.n + '</td><td class="n">' + (i.l == null ? 'متغير' : fmt(i.l, 2)) + '</td><td class="n">' + fmt(i.tot, 1) + '</td><td class="n">' + fmt(i.w, 0) + '</td></tr>'; });
    h += '<tr><th colspan="4">مجموع الحديد</th><th class="n">' + fmt(ST.steelM, 0) + '</th><th class="n">' + fmt(ST.steelKg, 0) + '</th></tr></tbody></table>';
    h += '<table><tbody>' + ST.acc.map(a => '<tr><td>' + a.k + '</td><td class="n">' + a.n + '</td></tr>').join('') + '</tbody></table>';
    return h; }
  /* ---------- off-grid (with batteries) cost optimization ----------
     PV array fixed. Search smaller inverters (accepting clipping of the midday surplus that is wasted anyway) and fewer
     batteries; keep the solar fraction within `tol` points of the current design; rank by equipment cost. */
  eqCost(val, spec, n, kind) { const bp = val && val.indexOf('d:') === 0 ? this.bestPrice(kind, +val.slice(2)) : null;
    if (kind === 'inverter') return n * (bp && bp.p.unit === 'unit' ? bp.p.price_jod : PR.invCostEst(spec.kind, spec.Pac));
    const kWh = spec.kWh || this.num('bK') || 0; return n * (bp ? (bp.p.unit === 'kWh' ? bp.p.price_jod * kWh : bp.p.price_jod) : PR.batCostEst(kWh, spec.hv || (spec.V || 0) > 100, spec.pcs)); }
  /* ⚖ battery balance (off-grid with batteries): for the current panels + inverter, try every bank size and keep the one with the best economics:
     net = useful energy over the battery life × value of a kWh from the alternative (generator) − battery cost, as long as the solar coverage stays within tol of the best.
     More panels (e.g. from the roof) → more surplus to store → the balance adds batteries only while each one pays for itself; it never adds batteries that just store waste. */
  async batBalance(apply) { const st = this.stype(); if ((st !== 'offgrid' && st !== 'hybrid') || !this.num('bK')) { this.batRes = null; return null; } const hyb = st === 'hybrid'; if (hyb) apply = false; // hybrid: advice only (the bank there is also backup)
    const c = this.sysCheck(); if (!c || !c.nModules) return null;
    try { const json = await this.getWeather(), W = PG.fromJSON(json, this.num('tz')), m = this.mod(), v0 = this.inv(), L = this.losses();
      const sim = C.simulate({ weather: W.rows, module: { Pmax: m.Pmax, gammaP: m.gammaP, eff: m.eff }, nModules: c.nModules, tilt: this.num('tilt'), azimuth: this.num('az'), convKW: c.kWac, converter: C.fitConv(v0.maxEff, v0.euroEff), site: this.site(), losses: L, lowIrrK: this.num('kIrr'), shade: this.shadeSim() });
      const pf = this.dailyProfile(), pc = this.dailyProfile(true), load = W.rows.map(r => pf[Math.floor(r.hour) % 24]), crit = W.rows.map(r => pc[Math.floor(r.hour) % 24]), pdc = sim.hourly.map(h => h.pdc), months = W.rows.map(r => r.month);
      const B0 = this.bank(), unit = this.num('bK'), batSpec = this.getBatSpec(this.f.batP) || { kWh: unit, V: B0.V }, nI = this.num('nInv') || 1, conv = C.fitConv(v0.maxEff || 0.97, v0.euroEff || 0.95);
      const mech = this.f.mech, Tt = J.TARIFF[this.f.sector] || { bands: [[Infinity, 120]] }, avgM = this.monthlyAvg(), band = (Tt.bands || [[Infinity, 120]]).find(x => avgM <= x[0]) || [0, 120], tariff = (Tt.periodFils ? Tt.periodFils.peak || band[1] : band[1]) / 1000;
      // hybrid: a kWh from the battery saves the grid tariff minus what the same kWh would have earned when exported (net metering credits it 1:1 → ~0)
      const V = hyb ? Math.max(0, tariff - (mech === 'netOn' ? tariff : mech === 'zero' ? 0 : (this.num('bb') || 0) / 1000)) : (this.num('vAlt') || 0.3), life = this.num('batLife') || 10, tol = (this.num('optTol') == null ? 1 : this.num('optTol')) / 100;
      const run = nb => { const kWh = Math.max(1e-9, nb * unit), pB = !nb ? 1e-12 : this.num('bI') ? nb * this.num('bI') * B0.V / 1000 : kWh * 0.5, lim = (v0.bImax && B0.V < 100) ? v0.bImax * nI * B0.V / 1000 : Infinity, p = Math.min(pB, lim);
        return C.simulateStorage({ pdc, load, critical: crit, months, kWac: nI * v0.Pac, converter: conv, acLimit: true, pvMaxKW: (v0.Pdc || v0.Pac * 1.3) * nI,
          battery: { kWh, socMin: B0.socMin, chargeStop: B0.chargeStop, shedSOC: B0.shedSOC, rte: B0.rte, maxChargeKW: p, maxDischargeKW: p }, mode: hyb ? 'hybrid' : 'offgrid', exportAllowed: mech !== 'zero' }).year; };
      const night = this.dayNight(pf).night, hi = Math.max(4, Math.ceil(night * 3 / unit) + 1), step = Math.max(1, Math.ceil(hi / 40)), curN = this.num('bN') || 1, rows = []; // up to 40 sizes over the whole range: a plant's bank is thousands of units, never cut at 40
      const Y0 = hyb ? run(0) : null; // hybrid baseline: no battery
      const tryN = nb => { if (nb < 1 || rows.some(r => r.nb === nb)) return; const Y = run(nb), cost = this.eqCost(this.f.batP, batSpec, nb, 'battery'), gain = hyb ? Math.max(0, (Y0.eImport || 0) - (Y.eImport || 0)) : Y.eUser; rows.push({ nb, kWh: nb * unit, Y, cost, gain, net: gain * V * life - cost }); };
      for (let nb = step; nb <= hi; nb += step) tryN(nb); if (step > 1) tryN(curN);
      const pickN = () => { const top = Math.max(...rows.map(r => r.Y.solFrac)), floor = hyb ? 0 : Math.min(top - tol, (this.num('solMin') || 95) / 100), okR = rows.filter(r => r.Y.solFrac >= floor - 1e-9); // reliability floor, then pure economics
        return { top, floor, best: okR.reduce((a, r) => !a || r.net > a.net + 1 ? r : a, null) }; };
      const b0 = step > 1 ? pickN().best : null; if (b0) { const n0 = b0.nb, fine = Math.max(1, Math.round(step / 5)); for (let k = -4; k <= 4; k++) tryN(n0 + k * fine); } // a closer look around the best of the coarse sizes
      rows.sort((a, b) => a.nb - b.nb); const { top, floor, best } = pickN(), cur = rows.find(r => r.nb === curN) || null;
      // the panels side of the balance: with this bank, how many panels give the same coverage (the rest is surplus that only gets wasted)
      let pvNeed = null; if (best) { const need = Math.max(floor, best.Y.solFrac - 0.005); for (let fr = 0.3; fr <= 1.0001; fr += 0.05) { const Yp = C.simulateStorage({ pdc, pvScale: fr, load, critical: crit, months, kWac: nI * v0.Pac, converter: conv, acLimit: true, pvMaxKW: (v0.Pdc || v0.Pac * 1.3) * nI,
          battery: { kWh: best.kWh, socMin: B0.socMin, chargeStop: B0.chargeStop, shedSOC: B0.shedSOC, rte: B0.rte, maxChargeKW: Math.min(this.num('bI') ? best.nb * this.num('bI') * B0.V / 1000 : best.kWh * 0.5, (v0.bImax && B0.V < 100) ? v0.bImax * nI * B0.V / 1000 : Infinity), maxDischargeKW: Infinity }, mode: 'offgrid' }).year;
          if (Yp.solFrac >= need) { pvNeed = Math.ceil(c.nModules * fr); break; } } }
      if (hyb) pvNeed = null;
      this.batRes = { rows, best, cur, V, life, tol, top, floor, pvNeed, nMods: c.nModules, hyb, mech, tariff, Y0 };
      if (apply && best && best.nb !== (this.num('bN') || 1)) { this.set('bN', best.nb); this.batUpd(); this.sysCheck(); this.batRes.applied = 1; }
      this.emit(); return this.batRes;
    } catch (e) { this.batRes = { err: e.message }; this.emit(); return null; } }
  async optimize(tolPts) {
    const tol = (tolPts == null ? 1 : +tolPts) / 100, st = this.stype(); this.optRes = { busy: true }; this.emit();
    try {
      if (st !== 'offgrid') throw new Error('التحسين خاص بالنظام المنفصل مع بطاريات.');
      const c = this.sysCheck(); if (!c || !c.nModules) throw new Error('صمّم النظام أول (تبويب النظام).');
      if (!this.num('bK')) throw new Error('اختار البطارية أول.');
      const json = await this.getWeather(), W = PG.fromJSON(json, this.num('tz')), m = this.mod(), v0 = this.inv(), L = this.losses();
      const sim = C.simulate({ weather: W.rows, module: { Pmax: m.Pmax, gammaP: m.gammaP, eff: m.eff }, nModules: c.nModules, tilt: this.num('tilt'), azimuth: this.num('az'),
        convKW: c.kWac, converter: C.fitConv(v0.maxEff, v0.euroEff), site: this.site(), losses: L, lowIrrK: this.num('kIrr'), shade: this.shadeSim() });
      const pf = this.dailyProfile(), pc = this.dailyProfile(true), load = W.rows.map(r => pf[Math.floor(r.hour) % 24]), crit = W.rows.map(r => pc[Math.floor(r.hour) % 24]);
      const pdc = sim.hourly.map(h => h.pdc), months = W.rows.map(r => r.month), B0 = this.bank(), unit = this.num('bK'), batSpec = this.getBatSpec(this.f.batP) || { kWh: unit, V: B0.V };
      const peak = Math.max.apply(null, pf), convC = {}, T = this.T();
      const run = (spec, n, nb, ratio) => { const k = spec.maxEff + '|' + spec.euroEff; convC[k] = convC[k] || C.fitConv(spec.maxEff || 0.97, spec.euroEff || 0.95);
        const kWh = nb * unit, pB = this.num('bI') ? nb * this.num('bI') * B0.V / 1000 : kWh * 0.5, lim = (spec.bImax && B0.V < 100) ? spec.bImax * n * B0.V / 1000 : Infinity, p = Math.min(pB, lim);
        return C.simulateStorage({ pdc, pvScale: ratio, load, critical: crit, months, kWac: n * spec.Pac, converter: convC[k], acLimit: true, pvMaxKW: (spec.Pdc || spec.Pac * 1.3) * n,
          battery: { kWh, socMin: B0.socMin, chargeStop: B0.chargeStop, shedSOC: B0.shedSOC, rte: B0.rte, maxChargeKW: p, maxDischargeKW: p }, mode: 'offgrid' }).year; };
      const bpM = this.f.modP && this.f.modP.indexOf('d:') === 0 ? this.bestPrice('module', +this.f.modP.slice(2)) : null, modJD = bpM ? (bpM.p.unit === 'W' ? bpM.p.price_jod * m.Pmax : bpM.p.price_jod) : null;
      const row = (val, spec, n, nb, ratio, nMods, lay, Y) => { Y = Y || run(spec, n, nb, ratio); const ci = this.eqCost(val, spec, n, 'inverter'), cb = this.eqCost(this.f.batP, batSpec, nb, 'battery'), cp = PR.pvCostEst(nMods, m.Pmax, modJD);
        return { val, name: val ? this.optName(val) : '', spec, n, nb, kWac: n * spec.Pac, kWh: nb * unit, nMods, kWp: nMods * m.Pmax / 1000, lay, Y, cInv: ci, cBat: cb, cPV: cp, cost: ci + cb + cp }; };
      const base = row(this.f.invP, Object.assign({}, this.curInv, v0), this.num('nInv') || 1, this.num('bN') || 1, 1, c.nModules, { ns: this.num('ns'), nstr: this.num('nstr') });
      const minAC = peak * 1.05, need = base.Y.solFrac - tol - 1e-9, nbMax = base.nb, L2 = [];
      const ph = this.f.iPh, dcMax = this.num('dcMaxOG') || 2, capOG = sp => { const w = S.nsWindow(m, sp, T); return Math.max(1, Math.min(w.nsMax * w.npMaxMPPT * sp.nMPPT, Math.floor(sp.Pac * dcMax * 1000 / m.Pmax + 1e-9))); };
      (this.acPlant() ? [] : this.invCands(['offgrid'])).filter(x => this.compatInv(x.s) && (!ph || x.s.phase === ph) && (!x.s.bVmin || !B0.V || B0.V >= x.s.bVmin && B0.V <= x.s.bVmax)).forEach(x => { for (let n = 1; n <= 4; n++) { const ac = n * x.s.Pac; if (ac < minAC - 1e-6 || ac > c.kWac + 1e-6) continue;
        const key = x.s.Pac + '|' + n + '|' + (x.name || '').replace(/[^A-Za-z0-9.]/g, '').slice(0, 14); if (L2.some(q => q.key === key)) continue; L2.push({ x, n, key }); } });
      if (!L2.some(q => q.x.val === this.f.invP && q.n === base.n)) L2.push({ x: { val: this.f.invP, s: base.spec }, n: base.n });
      const all = []; let tried = 0;
      L2.forEach(q => { const maxM = Math.min(c.nModules, capOG(q.x.s) * q.n), done = {};
        for (let fr = 1; fr >= 0.45; fr -= 0.05) { const tgt = Math.floor(Math.min(maxM, c.nModules * fr) + 1e-9); if (tgt < 1) continue; const a = S.autoLayout(m, q.x.s, q.n, tgt, T); if (!a.ok || done[a.nModules] || a.nModules > maxM) continue; done[a.nModules] = 1;
          const ratio = a.nModules / c.nModules; let lo = 1, hi = nbMax, best = null; // smallest battery bank that keeps the coverage (coverage grows with the bank)
          const Yh = run(q.x.s, q.n, hi, ratio); tried++; if (Yh.solFrac < need) continue; best = { nb: hi, Y: Yh };
          while (lo < hi) { const mid = Math.floor((lo + hi) / 2), Ym = run(q.x.s, q.n, mid, ratio); tried++; if (Ym.solFrac >= need) { hi = mid; best = { nb: mid, Y: Ym }; } else lo = mid + 1; }
          all.push(row(q.x.val, q.x.s, q.n, best.nb, ratio, a.nModules, { ns: a.ns, nstr: a.nstrPerInv }, best.Y)); } });
      // balance: the cheapest option may not waste much more of the solar energy than the current design (surplus that can't be used + clipping)
      const wst = Y => (Y.eUnused + (Y.eClip || 0)) / Math.max(1, Y.eUser + Y.eUnused + (Y.eClip || 0)), wTol = (this.num('wasteTol') == null ? 5 : this.num('wasteTol')) / 100, wB = wst(base.Y);
      all.forEach(r => { r.w = wst(r.Y); }); base.w = wB; const dropped = all.filter(r => r.cost < base.cost - 1 && r.w > wB + wTol + 1e-9).length;
      const ok = all.filter(r => r.cost < base.cost - 1 && r.w <= wB + wTol + 1e-9); ok.sort((a, b) => a.cost - b.cost || a.w - b.w || b.Y.solFrac - a.Y.solFrac);
      // keep only options whose string layout passes the PVsyst sizing checks (try each on the real fields, then restore)
      const snap = {}; ['invP', 'nInv', 'ns', 'nstr'].forEach(k => { snap[k] = this.f[k]; }); const list = [], seen = {};
      for (const r of ok) { if (list.length >= 8) break; const k = r.val + '|' + r.n + '|' + r.nb + '|' + r.nMods; if (seen[k]) continue; seen[k] = 1;
        this.set('invP', r.val); this.setInv(); this.set('nInv', r.n); this.set('ns', r.lay.ns); this.set('nstr', r.lay.nstr); this.sysCheck(); if (this.sysOk === 'ok') list.push(r); }
      Object.keys(snap).forEach(k => this.set(k, snap[k])); this.setInv(); this.set('nInv', snap.nInv); this.set('ns', snap.ns); this.set('nstr', snap.nstr); this.sysCheck();
      this.optRes = { base, list, tol, peak, minAC, dcMax, tried, wTol, dropped, shift: this.shiftSuggest(base) };
    } catch (e) { this.optRes = { err: e.message }; }
    this.emit(); }
  /* ⚙ design optimizer (operations research, lib/engine/orsolve.js): module × inverter × Ns × n × strings × tilt × row spacing → lowest LCOE under every rule. Works for every system type. */
  orCtx() { const c = this.sysCheck(); if (!c || !c.nModules) throw new Error('صمّم النظام أول (اللوح والانفيرتر والـ strings) عشان يكون في نقطة مقارنة.');
    if (this.num('tilt') == null || this.num('az') == null) throw new Error('أدخل الميل والاتجاه أول (تبويب 2).');
    const st = this.stype(), off = this.isOff(), util = !!this.utilOn(), m0 = this.mod(), v0 = Object.assign({}, this.curInv || {}, this.inv()), R = this.roof(), T = this.T(), num = (k, d) => { const x = this.num(k); return x != null && isFinite(x) ? x : d; };
    /* candidates: every module and inverter in the equipment DB (presets when not logged in) */
    const mods = [], invs = [], ph = off ? this.f.iPh : this.subPh(), brand = n => String(n || '').split(' ')[0];
    const mPrice = (id, Pmax) => { const bp = this.bestPrice('module', id); return bp ? { jdW: bp.p.unit === 'W' ? bp.p.price_jod : bp.p.price_jod / Pmax, priced: true, sup: bp.sup } : { jdW: OR.OR_DEF.modJDW, priced: false }; };
    { const RK = this.modRank(), S2 = new Set(SU.shortModules(RK, 60).map(x => x.val)); RK.filter(x => !x.lib || S2.has(x.val)).forEach(({ val, r, lib }) => { const s = this.getModSpec(val); if (!s || !s.Pmax) return; mods.push(Object.assign({ key: val, name: r.brand + ' ' + r.model, brand: r.brand, s }, mPrice(lib ? -1 : r.id, s.Pmax))); }); } // the user's own modules, and the library's best for this system
    if (!mods.length) Object.keys(S.MODULES).forEach(k => mods.push({ key: 'p:' + k, name: S.MODULES[k].name, brand: 'Generic ' + k, s: S.MODULES[k], jdW: OR.OR_DEF.modJDW, priced: false }));
    const kinds = off ? ['offgrid'] : st === 'hybrid' ? ['hybrid', 'offgrid'] : ['grid', 'hybrid'];
    (this.acPlant() ? this.plantCands() : this.invCands(kinds)).forEach(x => { if (!x.s || !(x.s.Pac > 0)) return; if (ph && x.s.phase && x.s.phase !== ph && !util) return; if (st === 'grid' && !util && x.s.kind === 'offgrid') return;
      const bp = x.val.indexOf('d:') === 0 ? this.bestPrice('inverter', +x.val.slice(2)) : null; invs.push({ key: x.val, name: x.name, brand: brand(x.name), s: x.s, nMax: off && !this.acPlant() ? SU.parMax(x.name).max : 0, jd: bp && bp.p.unit === 'unit' ? bp.p.price_jod : OR.invJD(x.s), priced: !!(bp && bp.p.unit === 'unit') }); });
    /* a battery bank stays in the design (its cost is counted): only inverters whose battery input takes that bank's voltage */
    if (this.hasBat() && !this.acPlant() && this.num('bV') > 0) { const bV = this.num('bV'); for (let i = invs.length - 1; i >= 0; i--) { const s = invs[i].s; if (s.bVmin && s.bVmax && (bV < s.bVmin || bV > s.bVmax)) invs.splice(i, 1); } }
    const curMod = mods.find(x => x.key === this.f.modP) || Object.assign({ key: this.f.modP || 'cur', name: 'اللوح الحالي', brand: 'cur', s: m0 }, mPrice(-1, m0.Pmax));
    const curInv = invs.find(x => x.key === this.f.invP) || { key: this.f.invP || 'cur', name: 'الانفيرتر الحالي', brand: 'cur', s: v0, jd: OR.invJD(v0), priced: false };
    if (!mods.includes(curMod)) mods.push(curMod); if (!invs.includes(curInv)) invs.push(curInv);
    /* land: the drawn roof / land filled at the current row spacing, scaled to each GCR and module size */
    let land = null, multiRow = false, gcr0 = null, nUp = 2, noShade = null; const tilt0 = this.num('tilt'), az = this.num('az') || 0;
    if (R && R.pts && R.pts.length > 2) { const R1 = JSON.parse(JSON.stringify(R)); R1.lay.fill = 'max'; delete R1.lay.nMan; delete R1.lay.cs; delete R1.lay.keepD;
      let Y = null; try { Y = this.layoutOf(R1, m0, null, tilt0, null); } catch (e) { Y = null; }
      if (Y && Y.n) { multiRow = !Y.single && Y.rows > 1 && tilt0 > 0; gcr0 = multiRow ? Y.gcr : null; nUp = Y.nr || 2; land = { nFill: Y.n, gcrFill: gcr0, aRef: m0.L * m0.W };
        const L = R1.lay || {}; if (multiRow || this.f.mount === 'ground') noShade = { lat: this.num('lat') || 32, az, tFrom: util && this.f.uShade !== '10' ? 9 : +L.tFrom || 10, tTo: util && this.f.uShade !== '10' ? 15 : +L.tTo || 14 }; } }
    if (this.f.mount === 'ground') multiRow = true; // ground: always rows
    const E = OR.OR_DEF, tMin = num('orTiltMin', E.tiltMin), tilts = E.tilts.filter(t => t >= tMin), gcrs = multiRow ? E.gcrs.slice() : [null]; if (tilts.indexOf(tilt0) < 0) tilts.push(tilt0); /* the current tilt stays for the baseline; below the minimum it is marked baseOnly, never a candidate */
    if (multiRow && gcr0 && !gcrs.some(g => Math.abs(g - gcr0) < 0.005)) gcrs.push(Math.round(gcr0 * 1000) / 1000);
    const cells = []; tilts.forEach(t => gcrs.forEach(g => { if (multiRow && t === 0) { if (g === gcrs[0]) cells.push({ tilt: 0, gcr: null }); return; } cells.push({ tilt: t, gcr: g }); })); cells.forEach(x => { if (x.tilt < tMin) x.baseOnly = true; });
    const curCell = cells.findIndex(x => x.tilt === tilt0 && (x.gcr == null || !gcr0 || Math.abs(x.gcr - gcr0) < 0.005));
    /* constraints per system type */
    const kWac0 = c.kWac, rMaxT = T.dcMax || 1.3, nMax = util ? 2000 : 10; let K;
    if (util) K = { acMin: 0.97 * kWac0, acMax: 1.03 * kWac0, acTgt: kWac0, rMin: 1.0, rMax: rMaxT, eMin: 0, eMax: Infinity, why: 'محطة: قدرة AC ثابتة حسب اتفاقية الشراء (±3٪ من ' + Math.round(kWac0) + ' kW)، وحد DC/AC ' + rMaxT };
    else if (off) { const pk = Math.max.apply(null, this.dailyProfile()); K = { acMin: pk * 1.05, acMax: Math.max(kWac0 * 1.5, pk * 1.05), acTgt: kWac0, rMin: 0.8, rMax: num('dcMaxOG', 2), eMin: 0, eMax: Infinity, eCap: this.dailyProfile().reduce((a, b) => a + b, 0) * 365 / 0.92, why: 'منفصل: الانفيرتر ≥ 1.05 × أعلى حمل ساعي (' + fmt(pk, 2) + ' kW)؛ الطاقة المحسوبة بالكلفة = الأقل من إنتاج الألواح واستهلاك السنة ÷ 0.92 (كفاءة مسار البطارية)' }; }
    else { const z = this.emrcSize(), aMax = z ? this.kwAllowed(z) : 0; K = { acMin: 0, acMax: (aMax > 0 ? aMax : kWac0) + 1e-6, acTgt: kWac0, rMin: 0.9, rMax: rMaxT, eMin: 0, eMax: Infinity, why: aMax > 0 ? 'حد الهيئة (EMRC) لآلية «' + ((J.MECH[this.f.mech || 'netOn'] || {}).ar || '') + '»: AC ≤ ' + fmt(aMax, 2) + ' kW، DC/AC ≤ ' + rMaxT : 'AC ≤ الحالي ' + fmt(kWac0, 2) + ' kW، DC/AC ≤ ' + rMaxT }; }
    if (util) K.pacMin = 100; // plant: inverters of 100 kW and up (fewer AC runs and spares to keep; Jordan IPP practice)
    K.land = land; K.noShade = multiRow ? noShade : null; K.budget = num('orBud', 0) > 0 ? num('orBud', 0) : 0; K.nMax = nMax;
    /* economics: the balance of system per kWp from the tool's price curve minus the module and inverter shares */
    const est = this.priceEst(c), perKWp = est ? est.perKWp[1] * (this.num('pk') || 1) : 300, bos = Math.max(60, perKWp - OR.OR_DEF.modJDW * 1000 - curInv.jd * (this.num('nInv') || 1) / c.kWp);
    let fixed = 0, fixedNote = ''; if (this.hasBat() && this.num('bK')) { const bs = this.getBatSpec(this.f.batP) || { kWh: this.num('bK'), V: this.num('bV') }; fixed = this.eqCost(this.f.batP, bs, this.num('bN') || 1, 'battery'); fixedNote = 'البطاريات الحالية ' + (this.num('bN') || 1) + ' × ' + this.num('bK') + ' kWh'; }
    const econ = { wacc: num('orWacc', 8) / 100, years: num('orYears', 25), om: num('orOM', 1.5) / 100, deg: num('orDeg', 0.5) / 100, bosKWp: Math.round(bos), fixed, fixedNote, perKWp: Math.round(perKWp), kT: 0.9 };
    return { c, st, util, off, mods, invs, curMod, curInv, T, K, cells, curCell, multiRow, nUp, az, econ, ground: this.f.mount === 'ground', vLV: util ? this.utilU().vLV : 400 }; }
  async orRun() { this.orRes = { busy: true }; this.emit(); await new Promise(r => setTimeout(r, 30));
    try { const X = this.orCtx(), json = await this.getWeather(), W = PG.fromJSON(json, this.num('tz')).rows, t0 = Date.now();
      const cells = OR.prepYield({ weather: W, site: this.site(), az: X.az, losses: this.losses(), lowIrrK: this.num('kIrr'), cells: X.cells, nUp: X.nUp, kEl: 1 });
      const c = X.c, cur = { modKey: X.curMod.key, invKey: X.curInv.key, n: this.num('nInv') || 1, ns: this.num('ns'), k: this.num('nstr'), cell: X.curCell >= 0 ? X.curCell : null };
      /* non-plant designs keep the energy the current design gives (the size came from the bills / loads / EMRC): −3 % … +10 % */
      const P = { mods: X.mods, invs: X.invs, T: X.T, cells, sys: { util: X.util, multiRow: X.multiRow, ground: X.ground, vLV: X.vLV, st: X.st }, cons: X.K, econ: X.econ, cur, curMod: X.curMod, curInv: X.curInv };
      if (!X.util) { const pre = OR.solve(Object.assign({}, P, { mods: [X.curMod], invs: [X.curInv], cons: Object.assign({}, X.K, { acMin: 0, acMax: Infinity, rMin: 0, rMax: 9, land: null, noShade: null, budget: 0 }) })), E0 = pre.base ? pre.base.E : null;
        if (E0) { X.K.eMin = 0.97 * E0; X.K.eMax = 1.10 * E0; X.K.eRef = E0; } }
      const res = OR.solve(P);
      /* the land check above scales the drawn layout; the real layout (whole-string tables, roads, row ends) can hold fewer modules with another Ns or row spacing.
         Each pick is laid out for real; one that doesn't fit is solved again on that module + inverter with the real count as the land limit. */
      if (X.K.land) { const fixd = []; for (const x0 of res.top) { let x = x0;
          for (let it = 0; it < 3 && x; it++) { const fit = this.orFit(x); x.fit = fit; if (fit == null || x.N <= fit) break;
            const Q = OR.solve(Object.assign({}, P, { mods: [x.mod], invs: [x.inv], cur: null, cons: Object.assign({}, X.K, { land: { nFill: fit, gcrFill: x.gcr, aRef: x.mod.s.L * x.mod.s.W } }) })); x = Q.top[0] || null; }
          if (x && (x.fit == null || x.N <= x.fit)) fixd.push(x); }
        res.top = fixd.sort((a, b) => a.lcoe - b.lcoe); }
      res.ms = Date.now() - t0; res.ctx = { why: X.K.why, multiRow: X.multiRow, util: X.util, st: X.st, wx: this.wxSrc ? this.wxSrc.kind : '', kWac0: c.kWac, kWp0: c.kWp };
      this.orRes = res; } catch (e) { this.orRes = { err: e.message }; }
    this.emit(); return this.orRes; }
  /* the header button «⚙ أفضل تصميم»: open the System tab, run the optimizer and scroll to its card */
  orOpen(run) { this.view = 'work'; if (this.page !== '3') this.go('3'); const sc = () => { if (typeof document === 'undefined') return; const el = document.getElementById('or-card'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    setTimeout(sc, 350); if (run !== false && !(this.orRes && this.orRes.busy)) this.orRun().then(() => setTimeout(sc, 150)); }
  orSnap() { const R = this.roof(), L = R && R.lay; return { mod: this.optLabel ? (this.optLabel('modP') || this.f.modP) : this.f.modP, inv: this.optLabel ? (this.optLabel('invP') || this.f.invP) : this.f.invP, n: this.f.nInv, ns: this.f.ns, k: this.f.nstr, tilt: this.f.tilt, pitch: L && L.pitchMode === 'manual' && L.pitch ? L.pitch + ' m' : 'تلقائي', blk: this.f.uBlk || '' }; }
  /* ---------- operations research, phase 2 (lib/engine/or2.js) ---------- */
  or2E() { const n = (k, d) => { const x = this.num(k); return x != null && isFinite(x) && x > 0 ? x : d; }, util = !!this.utilOn();
    return { wacc: n('orWacc', 8) / 100, years: n('orYears', 25), deg: n('orDeg', 0.5) / 100, val: n('o2Val', util ? 60 : 100) / 1000, impJD: n('o2Imp', this.o2ImpJD()) , expJD: this.num('o2Exp') != null && this.f.o2Exp !== '' ? this.num('o2Exp') / 1000 : null, genJD: n('o2Gen', 350) / 1000,
      peak: String(this.f.o2Peak || '17-23').split('-').map(Number), peakK: n('o2PeakK', 1), strMax: n('o2StrMax', 6), crews: n('o2Crews', util ? 10 : 2) }; }
  o2ImpJD() { const b = this.bills(), y = b.reduce((a, x) => a + x, 0); if (y > 0) { const m = y / 12, jd = this.jdOfKWh(m); if (jd > 0) return Math.round(jd / m * 1000) / 1000; } return 0.12; } // average JD/kWh of the client's own bill (tariff bands), else 0.12 estimate
  /* hourly series of the current design: AC output (kW), per-kWp output, load (kW), equivalent loss hours */
  async o2Hourly() { const c = this.sysCheck(); if (!c || !c.nModules) throw new Error('صمّم النظام أول (اللوح والانفيرتر والـ strings).'); if (this.num('tilt') == null) throw new Error('أدخل الميل والاتجاه أول.');
    const fk = {}; Object.keys(this.f).forEach(k => { if (!/^(o2|or)/.test(k)) fk[k] = this.f[k]; }); const key = [c.nModules, c.kWac, this.cmode, JSON.stringify(fk), JSON.stringify(this.loads), JSON.stringify(this.losses())].join('|'); // every design, loss, shade (roof) and load-shape input if (this.O2H && this.O2H.k === key) return this.O2H;
    const json = await this.getWeather(), W = PG.fromJSON(json, this.num('tz')), m = this.mod(), v = this.inv(), sim = C.simulate({ weather: W.rows, module: { Pmax: m.Pmax, gammaP: m.gammaP, eff: m.eff }, nModules: c.nModules, tilt: this.num('tilt'), azimuth: this.num('az'),
      convKW: c.kWac, converter: C.fitConv(v.maxEff || 0.98, v.euroEff || 0.97), site: this.site(), losses: this.losses(), lowIrrK: this.num('kIrr'), shade: this.shadeSim() });
    const pv = sim.hourly.map(h => Math.max(0, h.eout)), pv1 = pv.map(x => x / c.kWp), b = this.bills(); let load = null;
    if (this.cmode === 'loads') { const pf = this.dailyProfile(); load = W.rows.map(r => pf[Math.floor(r.hour) % 24]); } else if (b.reduce((a, x) => a + x, 0) > 0) load = J.loadProfile(W.rows, b, this.f.shape === 'auto' ? J.shapeFor(this.f.sector) : this.f.shape);
    const r = c.kWp / c.kWac; let tDC = 0, tAC = 0; sim.hourly.forEach(h => { const p = h.pdc / c.kWp; tDC += p * p; const a = Math.min(1, p * r); tAC += a * a; });
    return this.O2H = { k: key, c, pv, pv1, load, tauDC: Math.round(tDC), tauAC: Math.round(tAC), rows: W.rows }; }
  async or2Run(which) { this.or2 = Object.assign({}, this.or2, { [which]: { busy: true } }); this.emit(); await new Promise(r => setTimeout(r, 30)); let res;
    try { res = await this['or2_' + which](); } catch (e) { res = { err: e.message }; } this.or2 = Object.assign({}, this.or2, { [which]: res }); this.emit(); return res; }
  /* 1) economic cable sections + station positions */
  async or2_cab() { const H = await this.o2Hourly(), E = Object.assign(this.or2E(), { tauDC: H.tauDC, tauAC: H.tauAC }), m = this.mod(), util = !!this.utilOn(), runs = []; let place = null, T = null;
    if (util && (T = this.utilPlan()) && T.net) { T.net.cables.forEach(x => { const k = x.k === 'dcm' ? 'dc' : x.k, nS = k === 'dc' ? Math.round(x.Ib / (1.25 * m.Isc)) : 1;
      /* the current that makes the losses is the operating one, not the design current used for ampacity: string Imp, combiner main n × Imp (not 1.25 × Isc × n),
         MV feeder Ieq (the current grows station by station along the route); DC circuits have 2 conductors (+ and −), 3-phase AC 3 */
      runs.push({ id: x.id, k, name: k === 'str' ? 'كوابل الـ strings (DC)' : k === 'lv' ? 'كوابل AC من الانفيرتر للمحطة' : k === 'mv' ? 'كوابل الـ ' + (T.U ? T.U.mvKV : 33) + ' kV' : 'DC رئيسي (كومباينر ← انفيرتر)', L: x.L, A: x.A, np: x.np || 1, cores: k === 'str' || k === 'dc' ? 2 : 3, I: k === 'str' ? m.Imp : k === 'dc' ? m.Imp * Math.max(1, nS) : k === 'mv' && x.Ieq ? x.Ieq : x.Ib, mat: x.mat, ac: k === 'lv' || k === 'mv', n: 1 }); }); }
    else { const L = this.lastE || this.elecUpd(this.lastC); if (!L) throw new Error('ما في جدول كوابل: صمّم النظام أول.'); const nInv = this.num('nInv') || 1, nStr = (this.num('nstr') || 1) * nInv, ph3 = (this.inv().phase || this.subPh()) !== '1ph', sd = L.sch.find(x => /Strings/.test(x.k)), sa = L.sch.find(x => x.k === 'AC');
      if (sd) runs.push({ id: 'dc', k: 'str', name: 'كوابل الـ strings (DC)', L: sd.L, A: L.sDC.A, np: 1, cores: 2, I: m.Imp, mat: 'Cu', ac: false, n: L.cb ? 0 : nStr });
      if (L.cb && L.cb.lenMain) { L.cb.lenMain.forEach((Lm, i) => runs.push({ id: 'dcm' + i, k: 'dc', name: 'DC رئيسي', L: Lm, A: (L.sDM && L.sDM.A) || 16, np: 1, cores: 2, I: m.Imp * Math.ceil(nStr / L.cb.lenMain.length), mat: 'Cu', ac: false, n: 1 })); if (sd) runs.push({ id: 'dc', k: 'str', name: 'كوابل الـ strings (DC)', L: sd.L, A: L.sDC.A, np: 1, cores: 2, I: m.Imp, mat: 'Cu', ac: false, n: nStr }); }
      if (sa) runs.push({ id: 'ac', k: 'ac', name: 'كابل AC للوحة', L: sa.L, A: L.sA.A, np: 1, cores: ph3 ? 3 : 2, I: L.Iac, mat: 'Cu', ac: true, n: nInv, Amax: Math.max(L.sA.A, (() => { const k = (this.inv().Pac || 5); return k <= 6 ? 10 : k <= 15 ? 16 : k <= 40 ? 35 : k <= 100 ? 95 : 240; })()) }); }
    const R = O2.econCables(runs.filter(r => r.n > 0 && r.L > 0), E);
    if (T && T.blocks && T.invs) { const wOf = {}; R.rows.filter(x => x.k === 'lv').forEach(x => { const b = x.best; wOf[x.id] = (b.cap + b.pv) / Math.max(1, x.L); });
      const pts = T.invs.map((iv, i) => ({ b: iv.b, p: iv.p, w: wOf['AC-INV' + (i + 1)] || 1 })); place = O2.placeStations(T.blocks, pts); }
    return Object.assign(R, { place, util, tauDC: H.tauDC, tauAC: H.tauAC, apply: !util }); }
  or2CabApply() { const R = this.or2 && this.or2.cab; if (!R || !R.apply) return; const g = k => R.rows.filter(x => x.k === k).reduce((a, x) => Math.max(a, x.A), 0); const d = g('str'), a = g('ac');
    if (d) this.set('eSecDC', d); if (a) this.set('eSecAC', a); this.lastE = null; this.elecUpd(this.lastC); this.or2 = Object.assign({}, this.or2, { cab: Object.assign({}, R, { applied: true }) }); this.toast('انطبقت المقاطع الاقتصادية ✓', 'ok'); this.simLater(); this.emit(); }
  /* 2) battery size + hourly schedule */
  async or2_bat() { const st = this.stype(); if (st !== 'hybrid' && st !== 'offgrid' && st !== 'offgrid_nb') throw new Error('البطاريات للنظام الهجين أو المنفصل. غيّر نوع النظام بتبويب 1 إذا بدك تجرّب بطاريات.');
    const H = await this.o2Hourly(); if (!H.load) throw new Error('أدخل الفواتير أو جدول الأحمال أول.'); const E = this.or2E(), c = H.c, off = this.isOff(), mech = this.f.mech;
    const bs = this.getBatSpec(this.f.batP) || { kWh: this.num('bK') || 5, V: this.num('bV') || 51.2 }, unit = +bs.kWh || this.num('bK') || 5, unitJD = this.eqCost(this.f.batP, bs, 1, 'battery'), unitKW = this.num('bI') && this.num('bV') ? this.num('bI') * this.num('bV') / 1000 : unit * 0.5;
    const pk = E.peak, inPeak = h => pk[0] <= pk[1] ? h >= pk[0] && h < pk[1] : h >= pk[0] || h < pk[1], price = H.rows.map(r => E.impJD * (inPeak(Math.floor(r.hour) % 24) ? E.peakK : 1));
    const exp = off ? 0 : E.expJD != null ? E.expJD : mech === 'zero' ? 0 : mech === 'sellAll' ? 0.06 : E.impJD; // net metering credits the export at the tariff
    const nCur = this.num('bN') || 0, step = nCur > 24 ? Math.ceil(nCur / 12) : 1, nMax = step > 1 ? step * 24 : Math.min(24, Math.max(10, nCur * 2)); // a big bank is searched in steps up to twice its size
    const R = O2.battOpt(H.pv, H.load, price, { mode: off ? 'offgrid' : 'hybrid', exp, gen: E.genJD, unitKWh: unit, unitJD, unitKW, pInv: c.kWac, nMax, step, rte: (this.num('bR') || 95) / 100, socMin: (this.num('bSmin') || 10) / 100, socMax: (this.num('bSmax') || 96) / 100, wacc: E.wacc, batLife: 12, S: 30 });
    const b = R.best, sh = b.n ? b : (R.rows.find(r => r.n === Math.max(1, nCur)) || R.rows[1] || b); R.showN = sh.n; R.summer = O2.dayOf(sh.d, H.pv, H.load, 172); R.winter = O2.dayOf(sh.d, H.pv, H.load, 355); R.rows.forEach(r => { delete r.d; });
    return Object.assign(R, { unit, unitJD: Math.round(unitJD), unitKW: Math.round(unitKW * 10) / 10, exp, imp: E.impJD, peak: pk, peakK: E.peakK, nCur, off, mech, priced: !!(this.f.batP && this.f.batP.indexOf('d:') === 0 && this.bestPrice('battery', +this.f.batP.slice(2))) }); }
  or2BatApply() { const R = this.or2 && this.or2.bat; if (!R || !R.best) return; if (!R.best.n) { this.toast('النتيجة صفر بطارية: إذا بدك نظام بدون بطاريات غيّر نوع النظام لمربوط على الشبكة بتبويب 1 (الهجين لازم فيه بطارية وحدة على الأقل)', 'warn'); return; } this.set('bN', R.best.n); this.batManual = true; this.batUpd(); this.or2 = Object.assign({}, this.or2, { bat: Object.assign({}, R, { applied: true }) }); this.toast('انطبق عدد البطاريات ✓', 'ok'); this.simLater(); this.emit(); }
  /* 3) execution schedule with crews over blocks */
  async or2_sch() { const X = buildExec(this); if (X.miss) throw new Error(X.miss); if (!X.phases) throw new Error('ما في برنامج زمني بتقرير التنفيذ.'); const E = this.or2E(), util = !!this.utilOn(), T = util ? this.utilPlan() : null;
    const nB = T ? T.nB : Math.max(1, Math.min(this.num('nInv') || 1, 4)), lead = [{ name: 'الهيكل الحديدي', re: /الهيكل|القواعد/, lead: 20 }, { name: 'الألواح', re: /الألواح/, lead: 40 }, { name: 'كوابل DC', re: /strings/, lead: 25 }, { name: 'الانفيرترات واللوحات', re: /الانفيرتر/, lead: 45 }].concat(util ? [{ name: 'المحولات وكوابل الـ MV والـ RMU', re: /الخنادق/, lead: 90 }] : []).concat(this.hasBat() ? [{ name: 'البطاريات', re: /البطاريات/, lead: 40 }] : []);
    const S = O2.schedule(X.phases, nB, E.crews, lead), start = this.f.o2Start || new Date().toISOString().slice(0, 10);
    S.need.forEach(x => { x.date = O2.workDate(start, x.day); x.orderDate = x.order > 0 ? O2.workDate(start, x.order) : 'قبل البدء بـ ' + Math.ceil(-x.order) + ' يوم عمل'; });
    const alt = [1, 2, 4, 6, 8, 10, 12, 16, 20].filter(k => k !== E.crews).map(k => { const z = O2.schedule(X.phases, nB, k, []); return { C: k, span: z.span }; });
    return Object.assign(S, { start, end: O2.workDate(start, S.span), alt, crewSize: +this.f.xCrew || 4 }); }
  /* 4) best PV size for the scheme the project uses (zero export / net metering / wheeling / export all) — grid-tied and hybrid only;
     never past the scheme's EMRC cap (AC allowed × DC/AC) nor what the roof / land holds */
  async or2_size() { const st = this.stype(); if (this.isOff()) throw new Error('الحجم الأمثل لآلية الربط للأنظمة المربوطة على الشبكة بس. المنفصل بيتحجّم على أسوأ شهر والبطارية (البند 2).'); const mech = this.f.mech || 'netOn', H = await this.o2Hourly(); if (!H.load && mech !== 'sellAll') throw new Error('أدخل الفواتير أو جدول الأحمال أول.');
    const E = this.or2E(), c = H.c, R0 = this.roof(), m = this.mod(); let cap = null; if (R0 && R0.pts && R0.pts.length > 2) { try { const R1 = JSON.parse(JSON.stringify(R0)); R1.lay.fill = 'max'; delete R1.lay.nMan; delete R1.lay.cs; const Y = this.layoutOf(R1, m, null, this.num('tilt'), null); if (Y && Y.n) cap = Y.n * m.Pmax / 1000; } catch (e) { cap = null; } }
    const util = !!this.utilOn(), z = this.emrcSize(), dc = this.dcacLim() || 1.2, aMax = !util && z && z.kwAllowed > 0 && isFinite(z.kwAllowed) ? z.kwAllowed : null, capE = aMax ? aMax * dc : null; // the scheme's own limit (REG 58: share of consumption ÷ 150, the 16 A rule for homes) × DC/AC
    const peak = H.load ? Math.max(...H.load) : 0, P0 = cap || Math.max(c.kWp * 2, peak * 2.5), Pmax = capE ? Math.min(P0, capE) : P0, k = this.num('pk') || 1;
    const capex = P => { const e = PR.estimate({ kWp: P, kWac: P / 1.15, stype: st, phase: this.subPh(), sector: this.f.sector, mount: this.f.mount || 'roof', k }); return e.tot[1]; };
    const W = J.WHEEL.v[util && this.utilPlan() && this.utilPlan().grid === 'hv132' ? 't2d' : 'dist'], bb = (this.num('bb') || 0) / 1000, sell = E.expJD != null ? E.expJD : bb || 0.04;
    const mon = H.rows.map(r => (r.month || 1) - 1), per = H.rows.map(r => J.periodOf(Math.floor(r.hour) % 24)), R = O2.sizeOpt(H.pv1, H.load || H.pv1.map(() => 0), { mode: mech, mon, per, price: E.impJD, bb, sell, wheel: W.fils / 1000, loss: W.loss, fee: this.num('fee') || 0, dcac: dc, capex, Pmax, step: Pmax / 60, wacc: E.wacc, years: E.years, deg: E.deg });
    if (mech === 'zero' && H.load) R.day = O2.limiterDay(H.pv1, H.load, R.best.P, 172);
    R.cur = { P: Math.round(c.kWp * 100) / 100 }; { let used = 0; if (H.load) for (let h = 0; h < H.pv.length; h++) used += Math.min(H.pv[h], H.load[h]); R.cur.used = Math.round(used); }
    return Object.assign(R, { cap: cap ? Math.round(cap * 10) / 10 : null, capE: capE ? Math.round(capE * 100) / 100 : null, aMax: aMax ? Math.round(aMax * 100) / 100 : null, dc, peak: Math.round(peak * 10) / 10, price: E.impJD, bb, sell, wheel: W, fee: this.num('fee') || 0, mech, mechAr: (J.MECH[mech] || {}).ar || mech, hyb: st === 'hybrid' }); }
  or2_zero() { return this.or2_size(); } // older name
  or2SizeApply() { const R = this.or2 && this.or2.size; if (!R || !R.best) return; if (R.mech !== (this.f.mech || 'netOn')) { this.toast('آلية الربط تغيّرت بعد الحساب، احسب من جديد', 'bad'); return; } this.designKWp(R.best.P); this.or2 = Object.assign({}, this.or2, { size: Object.assign({}, R, { applied: true }) }); this.toast('انصمم النظام على ' + R.best.P + ' kWp (' + R.mechAr + ') ✓', 'ok'); this.emit(); }
  /* modules the drawn land / roof really holds for an option (same layout engine as the drawing: its Ns, tilt and row pitch) */
  orFit(x) { const R = this.roof(); if (!R || !R.pts || R.pts.length < 3) return null; const R1 = JSON.parse(JSON.stringify(R)), L = R1.lay; L.fill = 'max'; delete L.nMan; delete L.cs; delete L.keepD;
    if (x.gcr) { const s = x.mod.s, mS = L.orient === 'L' ? Math.min(s.L, s.W) : Math.max(s.L, s.W), nr = Math.max(1, +L.nr || 2); L.pitchMode = 'manual'; L.pitch = (Math.round((nr * mS + (nr - 1) * (+L.gapY || 0)) / x.gcr * 100) / 100).toFixed(2); }
    const ns0 = this.f.ns; this.f.ns = String(x.ns); let Y = null; try { Y = this.layoutOf(R1, x.mod.s, null, x.tilt, null); } catch (e) { Y = null; } finally { this.f.ns = ns0; }
    return Y && Y.n ? Y.n : null; }
  orApply(i) { const R0 = this.orRes, x = R0 && R0.top && R0.top[i]; if (!x) return; const before = this.orSnap(); this.roofFollow();
    this.set('modP', x.mod.key); this.setMod(); this.set('invP', x.inv.key); this.setInv(); this.set('nInv', x.n); this.set('ns', x.ns); this.set('nstr', x.k); this.set('tilt', x.tilt); if (x.blk) this.set('uBlk', x.blk.blk); // plant: the block size whose cost and checks were shown
    const R = this.roof(); if (R && R.pts && R.pts.length > 2 && x.gcr) { const L = R.lay, s = x.mod.s, mS = L.orient === 'L' ? Math.min(s.L, s.W) : Math.max(s.L, s.W), nr = Math.max(1, +L.nr || 2), Sl = nr * mS + (nr - 1) * (+L.gapY || 0);
      L.pitchMode = 'manual'; L.pitch = (Math.round(Sl / x.gcr * 100) / 100).toFixed(2); }
    if (R && R.pts && R.pts.length > 2) { if (R.lay.fill === 'count') { R.lay.nMan = x.N; R.lay.nReq = x.N; } this.set('roof', JSON.stringify(R)); this.RC = null; } // a counted ground field takes the option's module count
    this.UTC = null; this.sysCheck(); this.orRes = Object.assign({}, R0, { applied: i, diff: { before, after: this.orSnap() } }); this.toast('انطبق خيار المُحسِّن ✓', 'ok'); this.simLater(); this.syncLater(); this.emit(); }
  optName(val) { if (/^[dl]:/.test(val)) { const r = this.dbRow('inverters', val); return r ? r.brand + ' ' + r.model : val; } const p = S.INVERTERS[val.slice(2)]; return p ? p.name : val; }
  applyOpt(i) { const r = this.optRes && this.optRes.list[i]; if (!r) return; this.roofFollow(); this.set('invP', r.val); this.setInv(); this.set('nInv', r.n); this.set('ns', r.lay.ns); this.set('nstr', r.lay.nstr); this.set('bN', r.nb);
    this.batUpd(); this.sysCheck(); this.optRes = Object.assign({}, this.optRes, { applied: i }); this.toast('انطبق الخيار ✓', 'ok'); this.simLater(); this.syncLater(); this.emit(); }
  /* daytime surplus that is wasted → suggest moving flexible (non-critical) loads into the sunny hours */
  shiftSuggest(base) { if (this.cmode !== 'loads') return null;
    const rows = this.loadRows(), day = h => h >= 9 && h < 16, out = [], un = base.Y.eUnused / 365; let room = un * 0.8;
    rows.map((r, i) => ({ r, i })).filter(({ r }) => !r.c && r.W && r.q).map(({ r, i }) => { const hs = this.hoursOf(r.a, r.b), n = hs.length, off = hs.filter(h => !day(h)).length;
      return { i, r, n, off, e: r.W * r.q * r.f * n / 1000 }; }).filter(x => x.n && x.n <= 7 && x.off && x.n < 24).sort((a, b) => b.e - a.e).forEach(x => {
      if (x.e > room) return; room -= x.e; const a = Math.round(12.5 - x.n / 2); out.push({ i: x.i, n: x.r.n || ('حمل ' + (x.i + 1)), e: x.e, from: x.r.a + '–' + x.r.b, to: a + '–' + (a + x.n) }); });
    return { list: out, unusedDay: un }; }
  applyShift() { const S2 = this.optRes && this.optRes.shift; if (!S2 || !S2.list.length) return; const mv = {}; S2.list.forEach(x => { mv[x.i] = x.to.split('–').map(Number); }); this.loads = this.loads.map((l, i) => mv[i] ? Object.assign({}, l, { a: mv[i][0], b: mv[i][1] }) : l);
    const tol = this.optRes.tol * 100; this.sumLoads(); this.emrc(); clearTimeout(this.adT); this.toast('انتقلت الأحمال المرنة للنهار ✓ جاري إعادة التصميم', 'ok');
    return this.autoD().then(() => this.optimize(tol)); }
  priceEst(c) { c = c || this.lastC; if (!c || !c.kWp) return null; const has = this.hasBat(), B = has ? this.bank() : null;
    return PR.estimate({ kWp: c.kWp, kWac: c.kWac, stype: this.stype(), phase: this.isOff() ? this.f.iPh : this.subPh(), sector: this.f.sector, batKWh: B ? B.kWh : 0, batHV: B ? B.V > 100 : false, batPlant: this.acPlant(), mount: this.f.mount || 'roof', k: this.num('pk') || 1 }); }
  priceCard(c) { const E = this.priceEst(c); if (!E) return ''; const r3 = v => fmt(Math.round(v / 10) * 10, 0);
    let h = '<div class="card price-card"><h2>السعر التقديري للنظام <small>تسليم مفتاح — ' + esc(E.segAr) + '</small></h2>';
    h += '<div class="kpis">' + kpi('تقدير منخفض', r3(E.tot[0]) + ' JD') + kpi('التقدير النموذجي', r3(E.tot[1]) + ' JD') + kpi('تقدير مرتفع', r3(E.tot[2]) + ' JD') + kpi('سعر الواط', fmt(E.perW[1], 3) + ' JD/W') + '</div>';
    h += '<table><thead><tr><th>البند</th><th class="n">منخفض</th><th class="n">نموذجي</th><th class="n">مرتفع</th><th>ملاحظة</th></tr></thead><tbody>';
    E.lines.forEach(l => { h += '<tr><td>' + esc(l.k) + '</td><td class="n">' + r3(l.v[0]) + '</td><td class="n">' + r3(l.v[1]) + '</td><td class="n">' + r3(l.v[2]) + '</td><td class="mute">' + esc(l.note) + '</td></tr>'; });
    h += '<tr><th>المجموع</th><th class="n">' + r3(E.tot[0]) + '</th><th class="n">' + r3(E.tot[1]) + '</th><th class="n">' + r3(E.tot[2]) + '</th><th></th></tr></tbody></table>';
    h += '<div class="mute">طريقة الحساب: سعر الكيلوواط بينزل كل ما كبر النظام. أخذنا نقاط أسعار معروفة لكل فئة (منزلي سنغل فيز، منزلي 3 فاز، تجاري، مزارع)، وبين النقاط حسبنا بالنسبة والتناسب على مقياس لوغاريتمي. السعر بيشمل الألواح والانفيرتر والهيكل والكوابل والحمايات والتركيب والموافقات، والبطاريات لحالها. هاد تقدير أولي مش عرض سعر. المصادر: ' + esc(E.src) + '</div></div>';
    return h; }
  costCard(R) { const rows = [], miss = []; let tot = 0;
    const add = (sel, kind, tbl, qty, label, unitW) => { const v = this.f[sel] || ''; if (v.indexOf('d:') !== 0) { miss.push(label + (v[0] === 'l' ? '' : ' (قالب عام)')); return; } const r = this.dbRow(tbl, v), bp = r && this.bestPrice(kind, r.id);
      if (!bp) { miss.push(label + ': ' + (r ? r.brand + ' ' + r.model : '') + ' بدون سعر'); return; } const u = bp.p.unit === 'W' ? bp.p.price_jod * (unitW || 0) : bp.p.unit === 'kWh' ? bp.p.price_jod * (r.capacity_kwh || 0) : bp.p.price_jod;
      rows.push([label, r.brand + ' ' + r.model, qty, u, qty * u, bp.sup, bp.p.quoted_on]); tot += qty * u; };
    add('modP', 'module', 'modules', R.c.nModules, 'ألواح', R.m.Pmax); add('invP', 'inverter', 'inverters', this.num('nInv') || 1, 'انفيرتر');
    if (R.stor && !R.stor.nb) add('batP', 'battery', 'batteries', R.stor.bank.n, 'بطاريات');
    let h = '<div class="card"><h2>تكلفة المعدات الرئيسية <small>من قاعدة الأسعار (أقل سعر لكل بند)</small></h2>';
    if (!this.sess) return h + '<div class="mute">سجّل دخول من "قاعدة البيانات" واختار المعدات منها عشان تطلع التكلفة.</div></div>';
    if (rows.length) { h += '<table><thead><tr><th>البند</th><th>الموديل</th><th class="n">الكمية</th><th class="n">سعر الوحدة JD</th><th class="n">المجموع JD</th><th>المورد</th><th>تاريخ السعر</th></tr></thead><tbody>';
      rows.forEach(r => { h += '<tr><td>' + r[0] + '</td><td>' + esc(r[1]) + '</td><td class="n">' + r[2] + '</td><td class="n">' + fmt(r[3], 2) + '</td><td class="n">' + fmt(r[4], 0) + '</td><td>' + esc(r[5]) + '</td><td>' + esc(r[6] || '') + '</td></tr>'; });
      h += '<tr><th colspan="4">المجموع (بدون الهيكل والكوابل والحمايات والتركيب)</th><th class="n">' + fmt(tot, 0) + '</th><th colspan="2"></th></tr></tbody></table>';
      if (R.bill && R.bill.year.saving > 0) h += '<div class="mute">فترة استرداد المعدات الرئيسية بس ≈ ' + fmt(tot / R.bill.year.saving, 1) + ' سنة، على التوفير السنوي ' + fmt(R.bill.year.saving, 0) + ' JD.</div>'; }
    if (miss.length) h += '<div class="mute">ناقص سعر: ' + miss.map(esc).join('، ') + '. ضيف السعر من "قاعدة البيانات" ← الأسعار.</div>';
    return h + '</div>'; }

  /* ---------- database CRUD ---------- */
  label(t, r) { if (!r) return '—'; if (t === 'suppliers') return r.name; if (t === 'prices') return r.item_label || ''; return r.brand + ' ' + r.model; }
  itemLabel(p) { const t = KIND2T[p.item_kind]; if (!t) return p.item_label || '—'; return this.label(t, this.DB[t].filter(r => r.id === p.item_id)[0]); }
  dbSave(t, id, body) { const q = id ? this.rest(t + '?id=eq.' + id, { method: 'PATCH', body }) : this.rest(t, { method: 'POST', body });
    return q.then(res => { const row = res && res[0]; if (row) { if (id) this.DB[t] = this.DB[t].map(x => x.id === row.id ? row : x); else this.DB[t] = this.DB[t].concat([row]); }
      this.toast('انحفظ بقاعدة البيانات ✓', 'ok'); this.emit(); return row; }); }
  dbDelete(t, id) { return this.rest(t + '?id=eq.' + id, { method: 'DELETE' }).then(() => { this.DB[t] = this.DB[t].filter(x => x.id !== id); this.toast('انحذف', 'ok'); this.emit(); }); }

  /* ---------- auto design (bills or loads) — Madama methodology ---------- */
  invCands(kinds) { const t = this.stype(), ok = kinds || (this.isOff() ? ['offgrid'] : t === 'hybrid' ? ['hybrid', 'offgrid'] : ['grid']), L = [];
    this.allRows('inverters').forEach(({ val, r, lib }) => L.push({ val, s: this.getInvSpec(val), name: r.brand + ' ' + r.model, lib, verified: !!r.verified }));
    Object.keys(S.INVERTERS).forEach(k => L.push({ val: 'p:' + k, s: S.INVERTERS[k], name: S.INVERTERS[k].name }));
    let c = L.filter(x => ok.indexOf(x.s.kind) >= 0 && x.s.Pac > 0); if (!c.length && t === 'grid') c = L.filter(x => x.s.Pac > 0); return c; }
  plantCands() { return this.invCands(['grid']).filter(x => SU.plantInv(x.s) && this.compatInv(x.s)).map(x => Object.assign({ max: 600 }, x)); }
  capMods(sp) { const w = S.nsWindow(this.mod(), sp, this.T()), pdc = sp.Pdc || sp.Pac * 1.3; return Math.max(1, Math.min(w.nsMax * w.npMaxMPPT * sp.nMPPT, Math.floor(pdc * 1000 / this.num('mP') + 1e-9))); }
  compatInv(s) { const w = S.nsWindow(this.mod(), s, this.T()); return w.npMaxMPPT >= 1 && w.nsMin <= w.nsMax && (!this.NEEDMOD || w.nsMin <= Math.max(this.NEEDMOD, 1)); }
  pickInv(req, mode, kinds) { const all = this.invCands(kinds).filter(x => this.compatInv(x.s)), ph = this.subPh(), same = all.filter(x => x.s.phase === ph);
    if (this.isOff()) return this.pickFrom(all.map(x => Object.assign({ max: SU.parMax(x.name).max }, x)), req, mode, true) || (kinds ? null : this.pickFrom(this.plantCands(), 0.001, mode)); // off-grid: no grid phase to match, take the smallest inverter that fits
    let r = this.pickFrom(same, req, mode, !(this.stype() === 'grid' && !kinds)); // the inverter phase must match the subscription phase
    if (this.stype() === 'grid' && !kinds) { const r2 = this.pickInv(req, mode, ['grid', 'hybrid']); // a hybrid-type inverter works on the grid too: use it when it gets closer to the most the EMRC allows
      if (!r || (r2 && !r2.over && mode === 'cap' && r2.n * r2.x.s.Pac > r.n * r.x.s.Pac + 0.05)) r = r2; } return r; }
  /* every inverter × count that fits, best first. cap: closest to the allowed power with few units and small losses, cover: fewest units that carry the load and the modules */
  rankInv(c, req, mode) { const top = this.utilOn() ? 600 : 10, L = [], pen = x => x.pen != null ? x.pen : (x.pen = SU.invPenalty(x, this.num('mImp')) + (this.hasBat() && x.s.bVmin && !this.hasFit(x) ? 0.1 : 0));
    c.forEach(x => { const P = x.s.Pac, mx = x.max || top; let n;
      if (mode === 'cap') { n = Math.min(Math.floor(req / P + 1e-9), mx); if (n < 1) return; }
      else { n = Math.ceil(req / P - 1e-9); if (this.NEEDMOD) n = Math.max(n, Math.ceil(this.NEEDMOD / this.capMods(x.s) - 1e-9)); if (n > mx) return; }
      L.push({ x, n, tot: n * P }); });
    if (mode === 'cap') { const one = this.utilOn() ? 0 : 0.015, val = q => q.tot * (1 - Math.min(0.1, one * (q.n - 1))) * (1 - 0.05 * pen(q.x)); return L.sort((a, b) => val(b) - val(a) || a.n - b.n); } // each extra unit has to earn 1.5 % more power (seven 3.7 kW units don't beat one of 25 kW)
    return L.sort((a, b) => a.n - b.n || a.tot - b.tot || pen(a.x) - pen(b.x)); }
  pickFrom(c, req, mode, last) { if (!c.length) return null; const best = this.rankInv(c, req, mode)[0] || null;
    if (!best && mode === 'cap' && last) { const mn = c.slice().sort((a, b) => a.s.Pac - b.s.Pac)[0]; return { x: mn, n: 1, over: true }; }
    return best; }
  /* is the drawn roof / land too small for the size the consumption needs? then efficiency counts more than price */
  areaTight() { try { const R = this.roof(); if (!R || !R.pts || R.pts.length < 3) return false; const A = Math.abs(RF.area(R.pts)); let kw = +this.f.kwpT || 0; if (!kw) { const y = this.bills().reduce((a, b) => a + b, 0); if (!(y > 0)) return false; kw = y / 1700; if (!this.isOff() && !this.utilOn(R)) { const z = this.emrcSize(); if (z && z.kwAllowed > 0) kw = Math.min(kw, z.kwAllowed * (this.dcacLim() || 1.2)); } } return kw > A * 0.11; } catch (e) { return false; } }
  modRank() { const tight = this.areaTight(), D = this.DB.modules, k = [tight, D.length, this.LIB.modules.length, this.DB.prices.length].join('|'); if (this.MRK && this.MRK.k === k && this.MRK.D === D && this.MRK.P === this.DB.prices) return this.MRK.L;
    const jw = r => { const bp = this.bestPrice('module', r.id); return bp ? (bp.p.unit === 'W' ? bp.p.price_jod : bp.p.price_jod / r.pmax_w) : null; }, L = SU.rankModules(this.allRows('modules').map(x => Object.assign(x, { jw: x.lib ? null : jw(x.r) })), { tight }); this.MRK = { k, D, P: this.DB.prices, L }; return L; }
  modCands() { return SU.shortModules(this.modRank(), 40).concat(Object.keys(S.MODULES).map(k => ({ val: 'p:' + k, why: 'قالب عام، سجّل دخول عشان يختار من القاعدة' }))); }
  /* does any battery in the list work with this inverter for sure? */
  hasFit(x) { const M = this.fitMemo && this.fitMemo.n === this.DB.batteries.length + this.LIB.batteries.length ? this.fitMemo : (this.fitMemo = { n: this.DB.batteries.length + this.LIB.batteries.length, m: {} }), k = x.val; if (k in M.m) return M.m[k];
    return M.m[k] = this.allRows('batteries').some(({ r }) => r.voltage_nom >= x.s.bVmin && r.voltage_nom <= x.s.bVmax && SU.batFit(x.name, r.brand + ' ' + r.model, r.voltage_nom > 100) === 2); }
  /* the batteries that work with the chosen inverter, best first: confirmed by the maker, lithium, at most 30 units, least spare capacity for the need, same brand */
  batRank() { const v = this.inv(), acp = this.acPlant(), inv = this.optLabel('invP'), ib = inv.split(' ')[0].toLowerCase(), need = this.batNeed(), kac = (this.num('nInv') || 1) * (v.Pac || 0), pk = Math.max(0, ...this.dailyProfile()) * 1.25;
    const L = this.allRows('batteries').map(({ val, r, lib }) => ({ val, name: r.brand + ' ' + r.model, V: this.batV(r), kWh: +r.capacity_kwh || 0, use: (r.dod_pct || 90) / 100, I: +r.max_charge_a || 0, lead: r.chemistry && !/LFP|li/i.test(r.chemistry) ? 1 : 0, sure: r.verified ? 0 : lib ? 2 : 1 })).concat(Object.keys(S.BATTERIES).map(k => { const b = S.BATTERIES[k]; return { val: 'p:' + k, name: b.name, V: b.V, kWh: b.kWh, use: (b.dod || 90) / 100, I: b.Ich || 0, lead: 0, sure: 3 }; }));
    const F = L.filter(b => { b.pcs = SU.pcsOf(b.name); if (acp) return !!b.pcs; return !b.pcs && b.kWh > 0 && (!v.bVmin || b.V >= v.bVmin && b.V <= v.bVmax) && !(kac > 0 && b.val[0] !== 'p' && b.kWh > 8 * kac); });
    F.forEach(b => { b.fit = acp ? 2 : SU.batFit(inv, b.name, b.V > 100); b.own = b.name.split(' ')[0].toLowerCase() === ib ? 0 : 1; const ku = b.lead ? b.kWh * b.use / 0.9 : b.kWh; b.n = need > 0 ? Math.max(1, Math.ceil(need / ku - 1e-9)) : 1; if (acp && b.I > 0) b.n = Math.max(b.n, Math.ceil(pk / (b.I * b.V / 1000) - 1e-9)); b.many = b.n > 30 && !acp ? 1 : 0; b.spare = need > 0 ? Math.round((b.n * ku - need) / need / 0.1) : 0; });
    return F.sort((a, b) => b.fit - a.fit || a.lead - b.lead || a.many - b.many || (a.many ? a.n - b.n : 0) || a.spare - b.spare || a.own - b.own || a.n - b.n || a.sure - b.sure); }
  pickBat() { const v = this.inv(), cur = this.f.batP, pcs = SU.pcsOf(this.optLabel('batP')), V = this.num('bV');
    if (this.batManual && V && (this.acPlant() ? pcs : !pcs && (!v.bVmin || V >= v.bVmin && V <= v.bVmax))) return; // a battery the user picked stays while the inverter takes it
    const f = this.batRank()[0]; if (f && f.val !== cur) { this.set('batP', f.val); this.setBat(); } }
  batNeed() { const prof = this.dailyProfile(); let night = 0; prof.forEach((x, h) => { if (h < 7 || h >= 17) night += x; }); const d = this.num('bDays') || 1;
    let need = night * d / 0.8 / 0.95; if (this.stype() === 'hybrid') { const v = this.inv(), kac = Math.min((this.num('nInv') || 1) * (v.Pac || 0), this.kwpNow() || Infinity); if (kac > 0) need = Math.min(need, kac * 3); } return need; }
  yieldSpec() { const m = this.mod(), g = m.gammaP || -0.30, ef = isFinite(m.eff) ? m.eff : 0.21, L = this.losses(), k = [this.num('lat'), this.num('lon'), this.num('tz'), this.num('alb'), this.num('tilt'), this.num('az'), g, JSON.stringify(L), this.num('kIrr')].join('|');
    if (this.YC[k]) return Promise.resolve(this.YC[k]);
    return this.getWeather().then(j => { const W = PG.fromJSON(j, this.num('tz')).rows, r = C.simulate({ weather: W, module: { Pmax: 1000, gammaP: g, eff: ef }, nModules: 1, tilt: this.num('tilt'), azimuth: this.num('az'), site: this.site(), losses: L, lowIrrK: this.num('kIrr') });
      let yw = Infinity, wm = 0; r.monthly.forEach((x, i) => { const y = x.eArray / MD[i]; if (y < yw) { yw = y; wm = i; } }); return this.YC[k] = { Y: r.year.eOut, yw, wm }; }); }
  async autoD(YS) {
    const t = this.stype(), prof = this.dailyProfile(), Ed = prof.reduce((a, b) => a + b, 0), peak = t === 'offgrid_nb' ? Math.max.apply(null, prof.slice(7, 17)) : Math.max.apply(null, prof); let kac, pk, z = null; // no battery: only the daytime peak can run
    const say = (h) => { this.out.autoRes = h; this.emit(); };
    if (!this.viewOnly && !this.LIB.modules.length) { await this.loadLib(); } // the choice is made from the whole list
    if (Ed <= 0) return say('<div class="warn">أدخل الفواتير أو جدول الأحمال أولاً.</div>');
    if (this.num('tilt') == null && this.num('az') != null && (this.roof() || { pts: [] }).pts.length > 2 && (this.isOff() || BS.bestOn(this) || this.f.dBasis === 'max' || this.f.dBasis === 'kwp')) { try { this.set('tilt', await BS.bestTilt(this)); this.RC = null; this.toast('حطينا الميل ' + this.f.tilt + '° (' + (this.isOff() ? 'أحسن شمس بأضعف شهر' : 'أكثر شمس بالسنة') + ')', 'ok'); } catch (e) { /* no weather: the message below asks for the tilt */ } }
    if (this.num('tilt') == null || this.num('az') == null) return say('<div class="warn">أدخل الميل (Tilt) والاتجاه (Azimuth) بتبويب 2 أولاً، وبعدها التصميم بيطلع لحاله.</div>');
    if (YS == null) { say('<div class="mute">جاري حساب الإنتاج النوعي للموقع من PVGIS…</div>');
      try { YS = await this.yieldSpec(); } catch (e) { return say('<div class="warn">خطأ بالطقس: ' + esc(e.message) + '</div>'); } }
    let BP = null, kacA = 0; if (!this.isOff()) { if (BS.bestOn(this)) say('<div class="mute">🤖 بقارن الأحجام وطرق الربط وبختار الأنسب…</div>'); const bk = this.backN; try { BP = await BS.bestPick(this); } catch (e) { BP = null; } if (bk !== this.backN) return; } // the size and scheme with the highest net gain (null: a typed / hand size, a utility plant, or no result → the EMRC allowance as before)
    const off = this.isOff(), nbT = t === 'offgrid_nb', dnA = this.dayNight(prof), Yspec = off ? null : YS.Y, annual = this.bills().reduce((a, x) => a + x, 0), needKWp = Yspec ? annual / Yspec : null; let dmax = null;
    let modWhy = '', first = null; const mods = (this.num('mP') && !this.modAuto) ? [{ val: null, why: '' }] : this.modCands();
    for (let mi = 0; mi < mods.length; mi++) { if (mods[mi].val) { this.set('modP', mods[mi].val); this.setMod(); }
      if (off) { kac = peak * 1.25; this.NEEDMOD = Math.ceil((nbT ? dnA.day : Ed) / (YS.yw * (nbT ? 0.93 : 0.88)) * 1000 / this.num('mP') - 1e-9); pk = this.pickInv(kac, 'cover'); this.NEEDMOD = null; }
      else { z = this.emrcSize(); if (!z) return say('<div class="warn">أدخل الاستهلاك.</div>'); kac = kacA = this.kwAllowed(z); if (BP) kac = Math.min(kac, BP.kac); dmax = z.dcacMax; pk = null; // utility plant: the whole consumption, no rooftop caps
        pk = this.pickInv(kac, 'cap'); }
      // prefer a module whose current the inverter's MPPT takes without clipping (Imp ≤ Imax per MPPT); else keep the first that works
      const clip = pk && pk.x.s.ImaxMPPT && this.num('mImp') > pk.x.s.ImaxMPPT + 1e-6;
      if (pk && !first) first = { i: mi, pk, kac, z }; if (pk && !pk.over && !clip) { modWhy = mods[mi].why; break; } if (pk && !pk.over && !this.noClip) this.noClip = { i: mi, pk, kac, z }; }
    if ((!pk || pk.over || (pk.x.s.ImaxMPPT && this.num('mImp') > pk.x.s.ImaxMPPT + 1e-6)) && this.noClip && mods.length > 1) { const q = this.noClip; if (mods[q.i].val) { this.set('modP', mods[q.i].val); this.setMod(); } pk = q.pk; kac = q.kac; z = q.z || z; modWhy = mods[q.i].why; first = null; }
    this.noClip = null;
    if (mods[0].val) this.modAuto = true;
    if ((!pk || pk.over) && first) { if (mods[first.i].val) { this.set('modP', mods[first.i].val); this.setMod(); } pk = first.pk; kac = first.kac; z = first.z || z; modWhy = mods[first.i].why; }
    if (!pk) return say('<div class="warn">ما لقيت انفيرتر ' + (off ? '' : (this.subPh() === '1ph' ? 'سنغل فيز' : '3 فاز') + ' ') + 'مناسب بالقاعدة (النوع ' + t + '، المطلوب ' + fmt(kac, 2) + ' kW). أضف موديل بهالطور لقاعدة البيانات، أو سجّل دخول عشان تنحمّل القاعدة.</div>');
    this.set('invP', pk.x.val); this.setInv(); say('<div class="mute">جاري التصميم…</div>');
    if (off) await this.offgridSize();
    else { this.set('dcacT', this.dcacLim()); this.fromBills(); const m0 = this.mod(), v0 = this.inv(), n0 = pk.n || 1; dmax = this.dcacLim(); const dc = dmax; this.set('nInv', n0);
      const invKW = Math.min(n0 * v0.Pac, kac), tg0 = Math.max(1, Math.floor(invKW * dc * 1000 / m0.Pmax + 1e-9)), tg = BP ? Math.max(1, Math.min(tg0, Math.floor(BP.n * BP.w / m0.Pmax + 1e-9))) : tg0, a = this.auto(tg);
      this.out.sizeMsg = '<div class="info">نفس طريقة الإكسل تبعك: عدد الألواح = ROUNDDOWN(قدرة الانفيرتر ' + fmt(invKW, 2) + ' kW × DC/AC ' + dc + ' (' + (this.subPh() === '1ph' ? 'سنغل فيز' : '3 فاز') + ') × 1000 ÷ ' + m0.Pmax + ' W) = <b>' + tg0 + ' لوح</b>' + (tg < tg0 ? '، والمساحة المرسومة بتساع ' + tg : '') +
        (a.ok ? '، ترتيبها ' + a.ns + ' × ' + a.nstrPerInv + ' × ' + n0 + ' = ' + a.nModules + ' لوح' + (a.nModules < tg ? ' (أقرب ترتيب بيمشي مع جهد وتيار الانفيرتر)' : '') : '') + '.</div>' +
        (a.ok && a.nModules * m0.Pmax / 1000 > kac * dc + 0.01 ? '<div class="warn">⚠ الاستهلاك صغير: الهيئة بتسمح بـ ' + fmt(kac, 2) + ' kW AC × ' + dc + ' = ' + fmt(kac * dc, 2) + ' kWp بس، وأصغر string بيشتغل على هالانفيرتر ' + a.nModules + ' لوح = ' + fmt(a.nModules * m0.Pmax / 1000, 2) + ' kWp (جهد التشغيل الأدنى للانفيرتر). شركة الكهرباء ممكن ترفضه: الحل مايكرو انفيرتر لكل لوح، أو استهلاك أكبر (أقل استهلاك لهالتصميم ≈ ' + fmt(Math.ceil(a.nModules * m0.Pmax / 1000 / dc * J.SIZING.kWhPerKWMonth), 0) + ' ك.و.س/شهر).</div>' : ''); }
    if (this.hasBat()) { this.pickBat(); this.batSug(); }
    const nI = this.num('nInv') || 1, v = this.inv(), m = this.mod(), kwp = this.kwpNow(), nb = this.num('bN'), hp = prof.indexOf(peak), pctPk = peak / Ed * 100, cnt = this.billsFilled(), LASTOG = this.LASTOG, LASTB = this.LASTB, cm = this.cmode;
    const row = (k, val, ex, bold) => '<tr><td>' + (bold ? '<b>' + k + '</b>' : k) + '</td><td class="n">' + val + (ex ? '<div class="ex">↳ ' + ex + '</div>' : '') + '</td></tr>';
    const dcx = dmax ? Math.min(this.num('dcacT') || dmax, dmax) : null;
    const sum = '<table><tbody>' +
      row('الاستهلاك', fmt(Ed, 1) + ' kWh/يوم (' + fmt(annual, 0) + ' سنوي)', cm === 'bills' ? 'من الفواتير اللي دخلتها (' + cnt + ' شهر): مجموع السنة ' + fmt(annual, 0) + ' kWh ÷ 365 يوم = ' + fmt(Ed, 1) + ' باليوم.' + (cnt < 12 ? ' الأشهر الفاضية حطيناها بمعدل الفواتير اللي دخلتها.' : '') : 'من جدول الأحمال: كل جهاز = القدرة (W) × العدد × ساعات التشغيل × معامل الحمل، ومجموعهم ' + fmt(Ed, 1) + ' kWh باليوم. × 365 = ' + fmt(annual, 0) + ' بالسنة.') +
      (Yspec ? row('الإنتاج النوعي المتوقع', fmt(Yspec, 0) + ' kWh/kWp/سنة', 'ركّبنا لوح تجريبي قدرته 1 kWp على الميل ' + this.num('tilt') + '° والاتجاه ' + this.num('az') + '°، وشغّلناه سنة كاملة ساعة بساعة على بيانات شمس وحرارة حقيقية لموقعك من PVGIS (قياسات قمر صناعي 2005–2023)، مع نفس خسائر مشروع مدامة (غبار 3٪، حرارة، كوابل، انفيرتر). طلع إنه بينتج ' + fmt(Yspec, 0) + ' kWh بالسنة.') +
        row('kWp المطلوب للاستهلاك', '<b>' + fmt(needKWp, 2) + ' kWp</b>', 'عشان تغطي ' + fmt(annual, 0) + ' kWh بالسنة، وكل 1 kWp بيعطي ' + fmt(Yspec, 0) + ': ' + fmt(annual, 0) + ' ÷ ' + fmt(Yspec, 0) + ' = ' + fmt(needKWp, 2) + ' kWp. هاي القدرة اللي بتغطي 100٪ من فاتورتك.') : '') +
      (off ? row('أعلى حمل ساعي × 1.25', fmt(kac, 2) + ' kW', cm === 'bills' ? (t === 'offgrid_nb' ? 'بدون بطاريات بس أحمال النهار بتشتغل، فأخذنا أعلى ساعة بين 7:00 و 17:00 من يوم بيت أردني نموذجي: بتاخد ' : 'الفاتورة بتقول كم صرفت بالشهر بس، مش بأي ساعة. فافترضنا يوم بيت أردني نموذجي: أعلى ساعة (7–8 المسا) بتاخد ') + fmt(pctPk, 1) + '٪ من استهلاك اليوم. ' + fmt(Ed, 1) + ' × ' + fmt(pctPk, 1) + '٪ = ' + fmt(peak, 2) + ' kW، وضربناها × 1.25 هامش أمان = ' + fmt(kac, 2) + ' kW. (بجدول الأحمال الرقم بيطلع من أجهزتك الحقيقية.)' : 'من جدول الأحمال: أكثر ساعة فيها أجهزة شغالة مع بعض هي الساعة ' + hp + ':00، ومجموعها ' + fmt(peak, 2) + ' kW. × 1.25 هامش أمان = ' + fmt(kac, 2) + ' kW.')
        : row('المسموح من الهيئة (AC)', fmt(kacA, 2) + ' kW → أقصى ألواح ' + fmt(kacA * dcx, 2) + ' kWp', 'نظام الهيئة 58/2024 بيسمح بـ 1 kW لكل 150 kWh من معدل استهلاكك الشهري: ' + fmt(z.monthly, 0) + (z.capPct < 1 ? ' × ' + (z.capPct * 100) + '٪ (غير منزلي)' : '') + ' ÷ 150 = ' + fmt(z.kwByConsumption, 2) + ' kW.' + (z.kwAmp < z.kwByConsumption ? ' وللمنزلي في حد 16 أمبير للطور = ' + fmt(z.kwAmp, 2) + ' kW، فأخذنا الأقل.' : '') + ' والألواح مسموح تكون لحد ' + dcx + ' × هالرقم.')) +
      (off && LASTOG ? row('أسوأ شهر', MON[LASTOG.wm] + ': ' + fmt(LASTOG.yw, 2) + ' kWh/kWp/يوم', 'من محاكاة لوح 1 kWp على موقعك وميلك: أقل شهر شمس هو ' + MON[LASTOG.wm] + '، وكل 1 kWp بيعطي فيه ' + fmt(LASTOG.yw, 2) + ' kWh باليوم. المنفصل ما إله شبكة تعوّض، فلازم يكفي بأسوأ شهر.') +
        row('kWp المطلوب (منفصل)', '<b>' + fmt(LASTOG.kWp, 2) + ' kWp</b>', (LASTOG.hr ? 'استهلاكك النهاري (7:00–17:00) ' + fmt(LASTOG.Ed, 1) + ' kWh. لو قسمناه على إنتاج اليوم: ' + fmt(LASTOG.Ed, 1) + ' ÷ (' + fmt(LASTOG.yw, 2) + ' × 0.93) = ' + fmt(LASTOG.hr.kE, 2) + ' kWp، بس هيك بنفترض إنه فائض الظهر بيغطي الصبح والعصر، وبدون بطارية هاد ما بيصير. فحسبناها ساعة بساعة على إنتاج ' + MON[LASTOG.wm] + ' (بكل ساعة بيتغطى الأقل بين الحمل وإنتاج نفس الساعة): ' + fmt(LASTOG.kWp, 2) + ' kWp بتغطي ' + fmt(LASTOG.hr.goal, 0) + '٪ من حمل النهار بأسوأ شهر' + (LASTOG.hr.kG > LASTOG.kWp * 1.05 ? '. لتوصل ' + fmt(LASTOG.hr.gG, 0) + '٪ بدك ' + fmt(LASTOG.hr.kG, 1) + ' kWp، بس كل kWp زيادة بيغطي أقل من نص إنتاجه (بيروح على ساعات الصبح والعصر الضعيفة)، فما بتوفّي اقتصادياً' : '') + '. (0.93 كفاءة الانفيرتر، لأنه ما في بطارية.)' : 'استهلاكك اليومي ' + fmt(LASTOG.Ed, 1) + ' ÷ (' + fmt(LASTOG.yw, 2) + ' × ' + LASTOG.eta + ') = ' + fmt(LASTOG.kWp, 2) + ' kWp. الـ 0.88 لأنه حوالي 12٪ من الطاقة بتضيع بالانفيرتر والشحن والتفريغ.')) : '') +
      (BP ? row('🤖 الحجم الأنسب', '<b>' + fmt(BP.kac, 2) + ' kW AC</b> · ' + esc(BS.mechAr(BP.mech)), 'جرّبنا كل أحجام الانفيرترات ضمن المسموح وعلى قد المساحة المرسومة، وأخذنا اللي بيربّحك أكثر بعد سعر النظام وبدل الشبكة. الشرح بكرت «النظام الأنسب».', 1) : '') +
      row('الألواح', '<b>' + fmt(kwp, 2) + ' kWp</b> = ' + (this.num('ns') * this.num('nstr') * nI) + ' لوح × ' + m.Pmax + ' W', (off ? 'عدد الألواح = kWp المطلوب ÷ قدرة اللوح (' + m.Pmax + ' W)، مقرّب لفوق لأقرب عدد بيعطي strings متساوية. ترتيبها: ' : 'عدد الألواح = ROUNDDOWN(قدرة الانفيرتر × ' + this.dcacLim() + ' × 1000 ÷ ' + m.Pmax + ' W)، متل الإكسل تبعك. الـ ' + this.dcacLim() + ' لأنه الاشتراك ' + (this.subPh() === '1ph' ? 'سنغل فيز (حد DC/AC 1.5)' : '3 فاز (حد DC/AC 1.2)') + ' حسب نظام 58/2024 م9/ج. ترتيبها: ') + this.num('ns') + ' لوح ورا بعض بكل سلسلة (string) × ' + this.num('nstr') + ' سلسلة × ' + nI + ' انفيرتر. هاد أكبر ترتيب بيضل جهده وتياره ضمن حدود الانفيرتر بالبرد (−10°) والحر (70°). ' +
        'اللوح: ' + esc(this.optLabel('modP')) + (modWhy ? ' — اخترناه لأنه ' + modWhy : '') + '.', 1) +
      row('الانفيرتر', '<b>' + nI + ' × ' + esc(pk.x.name) + '</b> = ' + fmt(nI * v.Pac, 1) + ' kW', (this.acPlant() ? 'النظام أكبر من اللي بتقدر عليه انفيرترات البطاريات على التوازي حسب الداتا شيت، فاخترنا انفيرترات محطات على قد الألواح (فئة 800 V). الشبكة بتبنيها محوّلات البطاريات (PCS)' + (this.pcsPlan() ? ': ' + this.pcsPlan().n + ' × ' + esc(this.pcsPlan().model) : '') + '.' : off ? 'لازم يكفي شغلتين: أعلى حمل (' + fmt(kac, 2) + ' kW)، وكل الألواح (كل انفيرتر بياخد ألواح لحد 1.3 × قدرته، وضمن عدد مداخله). أقل عدد بيحقق الاثنين = ' + nI + '.' : 'أصغر انفيرتر (أو مجموعة) بتكفي الألواح، وما بتتعدى المسموح من الهيئة (' + fmt(kac, 2) + ' kW).') + ' نسبة الألواح للانفيرتر (DC/AC) = ' + fmt(kwp, 2) + ' ÷ ' + fmt(nI * v.Pac, 1) + ' = ' + fmt(kwp / (nI * v.Pac), 2) + '.', 1) +
      (nbT ? '<tr class="nobat-row"><td><b>🔋 البطاريات</b></td><td class="n"><b>لا يوجد — نظام بدون بطاريات</b><div class="ex">↳ حساب البطاريات متوقف لهالنوع. أحمال الليل (17:00–07:00) = ' + fmt(dnA.night, 2) + ' kWh/يوم' + (dnA.night > 0 ? '، وهاي ما رح تتغطى وبتطلع E_Miss بالمحاكاة. إذا لازم تشتغل، غيّر النوع لـ "منفصل + بطاريات".' : '، يعني كل الأحمال نهارية ✓') + '</div></td></tr>' : '') +
      (this.hasBat() && LASTB ? row('استهلاك الليل', fmt(LASTB.night, 2) + ' kWh/يوم', cm === 'bills' ? 'حسب نفس اليوم النموذجي، من 5 المسا لـ 7 الصبح بتصرف ' + fmt(LASTB.night / Ed * 100, 1) + '٪ من استهلاك اليوم: ' + fmt(Ed, 1) + ' × ' + fmt(LASTB.night / Ed * 100, 1) + '٪ = ' + fmt(LASTB.night, 2) + ' kWh. هاد اللي لازم تغطيه البطارية لأنه ما في شمس.' : 'مجموع الأجهزة الشغالة من 5 المسا لـ 7 الصبح بجدولك = ' + fmt(LASTB.night, 2) + ' kWh. هاد اللي لازم تغطيه البطارية لأنه ما في شمس.') +
        row('البطارية المطلوبة', fmt(LASTB.need, 2) + ' kWh', 'ما بنفرّغ البطارية للآخر: بنستعمل من ' + this.num('bSmin') + '٪ لـ ' + this.num('bSmax') + '٪ بس (' + fmt(LASTB.win * 100, 0) + '٪) عشان تعيش أطول، وبيضيع 5٪ بالانفيرتر. ' + fmt(LASTB.night, 2) + ' × ' + LASTB.d + ' يوم ÷ ' + fmt(LASTB.win, 2) + ' ÷ 0.95 = ' + fmt(LASTB.need, 2) + ' kWh.') : '') +
      (this.hasBat() ? row('البطاريات', '<b>' + nb + ' × ' + esc(this.optLabel('batP')) + '</b> = ' + fmt(nb * this.num('bK'), 1) + ' kWh اسمي · <b>صافي ' + fmt((this.batNet() || {}).net, 1) + ' kWh</b>', LASTB ? fmt(LASTB.need, 2) + ' ÷ سعة الوحدة ' + LASTB.unit + ' kWh = ' + fmt(LASTB.need / LASTB.unit, 2) + '، مقرّب لفوق = ' + nb + ' وحدة.' + (this.acPlant() ? ' حاويات على لوحة الـ AC، وقدرتها بتكفي أعلى حمل × 1.25.' : ' البطارية: جهدها ضمن مدى الانفيرتر، و' + SU.FIT_AR[SU.batFit(this.optLabel('invP'), this.optLabel('batP'), this.num('bV') > 100)] + '.') : '', 1) : '') +
      '</tbody></table>' + (pk.over ? '<div class="warn">أصغر انفيرتر ' + (t === 'hybrid' ? 'هجين' : '') + ' بالقاعدة (' + pk.x.s.Pac + ' kW) أكبر من المسموح (' + fmt(kac, 2) + ' kW). أضف موديل أصغر أو حدّد التصدير (Zero export).</div>' : '') + '<div class="mute">الطريقة نفسها تبعت مدامة: ثوابت PVsyst، SOC من ' + this.num('bSmin') + '٪ لـ ' + this.num('bSmax') + '٪، ' + (off ? 'وبدون قيود الهيئة.' : 'وحدود الهيئة (نظام 58/2024).') + ' التفاصيل بتبويب 4، وشغّل المحاكاة بتبويب 6 عشان تتأكد من PR و' + (off ? 'E_Miss' : 'التوفير') + '.</div>';
    { const R = this.roof(); if (R && R.pts.length > 2) { if (BP) this.out.syncMsg = ''; if (this.eChg) { this.out.syncMsg = ''; this.roofFollow(); const R2 = this.roof(); delete R2.lay.nReq; delete R2.lay.pitchFit; R2.lay.off = []; this.set('roof', JSON.stringify(R2)); } this.RC = null; if (BP) { for (let i = 0; i < 6; i++) { CN.place(this); const Y = this.roofLayout(), n = this.lastC ? this.lastC.nModules : 0; if (!Y || !Y.n || Y.n >= n) break; const a = this.auto(Y.n); this.RC = null; if (!a.ok || !this.lastC || this.lastC.nModules >= n) break; } } /* whole strings / tables may hold a few less than the plain count: the design steps down until it all fits */ this.syncRoof(); } } this.eChg = false; if (BP) BS.bestSeal(this); this.simLater(); // a new design re-runs the results // new consumption → the drawing follows the new design (up to what the roof takes)
    this.autoFlash = Math.random();
    say('<div class="card" style="margin:12px 0 0;border-color:#fcd38a"><h2>⚡ نتيجة التصميم التلقائي <small>بتتحدث لحالها مع كل تعديل</small></h2>' + sum + '</div>');
  }
}

/* ---------- report helpers ---------- */
function kpi(t, v) { return '<div class="kpi"><div>' + t + '</div><b>' + v + '</b></div>'; }
function tr(k, v) { return '<tr><td style="width:32%;color:var(--mute)">' + k + '</td><td dir="auto" style="text-align:right">' + v + '</td></tr>'; }
function lossDiagram(s, c) {
  const y = s.year, A = c.area, rows = [];
  const L = (label, val, base, unit, isTot) => rows.push({ l: label, v: val, b: base, u: unit, t: isTot });
  L('Global horizontal irradiation', y.globHor, null, 'kWh/m²', 1);
  L('Global incident in collector plane', y.globInc - y.globHor, y.globHor);
  const sh = y.globShd > 0 && y.globShd < y.globInc - 1e-6, g0 = sh ? y.globShd : y.globInc;
  if (sh) L('Near Shadings: irradiance loss', y.globShd - y.globInc, y.globInc);
  L('IAM factor on global', y.globIAM - g0, g0);
  L('Soiling loss factor', y.globEff - y.globIAM, y.globIAM);
  L('Effective irradiation on collectors', y.globEff, null, 'kWh/m² × ' + fmt(A, 0) + ' m²', 1);
  L('Array nominal energy (at STC efficiency ' + fmt(c.kWp / A * 100, 2) + '%)', y.eNom, null, 'kWh', 1);
  L('PV loss due to irradiance level', -y.lIrr, y.eNom);
  let b = y.eNom - y.lIrr; L('PV loss due to temperature', -y.lTemp, b); b -= y.lTemp;
  L('Module quality loss', -y.lQual, b); b -= y.lQual; L('LID — light induced degradation', -y.lLID, b); b -= y.lLID;
  if (y.lShdEl > 0) { L('Shadings: Electrical Loss acc. to strings', -y.lShdEl, b); b -= y.lShdEl; }
  L('Mismatch loss, modules and strings', -y.lMis, b); b -= y.lMis; L('Ohmic wiring loss', -y.lOhm, b);
  L('Array virtual energy at MPP (EArray)', y.eArray, null, 'kWh', 1);
  L('Inverter loss during operation (efficiency)', -y.lInvEff, y.eArray); L('Inverter loss over nominal inv. power', -y.lClip, y.eArray - y.lInvEff);
  if (y.lAC > 0) L('AC ohmic loss', -y.lAC, y.eOut + y.lAC);
  L('Available energy at inverter output (E_Grid)', y.eOut, null, 'kWh', 1);
  let h = '<table class="loss">';
  rows.forEach(r => { if (r.t) { h += '<tr class="tot"><td>' + r.l + '</td><td class="n" colspan="2">' + fmt(r.v, r.u === 'kWh' ? 0 : 1) + ' ' + r.u + '</td></tr>'; return; }
    const p = r.v / r.b * 100, w = Math.min(100, Math.abs(p) * 12);
    h += '<tr class="' + (p < 0 ? 'neg' : '') + '"><td>' + r.l + '</td><td class="n" style="width:70px">' + (p > 0.0005 ? '+' : '') + fmt(Math.abs(p) < 0.0005 ? 0 : p, 2) + ' %</td><td style="width:40%"><div class="bar" style="width:' + w + '%"></div></td></tr>'; });
  return h + '</table>'; }
function axes(x, W, H, pad, mx, lab) { x.clearRect(0, 0, W, H); x.direction = 'ltr'; x.textAlign = 'left'; x.font = '11px Tahoma'; x.strokeStyle = '#dde2e8'; x.fillStyle = '#66707c';
  for (let g = 0; g <= 4; g++) { const yy = H - pad - (H - pad * 1.6) * g / 4; x.beginPath(); x.moveTo(pad, yy); x.lineTo(W - 8, yy); x.stroke(); x.fillText((mx * g / 4).toFixed(mx < 2 ? 2 : 1), 2, yy + 4); } x.fillText(lab, pad, 12); }
function drawNorm(s) { const c = document.getElementById('cN'); if (!c) return; const x = c.getContext('2d'), W = c.width, H = c.height, pad = 34, bw = (W - pad - 8) / 12, mx = Math.ceil(Math.max.apply(null, s.monthly.map(m => m.norm.Yr)));
  axes(x, W, H, pad, mx, 'kWh/kWp/day'); const k = (H - pad * 1.6) / mx;
  s.monthly.forEach((m, i) => { const X = pad + i * bw + bw * .15, bwi = bw * .7, n = m.norm; let y0 = H - pad;
    [[n.Yf, '#d98a00'], [n.Ls, '#3d85c6'], [n.Lc, '#cc4125']].forEach(p => { const hh = p[0] * k; x.fillStyle = p[1]; x.fillRect(X, y0 - hh, bwi, hh); y0 -= hh; });
    x.fillStyle = '#66707c'; x.fillText(String(i + 1), X + bwi / 3, H - pad + 14); });
  [['Yf produced', '#d98a00'], ['Ls system', '#3d85c6'], ['Lc collection', '#cc4125']].forEach((l, i) => { x.fillStyle = l[1]; x.fillRect(W - 330 + i * 110, 4, 10, 10); x.fillStyle = '#1d232b'; x.fillText(l[0], W - 316 + i * 110, 13); }); }
function drawPR(s) { const c = document.getElementById('cP'); if (!c) return; const x = c.getContext('2d'), W = c.width, H = c.height, pad = 34, bw = (W - pad - 8) / 12;
  axes(x, W, H, pad, 1, 'PR'); const k = (H - pad * 1.6);
  s.monthly.forEach((m, i) => { const X = pad + i * bw + bw * .15, hh = m.norm.PR * k; x.fillStyle = '#ffc24d'; x.fillRect(X, H - pad - hh, bw * .7, hh); x.fillStyle = '#1d232b'; x.fillText(m.norm.PR.toFixed(2), X + 2, H - pad - hh - 3); x.fillStyle = '#66707c'; x.fillText(String(i + 1), X + bw * .25, H - pad + 14); });
  x.strokeStyle = '#15324f'; x.setLineDash([4, 3]); const yy = H - pad - s.year.norm.PR * k; x.beginPath(); x.moveTo(pad, yy); x.lineTo(W - 8, yy); x.stroke(); x.setLineDash([]); x.fillStyle = '#15324f'; x.fillText('PR year ' + (s.year.norm.PR * 100).toFixed(2) + '%', pad + 4, yy + 14); }
function drawSOC(soc) { const c = document.getElementById('cS'); if (!c) return; const x = c.getContext('2d'), W = c.width, H = c.height, pad = 30, nd = Math.floor(soc.length / 24), bw = (W - pad - 6) / nd;
  x.clearRect(0, 0, W, H); x.direction = 'ltr'; x.font = '11px Tahoma'; x.strokeStyle = '#dde2e8'; x.fillStyle = '#66707c';
  [0, 0.25, 0.5, 0.75, 1].forEach(g => { const yy = H - pad - (H - pad * 1.5) * g; x.beginPath(); x.moveTo(pad, yy); x.lineTo(W - 6, yy); x.stroke(); x.fillText(Math.round(g * 100) + '%', 2, yy + 4); });
  for (let d = 0; d < nd; d++) { let mn = 1, mx = 0; for (let k = 0; k < 24; k++) { const v = soc[d * 24 + k]; if (v < mn) mn = v; if (v > mx) mx = v; }
    const y1 = H - pad - (H - pad * 1.5) * mx, y2 = H - pad - (H - pad * 1.5) * mn; x.fillStyle = mn < 0.2 ? '#e06666' : '#3d85c6'; x.fillRect(pad + d * bw, y1, Math.max(1, bw), Math.max(1, y2 - y1)); }
  for (let m = 0, dd = 0; m < 12; m++) { x.fillStyle = '#66707c'; x.fillText(String(m + 1), pad + (dd + MD[m] / 2) * bw - 3, H - pad + 14); dd += MD[m]; } }
