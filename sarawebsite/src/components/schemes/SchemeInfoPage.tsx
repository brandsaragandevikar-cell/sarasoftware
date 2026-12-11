import Image from 'next/image';
import { Award, Clock, Gem, Lock, MessageCircle, Phone, ShieldCheck, Sparkles } from 'lucide-react';
import { site } from '@/config/site';
import type { SchemeHighlight, SimpleScheme } from '@/config/schemes';
import { whatsappLink } from '@/lib/utils/format';
import { Container, PageHeader } from '@/components/layout/primitives';
import { buttonClasses } from '@/components/ui';

const icons: Record<SchemeHighlight['icon'], typeof Gem> = {
  gem: Gem,
  award: Award,
  sparkles: Sparkles,
  lock: Lock,
  clock: Clock,
  shield: ShieldCheck,
};

/** Banner, three highlights and WhatsApp / Call buttons (same content as the SARA app's scheme screens). */
export function SchemeInfoPage({ scheme }: { scheme: SimpleScheme }) {
  return (
    <>
      <PageHeader title={scheme.title} crumbs={[{ name: 'Offers & Schemes' }, { name: scheme.title }]} />
      <Container className="section-y max-w-4xl">
        <div className="relative aspect-[1967/799] overflow-hidden rounded-lg border border-line bg-tint shadow-card">
          <Image src={scheme.banner} alt={scheme.bannerAlt} fill priority sizes="(min-width:1024px) 896px, 100vw" className="object-cover" />
        </div>

        <p className="mx-auto mt-8 max-w-2xl text-center text-ink-soft sm:text-lg">{scheme.subtitle}</p>

        <ul className="mt-10 grid gap-4 sm:grid-cols-3">
          {scheme.highlights.map((h) => {
            const Icon = icons[h.icon];
            return (
              <li key={h.title} className="rounded-lg border border-line bg-surface p-5 shadow-card">
                <Icon className="h-6 w-6 text-gold-text" aria-hidden />
                <h2 className="mt-3 font-body text-base font-semibold text-primary">{h.title}</h2>
                <p className="mt-1 text-sm text-ink-soft">{h.text}</p>
              </li>
            );
          })}
        </ul>

        <p className="mx-auto mt-10 max-w-2xl text-center text-sm text-ink-soft">{scheme.infoText}</p>

        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <a
            href={whatsappLink(site.contact.whatsapp, scheme.whatsappMessage)}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClasses('whatsapp')}
          >
            <MessageCircle className="h-4 w-4" aria-hidden /> Inquire on WhatsApp
          </a>
          <a href={`tel:${site.contact.phoneTel}`} className={buttonClasses('outline')}>
            <Phone className="h-4 w-4" aria-hidden /> Call Showroom
          </a>
        </div>
      </Container>
    </>
  );
}
