-- Clinical note audit history, update timestamps and configurable retention.
-- This migration must be applied after the base clinical tables exist.

alter table public.patients
  add column if not exists updated_at timestamptz not null default now();
alter table public.sessions
  add column if not exists updated_at timestamptz not null default now();
alter table public.clinical_notes
  add column if not exists updated_at timestamptz not null default now();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists patients_set_updated_at on public.patients;
create trigger patients_set_updated_at before update on public.patients
for each row execute function public.set_updated_at();

drop trigger if exists sessions_set_updated_at on public.sessions;
create trigger sessions_set_updated_at before update on public.sessions
for each row execute function public.set_updated_at();

drop trigger if exists clinical_notes_set_updated_at on public.clinical_notes;
create trigger clinical_notes_set_updated_at before update on public.clinical_notes
for each row execute function public.set_updated_at();

create table if not exists public.clinical_note_audit_log (
  id uuid primary key default gen_random_uuid(),
  clinical_note_id uuid not null,
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  actor_user_id uuid references auth.users(id) on delete set null,
  event_type text not null check (event_type in ('UPDATE', 'DELETE')),
  old_record jsonb not null,
  new_record jsonb,
  changed_at timestamptz not null default now()
);

create index if not exists clinical_note_audit_owner_changed_idx
  on public.clinical_note_audit_log (owner_user_id, changed_at desc);
create index if not exists clinical_note_audit_note_changed_idx
  on public.clinical_note_audit_log (clinical_note_id, changed_at desc);

alter table public.clinical_note_audit_log enable row level security;
drop policy if exists "Owner can read own clinical note audit" on public.clinical_note_audit_log;
create policy "Owner can read own clinical note audit"
  on public.clinical_note_audit_log for select to authenticated
  using (owner_user_id = (select auth.uid()));

revoke all on public.clinical_note_audit_log from anon, authenticated;
grant select on public.clinical_note_audit_log to authenticated;

create or replace function public.audit_clinical_note_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  if tg_op = 'UPDATE' then
    insert into public.clinical_note_audit_log (
      clinical_note_id, owner_user_id, actor_user_id, event_type, old_record, new_record
    ) values (
      old.id, old.user_id, auth.uid(), 'UPDATE', to_jsonb(old), to_jsonb(new)
    );
    return new;
  elsif tg_op = 'DELETE' then
    insert into public.clinical_note_audit_log (
      clinical_note_id, owner_user_id, actor_user_id, event_type, old_record, new_record
    ) values (
      old.id, old.user_id, auth.uid(), 'DELETE', to_jsonb(old), null
    );
    return old;
  end if;
  return null;
end;
$$;

revoke all on function public.audit_clinical_note_change() from public, anon, authenticated;
drop trigger if exists clinical_notes_audit_update_delete on public.clinical_notes;
create trigger clinical_notes_audit_update_delete
  before update or delete on public.clinical_notes
  for each row execute function public.audit_clinical_note_change();

create schema if not exists private;
create table if not exists private.clinical_audit_retention_policy (
  id smallint primary key default 1 check (id = 1),
  retention_days integer not null default 365 check (retention_days between 30 and 3650),
  updated_at timestamptz not null default now()
);
insert into private.clinical_audit_retention_policy (id, retention_days)
values (1, 365)
on conflict (id) do nothing;
revoke all on schema private from public, anon, authenticated;
revoke all on private.clinical_audit_retention_policy from public, anon, authenticated;

create or replace function private.purge_clinical_note_audit_log()
returns integer
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  configured_days integer;
  removed_count integer;
begin
  select retention_days into configured_days
  from private.clinical_audit_retention_policy where id = 1;
  if configured_days is null then return 0; end if;
  delete from public.clinical_note_audit_log
  where changed_at < now() - make_interval(days => configured_days);
  get diagnostics removed_count = row_count;
  return removed_count;
end;
$$;
revoke all on function private.purge_clinical_note_audit_log() from public, anon, authenticated;

create extension if not exists pg_cron with schema pg_catalog;
select cron.unschedule(jobid)
from cron.job
where jobname = 'purge-clinical-note-audit-log';
select cron.schedule(
  'purge-clinical-note-audit-log',
  '15 3 * * *',
  'select private.purge_clinical_note_audit_log();'
);
