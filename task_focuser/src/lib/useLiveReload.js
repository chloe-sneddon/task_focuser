// Keeps a page's data current while it is open. NFC taps complete tasks from the
// Shortcuts app, which only shows a banner, so the page never leaves the
// foreground: poll while the page is visible, and reload as soon as it comes back.
//
// load is called with { quiet: true }: a failed background refresh should keep
// the data already on screen rather than replace the page with an error.
import { useEffect } from 'react';

const POLL_MS = 10_000;
const QUIET = { quiet: true };

export function useLiveReload(load) {
  useEffect(() => {
    let timer = null;
    const start = () => {
      if (!timer) timer = setInterval(() => load(QUIET), POLL_MS);
    };
    const stop = () => {
      clearInterval(timer);
      timer = null;
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        load(QUIET);
        start();
      } else {
        stop();
      }
    };
    if (document.visibilityState === 'visible') start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [load]);
}
