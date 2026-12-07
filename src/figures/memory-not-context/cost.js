/* What the pure version cost: the first version re-picked every chunk's level on every user message.
   40 history chunks flicker between levels as a rewrite counter climbs to "70+"; the model's thinking trail is
   wiped at every rewrite; then all 40 chunks snap to one line each; last, the cache comparison lights.
   Real numbers only: more than 70 rewrites (12 rebuilds plus dozens of re-levels), about 40 chunks collapsed,
   81.3% against 96.7% of the prompt read from cache. Which chunk sits at which level is not data: it is a
   fixed hash of chunk index and rewrite number, so the picture is a pure function of t.
   cues: 'count' lights the counter, 'wipe' the emptied trail, 'collapse' shows the 40-chunk collapse. */
import { H, seg, ease, cls } from '../lib.js';

const CHUNKS = 40, REWRITES = 70, THOUGHTS = 4, T_COLLAPSE = 0.7;
const hash = (i, r) => { let h = (Math.imul(i + 1, 374761393) + Math.imul(r + 1, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return (h ^ (h >>> 16)) >>> 0; };
// a rewrite re-levels roughly half the chunks; the rest keep the level they had
function levelAt(i, r) {
  for (let k = r; k >= 1; k--) { const h = hash(i, k); if (h % 100 < 48) return (h >>> 8) % 3; }
  return i % 4 === 1 ? 1 : 2;
}
const ramp = t => REWRITES * Math.pow(seg(t, 0.05, 0.66), 1.8);

export default function build(body) {
  const root = H('div', 'cx', body);
  root.setAttribute('role', 'img');
  root.setAttribute('aria-label', 'One run of the first version: the context was rewritten more than 70 times, 12 rebuilds plus dozens of re-levels, and every rewrite wiped the model\'s earlier thinking. At one point about 40 chunks of history were collapsed to a line each. Share of the prompt read from cache: 81.3% for the first version, 96.7% for the final system.');

  const top = H('div', 'ctop', root, '<b class="cnum">0</b><span class="lab">context rewrites in one run<br><span class="csub">12 rebuilds plus dozens of re-levels</span></span>');
  const num = top.querySelector('.cnum');

  const mid = H('div', 'mid', root);
  const left = H('div', 'col', mid, '<div class="hd">history, chunk by chunk</div>');
  const grid = H('div', 'grid', left);
  const cells = [];
  for (let i = 0; i < CHUNKS; i++) { const c = H('span', 'cell', grid, '<i></i><i></i><i></i><i></i>'); cells.push({ el: c, level: -1 }); }
  const right = H('div', 'col', mid, '<div class="hd">model\'s thinking</div>');
  const trail = H('div', 'trail', right);
  const thoughts = [];
  for (let i = 0; i < THOUGHTS; i++) thoughts.push(H('span', 'th', trail, '<i></i><i></i>'));
  const wiped = H('span', 'wiped', trail); wiped.textContent = 'wiped';

  const note = H('div', 'note', root); note.textContent = 'at one point: about 40 chunks, one line each';

  const cmp = H('div', 'cmp', root, '<div class="hd">prompt read from cache</div>'
    + '<div class="row c-v1"><span>first version</span><span class="bar"><i></i></span><b>81.3%</b></div>'
    + '<div class="row c-mem"><span>final system</span><span class="bar"><i></i></span><b>96.7%</b></div>');
  const bars = cmp.querySelectorAll('.bar i');

  let t = 0, cueName = null;
  function render() {
    const f = ramp(t), done = f >= REWRITES, r = done ? REWRITES : Math.floor(f);
    const text = done ? '70+' : String(r);
    if (num.textContent !== text) num.textContent = text;
    cls(top, 'is-done', done);

    const collapsed = t >= T_COLLAPSE || cueName === 'collapse';
    cells.forEach((c, i) => {
      const level = collapsed ? 0 : levelAt(i, r);
      if (level !== c.level) { c.level = level; c.el.className = 'cell l' + level; }
    });
    cls(root, 'is-collapsed', collapsed);

    // thinking builds between rewrites and is gone after each one
    const frac = done ? 0 : f - r;
    const n = cueName === 'wipe' ? 0 : Math.floor(frac * (THOUGHTS + 1));
    thoughts.forEach((el, i) => cls(el, 'is-on', i < n));
    wiped.style.opacity = r === 0 ? '0' : n === 0 ? '1' : '0.35';

    const g = ease(seg(t, 0.8, 0.9));
    bars[0].style.transform = `scaleX(${(0.813 * g).toFixed(4)})`;
    bars[1].style.transform = `scaleX(${(0.967 * g).toFixed(4)})`;
    cmp.style.opacity = (0.35 + 0.65 * g).toFixed(2);
  }

  render();
  return {
    progress(v) { t = v; render(); },
    cue(name) {
      cueName = name;
      cls(root, 'cue-count', name === 'count');
      cls(root, 'cue-wipe', name === 'wipe');
      cls(root, 'cue-collapse', name === 'collapse');
      render();
    },
  };
}
