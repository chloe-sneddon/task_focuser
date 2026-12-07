// Run one reminder check locally: npm run check-reminders
import { pool } from './db.js';
import { checkReminders } from './reminders.js';

try {
  console.log(await checkReminders());
} finally {
  await pool.end();
}
