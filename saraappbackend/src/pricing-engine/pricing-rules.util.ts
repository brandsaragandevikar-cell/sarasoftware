import type { DiscountCandidate, MakingCharge } from './price-kernel';

export interface ActivePricingRule {
  id: string;
  type: 'MAKING' | 'DISCOUNT' | 'GST';
  method: 'PERCENT' | 'PER_GRAM' | 'FIXED';
  value: number;
  discount_on: 'MAKING' | 'TOTAL' | null;
  product_id: string | null;
  category_id: string | null;
  material: string | null;
  purity: string | null;
  branch_id: string | null;
  starts_at: Date;
  ends_at: Date | null;
}

export interface RuleScope {
  product_id?: string | null;
  category_id?: string | null;
  material?: string | null;
  purity?: string | null;
  branch_id?: string | null;
}

const upper = (v?: string | null) => (v || '').trim().toUpperCase();

/** The category and its parents, nearest first. */
export function categoryPath(categoryId: string | null | undefined, parents: Map<string, string | null>): string[] {
  const path: string[] = [];
  for (let id = categoryId; id && !path.includes(id); id = parents.get(id)) path.push(id);
  return path;
}

/**
 * Rules that apply to this item now, most specific first:
 * product, then category (nearest first), then purity, then metal, then everything. At the same level a branch rule wins.
 */
export function matchingRules(
  rules: ActivePricingRule[],
  type: ActivePricingRule['type'],
  scope: RuleScope,
  parents: Map<string, string | null>,
  at = new Date(),
): ActivePricingRule[] {
  const path = categoryPath(scope.category_id, parents);
  const rank = (r: ActivePricingRule) => [
    r.product_id ? 1 : 0,
    r.category_id ? path.length - path.indexOf(r.category_id) : 0,
    r.purity ? 1 : 0,
    r.material ? 1 : 0,
    r.branch_id ? 1 : 0,
    r.starts_at.getTime(),
  ];
  return rules
    .filter(
      (r) =>
        r.type === type &&
        r.starts_at <= at &&
        (!r.ends_at || r.ends_at > at) &&
        (!r.product_id || r.product_id === scope.product_id) &&
        (!r.category_id || path.includes(r.category_id)) &&
        (!r.material || upper(r.material) === upper(scope.material)) &&
        (!r.purity || upper(r.purity) === upper(scope.purity)) &&
        (!r.branch_id || r.branch_id === scope.branch_id),
    )
    .map((rule) => ({ rule, rank: rank(rule) }))
    .sort((a, b) => {
      const i = a.rank.findIndex((v, n) => v !== b.rank[n]);
      return i === -1 ? 0 : b.rank[i] - a.rank[i];
    })
    .map((x) => x.rule);
}

export function makingFromRule(rule: ActivePricingRule): MakingCharge {
  if (rule.method === 'PERCENT') return { percent: rule.value };
  return rule.method === 'PER_GRAM' ? { per_gram: rule.value } : { fixed: rule.value };
}

export function discountFromRule(rule: ActivePricingRule): DiscountCandidate {
  return { rule_id: rule.id, on: rule.discount_on ?? 'TOTAL', method: rule.method, value: rule.value };
}
