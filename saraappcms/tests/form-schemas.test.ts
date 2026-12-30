import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { z } from 'zod';
import { balancePaymentSchema, collectionSchema, counterSchema, departmentSchema, supplierSchema, weightSchema } from '../src/utils/formSchemas.ts';

const ok = (schema: z.ZodType, value: unknown) => schema.safeParse(value).success;
const problems = (schema: z.ZodType, value: unknown) => schema.safeParse(value).error?.issues.map((i) => i.message);

describe('form rules', () => {
  it('collection: only the name is needed', () => {
    assert.ok(ok(collectionSchema, { name: 'Bridal', description: '', image_url: '' }));
    assert.deepEqual(problems(collectionSchema, { name: '', description: '', image_url: '' }), ['Please fill in the name']);
    assert.deepEqual(collectionSchema.parse({ name: ' Bridal ', description: ' a ', image_url: '' }), { name: ' Bridal ', description: ' a ', image_url: '' });
  });

  it('supplier: capitals in code and GSTIN, phone and GSTIN stay free text', () => {
    const supplier = { code: 'sup-9', name: 'A', contact_person: '', phone: 'office 12', gstin: 'abc', city: '' };
    assert.deepEqual(supplierSchema.parse(supplier), { ...supplier, code: 'SUP-9', gstin: 'ABC' });
    assert.deepEqual(problems(supplierSchema, { ...supplier, code: '', name: '' }), ['Please fill in the code', 'Please fill in the name']);
  });

  it('counter and department: branch, code and name are needed', () => {
    assert.deepEqual(counterSchema.parse({ branch_id: 'b', code: 'ctr-9', name: 'A' }), { branch_id: 'b', code: 'CTR-9', name: 'A' });
    const all = ['Please fill in the branch', 'Please fill in the code', 'Please fill in the name'];
    assert.deepEqual(problems(counterSchema, { branch_id: '', code: '', name: '' }), all);
    assert.deepEqual(departmentSchema.parse({ branch_id: 'b', type: 'AUDIT', code: 'd-9', name: 'A' }), { branch_id: 'b', type: 'AUDIT', code: 'D-9', name: 'A' });
    assert.deepEqual(problems(departmentSchema, { branch_id: '', type: 'PURCHASE', code: '', name: '' }), all);
  });

  it('balance payment: at least 1 rupee, at most the balance', () => {
    const schema = balancePaymentSchema(31906);
    assert.deepEqual(schema.parse({ amount: '31906', payment_mode: 'CASH' }), { amount: 31906, payment_mode: 'CASH' });
    for (const amount of ['', ' ', '0', '0.5', '-5', 'abc'])
      assert.deepEqual(problems(schema, { amount, payment_mode: 'CASH' }), ['Enter a valid positive amount'], amount);
    assert.deepEqual(problems(schema, { amount: '31907', payment_mode: 'CASH' }), ['The balance is ₹31,906']);
    for (const mode of ['CASH', 'UPI', 'CARD', 'BANK_TRANSFER']) assert.ok(ok(schema, { amount: '1', payment_mode: mode }), mode);
    assert.ok(!ok(schema, { amount: '1', payment_mode: 'CHEQUE' }));
  });

  it('weight: numbers of 0 or more, and a reason', () => {
    assert.deepEqual(weightSchema.parse({ net: '9.5', gross: '10', reason: ' scale ' }), { net: 9.5, gross: 10, reason: 'scale' });
    for (const net of ['', ' ', 'abc', '-1']) assert.deepEqual(problems(weightSchema, { net, gross: '10', reason: 'x' }), ['Enter a weight of 0 or more'], net);
    assert.deepEqual(problems(weightSchema, { net: '1', gross: '2', reason: '  ' }), ['Please write a reason']);
  });
});
