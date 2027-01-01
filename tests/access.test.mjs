import test from 'node:test';
import assert from 'node:assert/strict';
import { database } from './database.mjs';

const { db, as } = await database();
const [a, b] = (await db.query(`insert into auth.users (email) values ('a@example.com'), ('b@example.com') returning id`)).rows.map(r => ({ sub: r.id }));
const now = () => Math.floor(Date.now() / 1000), save = (who, id, data) => as(who, 'select public.merge_record($1, $2) as data', [id, data]);
const denied = p => assert.rejects(p, /permission denied|row-level security/);

test('a person can save and read their own record', async () => {
  await save(a, 'plan-2027-01', { tasks: { t1: { name: 'Read' } } });
  assert.equal((await as(a, 'select * from public.records')).length, 1);
});
test('nobody can read, change or delete another person’s record', async () => {
  assert.equal((await as(b, 'select * from public.records')).length, 0);
  assert.equal((await as(b, `update public.records set data = '{}' where user_id = $1 returning id`, [a.sub])).length, 0);
  await denied(as(b, `insert into public.records (user_id, id, data) values ($1, 'log-2027-01', '{}')`, [a.sub]));
  await denied(as(a, `update public.records set user_id = $1`, [b.sub]));
  await denied(as(b, 'delete from public.records'));
});
test('the same month for two people stays separate', async () => {
  await save(b, 'plan-2027-01', { tasks: { t9: { name: 'Swim' } } });
  assert.deepEqual(Object.keys((await as(a, 'select data from public.records'))[0].data.tasks), ['t1']);
});
test('signed-out visitors can do nothing', async () => {
  await denied(as(null, 'select * from public.records'));
  await denied(save(null, 'plan-2027-01', {}));
  await denied(as(null, 'select public.delete_account()'));
});
test('changes merge, so two devices don’t overwrite each other', async () => {
  await save(a, 'log-2027-01', { days: { '2027-01-01': { t1: { started: 5, done: null } } } });
  await save(a, 'log-2027-01', { days: { '2027-01-01': { t2: { started: 6, done: 7 } } } });
  const [{ data }] = await save(a, 'log-2027-01', { days: { '2027-01-01': { t1: { done: 9 } } } });
  assert.deepEqual(data.days['2027-01-01'], { t1: { started: 5, done: 9 }, t2: { started: 6, done: 7 } });
});
test('bad names, shapes and sizes are refused', async () => {
  await assert.rejects(save(a, 'plan-2027-13', {}), /check constraint/);
  await assert.rejects(save(a, 'anything', {}), /check constraint/);
  await assert.rejects(save(a, 'plan-2027-02', []), /check constraint/);
  await assert.rejects(save(a, 'plan-2027-02', { x: 'y'.repeat(500001) }), /check constraint/);
});
test('time blocks save, repeat, move and clear through the database', async () => {
  const { blockOf, clearBlock, setBlock } = await import('../src/blocks.js'), d = '2028-01-05', id = 'plan-2028-01';
  let p = { '2028-01': (await save(a, id, { tasks: { t: { name: 'Study', from: '2028-01-01', at: 0 } } }))[0].data };
  const put = async x => { p = { '2028-01': (await save(a, id, x))[0].data }; }, start = day => blockOf(p, day, 't')?.start ?? null;
  await put(setBlock(p, d, 't', { start: 540, end: 600 })); await put(setBlock(p, '2028-01-03', 't', { start: 420, end: 480 }, 'all'));
  assert.deepEqual([start('2028-01-02'), start('2028-01-03'), start(d)], [null, 420, 420]);
  await put(clearBlock(p, d, 't')); assert.deepEqual([start(d), start('2028-01-06')], [null, 420]);
  await put(setBlock(p, d, 't', { start: 900, end: 960 })); await put(clearBlock(p, '2028-01-10', 't', true));
  assert.deepEqual([start(d), start('2028-01-09'), start('2028-01-10'), p['2028-01'].tasks.t.name], [900, 420, null, 'Study']);
});
test('the journal and settings follow the same access rules', async () => {
  await save(a, 'journal-2027-01', { days: { '2027-01-01': { mood: 4, note: 'private' } } });
  await save(a, 'settings', { look: 'yoru' });
  assert.equal((await as(b, `select * from public.records where id in ('settings', 'journal-2027-01')`)).length, 0);
  await denied(as(null, `select * from public.records where id = 'settings'`));
  await assert.rejects(save(a, 'settings-2', {}), /check constraint/);
});
test('photos can only be added, seen and deleted by their owner', async () => {
  const add = (who, name, bucket = 'photos') => as(who, 'insert into storage.objects (bucket_id, name) values ($1, $2)', [bucket, name]), see = who => as(who, 'select name from storage.objects');
  await add(a, `${a.sub}/pabc12345`); await add(a, `${a.sub}/pabc12345-s`); await add(b, `${b.sub}/pzzz99999`);
  assert.equal((await see(a)).length, 2); assert.deepEqual(await see(b), [{ name: `${b.sub}/pzzz99999` }]); assert.equal((await see(null)).length, 0);
  for (const bad of [`${b.sub}/pabc99999`, 'pabc12345', `${a.sub}/../${b.sub}/pabc12345`, `${a.sub}/sub/pabc12345`, `${a.sub}/page.html`, `${a.sub}x/pabc12345`, `${a.sub}/pabc12345\n`]) await denied(add(a, bad));
  await denied(add(null, `${a.sub}/pabc77777`)); await denied(add(null, '/pabc77777'));
  assert.equal((await as(b, `delete from storage.objects where name like $1 returning id`, [a.sub + '/%'])).length, 0);
  assert.equal((await as(a, `update storage.objects set name = $1 returning id`, [`${a.sub}/pnew12345`])).length, 0);
  assert.deepEqual((await db.query(`select public from storage.buckets`)).rows, [{ public: false }]); await assert.rejects(as(a, `update storage.buckets set public = true returning id`).then(r => { if (!r.length) throw Error('nothing changed'); }), /nothing changed|denied/);
  await db.query(`insert into storage.objects (bucket_id, name) select 'photos', $1 || '/pfill' || lpad(i::text, 6, '0') from generate_series(1, 598) i`, [a.sub]);
  await denied(add(a, `${a.sub}/pover12345`)); await add(b, `${b.sub}/pstill1234`);
  assert.equal((await as(a, `delete from storage.objects returning id`)).length, 600); assert.equal((await see(b)).length, 2);
});
test('the photo update can be run twice', async () => {
  const { readFileSync } = await import('node:fs'); await db.exec(readFileSync(new URL('../supabase/migrations/20270102000000_photos.sql', import.meta.url), 'utf8'));
  assert.equal((await db.query(`select * from pg_policies where tablename = 'objects'`)).rows.length, 3);
});
test('deleting an account needs a fresh password and removes only that person', async () => {
  const del = amr => as({ ...a, amr }, 'select public.delete_account()');
  await assert.rejects(del(undefined), /password again/);
  await assert.rejects(del([{ method: 'password', timestamp: now() - 3600 }]), /password again/);
  await assert.rejects(del([{ method: 'recovery', timestamp: now() }]), /password again/);
  await del([{ method: 'password', timestamp: now() }]);
  assert.deepEqual((await db.query('select distinct user_id from public.records')).rows, [{ user_id: b.sub }]);
  assert.equal((await db.query('select * from auth.users')).rows.length, 1);
});
