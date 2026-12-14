import Image from 'next/image';
import { Calendar, Coins, HelpCircle, Phone, ShieldCheck, Sparkles } from 'lucide-react';
import {
  SCHEME_FAQS,
  SCHEME_HIGHLIGHT_BENEFITS,
  SCHEME_STEPS,
  SCHEME_TIMELINE_EXAMPLE,
  formatINR,
  samruddhi,
} from '@/config/schemes';
import { getMetalRates } from '@/lib/api/stores';
import { getGoldAccumulationTable } from '@/lib/api/goldAccumulation';
import { formatIstTimestamp } from '@/lib/schemes/goldAccumulation';
import { pageMetadata } from '@/lib/seo/metadata';
import { Container, PageHeader, SectionHeading } from '@/components/layout/primitives';
import { Accordion } from '@/components/ui';
import { SamruddhiCalculator } from '@/components/schemes/SamruddhiCalculator';
import { SamruddhiEnrollment } from '@/components/schemes/SamruddhiEnrollment';

export const revalidate = 600;

export const metadata = pageMetadata({
  title: 'Sara Suvarna Samruddhi Gold Savings Scheme',
  description:
    'Save monthly from ₹1,000 for 10 months, accumulate 22K gold at each month’s rate and get an 80% showroom-paid benefit. SARA Gandevikar Jewellers, Vadodara.',
  path: '/schemes/suvarna-samruddhi',
});

const stepIcons = [Coins, Calendar, Sparkles];

export default async function SuvarnaSamruddhiPage() {
  const [rates, accumulation] = await Promise.all([getMetalRates(), getGoldAccumulationTable()]);
  const gold22 = rates.find((r) => r.metal.toLowerCase().includes('gold') && r.purity.startsWith('22'));
  const liveRatePer10Gm = gold22 ? Math.round(gold22.ratePerGram * 10) : undefined;
  const lastUpdated = formatIstTimestamp(accumulation.lastUpdated);

  return (
    <>
      <PageHeader title={samruddhi.title} crumbs={[{ name: 'Offers & Schemes' }, { name: 'Suvarna Samruddhi' }]} />

      {/* Banner + hero */}
      <Container className="section-y max-w-5xl">
        <div className="relative aspect-[1967/799] overflow-hidden rounded-lg border border-line bg-tint shadow-card">
          <Image src={samruddhi.banner} alt={samruddhi.bannerAlt} fill priority sizes="(min-width:1024px) 1024px, 100vw" className="object-cover" />
        </div>
        <div className="mt-8 rounded-lg bg-primary px-6 py-8 text-center text-on-primary sm:px-10">
          <p className="text-xs font-medium tracking-[var(--tracking-wide)] text-gold-light">✦ SARA JEWELLERS ✦</p>
          <p className="mt-3 font-heading text-2xl sm:text-3xl">
            Sara Suvarna <span className="text-gold-light">Samruddhi</span> — Gold SIP
          </p>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-on-dark-muted sm:text-base">{samruddhi.subtitle}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <a href="#enroll" className="inline-flex h-11 items-center rounded-full bg-gold-gradient px-6 text-sm font-medium text-ink transition-transform hover:scale-[1.02]">
              Gold SIP Online →
            </a>
            <a href="#calculator" className="inline-flex h-11 items-center rounded-full border border-on-primary/40 px-6 text-sm font-medium text-on-primary transition-colors hover:bg-on-primary/10">
              Calculate Golden Benefits
            </a>
          </div>
        </div>
        <div className="mt-8">
          <SamruddhiEnrollment />
        </div>
      </Container>

      {/* How it works */}
      <section className="section-y bg-tint">
        <Container className="max-w-5xl">
          <SectionHeading eyebrow="How it works" title="Scheme Benefits & How It Works" description="Three simple steps towards your golden future." />
          <ol className="grid gap-4 md:grid-cols-3">
            {SCHEME_STEPS.map((step, i) => {
              const Icon = stepIcons[i];
              return (
                <li key={step.number} className="rounded-lg border border-line bg-surface p-6 shadow-card">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-tint">
                    <Icon className="h-5 w-5 text-primary" aria-hidden />
                  </span>
                  <h3 className="mt-4 font-body text-base font-semibold text-primary">
                    {step.number}. {step.title}
                  </h3>
                  <p className="mt-1 text-sm text-ink-soft">{step.description}</p>
                </li>
              );
            })}
          </ol>

          <h3 className="mt-12 text-center text-xl">Why Choose Suvarna Samruddhi?</h3>
          <ul className="mt-6 grid gap-4 sm:grid-cols-3">
            {SCHEME_HIGHLIGHT_BENEFITS.map((b) => (
              <li key={b.label} className="rounded-lg border border-gold/40 bg-surface p-6 text-center">
                <p className="font-heading text-3xl text-primary">{b.value}</p>
                <p className="mt-2 text-sm text-ink-soft">{b.label}</p>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      {/* Illustration table + calculator */}
      <section className="section-y">
        <Container className="max-w-5xl space-y-12">
          <div>
            <SectionHeading
              title="Illustrative Gold Accumulation Example"
              description="Sample illustration based on ₹5,000 monthly savings for 10 months + 80% showroom-paid benefit."
            />
            <p className="mb-3 text-xs leading-relaxed text-ink-soft">
              <span className="font-semibold text-ink">Note:</span> The 22K Rate / 10 gm values are taken from{' '}
              <a href={accumulation.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-primary">
                All India Bullion
              </a>{' '}
              (India-wide historical data, monthly average). These figures are estimates for illustration only — there is no
              guarantee that you will receive the same return.
            </p>
            <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-card">
              <table className="w-full min-w-[480px] text-sm">
                <thead className="bg-primary text-left text-on-primary">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">Month</th>
                    <th scope="col" className="px-4 py-3 font-medium">Savings</th>
                    <th scope="col" className="px-4 py-3 font-medium">22K Rate / 10 gm</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">22K Gold</th>
                  </tr>
                </thead>
                <tbody>
                  {accumulation.rows.map((row) => (
                    <tr key={row.month} className="border-t border-line even:bg-tint/60">
                      <td className="px-4 py-2.5">
                        <span className="font-semibold">{row.month}</span>
                        {row.label && <span className="ml-2 text-xs text-ink-soft">{row.label}</span>}
                      </td>
                      <td className="px-4 py-2.5">{formatINR(row.monthlySavings)}</td>
                      <td className="px-4 py-2.5">
                        {row.ratePer10Gm === null ? (
                          <span className="text-xs text-ink-soft">Rate unavailable</span>
                        ) : (
                          <>
                            {formatINR(row.ratePer10Gm)}
                            {row.status === 'partial' && (
                              <span className="text-ink-soft" title="Current month: average of trading days published so far">*</span>
                            )}
                          </>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-primary">
                        {row.goldWeightGm === null ? <span className="font-normal text-ink-soft">—</span> : `${row.goldWeightGm.toFixed(3)} gm`}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-primary bg-tint font-semibold">
                    <td colSpan={2} className="px-4 py-3">Total Savings: {formatINR(accumulation.totalSavings)}</td>
                    <td colSpan={2} className="px-4 py-3 text-right">
                      Total Gold:{' '}
                      {accumulation.unavailableCount === accumulation.rows.length
                        ? 'Rate unavailable'
                        : `${accumulation.totalGoldGm.toFixed(3)} gm`}
                      {!accumulation.complete && accumulation.unavailableCount < accumulation.rows.length && (
                        <span className="block text-xs font-normal text-ink-soft">
                          Partial total — {accumulation.unavailableCount} month{accumulation.unavailableCount > 1 ? 's' : ''} without a rate
                        </span>
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={4} className="px-4 py-3 text-center font-semibold text-success">80% Shop-Paid Benefit: ₹4,000</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="mt-2 text-xs text-ink-soft">
              Source: All India Bullion — India-wide historical reference (24K/999 daily rates, 22K derived at 91.6%), not
              a Vadodara showroom rate.
              {accumulation.hasPartialMonth && ' * Current month: average of trading days published so far.'}
              {lastUpdated && ` Last updated: ${lastUpdated}.`}
              {!accumulation.loaded && ' Rates could not be loaded right now; please check again later.'}
            </p>
          </div>

          <SamruddhiCalculator liveRatePer10Gm={liveRatePer10Gm} />

          <div>
            <SectionHeading title="Understand Your Golden Growth" />
            <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {SCHEME_TIMELINE_EXAMPLE.map((t) => (
                <li key={t.label} className="rounded-lg border border-line bg-surface p-5 text-center shadow-card">
                  <p className="font-heading text-2xl text-primary">{t.value}</p>
                  <p className="mt-1 text-xs text-ink-soft">{t.label}</p>
                </li>
              ))}
            </ul>
          </div>
        </Container>
      </section>

      {/* Rules + FAQs + support */}
      <section className="section-y bg-tint">
        <Container className="max-w-4xl space-y-12">
          <div className="rounded-lg border border-line bg-surface p-6 shadow-card sm:p-8">
            <h2 className="flex items-center gap-2 text-xl sm:text-2xl">
              <ShieldCheck className="h-6 w-6 text-primary" aria-hidden /> Payment & Cancellation Rules
            </h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-ink-soft">
              {samruddhi.rules.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="mb-6 flex items-center justify-center gap-2 text-center text-2xl sm:text-3xl">
              <HelpCircle className="h-6 w-6 text-primary" aria-hidden /> Frequently Asked Questions
            </h2>
            <Accordion items={[...SCHEME_FAQS]} />
          </div>

          <div className="rounded-lg bg-primary p-6 text-center text-on-primary sm:p-8">
            <p className="text-xs font-medium tracking-[var(--tracking-wide)] text-gold-light">CUSTOMER SUPPORT</p>
            <h2 className="mt-2 text-2xl text-on-primary">Need Help with Your Gold SIP?</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm text-on-dark-muted">
              Speak directly with Sara Gandevikar Jewellers advisors for scheme support or redemption guidance.
            </p>
            <div className="mt-5 flex flex-col justify-center gap-3 sm:flex-row">
              {samruddhi.supportNumbers.map((n) => (
                <a key={n} href={`tel:+91${n}`} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-gold-gradient px-6 text-sm font-medium text-ink">
                  <Phone className="h-4 w-4" aria-hidden /> {n}
                </a>
              ))}
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
