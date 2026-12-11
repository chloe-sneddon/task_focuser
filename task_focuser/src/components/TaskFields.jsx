// The task form's fields (name, message, reminder, repeat), shared by the Add task
// page and the Edit form on a task's details page. form/setForm hold:
//   { name, message, remind, when (local "YYYY-MM-DDTHH:mm"), repeat, days }
// where repeat is '', '1 day', '7 days', 'custom' (every `days` days) or 'keep'
// (an interval the form can't show, e.g. monthly from the API: left as it is).
import DateTimePicker from './DateTimePicker.jsx';
import { intervalLabel } from '../lib/tasks.js';

const REPEATS = [
  { value: '', label: 'Does not repeat' },
  { value: '1 day', label: 'Daily' },
  { value: '7 days', label: 'Weekly' },
  { value: 'custom', label: 'Custom (every N days)' },
];

// lockReminder hides the "Add a reminder" checkbox, so a reminder can't be removed
// (Edit: a task's reminders are turned off with Pause reminders instead).
export default function TaskFields({ form, setForm, interval, whenLabel = 'First reminder', lockReminder = false }) {
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const repeats = form.repeat === 'keep' ? [{ value: 'keep', label: intervalLabel(interval) }, ...REPEATS] : REPEATS;

  return (
    <>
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
      {!lockReminder && (
        <label className="check-row">
          <input type="checkbox" checked={form.remind} onChange={(e) => setForm({ ...form, remind: e.target.checked })} />
          <span>
            <strong>Add a reminder</strong>
            <small>
              {form.remind
                ? 'Get a phone notification if it isn’t done yet.'
                : 'No reminder: it stays on Today’s To do list until you check it off.'}
            </small>
          </span>
        </label>
      )}
      {form.remind && (
        <>
          {/* A div, not a label: a label would forward clicks inside the picker's
              sheet (e.g. on its backdrop) to the field button and reopen it. */}
          <div className="field" role="group" aria-labelledby="reminder-time-label">
            <span id="reminder-time-label">{whenLabel}</span>
            <DateTimePicker value={form.when} onChange={(when) => setForm((f) => ({ ...f, when }))} />
          </div>
          <label className="field">
            <span>Repeat</span>
            <select className="input" value={form.repeat} onChange={set('repeat')}>
              {repeats.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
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
    </>
  );
}
