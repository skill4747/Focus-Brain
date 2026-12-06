import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, History, XCircle } from 'lucide-react';
import { Alert, Badge, Button, DifficultyBadge } from '@/components/ui';
import { getErrorMessage } from '@/lib/errors';
import { cn, formatRelative } from '@/lib/utils';
import type { OptionLabel, PracticeMode } from '@/types/database';
import type { PracticeFeedback, PracticeQuestion } from '@/types/domain';
import { useSubmitAnswer } from '../api';
import { useQuestionMedia } from '@/features/media/api';
import { QuestionFigures } from '@/features/media/QuestionFigures';
import { explanationFigures, stemFigures } from '@/features/media/mediaFiles';
import { BookmarkButton } from './BookmarkButton';
import { Explanation } from './Explanation';
import { OptionButton, type OptionState } from './OptionButton';

interface QuestionCardProps {
  question: PracticeQuestion;
  mode?: PracticeMode;
  index?: number;
  total?: number;
  onAnswered?: (feedback: PracticeFeedback) => void;
  /** Show a previously received result (e.g. when navigating back in a session). */
  initialFeedback?: PracticeFeedback | null;
  footer?: React.ReactNode;
  className?: string;
}

/** Practice a single MCQ: select → submit → server-graded feedback with explanation. */
export function QuestionCard({ question, mode = 'practice', index, total, onAnswered, initialFeedback = null, footer, className }: QuestionCardProps) {
  const [selected, setSelected] = useState<OptionLabel | null>(initialFeedback?.selected_option ?? null);
  const [feedback, setFeedback] = useState<PracticeFeedback | null>(initialFeedback);
  const [error, setError] = useState<string | null>(null);
  const startedAt = useRef(Date.now());
  const submit = useSubmitAnswer();
  // Explanation images become visible once the question has been answered.
  const media = useQuestionMedia([question.id], feedback ? 'answered' : 'open');
  const items = media.data?.[question.id];

  useEffect(() => {
    setSelected(initialFeedback?.selected_option ?? null);
    setFeedback(initialFeedback);
    setError(null);
    startedAt.current = Date.now();
    // Only reset when the question changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question.id]);

  async function handleSubmit() {
    if (!selected) return;
    setError(null);
    try {
      const result = await submit.mutateAsync({
        questionId: question.id,
        selected,
        mode,
        seconds: Math.round((Date.now() - startedAt.current) / 1000),
      });
      setFeedback(result);
      onAnswered?.(result);
    } catch (e) {
      setError(getErrorMessage(e));
    }
  }

  function stateFor(label: OptionLabel): OptionState {
    if (feedback) {
      if (label === feedback.correct_option) return 'correct';
      if (label === feedback.selected_option) return 'incorrect';
      return 'muted';
    }
    return selected === label ? 'selected' : 'idle';
  }

  return (
    <article className={cn('rounded-2xl border border-ice-200 bg-white shadow-card', className)} aria-labelledby={`q-${question.id}`}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-ice-200 px-5 py-3.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          {index != null && total != null && (
            <span className="text-[13px] font-semibold tabular-nums text-ink">Question {index + 1} <span className="font-normal text-ink-faint">of {total}</span></span>
          )}
          <Badge tone="brand">{question.subject.name}</Badge>
          {question.topic && <Badge tone="neutral">{question.topic.name}</Badge>}
          <DifficultyBadge value={question.difficulty} />
        </div>
        <BookmarkButton questionId={question.id} initial={question.is_bookmarked} />
      </header>
      <div className="space-y-5 px-5 py-6 sm:px-6">
        {question.last_attempt && !feedback && (
          <p className="flex items-center gap-1.5 text-xs text-ink-muted">
            <History className="h-3.5 w-3.5" aria-hidden />
            Previously answered {question.last_attempt.is_correct ? 'correctly' : 'incorrectly'} · {formatRelative(question.last_attempt.created_at)}
          </p>
        )}
        <p id={`q-${question.id}`} className="whitespace-pre-line text-[16px] font-medium leading-7 text-ink">{question.stem}</p>
        <QuestionFigures items={stemFigures(items)} />
        <div role="radiogroup" aria-label="Answer options" className="space-y-2.5">
          {question.options.map((o) => (
            <OptionButton
              key={o.label}
              name={`answer-${question.id}`}
              label={o.label}
              body={o.body}
              state={stateFor(o.label)}
              disabled={!!feedback || submit.isPending}
              onSelect={() => setSelected(o.label)}
            />
          ))}
        </div>
        {error && <Alert tone="danger">{error}</Alert>}
        {feedback && (
          <div className="space-y-4 animate-slide-up" aria-live="polite">
            <div className={cn('flex items-center gap-2.5 rounded-xl px-4 py-3 text-sm font-semibold', feedback.is_correct ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800')}>
              {feedback.is_correct ? <CheckCircle2 className="h-5 w-5" aria-hidden /> : <XCircle className="h-5 w-5" aria-hidden />}
              {feedback.is_correct ? 'Correct — well done.' : `Incorrect. The correct answer is ${feedback.correct_option}.`}
            </div>
            <Explanation explanation={feedback.explanation} references={feedback.references} correctOption={feedback.correct_option} selectedOption={feedback.selected_option} figures={explanationFigures(items)} />
          </div>
        )}
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-ice-200 bg-ice-50/50 px-5 py-3.5 sm:px-6 rounded-b-2xl">
        <div className="text-xs text-ink-muted">{!feedback && (selected ? `Selected: ${selected}` : 'Select an answer')}</div>
        <div className="flex items-center gap-2">
          {!feedback && (
            <Button onClick={handleSubmit} disabled={!selected} loading={submit.isPending}>
              Submit answer
            </Button>
          )}
          {feedback && footer}
        </div>
      </footer>
    </article>
  );
}
