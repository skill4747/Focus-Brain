-- =============================================================================
-- Row Level Security & privileges
-- Every table in the exposed schema has RLS enabled. Writes to grading-related
-- tables happen only through SECURITY DEFINER functions.
-- =============================================================================

alter table public.profiles            enable row level security;
alter table public.user_roles          enable row level security;
alter table public.subjects            enable row level security;
alter table public.topics              enable row level security;
alter table public.questions           enable row level security;
alter table public.question_options    enable row level security;
alter table public.question_keys       enable row level security;
alter table public.question_references enable row level security;
alter table public.bookmarks           enable row level security;
alter table public.student_attempts    enable row level security;
alter table public.mock_exams          enable row level security;
alter table public.mock_exam_questions enable row level security;
alter table public.exam_attempts       enable row level security;
alter table public.exam_answers        enable row level security;
alter table public.contact_messages    enable row level security;
alter table public.question_imports    enable row level security;
alter table public.audit_log           enable row level security;

-- ---------------------------------------------------------------------------
-- Baseline privileges. Supabase grants ALL to anon/authenticated by default;
-- tighten to the minimum each role needs (RLS still applies on top).
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;

grant select on public.subjects, public.topics to anon;

grant select on
  public.profiles, public.user_roles, public.subjects, public.topics, public.questions,
  public.question_options, public.question_keys, public.question_references, public.bookmarks,
  public.student_attempts, public.mock_exams, public.mock_exam_questions, public.exam_attempts,
  public.exam_answers, public.contact_messages, public.question_imports, public.audit_log
to authenticated;

-- Profile: students may edit only their personal details.
grant update (full_name, phone, institution, training_level, target_exam) on public.profiles to authenticated;

-- Content tables: writable by staff (enforced by RLS below).
grant insert, update, delete on
  public.subjects, public.topics, public.questions, public.question_options,
  public.question_keys, public.question_references, public.mock_exams, public.mock_exam_questions
to authenticated;

grant insert, delete on public.bookmarks to authenticated;
grant update (status, handled_by) on public.contact_messages to authenticated;
grant delete on public.contact_messages to authenticated;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create policy "profiles: read own or staff" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_staff()));

create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- user_roles: read-only from the client; changes go through RPCs.
-- ---------------------------------------------------------------------------
create policy "user_roles: read own or admin" on public.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- ---------------------------------------------------------------------------
-- subjects / topics: public catalogue of published items; staff manage.
-- ---------------------------------------------------------------------------
create policy "subjects: read published" on public.subjects
  for select to anon, authenticated
  using (is_published or (select public.is_staff()));
create policy "subjects: staff insert" on public.subjects
  for insert to authenticated with check ((select public.is_staff()));
create policy "subjects: staff update" on public.subjects
  for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "subjects: admin delete" on public.subjects
  for delete to authenticated using ((select public.is_admin()));

create policy "topics: read published" on public.topics
  for select to anon, authenticated
  using (
    (select public.is_staff())
    or (is_published and exists (select 1 from public.subjects s where s.id = subject_id and s.is_published))
  );
create policy "topics: staff insert" on public.topics
  for insert to authenticated with check ((select public.is_staff()));
create policy "topics: staff update" on public.topics
  for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "topics: staff delete" on public.topics
  for delete to authenticated using ((select public.is_staff()));

-- ---------------------------------------------------------------------------
-- questions & options: active students see published items only.
-- ---------------------------------------------------------------------------
create or replace function public.question_is_visible(p_question_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.questions q
    join public.subjects s on s.id = q.subject_id
    left join public.topics t on t.id = q.topic_id
    where q.id = p_question_id
      and q.status = 'published'
      and s.is_published
      and (t.id is null or t.is_published)
  )
$$;

create policy "questions: students read published" on public.questions
  for select to authenticated
  using (
    (select public.is_staff())
    or (
      status = 'published'
      and (select public.is_active_user())
      and exists (select 1 from public.subjects s where s.id = subject_id and s.is_published)
      and (topic_id is null or exists (select 1 from public.topics t where t.id = topic_id and t.is_published))
    )
  );
create policy "questions: staff insert" on public.questions
  for insert to authenticated with check ((select public.is_staff()));
create policy "questions: staff update" on public.questions
  for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "questions: staff delete" on public.questions
  for delete to authenticated using ((select public.is_staff()));

create policy "question_options: read with question" on public.question_options
  for select to authenticated
  using (
    (select public.is_staff())
    or ((select public.is_active_user()) and public.question_is_visible(question_id))
  );
create policy "question_options: staff write" on public.question_options
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

-- Answer keys and references: staff only (students receive them via RPC after answering).
create policy "question_keys: staff only" on public.question_keys
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "question_references: staff only" on public.question_references
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

-- ---------------------------------------------------------------------------
-- Student-owned records
-- ---------------------------------------------------------------------------
create policy "bookmarks: own read" on public.bookmarks
  for select to authenticated using (user_id = (select auth.uid()));
create policy "bookmarks: own insert" on public.bookmarks
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_active_user()) and public.question_is_visible(question_id));
create policy "bookmarks: own delete" on public.bookmarks
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "student_attempts: own or staff read" on public.student_attempts
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff()));

-- ---------------------------------------------------------------------------
-- Mock exams
-- ---------------------------------------------------------------------------
create policy "mock_exams: students read published" on public.mock_exams
  for select to authenticated
  using ((select public.is_staff()) or (status = 'published' and (select public.is_active_user())));
create policy "mock_exams: staff insert" on public.mock_exams
  for insert to authenticated with check ((select public.is_staff()));
create policy "mock_exams: staff update" on public.mock_exams
  for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "mock_exams: staff delete" on public.mock_exams
  for delete to authenticated using ((select public.is_staff()));

create policy "mock_exam_questions: staff only" on public.mock_exam_questions
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

create policy "exam_attempts: own or staff read" on public.exam_attempts
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff()));

-- Individual exam answers (incl. correctness) are served to students through
-- RPCs that honour each exam's review settings.
create policy "exam_answers: staff read" on public.exam_answers
  for select to authenticated using ((select public.is_staff()));

-- ---------------------------------------------------------------------------
-- Administrative tables
-- ---------------------------------------------------------------------------
create policy "contact_messages: admin read" on public.contact_messages
  for select to authenticated using ((select public.is_admin()));
create policy "contact_messages: admin update" on public.contact_messages
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "contact_messages: admin delete" on public.contact_messages
  for delete to authenticated using ((select public.is_admin()));

create policy "question_imports: staff read" on public.question_imports
  for select to authenticated using ((select public.is_staff()));

create policy "audit_log: admin read" on public.audit_log
  for select to authenticated using ((select public.is_admin()));
