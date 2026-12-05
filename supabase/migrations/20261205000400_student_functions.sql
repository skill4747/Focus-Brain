-- =============================================================================
-- Student-facing functions: practice, solutions, dashboard, analytics,
-- history, and the public contact form.
-- =============================================================================

create or replace function public.require_active_user()
returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Please sign in to continue.' using errcode = '28000';
  end if;
  if not public.is_active_user() then
    raise exception 'Your account is suspended. Please contact support.' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

-- Escape a user-supplied string for use inside an ILIKE pattern.
create or replace function public.like_escape(p_text text)
returns text
language sql immutable set search_path = ''
as $$
  select replace(replace(replace(p_text, '\', '\\'), '%', '\%'), '_', '\_')
$$;

-- ---------------------------------------------------------------------------
-- Browse / search / filter questions with the student's own progress.
-- SECURITY INVOKER: RLS guarantees only published content is returned.
-- ---------------------------------------------------------------------------
create or replace function public.list_practice_questions(
  p_subject_id  uuid default null,
  p_topic_id    uuid default null,
  p_search      text default null,
  p_filter      text default 'all',
  p_difficulty  public.difficulty_level default null,
  p_seed        text default null,
  p_limit       integer default 20,
  p_offset      integer default 0
)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_limit  integer := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_search text := nullif(btrim(left(p_search, 200)), '');
  v_filter text := coalesce(p_filter, 'all');
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'Please sign in to continue.' using errcode = '28000';
  end if;
  if v_filter not in ('all', 'unattempted', 'attempted', 'incorrect', 'correct', 'bookmarked') then
    raise exception 'Unknown filter "%".', v_filter using errcode = '22023';
  end if;

  with base as (
    select q.id, q.stem, q.difficulty, q.subject_id, q.topic_id, q.created_at,
           la.selected_option as last_selected, la.is_correct as last_correct,
           la.created_at as last_attempted_at, la.attempts_count,
           b.created_at as bookmarked_at
    from public.questions q
    left join lateral (
      select sa.selected_option, sa.is_correct, sa.created_at,
             count(*) over () as attempts_count
      from public.student_attempts sa
      where sa.user_id = v_uid and sa.question_id = q.id
      order by sa.created_at desc
      limit 1
    ) la on true
    left join public.bookmarks b on b.user_id = v_uid and b.question_id = q.id
    where q.status = 'published'
      and (p_subject_id is null or q.subject_id = p_subject_id)
      and (p_topic_id is null or q.topic_id = p_topic_id)
      and (p_difficulty is null or q.difficulty = p_difficulty)
      and (v_search is null or q.stem ilike '%' || public.like_escape(v_search) || '%')
  ),
  filtered as materialized (
    select * from base
    where case v_filter
      when 'unattempted' then last_attempted_at is null
      when 'attempted'   then last_attempted_at is not null
      when 'incorrect'   then last_correct is false
      when 'correct'     then last_correct is true
      when 'bookmarked'  then bookmarked_at is not null
      else true
    end
  ),
  ranked as (
    select f.*,
           row_number() over (
             order by
               case when p_seed is not null then md5(f.id::text || p_seed) end,
               case when v_filter = 'bookmarked' then f.bookmarked_at end desc nulls last,
               case when v_filter in ('incorrect', 'correct', 'attempted') then f.last_attempted_at end desc nulls last,
               f.created_at desc, f.id
           ) as rn
    from filtered f
  ),
  page as (
    select * from ranked where rn > v_offset and rn <= v_offset + v_limit
  )
  select jsonb_build_object(
    'total', (select count(*) from filtered),
    'limit', v_limit,
    'offset', v_offset,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', p.id,
          'stem', p.stem,
          'difficulty', p.difficulty,
          'subject', jsonb_build_object('id', s.id, 'name', s.name),
          'topic', case when t.id is null then null else jsonb_build_object('id', t.id, 'name', t.name) end,
          'options', (select coalesce(jsonb_agg(jsonb_build_object('label', o.label, 'body', o.body) order by o.label), '[]'::jsonb)
                      from public.question_options o where o.question_id = p.id),
          'is_bookmarked', p.bookmarked_at is not null,
          'attempts_count', coalesce(p.attempts_count, 0),
          'last_attempt', case when p.last_attempted_at is null then null else jsonb_build_object(
              'selected_option', p.last_selected, 'is_correct', p.last_correct, 'created_at', p.last_attempted_at) end
        ) order by p.rn)
      from page p
      join public.subjects s on s.id = p.subject_id
      left join public.topics t on t.id = p.topic_id
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Submit a practice answer. Correctness is decided by the database.
-- ---------------------------------------------------------------------------
create or replace function public.submit_practice_answer(
  p_question_id        uuid,
  p_selected_option    public.option_label,
  p_mode               public.practice_mode default 'practice',
  p_time_spent_seconds integer default null
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid     uuid := public.require_active_user();
  v_key     record;
  v_correct boolean;
  v_refs    jsonb;
begin
  if p_selected_option is null then
    raise exception 'Please select an answer.' using errcode = '22023';
  end if;
  if not public.question_is_visible(p_question_id) then
    raise exception 'This question is not available.' using errcode = 'P0002';
  end if;
  -- Practice must not leak answers to an exam the student is sitting right now.
  if exists (
    select 1 from public.exam_answers ea
    join public.exam_attempts a on a.id = ea.attempt_id
    where a.user_id = v_uid and a.status = 'in_progress' and a.expires_at > now()
      and ea.question_id = p_question_id
  ) then
    raise exception 'This question is part of a mock exam you are currently taking.' using errcode = '42501';
  end if;

  select correct_option, explanation into v_key from public.question_keys where question_id = p_question_id;
  if not found then
    raise exception 'This question is not available.' using errcode = 'P0002';
  end if;

  v_correct := v_key.correct_option = p_selected_option;

  insert into public.student_attempts (user_id, question_id, selected_option, is_correct, mode, time_spent_seconds)
  values (v_uid, p_question_id, p_selected_option, v_correct, coalesce(p_mode, 'practice'),
          case when p_time_spent_seconds between 0 and 86400 then p_time_spent_seconds end);

  select coalesce(jsonb_agg(jsonb_build_object('citation', r.citation, 'url', r.url) order by r.sort_order), '[]'::jsonb)
    into v_refs from public.question_references r where r.question_id = p_question_id;

  return jsonb_build_object(
    'is_correct', v_correct,
    'selected_option', p_selected_option,
    'correct_option', v_key.correct_option,
    'explanation', v_key.explanation,
    'references', v_refs
  );
end;
$$;

-- Solution for a question the student has already answered (or staff preview).
create or replace function public.get_question_solution(p_question_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := public.require_active_user();
  v_key record;
begin
  if not public.is_staff() and not exists (
    select 1 from public.student_attempts where user_id = v_uid and question_id = p_question_id
  ) then
    raise exception 'Answer this question first to see its solution.' using errcode = '42501';
  end if;
  select correct_option, explanation into v_key from public.question_keys where question_id = p_question_id;
  if not found then
    raise exception 'Solution not available.' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'correct_option', v_key.correct_option,
    'explanation', v_key.explanation,
    'references', (select coalesce(jsonb_agg(jsonb_build_object('citation', r.citation, 'url', r.url) order by r.sort_order), '[]'::jsonb)
                   from public.question_references r where r.question_id = p_question_id)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Student dashboard — every number is computed from the student's records.
-- ---------------------------------------------------------------------------
create or replace function public.get_student_dashboard()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := public.require_active_user();
begin
  return jsonb_build_object(
    'totals', (
      select jsonb_build_object(
        'attempts', count(*),
        'correct', count(*) filter (where is_correct),
        'incorrect', count(*) filter (where not is_correct),
        'unique_questions', count(distinct question_id),
        'accuracy', case when count(*) > 0 then round(100.0 * count(*) filter (where is_correct) / count(*), 1) end,
        'last_7_days', count(*) filter (where created_at > now() - interval '7 days')
      )
      from public.student_attempts where user_id = v_uid
    ),
    'bookmarks', (
      select count(*) from public.bookmarks b
      where b.user_id = v_uid and public.question_is_visible(b.question_id)
    ),
    'open_incorrect', (
      select count(*) from (
        select distinct on (question_id) question_id, is_correct
        from public.student_attempts where user_id = v_uid
        order by question_id, created_at desc
      ) l where not l.is_correct and public.question_is_visible(l.question_id)
    ),
    'subjects', (
      select coalesce(jsonb_agg(x order by x.sort_order, x.name), '[]'::jsonb) from (
        select s.id, s.name, s.slug, s.icon, s.sort_order,
               (select count(*) from public.questions q
                 left join public.topics t on t.id = q.topic_id
                 where q.subject_id = s.id and q.status = 'published' and (t.id is null or t.is_published)) as total_questions,
               coalesce(a.unique_attempted, 0) as unique_attempted,
               coalesce(a.attempts, 0) as attempts,
               coalesce(a.correct, 0) as correct
        from public.subjects s
        left join (
          select q.subject_id, count(distinct sa.question_id) as unique_attempted,
                 count(*) as attempts, count(*) filter (where sa.is_correct) as correct
          from public.student_attempts sa join public.questions q on q.id = sa.question_id
          where sa.user_id = v_uid
          group by q.subject_id
        ) a on a.subject_id = s.id
        where s.is_published
      ) x
    ),
    'weak_topics', (
      select coalesce(jsonb_agg(w order by w.accuracy, w.attempts desc), '[]'::jsonb) from (
        select t.id, t.name, s.id as subject_id, s.name as subject_name, count(*) as attempts,
               round(100.0 * count(*) filter (where sa.is_correct) / count(*), 1) as accuracy
        from public.student_attempts sa
        join public.questions q on q.id = sa.question_id
        join public.topics t on t.id = q.topic_id
        join public.subjects s on s.id = q.subject_id
        where sa.user_id = v_uid and t.is_published and s.is_published
        group by t.id, t.name, s.id, s.name
        having count(*) >= 3 and 100.0 * count(*) filter (where sa.is_correct) / count(*) < 70
        order by 6, 5 desc
        limit 5
      ) w
    ),
    'recent_activity', (
      select coalesce(jsonb_agg(r order by r.created_at desc), '[]'::jsonb) from (
        select sa.id, sa.question_id, left(q.stem, 160) as stem, s.name as subject_name,
               sa.is_correct, sa.created_at
        from public.student_attempts sa
        join public.questions q on q.id = sa.question_id
        join public.subjects s on s.id = q.subject_id
        where sa.user_id = v_uid
        order by sa.created_at desc
        limit 8
      ) r
    ),
    'continue', (
      select jsonb_build_object('subject_id', s.id, 'subject_name', s.name, 'topic_id', t.id, 'topic_name', t.name,
                                'last_practiced_at', sa.created_at)
      from public.student_attempts sa
      join public.questions q on q.id = sa.question_id
      join public.subjects s on s.id = q.subject_id and s.is_published
      left join public.topics t on t.id = q.topic_id and t.is_published
      where sa.user_id = v_uid
      order by sa.created_at desc
      limit 1
    ),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object('date', d::date, 'attempts', coalesce(c.attempts, 0), 'correct', coalesce(c.correct, 0)) order by d), '[]'::jsonb)
      from generate_series((now() - interval '13 days')::date, now()::date, interval '1 day') d
      left join (
        select created_at::date as day, count(*) as attempts, count(*) filter (where is_correct) as correct
        from public.student_attempts
        where user_id = v_uid and created_at >= (now() - interval '13 days')::date
        group by 1
      ) c on c.day = d::date
    ),
    'exams', jsonb_build_object(
      'available', (
        select count(*) from public.mock_exams e
        where e.status = 'published'
          and (e.available_from is null or e.available_from <= now())
          and (e.available_until is null or e.available_until > now())
      ),
      'in_progress', (
        select coalesce(jsonb_agg(jsonb_build_object('attempt_id', a.id, 'exam_id', e.id, 'title', e.title, 'expires_at', a.expires_at)), '[]'::jsonb)
        from public.exam_attempts a join public.mock_exams e on e.id = a.exam_id
        where a.user_id = v_uid and a.status = 'in_progress' and a.expires_at > now()
      ),
      'recent', (
        select coalesce(jsonb_agg(x order by x.submitted_at desc), '[]'::jsonb) from (
          select a.id as attempt_id, e.id as exam_id, e.title, a.score_percent, a.correct_count,
                 a.total_questions, a.passed, a.submitted_at
          from public.exam_attempts a join public.mock_exams e on e.id = a.exam_id
          where a.user_id = v_uid and a.status = 'submitted'
          order by a.submitted_at desc
          limit 5
        ) x
      )
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Detailed analytics for the student.
-- ---------------------------------------------------------------------------
create or replace function public.get_student_analytics(p_days integer default 30)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid  uuid := public.require_active_user();
  v_days integer := least(greatest(coalesce(p_days, 30), 7), 365);
begin
  return jsonb_build_object(
    'days', v_days,
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object('date', d::date, 'attempts', coalesce(c.attempts, 0), 'correct', coalesce(c.correct, 0)) order by d), '[]'::jsonb)
      from generate_series((now() - make_interval(days => v_days - 1))::date, now()::date, interval '1 day') d
      left join (
        select created_at::date as day, count(*) as attempts, count(*) filter (where is_correct) as correct
        from public.student_attempts
        where user_id = v_uid and created_at >= (now() - make_interval(days => v_days - 1))::date
        group by 1
      ) c on c.day = d::date
    ),
    'subjects', (
      select coalesce(jsonb_agg(x order by x.attempts desc), '[]'::jsonb) from (
        select s.id, s.name, count(*) as attempts, count(*) filter (where sa.is_correct) as correct,
               count(distinct sa.question_id) as unique_questions,
               round(100.0 * count(*) filter (where sa.is_correct) / count(*), 1) as accuracy
        from public.student_attempts sa
        join public.questions q on q.id = sa.question_id
        join public.subjects s on s.id = q.subject_id
        where sa.user_id = v_uid
        group by s.id, s.name
      ) x
    ),
    'topics', (
      select coalesce(jsonb_agg(x order by x.accuracy, x.attempts desc), '[]'::jsonb) from (
        select t.id, t.name, s.name as subject_name, count(*) as attempts,
               count(*) filter (where sa.is_correct) as correct,
               round(100.0 * count(*) filter (where sa.is_correct) / count(*), 1) as accuracy
        from public.student_attempts sa
        join public.questions q on q.id = sa.question_id
        join public.topics t on t.id = q.topic_id
        join public.subjects s on s.id = q.subject_id
        where sa.user_id = v_uid
        group by t.id, t.name, s.name
      ) x
    ),
    'difficulty', (
      select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select coalesce(q.difficulty::text, 'unrated') as difficulty, count(*) as attempts,
               round(100.0 * count(*) filter (where sa.is_correct) / count(*), 1) as accuracy
        from public.student_attempts sa join public.questions q on q.id = sa.question_id
        where sa.user_id = v_uid
        group by 1
      ) x
    ),
    'exams', (
      select coalesce(jsonb_agg(x order by x.submitted_at), '[]'::jsonb) from (
        select a.id as attempt_id, e.title, a.score_percent, a.submitted_at
        from public.exam_attempts a join public.mock_exams e on e.id = a.exam_id
        where a.user_id = v_uid and a.status = 'submitted'
        order by a.submitted_at desc
        limit 20
      ) x
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Paginated practice history.
-- ---------------------------------------------------------------------------
create or replace function public.get_practice_history(
  p_subject_id uuid default null,
  p_result     text default 'all',
  p_limit      integer default 20,
  p_offset     integer default 0
)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid    uuid := public.require_active_user();
  v_limit  integer := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
begin
  return (
    with h as (
      select sa.id, sa.question_id, sa.selected_option, sa.is_correct, sa.mode, sa.created_at,
             left(q.stem, 240) as stem, s.id as subject_id, s.name as subject_name, t.name as topic_name,
             public.question_is_visible(q.id) as available
      from public.student_attempts sa
      join public.questions q on q.id = sa.question_id
      join public.subjects s on s.id = q.subject_id
      left join public.topics t on t.id = q.topic_id
      where sa.user_id = v_uid
        and (p_subject_id is null or q.subject_id = p_subject_id)
        and (coalesce(p_result, 'all') = 'all'
             or (p_result = 'correct' and sa.is_correct)
             or (p_result = 'incorrect' and not sa.is_correct))
    )
    select jsonb_build_object(
      'total', (select count(*) from h),
      'items', coalesce((select jsonb_agg(row_to_json(p) order by p.created_at desc)
                         from (select * from h order by created_at desc limit v_limit offset v_offset) p), '[]'::jsonb)
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Public contact form with spam protection (honeypot, minimum fill time,
-- per-address and global rate limits).
-- ---------------------------------------------------------------------------
create or replace function public.submit_contact_message(
  p_full_name   text,
  p_email       text,
  p_subject     text,
  p_message     text,
  p_phone       text default null,
  p_website     text default null,   -- honeypot: must stay empty
  p_elapsed_ms  integer default null  -- time the form was open
)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  -- Bots: accept silently without storing.
  if nullif(btrim(coalesce(p_website, '')), '') is not null or coalesce(p_elapsed_ms, 0) < 2500 then
    return true;
  end if;

  if char_length(btrim(coalesce(p_full_name, ''))) not between 2 and 120 then
    raise exception 'Please enter your full name.' using errcode = '22023';
  end if;
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 320 then
    raise exception 'Please enter a valid e-mail address.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_subject, ''))) not between 2 and 200 then
    raise exception 'Please enter a subject.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_message, ''))) not between 10 and 5000 then
    raise exception 'Your message must be between 10 and 5000 characters.' using errcode = '22023';
  end if;

  if (select count(*) from public.contact_messages
      where lower(email) = v_email and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'You have sent several messages recently. Please try again later.' using errcode = '54000';
  end if;
  if (select count(*) from public.contact_messages where created_at > now() - interval '10 minutes') >= 50 then
    raise exception 'We are receiving a high volume of messages. Please try again shortly.' using errcode = '54000';
  end if;

  insert into public.contact_messages (full_name, email, phone, subject, message)
  values (btrim(p_full_name), v_email, nullif(btrim(left(coalesce(p_phone, ''), 30)), ''),
          btrim(p_subject), btrim(p_message));
  return true;
end;
$$;
