'use client';

import { appointmentPurposes, appointmentTimes } from '@/config/site';
import { Form } from './Form';
import { DatePicker, Input, PhoneInput, Select, Textarea } from './fields';

/* Ready-made forms. Each uses the shared Form wrapper and the shared Zod schemas. */

const err = (e: unknown) => (e as { message?: string } | undefined)?.message;

export function ContactForm({ topic }: { topic?: string }) {
  return (
    <Form type="contact" submitLabel="Send Inquiry" defaultValues={{ topic: topic ?? '' }}>
      {({ register, formState: { errors } }) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Your name" required autoComplete="name" error={err(errors.name)} {...register('name')} />
            <PhoneInput label="Mobile number" required error={err(errors.phone)} {...register('phone')} />
          </div>
          <Input label="Email (optional)" type="email" autoComplete="email" error={err(errors.email)} {...register('email')} />
          <Textarea label="How can we help?" required error={err(errors.message)} {...register('message')} />
        </>
      )}
    </Form>
  );
}

export function ProductInquiryForm({ productName, productSku, productUrl }: { productName: string; productSku?: string; productUrl: string }) {
  return (
    <Form
      type="product-inquiry"
      submitLabel="Ask for Price & Details"
      defaultValues={{ productName, productSku: productSku ?? '', productUrl }}
      compact
    >
      {({ register, formState: { errors } }) => (
        <>
          <input type="hidden" {...register('productName')} />
          <input type="hidden" {...register('productSku')} />
          <input type="hidden" {...register('productUrl')} />
          <Input label="Your name" required autoComplete="name" error={err(errors.name)} {...register('name')} />
          <PhoneInput label="Mobile number" required error={err(errors.phone)} {...register('phone')} />
          <Textarea label="Message (optional)" rows={3} placeholder="Size, weight or any question…" error={err(errors.message)} {...register('message')} />
        </>
      )}
    </Form>
  );
}

export function BookAppointmentForm({ branches, defaultBranch }: { branches: string[]; defaultBranch?: string }) {
  return (
    <Form type="appointment" submitLabel="Request Appointment" defaultValues={{ branch: defaultBranch ?? '' }}>
      {({ register, formState: { errors } }) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Your name" required autoComplete="name" error={err(errors.name)} {...register('name')} />
            <PhoneInput label="Mobile number" required error={err(errors.phone)} {...register('phone')} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Showroom"
              required
              options={branches.length ? branches : ['Main showroom']}
              error={err(errors.branch)}
              {...register('branch')}
            />
            <Select label="Purpose of visit" required options={appointmentPurposes} error={err(errors.purpose)} {...register('purpose')} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <DatePicker label="Preferred date" required error={err(errors.preferredDate)} {...register('preferredDate')} />
            <Select label="Preferred time" required options={appointmentTimes} error={err(errors.preferredTime)} {...register('preferredTime')} />
          </div>
          <Input label="Email (optional)" type="email" autoComplete="email" error={err(errors.email)} {...register('email')} />
          <Textarea label="Notes (optional)" rows={3} error={err(errors.notes)} {...register('notes')} />
        </>
      )}
    </Form>
  );
}

export function CustomDesignForm() {
  return (
    <Form type="custom-design" submitLabel="Send My Idea">
      {({ register, formState: { errors } }) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Your name" required autoComplete="name" error={err(errors.name)} {...register('name')} />
            <PhoneInput label="Mobile number" required error={err(errors.phone)} {...register('phone')} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Type of jewellery"
              required
              options={['Necklace', 'Earrings', 'Ring', 'Bangles', 'Bracelet', 'Mangalsutra', 'Pendant', 'Other']}
              error={err(errors.jewelleryType)}
              {...register('jewelleryType')}
            />
            <Input label="Approximate budget (optional)" placeholder="e.g. ₹1–2 lakh" error={err(errors.budget)} {...register('budget')} />
          </div>
          <Input label="Email (optional)" type="email" autoComplete="email" error={err(errors.email)} {...register('email')} />
          <Textarea
            label="Describe your design"
            required
            rows={5}
            hint="After sending, you can attach reference photos in the WhatsApp chat."
            error={err(errors.idea)}
            {...register('idea')}
          />
        </>
      )}
    </Form>
  );
}

export function CallbackRequestForm() {
  return (
    <Form type="callback" submitLabel="Request a Callback" compact>
      {({ register, formState: { errors } }) => (
        <>
          <Input label="Your name" required autoComplete="name" error={err(errors.name)} {...register('name')} />
          <PhoneInput label="Mobile number" required error={err(errors.phone)} {...register('phone')} />
          <Select
            label="Best time to call (optional)"
            options={['Morning', 'Afternoon', 'Evening']}
            placeholder="Any time"
            error={err(errors.preferredTime)}
            {...register('preferredTime')}
          />
        </>
      )}
    </Form>
  );
}

export function NewsletterForm() {
  return (
    <Form type="newsletter" submitLabel="Subscribe" compact>
      {({ register, formState: { errors } }) => (
        <Input
          label="Email for new designs & offers"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          error={err(errors.email)}
          {...register('email')}
        />
      )}
    </Form>
  );
}
