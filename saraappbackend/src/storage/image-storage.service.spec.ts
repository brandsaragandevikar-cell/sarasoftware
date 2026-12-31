import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import * as fs from 'node:fs';
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import * as os from 'node:os';
import * as path from 'node:path';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ImageStorageService } from './image-storage.service';
import { optimizeProductImage } from './product-image.util';

/** A tiny S3-like server, so the real client and its requests are tested. */
describe('ImageStorageService', () => {
  const bucket = new Map<string, { data: Buffer; type?: string }>();
  let server: http.Server;
  let failing = false;
  let requests = 0;
  let dir: string;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      requests++;
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        const key = (req.url ?? '').split('?')[0].replace('/s3/sara-images/', '');
        if (failing) return res.writeHead(403).end();
        if (req.method === 'PUT') {
          bucket.set(key, { data: Buffer.concat(chunks), type: req.headers['content-type'] });
          return res.writeHead(200, { ETag: '"x"' }).end();
        }
        if ((req.url ?? '').includes('list-type=2')) return res.writeHead(200, { 'Content-Type': 'application/xml' }).end('<ListBucketResult></ListBucketResult>');
        const found = bucket.get(key);
        if (!found) return res.writeHead(404, { 'Content-Type': 'application/xml' }).end('<Error><Code>NoSuchKey</Code></Error>');
        return res.writeHead(200).end(found.data);
      });
    });
    await new Promise<void>((resolve) => server.listen(0, resolve));
  });
  afterAll(() => server.close());

  beforeEach(() => {
    bucket.clear();
    failing = false;
    requests = 0;
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sara-'));
    vi.spyOn(process, 'cwd').mockReturnValue(dir);
    vi.stubEnv('STORAGE_ENDPOINT', `http://localhost:${(server.address() as AddressInfo).port}/s3`);
    vi.stubEnv('STORAGE_REGION', 'ap-south-1');
    vi.stubEnv('STORAGE_BUCKET', 'sara-images');
    vi.stubEnv('STORAGE_ACCESS_KEY_ID', 'id');
    vi.stubEnv('STORAGE_SECRET_ACCESS_KEY', 'secret');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const local = (url: string) => path.join(dir, 'public', url);

  it('saves to the bucket and on the server, and keeps a relative link', async () => {
    const url = await new ImageStorageService().save('products', 'GBG 8829&A.JPG', Buffer.from('one'), '.jpg');
    expect(url).toMatch(/^\/uploads\/products\/GBG-8829-A-[0-9a-f]{10}\.jpg$/);
    expect(bucket.get(url.replace('/uploads/', ''))).toEqual({ data: Buffer.from('one'), type: 'image/jpeg' });
    expect(fs.readFileSync(local(url), 'utf8')).toBe('one');
  });

  it('gives a changed image a new link and the same image the same link', async () => {
    const s = new ImageStorageService();
    const first = await s.save('products', 'a.jpg', Buffer.from('one'), '.jpg');
    expect(await s.save('products', 'a.jpg', Buffer.from('one'), '.jpg')).toBe(first);
    expect(await s.save('products', 'a.jpg', Buffer.from('two'), '.jpg')).not.toBe(first);
  });

  it('brings an image back after the server disk was emptied', async () => {
    const s = new ImageStorageService();
    const url = await s.save('website', 'hero.png', Buffer.from('banner'), '.webp');
    fs.rmSync(path.join(dir, 'public'), { recursive: true });
    expect(await s.restore(url.replace('/uploads/', ''))).toEqual({ data: Buffer.from('banner'), contentType: 'image/webp' });
    expect(fs.readFileSync(local(url), 'utf8')).toBe('banner');
  });

  it('returns null for missing images and never asks storage for unsafe names', async () => {
    const s = new ImageStorageService();
    expect(await s.restore('products/none.jpg')).toBeNull();
    requests = 0;
    for (const key of ['../.env', 'products/../../.env', 'products/a/b.jpg', 'other/a.jpg', 'products/.env', 'products/%2e%2e%2fa.jpg', 'products/a.html']) {
      expect(await s.restore(key)).toBeNull();
    }
    expect(requests).toBe(0);
  });

  it('reports a failed upload instead of losing the image later', async () => {
    failing = true;
    const s = new ImageStorageService();
    await expect(s.save('products', 'a.jpg', Buffer.from('one'), '.jpg')).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(s.restore('products/a.jpg')).rejects.toBeDefined();
    expect(await s.status()).toBe('error');
  });

  it('asks the bucket for its status at most once in 10 minutes', async () => {
    const s = new ImageStorageService();
    expect([await s.status(), await s.status()]).toEqual(['ok', 'ok']);
    expect(requests).toBe(1);
  });

  it('reads photos from the live server on localhost, without keeping them in the project folder', async () => {
    for (const k of ['ENDPOINT', 'BUCKET', 'ACCESS_KEY_ID', 'SECRET_ACCESS_KEY']) vi.stubEnv(`STORAGE_${k}`, '');
    vi.stubEnv('UPLOADS_SOURCE_URL', 'https://live.example/');
    const ask = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('ring')).mockResolvedValueOnce(new Response(null, { status: 404 }));
    const s = new ImageStorageService();
    expect(await s.restore('products/a.webp')).toEqual({ data: Buffer.from('ring'), contentType: 'image/webp' });
    expect(ask.mock.calls[0][0]).toBe('https://live.example/uploads/products/a.webp');
    expect(fs.existsSync(local('/uploads/products/a.webp'))).toBe(false);
    expect(await s.restore('products/none.webp')).toBeNull();
    expect(await s.restore('../.env')).toBeNull();
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('works without storage settings, on the server disk only', async () => {
    for (const k of ['ENDPOINT', 'BUCKET', 'ACCESS_KEY_ID', 'SECRET_ACCESS_KEY']) vi.stubEnv(`STORAGE_${k}`, '');
    const s = new ImageStorageService();
    const url = await s.save('products', 'a.jpg', Buffer.from('one'), '.jpg');
    expect(fs.existsSync(local(url))).toBe(true);
    expect([await s.status(), await s.restore('products/a.jpg'), requests]).toEqual(['off', null, 0]);
  });
});

describe('optimizeProductImage', () => {
  it('makes a WebP of at most 2000 px', async () => {
    const png = await sharp({ create: { width: 3000, height: 2250, channels: 3, background: '#662d91' } }).png().toBuffer();
    const { data, extension } = await optimizeProductImage('ring.png', png);
    expect(extension).toBe('.webp');
    expect(await sharp(data).metadata()).toMatchObject({ format: 'webp', width: 2000, height: 1500 });
  });
  it('turns a photo upright that a phone saved sideways', async () => {
    // Lying on its side: red left, blue right. Mark 6 means "turn a quarter to the right", so red must be on top
    const half = (background: string) => sharp({ create: { width: 200, height: 200, channels: 3, background } }).png().toBuffer();
    const sideways = await sharp({ create: { width: 400, height: 200, channels: 3, background: '#fff' } })
      .composite([{ input: await half('#f00'), left: 0, top: 0 }, { input: await half('#00f'), left: 200, top: 0 }])
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();

    const { data } = await optimizeProductImage('phone.jpg', sideways);

    expect(await sharp(data).metadata()).toMatchObject({ width: 200, height: 400 });
    const [red, , blue] = await sharp(data).extract({ left: 90, top: 50, width: 1, height: 1 }).raw().toBuffer();
    expect(red).toBeGreaterThan(200);
    expect(blue).toBeLessThan(50);
  });
  it('keeps a photo that cannot be read as it came', async () => {
    const broken = Buffer.from('not readable');
    expect(await optimizeProductImage('ring.JPG', broken)).toEqual({ data: broken, extension: '.jpg' });
  });
  it('refuses files that are not images', async () => {
    await expect(optimizeProductImage('page.html', Buffer.from('<script>'))).rejects.toBeInstanceOf(BadRequestException);
  });
});
