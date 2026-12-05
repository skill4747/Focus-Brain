import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users } from 'lucide-react';
import { Card, EmptyState, ErrorState, PageHeader, Pagination, SearchInput, SkeletonRows, StatusBadge, TBody, THead, Table, Tabs, Td, Th, Tr } from '@/components/ui';
import { useDebounce } from '@/hooks/useDebounce';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatDate, formatNumber, formatPercent, formatRelative } from '@/lib/utils';
import type { AccountStatus } from '@/types/database';
import { useStudents } from '../api';

type Filter = 'all' | AccountStatus;

export default function StudentsPage() {
  useDocumentTitle('Students');
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const debounced = useDebounce(search, 350);
  useEffect(() => setPage(1), [debounced, filter]);
  const students = useStudents(debounced.trim(), filter === 'all' ? null : filter, page, pageSize);

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="People" title="Students" description="Registered students, their progress and account status." />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs<Filter> value={filter} onChange={setFilter} items={[{ value: 'all', label: 'All' }, { value: 'active', label: 'Active' }, { value: 'suspended', label: 'Suspended' }]} />
        <SearchInput value={search} onChange={setSearch} placeholder="Name, email or institution…" className="sm:w-80" />
      </div>
      {students.isLoading ? <SkeletonRows rows={8} /> : students.isError ? <ErrorState error={students.error} onRetry={() => students.refetch()} /> : !students.data?.items.length ? (
        <EmptyState icon={<Users className="h-6 w-6" />} title={debounced ? 'No students match your search' : 'No students yet'} description={debounced ? undefined : 'Students appear here after they register.'} />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <THead><tr><Th>Student</Th><Th>Status</Th><Th className="text-right">Answered</Th><Th className="text-right">Accuracy</Th><Th className="text-right">Exams</Th><Th className="text-right">Avg exam</Th><Th>Joined</Th><Th>Last seen</Th></tr></THead>
            <TBody>
              {students.data.items.map((s) => (
                <Tr key={s.id} className="cursor-pointer" onClick={() => navigate(`/admin/students/${s.id}`)}>
                  <Td><span className="font-medium text-ink">{s.full_name || '—'}</span><span className="block text-xs text-ink-muted">{s.email}{s.institution ? ` · ${s.institution}` : ''}</span></Td>
                  <Td><StatusBadge status={s.status} /></Td>
                  <Td className="text-right tabular-nums">{formatNumber(s.attempts)}</Td>
                  <Td className="text-right tabular-nums">{formatPercent(s.accuracy)}</Td>
                  <Td className="text-right tabular-nums">{s.exams_submitted}</Td>
                  <Td className="text-right tabular-nums">{formatPercent(s.average_exam_score)}</Td>
                  <Td className="text-ink-muted">{formatDate(s.created_at)}</Td>
                  <Td className="text-ink-muted">{s.last_seen_at ? formatRelative(s.last_seen_at) : 'Never'}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
          <Pagination className="border-t border-ice-200 px-5 py-3" page={page} pageSize={pageSize} total={students.data.total} onPageChange={setPage} />
        </Card>
      )}
    </div>
  );
}
