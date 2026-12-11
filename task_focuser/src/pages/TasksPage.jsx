// Every task, active and paused, each linking to its details page.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useLiveReload } from '../lib/useLiveReload.js';
import PullToRefresh from '../components/PullToRefresh.jsx';
import { fmtWhen, intervalLabel } from '../lib/tasks.js';
import BottomNav from '../components/BottomNav.jsx';

function TaskCard({ task }) {
  const next = task.next_reminder_at ? new Date(task.next_reminder_at) : null;
  let when;
  if (!task.active) when = 'Reminders paused';
  else if (next) when = `${task.skip ? 'Skipping' : 'Next'} ${fmtWhen(next)}`;
  else when = 'No reminder';

  return (
    <Link className={`task${task.active ? '' : ' paused'}`} to={`/tasks/${task.id}`}>
      <div className="taskmain">
        <p className="taskname">{task.name}</p>
        <div className="meta">{intervalLabel(task.reminder_interval)} · {when}</div>
      </div>
      {!task.active ? (
        <span className="tag muted-tag">Paused</span>
      ) : task.scan_key_last_used_at ? (
        <span className="tag">Tag linked</span>
      ) : (
        // Setup finished, but no scan has come in yet.
        task.tag_linked_at && <span className="tag muted-tag">Waiting for first scan</span>
      )}
      <span className="chevron" aria-hidden="true">›</span>
    </Link>
  );
}

export default function TasksPage() {
  const [tasks, setTasks] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(
    (opts) => api('/tasks').then(setTasks, (err) => opts?.quiet !== true && setError(err.message)),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);
  useLiveReload(load);

  const active = (tasks ?? []).filter((t) => t.active);
  const paused = (tasks ?? []).filter((t) => !t.active);

  let body;
  if (error) {
    body = <div className="error" role="alert">Couldn't load your tasks: {error}</div>;
  } else if (tasks === null) {
    body = <p className="hint center" style={{ margin: '28px 0' }}>Loading tasks…</p>;
  } else if (tasks.length === 0) {
    body = (
      <div className="card">
        <strong>No tasks yet</strong>
        <p className="hint">Add a task to get reminders and connect an NFC tag.</p>
      </div>
    );
  } else {
    body = (
      <>
        {active.length > 0 && <p className="section-title">Active · {active.length}</p>}
        {active.map((t) => <TaskCard key={t.id} task={t} />)}
        {paused.length > 0 && <p className="section-title">Paused · {paused.length}</p>}
        {paused.map((t) => <TaskCard key={t.id} task={t} />)}
      </>
    );
  }

  return (
    <main className="page with-nav with-fab">
      <PullToRefresh onRefresh={load} />
      <div className="brand">Task Focuser</div>
      <p className="eyebrow">Everything you track</p>
      <h1>All tasks</h1>
      <p className="muted">Tap a task to pause its reminders or delete it.</p>
      {body}
      <Link className="fab" to="/tasks/new">＋ Add task</Link>
      <BottomNav />
    </main>
  );
}
