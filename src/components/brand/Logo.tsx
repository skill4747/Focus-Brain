import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn('h-9 w-9', className)} aria-hidden>
      <rect width="40" height="40" rx="10" fill="#2558C7" />
      <path d="M14 11.5c-3.3 0-6 2.6-6 5.9 0 1.3.4 2.5 1.1 3.5A5.3 5.3 0 0 0 12.6 30H15.5V11.5H14Zm12 0c3.3 0 6 2.6 6 5.9 0 1.3-.4 2.5-1.1 3.5A5.3 5.3 0 0 1 27.4 30H24.5V11.5H26Z" fill="#fff" fillOpacity=".96" />
      <path d="M16.8 20.6h2l1.3-3.3 2 6.5 1.3-3.2h2" stroke="#74D0C6" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ to = '/', className, subtitle = true }: { to?: string; className?: string; subtitle?: boolean }) {
  return (
    <Link to={to} className={cn('group inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-offset-4', className)} aria-label="Focus Brain by Dr. Ali — home">
      <LogoMark />
      <span className="flex flex-col leading-none">
        <span className="font-display text-[19px] font-semibold tracking-tight text-ink">Focus Brain</span>
        {subtitle && <span className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.2em] text-teal-700">by Dr. Ali</span>}
      </span>
    </Link>
  );
}
