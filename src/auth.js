// Verifies Supabase Auth access tokens sent as `Authorization: Bearer <token>`.
//
// The signature is checked locally (no call to Supabase per request):
//   * Default: Supabase's public signing keys (JWKS), fetched once and cached.
//   * If SUPABASE_JWT_SECRET is set: the project's legacy shared secret (HS256).
// Check which one the project uses in Supabase -> Project Settings -> JWT Keys.
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { query } from './db.js';

if (!process.env.SUPABASE_URL) {
  console.warn('SUPABASE_URL is not set; authenticated routes will reject every request.');
}

// Accept the project URL with or without a trailing slash or the "/rest/v1"
// suffix the dashboard's Data API page shows.
const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
const issuer = `${supabaseUrl}/auth/v1`;
const key = !supabaseUrl
  ? null
  : process.env.SUPABASE_JWT_SECRET
    ? new TextEncoder().encode(process.env.SUPABASE_JWT_SECRET)
    : createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));

// Any valid Supabase login. Sets req.auth = { id, email }.
// Used on its own only by the routes that create or read the user's profile.
export async function requireToken(req, res, next) {
  const token = req.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return res.status(401).json({ error: 'missing token' });
  if (!key) return res.status(401).json({ error: 'auth not configured (SUPABASE_URL missing)' });
  try {
    const { payload } = await jwtVerify(token, key, { issuer, audience: 'authenticated' });
    req.auth = { id: payload.sub, email: payload.email ?? null };
    next();
  } catch (err) {
    // Log why (never the token itself), e.g. ERR_JWT_EXPIRED, or
    // ERR_JWT_CLAIM_VALIDATION_FAILED "iss" when SUPABASE_URL is wrong.
    console.warn(`Rejected login token: ${err.code ?? 'error'} ${err.claim ?? ''} ${err.message}`);
    res.status(401).json({ error: 'invalid or expired token' });
  }
}

// A valid login that also has a row in users. Sets req.user.
// Logins without a profile get 403 with code "no_profile" so the frontend can
// send them to the first-login profile form.
export async function requireUser(req, res, next) {
  await requireToken(req, res, async () => {
    try {
      const { rows } = await query('select * from users where auth_id = $1', [req.auth.id]);
      if (!rows.length) return res.status(403).json({ error: 'no profile', code: 'no_profile' });
      req.user = rows[0];
      next();
    } catch (err) {
      next(err);
    }
  });
}

// A logged-in user with users.is_admin = true. Sets req.user.
export async function requireAdmin(req, res, next) {
  await requireUser(req, res, () => {
    if (!req.user.is_admin) return res.status(403).json({ error: 'admin only' });
    next();
  });
}
