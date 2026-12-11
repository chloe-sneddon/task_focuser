// One task: its settings, whether it's done, recent completions, completing or
// undoing it, editing it (PATCH name, message, reminder, repeat), pausing/resuming
// its reminders (PATCH active) and deleting it with its history (DELETE). Editing
// keeps the task's scan key, so an NFC tag set up for it keeps working.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useLiveReload } from '../lib/useLiveReload.js';
import PullToRefresh from '../components/PullToRefresh.jsx';
import { confettiFrom } from '../lib/confetti.js';
import { playClick } from '../lib/clickSound.js';
import TaskFields from '../components/TaskFields.jsx';
import { formInterval, nextHourLocal, repeatFields } from '../lib/taskForm.js';
import { classify, fmtWhen, intervalLabel, parseLocalValue, sameDay, toLocalValue } from '../lib/tasks.js';

// The Edit form's starting values. next is the upcoming reminder (classify's,
// which allows for the reminder job not having caught up yet).
function editForm(task, next) {
  return {
    name: task.name,
    message: task.message ?? '',
    remind: Boolean(next),
    when: next ? toLocalValue(next) : nextHourLocal(),
    ...repeatFields(task.reminder_interval),
  };
}

export default function TaskDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [task, setTask] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // While editing: the form's starting values (to send only what changed) and the form.
  const [editStart, setEditStart] = useState(null);
  const [form, setForm] = useState(null);
  const [now, setNow] = useState(() => new Date());
  const completeButton = useRef(null);

  const load = useCallback(
    (opts) =>
      api(`/tasks/${id}`).then(
        (t) => {
          setTask(t);
          setNow(new Date());
        },
        (err) => {
          if (opts?.quiet !== true) setLoadError(err.status === 404 ? 'This task no longer exists.' : err.message);
        },
      ),
    [id],
  );

  useEffect(() => {
    load();
  }, [load]);
  useLiveReload(load);

  // Runs an action, then reloads the task so status and history stay accurate.
  async function run(action, failure) {
    setBusy(true);
    setError(null);
    try {
      await action();
      await load();
      return true;
    } catch (err) {
      setError(`${failure}: ${err.message}`);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const setActive = (active) =>
    run(() => api(`/tasks/${id}`, { method: 'PATCH', body: { active } }), `Couldn't ${active ? 'resume' : 'pause'} reminders`);

  async function complete() {
    playClick();
    const el = completeButton.current;
    if (await run(() => api(`/tasks/${id}/complete`, { method: 'POST' }), "Couldn't complete the task")) confettiFrom(el);
  }

  const undo = (completionId) =>
    run(() => api(`/tasks/${id}/completions/${completionId}`, { method: 'DELETE' }), "Couldn't undo the completion");

  function startEdit(next) {
    const start = editForm(task, next);
    setEditStart(start);
    setForm(start);
    setError(null);
    window.scrollTo(0, 0);
  }

  function stopEdit() {
    setEditStart(null);
    setForm(null);
    setError(null);
  }

  // PATCH only the fields that changed, so e.g. renaming doesn't reset a reminder
  // the reminder job has moved on since the form opened.
  async function saveEdit(e) {
    e.preventDefault();
    const body = {};
    const name = form.name.trim();
    if (name !== task.name) body.name = name;
    const message = form.message.trim() || null;
    if (message !== (task.message ?? null)) body.message = message;
    if (form.remind !== editStart.remind || (form.remind && form.when !== editStart.when)) {
      const when = parseLocalValue(form.when);
      if (form.remind && when <= new Date()) {
        setError('Pick a reminder time in the future.');
        return;
      }
      body.next_reminder_at = form.remind ? when.toISOString() : null;
    }
    const interval = formInterval(form);
    if (interval !== undefined && interval !== formInterval(editStart)) body.reminder_interval = interval;

    if (!Object.keys(body).length) return stopEdit();
    if (await run(() => api(`/tasks/${id}`, { method: 'PATCH', body }), "Couldn't save the task")) stopEdit();
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api(`/tasks/${id}`, { method: 'DELETE' });
      navigate('/tasks', { replace: true });
    } catch (err) {
      setError(`Couldn't delete the task: ${err.message}`);
      setBusy(false);
    }
  }

  const back = <Link className="back" to="/tasks">← All tasks</Link>;

  if (loadError || !task) {
    return (
      <main className="page">
        {back}
        {loadError ? (
          <div className="error" role="alert" style={{ marginTop: 40 }}>{loadError}</div>
        ) : (
          <p className="hint center" style={{ marginTop: 40 }}>Loading…</p>
        )}
      </main>
    );
  }

  if (form) {
    return (
      <main className="page">
        {back}
        <p className="eyebrow">Edit task</p>
        <h1>{task.name}</h1>
        <p className="muted">Any NFC tag set up for this task keeps working.</p>
        <form onSubmit={saveEdit}>
          {/* A reminder can be changed but not removed here: Pause reminders does that. */}
          <TaskFields
            form={form}
            setForm={setForm}
            interval={task.reminder_interval}
            whenLabel="Next reminder"
            lockReminder={editStart.remind}
          />
          {error && <div className="error" role="alert">{error}</div>}
          <button className="btn" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
          <button className="btn light" type="button" disabled={busy} onClick={stopEdit}>Cancel</button>
        </form>
      </main>
    );
  }

  const latest = task.recent_completions[0];
  const t = classify({ ...task, last_completion_id: latest?.id, last_completed_at: latest?.completed_at }, now);
  const repeating = Boolean(task.reminder_interval);
  // Which reminder the task's status is about, in words.
  const targetLabel = t.target && (sameDay(t.target, now) ? 'today’s reminder' : `the ${fmtWhen(t.target, now)} reminder`);

  let reminder;
  if (!task.active) reminder = 'Paused';
  else if (!t.next) reminder = 'None';
  else {
    reminder = fmtWhen(t.next, now);
    // A completion only silences the reminder it counts for.
    if (t.done && t.target?.getTime() === t.next.getTime()) reminder += ' · won’t be sent, already done';
    else if (task.skip) reminder += ' · skipping';
  }

  return (
    <main className="page">
      <PullToRefresh onRefresh={load} />
      {back}
      <p className="eyebrow">{task.active ? 'Task' : 'Paused task'}</p>
      <h1>{task.name}</h1>
      {task.message && <p className="muted">{task.message}</p>}

      <div className="card">
        {t.done ? (
          <>
            <strong>✓ Completed {fmtWhen(t.completed, now)}</strong>
            <p className="hint">{repeating && targetLabel ? `Counts for ${targetLabel}.` : 'This task is done.'}</p>
            <button className="btn light" style={{ marginBottom: 0 }} disabled={busy} onClick={() => undo(latest.id)}>
              Undo completion
            </button>
          </>
        ) : (
          <>
            <strong>Not done yet</strong>
            <p className="hint">
              {[
                repeating && targetLabel && `Completing it now counts for ${targetLabel}.`,
                t.completed && `Last completed ${fmtWhen(t.completed, now)}.`,
              ]
                .filter(Boolean)
                .join(' ')}
            </p>
            <button ref={completeButton} className="btn" style={{ marginBottom: 0 }} disabled={busy} onClick={complete}>
              Mark as completed
            </button>
          </>
        )}
      </div>

      <dl className="details">
        <div><dt>Repeats</dt><dd>{intervalLabel(task.reminder_interval)}</dd></div>
        <div><dt>Next reminder</dt><dd>{reminder}</dd></div>
        <div>
          <dt>NFC tag</dt>
          <dd>
            {task.tag_linked_at ? 'Linked' : 'Not linked'} ·{' '}
            <Link className="link-button" to={`/connect-tag?task=${task.id}`}>
              {task.tag_linked_at ? 'New key' : 'Connect'}
            </Link>
          </dd>
        </div>
      </dl>
      <button className="btn light" disabled={busy} onClick={() => startEdit(t.next)}>Edit task</button>

      {error && <div className="error" role="alert">{error}</div>}

      <h2>Reminders</h2>
      {task.active ? (
        <>
          <p className="hint">Pausing stops reminders until you resume them. You can still complete the task.</p>
          <button className="btn light" disabled={busy} onClick={() => setActive(false)}>Pause reminders</button>
        </>
      ) : (
        <>
          <p className="hint">
            Reminders are paused. Resuming picks up at the next scheduled time; reminders missed while paused
            aren't sent.
          </p>
          <button className="btn" disabled={busy} onClick={() => setActive(true)}>Resume reminders</button>
        </>
      )}

      <h2>Recent completions</h2>
      {task.recent_completions.length === 0 ? (
        <p className="hint">Not completed yet.</p>
      ) : (
        <>
          <p className="hint">Undo removes a completion, e.g. a mis-tap or a tag scanned by accident.</p>
          <dl className="details">
            {task.recent_completions.slice(0, 5).map((c) => (
              <div key={c.id}>
                <dt>{fmtWhen(new Date(c.completed_at), now)}</dt>
                <dd>
                  {c.source === 'nfc' ? 'NFC tag' : 'In app'} ·{' '}
                  <button
                    className="link-button"
                    disabled={busy}
                    aria-label={`Undo completion from ${fmtWhen(new Date(c.completed_at), now)}`}
                    onClick={() => undo(c.id)}
                  >
                    Undo
                  </button>
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}

      <hr className="rule" />
      {confirmDelete ? (
        <div className="card">
          <strong>Delete “{task.name}”?</strong>
          <p className="hint">
            This permanently deletes the task and its completion history, and any NFC tag set up for it stops
            working. To keep it, pause its reminders instead.
          </p>
          <button className="btn danger solid" disabled={busy} onClick={remove}>
            {busy ? 'Deleting…' : 'Delete task'}
          </button>
          <button className="btn text" style={{ margin: 0 }} disabled={busy} onClick={() => setConfirmDelete(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <button className="btn danger" onClick={() => setConfirmDelete(true)}>Delete task</button>
      )}
    </main>
  );
}
