import type { ReactNode } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { Alert } from '@/components/ui';
import { env } from '@/lib/env';

const points = [
  'Subject-wise MCQ practice with instant feedback',
  'Clear explanations after every answer',
  'Timed, full-length mock examinations',
  'Analytics that reveal your weak areas',
];

export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_minmax(0,560px)]">
      <div className="relative hidden overflow-hidden bg-brand-900 lg:block">
        <div className="absolute inset-0 bg-grid opacity-[0.35] [background-size:40px_40px] [filter:invert(1)]" aria-hidden />
        <div className="absolute -right-32 -top-32 h-[420px] w-[420px] rounded-full bg-teal-400/20 blur-3xl" aria-hidden />
        <div className="absolute -bottom-40 left-10 h-[380px] w-[380px] rounded-full bg-brand-400/25 blur-3xl" aria-hidden />
        <div className="relative flex h-full flex-col justify-between p-12 xl:p-16">
          <div className="[&_span]:!text-white [&_.text-teal-700]:!text-teal-300">
            <Logo />
          </div>
          <div className="max-w-md">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-300">Medical examination preparation</p>
            <h2 className="mt-4 font-display text-4xl font-semibold leading-tight text-white">Prepare with focus. Perform with confidence.</h2>
            <ul className="mt-8 space-y-3.5">
              {points.map((p) => (
                <li key={p} className="flex items-start gap-3 text-[15px] text-brand-100">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-teal-300" aria-hidden />
                  {p}
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs text-brand-200/80">© {new Date().getFullYear()} Focus Brain by Dr. Ali</p>
        </div>
      </div>
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-[400px]">
          <div className="mb-10 lg:hidden">
            <Logo />
          </div>
          <h1 className="font-display text-[28px] font-semibold tracking-tight text-ink">{title}</h1>
          {subtitle && <p className="mt-2 text-sm leading-6 text-ink-muted">{subtitle}</p>}
          {!env.isSupabaseConfigured && (
            <Alert tone="warning" className="mt-6" title="Backend not configured">
              Sign-in is unavailable until the Supabase environment variables are set.
            </Alert>
          )}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 text-center text-sm text-ink-muted">{footer}</div>}
        </div>
      </div>
    </div>
  );
}
