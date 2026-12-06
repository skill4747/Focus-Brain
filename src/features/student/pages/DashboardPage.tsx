import { Link } from 'react-router-dom';
import {
  ArrowRight, Bookmark, CheckCircle2, ClipboardList, Compass, PlayCircle, RotateCcw, Target, Timer, TrendingUp, XCircle,
} from 'lucide-react';
import { Badge, ButtonLink, Card, CardBody, CardHeader, EmptyState, ErrorState, PageHeader, ProgressBar, Skeleton, StatCard } from '@/components/ui';
import { DailyBars } from '@/components/charts/Charts';
import { AccuracyBars } from '@/components/charts/AccuracyBars';
import { SubjectEmblem } from '@/components/brand/SubjectEmblem';
import { useAuth } from '@/features/auth/AuthProvider';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cn, formatNumber, formatPercent, formatRelative, percent, plural, truncate } from '@/lib/utils';
import type { StudentDashboard } from '@/types/domain';
import { useDashboard } from '../api';
import { activitySummary, studyPlan, subjectProgress, type StudyStep } from '../dashboardInsights';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

function StepCard({ step, data, index }: { step: StudyStep; data: StudentDashboard; index: number }) {
  const slugOf = (subjectId: string) => data.subjects.find((s) => s.id === subjectId);
  let to = '/app/practice';
  let title = '';
  let body = '';
  let cta = '';
  let emblem: { slug: string | null; icon: string | null } | null = null;
  let icon = <Compass className="h-4 w-4" aria-hidden />;
  switch (step.kind) {
    case 'diagnostic':
      to = '/app/practice/session?count=20&order=random';
      title = 'Take a 20-question mixed set';
      body = 'A short diagnostic across subjects gives your analytics something real to work with.';
      cta = 'Start the set';
      break;
    case 'review-mistakes':
      to = '/app/review';
      icon = <RotateCcw className="h-4 w-4" aria-hidden />;
      title = `Revisit ${plural(step.count, 'question', 'questions')} you got wrong`;
      body = 'Answer them again from memory, then reread the explanation. They leave the list once you answer correctly.';
      cta = 'Open mistake review';
      break;
    case 'weak-topic': {
      const s = slugOf(step.topic.subject_id);
      emblem = s ? { slug: s.slug, icon: s.icon } : null;
      to = `/app/practice/session?subject=${step.topic.subject_id}&topic=${step.topic.id}&count=20`;
      icon = <Target className="h-4 w-4" aria-hidden />;
      title = `Strengthen ${step.topic.name}`;
      body = `${step.topic.subject_name} · ${formatPercent(step.topic.accuracy, 0)} over your last ${step.topic.attempts} answers, your weakest topic.`;
      cta = 'Practise this topic';
      break;
    }
    case 'continue': {
      const s = slugOf(step.item.subject_id);
      emblem = s ? { slug: s.slug, icon: s.icon } : null;
      to = `/app/practice/session?subject=${step.item.subject_id}${step.item.topic_id ? `&topic=${step.item.topic_id}` : ''}&filter=unattempted&count=20`;
      icon = <PlayCircle className="h-4 w-4" aria-hidden />;
      title = `Continue ${step.item.topic_name ?? step.item.subject_name}`;
      body = `${step.item.topic_name ? `${step.item.subject_name} · ` : ''}last practised ${formatRelative(step.item.last_practiced_at)}. Only questions you haven't seen.`;
      cta = 'Continue with new questions';
      break;
    }
    case 'new-subject':
      emblem = { slug: step.subject.slug, icon: step.subject.icon };
      to = `/app/practice/session?subject=${step.subject.id}&count=20&order=random`;
      title = `Begin ${step.subject.name}`;
      body = `${plural(step.subject.total_questions, 'published question', 'published questions')}, none attempted yet.`;
      cta = 'Start practising';
      break;
    case 'mock-exam':
      to = '/app/exams';
      icon = <ClipboardList className="h-4 w-4" aria-hidden />;
      title = 'Sit a timed mock exam';
      body = `${plural(step.available, 'exam is', 'exams are')} available. Timed papers test recall under pressure, which practice sets cannot.`;
      cta = 'Choose an exam';
      break;
  }
  return (
    <li>
      <Link to={to} className={cn('group flex h-full gap-4 rounded-xl border p-4 transition-colors', index === 0 ? 'border-brand-200 bg-brand-50/40 hover:bg-brand-50/70' : 'border-ice-200 hover:border-brand-200 hover:bg-ice-50')}>
        {emblem ? <SubjectEmblem slug={emblem.slug} icon={emblem.icon} size="sm" /> : <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-brand-700 ring-1 ring-ice-200">{icon}</span>}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">{title}</span>
          <span className="mt-0.5 block text-sm leading-6 text-ink-muted">{body}</span>
          <span className="mt-1.5 inline-flex items-center gap-1 text-sm font-medium text-brand-700">{cta}<ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden /></span>
        </span>
      </Link>
    </li>
  );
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
  const plan = studyPlan(data);
  const progress = subjectProgress(data.subjects);
  const activity = activitySummary(data.daily);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Student dashboard"
        title={`${greeting()}${firstName ? `, ${firstName}` : ''}`}
        description={isNew ? 'Welcome to Focus Brain. Start with a short practice session to build your personal analytics.' : 'Here is where your preparation stands, and what to study next.'}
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

      {/* What to study next */}
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Your next steps" description="Chosen from your own answers: mistakes first, then weak topics, then new ground." />
          <CardBody>
            {plan.length ? (
              <ol className="grid gap-3 md:grid-cols-2">
                {plan.map((s, i) => <StepCard key={s.kind} step={s} data={data} index={i} />)}
              </ol>
            ) : (
              <p className="text-sm text-ink-muted">You are up to date: no open mistakes, no weak topics and a recent mock exam. Continue with mixed practice to keep material fresh.</p>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Weak areas" description="Topics under 70% accuracy, with at least 3 answers." />
          <CardBody>
            {data.weak_topics.length ? (
              <AccuracyBars
                rows={data.weak_topics.map((w) => ({
                  key: w.id,
                  label: <Link to={`/app/practice/session?subject=${w.subject_id}&topic=${w.id}&count=20`} className="hover:text-brand-700 hover:underline">{w.name}</Link>,
                  value: Number(w.accuracy),
                  detail: `${w.subject_name} · ${plural(w.attempts, 'answer', 'answers')}`,
                }))}
              />
            ) : (
              <p className="py-4 text-sm leading-6 text-ink-muted">{isNew ? 'Answer at least three questions in a topic and it will be assessed here.' : 'No weak topics detected: every topic with three or more answers is at 70% or above.'}</p>
            )}
            <div className="mt-5 grid grid-cols-2 gap-2 border-t border-ice-200 pt-4">
              <Link to="/app/review" className="flex items-center justify-between rounded-lg px-2 py-1.5 text-sm text-ink-soft hover:bg-ice-50">
                <span className="flex items-center gap-2"><RotateCcw className="h-4 w-4 text-rose-600" aria-hidden />Mistakes</span>
                <Badge tone="danger">{data.open_incorrect}</Badge>
              </Link>
              <Link to="/app/bookmarks" className="flex items-center justify-between rounded-lg px-2 py-1.5 text-sm text-ink-soft hover:bg-ice-50">
                <span className="flex items-center gap-2"><Bookmark className="h-4 w-4 text-brand-600" aria-hidden />Bookmarks</span>
                <Badge tone="brand">{data.bookmarks}</Badge>
              </Link>
            </div>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Subject progress" description="Coverage of each subject's published questions, and your accuracy there." action={<ButtonLink to="/app/subjects" variant="ghost" size="sm">All subjects</ButtonLink>} />
        <CardBody>
          {progress.rows.length ? (
            <ul className="grid gap-x-10 gap-y-5 md:grid-cols-2">
              {progress.rows.map((s) => {
                const coverage = percent(s.unique_attempted, s.total_questions);
                const accuracy = s.attempts ? percent(s.correct, s.attempts) : null;
                return (
                  <li key={s.id}>
                    <Link to={`/app/subjects/${s.slug}`} className="group flex items-center gap-3.5">
                      <SubjectEmblem slug={s.slug} icon={s.icon} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="truncate text-sm font-semibold text-ink group-hover:text-brand-700">{s.name}</span>
                          {accuracy != null ? (
                            <span className={cn('shrink-0 text-xs font-semibold tabular-nums', accuracy >= 70 ? 'text-teal-700' : accuracy >= 50 ? 'text-brand-700' : 'text-amber-700')}>{formatPercent(accuracy, 0)} accuracy</span>
                          ) : (
                            <span className="shrink-0 text-xs text-ink-faint">Not started</span>
                          )}
                        </span>
                        <ProgressBar value={coverage} className="mt-2" tone={coverage >= 70 ? 'teal' : 'brand'} label={`${s.name} coverage`} />
                        <span className="mt-1 block text-xs tabular-nums text-ink-muted">{s.unique_attempted} of {s.total_questions} questions attempted</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title="No questions published yet" description="Subject progress appears once the question bank is published." className="py-8" />
          )}
          {progress.empty.length > 0 && (
            <p className="mt-6 border-t border-ice-200 pt-4 text-xs text-ink-muted">
              No questions published yet in: {progress.empty.map((s) => s.name).join(', ')}.
            </p>
          )}
        </CardBody>
      </Card>

      <div className="grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader
            title="Practice activity"
            description={isNew ? 'Answers per day over the last two weeks' : `${plural(activity.answers, 'answer', 'answers')} on ${plural(activity.activeDays, 'day', 'days')} in the last ${activity.days} days · ${formatPercent(percent(activity.correct, activity.answers), 0)} correct`}
          />
          <CardBody>
            {isNew || activity.answers === 0 ? (
              <EmptyState title="No activity yet" description="Your daily practice will appear here once you start answering questions." className="py-10" />
            ) : (
              <>
                <DailyBars data={data.daily} />
                <p className="mt-3 flex gap-4 text-xs text-ink-muted">
                  <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-teal-500" aria-hidden />Correct</span>
                  <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#F4A3B4]" aria-hidden />Incorrect</span>
                </p>
              </>
            )}
          </CardBody>
        </Card>
        <Card className="xl:col-span-2">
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

      <Card>
        <CardHeader title="Recent activity" action={<ButtonLink to="/app/history" variant="ghost" size="sm">View history</ButtonLink>} />
        <CardBody className="p-0 sm:p-0">
          {data.recent_activity.length ? (
            <ul className="divide-y divide-ice-200">
              {data.recent_activity.map((a) => (
                <li key={a.id} className="flex items-start gap-3 px-5 py-3.5 sm:px-6">
                  {a.is_correct ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-label="Correct" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-label="Incorrect" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-ink">{truncate(a.stem, 140)}</p>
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
    </div>
  );
}
