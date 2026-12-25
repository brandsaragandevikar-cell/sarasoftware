import Image from 'next/image';
import { CalendarCheck, ExternalLink, MapPin } from 'lucide-react';
import { legacy, type Milestone } from '@/config/legacy';
import { cn } from '@/lib/utils/cn';
import { Breadcrumb, Container } from '@/components/layout/primitives';
import { ButtonLink } from '@/components/ui';

const h2 = 'text-2xl sm:text-3xl';

function Hero() {
  const { hero } = legacy;
  return (
    <section className="bg-footer text-on-dark">
      <Container className="grid items-center gap-12 py-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16 lg:py-20">
        <div>
          <h1 className="text-xl text-gold-light">{legacy.title}</h1>
          <p className="mt-4 max-w-xl text-balance font-heading text-3xl leading-tight text-on-dark lg:text-[3.25rem]">{hero.headline}</p>
          <p className="mt-6 max-w-lg text-on-dark-muted">{hero.text}</p>
        </div>
        {/* Then and now: the old workspace overlaps today's showroom. */}
        <div className="relative pb-16 sm:pb-20">
          <figure className="ml-auto w-[88%]">
            <Image src={hero.now.image} alt={hero.now.alt} width={720} height={450} priority sizes="(min-width:1024px) 45vw, 88vw" className="aspect-[16/10] w-full rounded-lg object-cover" />
            <figcaption className="ml-[42%] mt-2 text-right text-sm text-on-dark-muted">{hero.now.caption}</figcaption>
          </figure>
          <figure className="absolute bottom-0 left-0 w-[46%]">
            <Image src={hero.then.image} alt={hero.then.alt} width={900} height={480} priority sizes="(min-width:1024px) 22vw, 46vw" className="aspect-[4/3] w-full rounded-lg border-4 border-footer object-cover" />
            <figcaption className="mt-1 text-sm text-on-dark-muted">{hero.then.caption}</figcaption>
          </figure>
        </div>
      </Container>
    </section>
  );
}

/** One step: alternates sides of the gold line on wide screens, sits to its right on phones. */
function Step({ step, right, overlap }: { step: Milestone; right: boolean; overlap: string }) {
  return (
    <li className={cn('relative pb-12 pl-9 last:pb-0 md:w-1/2 md:pb-4 md:pl-0', right ? 'md:ml-auto md:pl-12' : 'md:pr-12 md:text-right', overlap)}>
      <span
        aria-hidden
        className={cn('absolute left-0 top-3 h-4 w-4 rounded-full border-[3px] border-gold bg-body', right ? 'md:-left-2' : 'md:-right-2 md:left-auto')}
      />
      <p className="font-heading text-3xl leading-none text-gold-text lg:text-[2.75rem]">{step.year}</p>
      <h3 className="mt-2 text-xl">{step.title}</h3>
      <p className={cn('mt-1 max-w-md text-ink-soft', !right && 'md:ml-auto')}>{step.text}</p>
      {step.image && (
        <Image
          src={step.image}
          alt={step.alt ?? step.title}
          width={900}
          height={480}
          sizes="(min-width:768px) 400px, 85vw"
          className={cn('mt-4 aspect-[15/8] w-full max-w-[400px] rounded-[2.75rem] object-cover', !right && 'md:ml-auto')}
        />
      )}
    </li>
  );
}

function Journey() {
  const { journey } = legacy;
  return (
    <section className="section-y">
      <Container>
        <div className="mx-auto max-w-2xl text-center">
          <h2 className={h2}>{journey.title}</h2>
          <p className="mt-3 font-heading text-lg text-gold-text sm:text-xl">{journey.subtitle}</p>
          <p className="mt-3 text-balance text-ink-soft">{journey.text}</p>
        </div>
        <div className="relative mx-auto mt-12 max-w-5xl lg:mt-16">
          <span aria-hidden className="absolute bottom-0 left-[7px] top-3 w-0.5 bg-gold md:left-1/2 md:-translate-x-1/2" />
          <ol className="relative">
            {journey.milestones.map((m, i) => (
              <Step
                key={m.year}
                step={m}
                right={i % 2 === 1}
                // Opposite sides may overlap in height; text-only steps are short, so they overlap less.
                overlap={i === 0 ? '' : m.image && journey.milestones[i - 1].image ? 'md:-mt-40' : 'md:-mt-12'}
              />
            ))}
          </ol>
        </div>
      </Container>
    </section>
  );
}

function Gratitude() {
  const { gratitude } = legacy;
  return (
    <section className="bg-primary text-on-primary">
      <Container className="grid gap-8 py-16 lg:grid-cols-[1fr_1.4fr] lg:gap-16 lg:py-24">
        <h2 className="text-3xl leading-tight text-gold-light lg:text-[3.25rem]">{gratitude.title}</h2>
        <div className="max-w-2xl space-y-5 text-lg leading-relaxed">
          {gratitude.paragraphs.map((p) => (
            <p key={p}>{p}</p>
          ))}
          <p className="pt-2 font-heading text-xl text-gold-light">{gratitude.signature}</p>
        </div>
      </Container>
    </section>
  );
}

function Family() {
  const { family } = legacy;
  return (
    <section className="section-y">
      <Container>
        <h2 className={h2}>{family.title}</h2>
        <ul className="mt-8 grid grid-cols-2 gap-x-5 gap-y-10 lg:mt-10 lg:grid-cols-4">
          {family.people.map((p) => (
            <li key={p.name}>
              <Image src={p.image} alt={p.name} width={640} height={800} sizes="(min-width:1024px) 22vw, 45vw" className="aspect-[4/5] w-full max-w-[280px] rounded-lg object-cover" />
              <h3 className="mt-4 text-lg">{p.name}</h3>
              <p className="text-sm text-gold-text">{p.role}</p>
              <p className="mt-2 max-w-xs text-sm text-ink-soft">{p.text}</p>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}

function Promises() {
  const { promises } = legacy;
  return (
    <section className="section-y bg-muted">
      <Container className="grid gap-8 lg:grid-cols-[1fr_2fr] lg:gap-16">
        <h2 className={h2}>{promises.title}</h2>
        <dl className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
          {promises.items.map((v) => (
            <div key={v.title} className="border-t-2 border-gold pt-4">
              <dt className="font-heading text-lg text-ink">{v.title}</dt>
              <dd className="mt-1 text-ink-soft">{v.text}</dd>
            </div>
          ))}
        </dl>
      </Container>
    </section>
  );
}

function GivingBack() {
  const { givingBack } = legacy;
  return (
    <section className="section-y">
      <Container className="grid gap-8 lg:grid-cols-[1fr_2fr] lg:gap-16">
        <div>
          <h2 className={h2}>{givingBack.title}</h2>
          <p className="mt-4 text-ink-soft">{givingBack.text}</p>
          <a href={givingBack.link.href} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-2 font-medium text-primary hover:underline">
            {givingBack.link.name} <ExternalLink className="h-4 w-4" aria-hidden />
          </a>
        </div>
        <dl className="divide-y divide-line border-y border-line">
          {givingBack.items.map((g) => (
            <div key={g.title} className="grid gap-1 py-5 sm:grid-cols-[180px_1fr] sm:gap-6">
              <dt className="font-heading text-lg text-ink">{g.title}</dt>
              <dd className="text-ink-soft">{g.text}</dd>
            </div>
          ))}
        </dl>
      </Container>
    </section>
  );
}

/** The designed Our Legacy page. Wording, years and photos: config/legacy.ts. */
export function LegacyPage() {
  const { visit } = legacy;
  return (
    <>
      <Container>
        <Breadcrumb items={[{ name: legacy.title }]} />
      </Container>
      <Hero />
      <Journey />
      <Gratitude />
      <Family />
      <Promises />
      <GivingBack />
      <section className="bg-tint">
        <Container className="flex flex-col items-start justify-between gap-6 py-12 lg:flex-row lg:items-center">
          <div>
            <h2 className={h2}>{visit.title}</h2>
            <p className="mt-2 text-ink-soft">{visit.text}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/book-appointment">
              <CalendarCheck className="h-4 w-4" aria-hidden /> Book Appointment
            </ButtonLink>
            <ButtonLink href="/stores" variant="outline">
              <MapPin className="h-4 w-4" aria-hidden /> Our Stores
            </ButtonLink>
          </div>
        </Container>
      </section>
    </>
  );
}
