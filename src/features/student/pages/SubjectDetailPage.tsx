import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Layers, PlayCircle } from 'lucide-react';
import { Badge, ButtonLink, Card, CardHeader, EmptyState, ErrorState, PageLoader, StatCard } from '@/components/ui';
import { AnatomyFigure } from '@/components/brand/AnatomyFigure';
import { SubjectEmblem } from '@/components/brand/SubjectEmblem';
import { subjectPlate } from '@/content/anatomy';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatNumber, formatPercent, percent } from '@/lib/utils';
import { useAnalytics, useDashboard, useSubjects } from '../api';

export default function SubjectDetailPage() {
  const { slug } = useParams();
  const subjects = useSubjects();
  const dashboard = useDashboard();
  const analytics = useAnalytics(365);
  const subject = subjects.data?.find((s) => s.slug === slug);
  useDocumentTitle(subject?.name ?? 'Subject');

  if (subjects.isLoading) return <PageLoader />;
  if (subjects.isError) return <ErrorState error={subjects.error} onRetry={() => subjects.refetch()} />;
  if (!subject) {
    return <EmptyState title="Subject not found" description="This subject may have been renamed or unpublished." action={<ButtonLink to="/app/subjects">All subjects</ButtonLink>} />;
  }

  const st = dashboard.data?.subjects.find((s) => s.id === subject.id);
  const topicStats = new Map(analytics.data?.topics.map((t) => [t.id, t]));
  const plate = subjectPlate(subject.slug);
  // Lowest-accuracy topic with enough answers to mean something.
  const focusTopic = subject.topics
    .map((t) => ({ t, s: topicStats.get(t.id) }))
    .filter((x) => x.s && x.s.attempts >= 3 && x.s.accuracy < 70)
    .sort((a, b) => a.s!.accuracy - b.s!.accuracy)[0];

  return (
    <div className="space-y-8">
      <Link to="/app/subjects" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"><ArrowLeft className="h-4 w-4" aria-hidden />All subjects</Link>
      <Card className="overflow-hidden">
        <div className={plate ? 'grid md:grid-cols-[1fr_minmax(220px,300px)]' : undefined}>
          <div className="p-6 sm:p-8">
            <div className="flex items-center gap-4">
              {!plate && <SubjectEmblem slug={subject.slug} icon={subject.icon} size="lg" />}
              <div>
                <p className="eyebrow">{subject.category === 'basic' ? 'Basic science' : 'Clinical science'}</p>
                <h1 className="mt-1.5 font-display text-[30px] font-semibold leading-tight text-ink sm:text-[34px]">{subject.name}</h1>
              </div>
            </div>
            {subject.description && <p className="mt-4 max-w-2xl text-[15.5px] leading-7 text-ink-muted">{subject.description}</p>}
            <p className="mt-3 text-sm text-ink-muted">{subject.topics.length} topic{subject.topics.length === 1 ? '' : 's'} · {formatNumber(st?.total_questions ?? 0)} published questions</p>
            <div className="mt-6 flex flex-wrap gap-2">
              <ButtonLink to={`/app/practice/session?subject=${subject.id}&count=20&order=random`} leftIcon={<PlayCircle className="h-4 w-4" />}>Practise subject</ButtonLink>
              <ButtonLink to={`/app/questions?subject=${subject.id}`} variant="outline">Browse questions</ButtonLink>
            </div>
            {focusTopic && (
              <Link to={`/app/practice/session?subject=${subject.id}&topic=${focusTopic.t.id}&count=20`} className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-sm hover:border-amber-300">
                <span>
                  <span className="font-semibold text-ink">Suggested focus: {focusTopic.t.name}</span>
                  <span className="block text-ink-muted">{formatPercent(focusTopic.s!.accuracy, 0)} accuracy over {focusTopic.s!.attempts} answers, your lowest in this subject.</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-ink-faint" aria-hidden />
              </Link>
            )}
          </div>
          {plate && <AnatomyFigure plate={plate} caption className="flex flex-col border-t border-paper-edge md:border-l md:border-t-0" imgClassName="max-h-64 min-h-0 flex-1 p-5 md:max-h-none" />}
        </div>
      </Card>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Published questions" value={formatNumber(st?.total_questions ?? 0)} />
        <StatCard label="Questions attempted" value={formatNumber(st?.unique_attempted ?? 0)} hint={st ? `${formatPercent(percent(st.unique_attempted, st.total_questions), 0)} coverage` : undefined} tone="teal" />
        <StatCard label="Accuracy" value={st?.attempts ? formatPercent(percent(st.correct, st.attempts)) : '—'} hint={st?.attempts ? `${st.attempts} answers` : 'No answers yet'} tone="success" />
      </div>
      <Card>
        <CardHeader title="Topics" description="Practise a single topic to focus your revision." />
        {subject.topics.length ? (
          <ul className="divide-y divide-ice-200">
            {subject.topics.map((t) => {
              const ts = topicStats.get(t.id);
              return (
                <li key={t.id}>
                  <Link to={`/app/practice/session?subject=${subject.id}&topic=${t.id}&count=20&order=random`} className="group flex items-center justify-between gap-4 px-5 py-4 hover:bg-ice-50 sm:px-6">
                    <div className="flex min-w-0 items-center gap-3">
                      <Layers className="h-4 w-4 shrink-0 text-ink-faint" aria-hidden />
                      <span className="truncate text-sm font-medium text-ink group-hover:text-brand-700">{t.name}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      {ts && <Badge tone={ts.accuracy >= 70 ? 'success' : ts.accuracy >= 50 ? 'brand' : 'warning'}>{formatPercent(ts.accuracy, 0)} · {ts.attempts}</Badge>}
                      <ChevronRight className="h-4 w-4 text-ink-faint" aria-hidden />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-6 py-8 text-sm text-ink-muted">No topics have been published for this subject yet.</p>
        )}
      </Card>
    </div>
  );
}
