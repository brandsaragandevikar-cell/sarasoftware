import Link from 'next/link';
import { getStockedCategories } from '@/lib/api/catalog';
import { Container } from '@/components/layout/primitives';
import { ButtonLink } from '@/components/ui';

export default async function NotFound() {
  const categories = await getStockedCategories();
  return (
    <Container className="section-y text-center">
      <p className="font-heading text-[length:var(--fs-3xl)] text-gold-gradient">404</p>
      <h1 className="mt-2 text-2xl sm:text-3xl">We couldn’t find that page</h1>
      <p className="mx-auto mt-3 max-w-md text-ink-soft">The design may have moved or is no longer available. Try one of these instead:</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <ButtonLink href="/">Go to Home</ButtonLink>
        <ButtonLink href="/search" variant="outline">Browse Jewellery</ButtonLink>
      </div>
      {categories.length > 0 && (
        <ul className="mt-8 flex flex-wrap justify-center gap-3 text-sm">
          {categories.slice(0, 8).map((c) => (
            <li key={c.slug}>
              <Link href={`/category/${c.slug}`} className="rounded-full border border-line px-4 py-1.5 hover:border-primary hover:text-primary">
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Container>
  );
}
