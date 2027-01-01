/* Decides what a visitor may see: the login page, the new-password page, or their own record. */
import { useEffect, useMemo, useState } from 'react';
import App from './App.jsx';
import Account from './Account.jsx';
import { Login, NewPassword, Shell } from './Login.jsx';
import { supabase, recordStore, link, session as login } from './store/supabase.js';

const Mine = ({ user }) => { const store = useMemo(() => recordStore(user.id), [user.id]); return <App store={store} who={user.id} account={<Account user={user} />} />; };

export default function Root() {
  const [user, setUser] = useState(undefined), [resetting, setResetting] = useState(false), [checking, setChecking] = useState(link.reset && link.used), [note, setNote] = useState('');
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // Only a reset link Supabase has just accepted opens the new-password page. The address alone never does.
      if (event === 'PASSWORD_RECOVERY') { setResetting(true); setChecking(false); }
      if (event === 'INITIAL_SESSION') {
        if (link.used && !session) setNote(link.reset ? 'That reset link has expired, or was opened in a different browser. Ask for a new one here, then open it in this browser.' : 'That link has expired or was opened in a different browser. Your email may already be confirmed, so try signing in.');
        if (link.used || link.reset) { history.replaceState(null, '', location.pathname); setTimeout(() => setChecking(false), 1500); }
      }
      if (event === 'SIGNED_OUT' && login.ended) { login.ended = false; setNote('Your login has expired. Sign in again to carry on.'); } else if (event === 'SIGNED_IN') setNote('');
      setUser(old => old?.id === session?.user?.id && old ? old : session?.user ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (!supabase) return <Shell title="Almost ready"><p>This copy isn’t connected to its account service yet. The README explains how to connect it to Supabase.</p></Shell>;
  if (user === undefined || (user && checking)) return <Shell title="Opening your record" />;
  if (!user) return <Login note={note} />;
  if (resetting) return <NewPassword onDone={() => setResetting(false)} />;
  return <Mine key={user.id} user={user} />;
}
