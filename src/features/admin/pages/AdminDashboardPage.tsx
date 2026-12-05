import { Link } from 'react-router-dom';
import { ArrowRight, ClipboardList, FileQuestion, FilePlus2, Inbox, Upload, Users, Activity, TimerOff } from 'lucide-react';
import { Badge, Button, ButtonLink, Card, CardBody, CardHeader, ErrorState, PageHeader, Skeleton, StatCard, TBody, THead, Table, Td, Th, Tr, useToast } from '@/components/ui';
import { HorizontalBars, TrendChart, chartColors } from '@/components/charts/Charts';
import { useAuth } from '@/features/auth/AuthProvider';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatNumber, formatPercent, formatRelative } from '@/lib/utils';
import { useAdminOverview, useFinalizeExpired } from '../api';

export default function AdminDashboardPage() {
  useDocumentTitle('Admin overview');
  const { isAdmin } = useAuth();
  const { data, isLoading, isError, error, refetch } = useAdminOverview();
  const finalize = useFinalizeExpired();
  const toast = useToast();

  async function finalizeExpired() {
    try {
      const n = await finalize.mutateAsync();
      toast.success(n ? `${n} expired attempt${n === 1 ? '' : 's'} submitted` : 'No expired attempts', n ? 'They were scored with the answers saved before time ran out.' : undefined);
    } catch (e) {
      toast.fromError(e);
    }
  }

  if (isLoading) return <div className="space-y-6"><Skeleton className="h-10 w-64" /><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div></div>;
  if (isError || !data) return <ErrorState error={error} onRetry={() => refetch()} />;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Administration"
        title="Platform overview"
        description="Live figures from the database."
        actions={
          <>
            {data && data.exams.attempts_in_progress > 0 && (
              <Button variant="ghost" leftIcon={<TimerOff className="h-4 w-4" />} loading={finalize.isPending} onClick={finalizeExpired} title="Submit in-progress attempts whose time has run out">
                Finalise expired exams
              </Button>
            )}
            <ButtonLink to="/admin/import" variant="outline" leftIcon={<Upload className="h-4 w-4" />}>Import questions</ButtonLink>
            <ButtonLink to="/admin/questions/new" leftIcon={<FilePlus2 className="h-4 w-4" />}>New question</ButtonLink>
          </>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Registered students" value={formatNumber(data.students.total)} hint={`${data.students.new_30d} new in 30 days · ${data.students.suspended} suspended`} icon={<Users className="h-4 w-4" />} />
        <StatCard label="Active students (7 days)" value={formatNumber(data.students.active_7d)} hint="Answered at least one question" icon={<Activity className="h-4 w-4" />} tone="teal" />
        <StatCard label="Total questions" value={formatNumber(data.questions.total)} hint={`${data.questions.archived} archived`} icon={<FileQuestion className="h-4 w-4" />} />
        <StatCard label="Published / Draft" value={<span>{formatNumber(data.questions.published)} <span className="text-lg text-ink-faint">/ {formatNumber(data.questions.draft)}</span></span>} icon={<FileQuestion className="h-4 w-4" />} tone="success" />
        <StatCard label="Mock exams" value={formatNumber(data.exams.total)} hint={`${data.exams.published} published · ${data.exams.draft} draft`} icon={<ClipboardList className="h-4 w-4" />} />
        <StatCard label="Exam submissions" value={formatNumber(data.exams.attempts_submitted)} hint={`${data.exams.attempts_in_progress} in progress`} icon={<ClipboardList className="h-4 w-4" />} tone="teal" />
        <StatCard label="Average exam score" value={formatPercent(data.exams.average_score)} hint={data.exams.pass_rate != null ? `Pass rate ${formatPercent(data.exams.pass_rate)}` : 'No submissions yet'} tone="success" />
        <StatCard label="Practice answers" value={formatNumber(data.practice.attempts)} hint={`${formatNumber(data.practice.attempts_30d)} in 30 days · ${formatPercent(data.practice.accuracy)} accuracy`} tone="warning" />
      </div>

      {isAdmin && data.messages_new ? (
        <Link to="/admin/messages" className="flex items-center justify-between rounded-2xl border border-brand-200 bg-brand-50/60 px-5 py-4 hover:bg-brand-50">
          <span className="flex items-center gap-3 text-sm font-medium text-ink"><Inbox className="h-5 w-5 text-brand-600" aria-hidden />{data.messages_new} new contact message{data.messages_new === 1 ? '' : 's'}</span>
          <ArrowRight className="h-4 w-4 text-brand-600" aria-hidden />
        </Link>
      ) : null}

      <Card>
        <CardHeader title="Student activity" description="Last 30 days" />
        <CardBody>
          <TrendChart
            data={data.daily}
            series={[
              { key: 'practice', name: 'Practice answers', color: chartColors.brand },
              { key: 'exams', name: 'Exam submissions', color: chartColors.teal },
              { key: 'registrations', name: 'Registrations', color: chartColors.warning },
            ]}
          />
        </CardBody>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Questions by subject" action={<ButtonLink to="/admin/questions" variant="ghost" size="sm">Manage</ButtonLink>} />
          <Table>
            <THead><tr><Th>Subject</Th><Th className="text-right">Published</Th><Th className="text-right">Draft</Th><Th className="text-right">Total</Th></tr></THead>
            <TBody>
              {data.subjects.map((s) => (
                <Tr key={s.id}>
                  <Td className="font-medium text-ink">{s.name}{!s.is_published && <Badge tone="muted" className="ml-2">Hidden</Badge>}</Td>
                  <Td className="text-right tabular-nums">{s.published}</Td>
                  <Td className="text-right tabular-nums">{s.draft}</Td>
                  <Td className="text-right tabular-nums font-medium text-ink">{s.total}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </Card>
        <Card>
          <CardHeader title="Practice accuracy by subject" description="Across all students" />
          <CardBody>
            {data.subject_performance.length ? (
              <HorizontalBars data={data.subject_performance.map((s) => ({ name: s.name, value: Number(s.accuracy) }))} />
            ) : (
              <p className="py-10 text-center text-sm text-ink-muted">No practice activity yet.</p>
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Recent exam submissions" />
          {data.recent_exam_attempts.length ? (
            <ul className="divide-y divide-ice-200">
              {data.recent_exam_attempts.map((a) => (
                <li key={a.id}>
                  <Link to={`/admin/attempts/${a.id}`} className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-ice-50 sm:px-6">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{a.student_name || 'Student'}</p>
                      <p className="truncate text-xs text-ink-muted">{a.exam_title} · {formatRelative(a.submitted_at)}</p>
                    </div>
                    <Badge tone={a.passed ? 'success' : 'warning'}>{formatPercent(a.score_percent)}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="px-6 py-8 text-center text-sm text-ink-muted">No submissions yet.</p>}
        </Card>
        <Card>
          <CardHeader title="Newest students" action={isAdmin ? <ButtonLink to="/admin/students" variant="ghost" size="sm">All students</ButtonLink> : undefined} />
          {data.recent_students.length ? (
            <ul className="divide-y divide-ice-200">
              {data.recent_students.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 px-5 py-3.5 sm:px-6">
                  <div className="min-w-0">
                    {isAdmin ? <Link to={`/admin/students/${s.id}`} className="truncate text-sm font-medium text-ink hover:text-brand-700">{s.full_name || s.email}</Link> : <p className="truncate text-sm font-medium text-ink">{s.full_name || 'Student'}</p>}
                    {isAdmin && <p className="truncate text-xs text-ink-muted">{s.email}</p>}
                  </div>
                  <span className="shrink-0 text-xs text-ink-muted">{formatRelative(s.created_at)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="px-6 py-8 text-center text-sm text-ink-muted">No students registered yet.</p>}
        </Card>
      </div>
    </div>
  );
}
