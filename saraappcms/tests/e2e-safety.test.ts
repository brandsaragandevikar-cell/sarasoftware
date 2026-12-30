import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { assertTestDatabase, testEnv } from '../e2e/support/safety.mjs';

describe('safety of the browser tests', () => {
  it('accepts only a test database on this PC', () => {
    assert.doesNotThrow(() => assertTestDatabase('postgresql://u:p@127.0.0.1:54329/sara_test'));
    assert.doesNotThrow(() => assertTestDatabase('postgresql://u:p@localhost:54329/sara_test?schema=public'));
    assert.throws(() => assertTestDatabase('postgresql://u:p@127.0.0.1:5432/sara_jewellers'));
    assert.throws(() => assertTestDatabase('postgresql://u:p@db.example.com:5432/sara_test'));
    assert.throws(() => assertTestDatabase('postgresql://u:p@db.example.com:5432/postgres?host=127.0.0.1&x=test'));
    // Postgres clients let ?host= win over the host in the address
    assert.throws(() => assertTestDatabase('postgresql://u:p@127.0.0.1:5432/sara_test?host=db.example.com'));
    assert.throws(() => assertTestDatabase(''));
  });

  it('does not show the password when it refuses', () => {
    assert.throws(() => assertTestDatabase('postgresql://u:secret@db.example.com:5432/live'), (err: Error) => !err.message.includes('secret'));
  });

  it('empties every setting of the env files', () => {
    assert.deepEqual(testEnv(['# note\nSTORAGE_BUCKET=live\nDATABASE_URL="x"'], { DATABASE_URL: 'y' }), { STORAGE_BUCKET: '', DATABASE_URL: 'y' });
    assert.deepEqual(testEnv(['export A=1\r\n  B = 2\r\n#C=3'], {}), { A: '', B: '', C: '' });
  });
});
