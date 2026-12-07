/* Six for six: the middle version against the best stock setup on memory-dependent cases, six single runs.
   Bars are share of the maximum (194 business, 290 coding) so the two tasks compare; labels are raw counts.
   progress: pairs pop in one at a time and the tally counts up. cues: 'all' lights all six, 'models' lights the model names. */
import { S, H, svg, seg, ease, cls } from '../lib.js';

const GROUPS = [
  { task: 'Business task', max: 194, rows: [
    ['Haiku', 173, 129, 'early compaction', 'c-early'],
    ['Luna', 182, 124, 'Codex', 'c-cx'],
    ['DS V4.1 Flash', 185, 175, 'OpenCode', 'c-oc'],
  ] },
  { task: 'Coding task', max: 290, rows: [
    ['Haiku', 235, 212, 'OpenCode', 'c-oc'],
    ['Luna', 247, 139, 'Codex', 'c-cx'],
    ['DS V4.1 Flash', 290, 284, 'OpenCode', 'c-oc'],
  ] },
];

export default function build(body, figEl) {
  const W = 360, L = 92, BW = 136, BH = 7, PITCH = 36, HEAD = 22;
  const Hh = 2 * HEAD + 6 * PITCH + 6;
  const s = svg(body, W, Hh, 'Memory-dependent cases passed, middle version against the best stock setup. Business task out of 194: Haiku 173 against 129 for early compaction, Luna 182 against 124 for Codex, DeepSeek 185 against 175 for OpenCode. Coding task out of 290: Haiku 235 against 212 for OpenCode, Luna 247 against 139 for Codex, DeepSeek 290 against 284 for OpenCode. The middle version is ahead in all six.');

  const pairs = [];
  let y = 0;
  GROUPS.forEach(g => {
    S('text', { x: 0, y: y + 13, class: 'tx-b', text: g.task }, s);
    S('text', { x: L + BW, y: y + 13, 'text-anchor': 'end', class: 'tx', text: 'all ' + g.max }, s);
    const top = y + HEAD - 3;
    S('line', { x1: L, x2: L, y1: top, y2: top + 3 * PITCH - 8, class: 'ax' }, s);
    S('line', { x1: L + BW, x2: L + BW, y1: top, y2: top + 3 * PITCH - 8, class: 'ax dash' }, s);
    y += HEAD;
    g.rows.forEach(([model, mid, stock, who, c]) => {
      const grp = S('g', { class: 'pair' }, s);
      const name = S('text', { x: L - 8, y: y + 13, 'text-anchor': 'end', class: 'tx model', text: model }, grp);
      const wm = mid / g.max * BW, ws = stock / g.max * BW;
      const gm = S('g', { class: 'c-v2' }, grp);
      const bm = S('rect', { x: L, y: y + 1, width: 0, height: BH, class: 'f-cur bar-mid' }, gm);
      const lm = S('text', { x: L + wm + 5, y: y + 8.5, class: 'tx-c', text: String(mid) }, gm);
      const gs = S('g', { class: c + ' stock' }, grp);
      const bs = S('rect', { x: L, y: y + 13, width: 0, height: BH, class: 'f-cur' }, gs);
      const ls = S('text', { x: L + ws + 5, y: y + 20.5, class: 'tx-c', text: stock + ' ' + who }, gs);
      pairs.push({ grp, name, bm, lm, bs, ls, wm, ws });
      y += PITCH;
    });
  });

  const leg = H('div', 'leg', body, '<span class="c-v2"><i></i>middle version</span><span>below it: the best stock setup for that run</span>');
  const tally = H('div', 'fnote tally', body, '<b data-k="n">0</b> of 6 ahead');
  const nEl = tally.querySelector('[data-k="n"]');

  void leg;

  return {
    progress(t) {
      let done = 0;
      pairs.forEach((p, i) => {
        const a = 0.04 + i * 0.14, k = seg(t, a, a + 0.14);
        const e1 = ease(seg(k, 0, 0.7)), e2 = ease(seg(k, 0.25, 0.95));
        p.bm.setAttribute('width', (p.wm * e1).toFixed(1));
        p.bs.setAttribute('width', (p.ws * e2).toFixed(1));
        p.name.setAttribute('opacity', seg(k, 0, 0.2).toFixed(2));
        p.lm.setAttribute('opacity', seg(k, 0.6, 0.8).toFixed(2));
        p.ls.setAttribute('opacity', seg(k, 0.8, 1).toFixed(2));
        cls(p.grp, 'is-in', k >= 1);
        if (k >= 1) done++;
      });
      nEl.textContent = String(done);
      cls(tally, 'is-full', done === 6);
    },
    cue(name) {
      cls(figEl, 'cue-all', name === 'all');
      cls(figEl, 'cue-models', name === 'models');
    },
  };
}
