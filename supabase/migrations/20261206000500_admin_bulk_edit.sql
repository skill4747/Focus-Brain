-- =============================================================================
-- Admin control: bulk-edit subject, topic and difficulty of many questions at
-- once (in addition to the existing bulk publish / unpublish / archive / delete).
-- Staff only; every change is written to the audit log.
-- =============================================================================

create or replace function public.admin_bulk_update_questions(p_ids uuid[], p_changes jsonb)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_n integer;
  v_subject uuid;
  v_topic uuid;
  v_set_subject boolean := p_changes ? 'subject_id' and nullif(p_changes ->> 'subject_id', '') is not null;
  v_set_topic boolean := p_changes ? 'topic_id';
  v_set_difficulty boolean := p_changes ? 'difficulty';
  v_difficulty public.difficulty_level;
begin
  perform public.assert_staff();
  if p_ids is null or cardinality(p_ids) = 0 then
    return 0;
  end if;
  if cardinality(p_ids) > 500 then
    raise exception 'Select at most 500 questions at a time.' using errcode = '22023';
  end if;
  if not (v_set_subject or v_set_topic or v_set_difficulty) then
    raise exception 'Choose at least one change.' using errcode = '22023';
  end if;

  if v_set_subject then
    v_subject := (p_changes ->> 'subject_id')::uuid;
    if not exists (select 1 from public.subjects where id = v_subject) then
      raise exception 'Subject not found.' using errcode = '22023';
    end if;
  end if;
  if v_set_topic then
    v_topic := nullif(p_changes ->> 'topic_id', '')::uuid;
    if v_topic is not null then
      if not v_set_subject then
        raise exception 'Choose the subject together with the topic.' using errcode = '22023';
      end if;
      if not exists (select 1 from public.topics where id = v_topic and subject_id = v_subject) then
        raise exception 'That topic does not belong to the chosen subject.' using errcode = '22023';
      end if;
    end if;
  end if;
  if v_set_difficulty then
    v_difficulty := nullif(p_changes ->> 'difficulty', '')::public.difficulty_level;
  end if;

  update public.questions q set
    subject_id = case when v_set_subject then v_subject else q.subject_id end,
    -- Moving to another subject clears a topic that would no longer match.
    topic_id   = case when v_set_topic then v_topic when v_set_subject and v_subject is distinct from q.subject_id then null else q.topic_id end,
    difficulty = case when v_set_difficulty then v_difficulty else q.difficulty end,
    updated_by = auth.uid()
  where q.id = any (p_ids);
  get diagnostics v_n = row_count;

  perform public.write_audit('questions.bulk_updated', 'question', null,
    jsonb_build_object('count', v_n, 'changes', p_changes));
  return v_n;
end;
$$;

revoke execute on function public.admin_bulk_update_questions(uuid[], jsonb) from public, anon;
grant execute on function public.admin_bulk_update_questions(uuid[], jsonb) to authenticated;
