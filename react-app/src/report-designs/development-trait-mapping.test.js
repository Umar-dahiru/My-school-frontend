import test from 'node:test';
import assert from 'node:assert/strict';
import { getDevelopmentTraitsForDesign, traitMappingIdForDesign } from './development-trait-mapping.js';

const settings = {
  ratingScale: [{ score: 5, label: 'Excellent' }, { score: 1, label: 'Poor' }],
  affectiveTraits: [
    { id: 'punctuality', label: 'Punctuality' }, { id: 'neatness', label: 'Neatness' },
    { id: 'honesty', label: 'Honesty' }, { id: 'cooperation', label: 'Cooperation' },
    { id: 'self_control', label: 'Self-control' }, { id: 'reliability', label: 'Reliability' },
    { id: 'politeness', label: 'Politeness' }, { id: 'responsibility', label: 'Responsibility' },
  ],
  psychomotorTraits: [
    { id: 'handwriting', label: 'Handwriting' }, { id: 'drawing', label: 'Drawing and painting' },
    { id: 'crafts', label: 'Crafts' }, { id: 'sports', label: 'Games/Sports' },
    { id: 'communication', label: 'Communication' }, { id: 'creativity', label: 'Creativity' },
  ],
};

test('Classic Green and Fresh Green Cards use the Coming Kings trait mapping', () => {
  for (const id of ['classic-green-sample', 'coming-kings-original-sample']) {
    const result = getDevelopmentTraitsForDesign(settings, id);
    assert.deepEqual(result.affectiveTraits.map(item => item.id), ['punctuality', 'neatness', 'cooperation', 'responsibility']);
    assert.deepEqual(result.psychomotorTraits.map(item => item.id), ['handwriting', 'communication', 'sports', 'creativity']);
    assert.equal(result.psychomotorTraits.find(item => item.id === 'sports').label, 'Sports');
  }
});

test('Modern Blue and Navy Sidebar use the Citadel trait mapping', () => {
  for (const id of ['classic-blue-sample', 'citadel-original-sample']) {
    const result = getDevelopmentTraitsForDesign(settings, id);
    assert.deepEqual(result.affectiveTraits.map(item => item.id), ['punctuality', 'neatness', 'honesty', 'self_control', 'reliability', 'politeness']);
    assert.deepEqual(result.psychomotorTraits.map(item => item.id), ['handwriting', 'crafts', 'drawing', 'sports']);
  }
});

test('template filtering preserves rating scale and saved settings without mutating source', () => {
  const original = structuredClone(settings);
  const result = getDevelopmentTraitsForDesign(settings, 'citadel-original-sample');
  assert.deepEqual(result.ratingScale, settings.ratingScale);
  assert.deepEqual(settings, original);
  assert.equal(result.affectiveTraits[0].label, 'Punctuality');
});

test('unknown and missing designs safely use the Coming Kings mapping', () => {
  assert.equal(traitMappingIdForDesign('unknown'), 'comingKings');
  assert.deepEqual(
    getDevelopmentTraitsForDesign(settings).affectiveTraits.map(item => item.id),
    ['punctuality', 'neatness', 'cooperation', 'responsibility']
  );
});
