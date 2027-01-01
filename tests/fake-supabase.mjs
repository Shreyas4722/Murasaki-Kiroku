/* Test stand-in for Supabase's login and data API, backed by the real migration. Never use it for a live site.
   GET /test/mail returns the last email link, /test/expire ends every login. POST /test/fail?on=1 makes saving fail. */
import http from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import { database } from './database.mjs';
import { remind } from '../sender/remind.js';
const pushes = [], { db, as, server } = await database(), port = +process.argv[2] || 54321;
const files = new Map(), users = new Map(), sessions = new Map(), codes = new Map(); let mail = null, failing = false;
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), now = () => Math.floor(Date.now() / 1000);
const pub = u => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: u.confirmed, identities: [], app_metadata: {}, user_metadata: {}, created_at: '2027-01-01T00:00:00Z' });
const issue = (u, method, sid = randomUUID(), at = now()) => {
  const claims = { sub: u.id, role: 'authenticated', email: u.email, session_id: sid, exp: now() + 3600, amr: [{ method, timestamp: at }] };
  const access_token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(claims)}.${b64(randomUUID())}`, refresh_token = randomUUID();
  sessions.set(access_token, { u, claims, refresh_token });
  return { access_token, refresh_token, token_type: 'bearer', expires_in: 3600, expires_at: claims.exp, user: pub(u) };
};
const err = (status, code, msg = code) => { throw { status, body: { code, error_code: code, msg, message: msg } }; };
const send = (u, type, to, challenge) => { const code = randomUUID(); codes.set(code, { u, type, challenge }); const x = new URL(to); x.searchParams.set('code', code); mail = { to: u.email, type, link: x.href }; };

async function route(req, url, body) {
  const p = url.pathname, token = (req.headers.authorization || '').slice(7), s = sessions.get(token);
  if (p === '/test/mail') return mail;
  if (p === '/test/fail') { failing = url.searchParams.get('on') === '1'; return {}; }
  if (p === '/test/rows') return (await db.query('select user_id, id from public.records')).rows;
  if (p === '/test/pushes') return { sent: pushes.splice(0), devices: (await db.query('select d.endpoint, u.email from app_private.push_devices d join auth.users u on u.id = d.user_id')).rows };
  if (p === '/test/run') { const [{ secret }] = (await db.query('select secret from app_private.reminder_setup')).rows; return remind(secret, server, async to => { pushes.push(to); return { status: 201 }; }); }
  if (p === '/auth/v1/signup') {
    if (body.password.length < 10) err(422, 'weak_password');
    const old = users.get(body.email); if (old) return { ...pub(old), id: randomUUID() };
    const [{ id }] = (await db.query('insert into auth.users (email) values ($1) returning id', [body.email])).rows, u = { id, email: body.email, password: body.password, confirmed: null };
    users.set(u.email, u); send(u, 'signup', url.searchParams.get('redirect_to'), body.code_challenge); return pub(u);
  }
  if (p === '/test/expire') { sessions.clear(); return {}; }
  if (p === '/auth/v1/resend') { const u = users.get(body.email); if (u && !u.confirmed) send(u, 'signup', url.searchParams.get('redirect_to'), body.code_challenge); return {}; }
  if (p === '/auth/v1/recover') { const u = users.get(body.email); if (u) send(u, 'recovery', url.searchParams.get('redirect_to'), body.code_challenge); return {}; }
  if (p === '/auth/v1/token') {
    const g = url.searchParams.get('grant_type');
    if (g === 'password') { const u = users.get(body.email); if (!u || u.password !== body.password) err(400, 'invalid_credentials'); if (!u.confirmed) err(400, 'email_not_confirmed'); return issue(u, 'password'); }
    if (g === 'pkce') { const c = codes.get(body.auth_code); codes.delete(body.auth_code); if (!c || createHash('sha256').update(body.code_verifier).digest('base64url') !== c.challenge) err(403, 'bad_code_verifier'); c.u.confirmed ||= new Date().toISOString(); return issue(c.u, c.type === 'recovery' ? 'recovery' : 'otp'); }
    const old = [...sessions].find(([, x]) => x.refresh_token === body.refresh_token); if (!old) err(400, 'refresh_token_not_found'); sessions.delete(old[0]); const { u, claims } = old[1]; return issue(u, claims.amr[0].method, claims.session_id, claims.amr[0].timestamp);
  }
  if (p.startsWith('/auth/v1/') && !s) err(403, 'session_not_found');
  if (p === '/auth/v1/user') { if (req.method === 'PUT') { if (body.password === s.u.password) err(422, 'same_password'); s.u.password = body.password; } return pub(s.u); }
  if (p === '/auth/v1/logout') { const scope = url.searchParams.get('scope'); for (const [t, x] of sessions) if (x.u === s.u && (scope === 'global' || (scope === 'others') !== (t === token))) sessions.delete(t); return null; }
  if (p.startsWith('/storage/v1/object')) {
    const who = s?.claims, rest = decodeURIComponent(p.slice(19)); if (failing && req.method !== 'GET') err(503, 'unavailable');
    try {
      if (rest === 'list/photos') return (await as(who, `select name from storage.objects where bucket_id = 'photos' and name like $1 limit $2`, [body.prefix + '/%', body.limit])).map(r => ({ name: r.name.slice(body.prefix.length + 1) }));
      if (rest === 'photos' && req.method === 'DELETE') { const gone = await as(who, 'delete from storage.objects where name = any($1) returning name', [body.prefixes]); gone.forEach(r => files.delete(r.name)); return gone; }
      const name = rest.slice(7);
      if (req.method === 'POST') { const f = [...(await new Response(body, { headers: { 'content-type': req.headers['content-type'] } }).formData()).values()].find(v => typeof v !== 'string'); await as(who, `insert into storage.objects (bucket_id, name) values ('photos', $1)`, [name]); files.set(name, { type: f.type, bytes: Buffer.from(await f.arrayBuffer()) }); return { Key: rest, Id: '1' }; }
      if ((await as(who, 'select 1 from storage.objects where name = $1', [name])).length) return files.get(name); err(400, 'not_found', 'Object not found');
    } catch (e) { if (e.status) throw e; err(403, e.code || 'error', e.message); }
  }
  if (p === '/test/files') return [...files].map(([k, v]) => [k, v.type, v.bytes.length]);
  if (p.startsWith('/rest/v1/')) {
    if (token.split('.').length === 3 && !s) err(401, 'PGRST303', 'JWT expired');
    const who = s?.claims;
    try {
      if (p === '/rest/v1/records' && req.method === 'GET') return await as(who, 'select id, data from public.records');
      if (failing) err(503, 'unavailable');
      if (p === '/rest/v1/rpc/merge_record') return (await as(who, 'select public.merge_record($1, $2) as d', [body.p_id, body.p_data]))[0].d;
      if (p === '/rest/v1/rpc/delete_account') { await as(who, 'select public.delete_account()'); users.delete(s.u.email); return null; }
      const f = p.match(/^\/rest\/v1\/rpc\/(push_(ready|save|forget|test))$/); if (f) { const k = Object.keys(body); return (await as(who, `select public.${f[1]}(${k.map((x, i) => `${x} => $${i + 1}`)}) as r`, Object.values(body)))[0].r; }
    } catch (e) { if (e.status) throw e; err(403, e.code || 'error', e.message); }
  }
  err(404, 'not_found');
}
http.createServer(async (req, res) => {
  const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization', 'access-control-allow-methods': '*', 'content-type': 'application/json' };
  h['access-control-allow-headers'] = req.headers['access-control-request-headers'] || '*';
  if (req.method === 'OPTIONS') return res.writeHead(204, h).end();
  const parts = []; for await (const c of req) parts.push(c); const buf = Buffer.concat(parts), form = /multipart/.test(req.headers['content-type'] || ''), raw = form ? '' : String(buf);
  try { const out = await route(req, new URL(req.url, 'http://x'), form ? buf : raw ? JSON.parse(raw) : {}); if (out?.bytes) return res.writeHead(200, { ...h, 'content-type': out.type }).end(out.bytes); res.writeHead(out === null ? 204 : 200, h).end(out === null ? '' : JSON.stringify(out)); }
  catch (e) { res.writeHead(e.status || 500, h).end(JSON.stringify(e.body || { message: String(e) })); }
}).listen(port, '127.0.0.1', () => console.log('fake supabase on', port));
