// Helpers for the task form (components/TaskFields.jsx): its repeat values and
// default reminder time.
import { toLocalValue } from './tasks.js';

// Default reminder: the next whole hour.
export function nextHourLocal() {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return toLocalValue(d);
}

// The reminder_interval to send for the form: null for none, undefined for 'keep'.
// Without a reminder there's nothing to repeat either.
export function formInterval(form) {
  if (!form.remind) return null;
  if (form.repeat === 'keep') return undefined;
  if (form.repeat === 'custom') return `${Number(form.days)} days`;
  return form.repeat || null;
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
