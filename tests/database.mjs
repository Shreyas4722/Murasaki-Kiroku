/* A real Postgres (PGlite) with just enough of Supabase's auth schema to run the migration as it is. */
import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
const dir = new URL('../supabase/migrations/', import.meta.url);

export async function database() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role; create schema auth;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text unique);
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
    create publication supabase_realtime;
    create schema net; create table net.calls (url text, headers jsonb, at timestamptz default now());
    create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.calls (url, headers) values (url, headers); select 1::bigint $$;
    create schema cron; create table cron.job (jobname text primary key, schedule text, command text);
    create function cron.schedule(a text, b text, c text) returns bigint language sql as $$ insert into cron.job values (a, b, c) on conflict (jobname) do update set schedule = b, command = c; select 1::bigint $$;
    grant usage on schema public, auth to service_role; alter default privileges in schema public grant execute on functions to service_role;
    create schema storage; grant usage on schema storage to anon, authenticated;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets, name text, unique (bucket_id, name));
    alter table storage.objects enable row level security; grant all on storage.objects, storage.buckets to anon, authenticated; alter table storage.buckets enable row level security;`);
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
  // Runs one query the way the API does: as the visitor's role, with their verified token.
  const as = (claims, sql, params) => db.transaction(async tx => {
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims || {})]);
    await tx.exec(`set local role ${claims ? 'authenticated' : 'anon'}`);
    return (await tx.query(sql, params)).rows;
  });
  // What the sender may do: Supabase's server role.
  const server = (name, args) => db.transaction(async tx => {
    await tx.exec('set local role service_role'); const k = Object.keys(args);
    return (await tx.query(`select public.${name}(${k.map((x, i) => `${x} => $${i + 1}`)}) as r`, Object.values(args))).rows[0].r;
  });
  return { db, as, server };
}
