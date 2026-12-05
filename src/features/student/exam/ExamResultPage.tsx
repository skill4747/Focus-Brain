import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, HelpCircle, ListChecks, XCircle } from 'lucide-react';
import { Alert, Badge, ButtonLink, Card, CardBody, CardHeader, ErrorState, PageLoader, StatCard, TBody, THead, Table, Td, Th, Tr } from '@/components/ui';
import { HorizontalBars, ScoreRing } from '@/components/charts/Charts';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatDateTime, formatDuration, formatPercent } from '@/lib/utils';
import { useExamResult } from '../api';

export default function ExamResultPage({ backTo = '/app/exams' }: { backTo?: string }) {
  const { attemptId } = useParams();
  const location = useLocation();
  const autoSubmitted = (location.state as { autoSubmitted?: boolean } | null)?.autoSubmitted;
  const { data, isLoading, isError, error, refetch } = useExamResult(attemptId);
  useDocumentTitle('Exam result');

  if (isLoading) return <PageLoader label="Calculating your result…" />;
  if (isError || !data) return <ErrorState error={error} onRetry={() => refetch()} />;
  const { attempt: a, exam, subjects } = data;

  return (
    <div className="space-y-6">
      <Link to={backTo} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"><ArrowLeft className="h-4 w-4" aria-hidden />Back</Link>
      {(autoSubmitted || a.submission_type === 'timeout') && (
        <Alert tone="info" title="Submitted automatically">The time limit was reached, so your exam was submitted with the answers saved at that point.</Alert>
      )}
      <Card className="overflow-hidden">
        <div className="grid gap-8 p-6 sm:p-8 md:grid-cols-[auto_1fr] md:items-center">
          <ScoreRing value={Number(a.score_percent)} size={156} stroke={12} label="Score" />
          <div>
            <p className="eyebrow">Attempt #{a.attempt_number} · {formatDateTime(a.submitted_at)}</p>
            <h1 className="mt-2 font-display text-[28px] font-semibold leading-tight text-ink">{exam.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge tone={a.passed ? 'success' : 'warning'} className="text-sm">{a.passed ? 'Pass' : 'Below pass mark'}</Badge>
              <span className="text-sm text-ink-muted">Pass mark {formatPercent(exam.pass_percent, 0)} · {a.correct_count} of {a.total_questions} correct</span>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              {exam.allow_review ? (
                <ButtonLink to={`${location.pathname.replace(/\/$/, '')}/review`} leftIcon={<ListChecks className="h-4 w-4" />}>Review answers</ButtonLink>
              ) : (
                <p className="text-sm text-ink-muted">Answer review is not enabled for this exam.</p>
              )}
              <ButtonLink to={backTo} variant="outline">All exams</ButtonLink>
            </div>
          </div>
        </div>
      </Card>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Correct" value={a.correct_count} tone="success" icon={<CheckCircle2 className="h-4 w-4" />} />
        <StatCard label="Incorrect" value={a.incorrect_count} tone="danger" icon={<XCircle className="h-4 w-4" />} />
        <StatCard label="Unanswered" value={a.unanswered_count} tone="warning" icon={<HelpCircle className="h-4 w-4" />} />
        <StatCard label="Time taken" value={formatDuration(a.duration_seconds)} hint={`of ${exam.duration_minutes} min allowed`} icon={<Clock className="h-4 w-4" />} />
      </div>
      <div className="grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader title="Subject-wise analysis" />
          <Table>
            <THead><tr><Th>Subject</Th><Th className="text-right">Questions</Th><Th className="text-right">Correct</Th><Th className="text-right">Incorrect</Th><Th className="text-right">Skipped</Th><Th className="text-right">Accuracy</Th></tr></THead>
            <TBody>
              {subjects.map((s) => (
                <Tr key={s.id}>
                  <Td className="font-medium text-ink">{s.name}</Td>
                  <Td className="text-right tabular-nums">{s.total}</Td>
                  <Td className="text-right tabular-nums text-emerald-700">{s.correct}</Td>
                  <Td className="text-right tabular-nums text-rose-700">{s.incorrect}</Td>
                  <Td className="text-right tabular-nums">{s.unanswered}</Td>
                  <Td className="text-right"><Badge tone={s.accuracy >= 70 ? 'success' : s.accuracy >= 50 ? 'brand' : 'warning'}>{formatPercent(s.accuracy, 0)}</Badge></Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title="Accuracy by subject" />
          <CardBody><HorizontalBars data={subjects.map((s) => ({ name: s.name, value: Number(s.accuracy) }))} /></CardBody>
        </Card>
      </div>
    </div>
  );
}
