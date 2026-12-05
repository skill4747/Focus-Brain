import { runId } from './helpers';

/** Question rows used across specs. Correct answers are known so student flows can be asserted. */
export const marker = `[${runId}]`;
export const importRows = Array.from({ length: 8 }, (_, i) => ({
  subject: 'Internal Medicine',
  topic: 'Cardiology',
  stem: `${marker} Imported question ${i + 1}: which option is labelled correct in this e2e fixture?`,
  options: [`Alpha ${i + 1}`, `Beta ${i + 1}`, `Gamma ${i + 1}`, `Delta ${i + 1}`],
  correct: 'ABCD'[i % 4],
  explanation: `Fixture explanation ${i + 1}.`,
  references: i === 0 ? 'Fixture reference book | https://example.org/ref' : '',
  difficulty: ['easy', 'medium', 'hard'][i % 3],
  status: 'published',
}));

export function importCsv() {
  const head = ['Subject', 'Topic', 'Question', 'Option A', 'Option B', 'Option C', 'Option D', 'Correct Answer', 'Explanation', 'References', 'Difficulty', 'Status'];
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const good = importRows.map((r) => [r.subject, r.topic, r.stem, ...r.options, r.correct, r.explanation, r.references, r.difficulty, r.status]);
  const bad = [
    // missing correct answer
    ['Internal Medicine', 'Cardiology', `${marker} Invalid row without an answer key provided here`, 'a1', 'b1', 'c1', 'd1', '', '', '', '', 'published'],
    // unknown subject
    ['Astrology', '', `${marker} Invalid row with a subject that does not exist`, 'a2', 'b2', 'c2', 'd2', 'A', '', '', '', 'published'],
    // duplicate of the first valid row within the file
    good[0].slice(),
    // invalid answer letter
    ['Surgery', '', `${marker} Invalid row whose correct answer is out of range`, 'a3', 'b3', 'c3', 'd3', 'E', '', '', '', 'published'],
  ];
  return [head, ...good, ...bad].map((r) => r.map(esc).join(',')).join('\n');
}
