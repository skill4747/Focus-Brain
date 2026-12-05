-- =============================================================================
-- Administration functions: content authoring, bulk import, exam assembly,
-- analytics, student management and team overview.
-- Every function verifies the caller's role from public.user_roles.
-- =============================================================================

create or replace function public.slugify(p_text text)
returns text language sql immutable set search_path = ''
as $$
  select nullif(btrim(regexp_replace(lower(coalesce(p_text, '')), '[^a-z0-9]+', '-', 'g'), '-'), '')
$$;

create or replace function public.stem_fingerprint(p_stem text)
returns text language sql immutable set search_path = ''
as $$
  select md5(lower(regexp_replace(btrim(coalesce(p_stem, '')), '\s+', ' ', 'g')))
$$;

-- ---------------------------------------------------------------------------
-- Create or update a complete question (question + options + key + references)
-- in one transaction.
-- payload: { id?, subject_id, topic_id?, stem, difficulty?, status,
--            options: {A,B,C,D}, correct_option, explanation?,
--            references?: [{citation, url?}] }
-- ---------------------------------------------------------------------------
create or replace function public.admin_save_question(p_payload jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_id      uuid := nullif(p_payload ->> 'id', '')::uuid;
  v_subject uuid := nullif(p_payload ->> 'subject_id', '')::uuid;
  v_topic   uuid := nullif(p_payload ->> 'topic_id', '')::uuid;
  v_stem    text := btrim(coalesce(p_payload ->> 'stem', ''));
  v_status  public.content_status := coalesce(nullif(p_payload ->> 'status', ''), 'draft')::public.content_status;
  v_diff    public.difficulty_level := nullif(p_payload ->> 'difficulty', '')::public.difficulty_level;
  v_correct public.option_label := nullif(upper(btrim(coalesce(p_payload ->> 'correct_option', ''))), '')::public.option_label;
  v_expl    text := btrim(coalesce(p_payload ->> 'explanation', ''));
  v_opts    jsonb := coalesce(p_payload -> 'options', '{}'::jsonb);
  v_refs    jsonb := coalesce(p_payload -> 'references', '[]'::jsonb);
  v_label   text;
  v_distinct int;
begin
  perform public.assert_staff();

  if v_subject is null or not exists (select 1 from public.subjects where id = v_subject) then
    raise exception 'Please choose a valid subject.' using errcode = '22023';
  end if;
  if v_topic is not null and not exists (select 1 from public.topics where id = v_topic and subject_id = v_subject) then
    raise exception 'The selected topic does not belong to the selected subject.' using errcode = '22023';
  end if;
  if char_length(v_stem) not between 10 and 5000 then
    raise exception 'Question text must be between 10 and 5000 characters.' using errcode = '22023';
  end if;
  foreach v_label in array array['A', 'B', 'C', 'D'] loop
    if char_length(btrim(coalesce(v_opts ->> v_label, ''))) not between 1 and 1000 then
      raise exception 'Option % is required (max 1000 characters).', v_label using errcode = '22023';
    end if;
  end loop;
  select count(distinct lower(btrim(v_opts ->> l))) into v_distinct from unnest(array['A', 'B', 'C', 'D']) l;
  if v_distinct < 4 then
    raise exception 'All four options must be different.' using errcode = '22023';
  end if;
  if v_correct is null then
    raise exception 'Please select the correct answer.' using errcode = '22023';
  end if;
  if char_length(v_expl) > 10000 then
    raise exception 'Explanation is too long (max 10000 characters).' using errcode = '22023';
  end if;
  if jsonb_typeof(v_refs) <> 'array' or jsonb_array_length(v_refs) > 10 then
    raise exception 'Up to 10 references are allowed.' using errcode = '22023';
  end if;

  begin
    if v_id is null then
      insert into public.questions (subject_id, topic_id, stem, difficulty, status, created_by, updated_by)
      values (v_subject, v_topic, v_stem, v_diff, v_status, v_uid, v_uid)
      returning id into v_id;
    else
      update public.questions
         set subject_id = v_subject, topic_id = v_topic, stem = v_stem, difficulty = v_diff,
             status = v_status, updated_by = v_uid
       where id = v_id;
      if not found then
        raise exception 'Question not found.' using errcode = 'P0002';
      end if;
    end if;
  exception when unique_violation then
    raise exception 'An identical question already exists in the question bank.' using errcode = '23505';
  end;

  insert into public.question_options (question_id, label, body)
  select v_id, l::public.option_label, btrim(v_opts ->> l) from unnest(array['A', 'B', 'C', 'D']) l
  on conflict (question_id, label) do update set body = excluded.body;

  insert into public.question_keys (question_id, correct_option, explanation)
  values (v_id, v_correct, v_expl)
  on conflict (question_id) do update set correct_option = excluded.correct_option, explanation = excluded.explanation;

  delete from public.question_references where question_id = v_id;
  insert into public.question_references (question_id, citation, url, sort_order)
  select v_id, btrim(r ->> 'citation'), nullif(btrim(coalesce(r ->> 'url', '')), ''), ord::int
  from jsonb_array_elements(v_refs) with ordinality as x(r, ord)
  where nullif(btrim(coalesce(r ->> 'citation', '')), '') is not null;

  return v_id;
end;
$$;

-- Bulk status change (publish / unpublish / archive).
create or replace function public.admin_set_question_status(p_ids uuid[], p_status public.content_status)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_n integer;
begin
  perform public.assert_staff();
  if p_ids is null or cardinality(p_ids) = 0 then
    return 0;
  end if;
  if cardinality(p_ids) > 500 then
    raise exception 'Select at most 500 questions at a time.' using errcode = '22023';
  end if;
  update public.questions set status = p_status, updated_by = auth.uid()
  where id = any (p_ids) and status is distinct from p_status;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- Which of these question texts already exist? (used by the import preview)
create or replace function public.admin_check_duplicates(p_stems text[])
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.assert_staff();
  if cardinality(p_stems) > 5000 then
    raise exception 'Too many rows.' using errcode = '22023';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object('index', s.ord - 1, 'question_id', q.id, 'status', q.status)), '[]'::jsonb)
    from unnest(p_stems) with ordinality as s(stem, ord)
    join public.questions q on q.stem_fingerprint = public.stem_fingerprint(s.stem)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Bulk import. Every row is validated server-side; nothing is silently skipped.
--   p_mode = 'all_or_nothing' → if any row fails, nothing is inserted.
--   p_mode = 'valid_only'     → valid rows are inserted, failures are reported.
-- Row object keys: row, subject, topic, stem, option_a..option_d, correct,
--                  explanation, references, difficulty, status
-- ---------------------------------------------------------------------------
create or replace function public.admin_import_questions(
  p_rows                  jsonb,
  p_file_name             text,
  p_mode                  text default 'all_or_nothing',
  p_create_missing_topics boolean default false,
  p_default_status        public.content_status default 'draft'
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid         uuid := auth.uid();
  v_total       integer;
  v_inserted    integer := 0;
  v_failed      integer := 0;
  v_rolled_back boolean := false;
  v_errors      jsonb := '[]'::jsonb;
  v_row_errors  jsonb;
  v_seen        jsonb := '{}'::jsonb;
  v_row         jsonb;
  v_idx         bigint;
  v_rownum      integer;
  v_subject_txt text;
  v_topic_txt   text;
  v_subject     uuid;
  v_topic       uuid;
  v_stem        text;
  v_fp          text;
  v_correct     text;
  v_diff        text;
  v_status      text;
  v_expl        text;
  v_label       text;
  v_opt         text;
  v_distinct    integer;
  v_qid         uuid;
  v_ref         text;
  v_ref_order   integer;
  v_slug        text;
  v_import_id   uuid;
  v_dup         uuid;
begin
  perform public.assert_staff();
  if p_mode not in ('all_or_nothing', 'valid_only') then
    raise exception 'Unknown import mode.' using errcode = '22023';
  end if;
  if p_default_status not in ('draft', 'published') then
    raise exception 'Imported questions can be saved as draft or published only.' using errcode = '22023';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Invalid import payload.' using errcode = '22023';
  end if;
  v_total := jsonb_array_length(p_rows);
  if v_total = 0 then
    raise exception 'The file contains no question rows.' using errcode = '22023';
  end if;
  if v_total > 2000 then
    raise exception 'A single import may contain at most 2000 rows. Please split the file.' using errcode = '22023';
  end if;

  begin  -- savepoint: everything inside can be rolled back as a unit
    for v_row, v_idx in select e, i from jsonb_array_elements(p_rows) with ordinality as t(e, i) loop
      v_rownum     := coalesce(nullif(v_row ->> 'row', '')::integer, v_idx::integer + 1);
      v_row_errors := '[]'::jsonb;
      v_subject    := null;
      v_topic      := null;

      -- Subject --------------------------------------------------------------
      v_subject_txt := btrim(coalesce(v_row ->> 'subject', ''));
      if v_subject_txt = '' then
        v_row_errors := v_row_errors || jsonb_build_object('row', v_rownum, 'field', 'subject', 'message', 'Subject is required.');
      else
        select id into v_subject from public.subjects
        where lower(btrim(name)) = lower(v_subject_txt) or slug = lower(v_subject_txt)
        limit 1;
        if v_subject is null then
          v_row_errors := v_row_errors || jsonb_build_object('row', v_rownum, 'field', 'subject',
            'message', format('Subject "%s" does not exist. Create it first or correct the name.', v_subject_txt));
        end if;
      end if;

      -- Topic (optional) -----------------------------------------------------
      v_topic_txt := btrim(coalesce(v_row ->> 'topic', ''));
      if v_topic_txt <> '' and v_subject is not null then
        select id into v_topic from public.topics
        where subject_id = v_subject and (lower(btrim(name)) = lower(v_topic_txt) or slug = public.slugify(v_topic_txt))
        limit 1;
        if v_topic is null then
          if not p_create_missing_topics then
            v_row_errors := v_row_errors || jsonb_build_object('row', v_rownum, 'field', 'topic',
              'message', format('Topic "%s" does not exist in "%s".', v_topic_txt, v_subject_txt));
          elsif char_length(v_topic_txt) not between 2 and 120 or public.slugify(v_topic_txt) is null then
            v_row_errors := v_row_errors || jsonb_build_object('row', v_rownum, 'field', 'topic',
              'message', 'Topic name must be 2–120 characters and contain letters or numbers.');
          end if;
        end if;
      end if;

      -- Question text & duplicates -------------------------------------------
      v_stem := btrim(coalesce(v_row ->> 'stem', ''));
      if char_length(v_stem) not between 10 and 5000 then
        v_row_errors := v_row_errors || jsonb_build_object('row', v_rownum, 'field', 'question',
          'message', 'Question text is required (10–5000 characters).');
      else
        v_fp := public.stem_fingerprint(v_stem);
        if v_seen ? v_fp then
          v_row_errors := v_row_errors || jsonb_build_object('row', v_rownum, 'field', 'question',
            'message', format('Duplicate of row %s in this file.', v_seen ->> v_fp));
        else
          select id into v_dup from public.questions where stem_fingerprint = v_fp;
          if v_dup is not null then
            v_row_errors := v_row_errors || jsonb_build_object('row', v_rownum, 'field', 'question',
              'message', 'An identical question already exists in the question bank.');
          end if;
          v_dup := null;
        end if;
      end if;

      -- Options --------------------------------------------------------------
      foreach v_label in array array['a', 'b', 'c', 'd'] loop
        v_opt := btrim(coalesce(v_row ->> ('option_' || v_label), ''));
        if char_length(v_opt) not between 1 and 1000 then
          v_row_errors := v_row_errors || jsonb_build_object('row', v_rownum, 'field', 'option_' || v_label,
            'message', format('Option %s is required (max 1000 characters).', upper(v_label)));
        end if;
      end loop;
      select count(distinct lower(btrim(coalesce(v_row ->> ('option_' || l), '')))) into v_distinct
      from unnest(array['a', 'b', 'c', 'd']) l;
      if v_distinct < 4 then
        v_row_errors := v_row_errors || jsonb_build_object('row', v_rownum, 'field', 'options',
          'message', 'All four options must be different.');
      end if;

      -- Correct answer -------------------------------------------------------
      v_correct := upper(btrim(coalesce(v_row ->> 'correct', '')));
      if v_correct not in ('A', 'B', 'C', 'D') then
        v_row_errors := v_row_errors || jsonb_build_object('row', v_rownum, 'field', 'correct',
          'message', 'Correct answer must be A, B, C or D.');
      end if;

      -- Optional fields ------------------------------------------------------
      v_diff := lower(btrim(coalesce(v_row ->> 'difficulty', '')));
      if v_diff <> '' and v_diff not in ('easy', 'medium', 'hard') then
        v_row_errors := v_row_errors || jsonb_build_object('row', v_rownum, 'field', 'difficulty',
          'message', 'Difficulty must be easy, medium or hard (or left empty).');
      end if;
      v_status := lower(btrim(coalesce(v_row ->> 'status', '')));
      if v_status <> '' and v_status not in ('draft', 'published') then
        v_row_errors := v_row_errors || jsonb_build_object('row', v_rownum, 'field', 'status',
          'message', 'Status must be draft or published (or left empty).');
      end if;
      v_expl := btrim(coalesce(v_row ->> 'explanation', ''));
      if char_length(v_expl) > 10000 then
        v_row_errors := v_row_errors || jsonb_build_object('row', v_rownum, 'field', 'explanation',
          'message', 'Explanation is too long (max 10000 characters).');
      end if;

      if jsonb_array_length(v_row_errors) > 0 then
        v_errors := v_errors || v_row_errors;
        v_failed := v_failed + 1;
        continue;
      end if;

      v_seen := v_seen || jsonb_build_object(v_fp, v_rownum);

      -- Insert (per-row savepoint) ------------------------------------------
      begin
        if v_topic_txt <> '' and v_topic is null then
          v_slug := public.slugify(v_topic_txt);
          if exists (select 1 from public.topics where subject_id = v_subject and slug = v_slug) then
            v_slug := v_slug || '-' || substr(md5(random()::text), 1, 5);
          end if;
          insert into public.topics (subject_id, name, slug, created_by)
          values (v_subject, v_topic_txt, v_slug, v_uid)
          returning id into v_topic;
        end if;

        insert into public.questions (subject_id, topic_id, stem, difficulty, status, created_by, updated_by)
        values (v_subject, v_topic, v_stem, nullif(v_diff, '')::public.difficulty_level,
                coalesce(nullif(v_status, '')::public.content_status, p_default_status), v_uid, v_uid)
        returning id into v_qid;

        insert into public.question_options (question_id, label, body)
        select v_qid, upper(l)::public.option_label, btrim(v_row ->> ('option_' || l))
        from unnest(array['a', 'b', 'c', 'd']) l;

        insert into public.question_keys (question_id, correct_option, explanation)
        values (v_qid, v_correct::public.option_label, v_expl);

        v_ref_order := 0;
        for v_ref in
          select btrim(x) from regexp_split_to_table(coalesce(v_row ->> 'references', ''), '\s*(\n|\|)\s*') x
          where char_length(btrim(x)) >= 2
        loop
          v_ref_order := v_ref_order + 1;
          exit when v_ref_order > 10;
          insert into public.question_references (question_id, citation, url, sort_order)
          values (v_qid, left(v_ref, 500),
                  case when v_ref ~* '^https?://\S+$' and char_length(v_ref) <= 1000 then v_ref end,
                  v_ref_order);
        end loop;

        v_inserted := v_inserted + 1;
      exception when others then
        v_errors := v_errors || jsonb_build_object('row', v_rownum, 'field', 'row',
          'message', case when sqlstate = '23505' then 'Duplicate record: an identical item already exists.' else sqlerrm end);
        v_failed := v_failed + 1;
      end;
    end loop;

    if p_mode = 'all_or_nothing' and v_failed > 0 then
      raise exception 'import rolled back' using errcode = 'FB001';
    end if;
  exception when sqlstate 'FB001' then
    v_rolled_back := true;
    v_inserted := 0;
  end;

  insert into public.question_imports (file_name, mode, total_rows, inserted_rows, failed_rows, rolled_back, errors, created_by)
  values (left(coalesce(nullif(btrim(p_file_name), ''), 'upload'), 255), p_mode, v_total, v_inserted, v_failed,
          v_rolled_back, v_errors, v_uid)
  returning id into v_import_id;

  return jsonb_build_object(
    'import_id', v_import_id, 'total', v_total, 'inserted', v_inserted, 'failed', v_failed,
    'rolled_back', v_rolled_back, 'errors', v_errors
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Exam assembly
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_exam_questions(p_exam_id uuid, p_question_ids uuid[])
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_status public.exam_status;
  v_n      integer;
begin
  perform public.assert_staff();
  select status into v_status from public.mock_exams where id = p_exam_id for update;
  if v_status is null then
    raise exception 'Exam not found.' using errcode = 'P0002';
  end if;
  if v_status <> 'draft' then
    raise exception 'Move the exam back to draft before changing its questions.' using errcode = '23514';
  end if;
  if cardinality(coalesce(p_question_ids, '{}')) > 500 then
    raise exception 'An exam can contain at most 500 questions.' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_question_ids, '{}')) u(id)
    left join public.questions q on q.id = u.id
    where q.id is null or q.status = 'archived'
  ) then
    raise exception 'One or more selected questions do not exist or are archived.' using errcode = '22023';
  end if;

  delete from public.mock_exam_questions where exam_id = p_exam_id;
  insert into public.mock_exam_questions (exam_id, question_id, position)
  select p_exam_id, id, row_number() over (order by first_ord)
  from (
    select u.id, min(u.ord) as first_ord
    from unnest(coalesce(p_question_ids, '{}')) with ordinality as u(id, ord)
    group by u.id
  ) d;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- Append random published questions, distributed round-robin across subjects.
create or replace function public.admin_autofill_exam(
  p_exam_id     uuid,
  p_subject_ids uuid[],
  p_count       integer
)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_status public.exam_status;
  v_start  integer;
  v_n      integer;
begin
  perform public.assert_staff();
  select status into v_status from public.mock_exams where id = p_exam_id for update;
  if v_status is null then
    raise exception 'Exam not found.' using errcode = 'P0002';
  end if;
  if v_status <> 'draft' then
    raise exception 'Move the exam back to draft before changing its questions.' using errcode = '23514';
  end if;
  if coalesce(p_count, 0) not between 1 and 500 then
    raise exception 'Choose between 1 and 500 questions.' using errcode = '22023';
  end if;

  select coalesce(max(position), 0) into v_start from public.mock_exam_questions where exam_id = p_exam_id;
  if v_start + p_count > 500 then
    raise exception 'An exam can contain at most 500 questions.' using errcode = '22023';
  end if;

  insert into public.mock_exam_questions (exam_id, question_id, position)
  select p_exam_id, pick.id, v_start + row_number() over (order by pick.rn, pick.r)
  from (
    select q.id, q.subject_id,
           row_number() over (partition by q.subject_id order by random()) as rn,
           random() as r
    from public.questions q
    where q.status = 'published'
      and (p_subject_ids is null or cardinality(p_subject_ids) = 0 or q.subject_id = any (p_subject_ids))
      and not exists (select 1 from public.mock_exam_questions m where m.exam_id = p_exam_id and m.question_id = q.id)
  ) pick
  order by pick.rn, pick.r
  limit p_count;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- ---------------------------------------------------------------------------
-- Analytics
-- ---------------------------------------------------------------------------
create or replace function public.admin_overview()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.assert_staff();
  return jsonb_build_object(
    'students', (
      select jsonb_build_object(
        'total', count(*),
        'active', count(*) filter (where p.status = 'active'),
        'suspended', count(*) filter (where p.status = 'suspended'),
        'new_30d', count(*) filter (where p.created_at > now() - interval '30 days'),
        'active_7d', (select count(distinct user_id) from public.student_attempts where created_at > now() - interval '7 days')
      )
      from public.profiles p join public.user_roles r on r.user_id = p.id
      where r.role = 'student'
    ),
    'questions', (
      select jsonb_build_object(
        'total', count(*),
        'published', count(*) filter (where status = 'published'),
        'draft', count(*) filter (where status = 'draft'),
        'archived', count(*) filter (where status = 'archived')
      ) from public.questions
    ),
    'subjects', (
      select coalesce(jsonb_agg(x order by x.sort_order, x.name), '[]'::jsonb) from (
        select s.id, s.name, s.sort_order, s.is_published,
               count(q.id) as total,
               count(q.id) filter (where q.status = 'published') as published,
               count(q.id) filter (where q.status = 'draft') as draft
        from public.subjects s left join public.questions q on q.subject_id = s.id
        group by s.id
      ) x
    ),
    'exams', (
      select jsonb_build_object(
        'total', (select count(*) from public.mock_exams),
        'published', (select count(*) from public.mock_exams where status = 'published'),
        'draft', (select count(*) from public.mock_exams where status = 'draft'),
        'archived', (select count(*) from public.mock_exams where status = 'archived'),
        'attempts_submitted', count(*) filter (where status = 'submitted'),
        'attempts_in_progress', count(*) filter (where status = 'in_progress'),
        'average_score', round(avg(score_percent) filter (where status = 'submitted'), 1),
        'pass_rate', case when count(*) filter (where status = 'submitted') > 0
          then round(100.0 * count(*) filter (where passed) / count(*) filter (where status = 'submitted'), 1) end
      ) from public.exam_attempts
    ),
    'practice', (
      select jsonb_build_object(
        'attempts', count(*),
        'attempts_30d', count(*) filter (where created_at > now() - interval '30 days'),
        'accuracy', case when count(*) > 0 then round(100.0 * count(*) filter (where is_correct) / count(*), 1) end
      ) from public.student_attempts
    ),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object(
          'date', d::date,
          'practice', coalesce(pa.n, 0),
          'exams', coalesce(ex.n, 0),
          'registrations', coalesce(rg.n, 0)
        ) order by d), '[]'::jsonb)
      from generate_series((now() - interval '29 days')::date, now()::date, interval '1 day') d
      left join (select created_at::date as day, count(*) as n from public.student_attempts
                 where created_at >= (now() - interval '29 days')::date group by 1) pa on pa.day = d::date
      left join (select submitted_at::date as day, count(*) as n from public.exam_attempts
                 where status = 'submitted' and submitted_at >= (now() - interval '29 days')::date group by 1) ex on ex.day = d::date
      left join (select p.created_at::date as day, count(*) as n from public.profiles p
                 join public.user_roles r on r.user_id = p.id and r.role = 'student'
                 where p.created_at >= (now() - interval '29 days')::date group by 1) rg on rg.day = d::date
    ),
    'subject_performance', (
      select coalesce(jsonb_agg(x order by x.accuracy), '[]'::jsonb) from (
        select s.id, s.name, count(*) as attempts,
               round(100.0 * count(*) filter (where sa.is_correct) / count(*), 1) as accuracy
        from public.student_attempts sa
        join public.questions q on q.id = sa.question_id
        join public.subjects s on s.id = q.subject_id
        group by s.id, s.name
      ) x
    ),
    'recent_students', (
      select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
        select p.id, p.full_name, p.email, p.created_at
        from public.profiles p join public.user_roles r on r.user_id = p.id and r.role = 'student'
        order by p.created_at desc limit 6
      ) x
    ),
    'recent_exam_attempts', (
      select coalesce(jsonb_agg(x order by x.submitted_at desc), '[]'::jsonb) from (
        select a.id, a.score_percent, a.passed, a.submitted_at, e.title as exam_title,
               p.full_name as student_name, p.id as student_id
        from public.exam_attempts a
        join public.mock_exams e on e.id = a.exam_id
        join public.profiles p on p.id = a.user_id
        where a.status = 'submitted'
        order by a.submitted_at desc limit 6
      ) x
    ),
    'messages_new', case when public.is_admin()
      then (select count(*) from public.contact_messages where status = 'new') end
  );
end;
$$;

create or replace function public.admin_exam_stats(p_exam_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.assert_staff();
  if not exists (select 1 from public.mock_exams where id = p_exam_id) then
    raise exception 'Exam not found.' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'summary', (
      select jsonb_build_object(
        'attempts', count(*),
        'submitted', count(*) filter (where status = 'submitted'),
        'in_progress', count(*) filter (where status = 'in_progress'),
        'students', count(distinct user_id),
        'average_score', round(avg(score_percent), 1),
        'best_score', max(score_percent),
        'lowest_score', min(score_percent),
        'pass_rate', case when count(*) filter (where status = 'submitted') > 0
          then round(100.0 * count(*) filter (where passed) / count(*) filter (where status = 'submitted'), 1) end,
        'average_minutes', round(avg(extract(epoch from (submitted_at - started_at)) / 60.0) filter (where status = 'submitted'), 1),
        'timeouts', count(*) filter (where submission_type = 'timeout')
      ) from public.exam_attempts where exam_id = p_exam_id
    ),
    'distribution', (
      select coalesce(jsonb_agg(jsonb_build_object('bucket', b * 10, 'label', (b * 10) || '–' || (b * 10 + 10) || '%', 'count', coalesce(c.n, 0)) order by b), '[]'::jsonb)
      from generate_series(0, 9) b
      left join (
        select least(floor(score_percent / 10)::int, 9) as bucket, count(*) as n
        from public.exam_attempts where exam_id = p_exam_id and status = 'submitted'
        group by 1
      ) c on c.bucket = b
    ),
    'hardest_questions', (
      select coalesce(jsonb_agg(x order by x.correct_rate, x.answered desc), '[]'::jsonb) from (
        select q.id as question_id, left(q.stem, 180) as stem, count(*) as answered,
               round(100.0 * count(*) filter (where ea.is_correct) / count(*), 1) as correct_rate
        from public.exam_answers ea
        join public.exam_attempts a on a.id = ea.attempt_id and a.status = 'submitted'
        join public.questions q on q.id = ea.question_id
        where a.exam_id = p_exam_id
        group by q.id, q.stem
        order by 4, 3 desc
        limit 10
      ) x
    ),
    'attempts', (
      select coalesce(jsonb_agg(x order by x.started_at desc), '[]'::jsonb) from (
        select a.id, a.status, a.started_at, a.submitted_at, a.score_percent, a.passed, a.submission_type,
               a.attempt_number, p.id as student_id, p.full_name as student_name, p.email as student_email
        from public.exam_attempts a join public.profiles p on p.id = a.user_id
        where a.exam_id = p_exam_id
        order by a.started_at desc limit 50
      ) x
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Students (Owner/Admin only)
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_students(
  p_search text default null,
  p_status public.account_status default null,
  p_limit  integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_search text := nullif(btrim(left(p_search, 200)), '');
  v_limit  integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
begin
  perform public.assert_admin();
  return (
    with s as (
      select p.*
      from public.profiles p join public.user_roles r on r.user_id = p.id and r.role = 'student'
      where (p_status is null or p.status = p_status)
        and (v_search is null
             or p.full_name ilike '%' || public.like_escape(v_search) || '%'
             or p.email ilike '%' || public.like_escape(v_search) || '%')
    )
    select jsonb_build_object(
      'total', (select count(*) from s),
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', pg.id, 'full_name', pg.full_name, 'email', pg.email, 'status', pg.status,
          'institution', pg.institution, 'created_at', pg.created_at, 'last_seen_at', pg.last_seen_at,
          'attempts', st.attempts, 'accuracy', st.accuracy,
          'exams_submitted', ex.n, 'average_exam_score', ex.avg_score
        ) order by pg.created_at desc)
        from (select * from s order by created_at desc limit v_limit offset v_offset) pg
        cross join lateral (
          select count(*) as attempts,
                 case when count(*) > 0 then round(100.0 * count(*) filter (where is_correct) / count(*), 1) end as accuracy
          from public.student_attempts where user_id = pg.id
        ) st
        cross join lateral (
          select count(*) as n, round(avg(score_percent), 1) as avg_score
          from public.exam_attempts where user_id = pg.id and status = 'submitted'
        ) ex
      ), '[]'::jsonb)
    )
  );
end;
$$;

create or replace function public.admin_get_student(p_user_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_profile jsonb;
begin
  perform public.assert_admin();
  select to_jsonb(p) || jsonb_build_object('role', r.role) into v_profile
  from public.profiles p join public.user_roles r on r.user_id = p.id
  where p.id = p_user_id;
  if v_profile is null then
    raise exception 'Student not found.' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'profile', v_profile,
    'totals', (
      select jsonb_build_object(
        'attempts', count(*),
        'correct', count(*) filter (where is_correct),
        'incorrect', count(*) filter (where not is_correct),
        'unique_questions', count(distinct question_id),
        'accuracy', case when count(*) > 0 then round(100.0 * count(*) filter (where is_correct) / count(*), 1) end,
        'last_activity', max(created_at)
      ) from public.student_attempts where user_id = p_user_id
    ),
    'bookmarks', (select count(*) from public.bookmarks where user_id = p_user_id),
    'subjects', (
      select coalesce(jsonb_agg(x order by x.attempts desc), '[]'::jsonb) from (
        select s.id, s.name, count(*) as attempts, count(*) filter (where sa.is_correct) as correct,
               round(100.0 * count(*) filter (where sa.is_correct) / count(*), 1) as accuracy
        from public.student_attempts sa
        join public.questions q on q.id = sa.question_id
        join public.subjects s on s.id = q.subject_id
        where sa.user_id = p_user_id
        group by s.id, s.name
      ) x
    ),
    'recent_activity', (
      select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
        select sa.id, left(q.stem, 160) as stem, s.name as subject_name, sa.is_correct, sa.created_at
        from public.student_attempts sa
        join public.questions q on q.id = sa.question_id
        join public.subjects s on s.id = q.subject_id
        where sa.user_id = p_user_id
        order by sa.created_at desc limit 20
      ) x
    ),
    'exams', (
      select coalesce(jsonb_agg(x order by x.started_at desc), '[]'::jsonb) from (
        select a.id, e.title, a.status, a.started_at, a.submitted_at, a.score_percent, a.passed,
               a.correct_count, a.total_questions, a.submission_type
        from public.exam_attempts a join public.mock_exams e on e.id = a.exam_id
        where a.user_id = p_user_id
        order by a.started_at desc limit 50
      ) x
    )
  );
end;
$$;

create or replace function public.admin_list_team()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.assert_admin();
  return (
    select coalesce(jsonb_agg(x order by
      case x.role when 'owner' then 0 when 'admin' then 1 else 2 end, x.full_name), '[]'::jsonb)
    from (
      select p.id, p.full_name, p.email, p.status, p.last_seen_at, r.role, r.updated_at as role_since,
             g.full_name as granted_by_name
      from public.user_roles r
      join public.profiles p on p.id = r.user_id
      left join public.profiles g on g.id = r.granted_by
      where r.role <> 'student'
    ) x
  );
end;
$$;
