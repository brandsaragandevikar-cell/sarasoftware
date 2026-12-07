/** Navigation data built on the server (from the backend API) and passed to client menus. */
export type NavCategory = { name: string; slug: string; image?: string };
export type NavData = {
  categories: NavCategory[];
  collections: { name: string; slug: string }[];
  branches: { name: string; slug: string }[];
  goldRate22k?: number;
};

export const metalLinks = [
  { name: 'Gold Jewellery', href: '/search?metal=gold' },
  { name: 'Diamond Jewellery', href: '/search?q=diamond' },
  { name: 'Silver Jewellery', href: '/search?metal=silver' },
  { name: 'Platinum Jewellery', href: '/search?metal=platinum' },
];

export const moreLinks = [
  { name: 'About Us', href: '/about' },
  { name: 'Custom Jewellery', href: '/custom-jewellery' },
  { name: 'Gold Rate Today', href: '/gold-rate-today' },
  { name: 'FAQs', href: '/faq' },
  { name: 'Contact Us', href: '/contact' },
];
