import { BadRequestException } from '@nestjs/common';
import * as path from 'node:path';
import { optimizePhoto } from './optimize-photo.util';

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'];

/** Product photos: at most 2000 x 2000, see optimizePhoto. An image that cannot be read is kept as it was uploaded; other files are refused. */
export async function optimizeProductImage(name: string, data: Buffer): Promise<{ data: Buffer; extension: string }> {
  try {
    const photo = await optimizePhoto(data, { width: 2000, height: 2000 });
    return { data: photo.data, extension: photo.extension };
  } catch {
    const extension = path.extname(name).toLowerCase();
    if (!IMAGE_EXTENSIONS.includes(extension)) throw new BadRequestException(`${name} is not a JPG, PNG, WebP, GIF or AVIF image`);
    return { data, extension };
  }
}
