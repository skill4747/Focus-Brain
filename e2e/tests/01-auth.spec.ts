import { expect, test } from '@playwright/test';
import { email, latestMailLink, login, logout, PASSWORD, rest, sql, token } from '../helpers';

test.describe.configure({ mode: 'serial' });
const addr = email('student-reg');

test('registration sends a confirmation e-mail and creates a student only', async ({ page }) => {
  await page.goto('/register');
  await page.getByLabel('Full name').fill('Registration Student');
  await page.getByLabel('E-mail address').fill(addr);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByLabel('Confirm password').fill(PASSWORD);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(/sent a confirmation link/i)).toBeVisible();

  // Unconfirmed accounts cannot sign in.
  await page.goto('/login');
  await page.getByLabel('E-mail address').fill(addr);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toContainText(/confirm/i);

  const link = await latestMailLink(addr, 'signup');
  await page.goto(link);
  await expect(page).toHaveURL(/\/app/);
  expect(sql(`select r.role from public.user_roles r join auth.users u on u.id = r.user_id where u.email = '${addr}'`)).toBe('student');
});

test('login, session persistence across reload, logout', async ({ page }) => {
  await login(page, addr);
  await expect(page).toHaveURL(/\/app$/);
  await page.reload();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await logout(page);
  await page.goto('/app');
  await expect(page).toHaveURL(/\/login/);
});

test('wrong password is rejected with a clear message', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('E-mail address').fill(addr);
  await page.getByLabel(/^Password/).fill('Wrongpass999');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test('password recovery end to end', async ({ page }) => {
  await page.goto('/forgot-password');
  await page.getByLabel('E-mail address').fill(addr);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByText(/check your (inbox|e-mail)|if an account exists|sent/i).first()).toBeVisible();
  const link = await latestMailLink(addr, 'recovery');
  await page.goto(link);
  await expect(page).toHaveURL(/\/reset-password/);
  await page.getByLabel(/^New password/).fill('Newpass4567');
  await page.getByLabel('Confirm new password').fill('Newpass4567');
  await page.getByRole('button', { name: 'Update password' }).click();
  await expect(page).toHaveURL(/\/app/);
  await logout(page);
  await login(page, addr, 'Newpass4567');
  await expect(page).toHaveURL(/\/app/);
  // restore
  sql(`update auth.users set encrypted_password = crypt('${PASSWORD}', gen_salt('bf')) where email = '${addr}'`);
});

test('sign-up metadata cannot grant a staff role', async () => {
  const evil = email('evil');
  const res = await fetch(`${process.env.E2E_API ?? 'http://127.0.0.1:54321'}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: (await import('../helpers')).ANON, 'content-type': 'application/json' },
    body: JSON.stringify({ email: evil, password: PASSWORD, data: { role: 'owner', app_role: 'admin', full_name: 'Evil' } }),
  });
  expect(res.ok).toBeTruthy();
  sql(`update auth.users set email_confirmed_at = now() where email = '${evil}'`);
  expect(sql(`select r.role from public.user_roles r join auth.users u on u.id = r.user_id where u.email = '${evil}'`)).toBe('student');
  const t = await token(evil);
  const self = sql(`select id from auth.users where email = '${evil}'`);
  const upd = await rest(t, 'PATCH', `user_roles?user_id=eq.${self}`, { role: 'admin' });
  expect([401, 403, 404]).toContain(upd.status === 200 && Array.isArray(upd.body) && upd.body.length === 0 ? 404 : upd.status);
  const rpc = await rest(t, 'POST', 'rpc/admin_set_user_role', { p_user_id: self, p_role: 'admin' });
  expect(rpc.status).toBeGreaterThanOrEqual(400);
  expect(sql(`select role from public.user_roles where user_id = '${self}'`)).toBe('student');
});
