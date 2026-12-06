# Testing and verification

There are four layers of checks. All of them run without the client's real Supabase project.

| Layer | Command | What it covers |
|---|---|---|
| Static | `npm run typecheck`, `npm run lint` | App, e2e suite and config compile under `strict`; ESLint |
| Unit | `npm test` | Import mapping and validation (incl. option E), exam state and result insights, dashboard study plan, explanation formatting, image file checks, auth schemas, utilities |
| Database | `npm run test:db` | All migrations + seed on a throw-away PostgreSQL; RLS, roles, exam engine, import, ownership, five options, question images and storage policies (152 assertions) |
| End-to-end | `npm run e2e:stack` then `npm run e2e` | The real built app in Chromium, against a local Supabase-compatible stack |

## 1. The local end-to-end stack

`e2e/stack/` starts the official images Supabase itself runs. The app talks to them through a small gateway that exposes the same URL layout as a hosted project.

| Service | Image | Port |
|---|---|---|
| Postgres | `supabase/postgres:15.8.1.085` | internal |
| Auth | `supabase/gotrue:v2.177.0` | via gateway |
| REST | `postgrest/postgrest:v12.2.12` | via gateway |
| Storage | `supabase/storage-api:v1.104.3` (file backend) | via gateway |
| Mail catcher | `axllent/mailpit:v1.27` | UI and API on `127.0.0.1:54324` |
| Gateway (`gateway.mjs`) | Node | `127.0.0.1:54321` (`/auth/v1`, `/rest/v1`, `/storage/v1`) |

`setup.sh`:
- generates random secrets into git-ignored files;
- starts Auth and Storage first, so they create the `auth` and `storage` schemas (as on a hosted project);
- applies `supabase/migrations/*.sql` and `seed.sql` **as the `postgres` role**, the same way the hosted SQL Editor and `supabase db push` do;
- writes `e2e/.env.e2e`.

Requirements: Docker with Compose, Node 20.19+, and Chromium for Playwright (`npx playwright install chromium` if it isn't already on the machine).

```bash
npm run e2e:stack          # start (idempotent)
npm run e2e                # builds dist-e2e against the stack, serves it on :4173, runs all specs
npm run e2e:stack:down     # remove containers and volumes
```

The specs share data and run in order (`01` → `09`), so always run the whole suite. Each run uses unique e-mail addresses and markers, so repeated runs on the same stack don't collide. Screenshots of every page at every viewport are written to `e2e/results/screens/`.

### Performance check (optional)
```bash
docker compose -f e2e/stack/docker-compose.yml exec -T db psql -U postgres -d postgres < e2e/stack/scale-seed.sql
npx tsx e2e/perf.mts
```
The seed loads 20,000 published questions, 3,000 students and about 300,000 practice attempts (**local test data only**). Afterwards, recreate the stack (`down`, then `up`) before running the e2e suite again.

## 2. Latest results (2026-12-06, fresh stack)

| Check | Result |
|---|---|
| `npm run typecheck` | pass |
| `npm run lint` | 0 errors; 5 warnings (`react-refresh/only-export-components` in 5 files that export a helper alongside a component; affects dev hot-reload only) |
| `npm test` | 71 / 71 pass (Vitest 4.1.12) |
| `npm run build` | pass |
| `npm run test:db` | 157 / 157 pass |
| `npm run e2e` | **56 / 56 pass, 0 skipped** (4.4 min), including Storage upload and retrieval, text/Word import, bulk edit, Excel export and duplicate |
| Secrets in bundle | service-role key, JWT secret and DB passwords absent from `dist/` and `dist-e2e/` |
| `npm audit --omit=dev` | 4 moderate findings, unchanged from 2026-12-05: one advisory (minimatch ReDoS via `write-excel-file → archiver-node`), in code that is not in the browser bundle. The only new package in this pass is `tsx`, a dev dependency. |

### End-to-end coverage
- **Auth:**
  - registration with e-mail confirmation;
  - login, session survives reload, logout;
  - wrong password;
  - password recovery end to end;
  - sign-up metadata cannot grant a role.
- **Admin (owner):**
  - live overview;
  - create topic;
  - MCQ lifecycle: create draft → preview → publish → edit → unpublish → delete;
  - editor validation;
  - CSV bulk import with invalid rows, duplicates, preview, partial import and row-level report;
  - Excel template accepted, PDF rejected;
  - exam lifecycle: create → configure → select → publish → settings locked → unpublish → republish;
  - appoint a content manager;
  - owner cannot change their own role.
- **Content manager:** manages content, but is denied people, roles and ownership in both the UI and the API.
- **Student:**
  - honest empty dashboard;
  - browse subjects and topics;
  - search;
  - correct and incorrect answers, with explanation and references;
  - review list and bookmarks;
  - practice session;
  - progress, history and analytics survive logout and login;
  - a forged "correct" answer is rejected by the server.
- **Mock exams:**
  - server timer;
  - answers and flags survive a reload;
  - resume keeps the same attempt;
  - navigator, submit confirmation, score and subject analysis;
  - review obeys the exam settings;
  - history;
  - a submitted attempt cannot be changed or re-scored;
  - abandoned attempt finalised as a timeout;
  - a real 1-minute countdown auto-submits;
  - an archived exam disappears for students but their results remain.
- **Question images (`08-media`, against the real Storage API):**
  - an SVG renamed to `.png` is refused, and licence details are required;
  - upload of two images, with type, size and dimensions recorded from the file;
  - a question with five options (answer E), one question image and one explanation image, saved and published from the editor;
  - the preview shows both images;
  - an image in use cannot be deleted;
  - a student who has not answered gets only the question image: signing a link to the explanation image fails, both with and without their login;
  - a student cannot upload to the bucket;
  - in the app, the question image loads first; the explanation image loads after answering; images can be enlarged.
- **Responsive:** 390 px, 820 px and 1366 px, for:
  - all public pages;
  - all student pages;
  - the exam screen;
  - all admin pages.

  There is no horizontal overflow at any width.
- **Security and handover:**
  - anonymous users cannot read private data;
  - one student cannot read another's data;
  - the contact form lands in the admin inbox;
  - suspension blocks the portal and the API, and reactivation restores access;
  - ownership transfers to the client, who revokes the developer.

### Performance at scale (local stack, median of 5)
| Call | Median |
|---|---|
| Practice list, page 1 / page 500 | 80 ms / 77 ms |
| Practice search | 33 ms |
| Unattempted / incorrect filter | 60 ms / 28 ms |
| Student dashboard / analytics / history | 16 / 5 / 6 ms |
| Admin overview | 187 ms (grows with total history; all-time aggregates) |
| Admin students page / search | 8 / 8 ms |
| Admin question bank page / search | 7 / 22 ms |

Every list is paginated on the server. The browser never loads the whole question bank.

## 3. What this does **not** prove
- The checks ran against open-source Supabase components in Docker, not the client's hosted project. The hosted project may run newer Auth and PostgREST versions, and its dashboard settings (Site URL, redirect URLs, SMTP, e-mail confirmation) must be configured by hand.
- E-mail delivery was tested with a local mail catcher, not a real SMTP provider.
- Only Chromium was automated. Safari and Firefox were not tested.
- Real phones were not tested; mobile was checked by viewport emulation.

`npm run test:db` uses plain PostgreSQL, not Supabase, so `supabase/tests/auth_shim.sql` provides minimal stand-ins for the `auth` schema and for the `storage.buckets` / `storage.objects` tables. The storage policies are tested there with direct table access. The e2e spec `08-media` then tests them again through the real Storage API: uploads, signed links and refusals.

## 4. Re-running after a change
Run all four layers in this order:
1. `npm run typecheck && npm run lint && npm test && npm run build`
2. `npm run test:db`
3. `npm run e2e:stack` (or `down` then `up` for a clean slate)
4. `npm run e2e`

## 5. Smoke test on the live site (after deployment)
1. Open the home page. Check the browser console for errors, including any CSP errors.
2. Register a new account, receive the confirmation e-mail, and confirm it.
3. Sign in, answer one question, sign out and back in. The answer is still in History.
4. Request a password reset and complete it from the e-mail.
5. As the owner, open `/admin`, create a draft question, preview it, then delete it.
6. Under **Admin → Image library**, check that uploads work: upload one image, attach it to a draft question, and preview it. Then remove it from the question and delete it. In Supabase → Storage, check that the `question-media` bucket is **private**.
7. Download the import template, then import one row as a draft and delete it.
8. Create a 1-question exam, publish it, take it as the test student, then archive it.
9. Delete the test student account from Supabase → Authentication → Users.
