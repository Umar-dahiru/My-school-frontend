import test from 'node:test';
import assert from 'node:assert/strict';
import { contrastRatio, hasAccessibleContrast } from './reportDesignUtils.js';

test('contrast ratio follows WCAG relative luminance',()=>{
  assert.ok(Math.abs(contrastRatio('#000000','#FFFFFF')-21)<0.001);
  assert.ok(contrastRatio('#FFFFFF','#1B7A66')>=4.5);
});
test('contrast helper rejects pale accents for white header text',()=>{
  assert.equal(hasAccessibleContrast('#FFFFFF','#F4FAF8'),false);
  assert.equal(hasAccessibleContrast('#FFFFFF','#123F36'),true);
});
