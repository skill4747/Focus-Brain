import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Button, Field, Input } from '@/components/ui';
import { supabase, assertConfigured } from '@/lib/supabase';
import { env } from '@/lib/env';
import { getErrorMessage } from '@/lib/errors';
import { AuthLayout } from './AuthLayout';
import { forgotSchema, type ForgotValues } from './schemas';

export default function ForgotPasswordPage() {
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const { register, handleSubmit, formState } = useForm<ForgotValues>({ resolver: zodResolver(forgotSchema) });

  const onSubmit = handleSubmit(async ({ email }) => {
    setError(null);
    try {
      assertConfigured();
      const { error: err } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${env.siteUrl}/reset-password` });
      if (err) throw err;
      setSent(true);
    } catch (e) {
      setError(getErrorMessage(e));
    }
  });

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter the e-mail address linked to your account and we’ll send you a secure reset link."
      footer={<Link to="/login" className="font-medium text-brand-700 hover:underline">Back to sign in</Link>}
    >
      {sent ? (
        <Alert tone="success" title="Check your inbox">
          If an account exists for that address, a password reset link is on its way. The link expires after a short time.
        </Alert>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="E-mail address" htmlFor="email" error={formState.errors.email?.message} required>
            <Input id="email" type="email" autoComplete="email" aria-invalid={!!formState.errors.email} {...register('email')} />
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>Send reset link</Button>
        </form>
      )}
    </AuthLayout>
  );
}
