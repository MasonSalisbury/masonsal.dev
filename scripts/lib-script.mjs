// What gets read aloud, as ordered segments. Shared by the recording studio and the narration script writer.
// A post's segments are its title, subtitle, section headings and paragraphs, in page order (the small "###"
// subheadings, tables and figure text are not read). A short version's segments are its beats.
// The words of each segment (split on whitespace) line up one to one with the words the page highlights,
// which is what lets a recording drive the page.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const POSTS = path.join(ROOT, 'src', 'posts'), SHORTS = path.join(ROOT, 'src', 'shorts');
const hash = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 10);
const seg = (kind, text) => ({ kind, text, words: text.split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length, hash: hash(text) });

export function listScripts() {
  const out = [];
  for (const f of fs.readdirSync(POSTS).filter(f => f.endsWith('.mdx'))) {
    const slug = f.replace(/\.mdx$/, '');
    const title = (fs.readFileSync(path.join(POSTS, f), 'utf8').match(/^title:\s*"(.*?)"/m) || [])[1] || slug;
    out.push({ id: slug, label: `${title} (full post)` });
    if (fs.existsSync(path.join(SHORTS, slug + '.json'))) out.push({ id: slug + '-short', label: `${title} (short version)` });
  }
  return out;
}

export function loadScript(id) {
  if (id.endsWith('-short')) {
    const slug = id.slice(0, -6);
    const beats = JSON.parse(fs.readFileSync(path.join(SHORTS, slug + '.json'), 'utf8'));
    return { id, slug, kind: 'short', segments: beats.map(b => ({ ...seg('beat', b.line), label: b.ch })) };
  }
  const src = fs.readFileSync(path.join(POSTS, id + '.mdx'), 'utf8').replace(/\r\n/g, '\n');
  const [, fm, body] = src.split(/^---$/m);
  const get = k => (fm.match(new RegExp(`^${k}:\\s*"(.*?)"`, 'm')) || [])[1];
  const segments = [seg('title', get('title'))];
  if (get('subtitle')) segments.push(seg('subtitle', get('subtitle')));
  for (const block of body.split(/\n{2,}/)) {
    let b = block.trim();
    if (!b || /^(<Run|<\/Run|###|\|)/.test(b)) continue;
    b = b.replace(/<\/?Count>/g, '').replace(/\[(.*?)\]\(.*?\)/g, '$1').replace(/\*\*?/g, '').replace(/\s+/g, ' ');
    if (b.startsWith('## ')) segments.push(seg('heading', b.slice(3)));
    else segments.push(seg('para', b));
  }
  return { id, slug: id, kind: 'post', segments };
}

// node scripts/lib-script.mjs <id>  writes drafts/<id>-narration.md, a plain reading copy
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const id = process.argv[2];
  if (!id) { console.log(listScripts().map(s => s.id).join('\n')); process.exit(0); }
  const s = loadScript(id);
  if (process.argv.includes('--json')) { process.stdout.write(JSON.stringify(s)); process.exit(0); }
  const lines = ['# Narration script: ' + id, '', 'Read top to bottom. Each blank line is a natural pause.', '', '---', ''];
  s.segments.forEach(g => lines.push(g.text + (g.kind === 'para' || g.kind === 'beat' ? '' : '.'), ''));
  fs.writeFileSync(path.join(ROOT, 'drafts', id + '-narration.md'), lines.join('\n'));
  console.log(s.segments.length, 'segments,', s.segments.reduce((a, g) => a + g.words, 0), 'words');
}
