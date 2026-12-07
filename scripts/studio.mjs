// The recording studio: a small local server for recording narration, one segment at a time.
//   npm run studio        then open http://localhost:4330
// It serves scripts/studio.html, hands it the scripts (posts and short versions), stores every take under
// recordings/<script-id>/, and runs the build step (stitch, align, export) on request. Nothing leaves this machine.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ROOT, listScripts, loadScript } from './lib-script.mjs';

const PORT = +process.env.STUDIO_PORT || 4330;
const REC = path.join(ROOT, 'recordings');
const safeId = id => { if (!/^[a-z0-9-]+$/.test(id || '')) throw new Error('bad script id'); return id; };
const dirOf = id => path.join(REC, safeId(id));
const stateFile = id => path.join(dirOf(id), 'state.json');
const readState = id => { try { return JSON.parse(fs.readFileSync(stateFile(id), 'utf8')); } catch { return { segments: {} }; } };
const writeState = (id, st) => { fs.mkdirSync(dirOf(id), { recursive: true }); fs.writeFileSync(stateFile(id), JSON.stringify(st, null, 1)); };
const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
const bodyOf = req => new Promise((ok, bad) => { const parts = []; req.on('data', c => parts.push(c)); req.on('end', () => ok(Buffer.concat(parts))); req.on('error', bad); });
const EXT = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/wav': 'wav' };
const python = () => { const v = path.join(ROOT, '.venv-audio', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python'); return fs.existsSync(v) ? v : 'python'; };

// the script as the studio shows it: segments plus, for each, its takes and which one is chosen
function view(id) {
  const script = loadScript(id), st = readState(id);
  script.segments.forEach((g, i) => {
    const s = st.segments[i] || { takes: [] };
    g.takes = s.takes.filter(t => fs.existsSync(path.join(dirOf(id), t.file)));
    g.takes.forEach(t => { t.id = t.id || t.file; });
    g.chosen = g.takes.some(t => t.id === s.chosen) ? s.chosen : null;
    // a take recorded against different words has to be done again
    g.stale = !!g.chosen && (g.takes.find(t => t.id === g.chosen) || {}).hash !== g.hash;
  });
  return script;
}

let building = false;
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const p = url.pathname, q = url.searchParams;
    if (p === '/' || p === '/index.html') return send(res, 200, fs.readFileSync(path.join(ROOT, 'scripts', 'studio.html')), 'text/html; charset=utf-8');
    if (p === '/api/scripts') return send(res, 200, listScripts());
    if (p === '/api/script') return send(res, 200, view(safeId(q.get('id'))));

    if (p === '/api/take' && req.method === 'POST') {
      // One segment's take, or (with `spans`) one continuous session that covers several segments:
      // spans = [{ seg, from, to }], seconds into the recording.
      const id = safeId(q.get('id'));
      const script = loadScript(id);
      const spans = q.get('spans') ? JSON.parse(q.get('spans')) : [{ seg: +q.get('seg') }];
      if (!spans.length || spans.some(sp => !(sp.seg >= 0 && sp.seg < script.segments.length))) throw new Error('bad segment');
      const data = await bodyOf(req);
      if (data.length < 800) throw new Error('empty recording');
      const ext = EXT[(req.headers['content-type'] || '').split(';')[0]] || 'webm';
      const session = !!q.get('spans');
      const file = session ? `session-${Date.now()}.${ext}` : `seg-${String(spans[0].seg).padStart(3, '0')}-${Date.now()}.${ext}`;
      fs.mkdirSync(dirOf(id), { recursive: true });
      fs.writeFileSync(path.join(dirOf(id), file), data);
      const st = readState(id), at = new Date().toISOString();
      for (const sp of spans) {
        const s = st.segments[sp.seg] || (st.segments[sp.seg] = { takes: [] });
        const take = session
          ? { id: `${file}#${sp.from}`, file, hash: script.segments[sp.seg].hash, from: +sp.from, to: +sp.to, seconds: +(sp.to - sp.from).toFixed(2), at }
          : { id: file, file, hash: script.segments[sp.seg].hash, seconds: +q.get('seconds') || 0, at };
        s.takes.push(take);
        s.chosen = take.id;
      }
      writeState(id, st);
      return send(res, 200, { file });
    }
    if (p === '/api/choose' && req.method === 'POST') {            // pick an earlier take, or none
      const id = safeId(q.get('id')), seg = +q.get('seg'), st = readState(id);
      if (st.segments[seg]) { st.segments[seg].chosen = q.get('take') || null; writeState(id, st); }
      return send(res, 200, { ok: true });
    }
    if (p === '/take') {
      const file = path.basename(q.get('file') || '');
      const full = path.join(dirOf(q.get('id')), file);
      if (!/^(seg-\d+|session)-\d+\.\w+$/.test(file) || !fs.existsSync(full)) return send(res, 404, { error: 'no such take' });
      // byte ranges, so the browser can jump to a segment inside a long session
      const size = fs.statSync(full).size, type = 'audio/' + (file.endsWith('.m4a') ? 'mp4' : path.extname(file).slice(1));
      const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      if (!m) { res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' }); return fs.createReadStream(full).pipe(res); }
      const start = m[1] ? +m[1] : Math.max(0, size - +m[2]), end = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
      if (start > end || start >= size) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
      res.writeHead(206, { 'Content-Type': type, 'Content-Length': end - start + 1, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' });
      return fs.createReadStream(full, { start, end }).pipe(res);
    }
    if (p === '/api/build' && req.method === 'POST') {
      if (building) return send(res, 409, { error: 'a build is already running' });
      building = true;
      const child = spawn(python(), [path.join(ROOT, 'scripts', 'build-audio.py'), safeId(q.get('id'))], { cwd: ROOT });
      let log = '';
      child.stdout.on('data', d => { log += d; }); child.stderr.on('data', d => { log += d; });
      child.on('close', code => { building = false; send(res, 200, { ok: code === 0, log }); });
      child.on('error', err => { building = false; send(res, 200, { ok: false, log: String(err) }); });
      return;
    }
    send(res, 404, { error: 'not found' });
  } catch (err) { send(res, 400, { error: String(err.message || err) }); }
}).listen(PORT, '127.0.0.1', () => console.log(`Recording studio: http://localhost:${PORT}`));
