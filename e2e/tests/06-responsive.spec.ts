import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow, login, rest, runId, sql, state } from '../helpers';

const viewports = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'tablet', width: 820, height: 1180 },
  { name: 'desktop', width: 1366, height: 900 },
];
const publicRoutes = ['/', '/about', '/about-dr-ali', '/subjects', '/contact', '/privacy', '/terms', '/image-credits', '/login', '/register', '/forgot-password'];
const studentRoutes = ['/app', '/app/subjects', '/app/subjects/internal-medicine', '/app/practice', '/app/questions', '/app/bookmarks', '/app/review', '/app/history', '/app/history?tab=exams', '/app/analytics', '/app/exams', '/app/profile'];
const adminRoutes = ['/admin', '/admin/questions', '/admin/questions/new', '/admin/import', '/admin/subjects', '/admin/media', '/admin/exams', '/admin/students', '/admin/messages', '/admin/team'];
const shots = 'e2e/results/screens';
let examId = '';

// A published three-question exam of its own, so the exam screen is checked on a fresh stack too.
test.beforeAll(() => {
  const qids = sql(`select string_agg(id::text, ',') from (select id from public.questions where status = 'published' and stem like '[${runId}]%' order by stem limit 3) s`).split(',');
  if (qids.length < 3) throw new Error('responsive spec needs the questions imported by 02-admin: run the full suite');
  examId = sql(`insert into public.mock_exams (title, question_count, duration_minutes, max_attempts, created_by) values ('E2E Responsive ${runId}', 3, 30, null, '${state().owner.id}') returning id`).split('\n')[0];
  sql(`insert into public.mock_exam_questions (exam_id, question_id, position) select '${examId}', q, i from unnest(array['${qids.join("','")}']::uuid[]) with ordinality t(q, i)`);
  sql(`update public.mock_exams set status = 'published' where id = '${examId}'`);
});

for (const vp of viewports) {
  test.describe(`${vp.name} ${vp.width}px`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test('public pages', async ({ page }) => {
      for (const r of publicRoutes) {
        await page.goto(r);
        await expect(page.locator('h1').first()).toBeVisible();
        await expectNoHorizontalOverflow(page);
        await page.screenshot({ path: `${shots}/${vp.name}/public${r.replace(/\//g, '_') || '_home'}.png`, fullPage: true });
      }
    });

    test('student portal', async ({ page }) => {
      await login(page, state().student.email);
      for (const r of studentRoutes) {
        await page.goto(r);
        await expect(page.locator('h1').first()).toBeVisible();
        await page.waitForLoadState('networkidle');
        await expectNoHorizontalOverflow(page);
        await page.screenshot({ path: `${shots}/${vp.name}/student${r.replace(/[/?=]/g, '_')}.png`, fullPage: true });
      }
      const attempt = sql(`select id from public.exam_attempts where user_id = '${state().student.id}' and status = 'submitted' order by submitted_at limit 1`);
      for (const r of [`/app/exams/results/${attempt}`, `/app/exams/results/${attempt}/review`]) {
        await page.goto(r);
        await page.waitForLoadState('networkidle');
        await expectNoHorizontalOverflow(page);
        await page.screenshot({ path: `${shots}/${vp.name}/student_result${r.endsWith('review') ? '_review' : ''}.png`, fullPage: true });
      }
    });

    test('exam screen', async ({ page }) => {
      await login(page, state().other.email);
      await page.goto('/app/exams');
      const t = await page.evaluate(() => {
        const key = Object.keys(localStorage).find((k) => k.includes('auth-token'))!;
        return JSON.parse(localStorage.getItem(key)!).access_token as string;
      });
      const r = await rest(t, 'POST', 'rpc/start_exam_attempt', { p_exam_id: examId });
      expect(r.status).toBe(200);
      await page.goto(`/exam/${r.body}`);
      await expect(page.getByText(/Question 1 of 3/i).first()).toBeVisible();
      await expect(page.getByLabel(/^Time remaining/).first()).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await page.screenshot({ path: `${shots}/${vp.name}/exam.png`, fullPage: true });
    });

    test('admin portal', async ({ page }) => {
      await login(page, state().owner.email);
      for (const r of adminRoutes) {
        await page.goto(r);
        await expect(page.locator('h1').first()).toBeVisible();
        await page.waitForLoadState('networkidle');
        await expectNoHorizontalOverflow(page);
        await page.screenshot({ path: `${shots}/${vp.name}/admin${r.replace(/\//g, '_')}.png`, fullPage: true });
      }
      const examId = sql(`select id from public.mock_exams order by created_at limit 1`);
      await page.goto(`/admin/exams/${examId}`);
      await page.waitForLoadState('networkidle');
      await expectNoHorizontalOverflow(page);
      await page.screenshot({ path: `${shots}/${vp.name}/admin_exam_editor.png`, fullPage: true });
      await page.goto(`/admin/students/${state().student.id}`);
      await page.waitForLoadState('networkidle');
      await expectNoHorizontalOverflow(page);
      await page.screenshot({ path: `${shots}/${vp.name}/admin_student_detail.png`, fullPage: true });
    });
  });
}
