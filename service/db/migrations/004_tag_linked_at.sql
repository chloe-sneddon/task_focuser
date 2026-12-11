-- tasks.tag_linked_at: when the user finished NFC setup for the task's current
-- scan key (pressed Done on the setup screen). NULL = not linked. A new scan key
-- resets it, and a scan sets it if it is still NULL.
alter table tasks add column if not exists tag_linked_at timestamptz;

-- Tasks whose tag was already scanned count as linked. Safe to re-run: a new
-- scan key clears both columns, so this only ever fills in the original rows.
update tasks set tag_linked_at = scan_key_last_used_at
where tag_linked_at is null and scan_key_last_used_at is not null;
