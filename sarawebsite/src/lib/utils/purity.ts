/** Stored silver purity code -> name shown to customers ("Silver Bar", "Silver Ornaments"). */
const SILVER_PURITY_LABELS: Record<string, string> = { '999': 'Bar', '92.5': 'Ornaments', '925': 'Ornaments' };

const silverLabel = (purity?: string, metal?: string) =>
  metal?.toLowerCase() === 'silver' && purity ? SILVER_PURITY_LABELS[purity] : undefined;

/** Purity as shown to customers: "22K", "Ornaments". */
export const purityLabel = (purity?: string, metal?: string) => silverLabel(purity, metal) ?? purity;

/** Metal and purity together: "22K Gold", "Silver Ornaments". */
export const metalWithPurity = (metal?: string, purity?: string) => {
  const silver = silverLabel(purity, metal);
  return silver ? `${metal} ${silver}` : [purity, metal].filter(Boolean).join(' ');
};
