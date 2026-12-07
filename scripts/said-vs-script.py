"""Where a recording says something different from the script.

    .venv-audio\\Scripts\\python scripts/said-vs-script.py <script-id> [segment numbers...]

Transcribes the chosen take of each segment (all of them if none are given) and prints the words that differ.
Use it after a build flags a low match, or to find ad-libs before deciding whether to change the text.
The recogniser mishears names and numbers ("Claude Code" as "cloud code", "200k" as "200,000"), so read the
output as a list of places to listen to, not as a list of mistakes.
"""
import sys, json, difflib, subprocess, importlib.util, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('build_audio', ROOT / 'scripts' / 'build-audio.py')
ba = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ba)


def main():
    from faster_whisper import WhisperModel
    sid = sys.argv[1]
    rec = ROOT / 'recordings' / sid
    state = json.loads((rec / 'state.json').read_text(encoding='utf-8'))
    script = json.loads(subprocess.run(['node', str(ROOT / 'scripts' / 'lib-script.mjs'), sid, '--json'],
                                       capture_output=True, text=True, encoding='utf-8', check=True).stdout)
    which = [int(n) for n in sys.argv[2:]] or range(1, len(script['segments']) + 1)
    model = WhisperModel('small.en', device='cpu', compute_type='int8')
    for n in which:
        s = state['segments'].get(str(n - 1)) or {}
        take = next((t for t in s.get('takes', []) if t.get('id', t['file']) == s.get('chosen')), None)
        if not take:
            print(f'--- segment {n}: no take')
            continue
        a = ba.decode(rec / take['file'], 16000)
        lo, hi = take.get('from', 0), take.get('to', len(a) / 16000)
        found, _ = model.transcribe(a[int(lo * 16000):int(hi * 16000)], language='en', condition_on_previous_text=False, beam_size=5)
        said = ' '.join(x.text.strip() for x in found).split()
        text = script['segments'][n - 1]['text'].split()
        ops = difflib.SequenceMatcher(None, [ba.norm(w) for w in text], [ba.norm(w) for w in said], autojunk=False).get_opcodes()
        lines = [f'  script: "{" ".join(text[max(0, a0 - 2):a1 + 2])}"  ->  said: "{" ".join(said[max(0, b0 - 2):b1 + 2])}"'
                 for op, a0, a1, b0, b1 in ops if op != 'equal']
        print(f'--- segment {n} ({hi - lo:.1f}s)')
        print('\n'.join(lines) if lines else '  matches the script', flush=True)


if __name__ == '__main__':
    main()
