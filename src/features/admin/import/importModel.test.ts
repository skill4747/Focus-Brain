import { describe, expect, it } from 'vitest';
import { autoMap, buildRows, errorsToCsv, isBlankRow, missingRequired, normaliseCorrect, templateCsv, TEMPLATE_HEADERS, validateRows } from './importModel';

const subjects = [{ name: 'Internal Medicine', slug: 'internal-medicine', topics: ['Cardiology', 'Nephrology'] }];
const headers = TEMPLATE_HEADERS;
const good = ['Internal Medicine', 'Cardiology', 'Which drug is first-line for X in adults?', 'Alpha', 'Beta', 'Gamma', 'Delta', '', 'b', 'Because.', '', 'Medium', 'Draft'];

describe('autoMap', () => {
  it('maps the template headers completely', () => {
    const m = autoMap(headers);
    expect(missingRequired(m)).toEqual([]);
    expect(m.stem).toBe(2);
    expect(m.option_e).toBe(7);
    expect(m.correct).toBe(8);
  });
  it('recognises common aliases regardless of case and punctuation', () => {
    const m = autoMap(['SUBJECT', 'question_text', 'option-a', 'Option B', 'option c', 'Option D', 'Answer']);
    expect(m.subject).toBe(0);
    expect(m.stem).toBe(1);
    expect(missingRequired(m).map((f) => f.key)).toEqual([]);
  });
  it('reports missing required fields', () => {
    expect(missingRequired(autoMap(['Subject'])).length).toBeGreaterThan(0);
  });
});

describe('normaliseCorrect', () => {
  it.each([['b', 'B'], ['B)', 'B'], ['Option C', 'C'], ['(d)', 'D'], ['1', 'A'], ['Gamma', 'C'], ['', '']])('%s -> %s', (input, out) => {
    expect(normaliseCorrect(input, ['Alpha', 'Beta', 'Gamma', 'Delta'])).toBe(out);
  });
  it('leaves unrecognised values for validation to reject', () => {
    expect(normaliseCorrect('F', ['a', 'b', 'c', 'd'])).toBe('F');
  });
  it('understands a fifth option', () => {
    expect(normaliseCorrect('5', ['a', 'b', 'c', 'd', 'e'])).toBe('E');
    expect(normaliseCorrect('Epsilon', ['a', 'b', 'c', 'd', 'Epsilon'])).toBe('E');
    expect(normaliseCorrect('e)', ['a', 'b', 'c', 'd'])).toBe('E');
  });
});

describe('buildRows + validateRows', () => {
  const mapping = autoMap(headers);
  it('accepts a valid row and numbers rows from 2', () => {
    const rows = buildRows([good], mapping);
    expect(rows[0].row).toBe(2);
    expect(rows[0].correct).toBe('B');
    expect(rows[0].difficulty).toBe('medium');
    const [v] = validateRows(rows, { subjects, createMissingTopics: false });
    expect(v.errors).toEqual([]);
  });
  it('reports every problem in a row instead of dropping it', () => {
    const bad = ['Surgery', 'X', 'short', '', 'B', 'C', 'D', '', 'Z', '', '', 'extreme', 'live'];
    const [v] = validateRows(buildRows([bad], mapping), { subjects, createMissingTopics: false });
    const fields = v.errors.map((e) => e.field);
    expect(fields).toEqual(expect.arrayContaining(['subject', 'question', 'option_a', 'correct', 'difficulty', 'status']));
  });
  it('detects duplicates within the file and against the bank', () => {
    const rows = buildRows([good, [...good]], mapping);
    const v = validateRows(rows, { subjects, createMissingTopics: false, existingDuplicates: new Set([0]) });
    expect(v[0].errors.some((e) => /already exists/.test(e.message))).toBe(true);
    expect(v[1].errors.some((e) => /Duplicate of row 2/.test(e.message))).toBe(true);
  });
  it('rejects unknown topics unless topic creation is enabled', () => {
    const row = [...good];
    row[1] = 'Haematology';
    expect(validateRows(buildRows([row], mapping), { subjects, createMissingTopics: false })[0].errors[0].field).toBe('topic');
    expect(validateRows(buildRows([row], mapping), { subjects, createMissingTopics: true })[0].errors).toEqual([]);
  });
  it('accepts an optional fifth option and rejects E when it is empty', () => {
    const five = [...good];
    five[7] = 'Epsilon';
    five[8] = 'E';
    expect(validateRows(buildRows([five], mapping), { subjects, createMissingTopics: false })[0].errors).toEqual([]);
    const missing = [...good];
    missing[8] = 'E';
    expect(validateRows(buildRows([missing], mapping), { subjects, createMissingTopics: false })[0].errors.map((e) => e.message)).toEqual(['The answer is E but option E is empty.']);
  });
  it('rejects identical options', () => {
    const row = [...good];
    row[4] = 'alpha';
    expect(validateRows(buildRows([row], mapping), { subjects, createMissingTopics: false })[0].errors.map((e) => e.field)).toContain('options');
  });
});

describe('helpers', () => {
  it('identifies blank padding rows', () => {
    expect(isBlankRow(['', null, undefined, '  '])).toBe(true);
    expect(isBlankRow(['', 'x'])).toBe(false);
  });
  it('produces a template whose first line is the header row', () => {
    expect(templateCsv().split(/\r?\n/)[0]).toContain('Subject');
  });
  it('escapes error report cells', () => {
    const csv = errorsToCsv([{ row: 3, field: 'question', message: 'Has "quotes", commas' }]);
    expect(csv).toContain('"Has ""quotes"", commas"');
  });
});

describe('importReportCsv', () => {
  it('lists imported and rejected rows in spreadsheet order', async () => {
    const { importReportCsv } = await import('./importModel');
    const csv = importReportCsv(
      [{ row: 2, question_id: 'q-1', stem: 'First' }, { row: 4, question_id: 'q-2', stem: 'Third' }],
      [{ row: 3, field: 'correct', message: 'Correct answer is required.' }],
    ).split('\r\n');
    expect(csv[0]).toBe('Row,Outcome,Question ID,Field,Details');
    expect(csv.slice(1).map((l) => l.split(',')[1])).toEqual(['Imported', 'Rejected', 'Imported']);
    expect(csv[1]).toContain('q-1');
  });
});

describe('exportRows', () => {
  it('writes questions in the template layout, re-readable by the import', async () => {
    const { exportRows, EXPORT_HEADERS, autoMap: map, buildRows: build } = await import('./importModel');
    const rows = exportRows([{
      id: 'q1', stem: 'Which nerve supplies the deltoid muscle?', status: 'published', difficulty: 'easy',
      subject: { name: 'Anatomy' }, topic: null,
      question_options: [{ label: 'B', body: 'Radial' }, { label: 'A', body: 'Axillary' }, { label: 'C', body: 'Ulnar' }, { label: 'D', body: 'Median' }],
      question_keys: [{ correct_option: 'A', explanation: 'Axillary nerve (C5, C6).' }],
      question_references: [{ citation: 'Ref two', url: null, sort_order: 2 }, { citation: 'Ref one', url: 'https://example.org', sort_order: 1 }],
    }]);
    expect(rows[0]).toHaveLength(EXPORT_HEADERS.length);
    const [back] = build(rows, map(EXPORT_HEADERS));
    expect(back).toMatchObject({ subject: 'Anatomy', option_a: 'Axillary', option_b: 'Radial', correct: 'A', difficulty: 'easy', status: 'published' });
    expect(back.references).toBe('Ref one (https://example.org) | Ref two');
  });
});
