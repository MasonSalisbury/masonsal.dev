/* Home: a fan of light behind the title draws in, then follows the pointer like a beam (on phones it sweeps once).
   The lamp lights whichever entry crosses the reading line. The featured post's scope draws the two real context
   traces once when it comes into view, and can then be scrubbed with the pointer. */
import './site.js';
import './deco.js';
import { trackView } from './track.js';
trackView('home');
import { S, ease, clamp, pts } from '../figures/lib.js';
import traces from '../figures/memory-not-context/data/traces.json' with { type: 'json' };

const html = document.documentElement;
const D = window.Deco;
const reduce = () => !!(window.AGSite && window.AGSite.reduce);
const lamps = [...document.querySelectorAll('[data-lamp]')];
const frames = new Map();
if (D) document.querySelectorAll('[data-frame]').forEach(el => frames.set(el, D.frame(el)));

/* ---------- featured scope ---------- */
function scope(host) {
  const W = 420, Hh = 200, L = 34, R = 8, T = 12, B = 8;
  const X = x => L + (x / traces.turns) * (W - L - R), Y = k => Hh - B - (k / 1000) * (Hh - T - B);
  const s = S('svg', { viewBox: `0 0 ${W} ${Hh}`, role: 'img', 'aria-label': 'Context size over the coding task: OpenCode climbs to about 848k tokens three times; the memory system stays under about 230k' }, host);
  [[0, '0'], [200, '200k'], [500, '500k'], [1000, '1M']].forEach(([k, l]) => {
    S('line', { x1: L, x2: W - R, y1: Y(k), y2: Y(k), class: k === 200 ? 'ax dash' : 'ax' }, s);
    S('text', { x: L - 5, y: Y(k) + 3.5, 'text-anchor': 'end', class: 'tx', text: l }, s);
  });
  const id = 'hs' + Math.random().toString(36).slice(2, 7);
  const clip = S('rect', { x: 0, y: 0, width: 0, height: Hh }, S('clipPath', { id }, s));
  const g = S('g', { 'clip-path': `url(#${id})` }, s);
  S('polyline', { class: 'ln c-oc', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4, 'stroke-linejoin': 'round', points: pts(traces.runs['h2-default-1'].pts, X, Y) }, g);
  S('polyline', { class: 'ln c-mem glow', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linejoin': 'round', points: pts(traces.runs['h2-levels-1'].pts, X, Y) }, g);
  const head = S('line', { y1: T, y2: Hh - B, class: 'head', opacity: 0 }, s);
  return {
    el: s,
    progress(p) { clip.setAttribute('width', (L + clamp(p) * (W - L)).toFixed(1)); },
    cursor(f) { head.setAttribute('opacity', f == null ? 0 : 1); if (f != null) { head.setAttribute('x1', X(f * traces.turns)); head.setAttribute('x2', X(f * traces.turns)); } },
    frac(clientX) { const r = s.getBoundingClientRect(); return clamp(((clientX - r.left) / r.width * W - L) / (W - L - R)); },
  };
}
const host = document.querySelector('[data-scope]');
const sc = host ? scope(host) : null;
let drawn = false, t0 = 0;
function intro(ts) {
  if (!t0) t0 = ts;
  const q = Math.min(1, (ts - t0) / 2600);
  sc.progress(ease(q));
  if (q < 1) requestAnimationFrame(intro);
}
if (sc) {
  sc.el.addEventListener('pointermove', e => { if (drawn) sc.cursor(sc.frac(e.clientX)); });
  sc.el.addEventListener('pointerleave', () => sc.cursor(null));
}

/* ---------- hero fan ---------- */
const fanSvg = document.querySelector('.hero-fan');
const fan = D && fanSvg ? D.fan(fanSvg, { rays: 31, cx: 500, cy: 560, r0: 70, r1: 540, arcs: [150, 158, 360], viewBox: '0 0 1000 560' }) : null;
if (fan) {
  let aimed = false;
  requestAnimationFrame(() => requestAnimationFrame(() => fan.show()));
  if (!reduce()) {
    let s0 = 0;
    const sweep = ts => {
      if (!s0) s0 = ts;
      const q = (ts - s0) / 3600;
      if (q >= 1 || aimed) { if (!aimed) fan.aim(null); return; }
      fan.aim(172 - 164 * ease(q), Math.sin(Math.PI * q) * 0.9);
      requestAnimationFrame(sweep);
    };
    setTimeout(() => requestAnimationFrame(sweep), 1300);
  }
  addEventListener('pointermove', e => {
    if (reduce() || e.pointerType === 'touch') return;
    const deg = fan.angleAt(e.clientX, e.clientY);
    aimed = true;
    fan.aim(deg, deg == null ? 0 : 0.95);
  }, { passive: true });
}

/* ---------- "blog posts": now and then "posts" drops away and the b in blog turns into something else ---------- */
const blog = document.querySelector('[data-blog]');
if (blog && !reduce() && !html.classList.contains('still')) {
  const b = blog.querySelector('.bl-b'), posts = blog.querySelector('.bl-posts');
  const WORDS = ['nonsense ', 'vibe ', 'claude ', 'whimsy ', 'shower thought ', 'justifying a $100 monthly subscription ',
    'developing AI psychosis ', 'atrophying skills ', 'side quest ', 'yap ', 'hubris ', 'scope creep ', 'artisanal slop ', 'doing a breakthrough '];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const type = async (to, per) => {
    while (b.textContent.length) { b.textContent = b.textContent.slice(0, -1); await wait(per * 0.6); }
    for (const ch of to) { b.textContent += ch; await wait(per); }
  };
  let order = [];
  (async function loop() {
    await wait(3200);
    for (;;) {
      if (!order.length) order = WORDS.map((w, i) => i).sort(() => Math.random() - 0.5);
      const word = WORDS[order.pop()];
      if (document.hidden) { await wait(2000); continue; }
      posts.classList.add('gone'); b.classList.add('alt');
      await wait(350);
      await type(word, Math.max(22, 70 - word.length));
      await wait(2400 + word.length * 40);
      await type('b', 28);
      b.classList.remove('alt'); posts.classList.remove('gone');
      await wait(5200 + Math.random() * 5000);
    }
  })();
}

/* ---------- lamp + rail ---------- */
const rail = document.querySelector('.rail'), ctx = rail && rail.getContext ? rail.getContext('2d') : null;
function drawRail() {
  if (!ctx) return;
  const d = Math.min(2, devicePixelRatio || 1), W = rail.clientWidth || 20, H = rail.clientHeight || 100;
  rail.width = Math.round(W * d); rail.height = Math.round(H * d);
  ctx.setTransform(d, 0, 0, d, 0, 0);
  const cs = getComputedStyle(html), max = document.documentElement.scrollHeight - innerHeight;
  const f = max > 0 ? Math.min(1, scrollY / max) : 0, x = Math.min(10, W / 2);
  ctx.fillStyle = cs.getPropertyValue('--rule'); ctx.fillRect(x - 1, 0, 2, H);
  ctx.fillStyle = cs.getPropertyValue('--brass'); ctx.fillRect(x - 1, 0, 2, f * H);
  ctx.beginPath(); ctx.moveTo(x, f * H - 4); ctx.lineTo(x + 4, f * H); ctx.lineTo(x, f * H + 4); ctx.lineTo(x - 4, f * H); ctx.closePath();
  ctx.fillStyle = cs.getPropertyValue('--bg'); ctx.fill(); ctx.strokeStyle = cs.getPropertyValue('--brass'); ctx.lineWidth = 1.2; ctx.stroke();
}
function check() {
  const vh = innerHeight, line = vh * 0.5;
  lamps.forEach(el => {
    const r = el.getBoundingClientRect(), lit = r.top < line && r.bottom > vh * 0.25;
    const was = el.classList.contains('lit');
    el.classList.toggle('lit', lit); el.classList.toggle('glow-on', lit);
    const f = frames.get(el); if (f && lit && !was) f.ignite();
  });
  if (sc && !drawn) {
    const r = host.getBoundingClientRect();
    if (r.top < vh * 0.9 && r.bottom > 0) { drawn = true; if (reduce() || html.classList.contains('still')) sc.progress(1); else requestAnimationFrame(intro); }
  }
  if (fanSvg) fanSvg.style.opacity = Math.max(0, 1 - scrollY / (vh * 0.8)).toFixed(3);
  drawRail();
}
// the about card's frame is lit from the start
const about = document.querySelector('.about-card'); if (about && frames.get(about)) { about.classList.add('glow-on'); frames.get(about).ignite(); }
let q = false;
addEventListener('scroll', () => { if (q) return; q = true; requestAnimationFrame(() => { q = false; check(); }); }, { passive: true });
addEventListener('resize', () => { frames.forEach(f => f.resize()); check(); });
document.addEventListener('ag:theme', drawRail);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => frames.forEach(f => f.resize()));
check();
