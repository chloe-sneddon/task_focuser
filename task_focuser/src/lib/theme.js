// Light or night mode, chosen on the Account page: 'system' follows the
// phone's own setting, live. Stored in this browser only (localStorage), and
// applied as data-theme="light" or "dark" on <html>, which index.css keys on.
export const THEMES = [
  { id: 'system', name: 'Auto' },
  { id: 'light', name: 'Light' },
  { id: 'dark', name: 'Night' },
];

const KEY = 'theme';
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
let current = 'system';

export function savedTheme() {
  try {
    const id = localStorage.getItem(KEY);
    return THEMES.some((t) => t.id === id) ? id : 'system';
  } catch {
    return 'system';
  }
}

function render() {
  const dark = current === 'dark' || (current === 'system' && darkQuery.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  // Colour the phone's status bar to match the page (--page in index.css).
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = dark ? '#141716' : '#fbfcf9';
}

export function applyTheme(id) {
  current = id;
  render();
}

export function setTheme(id) {
  applyTheme(id);
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // Private mode or storage full: the theme still applies until reload.
  }
}

darkQuery.addEventListener('change', render);
