/**
 * Phase 1 website settings.
 *
 * Everything here is content that the CMS does not manage yet (top bar, hero banners,
 * offers, FAQs, policy pages, contact details). Edit this file to change the website;
 * in Phase 2 these move to CMS screens and this file becomes the fallback.
 *
 * Products, categories, collections, branches and gold rates always come from the
 * backend API, never from here.
 */

export const site = {
  name: 'SARA Gandevikar Jewellers',
  legalName: 'SARA Gandevikar Jewellers Pvt. Ltd.',
  shortName: 'SARA',
  tagline: 'Serving Vadodara with Trust, Excellence & Progress Since 1927',
  foundingYear: 1927,
  description:
    'SARA Gandevikar Jewellers, Vadodara: BIS hallmarked gold, certified diamond, silver and bridal jewellery, serving families with trust since 1927.',
  keywords: [
    'jewellery shop in Vadodara',
    'gold jewellery Vadodara',
    'diamond jewellery Vadodara',
    'bridal jewellery Vadodara',
    'BIS hallmark gold',
    'SARA Gandevikar Jewellers',
    'Alkapuri jewellers',
  ],
  city: 'Vadodara',
  region: 'Gujarat',
  country: 'IN',
  locale: 'en_IN',

  logo: {
    full: '/images/brand/sara-logo-3.png', // stacked logo (header, footer)
    square: '/images/brand/icon.png',
  },

  contact: {
    /** International format without + (used for wa.me links). Override with NEXT_PUBLIC_WHATSAPP_NUMBER. */
    whatsapp: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '919913387779',
    phoneDisplay: '+91 99133 87779',
    phoneTel: '+919913387779',
    email: 'info@saragandevikaronline.com',
  },

  /** Social icons in the top bar and footer. A link saved in CMS > Website > Settings is used instead of the one here. */
  social: {
    instagram: 'https://www.instagram.com/sara_gandevikar_jewellers/?hl=en',
    facebook: 'https://www.facebook.com/SARAGandevikarJewellersPvtLtd',
    youtube: 'https://www.youtube.com/@saragandevikar',
  } as Record<'instagram' | 'facebook' | 'youtube', string>,

  /** Store pages for the "Download Our App" buttons in the footer. Empty = shown as "Coming soon", without a link. */
  appLinks: {
    googlePlay: '',
    appStore: '',
  },

  /** Shown for a showroom whose opening hours are not set in CMS > Branches. */
  defaultOpeningHours: '10:30AM to 8:00PM',

  whatsappDefaultMessage: 'Hello, I would like to inquire about your jewellery.',

  /** Form cooldown after a successful submission (minutes). Override with NEXT_PUBLIC_FORM_COOLDOWN_MINUTES. */
  formCooldownMinutes: Number(process.env.NEXT_PUBLIC_FORM_COOLDOWN_MINUTES || 5),

  /** Products never show prices on the website. */
  priceLabel: 'Price on Request',
};

/**
 * Top bar messages. Active messages rotate with a fade. Dates are optional (YYYY-MM-DD, inclusive).
 * The tagline is shown whenever no other message is active.
 */
export type Announcement = { message: string; href?: string; startDate?: string; endDate?: string };
export const announcements: Announcement[] = [
  { message: site.tagline },
  { message: 'SARA નું સોનું, સુખ, શાંતિ અને સમૃદ્ધિનું સોનું...' },
  { message: 'પ્રસંગ SARA... શુકન SARA... તમે અમારા... અમે તમારા...' },
];

export type HeroBanner = {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  imageDesktop: string;
  imageMobile?: string;
  alt: string;
  href?: string;
  buttonText?: string;
};

export const heroBanners: HeroBanner[] = [
  {
    eyebrow: 'Since 1927',
    title: 'Heritage Gold, Crafted for Generations',
    subtitle: 'BIS hallmarked gold jewellery from Vadodara’s trusted family jewellers.',
    imageDesktop: '/images/hero/festive.jpg',
    alt: 'Antique gold temple necklace with green beads on a purple velvet bust',
    href: '/collections',
    buttonText: 'Explore Collections',
  },
  {
    eyebrow: 'Diamonds',
    title: 'Brilliance for Every Celebration',
    subtitle: 'Discover diamond necklaces, earrings and rings at our showrooms.',
    imageDesktop: '/images/hero/diamond.jpg',
    alt: 'Diamond necklace on a purple velvet bust',
    href: '/book-appointment',
    buttonText: 'Book a Visit',
  },
];

/** Scheme / offer banners shown on the home page and the offers page. */
export type Offer = {
  title: string;
  description: string;
  image: string;
  alt: string;
  href?: string;
  terms?: string;
  startDate?: string;
  endDate?: string;
};
export const offers: Offer[] = [
  {
    title: 'Suvarna Samruddhi Gold Savings Scheme',
    description: 'Save monthly and accumulate 22K gold. Ask at any SARA showroom or in the SARA app.',
    image: '/images/banners/suvarna-samruddhi-gold-savings-banner.jpg',
    alt: 'SARA Suvarna Samruddhi gold savings scheme banner',
    href: '/contact?topic=scheme',
    terms: 'Scheme rules, benefits and eligibility as per the scheme document at the showroom.',
  },
  {
    title: 'Suvarna Vruddhi',
    description: 'A savings plan for jewellery lovers. Visit us to know more.',
    image: '/images/banners/sara-suvarna-vruddhi-jewelry-elegance.jpg',
    alt: 'SARA Suvarna Vruddhi jewellery scheme banner',
    href: '/contact?topic=scheme',
  },
  {
    title: 'Gold Rate Booking',
    description: 'Book gold at today’s rate and buy later.',
    image: '/images/banners/gold-rate-booking-at-sara-jewellers.jpg',
    alt: 'Gold rate booking at SARA Jewellers banner',
    href: '/contact?topic=rate-booking',
  },
];

export const whyChooseUs = [
  { title: 'BIS Hallmarked Gold', text: 'Every gold piece carries BIS hallmark and HUID for assured purity.', icon: 'shield' },
  { title: 'Certified Diamonds', text: 'Diamond jewellery with certification you can verify.', icon: 'gem' },
  { title: 'Transparent Exchange', text: 'Clear exchange and buy-back terms, explained at the counter.', icon: 'refresh' },
  { title: 'Trusted Since 1927', text: 'Four generations of craftsmanship and family trust in Vadodara.', icon: 'award' },
] as const;

/** Testimonials appear on the home page only when real customer reviews are added here. */
export type Testimonial = { name: string; city?: string; rating?: number; message: string };
export const testimonials: Testimonial[] = [];

export type Faq = { question: string; answer: string; category?: string };
export const faqs: Faq[] = [
  {
    question: 'Is your gold jewellery hallmarked?',
    answer:
      'Yes. Our gold jewellery is BIS hallmarked with a unique HUID number, which you can verify on the BIS CARE app.',
    category: 'Purity',
  },
  {
    question: 'Why are prices not shown on the website?',
    answer:
      'Jewellery prices change daily with the gold and silver rate and depend on the exact weight of each piece. Send an inquiry or WhatsApp us for today’s price of any design.',
    category: 'Pricing',
  },
  {
    question: 'Can I see a design before visiting the showroom?',
    answer:
      'Yes. Send us the product link on WhatsApp and our team will share more photos or a video call, and confirm which branch has the piece.',
    category: 'Shopping',
  },
  {
    question: 'Do you make custom jewellery?',
    answer:
      'Yes. Share your idea or a reference photo through the custom jewellery page or WhatsApp, and our designers will get in touch.',
    category: 'Custom design',
  },
  {
    question: 'How do I book a showroom visit?',
    answer:
      'Use the Book Appointment page to choose a branch, date and time. Our team will confirm on WhatsApp or by phone.',
    category: 'Shopping',
  },
];

/**
 * Simple CMS-style pages. Review this wording before launch: policy details must match
 * the store's actual terms.
 */
export type ContentPage = { title: string; description: string; body: { heading?: string; paragraphs: string[] }[] };
export const contentPages: Record<'about' | 'privacy-policy' | 'terms' | 'exchange-policy' | 'cookies', ContentPage> = {
  about: {
    title: 'About SARA Gandevikar Jewellers',
    description: 'Our story: serving Vadodara with trust, excellence and progress since 1927.',
    body: [
      {
        paragraphs: [
          'SARA Gandevikar Jewellers has served families in Vadodara since 1927. What began as a small family workshop has grown into a trusted name for gold, diamond and silver jewellery, built on honest dealing and fine craftsmanship.',
          'Today our showrooms bring together traditional designs, bridal sets and everyday jewellery, with BIS hallmarked gold and transparent dealing at every counter.',
        ],
      },
      {
        heading: 'Our promise',
        paragraphs: [
          'Purity you can verify, clear terms, and the same personal care our customers have trusted for generations.',
        ],
      },
    ],
  },
  'privacy-policy': {
    title: 'Privacy Policy',
    description: 'How SARA Gandevikar Jewellers handles the information you share with us.',
    body: [
      {
        paragraphs: [
          'When you send an inquiry or book an appointment, we collect the details you enter (such as name, phone number, email and message) only to respond to you and serve you better.',
          'We do not sell your personal information. We share it only with our staff and service providers who help us respond to you, or when required by law.',
          'To contact us about your information, email info@saragandevikaronline.com.',
        ],
      },
    ],
  },
  terms: {
    title: 'Terms of Use',
    description: 'Terms for using the SARA Gandevikar Jewellers website.',
    body: [
      {
        paragraphs: [
          'Product images are for illustration; actual weight, colour and finish may vary slightly. Prices depend on the day’s metal rate and are confirmed at the showroom.',
          'Content on this website belongs to SARA Gandevikar Jewellers Pvt. Ltd. and may not be copied without permission.',
        ],
      },
    ],
  },
  'exchange-policy': {
    title: 'Exchange & Buy-back Policy',
    description: 'Exchange and buy-back terms at SARA Gandevikar Jewellers.',
    body: [
      {
        paragraphs: [
          'Exchange and buy-back of jewellery purchased from SARA is done as per the terms printed on your invoice and the rules applicable on the day of exchange.',
          'Please bring the original invoice. Our showroom team will explain the current terms before any exchange.',
        ],
      },
    ],
  },
  cookies: {
    title: 'Cookie Policy',
    description: 'How the SARA Gandevikar Jewellers website uses cookies and browser storage.',
    body: [
      {
        paragraphs: [
          'This website does not use advertising cookies and does not sell or share your browsing data.',
        ],
      },
      {
        heading: 'What we store in your browser',
        paragraphs: [
          'Your wishlist, a short pause after you send a form (so it is not sent twice), and whether you closed the announcement bar. These stay on your device and are not sent to us.',
        ],
      },
      {
        heading: 'Analytics and security',
        paragraphs: [
          'If website analytics is switched on, Google Analytics sets cookies to count visits and see which pages are popular. Our forms may use Cloudflare Turnstile, which can use a cookie to check that a real person is sending the form.',
        ],
      },
      {
        heading: 'Your choices',
        paragraphs: [
          'You can block or delete cookies in your browser settings. The website still works, but your wishlist will be cleared. Questions: email info@saragandevikaronline.com.',
        ],
      },
    ],
  },
};

/** Purposes offered in the appointment form. */
export const appointmentPurposes = ['Bridal jewellery', 'Custom design', 'Repair / polishing', 'Gold savings scheme', 'General visit'] as const;
export const appointmentTimes = ['11:00 AM', '12:00 PM', '1:00 PM', '3:00 PM', '4:00 PM', '5:00 PM', '6:00 PM', '7:00 PM'] as const;

/** Shown in the top bar and the gold rate widget. */
export const goldRateNote = 'Indicative rates (gold & platinum per 10 gm, silver per kg), excluding GST and making charges. Confirm at the showroom.';

/** Showrooms in the footer, in display order. Photos: public/images/showrooms (720 x 450). */
export type FooterShowroom = { name: string; address: string; phoneDisplay: string; phoneTel: string; image: string };

export const footerShowrooms: FooterShowroom[] = [
  {
    name: 'SARA Gandevikar Jewellers - Gold Section',
    address: 'Dandia Bazar, Vadodara - 390001',
    phoneDisplay: '0265 243 7743',
    phoneTel: '+912652437743',
    image: '/images/showrooms/gold-section.webp',
  },
  {
    name: 'SARA Gandevikar Jewellers - Silver Section',
    address: 'Mandar Square, Vadodara - 390001',
    phoneDisplay: '081410 71749',
    phoneTel: '+918141071749',
    image: '/images/showrooms/silver-section.webp',
  },
  {
    name: 'SARA Gandevikar Jewellers - Waghodia Road',
    address: 'Waghodia Road, Vadodara - 390019',
    phoneDisplay: '0265 256 7756',
    phoneTel: '+912652567756',
    image: '/images/showrooms/waghodia-road.webp',
  },
  {
    name: 'SARA Gandevikar Jewellers - Race Course',
    address: 'Race Course Rd, Vadodara - 390021',
    phoneDisplay: '+91 99133 87779',
    phoneTel: '+919913387779',
    image: '/images/showrooms/race-course.webp',
  },
];
