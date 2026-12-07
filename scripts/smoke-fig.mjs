// Smoke test for post figures, without a browser.
// Usage: node scripts/smoke-fig.mjs <figure-id> [more ids]   (no ids: every figure in the post)
// Builds each figure in jsdom, then drives it the way the page does: progress forwards and backwards,
// every cue name from meta.js, resize and theme. Fails on any thrown error or a missing API method.
import { JSDOM } from 'jsdom';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(here, '../src/figures/memory-not-context');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true });
const { window } = dom;
for (const k of ['window', 'document', 'Node', 'NodeFilter', 'HTMLElement', 'SVGElement', 'Element', 'CustomEvent', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance']) {
  try { globalThis[k] = k === 'window' ? window : (typeof window[k] === 'function' && !/^[A-Z]/.test(k) ? window[k].bind(window) : window[k]); } catch { /* read-only global, keep Node's */ }
}
const mm = q => ({ matches: /min-width: 900px/.test(q) ? !process.env.NARROW : false, media: q, addEventListener() {}, removeEventListener() {} });
globalThis.matchMedia = window.matchMedia = mm;
globalThis.ResizeObserver = window.ResizeObserver = class { observe() {} disconnect() {} };
globalThis.IntersectionObserver = window.IntersectionObserver = class { observe() {} disconnect() {} };

const { figures } = await import(pathToFileURL(path.join(dir, 'meta.js')));
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(figures);
let failed = 0;
for (const id of ids) {
  try {
    if (!figures[id]) throw new Error('no such figure in meta.js');
    const build = (await import(pathToFileURL(path.join(dir, id + '.js')))).default;
    const fig = document.createElement('figure'); fig.className = 'fig f-' + id;
    const body = document.createElement('div'); body.className = 'fig-b'; fig.append(body); document.body.append(fig);
    const api = build(body, fig);
    if (!api || typeof api.progress !== 'function' || typeof api.cue !== 'function') throw new Error('builder must return { progress, cue }');
    const cues = [...new Set(figures[id].cues.map(c => c[1]))];
    for (const t of [0, 0.1, 0.25, 0.4, 0.5, 0.65, 0.8, 0.95, 1, 0.3, 0]) api.progress(t);
    for (const c of [...cues, null]) { api.cue(c); api.progress(0.6); }
    api.progress(1);
    if (api.resize) api.resize();
    if (api.theme) api.theme();
    const stub = /Figure in progress/.test(body.textContent);
    console.log(`${stub ? 'STUB' : 'ok  '}  ${id}  (${body.querySelectorAll('*').length} elements, cues: ${cues.join(', ')})`);
  } catch (err) { failed++; console.error(`FAIL  ${id}\n`, err); }
}
process.exit(failed ? 1 : 0);
