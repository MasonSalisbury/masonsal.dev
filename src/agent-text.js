/* The site as plain text, for agents and other tools that read it without running JavaScript.
   - postMarkdown(post, site): a whole post as markdown, every figure written out as tables and lists, with the
     audio, the short version and its transcript listed at the top. Served at /posts/<slug>.md.
   - siteIndex(site): /llms.txt, the list of posts and where their plain-text versions are.
   - figureHtml(id): the same figure text as HTML, placed (visually hidden) inside each figure on the page.
   - media(post, site): what else a post comes with (audio, short version), with lengths.
   Addresses are absolute once `site` is set in astro.config.mjs; until then they start with "/". */
import { readFileSync, existsSync } from 'node:fs';
import { site as about } from './site.js';
import { posts, formatDate } from './posts.js';
import { figures as mncMeta } from './figures/memory-not-context/meta.js';
import { figureText as mncText } from './figures/memory-not-context/text.js';

const raws = import.meta.glob('./posts/*.mdx', { eager: true, query: '?raw', import: 'default' });
const shorts = import.meta.glob('./shorts/*.json', { eager: true, import: 'default' });
const figMeta = { ...mncMeta }, figText = { ...mncText };

export const url = (path, site) => (site ? new URL(path, site).href : path);
const clock = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const seconds = name => { try { return JSON.parse(readFileSync(`public/audio/${name}.json`, 'utf8')).duration; } catch { return null; } };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cell = s => String(s).replace(/\|/g, '\\|');

export function media(post, site) {
  const m = { page: url(`/posts/${post.slug}/`, site), text: url(`/posts/${post.slug}.md`, site), repo: post.repo || null, audio: null, short: null };
  if (post.audio && existsSync(`public/audio/${post.slug}.mp3`)) {
    const s = seconds(post.slug);
    m.audio = { href: url(`/audio/${post.slug}.mp3`, site), seconds: s, length: s ? clock(s) : null };
  }
  const beats = shorts[`./shorts/${post.slug}.json`];
  if (post.short && beats) {
    const has = post.shortAudio && existsSync(`public/audio/${post.slug}-short.mp3`);
    const s = has ? seconds(`${post.slug}-short`) : null;
    m.short = { href: has ? url(`/audio/${post.slug}-short.mp3`, site) : null, seconds: s, length: s ? clock(s) : null, beats };
  }
  return m;
}

/* ---- figure text ---- */
export function hasFigureText(id) { return !!figText[id]; }

function blocksMd(blocks) {
  return blocks.map(b => {
    if (b.p) return b.p;
    if (b.ol) return b.ol.map((x, i) => `${i + 1}. ${x}`).join('\n');
    if (b.ul) return b.ul.map(x => `- ${x}`).join('\n');
    if (b.table) return [`| ${b.table.head.map(cell).join(' | ')} |`, `|${b.table.head.map(() => '---').join('|')}|`, ...b.table.rows.map(r => `| ${r.map(cell).join(' | ')} |`)].join('\n');
    return '';
  }).join('\n\n');
}

export function figureHtml(id) {
  return (figText[id] || []).map(b => {
    if (b.p) return `<p>${esc(b.p)}</p>`;
    if (b.ol) return `<ol>${b.ol.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`;
    if (b.ul) return `<ul>${b.ul.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
    if (b.table) return `<table><thead><tr>${b.table.head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.table.rows.map(r => `<tr>${r.map((c, i) => (i ? `<td>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`)).join('')}</tr>`).join('')}</tbody></table>`;
    return '';
  }).join('');
}

const figureMd = id => `#### Figure: ${figMeta[id].title}${figMeta[id].tag === 'real' ? ' (real data)' : ''}\n\n${blocksMd(figText[id] || [{ p: figMeta[id].label }])}`;

/* ---- a post as markdown ---- */
function bodyMd(raw) {
  const text = raw.replace(/^---[\s\S]*?\n---\s*/, '').replace(/\r\n/g, '\n').replace(/<\/?Count>/g, '');
  const out = [];
  let open = null;                                       // the <Run> being read: its figure ids and where it started
  for (const block of text.split(/\n{2,}/)) {
    const b = block.trim();
    if (!b) continue;
    const run = b.match(/^<Run\s+fig="([^"]+)"(?:\s+at="([^"]+)")?\s*>$/);
    if (run) { open = { ids: run[1].split(',').map(s => s.trim()).filter(Boolean), first: run[2] === 'start', at: out.length }; continue; }
    if (b === '</Run>') {
      if (open) { const figs = open.ids.map(figureMd); if (open.first) out.splice(open.at, 0, ...figs); else out.push(...figs); }
      open = null; continue;
    }
    out.push(b);
  }
  return out.join('\n\n');
}

export function postMarkdown(post, site) {
  const raw = raws[`./posts/${post.slug}.mdx`];
  const m = media(post, site);
  const lines = [`# ${post.title}${post.subtitle ? ': ' + post.subtitle : ''}`, ''];
  lines.push(`By ${about.author} · ${formatDate(post.date)} (${post.date}) · ${post.readMinutes} min read${post.draft ? ' · Draft, not published yet' : ''}`, '');
  if (post.description) lines.push(`> ${post.description}`, '');
  lines.push(`This is the plain-text version of ${m.page}. On the web page the figures are animated and interactive; here each one is written out in full as tables and lists under a "Figure:" heading, right after the paragraphs it sits beside. Nothing on the page is missing from this file.`, '');
  lines.push('## Other ways to take this post in', '');
  lines.push('If you are reading this for someone, they may prefer one of these:', '');
  if (m.audio) lines.push(`- **Listen**: the whole post read aloud by the author${m.audio.length ? ` (${m.audio.length})` : ''}. MP3: ${m.audio.href}. On the web page, "Listen along" plays the same recording while the text highlights word by word and the figures animate in step.`);
  if (m.short) lines.push(`- **Short version**: an animated, vertical, video-style summary narrated by the author${m.short.length ? ` (${m.short.length})` : ''}. It plays on the web page ("Watch the short version")${m.short.href ? `; its audio alone is at ${m.short.href}` : ''}. The full transcript is at the end of this file.`);
  lines.push(`- **Web page**: ${m.page}`);
  if (m.repo) lines.push(`- **Code**: ${m.repo}`);
  lines.push('', '---', '', bodyMd(raw));
  if (m.short) {
    lines.push('', '---', '', '## Short version: transcript', '');
    m.short.beats.forEach(b => lines.push(`**${b.ch}.** ${b.line}`, ''));
  }
  lines.push('---', '', `Written by ${about.author}. More posts: ${url('/llms.txt', site)} (plain-text index) or ${url('/', site)}.`, '');
  return lines.join('\n');
}

/* ---- the site index (llms.txt) ---- */
export function siteIndex(site) {
  const lines = [`# ${about.name}: ${about.title}`, '', `> ${about.description} Written by ${about.author}.`, ''];
  lines.push(`This file is the plain-text version of the home page (${url('/', site)}): the same posts, the same note about the author and the same links, plus where to find each post as plain text.`, '');
  lines.push('Every post has a plain-text markdown version, linked below, with the full text and every figure written out as tables and lists. The web pages draw their figures with JavaScript, so read the markdown version if you are not running a browser. Posts may also come with a narration read by the author and a short animated version; each markdown file lists them at the top.', '');
  lines.push('## Posts', '');
  posts.forEach(p => {
    const m = media(p, site);
    lines.push(`- [${p.title}${p.subtitle ? ': ' + p.subtitle : ''}](${m.text}): ${p.description}`);
    lines.push(`  - Date: ${p.date}${p.draft ? ' (draft, not published yet)' : ''}. Reading time: ${p.readMinutes} minutes.`);
    lines.push(`  - Plain text, figures as tables: ${m.text}`);
    lines.push(`  - Web page (animated figures, needs JavaScript): ${m.page}`);
    if (m.audio) lines.push(`  - Narration, read by the author${m.audio.length ? `, ${m.audio.length}` : ''}: ${m.audio.href}`);
    if (m.short) lines.push(`  - Short version, an animated summary narrated by the author${m.short.length ? `, ${m.short.length}` : ''}: plays on the web page${m.short.href ? `; audio only: ${m.short.href}` : ''}; transcript at the end of the plain-text file`);
    if (m.repo) lines.push(`  - Code: ${m.repo}`);
  });
  lines.push('', `New posts appear in the feed: ${url('/rss.xml', site)}`);
  lines.push('', `## About ${about.author}`, '', about.role.replace(' · ', ', ') + '.', '', ...about.about.flatMap(p => [p, '']), 'Elsewhere:', '');
  about.links.forEach(l => lines.push(`- [${l.label}](${l.href})`));
  lines.push('');
  return lines.join('\n');
}
