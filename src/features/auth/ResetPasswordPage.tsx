import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Button, Field, PageLoader } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { env } from '@/lib/env';
import { getErrorMessage } from '@/lib/errors';
import { AuthLayout } from './AuthLayout';
import { PasswordInput } from './PasswordInput';
import { resetSchema, type ResetValues } from './schemas';
import { useToast } from '@/components/ui';

export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [ready, setReady] = useState<'checking' | 'ok' | 'invalid'>('checking');
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<ResetValues>({ resolver: zodResolver(resetSchema) });

  useEffect(() => {
    if (!env.isSupabaseConfigured) {
      setReady('invalid');
      return;
    }
    // The recovery link signs the user in (PKCE code exchange happens automatically).
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || session) setReady('ok');
    });
    const timer = setTimeout(async () => {
      const { data } = await supabase.auth.getSession();
      setReady(data.session ? 'ok' : 'invalid');
    }, 1200);
    return () => {
      sub.subscription.unsubscribe();
      clearTimeout(timer);
    };
  }, []);

  const onSubmit = handleSubmit(async ({ password }) => {
    setError(null);
    try {
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) throw err;
      toast.success('Password updated', 'You are now signed in with your new password.');
      navigate('/app', { replace: true });
    } catch (e) {
      setError(getErrorMessage(e));
    }
  });

  return (
    <AuthLayout title="Choose a new password" footer={<Link to="/login" className="font-medium text-brand-700 hover:underline">Back to sign in</Link>}>
      {ready === 'checking' && <PageLoader label="Verifying your reset link…" />}
      {ready === 'invalid' && (
        <Alert tone="danger" title="This link is invalid or has expired">
          Please <Link to="/forgot-password" className="font-medium underline">request a new reset link</Link>.
        </Alert>
      )}
      {ready === 'ok' && (
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="New password" htmlFor="password" error={formState.errors.password?.message} hint="At least 8 characters, including a letter and a number." required>
            <PasswordInput id="password" autoComplete="new-password" aria-invalid={!!formState.errors.password} {...register('password')} />
          </Field>
          <Field label="Confirm new password" htmlFor="confirmPassword" error={formState.errors.confirmPassword?.message} required>
            <PasswordInput id="confirmPassword" autoComplete="new-password" aria-invalid={!!formState.errors.confirmPassword} {...register('confirmPassword')} />
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>Update password</Button>
        </form>
      )}
    </AuthLayout>
  );
}
