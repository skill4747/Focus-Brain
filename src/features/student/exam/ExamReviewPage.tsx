import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Flag } from 'lucide-react';
import { Badge, Card, EmptyState, ErrorState, PageHeader, Pagination, SkeletonRows, Tabs } from '@/components/ui';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cn } from '@/lib/utils';
import { useExamResult, useExamReview } from '../api';
import { Explanation } from '../components/Explanation';
import { useQuestionMedia } from '@/features/media/api';
import { QuestionFigures } from '@/features/media/QuestionFigures';
import { explanationFigures, stemFigures } from '@/features/media/mediaFiles';
import { OptionButton, type OptionState } from '../components/OptionButton';
import type { ExamReviewItem } from '@/types/domain';
import type { OptionLabel } from '@/types/database';

type Filter = 'all' | 'incorrect' | 'unanswered' | 'flagged' | 'correct';
const FILTERS: Filter[] = ['all', 'incorrect', 'unanswered', 'flagged', 'correct'];

function optionState(item: ExamReviewItem, label: OptionLabel): OptionState {
  if (label === item.correct_option) return 'correct';
  if (label === item.selected_option) return 'incorrect';
  return 'muted';
}

export default function ExamReviewPage({ backTo }: { backTo?: string }) {
  const { attemptId } = useParams();
  useDocumentTitle('Answer review');
  const [params] = useSearchParams();
  const initial = params.get('filter') as Filter | null;
  const [filter, setFilter] = useState<Filter>(initial && FILTERS.includes(initial) ? initial : 'all');
  const [page, setPage] = useState(1);
  const pageSize = 10;
  useEffect(() => setPage(1), [filter]);
  const result = useExamResult(attemptId);
  const review = useExamReview(attemptId, filter, page, pageSize);
  const a = result.data?.attempt;
  const media = useQuestionMedia((review.data?.items ?? []).map((i) => i.question_id), `review-${attemptId}`);

  return (
    <div className="space-y-6">
      <Link to={backTo ?? `/app/exams/results/${attemptId}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"><ArrowLeft className="h-4 w-4" aria-hidden />Back to result</Link>
      <PageHeader eyebrow="Answer review" title={result.data?.exam.title ?? 'Exam review'} />
      <Tabs
        value={filter}
        onChange={(v) => setFilter(v)}
        items={[
          { value: 'all', label: 'All', count: a?.total_questions },
          { value: 'incorrect', label: 'Incorrect', count: a?.incorrect_count },
          { value: 'unanswered', label: 'Unanswered', count: a?.unanswered_count },
          { value: 'flagged', label: 'Flagged' },
          { value: 'correct', label: 'Correct', count: a?.correct_count },
        ]}
      />
      {review.isLoading ? (
        <SkeletonRows rows={4} />
      ) : review.isError ? (
        <ErrorState error={review.error} onRetry={() => review.refetch()} />
      ) : !review.data?.items.length ? (
        <EmptyState title="No questions in this view" />
      ) : (
        <>
          <div className={cn('space-y-5', review.isFetching && 'opacity-60')}>
            {review.data.items.map((item) => (
              <Card key={item.question_id} className="p-5 sm:p-7">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-ink">Question {item.position}</span>
                  <Badge tone="brand">{item.subject_name}</Badge>
                  {item.selected_option == null ? <Badge tone="warning">Unanswered</Badge> : item.is_correct ? <Badge tone="success">Correct</Badge> : <Badge tone="danger">Incorrect</Badge>}
                  {item.is_flagged && <Badge tone="warning"><Flag className="h-3 w-3" aria-hidden />Flagged</Badge>}
                </div>
                <p className="mt-4 whitespace-pre-line text-[15.5px] font-medium leading-7 text-ink">{item.stem}</p>
                <QuestionFigures items={stemFigures(media.data?.[item.question_id])} className="mt-4" />
                <div className="mt-4 space-y-2">
                  {item.options.map((o) => (
                    <OptionButton key={o.label} name={`r-${item.question_id}`} label={o.label} body={o.body} state={optionState(item, o.label)} disabled />
                  ))}
                </div>
                {item.explanation !== null && <div className="mt-5"><Explanation explanation={item.explanation} references={item.references} correctOption={item.correct_option} selectedOption={item.selected_option} figures={explanationFigures(media.data?.[item.question_id])} /></div>}
              </Card>
            ))}
          </div>
          <Pagination page={page} pageSize={pageSize} total={review.data.total} onPageChange={(p) => { setPage(p); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
        </>
      )}
    </div>
  );
}
