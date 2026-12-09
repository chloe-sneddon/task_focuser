// Helpers for turning GET /tasks rows into what the Today page shows.
//
// How the wireframe maps onto the task model:
//   "today's tasks"  active tasks whose reminder slot falls today (the upcoming
//                    one, or for repeating tasks the one that already fired),
//                    plus any completed today
//   completed        last_completed_at is today (there's no un-complete endpoint,
//                    so a completed task's checkbox is locked)
//   tag linked       the task's scan key has been used at least once
const UNIT_MS = { milliseconds: 1, seconds: 1e3, minutes: 6e4, hours: 36e5, days: 864e5, months: 30 * 864e5, years: 365 * 864e5 };

// reminder_interval arrives as node-postgres's interval object, e.g. {"days": 7}.
function intervalMs(iv) {
  if (!iv) return null;
  return Object.entries(iv).reduce((sum, [k, v]) => sum + (UNIT_MS[k] ?? 0) * v, 0) || null;
}

export function intervalLabel(iv) {
  if (!iv) return 'One-off';
  const parts = Object.entries(iv).filter(([k, v]) => v && k !== 'milliseconds');
  if (parts.length === 1) {
    const [unit, n] = parts[0];
    const named = { days: 'Daily', hours: 'Hourly', months: 'Monthly', years: 'Yearly' }[unit];
    if (n === 1 && named) return named;
    if (unit === 'days' && n === 7) return 'Weekly';
    return `Every ${n} ${n === 1 ? unit.slice(0, -1) : unit}`;
  }
  return 'Repeats';
}

export const sameDay = (a, b) => a.toDateString() === b.toDateString();
export const fmtTime = (d) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

// Adds the fields the Today page works from: next, slot (today's reminder time),
// completed, doneToday, tagLinked.
export function decorate(task, now) {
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

export function initials(profile) {
  return `${profile.first_name?.[0] ?? ''}${profile.last_name?.[0] ?? ''}`.toUpperCase();
}
