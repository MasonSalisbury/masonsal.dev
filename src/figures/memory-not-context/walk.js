/* Walking through a rebuild: one drawing that transforms over six steps. Illustrative; only the sizes are real
   (rebuild near 200k, about 50k of recent work kept, a memory block of up to about 70k).
   The whole picture is a pure function of g = (step - 1) + u, where u runs 0..1 inside a step.
   progress maps t onto the six steps (step 5 gets the most room). cues s1..s6 nudge to a step.
   Back / Next take over until progress moves by more than 0.08. */
import { S, H, svg, clamp, seg, ease, lerp, draw, cls, reduced } from '../lib.js';

const BOUNDS = [0, 0.13, 0.29, 0.46, 0.61, 0.89, 1];
const CAPS = [
  'The working agent’s context fills to 200k tokens.',
  'All but the last 50k is cut into turns and tasks, each summarised in a line and in a paragraph.',
  'Each task settles at a level, one expands into its turns, and the block stops at about 70k.',
  'Work resumes. The memory agent appends a memory, then answers a recall the agent asks for.',
  'At 200k again the old block is thrown out. The new one is built from the whole history.',
  'One big task could get its own small memory agent and a slice of the budget.',
];
// tasks as [first turn, last turn] over 19 turn cells; task 4 grows and task 5 arrives at the second rebuild
const TASKS = [[0, 2], [3, 4], [5, 9], [10, 11], [14, 18]];
const T4_END = 13;
// block layouts: [task index, width, level] or [task index, [[width, level], ...]] for a task expanded into turns
const BLOCK_A = [[0, 8, 1], [1, 22, 2], [2, [[5, 1], [11, 2], [23, 3], [11, 2], [5, 1]]], [3, 22, 2]];
const BLOCK_B = [[0, 8, 1], [1, 8, 1], [2, 22, 2], [3, [[6, 1], [11, 2], [20, 3], [11, 2]]], [4, 22, 2]];
const LEVEL_OP = [0, 0.16, 0.38, 0.75];

export default function build(body) {
  const W = 360, Hh = 196, X0 = 10, WY = 24, WH = 20, CY = 78, RY = 150, BW = 119;
  const cx = i => X0 + 16 * i, cx2 = i => cx(i) + 14;

  const bar = H('div', 'fbar', body);
  const back = H('button', 'fbtn', bar, 'Back'), next = H('button', 'fbtn', bar, 'Next');
  back.type = next.type = 'button';
  const stepN = H('span', 'w-n', bar, 'step 1 of 6');

  const s = svg(body, W, Hh, 'Six steps. 1: the context fills to 200k. 2: the memory agent keeps the last 50k as is and sorts the rest into turns and tasks, each with a one-line and a paragraph summary. 3: it builds a memory block of up to about 70k, with each task at its own level. 4: work resumes and recovered memories are appended as notes. 5: at 200k again the old block is thrown out and a new one is built from the whole history. 6, an idea that is not built: a big task gets its own memory agent.');
  const cap = H('p', 'w-cap', body, CAPS[0]);
  const o = (el, v) => el.setAttribute('opacity', clamp(v).toFixed(3));
  const tx = (x, y, text, c, anchor, parent) => S('text', { x, y, class: c || 'tx', 'text-anchor': anchor, text }, parent || s);

  // ---- the working agent's context window
  tx(X0, 15, 'working agent’s context');
  const kTxt = tx(350, 15, '0k', 'tx-b', 'end');
  S('rect', { x: X0, y: WY, width: 340, height: WH, class: 'ax' }, s);
  const wOld = S('rect', { x: X0, y: WY, height: WH, width: 0, class: 'w-work' }, s);
  const tail1 = S('rect', { y: WY, height: WH, width: 0, class: 'w-tail' }, s);
  const work2 = S('rect', { x: 214, y: WY, height: WH, width: 0, class: 'w-work' }, s);
  const tail2 = S('rect', { y: WY, height: WH, width: 85, class: 'w-tail on' }, s);
  const lblBlock = tx(X0, 54, 'memory block', 'tx-c c-mem');
  const lblTail = tx(267, 54, 'recent 50k');
  const lblRoom = tx(216, 54, 'room for notes');

  // ---- the memory agent: turns, tasks, the two summaries of each task
  const mem = S('g', { class: 'c-mem' }, s);
  const memLbl = tx(X0, 71, 'memory agent', 'tx-b');
  const status = tx(X0 + 88, 71, 'idle', 'w-status');
  const cells = [];
  for (let i = 0; i < 19; i++) cells.push(S('rect', { x: cx(i), y: CY, width: 14, height: 12, class: 'w-cell' }, s));
  const tasks = TASKS.map(([a, b]) => ({
    a, b,
    br: S('path', { class: 's-cur' }, mem),
    one: S('rect', { x: cx(a), y: 102, height: 4, class: 's-cur' }, mem),
    par: S('g', null, mem),
  }));
  tasks.forEach(tk => {
    tk.box = S('rect', { x: cx(tk.a), y: 109, height: 13, class: 's-cur' }, tk.par);
    tk.l1 = S('line', { x1: cx(tk.a) + 3, y1: 113.5, y2: 113.5, class: 's-cur' }, tk.par);
    tk.l2 = S('line', { x1: cx(tk.a) + 3, y1: 117.5, y2: 117.5, class: 's-cur' }, tk.par);
  });
  const setTask = (tk, x2) => {
    const x = cx(tk.a);
    tk.br.setAttribute('d', `M${x},93v4H${x2.toFixed(1)}v-4`);
    tk.one.setAttribute('width', (x2 - x).toFixed(1));
    tk.box.setAttribute('width', (x2 - x).toFixed(1));
    tk.l1.setAttribute('x2', (x2 - 3).toFixed(1));
    tk.l2.setAttribute('x2', (x + (x2 - x) * 0.6).toFixed(1));
    tk.mid = (x + x2) / 2;
  };
  const rowLbl = [tx(350, 88, 'turns', 'tx', 'end'), tx(350, 108, 'one line each', 'tx', 'end'), tx(350, 120, 'a paragraph each', 'tx', 'end')];

  // ---- memory blocks: built in the lower row, then lifted into the window
  function mkBlock(spec) {
    const g = S('g', { class: 'c-mem' }, s);
    S('rect', { x: X0, y: 0, width: BW, height: WH, class: 's-cur w-frame' }, g);
    const segs = [], mids = [];
    let x = X0;
    spec.forEach(([task, w, level]) => {
      const x0 = x;
      const parts = Array.isArray(w) ? w : [[w, level]];
      parts.forEach(([pw, pl], j) => {
        segs.push({ el: S('rect', { x, y: 0, height: WH, width: 0, class: 'f-cur', 'fill-opacity': LEVEL_OP[pl] }, g), x, w: pw });
        x += pw + (j < parts.length - 1 ? 1 : 0);
      });
      if (Array.isArray(w)) segs.push({ el: S('rect', { x: x0, y: WH + 2, height: 1.5, width: 0, class: 'f-cur' }, g), x: x0, w: x - x0 });
      mids.push({ task, x: (x0 + x) / 2, x0, x1: x });
      x += 2;
    });
    return { g, segs, mids, grow(p) { const f = p * BW; segs.forEach(sg => sg.el.setAttribute('width', clamp(f - (sg.x - X0), 0, sg.w).toFixed(1))); } };
  }
  const conA = S('g', { class: 'c-mem' }, s), conB = S('g', { class: 'c-mem' }, s);
  const blockA = mkBlock(BLOCK_A), blockB = mkBlock(BLOCK_B);
  const xOut = [S('path', { d: `M${X0},0L${X0 + BW},${WH}`, pathLength: 1, class: 'w-x' }, blockA.g), S('path', { d: `M${X0},${WH}L${X0 + BW},0`, pathLength: 1, class: 'w-x' }, blockA.g)];
  const mkCon = (g, glow) => S('path', { pathLength: 1, class: glow ? 'ln glow' : 'ln', 'stroke-width': 1 }, g);
  const consA = blockA.mids.map(() => mkCon(conA)), consB = blockB.mids.map(() => mkCon(conB, true));
  const setCon = (el, tk, m) => el.setAttribute('d', `M${tk.mid.toFixed(1)},124L${m.x.toFixed(1)},${RY - 2}`);
  const budget = S('g', null, s);
  tx(X0, RY + WH + 13, 'memory block', 'tx-c c-mem', null, budget);
  S('line', { x1: X0 + BW + 1.5, x2: X0 + BW + 1.5, y1: RY - 4, y2: RY + WH + 14, class: 'ax2 dash' }, budget);
  tx(X0 + BW + 5, RY + WH + 13, 'up to 70k', 'tx', null, budget);

  // ---- notes appended between rebuilds
  const notes = S('g', { class: 'c-mem' }, s);
  const note1 = S('rect', { width: 5, height: WH, class: 'f-cur glow' }, notes);
  const ask = S('path', { d: `M295.5,${WY + WH}V56`, pathLength: 1, class: 'ln', 'stroke-width': 1 }, notes);
  const note2 = S('rect', { width: 5, height: WH, class: 'f-cur glow' }, notes);

  // ---- step 5: not from the old block
  const gone = S('g', { class: 'c-early' }, s);
  const goneLbl = tx(344, 142, 'old block, thrown out', 'tx-c', 'end', gone);
  const notFrom = S('g', null, gone);
  S('line', { x1: 219, x2: 137, y1: RY + 10, y2: RY + 10, class: 's-cur dash' }, notFrom);
  S('path', { d: `M173,${RY + 5}l10,10m0,-10l-10,10`, class: 's-cur', 'stroke-width': 1.4 }, notFrom);
  const notTxt = tx(344, 188, 'not from the old block', 'tx-c', 'end', gone);
  const fromTxt = tx(X0, 188, 'from the whole history', 'tx-c c-mem');

  // ---- step 6: an idea, drawn dashed
  const idea = S('g', { class: 'c-mem w-idea' }, s);
  const big = TASKS[2];
  const iRect = S('rect', { x: cx(big[0]) - 3, y: 74, width: cx2(big[1]) - cx(big[0]) + 6, height: 51, class: 's-cur' }, idea);
  const iMid = (cx(big[0]) + cx2(big[1])) / 2;
  const iLine = S('line', { x1: iMid, x2: iMid, y1: 125, y2: RY - 2, class: 's-cur' }, idea);
  const iBox = S('g', null, idea);
  S('rect', { x: iMid - 46, y: RY - 2, width: 92, height: 22, class: 's-cur' }, iBox);
  tx(iMid, RY + 13, 'its own agent', 'tx-c', 'middle', iBox);
  const sliceB = blockB.mids[2];
  const iSlice = S('rect', { x: sliceB.x0 - 2, y: WY - 3, width: sliceB.x1 - sliceB.x0 + 4, height: WH + 6, class: 's-cur' }, idea);
  const iTxt = tx(iMid, 188, 'and a slice of the budget', 'tx-c', 'middle', idea);

  function render(step, u) {
    const g = step - 1 + clamp(u), ge = Math.max(0, g - 1e-4);
    const P = (a, b) => seg(g, a, b), E = (a, b) => ease(seg(g, a, b));

    // window
    const fill1 = E(0.05, 0.9) * 340;
    const swap1 = E(2.65, 2.9), out2 = P(4.82, 4.9), swap2 = E(4.86, 4.97);
    wOld.setAttribute('width', Math.min(fill1, 255).toFixed(1));
    o(wOld, lerp(1, 0.6, P(1, 1.3)) * (1 - P(2.6, 2.75)));
    tail1.setAttribute('width', clamp(fill1 - 255, 0, 85).toFixed(1));
    tail1.setAttribute('x', lerp(265, 129, swap1).toFixed(1));
    cls(tail1, 'on', g >= 1);
    o(tail1, 1 - out2);
    work2.setAttribute('width', (119 * P(3.05, 3.95) + 17 * E(4, 4.08)).toFixed(1));
    o(work2, 1 - out2);
    tail2.setAttribute('x', lerp(265, 129, swap2).toFixed(1));
    o(tail2, P(4.8, 4.86));
    kTxt.textContent = Math.round(200 * E(0.05, 0.9) - 80 * swap1 + 70 * P(3.05, 3.95) + 10 * E(4, 4.08) - 80 * swap2) + 'k';
    o(lblBlock, P(2.88, 2.96) * (1 - P(4.1, 4.16)) + P(4.95, 5));
    lblTail.setAttribute('x', (g < 4.83 ? lerp(267, 131, swap1) : 131).toFixed(1));
    o(lblTail, P(1.05, 1.2) * (1 - P(4.76, 4.82)) + P(4.95, 5));
    o(lblRoom, P(2.9, 2.98) * (1 - P(3.05, 3.12)) + P(4.95, 5));

    // memory agent
    o(memLbl, lerp(0.5, 1, P(1, 1.1)));
    status.textContent = '· ' + (ge < 1 ? 'idle' : ge < 2 ? 'sorting the history' : ge < 2.95 ? 'building the block' : ge < 3.2 ? 'watching'
      : ge < 3.55 ? 'appends a memory' : ge < 4 ? 'answers a recall' : ge < 4.97 ? 'rebuilding' : 'watching');
    cells.forEach((c, i) => {
      const first = i < 12, a = first ? 1.1 + i * 0.025 : 4.3 + (i - 12) * 0.02;
      const m = E(a, a + 0.14);
      const from = first ? X0 + 21.25 * i : 129 + (i - 12) * 19.4;
      c.setAttribute('transform', `translate(${((from - cx(i)) * (1 - m)).toFixed(1)},${((WY - CY) * (1 - m)).toFixed(1)})`);
      o(c, P(a, a + 0.05));
      cls(c, 'on', g >= 4.55 && g < 4.99);
    });
    tasks.forEach((tk, j) => {
      const late = j === 4, d = j * 0.05;
      setTask(tk, j === 3 ? lerp(cx2(tk.b), cx2(T4_END), E(4.45, 4.55)) : cx2(tk.b));
      o(tk.br, late ? P(4.48, 4.56) : P(1.45 + d, 1.55 + d));
      o(tk.one, late ? P(4.52, 4.6) : P(1.65 + d, 1.75 + d));
      o(tk.par, late ? P(4.56, 4.64) : P(1.78 + d, 1.9 + d));
    });
    const lblOut = 1 - P(4.22, 4.3);
    o(rowLbl[0], P(1.2, 1.3) * lblOut); o(rowLbl[1], P(1.7, 1.8) * lblOut); o(rowLbl[2], P(1.85, 1.95) * lblOut);

    // first block: built, lifted into the window, later thrown out
    const ghost = E(4.1, 4.3);
    blockA.grow(P(2.12, 2.6));
    blockA.g.setAttribute('transform', `translate(${(215 * ghost).toFixed(1)},${(lerp(RY, WY, E(2.65, 2.9)) + (RY - WY) * ghost).toFixed(1)})`);
    o(blockA.g, P(2.04, 2.1) * lerp(1, 0.5, ghost) * (1 - P(5, 5.12)));
    xOut.forEach((x, i) => draw(x, P(4.26 + i * 0.04, 4.36 + i * 0.04)));
    consA.forEach((c, i) => { setCon(c, tasks[blockA.mids[i].task], blockA.mids[i]); draw(c, P(2 + i * 0.03, 2.15 + i * 0.03)); });
    o(conA, 1 - P(2.6, 2.7));
    o(budget, P(2.02, 2.1) * (1 - P(2.6, 2.7)));

    // notes
    const n1 = E(3.2, 3.38), n2 = E(3.7, 3.85);
    note1.setAttribute('x', lerp(290, 242, n1).toFixed(1)); note1.setAttribute('y', lerp(46, WY, n1).toFixed(1));
    o(note1, P(3.24, 3.32) * (1 - out2));
    draw(ask, P(3.55, 3.66)); o(ask, 1 - P(3.85, 3.95));
    note2.setAttribute('x', 293); note2.setAttribute('y', lerp(46, WY, n2).toFixed(1));
    o(note2, P(3.74, 3.8) * (1 - out2));

    // second block: built from every task, never from the old block
    blockB.grow(P(4.6, 4.82));
    blockB.g.setAttribute('transform', `translate(0,${lerp(RY, WY, swap2).toFixed(1)})`);
    o(blockB.g, P(4.52, 4.56));
    consB.forEach((c, i) => { setCon(c, tasks[blockB.mids[i].task], blockB.mids[i]); draw(c, P(4.52 + i * 0.015, 4.64 + i * 0.015)); });
    o(conB, 1 - P(4.86, 4.95));
    const s5out = 1 - P(5, 5.1);
    o(goneLbl, P(4.28, 4.36) * s5out);
    o(notFrom, P(4.62, 4.7) * s5out);
    o(fromTxt, P(4.62, 4.72) * s5out);
    o(notTxt, P(4.66, 4.76) * s5out);

    // the idea
    o(iRect, P(5.12, 5.28)); o(iLine, P(5.28, 5.42)); o(iBox, P(5.38, 5.55)); o(iSlice, P(5.52, 5.68)); o(iTxt, P(5.58, 5.74));

    stepN.textContent = `step ${step} of 6`;
    cap.textContent = CAPS[step - 1];
    back.disabled = step <= 1; next.disabled = step >= 6;
  }

  let pT = 0, ovr = null, cueStep = null, raf = 0, shown = 1;
  const fromT = t => {
    let i = 0;
    while (i < 5 && t >= BOUNDS[i + 1]) i++;
    return [i + 1, clamp((t - BOUNDS[i]) / ((BOUNDS[i + 1] - BOUNDS[i]) * 0.88))];
  };
  function update() {
    let step, u;
    if (ovr) { step = ovr.step; u = ovr.u; }
    else {
      [step, u] = fromT(pT);
      if (cueStep && cueStep !== step) { step = cueStep; u = 1; }
    }
    shown = step;
    cls(cap, 'is-cue', !ovr && cueStep === step);
    render(step, u);
  }
  const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };
  function go(d) {
    const step = clamp(shown + d, 1, 6);
    stop();
    ovr = { step, u: 1, base: pT };
    if (!reduced()) {
      const t0 = performance.now(), dur = step === 5 ? 3600 : 1800;
      ovr.u = 0;
      const mine = ovr;
      const tick = now => {
        if (ovr !== mine) return;
        mine.u = clamp((now - t0) / dur);
        update();
        raf = mine.u < 1 ? requestAnimationFrame(tick) : 0;
      };
      raf = requestAnimationFrame(tick);
    }
    update();
  }
  back.addEventListener('click', () => go(-1));
  next.addEventListener('click', () => go(1));

  return {
    progress(v) {
      pT = v;
      if (ovr && Math.abs(v - ovr.base) > 0.08) { ovr = null; stop(); }
      update();
    },
    cue(name) {
      const m = /^s([1-6])$/.exec(name || '');
      cueStep = m ? +m[1] : null;
      update();
    },
  };
}
