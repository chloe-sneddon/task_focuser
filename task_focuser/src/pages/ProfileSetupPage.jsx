// First-login profile form: shown whenever GET /me returns 403 no_profile.
import { useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from '../auth/AuthProvider.jsx';
import { browserTimeZone } from '../lib/tasks.js';

export default function ProfileSetupPage() {
  const { session, setProfile, signOut } = useAuth();
  const [form, setForm] = useState({ first_name: '', last_name: '', username: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const field = (name) => ({
    className: 'input',
    value: form[name],
    onChange: (e) => setForm({ ...form, [name]: e.target.value }),
  });

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = { ...form, timezone: browserTimeZone() };
      setProfile(await api('/me', { method: 'POST', body }));
    } catch (err) {
      setError(err.status === 409 ? 'That username is taken.' : err.message);
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <div className="brand">Task Focuser</div>
      <p className="eyebrow">One-time setup</p>
      <h1>Set up your profile</h1>
      <p className="muted">Tell us a little about you to finish setting up.</p>
      <p className="hint">Signed in as {session?.user?.email}</p>
      <form onSubmit={onSubmit}>
        <label className="field">
          <span>First name</span>
          <input required autoComplete="given-name" {...field('first_name')} />
        </label>
        <label className="field">
          <span>Last name</span>
          <input required autoComplete="family-name" {...field('last_name')} />
        </label>
        <label className="field">
          <span>Username</span>
          <input required autoComplete="username" autoCapitalize="none" {...field('username')} />
          <p className="hint">This name identifies your account.</p>
        </label>
        <p className="hint">You can set up reminders on your phone from your Account page afterwards.</p>
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn" type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save profile'}
        </button>
      </form>
      <button className="btn text" onClick={signOut}>Log out</button>
    </main>
  );
}
