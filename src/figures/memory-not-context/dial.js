/* One history, three moments: six history blocks (backend work, environment debugging), each kept as one line,
   a paragraph or in full. As the agent's focus moves, the blocks trade detail and the total stays level.
   progress: every block a paragraph at first, moment 1 by 0.3, moment 2 by 0.74, moment 3 by 0.92.
   cues: 'debug' pulls the picture forward to moment 1, 'fixed' to moment 2 (never backwards), and light the blocks
   in question. Tap a block to cycle its level, or use the three moment buttons; the reader's choice holds until
   progress moves by more than 0.08. A sketch: nothing here is measured. */
import { H, seg, ease, lerp, clamp, cls } from '../lib.js';

const BLOCKS = [
  { k: 'be', kind: 'Backend work', name: 'routes', sum: 'routes written' },
  { k: 'be', kind: 'Backend work', name: 'data model', sum: 'schema settled' },
  { k: 'be', kind: 'Backend work', name: 'handlers', sum: 'handlers done' },
  { k: 'env', kind: 'Environment debugging', name: 'tests fail', sum: 'hit an issue' },
  { k: 'env', kind: 'Environment debugging', name: 'the hunt', sum: 'worked on it' },
  { k: 'env', kind: 'Environment debugging', name: 'test setup', sum: "here's the fix" },
];
const LEVELS = ['one line', 'paragraph', 'in full'];
const MOMENTS = [
  [1, 1, 1, 1, 1, 1],
  [0, 0, 0, 2, 2, 2],
  [2, 2, 2, 0, 0, 0],
  [1, 2, 2, 0, 0, 1],
];
const CAPTIONS = [
  'One history, cut into blocks. Each can be kept as one line, a paragraph or in full.',
  '<b>Debugging the environment.</b> Backend work shrinks to a line each. The debugging stays in full.',
  '<b>Fixed, back to the backend.</b> Backend work returns in full. The debugging collapses to three lines.',
  '<b>Back to testing.</b> The test setup opens up a little, because it matters again.',
];
const CUSTOM = '<b>Your pick.</b> Give one block more detail and another has to give some up.';
const NOW = ['writing backend code', 'debugging the environment', 'writing backend code', 'running the tests'];
const NOW_K = ['be', 'env', 'be', 'env'];
const CUE_T = { debug: 0.45, fixed: 0.78 };
const MAXL = 6, UNIT = 6, BASE = 20, BUDGET = 21, CUR = 3, SCALE = 32;

const linesAt = lf => (lf <= 1 ? lerp(1, 3, lf) : lerp(3, MAXL, lf - 1));
const levelsAt = t => {
  const a = ease(seg(t, 0.14, 0.3)), b = ease(seg(t, 0.6, 0.74)), c = ease(seg(t, 0.82, 0.92));
  return MOMENTS[0].map((v, i) => lerp(lerp(lerp(v, MOMENTS[1][i], a), MOMENTS[2][i], b), MOMENTS[3][i], c));
};
const momentAt = t => (t < 0.22 ? 0 : t < 0.67 ? 1 : t < 0.87 ? 2 : 3);
// fake text: line widths in percent, fixed per block and line
const lineW = (i, j) => (j === MAXL - 1 ? 38 + ((i * 17) % 30) : 62 + ((i * 29 + j * 37) % 38));

export default function build(body) {
  const root = H('div', 'dx', body);
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'A sketch of one history at three moments. Six history blocks, three of backend work and three of environment debugging, each shown as one line, a paragraph or in full. The blocks trade detail as the agent moves between debugging, backend work and testing, and the total stays at about 100k tokens.');

  const bar = H('div', 'fbar', root);
  const mBtns = ['1 debugging', '2 fixed', '3 testing'].map((label, i) => {
    const b = H('button', 'fbtn', bar);
    b.type = 'button'; b.textContent = label;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => take(MOMENTS[i + 1].slice()));
    return b;
  });
  const cap = H('p', 'cap', root);
  cap.setAttribute('aria-live', 'polite');

  const strip = H('div', 'strip', root);
  const blocks = BLOCKS.map((d, i) => {
    const b = H('button', 'hb k-' + d.k, strip);
    b.type = 'button';
    H('span', 'nm', b).textContent = d.name;
    const tx = H('span', 'txl', b);
    const sum = H('span', 'sm', tx); sum.textContent = d.sum;
    const bars = [];
    for (let j = 0; j < MAXL; j++) {
      const l = H('i', '', tx);
      l.style.top = (9 + j * UNIT) + 'px';
      l.style.width = lineW(i, j) + '%';
      bars.push(l);
    }
    const lv = H('span', 'lv', b);
    b.addEventListener('click', () => { const u = shown.map(Math.round); u[i] = (u[i] + 1) % 3; take(u); });
    return { el: b, sum, bars, lv, level: -1 };
  });
  const cur = H('div', 'hcur', strip, '<span class="nm">current work</span><span class="txl"><i></i><i></i><i></i></span><span class="lv">in full</span>');
  const curNote = H('div', 'dnow', root);

  const bud = H('div', 'bud', root);
  const budHd = H('div', 'bud-h', bud, '<span class="k-be"><i></i>backend</span><span class="k-env"><i></i>debugging</span><b></b>');
  const budOut = budHd.querySelector('b');
  const track = H('div', 'bud-t', bud, '<i class="k-be"></i><i class="k-env"></i><i class="k-cur"></i><u></u>');
  const [segBe, segEnv, segCur, tick] = track.children;
  tick.style.left = ((BUDGET + CUR) / SCALE * 100).toFixed(1) + '%';
  segCur.style.width = (CUR / SCALE * 100).toFixed(1) + '%';

  let t = 0, cueName = null, user = null, tHold = 0, shown = MOMENTS[0].slice();

  function take(levels) { user = levels; tHold = t; render(); }

  function render() {
    const te = user ? t : Math.max(t, CUE_T[cueName] || 0);
    const lv = user || levelsAt(te);
    shown = lv;
    let moment = momentAt(te);
    if (user) moment = MOMENTS.findIndex(m => m.every((v, i) => v === user[i]));

    const units = { be: 0, env: 0 };
    blocks.forEach((b, i) => {
      const lf = lv[i], n = linesAt(lf), level = Math.round(lf);
      units[BLOCKS[i].k] += n;
      b.el.style.height = (BASE + (n - 1) * UNIT).toFixed(1) + 'px';
      const one = 1 - clamp(lf * 2);
      b.sum.style.opacity = one.toFixed(2);
      b.bars.forEach((l, j) => { l.style.opacity = (j === 0 ? 1 - one : clamp(n - j)).toFixed(2); });
      cls(b.el, 'is-full', lf > 1.5);
      cls(b.el, 'is-line', lf < 0.5);
      if (level !== b.level) {
        b.level = level;
        b.lv.textContent = LEVELS[level];
        b.el.setAttribute('aria-label', `${BLOCKS[i].kind}, ${BLOCKS[i].name}: shown ${level === 2 ? 'in full' : 'as ' + LEVELS[level]}. Press to change the level of detail.`);
      }
    });

    const total = units.be + units.env;
    segBe.style.width = (units.be / SCALE * 100).toFixed(1) + '%';
    segEnv.style.width = (units.env / SCALE * 100).toFixed(1) + '%';
    const ratio = total / BUDGET;
    const out = ratio > 1.15 ? 'over 100k tokens' : ratio < 0.8 ? 'well under 100k tokens' : 'about 100k tokens';
    if (budOut.textContent !== out) budOut.textContent = out;
    cls(bud, 'is-over', ratio > 1.15);
    cls(bud, 'is-under', ratio < 0.8);

    const html = moment < 0 ? CUSTOM : CAPTIONS[moment];
    if (cap.dataset.m !== String(moment)) { cap.dataset.m = String(moment); cap.innerHTML = html; }
    const nm = moment < 0 ? -1 : moment;
    cur.className = 'hcur' + (nm < 0 ? '' : ' k-' + NOW_K[nm]);
    const note = nm < 0 ? 'the agent is: wherever you say' : 'the agent is: ' + NOW[nm];
    if (curNote.textContent !== note) curNote.textContent = note;
    mBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(moment === i + 1)));
    cls(root, 'is-user', !!user);
  }

  render();
  return {
    progress(v) {
      t = v;
      if (user && Math.abs(v - tHold) > 0.08) user = null;
      render();
    },
    cue(name) {
      cueName = name;
      cls(root, 'cue-debug', name === 'debug');
      cls(root, 'cue-fixed', name === 'fixed');
      render();
    },
  };
}
