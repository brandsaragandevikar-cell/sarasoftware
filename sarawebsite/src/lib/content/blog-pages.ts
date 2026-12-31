const count = (n: number) => n.toLocaleString('en-IN');

/** "Showing 13–24 of 36 articles", or only "5 articles" when all of them are on one page. */
export function articleCount({ page, limit, total }: { page: number; limit: number; total: number }): string {
  const all = `${count(total)} ${total === 1 ? 'article' : 'articles'}`;
  if (total <= limit) return all;
  const from = (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);
  return `Showing ${from === to ? count(from) : `${count(from)}–${count(to)}`} of ${all}`;
}

/** The address of a list as a form needs it: a form drops what stands after the "?", so a chosen tag goes along as a field. */
export function pageForm(address: string): { action: string; fields: [name: string, value: string][] } {
  const [action, query] = address.split('?');
  return { action, fields: [...new URLSearchParams(query)] };
}
