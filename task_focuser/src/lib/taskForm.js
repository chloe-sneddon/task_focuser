// Helpers for the task form (components/TaskFields.jsx): its repeat values and
// default reminder time.
import { toLocalValue } from './tasks.js';

// Default reminder: the next whole hour.
export function nextHourLocal() {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return toLocalValue(d);
}

// The reminder_interval to send for the form: null for none, undefined for 'keep'
// (or, in a duplicate, the copied task's interval as text, e.g. "2 hours").
// Without a reminder there's nothing to repeat either.
export function formInterval(form) {
  if (!form.remind) return null;
  if (form.repeat === 'keep') return form.keepInterval;
  if (form.repeat === 'custom') return `${Number(form.days)} days`;
  return form.repeat || null;
}

// A reminder_interval from the API ({hours: 2}...) as Postgres interval text.
const intervalText = (iv) =>
  Object.entries(iv)
    .filter(([, v]) => v)
    .map(([unit, n]) => `${n} ${unit}`)
    .join(' ');

// The Add task form's starting values for a copy of task. next is its upcoming
// reminder, if any (see classify). A task whose reminder has already gone off
// gets one at the next whole hour instead.
export function duplicateForm(task, next) {
  const hadReminder = Boolean(task.next_reminder_at || task.last_reminder_at);
  const fields = repeatFields(hadReminder ? task.reminder_interval : null);
  return {
    name: task.name,
    message: task.message ?? '',
    remind: hadReminder,
    when: next && next > new Date() ? toLocalValue(next) : nextHourLocal(),
    ...fields,
    ...(fields.repeat === 'keep' && { keepInterval: intervalText(task.reminder_interval) }),
  };
}

// The form's repeat fields for a reminder_interval from the API ({days: 7}...).
export function repeatFields(iv) {
  if (!iv) return { repeat: '', days: 2 };
  const parts = Object.entries(iv).filter(([, v]) => v);
  if (parts.length === 1 && parts[0][0] === 'days') {
    const n = parts[0][1];
    if (n === 1) return { repeat: '1 day', days: 2 };
    if (n === 7) return { repeat: '7 days', days: 2 };
    return { repeat: 'custom', days: n };
  }
  return { repeat: 'keep', days: 2 };
}
