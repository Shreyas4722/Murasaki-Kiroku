/* Accounts and saved data on Supabase. The database only ever returns the signed-in person's own rows. */
import { createClient } from '@supabase/supabase-js';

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
  session.ended = true; await supabase.auth.signOut({ scope: 'local' }); return true;
}

export function recordStore(userId) {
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
    open(a, b) {
      onRows = a; onProblem = b; load();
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
