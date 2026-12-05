import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { Archive, ArrowDown, ArrowLeft, ArrowUp, Plus, RotateCcw, Send, Shuffle, Trash2, Undo2, X } from 'lucide-react';
import {
  Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, ConfirmDialog, DescriptionList, EmptyState, ErrorState, Field, Input, PageLoader,
  Pagination, SearchInput, Select, SkeletonRows, StatCard, StatusBadge, TBody, THead, Table, Tabs, Td, Textarea, Th, Tr, useToast,
} from '@/components/ui';
import { ColumnChart } from '@/components/charts/Charts';
import { useDebounce } from '@/hooks/useDebounce';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { assertConfigured, supabase } from '@/lib/supabase';
import { cn, formatDateTime, formatMinutes, formatPercent, truncate } from '@/lib/utils';
import type { ExamStatus, MockExamRow } from '@/types/database';
import { OPTION_LABELS } from '@/types/domain';
import {
  useAdminExam, useAdminQuestions, useAdminSubjects, useAutofillExam, useDeleteExam, useExamQuestions, useExamStats, useSaveExam,
  useSetExamQuestions, useSetExamStatus, type ExamQuestionItem,
} from '../api';

type Tab = 'settings' | 'questions' | 'preview' | 'results';

/** Converts a timestamptz to the value an <input type="datetime-local"> expects (local time). */
function toLocalInput(v: string | null) {
  if (!v) return '';
  const d = new Date(v);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const settingsSchema = z.object({
  title: z.string().trim().min(3, 'At least 3 characters').max(200),
  description: z.string().max(4000),
  instructions: z.string().max(8000),
  question_count: z.number({ error: 'Enter a number' }).int().min(1, 'At least 1').max(500, 'At most 500'),
  duration_minutes: z.number({ error: 'Enter a number' }).int().min(1, 'At least 1 minute').max(600, 'At most 600 minutes'),
  pass_percent: z.number({ error: 'Enter a number' }).min(0).max(100),
  max_attempts: z.string().refine((v) => v === '' || (/^\d+$/.test(v) && +v >= 1 && +v <= 100), 'Leave blank for unlimited, or 1–100'),
  shuffle_questions: z.boolean(),
  allow_review: z.boolean(),
  show_explanations: z.boolean(),
  available_from: z.string(),
  available_until: z.string(),
}).refine((v) => !v.available_from || !v.available_until || new Date(v.available_until) > new Date(v.available_from), {
  path: ['available_until'], message: 'Must be after the start time',
});
type SettingsValues = z.infer<typeof settingsSchema>;

function SettingsTab({ exam, locked }: { exam: MockExamRow; locked: boolean }) {
  const toast = useToast();
  const save = useSaveExam();
  const { register, handleSubmit, reset, watch, formState: { errors, isSubmitting, isDirty } } = useForm<SettingsValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: fromExam(exam),
  });
  useEffect(() => { reset(fromExam(exam)); }, [exam, reset]);
  const allowReview = watch('allow_review');

  const onSubmit = handleSubmit(async (v) => {
    try {
      await save.mutateAsync({
        id: exam.id, title: v.title, description: v.description.trim() || null, instructions: v.instructions.trim() || null,
        question_count: v.question_count, duration_minutes: v.duration_minutes, pass_percent: v.pass_percent,
        max_attempts: v.max_attempts === '' ? null : Number(v.max_attempts),
        shuffle_questions: v.shuffle_questions, allow_review: v.allow_review, show_explanations: v.allow_review && v.show_explanations,
        available_from: v.available_from ? new Date(v.available_from).toISOString() : null,
        available_until: v.available_until ? new Date(v.available_until).toISOString() : null,
      });
      toast.success('Exam settings saved');
    } catch (e) {
      toast.fromError(e, 'Settings not saved');
    }
  });

  return (
    <Card>
      <CardBody>
        {locked && (
          <Alert tone="info" className="mb-5" title="Scoring settings are locked">
            Question count, duration, pass mark, attempt limit and question order can only change in draft, so results already recorded stay fair.
            You can still edit the wording, availability window and review options.
          </Alert>
        )}
        <form onSubmit={onSubmit} noValidate>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Title" htmlFor="x-title" error={errors.title?.message} required className="sm:col-span-2"><Input id="x-title" {...register('title')} /></Field>
            <Field label="Short description" htmlFor="x-desc" error={errors.description?.message} className="sm:col-span-2" hint="Shown on the student exam list.">
              <Textarea id="x-desc" rows={2} {...register('description')} />
            </Field>
            <Field label="Instructions" htmlFor="x-instr" error={errors.instructions?.message} className="sm:col-span-2" hint="Shown before the student starts.">
              <Textarea id="x-instr" rows={4} {...register('instructions')} />
            </Field>
            {locked ? (
              <DescriptionList className="sm:col-span-2" items={[
                { label: 'Number of questions', value: exam.question_count },
                { label: 'Duration', value: formatMinutes(exam.duration_minutes) },
                { label: 'Pass mark', value: `${Number(exam.pass_percent)}%` },
                { label: 'Attempts allowed per student', value: exam.max_attempts ?? 'Unlimited' },
                { label: 'Question order', value: exam.shuffle_questions ? 'Shuffled for each attempt' : 'Fixed' },
              ]} />
            ) : (
              <>
                <Field label="Number of questions" htmlFor="x-count" error={errors.question_count?.message} required hint="Default 200">
                  <Input id="x-count" type="number" min={1} max={500} {...register('question_count', { valueAsNumber: true })} />
                </Field>
                <Field label="Duration (minutes)" htmlFor="x-dur" error={errors.duration_minutes?.message} required>
                  <Input id="x-dur" type="number" min={1} max={600} {...register('duration_minutes', { valueAsNumber: true })} />
                </Field>
                <Field label="Pass mark (%)" htmlFor="x-pass" error={errors.pass_percent?.message} required>
                  <Input id="x-pass" type="number" min={0} max={100} step="0.5" {...register('pass_percent', { valueAsNumber: true })} />
                </Field>
                <Field label="Attempts allowed per student" htmlFor="x-max" error={errors.max_attempts?.message} hint="Blank = unlimited">
                  <Input id="x-max" inputMode="numeric" {...register('max_attempts')} />
                </Field>
              </>
            )}
            <Field label="Available from" htmlFor="x-from" error={errors.available_from?.message} hint="Optional">
              <Input id="x-from" type="datetime-local" {...register('available_from')} />
            </Field>
            <Field label="Available until" htmlFor="x-until" error={errors.available_until?.message} hint="Optional">
              <Input id="x-until" type="datetime-local" {...register('available_until')} />
            </Field>
            <div className="space-y-3 sm:col-span-2">
              {!locked && <Checkbox {...register('shuffle_questions')} label="Shuffle question order for each attempt" />}
              <Checkbox {...register('allow_review')} label="Allow students to review answers after submitting" description="When off, students only see their score and subject breakdown." />
              {/* Not rendered (rather than disabled) when review is off: disabled inputs submit as undefined. */}
              {allowReview && <Checkbox {...register('show_explanations')} label="Show correct answers and explanations in review" />}
            </div>
          </div>
          <div className="mt-6 flex justify-end gap-3 border-t border-ice-200 pt-5">
            <Button type="button" variant="outline" disabled={!isDirty} onClick={() => reset(fromExam(exam))}>Discard changes</Button>
            <Button type="submit" loading={isSubmitting} disabled={locked && !isDirty}>Save settings</Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}

function fromExam(x: MockExamRow): SettingsValues {
  return {
    title: x.title, description: x.description ?? '', instructions: x.instructions ?? '',
    question_count: x.question_count, duration_minutes: x.duration_minutes, pass_percent: Number(x.pass_percent),
    max_attempts: x.max_attempts == null ? '' : String(x.max_attempts),
    shuffle_questions: x.shuffle_questions, allow_review: x.allow_review, show_explanations: x.show_explanations,
    available_from: toLocalInput(x.available_from), available_until: toLocalInput(x.available_until),
  };
}

function QuestionsTab({ exam, locked, items }: { exam: MockExamRow; locked: boolean; items: ExamQuestionItem[] }) {
  const toast = useToast();
  const setQuestions = useSetExamQuestions();
  const autofill = useAutofillExam();
  const subjects = useAdminSubjects();
  const [search, setSearch] = useState('');
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [fillSubjects, setFillSubjects] = useState<Set<string>>(new Set());
  const [confirmClear, setConfirmClear] = useState(false);
  const debounced = useDebounce(search, 350);
  useEffect(() => setPage(1), [debounced, subjectId]);
  const bank = useAdminQuestions({ search: debounced, subjectId, topicId: null, status: 'published', difficulty: null, page, pageSize: 10 });

  const ids = useMemo(() => items.map((i) => i.question.id), [items]);
  const selected = useMemo(() => new Set(ids), [ids]);
  const remaining = Math.max(0, exam.question_count - ids.length);

  async function apply(next: string[], message?: string) {
    try {
      await setQuestions.mutateAsync({ examId: exam.id, ids: next });
      if (message) toast.success(message);
    } catch (e) {
      toast.fromError(e, 'Questions not updated');
    }
  }
  function move(index: number, delta: number) {
    const next = [...ids];
    const [id] = next.splice(index, 1);
    next.splice(index + delta, 0, id);
    void apply(next);
  }
  async function runAutofill() {
    if (!remaining) return;
    try {
      const n = await autofill.mutateAsync({ examId: exam.id, subjectIds: [...fillSubjects], count: remaining });
      if (n < remaining) toast.info(`${n} question${n === 1 ? '' : 's'} added`, `Only ${n} unused published question${n === 1 ? ' was' : 's were'} available in the chosen subjects.`);
      else toast.success(`${n} questions added`, 'Questions were spread evenly across subjects.');
    } catch (e) {
      toast.fromError(e, 'Autofill failed');
    }
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card>
        <CardHeader title={`Selected questions (${ids.length} / ${exam.question_count})`}
          description={remaining ? `${remaining} more needed before publishing.` : ids.length > exam.question_count ? `Remove ${ids.length - exam.question_count} to match the configured count.` : 'Count matches the exam settings.'}
          action={!locked && ids.length > 0 ? <Button variant="ghost" size="sm" leftIcon={<RotateCcw className="h-4 w-4" />} onClick={() => setConfirmClear(true)}>Clear</Button> : undefined} />
        <CardBody>
          {!ids.length ? <EmptyState title="No questions selected" description="Add questions from the bank or use autofill." /> : (
            <ol className="max-h-[560px] space-y-1.5 overflow-y-auto pr-1">
              {items.map((it, i) => (
                <li key={it.question.id} className="flex items-start gap-3 rounded-lg bg-ice-50 px-3 py-2.5 ring-1 ring-ice-200">
                  <span className="mt-0.5 w-8 shrink-0 text-right text-xs font-semibold tabular-nums text-ink-faint">{i + 1}.</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-ink">{truncate(it.question.stem, 140)}</span>
                    <span className="mt-0.5 block text-xs text-ink-muted">{it.question.subject?.name} · {it.question.topic?.name}
                      {it.question.status !== 'published' && <Badge tone="danger" className="ml-2">Not published</Badge>}</span>
                  </span>
                  {!locked && (
                    <span className="flex shrink-0 gap-0.5">
                      <Button variant="ghost" size="icon" className="h-7 w-7" disabled={i === 0 || setQuestions.isPending} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp className="h-3.5 w-3.5" /></Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7" disabled={i === items.length - 1 || setQuestions.isPending} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown className="h-3.5 w-3.5" /></Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7" disabled={setQuestions.isPending} onClick={() => apply(ids.filter((x) => x !== it.question.id))} aria-label="Remove"><X className="h-3.5 w-3.5" /></Button>
                    </span>
                  )}
                </li>
              ))}
            </ol>
          )}
        </CardBody>
      </Card>

      {!locked && (
        <div className="space-y-5">
          <Card>
            <CardHeader title="Autofill" description="Add random published questions not already in this exam, spread evenly across the chosen subjects (all subjects if none chosen)." />
            <CardBody>
              <div className="flex flex-wrap gap-2">
                {subjects.data?.map((s) => {
                  const on = fillSubjects.has(s.id);
                  return (
                    <button key={s.id} type="button" aria-pressed={on} onClick={() => setFillSubjects((p) => { const n = new Set(p); if (on) n.delete(s.id); else n.add(s.id); return n; })}
                      className={cn('rounded-full border px-3 py-1 text-xs font-medium transition-colors', on ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-ice-300 text-ink-muted hover:border-brand-200')}>
                      {s.name}
                    </button>
                  );
                })}
              </div>
              <Button className="mt-4" variant="secondary" leftIcon={<Shuffle className="h-4 w-4" />} disabled={!remaining} loading={autofill.isPending} onClick={runAutofill}>
                {remaining ? `Add ${remaining} question${remaining === 1 ? '' : 's'}` : 'Exam is full'}
              </Button>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Add from the question bank" description="Only published questions can be used in exams." />
            <CardBody className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row">
                <SearchInput value={search} onChange={setSearch} placeholder="Search question text…" className="flex-1" />
                <Select aria-label="Subject" value={subjectId ?? ''} onChange={(e) => setSubjectId(e.target.value || null)} className="sm:w-48">
                  <option value="">All subjects</option>
                  {subjects.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </div>
              {bank.isLoading ? <SkeletonRows rows={5} /> : bank.isError ? <ErrorState error={bank.error} onRetry={() => bank.refetch()} /> : !bank.data?.items.length ? (
                <p className="py-6 text-center text-sm text-ink-muted">No published questions match.</p>
              ) : (
                <ul className="space-y-1.5">
                  {bank.data.items.map((q) => {
                    const added = selected.has(q.id);
                    return (
                      <li key={q.id} className="flex items-start gap-3 rounded-lg px-3 py-2.5 ring-1 ring-ice-200">
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm text-ink">{truncate(q.stem, 140)}</span>
                          <span className="mt-0.5 block text-xs text-ink-muted">{q.subject?.name} · {q.topic?.name}</span>
                        </span>
                        <Button size="sm" variant={added ? 'ghost' : 'outline'} disabled={added || setQuestions.isPending || ids.length >= 500}
                          leftIcon={added ? undefined : <Plus className="h-3.5 w-3.5" />} onClick={() => apply([...ids, q.id])}>
                          {added ? 'Added' : 'Add'}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {bank.data && <Pagination page={page} pageSize={10} total={bank.data.total} onPageChange={setPage} />}
            </CardBody>
          </Card>
        </div>
      )}
      <ConfirmDialog open={confirmClear} tone="danger" title="Remove all selected questions?" description="The questions stay in the bank; only this exam's selection is cleared."
        confirmLabel="Clear selection" loading={setQuestions.isPending}
        onConfirm={async () => { await apply([], 'Selection cleared'); setConfirmClear(false); }} onCancel={() => setConfirmClear(false)} />
    </div>
  );
}

interface PreviewQuestion { id: string; stem: string; options: { label: string; body: string }[]; correct: string | null; explanation: string | null }

function PreviewTab({ exam, items }: { exam: MockExamRow; items: ExamQuestionItem[] }) {
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const pageItems = items.slice((page - 1) * pageSize, page * pageSize);
  const ids = pageItems.map((i) => i.question.id);
  const preview = useQuery({
    queryKey: ['admin', 'exam-preview', exam.id, ids],
    enabled: ids.length > 0,
    queryFn: async (): Promise<Record<string, PreviewQuestion>> => {
      assertConfigured();
      const [opts, keys] = await Promise.all([
        supabase.from('question_options').select('question_id, label, body').in('question_id', ids),
        supabase.from('question_keys').select('question_id, correct_option, explanation').in('question_id', ids),
      ]);
      if (opts.error) throw opts.error;
      if (keys.error) throw keys.error;
      const map: Record<string, PreviewQuestion> = {};
      for (const it of pageItems) map[it.question.id] = { id: it.question.id, stem: it.question.stem, options: [], correct: null, explanation: null };
      for (const o of opts.data ?? []) map[o.question_id]?.options.push({ label: o.label, body: o.body });
      for (const k of keys.data ?? []) if (map[k.question_id]) { map[k.question_id].correct = k.correct_option; map[k.question_id].explanation = k.explanation; }
      for (const q of Object.values(map)) q.options.sort((a, b) => OPTION_LABELS.indexOf(a.label as never) - OPTION_LABELS.indexOf(b.label as never));
      return map;
    },
  });

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="What students see before starting" />
        <CardBody>
          <h3 className="font-display text-xl font-semibold text-ink">{exam.title}</h3>
          {exam.description && <p className="mt-1 text-sm text-ink-muted">{exam.description}</p>}
          <DescriptionList className="mt-4" items={[
            { label: 'Questions', value: exam.question_count },
            { label: 'Time limit', value: formatMinutes(exam.duration_minutes) },
            { label: 'Pass mark', value: `${Number(exam.pass_percent)}%` },
            { label: 'Attempts', value: exam.max_attempts ?? 'Unlimited' },
            { label: 'Review after submission', value: exam.allow_review ? (exam.show_explanations ? 'Answers and explanations' : 'Answers only') : 'Score only' },
            { label: 'Availability', value: exam.available_from || exam.available_until ? `${exam.available_from ? formatDateTime(exam.available_from) : 'Now'} – ${exam.available_until ? formatDateTime(exam.available_until) : 'no end'}` : 'Always' },
          ]} />
          {exam.instructions && <div className="mt-4 whitespace-pre-line rounded-lg bg-ice-50 p-4 text-sm text-ink-soft">{exam.instructions}</div>}
        </CardBody>
      </Card>
      {!items.length ? <EmptyState title="No questions to preview" /> : preview.isLoading ? <SkeletonRows rows={6} /> : preview.isError ? <ErrorState error={preview.error} onRetry={() => preview.refetch()} /> : (
        <div className="space-y-3">
          {pageItems.map((it, i) => {
            const q = preview.data?.[it.question.id];
            return (
              <Card key={it.question.id}>
                <CardBody>
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">Question {(page - 1) * pageSize + i + 1} · {it.question.subject?.name}</p>
                  <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-ink">{it.question.stem}</p>
                  <ul className="mt-3 space-y-1.5">
                    {q?.options.map((o) => (
                      <li key={o.label} className={cn('flex gap-3 rounded-lg px-3 py-2 text-sm ring-1', o.label === q.correct ? 'bg-emerald-50 ring-emerald-200' : 'ring-ice-200')}>
                        <span className="font-semibold text-ink-muted">{o.label}</span><span className="text-ink">{o.body}</span>
                        {o.label === q.correct && <Badge tone="success" className="ml-auto">Correct</Badge>}
                      </li>
                    ))}
                  </ul>
                  {q?.explanation && <p className="mt-3 whitespace-pre-line text-sm text-ink-muted"><span className="font-medium text-ink-soft">Explanation: </span>{q.explanation}</p>}
                </CardBody>
              </Card>
            );
          })}
          <Pagination page={page} pageSize={pageSize} total={items.length} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}

function ResultsTab({ examId }: { examId: string }) {
  const stats = useExamStats(examId);
  if (stats.isLoading) return <SkeletonRows rows={6} />;
  if (stats.isError) return <ErrorState error={stats.error} onRetry={() => stats.refetch()} />;
  const s = stats.data!;
  if (!s.summary.attempts) return <EmptyState title="No attempts yet" description="Results appear here once students sit this exam." />;
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Submitted attempts" value={s.summary.submitted} hint={`${s.summary.in_progress} in progress · ${s.summary.students} students`} />
        <StatCard label="Average score" value={formatPercent(s.summary.average_score)} hint={`Best ${formatPercent(s.summary.best_score)} · lowest ${formatPercent(s.summary.lowest_score)}`} tone="teal" />
        <StatCard label="Pass rate" value={formatPercent(s.summary.pass_rate)} tone="success" />
        <StatCard label="Average time" value={s.summary.average_minutes == null ? '—' : `${Math.round(s.summary.average_minutes)} min`} hint={`${s.summary.timeouts} timed out`} tone="warning" />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card><CardHeader title="Score distribution" /><CardBody><ColumnChart data={s.distribution} xKey="label" yKey="count" name="Attempts" /></CardBody></Card>
        <Card>
          <CardHeader title="Hardest questions" description="Lowest correct rate among submitted attempts." />
          <CardBody>
            {!s.hardest_questions.length ? <p className="text-sm text-ink-muted">Not enough data yet.</p> : (
              <ul className="space-y-2">
                {s.hardest_questions.map((q) => (
                  <li key={q.question_id} className="flex items-start gap-3 text-sm">
                    <Link to={`/admin/questions/${q.question_id}`} className="min-w-0 flex-1 text-ink hover:text-brand-700">{truncate(q.stem, 110)}</Link>
                    <span className="shrink-0 tabular-nums text-ink-muted">{formatPercent(q.correct_rate)} of {q.answered}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
      <Card className="overflow-hidden">
        <CardHeader title="Attempts" />
        <Table>
          <THead><tr><Th>Student</Th><Th>Attempt</Th><Th>Status</Th><Th className="text-right">Score</Th><Th>Submitted</Th><Th /></tr></THead>
          <TBody>
            {s.attempts.map((a) => (
              <Tr key={a.id}>
                <Td><Link to={`/admin/students/${a.student_id}`} className="font-medium text-ink hover:text-brand-700">{a.student_name}</Link><span className="block text-xs text-ink-muted">{a.student_email}</span></Td>
                <Td className="tabular-nums">#{a.attempt_number}</Td>
                <Td><StatusBadge status={a.status} />{a.submission_type === 'timeout' && <Badge tone="warning" className="ml-1.5">Timed out</Badge>}</Td>
                <Td className="text-right tabular-nums">{a.score_percent == null ? '—' : <span className={a.passed ? 'text-emerald-700' : 'text-red-700'}>{formatPercent(a.score_percent)}</span>}</Td>
                <Td className="text-ink-muted">{a.submitted_at ? formatDateTime(a.submitted_at) : '—'}</Td>
                <Td className="text-right">{a.status === 'submitted' && <Link to={`/admin/attempts/${a.id}`} className="text-sm font-medium text-brand-700 hover:underline">View</Link>}</Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </Card>
    </div>
  );
}

export default function ExamEditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const exam = useAdminExam(id);
  const questions = useExamQuestions(id);
  const setStatus = useSetExamStatus();
  const del = useDeleteExam();
  const [tab, setTab] = useState<Tab>('settings');
  const [pending, setPending] = useState<{ status: ExamStatus } | 'delete' | null>(null);
  useDocumentTitle(exam.data?.title ?? 'Exam');

  if (exam.isLoading) return <PageLoader />;
  if (exam.isError || !exam.data) return <ErrorState error={exam.error} onRetry={() => exam.refetch()} />;
  const x = exam.data;
  const locked = x.status !== 'draft';
  const items = questions.data ?? [];
  const ready = items.length === x.question_count && items.every((i) => i.question.status === 'published');

  async function confirm() {
    if (!pending) return;
    try {
      if (pending === 'delete') {
        await del.mutateAsync(x.id);
        toast.success('Exam deleted');
        navigate('/admin/exams');
        return;
      }
      await setStatus.mutateAsync({ id: x.id, status: pending.status });
      toast.success({ published: 'Exam published', draft: 'Exam moved to draft', archived: 'Exam archived' }[pending.status]);
    } catch (e) {
      toast.fromError(e, 'Action failed');
    } finally {
      setPending(null);
    }
  }

  const dialog = pending === 'delete'
    ? { title: 'Delete this exam?', description: 'Only exams without attempts can be deleted. Archive it instead to keep results.', label: 'Delete', tone: 'danger' as const }
    : pending?.status === 'published'
      ? { title: 'Publish this exam?', description: 'Students will be able to start it immediately (subject to the availability window). Settings and questions are locked while published.', label: 'Publish', tone: 'primary' as const }
      : pending?.status === 'draft'
        ? { title: 'Move back to draft?', description: 'Students can no longer start new attempts. In-progress attempts can still be submitted, and existing results are kept.', label: 'Unpublish', tone: 'primary' as const }
        : { title: 'Archive this exam?', description: 'It is hidden from students. Results remain available to staff and students.', label: 'Archive', tone: 'danger' as const };

  return (
    <div className="space-y-5">
      <Link to="/admin/exams" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"><ArrowLeft className="h-4 w-4" aria-hidden />All exams</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3"><h1 className="font-display text-2xl font-semibold text-ink">{x.title}</h1><StatusBadge status={x.status} /></div>
          <p className="mt-1 text-sm text-ink-muted">{items.length} / {x.question_count} questions · {formatMinutes(x.duration_minutes)} · pass mark {Number(x.pass_percent)}%</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {x.status === 'draft' && <>
            <Button variant="ghost" leftIcon={<Trash2 className="h-4 w-4" />} onClick={() => setPending('delete')}>Delete</Button>
            <Button leftIcon={<Send className="h-4 w-4" />} disabled={!ready} title={ready ? undefined : 'Select exactly the configured number of published questions first'} onClick={() => setPending({ status: 'published' })}>Publish</Button>
          </>}
          {x.status === 'published' && <>
            <Button variant="outline" leftIcon={<Undo2 className="h-4 w-4" />} onClick={() => setPending({ status: 'draft' })}>Unpublish</Button>
            <Button variant="outline" leftIcon={<Archive className="h-4 w-4" />} onClick={() => setPending({ status: 'archived' })}>Archive</Button>
          </>}
          {x.status === 'archived' && <Button variant="outline" leftIcon={<Undo2 className="h-4 w-4" />} onClick={() => setPending({ status: 'draft' })}>Restore to draft</Button>}
        </div>
      </div>
      {x.status === 'draft' && !ready && (
        <Alert tone="warning" title="Not ready to publish">
          {items.length !== x.question_count ? `The exam is set to ${x.question_count} questions but ${items.length} are selected. ` : ''}
          {items.some((i) => i.question.status !== 'published') ? 'Some selected questions are no longer published.' : ''}
        </Alert>
      )}
      <Tabs<Tab> value={tab} onChange={setTab} items={[
        { value: 'settings', label: 'Settings' }, { value: 'questions', label: 'Questions', count: items.length },
        { value: 'preview', label: 'Preview' }, { value: 'results', label: 'Results' },
      ]} />
      {questions.isError ? <ErrorState error={questions.error} onRetry={() => questions.refetch()} /> : tab === 'settings' ? <SettingsTab exam={x} locked={locked} />
        : tab === 'questions' ? (questions.isLoading ? <SkeletonRows rows={8} /> : <QuestionsTab exam={x} locked={locked} items={items} />)
          : tab === 'preview' ? <PreviewTab exam={x} items={items} /> : <ResultsTab examId={x.id} />}
      <ConfirmDialog open={!!pending} tone={dialog.tone} title={dialog.title} description={dialog.description} confirmLabel={dialog.label}
        loading={setStatus.isPending || del.isPending} onConfirm={confirm} onCancel={() => setPending(null)} />
    </div>
  );
}
