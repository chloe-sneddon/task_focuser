// Today: progress, then today's tasks in Overdue / To do / Completed sections
// (see classify in lib/tasks.js). Backed by GET /tasks, POST /tasks/:id/complete
// and, to undo a completion, DELETE /tasks/:id/completions/:eventId.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider.jsx';
import { api } from '../lib/api.js';
import { confettiFrom } from '../lib/confetti.js';
import { playClick } from '../lib/clickSound.js';
import { classify, fmtTime, fmtWhen, initials, intervalLabel, sameDay } from '../lib/tasks.js';
import BottomNav from '../components/BottomNav.jsx';

const SECTIONS = [
  { key: 'overdue', title: 'Overdue' },
  { key: 'todo', title: 'To do' },
  { key: 'completed', title: 'Completed' },
];

function TaskRow({ task, now, busy, onComplete, onUndo }) {
  const done = task.section === 'completed';

  let when;
  if (done) when = `Completed ${sameDay(task.completed, now) ? fmtTime(task.completed) : fmtWhen(task.completed, now)}`;
  else if (task.section === 'overdue') when = `Due ${sameDay(task.dueAt, now) ? fmtTime(task.dueAt) : fmtWhen(task.dueAt, now)}`;
  else if (!task.dueAt) when = 'No reminder';
  else when = task.skip ? `Reminder skipped · ${fmtTime(task.dueAt)}` : `Reminder at ${fmtTime(task.dueAt)}`;

  return (
    <article className={`task ${task.section}`}>
      <button
        className={`check${done ? ' done' : ''}`}
        role="checkbox"
        aria-checked={done}
        aria-label={done ? `${task.name} is done. Undo` : `Mark ${task.name} complete`}
        disabled={busy}
        onClick={(e) => (done ? onUndo(task) : onComplete(task.id, e.currentTarget))}
      >
        {done && '✓'}
      </button>
      <div className="taskmain">
        <p className="taskname">
          <Link className="plain-link" to={`/tasks/${task.id}`}>{task.name}</Link>
        </p>
        <div className="meta">
          {intervalLabel(task.reminder_interval)} · <span className="when">{when}</span>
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

  // Keep sections current while the page stays open: upcoming reminders turn
  // overdue as their time passes, and everything resets at midnight. When the
  // app comes back to the foreground, reload in case a tag was tapped meanwhile.
  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), 30_000);
    const onVisible = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(tick);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  async function complete(id, checkboxEl) {
    playClick();
    setBusyId(id);
    setActionError(null);
    try {
      const event = await api(`/tasks/${id}/complete`, { method: 'POST' });
      setRawTasks((ts) =>
        ts.map((t) => (t.id === id ? { ...t, last_completion_id: event.id, last_completed_at: event.completed_at } : t)),
      );
      setNow(new Date());
      confettiFrom(checkboxEl);
    } catch (err) {
      setActionError(`Couldn't complete that task: ${err.message}`);
    } finally {
      setBusyId(null);
    }
  }

  async function undo(task) {
    setBusyId(task.id);
    setActionError(null);
    try {
      await api(`/tasks/${task.id}/completions/${task.last_completion_id}`, { method: 'DELETE' });
      // Reload rather than clear last_completed_at: the task may have an earlier completion.
      await load();
    } catch (err) {
      setActionError(`Couldn't undo that task: ${err.message}`);
    } finally {
      setBusyId(null);
    }
  }

  const today = (rawTasks ?? []).map((t) => classify(t, now)).filter((t) => t.section);
  const bySection = Object.fromEntries(
    SECTIONS.map(({ key }) => [
      key,
      today
        .filter((t) => t.section === key)
        // Completed in the order they were done; otherwise by reminder time, with
        // no-reminder tasks last.
        .sort((a, b) => (key === 'completed' ? a.completed - b.completed : (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity))),
    ]),
  );

  const total = today.length;
  const done = bySection.completed.length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  const filters = [
    { key: 'all', label: 'All', n: total },
    { key: 'todo', label: 'To do', n: total - done },
    { key: 'done', label: 'Completed', n: done },
  ];
  const shown = SECTIONS.filter(
    ({ key }) =>
      bySection[key].length > 0 &&
      (filter === 'all' || (filter === 'todo' ? key !== 'completed' : key === 'completed')),
  );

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
        <p className="hint">Tasks due today and tasks without a reminder appear here. Add one to get started.</p>
      </div>
    );
  } else if (shown.length === 0) {
    list = (
      <div className="card">
        <p className="hint" style={{ margin: 0 }}>
          {filter === 'done' ? 'Nothing completed yet today.' : 'All done for today. Nice work!'}
        </p>
      </div>
    );
  } else {
    list = shown.map(({ key, title }) => (
      <section key={key} aria-label={title}>
        <p className={`section-title ${key}`}>{title} · {bySection[key].length}</p>
        {bySection[key].map((t) => (
          <TaskRow key={t.id} task={t} now={now} busy={busyId === t.id} onComplete={complete} onUndo={undo} />
        ))}
      </section>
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
