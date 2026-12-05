# Handover checklist

Follow these steps when the platform moves from the developer to the client.

## Accounts and infrastructure
1. **Supabase:** either transfer the project to the client's organisation (Project Settings → General → Transfer project), or create a new project under the client's account and apply `supabase/migrations` and `supabase/seed.sql` to it.
2. **Hosting** (Vercel, Netlify, …): transfer the project, or redeploy it from the client's account. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_SITE_URL`.
3. **Repository:** transfer it to the client's GitHub organisation.
4. **Domain and SMTP:** both must belong to the client. Update the Supabase Auth Site URL, the redirect URLs and the SMTP settings.
5. **Rotate secrets:** after the transfer, rotate the database password and the JWT secret / API keys in Supabase. Then update the hosting env vars with the new anon key.

## Application ownership
1. The client registers at `/register`.
2. The current owner (the developer) opens **Admin → Team & access**, finds the client's e-mail and makes them **Administrator**.
3. The developer clicks **Make owner** next to the client. The client becomes the sole owner, and the developer becomes an administrator.
4. The client, now the owner, opens **Team & access** and clicks **Revoke** next to the developer. The developer becomes a student with no admin access. The client can also suspend that account under **Students**.
5. Check the **Audit log** on the same page; it records each of these steps.

If the owner account is ever lost, the database owner can recover it in the SQL Editor:
```sql
select public.provision_owner('new-owner@example.com', p_replace_existing => true);
```

## Before launch
- Fill in `src/content/site.ts` (Dr. Ali's profile, contact details and the legal entity) with verified information only.
- Have a lawyer review the Privacy Policy and the Terms.
- Import the question bank, then publish the questions and exams.
- Optionally schedule `finalize_all_expired_attempts` with pg_cron (see the README).
