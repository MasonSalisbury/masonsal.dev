/* A quarter of the context: real context size on every model call for four setups, coding task on Haiku,
   with final score, cost and largest context in a small table under the chart.
   progress: lines draw by about 0.3, then score and cost count up. cues: 'area' shades under each line,
   'cost' lifts the cost column. Hover, drag or use the arrow keys to read all four lines at a turn. */
import { S, H, svg, clamp, seg, ease, eout, cls, pts, fmtK } from '../lib.js';
import traces from './data/traces.json' with { type: 'json' };

const SERIES = [
  { id: 'h2-levels-1', name: 'memory system', c: 'c-mem', score: 878, cost: 21.15 },
  { id: 'h2-default-1', name: 'OpenCode', c: 'c-oc', score: 834, cost: 34.87 },
  { id: 'h2-claude-1', name: 'Claude Code', c: 'c-cc', score: 817, cost: 35.51 },
  { id: 'h2-stock-1', name: 'early compaction', c: 'c-early', score: 764, cost: 10.21, faint: true },
];
const MAXCOST = 35.51;

export default function build(body) {
  const W = 360, Hh = 204, L = 36, R = 10, T = 14, B = 22, N = traces.turns;
  const X = x => L + (x / N) * (W - L - R);
  const Y = k => Hh - B - (k / 1000) * (Hh - T - B);

  const s = svg(body, W, Hh, 'Context size over 120 turns of the coding task for four setups. Memory system: largest context 231k, score 878 of 930, about $21. OpenCode: 848k, 834, about $35. Claude Code: 958k, 817, about $35. Early compaction: 200k, 764, about $10.');
  s.setAttribute('tabindex', '0');
  [[0, '0'], [200, '200k'], [500, '500k'], [1000, '1M']].forEach(([k, l]) => {
    S('line', { x1: L, x2: W - R, y1: Y(k), y2: Y(k), class: k === 200 ? 'ax dash' : 'ax' }, s);
    S('text', { x: L - 5, y: Y(k) + 3.5, 'text-anchor': 'end', class: 'tx', text: l }, s);
  });
  S('text', { x: L, y: Hh - 6, class: 'tx', text: 'turn 1' }, s);
  S('text', { x: W - R, y: Hh - 6, 'text-anchor': 'end', class: 'tx', text: 'turn 120' }, s);

  const uid = 'qt' + Math.random().toString(36).slice(2, 7);
  const clip = S('rect', { x: 0, y: 0, width: 0, height: Hh }, S('clipPath', { id: uid }, s));
  const plot = S('g', { 'clip-path': `url(#${uid})` }, s);
  // faint baseline first, the memory system last so it sits on top
  const order = [3, 2, 1, 0];
  order.forEach(i => {
    const d = SERIES[i], run = traces.runs[d.id];
    const g = S('g', { class: d.c + (d.faint ? ' q-faint' : '') }, plot);
    const p = pts(run.pts, X, Y);
    const first = run.pts[0][0], last = run.pts[run.pts.length - 1][0];
    S('polygon', { class: 'q-area', points: `${X(first).toFixed(1)},${Y(0)} ${p} ${X(last).toFixed(1)},${Y(0)}` }, g);
    S('polyline', { class: i === 0 ? 'ln glow' : 'ln', 'stroke-width': i === 0 ? 1.8 : 1.2, points: p }, g);
    d.run = run;
  });
  // short names only where the chart has room for them
  S('text', { x: X(20) - 4, y: Y(640), 'text-anchor': 'end', class: 'tx-c c-oc', text: 'OpenCode' }, plot);
  S('text', { x: X(44) + 4, y: Y(905), class: 'tx-c c-cc', text: 'Claude Code' }, plot);
  const head = S('line', { y1: T, y2: Hh - B, class: 'q-head', opacity: 0 }, s);

  const tbl = H('table', 'q-tbl', body,
    '<thead><tr><th scope="col">setup</th><th scope="col">score</th><th scope="col" class="q-cost">cost</th><th scope="col" data-k="hd">largest</th></tr></thead><tbody>' +
    SERIES.map((d, i) => `<tr class="${d.c}${d.faint ? ' q-faint' : ''}"><th scope="row"><i></i>${d.name}</th><td data-k="s${i}">–</td><td class="q-cost"><span data-k="c${i}">–</span><i class="q-bar" data-k="b${i}"></i></td><td data-k="x${i}">–</td></tr>`).join('') +
    '</tbody>');

  const el = k => tbl.querySelector(`[data-k="${k}"]`);
  const at = (run, x) => { let v = run.pts[0][1]; for (const p of run.pts) { if (p[0] <= x) v = p[1]; else break; } return v; };

  let t = 0, pinned = null;
  function table() {
    const drawn = t >= 0.3, c = eout(seg(t, 0.32, 0.82));
    SERIES.forEach((d, i) => {
      el('s' + i).textContent = c > 0 ? Math.round(d.score * c) : '–';
      el('c' + i).textContent = c > 0 ? '$' + (d.cost * c).toFixed(2) : '–';
      el('b' + i).style.width = (d.cost / MAXCOST * c * 100).toFixed(1) + '%';
      el('x' + i).textContent = pinned != null ? fmtK(at(d.run, pinned)) : drawn ? fmtK(d.run.peak) : '–';
    });
    el('hd').textContent = pinned != null ? 'turn ' + Math.max(1, Math.ceil(pinned)) : 'largest';
    head.setAttribute('opacity', pinned != null ? 1 : 0);
    if (pinned != null) { head.setAttribute('x1', X(pinned)); head.setAttribute('x2', X(pinned)); }
  }
  const fromEvent = e => { const r = s.getBoundingClientRect(); if (!r.width) return null; return clamp(((e.clientX - r.left) / r.width * W - L) / (W - L - R)) * N; };
  const pin = e => { if (t < 0.3) return; pinned = fromEvent(e); table(); };
  s.addEventListener('pointermove', pin);
  s.addEventListener('pointerdown', pin);
  s.addEventListener('pointerleave', () => { pinned = null; table(); });
  s.addEventListener('blur', () => { pinned = null; table(); });
  s.addEventListener('keydown', e => {
    if (t < 0.3) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const step = (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 10 : 1);
      pinned = clamp((pinned == null ? N / 2 : Math.ceil(pinned)) + step, 1, N); table(); e.preventDefault();
    } else if (e.key === 'Escape') { pinned = null; table(); }
  });

  return {
    progress(v) {
      t = v;
      if (t < 0.3) pinned = null;
      clip.setAttribute('width', (L + ease(seg(t, 0.02, 0.3)) * (W - L)).toFixed(1));
      table();
    },
    cue(name) {
      cls(body, 'q-area-on', name === 'area');
      cls(body, 'q-cost-on', name === 'cost');
    },
  };
}
