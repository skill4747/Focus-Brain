-- =============================================================================
-- Mock examination engine.
-- Timing, answer locking and scoring are enforced in the database; the client
-- timer is only a display. Submissions are idempotent.
-- =============================================================================

-- Grace period for answers in flight when the timer reaches zero.
create or replace function public.exam_grace_interval()
returns interval language sql immutable set search_path = ''
as $$ select interval '20 seconds' $$;

-- ---------------------------------------------------------------------------
-- Internal: grade and close an attempt. Not exposed to API roles.
-- ---------------------------------------------------------------------------
create or replace function public.finalize_exam_attempt(p_attempt_id uuid, p_type public.submission_type)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_attempt public.exam_attempts%rowtype;
  v_pass    numeric;
  v_answered int;
  v_correct  int;
begin
  select * into v_attempt from public.exam_attempts where id = p_attempt_id for update;
  if not found or v_attempt.status = 'submitted' then
    return;  -- idempotent
  end if;

  update public.exam_answers ea
     set is_correct = (ea.selected_option is not null and ea.selected_option = k.correct_option)
    from public.question_keys k
   where ea.attempt_id = p_attempt_id and k.question_id = ea.question_id;

  -- Questions without a key (should not happen) are scored as incorrect.
  update public.exam_answers set is_correct = false
   where attempt_id = p_attempt_id and is_correct is null;

  select count(*) filter (where selected_option is not null), count(*) filter (where is_correct)
    into v_answered, v_correct
  from public.exam_answers where attempt_id = p_attempt_id;

  select pass_percent into v_pass from public.mock_exams where id = v_attempt.exam_id;

  update public.exam_attempts
     set status = 'submitted',
         submitted_at = least(now(), expires_at + public.exam_grace_interval()),
         submission_type = p_type,
         answered_count = v_answered,
         correct_count = v_correct,
         score_percent = round(100.0 * v_correct / total_questions, 2),
         passed = (100.0 * v_correct / total_questions) >= v_pass
   where id = p_attempt_id;
end;
$$;

-- Close every expired attempt of the current user (called by exam pages).
create or replace function public.finalize_my_expired_attempts()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid;
  v_n   integer := 0;
begin
  if v_uid is null then return 0; end if;
  for v_id in
    select id from public.exam_attempts
    where user_id = v_uid and status = 'in_progress' and expires_at + public.exam_grace_interval() < now()
  loop
    perform public.finalize_exam_attempt(v_id, 'timeout');
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

-- Staff / scheduled job: close all expired attempts.
create or replace function public.finalize_all_expired_attempts()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_n  integer := 0;
begin
  if auth.uid() is not null and not public.is_staff() then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  for v_id in
    select id from public.exam_attempts
    where status = 'in_progress' and expires_at + public.exam_grace_interval() < now()
  loop
    perform public.finalize_exam_attempt(v_id, 'timeout');
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

-- ---------------------------------------------------------------------------
-- Student: start (or resume) an attempt.
-- ---------------------------------------------------------------------------
create or replace function public.start_exam_attempt(p_exam_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid      uuid := public.require_active_user();
  v_exam     public.mock_exams%rowtype;
  v_existing uuid;
  v_used     integer;
  v_count    integer;
  v_attempt  uuid;
begin
  -- Serialise concurrent starts by the same student for the same exam.
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_exam_id::text, 0));

  select * into v_exam from public.mock_exams where id = p_exam_id;
  if not found or v_exam.status <> 'published' then
    raise exception 'This exam is not available.' using errcode = 'P0002';
  end if;

  perform public.finalize_my_expired_attempts();

  select id into v_existing from public.exam_attempts
  where exam_id = p_exam_id and user_id = v_uid and status = 'in_progress';
  if v_existing is not null then
    return v_existing;  -- resume
  end if;

  if v_exam.available_from is not null and v_exam.available_from > now() then
    raise exception 'This exam opens on %.', to_char(v_exam.available_from at time zone 'UTC', 'DD Mon YYYY HH24:MI "UTC"')
      using errcode = '22023';
  end if;
  if v_exam.available_until is not null and v_exam.available_until <= now() then
    raise exception 'This exam is closed.' using errcode = '22023';
  end if;

  select count(*) into v_used from public.exam_attempts where exam_id = p_exam_id and user_id = v_uid;
  if v_exam.max_attempts is not null and v_used >= v_exam.max_attempts then
    raise exception 'You have used all % permitted attempt(s) for this exam.', v_exam.max_attempts using errcode = '22023';
  end if;

  select count(*) into v_count from public.mock_exam_questions where exam_id = p_exam_id;
  if v_count = 0 then
    raise exception 'This exam has no questions.' using errcode = '22023';
  end if;

  insert into public.exam_attempts (exam_id, user_id, attempt_number, expires_at, total_questions)
  values (p_exam_id, v_uid, v_used + 1, now() + make_interval(mins => v_exam.duration_minutes), v_count)
  returning id into v_attempt;

  insert into public.exam_answers (attempt_id, question_id, position)
  select v_attempt, meq.question_id,
         row_number() over (order by case when v_exam.shuffle_questions then random() end, meq.position)
  from public.mock_exam_questions meq
  where meq.exam_id = p_exam_id;

  return v_attempt;
end;
$$;

-- ---------------------------------------------------------------------------
-- Student: load an attempt (questions, options, saved answers, clock).
-- ---------------------------------------------------------------------------
create or replace function public.get_exam_attempt(p_attempt_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid     uuid := public.require_active_user();
  v_attempt public.exam_attempts%rowtype;
  v_exam    public.mock_exams%rowtype;
begin
  select * into v_attempt from public.exam_attempts where id = p_attempt_id and user_id = v_uid;
  if not found then
    raise exception 'Exam attempt not found.' using errcode = 'P0002';
  end if;

  if v_attempt.status = 'in_progress' and v_attempt.expires_at + public.exam_grace_interval() < now() then
    perform public.finalize_exam_attempt(p_attempt_id, 'timeout');
    select * into v_attempt from public.exam_attempts where id = p_attempt_id;
  end if;

  select * into v_exam from public.mock_exams where id = v_attempt.exam_id;

  return jsonb_build_object(
    'attempt', jsonb_build_object(
      'id', v_attempt.id, 'status', v_attempt.status, 'started_at', v_attempt.started_at,
      'expires_at', v_attempt.expires_at, 'submitted_at', v_attempt.submitted_at,
      'total_questions', v_attempt.total_questions, 'attempt_number', v_attempt.attempt_number,
      'server_now', now()
    ),
    'exam', jsonb_build_object(
      'id', v_exam.id, 'title', v_exam.title, 'instructions', v_exam.instructions,
      'duration_minutes', v_exam.duration_minutes
    ),
    'questions', case when v_attempt.status = 'in_progress' then (
      select coalesce(jsonb_agg(jsonb_build_object(
          'question_id', ea.question_id,
          'position', ea.position,
          'stem', q.stem,
          'subject_name', s.name,
          'options', (select coalesce(jsonb_agg(jsonb_build_object('label', o.label, 'body', o.body) order by o.label), '[]'::jsonb)
                      from public.question_options o where o.question_id = q.id),
          'selected_option', ea.selected_option,
          'is_flagged', ea.is_flagged
        ) order by ea.position), '[]'::jsonb)
      from public.exam_answers ea
      join public.questions q on q.id = ea.question_id
      join public.subjects s on s.id = q.subject_id
      where ea.attempt_id = p_attempt_id
    ) else '[]'::jsonb end
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Student: save one answer / flag while the attempt is open.
-- ---------------------------------------------------------------------------
create or replace function public.save_exam_answer(
  p_attempt_id      uuid,
  p_question_id     uuid,
  p_selected_option public.option_label,
  p_is_flagged      boolean default false
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid     uuid := public.require_active_user();
  v_attempt public.exam_attempts%rowtype;
begin
  select * into v_attempt from public.exam_attempts
  where id = p_attempt_id and user_id = v_uid for update;
  if not found then
    raise exception 'Exam attempt not found.' using errcode = 'P0002';
  end if;
  if v_attempt.status <> 'in_progress' then
    raise exception 'This exam has already been submitted. Answers can no longer be changed.' using errcode = '42501';
  end if;
  if now() > v_attempt.expires_at + public.exam_grace_interval() then
    -- Do not raise here: raising would roll back the automatic submission.
    perform public.finalize_exam_attempt(p_attempt_id, 'timeout');
    return jsonb_build_object('saved', false, 'status', 'submitted', 'reason', 'time_up',
                              'message', 'Time is up. Your exam has been submitted automatically.');
  end if;

  update public.exam_answers
     set selected_option = p_selected_option,
         is_flagged = coalesce(p_is_flagged, false),
         answered_at = case when p_selected_option is null then null else now() end
   where attempt_id = p_attempt_id and question_id = p_question_id;
  if not found then
    raise exception 'Question is not part of this exam.' using errcode = 'P0002';
  end if;

  return jsonb_build_object('saved', true, 'status', 'in_progress', 'saved_at', now(), 'expires_at', v_attempt.expires_at);
end;
$$;

-- ---------------------------------------------------------------------------
-- Student: submit. Optionally carries a final batch of answers so that nothing
-- in flight is lost. Safe to call repeatedly (returns the stored result).
-- p_answers: [{ "question_id": uuid, "selected_option": "A"|null, "is_flagged": bool }]
-- ---------------------------------------------------------------------------
create or replace function public.submit_exam_attempt(p_attempt_id uuid, p_answers jsonb default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid     uuid := public.require_active_user();
  v_attempt public.exam_attempts%rowtype;
  v_type    public.submission_type;
begin
  select * into v_attempt from public.exam_attempts
  where id = p_attempt_id and user_id = v_uid for update;
  if not found then
    raise exception 'Exam attempt not found.' using errcode = 'P0002';
  end if;

  if v_attempt.status = 'in_progress' then
    if now() <= v_attempt.expires_at + public.exam_grace_interval() then
      if p_answers is not null and jsonb_typeof(p_answers) = 'array' then
        update public.exam_answers ea
           set selected_option = a.selected_option,
               is_flagged = coalesce(a.is_flagged, false),
               answered_at = case when a.selected_option is null then null
                                  when ea.selected_option is distinct from a.selected_option then now()
                                  else ea.answered_at end
          from jsonb_to_recordset(p_answers) as a(question_id uuid, selected_option public.option_label, is_flagged boolean)
         where ea.attempt_id = p_attempt_id and ea.question_id = a.question_id;
      end if;
      v_type := case when now() >= v_attempt.expires_at then 'timeout' else 'manual' end;
    else
      v_type := 'timeout';
    end if;
    perform public.finalize_exam_attempt(p_attempt_id, v_type);
  end if;

  return public.get_exam_result(p_attempt_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Result summary with subject-wise analysis (student: own; staff: any).
-- ---------------------------------------------------------------------------
create or replace function public.get_exam_result(p_attempt_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid     uuid := public.require_active_user();
  v_attempt public.exam_attempts%rowtype;
  v_exam    public.mock_exams%rowtype;
begin
  select * into v_attempt from public.exam_attempts where id = p_attempt_id;
  if not found or (v_attempt.user_id <> v_uid and not public.is_staff()) then
    raise exception 'Exam attempt not found.' using errcode = 'P0002';
  end if;
  if v_attempt.status <> 'submitted' then
    if v_attempt.expires_at + public.exam_grace_interval() < now() then
      perform public.finalize_exam_attempt(p_attempt_id, 'timeout');
      select * into v_attempt from public.exam_attempts where id = p_attempt_id;
    else
      raise exception 'This exam has not been submitted yet.' using errcode = '22023';
    end if;
  end if;
  select * into v_exam from public.mock_exams where id = v_attempt.exam_id;

  return jsonb_build_object(
    'attempt', jsonb_build_object(
      'id', v_attempt.id, 'attempt_number', v_attempt.attempt_number,
      'started_at', v_attempt.started_at, 'submitted_at', v_attempt.submitted_at,
      'submission_type', v_attempt.submission_type, 'total_questions', v_attempt.total_questions,
      'answered_count', v_attempt.answered_count, 'correct_count', v_attempt.correct_count,
      'incorrect_count', v_attempt.answered_count - v_attempt.correct_count,
      'unanswered_count', v_attempt.total_questions - v_attempt.answered_count,
      'score_percent', v_attempt.score_percent, 'passed', v_attempt.passed,
      'duration_seconds', extract(epoch from (v_attempt.submitted_at - v_attempt.started_at))::int
    ),
    'exam', jsonb_build_object(
      'id', v_exam.id, 'title', v_exam.title, 'pass_percent', v_exam.pass_percent,
      'allow_review', v_exam.allow_review or public.is_staff(),
      'show_explanations', v_exam.show_explanations or public.is_staff(),
      'duration_minutes', v_exam.duration_minutes
    ),
    'subjects', (
      select coalesce(jsonb_agg(x order by x.total desc, x.name), '[]'::jsonb) from (
        select s.id, s.name, count(*) as total,
               count(*) filter (where ea.is_correct) as correct,
               count(*) filter (where ea.selected_option is not null and not ea.is_correct) as incorrect,
               count(*) filter (where ea.selected_option is null) as unanswered,
               round(100.0 * count(*) filter (where ea.is_correct) / count(*), 1) as accuracy
        from public.exam_answers ea
        join public.questions q on q.id = ea.question_id
        join public.subjects s on s.id = q.subject_id
        where ea.attempt_id = p_attempt_id
        group by s.id, s.name
      ) x
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Answer review, honouring the exam's review settings. Paginated.
-- ---------------------------------------------------------------------------
create or replace function public.get_exam_review(
  p_attempt_id uuid,
  p_filter     text default 'all',      -- all | incorrect | unanswered | flagged | correct
  p_limit      integer default 20,
  p_offset     integer default 0
)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid      uuid := public.require_active_user();
  v_attempt  public.exam_attempts%rowtype;
  v_exam     public.mock_exams%rowtype;
  v_staff    boolean := public.is_staff();
  v_explain  boolean;
  v_limit    integer := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_offset   integer := greatest(coalesce(p_offset, 0), 0);
begin
  select * into v_attempt from public.exam_attempts where id = p_attempt_id;
  if not found or (v_attempt.user_id <> v_uid and not v_staff) then
    raise exception 'Exam attempt not found.' using errcode = 'P0002';
  end if;
  if v_attempt.status <> 'submitted' then
    raise exception 'Review is available after submission.' using errcode = '22023';
  end if;
  select * into v_exam from public.mock_exams where id = v_attempt.exam_id;
  if not v_exam.allow_review and not v_staff then
    raise exception 'Answer review is not enabled for this exam.' using errcode = '42501';
  end if;
  v_explain := v_exam.show_explanations or v_staff;

  return (
    with r as (
      select ea.*, q.stem, s.name as subject_name, k.correct_option, k.explanation
      from public.exam_answers ea
      join public.questions q on q.id = ea.question_id
      join public.subjects s on s.id = q.subject_id
      left join public.question_keys k on k.question_id = ea.question_id
      where ea.attempt_id = p_attempt_id
        and case coalesce(p_filter, 'all')
              when 'incorrect'  then ea.selected_option is not null and not ea.is_correct
              when 'unanswered' then ea.selected_option is null
              when 'flagged'    then ea.is_flagged
              when 'correct'    then ea.is_correct
              else true end
    )
    select jsonb_build_object(
      'total', (select count(*) from r),
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
          'question_id', p.question_id, 'position', p.position, 'stem', p.stem,
          'subject_name', p.subject_name,
          'options', (select coalesce(jsonb_agg(jsonb_build_object('label', o.label, 'body', o.body) order by o.label), '[]'::jsonb)
                      from public.question_options o where o.question_id = p.question_id),
          'selected_option', p.selected_option, 'is_flagged', p.is_flagged, 'is_correct', p.is_correct,
          'correct_option', p.correct_option,
          'explanation', case when v_explain then p.explanation end,
          'references', case when v_explain then (
              select coalesce(jsonb_agg(jsonb_build_object('citation', rf.citation, 'url', rf.url) order by rf.sort_order), '[]'::jsonb)
              from public.question_references rf where rf.question_id = p.question_id) end
        ) order by p.position)
        from (select * from r order by position limit v_limit offset v_offset) p
      ), '[]'::jsonb)
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Student: published exams with personal attempt information.
-- ---------------------------------------------------------------------------
create or replace function public.list_my_exams()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := public.require_active_user();
begin
  perform public.finalize_my_expired_attempts();
  return (
    select coalesce(jsonb_agg(x order by x.published_at desc nulls last), '[]'::jsonb) from (
      select e.id, e.title, e.description, e.duration_minutes, e.question_count, e.pass_percent,
             e.max_attempts, e.available_from, e.available_until, e.allow_review, e.published_at,
             (e.available_from is null or e.available_from <= now())
               and (e.available_until is null or e.available_until > now()) as is_open,
             (select count(*) from public.exam_attempts a where a.exam_id = e.id and a.user_id = v_uid) as attempts_used,
             (select a.id from public.exam_attempts a where a.exam_id = e.id and a.user_id = v_uid and a.status = 'in_progress') as active_attempt_id,
             (select max(a.score_percent) from public.exam_attempts a where a.exam_id = e.id and a.user_id = v_uid and a.status = 'submitted') as best_score,
             (select a.id from public.exam_attempts a where a.exam_id = e.id and a.user_id = v_uid and a.status = 'submitted' order by a.submitted_at desc limit 1) as last_attempt_id
      from public.mock_exams e
      where e.status = 'published'
    ) x
  );
end;
$$;
