import { describe, expect, it } from 'vitest';
import type { ExamAttemptQuestion } from '@/types/domain';
import { initialAnswers, remainingMs, summarise, toSubmissionPayload } from './examState';

const q = (id: string, selected: ExamAttemptQuestion['selected_option'], flagged = false) =>
  ({ question_id: id, selected_option: selected, is_flagged: flagged }) as ExamAttemptQuestion;

describe('exam state', () => {
  const questions = [q('a', 'A'), q('b', null, true), q('c', 'D', true)];
  it('restores saved answers and flags', () => {
    expect(initialAnswers(questions)).toEqual({ a: { selected: 'A', flagged: false }, b: { selected: null, flagged: true }, c: { selected: 'D', flagged: true } });
  });
  it('summarises progress', () => {
    expect(summarise(questions, initialAnswers(questions))).toEqual({ total: 3, answered: 2, unanswered: 1, flagged: 2 });
  });
  it('corrects the countdown for clock skew', () => {
    const now = Date.parse('2026-12-05T10:00:00Z');
    expect(remainingMs('2026-12-05T10:10:00Z', 0, now)).toBe(600_000);
    // Client clock 30 s behind the server: 30 s less remaining than the naive value.
    expect(remainingMs('2026-12-05T10:10:00Z', 30_000, now)).toBe(570_000);
  });
  it('builds the submission payload', () => {
    expect(toSubmissionPayload({ a: { selected: 'B', flagged: false } })).toEqual([{ question_id: 'a', selected_option: 'B', is_flagged: false }]);
  });
});
