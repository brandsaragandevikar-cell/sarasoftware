import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cn } from '../src/lib/utils/cn.ts';

describe('joining class names', () => {
  it('skips what is empty or switched off', () => {
    assert.equal(cn('a', false, null, undefined, '', 'b'), 'a b');
    assert.equal(cn('a', { b: true, c: false }), 'a b');
  });

  it('lets the last one win, so that a part can be changed where it is used', () => {
    assert.equal(cn('h-11 px-6 text-sm', 'h-9 px-3'), 'text-sm h-9 px-3');
    assert.equal(cn('border-line-strong bg-surface', 'border-line'), 'bg-surface border-line');
    assert.equal(cn('w-full', 'sm:w-auto'), 'w-full sm:w-auto');
  });

  it('knows the names of our own theme', () => {
    assert.equal(cn('shadow-card', 'shadow-md'), 'shadow-md');
    assert.equal(cn('shadow-hover', 'shadow-card'), 'shadow-card');
    assert.equal(cn('font-heading', 'font-medium'), 'font-heading font-medium'); // the font and its weight
    assert.equal(cn('font-heading', 'font-body'), 'font-body');
    assert.equal(cn('text-sm', 'text-gold-text'), 'text-sm text-gold-text'); // size and colour
    assert.equal(cn('bg-primary', 'bg-gold-gradient'), 'bg-gold-gradient');
    assert.equal(cn('container-site', 'py-8'), 'container-site py-8');
  });
});
