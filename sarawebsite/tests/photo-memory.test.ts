import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

describe('memory of the photo service', () => {
  // AVIF took the website over the 512 MB of its server: it was stopped 10 times from 23 to 30 December 2026
  it('makes photos in WebP only', () => {
    const config = readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8');
    assert.deepEqual(/^\s*formats: \[(.*)\],\r?$/m.exec(config)?.[1], "'image/webp'");
  });
});
