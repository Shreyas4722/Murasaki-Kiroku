import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDecipheriv, createECDH, hkdfSync } from 'node:crypto';
import { buildSync } from 'esbuild';
import { database } from './database.mjs';
import { leadsOf, messages, wants, withStreak } from '../src/nudge.js';
import { encrypt, raw, b64, sign, newKeys } from '../sender/push.js';
import { remind } from '../sender/remind.js';

const real = Date.now, at = (iso, f) => { Date.now = () => Date.parse(iso + '+05:30'); try { const r = f(); if (r?.then) return r.finally(() => { Date.now = real; }); Date.now = real; return r; } catch (e) { Date.now = real; throw e; } };
const plans = (from = '2027-01-01') => ({ '2027-01': { tasks: { a: { name: 'Piano', from, at: 1 }, b: { name: 'Studying', from, at: 2 } } } });
const keys = (d, f) => at(d, () => messages(f).map(m => m.key));

test('the evening reminder comes only when tasks are left, and only around its time', () => {
  const f = { plans: plans(), logs: {}, settings: {} };
  assert.deepEqual(keys('2027-01-05T19:59:00', f), []);
  assert.deepEqual(keys('2027-01-05T20:00:00', f), ['2027-01-05 evening']);
  assert.deepEqual(keys('2027-01-05T20:14:00', f), ['2027-01-05 evening']);
  assert.deepEqual(keys('2027-01-05T20:15:00', f), []);
  const m = at('2027-01-05T20:00:00', () => messages(f))[0]; assert.equal(m.title, '2 tasks left today'); assert.equal(m.body, 'Piano and Studying.');
  const some = { ...f, logs: { '2027-01': { days: { '2027-01-05': { a: { done: 1 } } } } } }; assert.equal(at('2027-01-05T20:00:00', () => messages(some))[0].title, '1 task left today');
  some.logs['2027-01'].days['2027-01-05'].b = { done: 1 }; assert.deepEqual(keys('2027-01-05T20:00:00', some), []);
});
test('chosen times are kept, and either reminder can be off', () => {
  const f = { plans: plans(), logs: {}, settings: { nudge: { morning: '07:30', evening: '' } } };
  assert.deepEqual(keys('2027-01-05T07:32:00', f), ['2027-01-05 morning']); assert.deepEqual(keys('2027-01-05T20:00:00', f), []);
  f.settings.nudge.evening = '23:45'; assert.deepEqual(keys('2027-01-05T23:59:00', f), ['2027-01-05 evening']); assert.deepEqual(keys('2027-01-06T00:01:00', f), []);
});
test('an empty new month asks for tasks once; other empty days stay quiet', () => {
  const f = { plans: {}, logs: {}, settings: {} };
  assert.equal(at('2027-02-01T20:00:00', () => messages(f))[0].to, '#/goals'); assert.deepEqual(keys('2027-02-02T20:00:00', f), []);
});
test('scheduled times remind before the start, unless done or switched off', () => {
  const p = plans(); p['2027-01'].blocks = { '2027-01-05': { a: { start: 600, end: 660, remind: 10 } } }; const f = { plans: p, logs: {}, settings: {} };
  assert.deepEqual(keys('2027-01-05T09:45:00', f), []); assert.deepEqual(keys('2027-01-05T09:50:00', f), ['2027-01-05 a 600 10']);
  assert.deepEqual(keys('2027-01-05T09:50:00', { ...f, settings: { nudge: { blocks: false } } }), []);
  assert.deepEqual(keys('2027-01-05T09:50:00', { ...f, logs: { '2027-01': { days: { '2027-01-05': { a: { done: 1 } } } } } }), []);
});
const E = (name, from, start, x) => ({ name, cat: 'Health', from, start, end: start === null ? null : start + 60, remind: null, repeat: null, days: null, at: 1, ...x });
const say = (d, f) => at(d, () => messages(f).map(m => `${m.title} | ${m.body}`));
test('everything with a time follows Settings, and one item can differ', () => {
  const p = plans(); p['2027-01'].events = { x: E('Dentist', '2027-01-05', 660), y: E('Class', '2027-01-05', 660, { remind: false }), z: E('Call', '2027-01-05', 660, { remind: 120 }), n: E('Post a letter', '2027-01-05', null) };
  p['2027-01'].slots = { a: { '2027-01-01': { start: 660, end: 700, days: 'all', remind: null, off: false } } }; const f = { plans: p, logs: {}, settings: {} };
  assert.deepEqual(say('2027-01-05T10:45:00', f).sort(), ['Dentist | 11:00–12:00, in 15 min', 'Piano | 11:00–11:40, in 15 min']); assert.deepEqual(say('2027-01-05T09:03:00', f), ['Call | 11:00–12:00, in 1 h 57 min']);
  f.settings.nudge = { ahead: 30, early: 1440 }; assert.deepEqual(keys('2027-01-05T10:45:00', f), []); assert.equal(say('2027-01-05T10:30:00', f).length, 2);
  assert.deepEqual(say('2027-01-04T11:04:00', f), ['Dentist | Tomorrow, 11:00–12:00']); // not the daily task
  f.settings.nudge = { ahead: '' }; assert.deepEqual(keys('2027-01-05T10:45:00', f), []); assert.equal(keys('2027-01-05T09:00:00', f).length, 1); f.settings.nudge = { blocks: false }; assert.deepEqual(keys('2027-01-05T09:00:00', f), []);
});
test('an earlier reminder must be earlier', () => { assert.equal(wants({ nudge: { ahead: 60, early: 30 } }).early, ''); assert.deepEqual(leadsOf({ event: true, remind: null }, wants({ nudge: { ahead: 0, early: 60 } })), [0, 60]); });
test('notice reaches across midnight, two days and months, and comes once', () => {
  const p = plans(); p['2027-01'].events = { x: E('Early train', '2027-01-06', 5), y: E('Trip', '2027-02-01', 540, { remind: 2880 }), w: E('Guitar', '2027-01-05', 600, { repeat: 'week', days: [1], remind: 60 }) }; const f = { plans: { ...p, '2027-02': { tasks: {} } }, logs: {}, settings: { nudge: { evening: '', week: '' } } };
  const a = keys('2027-01-05T23:52:00', f), b = keys('2027-01-05T23:57:00', f); assert.deepEqual(a, ['2027-01-06 x 5 15']); assert.deepEqual(a, b); assert.deepEqual(say('2027-01-05T23:55:00', f), ['Early train | 00:05–01:05, in 10 min']);
  assert.deepEqual(say('2027-01-30T09:00:00', f), ['Trip | Monday, 09:00–10:00']); assert.deepEqual(say('2027-02-09T09:00:00', f), ['Guitar | 10:00–11:00, in 1 h']);
});
test('the morning message has times and plans, and plans still come on a rest day', () => {
  const p = plans(); p['2027-01'].events = { x: E('Dentist', '2027-01-05', 660), n: E('Call the bank', '2027-01-05', null), o: E('Old thing', '2027-01-05', 700, { done: { '2027-01-05': 1 } }) }; p['2027-01'].blocks = { '2027-01-05': { b: { start: 540, end: 600, remind: false } } }; const f = { plans: p, logs: {}, settings: { nudge: { morning: '08:00' } } };
  assert.deepEqual(say('2027-01-05T08:00:00', f), ['2 tasks and 2 plans today | Piano and Studying 09:00. Planned: Dentist 11:00 and Call the bank.']);
  p['2027-01'].rest = { '2027-01-05': { at: Date.parse('2027-01-02') } }; assert.deepEqual(say('2027-01-05T08:00:00', f), ['2 plans today | Dentist 11:00 and Call the bank.']); assert.deepEqual(say('2027-01-06T08:00:00', f), ['2 tasks today | Piano and Studying.']);
});
test('the weekly message lists the plans ahead, and is quiet when there are none', () => {
  const p = plans(); p['2027-01'].events = { x: E('Dentist', '2027-01-05', 660), w: E('Guitar', '2027-01-04', 1080, { repeat: 'week', days: [0, 3] }), n: E('Pay rent', '2027-01-10', null), l: E('Later', '2027-01-11', 600, { remind: false }) }; const f = { plans: p, logs: {}, settings: { nudge: { evening: '' } } };
  assert.deepEqual(say('2027-01-03T18:02:00', f), ['4 plans next week | Mon Guitar 18:00, Tue Dentist 11:00, Thu Guitar 18:00 and Sun Pay rent.']); f.settings.nudge.week = '0 08:00'; assert.match(say('2027-01-04T08:00:00', f)[0], /^4 plans this week/); assert.deepEqual(keys('2027-01-03T18:00:00', f), []);
  assert.deepEqual(keys('2027-01-03T18:00:00', { plans: plans(), logs: {}, settings: { nudge: { evening: '' } } }), []);
});
test('the streak line is honest about skips', () => {
  const p = plans(), day = n => `2027-01-0${n}`, done = { a: { done: 1 }, b: { done: 1 } }, m = { body: 'X.' };
  const logs = { '2027-01': { days: { [day(1)]: done, [day(2)]: done } } };
  at('2027-01-03T20:00:00', () => assert.equal(withStreak(m, { plans: p, logs }).body, 'X. Finish by midnight to grow your 2-day streak.'));
  logs['2027-01'].days[day(5)] = done;
  at('2027-01-06T20:00:00', () => assert.equal(withStreak(m, { plans: p, logs }).body, 'X. No skips left, so your 3-day streak ends at midnight.'));
  at('2027-01-01T20:00:00', () => assert.equal(withStreak(m, { plans: p, logs: {} }).body, 'X.'));
});
test('encryption matches the example in RFC 8291', async () => {
  const D = { name: 'ECDH', namedCurve: 'P-256' }, pub = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', r = raw(pub);
  const jwk = { kty: 'EC', crv: 'P-256', x: b64(r.slice(1, 33)), y: b64(r.slice(33)) }, own = { publicKey: await crypto.subtle.importKey('raw', r, D, true, []), privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, D, true, ['deriveBits']) };
  const out = await encrypt('When I grow up, I want to be a watermelon', 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', 'BTBZMqHH6r4Tts7J_aSIgg', own, raw('DGv6ra1nlYgDCS1FRnbzlw'));
  assert.equal(b64(out), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});
test('each request is signed for its own push service', async () => {
  const k = await newKeys(), h = await sign('https://web.push.apple.com/abc', k, 'https://example.com/'), [, jwt] = h.match(/^vapid t=(.+), k=/), [a, b, c] = jwt.split('.');
  assert.deepEqual(Object.keys(JSON.parse(Buffer.from(b, 'base64url'))), ['aud', 'exp', 'sub']); assert.equal(JSON.parse(Buffer.from(b, 'base64url')).aud, 'https://web.push.apple.com');
  const pub = await crypto.subtle.importKey('raw', raw(k.public), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, raw(c), new TextEncoder().encode(`${a}.${b}`)));
});
test('the deployable sender is up to date', () => {
  const out = buildSync({ entryPoints: ['sender/index.js'], bundle: true, format: 'esm', target: 'es2022', charset: 'utf8', write: false }).outputFiles[0].text;
  assert.equal(readFileSync('supabase/functions/remind/index.ts', 'utf8').replace(/\r/g, ''), out, 'run npm run build:sender');
});

const phone = n => { const e = createECDH('prime256v1'); e.generateKeys(); const auth = Buffer.alloc(16, n); return { endpoint: `https://web.push.apple.com/${n}`, p: e.getPublicKey('base64url'), a: auth.toString('base64url'),
  read(body) { const b = Buffer.from(body), salt = b.subarray(0, 16), from = b.subarray(21, 86), x = b.subarray(86), h = (s, k, i, n) => Buffer.from(hkdfSync('sha256', k, s, i, n)); const ikm = h(auth, e.computeSecret(from), Buffer.concat([Buffer.from('WebPush: info\0'), e.getPublicKey(), from]), 32), d = createDecipheriv('aes-128-gcm', h(salt, ikm, 'Content-Encoding: aes128gcm\0', 16), h(salt, ikm, 'Content-Encoding: nonce\0', 12)); d.setAuthTag(x.subarray(-16)); const t = Buffer.concat([d.update(x.subarray(0, -16)), d.final()]); return JSON.parse(t.subarray(0, -1)); } }; };

test('the whole path: save a device, send once, and keep people apart', async () => {
  const { db, as, server } = await database(), person = async e => ({ sub: (await db.query('insert into auth.users (email) values ($1) returning id', [e])).rows[0].id });
  const one = await person('a@example.com'), two = await person('b@example.com'), A = phone(1), B = phone(2);
  const secret = (await db.query('select secret from app_private.reminder_setup')).rows[0].secret, save = (w, x) => as(w, 'select public.push_save($1, $2, $3)', [x.endpoint, x.p, x.a]);
  const got = [], go = (to, o) => { got.push([to, (to === A.endpoint ? A : B).read(o.body)]); return Promise.resolve({ status: to === B.endpoint ? gone : 201 }); }; let gone = 201;
  const run = () => remind(secret, server, go), devices = async () => (await db.query('select endpoint, user_id, test from app_private.push_devices order by endpoint')).rows;
  // Before the first run there is no key; afterwards it never changes.
  assert.equal((await as(one, 'select public.push_ready() as k'))[0].k, null); await run(); const k = (await as(one, 'select public.push_ready() as k'))[0].k; assert.match(k, /^[\w-]{87}$/); await run(); assert.equal((await as(one, 'select public.push_ready() as k'))[0].k, k);
  await save(one, A); await save(two, B);
  const month = new Date(Date.now() + 198e5).toISOString().slice(0, 7), today = new Date(Date.now() + 198e5).toISOString().slice(0, 10), now = new Date(Date.now() + 198e5).toISOString().slice(11, 16);
  const nudge = JSON.stringify({ nudge: { evening: now }, name: 'Secret name' });
  await as(one, `select public.merge_record($1, $2)`, ['plan-' + month, JSON.stringify({ tasks: { a: { name: 'Piano', from: today, at: 1 } } })]); await as(one, `select public.merge_record('settings', $1)`, [nudge]); await as(two, `select public.merge_record('settings', $1)`, [nudge]);
  await run(); await run();
  const mine = got.filter(g => g[0] === A.endpoint); assert.equal(mine.length, 1); assert.equal(mine[0][1].title, '1 task left today'); assert.equal(mine[0][1].body, 'Piano.'); assert.ok(!got.some(g => g[0] === B.endpoint && /Piano/.test(JSON.stringify(g[1]))));
  assert.ok(!JSON.stringify(await server('push_begin', { p_secret: secret })).includes('Secret name'));
  // A weekly plan made months ago still reminds.
  got.length = 0; const old = { events: { g: E('Guitar', '2026-01-05', 0, { repeat: 'week', days: [0, 1, 2, 3, 4, 5, 6], remind: 0 }) } }; const t0 = Math.min(1379, +now.slice(0, 2) * 60 + +now.slice(3)); old.events.g.start = t0; old.events.g.end = t0 + 60;
  await as(one, 'select public.merge_record($1, $2)', ['plan-2026-01', JSON.stringify(old)]); await run(); if (t0 < 1379) assert.deepEqual(got.filter(g => g[1].title === 'Guitar').map(g => g[0]), [A.endpoint]);
  // Tests: only your own device, and not too often.
  const ask = (w, x) => as(w, 'select public.push_test($1) as ok', [x.endpoint]).then(r => r[0].ok); got.length = 0;
  assert.equal(await ask(two, A), false); assert.equal(await ask(two, B), true); assert.equal(await ask(two, B), false); await run(); assert.deepEqual(got.map(g => [g[0], g[1].title]), [[B.endpoint, 'Reminders are working']]); got.length = 0; await run(); assert.equal(got.length, 0);
  // Nobody can forget someone else's device; a dead one goes by itself.
  await as(two, 'select public.push_forget($1)', [A.endpoint]); await as(two, 'select public.push_forget(null, true)'); assert.deepEqual((await devices()).map(d => d.endpoint), [A.endpoint]);
  await save(two, B); gone = 410; await db.exec(`update app_private.push_devices set test = true where endpoint like '%/2'`); await run(); assert.deepEqual((await devices()).map(d => d.endpoint), [A.endpoint]);
  // A shared device belongs to whoever used it last; ten devices at most.
  await save(two, A); assert.equal((await devices())[0].user_id, two.sub); for (let n = 10; n < 22; n++) await save(one, phone(n)); assert.equal((await devices()).filter(d => d.user_id === one.sub).length, 10);
  await db.query('delete from auth.users where id = $1', [one.sub]); assert.equal((await devices()).length, 1);
});
test('nobody else can use the sender, read the tables or aim it elsewhere', async () => {
  const { db, as, server } = await database(), me = { sub: (await db.query(`insert into auth.users (email) values ('a@example.com') returning id`)).rows[0].id }, secret = (await db.query('select secret from app_private.reminder_setup')).rows[0].secret, no = f => assert.rejects(f, /permission denied|Not allowed|violates check|Not signed in/);
  await no(server('push_begin', { p_secret: 'wrong' })); await no(server('push_history', { p_secret: '', p_user: me.sub })); await no(server('push_begin', { p_secret: null }));
  for (const who of [me, null]) { await no(as(who, 'select public.push_begin($1)', [secret])); await no(as(who, 'select public.push_history($1, $2)', [secret, me.sub])); await no(as(who, 'select public.push_keys($1, $2, $3)', [secret, 'x', '{}'])); await no(as(who, 'select public.push_claim($1, $2, $3)', [secret, me.sub, 'x'])); await no(as(who, 'select public.push_result($1, $2, 410)', [secret, me.sub])); for (const t of ['reminder_setup', 'push_devices', 'push_sent']) await no(as(who, `select * from app_private.${t}`)); await no(as(who, 'select app_private.start_reminders()')); }
  const x = phone(1); for (const q of ['select public.push_ready()', `select public.push_save('a','b','c')`, `select public.push_forget('a')`, `select public.push_test('a')`]) await no(as(null, q));
  for (const e of ['http://web.push.apple.com/a', 'https://evil.com/web.push.apple.com/', 'https://evilpush.apple.com.evil.com/', 'https://evilfcm.googleapis.com/x', 'https://a@127.0.0.1/', 'https://web.push.apple.com@evil.com/']) await no(as(me, 'select public.push_save($1, $2, $3)', [e, x.p, x.a]));
  await no(as(me, 'select public.push_save($1, $2, $3)', [x.endpoint, 'short', x.a]));
});
test('the update can run twice and schedules one job', async () => {
  const { db } = await database(), before = (await db.query('select secret from app_private.reminder_setup')).rows; await db.exec(readFileSync('supabase/migrations/20270103000000_reminders.sql', 'utf8'));
  assert.deepEqual((await db.query('select secret from app_private.reminder_setup')).rows, before); assert.equal((await db.query('select * from cron.job')).rows.length, 1);
});

test('the deployed file refuses strangers and uses the server key', async () => {
  let serve; const seen = [], env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'old', SUPABASE_SECRET_KEYS: '{"default":"sb_secret_test"}' };
  const go = async (u, o) => { seen.push([u, o.headers]); return u.endsWith('push_begin') ? Response.json({ site: 'https://example.com/', keys: { public: 'x' }, people: [] }) : new Response(null, { status: 204 }); };
  new Function('Deno', 'fetch', readFileSync('supabase/functions/remind/index.ts', 'utf8'))({ env: { get: k => env[k] }, serve: f => { serve = f; } }, go);
  const ask = (method, headers) => serve(new Request('https://x.supabase.co/functions/v1/remind', { method, headers }));
  assert.equal((await ask('POST', {})).status, 403); assert.equal((await ask('GET', { 'x-reminder-secret': 'a' })).status, 403); assert.equal(seen.length, 0);
  const ok = await ask('POST', { 'x-reminder-secret': 'a' }); assert.deepEqual(await ok.json(), { sent: 0, failed: 0 }); assert.equal(seen[0][1].apikey, 'sb_secret_test'); assert.equal(seen[0][1].authorization, undefined);
  delete env.SUPABASE_SECRET_KEYS; new Function('Deno', 'fetch', readFileSync('supabase/functions/remind/index.ts', 'utf8'))({ env: { get: k => env[k] }, serve: f => { serve = f; } }, go); await ask('POST', { 'x-reminder-secret': 'a' }); assert.equal(seen.at(-1)[1].authorization, 'Bearer old');
});
test('the phone shows a reminder and a tap opens only this site', async () => {
  const on = {}, shown = [], opened = [], told = []; let windows = [];
  const self = { addEventListener: (k, f) => { on[k] = f; }, skipWaiting() {}, registration: { scope: 'https://me.github.io/Kiroku/', showNotification: async (t, o) => shown.push([t, o]) }, clients: { claim() {}, matchAll: async () => windows, openWindow: async u => opened.push(u) } };
  new Function('self', readFileSync('public/sw.js', 'utf8'))(self);
  const fire = async (k, e) => { let p; on[k]({ ...e, waitUntil: x => { p = x; } }); await p; }, tap = to => fire('notificationclick', { notification: { close() {}, data: { to } } });
  await fire('push', { data: { json: () => ({ title: '2 tasks left today', body: 'Piano.', tag: 'k', to: '#/' }) } }); await fire('push', { data: null });
  assert.equal(shown[0][0], '2 tasks left today'); assert.equal(shown[0][1].tag, 'k'); assert.equal(shown[1][0], 'Murasaki Kiroku');
  await tap('#/calendar/2027-01-05/day'); await tap('https://evil.com'); assert.deepEqual(opened, ['https://me.github.io/Kiroku/#/calendar/2027-01-05/day', 'https://me.github.io/Kiroku/#/']);
  windows = [{ url: 'https://me.github.io/Kiroku/#/goals', focus: async () => {}, postMessage: m => told.push(m) }]; await tap('#/'); assert.deepEqual(told, [{ to: '#/' }]); assert.equal(opened.length, 2);
});

// Supabase refuses an UPDATE or DELETE without WHERE when it comes through the API, even inside a function. The test database doesn't.
test('every update and delete in the database files says which rows', async () => {
  const { readdirSync } = await import('node:fs'); const bad = [];
  for (const f of readdirSync('supabase/migrations')) {
    const sql = readFileSync('supabase/migrations/' + f, 'utf8').replace(/--.*$/gm, '').replace(/on delete \w+|for (update|delete)|do update set/gi, '');
    for (const s of sql.split(';')) { const m = s.match(/\b(update\s+[\w.]+(\s+\w+)?\s+set|delete\s+from)\b[\s\S]*/i); if (m && !/\bwhere\b/i.test(m[0])) bad.push(f + ': ' + m[0].trim().slice(0, 80)); }
  }
  assert.deepEqual(bad, []);
});
