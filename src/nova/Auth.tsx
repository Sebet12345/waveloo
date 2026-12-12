import { FormEvent, useState } from 'react';
import { brand, supabase } from './lib';
import logo from './assets/wavelo-logo.png.asset.json';

type Mode = 'login' | 'register' | 'forgot' | 'reset';

export default function Auth({ recovery = false, onDone }: { recovery?: boolean; onDone?: () => void }) {
  const [mode, setMode] = useState<Mode>(recovery ? 'reset' : 'login');
  const [f, setF] = useState({ email: '', password: '', username: '', display: '', code: '' });
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const field = (key: keyof typeof f, label: string, type = 'text', required = true) => (
    <label>{label}<input type={type} required={required} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} /></label>
  );
  const go = (m: Mode) => { setMode(m); setNote(''); };
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setNote('');
    try {
      const { email, password, username, display } = f;
      if (mode === 'register') {
        if (!/^\w{3,20}$/.test(username)) throw new Error('Username: 3–20 letters, numbers or underscores.');
        const check = await supabase.rpc('username_available', { name: username });
        if (check.error) throw check.error;
        if (!check.data) throw new Error('That username is taken.');
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin, data: { username, display_name: display } } });
        if (error) throw error;
        if (!data.session) setNote('Check your email to verify your account, then log in.');
      } else if (mode === 'forgot') {
        // Lovable Cloud's reset email carries a link (no code); the link signs the user in and App shows the new-password screen.
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
        if (error) throw error;
        setNote('We sent you a link. Open it to set a new password.');
      } else if (mode === 'reset') {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        onDone?.();
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      setNote((err as Error).message || 'Network error. Try again.');
    } finally { setBusy(false); }
  }
  return (
    <form className="auth" onSubmit={submit}>
      <img className="auth-logo" src={logo.url} alt="" width={88} height={88} />
      <h1>{brand.name}</h1>
      {mode !== 'reset' && field('email', 'Email', 'email')}
      {mode !== 'forgot' && field('password', mode === 'reset' ? 'New password' : 'Password', 'password')}
      {mode === 'register' && <>{field('username', 'Username')}{field('display', 'Display name', 'text', false)}</>}
      <button disabled={busy}>{{ login: 'Log in', register: 'Create account', forgot: 'Send reset link', reset: 'Set new password' }[mode]}</button>
      <p role="status">{note}</p>
      {mode === 'login' && <button type="button" className="link" onClick={() => go('forgot')}>Forgot password?</button>}
      <button type="button" className="link" onClick={() => go(mode === 'register' ? 'login' : mode === 'login' ? 'register' : 'login')}>
        {mode === 'login' ? 'Register a new account' : mode === 'register' ? 'I already have an account' : 'Back to log in'}
      </button>
    </form>
  );
}
