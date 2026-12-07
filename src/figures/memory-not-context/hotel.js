/* The review it forgot: a made-up trip-planning agent. Notes stack up in a context window, the alarming reviews
   among them; compaction squashes the pile into one tidy line; the agent then recommends the inn.
   progress: notes stack 0..0.52, squash 0.55..0.75, question and answer by 0.9.
   cues: 'fill' lights the reviews, 'compact' the summary line and "quirky", 'ask' the final exchange. */
import { H, seg, ease, eout, lerp, cls } from '../lib.js';

// [tag, text, kind]: 1 = a review, 2 = an option looked at and passed over (shown collapsed).
const NOTES = [
  ['search', 'sleepy new england getaways'],
  ['option', 'Nantucket: lovely, $900 a night. Pass.', 2],
  ['option', 'Block Island: ferries full that weekend. Pass.', 2],
  ['option', 'small island, calls itself "the next Martha\'s Vineyard"'],
  ['inn', 'historic inn has rooms, harbor view'],
  ['1 star', 'A clown haunts the inn. Staff say he is not one of theirs.', 1],
  ['1 star', 'Cocktail hour turned out to be witchcraft. Mind control. Everyone lost three hours.', 1],
  ['1 star', 'Locals asked, very cheerfully, if I would volunteer as the human sacrifice.', 1],
  ['inn', 'breakfast is included'],
];
const STEP = 0.058;

export default function build(body) {
  const root = H('div', 'hx', body);
  root.setAttribute('role', 'img');
  root.setAttribute('aria-label', 'An agent searching for sleepy New England getaways passes on two options, settles on a small island with a historic inn, then reads three one-star reviews: a clown haunting the inn, a cocktail hour that was witchcraft and cost everyone three hours, and locals asking a guest to volunteer as a human sacrifice. Compaction squashes all of it into one line: Town: the next Martha\'s Vineyard, but quirky. Asked whether to book the historic inn, the agent says yes, it sounds charming.');

  const meter = H('div', 'hm', root, '<span>context window</span><span class="hm-bar"><i></i></span><span class="hm-s"></span>');
  const fill = meter.querySelector('i'), state = meter.querySelector('.hm-s');

  const win = H('div', 'cw', root);
  const pile = H('div', 'pile', win);
  const notes = NOTES.map(([tag, text, rv]) => {
    const el = H('div', 'sn' + (rv === 1 ? ' rv' : rv === 2 ? ' dn' : ''), pile);
    H('span', 'tg', el).textContent = tag;
    H('span', 'tt', el).textContent = text;
    return el;
  });
  const after = H('div', 'after', win);
  const sum = H('div', 'sn sum', after, '<span class="tg">summary</span><span class="tt">Town: the next Martha\'s Vineyard, but <b class="q">quirky</b>.</span>');
  const ask = H('div', 'sn msg', after, '<span class="tg">user</span><span class="tt">So should I book the historic inn?</span>');
  const ans = H('div', 'sn msg', after, '<span class="tg">agent</span><span class="tt">Yes, book it. It sounds charming.</span>');

  const show = (el, a, dy = 5) => { el.style.opacity = a.toFixed(3); el.style.transform = a < 1 ? `translateY(${((1 - a) * dy).toFixed(1)}px)` : ''; };

  return {
    progress(t) {
      let filled = 0;
      notes.forEach((el, i) => {
        const a = i === 0 ? 1 : eout(seg(t, i * STEP - 0.012, i * STEP + 0.034));
        filled += a;
        show(el, a);
      });
      const c = ease(seg(t, 0.55, 0.75));
      pile.style.transform = c > 0 ? `scaleY(${lerp(1, 0.02, c).toFixed(3)})` : '';
      pile.style.opacity = (1 - seg(t, 0.66, 0.75)).toFixed(3);
      show(sum, seg(t, 0.66, 0.75), 0);
      const q = eout(seg(t, 0.78, 0.83)), r = eout(seg(t, 0.85, 0.9));
      show(ask, q); show(ans, r);
      const level = lerp(filled / notes.length * 0.96, 0.1, c) + (q + r) * 0.04;
      fill.style.transform = `scaleX(${level.toFixed(3)})`;
      state.textContent = t >= 0.75 ? 'compacted' : t >= 0.55 ? 'compacting' : filled > notes.length - 0.5 ? 'nearly full' : 'filling';
      cls(root, 'is-squash', t >= 0.55 && t < 0.75);
    },
    cue(name) {
      cls(root, 'cue-fill', name === 'fill');
      cls(root, 'cue-compact', name === 'compact');
      cls(root, 'cue-ask', name === 'ask');
    },
  };
}
