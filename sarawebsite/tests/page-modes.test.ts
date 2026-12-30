import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const app = new URL('../src/app/', import.meta.url);
const pages = readdirSync(app, { recursive: true, encoding: 'utf8' }).filter((f) => /(^|[\\/])page\.tsx$/.test(f));

describe('pages that read filters from the address', () => {
  // With an empty list (the backend slept during the build) Next.js takes them for fixed pages, and every visit ends with error 500
  it('do not give Next.js a list of pages to prepare', () => {
    assert.ok(pages.length > 20);
    const both = pages.filter((f) => {
      const code = readFileSync(new URL(f.replaceAll('\\', '/').replaceAll('[', '%5B').replaceAll(']', '%5D'), app), 'utf8');
      return /\bsearchParams\b/.test(code) && /\bgenerateStaticParams\b/.test(code);
    });
    assert.deepEqual(both, []);
  });
});
