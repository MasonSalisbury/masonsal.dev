/* The strip at the top of a post: one long history, oldest on the left, now on the right. Attention drifts along
   it; whatever is near the focus stands in full, the rest settles into a paragraph or a single line. Move the
   pointer over it to steer the focus yourself. Decorative (aria-hidden); the post explains the idea in words. */
import { S, clamp, lerp } from '../figures/lib.js';

export function heroStrip(host) {
  const W = 440, Hh = 250, L = 4, R = 4, BASE = 214, N = 46, RECENT = 7;
  const bw = (W - L - R) / N, LEVEL = [5, 34, 150];
  const s = S('svg', { viewBox: `0 0 ${W} ${Hh}`, 'aria-hidden': 'true', focusable: 'false' }, host);
  S('line', { x1: L, x2: W - R, y1: BASE + 6, y2: BASE + 6, class: 'hax' }, s);
  S('text', { x: L, y: BASE + 24, text: 'oldest' }, s);
  S('text', { x: W - R, y: BASE + 24, 'text-anchor': 'end', text: 'now' }, s);
  const focusLine = S('line', { y1: 26, y2: BASE + 6, class: 'hfocus' }, s);
  const focusTxt = S('text', { y: 16, 'text-anchor': 'middle', text: 'attention' }, s);
  // each bar has a fixed "size" so the strip isn't uniform
  const bars = [];
  for (let i = 0; i < N; i++) {
    const k = 0.72 + 0.28 * Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1);
    bars.push({ el: S('rect', { x: (L + i * bw + 1).toFixed(1), width: (bw - 2).toFixed(1), rx: 1, class: i >= N - RECENT ? 'hb now' : 'hb' }, s), k, h: LEVEL[0] });
  }
  const still = document.documentElement.classList.contains('still');
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let focus = 0.3, target = 0.3, pointer = null, visible = true, raf = 0, t0 = performance.now();

  function frame(now, snap) {
    const t = (now - t0) / 1000;
    // without a pointer the focus wanders: two slow sines, never the same loop twice in a row
    target = pointer != null ? pointer : 0.42 + 0.34 * Math.sin(t * 0.21) + 0.1 * Math.sin(t * 0.53 + 1.3);
    focus = snap ? target : lerp(focus, target, 0.06);
    const f = clamp(focus, 0.02, (N - RECENT - 1) / N);
    const fx = L + f * (W - L - R);
    focusLine.setAttribute('x1', fx.toFixed(1)); focusLine.setAttribute('x2', fx.toFixed(1));
    focusTxt.setAttribute('x', clamp(fx, 34, W - 34).toFixed(1));
    bars.forEach((b, i) => {
      const recent = i >= N - RECENT, d = Math.abs((i + 0.5) / N - f);
      const lv = recent ? 2 : d < 0.07 ? 2 : d < 0.19 ? 1 : 0;
      const goal = LEVEL[lv] * (lv === 0 ? 1 : b.k);
      b.h = snap ? goal : lerp(b.h, goal, 0.12);
      b.el.setAttribute('y', (BASE - b.h).toFixed(1)); b.el.setAttribute('height', b.h.toFixed(1));
      if (!recent) b.el.classList.toggle('near', lv === 2);
    });
  }
  const loop = now => { raf = 0; frame(now, false); if (visible && !reduce() && !still) raf = requestAnimationFrame(loop); };
  const kick = () => { if (!raf && visible && !reduce() && !still) raf = requestAnimationFrame(loop); };
  frame(performance.now(), true);
  if (window.IntersectionObserver) new IntersectionObserver(es => { visible = es[0].isIntersecting; kick(); }).observe(host);
  s.addEventListener('pointermove', e => { const r = s.getBoundingClientRect(); pointer = clamp((e.clientX - r.left) / r.width); if (reduce() || still) frame(performance.now(), true); });
  s.addEventListener('pointerleave', () => { pointer = null; });
  kick();
}
