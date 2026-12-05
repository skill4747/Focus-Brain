import { Link } from 'react-router-dom';
import { BookOpen } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader, ProgressBar, Skeleton } from '@/components/ui';
import { SubjectIcon } from '@/components/brand/SubjectIcon';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatPercent, percent } from '@/lib/utils';
import { useDashboard, useSubjects } from '../api';

export default function StudentSubjectsPage() {
  useDocumentTitle('Subjects');
  const subjects = useSubjects();
  const dashboard = useDashboard();
  const stats = new Map(dashboard.data?.subjects.map((s) => [s.id, s]));

  return (
    <div>
      <PageHeader eyebrow="Learn" title="Subjects" description="Choose a subject to explore its topics and start practising." />
      {subjects.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-44" />)}</div>
      ) : subjects.isError ? (
        <ErrorState error={subjects.error} onRetry={() => subjects.refetch()} />
      ) : !subjects.data?.length ? (
        <EmptyState icon={<BookOpen className="h-5 w-5" />} title="No subjects published yet" description="Subjects will appear here once the Focus Brain team publishes them." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {subjects.data.map((s) => {
            const st = stats.get(s.id);
            const coverage = st ? percent(st.unique_attempted, st.total_questions) : 0;
            return (
              <Link key={s.id} to={`/app/subjects/${s.slug}`} className="group rounded-2xl border border-ice-200 bg-white p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-card">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700 transition-colors group-hover:bg-brand-600 group-hover:text-white">
                    <SubjectIcon name={s.icon} className="h-5 w-5" />
                  </span>
                  <span className="text-xs text-ink-muted">{s.topics.length} topics</span>
                </div>
                <h2 className="mt-4 text-base font-semibold text-ink">{s.name}</h2>
                <p className="mt-1 line-clamp-2 text-sm leading-6 text-ink-muted">{s.description}</p>
                <div className="mt-5">
                  <div className="mb-1.5 flex justify-between text-xs text-ink-muted">
                    <span>{st ? `${st.unique_attempted} of ${st.total_questions} questions` : '—'}</span>
                    <span>{st?.attempts ? `${formatPercent(percent(st.correct, st.attempts), 0)} accuracy` : ''}</span>
                  </div>
                  <ProgressBar value={coverage} label={`${s.name} coverage`} />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
