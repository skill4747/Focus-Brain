import { CheckCircle2, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { OptionLabel } from '@/types/database';

export type OptionState = 'idle' | 'selected' | 'correct' | 'incorrect' | 'muted';

export function OptionButton({
  label, body, state, disabled, onSelect, name,
}: { label: OptionLabel; body: string; state: OptionState; disabled?: boolean; onSelect?: () => void; name: string }) {
  return (
    <label
      className={cn(
        'group relative flex w-full cursor-pointer items-start gap-3.5 rounded-xl border px-4 py-3.5 text-left text-[15px] leading-6 transition-all',
        state === 'idle' && 'border-ice-300 bg-white text-ink-soft hover:border-brand-300 hover:bg-brand-50/30',
        state === 'selected' && 'border-brand-500 bg-brand-50/60 text-ink ring-1 ring-brand-500',
        state === 'correct' && 'border-emerald-400 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-400',
        state === 'incorrect' && 'border-rose-300 bg-rose-50 text-rose-950 ring-1 ring-rose-300',
        state === 'muted' && 'border-ice-200 bg-white text-ink-muted',
        disabled && 'cursor-default',
      )}
    >
      <input type="radio" name={name} value={label} className="sr-only" checked={state === 'selected'} onChange={() => onSelect?.()} disabled={disabled} />
      <span
        className={cn(
          'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[13px] font-semibold transition-colors',
          state === 'idle' && 'bg-ice-100 text-ink-muted group-hover:bg-brand-100 group-hover:text-brand-700',
          state === 'selected' && 'bg-brand-600 text-white',
          state === 'correct' && 'bg-emerald-600 text-white',
          state === 'incorrect' && 'bg-rose-600 text-white',
          state === 'muted' && 'bg-ice-100 text-ink-faint',
        )}
        aria-hidden
      >
        {label}
      </span>
      <span className="flex-1 pt-0.5">{body}</span>
      {state === 'correct' && <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-emerald-600" aria-label="Correct answer" />}
      {state === 'incorrect' && <XCircle className="mt-1 h-5 w-5 shrink-0 text-rose-600" aria-label="Your answer (incorrect)" />}
    </label>
  );
}
