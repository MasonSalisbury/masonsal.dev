/* Shared helpers for post figures.
   A figure builder is `build(body, figEl) -> { progress(t), cue(name), resize?(), theme?() }`.
   - progress(t): t runs 0..1 as the reader moves through the figure's paragraphs (or as narration plays).
     It must be a pure function of t: scrolling back, seeking and reduced motion (t = 1) all land on the same picture.
   - cue(name): the sentence being read names a cue (or null when none). Use it for emphasis, never for the only
     way to reach a state. */
export const NS = 'http://www.w3.org/2000/svg';
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const eout = t => 1 - Math.pow(1 - t, 3);
export const lerp = (a, b, t) => a + (b - a) * t;
export const fmtK = v => (v >= 1000 ? (v / 1000).toFixed(v % 1000 ? 2 : 0).replace(/\.?0+$/, '') + 'M' : Math.round(v) + 'k');

/** SVG element. `text` sets textContent; null attributes are skipped. */
export function S(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  if (attrs) for (const k in attrs) { if (attrs[k] == null) continue; if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); }
  if (parent) parent.appendChild(e);
  return e;
}
/** HTML element with a class and optional innerHTML (only ever pass trusted, hard-coded markup). */
export function H(tag, cls, parent, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  if (parent) parent.appendChild(e);
  return e;
}
/** Root <svg> for a figure body, with an accessible label. */
export function svg(body, w, h, label) {
  const s = S('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': label || '' });
  body.appendChild(s);
  return s;
}
/** Draw a path in from 0..1. The path needs pathLength="1". */
// A line not yet drawn is hidden outright: with round ends, a dash of length zero still shows as a dot at the line's
// start (two of them sat in the rebuild walkthrough before their step).
export const draw = (el, p) => { const q = clamp(p); el.style.strokeDasharray = '1 1'; el.style.strokeDashoffset = String(1 - q); el.style.visibility = q > 0 ? '' : 'hidden'; };
export const cls = (el, c, on) => { if (el) el.classList.toggle(c, !!on); };
export const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** True below the 900px breakpoint, where figures sit inline at full column width. */
export const narrow = () => typeof matchMedia === 'function' && !matchMedia('(min-width: 900px)').matches;
/** Polyline points string from [[x,y],...] through scale functions. */
export const pts = (arr, X, Y) => arr.map(p => X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' ');
