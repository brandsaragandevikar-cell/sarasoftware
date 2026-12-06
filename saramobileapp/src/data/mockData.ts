/**
 * Offline fallback for the category list only (names, no products).
 * The app never shows sample products or sample rates: if the server can't be reached it shows the SARA loader with a retry.
 */
export const CATEGORIES = [
  { id: 'all', name: 'All' },
  { id: 'rings', name: 'Rings' },
  { id: 'necklaces', name: 'Necklaces' },
  { id: 'earrings', name: 'Earrings' },
  { id: 'bangles', name: 'Bangles' },
  { id: 'mangalsutra', name: 'Mangalsutra' },
  { id: 'bridal', name: 'Bridal Sets' },
];
