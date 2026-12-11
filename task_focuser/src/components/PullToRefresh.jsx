// Pull to refresh: drag down from the top of the page to call onRefresh.
// Shows a small spinner that follows the finger, then spins until onRefresh's
// promise settles. Touch only; on a computer, reload the page as usual.
import { useEffect, useRef, useState } from 'react';

const TRIGGER = 70; // px of (damped) pull needed to refresh
const MAX = 110;

export default function PullToRefresh({ onRefresh }) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const state = useRef({ startY: null, pull: 0, refreshing: false });
  const refresh = useRef(onRefresh);
  useEffect(() => {
    refresh.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    const s = state.current;
    const set = (p) => {
      s.pull = p;
      setPull(p);
    };

    const onStart = (e) => {
      s.startY = !s.refreshing && window.scrollY <= 0 && e.touches.length === 1 ? e.touches[0].clientY : null;
    };
    const onMove = (e) => {
      if (s.startY === null) return;
      const dy = e.touches[0].clientY - s.startY;
      if (dy <= 0 || window.scrollY > 0) {
        if (s.pull) set(0);
        return;
      }
      e.preventDefault(); // stop the browser's own overscroll while pulling
      set(Math.min(dy * 0.5, MAX));
    };
    const onEnd = async () => {
      if (s.startY === null) return;
      s.startY = null;
      if (s.pull < TRIGGER) return set(0);
      s.refreshing = true;
      setRefreshing(true);
      set(TRIGGER);
      try {
        await refresh.current();
      } finally {
        s.refreshing = false;
        setRefreshing(false);
        set(0);
      }
    };

    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  if (!pull && !refreshing) return null;
  const ready = pull >= TRIGGER;
  return (
    <div
      className={`ptr${refreshing ? ' spinning' : ''}`}
      style={{ transform: `translate(-50%, ${pull - 44}px)`, opacity: Math.min(pull / TRIGGER, 1) }}
      role="status"
      aria-label={refreshing ? 'Refreshing' : ready ? 'Release to refresh' : 'Pull to refresh'}
    >
      <span style={{ transform: refreshing ? undefined : `rotate(${pull * 4}deg)` }} />
    </div>
  );
}
