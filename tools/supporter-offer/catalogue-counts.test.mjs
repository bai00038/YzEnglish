import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogueCountLabel, publishedSceneCount, kitCatalogueCount } from '../../src/data/catalogue-counts.ts';

test('counts advance to 140+ only when at least 140 are available; missing data never invents a count', () => {
  assert.equal(catalogueCountLabel(130), '130+');
  assert.equal(catalogueCountLabel(139), '130+');
  assert.equal(catalogueCountLabel(140), '140+');
  assert.equal(catalogueCountLabel(149), '140+');
  assert.equal(catalogueCountLabel(969), '960+');
  assert.equal(catalogueCountLabel(undefined), undefined);
  assert.equal(catalogueCountLabel(NaN), undefined);
  assert.equal(catalogueCountLabel(0), undefined);
});
test('only published unique scenes count, including legacy live entries', () => {
  assert.equal(publishedSceneCount([{ externalId: 'one', status: 'live' }, { externalId: 'one', status: 'live' }, { externalId: 'two' }, { externalId: 'three', status: 'coming' }]), 2);
});
test('kit total comes from actual entries, not collections or occurrences', () => {
  assert.equal(kitCatalogueCount({ expressions: [{ id: 'e' }, { id: 'e' }], chunks: [{ id: 'c' }], words: [{ id: 'w' }] }), 3);
});
