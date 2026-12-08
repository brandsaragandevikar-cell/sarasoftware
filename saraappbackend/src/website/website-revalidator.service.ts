import { Injectable, Logger } from '@nestjs/common';

/**
 * Tells the public website to refresh its cached pages after content changes in the CMS.
 * Configure on the backend:
 *   WEBSITE_URL=https://sara-website-nns2.onrender.com
 *   WEBSITE_REVALIDATE_SECRET=<same value as REVALIDATE_SECRET on the website>
 * Without them, the website still picks up changes within its cache time (about 5 minutes).
 */
@Injectable()
export class WebsiteRevalidator {
  private readonly logger = new Logger(WebsiteRevalidator.name);
  private timer: NodeJS.Timeout | null = null;
  private pendingTags = new Set<string>();

  /** Debounced: several quick edits trigger one refresh. Never throws. */
  refresh(tags: string[] = ['website']): Promise<void> {
    const url = process.env.WEBSITE_URL;
    const secret = process.env.WEBSITE_REVALIDATE_SECRET;
    if (!url || !secret) return Promise.resolve();
    tags.forEach((t) => this.pendingTags.add(t));
    if (this.timer) clearTimeout(this.timer);
    return new Promise((resolve) => {
      this.timer = setTimeout(() => {
        const body = JSON.stringify({ tags: [...this.pendingTags] });
        this.pendingTags.clear();
        this.timer = null;
        fetch(`${url.replace(/\/+$/, '')}/api/revalidate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-revalidate-secret': secret },
          body,
          signal: AbortSignal.timeout(8000),
        })
          .then((res) => {
            if (!res.ok) this.logger.warn(`Website refresh returned ${res.status}`);
          })
          .catch((err: unknown) => this.logger.warn(`Website refresh failed: ${err instanceof Error ? err.message : String(err)}`))
          .finally(() => resolve());
      }, 1500);
    });
  }
}
