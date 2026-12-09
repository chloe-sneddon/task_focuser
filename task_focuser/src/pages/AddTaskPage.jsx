// Add a task, then show its scan key and tag setup (POST /tasks returns the key once).
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import ScanKeySetup from '../components/ScanKeySetup.jsx';

const REPEATS = [
  { value: '', label: 'Does not repeat' },
  { value: '1 day', label: 'Daily' },
  { value: '7 days', label: 'Weekly' },
  { value: 'custom', label: 'Custom (every N days)' },
];

// Default first reminder: the next whole hour, as a datetime-local value.
function nextHourLocal() {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
}

export default function AddTaskPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState(() => ({ name: '', message: '', when: nextHourLocal(), repeat: '1 day', days: 2 }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [created, setCreated] = useState(null);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const goToday = () => navigate('/');

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const interval = form.repeat === 'custom' ? `${Number(form.days)} days` : form.repeat || null;
    try {
      const task = await api('/tasks', {
        method: 'POST',
        body: {
          name: form.name.trim(),
          message: form.message.trim() || null,
          next_reminder_at: form.when ? new Date(form.when).toISOString() : null,
          reminder_interval: interval,
        },
      });
      setCreated(task);
      window.scrollTo(0, 0);
    } catch (err) {
      setError(`Couldn’t save task: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    return (
      <main className="page">
        <Link className="back" to="/">← Back to Today</Link>
        <p className="eyebrow">Task added</p>
        <h1>Connect a tag</h1>
        <p className="muted">
          <strong>{created.name}</strong> is on your list. To complete it with a tap, set up an NFC tag with
          its scan key now, or skip this and connect one later.
        </p>
        <ScanKeySetup taskName={created.name} scanKey={created.scan_key} onDone={goToday} />
        <button className="btn text" onClick={goToday}>Skip for now</button>
      </main>
    );
  }

  return (
    <main className="page">
      <Link className="back" to="/">← Back to Today</Link>
      <p className="eyebrow">New reminder</p>
      <h1>Add a task</h1>
      <p className="muted">We’ll only remind you if it’s still incomplete.</p>
      <form onSubmit={onSubmit}>
        <label className="field">
          <span>Task name</span>
          <input className="input" required value={form.name} onChange={set('name')} placeholder="Water the plants" />
        </label>
        <label className="field">
          <span>
            Notification message <span className="optional">(optional)</span>
          </span>
          <textarea className="input" value={form.message} onChange={set('message')} placeholder="Living room + kitchen" />
          <p className="hint">Shown with the reminder notification.</p>
        </label>
        <label className="field">
          <span>First reminder</span>
          <input className="input" type="datetime-local" value={form.when} onChange={set('when')} />
          <p className="hint">Leave blank if this task has no reminder.</p>
        </label>
        <label className="field">
          <span>Repeat</span>
          <select className="input" value={form.repeat} onChange={set('repeat')}>
            {REPEATS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </label>
        {form.repeat === 'custom' && (
          <label className="field">
            <span>Custom interval</span>
            <span className="inline-input">
              Every
              <input className="input" type="number" min="1" inputMode="numeric" required value={form.days} onChange={set('days')} />
              days
            </span>
          </label>
        )}
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn" type="submit" disabled={busy}>{busy ? 'Adding…' : 'Add task'}</button>
        <button className="btn light" type="button" onClick={goToday}>Cancel</button>
      </form>
    </main>
  );
}
