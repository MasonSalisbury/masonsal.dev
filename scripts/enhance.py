"""Speech enhancement with DeepFilterNet: takes background noise and some room sound out of a voice recording.

    .venv-enhance\\Scripts\\python scripts/enhance.py in.wav out.wav [--atten 12]

--atten is the most the background may be turned down, in dB. A limit keeps a little of the room so the voice
doesn't sound cut out; leave it off for as much removal as the model will do. Runs on this machine (CPU is fine).
build-audio.py calls this when given --enhance; it lives in its own Python environment (.venv-enhance) because the
model needs versions of its libraries that the alignment tool does not.
"""
import sys
import numpy as np
import soundfile as sf
import torch
import torchaudio.functional as AF
from df.enhance import enhance, init_df


def main():
    src, dst = sys.argv[1], sys.argv[2]
    atten = float(sys.argv[sys.argv.index('--atten') + 1]) if '--atten' in sys.argv else None
    audio, rate = sf.read(src, dtype='float32', always_2d=True)
    x = torch.from_numpy(audio.mean(axis=1)).unsqueeze(0)            # mono, [1, samples]
    model, state, _ = init_df(log_level='ERROR')
    sr = state.sr()                                                  # the model works at 48 kHz
    if rate != sr:
        x = AF.resample(x, rate, sr)
    with torch.no_grad():
        y = enhance(model, state, x, atten_lim_db=atten)
    if rate != sr:
        y = AF.resample(y, sr, rate)
    y = y.squeeze(0).numpy()
    n = audio.shape[0]
    y = y[:n] if len(y) >= n else np.concatenate([y, np.zeros(n - len(y), dtype=np.float32)])
    sf.write(dst, y, rate, subtype='FLOAT')


if __name__ == '__main__':
    main()
