// Email + password login. Accounts are invite-only, so there's no sign-up link.
import { useState } from 'react';
import { supabase } from '../lib/supabase.js';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    // On success, AuthProvider sees the new session and the app moves on.
    if (error) setError(error.message);
  }

  return (
    // Centred on the screen (login-page), with the app icon in place of the brand line.
    <main className="page login-page">
      <div className="login-body">
        <img className="app-icon" src="/apple-touch-icon.png" alt="" width="56" height="56" />
        <p className="eyebrow">Task Focuser</p>
        <h1>Log in</h1>
        <p className="muted">Sign in to see what’s on your list.</p>
        <form onSubmit={onSubmit}>
          <label className="field">
            <span>Email</span>
            <input
              className="input"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              className="input"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && <div className="error" role="alert">{error}</div>}
          <button className="btn" type="submit" disabled={busy}>
            {busy ? 'Logging in…' : 'Log in'}
          </button>
        </form>
        <p className="hint center">Accounts are by invitation only.</p>
      </div>
    </main>
  );
}
