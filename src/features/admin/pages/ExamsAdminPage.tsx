import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardList, Plus } from 'lucide-react';
import {
  Button, Card, EmptyState, ErrorState, Field, Input, Modal, PageHeader, SkeletonRows, StatusBadge, TBody, THead, Table, Tabs, Td, Th, Tr, useToast,
} from '@/components/ui';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatDate } from '@/lib/utils';
import type { ExamStatus } from '@/types/database';
import { useAdminExams, useSaveExam } from '../api';

type Filter = 'all' | ExamStatus;

export default function ExamsAdminPage() {
  useDocumentTitle('Mock exams');
  const navigate = useNavigate();
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>('all');
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [titleError, setTitleError] = useState<string | undefined>();
  const exams = useAdminExams(filter === 'all' ? null : filter);
  const save = useSaveExam();

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 3) { setTitleError('Title must be at least 3 characters'); return; }
    try {
      const id = await save.mutateAsync({ title: title.trim(), duration_minutes: 200, question_count: 200, pass_percent: 50, shuffle_questions: false, allow_review: true, show_explanations: true });
      toast.success('Draft exam created', 'Configure settings and add questions before publishing.');
      navigate(`/admin/exams/${id}`);
    } catch (err) {
      toast.fromError(err, 'Exam not created');
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Assessment" title="Mock exams" description="Create timed exams, choose questions, preview, then publish. Published exams are locked to protect results."
        actions={<Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>New exam</Button>} />
      <Tabs<Filter> value={filter} onChange={setFilter} items={[
        { value: 'all', label: 'All' }, { value: 'draft', label: 'Drafts' }, { value: 'published', label: 'Published' }, { value: 'archived', label: 'Archived' },
      ]} />
      {exams.isLoading ? <SkeletonRows rows={6} /> : exams.isError ? <ErrorState error={exams.error} onRetry={() => exams.refetch()} /> : !exams.data?.length ? (
        <EmptyState icon={<ClipboardList className="h-6 w-6" />} title="No exams here yet" description="Create a draft to get started." action={<Button onClick={() => setCreating(true)}>New exam</Button>} />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <THead><tr><Th>Exam</Th><Th>Status</Th><Th className="text-right">Questions</Th><Th className="text-right">Duration</Th><Th className="text-right">Attempts</Th><Th>Updated</Th></tr></THead>
            <TBody>
              {exams.data.map((x) => {
                const assigned = x.mock_exam_questions[0]?.count ?? 0;
                return (
                  <Tr key={x.id} className="cursor-pointer" onClick={() => navigate(`/admin/exams/${x.id}`)}>
                    <Td><span className="font-medium text-ink">{x.title}</span></Td>
                    <Td><StatusBadge status={x.status} /></Td>
                    <Td className="text-right tabular-nums">
                      <span className={assigned !== x.question_count ? 'text-amber-700' : undefined}>{assigned}</span> / {x.question_count}
                    </Td>
                    <Td className="text-right tabular-nums">{x.duration_minutes} min</Td>
                    <Td className="text-right tabular-nums">{x.exam_attempts[0]?.count ?? 0}</Td>
                    <Td className="text-ink-muted">{formatDate(x.updated_at)}</Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        </Card>
      )}
      <Modal open={creating} onClose={() => setCreating(false)} title="New mock exam" description="The exam starts as a draft with 200 questions and 200 minutes. You can change both."
        footer={<><Button variant="outline" onClick={() => setCreating(false)}>Cancel</Button><Button onClick={create} loading={save.isPending}>Create draft</Button></>}>
        <form onSubmit={create} noValidate>
          <Field label="Title" htmlFor="exam-title" error={titleError} required>
            <Input id="exam-title" value={title} autoFocus onChange={(e) => { setTitle(e.target.value); setTitleError(undefined); }} placeholder="e.g. Full mock exam 1" />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
