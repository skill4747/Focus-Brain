import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import JSZip from 'jszip';
import readXlsxFile from 'read-excel-file/node';
import { login, runId, sql, state } from '../helpers';

/**
 * Admin tools: MCQ import from pasted text and from a Word file, bulk edit of
 * subject/difficulty, export to Excel, and duplicating a question.
 * The questions are clearly marked test content, not medical teaching material.
 */
test.describe.configure({ mode: 'serial' });
test.beforeAll(() => {
  sql(`update public.user_roles set role = 'content_manager' where user_id = '${state().manager.id}' and role = 'student'`);
});

const stamp = `TOOLS-${runId}`;
const pasted = `Practice set heading (ignored)

1. ${stamp} pasted question one: which option is listed first?
A. First listed
B. Second listed
C. Third listed
D. Fourth listed
Answer: A
Explanation: It is the first option.

2) ${stamp} pasted question two: which option is the fifth?
(a) one
(b) two
(c) three
(d) four
*(e) five
Difficulty: easy`;

async function openImport(page: Page, tab: 'Paste text' | 'Word / text file') {
  await login(page, state().manager.email);
  await page.goto('/admin/import');
  await page.getByRole('tab', { name: tab }).click();
  await page.getByLabel(/^Subject/).selectOption({ label: 'Internal Medicine' });
}

async function importValidRows(page: Page, n: number) {
  await page.getByRole('button', { name: `Import ${n} question${n === 1 ? '' : 's'}` }).click();
  await expect(page.getByText('Import complete')).toBeVisible();
}

test('import MCQs from pasted text', async ({ page }) => {
  await openImport(page, 'Paste text');
  await page.getByLabel(/^Questions/).fill(pasted);
  await page.getByRole('button', { name: 'Read questions' }).click();
  await importValidRows(page, 2);

  expect(sql(`select count(*) from public.questions q join public.subjects s on s.id = q.subject_id
              where q.stem like '${stamp} pasted%' and s.name = 'Internal Medicine' and q.status = 'draft'`)).toBe('2');
  expect(sql(`select k.correct_option || ':' || coalesce(q.difficulty::text, '-') from public.questions q join public.question_keys k on k.question_id = q.id
              where q.stem like '${stamp} pasted question two%'`)).toBe('E:easy');
  expect(sql(`select count(*) from public.question_options o join public.questions q on q.id = o.question_id where q.stem like '${stamp} pasted question two%'`)).toBe('5');
});

test('import MCQs from a Word document', async ({ page }) => {
  // Build a small .docx: one paragraph per line, as Word saves it.
  const lines = [`1. ${stamp} word question: which option is third?`, 'A. alpha', 'B. beta', 'C. gamma', 'D. delta', 'Ans: C', 'Topic: Cardiology'];
  const p = (t: string) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${lines.map(p).join('')}</w:body></w:document>`);
  const buffer = await zip.generateAsync({ type: 'nodebuffer' });

  await openImport(page, 'Word / text file');
  await page.getByLabel('Word or text file').setInputFiles({ name: 'questions.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer });
  await page.getByRole('checkbox', { name: /Create missing topics/ }).check();
  await importValidRows(page, 1);
  expect(sql(`select k.correct_option || ':' || t.name from public.questions q join public.question_keys k on k.question_id = q.id
              join public.topics t on t.id = q.topic_id where q.stem like '${stamp} word question%'`)).toBe('C:Cardiology');
});

test('bulk edit, export to Excel and duplicate', async ({ page }) => {
  await login(page, state().manager.email);
  await page.goto('/admin/questions');
  await page.getByPlaceholder('Search question text…').fill(stamp);
  await expect(page.getByRole('row')).toHaveCount(4); // header + 3 questions
  await page.getByLabel('Select all on this page').check();

  // Bulk edit: move all three to Pharmacology, difficulty hard.
  await page.getByRole('button', { name: 'Subject / difficulty' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit 3 questions' });
  await dialog.getByLabel('Subject').selectOption({ label: 'Pharmacology' });
  await dialog.getByLabel('Difficulty').selectOption('hard');
  await dialog.getByRole('button', { name: 'Apply changes' }).click();
  await expect(dialog).toBeHidden();
  expect(sql(`select count(*) from public.questions q join public.subjects s on s.id = q.subject_id
              where q.stem like '${stamp}%' and s.name = 'Pharmacology' and q.difficulty = 'hard' and q.topic_id is null`)).toBe('3');

  // Export everything matching the search to Excel; the file uses the import template layout.
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export to Excel' }).click()]);
  const [sheet] = await readXlsxFile(readFileSync(await download.path()));
  const [header, ...rows] = sheet.data as string[][];
  expect(header.slice(0, 9)).toEqual(['Subject', 'Topic', 'Question', 'Option A', 'Option B', 'Option C', 'Option D', 'Option E', 'Correct Answer']);
  expect(rows).toHaveLength(3);
  const five = rows.find((r) => String(r[2]).includes('pasted question two'))!;
  expect(five[0]).toBe('Pharmacology');
  expect(five[7]).toBe('five');
  expect(five[8]).toBe('E');

  // Duplicate a question, edit the copy, save it as a draft.
  await page.getByRole('link', { name: new RegExp(`${stamp} word question`) }).click();
  await page.getByRole('link', { name: 'Duplicate question' }).click();
  await expect(page.getByRole('heading', { name: 'Duplicate question' })).toBeVisible();
  const stem = page.getByLabel(/^Question text/);
  await expect(stem).toHaveValue(new RegExp(`^\\[Copy\\] ${stamp} word question`));
  await stem.fill(`${stamp} copied word question: which option is third?`);
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/\/admin\/questions\/[0-9a-f-]{36}$/);
  expect(sql(`select k.correct_option || ':' || (select count(*) from public.question_options o where o.question_id = q.id) from public.questions q
              join public.question_keys k on k.question_id = q.id where q.stem like '${stamp} copied word question%'`)).toBe('C:4');
});
