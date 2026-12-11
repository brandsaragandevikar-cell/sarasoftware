import Image from 'next/image';
import Link from 'next/link';
import { Mail, Phone } from 'lucide-react';
import { site } from '@/config/site';
import { SocialIcons } from '@/components/common/SocialIcons';
import { PaymentIcons } from '@/components/common/PaymentIcons';
import type { SiteSettings } from '@/lib/api/website';
import { contentLinks, type NavData } from './nav';

type FooterLink = { name: string; href: string };

const customerServices: FooterLink[] = [
  { name: 'Book an Appointment', href: '/book-appointment' },
  { name: 'Custom Jewellery', href: '/custom-jewellery' },
  { name: 'Gold Rate Today', href: '/gold-rate-today' },
  { name: 'Gold Savings Scheme', href: '/schemes/suvarna-samruddhi' },
  { name: 'FAQs', href: '/faq' },
  { name: 'Contact Us', href: '/contact' },
];

const legalLinks: FooterLink[] = [
  { name: 'Terms & Conditions', href: '/terms' },
  { name: 'Privacy Policy', href: '/privacy-policy' },
  { name: 'Exchange Policy', href: '/exchange-policy' },
  { name: 'Cookies', href: '/cookies' },
];

/**
 * Footer layout (reference: Glamora theme): brand block on the left, three link columns on the
 * right, then a divider and a bottom bar with copyright, policy links and payment methods.
 */
export function Footer({ nav, settings }: { nav: NavData; settings: SiteSettings }) {
  const { contact } = settings;
  const year = new Date().getFullYear();
  const linkCls = 'text-sm text-on-dark-muted transition-colors hover:text-gold-light';
  const heading = 'mb-5 font-body text-sm font-semibold uppercase tracking-[var(--tracking-wide)] text-gold-light';

  const shop: FooterLink[] = [
    ...nav.categories.slice(0, 6).map((c) => ({ name: c.name, href: `/category/${c.slug}` })),
    { name: 'All Jewellery', href: '/search' },
  ];
  const company: FooterLink[] = [
    { name: 'About Us', href: '/about' },
    { name: 'Collections', href: '/collections' },
    { name: 'Our Stores', href: '/stores' },
    ...contentLinks(nav),
  ];

  const column = (title: string, links: FooterLink[]) => (
    <nav aria-label={title}>
      <h2 className={heading}>{title}</h2>
      <ul className="space-y-3">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className={linkCls}>
              {l.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );

  return (
    <footer className="bg-footer text-on-dark">
      <div className="gold-divider" />
      <div className="container-site pb-24 pt-14 lg:pb-10 lg:pt-16">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-5 lg:pr-10">
            <Link href="/" aria-label={`${site.name}, home`} className="inline-block rounded-lg bg-body p-3">
              <Image src={site.logo.full} alt={site.name} width={120} height={94} className="h-20 w-auto" />
            </Link>
            <p className="mt-6 max-w-md text-sm leading-relaxed text-on-dark-muted">{settings.tagline.replace(/\.$/, '')}.</p>
            <ul className="mt-5 space-y-2.5 text-sm">
              <li>
                <a href={`tel:${contact.phoneTel}`} className={`inline-flex items-center gap-2 ${linkCls}`}>
                  <Phone className="h-4 w-4" aria-hidden /> {contact.phoneDisplay}
                </a>
              </li>
              <li>
                <a href={`mailto:${contact.email}`} className={`inline-flex items-center gap-2 break-all ${linkCls}`}>
                  <Mail className="h-4 w-4 shrink-0" aria-hidden /> {contact.email}
                </a>
              </li>
            </ul>
            <SocialIcons social={settings.social} circled className="mt-6" />
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:col-span-7">
            {column('Shop', shop)}
            {column('Customer Services', customerServices)}
            {column('Company', company)}
          </div>
        </div>

        {/* Extra space keeps the floating WhatsApp / scroll-to-top buttons clear of the bottom bar. */}
        <div className="mt-12 flex flex-col items-center gap-5 border-t border-on-dark/15 pt-6 text-center lg:flex-row lg:justify-between lg:pr-24 lg:text-left">
          <p className="text-sm text-on-dark-muted">
            © {year} {site.legalName}
          </p>
          <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2">
            {legalLinks.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={linkCls}>
                  {l.name}
                </Link>
              </li>
            ))}
          </ul>
          <PaymentIcons />
        </div>
      </div>
    </footer>
  );
}
