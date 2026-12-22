type StartRefresh = {
  /** True when the backend answers. */
  backendIsUp: () => Promise<boolean>;
  /** Clears every stored page. True when it worked. */
  clearPages: () => Promise<boolean>;
  /** The longest time that a visitor waits for the refresh. */
  maxWaitMs?: number;
  retryMs?: number;
  tries?: number;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * The website keeps its pages on disk. When the server starts again (after sleep, a crash or a restart on Render),
 * that disk holds only the pages from the last deploy, with products that were removed since and old gold rates.
 *
 * Returns a function to call on every visit. The first call starts the refresh: once the backend answers,
 * the stored pages are cleared, so each page is made again with today's data. Visitors wait at most `maxWaitMs`.
 * If the backend is still waking up they get the stored page, and the refresh goes on in the background.
 */
export function createStartRefresh({ backendIsUp, clearPages, maxWaitMs = 4_000, retryMs = 3_000, tries = 40 }: StartRefresh) {
  let wait: Promise<void> | null = null;

  const refresh = async () => {
    for (let i = 0; i < tries; i++) {
      if ((await backendIsUp().catch(() => false)) && (await clearPages().catch(() => false))) return;
      await sleep(retryMs);
    }
  };

  return (runInBackground: (job: Promise<void>) => void): Promise<void> => {
    if (!wait) {
      const job = refresh();
      runInBackground(job);
      wait = Promise.race([job, sleep(maxWaitMs)]);
    }
    return wait;
  };
}
