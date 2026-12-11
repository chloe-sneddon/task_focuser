// Archived tasks and finished one-off tasks (see isPast in lib/tasks.js), most
// recently archived or completed first. Reached from the Account page.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useLiveReload } from '../lib/useLiveReload.js';
import PullToRefresh from '../components/PullToRefresh.jsx';
import { isPast } from '../lib/tasks.js';
import BottomNav from '../components/BottomNav.jsx';
import { TaskCard } from './TasksPage.jsx';

export default function PastTasksPage() {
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

  const endedAt = (t) => new Date(t.archived_at ?? t.last_completed_at);
  const past = (tasks ?? []).filter(isPast).sort((a, b) => endedAt(b) - endedAt(a));

  let body;
  if (error) {
    body = <div className="error" role="alert">Couldn't load your tasks: {error}</div>;
  } else if (tasks === null) {
    body = <p className="hint center" style={{ margin: '28px 0' }}>Loading tasks…</p>;
  } else if (past.length === 0) {
    body = (
      <div className="card">
        <strong>No past tasks yet</strong>
        <p className="hint">Archived tasks, and one-time tasks you’ve completed, show up here.</p>
      </div>
    );
  } else {
    body = past.map((t) => <TaskCard key={t.id} task={t} from="past" />);
  }

  return (
    <main className="page with-nav">
      <PullToRefresh onRefresh={load} />
      <Link className="back" to="/account">← Account</Link>
      <h1>Past tasks</h1>
      {body}
      <BottomNav />
    </main>
  );
}
