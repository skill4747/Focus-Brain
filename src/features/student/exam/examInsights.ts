/**
 * Turns an exam result into study guidance. Pure functions, so every rule is
 * unit-tested and nothing is shown that the data cannot support.
 */
import type { ExamResult, ExamTopicResult } from '@/types/domain';

/** Below this many questions, topic-level conclusions are not meaningful. */
export const MIN_QUESTIONS_FOR_TOPICS = 5;
/** A topic needs at least this many questions to be called "weak". */
export const MIN_TOPIC_QUESTIONS = 2;
export const WEAK_ACCURACY = 70;

export type TopicInsight =
  | { state: 'too-few-questions' }
  | { state: 'no-topics' }
  | { state: 'none-weak'; topics: ExamTopicResult[] }
  | { state: 'weak'; weak: ExamTopicResult[]; alsoMissed: ExamTopicResult[] };

export function topicInsight(result: Pick<ExamResult, 'attempt' | 'topics'>): TopicInsight {
  if (result.attempt.total_questions < MIN_QUESTIONS_FOR_TOPICS) return { state: 'too-few-questions' };
  const topics = result.topics ?? [];
  if (!topics.length) return { state: 'no-topics' };
  const byAccuracy = [...topics].sort((a, b) => a.accuracy - b.accuracy || b.total - a.total || a.name.localeCompare(b.name));
  const weak = byAccuracy.filter((t) => t.total >= MIN_TOPIC_QUESTIONS && t.accuracy < WEAK_ACCURACY);
  // Single-question topics that were missed: worth a look, but not "weak" on one data point.
  const alsoMissed = byAccuracy.filter((t) => t.total < MIN_TOPIC_QUESTIONS && t.correct < t.total);
  if (!weak.length && !alsoMissed.length) return { state: 'none-weak', topics: byAccuracy };
  return { state: 'weak', weak, alsoMissed };
}

export type RevisionAction =
  | { kind: 'review-missed'; count: number }
  | { kind: 'practise-topic'; topic: ExamTopicResult }
  | { kind: 'practise-subject'; subject: ExamResult['subjects'][number] }
  | { kind: 'pacing'; unanswered: number; secondsPerQuestion: number }
  | { kind: 'next-exam' };

/** Ordered, de-duplicated revision steps (at most five). */
export function revisionPlan(result: ExamResult): RevisionAction[] {
  const { attempt: a, exam, subjects } = result;
  const plan: RevisionAction[] = [];
  const missed = a.incorrect_count + a.unanswered_count;
  if (missed > 0 && exam.allow_review) plan.push({ kind: 'review-missed', count: missed });

  const insight = topicInsight(result);
  const weakTopics = insight.state === 'weak' ? insight.weak.slice(0, 3) : [];
  weakTopics.forEach((topic) => plan.push({ kind: 'practise-topic', topic }));

  // A subject below the pass mark that no weak topic already covers.
  const covered = new Set(weakTopics.map((t) => t.subject_id));
  const weakSubject = [...subjects]
    .filter((s) => s.total >= MIN_TOPIC_QUESTIONS && s.accuracy < exam.pass_percent && !covered.has(s.id))
    .sort((x, y) => x.accuracy - y.accuracy)[0];
  if (weakSubject && subjects.length > 1) plan.push({ kind: 'practise-subject', subject: weakSubject });

  if (a.unanswered_count > 0 && a.total_questions > 0) {
    plan.push({ kind: 'pacing', unanswered: a.unanswered_count, secondsPerQuestion: Math.floor((exam.duration_minutes * 60) / a.total_questions) });
  }
  if (!plan.length || (a.passed && plan.every((p) => p.kind === 'review-missed'))) plan.push({ kind: 'next-exam' });
  return plan.slice(0, 5);
}

/** 45 → "45 seconds", 60 → "1 minute", 72 → "1 min 12 s". */
export function formatPace(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return `${s} seconds`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `${m} min ${r} s` : `${m} minute${m === 1 ? '' : 's'}`;
}

/** "12 points above the pass mark" / "3 points below" / "exactly at". */
export function passMarkGap(score: number, passPercent: number) {
  const diff = Math.round((score - passPercent) * 10) / 10;
  if (diff === 0) return 'exactly at the pass mark';
  return `${Math.abs(diff)} point${Math.abs(diff) === 1 ? '' : 's'} ${diff > 0 ? 'above' : 'below'} the pass mark`;
}
