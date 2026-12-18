import assert from 'node:assert/strict';
import { it } from 'node:test';
import { attributeKey } from '../src/utils/categoryAttributes.ts';

it('makes a valid, unique key from any label', () => {
  assert.equal(attributeKey('Ring size'), 'ring_size');
  assert.equal(attributeKey('2. Length (mm)'), 'length_mm');
  assert.equal(attributeKey('રંગ'), 'attribute');
  assert.equal(attributeKey('Style', ['style', 'style_2']), 'style_3');
});
