import pg from 'pg';

if (!process.env.DATABASE_URL) {
  console.warn('DATABASE_URL is not set; database calls will fail.');
}

// Small pool: on Lambda each instance handles one request at a time, and the
// Supabase transaction pooler does the real connection pooling.
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 3,
  ssl: process.env.DATABASE_URL?.includes('supabase') ? { rejectUnauthorized: false } : undefined,
});

export const query = (text, params) => pool.query(text, params);
