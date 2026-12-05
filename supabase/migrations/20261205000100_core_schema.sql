-- =============================================================================
-- Focus Brain by Dr. Ali — Core schema
-- Tables, enums, constraints, indexes and timestamp triggers.
-- Security (RLS, grants) is applied in later migrations.
-- =============================================================================

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Enumerations
-- ---------------------------------------------------------------------------
create type public.app_role        as enum ('owner', 'admin', 'content_manager', 'student');
create type public.account_status  as enum ('active', 'suspended');
create type public.content_status  as enum ('draft', 'published', 'archived');
create type public.option_label    as enum ('A', 'B', 'C', 'D');
create type public.difficulty_level as enum ('easy', 'medium', 'hard');
create type public.subject_category as enum ('clinical', 'basic', 'other');
create type public.exam_status     as enum ('draft', 'published', 'archived');
create type public.attempt_status  as enum ('in_progress', 'submitted');
create type public.submission_type as enum ('manual', 'timeout');
create type public.message_status  as enum ('new', 'read', 'resolved');
create type public.practice_mode   as enum ('practice', 'review', 'bookmarks');

-- ---------------------------------------------------------------------------
-- Shared trigger: maintain updated_at
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  email           text not null check (char_length(email) <= 320),
  full_name       text not null default '' check (char_length(full_name) <= 120),
  phone           text check (char_length(phone) <= 30),
  institution     text check (char_length(institution) <= 160),
  training_level  text check (char_length(training_level) <= 80),
  target_exam     text check (char_length(target_exam) <= 120),
  status          public.account_status not null default 'active',
  last_seen_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index profiles_email_idx on public.profiles (lower(email));
create index profiles_created_at_idx on public.profiles (created_at desc);
create index profiles_full_name_trgm on public.profiles using gin (full_name extensions.gin_trgm_ops);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Roles. Exactly one row per user. Never derived from user-editable metadata.
-- ---------------------------------------------------------------------------
create table public.user_roles (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  role        public.app_role not null default 'student',
  granted_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
-- At most one primary owner at any time.
create unique index user_roles_single_owner on public.user_roles ((true)) where role = 'owner';
create index user_roles_role_idx on public.user_roles (role);
create trigger user_roles_updated_at before update on public.user_roles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Subjects & topics
-- ---------------------------------------------------------------------------
create table public.subjects (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(btrim(name)) between 2 and 120),
  slug          text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  description   text check (char_length(description) <= 2000),
  category      public.subject_category not null default 'clinical',
  icon          text not null default 'book-open' check (char_length(icon) <= 60),
  sort_order    integer not null default 0,
  is_published  boolean not null default true,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index subjects_name_ci_key on public.subjects (lower(btrim(name)));
create index subjects_sort_idx on public.subjects (sort_order, name);
create trigger subjects_updated_at before update on public.subjects
  for each row execute function public.set_updated_at();

create table public.topics (
  id            uuid primary key default gen_random_uuid(),
  subject_id    uuid not null references public.subjects (id) on delete restrict,
  name          text not null check (char_length(btrim(name)) between 2 and 120),
  slug          text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  description   text check (char_length(description) <= 2000),
  sort_order    integer not null default 0,
  is_published  boolean not null default true,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (subject_id, slug),
  unique (id, subject_id)            -- target for composite FK from questions
);
create unique index topics_subject_name_ci_key on public.topics (subject_id, lower(btrim(name)));
create index topics_subject_sort_idx on public.topics (subject_id, sort_order, name);
create trigger topics_updated_at before update on public.topics
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Questions
-- ---------------------------------------------------------------------------
create table public.questions (
  id            uuid primary key default gen_random_uuid(),
  subject_id    uuid not null references public.subjects (id) on delete restrict,
  topic_id      uuid,
  stem          text not null check (char_length(btrim(stem)) between 10 and 5000),
  difficulty    public.difficulty_level,
  status        public.content_status not null default 'draft',
  published_at  timestamptz,
  -- Normalised fingerprint used for duplicate detection (case/whitespace-insensitive).
  stem_fingerprint text generated always as (md5(lower(regexp_replace(btrim(stem), '\s+', ' ', 'g')))) stored,
  created_by    uuid references public.profiles (id) on delete set null,
  updated_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  -- A topic, when given, must belong to the question's subject.
  foreign key (topic_id, subject_id) references public.topics (id, subject_id) on delete restrict
);
create unique index questions_fingerprint_key on public.questions (stem_fingerprint);
create index questions_subject_status_idx on public.questions (subject_id, status, created_at desc);
create index questions_topic_status_idx on public.questions (topic_id, status);
create index questions_status_created_idx on public.questions (status, created_at desc);
create index questions_stem_trgm on public.questions using gin (stem extensions.gin_trgm_ops);
create trigger questions_updated_at before update on public.questions
  for each row execute function public.set_updated_at();

create table public.question_options (
  question_id  uuid not null references public.questions (id) on delete cascade,
  label        public.option_label not null,
  body         text not null check (char_length(btrim(body)) between 1 and 1000),
  primary key (question_id, label)
);

-- Answer key & explanation are stored separately so that students can read a
-- question and its options without being able to read the correct answer.
create table public.question_keys (
  question_id     uuid primary key references public.questions (id) on delete cascade,
  correct_option  public.option_label not null,
  explanation     text not null default '' check (char_length(explanation) <= 10000),
  updated_at      timestamptz not null default now(),
  foreign key (question_id, correct_option)
    references public.question_options (question_id, label)
    on delete cascade deferrable initially deferred
);
create trigger question_keys_updated_at before update on public.question_keys
  for each row execute function public.set_updated_at();

create table public.question_references (
  id           uuid primary key default gen_random_uuid(),
  question_id  uuid not null references public.questions (id) on delete cascade,
  citation     text not null check (char_length(btrim(citation)) between 2 and 500),
  url          text check (url is null or (url ~* '^https?://' and char_length(url) <= 1000)),
  sort_order   integer not null default 0
);
create index question_references_question_idx on public.question_references (question_id, sort_order);

-- ---------------------------------------------------------------------------
-- Student learning records
-- ---------------------------------------------------------------------------
create table public.bookmarks (
  user_id      uuid not null references public.profiles (id) on delete cascade,
  question_id  uuid not null references public.questions (id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (user_id, question_id)
);
create index bookmarks_user_created_idx on public.bookmarks (user_id, created_at desc);

create table public.student_attempts (
  id                  bigint generated always as identity primary key,
  user_id             uuid not null references public.profiles (id) on delete cascade,
  question_id         uuid not null references public.questions (id) on delete restrict,
  selected_option     public.option_label not null,
  is_correct          boolean not null,
  mode                public.practice_mode not null default 'practice',
  time_spent_seconds  integer check (time_spent_seconds between 0 and 86400),
  created_at          timestamptz not null default now()
);
create index student_attempts_user_created_idx on public.student_attempts (user_id, created_at desc);
create index student_attempts_user_question_idx on public.student_attempts (user_id, question_id, created_at desc);
create index student_attempts_question_idx on public.student_attempts (question_id);
create index student_attempts_created_idx on public.student_attempts (created_at desc);

-- ---------------------------------------------------------------------------
-- Mock examinations
-- ---------------------------------------------------------------------------
create table public.mock_exams (
  id                 uuid primary key default gen_random_uuid(),
  title              text not null check (char_length(btrim(title)) between 3 and 200),
  description        text check (char_length(description) <= 4000),
  instructions       text check (char_length(instructions) <= 8000),
  duration_minutes   integer not null default 200 check (duration_minutes between 1 and 600),
  question_count     integer not null default 200 check (question_count between 1 and 500),
  pass_percent       numeric(5,2) not null default 50 check (pass_percent between 0 and 100),
  max_attempts       integer check (max_attempts is null or max_attempts between 1 and 100),
  shuffle_questions  boolean not null default false,
  allow_review       boolean not null default true,
  show_explanations  boolean not null default true,
  available_from     timestamptz,
  available_until    timestamptz,
  status             public.exam_status not null default 'draft',
  published_at       timestamptz,
  archived_at        timestamptz,
  created_by         uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (available_until is null or available_from is null or available_until > available_from)
);
create index mock_exams_status_idx on public.mock_exams (status, created_at desc);
create trigger mock_exams_updated_at before update on public.mock_exams
  for each row execute function public.set_updated_at();

create table public.mock_exam_questions (
  exam_id      uuid not null references public.mock_exams (id) on delete cascade,
  question_id  uuid not null references public.questions (id) on delete restrict,
  position     integer not null check (position > 0),
  primary key (exam_id, question_id),
  unique (exam_id, position) deferrable initially deferred
);
create index mock_exam_questions_question_idx on public.mock_exam_questions (question_id);

create table public.exam_attempts (
  id               uuid primary key default gen_random_uuid(),
  exam_id          uuid not null references public.mock_exams (id) on delete restrict,
  user_id          uuid not null references public.profiles (id) on delete cascade,
  attempt_number   integer not null check (attempt_number > 0),
  status           public.attempt_status not null default 'in_progress',
  started_at       timestamptz not null default now(),
  expires_at       timestamptz not null,
  submitted_at     timestamptz,
  submission_type  public.submission_type,
  total_questions  integer not null check (total_questions > 0),
  answered_count   integer check (answered_count >= 0),
  correct_count    integer check (correct_count >= 0),
  score_percent    numeric(5,2) check (score_percent between 0 and 100),
  passed           boolean,
  unique (exam_id, user_id, attempt_number),
  check (expires_at > started_at),
  check ((status = 'submitted') = (submitted_at is not null))
);
-- At most one in-progress attempt per student per exam (prevents duplicate starts).
create unique index exam_attempts_one_active on public.exam_attempts (exam_id, user_id) where status = 'in_progress';
create index exam_attempts_user_idx on public.exam_attempts (user_id, started_at desc);
create index exam_attempts_exam_idx on public.exam_attempts (exam_id, status);
create index exam_attempts_submitted_idx on public.exam_attempts (submitted_at desc) where status = 'submitted';

create table public.exam_answers (
  attempt_id       uuid not null references public.exam_attempts (id) on delete cascade,
  question_id      uuid not null references public.questions (id) on delete restrict,
  position         integer not null check (position > 0),
  selected_option  public.option_label,
  is_flagged       boolean not null default false,
  is_correct       boolean,
  answered_at      timestamptz,
  primary key (attempt_id, question_id),
  unique (attempt_id, position)
);
create index exam_answers_question_idx on public.exam_answers (question_id);

-- ---------------------------------------------------------------------------
-- Website contact messages
-- ---------------------------------------------------------------------------
create table public.contact_messages (
  id          uuid primary key default gen_random_uuid(),
  full_name   text not null check (char_length(btrim(full_name)) between 2 and 120),
  email       text not null check (char_length(email) <= 320 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone       text check (char_length(phone) <= 30),
  subject     text not null check (char_length(btrim(subject)) between 2 and 200),
  message     text not null check (char_length(btrim(message)) between 10 and 5000),
  status      public.message_status not null default 'new',
  handled_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index contact_messages_status_idx on public.contact_messages (status, created_at desc);
create index contact_messages_email_idx on public.contact_messages (lower(email), created_at desc);
create trigger contact_messages_updated_at before update on public.contact_messages
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Operational tables
-- ---------------------------------------------------------------------------
create table public.question_imports (
  id             uuid primary key default gen_random_uuid(),
  file_name      text not null check (char_length(file_name) <= 255),
  mode           text not null check (mode in ('all_or_nothing', 'valid_only')),
  total_rows     integer not null check (total_rows >= 0),
  inserted_rows  integer not null default 0 check (inserted_rows >= 0),
  failed_rows    integer not null default 0 check (failed_rows >= 0),
  rolled_back    boolean not null default false,
  errors         jsonb not null default '[]'::jsonb,
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now()
);
create index question_imports_created_idx on public.question_imports (created_at desc);

create table public.audit_log (
  id           bigint generated always as identity primary key,
  actor_id     uuid references public.profiles (id) on delete set null,
  action       text not null check (char_length(action) <= 80),
  target_type  text check (char_length(target_type) <= 60),
  target_id    text check (char_length(target_id) <= 120),
  details      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index audit_log_created_idx on public.audit_log (created_at desc);
