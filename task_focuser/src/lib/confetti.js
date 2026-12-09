// A small confetti burst from a point on screen. No dependencies: each piece is
// a fixed-position span animated with the Web Animations API, then removed.
import { accentColors } from './accent.js';

// The accent colours lead; the rest are a fixed party mix.
const EXTRA = ['#f2c14e', '#f28b66', '#7fb7d9', '#c39bd3'];

export function confettiFrom(el, { count = 55 } = {}) {
  if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = [...accentColors(), ...EXTRA];
  const rect = el.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;

  for (let i = 0; i < count; i++) {
    const piece = document.createElement('span');
    const size = 5 + Math.random() * 5;
    Object.assign(piece.style, {
      position: 'fixed',
      left: `${x}px`,
      top: `${y}px`,
      width: `${size}px`,
      height: `${size * (Math.random() < 0.5 ? 0.45 : 1)}px`,
      background: colors[i % colors.length],
      borderRadius: Math.random() < 0.3 ? '50%' : '2px',
      pointerEvents: 'none',
      zIndex: 1000,
    });
    document.body.appendChild(piece);

    // Shoot up and outward, then fall under "gravity".
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3;
    const speed = 130 + Math.random() * 170;
    const dx = Math.cos(angle) * speed;
    const dy = Math.sin(angle) * speed;
    const fall = 340 + Math.random() * 240;
    const drift = (Math.random() - 0.5) * 100; // a little sideways sway on the way down
    const spin = (Math.random() - 0.5) * 1080;
    const duration = 2600 + Math.random() * 900;

    piece
      .animate(
        [
          { transform: 'translate(-50%, -50%) rotate(0deg)', opacity: 1, easing: 'cubic-bezier(.15,.6,.35,1)' },
          // Rise to the peak, then fall slowly; only fade near the end.
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${spin * 0.3}deg)`, opacity: 1, offset: 0.25, easing: 'cubic-bezier(.45,0,.75,1)' },
          { transform: `translate(calc(-50% + ${dx * 1.25 + drift}px), calc(-50% + ${dy + fall * 0.75}px)) rotate(${spin * 0.8}deg)`, opacity: 1, offset: 0.8 },
          { transform: `translate(calc(-50% + ${dx * 1.4}px), calc(-50% + ${dy + fall}px)) rotate(${spin}deg)`, opacity: 0 },
        ],
        { duration, fill: 'forwards' },
      )
      .finished.then(() => piece.remove(), () => piece.remove());
  }
}
