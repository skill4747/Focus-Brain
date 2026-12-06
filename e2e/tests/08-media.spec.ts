import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { ANON, API, login, rest, runId, sql, state, token } from '../helpers';

/**
 * Question images end to end, against the real Supabase Storage service:
 * upload validation, licence metadata, attaching to a five-option question,
 * and what students can and cannot retrieve.
 * The image files are synthetic test patterns, not medical content.
 */
test.describe.configure({ mode: 'serial' });
// The admin spec appoints the content manager; repeat it here so this file also runs on its own.
test.beforeAll(() => {
  sql(`update public.user_roles set role = 'content_manager' where user_id = '${state().manager.id}' and role = 'student'`);
});

const fixtures = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const stamp = `MEDIA-${runId}`;
const stemTitle = `${stamp} stem figure`;
const explTitle = `${stamp} explanation figure`;
const stemAlt = 'Synthetic test pattern used for the question';
const explAlt = 'Synthetic test pattern used for the explanation';
const stem = `${stamp} Which option is the fifth choice in this image-based test question?`;

async function uploadImage(page: Page, file: string, title: string, alt: string) {
  await page.getByRole('button', { name: 'Upload image' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Upload image' });
  await dialog.getByLabel('Image file').setInputFiles(path.join(fixtures, file));
  await dialog.getByLabel(/^Title/).fill(title);
  await dialog.getByLabel(/^Alternative text/).fill(alt);
  await dialog.getByLabel(/^Credit/).fill('Focus Brain test suite');
  await dialog.getByLabel(/^Licence/).fill('Test fixture (synthetic)');
  await dialog.getByRole('button', { name: 'Upload', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(title, { exact: true })).toBeVisible();
}

async function expectImageLoaded(page: Page, alt: string) {
  const img = page.getByRole('img', { name: alt }).first();
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
}

test('staff upload: files are checked by content and need licence details', async ({ page }) => {
  await login(page, state().manager.email);
  await page.goto('/admin/media');
  await expect(page.getByRole('heading', { name: 'Image library' })).toBeVisible();

  // An SVG renamed to .png is refused before anything is uploaded.
  await page.getByRole('button', { name: 'Upload image' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Upload image' });
  await dialog.getByLabel('Image file').setInputFiles(path.join(fixtures, 'not-an-image.png'));
  await expect(dialog.getByRole('alert')).toContainText('Only PNG, JPEG or WebP');
  // Licence fields are mandatory.
  await dialog.getByLabel('Image file').setInputFiles(path.join(fixtures, 'e2e-figure-stem.png'));
  await dialog.getByLabel(/^Title/).fill(stemTitle);
  await dialog.getByRole('button', { name: 'Upload', exact: true }).click();
  await expect(dialog.getByText('State the licence or permission')).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  await uploadImage(page, 'e2e-figure-stem.png', stemTitle, stemAlt);
  await uploadImage(page, 'e2e-figure-explanation.png', explTitle, explAlt);
  await expectImageLoaded(page, stemAlt);

  expect(sql(`select count(*) from public.media_assets where title like '${stamp}%' and mime_type = 'image/png' and width = 480 and height = 320`)).toBe('2');
  expect(sql(`select count(*) from storage.objects o join public.media_assets a on a.storage_path = o.name
              where o.bucket_id = 'question-media' and a.title like '${stamp}%'`)).toBe('2');
});

test('editor: five options with a question image and an explanation image', async ({ page }) => {
  await login(page, state().manager.email);
  await page.goto('/admin/questions/new');
  await page.getByLabel(/^Subject/).selectOption({ label: 'Internal Medicine' });
  await page.getByLabel(/^Question text/).fill(stem);
  for (const [l, t] of [['A', 'First choice'], ['B', 'Second choice'], ['C', 'Third choice'], ['D', 'Fourth choice']]) {
    await page.getByLabel(`Option ${l}`, { exact: true }).fill(t);
  }
  await page.getByLabel('Option E (optional)').fill('Fifth choice');
  await page.getByLabel('Mark option E as correct').check();
  await page.getByLabel(/^Explanation/).fill('Why E is correct:\nIt is listed fifth.');

  const attach = async (title: string, placement: 'Question' | 'Explanation (after answering)') => {
    await page.getByRole('button', { name: 'Attach image' }).click();
    const dialog = page.getByRole('dialog', { name: 'Attach an image' });
    await dialog.getByLabel('Search images').fill(stamp);
    await dialog.getByRole('button', { name: new RegExp(title) }).click();
    await dialog.getByRole('radio', { name: placement, exact: true }).check();
    await dialog.getByRole('button', { name: 'Attach image' }).click();
    await expect(dialog).toBeHidden();
  };
  await attach(stemTitle, 'Question');
  await attach(explTitle, 'Explanation (after answering)');
  await expect(page.getByRole('list', { name: 'Attached images' }).getByRole('listitem')).toHaveCount(2);

  // Preview shows both images (staff can always see them).
  await page.getByRole('button', { name: 'Preview' }).click();
  await page.getByRole('button', { name: 'Reveal answer & explanation' }).click();
  await expectImageLoaded(page, stemAlt);
  await expectImageLoaded(page, explAlt);
  await page.getByRole('button', { name: 'Close dialog' }).click();

  await page.getByRole('button', { name: 'Save & publish' }).click();
  await expect(page).toHaveURL(/\/admin\/questions\/[0-9a-f-]{36}$/);
  const qid = page.url().split('/').pop()!;
  expect(sql(`select count(*) from public.question_options where question_id = '${qid}'`)).toBe('5');
  expect(sql(`select correct_option from public.question_keys where question_id = '${qid}'`)).toBe('E');
  expect(sql(`select string_agg(placement::text, ',' order by placement) from public.question_media where question_id = '${qid}'`)).toBe('stem,explanation');

  // An image in use cannot be deleted from the library.
  await page.goto('/admin/media');
  await page.getByRole('button', { name: `Delete ${stemTitle}` }).click();
  await expect(page.getByText(/attached to 1 question/)).toBeVisible();
  await page.getByRole('button', { name: 'Delete image' }).click();
  await expect(page.getByText(/used by 1 question/)).toBeVisible();
  expect(sql(`select count(*) from public.media_assets where title = '${stemTitle}'`)).toBe('1');
});

test('student: question image first, explanation image only after answering', async ({ page }) => {
  const { student, other } = state();
  const qid = sql(`select id from public.questions where stem = '${stem}'`);
  const explPath = sql(`select storage_path from public.media_assets where title = '${explTitle}'`);

  // Direct API checks for a student who has not answered.
  const t = await token(other.email);
  const media = await rest(t, 'POST', 'rpc/get_question_media', { p_question_ids: [qid] });
  expect(media.status).toBe(200);
  expect(media.body[qid].map((m: { placement: string }) => m.placement)).toEqual(['stem']);
  const sign = (tok: string, p: string) => fetch(`${API}/storage/v1/object/sign/question-media/${p}`, {
    method: 'POST', headers: { apikey: ANON, authorization: `Bearer ${tok}`, 'content-type': 'application/json' }, body: JSON.stringify({ expiresIn: 60 }),
  });
  expect((await sign(t, explPath)).status).toBeGreaterThanOrEqual(400);
  expect((await sign(ANON, explPath)).status).toBeGreaterThanOrEqual(400);
  const upload = await fetch(`${API}/storage/v1/object/question-media/student-upload.png`, {
    method: 'POST', headers: { apikey: ANON, authorization: `Bearer ${t}`, 'content-type': 'image/png' },
    body: readFileSync(path.join(fixtures, 'e2e-figure-stem.png')),
  });
  expect(upload.status).toBeGreaterThanOrEqual(400);
  expect(sql(`select count(*) from storage.objects where name = 'student-upload.png'`)).toBe('0');

  // In the app.
  await login(page, student.email);
  await page.goto('/app/questions');
  await page.getByLabel('Search questions').fill(stamp);
  await page.getByRole('button', { name: new RegExp(stamp) }).first().click();
  await expectImageLoaded(page, stemAlt);
  await expect(page.getByText('Focus Brain test suite · Test fixture (synthetic)').first()).toBeVisible();
  await expect(page.getByRole('img', { name: explAlt })).toHaveCount(0);

  await page.getByText('Fifth choice', { exact: true }).click();
  await page.getByRole('button', { name: 'Submit answer' }).click();
  await expect(page.getByText('Correct — well done.')).toBeVisible();
  await expectImageLoaded(page, explAlt);

  // Enlarge for a closer look.
  await page.getByRole('button', { name: `Enlarge image: ${stemTitle}` }).click();
  await expect(page.getByRole('dialog', { name: stemTitle })).toBeVisible();
});
