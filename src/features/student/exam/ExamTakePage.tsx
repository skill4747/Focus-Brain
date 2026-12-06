import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Clock, CloudOff, Eraser, Flag, Grid3x3, Info, Loader2, Send } from 'lucide-react';
import { LogoMark } from '@/components/brand/LogoMark';
import { Alert, Badge, Button, ButtonLink, ConfirmDialog, ErrorState, Modal, PageLoader, useToast } from '@/components/ui';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { getErrorMessage } from '@/lib/errors';
import { cn, formatDuration } from '@/lib/utils';
import type { OptionLabel } from '@/types/database';
import type { ExamAttemptPayload } from '@/types/domain';
import { OPTION_LABELS } from '@/types/domain';
import { fetchExamAttempt, saveExamAnswer, submitExam } from '../api';
import { OptionButton } from '../components/OptionButton';
import { useQuestionMedia } from '@/features/media/api';
import { QuestionFigures } from '@/features/media/QuestionFigures';
import { stemFigures } from '@/features/media/mediaFiles';
import { initialAnswers, remainingMs, summarise, toSubmissionPayload, type AnswerMap, type AnswerState } from './examState';

export default function ExamTakePage() {
  const { attemptId } = useParams();
  const query = useQuery({
    queryKey: ['exam-attempt', attemptId],
    queryFn: () => fetchExamAttempt(attemptId!),
    enabled: !!attemptId,
    staleTime: Infinity,
    gcTime: 0,
    retry: 1,
  });

  if (query.isLoading) return <PageLoader label="Loading your exam…" />;
  if (query.isError || !query.data) {
    return (
      <div className="container py-16">
        <ErrorState error={query.error} onRetry={() => query.refetch()} title="We couldn’t load this exam" />
        <div className="mt-6 text-center"><ButtonLink to="/app/exams" variant="ghost">Back to exams</ButtonLink></div>
      </div>
    );
  }
  if (query.data.attempt.status === 'submitted') return <Navigate to={`/app/exams/results/${query.data.attempt.id}`} replace />;
  return <ExamRunner payload={query.data} />;
}

function NavigatorGrid({ payload, answers, current, onJump }: { payload: ExamAttemptPayload; answers: AnswerMap; current: number; onJump: (i: number) => void }) {
  return (
    <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-10 lg:grid-cols-6 xl:grid-cols-7" role="list" aria-label="Question navigator">
      {payload.questions.map((q, i) => {
        const a = answers[q.question_id];
        return (
          <button
            key={q.question_id}
            role="listitem"
            onClick={() => onJump(i)}
            aria-label={`Question ${i + 1}${a?.selected ? ', answered' : ', not answered'}${a?.flagged ? ', flagged' : ''}`}
            aria-current={i === current ? 'step' : undefined}
            className={cn(
              'relative flex h-8 items-center justify-center rounded-md text-[11px] font-semibold tabular-nums transition-colors',
              a?.selected ? 'bg-brand-600 text-white hover:bg-brand-700' : 'bg-white text-ink-muted ring-1 ring-inset ring-ice-300 hover:ring-brand-300',
              i === current && 'ring-2 ring-offset-1 ring-teal-500',
            )}
          >
            {i + 1}
            {a?.flagged && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-white" aria-hidden />}
          </button>
        );
      })}
    </div>
  );
}

function ExamRunner({ payload }: { payload: ExamAttemptPayload }) {
  const { attempt, exam, questions } = payload;
  useDocumentTitle(exam.title);
  const navigate = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();

  const [clockOffset] = useState(() => new Date(attempt.server_now).getTime() - Date.now());
  const [answers, setAnswers] = useState<AnswerMap>(() => initialAnswers(questions));
  const [index, setIndex] = useState(() => Math.max(0, questions.findIndex((q) => !q.selected_option)));
  const [remaining, setRemaining] = useState(() => remainingMs(attempt.expires_at, clockOffset));
  const [pending, setPending] = useState<Set<string>>(() => new Set());
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const answersRef = useRef(answers);
  const submittedRef = useRef(false);
  const versions = useRef<Record<string, number>>({});
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const finish = useCallback(
    async (reason: 'manual' | 'timeout') => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      setSubmitError(null);
      try {
        await submitExam(attempt.id, toSubmissionPayload(answersRef.current));
        qc.invalidateQueries({ queryKey: ['student'] });
        navigate(`/app/exams/results/${attempt.id}`, { replace: true, state: { autoSubmitted: reason === 'timeout' } });
      } catch (e) {
        submittedRef.current = false;
        setSubmitting(false);
        setSubmitError(getErrorMessage(e));
      }
    },
    [attempt.id, navigate, qc],
  );

  const persist = useCallback(
    async (questionId: string, state: AnswerState) => {
      const version = (versions.current[questionId] ?? 0) + 1;
      versions.current[questionId] = version;
      setPending((s) => new Set(s).add(questionId));
      try {
        const res = await saveExamAnswer(attempt.id, questionId, state.selected, state.flagged);
        if (versions.current[questionId] !== version) return;
        setPending((s) => { const n = new Set(s); n.delete(questionId); return n; });
        setFailed((s) => { const n = new Set(s); n.delete(questionId); return n; });
        if (!res.saved && res.reason === 'time_up') {
          submittedRef.current = true;
          toast.info('Time is up', 'Your exam was submitted automatically with the answers saved so far.');
          navigate(`/app/exams/results/${attempt.id}`, { replace: true, state: { autoSubmitted: true } });
        }
      } catch (e) {
        if (versions.current[questionId] !== version) return;
        setPending((s) => { const n = new Set(s); n.delete(questionId); return n; });
        setFailed((s) => new Set(s).add(questionId));
        if (/already been submitted/i.test(getErrorMessage(e))) {
          submittedRef.current = true;
          navigate(`/app/exams/results/${attempt.id}`, { replace: true });
        }
      }
    },
    [attempt.id, navigate, toast],
  );

  const update = useCallback(
    (questionId: string, patch: Partial<AnswerState>) => {
      if (submittedRef.current) return;
      const next = { ...answersRef.current[questionId], ...patch };
      answersRef.current = { ...answersRef.current, [questionId]: next };
      setAnswers(answersRef.current);
      void persist(questionId, next);
    },
    [persist],
  );

  // Countdown (server-corrected). Auto-submit at zero.
  useEffect(() => {
    const timer = window.setInterval(() => {
      const r = remainingMs(attempt.expires_at, clockOffset);
      setRemaining(r);
      if (r <= 0) void finish('timeout');
    }, 1000);
    return () => window.clearInterval(timer);
  }, [attempt.expires_at, clockOffset, finish]);

  // Warn before leaving mid-exam.
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (submittedRef.current) return;
      e.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, []);

  const current = questions[index];
  // Only question (stem) images are released during an open exam.
  const media = useQuestionMedia(questions.map((q) => q.question_id), `exam-${payload.attempt.id}`);
  const currentAnswer = answers[current.question_id];

  // Keyboard shortcuts: A–E / 1–5 select (only options the question has), ←/→ navigate, F flag.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (confirmOpen || navOpen || infoOpen || submitting) return;
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toUpperCase();
      const byLetter = OPTION_LABELS.indexOf(key as OptionLabel);
      const byNumber = ['1', '2', '3', '4', '5'].indexOf(key);
      const optIndex = byLetter >= 0 ? byLetter : byNumber;
      if (optIndex >= 0 && current.options.some((o) => o.label === OPTION_LABELS[optIndex])) {
        e.preventDefault();
        update(current.question_id, { selected: OPTION_LABELS[optIndex] });
      } else if (e.key === 'ArrowRight') {
        setIndex((i) => Math.min(questions.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setIndex((i) => Math.max(0, i - 1));
      } else if (key === 'F') {
        update(current.question_id, { flagged: !answersRef.current[current.question_id]?.flagged });
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmOpen, navOpen, infoOpen, submitting, current.question_id, current.options, questions.length, update]);

  const summary = summarise(questions, answers);
  const low = remaining < 5 * 60_000;
  const critical = remaining < 60_000;

  function retryFailed() {
    failed.forEach((id) => void persist(id, answersRef.current[id]));
  }

  const syncStatus = pending.size > 0 ? (
    <span className="flex items-center gap-1.5 text-ink-muted"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />Saving…</span>
  ) : failed.size > 0 ? (
    <button onClick={retryFailed} className="flex items-center gap-1.5 text-amber-700 hover:underline"><CloudOff className="h-3.5 w-3.5" aria-hidden />{failed.size} not synced — retry</button>
  ) : (
    <span className="flex items-center gap-1.5 text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden />All answers saved</span>
  );

  return (
    <div className="flex min-h-screen flex-col bg-ice-50">
      <header className="sticky top-0 z-30 border-b border-ice-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center gap-4 px-4 sm:px-6">
          <LogoMark className="h-8 w-8 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{exam.title}</p>
            <p className="text-xs text-ink-muted">Question {index + 1} of {questions.length} · {summary.answered} answered</p>
          </div>
          <div
            className={cn(
              'flex items-center gap-2 rounded-xl px-3.5 py-2 font-display text-lg font-semibold tabular-nums',
              critical ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200' : low ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200' : 'bg-ice-100 text-ink',
            )}
            role="timer"
            aria-live={critical ? 'assertive' : 'off'}
            aria-label={`Time remaining ${formatDuration(remaining / 1000)}`}
          >
            <Clock className="h-4 w-4" aria-hidden />
            {formatDuration(remaining / 1000)}
          </div>
          {exam.instructions && (
            <Button variant="ghost" size="icon" onClick={() => setInfoOpen(true)} aria-label="Exam instructions" className="hidden sm:inline-flex"><Info className="h-4 w-4" /></Button>
          )}
          <Button onClick={() => setConfirmOpen(true)} leftIcon={<Send className="h-4 w-4" />} disabled={submitting} className="hidden sm:inline-flex">Submit</Button>
        </div>
      </header>

      {submitError && (
        <div className="mx-auto w-full max-w-[1320px] px-4 pt-4 sm:px-6">
          <Alert tone="danger" title="Your exam has not been submitted yet" action={<Button size="sm" onClick={() => finish(remaining <= 0 ? 'timeout' : 'manual')}>Try again</Button>}>
            {submitError} Your answers are kept on this page.
          </Alert>
        </div>
      )}

      <div className="mx-auto grid w-full max-w-[1320px] flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[1fr_320px]">
        <main>
          <article className="rounded-2xl border border-ice-200 bg-white shadow-card" aria-labelledby="exam-q">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ice-200 px-5 py-3.5 sm:px-7">
              <div className="flex items-center gap-2.5">
                <span className="text-sm font-semibold text-ink">Question {index + 1}</span>
                <Badge tone="brand">{current.subject_name}</Badge>
              </div>
              <Button
                variant={currentAnswer?.flagged ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => update(current.question_id, { flagged: !currentAnswer?.flagged })}
                leftIcon={<Flag className={cn('h-4 w-4', currentAnswer?.flagged && 'fill-amber-400 text-amber-500')} />}
                aria-pressed={!!currentAnswer?.flagged}
                className={cn(currentAnswer?.flagged && 'bg-amber-50 text-amber-800 hover:bg-amber-100')}
              >
                {currentAnswer?.flagged ? 'Flagged for review' : 'Flag for review'}
              </Button>
            </div>
            <div className="px-5 py-7 sm:px-7">
              <p id="exam-q" className="whitespace-pre-line text-[16.5px] font-medium leading-8 text-ink">{current.stem}</p>
              <QuestionFigures items={stemFigures(media.data?.[current.question_id])} className="mt-5" />
              <div role="radiogroup" aria-labelledby="exam-q" className="mt-6 space-y-2.5">
                {current.options.map((o) => (
                  <OptionButton
                    key={o.label}
                    name={`exam-${current.question_id}`}
                    label={o.label}
                    body={o.body}
                    state={currentAnswer?.selected === o.label ? 'selected' : 'idle'}
                    disabled={submitting}
                    onSelect={() => update(current.question_id, { selected: o.label })}
                  />
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ice-200 bg-ice-50/50 px-5 py-4 sm:px-7 rounded-b-2xl">
              <Button variant="outline" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0} leftIcon={<ArrowLeft className="h-4 w-4" />}>Previous</Button>
              <Button variant="ghost" size="sm" onClick={() => update(current.question_id, { selected: null })} disabled={!currentAnswer?.selected} leftIcon={<Eraser className="h-4 w-4" />}>Clear answer</Button>
              {index < questions.length - 1 ? (
                <Button onClick={() => setIndex((i) => i + 1)} rightIcon={<ArrowRight className="h-4 w-4" />}>Next</Button>
              ) : (
                <Button onClick={() => setConfirmOpen(true)} leftIcon={<Send className="h-4 w-4" />}>Review &amp; submit</Button>
              )}
            </div>
          </article>
          <p className="mt-3 hidden text-center text-xs text-ink-faint sm:block">Shortcuts: letter keys select · ← → navigate · F flag</p>
        </main>

        <aside className="hidden lg:block">
          <div className="sticky top-24 space-y-4 rounded-2xl border border-ice-200 bg-white p-5 shadow-card">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-brand-50 py-2"><p className="text-lg font-semibold tabular-nums text-brand-700">{summary.answered}</p><p className="text-[11px] text-ink-muted">Answered</p></div>
              <div className="rounded-lg bg-ice-100 py-2"><p className="text-lg font-semibold tabular-nums text-ink">{summary.unanswered}</p><p className="text-[11px] text-ink-muted">Remaining</p></div>
              <div className="rounded-lg bg-amber-50 py-2"><p className="text-lg font-semibold tabular-nums text-amber-700">{summary.flagged}</p><p className="text-[11px] text-ink-muted">Flagged</p></div>
            </div>
            <div className="max-h-[48vh] overflow-y-auto pr-1 scrollbar-thin">
              <NavigatorGrid payload={payload} answers={answers} current={index} onJump={setIndex} />
            </div>
            <div className="flex items-center justify-between border-t border-ice-200 pt-3 text-xs">{syncStatus}</div>
          </div>
        </aside>
      </div>

      {/* Mobile action bar */}
      <div className="sticky bottom-0 z-20 flex items-center justify-between gap-3 border-t border-ice-200 bg-white px-4 py-3 lg:hidden">
        <Button variant="outline" size="sm" onClick={() => setNavOpen(true)} leftIcon={<Grid3x3 className="h-4 w-4" />}>Questions</Button>
        <div className="text-xs">{syncStatus}</div>
        <Button size="sm" onClick={() => setConfirmOpen(true)} leftIcon={<Send className="h-4 w-4" />} disabled={submitting}>Submit</Button>
      </div>

      <Modal open={navOpen} onClose={() => setNavOpen(false)} title="Question navigator" description={`${summary.answered} answered · ${summary.flagged} flagged`} size="lg">
        <NavigatorGrid payload={payload} answers={answers} current={index} onJump={(i) => { setIndex(i); setNavOpen(false); }} />
      </Modal>

      <Modal open={infoOpen} onClose={() => setInfoOpen(false)} title="Exam instructions">
        <p className="whitespace-pre-line text-sm leading-7 text-ink-soft">{exam.instructions}</p>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        title="Submit your exam?"
        description="Once submitted, your answers can no longer be changed."
        confirmLabel="Submit exam"
        loading={submitting}
        onConfirm={() => { setConfirmOpen(false); void finish('manual'); }}
        onCancel={() => setConfirmOpen(false)}
      >
        <dl className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl bg-brand-50 p-3"><dt className="text-[11px] text-ink-muted">Answered</dt><dd className="text-xl font-semibold text-brand-700">{summary.answered}</dd></div>
          <div className="rounded-xl bg-ice-100 p-3"><dt className="text-[11px] text-ink-muted">Unanswered</dt><dd className="text-xl font-semibold text-ink">{summary.unanswered}</dd></div>
          <div className="rounded-xl bg-amber-50 p-3"><dt className="text-[11px] text-ink-muted">Flagged</dt><dd className="text-xl font-semibold text-amber-700">{summary.flagged}</dd></div>
        </dl>
        {summary.unanswered > 0 && (
          <p className="mt-4 flex items-start gap-2 text-sm text-amber-800"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />Unanswered questions are scored as incorrect.</p>
        )}
        {failed.size > 0 && <p className="mt-3 text-xs text-ink-muted">Unsynced answers will be included with your submission.</p>}
      </ConfirmDialog>

      {submitting && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-white/80 backdrop-blur-sm" role="status">
          <div className="flex flex-col items-center gap-3 text-sm text-ink-muted">
            <Loader2 className="h-7 w-7 animate-spin text-brand-600" aria-hidden />
            {remaining <= 0 ? 'Time is up — submitting your exam…' : 'Submitting your exam…'}
          </div>
        </div>
      )}
    </div>
  );
}
