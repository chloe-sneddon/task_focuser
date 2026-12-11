import { pool } from './db.js';
import { appLink, sendNotification } from './notify.js';

// A task counts as "done" for a reminder if:
//   * repeating task: it was completed on the reminder's day, or on a day with
//     no reminder since the previous one (last_reminder_at). Days are calendar
//     days in the user's timezone. So a completion counts for that day's
//     reminder, or for the next one if that day has none; a late completion
//     after yesterday's reminder doesn't silence today's.
//   * one-off task: it has ever been completed
//
// Each run:
//   1. Lock every active, unarchived task whose next_reminder_at has passed.
//   2. Notify for the ones not done (unless skip is set).
//   3. Move next_reminder_at to the next future slot (or NULL for one-off tasks).
//      Missed slots (e.g. the scheduler was down) produce one notification, not many.
const DUE_TASKS_SQL = `
  select t.id, t.name, t.message, t.skip, t.next_reminder_at, u.ntfy_topic,
         exists (
           select 1 from completion_events e
           where e.task_id = t.id
             and (
               t.reminder_interval is null
               or (
                 (e.completed_at at time zone u.timezone)::date <= (t.next_reminder_at at time zone u.timezone)::date
                 and (
                   t.last_reminder_at is null
                   or (e.completed_at at time zone u.timezone)::date > (t.last_reminder_at at time zone u.timezone)::date
                 )
               )
             )
         ) as done
  from tasks t
  join users u on u.id = t.user_id
  where t.active and t.archived_at is null and t.next_reminder_at <= now()
  order by t.next_reminder_at
  for update of t skip locked`;

// The first reminder slot after now(), stepping from a past next_reminder_at by
// whole intervals (NULL for one-off tasks). Also used when a paused task resumes.
// Usable in any UPDATE of tasks.
//
// The stepping happens on the user's local wall-clock time, so a daily 6 PM
// reminder stays at 6 PM across daylight-saving changes instead of drifting an
// hour (adding '1 day' to a timestamptz in a UTC session adds exactly 24 hours).
const TZ = '(select u.timezone from users u where u.id = tasks.user_id)';
export const NEXT_FUTURE_SLOT_SQL = `
  case
    when reminder_interval is null then null
    else (
      (next_reminder_at at time zone ${TZ}) + reminder_interval * (
        floor(
          extract(epoch from ((now() at time zone ${TZ}) - (next_reminder_at at time zone ${TZ})))
          / extract(epoch from reminder_interval)
        ) + 1
      )
    ) at time zone ${TZ}
  end`;

const ADVANCE_SQL = `
  update tasks set
    skip = false,
    last_reminder_at = next_reminder_at,
    next_reminder_at = ${NEXT_FUTURE_SLOT_SQL}
  where id = any($1)`;

export async function checkReminders() {
  const client = await pool.connect();
  const summary = { due: 0, notified: 0, skippedDone: 0, skippedFlag: 0, failed: 0 };
  try {
    await client.query('begin');
    const { rows } = await client.query(DUE_TASKS_SQL);
    summary.due = rows.length;

    const toAdvance = [];
    for (const task of rows) {
      if (task.done) {
        summary.skippedDone++;
      } else if (task.skip) {
        summary.skippedFlag++;
      } else {
        try {
          await sendNotification({
            topic: task.ntfy_topic,
            title: `Reminder: ${task.name}`,
            message: task.message || `"${task.name}" hasn't been done yet.`,
            click: appLink(`/tasks/${task.id}`), // tapping it opens the task's details page
          });
          summary.notified++;
        } catch (err) {
          // Leave next_reminder_at alone so the next run retries.
          console.error(`Notification failed for task ${task.id}:`, err.message);
          summary.failed++;
          continue;
        }
      }
      toAdvance.push(task.id);
    }

    if (toAdvance.length) await client.query(ADVANCE_SQL, [toAdvance]);
    await client.query('commit');
    return summary;
  } catch (err) {
    await client.query('rollback');
    throw err;
  } finally {
    client.release();
  }
}
