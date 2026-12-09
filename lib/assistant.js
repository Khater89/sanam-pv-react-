/* Sanam PV — design assistant: the tools the AI can call on the open project, run here in the browser on the controller (ctl).
   Every tool returns a short JSON the model reads; the server route (/api/assistant) only relays to Claude. */
import * as RF from '@/lib/engine/roof';
import { OBJ_PRESETS, presetOf, rectPts } from '@/lib/engine/objects';
import { CITIES } from '@/lib/controller';
import J from '@/lib/engine/jo-rules';

const r2 = x => (x == null || isNaN(+x) ? null : Math.round(+x * 100) / 100);
const txt = h => String(h || '').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/[ \t]+/g, ' ').trim();
const wait = ms => new Promise(r => setTimeout(r, ms));
const KINDS = OBJ_PRESETS.map(p => p.kind);
const FIELD_KEYS = ['stype', 'mount', 'city', 'lat', 'lon', 'tilt', 'az', 'modP', 'invP', 'batP', 'nInv', 'ns', 'nstr', 'bN', 'dcacT', 'mech', 'sector', 'btype', 'sPh', 'iPh', 'regime', 'dcMaxOG', 'bSmin', 'bSmax', 'bDays', 'optTol', 'solMin', 'pname', 'client', 'pQ', 'pWell', 'pSWL', 'pDD', 'pSub', 'pTank', 'pLh', 'pD', 'pC', 'pFit', 'pEtaP', 'pEtaM', 'pNightH', 'pMode', 'pKW', 'qMargin', 'qCont', 'qTax', 'qLabor', 'qEng', 'qPermit', 'qTrans', 'qValid', 'eInvAt', 'eSecDC', 'eSecAC', 'eSecBat'];

/* runtime errors of the page (kept by App.js) */
export function hookErrors(ctl) { if (typeof window === 'undefined' || ctl.errs) return; ctl.errs = [];
  const add = m => { const s = String(m || '').slice(0, 300); if (!s || /ResizeObserver loop/.test(s)) return; ctl.errs.push({ t: new Date().toISOString().slice(11, 19), m: s }); if (ctl.errs.length > 20) ctl.errs.shift(); };
  window.addEventListener('error', e => add((e.message || 'error') + (e.filename ? ' @ ' + e.filename.split('/').pop() + ':' + e.lineno : '')));
  window.addEventListener('unhandledrejection', e => add('Promise: ' + ((e.reason && (e.reason.message || e.reason)) || '')));
  const ce = console.error; console.error = (...a) => { try { add(a.map(x => (x && x.message) || (typeof x === 'string' ? x : '')).join(' ')); } catch (e) { } ce.apply(console, a); }; }

function roofInfo(ctl) { const R = ctl.roof(); if (!R || !R.pts || R.pts.length < 3) return { drawn: false };
  const Y = ctl.roofLayout(R), L = R.lay || {}, b = R.pts.reduce((a, p) => [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
  return { drawn: true, area_m2: r2(Math.abs(RF.area(R.pts))), bbox_m: [r2(b[2] - b[0]), r2(b[3] - b[1])], vertices: R.pts.length, building_h_m: r2(R.hb), parapet_m: r2(R.hp), floors: R.floors || null,
    objects: (R.bld || []).map((o, i) => { const c = o.pts.reduce((a, p) => [a[0] + p[0] / o.pts.length, a[1] + p[1] / o.pts.length], [0, 0]); return { i, name: o.name, kind: o.kind || '', ref: o.ref || 'roof', h_above_roof: r2(o.h), h_from_ground: o.ref === 'ground' ? r2(o.hg) : undefined, centre: [r2(c[0]), r2(c[1])], area_m2: r2(Math.abs(RF.area(o.pts))) }; }),
    trees: (R.trees || []).length,
    layout: Y ? { modules: Y.n, kWp: r2(Y.kWp), tables: Y.tables ? Y.tables.length : 0, front_h_m: r2(Y.h1), rear_h_m: r2(Y.rear), fill: L.fill, removed: (L.off || []).length, moved: L.shift || null, roof_cap: Y.cap || 0, over_height_limit: !!Y.overLim, grid_cap_modules: Y.gridCapN || 0, grown: !!L.grow } : null }; }

export function state(ctl) { const f = ctl.f, c = ctl.lastC, m = ctl.mod(), v = ctl.inv(), city = CITIES[+f.city || 0];
  let res = null; const LR = ctl.lastR; if (ctl.repData && LR && LR.sim) { const y = LR.sim.year || {}, pick = o => Object.fromEntries(Object.entries(o || {}).filter(([, x]) => typeof x === 'number').slice(0, 24).map(([k, x]) => [k, r2(x)]));
    res = { year: pick(y), storage: LR.stor ? pick(LR.stor.year) : null, kWp: r2(LR.sim.kWp) }; }
  return { project: f.pname, page: ctl.page, view: ctl.view, system_type: ctl.stype(), well_pump: ctl.isPump() ? (r => r.miss.length ? { missing: r.miss } : { basis: r.p.mode === 'kw' ? 'motor kW (no well data)' : 'well hydraulics (TDH)', TDH_m: r2(r.TDH), flow_m3h: r2(r.qh), motor_kW: r.motor, input_kW: r2(r.P1), kWh_day: r2(r.Eday + r.Enight), pipe_velocity: r2(r.v), vfd_kW: r.vfd })(ctl.pump()) : undefined, mount: f.mount, location: { city: city ? city[0] : '', lat: ctl.num('lat'), lon: ctl.num('lon') }, tilt: ctl.num('tilt'), azimuth: ctl.num('az'),
    consumption: { mode: ctl.cmode, bills_kwh: Array.from({ length: 12 }, (_, i) => +f['b' + i] || 0), loads_daily_kwh: r2(ctl.loadsDaily()), loads: ctl.cmode === 'loads' ? ctl.loadRows().filter(l => l.W > 0).map(l => [l.n, l.W, l.q, l.a, l.b, l.f, l.c]) : undefined, design_basis: f.dBasis || '' },
    module: m && m.Pmax ? { id: f.modP, name: ctl.optLabel('modP'), Pmax: m.Pmax } : null, inverter: v && v.Pac ? { id: f.invP, name: ctl.optLabel('invP'), Pac_kW: v.Pac } : null,
    battery: ctl.hasBat() ? { id: f.batP, name: ctl.optLabel('batP'), n: ctl.num('bN'), kWh_each: ctl.num('bK') } : null,
    design: c ? { modules: c.nModules, ns: ctl.num('ns'), strings: ctl.num('nstr'), inverters: ctl.num('nInv'), kWp: r2(c.kWp), kWac: r2(c.kWac), dc_ac: r2(c.kWp / c.kWac), checks_ok: ctl.sysOk === 'ok', failed: (c.rows || []).filter(r => !r.ok).map(r => r.k + ': ' + r2(r.v) + ' (' + r.lim + ')') } : null,
    roof: roofInfo(ctl), simulation: res, steps_done: ctl.steps() }; }

export function issues(ctl) { const out = [], c = ctl.lastC, st = ctl.steps();
  if (!st[1]) out.push('الموقع (lat/lon) مش محدد.'); if (ctl.num('tilt') == null) out.push('الميل مش محدد.');
  if (!(ctl.mod() || {}).Pmax) out.push('ما في لوح مختار.'); if (!(ctl.inv() || {}).Pac) out.push('ما في انفيرتر مختار.');
  if (c) (c.rows || []).forEach(r => { if (!r.ok) out.push('فحص الـ string فشل: ' + r.k + ' = ' + r2(r.v) + ' والحد ' + r.lim); else if (r.warn) out.push('تحذير: ' + r.k + ' — ' + r.warn); });
  else if (ctl.mod().Pmax && ctl.inv().Pac) out.push('ما في توزيع strings (Ns / عدد الـ strings).');
  if (ctl.isOff() || ctl.stype() === 'hybrid') { if (!(ctl.loadsDaily() > 0) && !ctl.bills().some(x => x > 0)) out.push('ما في استهلاك (أحمال أو فواتير).'); }
  const R = ctl.roof(); if (!R || R.pts.length < 3) out.push('السطح مش مرسوم (تبويب 2).'); else { const Y = ctl.roofLayout(R);
    if (Y) { if (c && Y.n !== c.nModules) out.push('عدد ألواح الرسمة ' + Y.n + ' والتصميم ' + c.nModules + ' مش متطابقين.'); if (Y.overLim) out.push('الحافة الخلفية للهيكل فوق حد الارتفاع.'); if (Y.h1Cut) out.push('ارتفاع الهيكل أعلى من المسموح فانقص.'); if (Y.cap > 0) out.push('السطح ما بيساع أكثر من ' + Y.cap + ' لوح على هيكل واحد بهالارتفاع.'); }
    if ((R.bld || []).some(b => b.ref === 'ground') && !(+R.hb > 0)) out.push('في مباني مجاورة بس ارتفاع مبنى المشروع مش محدد.'); }
  ['sizeMsg', 'syncMsg', 'autoRes', 'status'].forEach(k => { const t = txt(ctl.out[k]); if (t && /⚠|خطأ|غير ممكن|ما لقيت|warn|bad|✗/i.test(String(ctl.out[k]))) out.push(k + ': ' + t.slice(0, 260)); });
  (ctl.errs || []).slice(-8).forEach(e => out.push('خطأ برمجي بالصفحة (' + e.t + '): ' + e.m));
  return out; }

const settle = async (ctl, ms) => { await wait(ms || 1600); for (let k = 0; k < 20 && ctl.busy; k++) await wait(500); };
const rp = (cx, cy, w, l, rot) => rectPts({ cx, cy, w, l, rot: rot || 0 });

/* ---- tool schemas (JSON Schema; the server turns them into Claude tools) ---- */
const S = (props, req) => ({ type: 'object', properties: props, required: req || [], additionalProperties: false });
export const TOOLS = [
  { name: 'get_state', description: 'Read the open project: type, location, tilt/azimuth, consumption, chosen equipment, string design and checks, roof drawing with objects/neighbours and the module layout, simulation results.', parameters: S({}) },
  { name: 'check_errors', description: 'List every problem found now: failed string checks, missing inputs, roof/design mismatches, warnings shown on the page and JavaScript runtime errors of the page.', parameters: S({}) },
  { name: 'new_project', description: 'Start a new empty project (replaces the open one on screen; the saved ones stay).', parameters: S({ name: { type: 'string' }, type: { type: 'string', enum: ['grid', 'hybrid', 'offgrid', 'offgrid_nb', 'pump'] }, mount: { type: 'string', enum: ['roof', 'ground'] } }, ['name', 'type', 'mount']) },
  { name: 'set_location', description: 'Set the site: a Jordanian city from the list (' + CITIES.slice(0, -1).map(c => c[0]).join('، ') + ') or exact coordinates.', parameters: S({ city: { type: 'string' }, lat: { type: 'number' }, lon: { type: 'number' } }) },
  { name: 'set_fields', description: 'Set input fields of the project by id. Allowed ids: ' + FIELD_KEYS.join(', ') + '. tilt/az in degrees (az from South, West +). Equipment ids (modP/invP/batP) must be values from list_equipment.', parameters: S({ fields: { type: 'object', additionalProperties: { type: ['string', 'number'] } } }, ['fields']) },
  { name: 'list_equipment', description: 'List the modules, inverters or batteries available (id and name) to pick with set_fields.', parameters: S({ kind: { type: 'string', enum: ['modP', 'invP', 'batP'] } }, ['kind']) },
  { name: 'set_bills', description: 'Monthly consumption: 12 values Jan..Dec, or one value used for every month. unit "kwh" (default) or "jd" = the bill amount in Jordanian dinars, which the tool turns into kWh with the EMRC tariff blocks of the chosen tariff (built into the tool; default the project\'s tariff, homes = dom_nosub non-subsidised or dom_sub subsidised). fixed_fees_jd = fixed fees on the bill (TV, waste) taken off first. The result lists the kWh per month and the tariff used.', parameters: S({ values: { type: 'array', items: { type: 'number' } }, kwh: { type: 'array', items: { type: 'number' } }, unit: { type: 'string', enum: ['kwh', 'jd'] }, tariff: { type: 'string', enum: Object.keys(J.TARIFF) }, fixed_fees_jd: { type: 'number' } }) },
  { name: 'set_loads', description: 'Load list (off-grid / hybrid). Each load: name, watts, qty, from/to hour 0-24 (16 to 2 = 4 pm to 2 am), factor 0-1, critical.', parameters: S({ replace: { type: 'boolean' }, loads: { type: 'array', items: S({ name: { type: 'string' }, watts: { type: 'number' }, qty: { type: 'number' }, from: { type: 'number' }, to: { type: 'number' }, factor: { type: 'number' }, critical: { type: 'boolean' } }, ['name', 'watts', 'qty', 'from', 'to']) } }, ['loads']) },
  { name: 'draw_roof', description: 'Draw the PV roof (or ground site) as a rectangle centred at 0,0 (x east, y north, metres). rotation_deg turns it anticlockwise. Replaces the roof outline, keeps objects.', parameters: S({ width: { type: 'number' }, length: { type: 'number' }, rotation_deg: { type: 'number' }, floors: { type: 'number' }, building_h_m: { type: 'number' }, parapet_m: { type: 'number' } }, ['width', 'length']) },
  { name: 'add_object', description: 'Add an object on the roof or a neighbouring building/tree around it, as a box. x,y = centre in metres from the roof centre (x east, y north). kind: ' + KINDS.join(', ') + ' (neighbour = building next door that shades; give floors or height_from_ground). height = above the roof for roof objects.', parameters: S({ kind: { type: 'string', enum: KINDS.concat(['tree']) }, x: { type: 'number' }, y: { type: 'number' }, width: { type: 'number' }, length: { type: 'number' }, height: { type: 'number' }, height_from_ground: { type: 'number' }, floors: { type: 'number' }, name: { type: 'string' } }, ['kind', 'x', 'y']) },
  { name: 'edit_object', description: 'Change an existing object by its index i from get_state: move (dx, dy metres), height, height_from_ground, floors, name, or delete.', parameters: S({ i: { type: 'number' }, dx: { type: 'number' }, dy: { type: 'number' }, height: { type: 'number' }, height_from_ground: { type: 'number' }, floors: { type: 'number' }, name: { type: 'string' }, delete: { type: 'boolean' } }, ['i']) },
  { name: 'roof_layout', description: 'Module layout on the roof: fill_max (as many modules as the roof takes), follow_design (show the design count), use_roof_count (the design takes the roof count), set_height (front edge height of the structure, m), restore_removed (bring back deleted modules), reset_move (put a moved array back), count (exact module count).', parameters: S({ action: { type: 'string', enum: ['fill_max', 'follow_design', 'use_roof_count', 'set_height', 'restore_removed', 'reset_move', 'count'] }, value: { type: 'number' } }, ['action']) },
  { name: 'run', description: 'Run a step of the tool: auto_design (full design from the consumption: modules, inverter, strings, batteries), auto_strings, size_from_consumption, simulate (8760 h simulation), optimal_tilt, pump_design (well pump type: from the p* fields — water m³/day pQ, static level pSWL, drawdown pDD, tank height pTank, pipe length pLh, inner diameter pD mm, night hours pNightH; or pMode "kw" with the motor kW in pKW when the pump is already known — computes TDH and the pump, puts it on the load table and designs the PV).', parameters: S({ action: { type: 'string', enum: ['auto_design', 'auto_strings', 'size_from_consumption', 'simulate', 'optimal_tilt', 'pump_design'] } }, ['action']) },
  { name: 'site_from_map', description: 'From the site coordinates: take the satellite image around them (Google when its key is set, else Esri), let the AI find the building roof, its parapet, every object on it (tanks, solar heaters, stair rooms, AC units…) and the neighbouring buildings, redraw the roof with them, then lay the modules. cover "avoid" (default) leaves the objects\' places empty and tries one table or several tables, portrait or landscape, keeping the arrangement with the most modules (most kWp) within the height limit. cover "full" raises the structure just above the tallest roof object (within the height limit) so the modules cover the whole roof, objects included. The image is analysed several times (passes, default 3) and the answers merged. New coordinates replace the old drawing. Takes about 1-2 min. Give lat/lon, or leave them out to use the project location.', parameters: S({ lat: { type: 'number' }, lon: { type: 'number' }, cover: { type: 'string', enum: ['avoid', 'full'] }, passes: { type: 'number' } }) },
  { name: 'go_tab', description: 'Show a tab to the user: 1 site, 2 orientation and roof drawing, 5 consumption, 3 system, 4 losses, 6 report, 8 full design, 9 client quotation (full price breakdown; margin q* fields), 10 execution/installation report for the site team (drawings, 3D pictures, specs, installation steps, strings table, materials, tools, tests; rates x* fields).', parameters: S({ tab: { type: 'string', enum: ['1', '2', '3', '4', '5', '6', '8', '9', '10'] } }, ['tab']) },
  { name: 'undo', description: 'Undo the last change.', parameters: S({}) },
  { name: 'save_project', description: 'Save the open project to the database (same as the tool\'s save button): updates its saved copy, or creates it the first time. as_new = save a separate copy. Needs the user logged in to the database in this browser. Returns the saved name, id, kWp and kW AC.', parameters: S({ as_new: { type: 'boolean' }, name: { type: 'string' } }) },
  { name: 'list_projects', description: 'List the projects saved in the database (id, name, type, kWp, kW AC, last saved), newest first. query = part of the name to filter.', parameters: S({ query: { type: 'string' } }) },
  { name: 'open_project', description: 'Open a saved project by id (from list_projects) or by name. It replaces the project on screen, so save that one first if it has unsaved changes.', parameters: S({ id: { type: ['string', 'number'] }, name: { type: 'string' } }) },
].map(t => ({ type: 'function', strict: false, ...t }));

/* ---- tool runner ---- */
export async function runTool(ctl, name, a) { a = a || {}; const R0 = () => ctl.roof() || RF.blankRoof(), put = fn => { const n = JSON.parse(JSON.stringify(R0())); fn(n); ctl.roofSet(n); };
  const H = (n, hg) => Math.max(0, Math.round((hg - (+n.hb || 0)) * 100) / 100);
  switch (name) {
    case 'get_state': return state(ctl);
    case 'check_errors': return { issues: issues(ctl) };
    case 'new_project': ctl.createProject(a.name || 'مشروع جديد', '', a.type || 'grid', '', a.mount || 'roof'); await settle(ctl, 400); return { ok: true, state: state(ctl) };
    case 'set_location': { if (a.city) { const i = CITIES.findIndex(c => c[0].includes(a.city) || a.city.includes(c[0].split(' ')[0])); if (i >= 0 && CITIES[i][1] != null) { ctl.input('city', String(i)); await settle(ctl, 300); return { ok: true, city: CITIES[i][0], lat: ctl.num('lat'), lon: ctl.num('lon') }; } }
      if (a.lat != null && a.lon != null) { ctl.input('city', String(CITIES.length - 1)); ctl.input('lat', String(a.lat)); ctl.input('lon', String(a.lon)); await settle(ctl, 300); return { ok: true, lat: ctl.num('lat'), lon: ctl.num('lon') }; }
      return { ok: false, error: 'city not in the list; give lat/lon' }; }
    case 'set_fields': { const done = {}, bad = []; for (const [k, v] of Object.entries(a.fields || {})) { if (!FIELD_KEYS.includes(k)) { bad.push(k); continue; } ctl.input(k, String(v)); done[k] = ctl.f[k]; }
      await settle(ctl); const mm = a.fields && 'mech' in a.fields && ctl.f.mech !== String(a.fields.mech) ? 'mech ' + a.fields.mech + ' is not allowed for the tariff sector ' + ctl.f.sector + ' (EMRC table 1), the tool kept ' + ctl.f.mech + ': ' + txt(ctl.mechMsg || '') : undefined;
      return { ok: !bad.length && !mm, set: done, refused: bad, mech_note: mm, issues: issues(ctl) }; }
    case 'list_equipment': { const o = ctl.pickerOptions(a.kind); return { items: o.db.concat(o.presets).slice(0, 80).map(x => [x.v, x.t]) }; }
    case 'set_bills': { const jd = a.unit === 'jd'; let k = (a.values || a.kwh || []).map(Number).filter(x => x >= 0); if (!k.length) return { ok: false, error: 'give values (12 months or one value)' }; if (k.length === 1) k = Array(12).fill(k[0]); while (k.length < 12) k.push(k[k.length - 1]);
      if (a.tariff && !J.TARIFF[a.tariff]) return { ok: false, error: 'unknown tariff ' + a.tariff + '; use one of ' + Object.keys(J.TARIFF).join(', ') };
      ctl.snap(); if (a.tariff) ctl.input('sector', a.tariff); if (a.fixed_fees_jd != null) ctl.set('jdFee', String(+a.fixed_fees_jd || 0)); if (jd) ctl.set('billU', 'jd');
      ctl.setCmode('bills'); ctl.pasteBills(k.slice(0, 12).join(' '), jd); await settle(ctl, 2200);
      const T = J.TARIFF[ctl.f.sector] || {}; return { ok: true, unit: jd ? 'jd' : 'kwh', bills_kwh: ctl.bills(), tariff: jd ? { id: ctl.f.sector, name: T.ar, blocks_fils_per_kwh: ctl.jdBands().map(b => [isFinite(b[0]) ? b[0] : 'rest', b[1]]), fixed_fees_jd: +ctl.f.jdFee || 0 } : undefined, design: state(ctl).design }; }
    case 'set_loads': { const L = (a.loads || []).map(l => ({ n: l.name, W: String(l.watts), q: l.qty || 1, a: l.from, b: l.to, f: l.factor == null ? 1 : l.factor, c: !!l.critical }));
      ctl.snap(); ctl.loads = (a.replace === false ? ctl.loads.filter(l => +l.W > 0) : []).concat(L); ctl.setCmode('loads'); ctl.loadsChanged(); await settle(ctl, 2500); return { ok: true, daily_kwh: r2(ctl.loadsDaily()), design: state(ctl).design }; }
    case 'draw_roof': { const w = +a.width, l = +a.length; if (!(w > 0 && l > 0)) return { ok: false, error: 'width/length' }; const r = (+a.rotation_deg || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
      put(n => { n.pts = [[-w / 2, -l / 2], [w / 2, -l / 2], [w / 2, l / 2], [-w / 2, l / 2]].map(([x, y]) => [r2(x * c - y * s), r2(x * s + y * c)]); n.lay.edge = 0; n.lay.azMode = 'edge'; if (+a.floors > 0) { n.floors = +a.floors; n.hb = Math.round(+a.floors * 3.2 * 10) / 10; } if (+a.building_h_m > 0) n.hb = +a.building_h_m; if (!(+n.hb > 0)) n.hb = 3; if (a.parapet_m != null) n.hp = +a.parapet_m;
        (n.bld || []).concat(n.trees || []).forEach(o => { if (o.ref === 'ground' && o.hg !== '' && o.hg != null) o.h = H(n, +o.hg); }); }); // ground-referenced heights follow the new building height
      await settle(ctl); return { ok: true, roof: roofInfo(ctl) }; }
    case 'add_object': { if (a.kind === 'tree') { put(n => { const hg = +a.height_from_ground || 6; n.trees.push({ x: +a.x, y: +a.y, r: (+a.width || 4) / 2, h: H(n, hg), tr: 20, ref: 'ground', hg }); }); await settle(ctl); return { ok: true, roof: roofInfo(ctl) }; }
      const pr = presetOf(a.kind); if (!pr) return { ok: false, error: 'kind' }; const w = +a.width || pr.w, l = +a.length || pr.l, rect = { cx: +a.x || 0, cy: +a.y || 0, w, l, rot: 0 };
      put(n => { const o = { name: a.name || pr.name, kind: pr.kind, rect, pts: rp(rect.cx, rect.cy, w, l), hAuto: false };
        if (pr.ref === 'ground' || a.height_from_ground != null || a.floors != null) { const hg = a.height_from_ground != null ? +a.height_from_ground : (+a.floors || 2) * 3.2; Object.assign(o, { ref: 'ground', hg: r2(hg), h: H(n, hg), floors: +a.floors || undefined }); }
        else Object.assign(o, { ref: 'roof', hg: '', h: a.height != null ? +a.height : pr.h }); n.bld.push(o); });
      await settle(ctl); return { ok: true, roof: roofInfo(ctl) }; }
    case 'edit_object': { const R = R0(), o = (R.bld || [])[a.i]; if (!o) return { ok: false, error: 'no object ' + a.i };
      put(n => { if (a.delete) { n.bld.splice(a.i, 1); return; } const b = n.bld[a.i]; if (a.dx || a.dy) { const dx = +a.dx || 0, dy = +a.dy || 0; b.pts = b.pts.map(p => [r2(p[0] + dx), r2(p[1] + dy)]); if (b.rect) { b.rect.cx += dx; b.rect.cy += dy; } }
        if (a.name) b.name = a.name; if (a.height != null) { b.h = +a.height; b.ref = 'roof'; b.hg = ''; } if (a.floors != null) { b.floors = +a.floors; a.height_from_ground = +a.floors * 3.2; } if (a.height_from_ground != null) { b.ref = 'ground'; b.hg = r2(a.height_from_ground); b.h = H(n, +a.height_from_ground); } b.hAuto = false; });
      await settle(ctl); return { ok: true, roof: roofInfo(ctl) }; }
    case 'roof_layout': { const R = R0(); if (R.pts.length < 3) return { ok: false, error: 'draw the roof first' }; const Y = ctl.roofLayout(R);
      if (a.action === 'use_roof_count') { const r = ctl.useRoofCount(); await settle(ctl); return { ok: r.ok, msg: txt(r.msg), design: state(ctl).design }; }
      put(n => { const L = n.lay; if (a.action === 'fill_max') { L.fill = 'max'; delete L.nMan; delete L.nReq; } else if (a.action === 'follow_design') L.fill = 'design'; else if (a.action === 'set_height') { L.h1 = Math.max(0, +a.value || 0); if (L.fill === 'max' && Y) { L.fill = 'count'; L.nMan = Y.n + (L.off || []).length; } }
        else if (a.action === 'restore_removed') L.off = []; else if (a.action === 'reset_move') { delete L.shift; delete L.nUse; } else if (a.action === 'count') { L.fill = 'count'; L.nMan = Math.max(1, Math.round(+a.value || 1)) + (L.off || []).length; delete L.nReq; } });
      await settle(ctl, 2000); return { ok: true, roof: roofInfo(ctl), design: state(ctl).design }; }
    case 'run': { if (a.action === 'auto_design') { await ctl.autoDesign(); await settle(ctl, 1200); } else if (a.action === 'auto_strings') { ctl.autoS(); await settle(ctl, 600); } else if (a.action === 'pump_design') { const r = ctl.pump(); if (r.miss.length) return { error: 'missing: ' + r.miss.join(', ') }; await ctl.pumpApply(); await settle(ctl, 1200); } else if (a.action === 'size_from_consumption') { await ctl.fromBills(); await settle(ctl, 1200); }
      else if (a.action === 'simulate') { await ctl.run(); await settle(ctl, 600); } else if (a.action === 'optimal_tilt') { ctl.optTilt(); await settle(ctl, 3500); return { result: txt(ctl.out.optOut) }; }
      return { ok: true, design: state(ctl).design, simulation: state(ctl).simulation, messages: ['autoRes', 'sizeMsg', 'syncMsg', 'status'].map(k => txt(ctl.out[k]).slice(0, 400)).filter(Boolean), issues: issues(ctl) }; }
    case 'site_from_map': { if (a.lat != null && a.lon != null) { ctl.input('lat', (+a.lat).toFixed(6)); ctl.input('lon', (+a.lon).toFixed(6)); }
      if (ctl.num('lat') == null || ctl.num('lon') == null) return { ok: false, error: 'no site coordinates: give lat and lon' };
      ctl.view = 'work'; ctl.go('2'); const api = async ok => { for (let k = 0; k < 60; k++) { const A = ctl.roofApi; if (A && ok(A)) return A; await wait(250); } return null; };
      let A = await api(A => A.lat != null && Math.abs(A.lat - ctl.num('lat')) < 1e-5 && Math.abs(A.lon - ctl.num('lon')) < 1e-5); if (!A) return { ok: false, error: 'the roof drawing tab did not open' };
      await wait(1500); A = ctl.roofApi; // the Google key check finishes first
      if (a.lat != null && a.lon != null && (ctl.roof() || { pts: [] }).pts.length) { A.clear(); A = await api(A => A.npts === 0); if (!A) return { ok: false, error: 'could not clear the old drawing' }; } /* new coordinates: the old drawing goes, so the image is centred on them */
      const snap = await A.mapSnap(); if (snap.error) return { ok: false, step: 'satellite image', error: snap.error };
      A = await api(A => A.hasImg(snap.src)); if (!A) return { ok: false, error: 'the satellite image did not load' };
      const an = await A.analyze({ passes: Math.max(1, Math.min(4, +a.passes || 3)), centre: true }); if (an.error) return { ok: false, step: 'AI analysis', error: an.error };
      ctl.roofApi.apply(an); await settle(ctl, 1200);
      const cover = a.cover || 'avoid'; let hTo = null, hOb = 0, hMax = 0, noFit = false, baseOver = false, arr = null;
      put(n => { const L = n.lay, HL = ctl.hLim(n).f; hMax = HL; hOb = (n.bld || []).filter(b => b.ref !== 'ground' && b.kind !== 'opening' && b.kind !== 'keepout' && !b.block).reduce((m, b) => Math.max(m, +b.h || 0), 0);
        const h0 = L.grow && +L.grow.h1 >= 0 ? +L.grow.h1 || 0.5 : +L.h1 || 0.5; delete L.grow; L.fill = 'max'; /* start from the low structure: an earlier run may have raised it */ delete L.nMan; delete L.nReq; delete L.shift; delete L.nUse; L.off = [];
        if (cover === 'avoid') { /* the most modules around the objects: one table or several tables, portrait or landscape, low structure; within the rear height limit when any arrangement is */
          const H = ctl.hLim(n), cands = []; for (const st of ['single', 'multi']) for (const orient of ['P', 'L']) for (const nr of st === 'single' ? [+L.nr || 2] : [1, 2, 3, 4]) {
            const q = JSON.parse(JSON.stringify(n)); Object.assign(q.lay, { struct: st, orient, nr, h1: Math.min(H.f, h0), cs: st === 'single' ? 1 : 0, fill: 'max', off: [] }); const Y = ctl.layoutNC(q); if (!Y || !Y.n) continue;
            cands.push({ lay: { struct: st, orient, nr, h1: q.lay.h1, cs: q.lay.cs }, n: Y.n, tables: Y.tables.length, ok: !(Y.rear > H.r + 1e-6) }); }
          const okC = cands.filter(c => c.ok), pool = okC.length ? okC : cands; pool.sort((x, y) => y.n - x.n || x.tables - y.tables); arr = pool[0] || null; if (arr) Object.assign(L, arr.lay); else L.h1 = h0; }
        else if (cover === 'full' && hOb > 0) { const lim = Math.max(h0, Math.min(HL, Math.round((hOb + 0.35) * 20) / 20)), q = JSON.parse(JSON.stringify(n)); let best = null; // the lowest height that takes the most modules (no higher than it has to be)
          q.lay.fill = 'max'; q.lay.cs = 2; q.lay.h1 = h0; const Y0 = ctl.roofLayout(q); baseOver = !!(Y0 && Y0.overLim); for (let h = h0; h <= lim + 1e-6; h += 0.05) { q.lay.h1 = Math.round(h * 100) / 100; const Y = ctl.roofLayout(q); if (Y && (baseOver || !Y.overLim) && (!best || Y.n > best.n)) best = { h: q.lay.h1, n: Y.n }; } // structures over the height limit are left out (unless the low one is already over it: one plane over a deep roof, then the warning is reported)
          hTo = best ? best.h : h0; noFit = !best; L.grow = { h1: h0, fill: 'max', cs: L.cs, struct: L.struct }; L.h1 = hTo; L.cs = 2; if (L.struct !== 'multi') L.struct = 'auto'; } else L.h1 = h0; });
      await settle(ctl, 2000);
      return { ok: true, image: snap.google ? 'Google satellite' : 'Esri satellite', scale: an.basis, scale_is_estimate: !an.cal, odd_size: !!an.odd, roof_size_m: an.size.map(r2), objects: an.objs.map(o => o.name + ' ' + r2(o.h) + ' m'), neighbours: an.nbs.length, ai_notes: an.notes,
        analysis: { passes: an.passes, roof_agreement_pct: an.agree }, arrangement: arr ? { tables: arr.tables, modules: arr.n, layout: arr.lay.struct === 'multi' ? 'several tables' : 'one table', orientation: arr.lay.orient === 'L' ? 'landscape' : 'portrait', rows_per_table: arr.lay.nr, within_height_limit: arr.ok } : undefined,
        structure: cover === 'full' && hOb > 0 ? { front_h_m: hTo, over_objects_up_to_m: r2(hOb), over_height_limit: !!(roofInfo(ctl).layout || {}).over_height_limit, note: baseOver ? 'the structure was already over the rear height limit before raising (one plane over a deep roof): check the tilt / rows' : noFit ? 'no raised structure stays within the height limit (' + hMax + ' m): kept low; lower the tilt or the rows to cover more' : 'the lowest height that fits the most modules over the objects within the height limit (' + hMax + ' m)' } : { front_h_m: arr ? arr.lay.h1 : 'low', objects_left_empty: true },
        roof: roofInfo(ctl), design: state(ctl).design }; }
    case 'go_tab': ctl.view = 'work'; ctl.go(a.tab); return { ok: true };
    case 'save_project': { if (!ctl.sess) return { ok: false, error: 'not logged in to the database in this browser: ask the user to log in from «قاعدة البيانات», then save again' };
      if (a.name) ctl.input('pname', String(a.name)); const r = await ctl.projSave(!!a.as_new); await settle(ctl, 300); return Object.assign({ message: txt(ctl.out.pjMsg) }, r || { ok: false }); }
    case 'list_projects': { if (!ctl.sess) return { ok: false, error: 'not logged in to the database in this browser' };
      const r = await ctl.rest('projects?select=id,name,system_type,kwp,kwac,updated_at&order=updated_at.desc').catch(e => ({ error: e.message })); if (!Array.isArray(r)) return { ok: false, error: (r && r.error) || 'no answer' };
      const q = String(a.query || '').trim(); return { ok: true, open_now: { id: ctl.curPid, name: ctl.f.pname }, projects: r.filter(x => !q || String(x.name || '').includes(q)).slice(0, 60).map(x => ({ id: x.id, name: x.name, type: x.system_type, kWp: x.kwp, kWac: x.kwac, saved: String(x.updated_at || '').slice(0, 16).replace('T', ' ') })) }; }
    case 'open_project': { if (!ctl.sess) return { ok: false, error: 'not logged in to the database in this browser' }; let id = a.id;
      if (id == null && a.name) { const r = await ctl.rest('projects?select=id,name&order=updated_at.desc').catch(() => []); const L = (r || []).filter(x => x.name === a.name); const M = L.length ? L : (r || []).filter(x => String(x.name || '').includes(a.name)); if (!M.length) return { ok: false, error: 'no saved project named ' + a.name }; if (M.length > 1 && !L.length) return { ok: false, error: 'several projects match', matches: M.slice(0, 10) }; id = M[0].id; }
      if (id == null) return { ok: false, error: 'give id or name' }; const r = await ctl.projOpen(id); await settle(ctl, 1500); if (!r || !r.ok) return { ok: false, error: (r && r.error) || 'could not open' }; return { ok: true, opened: r.name, id, state: state(ctl) }; }
    case 'undo': if (ctl.canUndo()) ctl.undo(); await settle(ctl, 600); return { ok: true };
    default: return { error: 'unknown tool ' + name };
  } }
