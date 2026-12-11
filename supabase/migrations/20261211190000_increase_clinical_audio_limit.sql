-- Increase only the private temporary clinical-audio bucket limit.
-- Existing privacy, MIME restrictions, and owner-only RLS policies remain unchanged.
update storage.buckets
set file_size_limit = 52428800
where id = 'clinical-audio'
  and public = false;
