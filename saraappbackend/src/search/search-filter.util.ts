import { ATTRIBUTE_KEY } from './product-facts.util';
import type { SearchFilters } from './search.types';

/** Meilisearch string literal. Values are always quoted and escaped, so they can never become filter syntax. */
const quote = (value: string) => `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
const anyOf = (field: string, values: string[]) => `${field} IN [${values.map(quote).join(', ')}]`;

/** Filter conditions by facet group: OR inside a group, AND between groups. */
export function filterGroups(filters: SearchFilters): Record<string, string[]> {
  const groups: Record<string, string[]> = {};
  const add = (group: string, field: string, values?: string[]) => {
    if (values?.length) groups[group] = [anyOf(field, values)];
  };
  add('category_id', 'category_ids', filters.categoryIds);
  add('collection', 'collection_id', filters.collectionIds);
  add('searchable_materials', 'searchable_materials', filters.metals);
  add('purity', 'purity', filters.purities);
  add('brand', 'brand', filters.brands);
  add('availability', 'availability', filters.availability);
  add('branch_ids', 'branch_ids', filters.branchIds);
  const between = (field: string, min?: number, max?: number) => {
    const limits = [...(min !== undefined ? [`${field} >= ${Number(min)}`] : []), ...(max !== undefined ? [`${field} <= ${Number(max)}`] : [])];
    if (limits.length) groups[field] = limits;
  };
  between('price', filters.minPrice, filters.maxPrice);
  between('net_weight', filters.minWeight, filters.maxWeight);
  for (const [key, values] of Object.entries(filters.attributes ?? {})) {
    if (!ATTRIBUTE_KEY.test(key)) throw new Error(`Invalid attribute key: ${key}`);
    add(`attributes.${key}`, `attributes.${key}`, values);
  }
  return groups;
}

/**
 * The full filter. `except` leaves one facet group out: its own counts must show what a customer
 * would get by also choosing another value of that group.
 */
export function buildFilter(filters: SearchFilters, except?: string): string[] {
  const groups = filterGroups(filters);
  // Coins have no material or purity in the index; the explicit rule also covers a wrongly indexed coin
  const ornamentsOnly = Boolean(filters.metals?.length || filters.purities?.length);
  return [
    'is_visible = true',
    ...(ornamentsOnly ? ['is_coin = false'] : []),
    ...Object.entries(groups)
      .filter(([group]) => group !== except)
      .flatMap(([, conditions]) => conditions),
  ];
}
