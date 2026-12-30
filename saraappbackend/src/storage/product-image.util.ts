import { BadRequestException } from '@nestjs/common';
import * as path from 'node:path';
import sharp from 'sharp';

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'];

/** Product photos: at most 1600 x 1600, JPEG. An image sharp cannot read is kept as it was uploaded; other files are refused. */
export async function optimizeProductImage(name: string, data: Buffer): Promise<{ data: Buffer; extension: string }> {
  try {
    const optimized = await sharp(data)
      .rotate() // upright, as the phone marked it; the mark itself is lost in the new file
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();
    return { data: optimized, extension: '.jpg' };
  } catch {
    const extension = path.extname(name).toLowerCase();
    if (!IMAGE_EXTENSIONS.includes(extension)) throw new BadRequestException(`${name} is not a JPG, PNG, WebP, GIF or AVIF image`);
    return { data, extension };
  }
}
