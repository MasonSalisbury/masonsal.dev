import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';

// Static site, served as plain files by a Cloudflare Worker (see wrangler.jsonc). `site` is the public address:
// the feed, the sitemap and the plain-text versions for agents build their full links from it.
export default defineConfig({
  site: 'https://masonsal.dev',
  integrations: [mdx()],
  server: { port: 4321, host: '127.0.0.1' },
  devToolbar: { enabled: false },
});
