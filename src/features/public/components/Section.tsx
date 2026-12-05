import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function Section({ id, className, children, tone = 'white' }: { id?: string; className?: string; children: ReactNode; tone?: 'white' | 'ice' }) {
  return (
    <section id={id} className={cn('py-20 sm:py-24', tone === 'ice' && 'bg-ice-50', className)}>
      <div className="container">{children}</div>
    </section>
  );
}

export function SectionHeading({ eyebrow, title, description, align = 'left', className }: { eyebrow?: string; title: ReactNode; description?: ReactNode; align?: 'left' | 'center'; className?: string }) {
  return (
    <div className={cn('max-w-2xl', align === 'center' && 'mx-auto text-center', className)}>
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h2 className="mt-3 text-balance font-display text-3xl font-semibold leading-[1.15] tracking-tight text-ink sm:text-[40px]">{title}</h2>
      {description && <p className="mt-4 text-[17px] leading-8 text-ink-muted">{description}</p>}
    </div>
  );
}

export function PageHero({ eyebrow, title, description, children }: { eyebrow: string; title: ReactNode; description?: ReactNode; children?: ReactNode }) {
  return (
    <section className="relative overflow-hidden border-b border-ice-200 bg-gradient-to-b from-ice-50 to-white">
      <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_70%)]" aria-hidden />
      <div className="container relative py-16 sm:py-20">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-3 max-w-3xl text-balance font-display text-4xl font-semibold leading-[1.1] tracking-tight text-ink sm:text-5xl">{title}</h1>
        {description && <p className="mt-5 max-w-2xl text-lg leading-8 text-ink-muted">{description}</p>}
        {children}
      </div>
    </section>
  );
}
