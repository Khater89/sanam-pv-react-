// Installation puzzle: the job cut into real-size pieces per crew per work day; and the structure fixing method (rooftop ballast blocks, ground piles by a ramming machine)
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const { default: Controller } = await import('../lib/controller.js'); const { buildPuzzle, ORD } = await import('../lib/engine/puzzle.js'); const FX = await import('../lib/engine/fixing.js'); const RF = await import('../lib/engine/roof.js');
const load = () => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-p65.json', import.meta.url), 'utf8')), c = new Controller(); c.emit = () => {}; c.toast = () => {}; Object.assign(c.f, d.fields); c.lastC = c.sysCheck(); c.elecUpd(c.lastC); return c; };
const roofTop = c => { const R = c.roof(); R.pts = [[0, 0], [40, 0], [40, 25], [0, 25]]; R.lay.loadPos = null; R.lay.roomPos = null; R.hb = 6; c.f.roof = JSON.stringify(R); c.f.mount = 'roof'; c.f.uMode = '0'; c.f.nInv = '1'; c.f.nstr = '9'; c.f.ns = '15'; c.lastC = c.sysCheck(); c.elecUpd(c.lastC); return c; };
test('fixing: rooftop → concrete bases + cement blocks, ground soil → driven piles, rock → pre-drill, forced method kept', () => {
  assert.equal(FX.fixKind({}, false), 'ballast'); assert.equal(FX.fixKind({}, true), 'pile'); assert.equal(FX.fixKind({ soil: 'rock' }, true), 'drill'); assert.equal(FX.fixKind({ soil: 'fill' }, true), 'footing');
  assert.equal(FX.fixKind({ fix: 'anchor' }, false), 'anchor'); assert.equal(FX.fixKind({ fix: 'pile' }, false), 'ballast', 'a ground method is not used on a roof');
  const c = roofTop(load()), F = c.fixOf(); assert.equal(F.k, 'ballast'); assert.ok(F.legs > 0 && F.baseKg > 100); assert.ok(F.lines.some(x => /بلوك/.test(x)));
  const R = c.roof(), Y = c.roofLayout(R), ST = RF.structure(Y, R.lay); assert.match(RF.sectionSVG(Y, ST, F), /#a8a29e/, 'section shows the concrete base'); assert.match(FX.fixDetailSVG(F, ST), /بلوك|قاعدة/);
  const P = load().fixOf(); assert.equal(P.k, 'pile'); assert.ok(P.emb >= 1.2 && P.ppd > 0 && P.pileLen.length); assert.ok(P.lines.some(x => /Ramming/.test(x))); });
test('puzzle plant: every table gets F→S→M→E in order, every crew busy, eq per block, MV and commissioning last', () => { const c = load(), X = buildPuzzle(c), T = c.utilPlan();
  assert.ok(!X.miss); assert.ok(X.teams > 1); assert.equal(new Set(X.pieces.map(p => p.id)).size, X.pieces.length, 'ids unique');
  const per = {}; X.pieces.forEach(p => (p.tabs || []).forEach(x => { (per[x.id] = per[x.id] || []).push(p); }));
  assert.equal(Object.keys(per).length, X.tabs.length); Object.values(per).forEach(L => { assert.deepEqual(L.map(p => p.stg), ['F', 'S', 'M', 'E']); for (let i = 1; i < L.length; i++) assert.ok(L[i].day >= L[i - 1].day); });
  assert.equal(new Set(X.pieces.map(p => p.crew)).size, X.teams); assert.equal(X.pieces.filter(p => p.stg === 'T' && p.b >= 0).length, new Set(T.net.tabs.map(t => t.b)).size);
  const C = X.pieces.find(p => p.stg === 'C'); assert.equal(C.day, X.days - 1); assert.ok(X.pieces.every(p => p.need.every(id => X.pieces.find(q => q.id === id).day <= p.dEnd)));
  c.f.xTeams = '20'; assert.ok(buildPuzzle(c).days < X.days, 'more crews → fewer days'); });
test('puzzle rooftop: a long table is cut into day-size parts with real dimensions, then the inverter', () => { const c = roofTop(load()), X = buildPuzzle(c);
  assert.ok(X.tabs.length > 1); assert.ok(X.pieces.filter(p => p.stg === 'M').every(p => p.w <= 1.2)); assert.ok(X.pieces.some(p => p.stg === 'I'));
  X.pieces.filter(p => p.tabs).forEach(p => { assert.match(p.dims, /\d × \d/); p.tabs.forEach(x => assert.equal(x.poly.length, 4)); }); assert.deepEqual([...new Set(X.pieces.map(p => p.stg))].sort((a, b) => ORD.indexOf(a) - ORD.indexOf(b)), ['O', 'F', 'S', 'M', 'E', 'I', 'C']); });
test('puzzle: split tables keep their totals; equipment and commissioning wait for the work before them', () => { const c = roofTop(load());
  for (const r of ['', '40', '33']) { c.f.xMpd = r; const X = buildPuzzle(c), Y = c.roofLayout(c.roof()), sum = k => X.pieces.filter(p => p.stg === k).reduce((a, p) => a + p.tabs.reduce((b, x) => b + x[k === 'M' ? 'nm' : 'legs'], 0), 0);
    assert.equal(sum('M'), Y.n, 'modules ' + r); assert.equal(sum('F'), X.tabs.reduce((a, x) => a + x.legs, 0)); assert.equal(X.tabs.reduce((a, x) => a + x.nm, 0), Y.n);
    const C = X.pieces.find(p => p.stg === 'C'), I = X.pieces.find(p => p.stg === 'I'); assert.equal(C.need.length, X.pieces.length - 1); assert.ok(I.need.length > 0); }
  const P = buildPuzzle(load()); P.pieces.filter(p => p.stg !== 'O').forEach(p => assert.ok(p.need.length > 0, p.id));
  P.pieces.forEach(p => p.need.forEach(id => { const q = P.pieces.find(z => z.id === id); assert.ok(q.dEnd <= p.dEnd, p.id + ' after ' + id); })); });
test('guided mode: every piece has an order (bring + do) and its single actions on the drawing', async () => { const { atomsOf, cmdOf } = await import('../lib/engine/puzzle.js');
  for (const c of [roofTop(load()), load()]) { const X = buildPuzzle(c), seen = {};
    X.pieces.forEach(p => { if (seen[p.stg] && seen[p.stg] > 3) return; seen[p.stg] = (seen[p.stg] || 0) + 1; const A = atomsOf(p, X), C = cmdOf(p, X);
      assert.ok(A.length > 0, p.id + ' has actions'); assert.ok(C.go && C.act && C.bring.filter(Boolean).length, p.id);
      if (p.stg === 'F') assert.equal(A.length, p.tabs.reduce((a, x) => a + x.legs, 0), 'one click per pile/base ' + p.id);
      if (p.stg === 'M') assert.ok(A.every(a => a.k === 'poly')); });
    const E = X.pieces.filter(p => p.stg === 'E').reduce((a, p) => a + atomsOf(p, X).length, 0); assert.equal(E, X.plant ? c.utilPlan().net.cables.filter(q => q.k === 'str').length : new Set(c.roofLayout(c.roof()).tables.flatMap(t => t.mods.map(m => Math.floor(m.idx / X.ns)))).size, 'every string is one action'); } });
test('3D build: one 3D part per action in the same order, modules = layout, the day grows with the clock', async () => { const { atomsOf } = await import('../lib/engine/puzzle.js'); const B = await import('../lib/engine/build3d.js');
  for (const c of [roofTop(load()), load()]) { const X = buildPuzzle(c), z0 = c.f.mount === 'roof' ? 6 : 0, L = X.plant ? X.pieces.filter(p => p.b === 0 || p.b === -1 || p.stg === 'C') : X.pieces;
    L.forEach(p => { const A = atomsOf(p, X), P = B.parts3D(p, X, z0); assert.equal(P.length, A.length, p.id); P.forEach(q => q.prims.forEach(r => { const v = r.k === 'bar' ? r.a.concat(r.b) : r.p; assert.ok(v.every(Number.isFinite), p.id); })); });
    if (!X.plant) { const n = X.pieces.filter(p => p.stg === 'M').reduce((a, p) => a + B.parts3D(p, X, z0).reduce((b, q) => b + q.prims.length, 0), 0); assert.equal(n, c.roofLayout(c.roof()).n, 'every module drawn once');
      const F = X.pieces.find(p => p.stg === 'F'); assert.ok(B.parts3D(F, X, z0)[0].prims.some(r => r.c === 'blk'), 'cement blocks on the base'); }
    else assert.equal(B.parts3D(X.pieces.find(p => p.stg === 'F'), X, 0)[0].prims[0].c, 'pile');
    const today = X.pieces.filter(p => p.day <= 0 && p.dEnd >= 0), n = p => atomsOf(p, X).length, a = B.dayProgress(today, 0, 0.3, n), b = B.dayProgress(today, 0, 1, n);
    assert.ok(Object.keys(b.now).length >= 1); today.forEach(p => { assert.ok(a.shown[p.id] <= b.shown[p.id]); if (p.dEnd === 0) assert.equal(b.shown[p.id], n(p), 'end of the shift = the day\'s pieces done'); }); } });
test('split tables: orders ask for what the drawing shows, and a string waits for all its modules', async () => { const { atomsOf, cmdOf } = await import('../lib/engine/puzzle.js'); const c = roofTop(load());
  for (const r of ['', '40']) { c.f.xMpd = r; const X = buildPuzzle(c), by = {}; X.pieces.forEach(p => { by[p.id] = p; });
    X.pieces.filter(p => p.stg === 'F' || p.stg === 'M').forEach(p => { const n = p.tabs.reduce((a, x) => a + x[p.stg === 'F' ? 'legs' : 'nm'], 0);
      if (p.stg === 'F') assert.equal(atomsOf(p, X).length, n, 'bases asked = bases drawn ' + p.id); else assert.match(cmdOf(p, X).bring[0], new RegExp('^' + n + ' ')); });
    X.pieces.filter(p => p.stg === 'E').forEach(p => p.tabs.forEach(x => { const t = X.Ym[x.tid], need = new Set(p.need); atomsOf(p, X).forEach(a => { const k = +a.lab.replace(/\D/g, '') - 1;
      t.mods.filter(m => m.idx != null && Math.floor(m.idx / X.ns) === k).forEach(m => { const M = X.pieces.find(q => q.stg === 'M' && q.tabs.some(y => y.tid === x.tid && (m.u0 + m.u1) / 2 >= y.u0 - 1e-6 && (m.u0 + m.u1) / 2 <= y.u1 + 1e-6));
        assert.ok(M && (need.has(M.id) || M.tabs.some(y => y.id === x.id)), 'string S' + (k + 1) + ' waits for ' + (M && M.id)); assert.ok(M.day <= p.dEnd); }); }); })); } });
