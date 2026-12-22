import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CreateProductDto } from './create-product.dto';

/** The same rules as the ValidationPipe in main.ts */
const refused = async (extra: object) =>
  (await validate(plainToInstance(CreateProductDto, { sku: 'A-1', name: 'Ring', ...extra }), { whitelist: true, forbidNonWhitelisted: true })).map((e) => e.property);

describe('system_photos', () => {
  it('accepts a list of photo links, also an empty one', async () => {
    expect(await refused({ system_photos: ['/uploads/products/a.jpg', '/uploads/products/b.jpg'] })).toEqual([]);
    expect(await refused({ system_photos: [] })).toEqual([]);
  });

  it('refuses anything else', async () => {
    expect(await refused({ system_photos: '/uploads/products/a.jpg' })).toEqual(['system_photos']);
    expect(await refused({ system_photos: [{ image_url: '/uploads/products/a.jpg' }] })).toEqual(['system_photos']);
  });
});
