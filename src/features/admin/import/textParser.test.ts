import { describe, expect, it } from 'vitest';
import { TEMPLATE_HEADERS } from './importModel';
import { parseMcqText, TEXT_EXAMPLE } from './textParser';

const col = (h: string) => TEMPLATE_HEADERS.indexOf(h);
const parse = (t: string) => parseMcqText(t, { subject: 'Physiology' }).rows as string[][];

describe('parseMcqText', () => {
  it('reads numbered questions with answer, explanation and fields', () => {
    const rows = parse(TEXT_EXAMPLE);
    expect(rows).toHaveLength(2);
    const [r] = rows;
    expect(r[col('Subject')]).toBe('Physiology');
    expect(r[col('Question')]).toMatch(/^Which ionic current/);
    expect(r[col('Option B')]).toBe('Calcium influx through L-type channels');
    expect(r[col('Option E')]).toBe('');
    expect(r[col('Correct Answer')]).toBe('B');
    expect(r[col('Explanation')]).toMatch(/^Slow inward/);
    expect(r[col('Topic')]).toBe('Cardiovascular Physiology');
    expect(r[col('Difficulty')]).toBe('medium');
    expect(rows[1][col('Correct Answer')]).toBe('E');
    expect(rows[1][col('Option E')]).toMatch(/fifth option/);
  });

  it('accepts other option styles, a starred answer and ignores a heading', () => {
    const rows = parse(`Cardiology MCQs\n\nQ1) First question text here?\n(a) one\n(b) two\n*(c) three\n(d) four\n\nQ2) Second question text here?\na) uno\nb) dos *\nc) tres\nd) cuatro\ne) cinco`);
    expect(rows).toHaveLength(2);
    expect(rows[0][col('Question')]).toBe('First question text here?');
    expect(rows[0][col('Correct Answer')]).toBe('C');
    expect(rows[0][col('Option C')]).toBe('three');
    expect(rows[1][col('Correct Answer')]).toBe('B');
    expect(rows[1][col('Option B')]).toBe('dos');
    expect(rows[1][col('Option E')]).toBe('cinco');
  });

  it('keeps numbered lists inside explanations and multi-line stems', () => {
    const rows = parse(`1. A 45-year-old man presents with chest pain.\nWhat is the next step?\nA. ECG\nB. CT\nC. MRI\nD. X-ray\nAns: A) ECG\nExplanation: Reasons:\n1. Fast\n2. Cheap\n\n2. Second question stem here?\nA. w\nB. x\nC. y\nD. z\nCorrect answer: d`);
    expect(rows).toHaveLength(2);
    expect(rows[0][col('Question')]).toBe('A 45-year-old man presents with chest pain.\nWhat is the next step?');
    expect(rows[0][col('Correct Answer')]).toBe('A');
    expect(rows[0][col('Explanation')]).toBe('Reasons:\n1. Fast\n2. Cheap');
    expect(rows[1][col('Correct Answer')]).toBe('D');
  });

  it('splits unnumbered questions on blank lines', () => {
    const rows = parse(`What is first?\nA. a1\nB. b1\nC. c1\nD. d1\nAnswer: A\n\nWhat is second?\nA. a2\nB. b2\nC. c2\nD. d2\nAnswer: C\nSubject: Anatomy`);
    expect(rows.map((r) => r[col('Question')])).toEqual(['What is first?', 'What is second?']);
    expect(rows[1][col('Subject')]).toBe('Anatomy');
  });
});
