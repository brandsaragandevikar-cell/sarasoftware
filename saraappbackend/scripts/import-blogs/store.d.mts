export interface Services {
  content: { list(resource: string): Promise<any[]>; create(resource: string, body: unknown): Promise<any> };
  media: { saveImage(file: any): Promise<{ url: string; width?: number; height?: number }> };
}
export function storeArticles(services: Services, data: any, readPhoto: (name: string) => Promise<Buffer>, log?: (line: string) => void): Promise<{ articles: number; categories: number; photos: number; skipped: number }>;
