// Tasks dashboard, backed by GET /tasks and POST /tasks/:id/complete.
//
// How the wireframe maps onto the task model:
//   "today's tasks"  active tasks whose reminder slot falls today (the upcoming
//                    one, or for repeating tasks the one that already fired),
//                    plus any completed today
//   completed        last_completed_at is today (there's no un-complete endpoint,
//                    so a completed task's checkbox is locked)
//   tag linked       the task's scan key has been used at least once
//   chip             the repeat interval (Daily, Weekly, One-off…)
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider.jsx';
import { api } from '../lib/api.js';
import { AddTaskDialog, ConnectTagDialog } from './TaskDialogs.jsx';
import './HomePage.css';

const PREVIEW_COUNT = 5;
const UNIT_MS = { milliseconds: 1, seconds: 1e3, minutes: 6e4, hours: 36e5, days: 864e5, months: 30 * 864e5, years: 365 * 864e5 };

// reminder_interval arrives as node-postgres's interval object, e.g. {"days": 7}.
function intervalMs(iv) {
  if (!iv) return null;
  return Object.entries(iv).reduce((sum, [k, v]) => sum + (UNIT_MS[k] ?? 0) * v, 0) || null;
}

function intervalLabel(iv) {
  if (!iv) return 'One-off';
  const parts = Object.entries(iv).filter(([k, v]) => v && k !== 'milliseconds');
  if (parts.length === 1) {
    const [unit, n] = parts[0];
    const named = { days: ['Daily', 'Every day'], hours: ['Hourly'], months: ['Monthly'], years: ['Yearly'] }[unit];
    if (n === 1 && named) return named[0];
    if (unit === 'days' && n === 7) return 'Weekly';
    return `Every ${n} ${n === 1 ? unit.slice(0, -1) : unit}`;
  }
  return 'Repeats';
}

const sameDay = (a, b) => a.toDateString() === b.toDateString();
const fmtTime = (d) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const fmtShort = (d, now) =>
  sameDay(d, now) ? fmtTime(d).replace(/ [AP]M$/, '') : d.toLocaleDateString('en-US', { weekday: 'short' });

// Adds the fields the page works from: slot (today's reminder time), doneToday.
function decorate(task, now) {
  const next = task.next_reminder_at ? new Date(task.next_reminder_at) : null;
  const ms = intervalMs(task.reminder_interval);
  const prev = next && ms ? new Date(next.getTime() - ms) : null;
  const completed = task.last_completed_at ? new Date(task.last_completed_at) : null;
  const slot = next && sameDay(next, now) ? next : prev && sameDay(prev, now) ? prev : null;
  return {
    ...task,
    next,
    slot,
    completed,
    doneToday: Boolean(completed && sameDay(completed, now)),
    tagLinked: Boolean(task.scan_key_last_used_at),
  };
}

function TaskRow({ task, now, busy, onComplete, onConnectTag }) {
  const done = task.doneToday;
  const upcoming = task.next && task.next > now && sameDay(task.next, now);
  return (
    <article className={`task${done ? ' completed' : ''}`}>
      <button
        className="check"
        role="checkbox"
        aria-checked={done}
        aria-label={done ? `${task.name} is done` : `Mark ${task.name} complete`}
        disabled={done || busy}
        onClick={() => onComplete(task.id)}
      />
      <div>
        <p className="task-title">{task.name}</p>
        {task.message && <p className="task-sub">{task.message}</p>}
        <div className="task-meta">
          <span className="tag">{intervalLabel(task.reminder_interval)}</span>
          {!done && upcoming && (
            <span className="reminder">{task.skip ? '◷ Next reminder skipped' : `◷ Reminder at ${fmtTime(task.next)}`}</span>
          )}
        </div>
      </div>
      <div className="task-right">
        <span className="time">
          {done ? `Completed ${fmtTime(task.completed)}` : task.slot ? fmtTime(task.slot) : '—'}
        </span>
        {task.tagLinked ? (
          <span className="nfc connected"><span className="nfc-mark">⌁</span> Tag linked</span>
        ) : (
          <button className="nfc missing" onClick={() => onConnectTag(task.id)}>
            <span className="nfc-mark">⌁</span> Link a tag
          </button>
        )}
      </div>
    </article>
  );
}

export default function HomePage() {
  const { profile, signOut } = useAuth();
  const [rawTasks, setRawTasks] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [filter, setFilter] = useState('all');
  const [showAll, setShowAll] = useState(false);
  const [now, setNow] = useState(() => new Date());
  // null, { kind: 'add' } or { kind: 'tag', taskId }
  const [dialog, setDialog] = useState(null);

  const load = useCallback(
    () =>
      api('/tasks').then(
        (rows) => {
          setRawTasks(rows);
          setNow(new Date());
          setLoadError(null);
        },
        (err) => setLoadError(err.message),
      ),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  async function complete(id) {
    setBusyId(id);
    setActionError(null);
    try {
      const event = await api(`/tasks/${id}/complete`, { method: 'POST' });
      setRawTasks((ts) => ts.map((t) => (t.id === id ? { ...t, last_completed_at: event.completed_at } : t)));
      setNow(new Date());
    } catch (err) {
      setActionError(`Couldn't complete that task: ${err.message}`);
    } finally {
      setBusyId(null);
    }
  }

  const all = (rawTasks ?? []).map((t) => decorate(t, now));
  const today = all
    .filter((t) => t.doneToday || (t.active && t.slot))
    .sort((a, b) => (a.slot ?? a.completed) - (b.slot ?? b.completed));

  const total = today.length;
  const done = today.filter((t) => t.doneToday).length;
  const todo = total - done;
  const pct = total ? Math.round((done / total) * 100) : 0;

  const filtered = today.filter((t) => (filter === 'todo' ? !t.doneToday : filter === 'done' ? t.doneToday : true));
  const visible = showAll ? filtered : filtered.slice(0, PREVIEW_COUNT);
  const comingUp = all
    .filter((t) => t.active && !t.skip && t.next && t.next > now)
    .sort((a, b) => a.next - b.next)
    .slice(0, 3);
  const untagged = today.filter((t) => !t.doneToday && !t.tagLinked).length;

  const dateLabel = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const initials = `${profile.first_name?.[0] ?? ''}${profile.last_name?.[0] ?? ''}`.toUpperCase();

  const filters = [
    { key: 'all', label: 'All', n: total },
    { key: 'todo', label: 'To do', n: todo },
    { key: 'done', label: 'Completed', n: done },
  ];

  let listBody;
  if (loadError) {
    listBody = (
      <p className="empty-list">
        Couldn't load your tasks: {loadError} <button className="logout" onClick={load}>Try again</button>
      </p>
    );
  } else if (rawTasks === null) {
    listBody = <p className="empty-list">Loading tasks…</p>;
  } else if (visible.length === 0) {
    listBody = <p className="empty-list">{total === 0 ? 'Nothing scheduled for today.' : 'Nothing here.'}</p>;
  } else {
    listBody = visible.map((t) => <TaskRow key={t.id} task={t} now={now} busy={busyId === t.id} onComplete={complete} onConnectTag={(id) => setDialog({ kind: 'tag', taskId: id })} />);
  }

  return (
    <div className="dm">
      <div className="app">
        <aside>
          <div className="brand"><span className="brand-mark">d</span> daymark</div>
          <div className="section-label">Workspace</div>
          <nav className="nav">
            <a className="active" href="/"><span className="nav-icon">✓</span>My tasks</a>
          </nav>
          <div className="side-spacer" />
          <div className="side-card">
            <strong>Use an NFC tag</strong>
            <p>Tap a linked tag to mark a task complete.</p>
            <button onClick={() => setDialog({ kind: 'tag' })}>Connect a tag</button>
          </div>
          <div className="profile">
            <div className="avatar">{initials}</div>
            <div>
              <strong>{profile.first_name} {profile.last_name}</strong>
              <small>@{profile.username}</small>
            </div>
          </div>
        </aside>

        <main>
          <header className="topbar">
            <div className="mobile-brand"><span className="brand-mark">d</span> daymark</div>
            <div className="date-label">{dateLabel}</div>
            <div className="top-actions">
              <button className="icon-button" onClick={signOut}>Log out</button>
              <button className="add-button" onClick={() => setDialog({ kind: 'add' })}>
                <span>＋</span><span className="add-label">Add task</span>
              </button>
            </div>
          </header>

          <section>
            <h1>Hi {profile.first_name}</h1>
            <p className="subtitle">{total} {total === 1 ? 'task' : 'tasks'} scheduled · {done} complete</p>
          </section>

          <section className="stats" aria-label="Today's task overview">
            <article className="stat">
              <div><span className="stat-label">Due today</span><strong>{total}</strong><span className="stat-note">tasks</span></div>
              <div className="stat-icon s-purple">◷</div>
            </article>
            <article className="stat">
              <div><span className="stat-label">Completed today</span><strong>{done}</strong><span className="stat-note">of {total} tasks</span></div>
              <div className="stat-icon s-green">✓</div>
            </article>
            <article className="stat">
              <div><span className="stat-label">Still to do</span><strong>{todo}</strong><span className="stat-note">today</span></div>
              <div className="stat-icon s-amber">↗</div>
            </article>
          </section>

          <div className="content-grid">
            <section className="panel" aria-label="Today's tasks">
              <div className="panel-head">
                <div><h2>Tasks for today</h2><p>{dateLabel}</p></div>
              </div>
              <div className="filters">
                {filters.map((f) => (
                  <button key={f.key} className={`filter${filter === f.key ? ' selected' : ''}`} onClick={() => setFilter(f.key)}>
                    {f.label} <span className="count">{f.n}</span>
                  </button>
                ))}
              </div>
              {actionError && <p className="empty-list action-error">{actionError}</p>}
              {listBody}
              {filtered.length > PREVIEW_COUNT && (
                <button className="show-all" onClick={() => setShowAll((s) => !s)}>
                  {showAll ? 'Show fewer' : `View all ${filtered.length} tasks  →`}
                </button>
              )}
            </section>

            <div className="right-col">
              <section className="panel progress-panel">
                <div className="progress-top"><h2>Daily progress</h2><span>Today</span></div>
                <div className="progress-value">
                  <strong>{done} <small>/ {total}</small></strong>
                  <small>{pct}% complete</small>
                </div>
                <div className="bar"><span style={{ width: `${pct}%` }} /></div>
                <p className="progress-foot">{todo} {todo === 1 ? 'task' : 'tasks'} remaining</p>
              </section>

              <section className="panel next-up">
                <div className="panel-head"><div><h2>Coming up</h2><p>Your next reminders</p></div></div>
                {rawTasks !== null && comingUp.length === 0 && <p className="empty-list">No reminders scheduled.</p>}
                {comingUp.map((t) => (
                  <div className="next-item" key={t.id}>
                    <span className="timeline-dot" />
                    <span className="next-time">{fmtShort(t.next, now)}</span>
                    <span className="next-copy">
                      <strong>{t.name}</strong>
                      <small>{intervalLabel(t.reminder_interval)} · {t.tagLinked ? 'Tag linked' : 'No tag linked'}</small>
                    </span>
                  </div>
                ))}
              </section>

              {untagged > 0 && (
                <section className="empty-nfc">
                  <strong><span>NFC</span> {untagged} {untagged === 1 ? 'task has' : 'tasks have'} no linked tag</strong>
                  <p>Link a tag if you want to complete {untagged === 1 ? 'it' : 'them'} with a tap.</p>
                </section>
              )}
            </div>
          </div>
        </main>
      </div>
      {dialog?.kind === 'add' && (
        <AddTaskDialog
          onClose={() => setDialog(null)}
          onCreated={({ scan_key: _scanKey, ...task }) => setRawTasks((ts) => [...(ts ?? []), task])}
        />
      )}
      {dialog?.kind === 'tag' && (
        <ConnectTagDialog
          tasks={(rawTasks ?? []).filter((t) => t.active)}
          initialTaskId={dialog.taskId}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
