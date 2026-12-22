/** The saved values of a product that the bulk edit popup can change. */
export interface BulkEditProduct {
  category_id?: string | null;
  collection_id?: string | null;
  on_website_app?: boolean;
  sold_out_display?: string | null;
}

/** The popup's dropdown values. '' means "No Change", CLEAR means "no value". */
export interface BulkEditForm {
  category: string;
  collection: string;
  website: string;
  soldOut: string;
}

const shared = (values: string[]) => (new Set(values).size === 1 ? values[0] : '');

/** What is saved now: the value that every selected product has, or '' when they differ. */
export function savedBulkValues(products: BulkEditProduct[]): BulkEditForm {
  return {
    category: shared(products.map((p) => p.category_id ?? '')),
    collection: shared(products.map((p) => p.collection_id ?? '')),
    website: shared(products.map((p) => (p.on_website_app ? 'SHOW' : 'HIDE'))),
    soldOut: shared(products.map((p) => p.sold_out_display ?? 'CLEAR')),
  };
}

/** Only what the admin changed: `product` goes to bulk-update, `listing` to website-listing. */
export function bulkEditChanges(form: BulkEditForm, saved: BulkEditForm) {
  const changed = (field: keyof BulkEditForm) => form[field] !== '' && form[field] !== saved[field];
  const value = (choice: string) => (choice === 'CLEAR' ? null : choice);
  return {
    product: {
      ...(changed('category') && { category_id: value(form.category) }),
      ...(changed('collection') && { collection_id: value(form.collection) }),
    },
    listing: {
      ...(changed('website') && { on_website_app: form.website === 'SHOW' }),
      ...(changed('soldOut') && { sold_out_display: value(form.soldOut) }),
    },
  };
}
