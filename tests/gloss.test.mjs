// Every abbreviation on a card gets a plain-Arabic meaning: the user's own example card (string cable S703 → INV1 MPPT1)
import test from 'node:test'; import assert from 'node:assert/strict';
const { glossFor, GLOSS } = await import('../lib/engine/gloss.js');
test('the string-cable card explains each of its terms', () => {
  const L = ['كابل S703 → INV1 MPPT1', 'H1Z2Z2-K 1×6 mm² (+ أحمر، − أسود)، 1.5 kV DC', '29.1 m × 2 (+ و −)', 'Ib 23.24 A · Iz 36.48 A · ΔV 0.35%', 'فيوز gPV 30 A على + و −'];
  const k = glossFor(L).map(g => g.k); ['S12', 'INV', 'MPPT', 'H1Z2Z2-K', 'A / mm²', 'DC', '× 2 (+ و −)', 'Ib', 'Iz', 'ΔV', 'gPV'].forEach(t => assert.ok(k.includes(t), t + ' explained'));
  assert.ok(GLOSS.every(g => g.d && g.d.length > 10)); });
