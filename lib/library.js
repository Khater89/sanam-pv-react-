/* Equipment library: thousands of modules, the common inverters and batteries, read only (public/library/*.json, built by scripts/build-library.mjs).
   The selection lists and the automatic design read it next to the user's database (ctl.LIB); a picked row is saved inside the project, and enters the database only when the user adds it. */
import { COLS } from '@/lib/controller';

const cache = {};
export const hasLibrary = t => t === 'modules' || t === 'inverters' || t === 'batteries';
export const LIB_TITLE = { modules: 'مكتبة الألواح', inverters: 'مكتبة الانفيرترات', batteries: 'مكتبة البطاريات' };
export function parseLibrary(t, j) {
  if (t !== 'modules') return j.rows;
  return j.rows.map(a => { const r = {}; j.cols.forEach((c, i) => { r[c] = a[i]; }); r.brand = j.brands[r.b]; delete r.b; r.bifacial = !!r.bifacial; r.technology = r.cdte ? 'CdTe' : 'Mono-c-Si'; delete r.cdte; return r; }); }
export function loadLibrary(t) {
  return cache[t] || (cache[t] = fetch('/library/' + t + '.json').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(j => parseLibrary(t, j)).catch(e => { delete cache[t]; throw e; })); }

const key = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
/* the user's own row for the same model: exact, or for modules, their name with a series name after it ("JAM66D45-615/LB DeepBlue 4.0 Pro"). In batteries and inverters a word after the name is another model ("SE-F12 Max") */
export function inDB(db, r) { const b = key(r.brand), m = key(r.model); return (db || []).find(x => key(x.brand) === b && (key(x.model) === m || r.pmax_w && key(String(x.model).trim().split(/\s+/)[0]) === m)) || null; }

/* a library row's value in the selection lists */
export const libVal = r => 'l:' + r.brand + '|' + r.model;
/* the library without the rows inDB would find */
export function notInDB(db, rows) { const S = new Set(), S1 = new Set(); (db || []).forEach(x => { const b = key(x.brand); S.add(b + '|' + key(x.model)); S1.add(b + '|' + key(String(x.model).trim().split(/\s+/)[0])); });
  return (rows || []).filter(r => { const k = key(r.brand) + '|' + key(r.model); return !S.has(k) && !(r.pmax_w && S1.has(k)); }); }

/* f: { q, brand, lo, hi, kind, phase, bif, bat ('lv' | 'hv' lithium, 'lead'), sort ('v' voltage | 'k' capacity, batteries) }; q: every word must appear in brand + model + power */
export function searchLibrary(t, rows, f) { const P = t === 'modules' ? 'pmax_w' : t === 'batteries' ? 'capacity_kwh' : 'pac_kw', w = String(f.q || '').toLowerCase().split(/\s+/).filter(Boolean), lo = parseFloat(f.lo), hi = parseFloat(f.hi);
  const out = rows.filter(r => { if (f.brand && r.brand !== f.brand) return false; if (lo > 0 && r[P] < lo) return false; if (hi > 0 && r[P] > hi) return false;
    if (f.kind && r.kind !== f.kind) return false; if (f.phase && r.phase !== f.phase) return false; if (f.bif && !r.bifacial) return false; if (f.bat && (r.chemistry !== 'LFP' ? 'lead' : r.hv ? 'hv' : 'lv') !== f.bat) return false;
    if (!w.length) return true; const s = (r.brand + ' ' + r.model + ' ' + r[P] + (r.chemistry ? ' ' + r.chemistry : '')).toLowerCase(); return w.every(x => s.includes(x)); });
  const k = f.sort === 'v' ? 'voltage_nom' : f.sort === 'k' ? 'capacity_kwh' : null; return k ? out.sort((a, b) => a[k] - b[k] || a.capacity_kwh - b.capacity_kwh) : out; }

/* library row → a row of the equipment table, always "not verified" until the user checks the datasheet */
export function toBody(t, r) { const o = {}; COLS[t].forEach(c => { o[c[0]] = r[c[0]] === undefined ? null : r[c[0]]; });
  o.verified = false; o.notes = t === 'modules' ? 'من المكتبة (قائمة CEC). المقاس محسوب من المساحة: راجعه مع الداتا شيت' : 'من المكتبة (الداتا شيت بالرابط). ' + (r.note ? r.note + '. ' : '') + 'راجع القيم مع الداتا شيت';
  if (t === 'modules') o.bifacial = !!r.bifacial; return o; }

/* adds the item to the database once; returns the row (the existing one when the user already has it) */
export async function addFromLibrary(ctl, t, r) { const have = inDB(ctl.DB[t], r); if (have) return { row: have, had: true };
  if (!ctl.sess) throw new Error('سجّل دخول على قاعدة البيانات أولاً'); const row = await ctl.dbSave(t, null, toBody(t, r)); if (!row) throw new Error('ما انحفظ الصف'); return { row, had: false }; }
