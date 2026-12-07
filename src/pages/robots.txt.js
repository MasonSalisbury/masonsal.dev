// Everyone is welcome, AI agents included: the site is built to be read by them (see /llms.txt).
export function GET({ site }) {
  const lines = ['User-agent: *', 'Allow: /', 'Disallow: /stats', 'Disallow: /e', '', `Sitemap: ${new URL('/sitemap.xml', site).href}`, '', '# Plain-text index for agents: ' + new URL('/llms.txt', site).href, ''];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}