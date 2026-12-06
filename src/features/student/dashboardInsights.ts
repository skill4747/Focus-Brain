/**
 * Study recommendations for the dashboard, derived only from the student's own
 * records. Pure and unit-tested.
 */
import type { StudentDashboard } from '@/types/domain';

export type StudyStep =
  | { kind: 'diagnostic' }
  | { kind: 'review-mistakes'; count: number }
  | { kind: 'weak-topic'; topic: StudentDashboard['weak_topics'][number] }
  | { kind: 'continue'; item: NonNullable<StudentDashboard['continue']> }
  | { kind: 'new-subject'; subject: StudentDashboard['subjects'][number] }
  | { kind: 'mock-exam'; available: number };

const DAY = 86_400_000;

export function studyPlan(d: StudentDashboard, now = Date.now()): StudyStep[] {
  const steps: StudyStep[] = [];
  if (d.totals.attempts === 0) {
    steps.push({ kind: 'diagnostic' });
    if (d.exams.available > 0) steps.push({ kind: 'mock-exam', available: d.exams.available });
    return steps;
  }
  if (d.open_incorrect > 0) steps.push({ kind: 'review-mistakes', count: d.open_incorrect });
  if (d.weak_topics[0]) steps.push({ kind: 'weak-topic', topic: d.weak_topics[0] });
  if (d.continue && d.continue.topic_id !== d.weak_topics[0]?.id) steps.push({ kind: 'continue', item: d.continue });
  const untouched = d.subjects.filter((s) => s.total_questions > 0 && s.unique_attempted === 0).sort((a, b) => b.total_questions - a.total_questions)[0];
  if (untouched) steps.push({ kind: 'new-subject', subject: untouched });
  const lastExam = d.exams.recent[0] ? new Date(d.exams.recent[0].submitted_at).getTime() : 0;
  if (d.exams.available > 0 && d.exams.in_progress.length === 0 && now - lastExam > 14 * DAY) steps.push({ kind: 'mock-exam', available: d.exams.available });
  return steps.slice(0, 4);
}

/** Subjects ordered for the progress panel: practised first (most answers), then by size; empty ones split out. */
export function subjectProgress(subjects: StudentDashboard['subjects']) {
  const withQuestions = subjects.filter((s) => s.total_questions > 0);
  const practised = withQuestions.filter((s) => s.attempts > 0).sort((a, b) => b.attempts - a.attempts || a.name.localeCompare(b.name));
  const notStarted = withQuestions.filter((s) => s.attempts === 0).sort((a, b) => b.total_questions - a.total_questions || a.name.localeCompare(b.name));
  return { rows: [...practised, ...notStarted], empty: subjects.filter((s) => s.total_questions === 0) };
}

/** Totals over the dashboard's daily window. */
export function activitySummary(daily: StudentDashboard['daily']) {
  const answers = daily.reduce((n, p) => n + p.attempts, 0);
  const correct = daily.reduce((n, p) => n + p.correct, 0);
  return { answers, correct, activeDays: daily.filter((p) => p.attempts > 0).length, days: daily.length };
}
