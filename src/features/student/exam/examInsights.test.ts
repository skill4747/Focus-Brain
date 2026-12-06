import { describe, expect, it } from 'vitest';
import type { ExamResult, ExamTopicResult } from '@/types/domain';
import { formatPace, passMarkGap, revisionPlan, topicInsight } from './examInsights';

function topic(name: string, total: number, correct: number, subject = 's1'): ExamTopicResult {
  return { id: `t-${name}`, name, subject_id: subject, subject_name: subject.toUpperCase(), total, correct, incorrect: total - correct, unanswered: 0, accuracy: Math.round((1000 * correct) / total) / 10 };
}

function result(over: { total?: number; correct?: number; unanswered?: number; passed?: boolean; allowReview?: boolean; topics?: ExamTopicResult[]; subjects?: ExamResult['subjects'] } = {}): ExamResult {
  const total = over.total ?? 20;
  const correct = over.correct ?? 12;
  const unanswered = over.unanswered ?? 0;
  return {
    attempt: {
      id: 'a', attempt_number: 1, started_at: '', submitted_at: '', submission_type: 'manual', total_questions: total,
      answered_count: total - unanswered, correct_count: correct, incorrect_count: total - unanswered - correct, unanswered_count: unanswered,
      score_percent: (100 * correct) / total, passed: over.passed ?? false, duration_seconds: 600,
    },
    exam: { id: 'e', title: 'T', pass_percent: 60, allow_review: over.allowReview ?? true, show_explanations: true, duration_minutes: 20 },
    subjects: over.subjects ?? [{ id: 's1', name: 'S1', total, correct, incorrect: total - correct - unanswered, unanswered, accuracy: (100 * correct) / total }],
    topics: over.topics ?? [],
  };
}

describe('topicInsight', () => {
  it('refuses to judge topics on very short exams', () => {
    expect(topicInsight(result({ total: 4, correct: 1, topics: [topic('a', 4, 1)] })).state).toBe('too-few-questions');
  });
  it('reports when questions have no topics', () => {
    expect(topicInsight(result({ topics: [] })).state).toBe('no-topics');
  });
  it('needs two questions before calling a topic weak, but lists single misses separately', () => {
    const r = topicInsight(result({ topics: [topic('strong', 5, 5), topic('weak', 4, 1), topic('single', 1, 0)] }));
    expect(r.state).toBe('weak');
    if (r.state !== 'weak') return;
    expect(r.weak.map((t) => t.name)).toEqual(['weak']);
    expect(r.alsoMissed.map((t) => t.name)).toEqual(['single']);
  });
  it('says so when every topic is at or above the threshold', () => {
    expect(topicInsight(result({ topics: [topic('a', 3, 3), topic('b', 10, 7)] })).state).toBe('none-weak');
  });
});

describe('revisionPlan', () => {
  it('starts with reviewing missed questions, then the weakest topics, then pacing', () => {
    const plan = revisionPlan(result({ unanswered: 2, topics: [topic('x', 4, 1), topic('y', 3, 2)] }));
    expect(plan.map((p) => p.kind)).toEqual(['review-missed', 'practise-topic', 'practise-topic', 'pacing']);
    expect(plan[0]).toEqual({ kind: 'review-missed', count: 8 });
    expect(plan[3]).toEqual({ kind: 'pacing', unanswered: 2, secondsPerQuestion: 60 });
  });
  it('skips the review step when the exam does not allow review', () => {
    expect(revisionPlan(result({ allowReview: false })).some((p) => p.kind === 'review-missed')).toBe(false);
  });
  it('suggests a weak subject that no weak topic already covers', () => {
    const subjects = [
      { id: 's1', name: 'S1', total: 10, correct: 9, incorrect: 1, unanswered: 0, accuracy: 90 },
      { id: 's2', name: 'S2', total: 10, correct: 3, incorrect: 7, unanswered: 0, accuracy: 30 },
    ];
    const plan = revisionPlan(result({ subjects, correct: 12 }));
    expect(plan.find((p) => p.kind === 'practise-subject')).toMatchObject({ subject: { id: 's2' } });
  });
  it('points a clean pass to the next exam', () => {
    expect(revisionPlan(result({ correct: 20, passed: true }))).toEqual([{ kind: 'next-exam' }]);
  });
});

describe('formatPace', () => {
  it('reads naturally', () => {
    expect(formatPace(45)).toBe('45 seconds');
    expect(formatPace(60)).toBe('1 minute');
    expect(formatPace(72)).toBe('1 min 12 s');
  });
});

describe('passMarkGap', () => {
  it('describes the distance to the pass mark', () => {
    expect(passMarkGap(72, 60)).toBe('12 points above the pass mark');
    expect(passMarkGap(59, 60)).toBe('1 point below the pass mark');
    expect(passMarkGap(60, 60)).toBe('exactly at the pass mark');
  });
});
