// Calls the backend with the logged-in user's access token.
import { supabase } from './supabase.js';

export const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:3000').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.detail ?? body?.error ?? `request failed (${status})`);
    this.status = status;
    this.code = body?.code;
  }
}

export async function api(path, { method = 'GET', body } = {}) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;

  const res = await fetch(`${apiBaseUrl}${path}`, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const json = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    // supabase-js refreshes tokens on its own, so a 401 means the session is gone.
    if (res.status === 401) await supabase.auth.signOut();
    throw new ApiError(res.status, json);
  }
  return json;
}
