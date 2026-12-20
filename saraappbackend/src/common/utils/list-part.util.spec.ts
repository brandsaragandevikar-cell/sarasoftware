import { describe, expect, it } from 'vitest';
import { listPart } from './list-part.util';

describe('listPart', () => {
  const defaults = { limit: 50, max: 500 };
  it('uses the asked part, with a maximum', () => {
    expect(listPart({ limit: '500', offset: '1000' }, defaults)).toEqual({ limit: 500, offset: 1000 });
    expect(listPart({ limit: '9999' }, defaults)).toEqual({ limit: 500, offset: 0 });
  });
  it('falls back for missing and invalid values', () => {
    expect(listPart({}, defaults)).toEqual({ limit: 50, offset: 0 });
    expect(listPart({ limit: 'x', offset: '-5' }, defaults)).toEqual({ limit: 50, offset: 0 });
  });
});
