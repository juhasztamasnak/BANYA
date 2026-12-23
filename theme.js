// Apply the stored theme before loading CSS, independently of authentication.
(() => {
  const key = 'banya-theme';
  const root = document.documentElement;
  const meta = document.querySelector('meta[name="theme-color"]');
  let toggle;
  const normalize = value => value === 'dark' ? 'dark' : 'light';
  let theme = 'light';
  try { theme = normalize(localStorage.getItem(key)); } catch {}
  function apply(value) {
    theme = normalize(value);
    root.dataset.theme = theme;
    meta?.setAttribute('content', theme === 'dark' ? '#111d1a' : '#174d46');
    toggle?.setAttribute('aria-checked', String(theme === 'dark'));
  }
  apply(theme);
  document.addEventListener('DOMContentLoaded', () => {
    toggle = document.querySelector('#theme-toggle');
    apply(theme);
    toggle?.addEventListener('click', () => {
      apply(theme === 'dark' ? 'light' : 'dark');
      try { localStorage.setItem(key, theme); } catch {}
    });
  });
  // Keep other tabs on this origin consistent, without writing back.
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });
})();
