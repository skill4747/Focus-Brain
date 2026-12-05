import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Bookmark, CheckCircle2, ClipboardList, PlayCircle, Target, TrendingUp, XCircle, RotateCcw, Timer } from 'lucide-react';
import { Badge, ButtonLink, Card, CardBody, CardHeader, EmptyState, ErrorState, PageHeader, ProgressBar, Skeleton, StatCard } from '@/components/ui';
import { TrendChart, chartColors } from '@/components/charts/Charts';
import { SubjectIcon } from '@/components/brand/SubjectIcon';
import { useAuth } from '@/features/auth/AuthProvider';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatNumber, formatPercent, formatRelative, percent, truncate } from '@/lib/utils';
import { useDashboard } from '../api';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function DashboardPage() {
  useDocumentTitle('Dashboard');
  const { profile } = useAuth();
  const { data, isLoading, isError, error, refetch } = useDashboard();
  const firstName = profile?.full_name?.split(' ')[0];

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-72" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-32" />)}</div>
        <Skeleton className="h-72" />
      </div>
    );
  }
  if (isError || !data) return <ErrorState error={error} onRetry={() => refetch()} />;

  const t = data.totals;
  const isNew = t.attempts === 0;
  const activeExam = data.exams.in_progress[0];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Student dashboard"
        title={`${greeting()}${firstName ? `, ${firstName}` : ''}`}
        description={isNew ? 'Welcome to Focus Brain. Start with a short practice session to build your personal analytics.' : 'Here is a summary of your preparation so far.'}
        actions={
          <>
            <ButtonLink to="/app/exams" variant="outline" leftIcon={<ClipboardList className="h-4 w-4" />}>Mock exams</ButtonLink>
            <ButtonLink to="/app/practice" leftIcon={<PlayCircle className="h-4 w-4" />}>Practise now</ButtonLink>
          </>
        }
      />

      {activeExam && (
        <Card className="flex flex-wrap items-center justify-between gap-4 border-brand-200 bg-brand-50/50 p-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white"><Timer className="h-5 w-5" aria-hidden /></span>
            <div>
              <p className="text-sm font-semibold text-ink">Exam in progress: {activeExam.title}</p>
              <p className="text-xs text-ink-muted">The timer keeps running. Resume before it ends.</p>
            </div>
          </div>
          <ButtonLink to={`/exam/${activeExam.attempt_id}`}>Resume exam</ButtonLink>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Questions attempted" value={formatNumber(t.attempts)} hint={`${formatNumber(t.unique_questions)} unique questions`} icon={<Target className="h-4 w-4" />} />
        <StatCard label="Correct answers" value={formatNumber(t.correct)} icon={<CheckCircle2 className="h-4 w-4" />} tone="success" />
        <StatCard label="Incorrect answers" value={formatNumber(t.incorrect)} hint={data.open_incorrect ? `${data.open_incorrect} still to review` : undefined} icon={<XCircle className="h-4 w-4" />} tone="danger" />
        <StatCard label="Overall accuracy" value={t.accuracy == null ? '—' : formatPercent(t.accuracy)} hint={`${formatNumber(t.last_7_days)} answers in the last 7 days`} icon={<TrendingUp className="h-4 w-4" />} tone="teal" />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Practice activity" description="Answers per day over the last two weeks" />
          <CardBody>
            {isNew ? (
              <EmptyState title="No activity yet" description="Your daily practice will appear here once you start answering questions." className="py-10" />
            ) : (
              <TrendChart
                data={data.daily}
                series={[
                  { key: 'attempts', name: 'Answered', color: chartColors.brand },
                  { key: 'correct', name: 'Correct', color: chartColors.teal },
                ]}
              />
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Continue practising" />
          <CardBody className="space-y-3">
            {data.continue ? (
              <Link
                to={`/app/practice/session?subject=${data.continue.subject_id}${data.continue.topic_id ? `&topic=${data.continue.topic_id}` : ''}&filter=unattempted&count=20`}
                className="block rounded-xl border border-ice-200 p-4 transition-colors hover:border-brand-200 hover:bg-brand-50/30"
              >
                <p className="text-xs text-ink-muted">Last practised {formatRelative(data.continue.last_practiced_at)}</p>
                <p className="mt-1 font-semibold text-ink">{data.continue.subject_name}</p>
                {data.continue.topic_name && <p className="text-sm text-ink-muted">{data.continue.topic_name}</p>}
                <p className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand-700">Continue with new questions <ArrowRight className="h-4 w-4" aria-hidden /></p>
              </Link>
            ) : (
              <Link to="/app/practice" className="block rounded-xl border border-dashed border-ice-300 p-4 text-sm text-ink-muted hover:border-brand-300">
                Choose a subject to begin your first session →
              </Link>
            )}
            <Link to="/app/review" className="flex items-center justify-between rounded-xl border border-ice-200 p-4 hover:bg-ice-50">
              <span className="flex items-center gap-3 text-sm font-medium text-ink"><RotateCcw className="h-4 w-4 text-rose-600" aria-hidden />Review incorrect</span>
              <Badge tone="danger">{data.open_incorrect}</Badge>
            </Link>
            <Link to="/app/bookmarks" className="flex items-center justify-between rounded-xl border border-ice-200 p-4 hover:bg-ice-50">
              <span className="flex items-center gap-3 text-sm font-medium text-ink"><Bookmark className="h-4 w-4 text-brand-600" aria-hidden />Bookmarked questions</span>
              <Badge tone="brand">{data.bookmarks}</Badge>
            </Link>
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Subject progress" description="Unique questions attempted out of those published" action={<ButtonLink to="/app/subjects" variant="ghost" size="sm">All subjects</ButtonLink>} />
          <CardBody>
            <ul className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
              {data.subjects.map((s) => {
                const coverage = percent(s.unique_attempted, s.total_questions);
                const accuracy = s.attempts ? percent(s.correct, s.attempts) : null;
                return (
                  <li key={s.id}>
                    <Link to={`/app/subjects/${s.slug}`} className="group block">
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex min-w-0 items-center gap-2.5 text-sm font-medium text-ink group-hover:text-brand-700">
                          <SubjectIcon name={s.icon} className="h-4 w-4 shrink-0 text-ink-faint" />
                          <span className="truncate">{s.name}</span>
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-ink-muted">
                          {s.unique_attempted}/{s.total_questions}
                          {accuracy != null && <span className="ml-2 text-ink-faint">· {formatPercent(accuracy, 0)} acc.</span>}
                        </span>
                      </div>
                      <ProgressBar value={coverage} className="mt-2" tone={coverage >= 70 ? 'teal' : 'brand'} label={`${s.name} coverage`} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Weak areas" description="Topics below 70% accuracy (min. 3 answers)" />
          <CardBody>
            {data.weak_topics.length ? (
              <ul className="space-y-3">
                {data.weak_topics.map((w) => (
                  <li key={w.id}>
                    <Link to={`/app/practice/session?subject=${w.subject_id}&topic=${w.id}&count=20`} className="flex items-center justify-between gap-3 rounded-xl border border-ice-200 p-3.5 hover:border-amber-300 hover:bg-amber-50/40">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">{w.name}</p>
                        <p className="text-xs text-ink-muted">{w.subject_name} · {w.attempts} answers</p>
                      </div>
                      <Badge tone="warning">{formatPercent(w.accuracy, 0)}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex flex-col items-center py-6 text-center">
                <AlertTriangle className="h-6 w-6 text-ink-faint" aria-hidden />
                <p className="mt-3 text-sm text-ink-muted">{isNew ? 'Answer a few questions in each topic to detect weak areas.' : 'No weak topics detected — keep it up.'}</p>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Recent activity" action={<ButtonLink to="/app/history" variant="ghost" size="sm">View history</ButtonLink>} />
          <CardBody className="p-0 sm:p-0">
            {data.recent_activity.length ? (
              <ul className="divide-y divide-ice-200">
                {data.recent_activity.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 px-5 py-3.5 sm:px-6">
                    {a.is_correct ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-label="Correct" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-label="Incorrect" />}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-ink">{truncate(a.stem, 110)}</p>
                      <p className="mt-0.5 text-xs text-ink-muted">{a.subject_name} · {formatRelative(a.created_at)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-6 py-8 text-center text-sm text-ink-muted">No answers yet.</p>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader
            title="Mock examinations"
            description={`${data.exams.available} exam${data.exams.available === 1 ? '' : 's'} currently available`}
            action={<ButtonLink to="/app/exams" variant="ghost" size="sm">View exams</ButtonLink>}
          />
          <CardBody className="p-0 sm:p-0">
            {data.exams.recent.length ? (
              <ul className="divide-y divide-ice-200">
                {data.exams.recent.map((e) => (
                  <li key={e.attempt_id}>
                    <Link to={`/app/exams/results/${e.attempt_id}`} className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-ice-50 sm:px-6">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">{e.title}</p>
                        <p className="text-xs text-ink-muted">{e.correct_count}/{e.total_questions} correct · {formatRelative(e.submitted_at)}</p>
                      </div>
                      <Badge tone={e.passed ? 'success' : 'warning'}>{formatPercent(e.score_percent)}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-6 py-8 text-center">
                <p className="text-sm text-ink-muted">You haven’t completed a mock exam yet.</p>
                {data.exams.available > 0 && <ButtonLink to="/app/exams" size="sm" className="mt-4">Browse exams</ButtonLink>}
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
