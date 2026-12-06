/**
 * Bulk question import: column mapping, normalisation and client-side
 * validation. The database repeats every check (admin_import_questions), so
 * this layer exists to give immediate, row-level feedback in the preview.
 */
import type { ImportedRow, ImportError, ImportRowPayload } from '@/types/domain';

export type ImportField =
  | 'subject' | 'topic' | 'stem' | 'option_a' | 'option_b' | 'option_c' | 'option_d' | 'option_e'
  | 'correct' | 'explanation' | 'references' | 'difficulty' | 'status';

export interface FieldDef {
  key: ImportField;
  label: string;
  required: boolean;
  aliases: string[];
  hint?: string;
}

export const IMPORT_FIELDS: FieldDef[] = [
  { key: 'subject', label: 'Subject', required: true, aliases: ['subject', 'subject name', 'discipline'] },
  { key: 'topic', label: 'Topic', required: false, aliases: ['topic', 'topic name', 'chapter', 'subtopic'] },
  { key: 'stem', label: 'Question', required: true, aliases: ['question', 'question text', 'stem', 'mcq', 'question stem'] },
  { key: 'option_a', label: 'Option A', required: true, aliases: ['option a', 'a', 'opt a', 'choice a', 'option 1', 'optiona'] },
  { key: 'option_b', label: 'Option B', required: true, aliases: ['option b', 'b', 'opt b', 'choice b', 'option 2', 'optionb'] },
  { key: 'option_c', label: 'Option C', required: true, aliases: ['option c', 'c', 'opt c', 'choice c', 'option 3', 'optionc'] },
  { key: 'option_d', label: 'Option D', required: true, aliases: ['option d', 'd', 'opt d', 'choice d', 'option 4', 'optiond'] },
  { key: 'option_e', label: 'Option E', required: false, aliases: ['option e', 'e', 'opt e', 'choice e', 'option 5', 'optione'], hint: 'Optional fifth choice' },
  { key: 'correct', label: 'Correct answer', required: true, aliases: ['correct answer', 'correct', 'answer', 'key', 'correct option', 'answer key'], hint: 'A–D, or E when option E is given' },
  { key: 'explanation', label: 'Explanation', required: false, aliases: ['explanation', 'rationale', 'solution', 'explanations'] },
  { key: 'references', label: 'References', required: false, aliases: ['references', 'reference', 'source', 'sources', 'citation'], hint: 'Separate multiple with | or new lines' },
  { key: 'difficulty', label: 'Difficulty', required: false, aliases: ['difficulty', 'level', 'difficulty level'], hint: 'easy, medium or hard' },
  { key: 'status', label: 'Status', required: false, aliases: ['status', 'publication status', 'publish'], hint: 'draft or published' },
];

export type ColumnMapping = Partial<Record<ImportField, number>>;

export const MAX_IMPORT_ROWS = 2000;

const normaliseHeader = (h: string) => h.toLowerCase().replace(/[_\-.:()]/g, ' ').replace(/\s+/g, ' ').trim();

/** Guess a mapping from file headers to fields using known aliases. */
export function autoMap(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const used = new Set<number>();
  const norm = headers.map(normaliseHeader);
  for (const field of IMPORT_FIELDS) {
    const idx = norm.findIndex((h, i) => !used.has(i) && field.aliases.includes(h));
    if (idx >= 0) {
      mapping[field.key] = idx;
      used.add(idx);
    }
  }
  return mapping;
}

export function missingRequired(mapping: ColumnMapping): FieldDef[] {
  return IMPORT_FIELDS.filter((f) => f.required && mapping[f.key] === undefined);
}

export function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).replace(/\r\n?/g, '\n').trim();
}

export function stemFingerprint(stem: string) {
  return stem.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Normalise a "correct answer" cell into A–E. Accepts letters ("b", "B)",
 * "Option C"), 1–5, or the exact text of one of the options.
 */
export function normaliseCorrect(raw: string, options: string[]): string {
  const v = raw.trim();
  if (!v) return '';
  const letter = v.match(/^(?:option\s*)?\(?([a-eA-E])\)?[.):]?$/i);
  if (letter) return letter[1].toUpperCase();
  if (/^[1-5]$/.test(v)) return 'ABCDE'[Number(v) - 1];
  const idx = options.findIndex((o) => o && o.trim().toLowerCase() === v.toLowerCase());
  if (idx >= 0) return 'ABCDE'[idx];
  return v.toUpperCase();
}

/** Spreadsheet row number for data row `i` (header occupies row 1). */
export const rowNumber = (i: number) => i + 2;

/** `firstRow` is the number shown for the first data row (2 in a spreadsheet, 1 for numbered text). */
export function buildRows(dataRows: unknown[][], mapping: ColumnMapping, firstRow = 2): ImportRowPayload[] {
  const get = (row: unknown[], field: ImportField) => {
    const idx = mapping[field];
    return idx === undefined ? '' : cellToString(row[idx]);
  };
  return dataRows.map((r, i) => {
    const options = [get(r, 'option_a'), get(r, 'option_b'), get(r, 'option_c'), get(r, 'option_d'), get(r, 'option_e')];
    return {
      row: firstRow === 2 ? rowNumber(i) : firstRow + i,
      subject: get(r, 'subject'),
      topic: get(r, 'topic'),
      stem: get(r, 'stem'),
      option_a: options[0],
      option_b: options[1],
      option_c: options[2],
      option_d: options[3],
      option_e: options[4],
      correct: normaliseCorrect(get(r, 'correct'), options),
      explanation: get(r, 'explanation'),
      references: get(r, 'references'),
      difficulty: get(r, 'difficulty').toLowerCase(),
      status: get(r, 'status').toLowerCase(),
    };
  });
}

/** Rows whose every mapped cell is empty are spreadsheet padding, not data. */
export function isBlankRow(row: unknown[]) {
  return row.every((c) => cellToString(c) === '');
}

export interface ValidatedRow {
  data: ImportRowPayload;
  errors: ImportError[];
}

export function validateRows(
  rows: ImportRowPayload[],
  ctx: { subjects: { name: string; slug: string; topics: string[] }[]; createMissingTopics: boolean; existingDuplicates?: Set<number> },
): ValidatedRow[] {
  const seen = new Map<string, number>();
  const subjectsByKey = new Map<string, { topics: Set<string> }>();
  for (const s of ctx.subjects) {
    const entry = { topics: new Set(s.topics.map((t) => t.trim().toLowerCase())) };
    subjectsByKey.set(s.name.trim().toLowerCase(), entry);
    subjectsByKey.set(s.slug, entry);
  }

  return rows.map((r, i) => {
    const errors: ImportError[] = [];
    const add = (field: string, message: string) => errors.push({ row: r.row, field, message });

    const subject = subjectsByKey.get(r.subject.trim().toLowerCase());
    if (!r.subject) add('subject', 'Subject is required.');
    else if (!subject) add('subject', `Subject "${r.subject}" does not exist.`);

    if (r.topic && subject && !subject.topics.has(r.topic.trim().toLowerCase()) && !ctx.createMissingTopics) {
      add('topic', `Topic "${r.topic}" does not exist in "${r.subject}".`);
    }

    if (r.stem.length < 10 || r.stem.length > 5000) add('question', 'Question text is required (10–5000 characters).');
    else {
      const fp = stemFingerprint(r.stem);
      const first = seen.get(fp);
      if (first !== undefined) add('question', `Duplicate of row ${first} in this file.`);
      else seen.set(fp, r.row);
      if (ctx.existingDuplicates?.has(i)) add('question', 'An identical question already exists in the question bank.');
    }

    const hasE = !!r.option_e?.trim();
    const opts = [r.option_a, r.option_b, r.option_c, r.option_d, ...(hasE ? [r.option_e ?? ''] : [])];
    opts.forEach((o, idx) => {
      if (!o || o.length > 1000) add(`option_${'abcde'[idx]}`, `Option ${'ABCDE'[idx]} is required (max 1000 characters).`);
    });
    if (new Set(opts.map((o) => o.trim().toLowerCase())).size < opts.length && opts.every(Boolean)) add('options', 'All options must be different.');

    const labels = hasE ? ['A', 'B', 'C', 'D', 'E'] : ['A', 'B', 'C', 'D'];
    if (!labels.includes(r.correct)) {
      add('correct', !r.correct ? 'Correct answer is required.'
        : r.correct === 'E' ? 'The answer is E but option E is empty.'
        : `"${r.correct}" is not a valid answer — use ${hasE ? 'A, B, C, D or E' : 'A, B, C or D'}.`);
    }
    if (r.difficulty && !['easy', 'medium', 'hard'].includes(r.difficulty)) add('difficulty', 'Difficulty must be easy, medium or hard.');
    if (r.status && !['draft', 'published'].includes(r.status)) add('status', 'Status must be draft or published.');
    if (r.explanation.length > 10000) add('explanation', 'Explanation is too long (max 10000 characters).');

    return { data: r, errors };
  });
}

export const TEMPLATE_HEADERS = ['Subject', 'Topic', 'Question', 'Option A', 'Option B', 'Option C', 'Option D', 'Option E', 'Correct Answer', 'Explanation', 'References', 'Difficulty', 'Status'];

export const TEMPLATE_EXAMPLE = [
  'Physiology',
  'Cardiovascular Physiology',
  'Which ionic current is chiefly responsible for the plateau phase (phase 2) of the ventricular myocyte action potential?',
  'Fast sodium influx',
  'Calcium influx through L-type channels',
  'Potassium efflux through inward rectifier channels',
  'Chloride influx',
  '',
  'B',
  'Why B is correct:\nDuring phase 2, slow inward Ca2+ current through L-type channels balances outward K+ current, sustaining the plateau.\n\nWhy the other options are incorrect:\nA. Fast Na+ influx produces the rapid upstroke of phase 0.\nC. The inward-rectifier K+ current chiefly maintains the resting potential (phase 4).\nD. Chloride currents play only a minor role in ventricular myocytes, mainly in early repolarisation (phase 1); they do not sustain the plateau.\n\nKey concept:\n- The plateau prolongs the refractory period and prevents tetanic contraction of cardiac muscle.',
  'Standard physiology textbook — cardiac electrophysiology chapter',
  'medium',
  'draft',
];

function csvEscape(value: string) {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function templateCsv() {
  return [TEMPLATE_HEADERS, TEMPLATE_EXAMPLE].map((r) => r.map(csvEscape).join(',')).join('\r\n');
}

/** One CSV covering every row of an import: what was imported (with the new question ID) and what was rejected and why. */
export function importReportCsv(imported: ImportedRow[], errors: ImportError[]) {
  const rows: { row: number; cells: string[] }[] = [
    ...imported.map((r) => ({ row: r.row, cells: [String(r.row), 'Imported', r.question_id, '', r.stem] })),
    ...errors.map((e) => ({ row: e.row, cells: [String(e.row), 'Rejected', '', e.field, e.message] })),
  ].sort((a, b) => a.row - b.row);
  return [['Row', 'Outcome', 'Question ID', 'Field', 'Details'], ...rows.map((r) => r.cells)].map((r) => r.map(csvEscape).join(',')).join('\r\n');
}

export function errorsToCsv(errors: ImportError[]) {
  return [['Row', 'Field', 'Error'], ...errors.map((e) => [String(e.row), e.field, e.message])].map((r) => r.map(csvEscape).join(',')).join('\r\n');
}

export interface ExportSource {
  id: string;
  stem: string;
  status: string;
  difficulty: string | null;
  subject: { name: string } | null;
  topic: { name: string } | null;
  question_options: { label: string; body: string }[];
  question_keys: { correct_option: string; explanation: string } | { correct_option: string; explanation: string }[] | null;
  question_references: { citation: string; url: string | null; sort_order: number }[];
}

export const EXPORT_HEADERS = [...TEMPLATE_HEADERS, 'Question ID'];

/** Questions as rows in the import template layout, so an export can be edited and imported again. */
export function exportRows(questions: ExportSource[]): string[][] {
  return questions.map((q) => {
    const key = Array.isArray(q.question_keys) ? q.question_keys[0] : q.question_keys;
    const opt = (l: string) => q.question_options.find((o) => o.label === l)?.body ?? '';
    const refs = [...q.question_references].sort((a, b) => a.sort_order - b.sort_order)
      .map((r) => (r.url ? `${r.citation} (${r.url})` : r.citation)).join(' | ');
    return [
      q.subject?.name ?? '', q.topic?.name ?? '', q.stem, opt('A'), opt('B'), opt('C'), opt('D'), opt('E'),
      key?.correct_option ?? '', key?.explanation ?? '', refs, q.difficulty ?? '', q.status, q.id,
    ];
  });
}

export function rowsToCsv(header: string[], rows: string[][]) {
  return [header, ...rows].map((r) => r.map(csvEscape).join(',')).join('\r\n');
}
