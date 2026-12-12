-- P1 follow-up: make reservation persistence observable and stale-job selection explicit.
-- Owner-scoped SECURITY DEFINER RPCs. No service_role access; no clinical tables touched.

create or replace function public.get_clinical_audio_job_reservation(p_job_id uuid)
returns table (
  job_id uuid,
  storage_path text,
  file_size_bytes bigint,
  mime_type text,
  status text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = pg_catalog, private, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;

  return query
    select j.id, j.storage_path, j.file_size_bytes, j.mime_type, j.status, j.created_at
    from private.clinical_audio_jobs as j
    where j.id = p_job_id
      and j.user_id = v_uid
    limit 1;
end;
$$;

revoke all on function public.get_clinical_audio_job_reservation(uuid) from public, anon;
grant execute on function public.get_clinical_audio_job_reservation(uuid) to authenticated;

create or replace function public.list_stale_clinical_audio_jobs()
returns table (
  job_id uuid,
  storage_path text,
  gemini_file_name text,
  storage_deleted_at timestamptz,
  gemini_deleted_at timestamptz
)
language plpgsql
security definer
set search_path = pg_catalog, private, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_ttl_minutes integer;
begin
  -- Without an end-user JWT (for example, in the SQL Editor), disclose no jobs.
  if v_uid is null then
    return;
  end if;

  select c.reservation_ttl_minutes
    into v_ttl_minutes
  from private.clinical_audio_usage_config as c
  where c.id = true;

  if v_ttl_minutes is null or v_ttl_minutes <= 0 then
    raise exception 'clinical audio cleanup configuration is invalid';
  end if;

  return query
    select j.id, j.storage_path, j.gemini_file_name,
           j.storage_deleted_at, j.gemini_deleted_at
    from private.clinical_audio_jobs as j
    where j.user_id = v_uid
      and j.created_at <= now() - make_interval(mins => v_ttl_minutes)
      and (j.lease_expires_at is null or j.lease_expires_at < now())
      and (
        j.storage_deleted_at is null
        or (j.gemini_file_name is not null and j.gemini_deleted_at is null)
      )
    order by j.created_at asc
    limit 20;
end;
$$;

revoke all on function public.list_stale_clinical_audio_jobs() from public, anon;
grant execute on function public.list_stale_clinical_audio_jobs() to authenticated;
