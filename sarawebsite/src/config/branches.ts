/**
 * Branches used only by staff (CMS, billing). They are never shown to customers on the website:
 * not in Our Stores, Contact, Book Appointment, the phone menu, the sitemap or Gold SIP enrollment.
 * Codes as in CMS > Branches.
 */
const STAFF_ONLY_BRANCH_CODES = ['MAIN'];

export const isCustomerBranch = (branch: { code?: string | null }) =>
  !STAFF_ONLY_BRANCH_CODES.includes((branch.code ?? '').trim().toUpperCase());
