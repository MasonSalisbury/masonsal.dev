// Link-preview images (the picture shown when a link to the site is pasted into a chat or a social post).
// Writes public/og/<slug>.png for every post and public/og/site.png for the home page, 1200x630, by drawing a
// small HTML card and photographing it with the installed Microsoft Edge. Run after changing a title or subtitle:
//   npm run og
// The images are committed; the build does not make them (Cloudflare's build machine has no browser).
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
if (!EDGE) throw new Error('Microsoft Edge not found; it is what takes the picture.');

const font = p => pathToFileURL(join(root, 'node_modules', p)).href;
const traces = JSON.parse(readFileSync(join(root, 'src/figures/memory-not-context/data/traces.json'), 'utf8'));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

function frontmatter(file) {
  const m = readFileSync(file, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const out = {};
  (m ? m[1] : '').split(/\r?\n/).forEach(l => { const k = l.match(/^(\w+):\s*(.*)$/); if (k) out[k[1]] = k[2].replace(/^"(.*)"$/, '$1'); });
  return out;
}

// the post's own chart: context size over the coding task, OpenCode against the memory system (real runs)
function chart(w, h) {
  const X = t => (t / traces.turns) * w, Y = k => h - (k / 1000) * h;
  const line = id => traces.runs[id].pts.map(([t, k]) => `${X(t).toFixed(1)},${Y(k).toFixed(1)}`).join(' ');
  const grid = [200, 500, 1000].map(k => `<line x1="0" x2="${w}" y1="${Y(k)}" y2="${Y(k)}" stroke="rgba(227,224,244,.12)"/><text x="-10" y="${Y(k) + 5}" text-anchor="end" class="ax">${k === 1000 ? '1M' : k + 'k'}</text>`).join('');
  return `<svg viewBox="-56 -14 ${w + 66} ${h + 44}" width="${w + 66}" height="${h + 44}">
    ${grid}<line x1="0" x2="${w}" y1="${h}" y2="${h}" stroke="rgba(227,224,244,.2)"/>
    <polyline points="${line('h2-default-1')}" fill="none" stroke="#A99CFF" stroke-width="2.6" stroke-linejoin="round" opacity=".9"/>
    <polyline points="${line('h2-levels-1')}" fill="none" stroke="#7FEBDC" stroke-width="3.2" stroke-linejoin="round" style="filter:drop-shadow(0 0 6px rgba(127,235,220,.7))"/>
    <text x="${X(38)}" y="${Y(900)}" class="lab" fill="#A99CFF">OpenCode</text>
    <text x="${w}" y="${Y(318)}" text-anchor="end" class="lab" fill="#7FEBDC">memory system</text>
    <text x="0" y="${h + 24}" class="ax" text-anchor="start">turn 1</text><text x="${w}" y="${h + 24}" class="ax" text-anchor="end">turn 120</text>
  </svg>`;
}

const page = ({ kicker, title, subtitle, withChart }) => `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:J;src:url("${font('@fontsource-variable/josefin-sans/files/josefin-sans-latin-wght-normal.woff2')}");font-weight:100 700}
@font-face{font-family:S;src:url("${font('@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2')}");font-style:italic}
@font-face{font-family:M;src:url("${font('@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2')}");font-weight:100 800}
*{box-sizing:border-box}html,body{margin:0}
body{width:1200px;height:630px;overflow:hidden;color:#E3E0F4;background:radial-gradient(90% 120% at 30% 20%,#1C1747 0%,#100E2B 62%);font-family:J,sans-serif;position:relative}
.frame{position:absolute;inset:26px;border:1.5px solid rgba(230,196,124,.75);box-shadow:0 0 18px -6px rgba(230,196,124,.8)}
.frame::after{content:"";position:absolute;inset:9px;border:1px solid rgba(230,196,124,.3)}
.in{position:absolute;inset:26px;padding:${withChart ? '54px 60px' : '70px 80px'};display:flex;gap:40px;align-items:center}
.txt{flex:1;min-width:0}
.k{font:500 21px/1 M,monospace;letter-spacing:.2em;text-transform:uppercase;color:#E6C47C}
h1{margin:26px 0 0;font:300 ${withChart ? 80 : 92}px/1.02 J,sans-serif;letter-spacing:-.01em}
.sub{margin:26px 0 0;font:italic 400 ${withChart ? 34 : 40}px/1.2 S,serif;color:#C9C4E8}
.url{position:absolute;left:${withChart ? 86 : 106}px;bottom:62px;font:400 21px/1 M,monospace;color:#938FB8;letter-spacing:.04em}
.ch{flex:none}
.ax{font:400 15px M,monospace;fill:#938FB8}.lab{font:500 19px M,monospace}
</style><body><div class="frame"></div><div class="in"><div class="txt"><div class="k">${esc(kicker)}</div><h1>${title}</h1><p class="sub">${esc(subtitle)}</p></div>${withChart ? `<div class="ch">${chart(430, 300)}</div>` : ''}</div><div class="url">masonsal.dev</div></body>`;

function shoot(html, out) {
  const tmp = join(tmpdir(), `og-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.html`);
  writeFileSync(tmp, html, 'utf8');
  try {
    execFileSync(EDGE, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=1200,630',
      '--virtual-time-budget=4000', '--allow-file-access-from-files', `--screenshot=${out}`, pathToFileURL(tmp).href], { stdio: 'ignore' });
  } finally { rmSync(tmp, { force: true }); }
  console.log('wrote', out);
}

mkdirSync(join(root, 'public/og'), { recursive: true });
const site = await import(pathToFileURL(join(root, 'src/site.js')).href).then(m => m.site);
shoot(page({ kicker: site.name.replace('/', ' / '), title: esc(site.title).replace(', and ', ',<br>and '), subtitle: site.description, withChart: false }), join(root, 'public/og/site.png'));
for (const f of readdirSync(join(root, 'src/posts')).filter(f => f.endsWith('.mdx'))) {
  const fm = frontmatter(join(root, 'src/posts', f));
  shoot(page({ kicker: site.name.replace('/', ' / '), title: esc(fm.title).replace(', ', ',<br>'), subtitle: fm.subtitle || '', withChart: f === 'memory-not-context.mdx' }), join(root, 'public/og', f.replace(/\.mdx$/, '.png')));
}
