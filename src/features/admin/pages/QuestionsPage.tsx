import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, Download, Eye, EyeOff, FilePlus2, FileQuestion, PencilLine, Trash2, Upload } from 'lucide-react';
import {
  Button, ButtonLink, Card, ConfirmDialog, DifficultyBadge, EmptyState, ErrorState, PageHeader, Pagination, SearchInput, Select, SkeletonRows,
  StatusBadge, TBody, THead, Table, Td, Th, Tr, useToast,
} from '@/components/ui';
import { useDebounce } from '@/hooks/useDebounce';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cn, formatRelative, truncate } from '@/lib/utils';
import type { ContentStatus, DifficultyLevel } from '@/types/database';
import { downloadFile, downloadXlsx } from '@/lib/download';
import { fetchQuestionsForExport, useAdminQuestions, useAdminSubjects, useDeleteQuestions, useSetQuestionStatus } from '../api';
import { BulkEditDialog } from '../components/BulkEditDialog';
import { EXPORT_HEADERS, exportRows, rowsToCsv } from '../import/importModel';

type BulkAction = { kind: 'status'; status: ContentStatus } | { kind: 'delete' };

export default function QuestionsPage() {
  useDocumentTitle('Questions');
  const toast = useToast();
  const subjects = useAdminSubjects();
  const [search, setSearch] = useState('');
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [topicId, setTopicId] = useState<string | null>(null);
  const [status, setStatus] = useState<ContentStatus | null>(null);
  const [difficulty, setDifficulty] = useState<DifficultyLevel | null>(null);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [action, setAction] = useState<BulkAction | null>(null);
  const [editing, setEditing] = useState(false);
  const [exporting, setExporting] = useState<'xlsx' | 'csv' | null>(null);
  const pageSize = 25;
  const debounced = useDebounce(search, 350);

  useEffect(() => { setPage(1); setSelected(new Set()); }, [debounced, subjectId, topicId, status, difficulty]);
  const topics = useMemo(() => subjects.data?.find((s) => s.id === subjectId)?.topics ?? [], [subjects.data, subjectId]);
  const query = useAdminQuestions({ search: debounced, subjectId, topicId, status, difficulty, page, pageSize });
  const setStatusMut = useSetQuestionStatus();
  const deleteMut = useDeleteQuestions();

  const items = query.data?.items ?? [];
  const allOnPage = items.length > 0 && items.every((q) => selected.has(q.id));

  async function runAction() {
    if (!action) return;
    const ids = [...selected];
    try {
      if (action.kind === 'delete') {
        await deleteMut.mutateAsync(ids);
        toast.success(`${ids.length} question${ids.length === 1 ? '' : 's'} deleted`);
      } else {
        const n = await setStatusMut.mutateAsync({ ids, status: action.status });
        toast.success(`${n} question${n === 1 ? '' : 's'} updated`, n < ids.length ? `${ids.length - n} already had this status.` : undefined);
      }
      setSelected(new Set());
    } catch (e) {
      toast.fromError(e, action.kind === 'delete' ? 'Delete failed' : 'Status not changed');
    } finally {
      setAction(null);
    }
  }

  /** Selected questions, or every question matching the filters when none is selected. */
  async function runExport(format: 'xlsx' | 'csv') {
    setExporting(format);
    try {
      const list = await fetchQuestionsForExport({ search: debounced, subjectId, topicId, status, difficulty }, selected.size ? [...selected] : undefined);
      if (!list.length) { toast.error('Nothing to export'); return; }
      const rows = exportRows(list);
      const name = `focus-brain-questions-${new Date().toISOString().slice(0, 10)}`;
      if (format === 'xlsx') await downloadXlsx(`${name}.xlsx`, EXPORT_HEADERS, rows, ['Question', 'Explanation']);
      else downloadFile(`${name}.csv`, '\uFEFF' + rowsToCsv(EXPORT_HEADERS, rows), 'text/csv;charset=utf-8');
      toast.success(`${list.length} question${list.length === 1 ? '' : 's'} exported`);
    } catch (e) {
      toast.fromError(e, 'Export failed');
    } finally {
      setExporting(null);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Content"
        title="Question bank"
        description="Create, edit, preview and publish MCQs. Only published questions are visible to students."
        actions={
          <>
            <Button variant="outline" loading={exporting === 'xlsx'} leftIcon={<Download className="h-4 w-4" />} onClick={() => runExport('xlsx')}
              title={selected.size ? 'Export the selected questions' : 'Export all questions matching the filters'}>
              Export{selected.size ? ` ${selected.size}` : ''} to Excel
            </Button>
            <Button variant="ghost" loading={exporting === 'csv'} onClick={() => runExport('csv')}>CSV</Button>
            <ButtonLink to="/admin/import" variant="outline" leftIcon={<Upload className="h-4 w-4" />}>Bulk import</ButtonLink>
            <ButtonLink to="/admin/questions/new" leftIcon={<FilePlus2 className="h-4 w-4" />}>New question</ButtonLink>
          </>
        }
      />
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr_0.8fr_0.8fr]">
          <SearchInput value={search} onChange={setSearch} placeholder="Search question text…" />
          <Select aria-label="Subject" value={subjectId ?? ''} onChange={(e) => { setSubjectId(e.target.value || null); setTopicId(null); }}>
            <option value="">All subjects</option>
            {subjects.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
          <Select aria-label="Topic" value={topicId ?? ''} onChange={(e) => setTopicId(e.target.value || null)} disabled={!subjectId}>
            <option value="">All topics</option>
            {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
          <Select aria-label="Status" value={status ?? ''} onChange={(e) => setStatus((e.target.value || null) as ContentStatus | null)}>
            <option value="">Any status</option>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </Select>
          <Select aria-label="Difficulty" value={difficulty ?? ''} onChange={(e) => setDifficulty((e.target.value || null) as DifficultyLevel | null)}>
            <option value="">Any difficulty</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </Select>
        </div>
      </Card>

      {selected.size > 0 && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-200 bg-white px-4 py-3 shadow-raised">
          <p className="text-sm font-medium text-ink">{selected.size} selected</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" leftIcon={<Eye className="h-4 w-4" />} onClick={() => setAction({ kind: 'status', status: 'published' })}>Publish</Button>
            <Button size="sm" variant="outline" leftIcon={<EyeOff className="h-4 w-4" />} onClick={() => setAction({ kind: 'status', status: 'draft' })}>Unpublish</Button>
            <Button size="sm" variant="outline" leftIcon={<Archive className="h-4 w-4" />} onClick={() => setAction({ kind: 'status', status: 'archived' })}>Archive</Button>
            <Button size="sm" variant="outline" leftIcon={<PencilLine className="h-4 w-4" />} onClick={() => setEditing(true)}>Subject / difficulty</Button>
            <Button size="sm" variant="danger" leftIcon={<Trash2 className="h-4 w-4" />} onClick={() => setAction({ kind: 'delete' })}>Delete</Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
          </div>
        </div>
      )}

      <Card>
        {query.isLoading ? (
          <div className="p-6"><SkeletonRows rows={8} /></div>
        ) : query.isError ? (
          <div className="p-6"><ErrorState error={query.error} onRetry={() => query.refetch()} /></div>
        ) : !items.length ? (
          <div className="p-6">
            <EmptyState
              icon={<FileQuestion className="h-5 w-5" />}
              title="No questions found"
              description={search || subjectId || status ? 'Adjust your filters to see more results.' : 'Start building the question bank by creating a question or importing a spreadsheet.'}
              action={<><ButtonLink to="/admin/questions/new">New question</ButtonLink><ButtonLink to="/admin/import" variant="outline">Import</ButtonLink></>}
            />
          </div>
        ) : (
          <>
            <Table className={cn(query.isFetching && 'opacity-60')}>
              <THead>
                <tr>
                  <Th className="w-10">
                    <input
                      type="checkbox"
                      className="form-checkbox h-4 w-4 rounded border-ice-300"
                      checked={allOnPage}
                      onChange={() => setSelected((s) => { const n = new Set(s); items.forEach((q) => (allOnPage ? n.delete(q.id) : n.add(q.id))); return n; })}
                      aria-label="Select all on this page"
                    />
                  </Th>
                  <Th>Question</Th><Th>Subject / Topic</Th><Th>Difficulty</Th><Th>Status</Th><Th>Updated</Th>
                </tr>
              </THead>
              <TBody>
                {items.map((q) => (
                  <Tr key={q.id} className={cn(selected.has(q.id) && 'bg-brand-50/40')}>
                    <Td>
                      <input
                        type="checkbox"
                        className="form-checkbox h-4 w-4 rounded border-ice-300"
                        checked={selected.has(q.id)}
                        onChange={() => setSelected((s) => { const n = new Set(s); if (n.has(q.id)) n.delete(q.id); else n.add(q.id); return n; })}
                        aria-label="Select question"
                      />
                    </Td>
                    <Td className="max-w-[460px]"><Link to={`/admin/questions/${q.id}`} className="text-ink hover:text-brand-700">{truncate(q.stem, 140)}</Link></Td>
                    <Td className="whitespace-nowrap">{q.subject?.name}<span className="block text-xs text-ink-faint">{q.topic?.name ?? '—'}</span></Td>
                    <Td><DifficultyBadge value={q.difficulty} /></Td>
                    <Td><StatusBadge status={q.status} /></Td>
                    <Td className="whitespace-nowrap text-xs">{formatRelative(q.updated_at)}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
            <div className="border-t border-ice-200 px-5 py-4 sm:px-6"><Pagination page={page} pageSize={pageSize} total={query.data?.total ?? 0} onPageChange={setPage} /></div>
          </>
        )}
      </Card>

      <BulkEditDialog
        ids={[...selected]}
        open={editing}
        onClose={() => setEditing(false)}
        onDone={(n) => { toast.success(`${n} question${n === 1 ? '' : 's'} updated`); setSelected(new Set()); }}
      />

      <ConfirmDialog
        open={!!action}
        tone={action?.kind === 'delete' ? 'danger' : 'primary'}
        title={action?.kind === 'delete' ? `Delete ${selected.size} question(s)?` : `Change status of ${selected.size} question(s)?`}
        description={
          action?.kind === 'delete'
            ? 'This permanently removes the questions. Questions that students have answered or that are used in exams cannot be deleted — archive them instead.'
            : action?.kind === 'status' && action.status === 'published'
              ? 'Published questions become visible to students immediately.'
              : 'These questions will no longer be visible to students.'
        }
        confirmLabel={action?.kind === 'delete' ? 'Delete permanently' : 'Confirm'}
        loading={setStatusMut.isPending || deleteMut.isPending}
        onConfirm={runAction}
        onCancel={() => setAction(null)}
      />
    </div>
  );
}
