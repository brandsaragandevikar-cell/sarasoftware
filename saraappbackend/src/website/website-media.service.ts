import { BadRequestException, Injectable } from '@nestjs/common';
import sharp from 'sharp';
import { ImageStorageService } from '../storage/image-storage.service';

export const WEBSITE_UPLOAD_MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * Website images (banners, offers, gallery, blog covers): resized to at most 2000 px wide, converted
 * to WebP and saved through ImageStorageService.
 */
@Injectable()
export class WebsiteMediaService {
  constructor(private readonly imageStorage: ImageStorageService) {}

  async saveImage(file: Express.Multer.File | undefined): Promise<{ url: string; width?: number; height?: number }> {
    if (!file) throw new BadRequestException('No image file uploaded (field name: "file")');
    if (!ALLOWED_TYPES.includes(file.mimetype)) {
      throw new BadRequestException('Only JPG, PNG or WebP images are allowed');
    }
    if (file.size > WEBSITE_UPLOAD_MAX_BYTES) {
      throw new BadRequestException('Image is larger than 8 MB');
    }

    let image: { data: Buffer; info: sharp.OutputInfo };
    try {
      image = await sharp(file.buffer)
        .rotate()
        .resize({ width: 2000, withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer({ resolveWithObject: true });
    } catch {
      throw new BadRequestException('This file could not be read as an image');
    }
    const url = await this.imageStorage.save('website', file.originalname.toLowerCase(), image.data, '.webp');
    return { url, width: image.info.width, height: image.info.height };
  }
}
