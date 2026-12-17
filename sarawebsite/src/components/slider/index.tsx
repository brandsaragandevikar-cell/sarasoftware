'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { HeroBanner } from '@/config/site';
import type { Category, ProductSummary } from '@/types';
import { buttonClasses } from '@/components/ui';
import { CategoryCard, ProductCard } from '@/components/cards';
import { Slider } from './Slider';

/** A banner that carries its own text: the full picture over a blurred copy of itself, so nothing is cut off. */
function WholeImageSlide({ banner }: { banner: HeroBanner }) {
  const slide = (
    <div className="relative h-[460px] w-full overflow-hidden bg-primary-dark sm:h-[520px] lg:h-[600px]">
      <Image src={banner.imageDesktop} alt="" fill sizes="50vw" quality={30} className="scale-110 object-cover blur-2xl" />
      <Image src={banner.imageDesktop} alt={banner.alt} fill sizes="100vw" className="object-contain" />
    </div>
  );
  return banner.href ? (
    <Link href={banner.href} className="block">
      {slide}
    </Link>
  ) : (
    slide
  );
}

/** Full-width hero with fade in / fade out transitions (duration from --slider-fade-duration). */
export function HeroSlider({ banners }: { banners: HeroBanner[] }) {
  return (
    <Slider ariaLabel="Featured jewellery" effect="fade" autoplay loop dots arrows={false} className="hero-slider">
      {banners.map((b, i) => b.wholeImage ? <WholeImageSlide key={b.title} banner={b} /> : (
        <div key={b.title} className="relative h-[460px] w-full overflow-hidden bg-primary-dark sm:h-[520px] lg:h-[600px]">
          <picture>
            {b.imageMobile && <source media="(max-width: 640px)" srcSet={b.imageMobile} />}
            <Image
              src={b.imageDesktop}
              alt={b.alt}
              fill
              priority={i === 0}
              loading={i === 0 ? 'eager' : 'lazy'}
              sizes="100vw"
              className="object-cover object-[70%_center]"
            />
          </picture>
          <div className="absolute inset-0 bg-gradient-to-r from-[var(--bg-overlay)] via-[var(--bg-overlay)]/40 to-transparent sm:via-transparent" />
          <div className="container-site relative flex h-full items-center">
            <div className="hero-slide-content max-w-xl text-on-dark">
              {b.eyebrow && <p className="mb-3 text-xs font-medium uppercase tracking-[0.25em] text-gold-light">{b.eyebrow}</p>}
              {i === 0 ? (
                <h1 className="text-3xl text-on-dark sm:text-[length:var(--fs-3xl)]">{b.title}</h1>
              ) : (
                <h2 className="text-3xl text-on-dark sm:text-[length:var(--fs-3xl)]">{b.title}</h2>
              )}
              {b.subtitle && <p className="mt-4 max-w-md text-sm text-on-dark-muted sm:text-base">{b.subtitle}</p>}
              {b.href && b.buttonText && (
                <Link href={b.href} className={buttonClasses('secondary', 'lg', 'mt-7')}>
                  {b.buttonText}
                </Link>
              )}
            </div>
          </div>
        </div>
      ))}
    </Slider>
  );
}

export function ProductSlider({ products, ariaLabel }: { products: ProductSummary[]; ariaLabel: string }) {
  return (
    <Slider
      ariaLabel={ariaLabel}
      arrowsOutside
      slidesPerView={2}
      spaceBetween={12}
      breakpoints={{ 640: { slidesPerView: 3, spaceBetween: 16 }, 1024: { slidesPerView: 4, spaceBetween: 20 } }}
      className="!pb-2"
    >
      {products.map((p) => (
        <ProductCard key={p.slug} product={p} />
      ))}
    </Slider>
  );
}

export function CategorySlider({ categories }: { categories: Category[] }) {
  return (
    <Slider
      ariaLabel="Shop by category"
      arrowsOutside
      slidesPerView={3}
      spaceBetween={16}
      breakpoints={{ 640: { slidesPerView: 4, spaceBetween: 20 }, 1024: { slidesPerView: 6, spaceBetween: 28 } }}
    >
      {categories.map((c) => (
        <CategoryCard key={c.slug} category={c} />
      ))}
    </Slider>
  );
}

export { Slider } from './Slider';
