import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { GetObjectCommand, ListObjectsV2Command, NoSuchKey, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { createHash, randomBytes } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';

export type ImageFolder = 'products' | 'website';
export type StorageState = 'ok' | 'off' | 'error';

const CONTENT_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
};
/** products/abc-1.jpg or website/hero.webp: one folder, a plain image file name, nothing else. */
const KEY = /^(products|website)\/[a-zA-Z0-9_][a-zA-Z0-9._-]*\.(jpe?g|png|webp|gif|avif)$/i;
const STATUS_CACHE_MS = 10 * 60_000;

/**
 * Saves uploaded images in an S3-compatible bucket (Supabase Storage now, Cloudflare R2 later) with the
 * server's public/uploads folder as a cache. The database keeps "/uploads/..." links, so changing the
 * storage provider only means copying the bucket and changing the STORAGE_* variables.
 *
 * Without STORAGE_* variables images are saved in public/uploads only, which Render empties on redeploy.
 */
@Injectable()
export class ImageStorageService {
  private readonly logger = new Logger(ImageStorageService.name);
  private readonly root = path.join(process.cwd(), 'public', 'uploads');
  private readonly bucket = process.env.STORAGE_BUCKET || '';
  private readonly client = this.createClient();
  /** Only set by "npm run localhost": photos that this PC does not have are read from the live server. */
  private readonly sourceUrl = (process.env.UPLOADS_SOURCE_URL || '').replace(/\/+$/, '');
  private lastStatus: { state: StorageState; at: number } | null = null;

  private createClient(): S3Client | null {
    const { STORAGE_ENDPOINT, STORAGE_REGION, STORAGE_ACCESS_KEY_ID, STORAGE_SECRET_ACCESS_KEY } = process.env;
    const values = [STORAGE_ENDPOINT, this.bucket, STORAGE_ACCESS_KEY_ID, STORAGE_SECRET_ACCESS_KEY];
    if (values.every((v) => !v)) return null;
    if (!STORAGE_ENDPOINT || !this.bucket || !STORAGE_ACCESS_KEY_ID || !STORAGE_SECRET_ACCESS_KEY) {
      this.logger.error('Image storage is OFF: set all of STORAGE_ENDPOINT, STORAGE_BUCKET, STORAGE_ACCESS_KEY_ID and STORAGE_SECRET_ACCESS_KEY');
      return null;
    }
    return new S3Client({
      endpoint: STORAGE_ENDPOINT,
      region: STORAGE_REGION || 'auto',
      forcePathStyle: true,
      credentials: { accessKeyId: STORAGE_ACCESS_KEY_ID, secretAccessKey: STORAGE_SECRET_ACCESS_KEY },
      // Supabase and R2 do not support the SDK's newer default checksums on every call
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }

  /**
   * Stores an image and returns its "/uploads/..." link. The name ends in a hash of the content: a changed
   * image gets a new link (browsers cache images for 30 days) and the same image is never stored twice.
   */
  async save(folder: ImageFolder, originalName: string, data: Buffer, extension: string): Promise<string> {
    const base = path.parse(originalName).name.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'image';
    const hash = createHash('sha256').update(data).digest('hex').slice(0, 10);
    const key = `${folder}/${base}-${hash}${extension.toLowerCase()}`;

    if (this.client) {
      try {
        await this.client.send(
          new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: data, ContentType: CONTENT_TYPES[extension.toLowerCase()] }),
        );
      } catch (err) {
        this.logger.error(`Could not store ${key}: ${err instanceof Error ? err.message : String(err)}`);
        throw new ServiceUnavailableException('The image could not be saved to image storage. Please try again.');
      }
    }
    await this.writeLocal(key, data);
    return `/uploads/${key}`;
  }

  /** Image missing on this server's disk: get it from the bucket and keep a local copy. Null = not found. */
  async restore(key: string): Promise<{ data: Buffer; contentType: string } | null> {
    if (!KEY.test(key)) return null;
    if (!this.client) return this.sourceUrl ? this.readFromSource(key) : null;
    let data: Buffer;
    try {
      const object = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      if (!object.Body) return null;
      data = Buffer.from(await object.Body.transformToByteArray());
    } catch (err) {
      if (err instanceof NoSuchKey || (err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return null;
      throw err;
    }
    await this.writeLocal(key, data).catch((err: unknown) => this.logger.warn(`Could not cache ${key}: ${String(err)}`));
    return { data, contentType: CONTENT_TYPES[path.extname(key).toLowerCase()] };
  }

  /** Not kept on disk: public/uploads is part of the project, and the photos would show up as changes in git. */
  private async readFromSource(key: string) {
    // The free live server sleeps when nobody uses it and needs about a minute to wake up
    const res = await fetch(`${this.sourceUrl}/uploads/${key}`, { signal: AbortSignal.timeout(90_000) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`The live server returned ${res.status} for ${key}`);
    return { data: Buffer.from(await res.arrayBuffer()), contentType: CONTENT_TYPES[path.extname(key).toLowerCase()] };
  }

  /** Checks the bucket (at most every 10 minutes). The daily check also keeps a free Supabase project active. */
  async status(): Promise<StorageState> {
    if (!this.client) return 'off';
    if (this.lastStatus && Date.now() - this.lastStatus.at < STATUS_CACHE_MS) return this.lastStatus.state;
    let state: StorageState = 'ok';
    try {
      await this.client.send(new ListObjectsV2Command({ Bucket: this.bucket, MaxKeys: 1 }));
    } catch (err) {
      state = 'error';
      this.logger.error(`Image storage check failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    this.lastStatus = { state, at: Date.now() };
    return state;
  }

  /** Written under a temporary name first, so a half-written image is never served. */
  private async writeLocal(key: string, data: Buffer) {
    const file = path.join(this.root, key);
    const temp = `${file}.${randomBytes(4).toString('hex')}.tmp`;
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(temp, data);
    await fs.rename(temp, file);
  }
}
