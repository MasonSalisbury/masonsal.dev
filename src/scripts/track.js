/* Tells the site's counter (worker/index.js, POST /e) that something happened on this page: a post was opened,
   listening started, the short version finished. It sends an event name, the post, and at most one short detail.
   No cookies, nothing stored in the browser, nothing about the person. Each event is sent at most once per page
   load. Visitors who have asked not to be tracked (Do Not Track or Global Privacy Control) are left out entirely. */
const off = navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true
  || /^(4321|4322)$/.test(location.port)                    // the local preview servers have no counter behind them
  || new URLSearchParams(location.search).has('still');     // review links used for screenshots
const sent = new Set();

export function track(event, slug, detail) {
  const key = event + '|' + slug + '|' + (detail || '');
  if (off || !slug || sent.has(key)) return;
  sent.add(key);
  const body = JSON.stringify({ e: event, p: slug, d: detail || '' });
  try {
    if (!(navigator.sendBeacon && navigator.sendBeacon('/e', new Blob([body], { type: 'text/plain' })))) fetch('/e', { method: 'POST', body, keepalive: true }).catch(() => {});
  } catch { /* counting must never break the page */ }
}

/** A page was opened: on what kind of screen, and from which other site (its name only, never the full address). */
export function trackView(slug) {
  track('view', slug, matchMedia('(min-width: 900px)').matches ? 'desktop' : 'phone');
  let from = '';
  try { from = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : ''; } catch { from = ''; }
  if (from && from !== location.hostname.replace(/^www\./, '')) track('ref', slug, from.toLowerCase());
  else if (!document.referrer) track('ref', slug, 'direct');
}

/** Quarter marks: call with a fraction 0..1 as it grows; sends <name>_25, _50, _75, _100 once each. */
export function trackMarks(name, slug) {
  return frac => { [25, 50, 75, 100].forEach(m => { if (frac >= m / 100 - 0.002) track(`${name}_${m}`, slug); }); };
}
