"""Turn the takes recorded in the studio into the audio the site plays.

    npm run audio -- <script-id>            (for example: memory-not-context, or memory-not-context-short)

For every segment of the script it takes the chosen take, finds when each word is spoken (speech recognition with
word timestamps, lined up against the script's own words), trims the silence at both ends, and joins the segments
with natural pauses. It writes public/audio/<id>.mp3 and public/audio/<id>.json and switches the post's frontmatter
on (audio: true, or shortAudio: true). Everything runs on this machine; the first run downloads the speech model.
"""
import sys, os, re, json, subprocess, difflib, pathlib
import numpy as np
import av

ROOT = pathlib.Path(__file__).resolve().parent.parent
RATE = 44100
GAP = {'title': 0.7, 'subtitle': 1.0, 'heading': 0.8, 'para': 0.55, 'beat': 0.4,    # silence after a segment
       'part': 0.18}                                                                # ... and between two takes of one paragraph
LEAD_BEFORE_HEADING = 0.5                                                           # extra silence before a heading
PAD_IN, PAD_OUT = 0.12, 0.28                                                        # kept around the speech
MAX_NATURAL_PAUSE = 1.6                                                             # longest pause kept inside a session


def decode(path, rate=RATE):
    """A take as mono float32 at the given rate."""
    out = []
    with av.open(str(path)) as c:
        rs = av.AudioResampler(format='flt', layout='mono', rate=rate)
        for frame in c.decode(audio=0):
            for f in rs.resample(frame):
                out.append(f.to_ndarray().reshape(-1))
        for f in rs.resample(None):
            out.append(f.to_ndarray().reshape(-1))
    return np.concatenate(out) if out else np.zeros(0, dtype=np.float32)


# Optional voice clean-up (--clean). By default the narration is left sounding the way it was recorded. In order: cut rumble, take the hiss and
# room noise down, pull back the boxy low-mids a headset mic piles up, add presence and air, tame sharp "s" sounds,
# then even out the level so quiet words and loud words sit closer together.
CLEANUP = [
    ('highpass', 'f=85:poles=2'),
    ('afftdn', 'nr=16:nf=-42:tn=1'),                      # noise reduction in dB, with the noise floor tracked
    ('agate', 'threshold=0.012:ratio=1.6:range=0.25:attack=5:release=180:knee=6'),   # pauses a little quieter, never silent
    ('bass', 'g=-3:f=180:t=s:w=0.7'),                     # less boom
    ('equalizer', 'f=240:t=q:w=1.0:g=-4.5'),              # less box
    ('equalizer', 'f=600:t=q:w=1.2:g=-2'),
    ('equalizer', 'f=3400:t=q:w=0.9:g=4.5'),              # presence, where consonants live
    ('treble', 'g=5:f=7500:t=s:w=0.6'),                   # air
    ('deesser', 'i=0.35:m=0.5:f=0.5'),
    ('acompressor', 'threshold=0.07:ratio=3:attack=8:release=140:knee=4:makeup=1'),
]
TARGET_SPEECH_DB = -21.0        # average level of the spoken parts
CEILING_DB = -1.5               # nothing goes above this


def run_filters(samples, chain):
    """Run mono float32 audio through a list of (ffmpeg filter, arguments)."""
    from fractions import Fraction
    g = av.filter.Graph()
    node = g.add_abuffer(format='flt', sample_rate=RATE, layout='mono', time_base=Fraction(1, RATE))
    for name, args in chain:
        nxt = g.add(name, args)
        node.link_to(nxt)
        node = nxt
    sink = g.add('abuffersink')
    node.link_to(sink)
    g.configure()
    out, step = [], 4096

    def drain():
        while True:
            try:
                out.append(sink.pull().to_ndarray().reshape(-1))
            except (av.error.BlockingIOError, av.error.EOFError, BlockingIOError, EOFError):
                return

    for k in range(0, len(samples), step):
        fr = av.AudioFrame.from_ndarray(np.ascontiguousarray(samples[k:k + step]).reshape(1, -1), format='flt', layout='mono')
        fr.sample_rate = RATE
        fr.pts = k
        g.push(fr)
        drain()
    g.push(None)
    drain()
    return np.concatenate(out).astype(np.float32) if out else samples


def speech_level(samples):
    """Average level in dB of the frames that carry speech (the loudest 60%)."""
    win = int(0.05 * RATE)
    n = len(samples) // win
    if not n:
        return -60.0
    rms = np.sqrt((samples[:n * win].reshape(n, win) ** 2).mean(1) + 1e-12)
    top = np.sort(rms)[int(n * 0.4):]
    return float(20 * np.log10(np.sqrt((top ** 2).mean()) + 1e-12))


# --polish: a light touch of tone shaping for a headset mic. No compression, no gating.
POLISH = [
    ('highpass', 'f=70:poles=2'),
    ('equalizer', 'f=250:t=q:w=1.0:g=-2'),
    ('equalizer', 'f=3500:t=q:w=0.9:g=2.5'),
    ('treble', 'g=3:f=8000:t=s:w=0.6'),
]


def enhance(samples, atten):
    """--enhance: DeepFilterNet speech enhancement (scripts/enhance.py, in its own environment). `atten` limits how
    far the background is turned down, in dB; None lets the model remove as much as it can."""
    import tempfile, wave
    py = ROOT / '.venv-enhance' / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
    if not py.exists():
        sys.exit('--enhance needs the enhancer environment (.venv-enhance). See the README.')
    with tempfile.TemporaryDirectory() as tmp:
        src, dst = pathlib.Path(tmp) / 'in.wav', pathlib.Path(tmp) / 'out.wav'
        with wave.open(str(src), 'wb') as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(RATE)
            w.writeframes((np.clip(samples, -1, 1) * 32767).astype('<i2').tobytes())
        cmd = [str(py), str(ROOT / 'scripts' / 'enhance.py'), str(src), str(dst)] + (['--atten', str(atten)] if atten is not None else [])
        done = subprocess.run(cmd, capture_output=True, text=True)
        if done.returncode != 0:
            sys.exit('The enhancer failed:\n' + done.stderr[-1500:])
        out = decode(dst)
    out = out[:len(samples)] if len(out) >= len(samples) else np.concatenate([out, np.zeros(len(samples) - len(out), dtype=np.float32)])
    return out * 10 ** ((speech_level(samples) - speech_level(out)) / 20)      # same loudness as it went in


def clean_up(samples):
    y = run_filters(samples, CLEANUP)
    y = y * 10 ** ((TARGET_SPEECH_DB - speech_level(y)) / 20)
    return run_filters(y, [('alimiter', f'limit={10 ** (CEILING_DB / 20):.3f}:attack=4:release=60:level=0')])


LEVELS = {'room': -46.0, 'voice': -24.0}      # set from the recordings at the start of a build (see measure_levels)


def measure_levels(sources):
    """The room's level and the voice's level across all the recordings, in dB. One measurement for the whole set:
    a single short take is mostly speech, so its own quietest moments are not the room."""
    win = int(0.01 * RATE)
    parts = []
    for a in sources:
        m = len(a) // win
        if m:
            db = 20 * np.log10(np.sqrt((a[:m * win].reshape(m, win) ** 2).mean(1)) + 1e-9)
            parts.append(db[db > -120])                              # leave out dead silence
    if parts:
        every = np.concatenate(parts)
        voice = float(np.percentile(every, 90))
        quiet = every[every < voice - 20]                            # the moments nobody is speaking
        LEVELS['voice'] = voice
        LEVELS['room'] = float(np.median(quiet)) if len(quiet) else voice - 26   # the room's usual level, not its quietest


def tighten(audio, times, end=True, start=True):
    """Recognition is vague about where the first word starts and the last one ends: it often counts the silence
    before or after as part of the word. Move those two edges to where the voice actually begins and stops."""
    win = int(0.01 * RATE)
    m = len(audio) // win
    if m < 20:
        return
    db = 20 * np.log10(np.sqrt((audio[:m * win].reshape(m, win) ** 2).mean(1)) + 1e-9)
    smooth = np.convolve(db, np.ones(5) / 5, mode='same')                   # 50 ms average, so the room's flicker doesn't count
    strong = smooth >= LEVELS['voice'] - 12                                 # clearly the voice
    soft = smooth >= LEVELS['room'] + 8                                     # clearly more than the room

    # Start: find where the voice is clearly there (a click or a breath is short or faint), then step back over the
    # soft way into the word, so a quiet first sound ("m", "s") is kept.
    if start:
        a, b = int(max(0.0, times[0][0] - 0.3) * 100), min(m, int((times[0][1] + 0.3) * 100))
        # a tenth of a second of it: a click is over sooner
        hits = [k for k in np.flatnonzero(strong[a:b]) + a if strong[k:k + 10].sum() >= 8]
        if len(hits):
            k = int(hits[0])
            while k > 0 and soft[max(0, k - 6):k].any():                    # 60 ms of quiet ends the walk back
                k = max(0, k - 6) + int(np.flatnonzero(soft[max(0, k - 6):k])[0])
            times[0][0] = min(max(k / 100 - 0.03, 0.0), times[0][1])
    if not end:
        return
    # End: the recogniser often ends the last word early, and he sometimes presses Enter before the word has finished
    # (the end of "properly" was cut that way). From where the recogniser says the word ends, keep going for as long
    # as the voice carries straight on; a tenth of a second of quiet ends it. The edge only ever moves later. What
    # comes after may be the next paragraph, a breath or a key press, and none of that belongs.
    k, stop = int(times[-1][1] * 100), min(m, int((times[-1][1] + 1.0) * 100))
    while k < stop and soft[k:k + 10].any():
        k += int(np.flatnonzero(soft[k:k + 10])[-1]) + 1
    times[-1][1] = max(times[-1][1], min(min(k, stop) / 100 + 0.03, m / 100))


def room_tone(sources, seconds=1.0):
    """A stretch of the room with nobody speaking and nothing happening in it. It has to sit at the room's usual
    level (a recording can contain near-silent patches that are far quieter than the room) and it has to be steady:
    a breath is about as quiet as the room, and a pause filled with one sounds like a gasp. So among the windows at
    room level with nothing loud in them, take the one whose level moves least."""
    win = int(0.02 * RATE)
    tracks = []
    for a in sources:
        a = a[int(0.3 * RATE):]                                    # skip the moment the recorder starts
        m = len(a) // win
        if m:
            tracks.append((a, 20 * np.log10(np.sqrt((a[:m * win].reshape(m, win) ** 2).mean(1)) + 1e-9)))
    # Ask for a full steady second first; if the recordings don't have one, settle for less, and as a last resort
    # take the steadiest stretch there is. Never fall back to nothing: that is dead silence in every made pause.
    for length, above, below in ((seconds, 5, 8), (0.6, 6, 10), (0.4, 8, 12), (0.4, 99, 60)):
        span = int(length / 0.02)
        best, pick = None, None
        for a, db in tracks:
            for k in range(0, len(db) - span, 3):
                w = db[k:k + span]
                if w.max() > LEVELS['room'] + above or w.min() < LEVELS['room'] - below:
                    continue                                       # something in it, or a dropout
                swing = float(w.max() - w.min()) + abs(float(w.mean()) - LEVELS['room'])
                if best is None or swing < best:
                    best, pick = swing, a[k * win:(k + span) * win].copy()
        if pick is not None:
            return pick
    return np.zeros(int(seconds * RATE), dtype=np.float32)

def steady_noise(tone, n, rng):
    """`n` samples of noise with the room tone's colour and level but none of its events: same spectrum, random
    phases. Nothing in it can repeat or be recognised, so a pause never sounds looped."""
    if not np.any(tone):
        return np.zeros(n, dtype=np.float32)
    mag = np.abs(np.fft.rfft(tone))
    level = float(np.sqrt((tone ** 2).mean()))
    out, hop = [], len(tone)
    xf = int(0.08 * RATE)
    while sum(len(o) for o in out) - xf * max(0, len(out) - 1) < n:
        y = np.fft.irfft(mag * np.exp(1j * rng.uniform(0, 2 * np.pi, len(mag))), hop).astype(np.float32)
        y *= level / (float(np.sqrt((y ** 2).mean())) + 1e-12)
        if out:
            ramp = np.linspace(0, 1, xf, dtype=np.float32)
            out[-1][-xf:] = out[-1][-xf:] * np.sqrt(1 - ramp) + y[:xf] * np.sqrt(ramp)
            y = y[xf:]
        out.append(y)
    return np.concatenate(out)[:n]

def norm(w):
    return re.sub(r'[^a-z0-9]', '', w.lower().replace('’', "'"))


def align(script_words, heard, length):
    """Give every script word a [start, end]. `heard` is [(word, start, end)] from recognition.
    Words recognition agrees on take its times; the rest are spread across the gap between their neighbours."""
    a = [norm(w) for w in script_words]
    b = [norm(w) for w, _, _ in heard]
    times = [None] * len(a)
    matched = 0
    for blk in difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks():
        for k in range(blk.size):
            times[blk.a + k] = [heard[blk.b + k][1], heard[blk.b + k][2]]
            matched += 1
    lo_all = heard[0][1] if heard else 0.0
    hi_all = heard[-1][2] if heard else length
    i = 0
    while i < len(a):
        if times[i] is not None:
            i += 1
            continue
        j = i
        while j < len(a) and times[j] is None:
            j += 1
        lo = times[i - 1][1] if i > 0 else lo_all
        hi = times[j][0] if j < len(a) else hi_all
        hi = max(hi, lo)
        weights = [len(script_words[k]) + 2 for k in range(i, j)]
        total, t = sum(weights), lo
        for k, wgt in zip(range(i, j), weights):
            span = (hi - lo) * wgt / total
            times[k] = [t, t + span]
            t += span
        i = j
    # keep times in order and inside the take
    prev = 0.0
    for t in times:
        t[0] = min(max(t[0], prev), length)
        t[1] = min(max(t[1], t[0]), length)
        prev = t[0]
    return times, (matched / len(a) if a else 1.0)


def encode_mp3(samples, path):
    with av.open(str(path), 'w', format='mp3') as c:
        st = c.add_stream('libmp3lame', rate=RATE)
        st.bit_rate = 96000
        st.layout = 'mono'
        pcm = (np.clip(samples, -1, 1) * 32767).astype(np.int16)
        step = 1152 * 20
        for k in range(0, len(pcm), step):
            fr = av.AudioFrame.from_ndarray(pcm[k:k + step].reshape(1, -1), format='s16', layout='mono')
            fr.sample_rate = RATE
            fr.pts = k
            for pkt in st.encode(fr):
                c.mux(pkt)
        for pkt in st.encode(None):
            c.mux(pkt)


def main():
    if len(sys.argv) < 2:
        sys.exit('usage: build-audio.py <script-id> [--model base.en]')
    sid = sys.argv[1]
    model_name = sys.argv[sys.argv.index('--model') + 1] if '--model' in sys.argv else 'base.en'
    script = json.loads(subprocess.run(['node', str(ROOT / 'scripts' / 'lib-script.mjs'), sid, '--json'],
                                       capture_output=True, text=True, encoding='utf-8', check=True).stdout)
    rec = ROOT / 'recordings' / sid
    try:
        state = json.loads((rec / 'state.json').read_text(encoding='utf-8'))
    except FileNotFoundError:
        sys.exit(f'No recordings for {sid} yet. Record them in the studio first (npm run studio).')

    takes, problems = [], []
    for i, seg in enumerate(script['segments']):
        s = state['segments'].get(str(i)) or {}
        chosen = s.get('chosen')
        info = next((t for t in s.get('takes', []) if t.get('id', t['file']) == chosen), None)
        if not info or not (rec / info['file']).exists():
            problems.append(f'  segment {i + 1} has no take: "{seg["text"][:60]}"')
        elif info.get('hash') != seg['hash']:
            problems.append(f'  segment {i + 1} was recorded before its text changed: "{seg["text"][:60]}"')
        takes.append(info)
    if problems:
        sys.exit('Not ready to build:\n' + '\n'.join(problems))

    print(f'Loading the speech model ({model_name})...', flush=True)
    from faster_whisper import WhisperModel
    model = WhisperModel(model_name, device='cpu', compute_type='int8')

    cache = {}
    cache_file = rec / 'heard.json'                # what the recogniser heard in each take, kept between builds
    try:
        heard_cache = json.loads(cache_file.read_text(encoding='utf-8'))
    except (FileNotFoundError, ValueError):
        heard_cache = {}

    def source(file, rate):
        if (file, rate) not in cache:
            cache[(file, rate)] = decode(rec / file, rate)
        return cache[(file, rate)]

    measure_levels([source(f, RATE) for f in sorted({t['file'] for t in takes})])
    print(f"Room about {LEVELS['room']:.0f} dB, voice about {LEVELS['voice']:.0f} dB.", flush=True)

    # Pass 1: where each word is spoken. A "piece" is a stretch of one recording that covers some of a segment's
    # words. Usually a segment is one piece. A take from a continuous session is a stretch [from, to] of one long
    # file; a single take is a whole file.
    def hear(take):
        whole = len(source(take['file'], RATE)) / RATE
        lo = max(0.0, float(take.get('from', 0.0)))
        hi = min(whole, float(take.get('to', whole)))
        return hear_span(take['file'], lo, hi)

    def hear_span(file, lo, hi):
        key = f"{file}|{lo:.3f}|{hi:.3f}|{model_name}"
        if key not in heard_cache:
            a16 = source(file, 16000)[int(lo * 16000):int(hi * 16000)]
            # no prompt: handing the recogniser the script's own text makes it skip words it thinks were already said
            found, _ = model.transcribe(a16, language='en', word_timestamps=True, condition_on_previous_text=False, beam_size=5)
            heard_cache[key] = [[w.word, round(w.start, 3), round(w.end, 3)] for s in found for w in (s.words or [])]
            cache_file.write_text(json.dumps(heard_cache), encoding='utf-8')
        return lo, hi, [tuple(w) for w in heard_cache[key]]

    def piece(take, lo, hi, times, seg_i, after, said, trim_end=True, max_tail=None):
        tighten(source(take['file'], RATE)[int(lo * RATE):int(hi * RATE)], times, end=trim_end)
        return {'file': take['file'], 'lo': lo, 'hi': hi, 'times': times, 'session': 'from' in take and trim_end,
                'seg': seg_i, 'after': after, 'max_tail': max_tail, 'words': said}

    n_seg = len(script['segments'])
    pieces, weak, notes = [], [], []
    for i, (seg, take) in enumerate(zip(script['segments'], takes)):
        words = [w for w in seg['text'].split() if re.search(r'\w', w)]
        lo, hi, heard = hear(take)
        # A paragraph read in two goes: the chosen take starts partway in (he stopped, then carried on from the
        # next sentence). Look for an earlier take of the same text that covers the opening, and use both.
        opening = None
        blocks = [b for b in difflib.SequenceMatcher(None, [norm(w) for w in words], [norm(w) for w, _, _ in heard], autojunk=False).get_matching_blocks() if b.size >= 3]
        if blocks and blocks[0].a >= 8:
            j = blocks[0].a
            mine = take.get('id', take['file'])
            for other in reversed(state['segments'][str(i)]['takes']):
                if other.get('id', other['file']) == mine or other.get('hash') != seg['hash'] or not (rec / other['file']).exists():
                    continue
                lo1, hi1, heard1 = hear(other)
                t1, r1 = align(words[:j], heard1, hi1 - lo1)
                if r1 >= 0.8:
                    opening = (other, lo1, hi1, heard1, t1, r1, j)
                    break
        if opening:
            other, lo1, hi1, heard1, t1, r1, j = opening
            # stop before whatever was said next in that take (it is said again, properly, in the second one)
            # The recogniser runs the two words together ("each." ended where "Then" began, with the "ch" and half
            # a second of quiet counted as part of "Then"), so find by loudness where the next word really starts
            # and where this one really stops.
            later = [[s, e] for _, s, e in heard1 if s > t1[-1][1] - 0.05]
            span = source(other['file'], RATE)[int(lo1 * RATE):int(hi1 * RATE)]
            room = None
            if later:
                tighten(span, later[:1], end=False)
                said_end = t1[-1][1]
                tighten(span, t1, start=False)
                t1[-1][1] = max(said_end, min(t1[-1][1], said_end + 0.25, later[0][0] - 0.05))
                room = max(0.03, min(0.1, later[0][0] - t1[-1][1] - 0.04))
            pieces.append(piece(other, lo1, hi1, t1, i, 'part', words[:j], trim_end=False, max_tail=room))
            t2, r2 = align(words[j:], heard, hi - lo)
            pieces.append(piece(take, lo, hi, t2, i, seg['kind'], words[j:]))
            ratio = (r1 * j + r2 * (len(words) - j)) / len(words)
            notes.append(f'  segment {i + 1} was read in two goes; joined after "{" ".join(words[max(0, j - 4):j])}"')
            length = (hi1 - lo1) + (hi - lo)
        else:
            times, ratio = align(words, heard, hi - lo)
            pieces.append(piece(take, lo, hi, times, i, seg['kind'], words))
            length = hi - lo
        if ratio < 0.75:
            weak.append((i + 1, ratio, seg['text'][:60]))
        print(f'  {i + 1}/{n_seg}  {length:5.1f}s  matched {ratio:4.0%}  {seg["text"][:50]}', flush=True)

    # Endings: when the next piece does not carry straight on in the same recording, the end of this one may lie a
    # little past its Enter mark. Look for it there, and let the piece run on to cover it.
    for i, d in enumerate(pieces):
        nxt = pieces[i + 1] if i + 1 < len(pieces) else None
        carries_on = nxt is not None and d['session'] and nxt['session'] and d['file'] == nxt['file'] and abs(d['hi'] - nxt['lo']) < 0.02
        if carries_on or d['max_tail'] is not None:
            continue
        whole = len(source(d['file'], RATE)) / RATE
        reach = min(whole, d['hi'] + 1.5)
        before = d['times'][-1][1]
        tighten(source(d['file'], RATE)[int(d['lo'] * RATE):int(reach * RATE)], d['times'], start=False)
        # What comes after the mark may be the next paragraph (an old take of it, when that paragraph was later
        # re-recorded). Loudness can't tell "the end of this word" from "the start of the next" when he reads
        # straight on, so ask the recogniser: listen to the longer stretch and stop before the first word in it
        # that is not part of this piece's text.
        _, _, longer = hear_span(d['file'], d['lo'], reach)
        mine = [norm(w) for w in d['words']]
        blocks = [x for x in difflib.SequenceMatcher(None, mine, [norm(w) for w, _, _ in longer], autojunk=False).get_matching_blocks() if x.size]
        if blocks:
            unmatched_tail = len(mine) - (blocks[-1].a + blocks[-1].size)
            j = blocks[-1].b + blocks[-1].size + unmatched_tail          # the first heard word past this piece's text
            # the recogniser sometimes hears a long last word twice, or its second half again ("defaults." then
            # "faults."): that is still this piece's last word, not the next paragraph
            first_past = j
            while j < len(longer) and len(norm(longer[j][0])) >= 3 and mine[-1].endswith(norm(longer[j][0])):
                j += 1
            if j > first_past and longer[j - 1][2] > d['times'][-1][1]:
                # the word runs on to where that repeat ends: the first hearing stopped partway through it, at a
                # consonant's short silence ("de-" then "-faults"), and following the loudness from there gave up
                d['times'][-1][1] = longer[j - 1][2]
                tighten(source(d['file'], RATE)[int(d['lo'] * RATE):int(reach * RATE)], d['times'], start=False)
            # Limit 1: this hearing's own idea of where the last word ends, plus a quarter second for the trailing
            # sound it tends to leave off. Past that, a loud moment is something else: the Enter key, or a false
            # start on the next paragraph that the recogniser doesn't report as a word (he heard that as "The fi-").
            limit = longer[j - 1][2] + 0.25
            # Limit 2: the first word heard that isn't part of this piece.
            if j < len(longer):
                limit = min(limit, longer[j][1] - 0.05)
            clamped = d['times'][-1][1] > limit
            if clamped:
                d['times'][-1][1] = max(before, limit)
            if clamped or j < len(longer):                               # otherwise the usual tail is safe
                d['max_tail'] = max(0.03, limit + 0.05 - d['times'][-1][1])
        if d['times'][-1][1] > d['hi'] - d['lo'] - 0.05:
            d['hi'] = min(whole, d['lo'] + d['times'][-1][1] + PAD_OUT)
            d['session'] = False
    # Pass 2: cut and join. Where two pieces were read one after the other in the same session, the audio
    # between them is kept as it was spoken (only an overlong pause is shortened). Everywhere else the silence
    # is trimmed and a standard pause goes in.
    found_at, n = pieces, len(pieces)

    def joined(i):
        a, b = found_at[i], found_at[i + 1]
        return a['session'] and b['session'] and a['file'] == b['file'] and abs(a['hi'] - b['lo']) < 0.02

    head = [None] * n      # seconds of audio kept before a piece's first word
    tail = [None] * n      # ... and after its last word
    trimmed = [0.0] * n    # how much of the usual tail was held back because something else followed the last word
    cut = [False] * (n + 1)  # whether the edge before piece i is a cut (needs a crossfade)
    for i in range(n):
        d = found_at[i]
        first, last, length = d['times'][0][0], d['times'][-1][1], d['hi'] - d['lo']
        if head[i] is None:
            head[i] = min(PAD_IN, first)
            cut[i] = True
        if i < n - 1 and joined(i):
            nxt = found_at[i + 1]
            natural = (length - last) + nxt['times'][0][0]
            keep = min(natural, MAX_NATURAL_PAUSE)
            share = keep / natural if natural > 0 else 1.0
            tail[i] = (length - last) * share
            head[i + 1] = nxt['times'][0][0] * share
            cut[i + 1] = share < 0.999
        else:
            tail[i] = min(PAD_OUT, length - last, d['max_tail'] if d['max_tail'] is not None else PAD_OUT)
            trimmed[i] = max(0.0, min(PAD_OUT, length - last) - tail[i])
            cut[i + 1] = True

    # Levels: one gain for each stretch that was spoken in one go, so a paragraph re-recorded later (closer to the
    # mic, or further away) sits at the same level as its neighbours. Nothing else about the sound is changed.
    runs, run_of = [], [0] * n
    for i in range(n):
        if i == 0 or not joined(i - 1):
            runs.append([])
        runs[-1].append(i)
        run_of[i] = len(runs) - 1

    def speech_of(i):
        d = found_at[i]
        a = source(d['file'], RATE)
        return a[int((d['lo'] + d['times'][0][0]) * RATE):int((d['lo'] + d['times'][-1][1]) * RATE)]

    levels = [speech_level(np.concatenate([speech_of(i) for i in r])) for r in runs]
    gains = [float(10 ** (np.clip(TARGET_SPEECH_DB - lv, -12, 12) / 20)) for lv in levels]
    if len(runs) > 1:
        label = lambda r: str(found_at[r[0]]['seg'] + 1) + ('-' + str(found_at[r[-1]]['seg'] + 1) if found_at[r[-1]]['seg'] != found_at[r[0]]['seg'] else '')
        print('\nLevel of each stretch before matching (dB): ' + '  '.join(f'{label(r)}: {lv:.1f}' for r, lv in zip(runs, levels)), flush=True)
    if notes:
        print('\n' + '\n'.join(notes), flush=True)

    # Room tone: the quietest half second of the recordings. Pauses that have to be made (between takes that were
    # not read back to back) are filled with it, so the background never drops out to dead silence.
    tone = room_tone([source(f, RATE) for f in sorted({d['file'] for d in found_at})])
    XF = int(0.05 * RATE)

    rng = np.random.default_rng(7)

    def tone_for(seconds, gain):
        return steady_noise(tone, int(seconds * RATE), rng) * gain

    chunks, total = [], 0

    def append(x, xf):
        """Add audio to the end, overlapping its first `xf` samples with what is already there. Returns where it starts."""
        nonlocal total
        k = min(xf, len(chunks[-1]), len(x)) if chunks and xf else 0
        if k:
            ramp = np.linspace(0, 1, k, dtype=np.float32)
            chunks[-1][-k:] = chunks[-1][-k:] * (1 - ramp) + x[:k] * ramp
        at = total - k
        chunks.append(x[k:].copy())
        total += len(x) - k
        return at

    lead = tone_for(0.2, gains[0])
    lead[:XF] *= np.linspace(0, 1, XF, dtype=np.float32)
    append(lead, 0)
    words_all, seg_meta = [], [None] * n_seg
    for i, d in enumerate(found_at):
        seg = script['segments'][d['seg']]
        first, last = d['times'][0][0], d['times'][-1][1]
        audio = source(d['file'], RATE)
        t0, t1 = d['lo'] + first - head[i], d['lo'] + last + tail[i]
        clip = audio[int(t0 * RATE):int(t1 * RATE)] * gains[run_of[i]]
        if i == n - 1 or not joined(i):
            # The Enter key lands as a low thump (under 100 Hz) just after the last word. In the bit of audio kept
            # after that word there is no voice left to protect, so take the lows out of it.
            k = min(len(clip), int((head[i] + last - first + 0.03) * RATE))
            rest = clip[k:]
            if len(rest) > 64:
                spec = np.fft.rfft(rest)
                spec[np.fft.rfftfreq(len(rest), 1 / RATE) < 160] = 0
                clean = np.fft.irfft(spec, len(rest)).astype(np.float32)
                m = min(len(rest), int(0.01 * RATE))
                ramp = np.linspace(0, 1, m, dtype=np.float32)
                clean[:m] = rest[:m] * (1 - ramp) + clean[:m] * ramp
                clip = np.concatenate([clip[:k], clean])
        if i > 0 and not joined(i - 1):                            # a made pause: room tone, blended in at both ends
            opens_segment = found_at[i - 1]['seg'] != d['seg']
            gap = GAP.get(found_at[i - 1]['after'], 0.5) + (LEAD_BEFORE_HEADING if opens_segment and seg['kind'] == 'heading' else 0)
            if found_at[i - 1]['after'] != 'part':                  # a tail cut short (something else followed the last word) is made up here, so pauses stay even
                gap += trimmed[i - 1]
            append(tone_for(gap + 2 * XF / RATE, (gains[run_of[i - 1]] + gains[run_of[i]]) / 2), XF)
        at = append(clip, XF if cut[i] else 0)
        shift = at / RATE - (first - head[i])
        piece_words = [[round(a + shift, 3), round(b + shift, 3)] for a, b in d['times']]
        words_all.extend(piece_words)
        if seg_meta[d['seg']] is None:
            seg_meta[d['seg']] = {'start': round(at / RATE, 3), 'end': 0, 'words': []}
        seg_meta[d['seg']]['words'].extend(piece_words)
        seg_meta[d['seg']]['end'] = round(total / RATE, 3)
    trail = tone_for(0.4, gains[-1])
    trail[-XF * 3:] *= np.linspace(1, 0, XF * 3, dtype=np.float32)
    append(trail, XF)

    full = np.concatenate(chunks)
    # By default: machine-learning noise removal at full strength, then a light EQ. --raw skips both;
    # --enhance <dB> limits how far the background is turned down; --no-polish skips the EQ.
    raw = '--raw' in sys.argv
    if not raw:
        nxt = sys.argv[sys.argv.index('--enhance') + 1] if '--enhance' in sys.argv and sys.argv.index('--enhance') + 1 < len(sys.argv) else 'max'
        atten = float(nxt) if re.fullmatch(r'\d+(\.\d+)?', nxt) else None
        print(f'Enhancing (background down by {"as much as possible" if atten is None else f"up to {atten:g} dB"})...', flush=True)
        full = enhance(full, atten)
    if not raw and '--no-polish' not in sys.argv:
        n_before = len(full)
        full = run_filters(full, POLISH)
        full = full[:n_before] if len(full) >= n_before else np.concatenate([full, np.zeros(n_before - len(full), dtype=np.float32)])
    if '--clean' in sys.argv:                                      # optional tone shaping and noise reduction
        n_before = len(full)
        full = clean_up(full)
        full = full[:n_before] if len(full) >= n_before else np.concatenate([full, np.zeros(n_before - len(full), dtype=np.float32)])
    peak = float(np.max(np.abs(full))) if len(full) else 0.0
    ceiling = 10 ** (CEILING_DB / 20)
    if peak > ceiling:
        full = full * (ceiling / peak)                             # turn the whole thing down rather than squash peaks
    duration = round(len(full) / RATE, 3)

    out = ROOT / 'public' / 'audio'
    out.mkdir(parents=True, exist_ok=True)
    encode_mp3(full, out / f'{sid}.mp3')
    if script['kind'] == 'short':
        data = {'duration': duration, 'beats': seg_meta}
    else:
        data = {'duration': duration, 'words': words_all}
    (out / f'{sid}.json').write_text(json.dumps(data, separators=(',', ':')), encoding='utf-8')

    # switch the post on
    post = ROOT / 'src' / 'posts' / f'{script["slug"]}.mdx'
    key = 'shortAudio' if script['kind'] == 'short' else 'audio'
    text = post.read_text(encoding='utf-8')
    fm = re.match(r'---\r?\n(.*?)\r?\n---', text, flags=re.S)
    head = fm.group(1)
    if re.search(rf'^{key}:', head, flags=re.M):
        head = re.sub(rf'^{key}:.*$', f'{key}: true', head, flags=re.M)
    else:
        head += f'\n{key}: true'
    post.write_text('---\n' + head + '\n---' + text[fm.end():], encoding='utf-8', newline='')

    m, s = divmod(int(duration), 60)
    print(f'\nWrote public/audio/{sid}.mp3 and .json: {m}:{s:02d}, {len(words_all)} words.')
    print(f'Set {key}: true in src/posts/{script["slug"]}.mdx.')
    if weak:
        print('\nWorth a listen, the recognition and the script disagreed here (a misread, or just an unusual word):')
        for num, ratio, text in weak:
            print(f'  segment {num}  matched {ratio:.0%}  "{text}"')


if __name__ == '__main__':
    main()
