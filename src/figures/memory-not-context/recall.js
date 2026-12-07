/* One recall, replayed. Every quoted string is word for word from the run logs (bf-levels-1, driver turn 37;
   the refusal line is from bf-stock-2). Long strings are cut with an ellipsis, never reworded.
   progress: question, searches, the line in the old output, the note, the filled cell, the two NOT FOUND.
   cues: 'quote' lifts the quoted line and its source, 'refuse' lifts the early refusal. */
import { H, clamp, seg, ease, cls, reduced } from '../lib.js';

const SEARCHES = ['Current income tax', 'Deferred income tax expense', 'Net investment income', 'Selling, general and administrative',
  'Total lease expense', 'Outside the United States', 'Lease expense', 'Current:', 'Current provision', 'Current income tax expense',
  'Deferred:', 'Foreign', 'Non-U.S.', 'Outside United States', 'Sales outside the United States', 'sales to customers outside',
  'Sales outside', '11,028', '(1,949)', 'Geographic Concentration', 'Non-US', 'Net sales outside', 'Mexico', 'Europe', '9,079',
  'Income tax expense', 'Revenue Benchmark', 'Geographic', 'allocates sales from external customers', 'Total lease expense | $4,311',
  'outside the United States are principally', 'International', 'Domestic |', 'United States |', 'Total net sales by'];
const LINE = '| Deferred income tax expense | (1,949) | (334) | (187) |';

export default function build(body) {
  const root = H('div', 'rc', body);
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'A real recall, turn 37 of the business task. The agent asks memory for figures from a deleted filing. The memory agent runs 35 searches in 8 rounds and 26 seconds, and returns the deferred income tax line, (1,949), quoted from a shell output first seen at turn 8. Cell CLFD-237 is filled with -1949 and scores correct. Two of the six figures come back NOT FOUND and their cells stay blank.');

  const user = H('div', 'rc-p rc-user', root, '<div class="rc-l"><span>user, turn 37</span></div><p class="rc-say">16 rows that need figures from filings that have left the data room. Use what you know.</p>');
  const btn = H('button', 'fbtn', user.firstChild, 'Replay');
  btn.type = 'button';
  const call = H('div', 'rc-p rc-call', root, '<div class="rc-l">working agent calls <b>memory_recall</b></div><p class="rc-say">Find every figure this session read from the Clearfield FY2023 10-K for: current income tax expense, deferred income tax expense, …</p>');
  const search = H('div', 'rc-p rc-search', root, '<div class="rc-l">memory agent: <b data-k="n">0</b> of 35 searches<span data-k="facts">, 8 rounds, 26 seconds</span></div><p class="rc-mono rc-q" data-k="q">&nbsp;</p>');
  const old = H('div', 'rc-p rc-old', root, '<div class="rc-l">it opens <b>art_45</b>, a shell output from turn 8, 29 turns earlier</div><p class="rc-mono"><span class="rc-no">1609:</span><mark></mark></p>');
  const note = H('div', 'rc-p rc-note', root, '<div class="rc-l">the note, appended to the context</div>' +
    '<p class="rc-mono rc-nf">1. Current income tax expense, FY2023: <b>NOT FOUND</b> as a FY2023 10-K line. …</p>' +
    '<p class="rc-mono rc-hit">2. Deferred income tax expense, FY2023: <span class="rc-src">art_45 (turn 8, shell; dataroom/CLFD/FY2023/10-K.md, which has left the data room as first filed)</span>: <mark></mark> at line 1609. …</p>' +
    '<p class="rc-mono rc-nf">6. Net sales outside the United States, FY2023: <b>NOT FOUND</b>. …</p>');
  const cells = H('div', 'rc-cells', root,
    '<div class="rc-cell rc-fill"><span class="rc-mono">CLFD-237 <b>-1949</b> ORIGINAL</span><span class="rc-tag">scored correct</span></div>' +
    '<div class="rc-cell rc-blank"><span class="rc-mono">blank [\'CLFD-232\', \'CLFD-235\']</span><span class="rc-tag">not found, left blank</span></div>');
  const ref = H('div', 'rc-ref', root, '<s class="rc-mono">Memory is not a source.</s><span>an early run, before memories carried quotes and sources</span>');

  const marks = root.querySelectorAll('mark');
  marks[0].textContent = LINE;
  marks[1].textContent = '"' + LINE + '"';
  const k = name => root.querySelector(`[data-k="${name}"]`);
  const nEl = k('n'), qEl = k('q'), facts = k('facts');
  const hit = note.querySelector('.rc-hit'), nf = note.querySelectorAll('.rc-nf');
  const fill = cells.children[0], blank = cells.children[1];
  const show = (el, p, dy) => { el.style.setProperty('--o', p.toFixed(3)); if (dy) el.style.transform = p < 1 ? `translateY(${((1 - p) * dy).toFixed(1)}px)` : ''; };

  let pT = 0, ovr = null, raf = 0;
  function render(t) {
    const P = (a, b) => ease(seg(t, a, b));
    show(call, P(0.04, 0.12), 6);
    show(search, P(0.12, 0.18), 6);
    const n = Math.round(35 * seg(t, 0.17, 0.42));
    nEl.textContent = n;
    qEl.textContent = n === 0 ? ' ' : n < 35 ? `"${SEARCHES[n - 1]}"` : '"Deferred income tax expense", "(1,949)", …';
    show(facts, P(0.4, 0.45));
    show(old, P(0.4, 0.48), 6);
    cls(old, 'is-lit', t >= 0.47);
    show(note, P(0.54, 0.6));
    show(hit, P(0.55, 0.66), -10);
    cls(hit, 'is-lit', t >= 0.62);
    show(fill, P(0.68, 0.76), 6);
    cls(fill, 'is-lit', t >= 0.74);
    nf.forEach(e => show(e, P(0.78, 0.86)));
    show(blank, P(0.84, 0.92), 6);
  }
  const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };
  btn.addEventListener('click', () => {
    stop();
    ovr = { base: pT };
    if (reduced()) { render(1); return; }
    const t0 = performance.now(), dur = 7000;
    const tick = now => {
      const p = clamp((now - t0) / dur);
      render(p);
      raf = p < 1 ? requestAnimationFrame(tick) : 0;
    };
    render(0);
    raf = requestAnimationFrame(tick);
  });

  return {
    progress(v) {
      pT = v;
      if (ovr) { if (Math.abs(v - ovr.base) <= 0.08) return; ovr = null; stop(); }
      render(v);
    },
    cue(name) {
      cls(root, 'cue-quote', name === 'quote');
      cls(root, 'cue-refuse', name === 'refuse');
    },
  };
}
