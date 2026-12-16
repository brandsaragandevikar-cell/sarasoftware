import Image from 'next/image';
import Link from 'next/link';
import { Gem, MapPin, Phone, Play, Smartphone, Users, type LucideIcon } from 'lucide-react';
import { footerShowrooms, site, type FooterShowroom } from '@/config/site';
import { SocialIcons } from '@/components/common/SocialIcons';
import { PaymentIcons } from '@/components/common/PaymentIcons';
import type { SiteSettings } from '@/lib/api/website';

const legalLinks = [
  { name: 'Terms & Conditions', href: '/terms' },
  { name: 'Privacy Policy', href: '/privacy-policy' },
  { name: 'Exchange Policy', href: '/exchange-policy' },
  { name: 'Cookies', href: '/cookies' },
];

const linkCls = 'text-sm text-on-dark-muted transition-colors hover:text-gold-light';

function Heading({ icon: Icon, children, line = true }: { icon: LucideIcon; children: string; line?: boolean }) {
  return (
    <div className="flex items-center gap-4">
      <Icon className="h-8 w-8 shrink-0 text-gold-light" strokeWidth={1.25} aria-hidden />
      <h2 className="shrink-0 text-xl text-gold-light">{children}</h2>
      {line && <span className="gold-divider flex-1 opacity-60" aria-hidden />}
    </div>
  );
}

function Showroom({ showroom: s }: { showroom: FooterShowroom }) {
  const map = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.name}, ${s.address}`)}`;
  return (
    <li className="flex items-start gap-4">
      <Image
        src={s.image}
        alt={`${s.name} showroom`}
        width={720}
        height={450}
        sizes="(min-width: 640px) 160px, 112px"
        className="aspect-[4/3] w-28 shrink-0 rounded-xl border border-gold-light/60 object-cover sm:w-36 xl:w-40"
      />
      <div className="min-w-0 space-y-2">
        <h3 className="text-base leading-snug text-on-dark">{s.name}</h3>
        <a href={map} target="_blank" rel="noopener noreferrer" className={`flex gap-2 ${linkCls}`}>
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gold-light" aria-hidden /> {s.address}
        </a>
        <a href={`tel:${s.phoneTel}`} className={`flex w-fit gap-2 ${linkCls}`}>
          <Phone className="mt-0.5 h-4 w-4 shrink-0 text-gold-light" aria-hidden /> {s.phoneDisplay}
        </a>
      </div>
    </li>
  );
}

/** Store button; without a link (config/site.ts > appLinks) it shows "Coming soon". */
function StoreButton({ icon: Icon, store, href }: { icon: LucideIcon; store: string; href: string }) {
  const cls = 'flex items-center gap-2.5 rounded-lg border border-on-dark/40 bg-black px-3 py-2.5 text-on-dark';
  const content = (
    <>
      <Icon className="h-6 w-6 shrink-0 text-gold-light" aria-hidden />
      <span className="leading-tight">
        <span className="block whitespace-nowrap text-xs text-on-dark-muted">{href ? 'Download on' : 'Coming soon'}</span>
        <span className="block whitespace-nowrap text-sm font-medium">{store}</span>
      </span>
    </>
  );
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`${cls} transition-colors hover:border-gold-light`}>
      {content}
    </a>
  ) : (
    <div className={cls}>{content}</div>
  );
}

/**
 * Footer: the four showrooms on the left, app download and social links on the right, then a
 * bottom bar with copyright, policy links and payment methods.
 */
export function Footer({ settings }: { settings: SiteSettings }) {
  const hasSocial = Object.values(settings.social).some(Boolean);

  return (
    <footer className="bg-footer text-on-dark">
      <div className="gold-divider" />
      <div className="container-site pb-24 pt-12 lg:pb-10">
        <div className="grid gap-12 xl:grid-cols-[minmax(0,1fr)_370px] xl:gap-10">
          <section aria-label="Our Showrooms">
            <Heading icon={Gem}>Our Showrooms</Heading>
            <ul className="mt-7 grid gap-x-6 gap-y-8 md:grid-cols-2">
              {footerShowrooms.map((s) => (
                <Showroom key={s.name} showroom={s} />
              ))}
            </ul>
          </section>

          <div className="grid gap-7 md:grid-cols-2 md:gap-12 xl:flex xl:flex-col xl:gap-7 xl:border-l xl:border-gold-light/60 xl:pl-10">
            <section aria-label="Download Our App">
              <Heading icon={Gem}>Download Our App</Heading>
              <p className="mt-2 pl-12 text-on-dark">Shop Anytime, Anywhere</p>
              <div className="mt-5 grid max-w-sm grid-cols-2 gap-3">
                <StoreButton icon={Play} store="Google Play" href={site.appLinks.googlePlay} />
                <StoreButton icon={Smartphone} store="App Store" href={site.appLinks.appStore} />
              </div>
            </section>
            {hasSocial && (
              <section aria-label="Connect With Us" className="border-t border-gold-light/60 pt-7 md:border-t-0 md:pt-0 xl:border-t xl:pt-7">
                <Heading icon={Users} line={false}>Connect With Us</Heading>
                <SocialIcons social={settings.social} circled className="mt-5 gap-5" />
              </section>
            )}
          </div>
        </div>

        {/* Extra space keeps the floating WhatsApp / scroll-to-top buttons clear of the bottom bar. */}
        <div className="mt-12 flex flex-col items-center gap-5 border-t border-gold-light/30 pt-6 text-center lg:flex-row lg:justify-between lg:pr-24 lg:text-left">
          <p className="text-sm text-on-dark-muted">
            © {new Date().getFullYear()} {site.legalName}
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
