/* What came back. Top: the business task's 50 figures from deleted filings, one cell per figure, the first N
   filled for N recovered (which figures came back is not known, so cells carry no identity). Bottom: coding-task
   cases needed more than a million tokens after they were given, out of 70, as bars to scale.
   progress: top rows fill one after another, memory system last, then the bars. cues: 'filings' | 'far' dim the other part
   (the top is never dimmed before its rows have finished filling). */
import { S, H, svg, seg, ease, cls } from '../lib.js';

const ROWS = [
  ['early compaction', 'c-early', 1, 28],
  ['OpenCode', 'c-oc', 4, 37],
  ['Claude Code', 'c-cc', 26, 45],
  ['memory system', 'c-mem', 34, 65],
];

export default function build(body) {
  const W = 360, L = 112, MW = 212, RP = 20, HEAD = 20;
  const topH = HEAD + 4 * RP, Hh = topH + 14 + HEAD + 4 * RP + 2;
  const s = svg(body, W, Hh, 'Figures recovered from deleted filings, out of 50: memory system 34, Claude Code 26, OpenCode 4, early compaction 1. Coding-task cases needed more than a million tokens after they were given, out of 70: memory system 65, Claude Code 45, OpenCode 37, early compaction 28.');

  const gTop = S('g', { class: 'part fade' }, s);
  S('text', { x: 0, y: 12, class: 'tx-b', text: 'Figures from deleted filings' }, gTop);
  S('text', { x: W, y: 12, 'text-anchor': 'end', class: 'tx', text: 'of 50' }, gTop);
  const CP = MW / 50, top = [];
  ROWS.forEach(([name, c, n], i) => {
    const y = HEAD + i * RP;
    const g = S('g', { class: c }, gTop);
    S('text', { x: 0, y: y + 11, class: 'tx', text: name }, g);
    const cells = [];
    for (let k = 0; k < 50; k++) cells.push(S('rect', { x: (L + k * CP).toFixed(2), y: y + 2, width: (CP - 1.2).toFixed(2), height: 11, class: 'cell' }, g));
    const num = S('text', { x: W, y: y + 11, 'text-anchor': 'end', class: 'tx-c', text: '0' }, g);
    if (c === 'c-mem') cls(g, 'mem', true);
    top.push({ cells, num, n });
  });

  const y0 = topH + 14;
  const gBot = S('g', { class: 'part fade' }, s);
  S('text', { x: 0, y: y0 + 12, class: 'tx-b', text: 'Needed 1M+ tokens later' }, gBot);
  S('text', { x: W, y: y0 + 12, 'text-anchor': 'end', class: 'tx', text: 'of 70' }, gBot);
  const bot = [];
  ROWS.forEach(([name, c, , n], i) => {
    const y = y0 + HEAD + i * RP;
    const g = S('g', { class: c }, gBot);
    S('text', { x: 0, y: y + 11, class: 'tx', text: name }, g);
    S('rect', { x: L, y: y + 4, width: MW, height: 7, class: 'track' }, g);
    const bar = S('rect', { x: L, y: y + 4, width: 0, height: 7, class: 'f-cur' + (c === 'c-mem' ? ' glow' : '') }, g);
    const num = S('text', { x: W, y: y + 11, 'text-anchor': 'end', class: 'tx-c', text: '0' }, g);
    bot.push({ bar, num, n });
  });



  // The top part only steps back once its own rows have finished filling, however early the text moves on.
  const TOP_DONE = 0.38;
  let at = 0, cue = null;
  const dim = () => {
    cls(gTop, 'is-dim', cue === 'far' && at >= TOP_DONE);
    cls(gBot, 'is-dim', cue === 'filings');
  };

  return {
    progress(t) {
      at = t; dim();
      top.forEach((r, i) => {
        const a = 0.02 + i * 0.08, k = seg(t, a, a + (i === 3 ? 0.12 : 0.08));      // all four done by TOP_DONE
        const lit = Math.round(k * r.n);
        r.cells.forEach((c, j) => cls(c, 'on', j < lit));
        r.num.textContent = String(lit);
      });
      bot.forEach((r, i) => {
        const a = 0.42 + i * 0.04, k = ease(seg(t, a, a + 0.12));
        r.bar.setAttribute('width', (k * r.n / 70 * MW).toFixed(1));
        r.num.textContent = String(Math.round(k * r.n));
      });
    },
    cue(name) { cue = name; dim(); },
  };
}
