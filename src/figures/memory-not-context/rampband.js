/* Ramp vs band: real context size on every model call, coding task on Haiku.
   progress: the ramp draws first, then the band. cues: 'ramp' | 'band' dim the other line.
   Hover or drag to read both lines at a turn. */
import { S, H, svg, clamp, seg, ease, cls, pts, fmtK } from '../lib.js';
import traces from './data/traces.json' with { type: 'json' };

export default function build(body) {
  const W = 360, Hh = 232, L = 36, R = 10, T = 16, B = 24;
  const X = x => L + (x / traces.turns) * (W - L - R);
  const Y = k => Hh - B - (k / 1000) * (Hh - T - B);
  const oc = traces.runs['h2-default-1'], mem = traces.runs['h2-levels-1'];

  const s = svg(body, W, Hh, 'Context size over 120 turns: OpenCode as shipped climbs to about 848k tokens three times and drops after each compaction; the memory system stays between about 85k and 230k');
  [[0, '0'], [200, '200k'], [500, '500k'], [1000, '1M']].forEach(([k, l]) => {
    S('line', { x1: L, x2: W - R, y1: Y(k), y2: Y(k), class: k === 200 ? 'ax dash' : 'ax' }, s);
    S('text', { x: L - 5, y: Y(k) + 3.5, 'text-anchor': 'end', class: 'tx', text: l }, s);
  });
  S('text', { x: L, y: Hh - 7, class: 'tx', text: 'turn 1' }, s);
  S('text', { x: W - R, y: Hh - 7, 'text-anchor': 'end', class: 'tx', text: 'turn 120' }, s);

  const mkClip = id => { const cp = S('clipPath', { id }, s); return S('rect', { x: 0, y: 0, width: 0, height: Hh }, cp); };
  const uid = 'rb' + Math.random().toString(36).slice(2, 7);
  const clipOc = mkClip(uid + 'a'), clipMem = mkClip(uid + 'b');
  const gOc = S('g', { class: 'c-oc fade', 'clip-path': `url(#${uid}a)` }, s);
  const gMem = S('g', { class: 'c-mem fade', 'clip-path': `url(#${uid}b)` }, s);
  S('polyline', { class: 'ln', points: pts(oc.pts, X, Y) }, gOc);
  oc.events.forEach(([turn, before]) => S('text', { x: X(turn - 0.5), y: Y(before) - 5, 'text-anchor': 'middle', class: 'tx-c', text: fmtK(before) }, gOc));
  S('polyline', { class: 'ln glow', 'stroke-width': 1.8, points: pts(mem.pts, X, Y) }, gMem);

  const head = S('line', { y1: T, y2: Hh - B, class: 'head', opacity: 0 }, s);
  const out = H('div', 'readout', body, '<span>turn <b data-k="t">–</b></span><span class="c-oc">OpenCode <b data-k="oc">–</b></span><span class="c-mem">memory system <b data-k="mem">–</b></span>');
  const rd = k => out.querySelector(`[data-k="${k}"]`);
  const at = (run, x) => { let v = run.pts[0][1]; for (const p of run.pts) { if (p[0] <= x) v = p[1]; else break; } return v; };

  let t = 0, pinned = null;
  function readout() {
    const eo = ease(seg(t, 0.04, 0.5)), em = ease(seg(t, 0.5, 0.96));
    const drawnTo = pinned != null ? pinned : (em > 0 ? em : eo) * traces.turns;
    const x = clamp(drawnTo, 0, traces.turns);
    rd('t').textContent = Math.max(1, Math.ceil(x));
    rd('oc').textContent = seg(t, 0.04, 0.5) > 0 || pinned != null ? fmtK(at(oc, x)) : '–';
    rd('mem').textContent = seg(t, 0.5, 0.96) > 0 || pinned != null ? fmtK(at(mem, x)) : '–';
    head.setAttribute('opacity', pinned != null ? 1 : 0);
    if (pinned != null) { head.setAttribute('x1', X(x)); head.setAttribute('x2', X(x)); }
  }
  const fromEvent = e => { const r = s.getBoundingClientRect(); return clamp(((e.clientX - r.left) / r.width * W - L) / (W - L - R)) * traces.turns; };
  s.addEventListener('pointermove', e => { if (t < 0.96) return; pinned = fromEvent(e); readout(); });
  s.addEventListener('pointerleave', () => { pinned = null; readout(); });

  return {
    progress(v) {
      t = v;
      clipOc.setAttribute('width', (L + ease(seg(t, 0.04, 0.5)) * (W - L)).toFixed(1));
      clipMem.setAttribute('width', (L + ease(seg(t, 0.5, 0.96)) * (W - L)).toFixed(1));
      readout();
    },
    cue(name) {
      cls(gOc, 'is-dim', name === 'band');
      cls(gMem, 'is-dim', name === 'ramp');
    },
  };
}
