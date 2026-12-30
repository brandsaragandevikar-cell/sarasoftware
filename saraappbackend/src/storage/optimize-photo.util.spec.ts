import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { optimizePhoto } from './optimize-photo.util';

const LIMIT = { width: 2000, height: 2000 };
/** Looks like a photo to the encoders: soft shapes with some grain. */
const picture = (width: number, height: number, sigma = 12) =>
  sharp({ create: { width, height, channels: 3, background: '#c90', noise: { type: 'gaussian', mean: 128, sigma } } }).blur(1.2);
const psnr = async (a: Buffer, b: Buffer) => {
  const [x, y] = await Promise.all([a, b].map((d) => sharp(d).removeAlpha().raw().toBuffer()));
  return 10 * Math.log10(255 ** 2 / (x.reduce((sum, v, i) => sum + (v - y[i]) ** 2, 0) / x.length));
};

/** Yes or no: a failing comparison of whole photos would print them for minutes. */
const untouched = (photo: { data: Buffer }, original: Buffer) => photo.data.equals(original);

describe('optimizePhoto', () => {
  let jpg: Buffer;
  let png: Buffer;
  beforeAll(async () => {
    [jpg, png] = await Promise.all([picture(900, 600).jpeg({ quality: 100 }).toBuffer(), picture(900, 600).png().toBuffer()]);
  });

  it('makes a smaller WebP of a JPG and a PNG, with the same size in pixels and no visible difference', async () => {
    for (const original of [jpg, png]) {
      const photo = await optimizePhoto(original, LIMIT);
      expect([photo.extension, photo.width, photo.height, (await sharp(photo.data).metadata()).format]).toEqual(['.webp', 900, 600, 'webp']);
      expect(photo.data.length).toBeLessThan(original.length * 0.9);
      expect(await psnr(original, photo.data)).toBeGreaterThan(38);
    }
  });

  it('leaves a JPG alone that is compressed already', async () => {
    const small = await picture(900, 600).jpeg({ quality: 40, mozjpeg: true }).toBuffer();
    const photo = await optimizePhoto(small, LIMIT);
    expect([untouched(photo, small), photo.extension, photo.width, photo.height]).toEqual([true, '.jpg', 900, 600]);
  });

  it('leaves a WebP alone', async () => {
    const webp = await picture(900, 600).webp({ quality: 100 }).toBuffer();
    const photo = await optimizePhoto(webp, LIMIT);
    expect([untouched(photo, webp), photo.extension, photo.width, photo.height]).toEqual([true, '.webp', 900, 600]);
  });

  it('makes a photo smaller that is over the limit, whatever its format', async () => {
    const [big, tall] = await Promise.all([picture(3000, 1500).webp().toBuffer(), picture(500, 2500).jpeg({ quality: 40 }).toBuffer()]);
    const size = async (original: Buffer, limit: { width: number; height?: number }) => {
      const { data, extension } = await optimizePhoto(original, limit);
      const { width, height } = await sharp(data).metadata();
      return [extension, width, height];
    };
    expect(await size(big, LIMIT)).toEqual(['.webp', 2000, 1000]);
    expect(await size(tall, LIMIT)).toEqual(['.webp', 400, 2000]);
    expect((await size(tall, { width: 2000 })).slice(1)).toEqual([500, 2500]);
  });

  it('turns a photo upright that a phone saved sideways, also when it is compressed already', async () => {
    const sideways = await picture(400, 200).withMetadata({ orientation: 6 }).jpeg({ quality: 30 }).toBuffer();
    const photo = await optimizePhoto(sideways, LIMIT);
    expect([photo.extension, photo.width, photo.height, (await sharp(photo.data).metadata()).orientation]).toEqual(['.webp', 200, 400, undefined]);
  });

  it('never keeps the place where a photo was taken', async () => {
    const taken = { IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '22/1 18/1 0/1' } };
    const [asJpg, asWebp] = await Promise.all([
      picture(400, 200).withExif(taken).jpeg({ quality: 30 }).toBuffer(),
      picture(400, 200).withExif(taken).webp({ quality: 30 }).toBuffer(),
    ]);
    for (const original of [asJpg, asWebp]) {
      expect(Boolean((await sharp(original).metadata()).exif)).toBe(true);
      const photo = await optimizePhoto(original, LIMIT);
      expect([photo.extension, Boolean((await sharp(photo.data).metadata()).exif)]).toEqual(['.webp', false]);
    }
  });

  it('leaves a compressed photo alone when its hidden data has no place', async () => {
    const small = await picture(900, 600).withExif({ IFD0: { Copyright: 'Sara' } }).jpeg({ quality: 40 }).toBuffer();
    expect(untouched(await optimizePhoto(small, LIMIT), small)).toBe(true);
  });

  it('keeps see-through parts of a PNG', async () => {
    const logo = await sharp({ create: { width: 300, height: 300, channels: 4, background: { r: 200, g: 0, b: 0, alpha: 0 } } }).png({ compressionLevel: 0 }).toBuffer();
    const photo = await optimizePhoto(logo, LIMIT);
    expect(photo.extension).toBe('.webp');
    expect((await sharp(photo.data).ensureAlpha().raw().toBuffer())[3]).toBe(0);
  });

  it('gives colours for print (CMYK) the colours of a screen', async () => {
    const print = await picture(400, 200).toColourspace('cmyk').jpeg({ quality: 10 }).toBuffer();
    expect((await sharp(print).metadata()).space).toBe('cmyk');
    expect((await sharp((await optimizePhoto(print, LIMIT)).data).metadata()).space).toBe('srgb');
  });

  it('refuses what is not a photo, and a file that breaks off', async () => {
    await expect(optimizePhoto(Buffer.from('<script>'), LIMIT)).rejects.toThrow();
    const webp = await picture(900, 600).webp({ quality: 100 }).toBuffer();
    await expect(optimizePhoto(webp.subarray(0, webp.length / 2), LIMIT)).rejects.toThrow();
  });
});
