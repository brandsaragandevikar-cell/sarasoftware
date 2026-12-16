/** Silver purity code -> name shown to users. Stored codes are unchanged so filters and pricing keep working. */
const SILVER_PURITY_LABELS: Record<string, string> = { '999': 'Bar', '92.5': 'Ornaments', '925': 'Ornaments' };

/** Purity as shown in the app: "22K", "Ornaments", "Silver Ornaments". Leave material out only where it is unknown. */
export function purityLabel(purity: string, material?: string | null): string {
  if (purity === '925 Silver') return 'Silver Ornaments';
  if (purity === '999 Silver') return 'Silver Bar';
  if (material && !material.toUpperCase().startsWith('SILVER')) return purity;
  return SILVER_PURITY_LABELS[(purity || '').trim()] ?? purity;
}
