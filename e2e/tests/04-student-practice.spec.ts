import { expect, test, type Page } from '@playwright/test';
import { login, logout, rest, sql, state, token } from '../helpers';
import { importRows, marker } from '../data';

test.describe.configure({ mode: 'serial' });
let page: Page;
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await login(page, state().student.email);
});
test.afterAll(async () => page.close());

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const q1 = importRows[0]; // correct A, has references
const q2 = importRows[1]; // correct B

test('dashboard starts empty and honest', async () => {
  await page.goto('/app');
  await expect(page.getByRole('group', { name: 'Questions attempted', exact: true })).toContainText('0');
  await expect(page.getByText('No activity yet')).toBeVisible();
});

test('subjects and topics are browsable', async () => {
  await page.goto('/app/subjects');
  await page.getByRole('link', { name: /Internal Medicine/ }).first().click();
  await expect(page).toHaveURL(/\/app\/subjects\/internal-medicine/);
  await expect(page.getByRole('heading', { name: 'Internal Medicine' })).toBeVisible();
  await expect(page.getByText('Cardiology').first()).toBeVisible();
});

test('search, answer correctly with instant feedback, explanation and references', async () => {
  await page.goto('/app/questions');
  await page.getByLabel('Search questions').fill(marker);
  await expect(page.getByText(new RegExp(`${esc(marker)} Imported question \\d+:`))).toHaveCount(8);
  await expect(page.getByText(/Imported question \d+:/)).toHaveCount(8); // nothing from other data leaks into the results
  await page.getByRole('button', { name: `${marker} Imported question 1:` }).click();
  await page.getByText(q1.options[0], { exact: true }).click();
  await page.getByRole('button', { name: 'Submit answer' }).click();
  await expect(page.getByText('Correct — well done.')).toBeVisible();
  await expect(page.getByText(q1.explanation)).toBeVisible();
  await expect(page.getByText('Fixture reference book')).toBeVisible();
});

test('a wrong answer shows the correct one and lands in the review list', async () => {
  await page.getByRole('button', { name: 'Collapse' }).click();
  await page.getByRole('button', { name: `${marker} Imported question 2:` }).click();
  await page.getByText(q2.options[3], { exact: true }).click(); // D, correct is B
  await page.getByRole('button', { name: 'Submit answer' }).click();
  await expect(page.getByText('Incorrect. The correct answer is B.')).toBeVisible();

  await page.goto('/app/review');
  await expect(page.getByText(`${marker} Imported question 2:`)).toBeVisible();
  await expect(page.getByText(`${marker} Imported question 1:`)).toHaveCount(0);
});

test('bookmarks persist', async () => {
  await page.goto('/app/questions');
  await page.getByLabel('Search questions').fill(`${marker} Imported question 3:`);
  await page.getByRole('button', { name: `${marker} Imported question 3:` }).click();
  await page.getByRole('button', { name: 'Bookmark question' }).click();
  await expect(page.getByRole('button', { name: 'Remove bookmark' })).toBeVisible();
  await page.goto('/app/bookmarks');
  await expect(page.getByText(`${marker} Imported question 3:`)).toBeVisible();
});

test('practice session from setup', async () => {
  await page.goto('/app/practice');
  await page.getByLabel('Subject').selectOption({ label: 'Internal Medicine' });
  await page.getByRole('button', { name: 'Start session' }).click();
  await expect(page).toHaveURL(/\/app\/practice\/session/);
  const card = page.locator('article').first();
  await card.getByRole('radio').first().locator('..').click();
  await card.getByRole('button', { name: 'Submit answer' }).click();
  await expect(card.getByText(/Correct — well done\.|Incorrect\. The correct answer is/)).toBeVisible();
  await page.getByRole('button', { name: 'End session' }).click();
  await expect(page.getByText('Session complete')).toBeVisible();
});

test('progress, history and analytics reflect real records and survive logout/login', async () => {
  const { student } = state();
  const dbCount = Number(sql(`select count(*) from public.student_attempts where user_id = '${student.id}'`));
  expect(dbCount).toBe(3);
  await logout(page);
  await login(page, student.email);
  await page.goto('/app');
  await expect(page.getByRole('group', { name: 'Questions attempted', exact: true })).toContainText(String(dbCount));
  const correct = Number(sql(`select count(*) from public.student_attempts where user_id = '${student.id}' and is_correct`));
  await expect(page.getByRole('group', { name: 'Correct answers', exact: true })).toContainText(String(correct));

  await page.goto('/app/history');
  await expect(page.getByText(`${marker} Imported question 1:`)).toBeVisible();
  await expect(page.getByText(`${marker} Imported question 2:`)).toBeVisible();

  await page.goto('/app/analytics');
  await expect(page.getByRole('group', { name: 'Answers in period', exact: true })).toContainText(String(dbCount));

  await page.goto('/app/bookmarks');
  await expect(page.getByText(`${marker} Imported question 3:`)).toBeVisible();
});

test('answers are graded on the server: a student cannot forge a correct attempt', async () => {
  const t = await token(state().student.email);
  // Any imported question this student has not answered (the practice session answers whichever comes first).
  const qid = sql(`select q.id from public.questions q where q.stem like '${marker} Imported question %' and q.status = 'published'
    and not exists (select 1 from public.student_attempts a where a.question_id = q.id and a.user_id = '${state().student.id}') limit 1`);
  expect(qid).not.toBe('');
  const direct = await rest(t, 'POST', 'student_attempts', { user_id: state().student.id, question_id: qid, selected_option: 'A', is_correct: true });
  expect(direct.status).toBeGreaterThanOrEqual(400);
  // Answer keys are not readable before answering.
  const keys = await rest(t, 'GET', `question_keys?question_id=eq.${qid}`);
  expect(keys.status === 200 ? keys.body.length : 0).toBe(0);
  const sol = await rest(t, 'POST', 'rpc/get_question_solution', { p_question_id: qid });
  expect(sol.status === 200 ? sol.body : null).toBeFalsy();
});
