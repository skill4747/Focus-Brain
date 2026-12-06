import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface AccuracyRow {
  key: string;
  label: ReactNode;
  /** 0–100 */
  value: number;
  detail?: ReactNode;
}

function accuracyTone(value: number, threshold = 70) {
  return value >= threshold ? 'bg-teal-500' : value >= 50 ? 'bg-brand-500' : 'bg-amber-500';
}

/**
 * Accuracy as plain, labelled bars, readable with one row or twenty, with an
 * optional reference mark (e.g. the pass mark). No chart library needed.
 */
export function AccuracyBars({ rows, mark, markLabel, threshold = 70, className }: { rows: AccuracyRow[]; mark?: number; markLabel?: string; threshold?: number; className?: string }) {
  return (
    <ul className={cn('space-y-4', className)}>
      {rows.map((r) => {
        const v = Math.max(0, Math.min(100, r.value));
        return (
          <li key={r.key}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate font-medium text-ink">{r.label}</span>
              <span className="shrink-0 font-semibold tabular-nums text-ink">{Math.round(v)}%</span>
            </div>
            <div
              className="relative mt-1.5 h-2.5 rounded-full bg-ice-200"
              role="meter"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(v)}
              aria-label={typeof r.label === 'string' ? `${r.label} accuracy` : 'Accuracy'}
            >
              <div className={cn('h-full rounded-full transition-[width] duration-500', accuracyTone(v, threshold))} style={{ width: `${v}%` }} />
              {mark != null && (
                <span className="absolute -top-1 h-[18px] w-0.5 rounded bg-ink/70" style={{ left: `calc(${Math.max(0, Math.min(100, mark))}% - 1px)` }} title={markLabel} aria-hidden />
              )}
            </div>
            {r.detail && <p className="mt-1.5 text-xs text-ink-muted">{r.detail}</p>}
          </li>
        );
      })}
    </ul>
  );
}
