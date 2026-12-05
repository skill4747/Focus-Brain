import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Button, Field, Input } from '@/components/ui';
import { supabase, assertConfigured } from '@/lib/supabase';
import { getErrorMessage } from '@/lib/errors';
import { AuthLayout } from './AuthLayout';
import { PasswordInput } from './PasswordInput';
import { loginSchema, type LoginValues } from './schemas';

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });
  const { errors, isSubmitting } = formState;

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      assertConfigured();
      const { error: err } = await supabase.auth.signInWithPassword({ email: values.email, password: values.password });
      if (err) throw err;
      // Redirect is handled by <RedirectIfAuthenticated> once the session is set.
    } catch (e) {
      setError(getErrorMessage(e));
    }
  });

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to continue your preparation."
      footer={
        <>
          New to Focus Brain?{' '}
          <Link to="/register" className="font-medium text-brand-700 hover:underline">Create a free account</Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {error && <Alert tone="danger">{error}</Alert>}
        <Field label="E-mail address" htmlFor="email" error={errors.email?.message} required>
          <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} aria-describedby="email-error" {...register('email')} />
        </Field>
        <Field label="Password" htmlFor="password" error={errors.password?.message} required>
          <PasswordInput id="password" autoComplete="current-password" aria-invalid={!!errors.password} {...register('password')} />
        </Field>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-sm font-medium text-brand-700 hover:underline">Forgot your password?</Link>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>Sign in</Button>
      </form>
    </AuthLayout>
  );
}
