-- Exam results gain a per-topic breakdown so students can see which topics to
-- revise after a mock exam. Additive: same signature, same security checks and
-- same keys as before, plus "topics". CREATE OR REPLACE keeps existing grants.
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
    ),
    -- Per-topic breakdown (questions without a topic are counted only under their subject).
    'topics', (
      select coalesce(jsonb_agg(x order by x.accuracy, x.total desc, x.name), '[]'::jsonb) from (
        select t.id, t.name, s.id as subject_id, s.name as subject_name, count(*) as total,
               count(*) filter (where ea.is_correct) as correct,
               count(*) filter (where ea.selected_option is not null and not ea.is_correct) as incorrect,
               count(*) filter (where ea.selected_option is null) as unanswered,
               round(100.0 * count(*) filter (where ea.is_correct) / count(*), 1) as accuracy
        from public.exam_answers ea
        join public.questions q on q.id = ea.question_id
        join public.subjects s on s.id = q.subject_id
        join public.topics t on t.id = q.topic_id
        where ea.attempt_id = p_attempt_id
        group by t.id, t.name, s.id, s.name
      ) x
    )
  );
end;
$$;
