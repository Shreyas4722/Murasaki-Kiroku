-- Murasaki Kiroku: one row per person per month for the plan, and one for the daily log.
-- Every rule below is enforced by the database, whatever the website sends.

create table public.records (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null check (id ~ '^(plan|log)-20[0-9]{2}-(0[1-9]|1[0-2])$'),
  data       jsonb       not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 200000),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.records enable row level security;

-- Signed-out visitors get nothing. Signed-in people get their own rows only.
revoke all on public.records from anon, authenticated;
grant select, insert, update on public.records to authenticated;

create policy "read own records"   on public.records for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own records"    on public.records for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "change own records" on public.records for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Merges a small change into a month, so two devices saving at once don't overwrite each other.
create schema if not exists app_private;
grant usage on schema app_private to authenticated;

create function app_private.deep_merge(a jsonb, b jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(a) = 'object' and jsonb_typeof(b) = 'object' then
    coalesce((select jsonb_object_agg(k, case when not (b ? k) then a -> k when not (a ? k) then b -> k else app_private.deep_merge(a -> k, b -> k) end)
              from (select jsonb_object_keys(a) as k union select jsonb_object_keys(b)) keys), '{}'::jsonb)
  else b end
$$;

create function public.merge_record(p_id text, p_data jsonb) returns jsonb
language sql security invoker set search_path = '' as $$
  insert into public.records as r (user_id, id, data) values ((select auth.uid()), p_id, p_data)
  on conflict (user_id, id) do update set data = app_private.deep_merge(r.data, excluded.data), updated_at = now()
  returning data
$$;

-- Deletes the caller's own account and, through the foreign key, all their records.
-- Only works within 10 minutes of typing the password.
create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
declare signed_in_at bigint;
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select max((m ->> 'timestamp')::bigint) into signed_in_at from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) m where m ->> 'method' = 'password';
  if signed_in_at is null or signed_in_at < extract(epoch from now()) - 600 then
    raise exception 'Enter your password again first' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on function app_private.deep_merge(jsonb, jsonb), public.merge_record(text, jsonb), public.delete_account() from public, anon;
grant execute on function app_private.deep_merge(jsonb, jsonb), public.merge_record(text, jsonb), public.delete_account() to authenticated;

-- Live updates between your devices. Row level security applies here too.
do $$ begin
  if exists (select from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.records;
  end if;
end $$;
