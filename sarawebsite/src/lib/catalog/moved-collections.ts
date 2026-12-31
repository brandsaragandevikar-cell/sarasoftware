/**
 * Collections whose web address has changed: old name -> new name.
 * Plain data and functions only: imported by next.config.ts (redirects) and the tests.
 */
const MOVED_COLLECTIONS: Readonly<Record<string, string>> = {
  // No year in the address: next year only the name changes, in the CMS
  'bridal-2026': 'bridal',
};

/** Old collection pages forward to the new address (bookmarks, search engines). */
export function movedCollectionRedirects() {
  return Object.entries(MOVED_COLLECTIONS).map(([from, to]) => ({
    source: `/collections/${from}`,
    destination: `/collections/${to}`,
    permanent: true,
  }));
}
