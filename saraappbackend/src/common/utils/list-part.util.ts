/** Which part of a list to send: the CMS loads long lists in parts. Invalid values fall back to the first part. */
export function listPart(query: { limit?: string; offset?: string }, defaults: { limit: number; max: number }) {
  const limit = Number.parseInt(query.limit ?? '', 10);
  const offset = Number.parseInt(query.offset ?? '', 10);
  return {
    limit: limit > 0 ? Math.min(limit, defaults.max) : defaults.limit,
    offset: offset > 0 ? offset : 0,
  };
}
