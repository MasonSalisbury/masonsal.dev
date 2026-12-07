/* The site's own small counter. The pages are still plain files; this script only runs for the few addresses listed
   under `run_worker_first` in wrangler.jsonc:

     POST /e                       a page reporting something a visitor did (see src/scripts/track.js)
     /llms.txt, /posts/*.md,       counted by who fetched them (which agent or tool), then served as usual
       /rss.xml
     /stats/<key>, /stats/<key>/json   the numbers, at an address that is not written down anywhere in this repo

   What is kept: a count per day, per event, per post. No cookies, no addresses, nothing about a person. It lives in
   a D1 database (binding STATS), one row per (day, event, post, detail) with a running count. */

const EVENTS = new Set([
  'view',                                             // a page was opened; detail: phone | desktop
  'ref',                                              // where the visitor came from; detail: the other site's name
  'read_25', 'read_50', 'read_75', 'read_100',        // how far down the post they scrolled
  'listen_start', 'listen_25', 'listen_50', 'listen_75', 'listen_100',   // listen-along
  'short_open', 'short_done',                         // the short version
  'plain_click', 'repo_click',                        // the plain-text link, the code link
]);
const SLUG = /^[a-z0-9][a-z0-9-]{0,60}$/;
const DETAIL = /^[a-z0-9][a-z0-9.-]{0,60}$/;

const day = () => new Date().toISOString().slice(0, 10);

/* The stats address. This repository is public, so the address can't be in the code or the config. The first
   request to /stats/setup makes a random key, keeps it in the database and shows it once; after that /stats/setup
   answers like any missing page, and the numbers are only at /stats/<key>. To change the key, delete the row
   `stats_key` from the `meta` table (Cloudflare dashboard, D1, the database's console) and open /stats/setup again. */
async function statsKey(db, create) {
  await db.prepare('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)').run();
  const row = await db.prepare("SELECT v FROM meta WHERE k = 'stats_key'").first();
  if (row) return { key: row.v, fresh: false };
  if (!create) return { key: null, fresh: false };
  const key = [...crypto.getRandomValues(new Uint8Array(15))].map(b => b.toString(36).padStart(2, '0')).join('').slice(0, 26);
  await db.prepare("INSERT OR IGNORE INTO meta (k, v) VALUES ('stats_key', ?1)").bind(key).run();
  const now = await db.prepare("SELECT v FROM meta WHERE k = 'stats_key'").first();
  return { key: now.v, fresh: now.v === key };
}

let ready = false;
async function table(db) {
  if (ready) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS events (day TEXT NOT NULL, event TEXT NOT NULL, slug TEXT NOT NULL, detail TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, event, slug, detail))').run();
  ready = true;
}
async function count(env, event, slug, detail = '') {
  if (!env.STATS) return;
  await table(env.STATS);
  await env.STATS.prepare('INSERT INTO events (day, event, slug, detail, n) VALUES (?1, ?2, ?3, ?4, 1) ON CONFLICT (day, event, slug, detail) DO UPDATE SET n = n + 1')
    .bind(day(), event, slug, detail).run();
}

// who is fetching the plain-text files, by the name they give
function family(ua = '') {
  const u = ua.toLowerCase();
  const table = [
    ['claude', /claude|anthropic/], ['openai', /gptbot|chatgpt|oai-searchbot|openai/], ['google', /google|gemini/], ['bing', /bingbot|msnbot|copilot/],
    ['perplexity', /perplexity/], ['meta', /meta-external|facebookexternalhit|facebot/], ['apple', /applebot/], ['duckduckgo', /duckduck/],
    ['other-bot', /bot|crawl|spider|slurp|fetch|preview|scrape|headless/], ['feed-reader', /feedly|inoreader|newsblur|reeder|netnewswire|miniflux|freshrss|rss/],
    ['script', /curl|wget|python|node|go-http|java|okhttp|axios|httpx|libwww|ruby|php/], ['browser', /mozilla|safari|chrome|firefox|edg/],
  ];
  for (const [name, re] of table) if (re.test(u)) return name;
  return 'unknown';
}

async function report(request, env) {
  // only our own pages may report (a browser states where a request comes from)
  const origin = request.headers.get('Origin') || '';
  if (origin && new URL(origin).hostname !== new URL(request.url).hostname) return new Response(null, { status: 403 });
  let body;
  try { body = JSON.parse(await request.text()); } catch { return new Response(null, { status: 400 }); }
  const list = Array.isArray(body) ? body.slice(0, 8) : [body];
  for (const it of list) {
    const e = String(it.e || ''), slug = String(it.p || ''), detail = String(it.d || '').toLowerCase();
    if (!EVENTS.has(e) || !SLUG.test(slug) || (detail && !DETAIL.test(detail))) continue;
    await count(env, e, slug, detail);
  }
  return new Response(null, { status: 204 });
}

async function numbers(env, days) {
  if (!env.STATS) return { days, rows: [] };
  await table(env.STATS);
  const since = new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10);
  const { results } = await env.STATS.prepare('SELECT day, event, slug, detail, n FROM events WHERE day >= ?1 ORDER BY day').bind(since).all();
  return { days, since, rows: results || [] };
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
function page({ days, since, rows }, base) {
  const sum = (f) => rows.filter(f).reduce((a, r) => a + r.n, 0);
  const slugs = [...new Set(rows.filter(r => r.event === 'view').map(r => r.slug))].sort((a, b) => sum(r => r.event === 'view' && r.slug === b) - sum(r => r.event === 'view' && r.slug === a));
  const cell = (slug, e) => sum(r => r.slug === slug && r.event === e);
  const pct = (a, b) => (b ? Math.round(a / b * 100) + '%' : '');
  const row = cols => `<tr>${cols.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${esc(c)}</th>`)).join('')}</tr>`;
  const tbl = (head, body) => `<table><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${body.join('') || `<tr><td colspan="${head.length}">nothing yet</td></tr>`}</tbody></table>`;
  const group = (event, key) => { const m = new Map(); rows.filter(r => r.event === event).forEach(r => m.set(key(r), (m.get(key(r)) || 0) + r.n)); return [...m.entries()].sort((a, b) => b[1] - a[1]); };

  const pages = tbl(['page', 'opened', 'on a phone', 'scrolled to the end', 'started listening', 'listened to the end', 'opened the short version', 'finished it', 'plain-text link', 'code link'],
    slugs.map(s => { const v = cell(s, 'view'); return row([s, v, pct(sum(r => r.slug === s && r.event === 'view' && r.detail === 'phone'), v), `${cell(s, 'read_100')} <i>${pct(cell(s, 'read_100'), v)}</i>`, `${cell(s, 'listen_start')} <i>${pct(cell(s, 'listen_start'), v)}</i>`, `${cell(s, 'listen_100')} <i>${pct(cell(s, 'listen_100'), cell(s, 'listen_start'))}</i>`, `${cell(s, 'short_open')} <i>${pct(cell(s, 'short_open'), v)}</i>`, `${cell(s, 'short_done')} <i>${pct(cell(s, 'short_done'), cell(s, 'short_open'))}</i>`, cell(s, 'plain_click'), cell(s, 'repo_click')]); }));
  const depth = tbl(['page', 'scrolled 25%', '50%', '75%', '100%', 'listened 25%', '50%', '75%', '100%'],
    slugs.filter(s => s !== 'home').map(s => row([s, ...['read_25', 'read_50', 'read_75', 'read_100', 'listen_25', 'listen_50', 'listen_75', 'listen_100'].map(e => cell(s, e))])));
  const agents = tbl(['file', 'fetched by', 'times'], group('agent', r => r.slug + '|' + r.detail).map(([k, n]) => row([...k.split('|'), n])));
  const refs = tbl(['came from', 'visits'], group('ref', r => r.detail).slice(0, 25).map(([k, n]) => row([k, n])));
  const daily = tbl(['day', 'pages opened', 'listens started', 'short versions opened', 'plain-text fetches'],
    [...new Set(rows.map(r => r.day))].sort().reverse().map(d => row([d, sum(r => r.day === d && r.event === 'view'), sum(r => r.day === d && r.event === 'listen_start'), sum(r => r.day === d && r.event === 'short_open'), sum(r => r.day === d && r.event === 'agent')])));

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>stats · masonsal.dev</title>
<style>body{margin:0;padding:28px 20px 60px;background:#100E2B;color:#E3E0F4;font:15px/1.5 system-ui,sans-serif}main{max-width:1100px;margin:auto}h1{font-weight:300;font-size:30px;margin:0 0 4px}h2{font:500 13px/1 ui-monospace,monospace;letter-spacing:.12em;text-transform:uppercase;color:#E6C47C;margin:34px 0 10px}
p{color:#938FB8;margin:0 0 6px;max-width:70ch}a{color:#7FEBDC}.x{overflow-x:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{padding:7px 10px;text-align:right;border-bottom:1px solid rgba(227,224,244,.12);white-space:nowrap}
th:first-child,td:first-child{text-align:left}thead th{font-weight:500;color:#938FB8;font-size:12.5px;white-space:normal;vertical-align:bottom}tbody th{font-weight:500}i{color:#938FB8;font-style:normal;font-size:12px;margin-left:4px}</style></head><body><main>
<h1>masonsal.dev, the last ${days} days</h1>
<p>Since ${esc(since)}. Counts of things that happened, not of people: one visitor opening a post twice counts twice. Nothing here identifies anyone. Other ranges: <a href="?days=7">7</a> · <a href="?days=30">30</a> · <a href="?days=90">90</a> · <a href="?days=365">365</a> · <a href="${base}/json?days=${days}">raw numbers</a>.</p>
<h2>By page</h2><p>Small percentages after a number are its share of the column it follows from: of everyone who opened the page, or of everyone who started.</p><div class="x">${pages}</div>
<h2>How far people got</h2><div class="x">${depth}</div>
<h2>Agents and tools reading the plain-text files</h2><p>Counted on the server by the name each one gives, so this includes readers that never run the page's scripts.</p><div class="x">${agents}</div>
<h2>Where visitors came from</h2><div class="x">${refs}</div>
<h2>Day by day</h2><div class="x">${daily}</div>
</main></body></html>`;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/e') return request.method === 'POST' ? await report(request, env) : new Response(null, { status: 405 });
      if (url.pathname.startsWith('/stats')) {
        const headers0 = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };
        if (!env.STATS) return env.ASSETS.fetch(request);
        if (url.pathname === '/stats/setup') {
          const made = await statsKey(env.STATS, true);
          return made.fresh ? new Response(`The stats page is at ${url.origin}/stats/${made.key}\nThis address is shown once. Keep it.\n`, { headers: { ...headers0, 'Content-Type': 'text/plain; charset=utf-8' } }) : env.ASSETS.fetch(request);
        }
        const m = url.pathname.match(/^\/stats\/([a-z0-9]{20,40})(\/json)?$/);
        const { key } = await statsKey(env.STATS, false);
        if (!m || !key || m[1] !== key) return env.ASSETS.fetch(request);        // wrong or no key: an ordinary "not found"
        const asJson = !!m[2];
        const days = Math.min(365, Math.max(1, parseInt(url.searchParams.get('days') || '30', 10) || 30));
        const data = await numbers(env, days);
        const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };
        return asJson
          ? new Response(JSON.stringify(data), { headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } })
          : new Response(page(data, url.pathname), { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } });
      }
      // the plain-text files: note who asked, then serve the file as usual (counting must never get in the way)
      if (request.method === 'GET') ctx.waitUntil(count(env, 'agent', url.pathname.replace(/^\/(posts\/)?/, '').replace(/[^a-z0-9.-]/gi, '-').toLowerCase().slice(0, 60) || 'x', family(request.headers.get('User-Agent') || '')).catch(() => {}));
    } catch (err) {
      console.error(err);
      if (url.pathname === '/e') return new Response(null, { status: 204 });
      if (url.pathname.startsWith('/stats')) return env.ASSETS.fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
