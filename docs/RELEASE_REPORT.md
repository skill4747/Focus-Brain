# Final acceptance report: Focus Brain by Dr. Ali

Date: 2026-12-05, updated 2026-12-06 (see the update section below).

**How verification was done.** No credentials for the client's Supabase project were available. All database, auth and end-to-end verification therefore ran against a **local Supabase-compatible stack** built from Supabase's own open-source images (see `docs/TESTING.md` §1). **No live project was touched or verified.** Every result below was produced by a command that was actually run; reproduction steps are in `docs/TESTING.md`.

---

## Update 2026-12-06 (2): admin tools

- **More ways to add MCQs.** Bulk import now takes, besides Excel/CSV: a Word (.docx) or text (.txt) file, or text pasted into the page. Questions are written as numbered items with options `A.`–`D.` (`E.` optional) and `Answer: X` (or a `*` on the correct option), with optional `Explanation:`, `Topic:`, `Difficulty:`, `Reference:` and `Subject:` lines. The text goes through the same validation, duplicate check and server-side import as a spreadsheet. Word's automatic list numbering is not part of the document text, so numbers and letters must be typed. Word files are read with `mammoth` (new dependency, loaded only on the import page).
- **Admin control of the question bank.** Bulk edit of subject, topic and difficulty for up to 500 selected questions (new function `admin_bulk_update_questions`, staff only, audited), next to the existing bulk publish/unpublish/archive/delete. Export of the selected questions, or all questions matching the filters, to Excel or CSV in the import template layout (so an export can be edited and re-imported). Duplicate a question from the editor.
- **Images.** Question images are shown on a white card with a title, a visible "Enlarge" control and the credit line.
- Results on a fresh local stack: unit 71/71, database 157/157, e2e 56/56, typecheck and build pass, lint 0 errors. These are local-stack results; the live Supabase project has not been tested.

## Update 2026-12-06: production completion pass

This pass completed the production feature set, with no demo or presentation-only content. An earlier draft of a demo environment, with 45 unverified sample MCQs and a demo banner, was **removed before commit**. Nothing from it is in the repository or in the question bank.

**New in this pass**
- **Question images, end to end** (migration `20261206000300`, `src/features/media`):
  - a private Supabase Storage bucket `question-media` (PNG, JPEG or WebP; at most 5 MB);
  - an image catalogue with required alt text, credit and licence, plus an optional source address;
  - **Admin → Image library**: upload, with the file type checked from its content (SVG and renamed files are refused); preview; search and subject filter; edit details; see where an image is used; delete only when it is unused;
  - the question editor can attach images to the question or to the explanation, reorder them, and preview them;
  - students see images in practice, mock exams, exam review and history, through one-hour signed links. Explanation images appear only after answering, and never during an open exam. The rules are in `docs/SECURITY.md`.
- **Four or five answer choices**: options A–D are required and E is optional (migrations `0200` and `0400`). Supported in the editor, in bulk import (new optional "Option E" column), in practice, in exams (keyboard shortcuts only for options the question has) and in the explanation format.
- **Topic-wise exam analysis**, a revision plan on the result page, and a rebuilt student dashboard showing next steps, weak areas, subject progress and activity. All of it is computed from the student's real records (migration `0100`).
- **Structured explanations**: headed sections, notes for each option, and the student's own answer highlighted.
- **Licensed anatomical images on the public site and subject pages**: 12 plates, each public domain (or CC0) and checked on its Wikimedia Commons page. Author, work, licence and source are listed on `/image-credits`. They cover the nervous, cardiovascular, respiratory (radiograph), digestive, renal/urinary, reproductive and musculoskeletal systems, plus the eye and ear. None of the images were relabelled or altered beyond cropping, resizing and format conversion (the radiograph was also converted to greyscale).
- **Local test stack**: now includes the official Supabase Storage service (`supabase/storage-api:v1.104.3`), so upload and retrieval are tested against the real Storage API.

**Results of this pass** (all actually run; the e2e suite ran on a freshly created stack):

| Check | Result |
|---|---|
| `tsc -b` (strict) | 0 errors |
| ESLint | 0 errors, 5 warnings (unchanged, dev hot-reload only) |
| Unit (Vitest) | 66 / 66 |
| Database (`test:db`) | 152 / 152 |
| End-to-end (Playwright) | 53 / 53 on a freshly created stack (4.3 min), 0 skipped; includes the new `08-media` spec and the image library and credits pages at 3 viewports |
| Production build | success |
| Secret scan of `dist/` and `dist-e2e/` | service-role key, JWT secret and DB password not found |

**Test fix.** One existing test (`04`, forged-answer check) assumed that "Imported question 4" was still unanswered, but the practice-session test answers whichever question comes first. When the suite was re-run on the same stack, this occasionally failed. The test now picks a question that the student has not answered.

**Still not verified**
- Nothing was run against the client's hosted Supabase project:
  - the migrations, including the bucket and storage policies, have not been applied there;
  - after applying them, confirm in the dashboard that `question-media` is private.
- **Image backups.** Supabase database backups do not include Storage files, so the bucket needs its own backup (`docs/HANDOVER.md` §7). That procedure has not been exercised.
- **Image categories without a bundled image:** histology and pathology. No suitable public-domain or CC0 image was obtained during this pass. These, and all clinical images for questions, should come from the client's own licensed material through the Image library.
- **The question bank:** it is empty in production and must be supplied by the client. No questions were created or imported.

---

## A. Completed features
- **Public site:**
  - home, about, about Dr. Ali, subjects, contact (form stored in the database), privacy, terms;
  - login, registration, forgot/reset password.
- **Student portal:**
  - dashboard;
  - subjects and topics;
  - MCQ practice with filters (all / unattempted / attempted / incorrect / correct / bookmarked) and search;
  - practice sessions;
  - instant server-graded feedback with explanation and references;
  - bookmarks, mistake review, history, analytics;
  - timed mock exams with navigator, flags, resume, auto-submit, results, subject breakdown and review;
  - profile.
- **Admin portal:**
  - overview;
  - question bank (create, preview, publish, edit, unpublish, archive, delete);
  - bulk CSV/Excel import with template, column mapping, validation, duplicate detection, preview, partial or all-or-nothing import, and a downloadable per-row report;
  - subjects and topics;
  - exam builder: settings, question selection, autofill and reorder, preview, publish/unpublish/archive, results;
  - students (detail, suspend/reactivate);
  - messages inbox;
  - team and roles, ownership transfer, audit log;
  - "finalise expired exams".
- **Roles:** owner (exactly one), administrator, content manager, student.

### Added or fixed in this QA pass
- **Mobile admin overflow:** tables inside grid columns overflowed by 17 px. Fixed with `min-w-0` on `Card`.
- **Bulk import traceability** (migration `0800`, UI): each import now records which spreadsheet rows became which questions. The result screen and import history offer a full per-row CSV report.
- **Published exam scoring rules** were locked only in the UI. Migration `0900` adds a database trigger, and the editor shows the locked values read-only.
- **Exam editor save bug:** disabled form fields were submitted as `undefined`. The affected inputs are no longer disabled fields.
- **Supabase client types:** fixed `never` inference.
- **Dependency upgrades for security advisories:**
  - zod 3 → 4.6.7 (code migrated);
  - write-excel-file → 4.1.3;
  - vitest 3 → 4.1.12 (critical dev advisory).
- **Missing peer:** `react-is` declared explicitly.
- **Security headers:** a CSP and other headers for Vercel (`vercel.json`) and Netlify/Cloudflare (`public/_headers`).
- **Test coverage:** a Playwright e2e suite (50 tests) plus its local stack, scale seed and perf script. Strict typecheck now also covers the e2e code.

## B. Verified features
Verified by automated tests that pass:
- unit: 36 / 36;
- database: 116 / 116;
- end-to-end: 50 / 50 on a freshly created stack, 0 skipped, 0 flaky.

The e2e coverage is listed in `docs/TESTING.md` §2. It includes the full MCQ lifecycle, bulk import, the exam lifecycle, the 20-step student journey with persistence across logout/login, the content-manager restrictions, and the ownership handover.

## C. Database and migration status
- Nine migrations (`0100`–`0900`) plus `seed.sql` apply cleanly, in order, as the `postgres` role on `supabase/postgres:15.8.1.085`. They also apply on plain PostgreSQL (`test:db`).
- `0800` and `0900` are **additive** (a new column with a default, a replaced function, a new trigger). They are safe to apply to a project that already has `0100`–`0700`. Neither deletes or rewrites data.
- Every relationship has foreign keys and check constraints. Indexes back every paginated list, search and filter: verified at 20k questions, 3k students and 300k attempts, with every student call under 100 ms (median).
- **Not done:** no migration has been applied to the client's hosted project.

## D. Auth and roles
- Registration with e-mail confirmation, login, session persistence, logout, and password recovery all pass end to end against GoTrue v2.177.0 with a mail catcher.
- New accounts are always students. Sign-up metadata cannot grant a role (tested in both the DB suite and e2e).
- There is no public admin registration. The first owner is created only from the SQL Editor (`provision_owner`).
- Staff appointment, the content-manager limits, the owner self-demotion block, ownership transfer and developer revocation are all tested.

## E. Security and RLS audit
- **RLS:** every `public` table has RLS enabled. Every UPDATE/ALL policy has a `WITH CHECK`. Anon can only read published subjects and topics, and send the contact form through an RPC.
- **Answer keys:** they sit in staff-only tables. Students get them only after answering, and never during an exam.
- **Exam records:** no direct client writes. Scoring is server-side, submission is idempotent, and changes after submission or time-up are rejected (tested by calling the API directly).
- **Function hygiene:** `SECURITY DEFINER` functions use an empty `search_path`, and internal functions cannot be executed by `authenticated` or `anon`.
- **Suspension:** a suspended account loses all API access immediately.
- **Secrets:** no service-role key, JWT secret or database password in the built bundles (searched for). Only the public URL and anon key are present.
- **Browser hardening:** the CSP and security headers were served and exercised with no violations.
- **Audit:** `npm audit --omit=dev` reports 4 moderate findings, one advisory (minimatch ReDoS) inside `write-excel-file`'s Node-only zip code. That code is not in the browser bundle.

## F. Bulk import testing
Tested in e2e:
- CSV with 8 valid and 4 invalid rows:
  - missing fields, bad answer letter, duplicate inside the file;
  - row-level errors in the preview;
  - all-or-nothing blocked while errors exist;
  - partial import of the valid rows;
  - summary counts;
  - per-row report with question IDs;
  - imported questions reachable from the report.
- Re-importing the same file flags every row as a duplicate of an existing question.
- The Excel template downloads and re-imports.
- A PDF is rejected.

The database repeats every validation, and a failed all-or-nothing import rolls back (DB test). The 2,000-row limit is enforced in both the client and the database function; it is implemented but not covered by a test.

## G. Student workflows
All pass in e2e:
- empty dashboard with no invented numbers;
- browse, search and answer;
- feedback, explanation and references;
- review list, bookmarks, practice session;
- history and analytics reflect real records after logout and login;
- a forged correct answer is rejected.

Cross-student data access is denied.

## H. Mock exam testing
All pass in e2e:
- start with a server timer;
- answers and flags persist across a reload;
- resume reuses the same attempt;
- navigator, submit confirmation, score, pass/fail and subject analysis;
- review obeys `allow_review` and `show_explanations`;
- history;
- tamper attempts rejected;
- an abandoned attempt finalised as a timeout;
- a real 1-minute exam auto-submits on the countdown;
- archiving hides the exam but keeps results;
- scoring settings locked while published (UI and database).

## I. Desktop and mobile testing
- Every public, student, exam and admin page was checked at 390 px, 820 px and 1366 px in Chromium, with no horizontal overflow (an automated assertion). Screenshots are in `e2e/results/screens/`, regenerated on each run.
- **Not tested:** Safari, Firefox and physical devices.

## J. TypeScript, lint and build results
| Check | Result |
|---|---|
| `tsc -b` (app + config + e2e, strict) | 0 errors |
| ESLint | 0 errors, 5 warnings (`react-refresh/only-export-components`; dev hot-reload only) |
| Vite production build | success |

## K. Known bugs and limitations
- **No known functional bugs.** All automated checks pass.
- **Admin overview aggregates:** they are computed over all history (~190 ms at 300k attempts) and will slow gradually as data grows. Pre-aggregation can be added later if needed.
- **Daily charts:** they group by the database time zone (UTC by default). Set it at launch (README §3, step 6).
- **Suspended students:** the practice list returns an empty list rather than an error (RLS filtering). Every other call returns 403.
- **npm install:** `.npmrc` uses `legacy-peer-deps=true` to work around an npm 10 resolver crash with Vitest 4's optional peers.
- **Test coverage limits:** browser and device coverage is limited as described in section I. Real SMTP delivery is untested.

## L. External configuration required
- **Supabase project** (client account):
  - apply all migrations (`20261205000100` … `20261206000400`) and `seed.sql`, then confirm the `question-media` bucket is private;
  - Auth Site URL and Redirect URLs;
  - e-mail confirmation on;
  - production SMTP;
  - database time zone;
  - optional pg_cron job.
- **Hosting:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SITE_URL`.
- **Domain:** DNS records, plus SPF, DKIM and DMARC for the mail sender.
- **GitHub:** a client-owned repository. The local repository has no remote yet.
- **Client content in `src/content/site.ts`:** all currently `null` and shown as marked placeholders:
  - Dr. Ali's title, photo, biography, qualifications, experience, achievements and message;
  - contact e-mail, phone, WhatsApp, address and hours;
  - legal entity name and jurisdiction.

  None of this was invented.
- **Legal:** a lawyer must review the Privacy Policy and the Terms.
- **Question bank:** must be imported.

## M. Exact remaining steps before release
1. Create the client's private GitHub repository and push (`docs/HANDOVER.md` §1).
2. Create (or transfer) the Supabase project and apply the migrations and seed (README §3).
3. Configure the Auth URLs, SMTP and database time zone.
4. Deploy to the host with the three env vars, and connect the domain (`docs/HANDOVER.md` §3–4).
5. Register the developer and client accounts. Run `provision_owner` for the first owner.
6. Fill in `src/content/site.ts` with verified information, get legal review, and redeploy.
7. Import and publish the question bank, then create and publish exams.
8. Run the live smoke test (`docs/TESTING.md` §5).
9. Transfer ownership in the app, revoke the developer, and rotate keys and passwords (`docs/HANDOVER.md` §5–6). **This has not been done.** It was verified only in the local test stack.
10. Confirm backups are enabled, and take the first manual export (`docs/HANDOVER.md` §7).
