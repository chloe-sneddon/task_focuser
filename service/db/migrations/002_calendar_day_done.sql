-- "Done" is now based on the user's calendar day, and the Today page needs to
-- know which reminders already went off.
--   * users.timezone: IANA name (e.g. 'America/Denver'). The web app sets it
--     from the browser. The reminder job uses it to tell which day a reminder
--     and a completion fall on.
--   * tasks.last_reminder_at: the reminder time the scheduler most recently
--     handled (sent, or skipped because the task was done or skip was set).
--     next_reminder_at has moved on (or is NULL for one-off tasks) by then.

alter table users add column if not exists timezone text not null default 'UTC';

alter table tasks add column if not exists last_reminder_at timestamptz;
