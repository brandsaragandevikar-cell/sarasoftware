import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { productsExcelName, productsExcelRequest } from '../src/utils/productExcel.ts';

describe('the products Excel of the Download button', () => {
  it('asks the server for the chosen products', () => {
    const { path, init } = productsExcelRequest(['p1', 'p2'], 'token-1');
    assert.equal(path, '/admin/products/import/export');
    assert.equal(init.method, 'POST');
    assert.deepEqual(JSON.parse(String(init.body)), { product_ids: ['p1', 'p2'] });
    assert.deepEqual(init.headers, { 'Content-Type': 'application/json', Authorization: 'Bearer token-1' });
  });

  it('names the file with the day', () => {
    assert.equal(productsExcelName(new Date('2026-12-23T06:00:00Z')), 'products-2026-12-23.xlsx');
  });
});
