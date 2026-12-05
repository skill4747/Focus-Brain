import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Page } from '@playwright/test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env: Record<string, string> = Object.fromEntries(
  readFileSync(path.join(root, 'e2e/.env.e2e'), 'utf8')
    .split('\n')
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
);
export const API = env.VITE_SUPABASE_URL;
export const ANON = env.VITE_SUPABASE_ANON_KEY;
const SERVICE = env.E2E_SERVICE_ROLE_KEY;
const MAIL = 'http://127.0.0.1:54324';

export const stateFile = path.join(root, 'e2e/.state.json');
type Account = { id: string; email: string; name: string };
export type RunState = { runId: string; owner: Account; manager: Account; student: Account; other: Account };
/** Accounts created by global-setup for this run (read lazily so specs share one run id). */
export function state(): RunState {
  return JSON.parse(readFileSync(stateFile, 'utf8'));
}
/** One id per `playwright test` invocation (set in playwright.config.ts, inherited by workers). */
export const runId: string = process.env.E2E_RUN_ID ?? Date.now().toString(36);
export const email = (who: string) => `${who}.${runId}@focusbrain.test`;
export const PASSWORD = 'Testpass123';

/** Run SQL as the "postgres" role, i.e. what the Supabase SQL editor does. */
export function sql(query: string): string {
  return execFileSync(
    'docker',
    ['compose', '-f', path.join(root, 'e2e/stack/docker-compose.yml'), 'exec', '-T', '-e', `PGPASSWORD=${env.E2E_DB_PASSWORD}`, 'db',
      'psql', '-h', 'localhost', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-tAq', '-c', query],
    { encoding: 'utf8' },
  ).trim();
}

/** Creates a confirmed user through the GoTrue admin API (test fixture only). */
export async function createUser(who: string, fullName: string) {
  const res = await fetch(`${API}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}`, 'content-type': 'application/json' },
    body: JSON.stringify({ email: email(who), password: PASSWORD, email_confirm: true, user_metadata: { full_name: fullName } }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(body));
  return { id: body.id as string, email: email(who), name: fullName };
}

/** Signs in through the API and returns an access token (for direct-API tamper tests). */
export async function token(addr: string, password = PASSWORD) {
  const res = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON, 'content-type': 'application/json' },
    body: JSON.stringify({ email: addr, password }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(body));
  return body.access_token as string;
}

/** Calls PostgREST as a given user. */
export async function rest(tok: string | null, method: string, pathAndQuery: string, body?: unknown) {
  const res = await fetch(`${API}/rest/v1/${pathAndQuery}`, {
    method,
    headers: {
      apikey: ANON, authorization: `Bearer ${tok ?? ANON}`, 'content-type': 'application/json', prefer: 'return=representation',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json: unknown = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test helper: callers read arbitrary response shapes
  return { status: res.status, body: json as any };
}

export async function latestMailLink(addr: string, kind: 'signup' | 'recovery') {
  for (let i = 0; i < 30; i++) {
    const r = await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${addr}"`)}`);
    const list = await r.json();
    const msg = list.messages?.find((m: { Subject: string }) => (kind === 'recovery' ? /reset/i.test(m.Subject) : /confirm/i.test(m.Subject)));
    if (msg) {
      const full = await (await fetch(`${MAIL}/api/v1/message/${msg.ID}`)).json();
      const m = String(full.Text || full.HTML).match(/https?:\/\/[^\s"<>)]+\/auth\/v1\/verify[^\s"<>)]+/);
      if (m) return m[0].replace(/&amp;/g, '&');
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No ${kind} e-mail for ${addr}`);
}

export async function login(page: Page, addr: string, password = PASSWORD) {
  await page.goto('/login');
  await page.getByLabel('E-mail address').fill(addr);
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

export async function logout(page: Page) {
  await page.getByRole('button', { name: /sign out/i }).first().click();
  await expect(page).toHaveURL(/\/(login)?$/);
}

/** Asserts that the page has no horizontal overflow at the current viewport. */
export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `horizontal overflow on ${page.url()}`).toBeLessThanOrEqual(1);
}
