import { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { Badge, ButtonLink, Card, CardBody, CardHeader, EmptyState, ErrorState, PageHeader, Select, Skeleton, StatCard, TBody, THead, Table, Td, Th, Tr } from '@/components/ui';
import { HorizontalBars, ScoreLineChart, TrendChart, chartColors } from '@/components/charts/Charts';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatNumber, formatPercent, formatShortDate, percent } from '@/lib/utils';
import { useAnalytics } from '../api';

export default function AnalyticsPage() {
  useDocumentTitle('Analytics');
  const [days, setDays] = useState(30);
  const { data, isLoading, isError, error, refetch } = useAnalytics(days);

  const header = (
    <PageHeader
      eyebrow="Progress"
      title="Performance analytics"
      description="Every figure is calculated from your own answers."
      actions={
        <Select aria-label="Period" value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-auto">
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
          <option value={365}>Last 12 months</option>
        </Select>
      }
    />
  );

  if (isLoading) return <div>{header}<div className="grid gap-4 md:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div><Skeleton className="mt-6 h-72" /></div>;
  if (isError || !data) return <div>{header}<ErrorState error={error} onRetry={() => refetch()} /></div>;

  const periodAttempts = data.daily.reduce((n, d) => n + d.attempts, 0);
  const periodCorrect = data.daily.reduce((n, d) => n + d.correct, 0);
  const activeDays = data.daily.filter((d) => d.attempts > 0).length;
  const noData = data.subjects.length === 0;

  if (noData) {
    return (
      <div>
        {header}
        <EmptyState icon={<BarChart3 className="h-5 w-5" />} title="No analytics yet" description="Answer some questions and your performance analysis will appear here." action={<ButtonLink to="/app/practice">Start practising</ButtonLink>} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Answers in period" value={formatNumber(periodAttempts)} />
        <StatCard label="Accuracy in period" value={periodAttempts ? formatPercent(percent(periodCorrect, periodAttempts)) : '—'} tone="teal" />
        <StatCard label="Active study days" value={`${activeDays} / ${data.days}`} tone="success" />
      </div>
      <Card>
        <CardHeader title="Daily activity" />
        <CardBody>
          <TrendChart data={data.daily} series={[{ key: 'attempts', name: 'Answered', color: chartColors.brand }, { key: 'correct', name: 'Correct', color: chartColors.teal }]} />
        </CardBody>
      </Card>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Accuracy by subject" description="All-time" />
          <CardBody>
            <HorizontalBars data={data.subjects.map((s) => ({ name: s.name, value: Number(s.accuracy) }))} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Mock exam scores" description="Most recent 20 submitted attempts" />
          <CardBody>
            {data.exams.length ? (
              <ScoreLineChart data={data.exams.map((e) => ({ label: formatShortDate(e.submitted_at), score: Number(e.score_percent) }))} />
            ) : (
              <p className="py-12 text-center text-sm text-ink-muted">No mock exams completed yet.</p>
            )}
          </CardBody>
        </Card>
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Topic performance" description="Sorted from weakest to strongest" />
          <Table>
            <THead><tr><Th>Topic</Th><Th>Subject</Th><Th className="text-right">Answers</Th><Th className="text-right">Accuracy</Th></tr></THead>
            <TBody>
              {data.topics.slice(0, 25).map((t) => (
                <Tr key={t.id}>
                  <Td className="font-medium text-ink">{t.name}</Td>
                  <Td>{t.subject_name}</Td>
                  <Td className="text-right tabular-nums">{t.attempts}</Td>
                  <Td className="text-right"><Badge tone={t.accuracy >= 70 ? 'success' : t.accuracy >= 50 ? 'brand' : 'warning'}>{formatPercent(t.accuracy, 0)}</Badge></Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </Card>
        <Card>
          <CardHeader title="By difficulty" />
          <CardBody>
            <ul className="space-y-4">
              {data.difficulty.map((d) => (
                <li key={d.difficulty} className="flex items-center justify-between text-sm">
                  <span className="capitalize text-ink">{d.difficulty}</span>
                  <span className="text-ink-muted">{d.attempts} answers · <span className="font-semibold text-ink">{formatPercent(d.accuracy, 0)}</span></span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
