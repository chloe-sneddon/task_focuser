// Reloads a page's data when the app comes back to the foreground, in case a
// tag was tapped meanwhile. Taps made while the page stays open are picked up
// with pull to refresh (components/PullToRefresh.jsx).
//
// load is called with { quiet: true }: a failed background refresh should keep
// the data already on screen rather than replace the page with an error.
import { useEffect } from 'react';

const QUIET = { quiet: true };

export function useLiveReload(load) {
  useEffect(() => {
    const onVisibility = () => document.visibilityState === 'visible' && load(QUIET);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [load]);
}
