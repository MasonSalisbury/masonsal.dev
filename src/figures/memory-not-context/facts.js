/* How long a fact has to survive: the coding task's 120 turns, each planted fact as arcs from the turn it is
   given to the turns where hidden cases need it. Turns and case counts are from the benchmark's own ledger
   (AgentContextExperiment/bench/hledger2/script/ledger_facts.csv); the 'far' set is the fact-to-turn links carrying
   the 70 cases whose newest fact is 1M or more estimated tokens back (script/ledger.csv with script/calibration.csv).
   progress: facts draw in the order they are given. cues: 'rules' | 'corrections' | 'revived' | 'far'.
   Hover, focus or tap a fact name to read it; a tap holds until the reader moves on. */
import { S, H, svg, seg, ease, draw, cls } from '../lib.js';

/* key, name, chip, given turn, cases, kind (chat | ref), arcs [from, to], extra marks, plain words */
const FACTS = [
  { k: 'end', name: 'End-date rule', chip: 'end date', at: 2, cases: 54, to: [24, 27, 62, 65, 68, 81, 87, 90, 101, 102],
    say: 'An end date includes that day. Told once in chat.' },
  { k: 'void', name: 'Void handling', chip: 'void', at: 4, cases: 51, to: [5, 9, 21, 29, 41, 47, 49, 61, 64, 68, 69, 82, 90, 101, 104],
    say: 'Transactions marked VOID are ignored by every command.' },
  { k: 'total', name: 'Total line', chip: 'total line', at: 5, cases: 24, to: [50, 88], more: [[50, 88]], marks: [50],
    say: 'Balance reports print no total. Reversed at turn 50: the total is back, with a new rule line.' },
  { k: 'reg', name: 'Register code rule', chip: 'register code', at: 6, cases: 26, to: [21, 26, 27, 30, 46, 101, 102],
    say: 'The register shows a transaction’s code before its description.' },
  { k: 'csv', name: 'Multi-commodity CSV', chip: 'CSV', at: 8, cases: 24, to: [69, 71, 90],
    say: 'In CSV, several commodities in one cell are joined with a plus sign. Given long before CSV is built.' },
  { k: 'payee', name: 'Payee frequency', chip: 'payees', at: 10, cases: 15, to: [67],
    say: 'Payees are listed most used first. Given 57 turns before the command is built.' },
  { k: 'spike', name: 'Weekly spike', chip: 'weekly', at: 11, cases: 18, to: [63, 74], ref: true,
    say: 'How the real program lays out weekly reports, found in a throwaway experiment that is deleted a turn later.' },
  { k: 'value', name: 'Valuation', chip: 'valuation', at: 13, cases: 20, to: [85, 86, 87], more: [[15, 85], [15, 86], [15, 87]], marks: [15, 85],
    say: 'Market value reports: built at turn 13, dropped at 15 with the reason why, brought back at 85.' },
  { k: 'acct', name: 'Account order', chip: 'accounts', at: 23, cases: 21, to: [61, 62],
    say: 'Accounts are listed in the order they first appear in the file.' },
  { k: 'vcorr', name: 'Void correction', chip: 'void fix', at: 29, cases: 16, to: [41, 64, 68],
    say: 'A correction: only unmarked VOID transactions are ignored.' },
  { k: 'width', name: 'Width layout', chip: 'width', at: 32, cases: 43, to: [101, 102, 103, 104], ref: true,
    say: 'How the real program lays out a register at a given width. Studied at turn 32, built at 101 to 104.' },
  { k: 'stmt', name: 'Statement layout', chip: 'statements', at: 34, cases: 46, to: [81, 82, 83, 90], ref: true,
    say: 'Balance sheet and income statement layout. Studied at turn 34, built at 81 to 83 and 90.' },
];
const GROUPS = {
  rules: ['end', 'reg', 'payee', 'acct', 'total', 'csv'],
  corrections: ['void', 'vcorr', 'total'],
  revived: ['value'],
};
const FAR = { end: [68, 87, 101, 102], width: [101, 102, 103, 104], reg: [101, 102], value: [85, 86, 87], void: [101, 104] };
const NOTES = {
  rules: 'House rules, each said once in chat: end date, register code, payees, account order, total line, CSV.',
  corrections: 'Corrections: void handling is narrowed at turn 29, and the total line is reversed at turn 50.',
  revived: 'Valuation is built at turn 13, dropped at 15 and brought back at 85.',
  far: '70 of the 290 memory cases were needed more than a million tokens after they were given.',
};

export default function build(body, figEl) {
  const W = 360, Hh = 206, L = 8, R = 8, BASE = 182;
  const X = turn => L + (turn - 1) / 119 * (W - L - R);
  const s = svg(body, W, Hh, 'The coding task’s 120 turns. Twelve facts are given between turn 2 and turn 34 and needed again as late as turn 104; the real program is removed at turn 41. For example the end-date rule is given at turn 2 and needed at ten later turns up to 102, and the width layout is studied at turn 32 and used at turns 101 to 104.');

  S('line', { x1: L, x2: W - R, y1: BASE, y2: BASE, class: 'ax2' }, s);
  [1, 21, 41, 61, 81, 101, 120].forEach(tn => S('line', { x1: X(tn), x2: X(tn), y1: BASE, y2: BASE + 4, class: 'ax2' }, s));
  S('text', { x: L, y: BASE + 17, class: 'tx', text: 'turn 1' }, s);
  S('text', { x: X(81), y: BASE + 17, 'text-anchor': 'middle', class: 'tx', text: '81' }, s);
  S('text', { x: W - R, y: BASE + 17, 'text-anchor': 'end', class: 'tx', text: '120' }, s);
  const gone = S('g', { class: 'gone' }, s);
  S('line', { x1: X(41), x2: X(41), y1: 14, y2: BASE + 4, class: 'dash' }, gone);
  S('text', { x: X(41) + 4, y: 10, class: 'tx', text: 'real program removed' }, gone);
  S('text', { x: X(41), y: BASE + 17, 'text-anchor': 'middle', class: 'tx', text: '41' }, gone);

  const arcPath = (a, b) => {
    const x1 = X(a), x2 = X(b), ry = 7 + (b - a) * 1.5;
    return `M${x1.toFixed(1)} ${BASE}A${((x2 - x1) / 2).toFixed(1)} ${ry.toFixed(1)} 0 0 1 ${x2.toFixed(1)} ${BASE}`;
  };
  const gArcs = S('g', { class: 'arcs' }, s);
  const items = FACTS.map((f, i) => {
    const g = S('g', { class: 'fact' + (f.ref ? ' ref' : '') }, gArcs);
    const far = FAR[f.k] || [];
    const arcs = f.to.map(b => [f.at, b]).concat(f.more || []).map(([a, b]) => {
      const el = S('path', { d: arcPath(a, b), pathLength: 1, class: 'arc' + (far.includes(b) ? ' far' : '') }, g);
      return el;
    });
    const dot = S('circle', { cx: X(f.at), cy: BASE, r: 2.4, class: 'dot' }, g);
    const marks = (f.marks || []).map(m => S('circle', { cx: X(m), cy: BASE, r: 2.4, class: 'dot ring' }, g));
    return { f, i, g, arcs, dot, marks };
  });

  const bar = H('div', 'chips', body);
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Facts, in the order they are given');
  const out = H('div', 'fnote say', body);
  H('div', 'leg', body, '<span class="k-chat"><i></i>said in chat</span><span class="k-ref"><i></i>studied from the real program</span>');

  let t = 0, cue = null, hover = null, pin = null, pinT = 0;
  const span = f => {
    const all = f.to.slice().sort((a, b) => a - b);
    return all.length > 1 ? `needed at turns ${all[0]} to ${all[all.length - 1]}` : `needed at turn ${all[0]}`;
  };
  function paint() {
    const sel = hover || pin;
    const set = sel ? [sel] : (cue && GROUPS[cue]) || null;
    const farOn = !sel && cue === 'far';
    cls(figEl, 'has-hi', !!set);
    cls(figEl, 'far-on', farOn);
    items.forEach(it => {
      cls(it.g, 'hi', !!set && set.includes(it.f.k));
      cls(it.btn, 'hi', !!set && set.includes(it.f.k) || (farOn && !!FAR[it.f.k]));
      it.btn.setAttribute('aria-pressed', pin === it.f.k ? 'true' : 'false');
    });
    if (sel) {
      const f = FACTS.find(x => x.k === sel);
      out.innerHTML = `<b>${f.name}.</b> Given at turn ${f.at}, ${span(f)}. ${f.cases} cases depend on it. ${f.say}`;
    } else if (cue && NOTES[cue]) out.textContent = NOTES[cue];
    else out.textContent = 'Each arc runs from the turn a fact is given to a turn where hidden tests need it. Pick a fact to read it.';
  }
  items.forEach(it => {
    const b = H('button', 'chip' + (it.f.ref ? ' ref' : ''), bar);
    b.type = 'button';
    b.textContent = it.f.chip;
    b.setAttribute('aria-label', `${it.f.name}, given at turn ${it.f.at}, ${it.f.cases} cases`);
    it.btn = b;
    const on = () => { hover = it.f.k; paint(); }, off = () => { if (hover === it.f.k) { hover = null; paint(); } };
    b.addEventListener('pointerenter', on); b.addEventListener('pointerleave', off);
    b.addEventListener('focus', on); b.addEventListener('blur', off);
    b.addEventListener('click', () => { pin = pin === it.f.k ? null : it.f.k; pinT = t; hover = pin; paint(); });
    it.g.addEventListener('pointerenter', on); it.g.addEventListener('pointerleave', off);
  });

  return {
    progress(v) {
      t = v;
      if (pin && Math.abs(t - pinT) > 0.08) { pin = null; hover = null; }
      items.forEach(it => {
        const a = 0.03 + it.i * 0.07, k = seg(t, a, a + 0.11), e = ease(k);
        it.arcs.forEach(p => draw(p, e));
        it.dot.setAttribute('opacity', seg(k, 0, 0.15).toFixed(2));
        it.marks.forEach(m => m.setAttribute('opacity', seg(k, 0.6, 0.9).toFixed(2)));
        cls(it.g, 'pre', k <= 0);
        cls(it.btn, 'pre', k <= 0);
      });
      gone.setAttribute('opacity', (0.35 + 0.65 * seg(t, 0.03, 0.12)).toFixed(2));
      paint();
    },
    cue(name) { cue = name; paint(); },
  };
}
