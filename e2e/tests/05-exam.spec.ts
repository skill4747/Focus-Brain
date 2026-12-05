import { expect, test, type Page } from '@playwright/test';
import { login, rest, runId, sql, state, token } from '../helpers';

test.describe.configure({ mode: 'serial' });
let page: Page;
let attemptId = '';
const examTitle = `E2E Exam ${runId}`;

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await login(page, state().student.email);
});
test.afterAll(async () => page.close());

test('published exam is available and starts with a server-side timer', async () => {
  await page.goto('/app/exams');
  const card = page.locator('article, li, div').filter({ has: page.getByRole('heading', { name: examTitle }) }).last();
  await card.getByRole('button', { name: 'Start exam' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start now' }).click();
  await expect(page).toHaveURL(/\/exam\/[0-9a-f-]{36}$/);
  attemptId = page.url().split('/').pop()!;
  const timer = page.getByLabel(/^Time remaining/).first();
  await expect(timer).toBeVisible();
  const label = await timer.getAttribute('aria-label');
  const [m] = label!.replace('Time remaining ', '').split(':').map(Number);
  expect(m).toBeGreaterThanOrEqual(29); // 30-minute exam
  expect(sql(`select status || '|' || (expires_at - started_at) from public.exam_attempts where id = '${attemptId}'`)).toBe('in_progress|00:30:00');
});

test('answers and flags are saved and survive a reload (interrupted session)', async () => {
  const article = page.locator('article').first();
  await article.getByRole('radio').first().locator('..').click();
  await expect(page.getByText('All answers saved').filter({ visible: true })).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Flag for review' }).click();
  await expect(page.getByRole('button', { name: 'Flagged for review' })).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.locator('article').first().getByRole('radio').nth(2).locator('..').click();
  await expect(page.getByText('All answers saved').filter({ visible: true })).toBeVisible();

  await page.reload();
  const navi = page.getByRole('list', { name: 'Question navigator' }).first();
  await expect(navi.getByRole('listitem', { name: 'Question 1, answered' })).toBeVisible();
  await expect(navi.getByRole('listitem', { name: 'Question 2, not answered, flagged' })).toBeVisible();
  await expect(navi.getByRole('listitem', { name: 'Question 3, answered' })).toBeVisible();
  expect(sql(`select count(*) filter (where selected_option is not null) || '|' || count(*) filter (where is_flagged) from public.exam_answers where attempt_id = '${attemptId}'`)).toBe('2|1');
});

test('leaving and resuming keeps the same attempt', async () => {
  await page.goto('/app');
  await page.getByRole('link', { name: 'Resume exam' }).click();
  await expect(page).toHaveURL(new RegExp(`/exam/${attemptId}$`));
  const t = await token(state().student.email);
  const examId = sql(`select exam_id from public.exam_attempts where id = '${attemptId}'`);
  const again = await rest(t, 'POST', 'rpc/start_exam_attempt', { p_exam_id: examId });
  expect(again.body).toBe(attemptId);
});

test('navigator jump, submit confirmation, score and subject analysis', async () => {
  await page.getByRole('list', { name: 'Question navigator' }).first().getByRole('listitem', { name: /^Question 5/ }).click();
  await expect(page.getByText(/Question 5 of 5/)).toBeVisible();
  await page.getByRole('button', { name: 'Review & submit' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Submit your exam?')).toBeVisible();
  await expect(dialog.getByText('Unanswered questions are scored as incorrect.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Submit exam' }).click();
  await expect(page).toHaveURL(new RegExp(`/app/exams/results/${attemptId}$`));

  const [score, correct] = sql(`select score_percent || '|' || correct_count from public.exam_attempts where id = '${attemptId}'`).split('|');
  const recomputed = sql(`select count(*) from public.exam_answers a join public.question_keys k on k.question_id = a.question_id
    where a.attempt_id = '${attemptId}' and a.selected_option = k.correct_option`);
  expect(correct).toBe(recomputed);
  await expect(page.getByRole('group', { name: 'Correct', exact: true })).toContainText(correct);
  await expect(page.getByRole('group', { name: 'Unanswered', exact: true })).toContainText('3');
  await expect(page.getByText('Subject-wise analysis')).toBeVisible();
  await expect(page.getByText(`${Number(score).toFixed(0)}%`).first()).toBeVisible();
});

test('review shows answers and explanations according to exam settings', async () => {
  await page.getByRole('link', { name: 'Review answers' }).click();
  await expect(page).toHaveURL(/\/review$/);
  await expect(page.getByText(/Fixture explanation \d/).first()).toBeVisible();
});

test('history lists the attempt', async () => {
  await page.goto('/app/history?tab=exams');
  await expect(page.getByText(examTitle).first()).toBeVisible();
});

test('submitted exams cannot be modified or re-scored from the client', async () => {
  const t = await token(state().student.email);
  const before = sql(`select score_percent || '|' || correct_count || '|' || submitted_at from public.exam_attempts where id = '${attemptId}'`);
  const qid = sql(`select question_id from public.exam_answers where attempt_id = '${attemptId}' limit 1`);

  const save = await rest(t, 'POST', 'rpc/save_exam_answer', { p_attempt_id: attemptId, p_question_id: qid, p_selected_option: 'A' });
  expect(save.status >= 400 || save.body?.saved === false).toBeTruthy();
  const resubmit = await rest(t, 'POST', 'rpc/submit_exam_attempt', { p_attempt_id: attemptId, p_answers: [{ question_id: qid, selected_option: 'A' }] });
  expect(resubmit.status).toBeLessThan(500);
  const patch = await rest(t, 'PATCH', `exam_attempts?id=eq.${attemptId}`, { score_percent: 100, correct_count: 5 });
  expect(patch.status >= 400 || (Array.isArray(patch.body) && patch.body.length === 0)).toBeTruthy();
  const ans = await rest(t, 'PATCH', `exam_answers?attempt_id=eq.${attemptId}`, { selected_option: 'A' });
  expect(ans.status >= 400 || (Array.isArray(ans.body) && ans.body.length === 0)).toBeTruthy();
  const del = await rest(t, 'DELETE', `exam_attempts?id=eq.${attemptId}`);
  expect(del.status >= 400 || (Array.isArray(del.body) && del.body.length === 0)).toBeTruthy();

  expect(sql(`select score_percent || '|' || correct_count || '|' || submitted_at from public.exam_attempts where id = '${attemptId}'`)).toBe(before);

  // Another student cannot read this result.
  const other = await token(state().other.email);
  const peek = await rest(other, 'POST', 'rpc/get_exam_result', { p_attempt_id: attemptId });
  expect(peek.status).toBeGreaterThanOrEqual(400);
  const peekRows = await rest(other, 'GET', `exam_attempts?id=eq.${attemptId}`);
  expect(peekRows.status === 200 ? peekRows.body.length : 0).toBe(0);
});

test('an abandoned attempt is finalised as a timeout once its time is over', async () => {
  const t = await token(state().other.email);
  const examId = sql(`select id from public.mock_exams where title = '${examTitle}'`);
  const start = await rest(t, 'POST', 'rpc/start_exam_attempt', { p_exam_id: examId });
  const id = start.body as string;
  sql(`update public.exam_attempts set started_at = now() - interval '2 hours', expires_at = now() - interval '1 hour' where id = '${id}'`);
  const qid = sql(`select question_id from public.mock_exam_questions where exam_id = '${examId}' order by position limit 1`);
  const late = await rest(t, 'POST', 'rpc/save_exam_answer', { p_attempt_id: id, p_question_id: qid, p_selected_option: 'A' });
  expect(late.body?.saved).toBe(false);
  expect(late.body?.reason).toBe('time_up');
  expect(sql(`select status || '|' || submission_type from public.exam_attempts where id = '${id}'`)).toBe('submitted|timeout');
});

test('the countdown auto-submits when time runs out', async () => {
  test.setTimeout(180_000);
  const owner = state().owner.id;
  const qids = sql(`select string_agg(id::text, ',') from (select id from public.questions where status = 'published' and stem like '[${runId}]%' order by stem limit 1) s`).split(',');
  const examId = sql(`insert into public.mock_exams (title, question_count, duration_minutes, created_by) values ('E2E Timed ${runId}', 1, 1, '${owner}') returning id`).split('\n')[0];
  sql(`insert into public.mock_exam_questions (exam_id, question_id, position) values ('${examId}', '${qids[0]}', 1)`);
  sql(`update public.mock_exams set status = 'published' where id = '${examId}'`);

  await page.goto('/app/exams');
  const card = page.locator('article, li, div').filter({ has: page.getByRole('heading', { name: `E2E Timed ${runId}` }) }).last();
  await card.getByRole('button', { name: 'Start exam' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start now' }).click();
  await expect(page).toHaveURL(/\/exam\//);
  const id = page.url().split('/').pop()!;
  await page.locator('article').first().getByRole('radio').first().locator('..').click();
  await expect(page.getByText('All answers saved').filter({ visible: true })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/app/exams/results/${id}$`), { timeout: 100_000 });
  await expect(page.getByText('Submitted automatically')).toBeVisible();
  expect(sql(`select status || '|' || submission_type || '|' || answered_count from public.exam_attempts where id = '${id}'`)).toBe('submitted|timeout|1');
});

test('archived exams disappear for students but results remain', async ({ browser }) => {
  const admin = await browser.newPage();
  await login(admin, state().owner.email);
  const examId = sql(`select id from public.mock_exams where title = '${examTitle}'`);
  await admin.goto(`/admin/exams/${examId}`);
  await admin.getByRole('tab', { name: 'Results' }).click();
  await expect(admin.getByText('E2E Student').first()).toBeVisible();
  await admin.getByRole('button', { name: 'Archive' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Archive' }).click();
  await expect(admin.getByText('Exam archived')).toBeVisible();
  await admin.close();

  await page.goto('/app/exams');
  await expect(page.getByRole('heading', { name: 'Mock examinations' })).toBeVisible();
  await expect(page.getByRole('heading', { name: examTitle })).toHaveCount(0);
  await page.goto(`/app/exams/results/${attemptId}`);
  await expect(page.getByRole('heading', { name: examTitle })).toBeVisible();
});
