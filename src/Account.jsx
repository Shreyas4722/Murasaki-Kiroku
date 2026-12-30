/* Account button and dialog: change password, sign out, delete the account. */
import { useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Dialog } from '@astryxdesign/core/Dialog';
import { Icon } from '@astryxdesign/core/Icon';
import { UserCircleIcon } from '@heroicons/react/24/outline';
import { supabase } from './store/supabase.js';
import { MIN, Password, Problem, explain, useWork } from './Login.jsx';

export default function Account({ user }) {
  const [open, setOpen] = useState(false), [view, setView] = useState(''), [now, setNow] = useState(''), [next, setNext] = useState(''), [saved, setSaved] = useState(''), w = useWork();
  const show = v => { setView(v); setNow(''); setNext(''); setSaved(''); w.setError(''); };
  // Typing the current password again proves it's you, not someone at an open laptop.
  const prove = async () => { if (!now) return 'Enter your current password.'; const { error } = await supabase.auth.signInWithPassword({ email: user.email, password: now }); return error && (error.code === 'invalid_credentials' ? 'That isn’t your current password.' : explain(error)); };
  const change = w.run(async () => {
    if (next.length < MIN) return `Use at least ${MIN} characters for your new password.`;
    const bad = await prove(); if (bad) return bad;
    const { error } = await supabase.auth.updateUser({ password: next }); if (error) return error;
    await supabase.auth.signOut({ scope: 'others' }); show(''); setSaved('Password changed. Your other devices were signed out.');
  });
  const remove = w.run(async () => {
    const bad = await prove(); if (bad) return bad;
    const { error } = await supabase.rpc('delete_account'); if (error) return error;
    await supabase.auth.signOut({ scope: 'local' });
  });
  const leave = scope => w.run(async () => (await supabase.auth.signOut({ scope })).error);
  return (
    <>
      <Button variant="ghost" isIconOnly label="Account" icon={<Icon icon={UserCircleIcon} />} onClick={() => { show(''); setOpen(true); }} />
      <Dialog isOpen={open} onOpenChange={setOpen} width={480} padding={0}>
        <div className="account">
          <h2>Account</h2>
          <p>Signed in as <strong>{user.email}</strong></p>
          {saved && <p role="status">{saved}</p>}
          {view === 'password' && <form noValidate onSubmit={change}><Password label="Current password" value={now} onChange={setNow} /><Password label="New password" isNew value={next} onChange={setNext} /><Problem>{w.error}</Problem><div className="row"><Button type="submit" variant="primary" label="Change password" isLoading={w.busy} /><Button label="Cancel" onClick={() => show('')} /></div></form>}
          {view === 'delete' && <form noValidate onSubmit={remove}><p>This permanently deletes your account, tasks and streak. It can’t be undone.</p><Password label="Current password" value={now} onChange={setNow} /><Problem>{w.error}</Problem><div className="row"><Button type="submit" variant="destructive" label="Delete my account" isLoading={w.busy} /><Button label="Keep my account" onClick={() => show('')} /></div></form>}
          {!view && <><Problem>{w.error}</Problem><div className="row"><Button variant="primary" label="Sign out" isLoading={w.busy} onClick={leave('local')} /><Button label="Close" onClick={() => setOpen(false)} /></div>
            <div className="links"><button type="button" className="text-link" onClick={() => show('password')}>Change password</button><button type="button" className="text-link" onClick={leave('global')}>Sign out on all devices</button><button type="button" className="text-link" onClick={() => show('delete')}>Delete account</button></div></>}
        </div>
      </Dialog>
    </>
  );
}
