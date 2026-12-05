import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, ClipboardList, Clock, FileText, History, Repeat, Target } from 'lucide-react';
import { Alert, Badge, Button, ButtonLink, Card, ConfirmDialog, EmptyState, ErrorState, PageHeader, Skeleton, useToast } from '@/components/ui';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatDateTime, formatMinutes, formatPercent, plural } from '@/lib/utils';
import type { MyExam } from '@/types/domain';
import { useMyExams, useStartExam } from '../api';

function ExamCard({ exam, onStart }: { exam: MyExam; onStart: (exam: MyExam) => void }) {
  const exhausted = exam.max_attempts != null && exam.attempts_used >= exam.max_attempts && !exam.active_attempt_id;
  const notYetOpen = exam.available_from && new Date(exam.available_from) > new Date();
  return (
    <Card className="flex flex-col p-6">
      <div className="flex items-start justify-between gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><ClipboardList className="h-5 w-5" aria-hidden /></span>
        {exam.active_attempt_id ? <Badge tone="brand" dot>In progress</Badge> : exam.is_open ? <Badge tone="success" dot>Open</Badge> : <Badge tone="muted">{notYetOpen ? 'Opens soon' : 'Closed'}</Badge>}
      </div>
      <h2 className="mt-4 text-lg font-semibold text-ink">{exam.title}</h2>
      {exam.description && <p className="mt-1.5 line-clamp-3 text-sm leading-6 text-ink-muted">{exam.description}</p>}
      <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
        <div className="flex items-center gap-2 text-ink-soft"><FileText className="h-4 w-4 text-ink-faint" aria-hidden /><dt className="sr-only">Questions</dt><dd>{plural(exam.question_count, 'question')}</dd></div>
        <div className="flex items-center gap-2 text-ink-soft"><Clock className="h-4 w-4 text-ink-faint" aria-hidden /><dt className="sr-only">Duration</dt><dd>{formatMinutes(exam.duration_minutes)}</dd></div>
        <div className="flex items-center gap-2 text-ink-soft"><Target className="h-4 w-4 text-ink-faint" aria-hidden /><dt className="sr-only">Pass mark</dt><dd>Pass mark {formatPercent(exam.pass_percent, 0)}</dd></div>
        <div className="flex items-center gap-2 text-ink-soft"><Repeat className="h-4 w-4 text-ink-faint" aria-hidden /><dt className="sr-only">Attempts</dt><dd>{exam.max_attempts ? `${exam.attempts_used} / ${plural(exam.max_attempts, 'attempt')}` : `${plural(exam.attempts_used, 'attempt')} so far`}</dd></div>
      </dl>
      {(exam.available_from || exam.available_until) && (
        <p className="mt-4 flex items-center gap-2 text-xs text-ink-muted">
          <CalendarClock className="h-3.5 w-3.5" aria-hidden />
          {exam.available_from && `Opens ${formatDateTime(exam.available_from)}`}{exam.available_from && exam.available_until && ' · '}
          {exam.available_until && `Closes ${formatDateTime(exam.available_until)}`}
        </p>
      )}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-ice-200 pt-5">
        <div className="text-sm text-ink-muted">{exam.best_score != null ? <>Best score <span className="font-semibold text-ink">{formatPercent(exam.best_score)}</span></> : 'Not attempted yet'}</div>
        <div className="flex gap-2">
          {exam.last_attempt_id && <ButtonLink to={`/app/exams/results/${exam.last_attempt_id}`} variant="ghost" size="sm">Last result</ButtonLink>}
          {exam.active_attempt_id ? (
            <ButtonLink to={`/exam/${exam.active_attempt_id}`} size="sm">Resume</ButtonLink>
          ) : (
            <Button size="sm" disabled={!exam.is_open || exhausted} onClick={() => onStart(exam)}>{exhausted ? 'No attempts left' : 'Start exam'}</Button>
          )}
        </div>
      </div>
    </Card>
  );
}

export default function ExamsPage() {
  useDocumentTitle('Mock exams');
  const navigate = useNavigate();
  const toast = useToast();
  const exams = useMyExams();
  const start = useStartExam();
  const [pending, setPending] = useState<MyExam | null>(null);

  async function confirmStart() {
    if (!pending) return;
    try {
      const attemptId = await start.mutateAsync(pending.id);
      setPending(null);
      navigate(`/exam/${attemptId}`);
    } catch (e) {
      toast.fromError(e, 'Could not start exam');
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Assess"
        title="Mock examinations"
        description="Timed papers that simulate the real examination. Your answers are saved as you go and scored on the server."
        actions={<ButtonLink to="/app/history?tab=exams" variant="outline" leftIcon={<History className="h-4 w-4" />}>Exam history</ButtonLink>}
      />
      {exams.isLoading ? (
        <div className="grid gap-5 lg:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-72" />)}</div>
      ) : exams.isError ? (
        <ErrorState error={exams.error} onRetry={() => exams.refetch()} />
      ) : !exams.data?.length ? (
        <EmptyState icon={<ClipboardList className="h-5 w-5" />} title="No mock exams available yet" description="New examinations will appear here as soon as they are published." />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">{exams.data.map((e) => <ExamCard key={e.id} exam={e} onStart={setPending} />)}</div>
      )}

      <ConfirmDialog
        open={!!pending}
        title={`Start “${pending?.title ?? ''}”?`}
        confirmLabel="Start now"
        loading={start.isPending}
        onConfirm={confirmStart}
        onCancel={() => setPending(null)}
      >
        {pending && (
          <div className="space-y-4 text-sm leading-6 text-ink-soft">
            <ul className="space-y-1.5">
              <li>• <strong>{plural(pending.question_count, 'question')}</strong> · <strong>{formatMinutes(pending.duration_minutes)}</strong></li>
              <li>• The timer starts immediately and continues even if you close the page.</li>
              <li>• Answers save automatically. You can flag questions and return to them.</li>
              <li>• When time runs out, your paper is submitted automatically.</li>
              {pending.max_attempts && <li>• This uses attempt {pending.attempts_used + 1} of {pending.max_attempts}.</li>}
            </ul>
            <Alert tone="info">Use a stable internet connection and avoid refreshing during the exam.</Alert>
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
