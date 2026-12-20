import { DIAMOND_QUALITIES, SILVER_PURITY_OPTIONS } from '../utils/liveRates';

interface PurityInputProps {
  material?: string | null;
  value: string;
  onChange: (purity: string) => void;
  className?: string;
  placeholder?: string;
  required?: boolean;
}

/** Purity field: silver is picked by name (Ornaments / Bar), diamonds by quality, every other material is typed. */
export function PurityInput({ material, value, onChange, className, placeholder, required }: PurityInputProps) {
  const metal = (material || '').trim().toUpperCase();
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
