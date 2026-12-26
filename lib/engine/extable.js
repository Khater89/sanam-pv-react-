/* Sanam PV — the example table of the execution report: one complete table of this project with every string on it, where each string starts and ends,
   and where each one lands (its own combiner input / MPPT). Used by the 3D chain (sample3d.js) and by the written example (sample.js), so both show the same table.
   Plants: a table of block 1, by preference one whose strings all go to one combiner / inverter. Rooftop and small systems: the first table that holds whole strings.
   Returns { plant, id, lab, nMod, len, geo, strs, hosts } or null when nothing is drawn yet.
   geo.mods: [x, a, k, i] per module: x along the table and a up the slope (m, module's lower left corner), k = index in strs (−1 = not wired in the design), i = 1-based place in its string.
   strs: { k (1-based), id, host, port, to, L, A, here (modules on this table), ns, first / last (its + / − end is on this table), also (its other tables), cable (plants) } */
const r2 = x => Math.round(x * 100) / 100;

function geoOf(Y, t, ns, ks) { const g = Y.nr > 1 ? (Y.S - Y.nr * Y.mS) / (Y.nr - 1) : 0, u0 = Math.min(...t.mods.map(q => q.u0));
  return { mU: r2(Y.mU || t.mods[0].u1 - t.mods[0].u0), mS: r2(Y.mS), S: r2(Y.S), b: Math.round((Y.b || 0) * 1e4) / 1e4, mods: t.mods.filter(q => q.idx != null).map(q => [r2(q.u0 - u0), r2(q.j * (Y.mS + g)), ks.indexOf(Math.floor(q.idx / ns) + 1), q.idx % ns + 1]) }; }

export function exTable(ctl) { const ns = ctl.num('ns') || 1, R = ctl.roof && ctl.roof(), Y = R && R.pts && R.pts.length > 2 ? ctl.roofLayout(R) : null, U = ctl.utilOn && ctl.utilOn() ? ctl.utilPlan() : null;
  if (!Y || !Y.tables || !Y.tables.length) return null;
  if (U && U.net) { const N = U.net, by = new Map(N.cables.filter(q => q.k === 'str').map(q => [q.id, q]));
    const nH = t => new Set(t.ss.map(z => z[1])).size, own = t => t.ss.every(z => (by.get('S' + z[0]) || {}).b === t.b), pool = N.tabs.filter(t => t.b === 0 && t.ss.length), T = (pool.length ? pool : N.tabs.filter(t => t.ss.length)).slice().sort((a, b) => a.ord - b.ord);
    const most = Math.max(0, ...T.map(t => t.ss.length)), tb = T.find(t => t.ss.length === most && nH(t) === 1 && own(t)) || T.find(t => nH(t) === 1 && own(t)) || T.slice().sort((a, b) => nH(a) - nH(b) || a.ord - b.ord)[0]; if (!tb) return null;
    const yt = Y.tables.find(t => t.id === tb.id); if (!yt) return null;
    const strs = tb.ss.map(z => { const c = by.get('S' + z[0]); return c ? { k: z[0], id: c.id, host: z[1], port: c.to.split(' ').slice(1).join(' '), j: z[2], to: c.to, L: c.L, A: c.A, dv: c.dv, here: ns, ns, first: true, last: true, also: [], cable: c } : null; }).filter(Boolean);
    return { plant: true, id: tb.id, lab: tb.lab, tab: tb, nMod: tb.nm, len: tb.len, geo: geoOf(Y, yt, ns, strs.map(s => s.k)), strs, hosts: [...new Set(strs.slice().sort((a, b) => (b.cable.b === tb.b) - (a.cable.b === tb.b)).map(s => s.host))] }; } // the box in the table's own block leads the chain
  /* rooftop / small ground: strings are consecutive module numbers, so on small tables a string can run on to the next table (said on the drawing) */
  const E = ctl.lastE; if (!E || !E.routes || !E.routes.length) return null; const nstr = ctl.num('nstr') || 1, nI = ctl.num('nInv') || 1, perM = Math.max(1, (ctl.lastC || {}).perMPPT || 1), nS = Math.min(E.routes.length, nstr * nI, Math.floor(Y.n / ns));
  const on = {}; Y.tables.forEach(t => t.mods.forEach(q => { if (q.idx == null) return; const k = Math.floor(q.idx / ns); if (k < nS) { const o = on[k] = on[k] || {}; (o[t.id] = o[t.id] || []).push(q.idx % ns); } }));
  const ksOf = t => Object.keys(on).map(Number).filter(k => on[k][t.id]), part = t => { const K = ksOf(t); return K.length ? K.filter(k => on[k][t.id].length === ns).length / K.length : -1; };
  let t = null, best = -1; Y.tables.forEach(x => { const p = part(x); if (p > best + 1e-9) { best = p; t = x; } }); if (!t) return null;
  const cbOf = {}; if (E.cb) E.cb.boxes.forEach(b => b.strs.forEach((k, j) => { cbOf[k] = [b.id, j + 1]; })); const dc = E.cab.find(x => x.id === 'dc'), A = dc ? +((dc.spec.match(/([\d.]+) mm²/) || [])[1]) || 0 : 0;
  const strs = ksOf(t).map(k => { const b = cbOf[k], L = E.cb && E.cb.lenStr ? E.cb.lenStr[k] : E.routes[k].L, port = b ? 'مدخل ' + b[1] : 'INV' + (Math.floor(k / nstr) + 1) + ' MPPT' + (Math.floor((k % nstr) / perM) + 1), P = on[k][t.id];
    return { k: k + 1, id: 'S' + (k + 1), host: b ? b[0] : 'DCB', port, j: b ? b[1] : 0, to: b ? b[0] + ' ' + port : port, L: r2(L), A, dv: dc && dc.Lmax ? r2(dc.dv * L / dc.Lmax) : null, here: P.length, ns, first: P.indexOf(0) >= 0, last: P.indexOf(ns - 1) >= 0, also: Object.keys(on[k]).filter(id => +id !== t.id).map(id => 'T' + id), cable: null }; });
  return { plant: false, id: t.id, lab: 'T' + t.id, tab: null, nMod: t.mods.length, len: r2(Math.max(...t.mods.map(q => q.u1)) - Math.min(...t.mods.map(q => q.u0))), geo: geoOf(Y, t, ns, strs.map(s => s.k)), strs, hosts: [...new Set(strs.map(s => s.host))] }; }

/* "S1 ← مدخل 1" list of the strings of the table that land on one box / inverter */
export const landList = (X, host) => X.strs.filter(s => s.host === host).map(s => s.id + ' ← ' + s.port).join(' · ');
/* what a string that is not whole on this table says */
export const splitNote = s => s.here < s.ns ? s.here + ' من ' + s.ns + ' لوح على هالطاولة، والباقي على ' + (s.also.join('، ') || 'طاولة تانية') : '';
