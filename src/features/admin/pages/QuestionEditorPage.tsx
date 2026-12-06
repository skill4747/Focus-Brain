import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Archive, ArrowDown, ArrowLeft, ArrowUp, Copy, Eye, EyeOff, ImagePlus, Plus, RotateCcw, Save, Send, Trash2 } from 'lucide-react';
import {
  Alert, Badge, Button, ButtonLink, Card, CardBody, CardHeader, ConfirmDialog, DescriptionList, ErrorState, Field, Input, Modal, PageHeader,
  PageLoader, Select, StatusBadge, Textarea, useToast,
} from '@/components/ui';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { getErrorMessage } from '@/lib/errors';
import { cn, formatDateTime } from '@/lib/utils';
import type { ContentStatus, DifficultyLevel, OptionLabel } from '@/types/database';
import { OPTION_LABELS, type QuestionMediaItem } from '@/types/domain';
import { useMediaAssets, useSignedUrls } from '@/features/media/api';
import { MediaPicker } from '@/features/media/MediaPicker';
import { MediaThumb } from '@/features/media/MediaThumb';
import { QuestionFigures } from '@/features/media/QuestionFigures';
import { OptionButton } from '@/features/student/components/OptionButton';
import { Explanation } from '@/features/student/components/Explanation';
import { useAdminQuestion, useAdminSubjects, useDeleteQuestions, useSaveQuestion, useSetQuestionStatus } from '../api';
import { questionFormSchema, type QuestionFormValues } from '../questionSchema';

const empty: QuestionFormValues = {
  subject_id: '', topic_id: '', difficulty: '', stem: '', option_a: '', option_b: '', option_c: '', option_d: '', option_e: '',
  correct_option: undefined as unknown as OptionLabel, explanation: '', references: [], media: [],
};

export default function QuestionEditorPage() {
  const { id } = useParams();
  const isNew = !id;
  // "Duplicate" opens a new question pre-filled from an existing one.
  const [params] = useSearchParams();
  const copyId = isNew ? params.get('copy') : null;
  useDocumentTitle(isNew ? 'New question' : 'Edit question');
  const navigate = useNavigate();
  const toast = useToast();
  const subjects = useAdminSubjects();
  const question = useAdminQuestion(id ?? copyId ?? undefined);
  const save = useSaveQuestion();
  const setStatus = useSetQuestionStatus();
  const del = useDeleteQuestions();
  const [preview, setPreview] = useState(false);
  const [previewRevealed, setPreviewRevealed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const library = useMediaAssets();

  const form = useForm<QuestionFormValues>({ resolver: zodResolver(questionFormSchema), defaultValues: empty });
  const { register, handleSubmit, formState, control, reset, setValue } = form;
  const { errors, isDirty } = formState;
  const refs = useFieldArray({ control, name: 'references' });
  const media = useFieldArray({ control, name: 'media' });
  const values = useWatch({ control }) as QuestionFormValues;

  useEffect(() => {
    const q = question.data;
    if (!q) return;
    const opt = (l: OptionLabel) => q.question_options.find((o) => o.label === l)?.body ?? '';
    reset({
      subject_id: q.subject_id,
      topic_id: q.topic_id ?? '',
      difficulty: (q.difficulty ?? '') as QuestionFormValues['difficulty'],
      // A copy needs different text: identical questions are rejected as duplicates.
      stem: copyId ? `[Copy] ${q.stem}`.slice(0, 5000) : q.stem,
      option_a: opt('A'), option_b: opt('B'), option_c: opt('C'), option_d: opt('D'), option_e: opt('E'),
      correct_option: (q.question_keys?.correct_option ?? undefined) as OptionLabel,
      explanation: q.question_keys?.explanation ?? '',
      references: [...q.question_references].sort((a, b) => a.sort_order - b.sort_order).map((r) => ({ citation: r.citation, url: r.url ?? '' })),
      media: [...(q.question_media ?? [])]
        .sort((a, b) => (a.placement === b.placement ? a.position - b.position : a.placement === 'stem' ? -1 : 1))
        .map((m) => ({ asset_id: m.asset_id, placement: m.placement })),
    });
  }, [question.data, reset, copyId]);

  const topics = useMemo(() => subjects.data?.find((s) => s.id === values.subject_id)?.topics ?? [], [subjects.data, values.subject_id]);
  const currentStatus: ContentStatus = isNew ? 'draft' : question.data?.status ?? 'draft';
  const assetById = useMemo(() => new Map((library.data ?? []).map((a) => [a.id, a])), [library.data]);
  const attachedPaths = (values.media ?? []).map((m) => assetById.get(m.asset_id)?.storage_path).filter((p): p is string => !!p);
  const thumbUrls = useSignedUrls(attachedPaths);
  const previewFigures: QuestionMediaItem[] = (values.media ?? []).flatMap((m, i) => {
    const a = assetById.get(m.asset_id);
    return a ? [{
      asset_id: a.id, path: a.storage_path, placement: m.placement, position: i, title: a.title, alt_text: a.alt_text, caption: a.caption,
      credit: a.credit, licence: a.licence, source_url: a.source_url, width: a.width, height: a.height,
    }] : [];
  });

  const submit = (status: ContentStatus) =>
    handleSubmit(async (v) => {
      setFormError(null);
      try {
        const newId = await save.mutateAsync({
          id: id,
          subject_id: v.subject_id,
          topic_id: v.topic_id || null,
          stem: v.stem,
          difficulty: (v.difficulty || null) as DifficultyLevel | null,
          status,
          options: { A: v.option_a, B: v.option_b, C: v.option_c, D: v.option_d, ...(v.option_e.trim() ? { E: v.option_e } : {}) },
          correct_option: v.correct_option,
          explanation: v.explanation,
          references: v.references.map((r) => ({ citation: r.citation, url: r.url || null })),
          media: v.media,
        });
        toast.success(status === 'published' ? 'Question saved and published' : 'Question saved');
        if (isNew) navigate(`/admin/questions/${newId}`, { replace: true });
        else reset(v);
      } catch (e) {
        setFormError(getErrorMessage(e));
      }
    }, () => setFormError('Please correct the highlighted fields.'));

  async function changeStatus(status: ContentStatus) {
    if (!id) return;
    if (isDirty) {
      toast.info('Save your changes first', 'You have unsaved edits.');
      return;
    }
    try {
      await setStatus.mutateAsync({ ids: [id], status });
      toast.success(status === 'published' ? 'Question published' : status === 'archived' ? 'Question archived' : 'Question moved to draft');
    } catch (e) {
      toast.fromError(e, 'Status not changed');
    }
  }

  if (!isNew && question.isLoading) return <PageLoader />;
  if (!isNew && question.isError) return <ErrorState error={question.error} onRetry={() => question.refetch()} />;

  const optionFields = [
    { key: 'option_a', label: 'A' },
    { key: 'option_b', label: 'B' },
    { key: 'option_c', label: 'C' },
    { key: 'option_d', label: 'D' },
    { key: 'option_e', label: 'E' },
  ] as const;
  const subjectName = subjects.data?.find((s) => s.id === values.subject_id)?.name;
  const topicName = topics.find((t) => t.id === values.topic_id)?.name;

  return (
    <div className="space-y-6">
      <Link to="/admin/questions" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"><ArrowLeft className="h-4 w-4" aria-hidden />Question bank</Link>
      <PageHeader
        eyebrow="Content"
        title={copyId ? 'Duplicate question' : isNew ? 'New question' : 'Edit question'}
        actions={
          <>
            <Button variant="outline" leftIcon={<Eye className="h-4 w-4" />} onClick={() => { setPreviewRevealed(false); setPreview(true); }}>Preview</Button>
            {isNew ? (
              <>
                <Button variant="outline" leftIcon={<Save className="h-4 w-4" />} onClick={submit('draft')} loading={save.isPending}>Save draft</Button>
                <Button leftIcon={<Send className="h-4 w-4" />} onClick={submit('published')} loading={save.isPending}>Save &amp; publish</Button>
              </>
            ) : (
              <Button leftIcon={<Save className="h-4 w-4" />} onClick={submit(currentStatus)} loading={save.isPending} disabled={!isDirty}>Save changes</Button>
            )}
          </>
        }
      />
      {formError && <Alert tone="danger">{formError}</Alert>}
      {copyId && <Alert tone="info">This is a copy. Change the question text (it starts with “[Copy]”) and anything else, then save. The original is not changed.</Alert>}

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <form className="space-y-6" onSubmit={(e) => e.preventDefault()} noValidate>
          <Card>
            <CardHeader title="Classification" />
            <CardBody className="grid gap-5 sm:grid-cols-3">
              <Field label="Subject" htmlFor="q-subject" error={errors.subject_id?.message} required>
                <Select id="q-subject" aria-invalid={!!errors.subject_id} {...register('subject_id', { onChange: () => setValue('topic_id', '') })}>
                  <option value="">Select subject…</option>
                  {subjects.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </Field>
              <Field label="Topic" htmlFor="q-topic">
                <Select id="q-topic" {...register('topic_id')} disabled={!values.subject_id}>
                  <option value="">No topic</option>
                  {topics.map((t) => <option key={t.id} value={t.id}>{t.name}{t.is_published ? '' : ' (hidden)'}</option>)}
                </Select>
              </Field>
              <Field label="Difficulty" htmlFor="q-diff">
                <Select id="q-diff" {...register('difficulty')}>
                  <option value="">Not set</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </Select>
              </Field>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Question" />
            <CardBody className="space-y-5">
              <Field label="Question text" htmlFor="q-stem" error={errors.stem?.message} hint={`${values.stem?.length ?? 0} / 5000`} required>
                <Textarea id="q-stem" rows={5} aria-invalid={!!errors.stem} {...register('stem')} />
              </Field>
              <fieldset>
                <legend className="mb-1.5 text-[13px] font-medium text-ink-soft">Options and correct answer <span className="text-rose-500">*</span></legend>
                <p className="mb-3 text-xs text-ink-muted">Options A–D are required; E is optional. Select the radio button next to the correct option.</p>
                <div className="space-y-3">
                  {optionFields.map((o) => (
                    <div key={o.key} className={cn('flex items-start gap-3 rounded-xl border p-3', values.correct_option === o.label ? 'border-emerald-300 bg-emerald-50/50' : 'border-ice-200')}>
                      <label className="mt-2 flex shrink-0 cursor-pointer items-center gap-2">
                        <input type="radio" value={o.label} className="form-radio h-4 w-4 border-ice-300 text-emerald-600 focus:ring-emerald-500/30" {...register('correct_option')} aria-label={`Mark option ${o.label} as correct`} />
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-ice-100 text-[13px] font-semibold text-ink-soft">{o.label}</span>
                      </label>
                      <div className="flex-1">
                        {o.label === 'E' && <p className="mb-1 text-xs text-ink-muted">Optional fifth choice. Leave empty for a four-option question.</p>}
                        <Textarea rows={2} aria-label={o.label === 'E' ? 'Option E (optional)' : `Option ${o.label}`} aria-invalid={!!errors[o.key]} {...register(o.key)} />
                        {errors[o.key] && <p className="mt-1 text-[13px] text-rose-600">{errors[o.key]?.message}</p>}
                      </div>
                    </div>
                  ))}
                </div>
                {errors.correct_option && <p className="mt-2 text-[13px] text-rose-600" role="alert">{errors.correct_option.message}</p>}
              </fieldset>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Explanation & references" description="Shown to students after they answer." />
            <CardBody className="space-y-5">
              <Field label="Explanation" htmlFor="q-expl" error={errors.explanation?.message} hint={'Optional structure: start a block with a heading line ending in ":" (e.g. "Why B is correct:", "Why the other options are incorrect:", "Key concept:"), write option notes as "A. …", and bullets as "- …". Separate blocks with a blank line.'}>
                <Textarea id="q-expl" rows={6} {...register('explanation')} />
              </Field>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-[13px] font-medium text-ink-soft">References <span className="font-normal text-ink-muted">(optional)</span></p>
                  <Button size="sm" variant="ghost" leftIcon={<Plus className="h-4 w-4" />} onClick={() => refs.append({ citation: '', url: '' })} disabled={refs.fields.length >= 10}>Add reference</Button>
                </div>
                {refs.fields.length === 0 && <p className="rounded-xl border border-dashed border-ice-300 px-4 py-3 text-sm text-ink-muted">No references added.</p>}
                <div className="space-y-3">
                  {refs.fields.map((f, i) => (
                    <div key={f.id} className="grid gap-2 rounded-xl border border-ice-200 p-3 sm:grid-cols-[1.4fr_1fr_auto]">
                      <div>
                        <Input placeholder="Citation (book, guideline, article…)" aria-label={`Reference ${i + 1} citation`} {...register(`references.${i}.citation` as const)} />
                        {errors.references?.[i]?.citation && <p className="mt-1 text-[13px] text-rose-600">{errors.references[i]?.citation?.message}</p>}
                      </div>
                      <div>
                        <Input placeholder="https://… (optional)" aria-label={`Reference ${i + 1} URL`} {...register(`references.${i}.url` as const)} />
                        {errors.references?.[i]?.url && <p className="mt-1 text-[13px] text-rose-600">{errors.references[i]?.url?.message}</p>}
                      </div>
                      <Button variant="ghost" size="icon" onClick={() => refs.remove(i)} aria-label={`Remove reference ${i + 1}`}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  ))}
                </div>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Images"
              description="Clinical images, diagrams or radiographs from the image library. Question images are shown with the question; explanation images only after the student answers."
              action={<Button size="sm" variant="outline" leftIcon={<ImagePlus className="h-4 w-4" />} onClick={() => setPickerOpen(true)} disabled={media.fields.length >= 10}>Attach image</Button>}
            />
            <CardBody>
              {media.fields.length === 0 ? (
                <p className="rounded-xl border border-dashed border-ice-300 px-4 py-3 text-sm text-ink-muted">No images attached.</p>
              ) : (
                <ul className="space-y-3" aria-label="Attached images">
                  {media.fields.map((f, i) => {
                    const a = assetById.get(f.asset_id);
                    return (
                      <li key={f.id} className="flex items-center gap-3 rounded-xl border border-ice-200 p-2.5">
                        <MediaThumb path={a?.storage_path ?? ''} urls={thumbUrls.data} loading={!a || thumbUrls.isLoading} alt={a?.alt_text ?? ''} className="h-16 w-20 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-ink">{a?.title ?? 'Loading…'}</p>
                          <p className="truncate text-xs text-ink-muted">{a ? `${a.credit} · ${a.licence}` : ''}</p>
                          <Select
                            aria-label={`Where image ${i + 1} is shown`}
                            className="mt-1.5 h-8 max-w-[15rem] py-0 text-[13px]"
                            value={values.media?.[i]?.placement ?? f.placement}
                            onChange={(e) => media.update(i, { asset_id: f.asset_id, placement: e.target.value as 'stem' | 'explanation' })}
                          >
                            <option value="stem">With the question</option>
                            <option value="explanation">With the explanation</option>
                          </Select>
                        </div>
                        <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
                          <Button variant="ghost" size="icon" className="h-8 w-8" disabled={i === 0} onClick={() => media.move(i, i - 1)} aria-label={`Move image ${i + 1} up`}><ArrowUp className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8" disabled={i === media.fields.length - 1} onClick={() => media.move(i, i + 1)} aria-label={`Move image ${i + 1} down`}><ArrowDown className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => media.remove(i)} aria-label={`Remove image ${i + 1}`}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              {errors.media && <p className="mt-2 text-[13px] text-rose-600">{errors.media.message}</p>}
            </CardBody>
          </Card>
        </form>

        <aside className="space-y-6">
          <Card>
            <CardHeader title="Publication" />
            <CardBody className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-ink-muted">Status</span>
                {isNew ? <Badge tone="muted">Not saved</Badge> : <StatusBadge status={currentStatus} />}
              </div>
              {!isNew && (
                <div className="grid gap-2">
                  {currentStatus !== 'published' && <Button variant="teal" leftIcon={<Send className="h-4 w-4" />} onClick={() => changeStatus('published')} loading={setStatus.isPending}>Publish</Button>}
                  {currentStatus === 'published' && <Button variant="outline" leftIcon={<EyeOff className="h-4 w-4" />} onClick={() => changeStatus('draft')} loading={setStatus.isPending}>Unpublish</Button>}
                  {currentStatus !== 'archived' && <Button variant="ghost" leftIcon={<Archive className="h-4 w-4" />} onClick={() => changeStatus('archived')}>Archive</Button>}
                  {currentStatus === 'archived' && <Button variant="ghost" leftIcon={<RotateCcw className="h-4 w-4" />} onClick={() => changeStatus('draft')}>Restore to draft</Button>}
                </div>
              )}
              <p className="text-xs leading-5 text-ink-muted">Workflow: Draft → Preview → Publish. Only published questions appear to students.</p>
              {!isNew && <ButtonLink to={`/admin/questions/new?copy=${id}`} variant="ghost" className="w-full" leftIcon={<Copy className="h-4 w-4" />}>Duplicate question</ButtonLink>}
            </CardBody>
          </Card>
          {!isNew && question.data && (
            <Card>
              <CardHeader title="Details" />
              <CardBody>
                <DescriptionList items={[
                  { label: 'Created', value: formatDateTime(question.data.created_at) },
                  { label: 'Updated', value: formatDateTime(question.data.updated_at) },
                  { label: 'Published', value: formatDateTime(question.data.published_at) },
                ]} />
              </CardBody>
            </Card>
          )}
          {!isNew && (
            <Card className="border-rose-200">
              <CardHeader title="Danger zone" />
              <CardBody>
                <p className="text-sm text-ink-muted">Questions with student answers or used in exams can’t be deleted; archive them instead.</p>
                <Button variant="outline" className="mt-4 w-full border-rose-200 text-rose-700 hover:bg-rose-50" leftIcon={<Trash2 className="h-4 w-4" />} onClick={() => setConfirmDelete(true)}>Delete question</Button>
              </CardBody>
            </Card>
          )}
        </aside>
      </div>

      <Modal open={preview} onClose={() => setPreview(false)} title="Student preview" description="How this question appears to students." size="lg"
        footer={<Button variant="outline" onClick={() => setPreviewRevealed((r) => !r)}>{previewRevealed ? 'Hide answer' : 'Reveal answer & explanation'}</Button>}>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {subjectName && <Badge tone="brand">{subjectName}</Badge>}
            {topicName && <Badge>{topicName}</Badge>}
            {values.difficulty && <Badge className="capitalize">{values.difficulty}</Badge>}
          </div>
          <p className="whitespace-pre-line text-[16px] font-medium leading-7 text-ink">{values.stem || <span className="text-ink-faint">Question text…</span>}</p>
          <QuestionFigures items={previewFigures.filter((f) => f.placement === 'stem')} />
          <div className="space-y-2.5">
            {OPTION_LABELS.filter((l) => l !== 'E' || values.option_e?.trim()).map((l) => (
              <OptionButton
                key={l}
                name="preview"
                label={l}
                body={values[`option_${l.toLowerCase()}` as 'option_a'] || '—'}
                state={previewRevealed ? (values.correct_option === l ? 'correct' : 'muted') : 'idle'}
                disabled
              />
            ))}
          </div>
          {previewRevealed && <Explanation explanation={values.explanation} correctOption={values.correct_option} figures={previewFigures.filter((f) => f.placement === 'explanation')} references={values.references?.filter((r) => r.citation).map((r) => ({ citation: r.citation, url: r.url || null }))} />}
        </div>
      </Modal>

      <MediaPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        subjectId={values.subject_id || undefined}
        exclude={new Set((values.media ?? []).map((m) => `${m.asset_id}:${m.placement}`))}
        onPick={(asset_id, placement) => media.append({ asset_id, placement })}
      />

      <ConfirmDialog
        open={confirmDelete}
        tone="danger"
        title="Delete this question?"
        description="This cannot be undone."
        confirmLabel="Delete permanently"
        loading={del.isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          try {
            await del.mutateAsync([id!]);
            toast.success('Question deleted');
            navigate('/admin/questions', { replace: true });
          } catch (e) {
            setConfirmDelete(false);
            toast.fromError(e, 'Delete failed');
          }
        }}
      />
    </div>
  );
}
