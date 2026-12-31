-- Adds the monthly journal and personal settings. Existing tasks, logs and access rules stay as they are.
-- Safe to run more than once.
alter table public.records drop constraint if exists records_id_check;
alter table public.records add constraint records_id_check
  check (id ~ '^((plan|log|journal)-20[0-9]{2}-(0[1-9]|1[0-2])|settings)$');

alter table public.records drop constraint if exists records_data_check;
alter table public.records add constraint records_data_check
  check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 500000);
