-- =============================================================================
-- Focus Brain by Dr. Ali — Question images (medical figures, diagrams, radiology)
--
-- * Files live in the PRIVATE Supabase Storage bucket "question-media".
-- * Every file has a catalogue row in public.media_assets carrying the
--   accessibility text and the licence / credit / source of the image.
-- * public.question_media attaches an asset to a question, either to the
--   question stem or to the explanation.
-- * A student can read an image only when they could read the text it
--   belongs to: stem images follow question visibility (or the student's own
--   exam attempt); explanation images follow the solution rules (answered in
--   practice, or a submitted exam whose review shows explanations) and are
--   never shown while the question is part of the student's open exam.
-- * Only staff (owner / admin / content manager) can upload, edit or delete.
-- Additive: no existing table or function is changed.
-- =============================================================================

create type public.media_placement as enum ('stem', 'explanation');

create table public.media_assets (
  id            uuid primary key default gen_random_uuid(),
  storage_path  text not null unique
                check (storage_path ~ '^[a-z0-9][a-z0-9/_.-]{2,199}$' and storage_path !~ '\.\.'),
  mime_type     text not null check (mime_type in ('image/png', 'image/jpeg', 'image/webp')),
  byte_size     integer not null check (byte_size between 1 and 5242880),
  width         integer check (width between 1 and 10000),
  height        integer check (height between 1 and 10000),
  title         text not null check (char_length(btrim(title)) between 2 and 200),
  alt_text      text not null check (char_length(btrim(alt_text)) between 5 and 500),
  caption       text check (caption is null or char_length(caption) <= 1000),
  credit        text not null check (char_length(btrim(credit)) between 2 and 300),
  licence       text not null check (char_length(btrim(licence)) between 2 and 120),
  source_url    text check (source_url is null or (source_url ~* '^https?://' and char_length(source_url) <= 1000)),
  subject_id    uuid references public.subjects (id) on delete set null,
  topic_id      uuid references public.topics (id) on delete set null,
  created_by    uuid references public.profiles (id) on delete set null,
  updated_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index media_assets_subject_idx on public.media_assets (subject_id, created_at desc);
create index media_assets_topic_idx on public.media_assets (topic_id);
create trigger media_assets_updated_at before update on public.media_assets
  for each row execute function public.set_updated_at();

create table public.question_media (
  question_id  uuid not null references public.questions (id) on delete cascade,
  asset_id     uuid not null references public.media_assets (id) on delete restrict,
  placement    public.media_placement not null default 'stem',
  position     smallint not null default 0 check (position between 0 and 20),
  primary key (question_id, asset_id, placement)
);
create index question_media_asset_idx on public.question_media (asset_id);

alter table public.media_assets   enable row level security;
alter table public.question_media enable row level security;

-- Staff read the catalogue directly; all writes go through the functions below.
create policy "media_assets: staff read" on public.media_assets
  for select to authenticated using ((select public.is_staff()));
create policy "question_media: staff read" on public.question_media
  for select to authenticated using ((select public.is_staff()));

revoke all on public.media_assets, public.question_media from anon;
revoke insert, update, delete, truncate, references, trigger on public.media_assets, public.question_media from authenticated;
grant select on public.media_assets, public.question_media to authenticated;

-- ---------------------------------------------------------------------------
-- Visibility rules
-- ---------------------------------------------------------------------------
create or replace function public.question_media_visible(p_question_id uuid, p_placement public.media_placement)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_staff() or (
    public.is_active_user() and case p_placement
      when 'stem' then
        public.question_is_visible(p_question_id)
        or exists (
          select 1 from public.exam_answers ea
          join public.exam_attempts at on at.id = ea.attempt_id
          where at.user_id = auth.uid() and ea.question_id = p_question_id
        )
      else
        -- Never while the question is part of the student's open exam.
        not exists (
          select 1 from public.exam_answers ea
          join public.exam_attempts at on at.id = ea.attempt_id
          where at.user_id = auth.uid() and ea.question_id = p_question_id and at.status = 'in_progress'
        )
        and (
        exists (select 1 from public.student_attempts sa
                where sa.user_id = auth.uid() and sa.question_id = p_question_id)
        or exists (
          select 1 from public.exam_answers ea
          join public.exam_attempts at on at.id = ea.attempt_id
          join public.mock_exams e on e.id = at.exam_id
          where at.user_id = auth.uid() and ea.question_id = p_question_id
            and at.status = 'submitted' and e.allow_review and e.show_explanations
        ))
    end
  )
$$;

-- Used by the storage policy: may the caller read the object at this path?
create or replace function public.media_object_readable(p_path text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_staff() or exists (
    select 1
    from public.media_assets a
    join public.question_media qm on qm.asset_id = a.id
    where a.storage_path = p_path
      and public.question_media_visible(qm.question_id, qm.placement)
  )
$$;

-- ---------------------------------------------------------------------------
-- Student/staff: image metadata for a set of questions, filtered by the rules
-- above. Returns { "<question_id>": [ {asset_id, path, placement, ...} ] }.
-- The client turns each path into a short-lived signed URL; the storage policy
-- applies the same rule again.
-- ---------------------------------------------------------------------------
create or replace function public.get_question_media(p_question_ids uuid[])
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_active_user();
  if p_question_ids is null or cardinality(p_question_ids) = 0 then
    return '{}'::jsonb;
  end if;
  if cardinality(p_question_ids) > 200 then
    raise exception 'Request media for at most 200 questions at a time.' using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_object_agg(question_id, items)
    from (
      select qm.question_id,
             jsonb_agg(jsonb_build_object(
               'asset_id', a.id, 'path', a.storage_path, 'placement', qm.placement, 'position', qm.position,
               'title', a.title, 'alt_text', a.alt_text, 'caption', a.caption, 'credit', a.credit,
               'licence', a.licence, 'source_url', a.source_url, 'width', a.width, 'height', a.height
             ) order by qm.placement, qm.position, a.title) as items
      from public.question_media qm
      join public.media_assets a on a.id = qm.asset_id
      where qm.question_id = any (p_question_ids)
        and public.question_media_visible(qm.question_id, qm.placement)
      group by qm.question_id
    ) x
  ), '{}'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Staff: create / update an asset's catalogue entry.
-- On create the file must already be in the bucket; its type and size are
-- taken from Storage, not from the client.
-- ---------------------------------------------------------------------------
create or replace function public.admin_save_media_asset(p_payload jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_id      uuid := nullif(p_payload ->> 'id', '')::uuid;
  v_path    text := btrim(coalesce(p_payload ->> 'storage_path', ''));
  v_subject uuid := nullif(p_payload ->> 'subject_id', '')::uuid;
  v_topic   uuid := nullif(p_payload ->> 'topic_id', '')::uuid;
  v_title   text := btrim(coalesce(p_payload ->> 'title', ''));
  v_alt     text := btrim(coalesce(p_payload ->> 'alt_text', ''));
  v_caption text := nullif(btrim(coalesce(p_payload ->> 'caption', '')), '');
  v_credit  text := btrim(coalesce(p_payload ->> 'credit', ''));
  v_licence text := btrim(coalesce(p_payload ->> 'licence', ''));
  v_source  text := nullif(btrim(coalesce(p_payload ->> 'source_url', '')), '');
  v_width   integer := nullif(p_payload ->> 'width', '')::integer;
  v_height  integer := nullif(p_payload ->> 'height', '')::integer;
  v_mime    text;
  v_size    bigint;
begin
  perform public.assert_staff();

  if char_length(v_title) not between 2 and 200 then
    raise exception 'Title is required (2–200 characters).' using errcode = '22023';
  end if;
  if char_length(v_alt) not between 5 and 500 then
    raise exception 'Alternative text is required (5–500 characters) so the image is accessible.' using errcode = '22023';
  end if;
  if char_length(v_credit) not between 2 and 300 then
    raise exception 'Credit (author or owner of the image) is required.' using errcode = '22023';
  end if;
  if char_length(v_licence) not between 2 and 120 then
    raise exception 'Licence is required (for example "Public domain", "CC BY 4.0" or "Owned by Focus Brain").' using errcode = '22023';
  end if;
  if v_source is not null and (v_source !~* '^https?://' or char_length(v_source) > 1000) then
    raise exception 'Source must be a web address starting with http:// or https://.' using errcode = '22023';
  end if;
  if v_caption is not null and char_length(v_caption) > 1000 then
    raise exception 'Caption is too long (max 1000 characters).' using errcode = '22023';
  end if;
  if v_subject is not null and not exists (select 1 from public.subjects where id = v_subject) then
    raise exception 'Please choose a valid subject.' using errcode = '22023';
  end if;
  if v_topic is not null and not exists (
       select 1 from public.topics where id = v_topic and (v_subject is null or subject_id = v_subject)) then
    raise exception 'The selected topic does not belong to the selected subject.' using errcode = '22023';
  end if;
  if v_topic is not null and v_subject is null then
    select subject_id into v_subject from public.topics where id = v_topic;
  end if;

  if v_id is null then
    if v_path !~ '^[a-z0-9][a-z0-9/_.-]{2,199}$' or v_path ~ '\.\.' then
      raise exception 'Invalid file path.' using errcode = '22023';
    end if;
    select o.metadata ->> 'mimetype', (o.metadata ->> 'size')::bigint into v_mime, v_size
    from storage.objects o where o.bucket_id = 'question-media' and o.name = v_path;
    if not found then
      raise exception 'The uploaded file was not found in storage. Please upload it again.' using errcode = 'P0002';
    end if;
    if v_mime is null or v_mime not in ('image/png', 'image/jpeg', 'image/webp') then
      raise exception 'Only PNG, JPEG or WebP images are accepted.' using errcode = '22023';
    end if;
    if v_size is null or v_size not between 1 and 5242880 then
      raise exception 'Images must be smaller than 5 MB.' using errcode = '22023';
    end if;
    insert into public.media_assets (storage_path, mime_type, byte_size, width, height, title, alt_text, caption,
                                     credit, licence, source_url, subject_id, topic_id, created_by, updated_by)
    values (v_path, v_mime, v_size, v_width, v_height, v_title, v_alt, v_caption,
            v_credit, v_licence, v_source, v_subject, v_topic, v_uid, v_uid)
    returning id into v_id;
    perform public.write_audit('media.created', 'media_asset', v_id::text, jsonb_build_object('path', v_path, 'licence', v_licence));
  else
    update public.media_assets
       set title = v_title, alt_text = v_alt, caption = v_caption, credit = v_credit, licence = v_licence,
           source_url = v_source, subject_id = v_subject, topic_id = v_topic,
           width = coalesce(v_width, width), height = coalesce(v_height, height), updated_by = v_uid
     where id = v_id;
    if not found then
      raise exception 'Image not found.' using errcode = 'P0002';
    end if;
  end if;
  return v_id;
end;
$$;

-- Staff: remove a catalogue entry that no question uses. Returns the storage
-- path so the client can delete the file itself through the Storage API.
create or replace function public.admin_delete_media_asset(p_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_path text;
  v_used integer;
begin
  perform public.assert_staff();
  select count(*) into v_used from public.question_media where asset_id = p_id;
  if v_used > 0 then
    raise exception 'This image is used by % question(s). Remove it from those questions first.', v_used using errcode = '23503';
  end if;
  delete from public.media_assets where id = p_id returning storage_path into v_path;
  if v_path is null then
    raise exception 'Image not found.' using errcode = 'P0002';
  end if;
  perform public.write_audit('media.deleted', 'media_asset', p_id::text, jsonb_build_object('path', v_path));
  return v_path;
end;
$$;

-- Staff: replace the images attached to one question.
-- p_items: [{ asset_id, placement: 'stem' | 'explanation' }] in display order.
create or replace function public.admin_set_question_media(p_question_id uuid, p_items jsonb)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_n integer;
begin
  perform public.assert_staff();
  if not exists (select 1 from public.questions where id = p_question_id) then
    raise exception 'Question not found.' using errcode = 'P0002';
  end if;
  p_items := coalesce(p_items, '[]'::jsonb);
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 10 then
    raise exception 'Up to 10 images can be attached to a question.' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) i
    where coalesce(i ->> 'placement', 'stem') not in ('stem', 'explanation')
       or not exists (select 1 from public.media_assets a where a.id::text = i ->> 'asset_id')
  ) then
    raise exception 'One of the selected images no longer exists.' using errcode = '22023';
  end if;

  delete from public.question_media where question_id = p_question_id;
  insert into public.question_media (question_id, asset_id, placement, position)
  select p_question_id, (i ->> 'asset_id')::uuid, coalesce(i ->> 'placement', 'stem')::public.media_placement,
         (row_number() over (partition by coalesce(i ->> 'placement', 'stem') order by ord) - 1)::smallint
  from jsonb_array_elements(p_items) with ordinality as x(i, ord)
  on conflict do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

grant execute on function public.question_media_visible(uuid, public.media_placement) to authenticated;
grant execute on function public.media_object_readable(text)                        to authenticated;
grant execute on function public.get_question_media(uuid[])                         to authenticated;
grant execute on function public.admin_save_media_asset(jsonb)                      to authenticated;
grant execute on function public.admin_delete_media_asset(uuid)                     to authenticated;
grant execute on function public.admin_set_question_media(uuid, jsonb)              to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: private bucket + object policies.
-- The bucket enforces type and size limits server-side as well.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('question-media', 'question-media', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "question-media: read when the question allows" on storage.objects;
drop policy if exists "question-media: staff upload" on storage.objects;
drop policy if exists "question-media: staff update" on storage.objects;
drop policy if exists "question-media: staff delete" on storage.objects;

create policy "question-media: read when the question allows" on storage.objects
  for select to authenticated
  using (bucket_id = 'question-media' and public.media_object_readable(name));
create policy "question-media: staff upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'question-media' and (select public.is_staff()));
create policy "question-media: staff update" on storage.objects
  for update to authenticated
  using (bucket_id = 'question-media' and (select public.is_staff()))
  with check (bucket_id = 'question-media' and (select public.is_staff()));
create policy "question-media: staff delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'question-media' and (select public.is_staff()));
