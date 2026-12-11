import express from 'express';
import { query } from './db.js';
import { requireToken, requireUser } from './auth.js';
import { hashScanKey, looksLikeScanKey, newScanKey } from './scanKeys.js';
import { NEXT_FUTURE_SLOT_SQL } from './reminders.js';
import { appLink, ntfyBaseUrl, sendNotification } from './notify.js';
import { randomBytes } from 'node:crypto';

export const app = express();
app.use(express.json());

// CORS: lets the web app call the API from the browser. CORS_ORIGIN lists the
// allowed origins, comma-separated (e.g. http://localhost:5173). Leave CORS off
// in the Lambda Function URL settings, or responses get duplicate headers.
const corsOrigins = (process.env.CORS_ORIGIN ?? '').split(',').map((o) => o.trim()).filter(Boolean);
app.use((req, res, next) => {
  res.vary('Origin');
  const origin = req.get('origin');
  if (origin && corsOrigins.includes(origin)) {
    res.set({
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      'Access-Control-Max-Age': '600',
    });
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

const TASK_FIELDS = ['name', 'next_reminder_at', 'reminder_interval', 'message', 'active', 'skip'];

// Task rows as sent to the client: never include the scan key hash.
const publicTask = ({ scan_key_hash, ...task }) => ({ ...task, has_scan_key: Boolean(scan_key_hash) });

app.get('/health', (req, res) => res.json({ ok: true }));

// ---- NFC scan: called by the Apple Shortcut on the user's phone ----
// Not behind login (Shortcuts can't use the web app's session). The task's own
// scan key, sent as `Authorization: Bearer <key>`, identifies and authorizes it.
// Never log the Authorization header.

app.post('/scan', async (req, res) => {
  const key = req.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!looksLikeScanKey(key)) return res.status(401).json({ error: 'missing or invalid scan key' });
  const { rows } = await query(
    `with t as (
       update tasks set scan_key_last_used_at = now(), tag_linked_at = coalesce(tag_linked_at, now())
       where scan_key_hash = $1
       returning id
     )
     insert into completion_events (task_id, source)
     select id, 'nfc' from t
     returning id, task_id, completed_at`,
    [hashScanKey(key)],
  );
  if (!rows.length) return res.status(401).json({ error: 'missing or invalid scan key' });
  res.status(201).json(rows[0]);
});

// ---- Current user's profile ----
// Accounts are created by invite in Supabase Auth; on first login the frontend
// calls POST /me to create the matching users row.

// is_admin is read-only here: set it in the Supabase SQL editor (see db/migrations/001_init.sql).
//
// The ntfy topic works like a password: anyone who knows it can read the user's
// reminders on ntfy.sh. So the server generates it (POST /me/ntfy-topic), returns
// it once for the user to copy into the ntfy app, and profile responses only say
// whether one is set (has_ntfy_topic).
const PROFILE_FIELDS = ['first_name', 'last_name', 'username', 'timezone'];
const PROFILE_COLUMNS =
  'id, first_name, last_name, username, email, ntfy_topic is not null as has_ntfy_topic, timezone, is_admin, created_at';

// timezone must be an IANA name, e.g. 'America/Denver'.
function isTimeZone(tz) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return typeof tz === 'string';
  } catch {
    return false;
  }
}
const badTimeZone = (res) => res.status(400).json({ error: 'timezone must be an IANA name like America/Denver' });

app.get('/me', requireUser, (req, res) => {
  const { id, first_name, last_name, username, email, ntfy_topic, timezone, is_admin, created_at } = req.user;
  const has_ntfy_topic = ntfy_topic != null;
  res.json({ id, first_name, last_name, username, email, has_ntfy_topic, timezone, is_admin, created_at });
});

app.post('/me', requireToken, async (req, res) => {
  const { first_name, last_name, username, timezone } = req.body ?? {};
  if (!first_name || !last_name || !username) {
    return res.status(400).json({ error: 'first_name, last_name and username are required' });
  }
  if (timezone !== undefined && !isTimeZone(timezone)) return badTimeZone(res);
  const { rows } = await query(
    `insert into users (auth_id, email, first_name, last_name, username, timezone)
     values ($1, $2, $3, $4, $5, coalesce($6, 'UTC'))
     returning ${PROFILE_COLUMNS}`,
    [req.auth.id, req.auth.email, first_name, last_name, username, timezone ?? null],
  );
  res.status(201).json(rows[0]);
});

app.patch('/me', requireUser, async (req, res) => {
  const body = req.body ?? {};
  const fields = PROFILE_FIELDS.filter((f) => body[f] !== undefined);
  if (!fields.length) return res.status(400).json({ error: `no updatable fields (${PROFILE_FIELDS.join(', ')})` });
  if (body.timezone !== undefined && !isTimeZone(body.timezone)) return badTimeZone(res);
  const sets = fields.map((f, i) => `${f} = $${i + 1}`);
  const { rows } = await query(
    `update users set ${sets.join(', ')} where id = $${fields.length + 1} returning ${PROFILE_COLUMNS}`,
    [...fields.map((f) => body[f]), req.user.id],
  );
  res.json(rows[0]);
});

// Make a new random ntfy topic for the user. The only time it's returned: the
// app shows it once so the user can subscribe to it in the ntfy app. Any old
// topic stops getting reminders.
app.post('/me/ntfy-topic', requireUser, async (req, res) => {
  const topic = `tf-${randomBytes(18).toString('base64url')}`; // letters, digits, - and _: valid for ntfy
  const { rows } = await query(`update users set ntfy_topic = $1 where id = $2 returning ${PROFILE_COLUMNS}`, [
    topic,
    req.user.id,
  ]);
  res.status(201).json({ ntfy_topic: topic, ntfy_server: ntfyBaseUrl(), profile: rows[0] });
});

// Send a test notification, so the user can check their phone is set up.
app.post('/me/test-notification', requireUser, async (req, res) => {
  if (!req.user.ntfy_topic) return res.status(400).json({ error: 'no notification topic set up' });
  try {
    await sendNotification({
      topic: req.user.ntfy_topic,
      title: 'Task Focuser',
      message: 'Phone reminders are working. You’ll get a notification like this when a task is due.',
      click: appLink('/account'),
    });
  } catch (err) {
    return res.status(502).json({ error: 'could not send the notification', detail: err.message });
  }
  res.status(204).end();
});

// ---- Tasks (logged-in user's own tasks only) ----

const tasks = express.Router();
tasks.use(requireUser);
app.use('/tasks', tasks);

tasks.get('/', async (req, res) => {
  const { rows } = await query(
    `select t.*, lc.id as last_completion_id, lc.completed_at as last_completed_at
     from tasks t
     left join lateral (
       select e.id, e.completed_at from completion_events e
       where e.task_id = t.id
       order by e.completed_at desc, e.id desc
       limit 1
     ) lc on true
     where t.user_id = $1
     order by t.id`,
    [req.user.id],
  );
  res.json(rows.map(publicTask));
});

tasks.get('/:id', async (req, res) => {
  const { rows } = await query('select * from tasks where id = $1 and user_id = $2', [req.params.id, req.user.id]);
  if (!rows.length) return res.status(404).json({ error: 'task not found' });
  const events = await query(
    'select id, completed_at, source from completion_events where task_id = $1 order by completed_at desc limit 20',
    [req.params.id],
  );
  res.json({ ...publicTask(rows[0]), recent_completions: events.rows });
});

tasks.post('/', async (req, res) => {
  const body = req.body ?? {};
  if (!body.name) return res.status(400).json({ error: 'name is required' });
  const fields = TASK_FIELDS.filter((f) => body[f] !== undefined);
  const { key, hash } = newScanKey();
  const values = [req.user.id, hash, ...fields.map((f) => body[f])];
  const placeholders = values.map((_, i) => `$${i + 1}`);
  const { rows } = await query(
    `insert into tasks (user_id, scan_key_hash, ${fields.join(', ')}) values (${placeholders.join(', ')}) returning *`,
    values,
  );
  // The only time this key is returned; the frontend shows it once.
  res.status(201).json({ ...publicTask(rows[0]), scan_key: key });
});

tasks.patch('/:id', async (req, res) => {
  const body = req.body ?? {};
  const fields = TASK_FIELDS.filter((f) => body[f] !== undefined);
  const archive = typeof body.archived === 'boolean';
  if (!fields.length && !archive) {
    return res.status(400).json({ error: `no updatable fields (${[...TASK_FIELDS, 'archived'].join(', ')})` });
  }
  const sets = fields.map((f, i) => `${f} = $${i + 1}`);
  // archived: true/false archives or unarchives (sets or clears archived_at).
  if (archive) sets.push(`archived_at = ${body.archived ? 'now()' : 'null'}`);
  // Removing the reminder (next_reminder_at: null) also forgets the last one sent,
  // so the task reads as having no reminder (on Today: To do, not Overdue) rather
  // than as a one-off whose reminder went off. Not settable directly: for repeating
  // tasks it's where the "done" window starts (see reminders.js).
  if (body.next_reminder_at === null) sets.push('last_reminder_at = null');
  const n = fields.length;
  const { rows } = await query(
    `update tasks set ${sets.join(', ')} where id = $${n + 1} and user_id = $${n + 2} returning *`,
    [...fields.map((f) => body[f]), req.params.id, req.user.id],
  );
  if (!rows.length) return res.status(404).json({ error: 'task not found' });

  // active = false pauses reminders, and archiving stops them too. When a task
  // resumes or is unarchived, a reminder that came due in the meantime would fire
  // right away, so move it on to its next future slot instead (a missed one-off
  // reminder is dropped).
  if ((body.active === true || body.archived === false) && body.next_reminder_at === undefined) {
    const resumed = await query(
      `update tasks set next_reminder_at = ${NEXT_FUTURE_SLOT_SQL}
       where id = $1 and next_reminder_at <= now()
       returning *`,
      [rows[0].id],
    );
    if (resumed.rows.length) return res.json(publicTask(resumed.rows[0]));
  }
  res.json(publicTask(rows[0]));
});

// Make a new scan key for a task. The old key stops working immediately.
tasks.post('/:id/scan-key', async (req, res) => {
  const { key, hash } = newScanKey();
  const { rowCount } = await query(
    'update tasks set scan_key_hash = $1, scan_key_last_used_at = null, tag_linked_at = null where id = $2 and user_id = $3',
    [hash, req.params.id, req.user.id],
  );
  if (!rowCount) return res.status(404).json({ error: 'task not found' });
  res.status(201).json({ task_id: Number(req.params.id), scan_key: key });
});

// Remove the task's tag: delete its scan key, so scanning the tag no longer
// completes the task, and forget the setup and last scan. Linking a tag again
// makes a new key (POST /:id/scan-key).
tasks.delete('/:id/scan-key', async (req, res) => {
  const { rows } = await query(
    `update tasks set scan_key_hash = null, scan_key_last_used_at = null, tag_linked_at = null
     where id = $1 and user_id = $2
     returning *`,
    [req.params.id, req.user.id],
  );
  if (!rows.length) return res.status(404).json({ error: 'task not found' });
  res.json(publicTask(rows[0]));
});

// The user finished NFC setup (pressed Done on the setup screen). tag_linked_at
// only records that: the app calls a tag linked once a scan has come in
// (scan_key_last_used_at) and shows "Waiting for first scan" until then.
// Only for a task that has a scan key.
tasks.post('/:id/tag-linked', async (req, res) => {
  const { rows } = await query(
    `update tasks set tag_linked_at = coalesce(tag_linked_at, now())
     where id = $1 and user_id = $2 and scan_key_hash is not null
     returning *`,
    [req.params.id, req.user.id],
  );
  if (!rows.length) return res.status(404).json({ error: 'task not found' });
  res.json(publicTask(rows[0]));
});

tasks.delete('/:id', async (req, res) => {
  const { rowCount } = await query('delete from tasks where id = $1 and user_id = $2', [req.params.id, req.user.id]);
  if (!rowCount) return res.status(404).json({ error: 'task not found' });
  res.status(204).end();
});

// Manually mark a task done (same effect as scanning its tag).
tasks.post('/:id/complete', async (req, res) => {
  const { rows } = await query(
    `insert into completion_events (task_id, source)
     select id, 'manual' from tasks where id = $1 and user_id = $2
     returning *`,
    [req.params.id, req.user.id],
  );
  if (!rows.length) return res.status(404).json({ error: 'task not found' });
  res.status(201).json(rows[0]);
});

// Undo a completion (manual or NFC) by deleting its event. "Done" is always
// worked out from completion_events, so the task reads as not done again
// unless it has another completion in the same period.
tasks.delete('/:id/completions/:eventId', async (req, res) => {
  const { rowCount } = await query(
    `delete from completion_events e
     using tasks t
     where e.id = $1 and e.task_id = $2 and t.id = e.task_id and t.user_id = $3`,
    [req.params.eventId, req.params.id, req.user.id],
  );
  if (!rowCount) return res.status(404).json({ error: 'completion not found' });
  res.status(204).end();
});

// ---- Errors ----

app.use((err, req, res, next) => {
  // Postgres constraint errors are client mistakes; everything else is a 500.
  if (err.code === '23505') return res.status(409).json({ error: 'already exists', detail: err.detail });
  if (err.code === '23503') return res.status(400).json({ error: 'referenced row not found', detail: err.detail });
  if (err.code === '22P02' || err.code === '22007' || err.code === '22008') {
    return res.status(400).json({ error: 'invalid value', detail: err.message });
  }
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid JSON body' });
  console.error(err);
  res.status(500).json({ error: 'internal error' });
});
