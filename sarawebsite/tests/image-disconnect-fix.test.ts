import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { PassThrough } from 'node:stream';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const fixImageService = require('../patches/image-disconnect-fix.cjs') as (source: string) => string;
const { fetchInternalImage } = require('next/dist/server/image-optimizer.js');
const { serveStatic } = require('next/dist/server/serve-static.js');

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
const PHOTO = '/images/hero/festive.jpg';
const photo = readFileSync(PUBLIC + PHOTO);

/** Reads a photo the way /_next/image does. "no answer" is what visitors got. */
async function readPhoto(connection: PassThrough, whileReading = () => {}) {
  const read = fetchInternalImage(PHOTO, { method: 'GET', socket: connection }, {}, 50_000_000, (req: unknown, res: ServerResponse) => {
    res.on('pipe', whileReading);
    return serveStatic(req, res, PHOTO, { root: PUBLIC });
  });
  let timer: NodeJS.Timeout | undefined;
  const none = new Promise<null>((resolve) => (timer = setTimeout(resolve, 2000, null)));
  const answer: { buffer: Buffer } | null = await Promise.race([read, none]);
  clearTimeout(timer);
  if (!answer) return 'no answer';
  return answer.buffer.equals(photo) ? 'whole photo' : 'damaged photo';
}

describe('photos when a visitor leaves early', () => {
  it('reads the photo when the visitor stays', async () => {
    assert.equal(await readPhoto(new PassThrough()), 'whole photo');
  });
  it('reads the photo when the visitor has already left', async () => {
    const connection = new PassThrough();
    connection.destroy();
    assert.equal(await readPhoto(connection), 'whole photo');
  });
  it('reads the photo when the visitor leaves during the reading', async () => {
    const connection = new PassThrough();
    assert.equal(await readPhoto(connection, () => connection.destroy()), 'whole photo');
  });
});

describe('correction of the photo service of Next', () => {
  const installed = readFileSync(require.resolve('next/dist/server/image-optimizer.js'), 'utf8');

  it('is in the installed copy and is still needed', () => {
    assert.ok(
      installed.includes('mocked.res.socket = null;'),
      'Run "npm ci". If this stays: Next has the correction itself, so remove patches/image-disconnect-fix.cjs, "postinstall" and this test',
    );
  });
  it('changes nothing when it is already there', () => {
    assert.equal(fixImageService(installed), installed);
  });
  it('stops the install when Next looks different, instead of leaving the fault in', () => {
    assert.throws(() => fixImageService('function somethingElse() {}'), /image-disconnect-fix/);
  });
});
