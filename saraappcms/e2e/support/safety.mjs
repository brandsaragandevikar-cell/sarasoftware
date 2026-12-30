// The browser tests create and delete products and bills, so they may only ever touch their own database.

const THIS_PC = ['localhost', '127.0.0.1', '[::1]'];

/**
 * Stops unless the database is on this PC and its name contains "test".
 * @param {string} url
 */
export function assertTestDatabase(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('Browser tests: DATABASE_URL is not a valid address');
  }
  const name = decodeURIComponent(parsed.pathname.slice(1));
  // Database libraries let ?host= win over the host in the address
  if (!THIS_PC.includes(parsed.hostname) || parsed.searchParams.has('host') || !name.includes('test')) {
    throw new Error(`Browser tests: refusing database "${name}" on ${parsed.hostname}. It must be on this PC and have "test" in its name.`);
  }
}

/**
 * Every setting named in the env files, emptied, then `values` on top. An empty setting counts as set,
 * so neither the backend nor Prisma fills it from saraappbackend/.env.
 * @param {string[]} envFiles contents of the files
 * @param {Record<string, string>} values
 * @returns {Record<string, string>}
 */
export function testEnv(envFiles, values) {
  const names = envFiles.flatMap((text) => [...text.matchAll(/^[ \t]*(?:#[ \t]*)?(?:export[ \t]+)?([A-Z][A-Z0-9_]*)[ \t]*=/gm)].map((m) => m[1]));
  return { ...Object.fromEntries(names.map((name) => [name, ''])), ...values };
}
