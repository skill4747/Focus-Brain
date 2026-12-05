import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type BadgeTone = 'neutral' | 'brand' | 'teal' | 'success' | 'warning' | 'danger' | 'muted';

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-ice-100 text-ink-soft ring-ice-300/60',
  brand: 'bg-brand-50 text-brand-700 ring-brand-200/60',
  teal: 'bg-teal-50 text-teal-700 ring-teal-200/70',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-200/70',
  warning: 'bg-amber-50 text-amber-800 ring-amber-200/70',
  danger: 'bg-rose-50 text-rose-700 ring-rose-200/70',
  muted: 'bg-white text-ink-muted ring-ice-300',
};

export function Badge({ tone = 'neutral', children, className, dot }: { tone?: BadgeTone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset', tones[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" aria-hidden />}
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { tone: BadgeTone; label: string }> = {
    published: { tone: 'success', label: 'Published' },
    draft: { tone: 'warning', label: 'Draft' },
    archived: { tone: 'muted', label: 'Archived' },
    active: { tone: 'success', label: 'Active' },
    suspended: { tone: 'danger', label: 'Suspended' },
    in_progress: { tone: 'brand', label: 'In progress' },
    submitted: { tone: 'teal', label: 'Submitted' },
    new: { tone: 'brand', label: 'New' },
    read: { tone: 'neutral', label: 'Read' },
    resolved: { tone: 'success', label: 'Resolved' },
  };
  const entry = map[status] ?? { tone: 'neutral' as BadgeTone, label: status };
  return <Badge tone={entry.tone} dot>{entry.label}</Badge>;
}

export function DifficultyBadge({ value }: { value: string | null | undefined }) {
  if (!value) return null;
  const tone: BadgeTone = value === 'easy' ? 'teal' : value === 'medium' ? 'brand' : 'warning';
  return <Badge tone={tone} className="capitalize">{value}</Badge>;
}
