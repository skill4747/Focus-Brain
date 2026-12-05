import type { OptionLabel } from '@/types/database';
import type { ExamAttemptQuestion } from '@/types/domain';

export interface AnswerState {
  selected: OptionLabel | null;
  flagged: boolean;
}

export type AnswerMap = Record<string, AnswerState>;

export function initialAnswers(questions: ExamAttemptQuestion[]): AnswerMap {
  const map: AnswerMap = {};
  for (const q of questions) map[q.question_id] = { selected: q.selected_option, flagged: q.is_flagged };
  return map;
}

export function summarise(questions: ExamAttemptQuestion[], answers: AnswerMap) {
  let answered = 0;
  let flagged = 0;
  for (const q of questions) {
    const a = answers[q.question_id];
    if (a?.selected) answered++;
    if (a?.flagged) flagged++;
  }
  return { total: questions.length, answered, unanswered: questions.length - answered, flagged };
}

/** Remaining milliseconds, corrected for the difference between client and server clocks. */
export function remainingMs(expiresAt: string, clockOffsetMs: number, now = Date.now()) {
  return new Date(expiresAt).getTime() - (now + clockOffsetMs);
}

export function toSubmissionPayload(answers: AnswerMap) {
  return Object.entries(answers).map(([question_id, a]) => ({ question_id, selected_option: a.selected, is_flagged: a.flagged }));
}
