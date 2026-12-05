import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MailCheck } from 'lucide-react';
import { Alert, Button, Checkbox, Field, Input, FieldError } from '@/components/ui';
import { supabase, assertConfigured } from '@/lib/supabase';
import { env } from '@/lib/env';
import { getErrorMessage } from '@/lib/errors';
import { AuthLayout } from './AuthLayout';
import { PasswordInput } from './PasswordInput';
import { registerSchema, type RegisterValues } from './schemas';

export default function RegisterPage() {
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<RegisterValues>({ resolver: zodResolver(registerSchema) });
  const { errors, isSubmitting } = formState;

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      assertConfigured();
      const { data, error: err } = await supabase.auth.signUp({
        email: values.email,
        password: values.password,
        options: {
          // Display data only. Roles are NEVER read from metadata.
          data: { full_name: values.fullName, phone: values.phone || null },
          emailRedirectTo: `${env.siteUrl}/app`,
        },
      });
      if (err) throw err;
      // With e-mail confirmation enabled Supabase returns no session.
      if (!data.session) setSentTo(values.email);
    } catch (e) {
      setError(getErrorMessage(e));
    }
  });

  if (sentTo) {
    return (
      <AuthLayout title="Confirm your e-mail" footer={<Link to="/login" className="font-medium text-brand-700 hover:underline">Back to sign in</Link>}>
        <div className="rounded-2xl border border-ice-200 bg-ice-50 p-6 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-white text-teal-600 ring-1 ring-ice-200">
            <MailCheck className="h-6 w-6" aria-hidden />
          </div>
          <p className="text-sm leading-6 text-ink-soft">
            We’ve sent a confirmation link to <strong className="text-ink">{sentTo}</strong>. Open it to activate your account, then sign in.
          </p>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Join Focus Brain to practise MCQs, sit mock exams and track your progress."
      footer={
        <>
          Already registered? <Link to="/login" className="font-medium text-brand-700 hover:underline">Sign in</Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {error && <Alert tone="danger">{error}</Alert>}
        <Field label="Full name" htmlFor="fullName" error={errors.fullName?.message} required>
          <Input id="fullName" autoComplete="name" aria-invalid={!!errors.fullName} {...register('fullName')} />
        </Field>
        <Field label="E-mail address" htmlFor="email" error={errors.email?.message} required>
          <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...register('email')} />
        </Field>
        <Field label="Phone number" htmlFor="phone" error={errors.phone?.message} hint="Optional">
          <Input id="phone" type="tel" autoComplete="tel" aria-invalid={!!errors.phone} {...register('phone')} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Password" htmlFor="password" error={errors.password?.message} required>
            <PasswordInput id="password" autoComplete="new-password" aria-invalid={!!errors.password} {...register('password')} />
          </Field>
          <Field label="Confirm password" htmlFor="confirmPassword" error={errors.confirmPassword?.message} required>
            <PasswordInput id="confirmPassword" autoComplete="new-password" aria-invalid={!!errors.confirmPassword} {...register('confirmPassword')} />
          </Field>
        </div>
        <p className="-mt-2 text-xs text-ink-muted">At least 8 characters, including a letter and a number.</p>
        <div>
          <Checkbox
            {...register('acceptTerms')}
            label={
              <span className="font-normal text-ink-soft">
                I agree to the <Link to="/terms" target="_blank" className="font-medium text-brand-700 hover:underline">Terms and Conditions</Link> and{' '}
                <Link to="/privacy" target="_blank" className="font-medium text-brand-700 hover:underline">Privacy Policy</Link>.
              </span>
            }
          />
          <FieldError message={errors.acceptTerms?.message} />
        </div>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>Create account</Button>
      </form>
    </AuthLayout>
  );
}
