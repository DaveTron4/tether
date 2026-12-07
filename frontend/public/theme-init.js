// Light or dark mode before the app loads, so the screen doesn't flash (see core/services/theme.ts).
// A file rather than an inline script because the server's Content Security Policy blocks inline scripts.
(function () {
  try {
    var mode = localStorage.getItem('tether_theme') || 'light';
    var dark = mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  } catch (e) {}
})();
