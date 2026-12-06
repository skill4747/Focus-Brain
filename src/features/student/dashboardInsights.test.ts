import { describe, expect, it } from 'vitest';
import type { StudentDashboard } from '@/types/domain';
import { activitySummary, studyPlan, subjectProgress } from './dashboardInsights';

type Subj = StudentDashboard['subjects'][number];
const subj = (name: string, total: number, attempted: number, attempts: number): Subj => ({ id: name, name, slug: name, icon: 'book-open', total_questions: total, unique_attempted: attempted, attempts, correct: Math.floor(attempts / 2) });

function dash(over: Partial<StudentDashboard> = {}): StudentDashboard {
  return {
    totals: { attempts: 10, correct: 6, incorrect: 4, unique_questions: 10, accuracy: 60, last_7_days: 10 },
    bookmarks: 0, open_incorrect: 0, subjects: [], weak_topics: [], recent_activity: [], continue: null, daily: [],
    exams: { available: 0, in_progress: [], recent: [] },
    ...over,
  };
}

describe('studyPlan', () => {
  it('suggests a diagnostic set for a new student', () => {
    expect(studyPlan(dash({ totals: { attempts: 0, correct: 0, incorrect: 0, unique_questions: 0, accuracy: null, last_7_days: 0 } })).map((s) => s.kind)).toEqual(['diagnostic']);
  });
  it('orders mistakes, weakest topic, continue, an untouched subject and a mock exam', () => {
    const plan = studyPlan(dash({
      open_incorrect: 3,
      weak_topics: [{ id: 't1', name: 'Arrhythmias', subject_id: 's', subject_name: 'IM', attempts: 6, accuracy: 33 }],
      continue: { subject_id: 's', subject_name: 'IM', topic_id: 't2', topic_name: 'Heart failure', last_practiced_at: '2026-12-01' },
      subjects: [subj('Surgery', 40, 0, 0), subj('IM', 60, 10, 10)],
      exams: { available: 2, in_progress: [], recent: [] },
    }));
    expect(plan.map((s) => s.kind)).toEqual(['review-mistakes', 'weak-topic', 'continue', 'new-subject']);
  });
  it('does not repeat the weak topic as "continue"', () => {
    const plan = studyPlan(dash({
      weak_topics: [{ id: 't1', name: 'A', subject_id: 's', subject_name: 'S', attempts: 4, accuracy: 25 }],
      continue: { subject_id: 's', subject_name: 'S', topic_id: 't1', topic_name: 'A', last_practiced_at: '' },
    }));
    expect(plan.map((s) => s.kind)).toEqual(['weak-topic']);
  });
  it('suggests a mock exam only if none was taken in the last 14 days', () => {
    const now = Date.parse('2026-12-06T00:00:00Z');
    const recent = (date: string) => ({ attempt_id: 'a', exam_id: 'e', title: 'T', score_percent: 70, correct_count: 7, total_questions: 10, passed: true, submitted_at: date });
    expect(studyPlan(dash({ exams: { available: 1, in_progress: [], recent: [recent('2026-12-01T00:00:00Z')] } }), now)).toEqual([]);
    expect(studyPlan(dash({ exams: { available: 1, in_progress: [], recent: [recent('2026-11-01T00:00:00Z')] } }), now).map((s) => s.kind)).toEqual(['mock-exam']);
  });
});

describe('subjectProgress', () => {
  it('lists practised subjects first and separates subjects without questions', () => {
    const r = subjectProgress([subj('B', 10, 0, 0), subj('A', 10, 2, 5), subj('Empty', 0, 0, 0), subj('C', 30, 0, 0)]);
    expect(r.rows.map((s) => s.name)).toEqual(['A', 'C', 'B']);
    expect(r.empty.map((s) => s.name)).toEqual(['Empty']);
  });
});

describe('activitySummary', () => {
  it('totals the window', () => {
    expect(activitySummary([{ date: 'a', attempts: 4, correct: 3 }, { date: 'b', attempts: 0, correct: 0 }, { date: 'c', attempts: 6, correct: 2 }]))
      .toEqual({ answers: 10, correct: 5, activeDays: 2, days: 3 });
  });
});
