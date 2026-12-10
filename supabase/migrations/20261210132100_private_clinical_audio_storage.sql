-- Private temporary audio storage for clinical AI processing.
-- Objects are isolated by the authenticated user's UUID folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'clinical-audio',
  'clinical-audio',
  false,
  31457280,
  array['audio/webm','audio/mpeg','audio/mp3','audio/wav','audio/mp4','audio/ogg']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Clinical audio owner can upload" on storage.objects;
create policy "Clinical audio owner can upload"
on storage.objects for insert to authenticated
with check (bucket_id = 'clinical-audio' and (storage.foldername(name))[1] = (select auth.uid()::text));

drop policy if exists "Clinical audio owner can read" on storage.objects;
create policy "Clinical audio owner can read"
on storage.objects for select to authenticated
using (bucket_id = 'clinical-audio' and (storage.foldername(name))[1] = (select auth.uid()::text));

drop policy if exists "Clinical audio owner can delete" on storage.objects;
create policy "Clinical audio owner can delete"
on storage.objects for delete to authenticated
using (bucket_id = 'clinical-audio' and (storage.foldername(name))[1] = (select auth.uid()::text));
