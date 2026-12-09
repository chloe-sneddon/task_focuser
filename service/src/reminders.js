import { pool } from './db.js';
import { sendNotification } from './notify.js';

// A task counts as "done" for a reminder if it has a completion event in that
// reminder's window: after the previous reminder time (or task creation, for the
// first/one-off reminder) and no later than this reminder time.
//
// Each run:
//   1. Lock every active task whose next_reminder_at has passed.
//   2. Notify for the ones not done (unless skip is set).
//   3. Move next_reminder_at to the next future slot (or NULL for one-off tasks).
//      Missed slots (e.g. the scheduler was down) produce one notification, not many.
const DUE_TASKS_SQL = `
  select t.id, t.name, t.message, t.skip, t.next_reminder_at, u.ntfy_topic,
         exists (
           select 1 from completion_events e
           where e.task_id = t.id
             and e.completed_at > coalesce(t.next_reminder_at - t.reminder_interval, t.created_at)
             and e.completed_at <= t.next_reminder_at
         ) as done
  from tasks t
  join users u on u.id = t.user_id
  where t.active and t.next_reminder_at <= now()
  order by t.next_reminder_at
  for update of t skip locked`;

const ADVANCE_SQL = `
  update tasks set
    skip = false,
    next_reminder_at = case
      when reminder_interval is null then null
      else next_reminder_at + reminder_interval * (
        floor(extract(epoch from (now() - next_reminder_at)) / extract(epoch from reminder_interval)) + 1
      )
    end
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
