-- P1: retain audit metadata only; never duplicate clinical note contents.
alter table public.clinical_note_audit_log
  add column if not exists changed_fields text[] not null default '{}';
alter table public.clinical_note_audit_log drop column if exists old_record;
alter table public.clinical_note_audit_log drop column if exists new_record;
alter table public.clinical_note_audit_log drop constraint if exists clinical_note_audit_log_event_type_check;
alter table public.clinical_note_audit_log
  add constraint clinical_note_audit_log_event_type_check
  check (event_type in ('INSERT','UPDATE','DELETE'));

create or replace function public.audit_clinical_note_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, auth
as $audit$
declare
  v_changed text[] := '{}';
  v_old jsonb;
  v_new jsonb;
  v_key text;
  v_note_id uuid;
  v_owner_id uuid;
begin
  if tg_op = 'INSERT' then
    v_new := to_jsonb(new);
    v_note_id := new.id;
    v_owner_id := new.user_id;
    select coalesce(array_agg(key order by key), '{}') into v_changed from jsonb_object_keys(v_new) as fields(key);
  elsif tg_op = 'DELETE' then
    v_old := to_jsonb(old);
    v_note_id := old.id;
    v_owner_id := old.user_id;
    select coalesce(array_agg(key order by key), '{}') into v_changed from jsonb_object_keys(v_old) as fields(key);
  else
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    v_note_id := new.id;
    v_owner_id := new.user_id;
    select coalesce(array_agg(key order by key), '{}') into v_changed
    from (
      select coalesce(o.key,n.key) as key
      from jsonb_each(v_old) o
      full join jsonb_each(v_new) n using(key)
      where o.value is distinct from n.value
    ) changed;
  end if;

  insert into public.clinical_note_audit_log
    (clinical_note_id,owner_user_id,actor_user_id,event_type,changed_fields)
  values
    (v_note_id,v_owner_id,auth.uid(),tg_op,v_changed);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $audit$;

drop trigger if exists clinical_notes_audit_update_delete on public.clinical_notes;
create trigger clinical_notes_audit_insert_update_delete
after insert or update or delete on public.clinical_notes
for each row execute function public.audit_clinical_note_change();

-- Ensure the user-scoped cleanup RPC can resolve auth.uid() with a fixed search path.
alter function public.mark_clinical_audio_cleanup(uuid,boolean,boolean)
  set search_path = pg_catalog, private, auth;
