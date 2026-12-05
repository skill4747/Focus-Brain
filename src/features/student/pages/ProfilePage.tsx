import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, Card, CardBody, CardFooter, CardHeader, DescriptionList, Field, Input, PageHeader, useToast } from '@/components/ui';
import { ROLE_LABELS, useAuth } from '@/features/auth/AuthProvider';
import { PasswordInput } from '@/features/auth/PasswordInput';
import { passwordSchema } from '@/features/auth/schemas';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { supabase } from '@/lib/supabase';
import { formatDate } from '@/lib/utils';

const profileSchema = z.object({
  full_name: z.string().trim().min(2, 'Enter your full name').max(120),
  phone: z.string().trim().max(30).regex(/^[+0-9 ()-]*$/, 'Use digits, spaces and + ( ) - only'),
  institution: z.string().trim().max(160),
  training_level: z.string().trim().max(80),
  target_exam: z.string().trim().max(120),
});
type ProfileValues = z.infer<typeof profileSchema>;

const passwordFormSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });
type PasswordValues = z.infer<typeof passwordFormSchema>;

export default function ProfilePage() {
  useDocumentTitle('My profile');
  const { profile, role, refreshProfile } = useAuth();
  const toast = useToast();
  const form = useForm<ProfileValues>({ resolver: zodResolver(profileSchema) });
  const pwForm = useForm<PasswordValues>({ resolver: zodResolver(passwordFormSchema) });

  useEffect(() => {
    if (profile) {
      form.reset({
        full_name: profile.full_name ?? '',
        phone: profile.phone ?? '',
        institution: profile.institution ?? '',
        training_level: profile.training_level ?? '',
        target_exam: profile.target_exam ?? '',
      });
    }
  }, [profile, form]);

  const saveProfile = form.handleSubmit(async (values) => {
    if (!profile) return;
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: values.full_name,
        phone: values.phone || null,
        institution: values.institution || null,
        training_level: values.training_level || null,
        target_exam: values.target_exam || null,
      })
      .eq('id', profile.id);
    if (error) return toast.fromError(error, 'Profile not saved');
    await refreshProfile();
    toast.success('Profile updated');
  });

  const changePassword = pwForm.handleSubmit(async ({ password }) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return toast.fromError(error, 'Password not changed');
    pwForm.reset({ password: '', confirm: '' });
    toast.success('Password changed');
  });

  const e = form.formState.errors;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader eyebrow="Account" title="My profile" />
      <Card>
        <CardHeader title="Account" />
        <CardBody>
          <DescriptionList items={[
            { label: 'E-mail', value: profile?.email },
            { label: 'Role', value: role ? ROLE_LABELS[role] : '—' },
            { label: 'Member since', value: formatDate(profile?.created_at) },
          ]} />
        </CardBody>
      </Card>
      <Card>
        <form onSubmit={saveProfile} noValidate>
          <CardHeader title="Personal details" description="Used to personalise your experience." />
          <CardBody className="grid gap-5 sm:grid-cols-2">
            <Field label="Full name" htmlFor="pf-name" error={e.full_name?.message} required className="sm:col-span-2">
              <Input id="pf-name" autoComplete="name" aria-invalid={!!e.full_name} {...form.register('full_name')} />
            </Field>
            <Field label="Phone" htmlFor="pf-phone" error={e.phone?.message}>
              <Input id="pf-phone" type="tel" autoComplete="tel" {...form.register('phone')} />
            </Field>
            <Field label="Institution" htmlFor="pf-inst" error={e.institution?.message}>
              <Input id="pf-inst" {...form.register('institution')} />
            </Field>
            <Field label="Training level" htmlFor="pf-level" error={e.training_level?.message} hint="e.g. Final-year student, Intern, Resident">
              <Input id="pf-level" {...form.register('training_level')} />
            </Field>
            <Field label="Target examination" htmlFor="pf-exam" error={e.target_exam?.message}>
              <Input id="pf-exam" {...form.register('target_exam')} />
            </Field>
          </CardBody>
          <CardFooter><Button type="submit" loading={form.formState.isSubmitting} disabled={!form.formState.isDirty}>Save changes</Button></CardFooter>
        </form>
      </Card>
      <Card>
        <form onSubmit={changePassword} noValidate>
          <CardHeader title="Change password" />
          <CardBody className="grid gap-5 sm:grid-cols-2">
            <Field label="New password" htmlFor="pw-new" error={pwForm.formState.errors.password?.message}>
              <PasswordInput id="pw-new" autoComplete="new-password" {...pwForm.register('password')} />
            </Field>
            <Field label="Confirm new password" htmlFor="pw-confirm" error={pwForm.formState.errors.confirm?.message}>
              <PasswordInput id="pw-confirm" autoComplete="new-password" {...pwForm.register('confirm')} />
            </Field>
          </CardBody>
          <CardFooter><Button type="submit" variant="outline" loading={pwForm.formState.isSubmitting}>Update password</Button></CardFooter>
        </form>
      </Card>
    </div>
  );
}
