import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { addPhoto, linksMainFirst, makeMain, removePhoto, type Photo } from '../src/utils/photoList.ts';

const list = (...names: string[]): Photo[] => names.map((n) => ({ image_url: n.replace('*', ''), is_primary: n.endsWith('*') }));

describe('photo list of a product', () => {
  it('makes the first photo the main one and keeps the order of the rest', () => {
    assert.deepEqual(['a', 'b', 'c'].reduce(addPhoto, [] as Photo[]), list('a*', 'b', 'c'));
  });

  it('adds the same photo only once', () => {
    assert.deepEqual(addPhoto(list('a*', 'b'), 'b'), list('a*', 'b'));
  });

  it('has one main photo after another one is chosen', () => {
    assert.deepEqual(makeMain(list('a*', 'b', 'c'), 2), list('a', 'b', 'c*'));
  });

  it('gives the main place to the first photo left when the main one is removed', () => {
    assert.deepEqual(removePhoto(list('a', 'b*', 'c'), 1), list('a*', 'c'));
    assert.deepEqual(removePhoto(list('a', 'b*', 'c'), 0), list('b*', 'c'));
    assert.deepEqual(removePhoto(list('a*'), 0), []);
  });

  it('gives the links with the main photo first', () => {
    assert.deepEqual(linksMainFirst(list('a', 'b', 'c*')), ['c', 'a', 'b']);
  });
});
