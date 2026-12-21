// The typed target size (kWp box): the closest real design every time, checked against the drawn land
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const { default: Controller } = await import('../lib/controller.js');
const plant = () => { const d = JSON.parse(fs.readFileSync(new URL('./fixture-p72.json', import.meta.url), 'utf8')), DB = JSON.parse(fs.readFileSync(new URL('./fixture-db.json', import.meta.url), 'utf8')), c = new Controller();
  c.DB = Object.assign(c.DB || {}, DB); c.emit = () => {}; c.toast = () => {}; c.simLater = () => {}; Object.assign(c.f, d.fields); c.f.modBig = '0'; c.lastC = c.sysCheck(); return c; };
test('typed kWp: within 1 % of the target and the same design when typed again, whatever came before', () => { const c = plant(), seen = {};
  for (const kw of [400, 20000, 400, 5000, 20000, 200, 400]) { const r = c.designKWp(kw); assert.ok(r.ok, r.msg); const got = c.kwpNow(); assert.ok(Math.abs(got - kw) <= kw * 0.01, kw + ' → ' + got);
    const key = [got, c.f.invP, c.f.nInv, c.f.ns, c.f.nstr].join('|'); if (seen[kw]) assert.equal(key, seen[kw], 'same answer for ' + kw); seen[kw] = key; } });
test('land too small: says what the land holds and the area needed; «design on what fits» fills it', () => { const c = plant(); const r = c.designKWp(20000);
  assert.ok(r.land && r.land.cap > 0 && r.land.cap < c.lastC.nModules); assert.match(r.msg, /بالحد الأقصى \d+ لوح/); assert.match(r.msg, /هكتار/);
  const f = c.kwpFitLand(); assert.ok(f.ok, f.msg); const Y = c.roofLayout(c.roof()); assert.equal(Y.n, c.lastC.nModules, 'every module of the design is on the land'); assert.ok(c.kwpNow() >= r.land.kw * 0.85, 'close to what the land holds'); });
test('target that fits: rows spread over the land (never closer than shade-free)', () => { const c = plant(); c.designKWp(200); const Y = c.roofLayout(c.roof());
  assert.equal(Y.n, c.lastC.nModules); assert.ok(Y.spread && Y.pitch >= Y.spread.p0 * 1.1 - 1e-6, 'rows spread'); assert.ok(Y.pitch >= (Y.pitchAuto || 0) - 1e-6); });
