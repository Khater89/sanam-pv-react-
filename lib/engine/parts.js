/* 🔎 every part of the system by what is clicked on a drawing (SLD, block sheets, plan): its card (what it is, its ratings, from → to, how it was
   sized) and where it is on the 2D plan (world points), for a plant (utility.plan().net) and for every smaller system (controller.lastE).
   The SLD texts are matched by the names they carry (S12, CB3, INV2, ST1, F1 …) and, for the typical-block SLD, by the kind of box (COMBINER, INVERTER …). */
const r2 = x => Math.round(x * 100) / 100;

function plantPart(T, txt, dp) {
  const N = T.net, C = N.cables, Q = N.eq, eq = id => Q.find(q => q.id === id), cab = id => C.find(c => c.id === id);
  const cabInfo = (c, title) => ({ id: c.id, k: 'cab', title: title || ('كابل ' + c.id), pts: c.pts, lab: c.id,
    lines: [c.from + ' ← ' + c.to, c.type, 'الطول ' + r2(c.L) + ' m' + (c.np > 1 ? ' · ' + c.np + ' خطوط بالتوازي' : ''), 'التيار التصميمي Ib ' + r2(c.Ib) + ' A · تحمّل الكابل بعد التخفيض Iz ' + r2(c.Iz) + ' A (معامل ' + r2(c.kd) + ')' + (c.Iz >= c.Ib ? ' ✓' : ' ✗'), 'هبوط الجهد ' + r2(c.dv) + ' % على ' + r2(c.V) + ' V', c.prot ? 'الحماية: ' + c.prot : ''].filter(Boolean) });
  const strInfo = c => { const t = (N.tabs || []).find(x => x.lab === c.tl), I = cabInfo(c, 'String ' + c.id + ' · ' + c.ns + ' لوح بالتسلسل'); I.k = 'str';
    I.lines = ['الطاولة ' + c.tl + (t ? ' (' + t.nm + ' لوح، طولها ' + r2(t.len) + ' m)' : '') + ' · ' + c.ns + ' لوح على التسلسل', 'بيوصل على: ' + c.to].concat(I.lines.slice(1));
    I.pts = (c.se || []).concat(c.pts); return I; };
  const eqInfo = q => ({ id: q.id, k: q.k, title: q.title, lines: q.lines || [], pts: [q.p], lab: q.id });
  let m;
  const id = dp || '';
  if (/^S\d+$/.test(id) && cab(id)) return strInfo(cab(id));
  if (id && eq(id)) return eqInfo(eq(id));
  if (id && cab(id)) return cabInfo(cab(id));
  if ((m = txt.match(/\b(DC-CB\d+)\b/)) && cab(m[1])) return cabInfo(cab(m[1]));
  if ((m = txt.match(/\bS(\d+)\b/)) && cab('S' + m[1])) return strInfo(cab('S' + m[1]));
  if ((m = txt.match(/\b(CB\d+|INV\d+|ST\d+)\b/)) && eq(m[1])) return eqInfo(eq(m[1]));
  if ((m = txt.match(/\b(B\d+-T\d+)\b/))) { const t = (N.tabs || []).find(x => x.lab === m[1]); if (t) return { id: t.lab, k: 'tab', title: 'الطاولة ' + t.lab, lab: t.lab, pts: (t.rc || []).map(p => [p[0], p[1]]).concat(t.rc && t.rc.length ? [[t.rc[0][0], t.rc[0][1]]] : []), lines: [t.nm + ' لوح · طول ' + r2(t.len) + ' m · عمق ' + r2(t.D) + ' m · أعلى نقطة ' + r2(t.h) + ' m', 'الـ strings عليها: ' + (t.ss || []).map(s => 'S' + s[0] + ' ← ' + s[1] + ' مدخل ' + s[2]).join('، ')] }; }
  const first = k => Q.find(q => q.k === k);
  if (/PV STRING|H1Z2Z2|in series/i.test(txt) && C.find(c => c.k === 'str')) return strInfo(C.find(c => c.k === 'str'));
  if (/Cu XLPE.*DC|DC main/i.test(txt) && C.find(c => c.k === 'dcm')) return cabInfo(C.find(c => c.k === 'dcm'), 'DC رئيسي: كومباينر ← انفيرتر');
  if (/COMBINER|gPV|LBS|SPD T2 · IP65/i.test(txt) && first('cb')) return eqInfo(first('cb'));
  if (/INVERTER|RCMU|DC breakers|MCCB/i.test(txt) && first('inv')) return eqInfo(first('inv'));
  if (/Al XLPE|18\/30 kV|feeder/i.test(txt) && C.find(c => c.k === 'mv')) return cabInfo(C.find(c => c.k === 'mv'), 'كابل 33 kV');
  if (/SWITCHGEAR|\bF\d+\b|INCOMER|GIS/i.test(txt) && first('msw')) return eqInfo(first('msw'));
  if (/TRANSFORMER|LV BOARD|ACB|RMU|Buchholz|Dy11|busbar/i.test(txt) && first('st')) return eqInfo(first('st'));
  if (T.off && /SITE LOADS|ENERGY METER|STEP-DOWN|EARTHING/i.test(txt) && T.poc) return { id: 'POC', k: 'poc', title: 'مخرج أحمال المشروع (منفصل عن الشبكة)', pts: [T.poc], lab: 'لوحة الأحمال', lines: [T.exp.txt, T.spec.grid.meter] };
  if (/NEPCO|POC|REVENUE|METER/i.test(txt) && T.poc) return { id: 'POC', k: 'poc', title: 'نقطة الربط مع الشبكة (' + (T.grid === 'hv132' ? '132 kV · NEPCO' : '33 kV') + ')', pts: [T.poc], lab: 'نقطة الربط', lines: [T.pocSrc || 'عداد الإيراد 0.2S وحماية الربط عند نقطة الربط'].filter(Boolean) };
  return null; }

function smallPart(E, ctl, txt, dp) {
  const ns = ctl.num('ns') || 1, nstr = ctl.num('nstr') || 1, G = E.geo, room = G && G.room ? G.room.c : E.invAt, cab = id => E.cab.find(x => x.id === id), prot = re => E.prot.find(x => re.test(x.k));
  const cInfo = (c, pts) => c && { id: c.id, k: 'cab', title: c.k, lab: c.k, pts: pts || [room].filter(Boolean), lines: [c.spec, c.n ? 'العدد: ' + c.n : '', c.L != null ? 'الطول ' + r2(c.L) + ' m' : '', c.Ib != null ? 'Ib ' + r2(c.Ib) + ' A' + (c.Iz != null ? ' · Iz ' + r2(c.Iz) + ' A' : '') : '', c.dv != null ? 'هبوط الجهد ' + r2(c.dv) + ' %' : '', c.ph ? 'الفازات: ' + c.ph : '', c.why || ''].filter(Boolean) };
  const pInfo = (p, at) => p && { id: p.k, k: 'prot', title: p.k, lab: p.k.split(' (')[0], pts: [at || room].filter(Boolean), lines: [p.spec, p.n ? 'العدد: ' + p.n : '', p.ph ? 'الأقطاب: ' + p.ph : '', p.why ? '📐 ' + p.why : ''].filter(Boolean) };
  let m; const s = dp || txt;
  if ((m = s.match(/\bS(\d+)\b/)) && E.routes && E.routes[+m[1] - 1]) { const k = +m[1] - 1, r = E.routes[k], dc = cab('dc'), bx = E.cb && E.cb.boxes.find(b => b.strs.indexOf(k) >= 0), to = bx ? bx.id + ' مدخل ' + (bx.strs.indexOf(k) + 1) : 'الانفيرتر ' + (Math.floor(k / nstr) + 1) + ' MPPT ' + (Math.floor((k % nstr) / Math.max(1, (ctl.lastC || {}).perMPPT || 1)) + 1); // strings in parallel share an MPPT (same as the block sheet)
    return { id: 'S' + (k + 1), k: 'str', title: 'String S' + (k + 1) + ' · ' + ns + ' لوح بالتسلسل', lab: 'S' + (k + 1), pts: [r.first, r.last, r.c, bx ? bx.c : E.invAt].filter(Boolean), lines: ['بيبدأ (+) عند أول لوح وبيخلص (−) عند آخر لوح، وبيوصل على: ' + to, dc ? dc.spec : '', 'طول الكابل (اتجاه واحد) ' + r2(E.cb && E.cb.lenStr ? E.cb.lenStr[k] : r.L) + ' m', (prot(/^(فيوز String|قاطع String)/) || {}).spec ? 'حماية الـ string: ' + prot(/^(فيوز String|قاطع String)/).spec : 'بدون فيوز string (عدد الـ strings على الـ MPPT قليل)'].filter(Boolean) }; }
  if ((m = s.match(/\b(CB\d+)\b/)) && E.cb) { const b = E.cb.boxes.find(x => x.id === m[1]); if (b) return { id: b.id, k: 'cb', title: 'صندوق تجميع ' + b.id + ' · ' + b.strs.length + ' string', lab: b.id, pts: [b.c, E.invAt].filter(Boolean), lines: ['المداخل: ' + b.strs.map(k => 'S' + (k + 1)).join('، '), 'الخرج: ' + b.outs + ' خط DC للانفيرتر ' + (b.inv + 1) + '، ' + r2(b.L) + ' m', E.cbWhy || ''].filter(Boolean) }; }
  if (/الانفيرتر|INV|inverter/i.test(s)) { const v = ctl.inv() || {}; return { id: 'INV', k: 'inv', title: 'الانفيرتر · ' + ((ctl.optLabel && ctl.optLabel('invP')) || '').split(' — ')[0], lab: 'الانفيرتر', pts: [E.invAt || room].filter(Boolean), lines: [(ctl.num('nInv') || 1) + ' × ' + (v.Pac || '') + ' kW AC', (ctl.num('nstr') || 0) + ' string لكل انفيرتر × ' + ns + ' لوح', 'المكان: ' + (E.why || '')] }; }
  if (/H1Z2Z2|DC \+\/−|String/i.test(s) && cab('dc')) return cInfo(cab('dc'), E.routes ? E.routes.map(r => r.c).concat([E.invAt]).filter(Boolean) : null);
  if (/DC Isolator|فصل DC/i.test(s)) return pInfo(prot(/DC Isolator/), E.invAt);
  if (/SPD DC/i.test(s)) return pInfo(prot(/مانعة صواعق DC/), E.invAt);
  if (/SPD AC/i.test(s)) return pInfo(prot(/مانعة صواعق AC/));
  if (/RCD|تسرب/i.test(s)) return pInfo(prot(/تسرب|RCD/));
  if (/MCCB|MCB|قاطع AC/i.test(s)) return pInfo(prot(/^قاطع AC/));
  if (/3~|L1 L2 L3|5×|XLPE|\bAC\b/.test(s) && cab('ac')) return cInfo(cab('ac'), G && G.loads ? [room, G.loads] : null); // cables before earthing: «PE» is also a conductor in a cable label
  if (/التأريض|قضيب|Ω/.test(s)) return pInfo(prot(/التأريض/));
  if (/kWh|عداد|الشبكة|METER|GRID/i.test(s)) { const p = prot(/عداد/); return pInfo(p || { k: 'العداد ونقطة الربط', spec: 'حسب طريقة الربط' }, G ? G.loads : null); }
  if (/بطارية|BAT/i.test(s) && cab('bat')) return cInfo(cab('bat'));
  return null; }

/* txt: the texts around the click (the clicked text first), dp: a data-part id on the plan */
export function partFind(ctl, txt, dp) { txt = String(txt || ''); const E = ctl.lastE; if (!E) return null;
  const T = E.util && ctl.utilOn && ctl.utilOn() ? ctl.utilPlan() : null;
  try { return T && T.net ? plantPart(T, txt, dp) : smallPart(E, ctl, txt, dp); } catch (e) { return null; } }

/* the texts of a click on an SVG drawing: the clicked text, then its group, then the group around that (an SLD box keeps its lines in one group) */
export function clickTexts(target) { const out = []; let t = target; if (!t || !t.closest) return { txts: [], dp: '' };
  const dpEl = t.closest('[data-part]'), dp = dpEl ? dpEl.getAttribute('data-part') : '';
  const own = t.closest('text'); if (own) out.push(own.textContent);
  let g = t.closest('g'); for (let i = 0; i < 2 && g; i++) { out.push([...g.querySelectorAll('text')].slice(0, 12).map(x => x.textContent).join(' | ')); g = g.parentElement && g.parentElement.closest('g'); }
  return { txts: out, dp }; }
/* most specific first: the data-part id, then the clicked text, then its group, then the group around it */
export function partAtClick(ctl, target) { const { txts, dp } = clickTexts(target); if (dp) { const p = partFind(ctl, '', dp); if (p) return p; }
  for (const t of txts || []) { const p = partFind(ctl, t, ''); if (p) return p; } return null; }
