// The feed: published posts only, newest first, each with its description and a link to the plain-text version.
import { posts } from '../posts.js';
import { site as about } from '../site.js';
import { media } from '../agent-text.js';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function GET({ site }) {
  const items = posts.filter(p => !p.draft).map(p => {
    const m = media(p, site);
    const audio = m.audio ? `\n      <enclosure url="${esc(m.audio.href)}" type="audio/mpeg" length="0"/>` : '';
    return `    <item>
      <title>${esc(p.title + (p.subtitle ? ': ' + p.subtitle : ''))}</title>
      <link>${esc(m.page)}</link>
      <guid isPermaLink="true">${esc(m.page)}</guid>
      <pubDate>${new Date(p.date + 'T12:00:00Z').toUTCString()}</pubDate>
      <description>${esc(p.description + ' Plain-text version: ' + m.text)}</description>${audio}
    </item>`;
  });
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(about.name + ': ' + about.title)}</title>
    <link>${new URL('/', site).href}</link>
    <description>${esc(about.description)}</description>
    <language>en</language>
    <atom:link href="${new URL('/rss.xml', site).href}" rel="self" type="application/rss+xml"/>
${items.join('\n')}
  </channel>
</rss>
`;
  return new Response(body, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}