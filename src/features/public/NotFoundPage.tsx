import { Compass } from 'lucide-react';
import { ButtonLink } from '@/components/ui';

export default function NotFoundPage() {
  return (
    <div className="container flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700"><Compass className="h-7 w-7" aria-hidden /></span>
      <p className="mt-6 text-sm font-semibold text-teal-700">404</p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-ink">Page not found</h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-ink-muted">The page you’re looking for doesn’t exist or may have moved.</p>
      <div className="mt-8 flex gap-3">
        <ButtonLink to="/">Go home</ButtonLink>
        <ButtonLink to="/contact" variant="outline">Contact us</ButtonLink>
      </div>
    </div>
  );
}
