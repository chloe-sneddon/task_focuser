// Tracks the Supabase session and the user's profile from GET /me.
//
// status:
//   loading     checking the session or loading the profile
//   signed_out  no session: show the login page
//   no_profile  logged in, but POST /me hasn't been done yet: show the profile form
//   ready       logged in with a profile (in `profile`)
//   error       the profile couldn't be loaded (message in `error`)
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { api } from '../lib/api.js';
import { browserTimeZone } from '../lib/tasks.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined); // undefined = not checked yet
  const [profile, setProfile] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const checked = session !== undefined;
  const userId = session?.user?.id;

  const loadProfile = useCallback(async () => {
    setStatus('loading');
    setError(null);
    try {
      let me = await api('/me');
      // The reminder job works out "done today" in this timezone, so keep it
      // in step with the device (e.g. after travelling).
      const tz = browserTimeZone();
      if (tz && me.timezone !== tz) {
        me = await api('/me', { method: 'PATCH', body: { timezone: tz } }).catch(() => me);
      }
      setProfile(me);
      setStatus('ready');
    } catch (err) {
      setProfile(null);
      if (err.code === 'no_profile') setStatus('no_profile');
      else if (err.status === 401) setStatus('signed_out');
      else {
        setError(err.message);
        setStatus('error');
      }
    }
  }, []);

  // Reload the profile when a different user logs in (not on every token refresh).
  useEffect(() => {
    if (!checked) return;
    if (!userId) {
      setProfile(null);
      setStatus('signed_out');
      return;
    }
    loadProfile();
  }, [checked, userId, loadProfile]);

  const value = {
    session,
    profile,
    status,
    error,
    setProfile: (p) => {
      setProfile(p);
      setStatus('ready');
    },
    reload: loadProfile,
    signOut: () => supabase.auth.signOut(),
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
