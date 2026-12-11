// Add a task, then show its scan key and tag setup (POST /tasks returns the key once).
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import ScanKeySetup from '../components/ScanKeySetup.jsx';
import DateTimePicker from '../components/DateTimePicker.jsx';
import { toLocalValue } from '../lib/tasks.js';

const REPEATS = [
  { value: '', label: 'Does not repeat' },
  { value: '1 day', label: 'Daily' },
  { value: '7 days', label: 'Weekly' },
  { value: 'custom', label: 'Custom (every N days)' },
];

// Default first reminder: the next whole hour.
function nextHourLocal() {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return toLocalValue(d);
}

export default function AddTaskPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState(() => ({
    name: '',
    message: '',
    remind: true,
    when: nextHourLocal(),
    repeat: '1 day',
    days: 2,
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [created, setCreated] = useState(null);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const goToday = () => navigate('/');
  // Once the task exists, finish on its details page. Replace the form in the
  // history so Back doesn't return to an empty Add task form.
  const goToTask = () => navigate(`/tasks/${created.id}`, { replace: true });

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    // Without a reminder there's nothing to repeat either.
    const interval = !form.remind ? null : form.repeat === 'custom' ? `${Number(form.days)} days` : form.repeat || null;
    try {
      const task = await api('/tasks', {
        method: 'POST',
        body: {
          name: form.name.trim(),
          message: form.message.trim() || null,
          next_reminder_at: form.remind ? new Date(form.when).toISOString() : null,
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
        <Link className="back" to={`/tasks/${created.id}`} replace>← View task</Link>
        <p className="eyebrow">Task added</p>
        <h1>Connect a tag</h1>
        <p className="muted">
          <strong>{created.name}</strong> is on your list. To complete it with a tap, set up an NFC tag with
          its scan key now, or skip this and connect one later.
        </p>
        <ScanKeySetup taskId={created.id} taskName={created.name} scanKey={created.scan_key} onDone={goToTask} />
        <button className="btn text" onClick={goToTask}>Skip for now</button>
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
        <label className="check-row">
          <input
            type="checkbox"
            checked={form.remind}
            onChange={(e) => setForm({ ...form, remind: e.target.checked })}
          />
          <span>
            <strong>Add a reminder</strong>
            <small>
              {form.remind
                ? 'Get a phone notification if it isn’t done yet.'
                : 'No reminder: it stays on Today’s To do list until you check it off.'}
            </small>
          </span>
        </label>
        {form.remind && (
          <>
            {/* A div, not a label: a label would forward clicks inside the picker's
                sheet (e.g. on its backdrop) to the field button and reopen it. */}
            <div className="field" role="group" aria-labelledby="first-reminder-label">
              <span id="first-reminder-label">First reminder</span>
              <DateTimePicker value={form.when} onChange={(when) => setForm((f) => ({ ...f, when }))} />
            </div>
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
          </>
        )}
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn" type="submit" disabled={busy}>{busy ? 'Adding…' : 'Add task'}</button>
        <button className="btn light" type="button" onClick={goToday}>Cancel</button>
      </form>
    </main>
  );
}
