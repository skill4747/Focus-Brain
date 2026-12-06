import { BookOpen, CheckCircle2, ExternalLink, Lightbulb, XCircle } from 'lucide-react';
import type { QuestionMediaItem, Reference } from '@/types/domain';
import { QuestionFigures } from '@/features/media/QuestionFigures';
import { cn } from '@/lib/utils';
import { parseExplanation, type ExplanationSection, type SectionTone } from './explanationFormat';

const toneStyle: Record<SectionTone, { icon: typeof Lightbulb | null; heading: string }> = {
  correct: { icon: CheckCircle2, heading: 'text-emerald-800' },
  incorrect: { icon: XCircle, heading: 'text-rose-800' },
  concept: { icon: Lightbulb, heading: 'text-teal-800' },
  neutral: { icon: null, heading: 'text-ink' },
};

function Section({ section, correctOption, selectedOption }: { section: ExplanationSection; correctOption?: string | null; selectedOption?: string | null }) {
  const style = toneStyle[section.tone];
  const Icon = style.icon;
  return (
    <section className={cn(section.tone === 'concept' && 'rounded-lg border border-teal-100 bg-teal-50/60 p-4')}>
      {section.heading && (
        <h4 className={cn('mb-1.5 flex items-center gap-1.5 text-sm font-semibold', style.heading)}>
          {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden />}
          {section.heading}
        </h4>
      )}
      <div className="space-y-2 text-[15px] leading-7 text-ink-soft">
        {section.lines.map((l, i) => {
          if (l.kind === 'text') return <p key={i}>{l.text}</p>;
          if (l.kind === 'option') {
            const isCorrect = l.label === correctOption;
            const isChosen = l.label === selectedOption;
            return (
              <div key={i} className={cn('flex gap-3 rounded-lg px-3 py-2', isChosen && !isCorrect ? 'bg-rose-50 ring-1 ring-rose-100' : 'bg-white/70 ring-1 ring-ice-200')}>
                <span className={cn('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold', isCorrect ? 'bg-emerald-600 text-white' : 'bg-ice-200 text-ink-soft')}>{l.label}</span>
                <p className="min-w-0">
                  {isChosen && <span className="mr-1.5 text-xs font-semibold uppercase tracking-wide text-rose-700">Your answer ·</span>}
                  {l.text}
                </p>
              </div>
            );
          }
          // Consecutive bullets are rendered together as one list.
          if (i > 0 && section.lines[i - 1].kind === 'bullet') return null;
          const run: string[] = [];
          for (let j = i; j < section.lines.length && section.lines[j].kind === 'bullet'; j++) run.push((section.lines[j] as { text: string }).text);
          return (
            <ul key={i} className="list-disc space-y-1 pl-5 marker:text-ink-faint">
              {run.map((t, k) => <li key={k}>{t}</li>)}
            </ul>
          );
        })}
      </div>
    </section>
  );
}

export function Explanation({ explanation, references, correctOption, selectedOption, figures }: {
  explanation: string | null | undefined;
  /** Images attached to the explanation (diagrams, annotated images). */
  figures?: QuestionMediaItem[];
  references?: Reference[] | null;
  correctOption?: string | null;
  selectedOption?: string | null;
}) {
  const sections = explanation?.trim() ? parseExplanation(explanation) : [];
  return (
    <div className="rounded-xl border border-ice-200 bg-ice-50/70 p-5">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-teal-700">
        <Lightbulb className="h-4 w-4" aria-hidden /> Explanation
      </p>
      {sections.length ? (
        <div className="mt-3 space-y-4">
          {sections.map((s, i) => <Section key={i} section={s} correctOption={correctOption} selectedOption={selectedOption} />)}
        </div>
      ) : (
        !figures?.length && <p className="mt-2 text-sm text-ink-muted">No explanation has been added for this question yet.</p>
      )}
      {figures && figures.length > 0 && <QuestionFigures items={figures} className="mt-4" />}
      {references && references.length > 0 && (
        <div className="mt-4 border-t border-ice-200 pt-4">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
            <BookOpen className="h-3.5 w-3.5" aria-hidden /> References
          </p>
          <ul className="mt-2 space-y-1.5 text-sm text-ink-soft">
            {references.map((r, i) => (
              <li key={i}>
                {r.url ? (
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-700 hover:underline">
                    {r.citation} <ExternalLink className="h-3 w-3" aria-hidden />
                  </a>
                ) : (
                  r.citation
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
