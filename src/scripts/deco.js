/* Deco line work drawn in light. Nothing here is a picture of anything: stepped frames, small fans and
   parallel rules, drawn as thin strokes that ignite (draw in, then catch like a tube) and fade slowly.
   window.Deco = { frame(fig), ornament(h2), fan(svg, opts), mark(el) } */
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const reduce = () => !!(window.AGSite && window.AGSite.reduce);
  const S = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const f1 = v => (Math.round(v * 10) / 10).toString();

  /* ---------- stepped frame around a figure ---------- */
  function frame(fig) {
    const svg = S('svg', { class: 'frm', 'aria-hidden': 'true', focusable: 'false' });
    fig.appendChild(svg);
    const g = S('g', { class: 'glow-g' }, svg);
    const tubeL = S('path', { class: 'tube', pathLength: 1 }, g);
    const tubeR = S('path', { class: 'tube', pathLength: 1 }, g);
    const inners = [0, 1, 2, 3].map(() => S('path', { class: 'inner', pathLength: 1 }, g));
    const rays = [];
    for (let i = 0; i < 7; i++) { const r = S('path', { class: 'ray', pathLength: 1 }, g); r.style.setProperty('--i', Math.abs(i - 3)); rays.push(r); }
    const spark = S('path', { class: 'spark', pathLength: 1 }, svg);
    let w = 0, h = 0, seen = false, tFlick = 0, sparkAnim = null;

    function build() {
      const W = fig.offsetWidth, H = fig.offsetHeight;
      if (!W || !H || (W === w && H === h)) return;
      w = W; h = H;
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      const s = Math.min(7, w / 20), cx = w / 2;
      tubeR.setAttribute('d', `M${f1(cx)} 0H${f1(w - 2 * s)}V${f1(s)}H${f1(w - s)}V${f1(2 * s)}H${w}V${f1(h - 2 * s)}H${f1(w - s)}V${f1(h - s)}H${f1(w - 2 * s)}V${h}H${f1(cx)}`);
      tubeL.setAttribute('d', `M${f1(cx)} 0H${f1(2 * s)}V${f1(s)}H${f1(s)}V${f1(2 * s)}H0V${f1(h - 2 * s)}H${f1(s)}V${f1(h - s)}H${f1(2 * s)}V${h}H${f1(cx)}`);
      const y1 = 4.5, y2 = h - 4.5, a = 3 * s;
      [[y1, a], [y1, w - a], [y2, a], [y2, w - a]].forEach(([y, x], k) => inners[k].setAttribute('d', `M${f1(cx)} ${f1(y)}H${f1(x)}`));
      rays.forEach((r, i) => {
        const ang = Math.PI * (1 - (i + 1) / 8), len = i === 3 ? 11 : (i % 2 ? 8 : 6);
        r.setAttribute('d', `M${f1(cx + Math.cos(ang) * 3)} ${f1(-Math.sin(ang) * 3)}L${f1(cx + Math.cos(ang) * len)} ${f1(-Math.sin(ang) * len)}`);
      });
      spark.setAttribute('d', `M${f1(cx)} 0H${f1(w - 2 * s)}V${f1(s)}H${f1(w - s)}V${f1(2 * s)}H${w}V${f1(h - 2 * s)}H${f1(w - s)}V${f1(h - s)}H${f1(w - 2 * s)}V${h}H${f1(2 * s)}V${f1(h - s)}H${f1(s)}V${f1(h - 2 * s)}H0V${f1(2 * s)}H${f1(s)}V${f1(s)}H${f1(2 * s)}V0Z`);
    }
    build();
    if (window.ResizeObserver) new ResizeObserver(build).observe(fig);
    if (reduce()) fig.classList.add('lit-frame');

    return {
      resize: build,
      /* first time: the tube draws in from the crest both ways, then catches. Later: a short flicker. */
      ignite() {
        build();
        if (reduce()) { fig.classList.add('lit-frame'); return; }
        if (!seen) {
          seen = true; fig.classList.add('lit-frame');
          clearTimeout(tFlick); tFlick = setTimeout(() => { fig.classList.add('flick'); setTimeout(() => fig.classList.remove('flick'), 950); }, 1050);
        } else {
          fig.classList.remove('flick'); void fig.offsetWidth; fig.classList.add('flick');
          clearTimeout(tFlick); tFlick = setTimeout(() => fig.classList.remove('flick'), 950);
        }
      },
      /* a point of light runs once round the frame: used when narration or the reading line hits a cue */
      spark() {
        if (reduce() || !seen || !spark.animate) return;
        if (sparkAnim) sparkAnim.cancel();
        spark.style.strokeDasharray = '.07 .93';
        sparkAnim = spark.animate([{ strokeDashoffset: 0, opacity: 0 }, { opacity: 1, offset: .08 }, { opacity: 1, offset: .8 }, { strokeDashoffset: -1, opacity: 0 }],
          { duration: 1500, easing: 'cubic-bezier(.45,.05,.3,1)' });
      },
      amp(a) { fig.style.setProperty('--amp', a > 0.002 ? a.toFixed(3) : '0'); },
    };
  }

  /* ---------- heading ornament: a small fan and a pair of rules ---------- */
  function ornament(h) {
    const svg = S('svg', { class: 'orn', viewBox: '0 0 150 26', 'aria-hidden': 'true', focusable: 'false' });
    const ox = 12, oy = 24;
    for (let i = 0; i <= 6; i++) {
      const a = Math.PI * (i / 6), r0 = 3.5, r1 = i % 2 ? 13 : 20;
      const p = S('path', { pathLength: 1, d: `M${f1(ox + Math.cos(a) * r0)} ${f1(oy - Math.sin(a) * r0)}L${f1(ox + Math.cos(a) * r1)} ${f1(oy - Math.sin(a) * r1)}` }, svg);
      p.style.setProperty('--i', 3 - Math.abs(3 - i));
    }
    S('path', { pathLength: 1, class: 'rule', d: 'M36 24H150' }, svg);
    S('path', { pathLength: 1, class: 'rule', d: 'M36 20H98' }, svg);
    h.insertBefore(svg, h.firstChild);
    if (reduce()) svg.classList.add('drawn');
    let hotT = 0;
    return {
      el: svg,
      draw(on) { svg.classList.toggle('drawn', !!on || reduce()); },
      pulse() { if (reduce()) return; svg.classList.add('hot'); clearTimeout(hotT); hotT = setTimeout(() => svg.classList.remove('hot'), 1600); },
      hot(on) { clearTimeout(hotT); svg.classList.toggle('hot', !!on); },
    };
  }

  /* ---------- a fan of rays (home hero, reel end card) ---------- */
  function fan(svg, opts = {}) {
    const n = opts.rays || 29, cx = opts.cx || 500, cy = opts.cy || 520, r0 = opts.r0 || 60, r1 = opts.r1 || 520;
    const a0 = opts.from != null ? opts.from : 8, a1 = opts.to != null ? opts.to : 172;
    svg.setAttribute('viewBox', opts.viewBox || '0 0 1000 540');
    const arcs = (opts.arcs || [140, 148, 330]).map(r => {
      const p0 = [cx + r * Math.cos(a0 * Math.PI / 180), cy - r * Math.sin(a0 * Math.PI / 180)];
      const p1 = [cx + r * Math.cos(a1 * Math.PI / 180), cy - r * Math.sin(a1 * Math.PI / 180)];
      return S('path', { class: 'fan-arc', pathLength: 1, d: `M${f1(p1[0])} ${f1(p1[1])}A${r} ${r} 0 0 1 ${f1(p0[0])} ${f1(p0[1])}` }, svg);
    });
    const rays = [];
    for (let i = 0; i < n; i++) {
      const deg = a1 - (a1 - a0) * i / (n - 1), a = deg * Math.PI / 180;
      const long = i % 2 === 0, re = long ? r1 : r1 * .62;
      const p = S('path', { class: 'fan-ray', pathLength: 1, d: `M${f1(cx + Math.cos(a) * r0)} ${f1(cy - Math.sin(a) * r0)}L${f1(cx + Math.cos(a) * re)} ${f1(cy - Math.sin(a) * re)}` }, svg);
      p.style.setProperty('--i', Math.abs(i - (n - 1) / 2).toFixed(0));
      rays.push({ p, deg });
    }
    let shown = false;
    const api = {
      show() { if (shown) return; shown = true; svg.classList.add('drawn'); },
      /* light the rays near an angle (degrees), like a beam that follows the pointer */
      aim(deg, strength = 1) {
        rays.forEach(r => {
          const d = deg == null ? 99 : Math.abs(r.deg - deg);
          const v = Math.max(0, 1 - d / 16) * strength;
          r.p.style.setProperty('--hot', v.toFixed(3));
        });
      },
      angleAt(x, y) { // x,y in client px -> degrees from the fan's origin
        const b = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
        if (!b.width || !vb || !vb.width) return null;
        const sx = vb.width / b.width, sy = vb.height / b.height;
        const px = (x - b.left) * sx, py = (y - b.top) * sy;
        const deg = Math.atan2(cy - py, px - cx) * 180 / Math.PI;
        return deg < a0 - 10 || deg > a1 + 10 ? null : deg;
      },
      rays, arcs,
    };
    if (reduce()) api.show();
    return api;
  }

  /* ---------- the site mark: three nested steps, drawn once ---------- */
  function mark(el) {
    const svg = S('svg', { viewBox: '0 0 22 14', 'aria-hidden': 'true', focusable: 'false' });
    S('path', { d: 'M1 13V9H4V5H8V1H14V5H18V9H21V13' }, svg);
    S('path', { d: 'M6 13V8H9V5H13V8H16V13', opacity: '.55' }, svg);
    el.insertBefore(svg, el.firstChild);
  }

  window.Deco = { frame, ornament, fan, mark };
  document.querySelectorAll('.mark').forEach(mark);
})();
