import { BadRequestException, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import sharp from 'sharp';

export const WEBSITE_UPLOAD_MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * Stores website images (banners, offers, gallery, blog covers) under public/uploads/website,
 * resized to at most 2000 px wide and converted to WebP. Files get random names so uploads
 * never overwrite each other.
 *
 * NOTE: on Render's free plan the server disk is temporary (files are lost on redeploy).
 * Attach a Render disk at /opt/render/project/src/saraappbackend/public, or paste image URLs
 * from a CDN / storage bucket instead of uploading.
 */
@Injectable()
export class WebsiteMediaService {
  async saveImage(file: Express.Multer.File | undefined): Promise<{ url: string; width?: number; height?: number }> {
    if (!file) throw new BadRequestException('No image file uploaded (field name: "file")');
    if (!ALLOWED_TYPES.includes(file.mimetype)) {
      throw new BadRequestException('Only JPG, PNG or WebP images are allowed');
    }
    if (file.size > WEBSITE_UPLOAD_MAX_BYTES) {
      throw new BadRequestException('Image is larger than 8 MB');
    }

    const dir = path.join(process.cwd(), 'public', 'uploads', 'website');
    fs.mkdirSync(dir, { recursive: true });
    const base = path.parse(file.originalname).name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'image';
    const filename = `${base}-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}.webp`;

    try {
      const info = await sharp(file.buffer)
        .rotate()
        .resize({ width: 2000, withoutEnlargement: true })
        .webp({ quality: 82 })
        .toFile(path.join(dir, filename));
      return { url: `/uploads/website/${filename}`, width: info.width, height: info.height };
    } catch {
      throw new BadRequestException('This file could not be read as an image');
    }
  }
}
