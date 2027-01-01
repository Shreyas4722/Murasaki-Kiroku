/* Murasaki Kiroku: sends phone reminders. Made from the sender folder with "npm run build:sender"; edit it there.
   Supabase provides the address and key below by itself. Only the schedule in the database can start a run. */
import { remind } from './remind.js';

const env = k => Deno.env.get(k) || '';
const url = env('SUPABASE_URL'); let key = env('SUPABASE_SERVICE_ROLE_KEY');
try { key = JSON.parse(env('SUPABASE_SECRET_KEYS')).default || key; } catch { /* older projects only have the first one */ }
const call = async (name, body) => {
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json', ...(key.startsWith('sb_') ? {} : { authorization: `Bearer ${key}` }) }, body: JSON.stringify(body) });
  if (!res.ok) throw Object.assign(Error(`${name} ${res.status}`), { status: res.status });
  return res.status === 204 ? null : res.json();
};
Deno.serve(async req => {
  const secret = req.headers.get('x-reminder-secret'); if (req.method !== 'POST' || !secret) return new Response('Not allowed', { status: 403 });
  try { return Response.json(await remind(secret, call)); }
  catch (e) { console.error(e?.message); return new Response('Not done', { status: e?.status === 403 ? 403 : 500 }); }
});
