import Image from 'next/image';
import Link from 'next/link';
import { Mail, MapPin, Phone } from 'lucide-react';
import { site } from '@/config/site';
import { SocialIcons } from '@/components/common/SocialIcons';
import type { SiteSettings } from '@/lib/api/website';
import { contentLinks, metalLinks, type NavData } from './nav';

export function Footer({
  nav,
  branches,
  settings,
}: {
  nav: NavData;
  branches: { name: string; slug: string; city?: string; phone?: string }[];
  settings: SiteSettings;
}) {
  const { contact } = settings;
  const year = new Date().getFullYear();
  const linkCls = 'text-on-dark-muted transition-colors hover:text-gold-light';
  const heading = 'mb-4 font-body text-sm font-semibold uppercase tracking-[var(--tracking-wide)] text-gold-light';

  return (
    <footer className="bg-footer text-on-dark">
      <div className="gold-divider" />
      <div className="container-site grid gap-10 py-14 md:grid-cols-2 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <div className="inline-block rounded-lg bg-body p-3">
            <Image src={site.logo.full} alt={site.name} width={120} height={94} className="h-20 w-auto" />
          </div>
          <p className="mt-5 max-w-sm text-sm text-on-dark-muted">{settings.tagline.replace(/\.$/, '')}.</p>
          <ul className="mt-5 space-y-2 text-sm">
            <li>
              <a href={`tel:${contact.phoneTel}`} className={`flex items-center gap-2 ${linkCls}`}>
                <Phone className="h-4 w-4" aria-hidden /> {contact.phoneDisplay}
              </a>
            </li>
            <li>
              <a href={`mailto:${contact.email}`} className={`flex items-center gap-2 ${linkCls}`}>
                <Mail className="h-4 w-4" aria-hidden /> {contact.email}
              </a>
            </li>
          </ul>
          <SocialIcons social={settings.social} className="mt-5 text-on-dark" />
        </div>

        <div className="lg:col-span-2">
          <h2 className={heading}>Shop</h2>
          <ul className="space-y-2 text-sm">
            {nav.categories.slice(0, 7).map((c) => (
              <li key={c.slug}>
                <Link href={`/category/${c.slug}`} className={linkCls}>
                  {c.name}
                </Link>
              </li>
            ))}
            {metalLinks.slice(0, nav.categories.length ? 2 : 4).map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={linkCls}>
                  {l.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-2">
          <h2 className={heading}>Quick Links</h2>
          <ul className="space-y-2 text-sm">
            {[
              ['About Us', '/about'],
              ['Collections', '/collections'],
              ['Offers & Schemes', '/offers'],
              ['Gold Rate Today', '/gold-rate-today'],
              ['Book Appointment', '/book-appointment'],
              ['Custom Jewellery', '/custom-jewellery'],
              ['FAQs', '/faq'],
              ['Contact Us', '/contact'],
              ...contentLinks(nav).map((l) => [l.name, l.href]),
            ].map(([name, href]) => (
              <li key={href}>
                <Link href={href} className={linkCls}>
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-4">
          <h2 className={heading}>Our Showrooms</h2>
          {branches.length === 0 ? (
            <p className="text-sm text-on-dark-muted">
              <MapPin className="mr-1 inline h-4 w-4" aria-hidden />
              {site.city}, {site.region}
            </p>
          ) : (
            <ul className="space-y-3 text-sm">
              {branches.slice(0, 5).map((b) => (
                <li key={b.slug}>
                  <Link href={`/stores/${b.slug}`} className={`flex items-start gap-2 ${linkCls}`}>
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    <span>
                      {b.name}
                      {b.city ? `, ${b.city}` : ''}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="border-t border-primary-dark">
        <div className="container-site flex flex-col items-center justify-between gap-3 py-5 text-xs text-on-dark-muted sm:flex-row">
          <p>
            © {year} {site.legalName}. All rights reserved.
          </p>
          <ul className="flex gap-5">
            <li>
              <Link href="/privacy-policy" className={linkCls}>
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link href="/terms" className={linkCls}>
                Terms
              </Link>
            </li>
            <li>
              <Link href="/exchange-policy" className={linkCls}>
                Exchange Policy
              </Link>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
