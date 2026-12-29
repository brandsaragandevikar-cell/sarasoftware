import { spawnSync } from 'node:child_process';

export const CONTAINER = 'sara-e2e-db';

/** Removes the test database, if there is one. Its data was only ever in memory. */
export function removeDatabase() {
  spawnSync('docker', ['rm', '--force', CONTAINER], { stdio: 'ignore' });
}

/** Playwright's globalTeardown */
export default removeDatabase;
