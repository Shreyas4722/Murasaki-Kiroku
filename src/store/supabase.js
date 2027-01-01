/* Accounts and saved data on Supabase. The database only ever returns the signed-in person's own rows. */
import { createClient } from '@supabase/supabase-js';
import { leaveDevice, leaveOthers, pushStore } from './push.js';

const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// Read what an email link brought back before the client tidies the address.
const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.slice(1));
export const link = { reset: q.has('reset'), used: q.has('code') || q.has('error') || h.has('error') };

export const supabase = url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null;
export const home = () => location.origin + location.pathname;

// When the login has expired, try to renew it once. If that is refused, sign out here so the login page explains why.
export const session = { ended: false };
async function ended(error) {
  if (!/^PGRST30[1-3]$/.test(error.code) && !/JWT/i.test(error.message || '')) return false;
  const { error: e } = await supabase.auth.refreshSession();
  if (!e || e.name === 'AuthRetryableFetchError') return false;
  session.ended = true; await leaveDevice(); await supabase.auth.signOut({ scope: 'local' }); return true;
}

/* Phone reminders. Signing out ends them on that device, so nobody else sees your tasks there. */
const call = async (name, args) => { const { data, error } = await supabase.rpc(name, args); if (error) throw error; return data; };
export const stopReminders = () => leaveDevice(call);
export const stopOtherReminders = () => leaveOthers(call);

/* Photo files, in a private folder named after the account. Fetched with the login, so they never have a public address. */
const files = () => supabase.storage.from('photos');
const ok = async ({ data, error }) => { if (!error) return data; await ended(error); throw error; };
const photoStore = userId => ({
  async add(id, big, small) {
    const put = (name, blob) => files().upload(`${userId}/${name}`, blob, { contentType: blob.type }).then(ok);
    try { await put(id, big); await put(id + '-s', small); } catch (e) { files().remove([`${userId}/${id}`]).catch(() => {}); throw e; }
  },
  get: (id, small) => files().download(`${userId}/${id}${small ? '-s' : ''}`).then(ok),
  remove: id => files().remove([`${userId}/${id}`, `${userId}/${id}-s`]).then(ok),
});
// Before an account is deleted, its photos go too. Without the photo update there is nothing to remove.
export async function removePhotos(userId) {
  for (let i = 0; i < 20; i++) {
    const { data, error } = await files().list(userId, { limit: 100 }); if (error) { if (/bucket not found/i.test(error.message)) return; throw error; }
    if (!data.length) return; await files().remove(data.map(f => `${userId}/${f.name}`)).then(ok);
  }
  throw Error('Some photos couldn’t be deleted');
}

export function recordStore(userId) {
  const push = pushStore(userId, call);
  let rows = new Map(), writes = 0, onRows = () => {}, onProblem = () => {}, loaded = false;
  const show = () => onRows([...rows.values()]);
  async function load() {
    const before = writes, { data, error } = await supabase.from('records').select('id,data');
    if (error && await ended(error)) return;
    if (error) { if (!loaded) onProblem('Your saved tasks couldn’t be loaded. Check your connection; this page keeps trying.'); return; }
    if (before !== writes) return load(); // something was saved meanwhile, so read again
    rows = new Map(data.map(r => [r.id, r])); loaded = true; show();
  }
  return {
    photos: photoStore(userId), push,
    open(a, b) {
      onRows = a; onProblem = b; load(); push.refresh().catch(() => {});
      const again = () => { if (!document.hidden) load(); }, retry = setInterval(() => { if (!loaded) load(); }, 8000);
      const live = supabase.channel('records-' + userId).on('postgres_changes', { event: '*', schema: 'public', table: 'records', filter: 'user_id=eq.' + userId }, again).subscribe();
      addEventListener('online', again); document.addEventListener('visibilitychange', again);
      return () => { onRows = onProblem = () => {}; clearInterval(retry); supabase.removeChannel(live); removeEventListener('online', again); document.removeEventListener('visibilitychange', again); };
    },
    async merge(id, change) {
      writes++;
      const { data, error } = await supabase.rpc('merge_record', { p_id: id, p_data: change });
      if (error) { await ended(error); throw error; }
      writes++; rows.set(id, { id, data }); show();
    },
  };
}
