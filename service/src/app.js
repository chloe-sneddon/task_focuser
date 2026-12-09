import express from 'express';
import { query } from './db.js';
import { requireToken, requireUser } from './auth.js';
import { hashScanKey, looksLikeScanKey, newScanKey } from './scanKeys.js';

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
       update tasks set scan_key_last_used_at = now()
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
const PROFILE_FIELDS = ['first_name', 'last_name', 'username', 'ntfy_topic'];
const PROFILE_COLUMNS = 'id, first_name, last_name, username, email, ntfy_topic, is_admin, created_at';

app.get('/me', requireUser, (req, res) => {
  const { id, first_name, last_name, username, email, ntfy_topic, is_admin, created_at } = req.user;
  res.json({ id, first_name, last_name, username, email, ntfy_topic, is_admin, created_at });
});

app.post('/me', requireToken, async (req, res) => {
  const { first_name, last_name, username, ntfy_topic } = req.body ?? {};
  if (!first_name || !last_name || !username) {
    return res.status(400).json({ error: 'first_name, last_name and username are required' });
  }
  const { rows } = await query(
    `insert into users (auth_id, email, first_name, last_name, username, ntfy_topic)
     values ($1, $2, $3, $4, $5, $6)
     returning ${PROFILE_COLUMNS}`,
    [req.auth.id, req.auth.email, first_name, last_name, username, ntfy_topic ?? null],
  );
  res.status(201).json(rows[0]);
});

app.patch('/me', requireUser, async (req, res) => {
  const body = req.body ?? {};
  const fields = PROFILE_FIELDS.filter((f) => body[f] !== undefined);
  if (!fields.length) return res.status(400).json({ error: `no updatable fields (${PROFILE_FIELDS.join(', ')})` });
  const sets = fields.map((f, i) => `${f} = $${i + 1}`);
  const { rows } = await query(
    `update users set ${sets.join(', ')} where id = $${fields.length + 1} returning ${PROFILE_COLUMNS}`,
    [...fields.map((f) => body[f]), req.user.id],
  );
  res.json(rows[0]);
});

// ---- Tasks (logged-in user's own tasks only) ----

const tasks = express.Router();
tasks.use(requireUser);
app.use('/tasks', tasks);

tasks.get('/', async (req, res) => {
  const { rows } = await query(
    `select t.*,
            (select max(completed_at) from completion_events e where e.task_id = t.id) as last_completed_at
     from tasks t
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
  if (!fields.length) return res.status(400).json({ error: `no updatable fields (${TASK_FIELDS.join(', ')})` });
  const sets = fields.map((f, i) => `${f} = $${i + 1}`);
  const n = fields.length;
  const { rows } = await query(
    `update tasks set ${sets.join(', ')} where id = $${n + 1} and user_id = $${n + 2} returning *`,
    [...fields.map((f) => body[f]), req.params.id, req.user.id],
  );
  if (!rows.length) return res.status(404).json({ error: 'task not found' });
  res.json(publicTask(rows[0]));
});

// Make a new scan key for a task. The old key stops working immediately.
tasks.post('/:id/scan-key', async (req, res) => {
  const { key, hash } = newScanKey();
  const { rowCount } = await query(
    'update tasks set scan_key_hash = $1, scan_key_last_used_at = null where id = $2 and user_id = $3',
    [hash, req.params.id, req.user.id],
  );
  if (!rowCount) return res.status(404).json({ error: 'task not found' });
  res.status(201).json({ task_id: Number(req.params.id), scan_key: key });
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
