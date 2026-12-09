-- A completion counts toward next_reminder_at if it falls after
-- last_reminder_at's day, up to and including next_reminder_at's day (see
-- src/reminders.js). When last_reminder_at is NULL, every earlier completion
-- counts, which is right for a task whose first reminder hasn't happened yet
-- but wrong for tasks that existed before 002 added the column.
--
-- So, once: give those repeating tasks their previous slot (one interval
-- before the next reminder) when it falls after the task was created.
--
-- migrate.js re-runs every file, so a comment on the column marks the backfill
-- as done; later runs skip it (and so leave newer tasks' NULLs alone).
do $$
begin
  if col_description('tasks'::regclass, (
       select attnum from pg_attribute
       where attrelid = 'tasks'::regclass and attname = 'last_reminder_at'
     )) is null then
    update tasks set last_reminder_at = next_reminder_at - reminder_interval
    where last_reminder_at is null
      and reminder_interval is not null
      and next_reminder_at is not null
      and next_reminder_at - reminder_interval > created_at;

    comment on column tasks.last_reminder_at is
      'Reminder time the scheduler most recently handled. Backfilled by 003_backfill_last_reminder.sql.';
  end if;
end $$;
