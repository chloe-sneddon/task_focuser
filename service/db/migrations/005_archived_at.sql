-- tasks.archived_at: when the user archived the task. NULL = not archived.
-- Archived tasks get no reminders and are only listed on the Past tasks page.
alter table tasks add column if not exists archived_at timestamptz;
