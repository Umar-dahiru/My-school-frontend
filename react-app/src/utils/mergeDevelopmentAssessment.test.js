import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeDevelopmentAssessment } from './mergeDevelopmentAssessment.js';

test('configured traits are attached when a student has no saved ratings row', () => {
  const settings = { affectiveTraits:[{id:'punctuality',label:'Punctuality'}], psychomotorTraits:[{id:'handwriting',label:'Handwriting'}] };
  const result = mergeDevelopmentAssessment({ student:{id:'student-1'}, development:null }, null, settings);
  assert.deepEqual(result.development.settings, settings);
  assert.deepEqual(result.development.ratings, {});
  assert.equal(result.development.teacherComment, '');
});

test('saved ratings and their configuration snapshot remain paired', () => {
  const snapshot = { affectiveTraits:[{id:'old_trait',label:'Legacy trait'}] };
  const result = mergeDevelopmentAssessment({}, { settingsSnapshot:snapshot, ratings:{affective:{old_trait:4}}, teacherComment:'Good progress' }, { affectiveTraits:[{id:'new_trait',label:'New trait'}] });
  assert.deepEqual(result.development.settings, snapshot);
  assert.deepEqual(result.development.ratings, {affective:{old_trait:4}});
  assert.equal(result.development.teacherComment, 'Good progress');
});

test('existing development data is preserved when no separate row is supplied', () => {
  const existing = { settings:{ratingScale:[{score:5,label:'Excellent'}]}, ratings:{affective:{neatness:3}}, teacherComment:'Comment' };
  const result = mergeDevelopmentAssessment({development:existing}, null, {});
  assert.deepEqual(result.development, existing);
});
