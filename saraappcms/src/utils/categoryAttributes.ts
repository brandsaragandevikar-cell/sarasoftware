/** A filter that a category has on the website, e.g. ring size. `key` links it to the values stored with products. */
export interface CategoryAttribute {
  key: string;
  label: string;
  unit?: string;
}

/** "Ring size (mm)" -> "ring_size_mm". Must match the backend rule: small letters, numbers and _, starting with a letter. */
export function attributeKey(label: string, taken: string[] = []): string {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '').slice(0, 36) || 'attribute';
  let key = base;
  for (let n = 2; taken.includes(key); n++) key = `${base}_${n}`;
  return key;
}
