import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const fixReact = require('../patches/react-hydration-fix.cjs') as (source: string) => string;

const FILES = ['cjs/react-dom-client.production.js', 'cjs/react-dom-client.development.js'];
const inNext = (file: string) => readFileSync(require.resolve(`next/dist/compiled/react-dom/${file}`), 'utf8');
/** The react-dom package of this website is newer than the copy inside Next and already has the correction. */
const official = (file: string) => readFileSync(new URL(`../node_modules/react-dom/${file}`, import.meta.url), 'utf8');

/** What React does when an HTML element has to wait for its content while the page is taken over. */
const replayStep = (source: string) => source.match(/case 5:\s+resetHooksOnUnwind\([\s\S]+?default:/)?.[0].replace(/\s+/g, ' ');

describe('correction of the React copy inside Next', () => {
  for (const file of FILES) {
    it(`is still needed (${file})`, () => {
      assert.notEqual(
        fixReact(inNext(file)),
        inNext(file),
        'This version of Next has the correction itself: remove patches/react-hydration-fix.cjs, its rule in next.config.ts and this test',
      );
    });
    it(`is the same as in the official React release (${file})`, () => {
      assert.ok(replayStep(official(file))?.includes('nextHydratableInstance = fiber.stateNode'));
      assert.equal(replayStep(fixReact(inNext(file))), replayStep(official(file)));
    });
    it(`changes nothing when it is already there (${file})`, () => {
      const fixed = fixReact(inNext(file));
      assert.equal(fixReact(fixed), fixed);
    });
  }

  it('stops the build when React looks different, instead of leaving the error in', () => {
    assert.throws(() => fixReact('function somethingElse() {}'), /react-hydration-fix/);
  });
});
