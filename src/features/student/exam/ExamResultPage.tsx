import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, CheckCircle2, ClipboardList, Clock, Gauge, HelpCircle, ListChecks, RotateCcw, Target, XCircle,
} from 'lucide-react';
import { Alert, Badge, ButtonLink, Card, CardBody, CardHeader, ErrorState, PageLoader, StatCard } from '@/components/ui';
import { ScoreRing } from '@/components/charts/Charts';
import { AccuracyBars } from '@/components/charts/AccuracyBars';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatDateTime, formatDuration, formatPercent, plural } from '@/lib/utils';
import type { ExamResult } from '@/types/domain';
import { useExamResult } from '../api';
import { MIN_QUESTIONS_FOR_TOPICS, MIN_TOPIC_QUESTIONS, WEAK_ACCURACY, formatPace, passMarkGap, revisionPlan, topicInsight, type RevisionAction } from './examInsights';

function PassMarkScale({ score, pass }: { score: number; pass: number }) {
  return (
    <div className="mt-5 max-w-md">
      <div className="relative h-2 rounded-full bg-ice-200">
        <div className={`h-full rounded-full ${score >= pass ? 'bg-teal-500' : 'bg-amber-500'}`} style={{ width: `${Math.max(0, Math.min(100, score))}%` }} />
        <span className="absolute -top-1.5 h-5 w-0.5 rounded bg-ink" style={{ left: `calc(${pass}% - 1px)` }} aria-hidden />
      </div>
      <div className="relative mt-1.5 h-4 text-[11px] text-ink-muted">
        <span className="absolute left-0">0</span>
        <span className="absolute -translate-x-1/2 whitespace-nowrap font-medium text-ink" style={{ left: `${pass}%` }}>Pass {formatPercent(pass, 0)}</span>
        <span className="absolute right-0">100</span>
      </div>
    </div>
  );
}

function ActionItem({ action, result, reviewBase }: { action: RevisionAction; result: ExamResult; reviewBase: string }) {
  const row = (icon: React.ReactNode, title: string, body: string, to: string, cta: string) => (
    <li>
      <Link to={to} className="group flex gap-4 rounded-xl border border-ice-200 p-4 transition-colors hover:border-brand-200 hover:bg-brand-50/30">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ice-100 text-brand-700">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">{title}</span>
          <span className="mt-0.5 block text-sm leading-6 text-ink-muted">{body}</span>
          <span className="mt-1.5 inline-flex items-center gap-1 text-sm font-medium text-brand-700">{cta}<ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden /></span>
        </span>
      </Link>
    </li>
  );
  switch (action.kind) {
    case 'review-missed':
      return row(<RotateCcw className="h-4 w-4" />, `Study the ${plural(action.count, 'question', 'questions')} you missed`,
        result.exam.show_explanations ? 'Read why the correct answer is right and why your choice was not, before practising further.' : 'Compare your answers with the correct ones before practising further.',
        `${reviewBase}?filter=incorrect`, 'Review missed questions');
    case 'practise-topic':
      return row(<Target className="h-4 w-4" />, `Practise ${action.topic.name}`,
        `${action.topic.subject_name} · ${action.topic.correct} of ${action.topic.total} correct in this exam (${formatPercent(action.topic.accuracy, 0)}).`,
        `/app/practice/session?subject=${action.topic.subject_id}&topic=${action.topic.id}&count=20`, 'Start a 20-question set');
    case 'practise-subject':
      return row(<Target className="h-4 w-4" />, `Revise ${action.subject.name}`,
        `${formatPercent(action.subject.accuracy, 0)} accuracy, below the pass mark of ${formatPercent(result.exam.pass_percent, 0)}.`,
        `/app/practice/session?subject=${action.subject.id}&count=20&order=random`, 'Practise this subject');
    case 'pacing':
      return row(<Gauge className="h-4 w-4" />, 'Work on pacing',
        `${plural(action.unanswered, 'question was', 'questions were')} left unanswered. This paper allows about ${formatPace(action.secondsPerQuestion)} per question; flag hard items and come back to them.`,
        '/app/exams', 'Practise under timed conditions');
    case 'next-exam':
      return row(<ClipboardList className="h-4 w-4" />, 'Keep your momentum',
        'Strong performance. Consolidate with another timed paper or a mixed practice session.',
        '/app/exams', 'Browse mock exams');
  }
}

export default function ExamResultPage({ backTo = '/app/exams' }: { backTo?: string }) {
  const { attemptId } = useParams();
  const location = useLocation();
  const autoSubmitted = (location.state as { autoSubmitted?: boolean } | null)?.autoSubmitted;
  const { data, isLoading, isError, error, refetch } = useExamResult(attemptId);
  useDocumentTitle('Exam result');

  if (isLoading) return <PageLoader label="Calculating your result…" />;
  if (isError || !data) return <ErrorState error={error} onRetry={() => refetch()} />;
  const { attempt: a, exam, subjects } = data;
  const score = Number(a.score_percent);
  const reviewBase = `${location.pathname.replace(/\/$/, '')}/review`;
  const insight = topicInsight(data);
  const plan = revisionPlan(data);
  const isStudentView = backTo.startsWith('/app');

  return (
    <div className="space-y-6">
      <Link to={backTo} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"><ArrowLeft className="h-4 w-4" aria-hidden />Back</Link>
      {(autoSubmitted || a.submission_type === 'timeout') && (
        <Alert tone="info" title="Submitted automatically">The time limit was reached, so your exam was submitted with the answers saved at that point.</Alert>
      )}

      {/* Performance summary */}
      <Card className="overflow-hidden">
        <div className={`h-1 ${a.passed ? 'bg-teal-500' : 'bg-amber-500'}`} aria-hidden />
        <div className="grid gap-8 p-6 sm:p-8 md:grid-cols-[auto_1fr] md:items-center">
          <ScoreRing value={score} size={156} stroke={12} label="Score" />
          <div className="min-w-0">
            <p className="eyebrow">Attempt #{a.attempt_number} · {formatDateTime(a.submitted_at)}</p>
            <h1 className="mt-2 font-display text-[26px] font-semibold leading-tight text-ink sm:text-[28px]">{exam.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge tone={a.passed ? 'success' : 'warning'} className="text-sm">{a.passed ? 'Pass' : 'Below pass mark'}</Badge>
              <span className="text-sm text-ink-muted">{a.correct_count} of {a.total_questions} correct · {passMarkGap(score, Number(exam.pass_percent))}</span>
            </div>
            <PassMarkScale score={score} pass={Number(exam.pass_percent)} />
            <div className="mt-6 flex flex-wrap gap-2">
              {exam.allow_review ? (
                <>
                  <ButtonLink to={reviewBase} leftIcon={<ListChecks className="h-4 w-4" />}>Review answers</ButtonLink>
                  {a.incorrect_count > 0 && <ButtonLink to={`${reviewBase}?filter=incorrect`} variant="outline">Incorrect only ({a.incorrect_count})</ButtonLink>}
                  {a.unanswered_count > 0 && <ButtonLink to={`${reviewBase}?filter=unanswered`} variant="outline">Unanswered ({a.unanswered_count})</ButtonLink>}
                </>
              ) : (
                <p className="text-sm text-ink-muted">Answer review is not enabled for this exam.</p>
              )}
              <ButtonLink to={backTo} variant="ghost">All exams</ButtonLink>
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
          <CardHeader
            title="Subject-wise analysis"
            description={subjects.length === 1 ? `Every question in this paper was from ${subjects[0].name}.` : `Accuracy per subject. The dark mark is the pass mark (${formatPercent(exam.pass_percent, 0)}).`}
          />
          <CardBody>
            <AccuracyBars
              mark={Number(exam.pass_percent)}
              markLabel={`Pass mark ${exam.pass_percent}%`}
              threshold={Number(exam.pass_percent)}
              rows={subjects.map((s) => ({
                key: s.id,
                label: s.name,
                value: Number(s.accuracy),
                detail: `${s.correct} correct · ${s.incorrect} incorrect · ${s.unanswered} skipped · ${plural(s.total, 'question', 'questions')}`,
              }))}
            />
          </CardBody>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader title="Topics to revise" description={`Topics under ${WEAK_ACCURACY}% with at least ${MIN_TOPIC_QUESTIONS} questions in this paper.`} />
          <CardBody>
            {insight.state === 'too-few-questions' && (
              <p className="text-sm leading-6 text-ink-muted">This paper had {plural(a.total_questions, 'question', 'questions')}, too few to judge individual topics reliably (we need at least {MIN_QUESTIONS_FOR_TOPICS}). Use the subject analysis and the answer review instead.</p>
            )}
            {insight.state === 'no-topics' && (
              <p className="text-sm leading-6 text-ink-muted">The questions in this paper are not assigned to topics, so only the subject analysis is available.</p>
            )}
            {insight.state === 'none-weak' && (
              <p className="text-sm leading-6 text-ink-muted">No weak topics in this paper: every topic was at or above {WEAK_ACCURACY}%.</p>
            )}
            {insight.state === 'weak' && (
              <div className="space-y-5">
                {insight.weak.length > 0 && (
                  <AccuracyBars rows={insight.weak.slice(0, 6).map((t) => ({ key: t.id, label: t.name, value: Number(t.accuracy), detail: `${t.subject_name} · ${t.correct} of ${t.total} correct` }))} />
                )}
                {insight.alsoMissed.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Also missed (one question each)</p>
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {insight.alsoMissed.slice(0, 8).map((t) => <li key={t.id} className="rounded-full bg-ice-100 px-2.5 py-1 text-xs text-ink-soft">{t.name}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {isStudentView && (
        <Card>
          <CardHeader title="Recommended revision" description="Based on this attempt, in the order we suggest." />
          <CardBody>
            <ol className="grid gap-3 lg:grid-cols-2">
              {plan.map((p, i) => <ActionItem key={i} action={p} result={data} reviewBase={reviewBase} />)}
            </ol>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
