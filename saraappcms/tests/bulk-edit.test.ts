import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { bulkEditChanges, savedBulkValues } from '../src/utils/bulkEdit.ts';

const shown = { category_id: 'c1', collection_id: null, on_website_app: true, sold_out_display: null };
const removed = { ...shown, on_website_app: false };

describe('savedBulkValues', () => {
  it('shows a saved "Remove from website and app" when the popup is opened again', () => {
    assert.equal(savedBulkValues([removed, removed]).website, 'HIDE');
    assert.equal(savedBulkValues([shown, shown]).website, 'SHOW');
  });
  it('shows the saved category and sold-out rule', () => {
    const saved = savedBulkValues([{ ...shown, sold_out_display: 'HIDE' }, { ...shown, sold_out_display: 'HIDE' }]);
    assert.deepEqual(saved, { category: 'c1', collection: '', website: 'SHOW', soldOut: 'HIDE' });
    assert.equal(savedBulkValues([shown]).soldOut, 'CLEAR');
  });
  it('is "No Change" where the selected products differ', () => {
    assert.equal(savedBulkValues([shown, removed]).website, '');
    assert.equal(savedBulkValues([shown, { ...shown, category_id: 'c2' }]).category, '');
  });
});

describe('bulkEditChanges', () => {
  it('sends nothing when nothing was changed', () => {
    const saved = savedBulkValues([removed]);
    assert.deepEqual(bulkEditChanges(saved, saved), { product: {}, listing: {} });
  });
  it('sends only the changed values', () => {
    const saved = savedBulkValues([shown, shown]);
    assert.deepEqual(bulkEditChanges({ ...saved, website: 'HIDE' }, saved), { product: {}, listing: { on_website_app: false } });
    assert.deepEqual(bulkEditChanges({ ...saved, category: 'CLEAR', soldOut: 'HIDE' }, saved), { product: { category_id: null }, listing: { sold_out_display: 'HIDE' } });
  });
  it('sends the choice for a mixed selection, and nothing for "No Change"', () => {
    const saved = savedBulkValues([shown, removed]);
    assert.deepEqual(bulkEditChanges({ ...saved, website: 'SHOW' }, saved).listing, { on_website_app: true });
    assert.deepEqual(bulkEditChanges(saved, saved).listing, {});
  });
});
