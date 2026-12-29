import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { errorText, noticeOptions } from '../src/utils/notify.ts';

describe('notices', () => {
  it('stay long enough to be read; an error stays until it is closed', () => {
    assert.deepEqual(noticeOptions('done', 'Saved'), { id: 'done:Saved', duration: 4000 });
    assert.equal(noticeOptions('check', 'x').duration, 6000);
    assert.equal(noticeOptions('error', 'x').duration, Infinity);
  });

  it('show the reason of an error, or the usual text when there is none', () => {
    assert.equal(errorText(new Error('SKU is already used'), 'Failed to save'), 'SKU is already used');
    assert.equal(errorText('No auth token found.'), 'No auth token found.');
    assert.equal(errorText(new Error(''), 'Failed to save'), 'Failed to save');
    assert.equal(errorText({ odd: true }, 'Failed to save'), 'Failed to save');
    assert.equal(errorText(undefined), 'The request failed');
  });
});
