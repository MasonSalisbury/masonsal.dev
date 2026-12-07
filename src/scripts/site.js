/* Shared by both pages: theme toggle (stored per viewer) and a theme-change event for canvas figures. */
(() => {
  const html = document.documentElement;
  html.classList.add('js');
  const mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : { matches: false };
  const effective = () => html.dataset.theme || (mq.matches ? 'dark' : 'light');
  const label = () => document.querySelectorAll('[data-theme-name]').forEach(e => { e.textContent = effective() === 'dark' ? 'dark' : 'light'; });
  const changed = () => { label(); document.dispatchEvent(new CustomEvent('ag:theme')); };
  document.addEventListener('click', e => {
    if (!e.target.closest('[data-theme-toggle]')) return;
    const next = effective() === 'dark' ? 'light' : 'dark';
    html.dataset.theme = next;
    try { localStorage.setItem('mason-log-theme', next); } catch (err) { /* storage can be unavailable */ }
    changed();
  });
  if (mq.addEventListener) mq.addEventListener('change', changed);
  label();
  const rm = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  window.AGSite = { effective, get reduce() { return rm.matches; } };
})();
