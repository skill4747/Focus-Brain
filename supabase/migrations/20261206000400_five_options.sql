-- =============================================================================
-- Focus Brain by Dr. Ali — four or five answer choices (A–D, optional E)
-- Questions keep the required options A–D; option E is optional. Applies to
-- the editor (admin_save_question), bulk import and the publish check.
-- admin_save_question also accepts the question's images ("media") so a
-- question and its attachments are saved in one transaction.
-- =============================================================================

create or replace function public.check_question_publishable()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_status public.content_status;
  v_labels text[];
  v_has_key boolean;
begin
  select status into v_status from public.questions where id = new.id;
  if v_status is distinct from 'published' then
    return null;
  end if;
  select array_agg(label::text order by label) into v_labels from public.question_options where question_id = new.id;
  select exists (select 1 from public.question_keys where question_id = new.id) into v_has_key;
  if v_labels is null
     or not (v_labels = array['A', 'B', 'C', 'D'] or v_labels = array['A', 'B', 'C', 'D', 'E'])
     or not v_has_key then
    raise exception 'A question can only be published with options A–D (and optionally E) and a correct answer.'
      using errcode = '23514';
  end if;
  return null;
end;
$$;

-- payload: { id?, subject_id, topic_id?, stem, difficulty?, status,
--            options: {A,B,C,D,E?}, correct_option, explanation?,
--            references?: [{citation, url?}],
--            media?: [{asset_id, placement}]   (omit to leave images unchanged) }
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
  v_correct text := upper(btrim(coalesce(p_payload ->> 'correct_option', '')));
  v_expl    text := btrim(coalesce(p_payload ->> 'explanation', ''));
  v_opts    jsonb := coalesce(p_payload -> 'options', '{}'::jsonb);
  v_refs    jsonb := coalesce(p_payload -> 'references', '[]'::jsonb);
  v_labels  text[];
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
  v_labels := case when btrim(coalesce(v_opts ->> 'E', '')) <> ''
                   then array['A', 'B', 'C', 'D', 'E'] else array['A', 'B', 'C', 'D'] end;
  foreach v_label in array v_labels loop
    if char_length(btrim(coalesce(v_opts ->> v_label, ''))) not between 1 and 1000 then
      raise exception 'Option % is required (max 1000 characters).', v_label using errcode = '22023';
    end if;
  end loop;
  select count(distinct lower(btrim(v_opts ->> l))) into v_distinct from unnest(v_labels) l;
  if v_distinct < cardinality(v_labels) then
    raise exception 'All options must be different.' using errcode = '22023';
  end if;
  if v_correct = '' then
    raise exception 'Please select the correct answer.' using errcode = '22023';
  end if;
  if not (v_correct = any (v_labels)) then
    raise exception 'The correct answer must be one of the options given.' using errcode = '22023';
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
  select v_id, l::public.option_label, btrim(v_opts ->> l) from unnest(v_labels) l
  on conflict (question_id, label) do update set body = excluded.body;

  insert into public.question_keys (question_id, correct_option, explanation)
  values (v_id, v_correct::public.option_label, v_expl)
  on conflict (question_id) do update set correct_option = excluded.correct_option, explanation = excluded.explanation;

  -- Option E removed in this edit.
  delete from public.question_options where question_id = v_id and not (label::text = any (v_labels));

  delete from public.question_references where question_id = v_id;
  insert into public.question_references (question_id, citation, url, sort_order)
  select v_id, btrim(r ->> 'citation'), nullif(btrim(coalesce(r ->> 'url', '')), ''), ord::int
  from jsonb_array_elements(v_refs) with ordinality as x(r, ord)
  where nullif(btrim(coalesce(r ->> 'citation', '')), '') is not null;

  if p_payload ? 'media' then
    perform public.admin_set_question_media(v_id, p_payload -> 'media');
  end if;

  return v_id;
end;
$$;

-- Bulk import: same as 20261205000800, with optional option_e.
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
  v_labels      text[];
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
      -- A–D are required; E is optional (four or five choices).
      v_labels := case when btrim(coalesce(v_row ->> 'option_e', '')) <> ''
                       then array['a', 'b', 'c', 'd', 'e'] else array['a', 'b', 'c', 'd'] end;
      foreach v_label in array v_labels loop
        v_opt := btrim(coalesce(v_row ->> ('option_' || v_label), ''));
        if char_length(v_opt) not between 1 and 1000 then
          v_row_errors := v_row_errors || jsonb_build_object('row', v_rownum, 'field', 'option_' || v_label,
            'message', format('Option %s is required (max 1000 characters).', upper(v_label)));
        end if;
      end loop;
      select count(distinct lower(btrim(coalesce(v_row ->> ('option_' || l), '')))) into v_distinct
      from unnest(v_labels) l;
      if v_distinct < cardinality(v_labels) then
        v_row_errors := v_row_errors || jsonb_build_object('row', v_rownum, 'field', 'options',
          'message', 'All options must be different.');
      end if;

      -- Correct answer -------------------------------------------------------
      v_correct := upper(btrim(coalesce(v_row ->> 'correct', '')));
      if not (lower(v_correct) = any (v_labels)) then
        v_row_errors := v_row_errors || jsonb_build_object('row', v_rownum, 'field', 'correct',
          'message', case when cardinality(v_labels) = 5 then 'Correct answer must be A, B, C, D or E.'
                          else 'Correct answer must be A, B, C or D (or E when option E is given).' end);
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
        from unnest(v_labels) l;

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
