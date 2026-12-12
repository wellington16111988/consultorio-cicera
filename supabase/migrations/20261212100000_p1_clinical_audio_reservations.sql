-- P1: reserve and rate-limit private clinical audio uploads.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to postgres, service_role;

create table if not exists private.clinical_audio_usage_config (
  id boolean primary key default true check (id),
  max_per_15_minutes integer not null default 5 check (max_per_15_minutes > 0),
  max_per_day integer not null default 30 check (max_per_day > 0),
  max_file_size_bytes bigint not null default 52428800 check (max_file_size_bytes > 0),
  reservation_ttl_minutes integer not null default 120 check (reservation_ttl_minutes > 0)
);
insert into private.clinical_audio_usage_config(id) values (true) on conflict (id) do nothing;

create table if not exists private.clinical_audio_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null unique,
  file_size_bytes bigint not null check (file_size_bytes > 0),
  mime_type text not null,
  status text not null default 'reserved' check (status in ('reserved','processing','completed','failed','expired')),
  gemini_file_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  lease_expires_at timestamptz,
  storage_deleted_at timestamptz,
  gemini_deleted_at timestamptz
);
create index if not exists clinical_audio_jobs_user_created_idx on private.clinical_audio_jobs(user_id, created_at desc);
create index if not exists clinical_audio_jobs_cleanup_idx on private.clinical_audio_jobs(user_id, created_at) where storage_deleted_at is null or gemini_deleted_at is null;
alter table private.clinical_audio_jobs enable row level security;
revoke all on private.clinical_audio_jobs, private.clinical_audio_usage_config from public, anon, authenticated;

create or replace function public.reserve_clinical_audio_job(p_file_size_bytes bigint, p_mime_type text)
returns table(job_id uuid, storage_path text, max_file_size_bytes bigint)
language plpgsql
security definer
set search_path = pg_catalog, private, auth
as $$
declare v_uid uuid := auth.uid(); v_cfg private.clinical_audio_usage_config%rowtype; v_id uuid;
v_ext text;
begin
  if v_uid is null then raise exception 'authentication required' using errcode='28000'; end if;
  if p_file_size_bytes is null or p_file_size_bytes <= 0 then raise exception 'invalid file size' using errcode='22023'; end if;
  v_ext := case lower(trim(split_part(coalesce(p_mime_type,''),';',1)))
    when 'audio/webm' then 'webm' when 'audio/mpeg' then 'mp3' when 'audio/mp3' then 'mp3'
    when 'audio/wav' then 'wav' when 'audio/mp4' then 'm4a' when 'audio/ogg' then 'ogg' else null end;
  if v_ext is null then raise exception 'unsupported audio mime type' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 0));
  select * into strict v_cfg from private.clinical_audio_usage_config where id=true;
  if p_file_size_bytes > v_cfg.max_file_size_bytes then raise exception 'audio file too large' using errcode='22023'; end if;
  if (select count(*) from private.clinical_audio_jobs j where j.user_id=v_uid and j.created_at > now()-interval '15 minutes') >= v_cfg.max_per_15_minutes
    then raise exception 'audio rate limit exceeded: 15 minutes' using errcode='P0001'; end if;
  if (select count(*) from private.clinical_audio_jobs j where j.user_id=v_uid and j.created_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC') >= v_cfg.max_per_day
    then raise exception 'audio daily limit exceeded' using errcode='P0001'; end if;
  v_id := gen_random_uuid();
  insert into private.clinical_audio_jobs(user_id,storage_path,file_size_bytes,mime_type)
  values(v_uid, v_uid::text||'/'||v_id::text||'.'||v_ext,p_file_size_bytes,lower(trim(split_part(p_mime_type,';',1))));
  return query select v_id, v_uid::text||'/'||v_id::text||'.'||v_ext, v_cfg.max_file_size_bytes;
end $$;
revoke all on function public.reserve_clinical_audio_job(bigint,text) from public, anon;
grant execute on function public.reserve_clinical_audio_job(bigint,text) to authenticated;

create or replace function public.can_upload_clinical_audio_object(p_storage_path text)
returns boolean language sql volatile security definer
set search_path = pg_catalog, private, auth
as $$
  select exists (
    select 1 from private.clinical_audio_jobs j
    where j.user_id = auth.uid() and j.storage_path = p_storage_path
      and j.status = 'reserved' and j.created_at > now() - (select make_interval(mins => reservation_ttl_minutes) from private.clinical_audio_usage_config where id=true)
      and j.file_size_bytes > 0
      and j.storage_deleted_at is null
  )
$$;
revoke all on function public.can_upload_clinical_audio_object(text) from public, anon;
grant execute on function public.can_upload_clinical_audio_object(text) to authenticated;

create or replace function public.claim_clinical_audio_job(p_job_id uuid, p_storage_path text)
returns table(job_id uuid, storage_path text, file_size_bytes bigint, mime_type text)
language plpgsql security definer set search_path = pg_catalog, private, auth
as $$
begin
  if auth.uid() is null then raise exception 'authentication required' using errcode='28000'; end if;
  return query update private.clinical_audio_jobs j
    set status='processing', updated_at=now(), lease_expires_at=now()+interval '15 minutes'
    where j.id=p_job_id and j.user_id=auth.uid() and j.storage_path=p_storage_path
      and j.status='reserved' and j.created_at>now()-(select make_interval(mins => reservation_ttl_minutes) from private.clinical_audio_usage_config where id=true)
    returning j.id,j.storage_path,j.file_size_bytes,j.mime_type;
  if not found then raise exception 'audio reservation invalid or already used' using errcode='P0002'; end if;
end $$;
revoke all on function public.claim_clinical_audio_job(uuid,text) from public, anon;
grant execute on function public.claim_clinical_audio_job(uuid,text) to authenticated;

create or replace function public.set_clinical_audio_gemini_file(p_job_id uuid,p_file_name text)
returns boolean language plpgsql security definer set search_path=pg_catalog,private,auth,extensions
as $$
begin
 update private.clinical_audio_jobs set gemini_file_name=p_file_name,updated_at=now()
 where id=p_job_id and user_id=auth.uid() and status='processing';
 return found;
end $$;
revoke all on function public.set_clinical_audio_gemini_file(uuid,text) from public,anon;
grant execute on function public.set_clinical_audio_gemini_file(uuid,text) to authenticated;

create or replace function public.finish_clinical_audio_job(p_job_id uuid,p_succeeded boolean,p_storage_deleted boolean,p_gemini_deleted boolean)
returns boolean language plpgsql security definer set search_path=pg_catalog,private,auth
as $$
begin
 update private.clinical_audio_jobs set
   status=case when p_succeeded then 'completed' else 'failed' end,
   updated_at=now(), lease_expires_at=null,
   storage_deleted_at=case when p_storage_deleted then now() else storage_deleted_at end,
   gemini_deleted_at=case when p_gemini_deleted then now() else gemini_deleted_at end
 where id=p_job_id and user_id=auth.uid();
 return found;
end $$;
revoke all on function public.finish_clinical_audio_job(uuid,boolean,boolean,boolean) from public,anon;
grant execute on function public.finish_clinical_audio_job(uuid,boolean,boolean,boolean) to authenticated;

create or replace function public.list_stale_clinical_audio_jobs()
returns table(job_id uuid,storage_path text,gemini_file_name text,storage_deleted_at timestamptz,gemini_deleted_at timestamptz)
language sql security definer set search_path=pg_catalog,private,auth
as $$
 select j.id,j.storage_path,j.gemini_file_name,j.storage_deleted_at,j.gemini_deleted_at
 from private.clinical_audio_jobs j
 where j.user_id=auth.uid() and j.created_at < now()-(select make_interval(mins => reservation_ttl_minutes) from private.clinical_audio_usage_config where id=true)
   and (j.lease_expires_at is null or j.lease_expires_at < now())
   and (j.storage_deleted_at is null or (j.gemini_file_name is not null and j.gemini_deleted_at is null))
 order by j.created_at asc limit 20
$$;
revoke all on function public.list_stale_clinical_audio_jobs() from public,anon;
grant execute on function public.list_stale_clinical_audio_jobs() to authenticated;

create or replace function public.mark_clinical_audio_cleanup(p_job_id uuid,p_storage_deleted boolean,p_gemini_deleted boolean)
returns boolean language plpgsql security definer set search_path=pg_catalog,private
as $$
begin
 update private.clinical_audio_jobs set
  storage_deleted_at=case when p_storage_deleted then now() else storage_deleted_at end,
  gemini_deleted_at=case when p_gemini_deleted then now() else gemini_deleted_at end,
  updated_at=now()
 where id=p_job_id and user_id=auth.uid();
 return found;
end $$;
revoke all on function public.mark_clinical_audio_cleanup(uuid,boolean,boolean) from public,anon;
grant execute on function public.mark_clinical_audio_cleanup(uuid,boolean,boolean) to authenticated;

drop policy if exists "Clinical audio owner can upload" on storage.objects;
create policy "Clinical audio owner can upload" on storage.objects
for insert to authenticated
with check (
 bucket_id='clinical-audio'
 and (storage.foldername(name))[1]=auth.uid()::text
 and public.can_upload_clinical_audio_object(name)
);
