import { expect, test } from '@playwright/test';
import { login, rest, sql, state, token } from '../helpers';

test('content manager can manage content but not people, roles or ownership', async ({ page }) => {
  const { manager, owner, student } = state();
  expect(sql(`select role from public.user_roles where user_id = '${manager.id}'`)).toBe('content_manager');
  await login(page, manager.email);
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Platform overview' })).toBeVisible();

  const nav = page.getByRole('navigation').first();
  await expect(nav.getByRole('link', { name: 'Questions' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Bulk import' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Team & access' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Students' })).toHaveCount(0);

  await page.goto('/admin/questions');
  await expect(page.getByRole('heading', { name: 'Question bank' })).toBeVisible();
  for (const path of ['/admin/team', '/admin/students', '/admin/messages']) {
    await page.goto(path);
    await expect(page.getByText('You don’t have access to this area')).toBeVisible();
  }

  // Server-side enforcement, independent of the UI.
  const t = await token(manager.email);
  expect((await rest(t, 'POST', 'rpc/admin_set_user_role', { p_user_id: manager.id, p_role: 'admin' })).status).toBeGreaterThanOrEqual(400);
  expect((await rest(t, 'POST', 'rpc/admin_set_user_role', { p_user_id: student.id, p_role: 'admin' })).status).toBeGreaterThanOrEqual(400);
  expect((await rest(t, 'POST', 'rpc/transfer_ownership', { p_new_owner: manager.id })).status).toBeGreaterThanOrEqual(400);
  expect((await rest(t, 'POST', 'rpc/admin_set_user_status', { p_user_id: student.id, p_status: 'suspended' })).status).toBeGreaterThanOrEqual(400);
  expect((await rest(t, 'POST', 'rpc/admin_list_students', {})).status).toBeGreaterThanOrEqual(400);
  const msgs = await rest(t, 'GET', 'contact_messages?select=id');
  expect(msgs.status === 200 ? msgs.body.length : 0).toBe(0);
  const audit = await rest(t, 'GET', 'audit_log?select=id');
  expect(audit.status === 200 ? audit.body.length : 0).toBe(0);
  expect(sql(`select role from public.user_roles where user_id = '${owner.id}'`)).toBe('owner');
  expect(sql(`select status from public.profiles where id = '${student.id}'`)).toBe('active');

  // But can author content through the trusted RPC.
  const subject = sql(`select id from public.subjects where slug = 'surgery'`);
  const r = await rest(t, 'POST', 'rpc/admin_save_question', { p_payload: {
    subject_id: subject, topic_id: null, stem: `CM authored question ${Date.now()} — draft fixture text`, difficulty: null, status: 'draft',
    options: { A: 'one', B: 'two', C: 'three', D: 'four' },
    correct_option: 'A', explanation: '', references: [],
  } });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
});
