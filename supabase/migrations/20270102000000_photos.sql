-- Adds a private place for photos. Existing tasks, logs, journal and access rules stay as they are.
-- Safe to run more than once.

-- Private: files have no public address. Small pictures only, and nothing that isn't a picture.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Each person has one folder, named after their account. Every photo is two files: the picture and a small copy.
create or replace function app_private.own_photo(p_name text) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(p_name ~ ('^' || (select auth.uid())::text || '/p[a-z0-9]{6,24}(-s)?$'), false)
$$;

-- At most 300 photos each, so one account can't fill the project's storage.
create or replace function app_private.photo_room() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 600 from storage.objects where bucket_id = 'photos' and name like (select auth.uid())::text || '/%'
$$;

revoke execute on function app_private.own_photo(text), app_private.photo_room() from public, anon;
grant execute on function app_private.own_photo(text), app_private.photo_room() to authenticated;

-- Signed-out visitors get nothing. Nobody can replace a file, only add or delete their own.
drop policy if exists "see own photos" on storage.objects;
drop policy if exists "add own photos" on storage.objects;
drop policy if exists "delete own photos" on storage.objects;
create policy "see own photos"    on storage.objects for select to authenticated using (bucket_id = 'photos' and app_private.own_photo(name));
create policy "add own photos"    on storage.objects for insert to authenticated with check (bucket_id = 'photos' and app_private.own_photo(name) and app_private.photo_room());
create policy "delete own photos" on storage.objects for delete to authenticated using (bucket_id = 'photos' and app_private.own_photo(name));
