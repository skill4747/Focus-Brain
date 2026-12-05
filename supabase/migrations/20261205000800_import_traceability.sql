-- =============================================================================
-- Focus Brain by Dr. Ali — Import traceability
-- Records exactly which spreadsheet rows became which questions, so admins can
-- see what was imported as well as what was rejected. Additive and safe to
-- apply on a database that already has 20261205000100–0700.
-- =============================================================================

alter table public.question_imports
  add column if not exists imported jsonb not null default '[]'::jsonb;

comment on column public.question_imports.imported is
  'Array of {row, question_id, stem} for every row inserted by this import.';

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
  v_imported    jsonb := '[]'::jsonb;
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
        v_imported := v_imported || jsonb_build_object('row', v_rownum, 'question_id', v_qid, 'stem', left(v_stem, 160));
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
    v_imported := '[]'::jsonb;
  end;

  insert into public.question_imports (file_name, mode, total_rows, inserted_rows, failed_rows, rolled_back, errors, imported, created_by)
  values (left(coalesce(nullif(btrim(p_file_name), ''), 'upload'), 255), p_mode, v_total, v_inserted, v_failed,
          v_rolled_back, v_errors, v_imported, v_uid)
  returning id into v_import_id;

  return jsonb_build_object(
    'import_id', v_import_id, 'total', v_total, 'inserted', v_inserted, 'failed', v_failed,
    'rolled_back', v_rolled_back, 'errors', v_errors, 'imported', v_imported
  );
end;
$$;
