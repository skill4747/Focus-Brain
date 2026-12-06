# Security model

## Principles
- **The database is the security boundary.** Every table in `public` has RLS enabled. Default privileges are revoked, and access is granted table by table, column by column and function by function (`20261205000300_rls_policies.sql`, `20261205000700_function_grants.sql`).
- **Roles come from `public.user_roles`**, one row per user, which no client can write. A unique partial index allows only one owner. Helper functions (`is_staff()`, `is_admin()`, `is_owner()`) are `SECURITY DEFINER` with an empty `search_path`, and they also check that the account is `active`.
- **`raw_user_meta_data` is never trusted.** The sign-up trigger reads only the name and phone from it, and always creates a `student`.
- **No service-role key in the frontend.** The browser uses only the anon key. Privileged work runs in database functions that check the caller's role first.

## Students cannot see answers early
- Correct answers and explanations are in `question_keys`, and references are in `question_references`. Only staff can select from either table.
- Students receive the solution from `submit_practice_answer` / `get_question_solution` only after they have answered, and never for questions in an exam they are currently sitting.
- Exam review (`get_exam_review`) respects each exam's `allow_review` and `show_explanations` settings.

## Exam integrity
- Attempts are created only by `start_exam_attempt`, which takes an advisory lock, enforces the availability window and the attempt limit, and allows one active attempt per exam (a unique partial index).
- Time is measured on the server: `expires_at` is set at start, and answers are accepted only until then plus a 20-second network grace.
- Students cannot write to `exam_attempts` or `exam_answers` directly. Scoring happens in `finalize_exam_attempt`, which cannot be called by clients. Submission is idempotent, and a submitted attempt cannot be modified.
- Expired attempts are auto-submitted lazily, or by `finalize_all_expired_attempts` (cron or admin).
- Once an exam leaves draft, a trigger (`mock_exams_settings_lock`, migration `0900`) rejects changes to its duration, question count, pass mark, attempt limit and question order, so students who sat the same exam were scored under the same rules. Wording, availability window and review options stay editable. To change scoring, move the exam back to draft first.

## Question images (Storage)
Migration `20261206000300_question_media.sql` sets up question images.
- **Private bucket.** Files are stored in the bucket `question-media`, which is not public. The bucket accepts only `image/png`, `image/jpeg` and `image/webp`, up to 5 MB. The browser also checks the real file type from its first bytes, so an SVG or HTML file renamed to `.png` is refused. SVG is never accepted, because it can carry scripts.
- **Catalogue.** Each file has a row in `public.media_assets` that records its required alt text, credit and licence, plus an optional source address. Staff can read the table; nobody else can. Writes go only through `admin_save_media_asset`, `admin_delete_media_asset` and `admin_set_question_media`. Each of these first checks that the caller is staff. A new catalogue entry takes the file's type and size from Storage, not from the client. Creating and deleting images is written to `audit_log`.
- **Who can read a file.** A policy on `storage.objects` calls `media_object_readable(name)`, and `get_question_media()` applies the same rule:
  - staff can read every file;
  - question images follow the visibility of their question: published (or part of the student's own exam attempt), for active accounts only;
  - explanation images follow the solution rules: visible only after the student answered the question in practice, or after a submitted exam whose review shows explanations;
  - explanation images are never shown while the question is part of an exam the student is currently sitting;
  - anonymous visitors and suspended accounts can read nothing.
- **Signed links.** The app shows each file through a signed link that expires after one hour. Storage checks the policy above before it signs a link.
- **Deleting.** An image that is attached to a question cannot be deleted. Remove it from those questions first.

## Role management
- `provision_owner()` is callable only from the SQL Editor.
- `admin_set_user_role()`:
  - only staff may call it;
  - only the owner may grant or revoke `admin`;
  - nobody may change their own role;
  - the owner's role can change only through `transfer_ownership()`.
- `transfer_ownership()`: only the owner may call it, and only towards an active administrator. The previous owner becomes an administrator.
- Suspending an account (`admin_set_user_status`) immediately blocks every RLS policy and RPC for that user, because the role helpers require `status = 'active'`.
- Every role change, ownership transfer and account status change is written to `audit_log`, which only admins can read and which nobody can write directly. Each bulk import is recorded in `question_imports` with its error report and, since migration `0800`, the row number and new question ID of every row that was imported.

## Contact form abuse protection
`submit_contact_message()`:
- silently drops honeypot hits and forms submitted in under 2.5 s;
- allows at most 3 messages per e-mail address per hour, and 50 messages per 10 minutes in total.

Anonymous users cannot read or write the table directly.

## Browser hardening
`vercel.json` and `public/_headers` send:
- a Content Security Policy: scripts from the site itself only, network access only to the site and `*.supabase.co`, no framing, no plugins;
- `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, a strict `Referrer-Policy`, HSTS and a restrictive `Permissions-Policy`.

The production build was served under this policy and exercised in a browser, with no CSP violations.

## Secrets
- The built JavaScript contains only the public Supabase URL and anon key. The release check searched both builds for the service-role key, the JWT secret and the database passwords of the test stack, and found none of them.
- The e2e stack generates its own random secrets into git-ignored files (`e2e/stack/.env`, `e2e/.env.e2e`).

## Verified by tests
`supabase/tests/database.test.sql` makes 152 assertions, covering among others:
- self-promotion via metadata or a direct table write;
- answer-key leakage;
- cross-student data access;
- exam tampering after submission or after the time limit;
- import rollback;
- ownership transfer and revocation of developer access;
- the exam settings lock;
- question images: upload and catalogue rights, the private bucket and its limits, stem and explanation visibility (in practice, during an open exam and after submission), anonymous access, deletion of images in use;
- the optional fifth option E in the editor function and in bulk import.

The Playwright suite in `e2e/` repeats the critical paths through the real UI and API against a local Supabase-compatible stack. See `docs/TESTING.md`.
