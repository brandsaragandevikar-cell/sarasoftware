import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRight, Clock, MapPin, MessageCircle, Navigation, Phone } from 'lucide-react';
import type { Branch, Category, Collection, ProductSummary } from '@/types';
import type { Offer } from '@/config/site';
import { site } from '@/config/site';
import { Badge, buttonClasses } from '@/components/ui';
import { WishlistButton } from '@/components/common/WishlistButton';
import { formatWeight } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';
import { WhatsAppAnchor } from '@/components/common/SiteSettings';
import { metalWithPurity } from '@/lib/utils/purity';

/* ---------- Base card ---------- */

export function Card({
  href,
  image,
  imageAlt,
  title,
  subtitle,
  badge,
  footer,
  aspect = 'aspect-square',
  className,
}: {
  href: string;
  image?: string;
  imageAlt?: string;
  title: string;
  subtitle?: ReactNode;
  badge?: ReactNode;
  footer?: ReactNode;
  aspect?: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn('group block overflow-hidden rounded-lg border border-line bg-surface shadow-card transition-shadow hover:shadow-hover', className)}
    >
      <div className={cn('relative overflow-hidden bg-muted', aspect)}>
        {image ? (
          <Image
            src={image}
            alt={imageAlt ?? title}
            fill
            sizes="(min-width:1024px) 25vw, (min-width:640px) 33vw, 50vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <ImagePlaceholder />
        )}
        {badge && <div className="absolute left-3 top-3">{badge}</div>}
      </div>
      <div className="p-4">
        <h3 className="text-sm font-medium uppercase tracking-[var(--tracking-wide)] text-ink group-hover:text-primary">{title}</h3>
        {subtitle && <div className="mt-1 text-sm text-ink-soft">{subtitle}</div>}
        {footer}
      </div>
    </Link>
  );
}

export function ImagePlaceholder() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-tint">
      <Image src="/images/brand/sara-logo-3.png" alt="" width={92} height={68} className="h-12 w-auto opacity-40" />
    </div>
  );
}

/* ---------- Product card ---------- */

export function ProductCard({ product, priority }: { product: ProductSummary; priority?: boolean }) {
  const [first, second] = product.images;
  const meta = metalWithPurity(product.metal, product.purity);
  const weight = formatWeight(product.grossWeight ?? product.netWeight);
  return (
    <article className="group @container relative flex flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-card transition-shadow hover:shadow-hover">
      <Link href={`/product/${product.slug}`} className="relative block aspect-square overflow-hidden bg-muted">
        {first ? (
          <>
            <Image
              src={first.url}
              alt={first.alt}
              fill
              priority={priority}
              sizes="(min-width:1024px) 25vw, (min-width:640px) 33vw, 50vw"
              className={cn('object-cover transition-opacity duration-500', second && 'group-hover:opacity-0')}
            />
            {second && (
              <Image
                src={second.url}
                alt=""
                fill
                sizes="(min-width:1024px) 25vw, (min-width:640px) 33vw, 50vw"
                className="object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100"
              />
            )}
          </>
        ) : (
          <ImagePlaceholder />
        )}
        <div className="absolute left-3 top-3 flex flex-col gap-1.5">
          {product.isNew && <Badge>New</Badge>}
          {product.isFeatured && <Badge tone="gold">Featured</Badge>}
        </div>
      </Link>
      <WishlistButton
        className="absolute right-3 top-3"
        item={{ slug: product.slug, name: product.name, sku: product.sku, image: first?.url, meta }}
      />
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <Link href={`/product/${product.slug}`}>
          <h3 className="line-clamp-2 font-body text-sm font-medium text-ink hover:text-primary sm:text-base">{product.name}</h3>
        </Link>
        <p className="mt-1 text-xs text-ink-muted">{[meta, weight].filter(Boolean).join(' · ') || ' '}</p>
        <div className="mt-auto flex items-center justify-between gap-x-2 gap-y-1 pt-3 @max-[155px]:flex-wrap">
          <span className="text-sm font-medium text-gold-text">{site.priceLabel}</span>
          <WhatsAppAnchor
            message={`Hello, I would like to inquire about ${product.name}${product.sku ? ` (SKU: ${product.sku})` : ''}.`}
            aria-label={`Inquire about ${product.name} on WhatsApp`}
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            <MessageCircle className="h-3.5 w-3.5" aria-hidden /> Inquire
          </WhatsAppAnchor>
        </div>
      </div>
    </article>
  );
}

/* ---------- Category / collection ---------- */

export function CategoryCard({ category }: { category: Category }) {
  return (
    <Link href={`/category/${category.slug}`} className="group flex flex-col items-center text-center">
      <span className="relative block aspect-square w-full overflow-hidden rounded-full border-2 border-line bg-tint shadow-card transition-[border-color] group-hover:border-gold">
        {category.image ? (
          <Image src={category.image} alt={category.name} fill sizes="(min-width:1024px) 15vw, 30vw" className="object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <ImagePlaceholder />
        )}
      </span>
      <span className="mt-3 text-sm font-medium text-ink group-hover:text-primary sm:text-base">{category.name}</span>
    </Link>
  );
}

export function CollectionCard({ collection }: { collection: Collection }) {
  return (
    <Card
      href={`/collections/${collection.slug}`}
      image={collection.image}
      title={collection.name}
      aspect="aspect-[4/3]"
      subtitle={collection.description ? <span className="line-clamp-2">{collection.description}</span> : undefined}
      footer={
        <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary">
          Explore <ArrowRight className="h-4 w-4" aria-hidden />
        </span>
      }
    />
  );
}

/* ---------- Branch ---------- */

export function BranchCard({ branch }: { branch: Branch }) {
  const mapQuery =
    branch.latitude !== undefined && branch.longitude !== undefined
      ? `${branch.latitude},${branch.longitude}`
      : encodeURIComponent([site.name, branch.name, branch.address, branch.city].filter(Boolean).join(', '));
  const phone = branch.phone ? branch.phone.replace(/\D/g, '').slice(-10) : undefined;
  return (
    <article className="flex flex-col rounded-lg border border-line bg-surface p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-xl">
          <Link href={`/stores/${branch.slug}`} className="hover:text-primary">
            {branch.name}
          </Link>
        </h3>
        {branch.isMain && <Badge tone="gold">Flagship</Badge>}
      </div>
      {(branch.address || branch.city) && (
        <p className="mt-3 flex gap-2 text-sm text-ink-soft">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
          {[branch.address, branch.city].filter(Boolean).join(', ')}
        </p>
      )}
      <p className="mt-2 flex gap-2 text-sm text-ink-soft">
        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
        <span className="line-clamp-2 whitespace-pre-line">{branch.openingHours ?? site.defaultOpeningHours}</span>
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        {phone && (
          <a href={`tel:+91${phone}`} className={buttonClasses('outline', 'sm')}>
            <Phone className="h-4 w-4" aria-hidden /> Call
          </a>
        )}
        <WhatsAppAnchor number={branch.whatsapp} message={`Hello, I would like to visit your ${branch.name} showroom.`} className={buttonClasses('whatsapp', 'sm')}>
          <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp
        </WhatsAppAnchor>
        <a
          href={branch.mapUrl ?? `https://www.google.com/maps/search/?api=1&query=${mapQuery}`}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClasses('ghost', 'sm')}
        >
          <Navigation className="h-4 w-4" aria-hidden /> Directions
        </a>
      </div>
    </article>
  );
}

/* ---------- Offer ---------- */

export function OfferCard({ offer }: { offer: Offer }) {
  const inner = (
    <>
      <div className="relative aspect-[1920/780] overflow-hidden bg-muted">
        <Image src={offer.image} alt={offer.alt} fill sizes="(min-width:1024px) 33vw, 100vw" className="object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
      </div>
      <div className="p-4">
        <h3 className="text-lg">{offer.title}</h3>
        <p className="mt-1 text-sm text-ink-soft">{offer.description}</p>
      </div>
    </>
  );
  const cls = 'group block overflow-hidden rounded-lg border border-line bg-surface shadow-card transition-shadow hover:shadow-hover';
  return offer.href ? (
    <Link href={offer.href} className={cls}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}
