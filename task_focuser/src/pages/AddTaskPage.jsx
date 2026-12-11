// Add a task, then show its scan key and tag setup (POST /tasks returns the key once).
// Duplicating a task opens this page with the form filled in from it
// (location.state.duplicate: { from, interval, form }, see TaskDetailPage).
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import ScanKeySetup from '../components/ScanKeySetup.jsx';
import PhoneSetupBanner from '../components/PhoneSetupBanner.jsx';
import TaskFields from '../components/TaskFields.jsx';
import { formInterval, nextHourLocal } from '../lib/taskForm.js';

export default function AddTaskPage() {
  const navigate = useNavigate();
  const duplicate = useLocation().state?.duplicate;
  const [form, setForm] = useState(
    () =>
      duplicate?.form ?? {
        name: '',
        message: '',
        remind: true,
        when: nextHourLocal(),
        repeat: '1 day',
        days: 2,
      },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [created, setCreated] = useState(null);

  // Cancel goes back to the task being copied, or to Today.
  const cancelTo = duplicate ? `/tasks/${duplicate.from}` : '/';
  const cancel = () => navigate(cancelTo);
  // Once the task exists, finish on its details page. Replace the form in the
  // history so Back doesn't return to an empty Add task form.
  const goToTask = () => navigate(`/tasks/${created.id}`, { replace: true });

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const task = await api('/tasks', {
        method: 'POST',
        body: {
          name: form.name.trim(),
          message: form.message.trim() || null,
          next_reminder_at: form.remind ? new Date(form.when).toISOString() : null,
          reminder_interval: formInterval(form),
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
      <Link className="back" to={cancelTo}>{duplicate ? '← Back to task' : '← Back to Today'}</Link>
      <p className="eyebrow">New reminder</p>
      <h1>{duplicate ? 'Duplicate task' : 'Add a task'}</h1>
      <p className="muted">
        {duplicate
          ? 'A copy of the task, ready to change. The original stays as it is.'
          : 'We’ll only remind you if it’s still incomplete.'}
      </p>
      <PhoneSetupBanner />
      <form onSubmit={onSubmit}>
        <TaskFields form={form} setForm={setForm} interval={duplicate?.interval} />
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn" type="submit" disabled={busy}>{busy ? 'Adding…' : 'Add task'}</button>
        <button className="btn light" type="button" onClick={cancel}>Cancel</button>
      </form>
    </main>
  );
}
