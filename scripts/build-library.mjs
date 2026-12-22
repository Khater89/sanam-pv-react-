/* Builds public/library/*.json, the equipment library (components/Library.js).
   Modules:   node scripts/build-library.mjs "CEC Modules.csv"
              CSV: https://github.com/NREL/SAM/blob/develop/deploy/libraries/CEC%20Modules.csv (BSD-3, see public/library/NOTICE.txt)
   Batteries: scripts/batteries-src.mjs, typed from the manufacturers' datasheets.
   Inverters: scripts/inverters-src.mjs, typed from the manufacturers' datasheets (the CEC list has no MPPT count or current per MPPT). */
import fs from 'node:fs';
import { FAMILIES } from './inverters-src.mjs';
import { BATTERIES } from './batteries-src.mjs';
const OUT = new URL('../public/library/', import.meta.url), r = (x, d) => +(+x).toFixed(d);

/* ---------- modules ---------- */
const BRAND = [[/^CSI Solar|^Canadian Solar/i, 'Canadian Solar'], [/^Jinko/i, 'Jinko'], [/^JA Solar/i, 'JA Solar'], [/^LONGi/i, 'LONGi'], [/^Trina/i, 'Trina'], [/^Risen/i, 'Risen'], [/^Chint New Energy/i, 'Astronergy'], [/^Philadelphia/i, 'Philadelphia Solar'],
  [/Runergy/i, 'Runergy'], [/^Hengdian/i, 'DMEGC'], [/Talesun/i, 'Talesun'], [/^ZNSHINE/i, 'ZNShine'], [/^Phono/i, 'Phono Solar'], [/^WAAREE/i, 'Waaree'], [/^JOLYWOOD/i, 'Jolywood'], [/^Seraphim/i, 'Seraphim'], [/^Hanwha Q|^Qcells/i, 'Qcells'], [/^REC /i, 'REC'], [/^AEG/i, 'AEG'], [/^BYD/i, 'BYD'], [/^Vietnam Sunergy/i, 'VSUN'], [/Haitai/i, 'Haitai'], [/^Boviet/i, 'Boviet'], [/^SEG Solar/i, 'SEG Solar'], [/^Anhui Huasun|^Huasun/i, 'Huasun']];
const SUFFIX = /[\s,]+(Co\.?,?\s*Ltd\.?|CoLtd|Company Limited|PRIVATE LIMITED|PVT\.? LTD|Private Ltd|Pte Ltd|Limited|Ltd|Inc|LLC|GmbH|SRL|BV|Corporation|Corp)\.?$/i;
export function brandOf(m) { for (const [re, b] of BRAND) if (re.test(m)) return b; let s = m, p; do { p = s; s = s.replace(SUFFIX, '').trim(); } while (s !== p); return s || m; }
/* CEC gives the area but almost never the length and width: the width follows the cell size, the length is area ÷ width, snapped to the usual frame when it is that close */
const FRAMES = [[2.278, 1.134], [2.465, 1.134], [2.382, 1.134], [2.094, 1.134], [1.909, 1.134], [1.722, 1.134], [1.762, 1.134], [1.961, 1.134], [2.384, 1.303], [2.172, 1.303], [2.384, 1.096], [2.094, 1.038], [1.755, 1.038]], NS_LEN = { 1.134: { 54: 1.722, 60: 1.909, 66: 2.382, 72: 2.278, 78: 2.465 }, 1.303: { 60: 2.172, 66: 2.384 }, 1.096: { 50: 2.172, 55: 2.384 } };
export function sizeOf(A, isc, ns, w) { if (!(A > 1.5 && A < 3.3)) return null; const W = isc >= 16.7 ? (ns === 50 || ns === 55 ? 1.096 : 1.303) : isc >= 12.3 || (ns !== 66 && A >= 1.9 && A <= 2.02 && w >= 415) ? 1.134 : 1.038;
  const nom = NS_LEN[W] && NS_LEN[W][ns]; let best = null; // the CEC area is the frame, or the glass opening (up to 4 % less)
  if (nom) { const e = nom * W / A - 1; if (e > -0.012 && e <= 0.04) best = [nom, W]; }
  if (!best) for (const f of FRAMES) if (f[1] === W) { const e = Math.abs(f[0] * W / A - 1); if (e <= 0.012 && (!best || e < best[2])) best = [f[0], W, e]; }
  const L = best ? best[0] : r(A / W, 3); return L / W >= 1.3 && L / W <= 2.35 ? [L, W] : null; }
function csv(t) { return t.split(/\r?\n/).filter(Boolean).map(l => { const o = []; let q = false, c = ''; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { o.push(c); c = ''; } else c += ch; } o.push(c); return o; }); }
function modules(file) { const R = csv(fs.readFileSync(file, 'utf8')), H = R[0], seen = new Set(), brands = [], rows = [], drop = { small: 0, bad: 0, size: 0, dup: 0 };
  R.slice(3).forEach(x => { const g = k => x[H.indexOf(k)], n = k => parseFloat(g(k)), P = n('STC'); if (!(P >= 400) || g('BIPV') === 'Y') { drop.small++; return; }
    const vmp = n('V_mp_ref'), imp = n('I_mp_ref'), voc = n('V_oc_ref'), isc = n('I_sc_ref'), bv = n('beta_oc') / voc * 100, ai = n('alpha_sc') / isc * 100, gp = n('gamma_pmp');
    if (!(Math.abs(vmp * imp / P - 1) <= 0.015 && voc > vmp * 1.05 && voc < vmp * 1.4 && isc > imp && isc < imp * 1.15 && bv < -0.15 && bv > -0.4 && ai > 0 && ai < 0.12 && gp < -0.2 && gp > -0.5)) { drop.bad++; return; }
    const S = sizeOf(n('A_c'), isc, n('N_s'), P); const eff = S && P / (S[0] * S[1] * 10); if (!S || eff < 16 || eff > 25.5) { drop.size++; return; }
    const m = g('Manufacturer'), b = brandOf(m), model = g('Name').startsWith(m) ? g('Name').slice(m.length).trim() : g('Name'), k = (b + model).toLowerCase(); if (!model || seen.has(k)) { drop.dup++; return; } seen.add(k);
    let bi = brands.indexOf(b); if (bi < 0) bi = brands.push(b) - 1;
    rows.push([bi, model, P, r(vmp, 2), r(imp, 2), r(voc, 2), r(isc, 2), r(bv, 3), r(ai, 3), r(gp, 3), S[0], S[1], g('Bifacial') === '1' ? 1 : 0, g('Technology') === 'CdTe' ? 1 : 0]); });
  rows.sort((a, b) => brands[a[0]].localeCompare(brands[b[0]]) || b[2] - a[2]);
  return { data: { source: 'CEC module list, NREL SAM', date: R[3][H.indexOf('Date')], cols: ['b', 'model', 'pmax_w', 'vmp', 'imp', 'voc', 'isc', 'beta_voc', 'alpha_isc', 'gamma_p', 'length_m', 'width_m', 'bifacial', 'cdte'], brands, rows }, drop }; }

/* ---------- inverters ---------- */
function inverters() { const out = []; FAMILIES.forEach(f => f.models.forEach(m => { const [model, pac_kw, pdc_max_kw, o] = m;
  const x = Object.assign({ brand: f.brand, model, kind: 'grid', phase: '3ph', pac_kw, pdc_max_kw: pdc_max_kw || null }, f.spec, o, { datasheet_url: f.url }); if (f.note) x.note = f.note; out.push(x); })); return { source: 'manufacturer datasheets', rows: out }; }

/* ---------- batteries ---------- */
function batteries() { const out = []; BATTERIES.forEach(f => f.rows.forEach(m => { const x = Object.assign({ usable_kwh: null, capacity_ah: null, cycles: null, rte_pct: null, dod_pct: null }, { brand: f.brand, model: m.model, chemistry: f.chem, voltage_nom: m.voltage_nom, capacity_kwh: m.capacity_kwh });
  const v = k => (m[k] !== undefined ? m[k] : f.d[k]) ?? null; Object.assign(x, { usable_kwh: v('u'), capacity_ah: v('ah'), max_charge_a: v('a'), max_discharge_a: v('ad') ?? v('a'), dod_pct: v('dod'), cycles: v('cyc'), rte_pct: v('rte'), hv: m.voltage_nom > 60, datasheet_url: f.url }); if (v('note')) x.note = v('note'); out.push(x); }));
  return { source: 'manufacturer datasheets', rows: out }; }

if (process.argv[1] && import.meta.url.endsWith('build-library.mjs') && process.argv[1].endsWith('build-library.mjs')) {
  if (process.argv[2]) { const M = modules(process.argv[2]); fs.writeFileSync(new URL('modules.json', OUT), JSON.stringify(M.data)); console.log('modules', M.data.rows.length, 'brands', M.data.brands.length, 'dropped', M.drop); }
  const I = inverters(); fs.writeFileSync(new URL('inverters.json', OUT), JSON.stringify(I)); console.log('inverters', I.rows.length);
  const B = batteries(); fs.writeFileSync(new URL('batteries.json', OUT), JSON.stringify(B)); console.log('batteries', B.rows.length); }
