import { pageMetadata } from '@/lib/seo/metadata';
import { Container, PageHeader } from '@/components/layout/primitives';
import { CustomDesignForm } from '@/components/forms';

export const metadata = pageMetadata({
  title: 'Custom Jewellery Design',
  description: 'Get custom gold and diamond jewellery designed by SARA Gandevikar Jewellers, Vadodara. Share your idea to begin.',
  path: '/custom-jewellery',
});

const steps = [
  { title: 'Share your idea', text: 'Describe the piece or send a reference photo.' },
  { title: 'Design consultation', text: 'Our designers discuss style, weight and budget with you.' },
  { title: 'Approve the design', text: 'Review the final design and quotation before we begin.' },
  { title: 'Crafting & delivery', text: 'Your jewellery is crafted, hallmarked and ready for pick-up.' },
];

export default function CustomJewelleryPage() {
  return (
    <>
      <PageHeader title="Custom Jewellery" description="Turn your idea into a one-of-a-kind piece." crumbs={[{ name: 'Custom Jewellery' }]} />
      <Container className="section-y grid gap-10 lg:grid-cols-[1fr_1.2fr]">
        <ol className="space-y-5">
          {steps.map((s, i) => (
            <li key={s.title} className="flex gap-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary font-body text-lg font-medium text-on-primary">{i + 1}</span>
              <div>
                <h2 className="text-lg">{s.title}</h2>
                <p className="mt-1 text-sm text-ink-soft">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="rounded-lg border border-line bg-surface p-6 shadow-card sm:p-8">
          <CustomDesignForm />
        </div>
      </Container>
    </>
  );
}
