// Today: progress, today's tasks with filters, completing a task, and tag status.
// Backed by GET /tasks and POST /tasks/:id/complete.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider.jsx';
import { api } from '../lib/api.js';
import { confettiFrom } from '../lib/confetti.js';
import { decorate, fmtTime, initials, intervalLabel, sameDay } from '../lib/tasks.js';
import BottomNav from '../components/BottomNav.jsx';

function TaskRow({ task, now, busy, onComplete }) {
  const done = task.doneToday;
  const upcoming = task.next && task.next > now && sameDay(task.next, now);

  let when;
  if (done) when = `Completed ${fmtTime(task.completed)}`;
  else if (upcoming) when = task.skip ? 'Next reminder skipped' : `Reminder at ${fmtTime(task.next)}`;
  else if (task.slot) when = `Due ${fmtTime(task.slot)}`;

  return (
    <article className={`task${done ? ' completed' : ''}`}>
      <button
        className={`check${done ? ' done' : ''}`}
        role="checkbox"
        aria-checked={done}
        aria-label={done ? `${task.name} is done` : `Mark ${task.name} complete`}
        disabled={done || busy}
        onClick={(e) => onComplete(task.id, e.currentTarget)}
      >
        {done && '✓'}
      </button>
      <div className="taskmain">
        <p className="taskname">{task.name}</p>
        <div className="meta">
          {intervalLabel(task.reminder_interval)}
          {when && ` · ${when}`}
        </div>
        {!task.tagLinked && !done && (
          <p className="hint">
            <Link className="link-button" to={`/connect-tag?task=${task.id}`}>Link a tag</Link>
          </p>
        )}
      </div>
      {task.tagLinked && <span className="tag">Tag linked</span>}
    </article>
  );
}

export default function TodayPage() {
  const { profile } = useAuth();
  const [rawTasks, setRawTasks] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [filter, setFilter] = useState('all');
  const [now, setNow] = useState(() => new Date());

  const load = useCallback(() => {
    return api('/tasks').then(
      (rows) => {
        setRawTasks(rows);
        setNow(new Date());
        setLoadError(null);
      },
      (err) => setLoadError(err.message),
    );
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function complete(id, checkboxEl) {
    setBusyId(id);
    setActionError(null);
    try {
      const event = await api(`/tasks/${id}/complete`, { method: 'POST' });
      setRawTasks((ts) => ts.map((t) => (t.id === id ? { ...t, last_completed_at: event.completed_at } : t)));
      setNow(new Date());
      confettiFrom(checkboxEl);
    } catch (err) {
      setActionError(`Couldn't complete that task: ${err.message}`);
    } finally {
      setBusyId(null);
    }
  }

  const today = (rawTasks ?? [])
    .map((t) => decorate(t, now))
    .filter((t) => t.doneToday || (t.active && t.slot))
    .sort((a, b) => (a.slot ?? a.completed) - (b.slot ?? b.completed));

  const total = today.length;
  const done = today.filter((t) => t.doneToday).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const filtered = today.filter((t) => (filter === 'todo' ? !t.doneToday : filter === 'done' ? t.doneToday : true));

  const filters = [
    { key: 'all', label: 'All', n: total },
    { key: 'todo', label: 'To do', n: total - done },
    { key: 'done', label: 'Completed', n: done },
  ];

  let list;
  if (loadError) {
    list = (
      <div className="error" role="alert">
        Couldn't load your tasks: {loadError}{' '}
        <button className="link-button" onClick={load}>Try again</button>
      </div>
    );
  } else if (rawTasks === null) {
    list = <p className="hint center" style={{ margin: '28px 0' }}>Loading tasks…</p>;
  } else if (total === 0) {
    list = (
      <div className="card">
        <strong>Nothing scheduled?</strong>
        <p className="hint">Tasks with a reminder today will appear here. Add one to get started.</p>
      </div>
    );
  } else if (filtered.length === 0) {
    list = (
      <div className="card">
        <p className="hint" style={{ margin: 0 }}>
          {filter === 'done' ? 'Nothing completed yet today.' : 'All done for today. Nice work!'}
        </p>
      </div>
    );
  } else {
    list = filtered.map((t) => (
      <TaskRow key={t.id} task={t} now={now} busy={busyId === t.id} onComplete={complete} />
    ));
  }

  return (
    <main className="page with-nav with-fab">
      <div className="top">
        <div className="brand">Task Focuser</div>
        <Link className="avatar" to="/account" aria-label="Account">{initials(profile)}</Link>
      </div>
      <p className="eyebrow">
        {now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
      </p>
      <h1>Today</h1>
      <p className="muted">
        {profile.first_name ? `Hi ${profile.first_name}. ` : ''}A little progress adds up.
      </p>

      <div className="top">
        <strong style={{ fontSize: 13 }}>{done} of {total} complete</strong>
        <span className="meta">{pct}%</span>
      </div>
      <div
        className="progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label="Today's progress"
      >
        <i style={{ width: `${pct}%` }} />
      </div>

      <div className="filters" role="group" aria-label="Filter tasks">
        {filters.map((f) => (
          <button
            key={f.key}
            className={`chip${filter === f.key ? ' active' : ''}`}
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
          >
            {f.label} · {f.n}
          </button>
        ))}
      </div>

      {actionError && <div className="error" role="alert">{actionError}</div>}
      {list}

      <Link className="fab" to="/tasks/new">＋ Add task</Link>
      <BottomNav />
    </main>
  );
}
