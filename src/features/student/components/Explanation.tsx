import { BookOpen, ExternalLink, Lightbulb } from 'lucide-react';
import type { Reference } from '@/types/domain';

export function Explanation({ explanation, references }: { explanation: string | null | undefined; references?: Reference[] | null }) {
  const hasExplanation = !!explanation?.trim();
  return (
    <div className="rounded-xl border border-ice-200 bg-ice-50/70 p-5">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-teal-700">
        <Lightbulb className="h-4 w-4" aria-hidden /> Explanation
      </p>
      {hasExplanation ? (
        <p className="mt-2 whitespace-pre-line text-[15px] leading-7 text-ink-soft">{explanation}</p>
      ) : (
        <p className="mt-2 text-sm text-ink-muted">No explanation has been added for this question yet.</p>
      )}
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
