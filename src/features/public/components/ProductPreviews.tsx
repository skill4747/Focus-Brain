import { Bookmark, CheckCircle2, Clock, Flag, Target, TrendingUp, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Static interface previews used for marketing. They illustrate the product's
 * layout only and are explicitly labelled as previews with sample figures.
 */
export function QuestionPreview({ className }: { className?: string }) {
  const options = [
    { label: 'A', body: 'Rapid sodium influx', state: 'idle' },
    { label: 'B', body: 'Calcium influx through L-type channels', state: 'correct' },
    { label: 'C', body: 'Potassium efflux through delayed rectifiers', state: 'idle' },
    { label: 'D', body: 'Chloride influx', state: 'idle' },
  ];
  return (
    <div className={cn('rounded-2xl border border-ice-200 bg-white p-5 shadow-raised', className)} aria-hidden>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-medium text-brand-700 ring-1 ring-inset ring-brand-200/60">Physiology</span>
          <span className="text-[11px] text-ink-faint">Cardiovascular</span>
        </div>
        <Bookmark className="h-4 w-4 fill-brand-600 text-brand-600" />
      </div>
      <p className="mt-4 text-[14px] font-medium leading-6 text-ink">
        Which ionic current is chiefly responsible for the plateau phase (phase 2) of the ventricular myocyte action potential?
      </p>
      <ul className="mt-4 space-y-2">
        {options.map((o) => (
          <li
            key={o.label}
            className={cn(
              'flex items-center gap-3 rounded-xl border px-3 py-2.5 text-[13px]',
              o.state === 'correct' ? 'border-emerald-300 bg-emerald-50/70 text-emerald-900' : 'border-ice-200 text-ink-soft',
            )}
          >
            <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold', o.state === 'correct' ? 'bg-emerald-600 text-white' : 'bg-ice-100 text-ink-muted')}>
              {o.label}
            </span>
            <span className="flex-1">{o.body}</span>
            {o.state === 'correct' && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
          </li>
        ))}
      </ul>
      <div className="mt-4 rounded-xl bg-ice-50 p-3.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-700">Explanation</p>
        <p className="mt-1 text-[12.5px] leading-5 text-ink-soft">
          Slow inward Ca²⁺ current through L-type channels balances K⁺ efflux, sustaining depolarisation and triggering excitation–contraction coupling.
        </p>
      </div>
    </div>
  );
}

export function ExamTimerPreview({ className }: { className?: string }) {
  return (
    <div className={cn('rounded-2xl border border-ice-200 bg-white p-4 shadow-raised', className)} aria-hidden>
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700"><Clock className="h-4 w-4" /></span>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-faint">Mock exam · Time left</p>
          <p className="font-display text-xl font-semibold tabular-nums text-ink">02:41:07</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-10 gap-1">
        {Array.from({ length: 30 }).map((_, i) => (
          <span
            key={i}
            className={cn(
              'h-4 rounded-[4px]',
              i === 12 ? 'bg-amber-400' : i < 17 ? 'bg-brand-600' : i === 17 ? 'ring-2 ring-brand-500 bg-white' : 'bg-ice-200',
            )}
          />
        ))}
      </div>
      <div className="mt-3 flex items-center gap-3 text-[11px] text-ink-muted">
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-brand-600" />Answered</span>
        <span className="flex items-center gap-1"><Flag className="h-3 w-3 text-amber-500" />Flagged</span>
      </div>
    </div>
  );
}

export function DashboardPreview() {
  const stats = [
    { label: 'Questions attempted', value: '1,248', icon: Target },
    { label: 'Correct', value: '912', icon: CheckCircle2 },
    { label: 'Incorrect', value: '336', icon: XCircle },
    { label: 'Accuracy', value: '73%', icon: TrendingUp },
  ];
  const subjects = [
    { name: 'Internal Medicine', v: 78 },
    { name: 'Pharmacology', v: 64 },
    { name: 'Physiology', v: 82 },
    { name: 'Pathology', v: 58 },
    { name: 'Surgery', v: 71 },
  ];
  const bars = [32, 45, 28, 60, 52, 74, 66, 40, 58, 80, 72, 64, 90, 76];
  return (
    <div className="overflow-hidden rounded-3xl border border-ice-200 bg-white shadow-raised" aria-hidden>
      <div className="flex items-center gap-2 border-b border-ice-200 bg-ice-50 px-5 py-3">
        <span className="h-2.5 w-2.5 rounded-full bg-ice-300" />
        <span className="h-2.5 w-2.5 rounded-full bg-ice-300" />
        <span className="h-2.5 w-2.5 rounded-full bg-ice-300" />
        <span className="ml-3 text-[11px] font-medium text-ink-faint">Student dashboard</span>
      </div>
      <div className="grid gap-4 p-5 sm:p-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="rounded-xl border border-ice-200 p-3.5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] text-ink-muted">{s.label}</p>
                <s.icon className="h-3.5 w-3.5 text-brand-500" />
              </div>
              <p className="mt-1.5 font-display text-xl font-semibold text-ink">{s.value}</p>
            </div>
          ))}
        </div>
        <div className="grid gap-3 lg:grid-cols-5">
          <div className="rounded-xl border border-ice-200 p-4 lg:col-span-3">
            <p className="text-[12px] font-semibold text-ink">Daily practice</p>
            <div className="mt-4 flex h-28 items-end gap-1.5">
              {bars.map((b, i) => (
                <span key={i} className="flex-1 rounded-t-[4px] bg-gradient-to-t from-brand-600 to-brand-400" style={{ height: `${b}%` }} />
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-ice-200 p-4 lg:col-span-2">
            <p className="text-[12px] font-semibold text-ink">Subject accuracy</p>
            <ul className="mt-3 space-y-2.5">
              {subjects.map((s) => (
                <li key={s.name}>
                  <div className="flex justify-between text-[11px] text-ink-muted"><span>{s.name}</span><span>{s.v}%</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-ice-200"><div className={cn('h-full rounded-full', s.v >= 70 ? 'bg-teal-500' : 'bg-amber-400')} style={{ width: `${s.v}%` }} /></div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
