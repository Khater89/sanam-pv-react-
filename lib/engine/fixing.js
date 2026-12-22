/* 🔩 How the steel structure is fixed to what it stands on, for every system type.
   Rooftop: every leg's base plate sits on a cast concrete base (قاعدة) and solid cement blocks are added on it as ballast, so the roof slab and its
   waterproofing are never drilled. The ballast per leg comes from the wind uplift and sliding on the frame (simplified EN 1991-1-4 canopy check,
   site wind speed in lay.wind). Ground mount: depends on the ground (lay.soil): soil / sand → steel posts driven by a pile ramming machine
   (hydraulic pile driver), rock → pre-drilled holes then the post driven / grouted, weak fill → cast concrete footings. lay.fix can force any method.
   Numbers are first estimates for the design and the site plan; the structural engineer and the site pull-out tests confirm them. */

import { windCf } from './steel.js';

const G = 9.81, RHO = 1.25; /* gravity m/s², air density kg/m³ */
const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;

export const FIX = {
  ballast: { t: 'قواعد خرسانية + بلوكات اسمنتية (Ballast)', short: 'بلوكات اسمنتية', roof: true },
  anchor: { t: 'بليتة على البلاطة ببراغي كيماوية (Anchored)', short: 'براغي كيماوية', roof: true },
  pile: { t: 'دك أعمدة بماكنة دك الخوازيق (Pile ramming)', short: 'دك بماكنة', roof: false },
  drill: { t: 'حفر مسبق بالصخر ثم دك/جراوت (Pre-drill + ram)', short: 'حفر مسبق + دك', roof: false },
  screw: { t: 'أعمدة لولبية (Ground screw)', short: 'لولبية', roof: false },
  footing: { t: 'قواعد خرسانية مصبوبة (Concrete footing)', short: 'قواعد مصبوبة', roof: false } };
export const SOIL = { soil: 'تربة عادية (طينية/رملية مختلطة)', sand: 'رمل ناعم/مفكك', gravel: 'حصى/تربة متماسكة', rock: 'صخر', fill: 'ردم ضعيف/غير مدموك' };

/* which method: the forced one, else rooftop → ballast, ground → by the soil */
export function fixKind(L, gnd) { L = L || {}; const f = L.fix && L.fix !== 'auto' && FIX[L.fix] ? L.fix : null;
  if (f && !!FIX[f].roof === !gnd) return f;
  if (!gnd) return 'ballast';
  const s = L.soil || 'soil'; return s === 'rock' ? 'drill' : s === 'fill' ? 'footing' : 'pile'; }

/* the pile / ramming numbers per soil (embedment, production of one machine per day) — typical utility-solar practice */
export const PILE = { soil: { emb: 1.6, ppd: 150 }, sand: { emb: 2.0, ppd: 170 }, gravel: { emb: 1.4, ppd: 120 }, rock: { emb: 1.2, ppd: 50 }, fill: { emb: 2.2, ppd: 140 } };

/* cast bases, side × height m */
const BASES = [[0.5, 0.25], [0.6, 0.3], [0.7, 0.3], [0.8, 0.3], [0.8, 0.4], [0.9, 0.4], [1.0, 0.4], [1.2, 0.35], [1.2, 0.4], [1.3, 0.4], [1.4, 0.4], [1.5, 0.4], [1.6, 0.4], [1.7, 0.4], [1.8, 0.4], [1.9, 0.4], [2.0, 0.4]];

/* full detail. Y = layout, ST = structure(Y, L), L = lay, gnd = ground mount, o = { modKg: kg per module } */
export function fixing(Y, ST, L, gnd, o) { if (!Y || !ST || !ST.tables || !ST.tables.length) return null; L = L || {}; o = o || {};
  const k = fixKind(L, gnd), nL = ST.nL, frames = ST.tables.reduce((a, t) => a + t.nf, 0), legs = frames * nL, soil = L.soil || 'soil';
  const T = ST.tables.slice().sort((a, b) => b.sp - a.sp)[0], sp = T.sp, A = sp * Y.S; /* the most loaded frame: widest spacing × slope length */
  const v = +L.wind > 0 ? +L.wind : 32, q = 0.5 * RHO * v * v, b = Y.b, cf = windCf(Y.tilt != null ? Y.tilt : b * 180 / Math.PI).up; /* peak pressure Pa; uplift force coefficient of an open monopitch canopy at this tilt (EN 1991-1-4 Table 7.6), the same one the steel is designed for */
  const modKg = (+o.modKg > 0 ? +o.modKg : (Y.mS * Y.mU) * 12.2), modsPerFrame = Y.n / Math.max(1, frames), steelPerFrame = ST.steelKg / Math.max(1, frames);
  const dead = modsPerFrame * modKg + steelPerFrame; /* kg on one frame */
  const up = q * cf * A * Math.cos(b) / G, slide = q * cf * A * Math.sin(b) / G; /* kg-force: uplift and horizontal push on one frame */
  const out = { k, t: FIX[k].t, short: FIX[k].short, gnd, legs, frames, nL, wind: v, cf: r2(cf), q: r1(q), A: r2(A), dead: Math.round(dead), up: Math.round(up), slide: Math.round(slide), soil, soilT: SOIL[soil] || SOIL.soil };
  const worst = ST.chk && ST.chk.F ? 1000 * ST.chk.F.ex.pull * sp / G : 0; /* kg-force: the lift at the worst leg of the frame analysis (0.9 × weight + 1.5 × wind). The wind also tips a high frame, so its legs do not lift equally */
  if (k === 'ballast') {
    const mu = 0.6, need = Math.max(0, (1.5 * up + 1.5 * slide / mu) / 0.9 - dead); /* the same gust lifts and pushes: 0.9 × (ballast + own weight) − 1.5 × uplift must still hold 1.5 × push by friction (0.6 with a rubber pad) */
    const blk = { a: 0.4, b: 0.2, h: 0.2, kg: 30 }, perLeg = Math.max(need / nL, worst / 0.9), kgB = B => Math.round(B.a * B.b * B.h * 2300), exB = B => Math.max(0, Math.ceil((perLeg - kgB(B)) / blk.kg)); /* solid cement block (بلوك مصمت) */
    /* a: along the table, b: up the slope. Every leg has its own base: when the legs of a frame are close, the base is cut to the gap between them and gets longer along the table */
    const gapB = ST.legsS && ST.legsS.length > 1 ? (ST.legsS[1] - ST.legsS[0]) * Math.cos(b) - 0.05 : 9, gapA = Math.min(...ST.tables.map(t => t.sp)) - 0.1, dn = x => Math.max(0.2, Math.floor(x * 20 + 1e-6) / 20);
    const fits = BASES.map(([d, h]) => { const w = Math.min(d, dn(gapB)); return { a: Math.min(Math.ceil(d * d / w * 20 - 1e-6) / 20, dn(gapA)), b: w, h }; });
    const base = fits.find((B, i) => exB(B) <= (i ? 2 : 4)) || fits[fits.length - 1], baseKg = kgB(base), extra = exB(base); /* the smallest cast base that needs only a few blocks on it */
    const totKg = legs * (baseKg + extra * blk.kg), arrA = Y.n * Y.mS * Y.mU, roofKgm2 = (Y.n * modKg + ST.steelKg + totKg) / Math.max(1, arrA * 1.25);
    Object.assign(out, { base, baseKg, blk, extra, perLeg: Math.round(perLeg), need: Math.round(need), totKg: Math.round(totKg), roofKgm2: Math.round(roofKgm2), conc: r2(legs * base.a * base.b * base.h), nBlk: legs * extra, mu,
      lines: [legs + ' قاعدة خرسانية ' + Math.round(base.a * 100) + '×' + Math.round(base.b * 100) + '×' + Math.round(base.h * 100) + ' cm (≈ ' + baseKg + ' kg) — وحدة تحت كل رجل، مع لباد مطاط 10 mm تحتها يحمي العزل.',
        extra ? 'فوق كل قاعدة ' + extra + ' بلوك اسمنت مصمت ' + blk.a * 100 + '×' + blk.b * 100 + '×' + blk.h * 100 + ' cm (≈ ' + blk.kg + ' kg) — المجموع ' + (legs * extra) + ' بلوك.' : 'وزن القاعدة لحاله بيكفي ضد الريح، بدون بلوكات إضافية.',
        'البليتة (Base plate) بتنربط على القاعدة بـ 4 براغي تمدد M12، وما في ولا ثقب بالسقف.',
        'الوزن اللازم للإطار ' + Math.round(need) + ' kg = (1.5 × رفع الريح ' + Math.round(up) + ' + 1.5 × دفع الريح ' + Math.round(slide) + ' ÷ احتكاك ' + mu + ') ÷ 0.9 − وزن الإطار ' + Math.round(dead) + '. الرفع والدفع بيصيروا بنفس الهبّة.' + (worst / 0.9 > need / nL + 1 ? ' الريح كمان بتقلب الهيكل العالي، فأكثر رجل عليها شد بدها ' + Math.round(worst / 0.9) + ' kg، وهو اللي حدد حجم القاعدة.' : ''),
        'الحمل الإضافي على السقف ≈ ' + Math.round(roofKgm2) + ' kg/m²' + (roofKgm2 > 100 ? ' ⚠ أكبر من 100 kg/m²: لازم مهندس إنشائي يتأكد من البلاطة، أو استعمل براغي كيماوية بدل الوزن، أو قلّل الميل.' : ' (عادة مقبول، والمهندس الإنشائي بيأكد).')] }); }
  else if (k === 'anchor') Object.assign(out, { lines: [legs + ' بليتة تثبيت، كل وحدة بـ 4 براغي كيماوية M12 × 110 mm بالبلاطة الخرسانية.', 'بعد الحفر والتثبيت لازم ترجع العزل المائي حوالين كل بليتة (طبقة بيتومين + شبك).', 'قوة الشد لكل برغي لازم تكون أكبر من ' + Math.round(Math.max(1.5 * up / nL, worst) * G / 4) + ' N (1.5 × رفع الريح على أكثر رجل ÷ عدد البراغي).'] });
  else if (k === 'pile' || k === 'drill') { const P = PILE[k === 'drill' ? 'rock' : soil] || PILE.soil, len = (ST.legH || [ST.hf, ST.hr]).map(h => r2(h + P.emb));
    const ppd = k === 'drill' ? PILE.rock.ppd : P.ppd, days = legs / ppd, prof = ST.sec && ST.sec.leg ? ST.sec.leg.n : 'C 120×50×20×2.5 مجلفن بالغمس الساخن (HDG)';
    Object.assign(out, { emb: P.emb, ppd, pileLen: len, prof, days: r1(days), tests: Math.max(3, Math.ceil(legs / 2000)),
      lines: [legs + ' عمود (Pile) ' + prof + '، بطول ' + len.join(' / ') + ' m (الرجل فوق الأرض + ' + P.emb + ' m تحت الأرض).',
        k === 'drill' ? 'الصخر: حفر مسبق قطر 150 mm بعمق ' + P.emb + ' m، العمود بيندق بالحفرة وبتنعبى بجراوت (Grout) أو خرسانة ناعمة.' : 'التربة (' + (SOIL[soil] || '') + '): العمود بيندق مباشرة بماكنة دك الخوازيق لعمق ' + P.emb + ' m، بدون حفر وبدون صب.',
        'الماكنة: Pile driver / Ramming machine هيدروليك على جنزير، مطرقة اهتزازية/دق، مع GPS لتحديد المكان؛ الإنتاج ≈ ' + ppd + ' عمود باليوم للماكنة.',
        'قبل التنفيذ: فحص شد وسحب (Pull-out + lateral load test) على ' + Math.max(3, Math.ceil(legs / 2000)) + ' أعمدة تجريبية على الأقل بكل نوع تربة، والعمق النهائي من نتايجه.',
        'التفاوت المسموح (ممارسة موقع): المكان ±25 mm، الاستقامة ≤ 2°، الارتفاع ±20 mm — الأعمدة الطايشة بتنقص أو بتنعاد قبل الهيكل.'] }); }
  else if (k === 'screw') Object.assign(out, { emb: 1.6, ppd: 120, lines: [legs + ' عمود لولبي Ø76 mm بطول 1.6 m، بينلف بماكنة لف (Screw driver) لعزم حسب فحص التربة.', 'مناسب للرمل والتربة اللي ما فيها حجارة كبيرة.'] });
  else { const conc = legs * 0.4 * 0.4 * 0.8; Object.assign(out, { conc: r1(conc), lines: [legs + ' قاعدة خرسانية مصبوبة 40×40×80 cm (≈ ' + r1(conc) + ' m³ خرسانة)، والرجل بتنثبت عليها ببليتة وبراغي مدفونة (Anchor bolts).', 'الردم الضعيف: احفر لحد الطبقة المتماسكة أو ادمك الردم قبل الصب.'] }); }
  return out; }

/* a close-up of one leg's foot with its fixing, with dimensions (SVG, metres → px) */
export function fixDetailSVG(F, ST) { if (!F) return ''; const W = 420, H = 300, s = 90, gx = 210, gy = F.gnd ? 150 : 200; let h = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="roofsvg" xmlns="http://www.w3.org/2000/svg" dir="ltr" style="max-width:440px">';
  h += '<style>.t{font:600 11px system-ui,sans-serif;fill:#0f172a}.m{font:10px system-ui,sans-serif;fill:#475569}</style>';
  const leg = (y1, y2) => '<rect x="' + (gx - 6) + '" y="' + y1 + '" width="12" height="' + (y2 - y1) + '" fill="#94a3b8" stroke="#475569"/>';
  if (F.k === 'ballast' || F.k === 'anchor') { h += '<rect x="10" y="' + gy + '" width="400" height="22" fill="#d6d3d1" stroke="#78716c"/><text class="m" x="16" y="' + (gy + 15) + '">بلاطة السقف + العزل المائي</text>';
    if (F.k === 'ballast') { const bw = Math.min(F.base.a * s * 1.6, 200), bh = F.base.h * s * 1.6, y0 = gy - 4 - bh; h += '<rect x="' + (gx - bw / 2) + '" y="' + (gy - 4) + '" width="' + bw + '" height="4" fill="#111827"/>' + '<rect x="' + (gx - bw / 2) + '" y="' + y0 + '" width="' + bw + '" height="' + bh + '" fill="#a8a29e" stroke="#57534e"/>';
      h += '<text class="m" x="' + (gx + bw / 2 + 6) + '" y="' + (y0 + bh / 2) + '">قاعدة ' + Math.round(F.base.a * 100) + '×' + Math.round(F.base.b * 100) + '×' + Math.round(F.base.h * 100) + ' cm</text><text class="m" x="' + (gx + bw / 2 + 6) + '" y="' + (gy - 2) + '">لباد مطاط 10 mm</text>';
      const kw = F.blk.b * s * 1.6, kh = F.blk.h * s * 1.6; let yy = y0; for (let i = 0; i < Math.min(F.extra, 4); i++) { const kx = i % 2 ? gx + 8 : gx - 8 - kw; yy = y0 - (Math.floor(i / 2) + 1) * kh; h += '<rect x="' + kx + '" y="' + yy + '" width="' + kw + '" height="' + kh + '" fill="#e7e5e4" stroke="#78716c"/>'; }
      if (F.extra) h += '<text class="m" x="10" y="' + (yy - 4) + '">' + F.extra + ' بلوك مصمت ' + F.blk.a * 100 + '×' + F.blk.b * 100 + '×' + F.blk.h * 100 + ' cm على القاعدة</text>';
      h += '<rect x="' + (gx - 22) + '" y="' + (y0 - 5) + '" width="44" height="5" fill="#334155"/>' + leg(30, y0 - 5) + '<text class="t" x="' + (gx + 12) + '" y="44">رجل الهيكل</text><text class="m" x="' + (gx + 26) + '" y="' + (y0 - 8) + '">بليتة + 4 براغي تمدد M12</text>'; }
    else { h += '<rect x="' + (gx - 22) + '" y="' + (gy - 5) + '" width="44" height="5" fill="#334155"/>' + leg(30, gy - 5); [-14, 14].forEach(d => { h += '<line x1="' + (gx + d) + '" y1="' + (gy - 8) + '" x2="' + (gx + d) + '" y2="' + (gy + 18) + '" stroke="#dc2626" stroke-width="3"/>'; }); h += '<text class="m" x="' + (gx + 30) + '" y="' + (gy - 8) + '">4 براغي كيماوية M12</text>'; } }
  else { h += '<rect x="10" y="' + gy + '" width="400" height="' + (H - gy - 10) + '" fill="' + (F.k === 'drill' ? '#a8a29e' : '#d6c7a1') + '" opacity=".55"/><line x1="10" y1="' + gy + '" x2="410" y2="' + gy + '" stroke="#57534e" stroke-width="2"/><text class="m" x="16" y="' + (gy + 14) + '">' + (F.soilT || '') + '</text>';
    const emb = (F.emb || 0.8) * 70, top = gy - 110;
    if (F.k === 'footing') { h += '<rect x="' + (gx - 28) + '" y="' + gy + '" width="56" height="' + 0.8 * 70 + '" fill="#a8a29e" stroke="#57534e"/>' + leg(top, gy) + '<text class="m" x="' + (gx + 34) + '" y="' + (gy + 30) + '">قاعدة مصبوبة 40×40×80 cm</text>'; }
    else { if (F.k === 'drill') h += '<rect x="' + (gx - 11) + '" y="' + gy + '" width="22" height="' + emb + '" fill="#cbd5e1" stroke="#64748b" stroke-dasharray="3 2"/>';
      h += leg(top, gy + emb); if (F.k === 'screw') for (let y = gy + 8; y < gy + emb - 4; y += 10) h += '<line x1="' + (gx - 14) + '" y1="' + y + '" x2="' + (gx + 14) + '" y2="' + (y + 5) + '" stroke="#475569" stroke-width="2"/>';
      h += '<path d="M' + (gx - 6) + ' ' + (gy + emb) + ' L' + gx + ' ' + (gy + emb + 10) + ' L' + (gx + 6) + ' ' + (gy + emb) + 'z" fill="#475569"/>';
      h += '<line x1="' + (gx + 40) + '" y1="' + gy + '" x2="' + (gx + 40) + '" y2="' + (gy + emb) + '" stroke="#334155"/><text class="t" x="' + (gx + 46) + '" y="' + (gy + emb / 2 + 4) + '">' + F.emb + ' m تحت الأرض</text>';
      if (F.k !== 'screw') h += '<rect x="' + (gx - 20) + '" y="' + (top - 34) + '" width="40" height="22" fill="#f59e0b" stroke="#92400e"/><text class="m" x="' + (gx + 24) + '" y="' + (top - 18) + '">مطرقة ماكنة الدك ↓</text>'; }
    h += '<text class="t" x="' + (gx + 12) + '" y="' + (top + 14) + '">' + (F.k === 'footing' ? 'رجل الهيكل' : 'العمود = رجل الهيكل') + '</text>'; }
  h += '<text class="t" x="' + (W - 8) + '" y="16" text-anchor="end">طريقة التثبيت: ' + F.short + '</text>';
  return h + '</svg>'; }
