import express from 'express';
import { query } from './db.js';

export const app = express();
app.use(express.json());

const TASK_FIELDS = ['name', 'nfc_tag_id', 'next_reminder_at', 'reminder_interval', 'message', 'active', 'skip'];

app.get('/health', (req, res) => res.json({ ok: true }));

// ---- Users (minimal; no auth yet) ----

app.post('/users', async (req, res) => {
  const { first_name, last_name, username, ntfy_topic } = req.body ?? {};
  if (!first_name || !last_name || !username) {
    return res.status(400).json({ error: 'first_name, last_name and username are required' });
  }
  const { rows } = await query(
    `insert into users (first_name, last_name, username, ntfy_topic)
     values ($1, $2, $3, $4)
     returning id, first_name, last_name, username, ntfy_topic, created_at`,
    [first_name, last_name, username, ntfy_topic ?? null],
  );
  res.status(201).json(rows[0]);
});

// ---- Tasks ----

app.get('/tasks', async (req, res) => {
  const params = [];
  let where = '';
  if (req.query.user_id) {
    params.push(req.query.user_id);
    where = 'where t.user_id = $1';
  }
  const { rows } = await query(
    `select t.*,
            (select max(completed_at) from completion_events e where e.task_id = t.id) as last_completed_at
     from tasks t ${where}
     order by t.id`,
    params,
  );
  res.json(rows);
});

app.get('/tasks/:id', async (req, res) => {
  const { rows } = await query('select * from tasks where id = $1', [req.params.id]);
  if (!rows.length) return res.status(404).json({ error: 'task not found' });
  const events = await query(
    'select id, completed_at, source from completion_events where task_id = $1 order by completed_at desc limit 20',
    [req.params.id],
  );
  res.json({ ...rows[0], recent_completions: events.rows });
});

app.post('/tasks', async (req, res) => {
  const body = req.body ?? {};
  if (!body.user_id || !body.name) {
    return res.status(400).json({ error: 'user_id and name are required' });
  }
  const fields = ['user_id', ...TASK_FIELDS.filter((f) => body[f] !== undefined)];
  const placeholders = fields.map((_, i) => `$${i + 1}`);
  const { rows } = await query(
    `insert into tasks (${fields.join(', ')}) values (${placeholders.join(', ')}) returning *`,
    fields.map((f) => body[f]),
  );
  res.status(201).json(rows[0]);
});

app.patch('/tasks/:id', async (req, res) => {
  const body = req.body ?? {};
  const fields = TASK_FIELDS.filter((f) => body[f] !== undefined);
  if (!fields.length) return res.status(400).json({ error: `no updatable fields (${TASK_FIELDS.join(', ')})` });
  const sets = fields.map((f, i) => `${f} = $${i + 1}`);
  const { rows } = await query(
    `update tasks set ${sets.join(', ')} where id = $${fields.length + 1} returning *`,
    [...fields.map((f) => body[f]), req.params.id],
  );
  if (!rows.length) return res.status(404).json({ error: 'task not found' });
  res.json(rows[0]);
});

app.delete('/tasks/:id', async (req, res) => {
  const { rowCount } = await query('delete from tasks where id = $1', [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: 'task not found' });
  res.status(204).end();
});

// Manually mark a task done (same effect as scanning its tag).
app.post('/tasks/:id/complete', async (req, res) => {
  const { rows } = await query(
    `insert into completion_events (task_id, source)
     select id, 'manual' from tasks where id = $1
     returning *`,
    [req.params.id],
  );
  if (!rows.length) return res.status(404).json({ error: 'task not found' });
  res.status(201).json(rows[0]);
});

// ---- NFC scan: called by the NFC tag web app ----

app.post('/scan/:tagId', async (req, res) => {
  const secret = process.env.SCAN_SECRET;
  if (secret && req.get('x-scan-secret') !== secret) {
    return res.status(401).json({ error: 'bad scan secret' });
  }
  const { rows } = await query(
    `insert into completion_events (task_id, source)
     select id, 'nfc' from tasks where nfc_tag_id = $1
     returning id, task_id, completed_at`,
    [req.params.tagId],
  );
  if (!rows.length) return res.status(404).json({ error: 'no task for this tag' });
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
