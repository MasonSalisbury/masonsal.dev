// Turns the per-call context logs from the experiment repo into small JSON the post figures draw.
// Usage: node scripts/build-traces.mjs [path-to-blog-data]
// Source: AgentContextExperiment/docs/blog-data (context-trace-hledger2-haiku.csv, context-events-hledger2.csv).
// Output: src/figures/memory-not-context/data/traces.json
//   runs[name].pts = [[turnPosition, kTokens], ...]  (turnPosition runs 0..120; min and max kept per bucket so drops survive)
//   runs[name].events = [[turn, kBefore, kAfter], ...] (compactions or rebuilds)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = process.argv[2] || path.resolve(here, '../../AgentContextExperiment/docs/blog-data');
const out = path.resolve(here, '../src/figures/memory-not-context/data/traces.json');
const BUCKET = 0.3;

const rows = fs.readFileSync(path.join(src, 'context-trace-hledger2-haiku.csv'), 'utf8').trim().split(/\r?\n/).slice(1).map(l => l.split(','));
const byRun = {};
for (const r of rows) (byRun[r[0]] ||= []).push({ turn: +r[2], tok: +r[7] });

const runs = {};
for (const [name, calls] of Object.entries(byRun)) {
  const perTurn = {};
  calls.forEach(c => { (perTurn[c.turn] ||= []).push(c.tok); });
  const pos = [];
  for (const [turn, toks] of Object.entries(perTurn)) toks.forEach((tok, i) => pos.push([+turn - 1 + (i + 0.5) / toks.length, tok]));
  pos.sort((a, b) => a[0] - b[0]);
  const buckets = new Map();
  for (const [x, tok] of pos) {
    const b = Math.floor(x / BUCKET);
    const cur = buckets.get(b);
    if (!cur) buckets.set(b, { first: [x, tok], min: [x, tok], max: [x, tok], last: [x, tok] });
    else { if (tok < cur.min[1]) cur.min = [x, tok]; if (tok > cur.max[1]) cur.max = [x, tok]; cur.last = [x, tok]; }
  }
  const pts = [];
  for (const b of [...buckets.keys()].sort((a, c) => a - c)) {
    const { first, min, max, last } = buckets.get(b);
    const uniq = [...new Map([first, min, max, last].map(p => [p[0], p])).values()].sort((a, c) => a[0] - c[0]);
    uniq.forEach(([x, tok]) => pts.push([+x.toFixed(2), Math.round(tok / 1000)]));
  }
  runs[name] = { pts, peak: Math.round(Math.max(...calls.map(c => c.tok)) / 1000), events: [] };
}

const ev = fs.readFileSync(path.join(src, 'context-events-hledger2.csv'), 'utf8').trim().split(/\r?\n/).slice(1).map(l => l.split(','));
for (const e of ev) if (runs[e[0]]) runs[e[0]].events.push([+e[2], Math.round(+e[5] / 1000), Math.round(+e[6] / 1000)]);

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ source: 'coding task (hledger2), Claude Haiku 5.5, one run each; provider-reported prompt tokens per model call', turns: 120, runs }));
for (const [n, r] of Object.entries(runs)) console.log(n, r.pts.length, 'points, peak', r.peak + 'k,', r.events.length, 'events');
