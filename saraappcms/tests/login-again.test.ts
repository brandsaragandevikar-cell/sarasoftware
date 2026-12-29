import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { answerLogin, askLogin, useLoginStore, withLogin } from '../src/store/loginStore.ts';

const answer = (status: number) => ({ status }) as Response;
/** A server that accepts only `good`, and notes the tokens it was asked with */
const server = (good: string) => {
  const asked: string[] = [];
  return { asked, send: async (token: string) => (asked.push(token), answer(token === good ? 200 : 401)) };
};

describe('signing in again', () => {
  it('asks nothing while the login works', async () => {
    const { asked, send } = server('a');
    assert.equal((await withLogin('a', send, () => 'a')).status, 200);
    assert.deepEqual(asked, ['a']);
    assert.equal(useLoginStore.getState().open, false);
  });

  it('asks once for several requests, then sends each one again', async () => {
    const { asked, send } = server('new');
    const both = Promise.all([withLogin('old', send, () => 'old'), withLogin('old', send, () => 'old')]);
    await new Promise((r) => setTimeout(r));
    assert.equal(useLoginStore.getState().open, true);
    answerLogin('new');
    assert.deepEqual((await both).map((r) => r.status), [200, 200]);
    assert.deepEqual(asked, ['old', 'old', 'new', 'new']);
    assert.equal(useLoginStore.getState().open, false);
  });

  it('uses a newer login that is there already', async () => {
    const { asked, send } = server('new');
    assert.equal((await withLogin('old', send, () => 'new')).status, 200);
    assert.deepEqual(asked, ['old', 'new']);
  });

  it('gives the refusal back when the person cancels, and can ask again later', async () => {
    const { send } = server('new');
    const refused = withLogin('old', send, () => 'old');
    await new Promise((r) => setTimeout(r));
    answerLogin(null);
    assert.equal((await refused).status, 401);
    const later = askLogin();
    answerLogin('new');
    assert.equal(await later, 'new');
  });

  it('does not ask twice for one request', async () => {
    const refused = withLogin('old', async () => answer(401), () => 'old');
    await new Promise((r) => setTimeout(r));
    answerLogin('new');
    assert.equal((await refused).status, 401);
    assert.equal(useLoginStore.getState().open, false);
  });
});
