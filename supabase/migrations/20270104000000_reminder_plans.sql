-- Lets reminders see plans in every month, so repeating plans and the start of next month are included.
-- Run it after the reminders update. Your data and access rules stay as they are. Safe to run more than once.

create or replace function public.push_begin(p_secret text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m text := to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM'); out jsonb;
begin
  perform app_private.check_sender(p_secret);
  update app_private.reminder_setup set last_run = now() where one;
  select jsonb_build_object('site', site, 'keys', case when key_public is not null then jsonb_build_object('public', key_public, 'private', key_private) end, 'people', coalesce((
    select jsonb_agg(jsonb_build_object('user_id', u.user_id, 'devices', u.devices, 'rows', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'data', case when r.id = 'settings' then jsonb_build_object('nudge', r.data -> 'nudge') else r.data end)) from public.records r where r.user_id = u.user_id and (r.id in ('log-' || m, 'settings') or r.id like 'plan-%')), '[]'::jsonb)))
    from (select user_id, jsonb_agg(jsonb_build_object('id', id, 'endpoint', endpoint, 'p256dh', p256dh, 'auth', auth, 'test', test)) as devices from app_private.push_devices group by user_id) u), '[]'::jsonb))
  into out from app_private.reminder_setup;
  return out;
end $$;

select 'Reminders can see every plan' as result;
