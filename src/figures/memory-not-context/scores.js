/* The scores, two views in one figure.
   1. By phase: four small panels (task x model), cases passed at the end of each later phase, one line per harness,
      y axis zoomed to the range shown, final values at the line ends.
   2. Final split: final score as two aligned bars per run, ordinary cases and memory-dependent cases, one scale.
   progress: lines draw, then the view swaps and the bars grow (ordinary first, then memory).
   cues: 'lines' and 'split' emphasise within a view, 'coding' picks out the coding/Haiku group.
   Buttons pick a view or a plain table; the reader's choice holds until progress moves on by more than 0.08. */
import { S, H, svg, seg, ease, draw, cls } from '../lib.js';

const NAMES = { mem: 'memory system', oc: 'OpenCode', cc: 'Claude Code', early: 'early compaction', cx: 'Codex' };
/* runs: [harness, totals at the end of each later phase, ordinary passed, memory-dependent passed] */
const PANELS = [
  { id: 'bh', title: 'Business, Haiku', phases: [2, 3, 4], dom: [320, 770], grid: [400, 700], ord: 610, mem: 194, runs: [
    ['mem', [338, 557, 752], 583, 169], ['cc', [337, 540, 740], 577, 163], ['early', [341, 545, 716], 587, 129], ['oc', [337, 541, 705], 582, 123]] },
  { id: 'bl', title: 'Business, Luna', phases: [2, 3, 4], dom: [320, 770], grid: [400, 700], ord: 610, mem: 194, runs: [
    ['mem', [339, 559, 749], 571, 178], ['cx', [333, 522, 691], 567, 124]] },
  { id: 'ch', title: 'Coding, Haiku', phases: [3, 4, 5, 6], dom: [510, 890], grid: [600, 800], ord: 640, mem: 290, runs: [
    ['mem', [550, 759, 829, 878], 605, 273], ['oc', [549, 764, 796, 834], 622, 212], ['cc', [535, 717, 785, 817], 607, 210], ['early', [530, 704, 783, 764], 604, 160]] },
  { id: 'cl', title: 'Coding, Luna', phases: [3, 4, 5, 6], dom: [510, 890], grid: [600, 800], ord: 640, mem: 290, runs: [
    ['mem', [541, 753, 822, 865], 609, 256], ['cx', [519, 700, 714, 722], 583, 139]] },
];
const NOTE = {
  phase: 'Cases passed by the end of each phase. Earlier phases left out: every setup was within 20 cases of the others.',
  split: 'Left bar: ordinary cases. Right bar: memory-dependent cases. One scale for every bar.',
  table: 'Final scores, single runs.',
};

export default function build(body, figEl) {
  const W = 360, Hh = 250;
  const bar = H('div', 'fbar', body);
  const mkBtn = label => { const b = H('button', 'fbtn', bar); b.type = 'button'; b.textContent = label; b.setAttribute('aria-pressed', 'false'); return b; };
  const bPhase = mkBtn('by phase'), bSplit = mkBtn('final split'), bTable = mkBtn('show table');

  const s = svg(body, W, Hh, 'Final scores. Business task on Haiku, out of 804: memory system 752, Claude Code 740, early compaction 716, OpenCode 705. Business on Luna: memory system 749, Codex 691. Coding task on Haiku, out of 930: memory system 878, OpenCode 834, Claude Code 817, early compaction 764. Coding on Luna: memory system 865, Codex 722. Ordinary cases are about level; the gap is in memory-dependent cases, for example 273 of 290 for the memory system on coding with Haiku against 212, 210 and 160.');

  /* ---- view 1: phase panels ---- */
  const gPhase = S('g', { class: 'view v-phase' }, s);
  const PW = 176, PH = 122, PL = 24, PR = 26, PT = 20, PB = 100;
  const lines = [];
  const pPanels = PANELS.map((p, pi) => {
    const x0 = (pi % 2) * (PW + 8), y0 = Math.floor(pi / 2) * (PH + 6);
    const g = S('g', { class: 'panel fade' }, gPhase);
    const X = i => x0 + PL + i / (p.phases.length - 1) * (PW - PL - PR);
    const Y = v => y0 + PB - (v - p.dom[0]) / (p.dom[1] - p.dom[0]) * (PB - PT);
    S('text', { x: x0, y: y0 + 11, class: 'tx-b', text: p.title }, g);
    p.grid.forEach(v => {
      S('line', { x1: x0 + PL, x2: x0 + PW - PR, y1: Y(v), y2: Y(v), class: 'ax' }, g);
      S('text', { x: x0 + PL - 4, y: Y(v) + 3.5, 'text-anchor': 'end', class: 'tx', text: String(v) }, g);
    });
    p.phases.forEach((ph, i) => {
      S('line', { x1: X(i), x2: X(i), y1: y0 + PB, y2: y0 + PB + 3, class: 'ax2' }, g);
      S('text', { x: X(i), y: y0 + PB + 14, 'text-anchor': 'middle', class: 'tx', text: i === 0 ? 'phase ' + ph : String(ph) }, g);
    });
    /* end labels, pushed apart so they stay readable where lines finish close together */
    const ends = p.runs.map(([h, vals]) => ({ h, v: vals[vals.length - 1], y: Y(vals[vals.length - 1]) })).sort((a, b) => a.y - b.y);
    const want = ends.map(e => e.y);
    for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 11);
    const shift = ends.reduce((a, e, i) => a + e.y - want[i], 0) / ends.length;
    const up = Math.min(shift, ends[0].y - (y0 + PT - 8));
    ends.forEach(e => { e.y -= up; });
    /* memory system drawn last so it sits on top */
    p.runs.slice().reverse().forEach(([h, vals]) => {
      const gl = S('g', { class: 'c-' + h + ' run' + (h === 'mem' ? ' is-mem' : '') }, g);
      const path = S('polyline', { class: h === 'mem' ? 'ln glow' : 'ln', 'stroke-width': h === 'mem' ? 1.9 : 1.2, pathLength: 1,
        points: vals.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ') }, gl);
      const e = ends.find(q => q.h === h);
      const dot = S('circle', { cx: X(vals.length - 1), cy: Y(e.v), r: h === 'mem' ? 2.4 : 1.8, class: 'f-cur' }, gl);
      const lab = S('text', { x: x0 + PW - PR + 5, y: e.y + 3.5, class: 'tx-c', text: String(e.v) }, gl);
      lines.push({ pi, path, dot, lab });
    });
    return g;
  });

  /* ---- view 2: final split ---- */
  const gSplit = S('g', { class: 'view v-split' }, s);
  const SC = 0.27, OX = 32, MX = 214;
  S('text', { x: OX, y: 10, class: 'tx', text: 'ordinary' }, gSplit);
  S('text', { x: MX, y: 10, class: 'tx', text: 'memory-dependent' }, gSplit);
  const bars = [];
  let y = 16;
  const sPanels = PANELS.map((p, pi) => {
    const g = S('g', { class: 'panel fade' }, gSplit);
    S('text', { x: 0, y: y + 11, class: 'tx-b', text: p.title }, g);
    S('text', { x: OX + p.ord * SC, y: y + 11, 'text-anchor': 'end', class: 'tx', text: 'of ' + p.ord }, g);
    S('text', { x: MX, y: y + 11, class: 'tx', text: 'of ' + p.mem }, g);
    y += 15;
    p.runs.forEach(([h, vals, o, m]) => {
      const gr = S('g', { class: 'c-' + h + (h === 'mem' ? ' is-mem' : '') }, g);
      S('rect', { x: OX, y, width: p.ord * SC, height: 7, class: 'track' }, gr);
      S('rect', { x: MX, y, width: p.mem * SC, height: 7, class: 'track' }, gr);
      const ro = S('rect', { x: OX, y, width: 0, height: 7, class: 'f-cur seg-o' }, gr);
      const rm = S('rect', { x: MX, y, width: 0, height: 7, class: 'f-cur seg-m' }, gr);
      const tot = S('text', { x: OX - 6, y: y + 7.5, 'text-anchor': 'end', class: 'tx-c', text: String(vals[vals.length - 1]) }, gr);
      const lab = S('text', { x: W, y: y + 7.5, 'text-anchor': 'end', class: 'tx-c', text: o + ' + ' + m }, gr);
      bars.push({ pi, ro, rm, tot, lab, wo: o * SC, wm: m * SC });
      y += 12;
    });
    y += 5;
    return g;
  });

  /* ---- table ---- */
  let rows = '';
  PANELS.forEach(p => {
    rows += `<tr class="grp"><th colspan="4" scope="colgroup">${p.title} <span>of ${p.ord + p.mem}</span></th></tr>`;
    p.runs.forEach(([h, vals, o, m]) => { rows += `<tr class="c-${h}"><th scope="row">${NAMES[h]}</th><td><b>${vals[vals.length - 1]}</b></td><td>${o}</td><td>${m}</td></tr>`; });
  });
  const table = H('table', 'tbl', body, `<thead><tr><th scope="col">setup</th><th scope="col">total</th><th scope="col">ordinary</th><th scope="col">memory</th></tr></thead><tbody>${rows}</tbody>`);
  table.hidden = true;

  H('div', 'leg', body, Object.keys(NAMES).map(h => `<span class="c-${h}"><i></i>${NAMES[h]}</span>`).join(''));
  const note = H('div', 'fnote', body);

  let t = 0, pick = null, pickT = 0, showTable = false;
  function render() {
    const auto = t < 0.51 ? 'phase' : 'split';
    const view = pick || auto;
    const tp = pick ? 1 : t, ts = pick ? 1 : t;
    const oPhase = pick ? (view === 'phase' ? 1 : 0) : 1 - seg(t, 0.47, 0.51);
    const oSplit = pick ? (view === 'split' ? 1 : 0) : seg(t, 0.51, 0.55);
    gPhase.style.opacity = oPhase.toFixed(2); gPhase.style.display = oPhase > 0 ? '' : 'none';
    gSplit.style.opacity = oSplit.toFixed(2); gSplit.style.display = oSplit > 0 ? '' : 'none';
    lines.forEach(l => {
      const a = 0.03 + l.pi * 0.05, k = seg(tp, a, a + 0.24);
      draw(l.path, ease(k));
      l.path.style.visibility = k > 0 ? '' : 'hidden';
      const o = seg(k, 0.9, 1).toFixed(2);
      l.dot.setAttribute('opacity', o); l.lab.setAttribute('opacity', o);
    });
    bars.forEach(b => {
      const d = b.pi * 0.02;
      b.ro.setAttribute('width', (b.wo * ease(seg(ts, 0.54 + d, 0.68 + d))).toFixed(1));
      b.rm.setAttribute('width', (b.wm * ease(seg(ts, 0.70 + d, 0.84 + d))).toFixed(1));
      const o = seg(ts, 0.84 + d, 0.9 + d).toFixed(2);
      b.tot.setAttribute('opacity', o); b.lab.setAttribute('opacity', o);
    });
    s.style.display = showTable ? 'none' : '';
    table.hidden = !showTable;
    bPhase.setAttribute('aria-pressed', !showTable && view === 'phase' ? 'true' : 'false');
    bSplit.setAttribute('aria-pressed', !showTable && view === 'split' ? 'true' : 'false');
    bTable.setAttribute('aria-pressed', showTable ? 'true' : 'false');
    bTable.textContent = showTable ? 'hide table' : 'show table';
    note.textContent = NOTE[showTable ? 'table' : view];
    note.hidden = showTable;
    figEl.dataset.view = showTable ? 'table' : view;
  }
  const choose = v => () => { pick = v; showTable = false; pickT = t; render(); };
  bPhase.addEventListener('click', choose('phase'));
  bSplit.addEventListener('click', choose('split'));
  bTable.addEventListener('click', () => { showTable = !showTable; pickT = t; render(); });

  return {
    progress(v) {
      t = v;
      if ((pick || showTable) && Math.abs(t - pickT) > 0.08) { pick = null; showTable = false; }
      render();
    },
    cue(name) {
      cls(figEl, 'cue-lines', name === 'lines');
      cls(figEl, 'cue-split', name === 'split');
      [pPanels, sPanels].forEach(list => list.forEach((g, i) => cls(g, 'is-dim', name === 'coding' && PANELS[i].id !== 'ch')));
    },
  };
}
