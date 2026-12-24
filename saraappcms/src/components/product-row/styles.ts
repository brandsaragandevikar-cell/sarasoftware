/** Box and column styles of the item table, shared by Add Multiple Products and Edit Product. */
export const cell =
  'w-full h-8 bg-canvas border border-fg/10 rounded px-2 text-[13px] text-heading focus:border-info-500 focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed';
/** Looks like the dropdowns with search */
export const tallCell = `${cell} !h-[42px] !rounded-lg`;
export const amount = 'px-2 py-1 text-right whitespace-nowrap tabular-nums';
export const head = 'px-2 py-2 text-left font-medium whitespace-nowrap';
export const headRight = 'px-2 py-2 text-right font-medium whitespace-nowrap';
export const inr = (value: number) => value.toLocaleString('en-IN', { maximumFractionDigits: 2 });
/** Title of a part of a section, e.g. "Items (1)" or "Photo upload for system" */
export const partTitle = 'text-sm font-bold text-heading';
/** A part of a section after the first one: a line above it */
export const nextPart = 'mt-5 pt-5 border-t border-fg/10';
