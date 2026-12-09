// The app's accent colour, chosen on the Account page. It's stored in this
// browser only (localStorage), and applied by setting the --accent and
// --accent-mid CSS variables on <html>; index.css mixes every tint from those.
// Each accent is dark enough for white text on buttons (--accent) and white
// checkmarks on filled checkboxes (--accent-mid).
export const ACCENTS = [
  { id: 'forest', name: 'Forest', accent: '#316d4c', mid: '#4c9365' },
  { id: 'teal', name: 'Teal', accent: '#1f6b6b', mid: '#2f8c88' },
  { id: 'ocean', name: 'Ocean', accent: '#2b5d8c', mid: '#4479b0' },
  { id: 'indigo', name: 'Indigo', accent: '#4a4a9c', mid: '#6363bf' },
  { id: 'plum', name: 'Plum', accent: '#6e3f7d', mid: '#8d5a9e' },
  { id: 'rose', name: 'Rose', accent: '#9c3d5a', mid: '#c05677' },
  { id: 'clay', name: 'Clay', accent: '#a14a26', mid: '#c4643a' },
  { id: 'slate', name: 'Slate', accent: '#3c4858', mid: '#5b6b80' },
];

const KEY = 'accent';
export const DEFAULT_ACCENT = 'forest';

export function savedAccent() {
  try {
    const id = localStorage.getItem(KEY);
    return ACCENTS.some((a) => a.id === id) ? id : DEFAULT_ACCENT;
  } catch {
    return DEFAULT_ACCENT;
  }
}

export function applyAccent(id) {
  const a = ACCENTS.find((x) => x.id === id) ?? ACCENTS[0];
  const root = document.documentElement.style;
  root.setProperty('--accent', a.accent);
  root.setProperty('--accent-mid', a.mid);
}

export function setAccent(id) {
  applyAccent(id);
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // Private mode or storage full: the colour still applies until reload.
  }
}

// The current accent's colours, for code that draws outside CSS (confetti).
export function accentColors() {
  const a = ACCENTS.find((x) => x.id === savedAccent()) ?? ACCENTS[0];
  return [a.accent, a.mid];
}
