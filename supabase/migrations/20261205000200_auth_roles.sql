-- =============================================================================
-- Identity, roles and integrity rules
-- Role checks read ONLY public.user_roles (never JWT/user metadata).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Role helper functions (SECURITY DEFINER so they can be used inside RLS
-- policies without recursion; they only ever answer for auth.uid()).
-- ---------------------------------------------------------------------------
create or replace function public.current_app_role()
returns public.app_role
language sql stable security definer set search_path = ''
as $$
  select r.role
  from public.user_roles r
  join public.profiles p on p.id = r.user_id
  where r.user_id = auth.uid() and p.status = 'active'
$$;

create or replace function public.is_active_user()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'active')
$$;

create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.current_app_role() in ('owner', 'admin', 'content_manager'), false)
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.current_app_role() in ('owner', 'admin'), false)
$$;

create or replace function public.is_owner()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.current_app_role() = 'owner', false)
$$;

-- Internal guard helpers ------------------------------------------------------
create or replace function public.assert_staff()
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_staff() then
    raise exception 'You do not have permission to perform this action.' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.assert_admin()
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Administrator permission is required.' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.write_audit(p_action text, p_target_type text, p_target_id text, p_details jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = ''
as $$
  insert into public.audit_log (actor_id, action, target_type, target_id, details)
  values (auth.uid(), p_action, p_target_type, p_target_id, coalesce(p_details, '{}'::jsonb));
$$;

-- ---------------------------------------------------------------------------
-- New user provisioning: every sign-up becomes a STUDENT. Display name may come
-- from sign-up metadata; the role never does.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, phone)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), ''), 120),
    left(nullif(btrim(new.raw_user_meta_data ->> 'phone'), ''), 30)
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role) values (new.id, 'student')
  on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep profile e-mail in sync when a user changes their auth e-mail.
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = coalesce(new.email, '') where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.handle_user_email_change();

-- ---------------------------------------------------------------------------
-- Integrity triggers for the content workflow
-- ---------------------------------------------------------------------------

-- A question can only be (or remain) published when it is complete.
create or replace function public.check_question_publishable()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_status public.content_status;
  v_options int;
  v_has_key boolean;
begin
  select status into v_status from public.questions where id = new.id;
  if v_status is distinct from 'published' then
    return null;
  end if;
  select count(*) into v_options from public.question_options where question_id = new.id;
  select exists (select 1 from public.question_keys where question_id = new.id) into v_has_key;
  if v_options <> 4 or not v_has_key then
    raise exception 'A question can only be published with four options (A–D) and a correct answer.'
      using errcode = '23514';
  end if;
  return null;
end;
$$;

create constraint trigger questions_publishable
  after insert or update on public.questions
  deferrable initially deferred
  for each row execute function public.check_question_publishable();

-- Maintain published_at, block unpublishing questions used by live exams.
create or replace function public.questions_status_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_exam text;
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    new.published_at := now();
  end if;

  if tg_op = 'UPDATE' and old.status = 'published' and new.status <> 'published' then
    select e.title into v_exam
    from public.mock_exam_questions meq
    join public.mock_exams e on e.id = meq.exam_id
    where meq.question_id = new.id and e.status = 'published'
    limit 1;
    if v_exam is not null then
      raise exception 'This question is used in the published exam "%". Unpublish that exam first.', v_exam
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger questions_status_guard
  before insert or update of status on public.questions
  for each row execute function public.questions_status_guard();

-- Exams: validate before publishing; maintain lifecycle timestamps.
create or replace function public.mock_exams_status_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_count int;
  v_unpublished int;
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    select count(*), count(*) filter (where q.status <> 'published')
      into v_count, v_unpublished
    from public.mock_exam_questions meq
    join public.questions q on q.id = meq.question_id
    where meq.exam_id = new.id;

    if v_count = 0 then
      raise exception 'Add questions before publishing this exam.' using errcode = '23514';
    end if;
    if v_count <> new.question_count then
      raise exception 'This exam is configured for % questions but % are selected.', new.question_count, v_count
        using errcode = '23514';
    end if;
    if v_unpublished > 0 then
      raise exception '% selected question(s) are not published.', v_unpublished using errcode = '23514';
    end if;
    new.published_at := now();
  end if;

  if new.status = 'archived' and (tg_op = 'INSERT' or old.status is distinct from 'archived') then
    new.archived_at := now();
  elsif new.status <> 'archived' then
    new.archived_at := null;
  end if;
  return new;
end;
$$;

create trigger mock_exams_status_guard
  before insert or update on public.mock_exams
  for each row execute function public.mock_exams_status_guard();

-- Exam question lists may only change while the exam is a draft.
create or replace function public.mock_exam_questions_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_status public.exam_status;
begin
  select status into v_status from public.mock_exams
  where id = coalesce(new.exam_id, old.exam_id);
  if v_status is not null and v_status <> 'draft' then
    raise exception 'Questions can only be changed while the exam is a draft.' using errcode = '23514';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger mock_exam_questions_guard
  before insert or update or delete on public.mock_exam_questions
  for each row execute function public.mock_exam_questions_guard();

-- Profiles: only administrators (via RPC) may change account status.
create or replace function public.profiles_protect_columns()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status is distinct from old.status
     and current_setting('focusbrain.allow_status_change', true) is distinct from 'on'
     and auth.uid() is not null then
    raise exception 'Account status can only be changed by an administrator.' using errcode = '42501';
  end if;
  if new.email is distinct from old.email and auth.uid() is not null
     and current_setting('focusbrain.allow_status_change', true) is distinct from 'on' then
    new.email := old.email;   -- e-mail is managed by Supabase Auth
  end if;
  return new;
end;
$$;

create trigger profiles_protect_columns
  before update on public.profiles
  for each row execute function public.profiles_protect_columns();

-- ---------------------------------------------------------------------------
-- Role & ownership management (RPC)
-- ---------------------------------------------------------------------------

-- Initial owner provisioning. NOT callable by anon/authenticated: run it from
-- the Supabase SQL editor (postgres role) after the person has signed up.
create or replace function public.provision_owner(p_email text, p_replace_existing boolean default false)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid;
  v_existing uuid;
begin
  select id into v_user from public.profiles where lower(email) = lower(btrim(p_email));
  if v_user is null then
    raise exception 'No registered account found for %. The person must sign up first.', p_email;
  end if;

  select user_id into v_existing from public.user_roles where role = 'owner';
  if v_existing is not null and v_existing <> v_user then
    if not p_replace_existing then
      raise exception 'An owner already exists. Use transfer_ownership() from the admin portal, or pass p_replace_existing => true.';
    end if;
    update public.user_roles set role = 'admin' where user_id = v_existing;
  end if;

  insert into public.user_roles (user_id, role) values (v_user, 'owner')
  on conflict (user_id) do update set role = 'owner', granted_by = null;

  perform set_config('focusbrain.allow_status_change', 'on', true);
  update public.profiles set status = 'active' where id = v_user;

  insert into public.audit_log (actor_id, action, target_type, target_id, details)
  values (null, 'owner.provisioned', 'user', v_user::text,
          jsonb_build_object('email', p_email, 'replaced', v_existing));
  return v_user;
end;
$$;

-- Owner/Admin: assign admin / content_manager / student roles.
create or replace function public.admin_set_user_role(p_user_id uuid, p_role public.app_role)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_caller_role public.app_role := public.current_app_role();
  v_target_role public.app_role;
begin
  perform public.assert_admin();
  if p_user_id = auth.uid() then
    raise exception 'You cannot change your own role.' using errcode = '42501';
  end if;
  if p_role = 'owner' then
    raise exception 'Use ownership transfer to appoint a new owner.' using errcode = '42501';
  end if;

  select role into v_target_role from public.user_roles where user_id = p_user_id for update;
  if v_target_role is null then
    raise exception 'User not found.' using errcode = 'P0002';
  end if;
  if v_target_role = 'owner' then
    raise exception 'The owner''s role cannot be changed. Transfer ownership instead.' using errcode = '42501';
  end if;
  if (v_target_role = 'admin' or p_role = 'admin') and v_caller_role <> 'owner' then
    raise exception 'Only the owner can grant or revoke administrator access.' using errcode = '42501';
  end if;

  update public.user_roles set role = p_role, granted_by = auth.uid() where user_id = p_user_id;
  perform public.write_audit('role.changed', 'user', p_user_id::text,
    jsonb_build_object('from', v_target_role, 'to', p_role));
end;
$$;

-- Owner: hand primary ownership to an existing, active administrator.
create or replace function public.transfer_ownership(p_new_owner uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_target_role public.app_role;
begin
  if not public.is_owner() then
    raise exception 'Only the current owner can transfer ownership.' using errcode = '42501';
  end if;
  if p_new_owner = v_caller then
    raise exception 'You are already the owner.' using errcode = '22023';
  end if;
  select r.role into v_target_role
  from public.user_roles r join public.profiles p on p.id = r.user_id
  where r.user_id = p_new_owner and p.status = 'active'
  for update of r;
  if v_target_role is distinct from 'admin' then
    raise exception 'Ownership can only be transferred to an active administrator.' using errcode = '22023';
  end if;

  update public.user_roles set role = 'admin', granted_by = p_new_owner where user_id = v_caller;
  update public.user_roles set role = 'owner', granted_by = v_caller where user_id = p_new_owner;
  perform public.write_audit('ownership.transferred', 'user', p_new_owner::text,
    jsonb_build_object('previous_owner', v_caller));
end;
$$;

-- Owner/Admin: suspend or reactivate accounts.
create or replace function public.admin_set_user_status(p_user_id uuid, p_status public.account_status)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_caller_role public.app_role := public.current_app_role();
  v_target_role public.app_role;
begin
  perform public.assert_admin();
  if p_user_id = auth.uid() then
    raise exception 'You cannot change the status of your own account.' using errcode = '42501';
  end if;
  select role into v_target_role from public.user_roles where user_id = p_user_id;
  if v_target_role is null then
    raise exception 'User not found.' using errcode = 'P0002';
  end if;
  if v_target_role = 'owner' then
    raise exception 'The owner account cannot be suspended.' using errcode = '42501';
  end if;
  if v_target_role = 'admin' and v_caller_role <> 'owner' then
    raise exception 'Only the owner can suspend an administrator.' using errcode = '42501';
  end if;

  perform set_config('focusbrain.allow_status_change', 'on', true);
  update public.profiles set status = p_status where id = p_user_id;
  perform public.write_audit('user.status_changed', 'user', p_user_id::text,
    jsonb_build_object('status', p_status));
end;
$$;

-- Owner/Admin: look up a registered account to promote it to staff.
create or replace function public.admin_find_user(p_email text)
returns table (id uuid, email text, full_name text, role public.app_role, status public.account_status)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.assert_admin();
  return query
    select p.id, p.email, p.full_name, r.role, p.status
    from public.profiles p join public.user_roles r on r.user_id = p.id
    where lower(p.email) = lower(btrim(p_email));
end;
$$;

-- Any signed-in user: record activity (throttled client-side).
create or replace function public.touch_last_seen()
returns void
language sql security definer set search_path = ''
as $$
  update public.profiles set last_seen_at = now()
  where id = auth.uid() and (last_seen_at is null or last_seen_at < now() - interval '5 minutes');
$$;
