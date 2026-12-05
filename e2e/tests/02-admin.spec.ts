import { expect, test, type Page } from '@playwright/test';
import { email, login, rest, runId, sql, state, token } from '../helpers';
import { importCsv, marker } from '../data';

test.describe.configure({ mode: 'serial' });

let page: Page;
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await login(page, state().owner.email);
});
test.afterAll(async () => page.close());

const topicName = `E2E Topic ${runId}`;
const stem = `${marker} Manually authored question: which drug class is first line in this fixture scenario?`;

async function studentSees(text: string) {
  const t = await token(state().student.email);
  const r = await rest(t, 'POST', 'rpc/list_practice_questions', { p_search: text, p_limit: 10, p_offset: 0 });
  expect(r.status).toBe(200);
  return r.body.total as number;
}

test('owner lands on the admin overview with live figures', async () => {
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Platform overview' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Team & access' })).toBeVisible();
});

test('subjects & topics: create a topic', async () => {
  await page.goto('/admin/subjects');
  await page.getByRole('button', { name: /Internal Medicine/ }).first().click();
  await page.getByRole('button', { name: 'Add topic' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/^Name/).fill(topicName);
  await dialog.getByRole('button', { name: 'Save topic' }).click();
  await expect(page.getByText('Topic created')).toBeVisible();
  await expect(page.getByText(topicName)).toBeVisible();
  expect(sql(`select count(*) from public.topics where name = '${topicName}'`)).toBe('1');
});

test('MCQ lifecycle: create draft → preview → publish → edit → unpublish → delete', async () => {
  await page.goto('/admin/questions/new');
  await page.getByLabel(/^Subject/).selectOption({ label: 'Internal Medicine' });
  await page.getByLabel(/^Topic/).selectOption({ label: topicName });
  await page.getByLabel(/^Difficulty/).selectOption('hard');
  await page.getByLabel(/^Question text/).fill(stem);
  for (const [l, text] of [['A', 'Beta blockers'], ['B', 'Loop diuretics'], ['C', 'ACE inhibitors'], ['D', 'Nitrates']]) {
    await page.getByLabel(`Option ${l}`, { exact: true }).fill(text);
  }
  await page.getByLabel('Mark option C as correct').check();
  await page.getByLabel(/^Explanation/).fill('Fixture explanation for the manual question.');
  await page.getByRole('button', { name: 'Add reference' }).click();
  await page.getByLabel('Reference 1 citation').fill('Fixture guideline 2026');
  await page.getByLabel('Reference 1 URL').fill('https://example.org/guideline');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/\/admin\/questions\/[0-9a-f-]{36}$/);
  const id = page.url().split('/').pop()!;

  const row = sql(`select q.status || '|' || k.correct_option || '|' || q.difficulty || '|' || (select count(*) from public.question_references r where r.question_id = q.id)
    from public.questions q join public.question_keys k on k.question_id = q.id where q.id = '${id}'`);
  expect(row).toBe('draft|C|hard|1');
  expect(await studentSees(stem.slice(0, 40))).toBe(0);

  // Preview
  await page.getByRole('button', { name: 'Preview' }).click();
  const preview = page.getByRole('dialog');
  await expect(preview.getByText(stem)).toBeVisible();
  await preview.getByRole('button', { name: /Reveal answer/ }).click();
  await expect(preview.getByText('Fixture explanation for the manual question.')).toBeVisible();
  await page.keyboard.press('Escape');

  // Publish
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByText('Question published')).toBeVisible();
  expect(sql(`select status from public.questions where id = '${id}'`)).toBe('published');
  expect(await studentSees(stem.slice(0, 40))).toBe(1);

  // Edit
  await page.getByLabel(/^Question text/).fill(`${stem} (edited)`);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText(/Question saved/)).toBeVisible();
  expect(sql(`select stem like '%(edited)' from public.questions where id = '${id}'`)).toBe('t');

  // Unpublish
  await page.getByRole('button', { name: 'Unpublish' }).click();
  await expect(page.getByText('Question moved to draft')).toBeVisible();
  expect(await studentSees(stem.slice(0, 40))).toBe(0);

  // Delete
  await page.getByRole('button', { name: 'Delete question' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Delete/ }).click();
  await expect(page).toHaveURL(/\/admin\/questions$/);
  expect(sql(`select count(*) from public.questions where id = '${id}'`)).toBe('0');
});

test('question editor validates required fields', async () => {
  await page.goto('/admin/questions/new');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Choose a subject')).toBeVisible();
  await expect(page.getByText('Select the correct answer')).toBeVisible();
  await expect(page.getByText('Option A is required')).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/questions\/new$/);
});

test('bulk import: validation, preview, partial import and row-level report', async () => {
  await page.goto('/admin/import');
  await page.locator('input[type=file]').setInputFiles({ name: `e2e-${runId}.csv`, mimeType: 'text/csv', buffer: Buffer.from(importCsv()) });
  await expect(page.getByRole('heading', { name: 'Map columns' })).toBeVisible();
  await page.getByRole('button', { name: 'Validate rows' }).click();

  const stat = (label: string) => page.getByRole('group', { name: label, exact: true }).locator('p').nth(1);
  await expect(stat('Rows in file')).toHaveText('12');
  await expect(stat('Ready to import')).toHaveText('8');
  await expect(stat('Rows with problems')).toHaveText('4');
  await expect(page.getByText(/Correct answer is required/)).toBeVisible();
  await expect(page.getByText(/Subject "Astrology" does not exist/)).toBeVisible();
  await expect(page.getByText(/Duplicate of row 2 in this file/)).toBeVisible();

  // All-or-nothing is blocked while rows are invalid.
  const importBtn = page.getByRole('button', { name: /^Import \d+ question/ });
  await expect(importBtn).toBeDisabled();
  await page.getByLabel('If some rows are invalid').selectOption('valid_only');
  await expect(importBtn).toHaveText('Import 8 questions');
  await importBtn.click();

  await expect(page.getByText('8 imported, 4 rejected')).toBeVisible();
  await expect(page.getByText('Imported rows (8)')).toBeVisible();
  await expect(page.getByText('Problems reported by the server')).toBeVisible();
  expect(sql(`select count(*) from public.questions where stem like '${marker}%' and status = 'published'`)).toBe('8');
  expect(sql(`select count(*) from public.question_references r join public.questions q on q.id = r.question_id where q.stem like '${marker} Imported question 1:%'`)).toBe('2');
  const imp = sql(`select inserted_rows || '|' || failed_rows || '|' || jsonb_array_length(imported) from public.question_imports where file_name = 'e2e-${runId}.csv'`);
  expect(imp).toBe('8|4|8');

  // Full report download contains both outcomes.
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Full report' }).click();
  const file = await (await dl).path();
  const text = (await import('node:fs')).readFileSync(file!, 'utf8');
  expect(text.match(/,Imported,/g)?.length).toBe(8);
  expect(text.match(/,Rejected,/g)?.length).toBeGreaterThanOrEqual(4);

  // Re-importing the same file: every row is now a duplicate of the bank.
  await page.getByRole('button', { name: 'Import another file' }).click();
  await page.locator('input[type=file]').setInputFiles({ name: `e2e-${runId}-again.csv`, mimeType: 'text/csv', buffer: Buffer.from(importCsv()) });
  await page.getByRole('button', { name: 'Validate rows' }).click();
  await expect(stat('Ready to import')).toHaveText('0');
  await expect(page.getByText('An identical question already exists in the question bank.').first()).toBeVisible();
});

test('bulk import accepts the Excel template and rejects unsupported files', async () => {
  await page.goto('/admin/import');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Excel template' }).click();
  const xlsx = await (await dl).path();
  await page.locator('input[type=file]').setInputFiles({ name: 'template.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: (await import('node:fs')).readFileSync(xlsx!) });
  await expect(page.getByRole('heading', { name: 'Map columns' })).toBeVisible();
  await expect(page.getByText(/1 data rows?/)).toBeVisible();
  await page.getByRole('button', { name: 'Start over' }).click();

  await page.locator('input[type=file]').setInputFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
  await expect(page.getByText('This file can’t be imported')).toBeVisible();
});

test('mock exam: create → configure → select → publish → unpublish → republish', async () => {
  await page.goto('/admin/exams');
  await page.getByRole('button', { name: 'New exam' }).first().click();
  await page.getByLabel(/^Title/).fill(`E2E Exam ${runId}`);
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page).toHaveURL(/\/admin\/exams\/[0-9a-f-]{36}$/);
  const examId = page.url().split('/').pop()!;
  expect(sql(`select question_count || '|' || duration_minutes from public.mock_exams where id = '${examId}'`)).toBe('200|200');

  await page.getByLabel(/^Number of questions/).fill('5');
  await page.getByLabel(/^Duration/).fill('30');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('Exam settings saved')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publish' })).toBeDisabled();

  await page.getByRole('tab', { name: /Questions/ }).click();
  await page.getByPlaceholder('Search question text…').fill(marker);
  await page.getByRole('button', { name: 'Add', exact: true }).first().click();
  await expect(page.getByText('Selected questions (1 / 5)')).toBeVisible();
  await page.getByRole('button', { name: /^Add 4 questions/ }).click();
  await expect(page.getByText('Selected questions (5 / 5)')).toBeVisible();

  await page.getByRole('tab', { name: 'Preview' }).click();
  await expect(page.getByText('Question 1 ·', { exact: false })).toBeVisible();

  await page.getByRole('button', { name: 'Publish' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Exam published')).toBeVisible();
  expect(sql(`select status from public.mock_exams where id = '${examId}'`)).toBe('published');

  await page.getByRole('tab', { name: 'Settings' }).click();
  await expect(page.getByText('Scoring settings are locked')).toBeVisible();
  await expect(page.getByLabel(/^Number of questions/)).toHaveCount(0);
  // Review visibility can still be changed while published (e.g. to release answers later).
  await page.getByLabel(/Allow students to review answers/).uncheck();
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('Exam settings saved')).toBeVisible();
  expect(sql(`select allow_review::text || '|' || show_explanations::text from public.mock_exams where id = '${examId}'`)).toBe('false|false');
  await page.getByLabel(/Allow students to review answers/).check();
  await page.getByLabel(/Show correct answers and explanations/).check();
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('Exam settings saved').last()).toBeVisible();
  expect(sql(`select allow_review::text || '|' || show_explanations::text from public.mock_exams where id = '${examId}'`)).toBe('true|true');
  // Scoring settings are locked in the database too, not only in the UI.
  const tk = await token(state().owner.email);
  const sneaky = await rest(tk, 'PATCH', `mock_exams?id=eq.${examId}`, { duration_minutes: 600 });
  expect(sneaky.status).toBeGreaterThanOrEqual(400);
  expect(sql(`select duration_minutes from public.mock_exams where id = '${examId}'`)).toBe('30');

  await page.getByRole('button', { name: 'Unpublish' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Unpublish' }).click();
  await expect(page.getByText('Exam moved to draft')).toBeVisible();
  await page.getByRole('button', { name: 'Publish' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Exam published')).toBeVisible();

  // Published exams cannot be edited through the API either.
  const t = await token(state().owner.email);
  const r = await rest(t, 'POST', 'rpc/admin_set_exam_questions', { p_exam_id: examId, p_question_ids: [] });
  expect(r.status).toBeGreaterThanOrEqual(400);
});

test('team: owner appoints a content manager', async () => {
  await page.goto('/admin/team');
  await page.getByLabel(/^Email address/).fill(state().manager.email);
  await page.getByRole('button', { name: 'Find account' }).click();
  await page.getByLabel('New role').selectOption('content_manager');
  await page.getByRole('button', { name: 'Apply' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText(/is now Content Manager/)).toBeVisible();
  expect(sql(`select role from public.user_roles where user_id = '${state().manager.id}'`)).toBe('content_manager');
  await expect(page.getByRole('cell', { name: new RegExp(state().manager.email.replace(/\./g, '\\.')) })).toBeVisible();
  await expect(page.getByText('role.changed').first()).toBeVisible();
});

test('owner cannot change their own role', async () => {
  const t = await token(state().owner.email);
  const r = await rest(t, 'POST', 'rpc/admin_set_user_role', { p_user_id: state().owner.id, p_role: 'student' });
  expect(r.status).toBeGreaterThanOrEqual(400);
  expect(sql(`select role from public.user_roles where user_id = '${state().owner.id}'`)).toBe('owner');
  void email;
});
