export interface Photo { src: string; alt: string }
export interface Converted { html: string; photos: Photo[]; links: string[] }
export interface ConvertOptions {
  title?: string;
  /** New target of a link; null keeps only the words */
  link?: (href: string) => string | null;
  /** Texts of the result to correct by hand */
  replace?: [string, string][];
  /** Heading or line -> its level (2-4), 0 = normal paragraph, null = leave out */
  levels?: Record<string, number | null>;
  /** All headings on level 2 */
  flat?: boolean;
  /** Numbered lists become normal text */
  noNumbers?: boolean;
}
export function postContent(page: string): string;
export function convert(html: string, options?: ConvertOptions): Converted;
export function plainTitle(title: string): string;
