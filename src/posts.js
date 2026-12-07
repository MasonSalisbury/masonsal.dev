// Posts are MDX files in src/posts. Frontmatter: title, subtitle, description, date, draft, readMinutes, short.
const modules = import.meta.glob('./posts/*.mdx', { eager: true });

export const posts = Object.entries(modules)
  .map(([file, mod]) => ({ slug: file.split('/').pop().replace(/\.mdx$/, ''), ...mod.frontmatter, Content: mod.default }))
  .sort((a, b) => String(b.date).localeCompare(String(a.date)));

export const formatDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
