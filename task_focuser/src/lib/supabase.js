// Supabase client for login and sessions only. Data goes through our API (see api.js).
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  console.warn('VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY is not set; copy .env.example to .env.');
}

export const supabase = createClient(url ?? 'http://localhost', key ?? 'missing-key');
