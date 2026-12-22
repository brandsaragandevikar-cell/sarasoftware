import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createStartRefresh } from '../src/lib/start-refresh.ts';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('refresh after the website server starts', () => {
  it('clears the stored pages before the first visitor gets one, and only once', async () => {
    let cleared = 0;
    const refresh = createStartRefresh({ backendIsUp: async () => true, clearPages: async () => ++cleared > 0 });
    await Promise.all([refresh(() => {}), refresh(() => {})]);
    assert.equal(cleared, 1);
    await refresh(() => {});
    assert.equal(cleared, 1);
  });

  it('does not keep visitors waiting while the backend wakes up, and clears the pages when it answers', async () => {
    let up = false;
    let cleared = 0;
    let job: Promise<void> = Promise.resolve();
    const refresh = createStartRefresh({
      backendIsUp: async () => { if (!up) throw new Error('asleep'); return true; },
      clearPages: async () => ++cleared > 0,
      maxWaitMs: 30,
      retryMs: 10,
    });
    const started = Date.now();
    await refresh((j) => { job = j; });
    assert.ok(Date.now() - started < 500);
    assert.equal(cleared, 0);
    up = true;
    await job;
    assert.equal(cleared, 1);
  });

  it('tries again when clearing the pages fails, and stops after the last try', async () => {
    let calls = 0;
    const refresh = createStartRefresh({ backendIsUp: async () => true, clearPages: async () => { calls++; return false; }, maxWaitMs: 5, retryMs: 1, tries: 3 });
    let job: Promise<void> = Promise.resolve();
    await refresh((j) => { job = j; });
    await job;
    await sleep(5);
    assert.equal(calls, 3);
  });
});
