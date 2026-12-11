// Helpers for turning GET /tasks rows into what the Today page shows.
//
// "Done" uses calendar days (in the device's timezone), matching the reminder job:
//   repeating task  a completion counts for the reminder on the day it was done,
//                   or, if that day has no reminder, for the next reminder. So
//                   the task is done for a reminder if it was completed after
//                   the previous reminder's day, up to and including its own day.
//   one-off task, or no reminder set: done once it has been completed at all
//
// Today's sections:
//   overdue    a reminder went off today and the task isn't done (one-off tasks
//              stay overdue until done, whichever day the reminder was). A
//              repeating task with no reminder today stays overdue if it missed
//              its last reminder, until it's completed or its next reminder day.
//              Only when no reminder was skipped in between (pausing or moving
//              the time can skip some): an old miss from before a pause doesn't
//              come back.
//   todo       its reminder is later today, or it has no reminder at all; and
//              it isn't done
//   completed  done for today's reminder (even if completed on an earlier day),
//              or completed today. Tasks without a reminder drop off Today
//              after that day.

// reminder_interval arrives as node-postgres's interval object, e.g. {"days": 7}.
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

export const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

// Local "YYYY-MM-DDTHH:mm" strings (the datetime-local format), used by the
// date picker and the Add task form.
const pad = (n) => String(n).padStart(2, '0');
export function toLocalValue(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function parseLocalValue(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v ?? '');
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
}

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

// d moved by an interval ({days: 7}, {months: 1}...) in local wall-clock time,
// like the reminder job does. sign = -1 steps back.
function shift(d, iv, sign) {
  const r = new Date(d);
  const n = (unit) => sign * (iv[unit] ?? 0);
  r.setFullYear(r.getFullYear() + n('years'), r.getMonth() + n('months'), r.getDate() + n('days'));
  r.setHours(r.getHours() + n('hours'), r.getMinutes() + n('minutes'), r.getSeconds() + n('seconds'));
  return r;
}

// Adds the fields the Today and task pages work from:
//   target     the reminder a completion now counts for: today's (earlier or
//              later), otherwise the next one. For one-off tasks, its reminder.
//   done       done for target (one-off: ever completed)
//   doneToday  completed today
//   section    'overdue', 'todo', 'completed', or null when it isn't on Today
//   dueAt      the reminder time shown on Today (null without a reminder)
// plus next and completed (Dates).
export function classify(task, now) {
  let next = task.next_reminder_at ? new Date(task.next_reminder_at) : null;
  let last = task.last_reminder_at ? new Date(task.last_reminder_at) : null;
  const completed = task.last_completed_at ? new Date(task.last_completed_at) : null;
  const iv = task.reminder_interval;
  const noReminder = !next && !last;
  const repeating = Boolean(iv) && !noReminder;
  const doneToday = Boolean(completed && sameDay(completed, now));

  // If the reminder job hasn't caught up yet (it runs periodically, and not at
  // all in local dev), next_reminder_at can be in the past. Work from the slots
  // the job would leave: the latest one that has passed, and the one after it.
  if (repeating && next && next <= now) {
    let slot = next;
    for (let i = 0; i < 10_000; i++) {
      const after = shift(slot, iv, 1);
      if (after > now || after <= slot) break;
      slot = after;
    }
    last = slot;
    next = shift(slot, iv, 1);
  }

  let target;
  let done;
  if (repeating) {
    let prev;
    if (next && sameDay(next, now)) [target, prev] = [next, last];
    else if (last && sameDay(last, now)) [target, prev] = [last, shift(last, iv, -1)];
    else [target, prev] = [next, last];
    done = Boolean(
      completed &&
        (!target || startOfDay(completed) <= startOfDay(target)) &&
        (!prev || startOfDay(completed) > startOfDay(prev)),
    );
  } else {
    target = next ?? last;
    done = Boolean(completed);
  }
  const targetToday = Boolean(target && sameDay(target, now));

  let section = null;
  let dueAt = null;
  if (doneToday || (done && targetToday)) {
    section = 'completed';
    dueAt = target;
  } else if (task.active && !done) {
    if (repeating) {
      if (targetToday) {
        section = target <= now ? 'overdue' : 'todo';
        dueAt = target;
      } else if (last && next && sameDay(shift(last, iv, 1), next)) {
        // No reminder today: overdue if the last one was missed, i.e. not completed
        // after the day of the reminder before it (any later completion counts
        // for the last reminder or the next one).
        const prevDay = startOfDay(shift(last, iv, -1));
        if (!completed || startOfDay(completed) <= prevDay) [section, dueAt] = ['overdue', last];
      }
    } else if (noReminder) {
      section = 'todo';
    } else {
      // A reminder that's due but the reminder job hasn't handled yet still counts.
      // A future next (e.g. rescheduled after the old one went off) replaces last.
      const passed = next ? (next <= now ? next : null) : last;
      if (passed) [section, dueAt] = ['overdue', passed];
      else if (sameDay(next, now)) [section, dueAt] = ['todo', next];
    }
  }

  return {
    ...task,
    next,
    completed,
    target,
    done,
    doneToday,
    section,
    dueAt,
  };
}

// An archived task, or a one-off task that has been completed. Either way it's
// finished: it moves off All tasks (archived ones off Today too) and onto the
// Past tasks page (reached from Account).
export const isPast = (task) =>
  Boolean(task.archived_at) || (!task.reminder_interval && Boolean(task.last_completed_at));

export function initials(profile) {
  return `${profile.first_name?.[0] ?? ''}${profile.last_name?.[0] ?? ''}`.toUpperCase();
}

// "Today · 6:00 PM", "Tomorrow · 6:00 PM" or "Wed, Dec 10 · 6:00 PM".
export function fmtWhen(d, now = new Date()) {
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const day = sameDay(d, now)
    ? 'Today'
    : sameDay(d, tomorrow)
      ? 'Tomorrow'
      : d.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          ...(d.getFullYear() !== now.getFullYear() && { year: 'numeric' }),
        });
  return `${day} · ${fmtTime(d)}`;
}
