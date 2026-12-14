export interface SchemeStepItem {
  number: string;
  title: string;
  description: string;
}

export interface SchemeBenefitItem {
  value: string;
  label: string;
}

/** One row of the Illustrative Gold Accumulation table (22K rate set in CMS > Website > Gold Rate Table). */
export interface IllustrativeMonthRow {
  month: number;
  monthlySavings: number;
  /** 22K rate per 10 gm; null when no rate is set for that month. */
  ratePer10Gm: number | null;
  goldWeightGm: number | null;
}

export interface SchemeFaqItem {
  question: string;
  answer: string;
}

export interface SchemeCalculationResult {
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
}

/**
 * Historical 22K gold rates (11 observations) used for illustrative accumulation & trend.
 */
export const HISTORICAL_GOLD_RATES: readonly number[] = [
  9305, 9630, 10810, 11420, 11820, 13060, 13920, 14760, 13680, 13920, 14200,
];

export const SCHEME_MONTHS = 10;
export const ADDITIONAL_BENEFIT_PERCENT = 80;
export const DEFAULT_TODAY_RATE_PER_10GM = 13920;

export const SCHEME_STEPS: readonly SchemeStepItem[] = [
  {
    number: '01',
    title: 'Monthly Savings',
    description: 'Start with ₹1,000 or more. Choose any installment in multiples of ₹1,000.',
  },
  {
    number: '02',
    title: 'Convenient Payments',
    description: 'Pay the same fixed installment every month for 10 installments.',
  },
  {
    number: '03',
    title: 'Gold Accumulation',
    description: "Each installment is converted into 22K gold at that month's applicable rate.",
  },
];

export const SCHEME_HIGHLIGHT_BENEFITS: readonly SchemeBenefitItem[] = [
  { value: '₹1,000', label: 'Minimum Monthly Installment' },
  { value: '10 Months', label: 'Customer Payment Period' },
  { value: '80%', label: 'Shop-Paid Benefit on One Monthly Installment' },
];

export const SCHEME_TIMELINE_EXAMPLE: readonly SchemeBenefitItem[] = [
  { value: '₹5,000', label: 'Monthly Installment' },
  { value: '10 Months', label: 'Customer Payment Duration' },
  { value: '₹50,000', label: 'Total Customer Payment' },
  { value: '80%', label: 'Shop-Paid Benefit' },
];

export const ILLUSTRATIVE_MONTHLY_SAVINGS = 5000;
export const ILLUSTRATIVE_TABLE_MONTHS = 10;
/**
 * Builds the 10 illustrative rows from the backend `/gold-accumulation-rates` months
 * (rates set in CMS). A month without a rate stays in place as unavailable.
 */
export function buildIllustrativeRows(
  months: readonly { month?: number; rate_per_10g?: number | null }[] | null | undefined,
  monthlySavings = ILLUSTRATIVE_MONTHLY_SAVINGS
): IllustrativeMonthRow[] {
  const list = Array.isArray(months) ? months : [];
  return Array.from({ length: ILLUSTRATIVE_TABLE_MONTHS }, (_, i) => {
    const raw = list.find((m) => Number(m?.month) === i + 1)?.rate_per_10g;
    const rate = typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : null;
    return {
      month: i + 1,
      monthlySavings,
      ratePer10Gm: rate,
      // gold_grams = monthly_savings / rate_per_10g x 10
      goldWeightGm: rate === null ? null : (monthlySavings / rate) * 10,
    };
  });
}

export const SCHEME_FAQS: readonly SchemeFaqItem[] = [
  {
    question: 'What is the minimum monthly installment?',
    answer: 'You can start with ₹1,000 per month. The amount must be in multiples of ₹1,000.',
  },
  {
    question: 'Can I change my installment amount?',
    answer: 'No. The selected monthly installment remains fixed throughout the scheme.',
  },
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

export const CONTACT_NUMBERS: readonly string[] = ['7046008586', '6354593951'];

/**
 * Calculates illustrative 10-month gold accumulation and 11th-month 80% shop-paid benefit.
 */
export function calculateSuvarnaSamruddhiBenefit(
  monthlyAmount: number,
  currentGoldRate: number
): SchemeCalculationResult {
  const firstRate = HISTORICAL_GOLD_RATES[0];
  const latestRate = HISTORICAL_GOLD_RATES[HISTORICAL_GOLD_RATES.length - 1];
  const historicalGrowthPct = ((latestRate / firstRate) - 1) * 100;
  const monthlyGrowthPct = (Math.pow(latestRate / firstRate, 1 / 10) - 1) * 100;

  const isValid =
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

  let totalGoldWeight = 0;
  for (let month = 0; month < SCHEME_MONTHS; month++) {
    const monthlyRatePerGram = HISTORICAL_GOLD_RATES[month] / 10;
    totalGoldWeight += monthlyAmount / monthlyRatePerGram;
  }

  const maturityGoldValue = totalGoldWeight * (currentGoldRate / 10);
  const totalPaid = monthlyAmount * SCHEME_MONTHS;
  const additionalBenefit = (monthlyAmount * ADDITIONAL_BENEFIT_PERCENT) / 100;
  const goldValueBenefit = maturityGoldValue - totalPaid;
  const estimatedGain = goldValueBenefit + additionalBenefit;
  const totalMaturityValue = maturityGoldValue + additionalBenefit;

  return {
    isValid: true,
    totalPaid,
    totalGoldWeightGm: totalGoldWeight,
    maturityGoldValue,
    goldValueBenefit,
    additionalBenefit,
    estimatedGain,
    totalMaturityValue,
    historicalGrowthPct,
    monthlyGrowthPct,
  };
}
