// Dialogs for the tasks dashboard: adding a task and connecting an NFC tag.
// Both end by showing a scan key, which the API only returns once.
import { useEffect, useRef, useState } from 'react';
import { api, apiBaseUrl } from '../lib/api.js';

function Dialog({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} className="dm-dialog" onCancel={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="dialog-head">
        <h2>{title}</h2>
        <button className="dialog-x" aria-label="Close" onClick={onClose}>✕</button>
      </div>
      {children}
    </dialog>
  );
}

// Shows a scan key plus the Apple Shortcut setup that uses it.
function ScanKeyInstructions({ taskName, scanKey, onDone }) {
  const [copied, setCopied] = useState(null);
  const scanUrl = `${apiBaseUrl}/scan`;
  const copy = async (label, text) => {
    await navigator.clipboard.writeText(text);
    setCopied(label);
  };
  return (
    <div className="dialog-body">
      <p className="dialog-note">
        Scan key for <strong>{taskName}</strong>. Save it now: it won't be shown again. If you lose it, generate a new one.
      </p>
      <div className="key-box">
        <code>{scanKey}</code>
        <button className="ghost" onClick={() => copy('key', scanKey)}>{copied === 'key' ? 'Copied' : 'Copy'}</button>
      </div>
      <p className="dialog-note"><strong>Set up the tag in the iPhone Shortcuts app:</strong></p>
      <ol className="steps">
        <li>Automation → New → NFC → scan your tag.</li>
        <li>
          Add a “Get Contents of URL” action with URL{' '}
          <button className="inline-copy" onClick={() => copy('url', scanUrl)}>
            {scanUrl} {copied === 'url' ? '(copied)' : '(copy)'}
          </button>
        </li>
        <li>Method <code>POST</code>, header <code>Authorization</code> = <code>Bearer &lt;scan key&gt;</code>.</li>
        <li>Turn off “Ask Before Running”. Tapping the tag now marks the task done.</li>
      </ol>
      <div className="dialog-actions">
        <button className="add-button" onClick={onDone}>Done</button>
      </div>
    </div>
  );
}

const REPEATS = [
  { value: '', label: "Doesn't repeat" },
  { value: '1 day', label: 'Daily' },
  { value: '7 days', label: 'Weekly' },
  { value: 'custom', label: 'Every N days…' },
];

// Default first reminder: the next whole hour, as a datetime-local value.
function nextHourLocal() {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
}

export function AddTaskDialog({ onClose, onCreated }) {
  const [form, setForm] = useState(() => ({ name: '', message: '', when: nextHourLocal(), repeat: '1 day', days: 2 }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [created, setCreated] = useState(null);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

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
      onCreated(task);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    return (
      <Dialog title="Task added" onClose={onClose}>
        <ScanKeyInstructions taskName={created.name} scanKey={created.scan_key} onDone={onClose} />
      </Dialog>
    );
  }

  return (
    <Dialog title="Add a task" onClose={onClose}>
      <form className="dialog-body" onSubmit={onSubmit}>
        <label>
          Task
          <input required autoFocus value={form.name} onChange={set('name')} placeholder="Water the plants" />
        </label>
        <label>
          Notification message <span className="muted">(optional)</span>
          <input value={form.message} onChange={set('message')} placeholder="Living room + kitchen" />
        </label>
        <label>
          First reminder <span className="muted">(leave empty for no reminder)</span>
          <input type="datetime-local" value={form.when} onChange={set('when')} />
        </label>
        <label>
          Repeat
          <select value={form.repeat} onChange={set('repeat')}>
            {REPEATS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </label>
        {form.repeat === 'custom' && (
          <label>
            Every how many days?
            <input type="number" min="1" required value={form.days} onChange={set('days')} />
          </label>
        )}
        {error && <p className="error">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="add-button" disabled={busy}>{busy ? 'Adding…' : 'Add task'}</button>
        </div>
      </form>
    </Dialog>
  );
}

export function ConnectTagDialog({ tasks, initialTaskId, onClose }) {
  const [taskId, setTaskId] = useState(initialTaskId ?? tasks[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const task = tasks.find((t) => String(t.id) === String(taskId));

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      const { scan_key } = await api(`/tasks/${taskId}/scan-key`, { method: 'POST' });
      setResult({ name: task.name, key: scan_key });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <Dialog title="Connect a tag" onClose={onClose}>
        <ScanKeyInstructions taskName={result.name} scanKey={result.key} onDone={onClose} />
      </Dialog>
    );
  }

  return (
    <Dialog title="Connect a tag" onClose={onClose}>
      <div className="dialog-body">
        {tasks.length === 0 ? (
          <p className="dialog-note">Add a task first, then connect a tag to it.</p>
        ) : (
          <>
            <label>
              Task
              <select value={taskId} onChange={(e) => setTaskId(e.target.value)}>
                {tasks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
            <p className="dialog-note">
              This makes a new scan key for the task. Any tag already set up with its old key stops working.
            </p>
          </>
        )}
        {error && <p className="error">{error}</p>}
        <div className="dialog-actions">
          <button className="ghost" onClick={onClose}>Cancel</button>
          {tasks.length > 0 && (
            <button className="add-button" disabled={busy || !task} onClick={generate}>
              {busy ? 'Generating…' : 'Generate scan key'}
            </button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
