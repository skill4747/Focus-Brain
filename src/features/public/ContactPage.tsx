import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { Alert, Button, Field, Input, Textarea } from '@/components/ui';
import { getErrorMessage } from '@/lib/errors';
import { site } from '@/content/site';
import { PageHero, Section } from './components/Section';
import { submitContactMessage } from './api';

export const contactSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your name').max(120),
  email: z.string().trim().email('Enter a valid e-mail address').max(320),
  phone: z.string().trim().max(30).regex(/^[+0-9 ()-]*$/, 'Use digits, spaces and + ( ) - only').optional().or(z.literal('')),
  subject: z.string().trim().min(2, 'Enter a subject').max(200),
  message: z.string().trim().min(10, 'Please write at least 10 characters').max(5000, 'Maximum 5000 characters'),
  website: z.string().optional(), // honeypot
});
type ContactValues = z.infer<typeof contactSchema>;

export default function ContactPage() {
  const openedAt = useRef(Date.now());
  const [status, setStatus] = useState<'idle' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, reset, formState, watch } = useForm<ContactValues>({ resolver: zodResolver(contactSchema) });
  const { errors, isSubmitting } = formState;
  const messageLength = watch('message')?.length ?? 0;
  const { contact } = site;

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      await submitContactMessage({ ...values, elapsedMs: Date.now() - openedAt.current });
      setStatus('sent');
      reset();
    } catch (e) {
      setError(getErrorMessage(e));
    }
  });

  const channels = [
    contact.email && { icon: Mail, label: 'E-mail', value: contact.email, href: `mailto:${contact.email}` },
    contact.phone && { icon: Phone, label: 'Phone', value: contact.phone, href: `tel:${contact.phone}` },
    contact.whatsapp && { icon: MessageCircle, label: 'WhatsApp', value: contact.whatsapp, href: `https://wa.me/${contact.whatsapp.replace(/\D/g, '')}` },
    contact.address && { icon: MapPin, label: 'Address', value: contact.address },
    contact.hours && { icon: Clock, label: 'Hours', value: contact.hours },
  ].filter(Boolean) as { icon: typeof Mail; label: string; value: string; href?: string }[];

  return (
    <>
      <PageHero eyebrow="Contact" title="We’d like to hear from you" description="Questions about the platform, subscriptions or content? Send a message and the Focus Brain team will get back to you." />
      <Section>
        <div className="grid gap-12 lg:grid-cols-[1fr_380px]">
          <div className="rounded-3xl border border-ice-200 bg-white p-6 shadow-card sm:p-10">
            {status === 'sent' ? (
              <div className="py-10 text-center" role="status">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600"><CheckCircle2 className="h-7 w-7" aria-hidden /></span>
                <h2 className="mt-5 font-display text-2xl font-semibold text-ink">Thank you — message received</h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-ink-muted">We’ll reply to the e-mail address you provided as soon as possible.</p>
                <Button variant="outline" className="mt-6" onClick={() => { openedAt.current = Date.now(); setStatus('idle'); }}>Send another message</Button>
              </div>
            ) : (
              <form onSubmit={onSubmit} noValidate className="space-y-5">
                <h2 className="font-display text-2xl font-semibold text-ink">Send a message</h2>
                {error && <Alert tone="danger">{error}</Alert>}
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Full name" htmlFor="c-name" error={errors.fullName?.message} required>
                    <Input id="c-name" autoComplete="name" aria-invalid={!!errors.fullName} {...register('fullName')} />
                  </Field>
                  <Field label="E-mail address" htmlFor="c-email" error={errors.email?.message} required>
                    <Input id="c-email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...register('email')} />
                  </Field>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Phone" htmlFor="c-phone" error={errors.phone?.message} hint="Optional">
                    <Input id="c-phone" type="tel" autoComplete="tel" aria-invalid={!!errors.phone} {...register('phone')} />
                  </Field>
                  <Field label="Subject" htmlFor="c-subject" error={errors.subject?.message} required>
                    <Input id="c-subject" aria-invalid={!!errors.subject} {...register('subject')} />
                  </Field>
                </div>
                <Field label="Message" htmlFor="c-message" error={errors.message?.message} hint={`${messageLength} / 5000`} required>
                  <Textarea id="c-message" rows={6} aria-invalid={!!errors.message} {...register('message')} />
                </Field>
                {/* Honeypot: hidden from people, attractive to bots. */}
                <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden>
                  <label htmlFor="c-website">Website</label>
                  <input id="c-website" tabIndex={-1} autoComplete="off" {...register('website')} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                  <p className="text-xs text-ink-muted">By sending this form you agree to our handling of your data as described in the Privacy Policy.</p>
                  <Button type="submit" size="lg" loading={isSubmitting}>Send message</Button>
                </div>
              </form>
            )}
          </div>
          <aside className="space-y-4">
            <div className="rounded-3xl bg-ice-50 p-7">
              <h2 className="text-base font-semibold text-ink">Contact details</h2>
              {channels.length ? (
                <ul className="mt-5 space-y-4">
                  {channels.map((c) => (
                    <li key={c.label} className="flex gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-brand-700 ring-1 ring-ice-200"><c.icon className="h-4 w-4" aria-hidden /></span>
                      <div>
                        <p className="text-xs text-ink-muted">{c.label}</p>
                        {c.href ? <a href={c.href} className="text-sm font-medium text-ink hover:text-brand-700">{c.value}</a> : <p className="text-sm font-medium text-ink">{c.value}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm leading-6 text-ink-muted">The contact form is the fastest way to reach us. Messages go directly to the Focus Brain team.</p>
              )}
            </div>
          </aside>
        </div>
      </Section>
    </>
  );
}
