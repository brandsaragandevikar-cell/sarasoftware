import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WebsiteMediaService } from './website-media.service';

const upload = (buffer: Buffer, mimetype: string, originalname: string) => ({ buffer, mimetype, originalname, size: buffer.length }) as Express.Multer.File;
const picture = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: '#c90', noise: { type: 'gaussian', mean: 128, sigma: 12 } } });

describe('WebsiteMediaService', () => {
  const save = vi.fn(async (folder: string, name: string, _data: Buffer, extension: string) => `/uploads/${folder}/${name}${extension}`);
  const service = new WebsiteMediaService({ save } as never);
  beforeEach(() => save.mockClear());

  it('saves a JPG as WebP and tells its size', async () => {
    const jpg = await picture(2400, 1200).jpeg({ quality: 100 }).toBuffer();
    expect(await service.saveImage(upload(jpg, 'image/jpeg', 'Hero.JPG'))).toEqual({ url: '/uploads/website/hero.jpg.webp', width: 2000, height: 1000 });
  });

  it('saves a WebP exactly as it came', async () => {
    const webp = await picture(800, 400).webp().toBuffer();
    expect(await service.saveImage(upload(webp, 'image/webp', 'a.webp'))).toMatchObject({ width: 800, height: 400 });
    expect(save.mock.calls[0][2].equals(webp)).toBe(true);
  });

  it('keeps the height of a long picture, so that its text stays readable', async () => {
    const long = await picture(600, 3000).png().toBuffer();
    expect(await service.saveImage(upload(long, 'image/png', 'steps.png'))).toMatchObject({ width: 600, height: 3000 });
  });

  it('refuses a file that only looks like a photo', async () => {
    await expect(service.saveImage(upload(Buffer.from('<script>'), 'image/jpeg', 'a.jpg'))).rejects.toBeInstanceOf(BadRequestException);
    expect(save).not.toHaveBeenCalled();
  });
});
