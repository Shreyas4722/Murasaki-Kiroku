/* The account section of Settings: change password, sign out, delete the account. */
import { useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { removePhotos, stopOtherReminders, stopReminders, supabase } from './store/supabase.js';
import { MIN, Password, Problem, explain, useWork } from './Login.jsx';

export default function Account({ user }) {
  const [view, setView] = useState(''), [now, setNow] = useState(''), [next, setNext] = useState(''), [saved, setSaved] = useState(''), w = useWork();
  const show = v => { setView(v); setNow(''); setNext(''); setSaved(''); w.setError(''); };
  // Typing the current password again proves it's you, not someone at an open laptop.
  const prove = async () => { if (!now) return 'Enter your current password.'; const { error } = await supabase.auth.signInWithPassword({ email: user.email, password: now }); return error && (error.code === 'invalid_credentials' ? 'That isn’t your current password.' : explain(error)); };
  const change = w.run(async () => {
    if (next.length < MIN) return `Use at least ${MIN} characters for your new password.`;
    const bad = await prove(); if (bad) return bad;
    const { error } = await supabase.auth.updateUser({ password: next }); if (error) return error;
    await stopOtherReminders(); await supabase.auth.signOut({ scope: 'others' }); show(''); setSaved('Password changed. Your other devices were signed out.');
  });
  const remove = w.run(async () => {
    const bad = await prove(); if (bad) return bad;
    try { await removePhotos(user.id); } catch { return 'Your photos couldn’t be deleted, so your account is still here. Check your connection, then try again.'; }
    const { error } = await supabase.rpc('delete_account'); if (error) return error;
    await stopReminders(); await supabase.auth.signOut({ scope: 'local' });
  });
  const leave = scope => w.run(async () => { if (scope === 'global') await stopOtherReminders(); await stopReminders(); return (await supabase.auth.signOut({ scope })).error; });
  return (
        <div className="account">
          <p>Signed in as <strong>{user.email}</strong></p>
          {saved && <p role="status">{saved}</p>}
          {view === 'password' && <form noValidate onSubmit={change}><Password label="Current password" value={now} onChange={setNow} /><Password label="New password" isNew value={next} onChange={setNext} /><Problem>{w.error}</Problem><div className="row"><Button type="submit" variant="primary" label="Change password" isLoading={w.busy} /><Button label="Cancel" onClick={() => show('')} /></div></form>}
          {view === 'delete' && <form noValidate onSubmit={remove}><p>This permanently deletes your account, tasks, journal, letters, photos and streak. It can’t be undone.</p><Password label="Current password" value={now} onChange={setNow} /><Problem>{w.error}</Problem><div className="row"><Button type="submit" variant="destructive" label="Delete my account" isLoading={w.busy} /><Button label="Keep my account" onClick={() => show('')} /></div></form>}
          {!view && <><Problem>{w.error}</Problem><div className="row"><Button label="Sign out" isLoading={w.busy} onClick={leave('local')} /></div>
            <div className="links"><button type="button" className="text-link" onClick={() => show('password')}>Change password</button><button type="button" className="text-link" onClick={leave('global')}>Sign out on all devices</button><button type="button" className="text-link" onClick={() => show('delete')}>Delete account</button></div></>}
        </div>
  );
}
