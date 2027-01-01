-- Adds phone reminders: which devices want them, and a schedule that starts the "remind" function every 5 minutes.
-- Deploy the function first (see the README). Your existing data and access rules stay as they are. Safe to run more than once.

do $$ declare e text; begin
  foreach e in array array['pg_cron', 'pg_net'] loop
    if exists (select from pg_available_extensions where name = e) then execute format('create extension if not exists %I', e); end if;
  end loop;
end $$;

-- Only the functions below can reach these tables. Nobody can read them through the website.
create table if not exists app_private.reminder_setup (
  one         boolean primary key default true check (one),
  sender      text not null,
  site        text not null,
  secret      text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  key_public  text,
  key_private jsonb,
  last_run    timestamptz
);
create table if not exists app_private.push_devices (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  endpoint   text not null unique check (length(endpoint) <= 1000 and endpoint ~ '^https://([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|jmt17\.google\.com|push\.services\.mozilla\.com|notify\.windows\.com)/'),
  p256dh     text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth       text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  test       boolean not null default false,
  tested_at  timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists push_devices_user on app_private.push_devices (user_id);
create table if not exists app_private.push_sent (
  user_id uuid not null references auth.users (id) on delete cascade,
  key     text not null,
  at      timestamptz not null default now(),
  primary key (user_id, key)
);
alter table app_private.reminder_setup enable row level security;
alter table app_private.push_devices enable row level security;
alter table app_private.push_sent enable row level security;
revoke all on app_private.reminder_setup, app_private.push_devices, app_private.push_sent from public, anon, authenticated;

-- Using your own copy? Change these two addresses to your Supabase project and your site.
insert into app_private.reminder_setup (sender, site)
values ('https://vjyrwvjhrwlbraaocymf.supabase.co/functions/v1/quick-function', 'https://shreyas4722.github.io/Murasaki-Kiroku/')
on conflict (one) do update set sender = excluded.sender, site = excluded.site;

create or replace function app_private.start_reminders() returns void
language plpgsql security definer set search_path = '' as $$
declare s app_private.reminder_setup;
begin
  select * into s from app_private.reminder_setup;
  delete from app_private.push_sent where at < now() - interval '3 days';
  if s.key_public is not null and not exists (select from app_private.push_devices) then return; end if; -- nobody to remind
  perform net.http_post(url := s.sender, body := '{}'::jsonb, headers := jsonb_build_object('content-type', 'application/json', 'x-reminder-secret', s.secret), timeout_milliseconds := 30000);
end $$;

-- For the signed-in person, about their own devices only.
create or replace function public.push_ready() returns text
language sql stable security definer set search_path = '' as $$ select key_public from app_private.reminder_setup where auth.uid() is not null $$;

create or replace function public.push_save(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  insert into app_private.push_devices as d (user_id, endpoint, p256dh, auth) values (auth.uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now(),
    test = d.test and d.user_id = excluded.user_id;
  delete from app_private.push_devices where id in (select id from app_private.push_devices where user_id = auth.uid() order by created_at desc, id offset 10);
end $$;

-- Forgets one device, or with p_others every device except that one.
create or replace function public.push_forget(p_endpoint text, p_others boolean default false) returns void
language sql security definer set search_path = '' as $$
  delete from app_private.push_devices where user_id = auth.uid() and case when p_others then endpoint is distinct from p_endpoint else endpoint = p_endpoint end
$$;

-- Sends one test message, at most every 30 seconds.
create or replace function public.push_test(p_endpoint text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update app_private.push_devices set test = true, tested_at = now()
  where user_id = auth.uid() and endpoint = p_endpoint and (tested_at is null or tested_at < now() - interval '30 seconds');
  if not found then return false; end if;
  perform app_private.start_reminders(); return true;
end $$;

-- For the sender only: it needs Supabase's server key and the schedule's secret.
create or replace function app_private.check_sender(p_secret text) returns void
language plpgsql security definer set search_path = '' as $$
begin if not exists (select from app_private.reminder_setup where secret = p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if; end $$;

create or replace function public.push_begin(p_secret text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m text := to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM'); out jsonb;
begin
  perform app_private.check_sender(p_secret);
  update app_private.reminder_setup set last_run = now() where one;
  select jsonb_build_object('site', site, 'keys', case when key_public is not null then jsonb_build_object('public', key_public, 'private', key_private) end, 'people', coalesce((
    select jsonb_agg(jsonb_build_object('user_id', u.user_id, 'devices', u.devices, 'rows', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'data', case when r.id = 'settings' then jsonb_build_object('nudge', r.data -> 'nudge') else r.data end)) from public.records r where r.user_id = u.user_id and r.id in ('plan-' || m, 'log-' || m, 'settings')), '[]'::jsonb)))
    from (select user_id, jsonb_agg(jsonb_build_object('id', id, 'endpoint', endpoint, 'p256dh', p256dh, 'auth', auth, 'test', test)) as devices from app_private.push_devices group by user_id) u), '[]'::jsonb))
  into out from app_private.reminder_setup;
  return out;
end $$;

create or replace function public.push_keys(p_secret text, p_public text, p_private jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.check_sender(p_secret);
  update app_private.reminder_setup set key_public = p_public, key_private = p_private where key_public is null;
  return (select jsonb_build_object('public', key_public, 'private', key_private) from app_private.reminder_setup);
end $$;

create or replace function public.push_history(p_secret text, p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.check_sender(p_secret);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', data)), '[]'::jsonb) from public.records where user_id = p_user and id ~ '^(plan|log)-');
end $$;

create or replace function public.push_claim(p_secret text, p_user uuid, p_key text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.check_sender(p_secret);
  insert into app_private.push_sent (user_id, key) values (p_user, p_key) on conflict do nothing;
  return found;
end $$;

-- A device that no longer exists is forgotten.
create or replace function public.push_result(p_secret text, p_device uuid, p_status integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.check_sender(p_secret);
  if p_status in (404, 410) then delete from app_private.push_devices where id = p_device; else update app_private.push_devices set test = false where id = p_device and test; end if;
end $$;

revoke execute on function app_private.start_reminders(), app_private.check_sender(text) from public, anon, authenticated;
revoke execute on function public.push_ready(), public.push_save(text, text, text), public.push_forget(text, boolean), public.push_test(text) from public, anon;
grant execute on function public.push_ready(), public.push_save(text, text, text), public.push_forget(text, boolean), public.push_test(text) to authenticated;
revoke execute on function public.push_begin(text), public.push_keys(text, text, jsonb), public.push_history(text, uuid), public.push_claim(text, uuid, text), public.push_result(text, uuid, integer) from public, anon, authenticated;
grant execute on function public.push_begin(text), public.push_keys(text, text, jsonb), public.push_history(text, uuid), public.push_claim(text, uuid, text), public.push_result(text, uuid, integer) to service_role;

-- Start every 5 minutes, and once now.
select cron.schedule('murasaki-reminders', '*/5 * * * *', 'select app_private.start_reminders()');
select app_private.start_reminders();
select 'Reminders are scheduled' as result;
