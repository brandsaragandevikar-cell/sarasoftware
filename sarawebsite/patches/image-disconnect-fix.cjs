/**
 * Corrects the photo service (/_next/image) of Next.js 15.5 after each install (see "postinstall" in package.json).
 *
 * The fault: Next reads a photo of this website through a request to itself, and gives that request the connection of
 * the visitor. When the visitor leaves at that moment, reading stops without an end and without an error. Everyone who
 * asks for the same photo, size and format shares that one request, so they wait until the server restarts.
 *
 * Next.js 16.5.3 has the correction: the inner answer does not know the connection of the visitor. This does the same.
 * Remove this file, its test and "postinstall" when Next.js is updated; tests/image-disconnect-fix.test.ts says when.
 */
const { readFileSync, writeFileSync } = require('node:fs');

const START = 'await handleRequest(mocked.req, mocked.res,';
const CORRECTION = 'mocked.res.socket = null;';
/** How Next.js itself does it since the correction. */
const CORRECTED_IN_NEXT = /res: new _mockrequest\.MockedResponse\(\{\s*maximumResponseBody:[^}]*\}\)/;

function fixImageService(source) {
  if (source.includes(CORRECTION) || CORRECTED_IN_NEXT.test(source)) return source;
  if (source.split(START).length !== 2 || !source.includes('socket: _req.socket')) {
    throw new Error('patches/image-disconnect-fix.cjs does not know this version of Next.js. Check if it still needs the correction.');
  }
  return source.replace(START, `${CORRECTION}\n        ${START}`);
}

module.exports = fixImageService;

if (require.main === module) {
  const file = require.resolve('next/dist/server/image-optimizer.js');
  const source = readFileSync(file, 'utf8');
  const fixed = fixImageService(source);
  if (fixed !== source) writeFileSync(file, fixed);
}
