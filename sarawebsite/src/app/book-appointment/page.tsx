import { CalendarCheck, Gem, MessageCircle } from 'lucide-react';
import { getBranches } from '@/lib/api/stores';
import { pageMetadata } from '@/lib/seo/metadata';
import { Container, PageHeader } from '@/components/layout/primitives';
import { BookAppointmentForm } from '@/components/forms';

export const revalidate = 3600;

export const metadata = pageMetadata({
  title: 'Book a Showroom Appointment',
  description: 'Book a private showroom visit at SARA Gandevikar Jewellers for bridal, custom design or any jewellery need.',
  path: '/book-appointment',
});

export default async function BookAppointmentPage() {
  const branches = await getBranches();
  return (
    <>
      <PageHeader title="Book an Appointment" description="Choose a showroom, date and time. Our team will confirm your visit." crumbs={[{ name: 'Book Appointment' }]} />
      <Container className="section-y grid gap-10 lg:grid-cols-[1fr_340px]">
        <div className="rounded-lg border border-line bg-surface p-6 shadow-card sm:p-8">
          <BookAppointmentForm branches={branches.map((b) => b.name)} defaultBranch={branches.find((b) => b.isMain)?.name} />
        </div>
        <aside className="space-y-5">
          {[
            { icon: CalendarCheck, title: 'Your time, reserved', text: 'An expert is ready to show you designs at your chosen time.' },
            { icon: Gem, title: 'Bridal & custom design', text: 'Plan wedding jewellery or a custom piece with our designers.' },
            { icon: MessageCircle, title: 'Quick confirmation', text: 'We confirm your appointment on WhatsApp or by phone.' },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex gap-4 rounded-lg bg-tint p-5">
              <Icon className="h-6 w-6 shrink-0 text-primary" aria-hidden />
              <div>
                <h2 className="text-lg">{title}</h2>
                <p className="mt-1 text-sm text-ink-soft">{text}</p>
              </div>
            </div>
          ))}
        </aside>
      </Container>
    </>
  );
}
