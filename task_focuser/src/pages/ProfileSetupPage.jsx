// First-login profile form: shown whenever GET /me returns 403 no_profile.
import { useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from '../auth/AuthProvider.jsx';

export default function ProfileSetupPage() {
  const { session, setProfile, signOut } = useAuth();
  const [form, setForm] = useState({ first_name: '', last_name: '', username: '', ntfy_topic: '' });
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
      const body = { ...form, ntfy_topic: form.ntfy_topic.trim() || null };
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
      <p className="muted">Personalize your workspace and phone reminders.</p>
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
        <label className="field">
          <span>
            ntfy topic <span className="optional">(optional)</span>
          </span>
          <input placeholder="Your notification topic" autoCapitalize="none" {...field('ntfy_topic')} />
          <p className="hint">Used to deliver phone reminders.</p>
        </label>
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn" type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save profile'}
        </button>
      </form>
      <button className="btn text" onClick={signOut}>Log out</button>
    </main>
  );
}
