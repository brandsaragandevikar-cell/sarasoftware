import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { Request } from 'express';

const LIMIT = 120;
const WINDOW_MS = 60_000;

/**
 * 120 searches a minute per visitor. The website server (which has its own limit per customer) sends the
 * shared x-website-key and is not counted, because all its customers arrive from one address.
 */
@Injectable()
export class SearchRateLimitGuard implements CanActivate {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const key = process.env.WEBSITE_API_KEY;
    if (key && req.headers['x-website-key'] === key) return true;

    const header = (name: string) => {
      const value = req.headers[name];
      return (Array.isArray(value) ? value[0] : value)?.split(',')[0].trim();
    };
    const ip = header('cf-connecting-ip') || header('x-forwarded-for') || req.ip || 'unknown';
    const now = Date.now();
    const entry = this.hits.get(ip);
    if (!entry || entry.resetAt <= now) {
      if (this.hits.size > 5000) for (const [k, v] of this.hits) if (v.resetAt <= now) this.hits.delete(k);
      this.hits.set(ip, { count: 1, resetAt: now + WINDOW_MS });
      return true;
    }
    if (++entry.count > LIMIT) {
      throw new HttpException('Too many searches. Please wait a minute and try again.', HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
