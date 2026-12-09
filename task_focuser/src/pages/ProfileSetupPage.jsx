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
    <main className="card">
      <h1>Set up your profile</h1>
      <p className="muted">Logged in as {session?.user?.email}</p>
      <form onSubmit={onSubmit}>
        <label>
          First name
          <input required autoComplete="given-name" {...field('first_name')} />
        </label>
        <label>
          Last name
          <input required autoComplete="family-name" {...field('last_name')} />
        </label>
        <label>
          Username
          <input required autoComplete="username" {...field('username')} />
        </label>
        <label>
          ntfy topic <span className="muted">(optional, for phone reminders)</span>
          <input {...field('ntfy_topic')} />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save profile'}
        </button>
      </form>
      <button className="link" onClick={signOut}>
        Log out
      </button>
    </main>
  );
}
