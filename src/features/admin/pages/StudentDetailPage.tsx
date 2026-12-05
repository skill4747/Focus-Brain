import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Ban, CheckCircle2, CircleCheck, CircleX } from 'lucide-react';
import {
  Avatar, Badge, Button, Card, CardBody, CardHeader, ConfirmDialog, DescriptionList, EmptyState, ErrorState, PageLoader, StatCard, StatusBadge,
  TBody, THead, Table, Td, Th, Tr, useToast,
} from '@/components/ui';
import { HorizontalBars } from '@/components/charts/Charts';
import { useAuth } from '@/features/auth/AuthProvider';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatDate, formatDateTime, formatNumber, formatPercent, formatRelative, truncate } from '@/lib/utils';
import { useSetUserStatus, useStudent } from '../api';

export default function StudentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const toast = useToast();
  const student = useStudent(id);
  const setStatus = useSetUserStatus();
  const [confirm, setConfirm] = useState(false);
  useDocumentTitle(student.data?.profile.full_name ?? 'Student');

  if (student.isLoading) return <PageLoader />;
  if (student.isError || !student.data) return <ErrorState error={student.error} onRetry={() => student.refetch()} />;
  const { profile: p, totals, subjects, exams, recent_activity: recent, bookmarks } = student.data;
  const suspending = p.status === 'active';

  async function toggle() {
    try {
      await setStatus.mutateAsync({ userId: p.id, status: suspending ? 'suspended' : 'active' });
      toast.success(suspending ? 'Account suspended' : 'Account reactivated', suspending ? 'The student can no longer sign in to practise or sit exams.' : undefined);
    } catch (e) {
      toast.fromError(e);
    } finally {
      setConfirm(false);
    }
  }

  return (
    <div className="space-y-5">
      <Link to="/admin/students" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"><ArrowLeft className="h-4 w-4" aria-hidden />All students</Link>
      <Card>
        <CardBody className="flex flex-wrap items-start gap-5">
          <Avatar name={p.full_name || p.email} className="h-14 w-14 text-lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><h1 className="font-display text-2xl font-semibold text-ink">{p.full_name || 'Unnamed student'}</h1><StatusBadge status={p.status} />{p.role !== 'student' && <Badge tone="brand">{p.role.replace('_', ' ')}</Badge>}</div>
            <p className="mt-1 text-sm text-ink-muted">{p.email}</p>
            <DescriptionList className="mt-4" items={[
              { label: 'Phone', value: p.phone || '—' },
              { label: 'Institution', value: p.institution || '—' },
              { label: 'Training level', value: p.training_level || '—' },
              { label: 'Target exam', value: p.target_exam || '—' },
              { label: 'Joined', value: formatDate(p.created_at) },
              { label: 'Last seen', value: p.last_seen_at ? formatRelative(p.last_seen_at) : 'Never' },
            ]} />
          </div>
          {p.id !== user?.id && p.role === 'student' && (
            <Button variant={suspending ? 'danger' : 'secondary'} leftIcon={suspending ? <Ban className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />} onClick={() => setConfirm(true)}>
              {suspending ? 'Suspend account' : 'Reactivate account'}
            </Button>
          )}
        </CardBody>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Questions answered" value={formatNumber(totals.attempts)} hint={`${formatNumber(totals.unique_questions)} unique`} />
        <StatCard label="Accuracy" value={formatPercent(totals.accuracy)} hint={`${formatNumber(totals.correct)} correct · ${formatNumber(totals.incorrect)} incorrect`} tone="teal" />
        <StatCard label="Exams submitted" value={exams.filter((e) => e.status === 'submitted').length} tone="success" />
        <StatCard label="Bookmarks" value={bookmarks} hint={totals.last_activity ? `Last activity ${formatRelative(totals.last_activity)}` : 'No activity yet'} tone="warning" />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Accuracy by subject" />
          <CardBody>{subjects.length ? <HorizontalBars data={subjects.map((s) => ({ name: s.name, value: Number(s.accuracy) }))} /> : <p className="text-sm text-ink-muted">No practice yet.</p>}</CardBody>
        </Card>
        <Card>
          <CardHeader title="Recent practice" />
          <CardBody>
            {!recent.length ? <p className="text-sm text-ink-muted">No practice yet.</p> : (
              <ul className="space-y-2.5">
                {recent.map((r) => (
                  <li key={r.id} className="flex items-start gap-2.5 text-sm">
                    {r.is_correct ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-label="Correct" /> : <CircleX className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-label="Incorrect" />}
                    <span className="min-w-0 flex-1 text-ink">{truncate(r.stem, 100)}<span className="block text-xs text-ink-muted">{r.subject_name} · {formatRelative(r.created_at)}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader title="Exam attempts" />
        {!exams.length ? <CardBody><EmptyState title="No exam attempts" /></CardBody> : (
          <Table>
            <THead><tr><Th>Exam</Th><Th>Status</Th><Th className="text-right">Score</Th><Th>Started</Th><Th>Submitted</Th><Th /></tr></THead>
            <TBody>
              {exams.map((e) => (
                <Tr key={e.id}>
                  <Td className="font-medium text-ink">{e.title}</Td>
                  <Td><StatusBadge status={e.status} />{e.submission_type === 'timeout' && <Badge tone="warning" className="ml-1.5">Timed out</Badge>}</Td>
                  <Td className="text-right tabular-nums">{e.score_percent == null ? '—' : <span className={e.passed ? 'text-emerald-700' : 'text-red-700'}>{formatPercent(e.score_percent)} <span className="text-ink-muted">({e.correct_count}/{e.total_questions})</span></span>}</Td>
                  <Td className="text-ink-muted">{formatDateTime(e.started_at)}</Td>
                  <Td className="text-ink-muted">{e.submitted_at ? formatDateTime(e.submitted_at) : '—'}</Td>
                  <Td className="text-right">{e.status === 'submitted' && <Link to={`/admin/attempts/${e.id}`} className="text-sm font-medium text-brand-700 hover:underline">View</Link>}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      <ConfirmDialog open={confirm} tone={suspending ? 'danger' : 'primary'}
        title={suspending ? `Suspend ${p.full_name || p.email}?` : `Reactivate ${p.full_name || p.email}?`}
        description={suspending ? 'The student keeps their history but cannot practise, sit exams or view content until reactivated.' : 'The student regains full access.'}
        confirmLabel={suspending ? 'Suspend' : 'Reactivate'} loading={setStatus.isPending} onConfirm={toggle} onCancel={() => setConfirm(false)} />
    </div>
  );
}
