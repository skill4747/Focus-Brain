-- TEST DATA ONLY. Loads ~20k questions, 3k students and ~300k attempts into the LOCAL
-- e2e stack for performance checks (see docs/TESTING.md). Never run against a real project.
--   docker compose -f e2e/stack/docker-compose.yml exec -T db psql -U postgres -d postgres < e2e/stack/scale-seed.sql
--   npx tsx e2e/perf.mts
\timing on
-- 20k published questions
with s as (select id, row_number() over (order by sort_order) rn from public.subjects),
ins as (
  insert into public.questions (subject_id, stem, status, difficulty)
  select (select id from s where rn = 1 + (g % 12)), 'SCALE question ' || g || ' about topic ' || md5(g::text) || ' with a reasonably long clinical stem for realistic size.',
         'draft', (array['easy','medium','hard'])[1 + g % 3]::public.difficulty_level
  from generate_series(1, 20000) g
  returning id)
select count(*) from ins;
insert into public.question_options (question_id, label, body)
select q.id, l::public.option_label, 'Option ' || l from public.questions q cross join unnest(array['A','B','C','D']) l where q.stem like 'SCALE %';
insert into public.question_keys (question_id, correct_option, explanation)
select id, 'A', 'Scale explanation' from public.questions where stem like 'SCALE %';
update public.questions set status = 'published' where stem like 'SCALE %';
-- 3000 students
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_user_meta_data, raw_app_meta_data)
select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', 'scale' || g || '@focusbrain.test', '', now(), now(), now(),
       jsonb_build_object('full_name', 'Scale Student ' || g), '{}'::jsonb
from generate_series(1, 3000) g;
-- 300k practice answers
insert into public.student_attempts (user_id, question_id, selected_option, is_correct, created_at)
select u.id, q.id, 'A', random() < 0.6, now() - (random() * interval '60 days')
from (select id, row_number() over () rn from public.profiles where email like 'scale%') u
cross join lateral (select id from public.questions where stem like 'SCALE %' offset (u.rn * 7) % 19000 limit 100) q;
analyze;
select count(*) as questions from public.questions; select count(*) as profiles from public.profiles; select count(*) as attempts from public.student_attempts;

-- GoTrue rejects NULL token columns on rows inserted directly into auth.users.
update auth.users set confirmation_token = coalesce(confirmation_token, ''), recovery_token = coalesce(recovery_token, ''),
  email_change_token_new = coalesce(email_change_token_new, ''), email_change = coalesce(email_change, ''),
  email_change_token_current = coalesce(email_change_token_current, ''), phone_change = coalesce(phone_change, ''),
  phone_change_token = coalesce(phone_change_token, ''), reauthentication_token = coalesce(reauthentication_token, '')
where email like 'scale%@focusbrain.test';
