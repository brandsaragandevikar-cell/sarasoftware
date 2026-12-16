import { SILVER_PURITY_OPTIONS } from '../utils/liveRates';

interface PurityInputProps {
  material?: string | null;
  value: string;
  onChange: (purity: string) => void;
  className?: string;
  placeholder?: string;
  required?: boolean;
}

/** Purity field: silver is picked by name (Ornaments / Bar), every other material is typed. */
export function PurityInput({ material, value, onChange, className, placeholder, required }: PurityInputProps) {
  if ((material || '').trim().toUpperCase() !== 'SILVER') {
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
