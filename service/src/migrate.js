// Runs every .sql file in db/migrations in name order. Files use
// "if not exists", so running this again is safe.
import { readdir, readFile } from 'node:fs/promises';
import { pool } from './db.js';

const dir = new URL('../db/migrations/', import.meta.url);
const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();

for (const file of files) {
  console.log(`Applying ${file}`);
  await pool.query(await readFile(new URL(file, dir), 'utf8'));
}
await pool.end();
console.log('Done.');
