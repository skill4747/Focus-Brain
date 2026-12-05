import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, FileQuestion, Flag, RotateCcw, XCircle } from 'lucide-react';
import { Button, ButtonLink, Card, EmptyState, ErrorState, PageLoader, ProgressBar, StatCard } from '@/components/ui';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatPercent, percent, randomSeed } from '@/lib/utils';
import type { DifficultyLevel, PracticeMode } from '@/types/database';
import type { PracticeFeedback, PracticeFilter } from '@/types/domain';
import { usePracticeQuestions } from '../api';
import { QuestionCard } from '../components/QuestionCard';

const VALID_FILTERS: PracticeFilter[] = ['all', 'unattempted', 'attempted', 'incorrect', 'correct', 'bookmarked'];

export default function PracticeSessionPage() {
  useDocumentTitle('Practice session');
  const [params, setParams] = useSearchParams();

  const filterParam = params.get('filter') as PracticeFilter | null;
  const filter: PracticeFilter = filterParam && VALID_FILTERS.includes(filterParam) ? filterParam : 'all';
  const count = Math.min(Math.max(Number(params.get('count')) || 20, 1), 100);
  const order = params.get('order') === 'newest' ? 'newest' : 'random';
  // A seed fixes the shuffled order for this session (kept in the URL so a refresh is stable).
  const seed = useMemo(() => params.get('seed') ?? randomSeed(), [params]);
  const mode: PracticeMode = filter === 'incorrect' ? 'review' : filter === 'bookmarked' ? 'bookmarks' : 'practice';

  const query = usePracticeQuestions({
    subjectId: params.get('subject'),
    topicId: params.get('topic'),
    difficulty: (params.get('difficulty') as DifficultyLevel | null) || null,
    filter,
    seed: order === 'random' ? seed : null,
    limit: count,
    offset: 0,
  });

  // Freeze the question set when it first loads so answering doesn't reshuffle the session.
  const [frozen, setFrozen] = useState<typeof query.data | null>(null);
  if (!frozen && query.data && !query.isPlaceholderData) setFrozen(query.data);
  const items = frozen?.items ?? [];

  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Record<string, PracticeFeedback>>({});
  const [finished, setFinished] = useState(false);

  const answered = Object.keys(results).length;
  const correct = Object.values(results).filter((r) => r.is_correct).length;

  function restart() {
    const next = new URLSearchParams(params);
    next.set('seed', randomSeed());
    setFrozen(null);
    setResults({});
    setIndex(0);
    setFinished(false);
    setParams(next, { replace: true });
  }

  if (query.isLoading || (!frozen && query.isFetching)) return <PageLoader label="Preparing your session…" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;

  if (!items.length) {
    const messages: Partial<Record<PracticeFilter, { title: string; body: string }>> = {
      unattempted: { title: 'You’ve attempted every question here', body: 'Try “All questions” to practise again, or choose another subject.' },
      incorrect: { title: 'Nothing to review', body: 'You have no questions whose last answer was incorrect in this selection.' },
      bookmarked: { title: 'No bookmarks yet', body: 'Bookmark questions while practising to build a personal revision set.' },
    };
    const m = messages[filter] ?? { title: 'No questions available', body: 'No published questions match this selection yet.' };
    return <EmptyState icon={<FileQuestion className="h-5 w-5" />} title={m.title} description={m.body} action={<ButtonLink to="/app/practice">Choose another session</ButtonLink>} />;
  }

  if (finished) {
    const acc = percent(correct, answered);
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <Card className="p-8 text-center">
          <p className="eyebrow">Session complete</p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-ink">{answered ? formatPercent(acc) : 'No answers'}</h1>
          <p className="mt-2 text-sm text-ink-muted">{correct} correct out of {answered} answered{answered < items.length ? ` (${items.length - answered} skipped)` : ''}.</p>
          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            <StatCard label="Answered" value={answered} />
            <StatCard label="Correct" value={correct} tone="success" icon={<CheckCircle2 className="h-4 w-4" />} />
            <StatCard label="Incorrect" value={answered - correct} tone="danger" icon={<XCircle className="h-4 w-4" />} />
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button variant="outline" onClick={restart} leftIcon={<RotateCcw className="h-4 w-4" />}>New session, same settings</Button>
            {answered - correct > 0 && <ButtonLink to="/app/review" variant="outline">Review mistakes</ButtonLink>}
            <ButtonLink to="/app">Back to dashboard</ButtonLink>
          </div>
        </Card>
      </div>
    );
  }

  const current = items[index];
  const isLast = index === items.length - 1;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/app/practice" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"><ArrowLeft className="h-4 w-4" aria-hidden />Change session</Link>
        <div className="flex items-center gap-4 text-sm">
          <span className="text-ink-muted">Score <span className="font-semibold tabular-nums text-ink">{correct}/{answered}</span></span>
          <Button variant="ghost" size="sm" leftIcon={<Flag className="h-4 w-4" />} onClick={() => setFinished(true)}>End session</Button>
        </div>
      </div>
      <ProgressBar value={percent(answered, items.length)} label="Session progress" />
      <QuestionCard
        key={current.id}
        question={current}
        mode={mode}
        index={index}
        total={items.length}
        initialFeedback={results[current.id] ?? null}
        onAnswered={(fb) => setResults((r) => ({ ...r, [current.id]: fb }))}
        footer={
          isLast ? (
            <Button onClick={() => setFinished(true)}>Finish session</Button>
          ) : (
            <Button onClick={() => setIndex((i) => i + 1)} rightIcon={<ArrowRight className="h-4 w-4" />}>Next question</Button>
          )
        }
      />
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" disabled={index === 0} onClick={() => setIndex((i) => i - 1)} leftIcon={<ArrowLeft className="h-4 w-4" />}>Previous</Button>
        {!results[current.id] && !isLast && (
          <Button variant="ghost" size="sm" onClick={() => setIndex((i) => i + 1)}>Skip</Button>
        )}
        {!results[current.id] && isLast && (
          <Button variant="ghost" size="sm" onClick={() => setFinished(true)}>Skip and finish</Button>
        )}
      </div>
      <p className="text-center text-xs text-ink-faint">Leaving this page ends the session — every answer you submitted is already saved.</p>
    </div>
  );
}
