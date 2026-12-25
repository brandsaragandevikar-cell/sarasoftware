import { DIAMOND_QUALITIES, SILVER_PURITY_OPTIONS, purityChoices } from '../utils/liveRates';

interface PurityInputProps {
  material?: string | null;
  value: string;
  onChange: (purity: string) => void;
  className?: string;
  placeholder?: string;
  required?: boolean;
  /** The product item table: a dropdown for every metal, with Fixed (a set price including GST) */
  forProduct?: boolean;
}

/**
 * Purity field: silver is picked by name (Ornaments / Bar), diamonds by quality, every other material is typed.
 * In the product item table every metal is picked from a list that ends with Fixed.
 */
export function PurityInput({ material, value, onChange, className, placeholder, required, forProduct }: PurityInputProps) {
  const metal = (material || '').trim().toUpperCase();
  if (forProduct && metal !== 'DIAMOND') {
    const choices = purityChoices(metal);
    const current = value === '925' ? '92.5' : (value || '').trim().toUpperCase();
    const known = choices.some((c) => c.value === current);
    return (
      <select aria-label="Purity" required={required} value={current} onChange={(e) => onChange(e.target.value)} className={className}>
        {/* A saved purity that is not in the list stays visible until staff choose another one */}
        {!known && <option value={current}>{current || 'Select'}</option>}
        {choices.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
    );
  }
  if (metal === 'DIAMOND') {
    const quality = (value || '').trim().toUpperCase();
    return (
      <select aria-label="Diamond quality" value={quality} onChange={(e) => onChange(e.target.value)} className={className}>
        {/* Without a quality, the Standard diamond rate is used */}
        <option value="">Standard</option>
        {[...new Set([...DIAMOND_QUALITIES, ...(quality && quality !== 'STANDARD' ? [quality] : [])])].map((q) => (
          <option key={q} value={q}>
            {q}
          </option>
        ))}
      </select>
    );
  }
  if (metal !== 'SILVER') {
    return (
      <input
        type="text"
        aria-label="Purity"
        required={required}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={className}
      />
    );
  }

  const selected = value === '925' ? '92.5' : value;
  const known = SILVER_PURITY_OPTIONS.some((o) => o.value === selected);
  return (
    <select aria-label="Purity" required={required} value={selected} onChange={(e) => onChange(e.target.value)} className={className}>
      {/* An older or blank value stays visible until staff choose a name */}
      {!known && <option value={selected}>{selected || 'Select'}</option>}
      {SILVER_PURITY_OPTIONS.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
