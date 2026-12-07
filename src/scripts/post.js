/* Post engine, grown from the Deco Afterglow draft.
   Reading mode: a lamp follows the reading line (lit fast, fades slowly), gutter figures float level with their
   paragraphs, power on when reached, and scrub with reading position. Sentences that carry a cue steer figures.
   Read-along mode: word-by-word phosphor, sentence highlight, auto-follow with detach, a level meter on the rail.
   Phones get a full-screen player with captions instead of any split.

   The post itself is plain markdown. This file prepares it at load: paragraphs become blocks, blocks are split
   into sentences and words, numbers are marked, and cue phrases from the figure metadata are matched to sentences.

   Timing: until a recording exists the read-along is simulated at about 165 words a minute. When the post page
   carries data-audio (an audio URL) and data-timings (a JSON URL), the same engine runs off audio.currentTime.
   Timings JSON: { "duration": seconds, "words": [[start, end], ...] }, one entry per word in page order.
   `npm run studio` records the narration and `npm run audio -- <slug>` writes both files. */
import './site.js';
import './deco.js';
import { seg, clamp } from '../figures/lib.js';
import { loaders } from '../figures/index.js';
import { heroStrip } from './hero.js';
import { track, trackView, trackMarks } from './track.js';

const html = document.documentElement;
const root = document.querySelector('[data-podcast]');
const reduce = () => !!(window.AGSite && window.AGSite.reduce);
const desk = matchMedia('(min-width: 900px)');
const READ = 0.42;
const WPM = 165;
const norm = s => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ');

/* ---------- prepare the markdown: blocks, sentences, numbers ---------- */
const END = /[.!?]["”’)]?$/;
const START = /^\s+["“‘(]?[A-Z0-9$]/;
const SPLIT = /(?<=[.!?]["”’)]?)\s+(?=["“‘(]?[A-Z0-9$])/;
function wrapSentences(block) {
  const mk = () => { const s = document.createElement('span'); s.className = 's'; return s; };
  if (/^H[1-6]$/.test(block.tagName)) { const s = mk(); s.append(...block.childNodes); block.append(s); return; }
  const out = []; let cur = mk();
  const push = () => { if (cur.textContent.trim()) out.push(cur); cur = mk(); };
  [...block.childNodes].forEach(node => {
    if (node.nodeType !== 3) { cur.append(node); return; }
    let text = node.textContent;
    if (END.test(cur.textContent) && START.test(text)) { push(); text = text.replace(/^\s+/, ''); }
    const parts = text.split(SPLIT);
    parts.forEach((part, i) => { if (i) push(); if (part) cur.append(document.createTextNode(part)); });
  });
  push();
  block.replaceChildren();
  out.forEach((s, i) => { if (i) block.append(' '); s.normalize(); block.append(s); });
}
const NUM = /(?<![\w.$-])(?<!Haiku |GPT-|Fig )\$?\d[\d,]*(?:\.\d+)?(?:k|M|%)?(?![\w-]|[.,]\d)/g;
function markNumbers(block) {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach(node => {
    if (node.parentElement.closest('.n, a, code')) return;
    const text = node.textContent; let last = 0, m; const frag = document.createDocumentFragment(); NUM.lastIndex = 0;
    while ((m = NUM.exec(text))) {
      const tok = m[0], bare = tok.replace(/[$,]/g, '');
      if (/^(19|20)\d\d$/.test(bare) || (/^\d$/.test(bare))) continue;
      frag.append(text.slice(last, m.index));
      const n = document.createElement('span'); n.className = 'n'; n.textContent = tok; frag.append(n);
      last = m.index + tok.length;
    }
    if (!last) return;
    frag.append(text.slice(last)); node.replaceWith(frag);
  });
}

// A tap on Listen before start-up has finished (figures and timings still loading) used to do nothing. Remember it.
let earlyTap = false;
const noteEarlyTap = e => { if (e.target.closest && e.target.closest('[data-pc-toggle]')) earlyTap = true; };
document.addEventListener('click', noteEarlyTap);

async function start() {
  if (!root) return;
  // The players are marked hidden in the markup so tools reading the page as text skip their buttons. Hand them to
  // the stylesheet first thing: done at the end of start-up, anything going wrong before it left the phone player
  // invisible, and listening fell back to the scrolling page.
  document.querySelectorAll('.dock[hidden], .np[hidden], .minibar[hidden]').forEach(el => el.removeAttribute('hidden'));
  const art = root.querySelector('.art');
  const slug = root.dataset.slug;
  let reg = null;
  try { if (loaders[slug]) reg = await loaders[slug](); } catch (err) { console.error('figures failed to load', err); }

  const blocks = [...root.querySelectorAll('.phead h1, .phead .sub'), ...[...art.querySelectorAll('p, h2, li')].filter(el => !el.closest('.fig') && !(el.tagName === 'LI' && el.querySelector('p')))];
  blocks.forEach(b => { b.classList.add('blk'); wrapSentences(b); if (!/^H[1-6]$/.test(b.tagName)) markNumbers(b); });
  // cue phrases from the figure metadata, matched inside each figure's run
  if (reg) root.querySelectorAll('.run').forEach(run => {
    const cues = [...run.querySelectorAll('.fig[data-fig-id]')].flatMap(f => (reg.meta[f.dataset.figId] || {}).cues || []);
    if (!cues.length) return;
    run.querySelectorAll('.s').forEach(s => {
      const text = norm(s.textContent);
      const hit = cues.find(([phrase]) => text.includes(norm(phrase)));
      if (hit) s.dataset.cue = hit[1];
    });
  });

  const heroEl = root.querySelector('[data-hero]'); if (heroEl) heroStrip(heroEl);

  /* ---------- lamp pool ---------- */
  const pool = document.createElement('div'); pool.className = 'lamp-pool'; pool.setAttribute('aria-hidden', 'true');
  document.body.prepend(pool);
  html.style.setProperty('--read', READ);
  html.classList.add('lamp-on');

  /* ---------- figures ---------- */
  const figs = [...root.querySelectorAll('.fig[data-fig-id]')].map(el => {
    const id = el.dataset.figId, body = el.querySelector('.fig-b');
    let api = null;
    try { api = reg && reg.builders[id] ? reg.builders[id](body, el) : null; } catch (err) { console.error('figure', id, err); }
    const frame = window.Deco ? window.Deco.frame(el) : null;
    return { id, el, api, frame, run: el.closest('.run'), aside: el.closest('.gut'), on: false, seen: false, t: -1, cue: undefined, offAt: 0 };
  });
  const floats = [...root.querySelectorAll('.gut')].map(g => {
    const f = document.createElement('div'); f.className = 'flt';
    while (g.firstChild) f.appendChild(g.firstChild);
    g.appendChild(f);
    return { g, f, run: g.closest('.run'), y: 0, target: 0 };
  });
  const figsOfRun = run => figs.filter(f => f.run === run);

  function setFig(f, on, t, cue) {
    if (on && !f.on && f.frame) f.frame.ignite();
    if (on && !f.seen) {
      f.seen = true;
      if (!reduce()) { f.el.classList.add('pwr'); setTimeout(() => f.el.classList.remove('pwr'), 1000); }
    } else if (on && !f.on && f.seen && performance.now() - f.offAt > 5000 && !reduce()) {
      f.el.classList.add('pwr'); setTimeout(() => f.el.classList.remove('pwr'), 1000);
    }
    if (!on && f.on) f.offAt = performance.now();
    f.on = on; f.el.classList.toggle('on', on);
    if (!f.api) return;
    if (reduce()) t = 1;
    try {
      if (f.seen && t != null && Math.abs(t - f.t) > 0.0005) { f.t = t; f.api.progress(t); }
      if (cue !== undefined && cue !== f.cue) { f.cue = cue; f.api.cue(cue); if (cue && f.frame) f.frame.spark(); }
    } catch (err) { console.error('figure', f.id, err); }
  }
  figs.forEach(f => { if (f.api) { try { f.api.progress(reduce() ? 1 : 0); } catch (err) { console.error('figure', f.id, err); } f.t = reduce() ? 1 : 0; if (reduce()) f.seen = true; } });
  document.addEventListener('ag:theme', () => figs.forEach(f => f.api && f.api.theme && f.api.theme()));

  /* ---------- sentences and words ---------- */
  const sents = [...root.querySelectorAll('.blk .s')];
  const sentWords = sents.map(s => {
    const words = [];
    const walk = node => {
      [...node.childNodes].forEach(ch => {
        if (ch.nodeType === 3) {
          const parts = ch.textContent.split(/(\s+)/);
          const frag = document.createDocumentFragment();
          parts.forEach(p => {
            if (!p) return;
            if (/^\s+$/.test(p)) frag.appendChild(document.createTextNode(p));
            // punctuation left on its own by a link or a number is not a word (it has no time in a recording)
            else { const w = document.createElement('span'); w.className = 'w'; w.textContent = p; frag.appendChild(w); if (/[\p{L}\p{N}]/u.test(p)) words.push(w); }
          });
          ch.replaceWith(frag);
        } else if (ch.nodeType === 1 && !ch.classList.contains('w')) walk(ch);
      });
    };
    walk(s);
    return words;
  });
  const isHead = s => !!s.closest('h1,h2');
  const orns = window.Deco ? [...art.querySelectorAll('h2')].map(h => ({ h, o: window.Deco.ornament(h), drawn: false })) : [];
  /* numbers marked for it count up the first time their paragraph is lit (reading mode only) */
  const counters = [...art.querySelectorAll('.n.cu')].map(n => {
    const ws = n.querySelectorAll('.w'); if (ws.length !== 1) return null;
    const w = ws[0], txt = w.textContent, m = txt.match(/^(\$?)(\d+(?:\.\d+)?)(k|M|%)?$/);
    if (!m) return null;
    const dec = (m[2].split('.')[1] || '').length;
    return { n, w, txt, pre: m[1], v: parseFloat(m[2]), dec, suf: m[3] || '', blk: n.closest('.blk'), done: false };
  }).filter(Boolean);
  function countUp(blk) {
    if (reduce()) return;
    const list = counters.filter(c => c.blk === blk && !c.done);
    if (!list.length) return;
    list.forEach(c => { c.done = true; });
    const t0 = performance.now();
    const step = now => {
      const q = Math.min(1, (now - t0) / 750), e = 1 - Math.pow(1 - q, 3);
      list.forEach(c => { c.w.textContent = q >= 1 ? c.txt : c.pre + (c.v * e).toFixed(c.dec) + c.suf; });
      if (q < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* ---------- timing: simulated, or from a recording ---------- */
  let dur = sents.map((s, i) => Math.max(1.2, sentWords[i].length * 60 / WPM + (isHead(s) ? 0.7 : 0.35)));
  let starts = []; let acc = 0; dur.forEach(d => { starts.push(acc); acc += d; });
  let total = acc;
  let wordAt = sentWords.map((ws, i) => {
    const speak = dur[i] - (isHead(sents[i]) ? 0.7 : 0.35);
    const wts = ws.map(w => w.textContent.length + 2.2), sum = wts.reduce((a, b) => a + b, 0) || 1;
    let a = 0; return ws.map((w, k) => { const st = a; a += wts[k] / sum * speak; return [st, a]; });
  });
  let audio = null;
  if (root.dataset.audio && root.dataset.timings) {
    try {
      const tm = await (await fetch(root.dataset.timings)).json();
      const nWords = sentWords.reduce((a, ws) => a + ws.length, 0);
      if (tm.words && tm.words.length === nWords) {
        // one [start, end] per word, in page order; sentences take their times from their words
        let k = 0; const per = sentWords.map(ws => tm.words.slice(k, k += ws.length));
        starts = per.map((ws, i) => (i === 0 ? 0 : Math.max(0, ws[0][0] - 0.12)));
        total = tm.duration || per[per.length - 1].slice(-1)[0][1] + 0.5;
        dur = starts.map((s, i) => (i + 1 < starts.length ? starts[i + 1] : total) - s);
        wordAt = per.map((ws, i) => ws.map(([a, b]) => [a - starts[i], b - starts[i]]));
        audio = new Audio(root.dataset.audio); audio.preload = 'metadata';
        html.classList.add('has-audio');
      } else console.warn('recording does not match the page: the page has', nWords, 'words, the timings have', tm.words && tm.words.length);
    } catch (err) { console.warn('no usable recording, using simulated timing', err); }
  }
  const sentRun = sents.map(s => s.closest('.run'));
  const runSpan = new Map();
  sents.forEach((s, i) => { const r = sentRun[i]; if (!r) return; const sp = runSpan.get(r) || [Infinity, 0]; sp[0] = Math.min(sp[0], starts[i]); sp[1] = Math.max(sp[1], starts[i] + dur[i]); runSpan.set(r, sp); });
  const sections = sents.map((s, i) => i).filter(i => sents[i].closest('h2'));
  const secName = i => { let n = 'Intro'; for (const k of sections) { if (k <= i) n = sents[k].textContent.trim(); else break; } return n; };

  // where each block starts in the timeline, and how long it lasts
  const blockStart = blocks.map(b => sents.indexOf(b.querySelector('.s')));
  const blockDur = blocks.map((b, k) => { let d = 0; b.querySelectorAll('.s').forEach(s => { d += dur[sents.indexOf(s)] || 0; }); return d; });

  /* ---------- rail labels: section names beside the rail, shown on hover ---------- */
  const railNav = document.createElement('nav'); railNav.className = 'rail-nav'; railNav.setAttribute('aria-label', 'Sections');
  const railBtns = sections.map(k => {
    const b = document.createElement('button'); b.type = 'button';
    b.style.top = (starts[k] / total * 100).toFixed(2) + '%';
    const lab = document.createElement('span'); lab.textContent = sents[k].textContent.trim(); b.appendChild(lab);
    b.addEventListener('click', () => { if (html.classList.contains('pc-on')) seek(starts[k] + 0.001); else scrollToSentence(sents[k]); });
    railNav.appendChild(b); return b;
  });
  document.body.appendChild(railNav);
  let railIdx = -2;
  function railCur() {
    const frac = html.classList.contains('pc-on') ? pos / total : readFrac;
    let idx = -1; sections.forEach((k, n) => { if (starts[k] / total <= frac + 0.0005) idx = n; });
    if (idx === railIdx) return; railIdx = idx;
    railBtns.forEach((b, n) => b.classList.toggle('cur', n === idx));
  }

  /* ---------- rail: progress line, or level meter while narrating ---------- */
  const rail = document.querySelector('.rail');
  const rctx = rail && rail.getContext ? rail.getContext('2d') : null;
  const npMeter = document.querySelector('.np-meter');
  const mctx = npMeter && npMeter.getContext ? npMeter.getContext('2d') : null;
  let colors = {};
  const readColors = () => { const cs = getComputedStyle(html); colors = { c: cs.getPropertyValue('--cyan').trim(), v: cs.getPropertyValue('--violet').trim(), p: cs.getPropertyValue('--pink').trim(), b: cs.getPropertyValue('--brass').trim(), bg: cs.getPropertyValue('--bg').trim(), m: cs.getPropertyValue('--muted').trim(), r: cs.getPropertyValue('--rule').trim(), dark: cs.getPropertyValue('color-scheme').includes('dark') }; };
  readColors(); document.addEventListener('ag:theme', () => { readColors(); drawRail(); });
  const hash = (a, b) => { const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x); };
  function amp(t) { // a plausible voice envelope from the word timings
    if (t < 0 || t >= total) return 0;
    const i = idxAt(t), local = t - starts[i], wa = wordAt[i];
    for (let k = 0; k < wa.length; k++) {
      const [a, b] = wa[k];
      if (local >= a && local < b) {
        const f = (local - a) / (b - a), syl = Math.max(1, Math.round(sentWords[i][k].textContent.length / 3));
        return Math.pow(Math.sin(Math.PI * f), 0.6) * (0.5 + 0.5 * hash(i, k)) * (0.72 + 0.28 * Math.abs(Math.sin(f * Math.PI * syl)));
      }
    }
    return 0;
  }
  function sizeCanvas(c) { const d = Math.min(2, window.devicePixelRatio || 1); const w = c.clientWidth || 20, h = c.clientHeight || 100; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } return [w, h, d]; }
  let readFrac = 0;
  function drawRail() {
    if (!rctx) return;
    const [W, Hh, d] = sizeCanvas(rail);
    rctx.setTransform(d, 0, 0, d, 0, 0); rctx.clearRect(0, 0, W, Hh);
    const x = Math.min(10, W / 2);
    const pcOn = html.classList.contains('pc-on');
    const frac = pcOn ? pos / total : readFrac;
    rctx.fillStyle = colors.r; rctx.fillRect(x - 1, 0, 2, Hh);
    sections.forEach(k => {
      const y = Math.round(starts[k] / total * Hh), passed = starts[k] / total <= frac + 0.0005;
      rctx.beginPath(); rctx.moveTo(x, y - 3.5); rctx.lineTo(x + 3.5, y); rctx.lineTo(x, y + 3.5); rctx.lineTo(x - 3.5, y); rctx.closePath();
      rctx.fillStyle = colors.bg; rctx.fill(); rctx.lineWidth = 1;
      if (passed) { rctx.strokeStyle = colors.b; rctx.globalAlpha = 0.75; rctx.stroke(); }
      else { rctx.strokeStyle = colors.m; rctx.globalAlpha = 0.6; rctx.stroke(); }
      rctx.globalAlpha = 1;
    });
    const g = rctx.createLinearGradient(0, 0, 0, Hh); g.addColorStop(0, colors.v); g.addColorStop(1, colors.c);
    rctx.fillStyle = g; rctx.globalAlpha = 0.5; rctx.fillRect(x - 1, 0, 2, frac * Hh); rctx.globalAlpha = 1;
    const hy = frac * Hh;
    if (pcOn) {
      for (let dt = 0; dt < 3.2; dt += 0.04) {
        const a = amp(pos - dt * speeds[speedIdx]); if (a <= 0) continue;
        const y = hy - dt * 30; if (y < 0) break;
        rctx.globalAlpha = Math.exp(-dt / 1.1) * (dt === 0 ? 1 : 0.9);
        rctx.fillStyle = dt < 0.08 ? colors.c : colors.v;
        const hw = 1 + a * (W / 2 - 2);
        rctx.fillRect(x - hw, y - 1, hw * 2, 2);
      }
      rctx.globalAlpha = 1;
    }
    rctx.fillStyle = colors.c; rctx.globalAlpha = colors.dark ? 0.25 : 0.18; rctx.beginPath(); rctx.arc(x, hy, 6, 0, 7); rctx.fill();
    rctx.globalAlpha = 1; rctx.beginPath(); rctx.arc(x, hy, 2.4, 0, 7); rctx.fill();
  }
  function drawMeter() {
    if (!mctx || !npMeter.clientWidth) return;
    const [W, Hh, d] = sizeCanvas(npMeter);
    mctx.setTransform(d, 0, 0, d, 0, 0); mctx.clearRect(0, 0, W, Hh);
    const step = 4, mid = Hh / 2;
    for (let n = 0; n * step < W; n++) {
      const dt = n * 0.05, a = amp(pos - dt * speeds[speedIdx]);
      const x = W - 2 - n * step, h = Math.max(1, a * (Hh - 4));
      mctx.globalAlpha = n === 0 ? 1 : Math.max(0.08, Math.exp(-dt / 1.4));
      mctx.fillStyle = n < 2 ? colors.c : colors.v;
      mctx.fillRect(x - 1, mid - h / 2, 2, h);
    }
    mctx.globalAlpha = 1;
  }

  /* ---------- layout: floats + run heights ---------- */
  function layout() {
    if (desk.matches) {
      floats.forEach(fl => fl.run.style.removeProperty('--fig-h'));
      const artBottom = art.getBoundingClientRect().bottom;
      const geo = floats.map(fl => { const r = fl.run.getBoundingClientRect(); return [r.top, r.bottom]; });
      floats.forEach((fl, i) => {
        const nextTop = i + 1 < floats.length ? geo[i + 1][0] : artBottom;
        const gapAfter = Math.max(0, nextTop - geo[i][1]), runH = geo[i][1] - geo[i][0];
        const need = fl.f.offsetHeight + 36;
        fl.lane = Math.max(runH + gapAfter, need);
        if (need > runH + gapAfter) fl.run.style.setProperty('--fig-h', (need - gapAfter) + 'px');
      });
    } else floats.forEach(fl => { fl.run.style.removeProperty('--fig-h'); fl.f.style.transform = ''; fl.y = 0; fl.lane = 0; });
    figs.forEach(f => { try { if (f.api && f.api.resize) f.api.resize(); } catch (err) { console.error('figure', f.id, err); } if (f.frame) f.frame.resize(); });
  }

  /* ---------- reading mode ---------- */
  let litBlock = null, floatRaf = 0, pinnedFig = null;
  function reading() {
    const vh = innerHeight, line = vh * READ;
    const docH = document.documentElement.scrollHeight - vh;
    readFrac = 0;
    if (!html.classList.contains('pc-on')) {
      let cur = null, idx = -1;
      for (let k = 0; k < blocks.length; k++) { const r = blocks[k].getBoundingClientRect(); if (r.top <= line) { cur = blocks[k]; idx = k; } else break; }
      if (cur !== litBlock) {
        blocks.forEach((b, k) => { b.classList.toggle('lit', k === idx); b.classList.toggle('near', idx >= 0 && Math.abs(k - idx) === 1); });
        litBlock = cur;
        if (cur) countUp(cur);
      }
      // progress follows the text being read, so it lines up with the section marks
      if (docH > 0 && scrollY >= docH - 2) readFrac = 1;
      else if (idx >= 0 && blockStart[idx] >= 0) { const r = cur.getBoundingClientRect(); readFrac = clamp((starts[blockStart[idx]] + blockDur[idx] * clamp((line - r.top) / Math.max(1, r.height))) / total); }
      let cueS = null;
      if (cur) cur.querySelectorAll('.s[data-cue]').forEach(s => { if (s.getBoundingClientRect().top <= line + 4) cueS = s; });
      const cueRun = cueS ? cueS.closest('.run') : null;
      figs.forEach(f => {
        if (f === pinnedFig) return;
        let t, on;
        if (desk.matches && f.run) {
          const r = f.run.getBoundingClientRect();
          t = clamp((line - r.top) / Math.max(1, r.height)); on = r.top <= line && r.bottom > line;
        } else {
          const r = f.el.getBoundingClientRect();
          t = clamp((vh * 0.92 - r.top) / (r.height + vh * 0.35)); on = r.top < vh * 0.8 && r.bottom > vh * 0.2;
        }
        const cue = f.run && f.run === cueRun && on ? cueS.dataset.cue : null;
        setFig(f, on, t, cue);
      });
    }
    orns.forEach(o => {
      const r = o.h.getBoundingClientRect(), d = r.top < vh * 0.86;
      if (d && !o.drawn) { o.drawn = true; o.o.draw(true); if (!html.classList.contains('pc-on')) o.o.pulse(); }
    });
    if (desk.matches) {
      floats.forEach(fl => {
        const r = fl.run.getBoundingClientRect(), fh = fl.f.offsetHeight;
        const stick = clamp((vh - fh) / 2, 20, vh * 0.16);
        fl.target = clamp(stick - r.top, 0, Math.max(0, (fl.lane || r.height) - fh - 36));
        if (reduce()) { fl.y = fl.target; fl.f.style.transform = `translateY(${fl.y.toFixed(1)}px)`; }
      });
      if (!reduce() && !floatRaf) floatRaf = requestAnimationFrame(floatStep);
    }
    railCur();
    drawRail();
  }
  function floatStep() {
    floatRaf = 0; let moving = false;
    floats.forEach(fl => {
      const d = fl.target - fl.y;
      if (Math.abs(d) > 0.4) { fl.y += d * 0.14; moving = true; } else fl.y = fl.target;
      fl.f.style.transform = `translateY(${fl.y.toFixed(1)}px)`;
    });
    if (moving) floatRaf = requestAnimationFrame(floatStep);
  }
  let scheduled = false;
  const onScroll = () => { if (scheduled) return; scheduled = true; requestAnimationFrame(() => { scheduled = false; reading(); }); };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', () => { layout(); onScroll(); });
  desk.addEventListener('change', () => { layout(); onScroll(); });
  if (window.ResizeObserver) { let lastH = 0; new ResizeObserver(() => { const h = art.offsetHeight; if (Math.abs(h - lastH) > 4) { lastH = h; layout(); onScroll(); } }).observe(art); }

  /* ---------- read-along ---------- */
  const speeds = [1, 1.25, 1.5, 2, 0.75];
  let pos = 0, playing = false, speedIdx = 0, last = null, cur = -1, follow = true, raf = 0;
  const idxAt = t => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= t) lo = m; else hi = m - 1; } return lo; };
  const fmt = t => { t = Math.max(0, Math.round(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  document.querySelectorAll('.seek-ticks').forEach(box => sections.forEach(k => { const i = document.createElement('i'); i.style.left = (starts[k] / total * 100).toFixed(2) + '%'; box.appendChild(i); }));

  function scrollToSentence(s) {
    if (!s) return;
    const r = s.getBoundingClientRect();
    window.scrollTo({ top: r.top + scrollY - innerHeight * READ, behavior: reduce() ? 'auto' : 'smooth' });
  }
  const np = document.querySelector('.np'), npFig = np && np.querySelector('.np-fig');
  let npHeld = null;
  function npRestore() {
    if (!npHeld) return;
    if (npRO) { npRO.disconnect(); npRO = null; }
    npHeld.nodes.forEach(n => { n.style.zoom = ''; n.style.width = ''; }); npZoom = 1;
    npHeld.ph.replaceWith(...npHeld.nodes);
    npHeld = null; layout();
  }
  // The figure on the phone player's stage: the one beside this sentence, or else the last one before it, so a
  // paragraph with no figure keeps the previous picture up. Before the first figure there is none, which also
  // clears the stage when the listener scrubs back to the start.
  const npRunAt = i => { for (let k = i; k >= 0; k--) if (sentRun[k]) return sentRun[k]; return null; };
  function npShow(run) {
    if (!npFig || desk.matches || html.classList.contains('np-closed')) return;
    const list = run ? figsOfRun(run) : [];
    if (!list.length) { npRestore(); return; }                  // nothing to show here (the intro): clear the stage
    if (npHeld && npHeld.run === run) return;
    npRestore();
    const fl = list[0].el.closest('.flt');
    if (!fl) return;
    const ph = document.createComment('np'); fl.replaceWith(ph);
    npFig.replaceChildren(fl);
    npHeld = { nodes: [fl], ph, run };
    list.forEach(f => { f.api && f.api.resize && f.api.resize(); f.frame && f.frame.resize(); });
    npWatch(fl);
  }
  // The phone player gives the figure whatever height the captions and controls leave. A figure taller than that
  // used to be cut off at the bottom; now it is scaled down to fit, and re-fitted whenever it grows or shrinks
  // (several figures change height as they play).
  let npRO = null, npZoom = 1;
  function npFit() {
    const fl = npFig && npFig.firstElementChild;
    if (!fl) return;
    const cs = getComputedStyle(npFig);
    const room = npFig.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 8;
    let tall = 0;
    for (const c of fl.children) tall += c.getBoundingClientRect().height;
    tall += (fl.children.length - 1) * 10 * npZoom;                       // as drawn now, at the current scale
    let z = npZoom;
    if (room <= 40 || !tall) z = 1;
    else if (fl.querySelector('.fig-b > svg')) {
      // A drawing keeps its proportions: scale it as a picture, narrower by the same factor (left at full width
      // it would grow straight back to fill it).
      z = Math.min(1, Math.max(0.5, room / (tall / npZoom)));
    } else if (tall > room + 1) z = Math.max(0.5, npZoom * room / tall);    // text figures keep the full width and
    else if (npZoom < 1 && tall < room * 0.82) z = Math.min(1, npZoom * room * 0.96 / tall);   // re-wrap as they scale
    if (Math.abs(z - npZoom) < 0.01) return;
    npZoom = z; fl.style.zoom = z === 1 ? '' : z.toFixed(3);
    fl.style.width = z !== 1 && fl.querySelector('.fig-b > svg') ? (z * 100).toFixed(1) + '%' : '';
  }
  function npWatch(fl) {
    if (npRO) npRO.disconnect();
    npZoom = 1; fl.style.zoom = ''; fl.style.width = '';
    if (!('ResizeObserver' in window)) { npFit(); return; }
    npRO = new ResizeObserver(npFit);
    npRO.observe(npFig); [...fl.children].forEach(c => npRO.observe(c));
    // and directly: the player may still be hidden at this moment (no height to measure yet), and an observer's
    // first report can be late
    npFit(); requestAnimationFrame(npFit); setTimeout(npFit, 120); setTimeout(npFit, 600);
  }
  const capPrev = np && np.querySelector('.np-prev'), capNow = np && np.querySelector('.np-now'), capNext = np && np.querySelector('.np-next');
  let capWords = [];
  function captions(i) {
    if (!capNow || i < 0) return;
    capPrev.textContent = sents[i - 1] ? sents[i - 1].textContent : '';
    capNext.textContent = sents[i + 1] ? sents[i + 1].textContent : '';
    const cap = capNow.parentElement; cap.classList.remove('np-tight', 'np-solo');
    capNow.replaceChildren(); capWords = sentWords[i].map((w, k) => { if (k) capNow.appendChild(document.createTextNode(' ')); const sp = document.createElement('span'); sp.className = 'w'; sp.textContent = w.textContent; capNow.appendChild(sp); return sp; });
    // The caption area has a fixed height, so the figure above it never moves. A long sentence takes the room of
    // the line before it, then of the line after it, instead of pushing the figure up.
    // (the lines are stacked from the bottom, so what doesn't fit sticks out of the top: add the heights up)
    const over = () => [capPrev, capNow, capNext].reduce((h, el) => h + (el.offsetHeight ? el.offsetHeight + 6 : 0), -6) > cap.clientHeight + 1;
    if (over()) cap.classList.add('np-tight');
    if (over()) cap.classList.add('np-solo');
    npFit();
  }
  function setCur(i, force) {
    if (i === cur && !force) return;
    if (sents[cur]) sents[cur].classList.remove('is-now');
    sents.forEach((s, k) => s.classList.toggle('is-read', k < i));
    cur = i;
    const s = sents[i];
    s.classList.add('is-now');
    blocks.forEach(b => b.classList.remove('p-now'));
    const b = s.closest('.blk'); if (b) b.classList.add('p-now');
    document.querySelectorAll('[data-pc-sec]').forEach(e => { e.textContent = secName(i); });
    captions(i);
    npShow(npRunAt(i));
    if (follow && html.classList.contains('pc-on')) scrollToSentence(s);
  }
  let lastWordEl = null, lastCapWord = null, lastTimeTxt = '';
  function paint() {
    const i = idxAt(pos);
    setCur(i);
    const local = pos - starts[i], wa = wordAt[i];
    let k = -1; for (let n = 0; n < wa.length; n++) if (local >= wa[n][0]) k = n;
    const inPause = k >= 0 && local > wa[k][1];
    const wEl = k >= 0 && !inPause ? sentWords[i][k] : null;
    if (wEl !== lastWordEl) { if (lastWordEl) lastWordEl.classList.remove('on'); if (wEl && !reduce()) wEl.classList.add('on'); lastWordEl = wEl; }
    const cw = k >= 0 && !inPause ? capWords[k] : null;
    if (cw !== lastCapWord) { if (lastCapWord) lastCapWord.classList.remove('on'); if (cw && !reduce()) cw.classList.add('on'); lastCapWord = cw; }
    const run = sentRun[i], sp = run ? runSpan.get(run) : null, a = playing && !reduce() ? amp(pos) : 0;
    figs.forEach(f => {
      if (run && f.run === run) { setFig(f, true, seg(pos, sp[0], sp[1]), sents[i].dataset.cue || null); if (f.frame) f.frame.amp(a); }
      else { if (f.on) setFig(f, false, null, null); if (f.frame) f.frame.amp(0); }
    });
    const sk = sections.filter(n => n <= i).pop();
    orns.forEach(o => { const on = sk != null && o.h.contains(sents[sk]); if (on && !o.drawn) { o.drawn = true; o.o.draw(true); } o.o.hot(on); });
    const pc = pos / total;
    html.style.setProperty('--pc', pc.toFixed(4));
    document.querySelectorAll('[data-pc-seek]').forEach(e => e.setAttribute('aria-valuenow', Math.round(pc * 100)));
    const txt = fmt(pos / speeds[speedIdx]) + ' / ' + fmt(total / speeds[speedIdx]);
    if (txt !== lastTimeTxt) { document.querySelectorAll('[data-pc-time]').forEach(e => { e.textContent = txt; }); lastTimeTxt = txt; }
    railCur(); drawRail(); drawMeter();
  }
  function tick(ts) {
    if (!playing) return;
    const was = pos;
    if (audio) pos = audio.currentTime;
    else { if (last == null) last = ts; pos += Math.min(0.25, (ts - last) / 1000) * speeds[speedIdx]; last = ts; }
    // for the counter: how much has actually been played (a jump along the bar is not listening)
    if (pos > was && pos - was < 1) { heard += pos - was; heardMarks(heard / total); }
    if (pos >= total || (audio && audio.ended)) { pos = total - 0.001; paint(); end(); return; }
    paint();
    if (npHeld) npFit();
    raf = requestAnimationFrame(tick);
  }
  function labels() {
    document.querySelectorAll('[data-pc-toggle]').forEach(b => {
      b.setAttribute('aria-pressed', String(playing));
      const l = b.querySelector('[data-pc-label]');
      if (l) l.textContent = playing ? 'Pause' : (pos > 0 && html.classList.contains('pc-on') ? 'Resume' : (b.dataset.pcIdle || 'Play'));
    });
    document.querySelectorAll('[data-pc-speed]').forEach(b => { b.textContent = speeds[speedIdx] + '×'; });
  }
  function enter() {
    if (!html.classList.contains('pc-on')) {
      html.classList.add('pc-on');
      blocks.forEach(b => b.classList.remove('lit', 'near')); litBlock = null;
      if (!desk.matches) html.classList.remove('np-closed');
    }
  }
  let heard = 0;
  const heardMarks = trackMarks('listen', slug);
  function play() {
    track('listen_start', slug);
    if (pos >= total - 0.01) pos = 0;
    enter();
    playing = true; follow = true; last = null;
    if (audio) { audio.currentTime = pos; audio.playbackRate = speeds[speedIdx]; audio.play().catch(() => pause()); }
    html.classList.add('pc-playing'); html.classList.remove('pc-detached', 'pc-ended');
    setCur(idxAt(pos), true); paint();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); labels();
  }
  function pause() { playing = false; if (audio) audio.pause(); cancelAnimationFrame(raf); html.classList.remove('pc-playing'); figs.forEach(f => f.frame && f.frame.amp(0)); labels(); }
  function end() { pause(); html.classList.add('pc-ended'); labels(); }
  function stop() {
    pause(); pos = 0; cur = -1; npRestore();
    if (audio) audio.currentTime = 0;
    html.classList.remove('pc-on', 'pc-detached', 'pc-ended', 'np-closed');
    html.style.setProperty('--pc', '0');
    sents.forEach(s => s.classList.remove('is-now', 'is-read'));
    blocks.forEach(b => b.classList.remove('p-now'));
    if (lastWordEl) lastWordEl.classList.remove('on'); lastWordEl = null;
    orns.forEach(o => o.o.hot(false));
    lastTimeTxt = '';
    document.querySelectorAll('[data-pc-time]').forEach(e => { e.textContent = fmt(total); });
    labels(); onScroll();
  }
  function seek(t) {
    pos = clamp(t, 0, total - 0.001);
    if (audio) audio.currentTime = pos;
    enter(); html.classList.remove('pc-ended', 'pc-detached'); follow = true;
    setCur(idxAt(pos), true); paint();
    if (!playing) labels();
  }

  document.addEventListener('click', e => {
    const t = e.target.closest('[data-pc-toggle],[data-pc-speed],[data-pc-stop],[data-pc-follow],[data-pc-step],[data-np-close],[data-np-open]');
    if (t) {
      if (t.hasAttribute('data-pc-toggle')) playing ? pause() : play();
      else if (t.hasAttribute('data-pc-speed')) { speedIdx = (speedIdx + 1) % speeds.length; if (audio) audio.playbackRate = speeds[speedIdx]; lastTimeTxt = ''; paint(); labels(); }
      else if (t.hasAttribute('data-pc-stop')) stop();
      else if (t.hasAttribute('data-pc-follow')) { follow = true; html.classList.remove('pc-detached'); scrollToSentence(sents[cur]); }
      else if (t.hasAttribute('data-pc-step')) { const k = clamp(cur + +t.dataset.pcStep, 0, sents.length - 1); seek(starts[k] + 0.001); }
      else if (t.hasAttribute('data-np-close')) { npRestore(); html.classList.add('np-closed'); follow = true; scrollToSentence(sents[cur]); }
      else if (t.hasAttribute('data-np-open')) { html.classList.remove('np-closed'); npHeld = null; npShow(npRunAt(cur)); captions(cur); }
      return;
    }
    if (e.target.closest('.fig, a, button')) return;
    const s = e.target.closest('.s');
    if (s && html.classList.contains('pc-on') && !window.getSelection().toString()) { seek(starts[sents.indexOf(s)] + 0.001); }
  });
  let dragging = null;
  const seekFrom = (bar, x) => { const r = bar.getBoundingClientRect(); seek(clamp((x - r.left) / Math.max(1, r.width)) * total); };
  document.addEventListener('pointerdown', e => { const b = e.target.closest('[data-pc-seek]'); if (!b) return; dragging = b; seekFrom(b, e.clientX); e.preventDefault(); });
  addEventListener('pointermove', e => { if (dragging) seekFrom(dragging, e.clientX); });
  addEventListener('pointerup', () => { dragging = null; });
  const detach = () => { if (playing && follow && html.classList.contains('pc-on')) { follow = false; html.classList.add('pc-detached'); } };
  document.addEventListener('keydown', e => {
    if (html.classList.contains('reel-open')) return;
    const b = e.target.closest && e.target.closest('[data-pc-seek]');
    if (b && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); seek(pos + (e.key === 'ArrowRight' ? 5 : -5)); return; }
    if (e.key === 'Escape' && html.classList.contains('pc-on') && !html.classList.contains('np-closed') && !desk.matches) { npRestore(); html.classList.add('np-closed'); }
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) detach();
    if (e.key === ' ' && html.classList.contains('pc-on') && (e.target === document.body || e.target === html)) { e.preventDefault(); playing ? pause() : play(); }
  });
  addEventListener('wheel', detach, { passive: true });
  addEventListener('touchmove', e => { if (!e.target.closest('.np')) detach(); }, { passive: true });

  window.Podcast = { sents, starts, dur, total, figs, play, pause, stop, seek, get pos() { return pos; }, get index() { return cur; }, get playing() { return playing; } };

  document.querySelectorAll('[data-pc-time]').forEach(e => { e.textContent = fmt(total); });
  labels();
  layout();
  reading();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { layout(); reading(); });
  if (location.hash === '#listen') setTimeout(() => { play(); }, 400);
  document.addEventListener('reel:listen', () => { seek(0); play(); });
  document.addEventListener('reel:read', () => { window.scrollTo({ top: 0, behavior: reduce() ? 'auto' : 'smooth' }); });
  // review links: ?fig=<id>&p=<0..1>&cue=<name> scrolls to a figure and holds it at that state; ?listen=<seconds>
  // opens the read-along paused at that time
  const qp = new URLSearchParams(location.search);
  if (qp.has('fig')) {
    const f = figs.find(x => x.id === qp.get('fig'));
    if (f) {
      pinnedFig = f;
      // &solo hides everything but this figure's run, so it can be looked at (or captured) on its own
      if (qp.has('solo')) { root.querySelector('.phead').hidden = true; [...art.children].forEach(c => { if (c !== f.run) c.hidden = true; }); layout(); }
      const r = f.el.getBoundingClientRect();
      window.scrollTo(0, r.top + scrollY - Math.max(20, (innerHeight - r.height) / 2));
      setFig(f, true, clamp(+qp.get('p') || 0), qp.get('cue') || null);
    }
  }
  if (qp.has('listen')) seek(+qp.get('listen') || 0);
  // the counter: the page was opened; how far down it was read (only while not listening, when the page scrolls
  // by itself); and the two links out
  trackView(slug);
  const readMarks = trackMarks('read', slug);
  const readNow = () => { if (html.classList.contains('pc-on')) return; const r = art.getBoundingClientRect(); if (r.height > 0) readMarks(clamp((innerHeight - r.top) / r.height)); };
  addEventListener('scroll', readNow, { passive: true });
  document.addEventListener('click', e => { if (e.target.closest('a.plain')) track('plain_click', slug); else if (e.target.closest('a.repo')) track('repo_click', slug); });
  html.classList.add('post-ready');
  document.removeEventListener('click', noteEarlyTap);
  if (earlyTap && !html.classList.contains('pc-on')) play();   // opens the player; a browser may still ask for one more tap to start sound
}
start();
