import type { NextFunction, Request, Response } from 'express';
import type { ImageStorageService } from './image-storage.service';

/** Runs after the static folder: serves /uploads images that are in the bucket but not on this server's disk. */
export function serveStoredUploads(storage: ImageStorageService) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    try {
      const image = await storage.restore(req.path.slice(1));
      if (!image) return next();
      res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
      res.type(image.contentType).send(image.data);
    } catch {
      // Storage is unreachable: a short, uncached error, so the image comes back as soon as storage does
      res.setHeader('Cache-Control', 'no-store');
      res.status(503).end();
    }
  };
}
