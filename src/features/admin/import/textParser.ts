/**
 * Reads MCQs written as plain text (pasted, .txt or the text of a Word file)
 * into the same table shape as a spreadsheet, so they go through the same
 * validation, duplicate check and server-side import.
 *
 * Accepted layout (one question after another):
 *
 *   1. Question text, possibly over several lines
 *   A. first option          (also "A)", "(a)", "a -")
 *   B. second option
 *   C. third option
 *   D. fourth option
 *   E. fifth option          (optional)
 *   Answer: B                (also "Ans", "Correct answer", "Key"; or mark the option with *)
 *   Explanation: …           (optional; may run over several lines/paragraphs)
 *   Topic: …  Difficulty: …  Reference: …  Subject: …  Status: …   (optional)
 *
 * Questions are separated by their numbers ("1.", "Q1", "Question 2:").
 * Without numbers, a blank line before the next question text separates them.
 */
import type { ParsedSheet } from './fileReader';
import { TEMPLATE_HEADERS } from './importModel';

export interface TextImportDefaults {
  subject: string;
  topic?: string;
  difficulty?: string;
}

const Q_START = /^\s*(?:(?:q(?:uestion)?|mcq)\s*(?:no\.?\s*)?\d+\s*[.):-]?|\d{1,4}\s*[.)]|\d{1,4}\s*-\s)\s*/i;
const OPTION = /^\s*\(?([a-e])\s*[).:-]\s*(.*)$/i;
const ANSWER = /^\s*(?:correct\s+answer|correct\s+option|answer\s+key|correct|answer|ans|key)\s*[:=-]\s*(.*)$/i;
const EXPLANATION = /^\s*(?:explanation|explanations|rationale|solution|reason)\s*[:-]\s*(.*)$/i;
const META = /^\s*(subject|topic|chapter|difficulty|level|references?|source|status)\s*[:-]\s*(.*)$/i;
const CORRECT_MARK = /^\s*\*\s*|\s*(?:\*|✓|✔|\(correct\)|\[correct\])\s*$/i;

interface Draft {
  stem: string[];
  options: string[];
  correct: string;
  explanation: string[];
  meta: Record<string, string>;
  phase: 'stem' | 'options' | 'after';
}

const empty = (): Draft => ({ stem: [], options: [], correct: '', explanation: [], meta: {}, phase: 'stem' });

function metaKey(k: string) {
  const key = k.toLowerCase();
  if (key === 'chapter') return 'topic';
  if (key === 'level') return 'difficulty';
  if (key.startsWith('reference') || key === 'source') return 'references';
  return key;
}

function hasContent(d: Draft) {
  return d.stem.some((l) => l.trim()) || d.options.length > 0;
}

/** Split text into question blocks of lines. */
function splitBlocks(lines: string[]): string[][] {
  const numbered = lines.filter((l) => Q_START.test(l) && !OPTION.test(l)).length >= 1;
  const blocks: string[][] = [];
  let cur: string[] = [];
  if (numbered) {
    // Split where the next number in sequence starts, so numbered lists inside
    // an explanation ("1. …", "2. …") are not mistaken for new questions.
    let lastNum: number | null = null;
    let started = false;
    // A numbered line also starts a question when option A follows it shortly
    // (handles gaps in the numbering).
    const optionAFollows = (i: number) => {
      for (let j = i + 1; j < Math.min(lines.length, i + 15); j++) {
        if (ANSWER.test(lines[j]) || EXPLANATION.test(lines[j]) || (Q_START.test(lines[j]) && !OPTION.test(lines[j]))) return false;
        const o = lines[j].match(OPTION);
        if (o) return o[1].toLowerCase() === 'a';
      }
      return false;
    };
    for (const [i, line] of lines.entries()) {
      const num = Q_START.test(line) && !OPTION.test(line) ? Number(line.match(/\d+/)?.[0]) : NaN;
      const isNext = !Number.isNaN(num) && (optionAFollows(i) || ((lastNum === null || num === lastNum + 1) && !cur.some((l) => EXPLANATION.test(l))));
      if (isNext && (!started || cur.some((l) => OPTION.test(l)))) {
        if (started) blocks.push(cur);
        cur = [];
        started = true;
        lastNum = num;
      }
      if (started) cur.push(line); // text before the first question (e.g. a heading) is ignored
    }
    blocks.push(cur);
    return blocks;
  }
  // No numbers: a blank line followed by a line that is not an option or a
  // labelled field starts a new question, once the current one has options.
  let blank = false;
  for (const line of lines) {
    if (!line.trim()) { blank = true; cur.push(line); continue; }
    const startsQuestion = blank && cur.some((l) => OPTION.test(l)) && cur.some((l) => ANSWER.test(l) || CORRECT_MARK.test(l))
      && !OPTION.test(line) && !ANSWER.test(line) && !EXPLANATION.test(line) && !META.test(line)
      && !cur.some((l) => EXPLANATION.test(l));
    if (startsQuestion) { blocks.push(cur); cur = []; }
    cur.push(line);
    blank = false;
  }
  blocks.push(cur);
  return blocks;
}

function parseBlock(lines: string[]): Draft {
  const d = empty();
  let last: 'stem' | 'option' | 'explanation' | 'meta' | null = null;
  let lastMeta = '';
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim()) {
      if (last === 'explanation') d.explanation.push('');
      continue;
    }
    let m: RegExpMatchArray | null;
    if (d.phase === 'stem' && !d.stem.length && Q_START.test(line) && !OPTION.test(line)) {
      d.stem.push(line.replace(Q_START, '').replace(/^question\s*[:-]\s*/i, ''));
      last = 'stem';
    } else if ((m = line.match(ANSWER))) {
      d.correct = m[1].trim();
      d.phase = 'after';
      last = null;
    } else if ((m = line.match(EXPLANATION))) {
      if (m[1].trim()) d.explanation.push(m[1].trim());
      d.phase = 'after';
      last = 'explanation';
    } else if ((m = line.match(META)) && (d.phase !== 'stem' || d.stem.length === 0)) {
      lastMeta = metaKey(m[1]);
      d.meta[lastMeta] = d.meta[lastMeta] ? `${d.meta[lastMeta]}\n${m[2].trim()}` : m[2].trim();
      last = 'meta';
    } else if (d.phase !== 'after' && (m = line.match(OPTION)) && m[1].toUpperCase() === 'ABCDE'[d.options.length]) {
      let text = m[2].trim();
      if (CORRECT_MARK.test(text) || /^\s*\*/.test(line)) {
        if (!d.correct) d.correct = m[1].toUpperCase();
        text = text.replace(CORRECT_MARK, '').trim();
      }
      d.options.push(text);
      d.phase = 'options';
      last = 'option';
    } else if (/^\s*\*\s*\(?[a-e]\s*[).:-]/i.test(line) && d.phase !== 'after') {
      // "*B. text" marks the correct option.
      const mm = line.replace(/^\s*\*\s*/, '').match(OPTION);
      if (mm && mm[1].toUpperCase() === 'ABCDE'[d.options.length]) {
        if (!d.correct) d.correct = mm[1].toUpperCase();
        d.options.push(mm[2].replace(CORRECT_MARK, '').trim());
        d.phase = 'options';
        last = 'option';
      }
    } else if (last === 'explanation' || d.phase === 'after') {
      if (last === 'meta' && lastMeta === 'references') d.meta.references += `\n${line.trim()}`;
      else { d.explanation.push(line.trim()); last = 'explanation'; }
    } else if (last === 'option') {
      d.options[d.options.length - 1] += ` ${line.trim()}`;
    } else {
      d.stem.push(line.trim().replace(/^question\s*[:-]\s*/i, ''));
      last = 'stem';
    }
  }
  return d;
}

/** Turn MCQ text into a sheet with the standard template headers. */
export function parseMcqText(text: string, defaults: TextImportDefaults): ParsedSheet {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\t/g, ' ').replace(/\u00A0/g, ' ').split('\n');
  const drafts = splitBlocks(lines).map(parseBlock).filter(hasContent);
  const col = (h: string) => TEMPLATE_HEADERS.indexOf(h);
  const rows = drafts.map((d) => {
    const row: string[] = TEMPLATE_HEADERS.map(() => '');
    row[col('Subject')] = d.meta.subject || defaults.subject;
    row[col('Topic')] = d.meta.topic || defaults.topic || '';
    row[col('Question')] = d.stem.join('\n').trim();
    ['A', 'B', 'C', 'D', 'E'].forEach((l, i) => { row[col(`Option ${l}`)] = d.options[i] ?? ''; });
    // "B) Calcium influx" → B; the import model also accepts the option text itself.
    const ans = d.correct.match(/^\(?([a-e])\)?(?:[\s.):-]|$)/i);
    row[col('Correct Answer')] = ans ? ans[1].toUpperCase() : d.correct;
    row[col('Explanation')] = d.explanation.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    row[col('References')] = (d.meta.references ?? '').split('\n').map((s) => s.trim()).filter(Boolean).join(' | ');
    row[col('Difficulty')] = d.meta.difficulty || defaults.difficulty || '';
    row[col('Status')] = d.meta.status ?? '';
    return row;
  });
  return { headers: [...TEMPLATE_HEADERS], rows };
}

export const TEXT_EXAMPLE = `1. Which ionic current is chiefly responsible for the plateau phase of the ventricular action potential?
A. Fast sodium influx
B. Calcium influx through L-type channels
C. Potassium efflux through inward rectifier channels
D. Chloride influx
Answer: B
Explanation: Slow inward Ca2+ current through L-type channels balances outward K+ current during phase 2.
Topic: Cardiovascular Physiology
Difficulty: medium

2. Next question text…
A. …
B. …
C. …
D. …
E. … (optional fifth option)
Answer: E`;

/** Plain text of a Word (.docx) file: one line per paragraph. */
export async function readDocxText(file: File): Promise<string> {
  const { default: mammoth } = await import('mammoth/mammoth.browser');
  const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  // Mammoth ends every paragraph with a blank line; keep one line per paragraph
  // and a blank line only where the document had an empty paragraph.
  return value.replace(/\n\n/g, '\n');
}
