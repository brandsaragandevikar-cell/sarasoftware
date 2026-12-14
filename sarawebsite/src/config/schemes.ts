/**
 * Offers & Schemes content (from the SARA mobile app).
 *
 * The three schemes appear in the "Offers & Schemes" dropdown (desktop and mobile menus)
 * and each has its own page under /schemes/<slug>.
 */

export type SchemeLink = { name: string; href: string };

export const schemeLinks: SchemeLink[] = [
  { name: 'Sara Suvarna Samruddhi Gold Savings Scheme', href: '/schemes/suvarna-samruddhi' },
  { name: 'Sara Suvarna Vruddhi', href: '/schemes/suvarna-vruddhi' },
  { name: 'Gold Rate Booking', href: '/schemes/gold-rate-booking' },
];

/* ---------- Simple scheme pages (Suvarna Vruddhi, Gold Rate Booking) ---------- */

export type SchemeHighlight = { icon: 'gem' | 'award' | 'sparkles' | 'lock' | 'clock' | 'shield'; title: string; text: string };

export type SimpleScheme = {
  slug: string;
  title: string;
  subtitle: string;
  banner: string;
  bannerAlt: string;
  highlights: SchemeHighlight[];
  infoText: string;
  whatsappMessage: string;
};

export const suvarnaVruddhi: SimpleScheme = {
  slug: 'suvarna-vruddhi',
  title: 'SARA Suvarna Vruddhi Jewelry Elegance',
  subtitle:
    'An exclusive jewellery scheme providing enhanced value, privileged pricing, and priority access to our royal bridal and handcrafted heritage collections.',
  banner: '/images/banners/sara-suvarna-vruddhi-jewelry-elegance.jpg',
  bannerAlt: 'SARA Suvarna Vruddhi jewellery scheme banner',
  highlights: [
    { icon: 'gem', title: 'Bridal & Antique Karigari', text: 'Exclusive discounts on making charges for Jadau, Kundan & Antique pieces.' },
    { icon: 'award', title: 'Privileged Membership', text: 'Early previews of seasonal collections and private bridal suite consultations.' },
    { icon: 'sparkles', title: 'Guaranteed Value Growth', text: 'Attractive scheme benefits designed to maximize your jewellery investment.' },
  ],
  infoText:
    'Visit our Vadodara showrooms or connect with our luxury jewellery consultants on WhatsApp to know current enrollment tiers.',
  whatsappMessage: 'Hello Sara Gandevikar Jewellers, I would like to know more about the SARA Suvarna Vruddhi Scheme.',
};

export const goldRateBooking: SimpleScheme = {
  slug: 'gold-rate-booking',
  title: 'Gold Rate Booking at Sara Jewellers',
  subtitle:
    'Lock in today’s gold rate for your upcoming jewellery purchase and protect your budget against gold price volatility and market surges.',
  banner: '/images/banners/gold-rate-booking-at-sara-jewellers.jpg',
  bannerAlt: 'Gold rate booking at SARA Jewellers banner',
  highlights: [
    { icon: 'lock', title: 'Rate Protection Guarantee', text: 'Secure current bullion prices for future delivery with total peace of mind.' },
    { icon: 'clock', title: 'Flexible Booking Period', text: 'Convenient redemption windows tailored for your wedding and festival plans.' },
    { icon: 'shield', title: 'Transparent Billing', text: 'Clear live gold rates with complete documentation from SARA Gandevikar Jewellers.' },
  ],
  infoText: 'To book your rate today, please visit our showroom or contact us directly on WhatsApp or phone.',
  whatsappMessage: 'Hello Sara Gandevikar Jewellers, I would like to book advance gold rate under the Gold Rate Booking Scheme.',
};

/* ---------- Sara Suvarna Samruddhi (Gold SIP) ---------- */

export type StepItem = { number: string; title: string; description: string };
export type ValueLabel = { value: string; label: string };
export type FaqItem = { question: string; answer: string };

export const samruddhi = {
  title: 'Sara Suvarna Samruddhi Gold Savings Scheme',
  banner: '/images/banners/suvarna-samruddhi-gold-savings-banner.jpg',
  bannerAlt: 'SARA Suvarna Samruddhi gold savings scheme banner',
  subtitle:
    'Book 22K gold across 10 fixed monthly installments (same date every month) and enjoy an 80% showroom-paid maturity benefit.',
  /** Payment window and cancellation rules shown before enrolling in the app. */
  rules: [
    'Choose a monthly installment from ₹1,000, in multiples of ₹1,000. The amount locks after the 1st payment.',
    'Your 1st payment date becomes your monthly date (e.g. 12th): each installment opens on that date and should be paid within 5 days. A missed installment can still be paid later.',
    'Pay the same fixed installment for 10 months. Each installment is converted into 22K gold at that day’s rate.',
    'After all 10 installments, the showroom adds 80% of one monthly installment as the scheme benefit.',
    'At the end of the scheme, you can buy your gold at any SARA Gandevikar Jewellers branch.',
    'Discontinuing early refunds only the principal paid. Accumulated gold weight and the 80% benefit do not apply.',
  ],
  supportNumbers: ['7046008586', '6354593951'],
};

export const SCHEME_MONTHS = 10;
export const ADDITIONAL_BENEFIT_PERCENT = 80;

export const SCHEME_STEPS: readonly StepItem[] = [
  { number: '01', title: 'Monthly Savings', description: 'Start with ₹1,000 or more. Choose any installment in multiples of ₹1,000.' },
  { number: '02', title: 'Convenient Payments', description: 'Pay the same fixed installment every month for 10 installments.' },
  { number: '03', title: 'Gold Accumulation', description: "Each installment is converted into 22K gold at that month's applicable rate." },
];

export const SCHEME_HIGHLIGHT_BENEFITS: readonly ValueLabel[] = [
  { value: '₹1,000', label: 'Minimum Monthly Installment' },
  { value: '10 Months', label: 'Customer Payment Period' },
  { value: '80%', label: 'Shop-Paid Benefit on One Monthly Installment' },
];

export const SCHEME_TIMELINE_EXAMPLE: readonly ValueLabel[] = [
  { value: '₹5,000', label: 'Monthly Installment' },
  { value: '10 Months', label: 'Customer Payment Duration' },
  { value: '₹50,000', label: 'Total Customer Payment' },
  { value: '80%', label: 'Shop-Paid Benefit' },
];

export const SCHEME_FAQS: readonly FaqItem[] = [
  { question: 'What is the minimum monthly installment?', answer: 'You can start with ₹1,000 per month. The amount must be in multiples of ₹1,000.' },
  { question: 'Can I change my installment amount?', answer: 'No. The selected monthly installment remains fixed throughout the scheme.' },
  {
    question: 'How is gold weight calculated?',
    answer: 'Each installment is converted into 22K gold according to the applicable gold rate on its payment date.',
  },
  {
    question: 'What happens if gold prices increase?',
    answer:
      'Your accumulated gold weight is valued at the gold rate applicable on your maturity date. If the gold rate increases, the monetary value of your accumulated gold also increases.',
  },
  {
    question: 'What additional benefit will I receive?',
    answer:
      'After successfully completing all 10 customer-paid installments, the jewellery shop contributes 80% of one monthly installment as the scheme benefit.',
  },
  {
    question: 'How is my maturity value calculated?',
    answer:
      'The displayed illustration values your accumulated gold at the 22K rate entered in the calculator. The shop-paid 80% benefit is shown separately and added to the illustrative total.',
  },
  {
    question: 'Is the future gold price guaranteed?',
    answer:
      'No. The calculator uses the 22K gold rate entered for today. Actual applicable gold rates may change during the scheme and may differ on payment or redemption dates.',
  },
];

export type SchemeCalculationResult = {
  isValid: boolean;
  totalPaid: number;
  totalGoldWeightGm: number;
  maturityGoldValue: number;
  goldValueBenefit: number;
  additionalBenefit: number;
  estimatedGain: number;
  totalMaturityValue: number;
  historicalGrowthPct: number;
  monthlyGrowthPct: number;
};

/**
 * Illustrative 10-month gold accumulation plus the 80% shop-paid benefit (same maths as the app).
 * Gold for each month uses that month's 22K rate from the Illustrative Gold Accumulation table
 * (set in CMS > Website > Gold Rate Table), so the calculator and the table always agree.
 */
export function calculateSuvarnaSamruddhiBenefit(
  monthlyAmount: number,
  currentGoldRate: number,
  monthlyRatesPer10g: readonly (number | null | undefined)[]
): SchemeCalculationResult {
  const rates = Array.from({ length: SCHEME_MONTHS }, (_, i) => monthlyRatesPer10g[i]);
  const ratesComplete = rates.every((r) => typeof r === 'number' && Number.isFinite(r) && r > 0);
  const firstRate = rates[0] as number;
  const latestRate = rates[SCHEME_MONTHS - 1] as number;
  // Month 1 to month 10 is 9 monthly steps.
  const historicalGrowthPct = ratesComplete ? (latestRate / firstRate - 1) * 100 : NaN;
  const monthlyGrowthPct = ratesComplete ? (Math.pow(latestRate / firstRate, 1 / (SCHEME_MONTHS - 1)) - 1) * 100 : NaN;

  const isValid =
    ratesComplete &&
    Number.isFinite(monthlyAmount) &&
    monthlyAmount >= 1000 &&
    monthlyAmount % 1000 === 0 &&
    Number.isFinite(currentGoldRate) &&
    currentGoldRate > 0;

  if (!isValid) {
    return {
      isValid: false,
      totalPaid: 0,
      totalGoldWeightGm: 0,
      maturityGoldValue: 0,
      goldValueBenefit: 0,
      additionalBenefit: 0,
      estimatedGain: 0,
      totalMaturityValue: 0,
      historicalGrowthPct,
      monthlyGrowthPct,
    };
  }

  // gold_grams = installment / rate_per_10g x 10, for each month
  let totalGoldWeight = 0;
  for (const rate of rates as number[]) {
    totalGoldWeight += (monthlyAmount / rate) * 10;
  }
  const maturityGoldValue = totalGoldWeight * (currentGoldRate / 10);
  const totalPaid = monthlyAmount * SCHEME_MONTHS;
  const additionalBenefit = (monthlyAmount * ADDITIONAL_BENEFIT_PERCENT) / 100;
  const goldValueBenefit = maturityGoldValue - totalPaid;

  return {
    isValid: true,
    totalPaid,
    totalGoldWeightGm: totalGoldWeight,
    maturityGoldValue,
    goldValueBenefit,
    additionalBenefit,
    estimatedGain: goldValueBenefit + additionalBenefit,
    totalMaturityValue: maturityGoldValue + additionalBenefit,
    historicalGrowthPct,
    monthlyGrowthPct,
  };
}

export function formatINR(value: number): string {
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}
