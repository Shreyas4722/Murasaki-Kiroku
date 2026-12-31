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
test('the journal and settings follow the same access rules', async () => {
  await save(a, 'journal-2027-01', { days: { '2027-01-01': { mood: 4, note: 'private' } } });
  await save(a, 'settings', { look: 'yoru' });
  assert.equal((await as(b, `select * from public.records where id in ('settings', 'journal-2027-01')`)).length, 0);
  await denied(as(null, `select * from public.records where id = 'settings'`));
  await assert.rejects(save(a, 'settings-2', {}), /check constraint/);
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
