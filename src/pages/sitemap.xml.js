// Published pages only: drafts stay out until `draft: true` is removed from the post.
import { posts } from '../posts.js';

export function GET({ site }) {
  const live = posts.filter(p => !p.draft);
  const urls = [{ loc: '/' }, { loc: '/llms.txt' }, ...live.flatMap(p => [{ loc: `/posts/${p.slug}/`, date: p.date }, { loc: `/posts/${p.slug}.md`, date: p.date }])];
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${new URL(u.loc, site).href}</loc>${u.date ? `<lastmod>${u.date}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}