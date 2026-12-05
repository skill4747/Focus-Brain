import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ChevronDown, ChevronRight, Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  Badge, Button, Card, Checkbox, ConfirmDialog, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Select, SkeletonRows, Textarea, useToast,
} from '@/components/ui';
import { SUBJECT_ICONS, SubjectIcon } from '@/components/brand/SubjectIcon';
import { useAuth } from '@/features/auth/AuthProvider';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cn, slugify, plural } from '@/lib/utils';
import type { SubjectCategory, SubjectRow, TopicRow } from '@/types/database';
import { useAdminSubjects, useDeleteEntity, useSaveSubject, useSaveTopic, type AdminSubject } from '../api';

const baseSchema = {
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  slug: z.string().trim().min(1, 'Slug is required').max(120).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Lowercase letters, numbers and single hyphens only'),
  description: z.string().trim().max(2000),
  sort_order: z.number({ error: 'Enter a number' }).int().min(-10000).max(10000),
  is_published: z.boolean(),
};
const subjectSchema = z.object({ ...baseSchema, category: z.enum(['clinical', 'basic', 'other']), icon: z.string() });
const topicSchema = z.object(baseSchema);
type SubjectValues = z.infer<typeof subjectSchema>;
type TopicValues = z.infer<typeof topicSchema>;

function SubjectForm({ initial, onClose }: { initial: SubjectRow | null; onClose: () => void }) {
  const toast = useToast();
  const save = useSaveSubject();
  const form = useForm<SubjectValues>({
    resolver: zodResolver(subjectSchema),
    defaultValues: initial
      ? { name: initial.name, slug: initial.slug, description: initial.description ?? '', sort_order: initial.sort_order, is_published: initial.is_published, category: initial.category, icon: initial.icon }
      : { name: '', slug: '', description: '', sort_order: 0, is_published: true, category: 'clinical', icon: 'book-open' },
  });
  const { register, handleSubmit, formState: { errors, isSubmitting }, setValue, getValues, watch } = form;
  const icon = watch('icon');
  const onSubmit = handleSubmit(async (v) => {
    try {
      await save.mutateAsync({ ...v, id: initial?.id, description: v.description || null, category: v.category as SubjectCategory });
      toast.success(initial ? 'Subject updated' : 'Subject created');
      onClose();
    } catch (e) {
      toast.fromError(e, 'Subject not saved');
    }
  });
  return (
    <Modal open onClose={onClose} title={initial ? 'Edit subject' : 'New subject'} size="lg"
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={onSubmit} loading={isSubmitting}>Save subject</Button></>}>
      <form onSubmit={onSubmit} className="grid gap-5 sm:grid-cols-2" noValidate>
        <Field label="Name" htmlFor="s-name" error={errors.name?.message} required>
          <Input id="s-name" {...register('name', { onChange: (e) => { if (!initial && !form.formState.dirtyFields.slug) setValue('slug', slugify(e.target.value)); } })} />
        </Field>
        <Field label="URL slug" htmlFor="s-slug" error={errors.slug?.message} required hint={!initial ? 'Generated from the name' : 'Changing the slug changes subject links'}>
          <Input id="s-slug" {...register('slug')} onBlur={() => setValue('slug', slugify(getValues('slug')))} />
        </Field>
        <Field label="Description" htmlFor="s-desc" error={errors.description?.message} className="sm:col-span-2">
          <Textarea id="s-desc" rows={3} {...register('description')} />
        </Field>
        <Field label="Category" htmlFor="s-cat">
          <Select id="s-cat" {...register('category')}>
            <option value="clinical">Clinical science</option>
            <option value="basic">Basic science</option>
            <option value="other">Other</option>
          </Select>
        </Field>
        <Field label="Display order" htmlFor="s-order" error={errors.sort_order?.message} hint="Lower numbers appear first">
          <Input id="s-order" type="number" {...register('sort_order', { valueAsNumber: true })} />
        </Field>
        <fieldset className="sm:col-span-2">
          <legend className="mb-2 text-[13px] font-medium text-ink-soft">Icon</legend>
          <div className="flex flex-wrap gap-2">
            {Object.keys(SUBJECT_ICONS).map((name) => (
              <button type="button" key={name} onClick={() => setValue('icon', name, { shouldDirty: true })} aria-label={name} aria-pressed={icon === name}
                className={cn('flex h-10 w-10 items-center justify-center rounded-lg border transition-colors', icon === name ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-ice-300 text-ink-muted hover:border-brand-200')}>
                <SubjectIcon name={name} className="h-5 w-5" />
              </button>
            ))}
          </div>
        </fieldset>
        <Checkbox className="sm:col-span-2" {...register('is_published')} label="Visible to students" description="Hidden subjects and their questions are not shown to students." />
      </form>
    </Modal>
  );
}

function TopicForm({ subject, initial, onClose }: { subject: AdminSubject; initial: TopicRow | null; onClose: () => void }) {
  const toast = useToast();
  const save = useSaveTopic();
  const form = useForm<TopicValues>({
    resolver: zodResolver(topicSchema),
    defaultValues: initial
      ? { name: initial.name, slug: initial.slug, description: initial.description ?? '', sort_order: initial.sort_order, is_published: initial.is_published }
      : { name: '', slug: '', description: '', sort_order: (subject.topics.at(-1)?.sort_order ?? 0) + 10, is_published: true },
  });
  const { register, handleSubmit, formState: { errors, isSubmitting }, setValue, getValues } = form;
  const onSubmit = handleSubmit(async (v) => {
    try {
      await save.mutateAsync({ ...v, id: initial?.id, subject_id: subject.id, description: v.description || null });
      toast.success(initial ? 'Topic updated' : 'Topic created');
      onClose();
    } catch (e) {
      toast.fromError(e, 'Topic not saved');
    }
  });
  return (
    <Modal open onClose={onClose} title={initial ? 'Edit topic' : `New topic in ${subject.name}`}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={onSubmit} loading={isSubmitting}>Save topic</Button></>}>
      <form onSubmit={onSubmit} className="grid gap-5" noValidate>
        <Field label="Name" htmlFor="t-name" error={errors.name?.message} required>
          <Input id="t-name" {...register('name', { onChange: (e) => { if (!initial && !form.formState.dirtyFields.slug) setValue('slug', slugify(e.target.value)); } })} />
        </Field>
        <Field label="URL slug" htmlFor="t-slug" error={errors.slug?.message} required>
          <Input id="t-slug" {...register('slug')} onBlur={() => setValue('slug', slugify(getValues('slug')))} />
        </Field>
        <Field label="Description" htmlFor="t-desc" error={errors.description?.message}>
          <Textarea id="t-desc" rows={2} {...register('description')} />
        </Field>
        <Field label="Display order" htmlFor="t-order" error={errors.sort_order?.message}>
          <Input id="t-order" type="number" {...register('sort_order', { valueAsNumber: true })} />
        </Field>
        <Checkbox {...register('is_published')} label="Visible to students" />
      </form>
    </Modal>
  );
}

export default function SubjectsAdminPage() {
  useDocumentTitle('Subjects & topics');
  const { isAdmin } = useAuth();
  const toast = useToast();
  const subjects = useAdminSubjects();
  const saveSubject = useSaveSubject();
  const saveTopic = useSaveTopic();
  const delSubject = useDeleteEntity('subjects');
  const delTopic = useDeleteEntity('topics');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [subjectModal, setSubjectModal] = useState<{ initial: SubjectRow | null } | null>(null);
  const [topicModal, setTopicModal] = useState<{ subject: AdminSubject; initial: TopicRow | null } | null>(null);
  const [toDelete, setToDelete] = useState<{ kind: 'subjects' | 'topics'; id: string; name: string; count: number } | null>(null);

  async function toggleVisibility(kind: 'subject' | 'topic', row: SubjectRow | TopicRow, subject?: AdminSubject) {
    try {
      if (kind === 'subject') {
        const s = row as SubjectRow;
        await saveSubject.mutateAsync({ ...s, is_published: !s.is_published });
      } else {
        const t = row as TopicRow;
        await saveTopic.mutateAsync({ ...t, subject_id: subject!.id, is_published: !t.is_published });
      }
      toast.success(row.is_published ? 'Hidden from students' : 'Visible to students');
    } catch (e) {
      toast.fromError(e);
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    try {
      await (toDelete.kind === 'subjects' ? delSubject : delTopic).mutateAsync(toDelete.id);
      toast.success(`${toDelete.name} deleted`);
    } catch (e) {
      toast.fromError(e, 'Delete failed');
    } finally {
      setToDelete(null);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Content" title="Subjects & topics" description="Organise the curriculum. Items in use by questions are protected from deletion — hide them instead."
        actions={<Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setSubjectModal({ initial: null })}>New subject</Button>} />
      {subjects.isLoading ? <SkeletonRows rows={8} /> : subjects.isError ? <ErrorState error={subjects.error} onRetry={() => subjects.refetch()} /> : !subjects.data?.length ? (
        <EmptyState title="No subjects yet" action={<Button onClick={() => setSubjectModal({ initial: null })}>Create the first subject</Button>} />
      ) : (
        <Card className="divide-y divide-ice-200">
          {subjects.data.map((s) => {
            const open = expanded.has(s.id);
            const qCount = s.questions[0]?.count ?? 0;
            return (
              <div key={s.id}>
                <div className="flex flex-wrap items-center gap-3 px-5 py-4 sm:px-6">
                  <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setExpanded((e) => { const n = new Set(e); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); return n; })} aria-expanded={open}>
                    {open ? <ChevronDown className="h-4 w-4 text-ink-faint" aria-hidden /> : <ChevronRight className="h-4 w-4 text-ink-faint" aria-hidden />}
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700"><SubjectIcon name={s.icon} className="h-[18px] w-[18px]" /></span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-ink">{s.name}</span>
                      <span className="block text-xs text-ink-muted">{plural(s.topics.length, 'topic')} · {plural(qCount, 'question')} · order {s.sort_order}</span>
                    </span>
                  </button>
                  {!s.is_published && <Badge tone="muted">Hidden</Badge>}
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" onClick={() => toggleVisibility('subject', s)} aria-label={s.is_published ? `Hide ${s.name}` : `Show ${s.name}`} title={s.is_published ? 'Hide from students' : 'Show to students'}>{s.is_published ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                    <Button variant="ghost" size="icon" onClick={() => setSubjectModal({ initial: s })} aria-label={`Edit ${s.name}`}><Pencil className="h-4 w-4" /></Button>
                    {isAdmin && <Button variant="ghost" size="icon" onClick={() => setToDelete({ kind: 'subjects', id: s.id, name: s.name, count: qCount + s.topics.length })} aria-label={`Delete ${s.name}`}><Trash2 className="h-4 w-4" /></Button>}
                  </div>
                </div>
                {open && (
                  <div className="border-t border-ice-200 bg-ice-50/50 px-5 py-4 sm:px-6">
                    <ul className="space-y-1.5">
                      {s.topics.map((t) => (
                        <li key={t.id} className="flex items-center gap-3 rounded-lg bg-white px-4 py-2.5 ring-1 ring-ice-200">
                          <span className="min-w-0 flex-1 truncate text-sm text-ink">{t.name}<span className="ml-2 text-xs text-ink-faint">{plural(t.questions[0]?.count ?? 0, 'question')}</span></span>
                          {!t.is_published && <Badge tone="muted">Hidden</Badge>}
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => toggleVisibility('topic', t, s)} aria-label={t.is_published ? `Hide ${t.name}` : `Show ${t.name}`}>{t.is_published ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setTopicModal({ subject: s, initial: t })} aria-label={`Edit ${t.name}`}><Pencil className="h-3.5 w-3.5" /></Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setToDelete({ kind: 'topics', id: t.id, name: t.name, count: t.questions[0]?.count ?? 0 })} aria-label={`Delete ${t.name}`}><Trash2 className="h-3.5 w-3.5" /></Button>
                        </li>
                      ))}
                    </ul>
                    <Button variant="ghost" size="sm" className="mt-3" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setTopicModal({ subject: s, initial: null })}>Add topic</Button>
                  </div>
                )}
              </div>
            );
          })}
        </Card>
      )}
      {subjectModal && <SubjectForm initial={subjectModal.initial} onClose={() => setSubjectModal(null)} />}
      {topicModal && <TopicForm subject={topicModal.subject} initial={topicModal.initial} onClose={() => setTopicModal(null)} />}
      <ConfirmDialog
        open={!!toDelete}
        tone="danger"
        title={`Delete “${toDelete?.name}”?`}
        description={toDelete?.count ? `This item is referenced by ${toDelete.count} record(s) and is protected from deletion. Hide it instead, or move its content first.` : 'This cannot be undone.'}
        confirmLabel="Delete"
        loading={delSubject.isPending || delTopic.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}
