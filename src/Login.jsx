import { useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';
import Days from './days.js';
import { quoteFor } from './words.js';
import { supabase, home, stopOtherReminders } from './store/supabase.js';

export const MIN = 10;
const SAY = {
  invalid_credentials: 'That email and password don’t match.',
  email_not_confirmed: 'Confirm your email first. The link is in your inbox.',
  weak_password: `Choose a stronger password: at least ${MIN} characters, and not one that has appeared in a leak.`,
  same_password: 'Choose a password you haven’t used here before.',
  signup_disabled: 'New accounts are closed at the moment.',
  email_address_invalid: 'Check that email address.', validation_failed: 'Check that email address.',
  email_address_not_authorized: 'This site can’t send email to that address yet.',
  over_email_send_rate_limit: 'Too many emails were sent recently. Try again in an hour.',
  over_request_rate_limit: 'Too many attempts. Wait a few minutes, then try again.',
};
export const explain = e => SAY[e?.code] || (e?.name === 'AuthRetryableFetchError' || e instanceof TypeError ? 'No connection. Check your internet, then try again.' : 'Something went wrong. Please try again.');

export function Shell({ title, children }) {
  return (
    <main className="gate">
      <div className="panel" ><span className="ghost" lang="ja" aria-hidden="true">紫</span><div><h1 className="big">Murasaki Kiroku</h1><p>{quoteFor(Days.today())}</p></div></div>
      <div className="field"><div className="form"><h2>{title}</h2>{children}</div></div>
    </main>
  );
}

export function Password({ label, value, onChange, isNew }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="secret">
      <TextInput label={label} type={shown ? 'text' : 'password'} autoComplete={isNew ? 'new-password' : 'current-password'} autoCapitalize="none" hasAutoCorrect={false} value={value} onChange={onChange} description={isNew ? `At least ${MIN} characters` : undefined} width="100%" />
      <button type="button" className="text-link" aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? 'Hide password' : 'Show password'}</button>
    </div>
  );
}

// Runs a form's work once at a time and shows what happened next to its button.
export function useWork() {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const run = work => async e => {
    e?.preventDefault(); if (busy) return;
    setBusy(true); setError('');
    try { const problem = await work(); if (problem) setError(typeof problem === 'string' ? problem : explain(problem)); }
    catch (x) { setError(explain(x)); }
    setBusy(false);
  };
  return { busy, error, setError, run };
}
export const Problem = ({ children }) => <p className="problem" role="alert">{children}</p>;

export function Login({ note }) {
  const [mode, setMode] = useState('in'), [email, setEmail] = useState(''), [password, setPassword] = useState(''), [sent, setSent] = useState(''), w = useWork();
  const [again, setAgain] = useState(false);
  const go = m => { setMode(m); setPassword(''); setSent(''); setAgain(false); w.setError(''); };
  const mail = email.trim();
  const work = {
    in: async () => {
      if (!mail || !password) return 'Enter your email and password.';
      const { error } = await supabase.auth.signInWithPassword({ email: mail, password }); setAgain(error?.code === 'email_not_confirmed'); return error;
    },
    again: async () => {
      const { error } = await supabase.auth.resend({ type: 'signup', email: mail, options: { emailRedirectTo: home() } });
      if (error) return error;
      setSent('A new link is on its way. Open it in this browser.');
    },
    up: async () => {
      if (!/^\S+@\S+\.\S+$/.test(mail)) return 'Check that email address.';
      if (password.length < MIN) return `Use at least ${MIN} characters for your password.`;
      const { data, error } = await supabase.auth.signUp({ email: mail, password, options: { emailRedirectTo: home() } });
      if (error) return error;
      if (!data.session) { setPassword(''); setSent('Check your email for a link to confirm your account. If you already have one, sign in instead.'); }
    },
    forgot: async () => {
      if (!mail) return 'Enter your email.';
      const { error } = await supabase.auth.resetPasswordForEmail(mail, { redirectTo: home() + '?reset=1' });
      if (error) return error;
      setSent('If that email has an account, a reset link is on its way. Open it in this browser.');
    },
  };
  const T = { in: ['Sign in', 'Sign in'], up: ['Create your account', 'Create account'], forgot: ['Reset your password', 'Send reset link'] }[mode];
  return (
    <Shell title={T[0]}>
      {note && !sent && mode === 'in' && <p role="status">{note}</p>}
      {sent ? <p role="status">{sent}</p> : <form noValidate onSubmit={w.run(work[mode])}>
        <TextInput label="Email" type="email" autoComplete={mode === 'in' ? 'username' : 'email'} autoCapitalize="none" value={email} onChange={setEmail} width="100%" />
        {mode !== 'forgot' && <Password key={mode} label="Password" isNew={mode === 'up'} value={password} onChange={setPassword} />}
        <Problem>{w.error}</Problem>
        <Button type="submit" variant="primary" size="lg" label={T[1]} isLoading={w.busy} />
      </form>}
      <div className="links">
        {again && !sent && <button type="button" className="text-link" onClick={w.run(work.again)}>Send the link again</button>}
        {mode !== 'in' && <button type="button" className="text-link" onClick={() => go('in')}>Back to sign in</button>}
        {mode === 'in' && <><button type="button" className="text-link" onClick={() => go('up')}>Create an account</button><button type="button" className="text-link" onClick={() => go('forgot')}>Forgot your password?</button></>}
      </div>
    </Shell>
  );
}

export function NewPassword({ onDone }) {
  const [password, setPassword] = useState(''), w = useWork();
  return (
    <Shell title="Choose a new password">
      <form noValidate onSubmit={w.run(async () => {
        if (password.length < MIN) return `Use at least ${MIN} characters for your password.`;
        const { error } = await supabase.auth.updateUser({ password }); if (error) return error;
        await stopOtherReminders(); await supabase.auth.signOut({ scope: 'others' }); onDone();
      })}>
        <Password label="New password" isNew value={password} onChange={setPassword} />
        <Problem>{w.error}</Problem>
        <Button type="submit" variant="primary" size="lg" label="Save password" isLoading={w.busy} />
      </form>
    </Shell>
  );
}
