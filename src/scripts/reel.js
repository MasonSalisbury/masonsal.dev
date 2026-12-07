/* The short version: a 9:16 reel of the post, in the site's own style (ported from the Afterglow draft's reel).
   Word-by-word subtitles that glow as they are spoken, one shot per beat inside a stepped frame drawn in light,
   a chapter tick bar, tap to pause, tap the edges to step a beat, and an end card.
   Every frame is a pure function of time, so pause, seek and beat-stepping are exact.
   Until the narration is recorded the timing is simulated at about 165 words a minute; with a recording the same
   frames run off the audio clock.
   Opens from any [data-reel-open]. Exposes window.Reel. */
import './site.js';
import { S, clamp, seg, eout, ease, lerp, pts } from '../figures/lib.js';
import traces from '../figures/memory-not-context/data/traces.json' with { type: 'json' };
import beats from '../shorts/memory-not-context.json' with { type: 'json' };

const html = document.documentElement;
const reduce = () => !!(window.AGSite && window.AGSite.reduce);
const drawP = (el, p) => { const q = clamp(p); el.style.strokeDasharray = '1 1'; el.style.strokeDashoffset = String(1 - q); el.style.visibility = q > 0 ? '' : 'hidden'; };
const POST = { slug: 'memory-not-context', title: 'Memory, Not Context' };
import { track } from './track.js';
const onPost = () => !!document.querySelector(`[data-podcast][data-slug="${POST.slug}"]`);

/* ---------- script: src/shorts/<slug>.json, one entry per beat ---------- */
const BEATS = beats.map(b => ({ ...b }));
const WPM = 165, LEAD = 0.15, TAIL = 0.4;
BEATS.forEach(b => {
  b.words = b.line.split(/\s+/);
  const speak = b.words.length * 60 / WPM;
  const wts = b.words.map(w => w.replace(/[^\w$]/g, '').length + 2.2), sum = wts.reduce((a, c) => a + c, 0);
  let a = LEAD; b.wt = b.words.map((w, k) => { const s0 = a; a += wts[k] / sum * speak; return [s0, a]; });
  b.dur = LEAD + speak + TAIL;
  b.chunks = []; let cur = [];
  // subtitle chunks by length, not word count, so every chunk is about the same size on screen: break after
  // punctuation once there is a decent amount of text, or before the chunk would outgrow two lines
  const MAXC = 54, MINC = 30;      // about two lines of subtitle at phone width
  let len = 0;
  b.words.forEach((w, k) => {
    if (cur.length && len + 1 + w.length > MAXC) { b.chunks.push(cur); cur = []; len = 0; }
    cur.push(k); len += (len ? 1 : 0) + w.length;
    if (/[.,:?]$/.test(w) && len >= MINC) { b.chunks.push(cur); cur = []; len = 0; }
  });
  if (cur.length) { if (len < 9 && b.chunks.length) b.chunks[b.chunks.length - 1].push(...cur); else b.chunks.push(cur); }
});
const starts = []; let total = 0; BEATS.forEach(b => { starts.push(total); total += b.dur; });

/* ---------- a recording, when there is one ----------
   public/audio/<slug>-short.mp3 and .json, written by `npm run audio -- <slug>-short`.
   JSON: { "duration": seconds, "beats": [{ "start": s, "end": s, "words": [[s, e], ...] }, ...] }, times from the
   start of the file. Pages opt in with data-reel-audio on the button that opens the short version. */
let audio = null, audioTried = false;
async function loadAudio() {
  if (audioTried) return; audioTried = true;
  const marked = document.querySelector('[data-reel-audio]');
  if (!marked) return;
  const v = '?v=' + (marked.dataset.reelAudio || '0');      // the recording's save time: a rebuilt file is never played from an old copy
  try {
    const tm = await (await fetch(`/audio/${POST.slug}-short.json${v}`)).json();
    if (!tm.beats || tm.beats.length !== BEATS.length || tm.beats.some((t, i) => t.words.length !== BEATS[i].words.length)) { console.warn('short version: the recording does not match the script'); return; }
    let t = 0;
    BEATS.forEach((b, i) => {
      const end = i + 1 < BEATS.length ? tm.beats[i + 1].start : tm.duration;
      const from = i === 0 ? 0 : tm.beats[i].start;
      b.wt = tm.beats[i].words.map(([s, e]) => [s - from, e - from]);
      b.dur = end - from; starts[i] = from; t = end;
    });
    total = t;
    audio = new Audio(`/audio/${POST.slug}-short.mp3${v}`); audio.preload = 'auto';
    if (root) { const sim = root.querySelector('.rl-sim'); if (sim) sim.remove(); }
  } catch (err) { console.warn('short version: no usable recording, using simulated timing', err); }
}
const fmt = t => { t = Math.max(0, Math.round(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
// when a word is said, as a fraction of its beat, for syncing shots to the narration
const said = (bi, re) => { const b = BEATS[bi]; const k = b.words.findIndex(w => re.test(w)); return k < 0 ? 0 : b.wt[k][0] / b.dur; };

/* ---------- shots: each builds into a group and returns update(p), p = 0..1 through the beat ---------- */
const W = 360, Hh = 400;
const SHOTS = {};
const txt = (g, x, y, t, c, anchor) => S('text', { x, y, class: c || 'r-tx', 'text-anchor': anchor || 'middle', text: t }, g);
const OC = traces.runs['h2-default-1'], MEM = traces.runs['h2-levels-1'];

function chart(g, label) {
  const L = 52, R = W - 26, T = 92, B = 316;
  const X = x => L + (x / traces.turns) * (R - L), Y = k => B - (k / 1000) * (B - T);
  [[0, '0'], [200, '200k'], [500, '500k'], [1000, '1M']].forEach(([k, l]) => { S('line', { x1: L, x2: R, y1: Y(k), y2: Y(k), class: 'r-grid' }, g); txt(g, L - 8, Y(k) + 4, l, 'r-tx', 'end'); });
  txt(g, W / 2, B + 22, label, 'r-tx');                    // centred on the frame, not the plot: a long label has equal room both sides
  let n = 0;
  const line = (run, c) => {
    const id = 'rc' + (n++) + Math.random().toString(36).slice(2, 6);
    const clip = S('rect', { x: 0, y: 0, width: 0, height: Hh }, S('clipPath', { id }, g));
    const pl = S('polyline', { class: 'r-ln ' + c, points: pts(run.pts, X, Y), 'clip-path': `url(#${id})` }, g);
    return { pl, to(p) { clip.setAttribute('width', (L + clamp(p) * (R - L + 4)).toFixed(1)); } };
  };
  return { L, R, T, B, X, Y, line };
}

SHOTS.ramp = g => {
  txt(g, W / 2, 62, 'one long session', 'r-k');
  const c = chart(g, 'context over 120 turns · OpenCode, real run');
  const ramp = c.line(OC, 'c-oc');
  // each label ends at its cliff, so the last one stays inside the frame and none of them touch
  const marks = OC.events.map(([turn, before]) => { const t = txt(g, c.X(turn) + 4, c.Y(before) - 12, 'compaction', 'r-lab c-early', 'end'); return { t, f: turn / traces.turns }; });
  const q = txt(g, W / 2, 372, 'what if it didn’t have to forget?', 'r-q');
  const pQ = said(0, /^What$/);
  return p => {
    const d = ease(seg(p, 0.03, Math.max(0.3, pQ - 0.06)));
    ramp.to(d);
    marks.forEach(m => { m.t.style.opacity = seg(d, m.f, m.f + 0.04); });
    q.style.opacity = seg(p, pQ, pQ + 0.08);
  };
};

SHOTS.dial = g => {
  txt(g, W / 2, 62, 'one history, shown three ways', 'r-k');
  // 9 blocks of history: a = backend work, b = environment debugging. levels 0..2 per moment.
  const kinds = ['a', 'a', 'a', 'b', 'b', 'b', 'a', 'b', 'a'];
  const moments = [
    { cap: 'debugging the environment', lv: k => (k === 'a' ? 0 : 2) },
    { cap: 'fixed: back to backend work', lv: k => (k === 'a' ? 2 : 0) },
    { cap: 'testing again', lv: (k, i) => (k === 'a' ? 2 : i === 4 ? 1 : 0) },
  ];
  const HEI = [10, 44, 132], x0 = 34, bw = (W - 68) / kinds.length, base = 300;
  const blocks = kinds.map((k, i) => S('rect', { x: x0 + i * bw + 2, width: bw - 4, rx: 1.5, class: 'r-blk r-blk-' + k }, g));
  S('line', { x1: x0, x2: W - x0, y1: base + 6, y2: base + 6, class: 'r-ax' }, g);
  txt(g, x0, base + 24, 'oldest', 'r-tx', 'start'); txt(g, W - x0, base + 24, 'now', 'r-tx', 'end');
  const cap = txt(g, W / 2, 352, '', 'r-nt');
  const leg = S('g', {}, g);
  S('rect', { x: 92, y: 372, width: 10, height: 10, class: 'r-blk r-blk-a' }, leg); txt(leg, 108, 381, 'backend work', 'r-tx', 'start');
  S('rect', { x: 200, y: 372, width: 10, height: 10, class: 'r-blk r-blk-b' }, leg); txt(leg, 216, 381, 'debugging', 'r-tx', 'start');
  const t1 = said(1, /^depending$/), t2 = said(1, /^anywhere$/), t3 = said(1, /^Nothing$/);
  return p => {
    const m01 = eout(seg(p, t1, t1 + 0.1)), m12 = eout(seg(p, t2 + 0.08, t2 + 0.2));
    blocks.forEach((r, i) => {
      const k = kinds[i];
      const h = lerp(lerp(HEI[moments[0].lv(k, i)], HEI[moments[1].lv(k, i)], m01), HEI[moments[2].lv(k, i)], m12);
      r.setAttribute('y', (base - h).toFixed(1)); r.setAttribute('height', h.toFixed(1));
    });
    cap.textContent = p >= t3 ? 'nothing is thrown away' : moments[m12 > 0.5 ? 2 : m01 > 0.5 ? 1 : 0].cap;
  };
};

SHOTS.rebuild = g => {
  txt(g, W / 2, 62, 'a rebuild', 'r-k');
  const x0 = 40, ww = W - 80;
  // the entire raw history, growing along the top
  txt(g, x0, 96, 'entire raw history', 'r-tx', 'start');
  const N = 40, hw = ww / N;
  const hist = []; for (let i = 0; i < N; i++) hist.push(S('rect', { x: x0 + i * hw + 0.6, y: 104, width: hw - 1.2, height: 16, rx: 0.8, class: 'r-sl' }, g));
  // the context window
  txt(g, x0, 190, 'what the main agent sees', 'r-tx', 'start');
  S('rect', { x: x0, y: 198, width: ww, height: 46, rx: 2, class: 'r-win' }, g);
  const fill = S('rect', { x: x0 + 2, y: 200, width: 0, height: 42, rx: 1, class: 'r-fill' }, g);
  const lim = S('line', { x1: x0 + ww * 0.83, x2: x0 + ww * 0.83, y1: 190, y2: 252, class: 'r-trig' }, g);
  txt(g, x0 + ww * 0.83, 266, '200k', 'r-lab c-early');
  const mem = S('rect', { x: x0 + 2, y: 200, width: 0, height: 42, rx: 1, class: 'r-mem' }, g);
  const tail = S('rect', { y: 200, width: 0, height: 42, rx: 1, class: 'r-tail' }, g);
  const memT = txt(g, 0, 225, 'memory block', 'r-in'), tailT = txt(g, 0, 225, 'recent', 'r-in');
  const beams = [4, 13, 22, 31].map(i => S('path', { pathLength: 1, class: 'r-edge', d: `M${x0 + (i + 0.5) * hw} 122 C ${x0 + (i + 0.5) * hw} 160, ${x0 + ww * 0.14} 160, ${x0 + ww * 0.14} 198` }, g));
  const note = S('rect', { y: 200, width: 0, height: 42, rx: 1, class: 'r-note-b' }, g);
  const noteT = txt(g, 0, 296, 'exact quote + source', 'r-lab c-mem');
  const agent = S('g', { class: 'r-node' }, g);
  S('rect', { x: W / 2 - 74, y: 322, width: 148, height: 36, rx: 3 }, agent); txt(agent, W / 2, 345, 'memory agent', 'r-nt');
  const tA = said(2, /^memory$/), tHit = said(2, /^200k$/), tReb = said(2, /^rebuilds$/), tAll = said(2, /^entire$/), tNote = said(2, /^drops$/);
  return p => {
    agent.classList.toggle('on', p >= tA); agent.style.opacity = p >= tA ? 1 : 0.25;
    const grow = seg(p, 0.02, tHit), reb = eout(seg(p, tReb, tReb + 0.06));
    hist.forEach((r, i) => { r.style.opacity = i / N < grow * 0.83 + seg(p, tNote - 0.05, 1) * 0.12 ? 1 : 0.12; });
    fill.setAttribute('width', (ww * 0.83 * grow * (1 - reb)).toFixed(1)); fill.style.opacity = 1 - reb;
    lim.classList.toggle('fire', !reduce() && p > tHit - 0.02 && p < tReb + 0.05);
    const mw = ww * 0.3 * reb, tw = ww * 0.2 * reb, gap = 3;
    mem.setAttribute('width', mw.toFixed(1)); tail.setAttribute('x', (x0 + 2 + mw + gap).toFixed(1)); tail.setAttribute('width', tw.toFixed(1));
    memT.setAttribute('x', x0 + 2 + mw / 2); tailT.setAttribute('x', x0 + 2 + mw + gap + tw / 2);
    memT.style.opacity = tailT.style.opacity = seg(reb, 0.8, 1);
    beams.forEach((b, i) => { drawP(b, seg(p, tAll - 0.02 + i * 0.012, tAll + 0.05 + i * 0.012)); b.style.opacity = p > tNote ? 0.35 : 1; });
    const nq = eout(seg(p, tNote, tNote + 0.06)), nx = x0 + 2 + mw + gap + tw + gap;
    note.setAttribute('x', nx.toFixed(1)); note.setAttribute('width', (ww * 0.1 * nq).toFixed(1));
    noteT.setAttribute('x', Math.min(W - 96, nx + 30)); noteT.style.opacity = nq;
  };
};

SHOTS.band = g => {
  txt(g, W / 2, 62, 'ramp vs band', 'r-k');
  const c = chart(g, 'coding task · Haiku · real runs');
  const ramp = c.line(OC, 'c-oc'), band = c.line(MEM, 'c-mem');
  const rl = txt(g, c.X(40), c.Y(848) - 12, 'OpenCode: peaks at 848k', 'r-lab c-oc');
  const bl = txt(g, c.R, c.Y(231) - 12, 'memory system: never above 231k', 'r-lab c-mem', 'end');
  const tB = said(3, /^you$/);
  return p => {
    ramp.to(ease(seg(p, 0.02, Math.max(0.2, tB - 0.08)))); rl.style.opacity = seg(p, 0.2, 0.3);
    band.to(ease(seg(p, tB - 0.04, 0.96))); bl.style.opacity = seg(p, tB + 0.1, tB + 0.2);
    ramp.pl.style.opacity = p > tB ? 0.45 : 1;
  };
};

function hbars(g, rows, max, y0, gap, unit, L = 40, R = W - 40) {
  return rows.map(([name, v, c], i) => {
    const y = y0 + i * gap;
    txt(g, L, y - 9, name, 'r-lab ' + c, 'start');
    S('rect', { x: L, y, width: R - L, height: 12, rx: 2, class: 'r-trk' }, g);
    const bar = S('rect', { x: L, y, width: 0, height: 12, rx: 2, class: 'r-bar ' + c }, g);
    const num = txt(g, R, y - 9, '', 'r-num ' + c, 'end');
    return { set(q) { bar.setAttribute('width', ((R - L) * v / max * q).toFixed(1)); num.textContent = unit(v * q, q); } };
  });
}

SHOTS.scores = g => {
  txt(g, W / 2, 58, 'four matchups, four wins', 'r-k');
  const groups = [['business · Haiku', 804, 752, 740, 'Claude Code'], ['business · Luna', 804, 749, 691, 'Codex'], ['coding · Haiku', 930, 878, 834, 'OpenCode'], ['coding · Luna', 930, 865, 722, 'Codex']];
  const L = 40, R = W - 40, rows = groups.map(([name, max, me, them, who], i) => {
    const y = 96 + i * 54;
    txt(g, L, y - 6, name, 'r-tx', 'start');
    // dots on a zoomed scale (650 to the maximum), so the gaps are visible without stretching a bar
    const xof = v => L + (R - L) * (v - 650) / (max - 650), yy = y + 12;
    S('line', { x1: L, x2: R, y1: yy, y2: yy, class: 'r-ax' }, g);
    const link = S('line', { x1: xof(them), x2: xof(them), y1: yy, y2: yy, class: 'r-link' }, g);
    const b = S('circle', { cx: xof(them), cy: yy, r: 4, class: 'r-dot2' }, g), a = S('circle', { cx: xof(them), cy: yy, r: 5.5, class: 'r-dot c-mem' }, g);
    const nb = txt(g, xof(them), yy + 19, `${them} ${who}`, 'r-tx', them < 730 ? 'start' : 'middle'), na = txt(g, xof(me), yy - 10, String(me), 'r-num c-mem');
    return q => { const x = lerp(xof(them), xof(me), q); a.setAttribute('cx', x.toFixed(1)); link.setAttribute('x2', x.toFixed(1)); a.style.opacity = b.style.opacity = nb.style.opacity = q > 0 ? 1 : 0; na.style.opacity = seg(q, 0.8, 1); };
  });
  txt(g, W / 2, 314, 'final scores · memory system vs best other harness', 'r-tx');
  const ctx = txt(g, W / 2, 344, 'largest context: 231k vs 848k and 958k', 'r-lab c-mem');
  const cost = txt(g, W / 2, 368, 'cost: about $21 vs about $35 (coding, Haiku)', 'r-lab c-cc');
  const tW = said(4, /^It$/), tC = said(4, /^fraction$/), tK = said(4, /^costing$/);
  return p => {
    rows.forEach((r, i) => r(eout(seg(p, tW - 0.2 + i * 0.05, tW + i * 0.05))));
    ctx.style.opacity = seg(p, tC - 0.03, tC + 0.04); cost.style.opacity = seg(p, tK - 0.03, tK + 0.04);
  };
};

SHOTS.back = g => {
  txt(g, W / 2, 76, 'figures from deleted files', 'r-k');
  txt(g, W / 2, 96, 'business task · out of 50 · Haiku · single runs', 'r-tx');
  const rows = hbars(g, [['memory system', 34, 'c-mem'], ['Claude Code', 26, 'c-cc'], ['OpenCode', 4, 'c-oc']], 50, 160, 68, (v, q) => Math.round(v) + (q >= 1 ? ' / 50' : ''));
  const t34 = said(5, /^34$/), t4 = said(5, /^4\.$/);
  return p => { rows[0].set(eout(seg(p, t34 - 0.03, t34 + 0.1))); rows[1].set(eout(seg(p, t34 + 0.08, t34 + 0.2))); rows[2].set(eout(seg(p, t4 - 0.06, t4 + 0.05))); };
};

SHOTS.accident = g => {
  txt(g, W / 2, 62, 'the accidental test', 'r-k');
  txt(g, W / 2, 82, 'business task · Haiku', 'r-tx');
  const ctx = hbars(g, [['Claude Code: never compacted', 843, 'c-cc'], ['memory system: 7 rebuilds', 242, 'c-mem']], 1000, 126, 50, v => Math.round(v) + 'k');
  txt(g, 40, 232, 'largest context, of a 1M window', 'r-tx', 'start');
  const rec = hbars(g, [['Claude Code', 26, 'c-cc'], ['memory system', 34, 'c-mem']], 50, 280, 46, (v, q) => Math.round(v) + (q >= 1 ? ' / 50' : ''));
  const recL = txt(g, 40, 378, 'figures recovered from deleted filings', 'r-tx', 'start');
  const tC = said(6, /^never$/), tL = said(6, /^lost$/);
  return p => {
    ctx.forEach((r, i) => r.set(eout(seg(p, tC - 0.1 + i * 0.06, tC + 0.04 + i * 0.06))));
    rec.forEach((r, i) => r.set(eout(seg(p, tL - 0.08 + i * 0.05, tL + 0.04 + i * 0.05))));
    recL.style.opacity = seg(p, tL - 0.1, tL);
  };
};

SHOTS.end = g => {
  // the fan sits in the top half, inside the frame; the title and buttons go underneath it, not on top of it
  const cx = W / 2, cy = 176, rays = [];
  for (let i = 0; i < 23; i++) {
    const a = Math.PI * (0.06 + 0.88 * i / 22), r1 = i % 2 ? 84 : 130;
    const p = S('path', { pathLength: 1, class: 'r-ray', d: `M${(cx + Math.cos(a) * 20).toFixed(1)} ${(cy - Math.sin(a) * 20).toFixed(1)}L${(cx + Math.cos(a) * r1).toFixed(1)} ${(cy - Math.sin(a) * r1).toFixed(1)}` }, g);
    rays.push([p, Math.abs(i - 11)]);
  }
  const arc = S('path', { pathLength: 1, class: 'r-ray', d: `M${cx - 66} ${cy}A66 66 0 0 1 ${cx + 66} ${cy}` }, g);
  return p => { rays.forEach(([r, d]) => drawP(r, eout(seg(p, 0.02 + d * 0.02, 0.3 + d * 0.02)))); drawP(arc, seg(p, 0.2, 0.5)); };
};

/* ---------- player ---------- */
let root = null, shotSvg, frameG, subEl, tickEls = [], chEl, tEl, opener = null;
let pos = 0, playing = false, raf = 0, last = null, beat = -1, update = null, chunkIdx = -1, wordEls = [];

function build() {
  if (root) return;
  root = document.createElement('div');
  root.className = 'reel';
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'The short version of the post');
  const postHref = onPost() ? '#' : `/posts/${POST.slug}/`;
  root.innerHTML = `
    <div class="rl-back" data-rl-close></div>
    <div class="rl-phone">
      <div class="rl-ticks">${BEATS.map(() => '<i><b></b></i>').join('')}</div>
      <div class="rl-top"><span class="rl-brand">mason/log &middot; the short version</span><span class="rl-sim">no audio yet</span>
        <button class="rl-x" type="button" data-rl-close aria-label="Close the short version">&times;</button></div>
      <div class="rl-stage">
        <svg class="rl-shot" viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><g class="rl-frm"></g></svg>
        <button class="rl-tap rl-tl" type="button" tabindex="-1" aria-hidden="true" data-rl-step="-1"></button>
        <button class="rl-tap rl-tc" type="button" tabindex="-1" aria-hidden="true" data-rl-toggle></button>
        <button class="rl-tap rl-tr" type="button" tabindex="-1" aria-hidden="true" data-rl-step="1"></button>
        <div class="rl-end">
          <p class="rl-end-k">the full post</p>
          <p class="rl-end-h">${POST.title}</p>
          <a class="rl-btn rl-pri" href="${postHref}" data-rl-read>Read the full post</a>
          <a class="rl-btn" href="${onPost() ? '#' : postHref + '#listen'}" data-rl-listen>Listen to the full post</a>
          <button class="rl-btn rl-ghost" type="button" data-rl-replay>Replay</button>
        </div>
        <div class="rl-paused" aria-hidden="true"><span></span></div>
      </div>
      <div class="rl-sub" aria-hidden="true"></div>
      <p class="rl-sr" aria-live="polite"></p>
      <div class="rl-foot"><span class="rl-ch"></span>
        <span class="rl-ctl"><button type="button" data-rl-step="-1" aria-label="Previous beat">&lsaquo;</button><button type="button" class="rl-pp" data-rl-toggle aria-label="Pause"><span class="ico" aria-hidden="true"></span></button><button type="button" data-rl-step="1" aria-label="Next beat">&rsaquo;</button></span>
        <span class="rl-t"></span></div>
    </div>`;
  document.body.appendChild(root);
  shotSvg = root.querySelector('.rl-shot');
  frameG = root.querySelector('.rl-frm'); subEl = root.querySelector('.rl-sub'); chEl = root.querySelector('.rl-ch'); tEl = root.querySelector('.rl-t');
  tickEls = [...root.querySelectorAll('.rl-ticks b')];
  const s = 9, x0 = 10, y0 = 12, x1 = W - 10, y1 = Hh - 6, cx = W / 2;
  const half = dir => { const X = v => (dir > 0 ? v : W - v); return `M${cx} ${y0}H${X(x1 - 2 * s)}V${y0 + s}H${X(x1 - s)}V${y0 + 2 * s}H${X(x1)}V${y1 - 2 * s}H${X(x1 - s)}V${y1 - s}H${X(x1 - 2 * s)}V${y1}H${cx}`; };
  S('path', { pathLength: 1, class: 'rl-tube', d: half(1) }, frameG);
  S('path', { pathLength: 1, class: 'rl-tube', d: half(-1) }, frameG);
  [[y0 + 6, 1], [y0 + 6, -1], [y1 - 6, 1], [y1 - 6, -1]].forEach(([y, d]) => S('path', { pathLength: 1, class: 'rl-inner', d: `M${cx} ${y}H${d > 0 ? x1 - 3 * s : x0 + 3 * s}` }, frameG));
  for (let i = 1; i < 8; i++) { const a = Math.PI * i / 8, l = i === 4 ? 14 : i % 2 ? 9 : 11; S('path', { pathLength: 1, class: 'rl-ray', style: `--i:${Math.abs(4 - i)}`, d: `M${(cx + Math.cos(a) * 4).toFixed(1)} ${(y0 - Math.sin(a) * 4).toFixed(1)}L${(cx + Math.cos(a) * l).toFixed(1)} ${(y0 - Math.sin(a) * l).toFixed(1)}` }, frameG); }

  root.addEventListener('click', e => {
    const t = e.target.closest('[data-rl-close],[data-rl-step],[data-rl-toggle],[data-rl-replay],[data-rl-read],[data-rl-listen]');
    if (!t) return;
    if (t.hasAttribute('data-rl-close')) close();
    else if (t.hasAttribute('data-rl-step')) stepBeat(+t.dataset.rlStep);
    else if (t.hasAttribute('data-rl-toggle')) { playing ? pause(true) : play(); }
    else if (t.hasAttribute('data-rl-replay')) { seek(0); play(); }
    else if (t.hasAttribute('data-rl-read') && onPost()) { e.preventDefault(); close(); document.dispatchEvent(new CustomEvent('reel:read')); }
    else if (t.hasAttribute('data-rl-listen') && onPost()) { e.preventDefault(); close(); document.dispatchEvent(new CustomEvent('reel:listen')); }
  });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === ' ' && !e.target.closest('a,button:not(.rl-tap)')) { e.preventDefault(); playing ? pause(true) : play(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); stepBeat(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); stepBeat(-1); }
    else if (e.key === 'Tab') {
      const f = [...root.querySelectorAll('button:not([tabindex="-1"]),a[href]')].filter(el => el.offsetParent !== null || el === document.activeElement);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  });
}

function igniteFrame() {
  if (reduce()) { frameG.classList.add('lit'); return; }
  frameG.classList.remove('lit'); void frameG.getBoundingClientRect(); frameG.classList.add('lit');
}
function setBeat(b) {
  if (b === beat) return;
  beat = b;
  const old = shotSvg.querySelector('.rl-g.cur');
  if (old) { old.classList.remove('cur'); old.classList.add('out'); setTimeout(() => old.remove(), reduce() ? 0 : 450); }
  const g = S('g', { class: 'rl-g cur sh-' + BEATS[b].shot }, shotSvg);
  update = SHOTS[BEATS[b].shot](g);
  igniteFrame();
  chunkIdx = -1;
  chEl.textContent = `${b + 1}/${BEATS.length} · ${BEATS[b].ch}`;
  root.querySelector('.rl-sr').textContent = BEATS[b].line;
  root.classList.toggle('at-end', BEATS[b].shot === 'end');
  if (BEATS[b].shot === 'end' && root.classList.contains('open')) track('short_done', POST.slug);
  root.dataset.beat = b;
}
function subtitles(b, local) {
  const B = BEATS[b];
  let w = -1; B.wt.forEach(([a], k) => { if (local >= a) w = k; });
  const ci = Math.max(0, B.chunks.findIndex(c => c.includes(Math.max(0, w))));
  if (ci !== chunkIdx) {
    chunkIdx = ci; subEl.replaceChildren();
    const line = document.createElement('p'); line.className = 'rl-line';
    wordEls = B.chunks[ci].map((k, n) => {
      if (n) line.appendChild(document.createTextNode(' '));
      const sp = document.createElement('span'); sp.className = 'rw'; sp.textContent = B.words[k];
      if (/^\$?\d/.test(B.words[k])) sp.classList.add('num');
      sp.dataset.k = k; line.appendChild(sp); return sp;
    });
    subEl.appendChild(line);
  }
  wordEls.forEach(sp => {
    const k = +sp.dataset.k, [a, e] = B.wt[k];
    sp.classList.toggle('in', reduce() || local >= a);
    sp.classList.toggle('now', !reduce() && local >= a && local < e + 0.12);
  });
}
function paint() {
  let b = 0; while (b < BEATS.length - 1 && pos >= starts[b + 1]) b++;
  setBeat(b);
  const local = pos - starts[b], p = clamp(local / BEATS[b].dur);
  if (update) update(reduce() ? 1 : p);
  subtitles(b, local);
  tickEls.forEach((t, i) => { t.style.width = (i < b ? 100 : i > b ? 0 : p * 100).toFixed(1) + '%'; });
  tEl.textContent = fmt(pos) + ' / ' + fmt(total);
}
function tick(ts) {
  if (!playing) return;
  if (audio) pos = audio.currentTime;
  else { if (last == null) last = ts; pos += Math.min(0.25, (ts - last) / 1000); last = ts; }
  if (pos >= total || (audio && audio.ended)) { pos = total; paint(); pause(false); root.classList.add('ended'); return; }
  paint();
  raf = requestAnimationFrame(tick);
}
function labels() {
  root.classList.toggle('playing', playing);
  root.querySelector('.rl-pp').setAttribute('aria-label', playing ? 'Pause' : 'Play');
}
function play() {
  if (pos >= total - 0.01) seek(0);
  playing = true; last = null; root.classList.remove('ended', 'paused');
  if (audio) { audio.currentTime = pos; audio.play().catch(() => pause(true)); }
  cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); labels();
}
function pause(show) {
  playing = false; if (audio) audio.pause(); cancelAnimationFrame(raf); labels();
  if (show) root.classList.add('paused');
}
function seek(t) { pos = clamp(t, 0, total - 0.001); if (audio) audio.currentTime = pos; root.classList.remove('ended'); paint(); }
function stepBeat(d) {
  let b = beat + d;
  if (d < 0 && pos - starts[beat] > 1.2) b = beat;
  b = Math.max(0, Math.min(BEATS.length - 1, b));
  seek(starts[b] + 0.001);
  if (!playing && !root.classList.contains('paused')) play();
}
async function open(from) {
  build();
  await loadAudio();
  if (window.Podcast && window.Podcast.playing) window.Podcast.pause();
  opener = from || document.activeElement;
  html.classList.add('reel-open');
  root.classList.add('open');
  track('short_open', POST.slug);
  beat = -1; seek(0); play();
  setTimeout(() => { const x = root.querySelector('.rl-x'); if (x) x.focus(); }, 30);
}
function close() {
  if (!root) return;
  pause(false);
  html.classList.remove('reel-open'); root.classList.remove('open', 'paused', 'ended');
  if (opener && opener.focus) opener.focus();
}
document.addEventListener('click', e => { const t = e.target.closest('[data-reel-open]'); if (t) { e.preventDefault(); open(t); } });

// review link: ?reel=<seconds> opens the short version paused at that time
const rq = new URLSearchParams(location.search);
if (rq.has('reel')) { build(); html.classList.add('reel-open'); root.classList.add('open'); beat = -1; seek(+rq.get('reel') || 0); labels(); }

window.Reel = { open, close, play, pause, seek, BEATS, starts, total, get pos() { return pos; }, get beat() { return beat; }, get playing() { return playing; } };
