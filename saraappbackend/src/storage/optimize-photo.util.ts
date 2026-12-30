import sharp from 'sharp';

/** Formats that may stay as they were uploaded. */
const AS_IT_IS: Partial<Record<string, string>> = { jpeg: '.jpg', png: '.png', webp: '.webp' };
/** A photo that WebP makes less than 10% smaller is compressed already. */
const WORTH_IT = 0.9;

export interface OptimizedPhoto {
  data: Buffer;
  extension: string;
  width: number;
  height: number;
}

/** Hidden data of a camera can hold the place where the photo was taken; everybody could read it on the website. */
function hasLocation({ exif, xmp }: sharp.Metadata): boolean {
  if (xmp?.includes('GPSL')) return true;
  if (!exif) return false;
  try {
    const tiff = exif.subarray(exif.toString('latin1', 0, 4) === 'Exif' ? 6 : 0);
    const little = tiff.toString('latin1', 0, 2) === 'II';
    const short = (at: number) => (little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at));
    const list = little ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
    for (let i = 0; i < short(list); i++) if (short(list + 2 + i * 12) === 0x8825) return true;
    return false;
  } catch {
    return true; // Not readable, so not known to be safe
  }
}

/**
 * Every uploaded photo goes through here: it becomes a WebP without visible loss, upright and without hidden data,
 * and at most as large as `limit`. A photo that is compressed already stays exactly as it is, because saving it
 * again would only cost quality. Throws when the file is not a readable photo.
 */
export async function optimizePhoto(original: Buffer, limit: { width: number; height?: number }): Promise<OptimizedPhoto> {
  const photo = sharp(original);
  const meta = await photo.metadata();
  const extension = AS_IT_IS[meta.format];
  const mayStay =
    extension !== undefined &&
    meta.width <= limit.width &&
    meta.height <= (limit.height ?? Infinity) &&
    (meta.orientation ?? 1) === 1 &&
    meta.space !== 'cmyk' && // Colours for print look wrong on some screens
    !hasLocation(meta);
  const asItIs = () => ({ data: original, extension: extension!, width: meta.width, height: meta.height });

  if (mayStay && meta.format === 'webp') return asItIs();
  const { data, info } = await photo
    .rotate()
    .resize({ ...limit, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 90, smartSubsample: true })
    .toBuffer({ resolveWithObject: true });
  if (mayStay && data.length > original.length * WORTH_IT) return asItIs();
  return { data, extension: '.webp', width: info.width, height: info.height };
}
