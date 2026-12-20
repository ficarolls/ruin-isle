"""Make the recorded sounds in public/sound/ from CC0 recordings. Needs ffmpeg.

    uv run --no-project --with numpy --with scipy python tools/sounds.py steps PATH/kenney_impact-sounds
    uv run --no-project --with numpy --with scipy python tools/sounds.py freesound DIR

steps: the unpacked pack from https://kenney.nl/assets/impact-sounds.
freesound: a folder with the Freesound downloads named in FREESOUND, as Freesound names them.

Every file is mono 48 kHz, starts on its sound and is levelled to the loudness of the sound
it replaces (tools/listen.py shows both). Loops for rain, wind and sea are cut from the calmest
stretch of the recording and crossfaded into themselves, so they repeat without a seam.
The Freesound ones are Ogg Vorbis, a tenth of the WAV (a phone fetches them before it hears them): Vorbis keeps
every sample, so a loop still lasts exactly its 16 s. The short steps stay WAV.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.signal import lfilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'sound'
RATE = 48000

# Surface in the game: (take in the pack, seconds kept, peak dBFS, extra filter).
# The pack has no sand: snow is the same dry crunch, darker and softer.
SURFACES = {
    'Grass': ('footstep_grass', .20, -10, ''),
    'Stone': ('footstep_concrete', .12, -12, ''),
    'Sand': ('footstep_snow', .22, -17, ',lowpass=f=4500,highpass=f=120'),
}

# Sound: (Freesound id, how to cut it, loudness in LUFS of the file).
FREESOUND = {
    'crumble': (567249, 'whole', -24),
    'shadeTell': (869056, 'growl', -27),
    'shadeStrike': (856169, 'peak', -30),
    'shadeKill': (734841, 'tail', -28),
    'rain': (648475, 'loop', -16),
    'wind': (876000, 'loop', -16),
    'sea': (827530, 'loop', -16),
}
LOOP, FADE = 16.0, 2.0


def decode(path, extra=''):
    shape = f'aresample={RATE},pan=mono|c0=0.5*c0+0.5*c1' + extra
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-af', shape, '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def write(samples, target):
    pcm = (np.clip(samples, -1, 1) * 32767).astype('<i2').tobytes()
    codec = ['-c:a', 'libvorbis', '-q:a', '5'] if target.suffix == '.ogg' else ['-c:a', 'pcm_s16le']
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-',
                    '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', *codec, str(target)],
                   input=pcm, check=True)


def kweight(x):
    # ITU-R BS.1770-4 at 48 kHz, the filters tools/listen.py uses.
    x = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585], x)
    return lfilter([1, -2, 1], [1, -1.99004745483398, .99007225036621], x)


def lufs(x):
    # A mono file plays on both speakers, as the engine plays it.
    k = kweight(x)
    block, hop = int(RATE * .4), int(RATE * .1)
    powers = np.array([2 * np.mean(k[s:s + block] ** 2) for s in range(0, max(1, len(k) - block + 1), hop)])
    powers = powers[-.691 + 10 * np.log10(powers + 1e-20) >= -70]
    if not len(powers):
        return -np.inf
    powers = powers[powers >= powers.mean() / 10]
    return -.691 + 10 * np.log10(powers.mean())


def level(x, target):
    return x * 10 ** ((target - lufs(x)) / 20)


def fade(x, seconds):
    n = min(len(x), int(seconds * RATE))
    x = x.copy()
    x[len(x) - n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    return x


def start(x, threshold=.02):
    # Begin a few samples before the sound crosses -34 dBFS of its peak: tools/listen.py wants under 15 ms.
    first = int(np.argmax(np.abs(x) > threshold * np.abs(x).max()))
    return x[max(0, first - int(.002 * RATE)):]


def envelope(x, window=.05):
    n = int(window * RATE)
    frames = len(x) // n
    return np.sqrt(np.mean(x[:frames * n].reshape(frames, n) ** 2, axis=1) + 1e-20), n


def growl(x):
    # The loudest growl that stands alone between quiet gaps and lasts .5-1.2 s.
    env, n = envelope(x)
    loud = env > env.max() * .08
    runs, i = [], 0
    while i < len(loud):
        if loud[i]:
            j = i
            while j < len(loud) and (loud[j] or loud[j:j + 4].any()):
                j += 1
            runs.append((i, j))
            i = j
        else:
            i += 1
    fits = [(env[a:b].max(), a, b) for a, b in runs if .5 <= (b - a) * n / RATE <= 1.2] or \
           [(env[a:b].max(), a, b) for a, b in runs]
    _, a, b = max(fits)
    # The shade winds up for .95 s: the growl ends before its strike sounds.
    return fade(start(x[a * n:min(len(x), (b + 2) * n)])[:int(.9 * RATE)], .25)


def peak(x):
    # A whoosh: from .25 s before its loudest point to .35 s after.
    env, n = envelope(x, .01)
    top = int(np.argmax(env)) * n
    return fade(start(x[max(0, top - int(.25 * RATE)):top + int(.35 * RATE)], .05), .12)


def tail(x):
    # This wail swells in: start where it is already a tenth of its peak.
    return fade(start(x, .1)[:int(2.2 * RATE)], .8)


def loop(x):
    # The calmest 18 s (the loop and its crossfade), by the spread of its loudness in 1 s steps, then its last 2 s laid over its first 2.
    length, overlap = int(LOOP * RATE), int(FADE * RATE)
    env, n = envelope(x, 1.0)
    span = int((LOOP + FADE))
    best, at = np.inf, 0
    for i in range(0, len(env) - span):
        part = 20 * np.log10(env[i:i + span])
        score = part.max() - np.median(part)
        if score < best:
            best, at = score, i
    part = x[at * n:at * n + length + overlap]
    body = part[:length].copy()
    t = np.linspace(0, np.pi / 2, overlap)
    body[:overlap] = part[:overlap] * np.sin(t) + part[length:length + overlap] * np.cos(t)
    return body


def freesound(folder):
    folder = Path(folder)
    for name, (number, cut, loudness) in FREESOUND.items():
        sources = sorted(folder.glob(f'{number}__*'))
        if not sources:
            raise SystemExit(f'No Freesound {number} in {folder}')
        x = decode(sources[0])
        x = {'whole': lambda v: fade(start(v), .6), 'growl': growl, 'peak': peak, 'tail': tail, 'loop': loop}[cut](x)
        x = level(x, loudness)
        if np.abs(x).max() > .89:
            x *= .89 / np.abs(x).max()   # under -1 dBFS, whatever the loudness asked
        write(x, OUT / f'{name}.ogg')
        print(f'{name}: {len(x) / RATE:.2f} s, {lufs(x):.1f} LUFS, from Freesound {number}')


def steps(pack):
    audio = Path(pack) / 'Audio'
    for surface, (stem, keep, peak_db, extra) in SURFACES.items():
        takes = sorted(audio.glob(f'{stem}_*.ogg'))
        if not takes:
            raise SystemExit(f'No {stem} takes in {audio}')
        for i, source in enumerate(takes):
            x = start(decode(source, extra), .016)[:int(keep * RATE)]
            x = fade(x, keep * .45)
            write(x * 10 ** (peak_db / 20) / np.abs(x).max(), OUT / f'step{surface}{i}.wav')
        print(f'step{surface}: {len(takes)} takes')


if __name__ == '__main__':
    if len(sys.argv) != 3 or sys.argv[1] not in ('steps', 'freesound'):
        raise SystemExit(__doc__)
    OUT.mkdir(parents=True, exist_ok=True)
    {'steps': steps, 'freesound': freesound}[sys.argv[1]](sys.argv[2])
