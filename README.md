# Focus Brain by Dr. Ali

A medical examination preparation platform: public website, student portal (MCQ practice, bookmarks, mistake review, analytics, timed mock exams) and an admin portal (question bank with bulk edit and Excel export, bulk import from Excel/CSV, Word, text or pasted text, subjects and topics, exam builder, students, messages, team and ownership).

**Stack:** React 19, TypeScript, Vite 7, Tailwind CSS 3, React Router 7, TanStack Query, React Hook Form and Zod, Lucide icons, Recharts, and Supabase (Postgres, Auth, Row Level Security).

> The application needs a Supabase project to work. Until `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set, the public pages still render, but sign-in and the portals show a "Backend connection not configured" screen. No mock data is used anywhere.

---

## 1. Local development

```bash
npm ci                          # exact versions from package-lock.json
cp .env.example .env.local      # then fill in the values (section 2)
npm run dev                     # http://localhost:5173
```

| Script | Purpose |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | Run TypeScript only |
| `npm run lint` | Run ESLint |
| `npm test` | Run unit tests (Vitest) |
| `npm run test:db` | Run the database test suite against a throw-away local PostgreSQL 15+ (needs `initdb`/`pg_ctl` on the machine; see `supabase/tests/run-local.sh`) |
| `npm run e2e:stack` / `npm run e2e:stack:down` | Start / remove a local Supabase-compatible stack in Docker for end-to-end tests |
| `npm run e2e` | Build the app against that stack and run the Playwright browser tests |

`.npmrc` sets `legacy-peer-deps=true`. Vitest 4 lists many optional peer packages, and npm 10 crashes while resolving them (`Cannot read properties of null (reading 'edgesOut')`). The app needs none of them, and the peers it does need (`react-is` for Recharts) are listed explicitly in `package.json`.

See `docs/TESTING.md` for the full verification procedure and the latest results.

## 2. Environment variables

| Variable | Where to find it | Notes |
|---|---|---|
| `VITE_SUPABASE_URL` | Supabase → Project Settings → API → Project URL | Public |
| `VITE_SUPABASE_ANON_KEY` | Supabase → Project Settings → API → `anon` `public` key | Public by design; RLS protects the data |
| `VITE_SITE_URL` | Your production URL, e.g. `https://focusbrain.example` | Used in e-mail confirmation and password-reset links |

**Never** put the `service_role` key in any `VITE_` variable or anywhere in this repository. The frontend never needs it.

## 3. Supabase setup (one time)

1. **Create a project** at supabase.com, choosing a region close to your students.
2. **Apply the migrations** in `supabase/migrations/`, in filename order. Either:
   - use the Supabase CLI: `supabase link --project-ref <ref>`, then `supabase db push`; or
   - open the **SQL Editor** and run each file, in order (`20261205000100_core_schema.sql` through `20261206000400_five_options.sql`).

   Every migration is additive and written to be applied once, in order, to an empty project. `0800` adds the per-row import report, and `0900` stops anyone changing an exam's scoring settings while it is published. The `20261206…` migrations add topic-wise exam analysis (`0100`), a fifth answer option E (`0200`, `0400`) and question images (`0300`).

   `20261206000300_question_media.sql` also creates the **private Storage bucket `question-media`** (PNG, JPEG or WebP, at most 5 MB each) and its access policies on `storage.objects`. You do not need to create the bucket by hand. After applying it, check **Storage → Buckets**: `question-media` must be listed as **private**. Never make it public: the policies are what keep explanation images hidden until a student has answered.
3. **Load the curriculum seed:** run `supabase/seed.sql` in the SQL Editor. It creates the 12 subjects and their standard topics, and is safe to re-run. It inserts **no** questions; add those through the admin portal.
4. **Configure Auth** (Authentication → URL Configuration):
   - **Site URL:** your production URL.
   - **Redirect URLs:** add `https://<your-domain>/app` and `https://<your-domain>/reset-password`, plus the `http://localhost:5173/...` equivalents for development.
   - Authentication → Providers → Email: keep **Confirm email** on (recommended).
   - Authentication → SMTP: configure your own SMTP sender for production. Supabase's built-in sender is heavily rate-limited.
5. **Create the owner account:**
   1. Register normally on the website's `/register` page. Every new account is a student.
   2. In the SQL Editor, run:
      ```sql
      select public.provision_owner('owner@example.com');
      ```
      This function cannot be called from the website or the API: it is executable only by the database owner in the SQL Editor. It refuses if an owner already exists (pass `p_replace_existing => true` only for disaster recovery).
   3. Sign out and sign in again. The admin portal is available at `/admin`.
6. **Set the database time zone** so the daily activity charts group days by local time, not UTC. Use your IANA zone name:
   ```sql
   alter database postgres set timezone to 'Region/City';   -- e.g. 'Europe/London'
   ```
   New connections pick it up automatically.
7. **Optional: scheduled clean-up of abandoned exams.** Expired attempts are finalised automatically whenever a student or admin next touches them, and admins have a "Finalise expired attempts" action. To finalise them on a schedule as well, enable the `pg_cron` extension and run:
   ```sql
   select cron.schedule('finalize-expired-exams', '*/5 * * * *', $$select public.finalize_all_expired_attempts()$$);
   ```

## 4. Deployment

This is a static single-page app. Build with `npm run build` and serve `dist/`.

- **Vercel:** `vercel.json` (SPA rewrites and security headers) is included. Set the three env vars in the project settings.
- **Cloudflare (Workers static assets):** `wrangler.jsonc` serves `dist` with SPA fallback (`not_found_handling: single-page-application`); `public/_headers` sets the security headers. Build command `npm run build`, deploy command `npx wrangler deploy`. Do not add a `/* /index.html 200` rule to `public/_redirects`: Cloudflare rejects it as an infinite loop. Cloudflare Pages needs no rule either (it falls back to `index.html` when there is no `404.html`).
- **Netlify:** `netlify.toml` (SPA rule) and `public/_headers` are included. Build command `npm run build`, publish directory `dist`.
- **Any other host:** rewrite unknown paths to `/index.html`, and copy the headers from `public/_headers`.

**Content Security Policy.** The headers allow the browser to talk to `https://*.supabase.co` only. If you put Supabase behind a custom domain (e.g. `api.your-domain.com`), add that origin to `connect-src` in **both** `vercel.json` and `public/_headers`. Otherwise sign-in will fail with a CSP error in the browser console.

**Custom domain.** Add the domain in your host's dashboard and create the DNS records it shows (usually an `A`/`ALIAS` record for the apex and a `CNAME` for `www`). Then update `VITE_SITE_URL`, redeploy, and change the Supabase Auth **Site URL** and **Redirect URLs** to the new domain. Full steps are in `docs/HANDOVER.md`.

## 5. Roles and access

| Role | Can |
|---|---|
| **Owner** (exactly one) | Everything an admin can, plus appoint/remove administrators and transfer ownership |
| **Administrator** | Content, exams, students (suspend/reactivate), messages, appoint content managers, audit log |
| **Content Manager** | Questions, import, image library, subjects/topics, exams. No student or staff management |
| **Student** | Own practice, bookmarks, exams and analytics |

- Roles live in the `user_roles` table and are enforced by Postgres RLS and `SECURITY DEFINER` functions. Frontend checks only control what is displayed.
- Sign-up metadata is never used for authorisation. Every new account is a student.
- There is no public admin registration. Staff are appointed under **Admin → Team & access** after they register.
- Nobody can change their own role. The owner's role can change only through ownership transfer.

See `docs/SECURITY.md` for the full model and `docs/HANDOVER.md` for transferring the platform to the client.

## 6. Content still needed from the client

All of this is edited in `src/content/site.ts`. Fields left as `null` show clearly marked placeholders; nothing is invented.

- Dr. Ali: title, photo (put it in `public/images/` and reference it as `/images/…`), biography, qualifications, experience, achievements, message
- Contact: e-mail, phone, WhatsApp, address, hours
- Legal: the operating entity's name and jurisdiction; the Privacy Policy and Terms texts **must be reviewed by a lawyer** before launch
- The question bank itself, imported through **Admin → Bulk import** (download the template there)
- Question images (clinical photographs, radiographs, histology, diagrams): uploaded under **Admin → Image library**, each with alt text, credit and licence. Only upload images Focus Brain owns or has written permission to use.

## 7. Project structure

```
src/
  app/navigation.ts          sidebar configuration for both portals
  App.tsx, main.tsx          routes (lazy-loaded) and providers
  components/ui              design-system primitives (Button, Form, Card, Table, Modal, Toast…)
  components/layout          PublicLayout, AppShell
  components/charts          Recharts wrappers
  content/                   client-supplied copy (site.ts), bundled public-domain plates (anatomy.ts)
  features/public            website pages
  features/auth              provider, guards, login/register/recovery
  features/student           portal pages, practice components, exam engine UI
  features/admin             admin pages, import pipeline (import/)
  features/media             question images: upload checks, image library, picker, display
  lib/                       Supabase client, env, utils, errors
  types/                     database and RPC payload types
supabase/
  migrations/                schema, roles, RLS, RPCs, grants
  seed.sql                   subjects and topics
  tests/                     SQL test suite and local runner
e2e/                         Playwright tests, local Supabase stack (stack/), perf script and scale seed
docs/                        security model, handover and operations, testing, release report
```

### Regenerating database types
`src/types/database.ts` is maintained by hand to match the migrations. After schema changes you can generate it instead:
`supabase gen types typescript --project-id <ref> > src/types/database.gen.ts`, then reconcile the two.
