import Image from 'next/image';
import { Images, PlayCircle } from 'lucide-react';
import { getGallery } from '@/lib/api/website';
import { pageMetadata } from '@/lib/seo/metadata';
import { Container, PageHeader } from '@/components/layout/primitives';
import { ButtonLink, EmptyState } from '@/components/ui';

export const revalidate = 300;

export const metadata = pageMetadata({
  title: 'Gallery',
  description: 'Photos and videos from SARA Gandevikar Jewellers showrooms, events and our jewellery collections in Vadodara.',
  path: '/gallery',
});

type Props = { searchParams: Promise<{ category?: string }> };

export default async function GalleryPage({ searchParams }: Props) {
  const [items, { category }] = await Promise.all([getGallery(), searchParams]);
  const categories = [...new Set(items.map((i) => i.category).filter(Boolean))] as string[];
  const shown = category ? items.filter((i) => i.category?.toLowerCase() === category.toLowerCase()) : items;

  return (
    <>
      <PageHeader title="Gallery" description="Moments from our showrooms and the jewellery our customers love." crumbs={[{ name: 'Gallery' }]} />
      <Container className="section-y">
        {categories.length > 1 && (
          <nav aria-label="Filter gallery" className="mb-6 flex flex-wrap gap-2 text-sm">
            <ButtonLink href="/gallery" size="sm" variant={!category ? 'primary' : 'outline'}>
              All
            </ButtonLink>
            {categories.map((c) => (
              <ButtonLink key={c} href={`/gallery?category=${encodeURIComponent(c)}`} size="sm" variant={category?.toLowerCase() === c.toLowerCase() ? 'primary' : 'outline'}>
                {c}
              </ButtonLink>
            ))}
          </nav>
        )}
        {shown.length === 0 ? (
          <EmptyState icon={<Images className="h-10 w-10" aria-hidden />} title="Photos coming soon" description="Visit our showrooms to see our jewellery in person." action={<ButtonLink href="/stores">Find a Showroom</ButtonLink>} />
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {shown.map((item) => {
              const media = (
                <>
                  <Image src={item.image} alt={item.title ?? 'SARA Gandevikar Jewellers'} fill sizes="(min-width:1024px) 25vw, (min-width:768px) 33vw, 50vw" className="object-cover transition-transform duration-500 group-hover:scale-105" />
                  {item.videoUrl && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/20 text-white">
                      <PlayCircle className="h-12 w-12" aria-hidden />
                    </span>
                  )}
                </>
              );
              return (
                <li key={item.id}>
                  <figure>
                    {item.videoUrl ? (
                      <a href={item.videoUrl} target="_blank" rel="noopener noreferrer" aria-label={`Watch video: ${item.title ?? 'video'}`} className="group relative block aspect-square overflow-hidden rounded-lg bg-muted">
                        {media}
                      </a>
                    ) : (
                      <div className="group relative aspect-square overflow-hidden rounded-lg bg-muted">{media}</div>
                    )}
                    {item.title && <figcaption className="mt-2 text-sm text-ink-soft">{item.title}</figcaption>}
                  </figure>
                </li>
              );
            })}
          </ul>
        )}
      </Container>
    </>
  );
}
