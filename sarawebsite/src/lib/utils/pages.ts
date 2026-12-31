const count = (n: number) => n.toLocaleString('en-IN');

/** Which part of a list is on the page: its number, how many fit on a page and how many there are in all. */
export type ListPage = { page: number; limit: number; total: number };

/** "Showing 13–24 of 36 articles", or only "5 articles" when all of them are on one page. */
export function shownCount({ page, limit, total }: ListPage, noun: string): string {
  const all = `${count(total)} ${noun}${total === 1 ? '' : 's'}`;
  const from = (page - 1) * limit + 1;
  // A page after the last one shows nothing, so there is only the total to tell
  if (total <= limit || from > total) return all;
  const to = Math.min(page * limit, total);
  return `Showing ${from === to ? count(from) : `${count(from)}–${count(to)}`} of ${all}`;
}

/** The address of a list as a form needs it: a form drops what stands after the "?", so chosen filters go along as fields. */
export function pageForm(address: string): { action: string; fields: [name: string, value: string][] } {
  const [action, query] = address.split('?');
  return { action, fields: [...new URLSearchParams(query)] };
}
