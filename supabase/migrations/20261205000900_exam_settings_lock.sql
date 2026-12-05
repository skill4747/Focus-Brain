-- =============================================================================
-- Focus Brain by Dr. Ali — Lock exam settings outside draft
-- Once an exam leaves draft, the settings that decide how it is sat and scored
-- (duration, question count, pass mark, attempt limit, question order) are
-- locked in the database, so they cannot be changed through the API while
-- students hold results. Wording, the availability window and review
-- visibility stay editable (e.g. releasing answers after the exam closes).
-- Additive and safe to apply on a database that already has 0100–0800.
-- =============================================================================

create or replace function public.mock_exams_settings_lock()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.status <> 'draft' and (
       new.duration_minutes  is distinct from old.duration_minutes
    or new.question_count    is distinct from old.question_count
    or new.pass_percent      is distinct from old.pass_percent
    or new.max_attempts      is distinct from old.max_attempts
    or new.shuffle_questions is distinct from old.shuffle_questions
    or new.created_by        is distinct from old.created_by
  ) then
    raise exception 'Move the exam back to draft before changing its duration, question count, pass mark, attempt limit or question order.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.mock_exams_settings_lock() from public, anon, authenticated;

drop trigger if exists mock_exams_settings_lock on public.mock_exams;
create trigger mock_exams_settings_lock
  before update on public.mock_exams
  for each row execute function public.mock_exams_settings_lock();
