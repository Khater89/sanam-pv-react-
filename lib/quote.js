/* 🧾 Client quotation: every part of the project as a priced line, from the design itself.
   Equipment from the price database (cheapest supplier price) or the market estimate; structure from the drawing's steel BOM;
   cables and protections from the electrical design (lib/engine/elec.js); services from the rates below (editable per project).
   Sell price per line = cost × (1 + contingency) × (1 + margin); tax on the total. */
import * as RF from './engine/roof';
import * as PR from './engine/price';

/* typical Jordan retail when the database has no price for an item (JD, Dec 2026) — refine with real supplier quotes */
export const PROT_EST = { gPV: 7, DCMCB: 14, DCMCCB: 60, NH: 35, ISO_DC: 28, SPD_DC: 38, MCB: 12, MCCB: 70, ACB: 900, RCBO: 32, RCCB: 35, ELR: 45, SPD_AC: 35, ISO_AC: 30 };
export const QDEF = { qPump: '0', qMargin: '15', qCont: '3', qTax: '0', qLabor: '30', qEng: '120', qPermit: '150', qTrans: '60', qValid: '14', qCo: 'Sanam PV', qCoInfo: '',
  qPay: '50٪ دفعة أولى عند توقيع العقد، 40٪ عند توريد المعدات للموقع، 10٪ بعد التشغيل والتسليم.',
  qWarr: 'الألواح: 12 سنة على المنتج و30 سنة على الأداء. الانفيرتر: 5 سنوات من الوكيل. البطاريات: حسب الوكيل (عادةً 10 سنوات أو 6000 دورة). التركيب والتمديدات: سنتين.',
  qExcl: 'تقوية السقف أو أي أعمال إنشائية، ورسوم العداد من شركة التوزيع، وأي تمديدات خارج المسافات المذكورة.' };
export const QKEYS = Object.keys(QDEF);

const r2 = x => Math.round(x * 100) / 100;

export function buildQuote(ctl, get) {
  const c = ctl.lastC; if (!c || !c.nModules) return { miss: 'صمّم النظام أولاً (تبويب النظام والـ Strings) عشان يطلع عرض السعر.' };
  const f = ctl.f, num = k => { const v = parseFloat(get ? get(k) : (f[k] != null && f[k] !== '' ? f[k] : QDEF[k])); return isFinite(v) ? v : 0; };
  const m = ctl.mod(), v = ctl.inv(), nInv = ctl.num('nInv') || 1, st = ctl.stype(), grid = st === 'grid' || st === 'hybrid', S = [];
  const sec = (k) => { const s = { k, items: [] }; S.push(s); return s; };
  const add = (s, k, spec, qty, unit, uCost, src, est) => { if (!(qty > 0) || !(uCost >= 0)) return; s.items.push({ k, spec: spec || '', qty: r2(qty), unit, uCost: r2(uCost), cost: r2(qty * uCost), src: src || '', est: !!est }); };
  const dbP = (sel, kind, tbl) => { const val = f[sel] || ''; if (val.indexOf('d:') !== 0) return null; const r = ctl.dbRow(tbl, val), bp = r && ctl.bestPrice(kind, r.id); return bp ? { r, bp } : null; };
  const name = id => (ctl.optLabel(id) || '').split(' — ')[0];

  // 1 · equipment
  const E1 = sec('المعدات الرئيسية');
  { const d = dbP('modP', 'module', 'modules'), u = d ? (d.bp.p.unit === 'W' ? d.bp.p.price_jod * m.Pmax : d.bp.p.price_jod) : PR.EQUIP.modPerW * m.Pmax;
    add(E1, 'ألواح شمسية ' + m.Pmax + ' W', name('modP'), c.nModules, 'لوح', u, d ? d.bp.sup : 'تقدير سوق ' + PR.EQUIP.modPerW + ' JD/W', !d); }
  const pump = ctl.isPump && ctl.isPump(), PP = pump ? ctl.pump() : null, vfd = PP && !PP.miss.length ? PP.vfd : null;
  if (pump && num('qPump') > 0) add(E1, 'مضخة غاطسة مع الموتور ' + (PP && PP.motor ? PP.motor + ' kW' : ''), PP && PP.TDH ? 'TDH ' + Math.round(PP.TDH) + ' m · ' + r2(PP.qh) + ' m³/h' : 'حسب قدرة الموتور', 1, 'مجموعة', num('qPump'), 'سعر المضخة من الإعدادات');
  const bat = ctl.hasBat(); // night pumping runs on batteries: the battery inverter feeds the pump, and the VFD only starts and drives the motor on its AC output
  if (vfd) add(E1, (bat ? 'مشغّل محرك المضخة (VFD) ' : 'انفيرتر مضخات شمسي (VFD) ') + vfd + ' kW', (bat ? 'على خرج انفيرتر البطاريات، تشغيل ناعم' : 'مع MPPT') + ' · ' + (PP.ph === '3ph' ? '3 فاز 380 V' : 'سنغل فيز 220 V') + ' · حماية جفاف البير', 1, 'جهاز', 80 + 32 * vfd, 'تقدير سوق', true);
  if (!vfd || bat) { const d = dbP('invP', 'inverter', 'inverters'), u = d && d.bp.p.unit === 'unit' ? d.bp.p.price_jod : PR.invCostEst(v.kind || (st === 'grid' ? 'grid' : 'hybrid'), v.Pac || 0);
    add(E1, 'انفيرتر ' + (v.Pac || '') + ' kW', name('invP'), nInv, 'جهاز', u, d && d.bp.p.unit === 'unit' ? d.bp.sup : 'تقدير سوق', !(d && d.bp.p.unit === 'unit')); }
  if (bat) { const n = ctl.num('bN') || 0, kWh = ctl.num('bK') || 0, V = ctl.num('bV') || 0, d = dbP('batP', 'battery', 'batteries');
    const u = d ? (d.bp.p.unit === 'kWh' ? d.bp.p.price_jod * kWh : d.bp.p.price_jod) : PR.batCostEst(kWh, V > 100, (ctl.getBatSpec(f.batP) || {}).pcs);
    add(E1, 'بطاريات ليثيوم ' + kWh + ' kWh', name('batP') + (V ? ' · ' + V + ' V' : ''), n, 'وحدة', u, d ? d.bp.sup : 'تقدير سوق', !d);
    add(E1, 'رف/خزانة البطاريات وقضبان التوصيل', '', 1, 'مجموعة', 40 + 8 * n, 'تقدير', true); }

  // 2 · mounting structure
  const E2 = sec('الهيكل المعدني والتثبيت'), R = ctl.roof(), Y = R && R.pts && R.pts.length > 2 ? ctl.roofLayout(R) : null, ST = Y && Y.n ? RF.structure(Y, R.lay) : null, SE = ST ? ctl.structEcon(Y, ST) : null;
  if (SE && SE.steelKg > 0) { add(E2, 'هيكل حديد مجلفن (تصنيع وتوريد)', 'من مخطط الهيكل: ' + Math.round(SE.steelKg) + ' kg', SE.steelKg, 'kg', SE.jdKg, SE.src && SE.src !== 'تقدير' ? SE.src : 'تقدير ' + SE.jdKg + ' JD/kg', true);
    add(E2, 'ملاقط الألواح (Mid/End clamps) وبراغي ستانلس', '', c.nModules, 'لوح', 3, 'تقدير', true);
    add(E2, 'قواعد/براغي تثبيت (Anchors)', '', Math.max(4, Math.round(SE.steelKg / 25)), 'قطعة', 2.5, 'تقدير', true); }
  else { const kind = f.mount === 'ground' ? 'ground' : 'tilt', jd = { tilt: 60, ground: 55 }[kind];
    add(E2, 'هيكل تثبيت ' + (kind === 'ground' ? 'أرضي' : 'سطح') + ' مع الملاقط والبراغي', 'ارسم السطح بتبويب 2 عشان يطلع من وزن الحديد الفعلي', c.kWp, 'kWp', jd, 'تقدير سوق ' + jd + ' JD/kWp', true); }

  // 3 · cables  ·  4 · protections and boards (from the electrical design)
  const E3 = sec('الكوابل والتمديدات'), E4 = sec('الحمايات واللوحات والتأريض'), EL = ctl.lastE, nStr = (ctl.num('nstr') || 0) * nInv;
  if (EL) { EL.sch.forEach(x => add(E3, 'كابل ' + x.k, x.spec + ' · ' + x.runs + ' خط × ' + r2(x.L) + ' m', Math.ceil(x.tot * 1.05), 'm', x.pm, 'جدول الكوابل (+5٪ هدر)', true));
    const route = Math.max(...(EL.routes || []).map(r => r.L).concat([10])) + (EL.P ? +EL.P.lAC || 0 : 0);
    add(E3, 'مواسير/مجاري كوابل (Conduit / Tray) مع الإكسسوارات', 'مقاوم UV', Math.ceil(route), 'm', 2.2, 'تقدير', true);
    add(E3, 'وصلات MC4 (زوج)', 'IP68، 1500 V DC', nStr * 2 + 2, 'زوج', 1.5, 'تقدير', true);
    EL.prot.forEach(x => { if (/عداد/.test(x.k)) return; const q = x.db && x.db.q ? x.db.q : (parseInt(x.n, 10) || 1);
      if (/التأريض/.test(x.k)) { add(E4, 'نظام التأريض', 'قضيب نحاسي 1.5 m + بار تأريض + ملحقات، مقاومة ≤ 10 Ω', 1, 'مجموعة', 45, 'تقدير', true); return; }
      const kind = x.db && x.db.kind, u = x.unit != null ? x.unit : kind && PROT_EST[kind] != null ? PROT_EST[kind] * ((x.db.poles || 2) > 2 ? 1.6 : 1) : /البطارية/.test(x.k) ? 45 : 30;
      add(E4, x.k, x.spec, q, 'قطعة', u, x.model ? (x.model + ' · ' + (x.sup || '')) : 'تقدير سوق', x.unit == null || x.est); }); }
  else add(E3, 'الكوابل والحمايات', 'كمّل تصميم الـ Strings عشان تطلع بالتفصيل', c.kWp, 'kWp', 35, 'تقدير', true);
  add(E4, 'لوحة DC (Combiner / PV box) مع القواطع', 'IP65', nInv, 'لوحة', 55, 'تقدير', true);
  add(E4, 'لوحة AC للانفيرتر', 'IP65 مع بار نحاسي', nInv, 'لوحة', 45, 'تقدير', true);

  // 5 · services
  const E5 = sec('الأعمال والخدمات');
  add(E5, 'التركيب والتمديد والتشغيل', 'فريق فني، تركيب الهيكل والألواح والانفيرتر والتمديدات والاختبارات', c.kWp, 'kWp', num('qLabor'), 'سعر التركيب للـ kWp');
  add(E5, 'التصميم الهندسي والإشراف', 'تصميم النظام والمخططات وتقرير المحاكاة والإشراف على التنفيذ', 1, 'مقطوعة', num('qEng'), '');
  if (grid) add(E5, 'معاملات الربط والموافقات', 'طلب الربط لشركة التوزيع والهيئة، الفحص والتسليم (بدون رسوم العداد)', 1, 'مقطوعة', num('qPermit'), '');
  add(E5, 'النقل والرفع للسطح', '', 1, 'مقطوعة', num('qTrans'), '');

  const kC = 1 + num('qCont') / 100, kM = 1 + num('qMargin') / 100;
  S.forEach(s => { s.items.forEach(i => { i.uSell = r2(i.uCost * kC * kM); i.sell = r2(i.uSell * i.qty); }); s.cost = r2(s.items.reduce((a, i) => a + i.cost, 0)); s.sell = r2(s.items.reduce((a, i) => a + i.sell, 0)); });
  const S2 = S.filter(s => s.items.length), cost = r2(S2.reduce((a, s) => a + s.cost, 0)), sub = r2(S2.reduce((a, s) => a + s.sell, 0)), tax = r2(sub * num('qTax') / 100), total = r2(sub + tax);
  const mk = ctl.priceEst ? ctl.priceEst(c) : null, est = S2.reduce((a, s) => a + s.items.filter(i => i.est).reduce((b, i) => b + i.cost, 0), 0);
  return { pump, PP, vfd, sections: S2, cost, sub, tax, total, profit: r2(sub - cost * kC), cont: r2(cost * (kC - 1)), perW: total / (c.kWp * 1000), kWp: c.kWp, kWac: c.kWac, nMod: c.nModules, nInv, st, market: mk ? mk.tot : null, estShare: cost > 0 ? est / cost : 0, num };
}
