-- Initial schema, based on the whiteboard ERD in project_design.md.
-- Changes from the whiteboard:
--   * users.ntfy_topic: where that user's phone notifications are sent.
--   * tasks.next_reminder_at: the next time a reminder is due. The scheduler
--     only has to look at tasks where this is in the past.
--   * reminder_interval is nullable: NULL = one-off reminder.

create table if not exists users (
  id          bigint generated always as identity primary key,
  first_name  text not null,
  last_name   text not null,
  username    text not null unique,
  pass_hash   text,                 -- unused until auth is added
  ntfy_topic  text,                 -- e.g. a long random string; subscribe to it in the ntfy app
  created_at  timestamptz not null default now()
);

create table if not exists tasks (
  id                bigint generated always as identity primary key,
  user_id           bigint not null references users(id) on delete cascade,
  name              text not null,
  nfc_tag_id        text unique,     -- id the NFC tag web app sends on scan
  created_at        timestamptz not null default now(),
  next_reminder_at  timestamptz,     -- NULL = no reminder pending
  reminder_interval interval,        -- NULL = one-off; e.g. '1 day', '7 days'
  message           text,            -- notification body; defaults to task name
  active            boolean not null default true,
  skip              boolean not null default false  -- skip the next reminder once
);

create index if not exists tasks_due_idx
  on tasks (next_reminder_at)
  where active and next_reminder_at is not null;

create table if not exists completion_events (
  id            bigint generated always as identity primary key,
  task_id       bigint not null references tasks(id) on delete cascade,
  completed_at  timestamptz not null default now(),
  source        text not null default 'nfc'   -- 'nfc' or 'manual'
);

create index if not exists completion_events_task_time_idx
  on completion_events (task_id, completed_at desc);
