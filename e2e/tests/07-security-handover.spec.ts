import { expect, test } from '@playwright/test';
import { createUser, email, login, logout, rest, runId, sql, state, token } from '../helpers';

test.describe.configure({ mode: 'serial' });

test('anonymous visitors cannot read private data', async () => {
  for (const path of ['profiles?select=id', 'user_roles?select=user_id', 'questions?select=id', 'question_keys?select=question_id', 'exam_attempts?select=id', 'contact_messages?select=id', 'student_attempts?select=id']) {
    const r = await rest(null, 'GET', path);
    expect(r.status === 200 ? r.body.length : 0, path).toBe(0);
  }
  expect((await rest(null, 'POST', 'rpc/admin_overview', {})).status).toBeGreaterThanOrEqual(400);
});

test('students cannot read other students or use admin functions', async ({ page }) => {
  const { student, other } = state();
  const t = await token(student.email);
  const others = await rest(t, 'GET', `profiles?id=eq.${other.id}&select=id,email`);
  expect(others.body.length).toBe(0);
  const own = await rest(t, 'GET', 'profiles?select=id');
  expect(own.body.map((p: { id: string }) => p.id)).toEqual([student.id]);
  expect((await rest(t, 'GET', `student_attempts?user_id=eq.${other.id}&select=id`)).body.length).toBe(0);
  expect((await rest(t, 'GET', `bookmarks?user_id=eq.${other.id}&select=question_id`)).body.length).toBe(0);
  const answers = await rest(t, 'GET', 'exam_answers?select=attempt_id');
  expect(answers.status === 200 ? answers.body.length : 0).toBe(0);
  for (const fn of ['admin_overview', 'admin_list_students', 'admin_list_team', 'finalize_all_expired_attempts']) {
    expect((await rest(t, 'POST', `rpc/${fn}`, {})).status, fn).toBeGreaterThanOrEqual(400);
  }
  expect((await rest(t, 'POST', 'rpc/admin_import_questions', { p_rows: [], p_file_name: 'x.csv' })).status).toBeGreaterThanOrEqual(400);
  // Protected profile columns cannot be changed by the student.
  const st = await rest(t, 'PATCH', `profiles?id=eq.${student.id}`, { status: 'active', email: 'x@y.z' });
  expect(st.status).toBeGreaterThanOrEqual(400);

  await login(page, student.email);
  for (const path of ['/admin', '/admin/questions', '/admin/team']) {
    await page.goto(path);
    await expect(page.getByText('You don’t have access to this area')).toBeVisible();
  }
});

test('contact form saves to the database and appears in the admin inbox', async ({ page }) => {
  const subject = `E2E enquiry ${runId}`;
  await page.goto('/contact');
  await page.getByLabel(/^Full name/).fill('Prospective Student');
  await page.getByLabel(/^E-mail address/).fill(email('enquiry'));
  await page.getByLabel(/^Subject/).fill(subject);
  await page.getByLabel(/^Message/).fill('I would like to know more about the mock examinations.');
  await page.waitForTimeout(2600); // the server ignores forms submitted faster than a human could type
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.getByText('Thank you — message received')).toBeVisible();
  expect(sql(`select status from public.contact_messages where subject = '${subject}'`)).toBe('new');

  await login(page, state().owner.email);
  await page.goto('/admin/messages');
  const card = page.getByRole('heading', { name: subject }).locator('xpath=ancestor::div[contains(@class, "rounded-2xl")][1]');
  await expect(card).toBeVisible();
  await card.getByLabel('Message status').selectOption('resolved');
  await expect.poll(() => sql(`select status from public.contact_messages where subject = '${subject}'`)).toBe('resolved');
});

test('suspending an account blocks the portal and the API; reactivating restores it', async ({ browser }) => {
  const { other, owner } = state();
  const admin = await browser.newPage();
  await login(admin, owner.email);
  await admin.goto(`/admin/students/${other.id}`);
  await admin.getByRole('button', { name: 'Suspend account' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Suspend' }).click();
  await expect(admin.getByText('Account suspended')).toBeVisible();

  const student = await browser.newPage();
  await login(student, other.email);
  await expect(student.getByText('Your account is suspended')).toBeVisible();
  const t = await token(other.email);
  // Row-level security hides every question from a suspended account...
  const r = await rest(t, 'POST', 'rpc/list_practice_questions', { p_limit: 5 });
  expect(r.body.total).toBe(0);
  // ...and every student function refuses outright.
  for (const fn of ['get_student_dashboard', 'list_my_exams']) {
    const d = await rest(t, 'POST', `rpc/${fn}`, {});
    expect(d.status, fn).toBe(403);
    expect(d.body.message).toMatch(/suspended/);
  }

  await admin.getByRole('button', { name: 'Reactivate account' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Reactivate' }).click();
  await expect(admin.getByText('Account reactivated')).toBeVisible();
  await student.reload();
  await expect(student.getByText('Your account is suspended')).toHaveCount(0);
  await admin.close();
  await student.close();
});

test('handover: owner transfers ownership to the client, who revokes the developer', async ({ page }) => {
  const { owner } = state();
  const client = await createUser('client', 'Client Owner');

  // 1. Developer (current owner) appoints the client as administrator, then makes them owner.
  await login(page, owner.email);
  await page.goto('/admin/team');
  await page.getByLabel(/^Email address/).fill(client.email);
  await page.getByRole('button', { name: 'Find account' }).click();
  await page.getByLabel('New role').selectOption('admin');
  await page.getByRole('button', { name: 'Apply' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText(/is now Administrator/)).toBeVisible();
  const row = page.getByRole('row').filter({ hasText: client.email });
  await row.getByRole('button', { name: 'Make owner' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Transfer ownership' }).click();
  await expect(page.getByText('Ownership transferred')).toBeVisible();
  expect(sql(`select role from public.user_roles where user_id = '${client.id}'`)).toBe('owner');
  expect(sql(`select role from public.user_roles where user_id = '${owner.id}'`)).toBe('admin');
  expect(sql(`select count(*) from public.user_roles where role = 'owner'`)).toBe('1');
  await logout(page);

  // 2. The client revokes the developer's access.
  await login(page, client.email);
  await page.goto('/admin/team');
  const dev = page.getByRole('row').filter({ hasText: owner.email });
  await dev.getByRole('button', { name: 'Revoke' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Revoke access' }).click();
  await expect(page.getByText('Staff access revoked')).toBeVisible();
  expect(sql(`select role from public.user_roles where user_id = '${owner.id}'`)).toBe('student');
  await expect(page.getByText('ownership.transferred').first()).toBeVisible();
  await logout(page);

  // 3. The developer can no longer use the admin portal or admin functions.
  await login(page, owner.email);
  await page.goto('/admin');
  await expect(page.getByText('You don’t have access to this area')).toBeVisible();
  const t = await token(owner.email);
  expect((await rest(t, 'POST', 'rpc/admin_overview', {})).status).toBeGreaterThanOrEqual(400);
});
