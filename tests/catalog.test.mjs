import test from 'node:test';
import assert from 'node:assert/strict';
import { companies, fields, products, sources } from '../dist/assets/data.mjs';
import { equipmentScope, matchesBandCombination, matchesQuery } from '../dist/assets/model.mjs';

test('catalog contains sourced Remote Radios from every tracked vendor', () => {
  const remote = products.filter(product => equipmentScope(product) === 'remote');
  assert.ok(remote.length > 60);
  for (const company of companies) {
    assert.ok(remote.some(product => product.company === company.id), company.id);
  }

  const fieldIds = new Set(fields.map(field => field.id));
  assert.equal(new Set(products.map(product => product.id)).size, products.length);
  for (const product of products) {
    assert.equal(new URL(sources[product.source][1]).protocol, 'https:', product.id);
    for (const [field, spec] of Object.entries(product.specs)) {
      assert.ok(fieldIds.has(field), field);
      assert.ok(spec.value && sources[spec.source], `${product.id}: ${field}`);
    }
  }
});

test('finds the Fujitsu triple-band part number and its verified band combination', () => {
  const part = products.find(product => matchesQuery(product, 'TA08025-B605'));
  assert.equal(part?.company, '1finity');
  assert.equal(equipmentScope(part), 'remote');
  assert.equal(matchesBandCombination(part, 'n26+n29+n71'), true);
  assert.equal(matchesBandCombination(part, 'n66+n70'), false);
});

test('keeps engineering specifications tied to the exact sourced equipment', () => {
  const radio = products.find(product => product.id === 'samsung-rf4461d-13a');
  assert.equal(radio.specs.bandwidth?.value, 'B13 10 MHz / B5 25 MHz');
  assert.match(sources[radio.specs.bandwidth.source][1], /portal\.ct\.gov/u);
  const dish = products.filter(product => /^1finity-ta08025-b60[45]$/u.test(product.id));
  assert.deepEqual(dish.map(product => product.specs.weight?.value), ['29 kg', '34 kg']);
});

test('matches only verified launch dates within the inclusive rolling window', async () => {
  const { releasedWithinThreeYears } = await import('../dist/assets/model.mjs');
  const today = '2026-11-24';
  const release = value => ({ specs: { release: { value, source: 'launch' } } });
  assert.equal(releasedWithinThreeYears(release('2023-11-24'), today), true);
  assert.equal(releasedWithinThreeYears(release('2023-11-23'), today), false);
  assert.equal(releasedWithinThreeYears(release('2026-11-24'), today), true);
  assert.equal(releasedWithinThreeYears(release('2026-11-25'), today), false);
  assert.equal(releasedWithinThreeYears({ specs: { cert: { value: '2026-01-01' } } }, today), false);
  assert.equal(releasedWithinThreeYears(release('2025-02'), today), true);
  assert.equal(releasedWithinThreeYears(release('2023-11'), today), false);
  assert.equal(releasedWithinThreeYears(release('2025-02-29'), today), false);
  assert.equal(releasedWithinThreeYears(release('2021-02-28'), '2024-02-29'), true);
});
