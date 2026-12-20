"""Make the music loops in public/music/ from the Suno songs. Needs ffmpeg.

    uv run --no-project --with numpy --with scipy --with librosa python tools/music.py DIR

DIR holds the songs as Suno gives them, saved under the names in SONGS.

Each song becomes one loop: from a beat after its intro to a beat before its ending, a whole number
of bars long. The two ends are chosen where the music sounds most alike, and the end is laid over
the start for two beats, so the loop repeats without a seam. Every loop is levelled to the same
loudness and cut into pieces of 8 s, public/music/NAME/0.ogg and on, in Opus. The game decodes one
piece at a time and plays them end to end: Ogg Opus decodes to the exact sample in Chrome and in
WebKit, and a whole loop decoded at once would take 35 MiB.
"""
import subprocess
import sys
from pathlib import Path

import librosa
import numpy as np
from scipy.signal import lfilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'music'
RATE, LOW = 48000, 22050
PIECE = 8 * RATE
LOUDNESS, PEAK = -16.0, -2.0   # LUFS of every loop; sample peak in dBFS, room for the lossy codecs
SHORTEST = .6                  # of the song: a shorter loop repeats too soon

# Loop in the game: (Suno song id, file name in DIR). The second take of each was chosen on 20 Dec 2026.
SONGS = {
    'theme': ('f3eae507-613a-4faa-b495-af5aecc4d97c', 'theme.wav'),
    'meadow': ('276c8eb9-e34d-42a5-910d-7ba9241816ab', 'meadow.wav'),
    'climb': ('45a3e0de-3e12-43a1-aff7-7b776656f5d0', 'climb.wav'),
    'terrace': ('247aaf6b-4cd7-46f6-8546-a2bd0d530b7f', 'terrace.wav'),
    'shadow': ('f00a0049-6c12-49d0-8620-2bc6ee2be6a9', 'shadow.wav'),
}


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-af', f'aresample={RATE}', '-ac', '2',
                          '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64).reshape(-1, 2)


def lufs(x):
    # ITU-R BS.1770-4 at 48 kHz, as tools/listen.py measures.
    k = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585], x, axis=0)
    k = lfilter([1, -2, 1], [1, -1.99004745483398, .99007225036621], k, axis=0)
    block, hop = int(RATE * .4), int(RATE * .1)
    powers = np.array([np.mean(k[s:s + block] ** 2, axis=0).sum() for s in range(0, len(k) - block + 1, hop)])
    powers = powers[-.691 + 10 * np.log10(powers + 1e-20) >= -70]
    powers = powers[powers >= powers.mean() / 10]
    return -.691 + 10 * np.log10(powers.mean())


def body(mono):
    # Where the song plays at full strength: from its first loud second to its last, in seconds.
    second = int(LOW)
    rms = np.array([np.sqrt(np.mean(mono[i:i + second] ** 2)) for i in range(0, len(mono) - second, second // 4)])
    loud = 20 * np.log10(rms + 1e-9) > 20 * np.log10(np.median(rms)) - 6
    first, last = int(np.argmax(loud)), len(loud) - 1 - int(np.argmax(loud[::-1]))
    return first / 4, last / 4


def choose(x):
    mono = librosa.resample(x.mean(axis=1), orig_sr=RATE, target_sr=LOW)
    _, beats = librosa.beat.beat_track(y=mono, sr=LOW, units='samples')
    times = beats / LOW
    begin, end = body(mono)
    # What each beat sounds like: its harmony and its colour.
    hop = 512
    chroma = librosa.feature.chroma_cqt(y=mono, sr=LOW, hop_length=hop)
    mfcc = librosa.feature.mfcc(y=mono, sr=LOW, hop_length=hop, n_mfcc=13)
    frames = librosa.samples_to_frames(beats, hop_length=hop)
    feature = np.vstack([librosa.util.normalize(librosa.util.sync(chroma, frames), axis=0),
                         librosa.util.normalize(librosa.util.sync(mfcc[1:], frames), axis=0)])
    usable = [i for i, t in enumerate(times) if begin + 1 <= t <= end - 2]
    # A tracker that counts the eighths of a slow song finds twice the beats: a bar is then 8 of them.
    bar = 8 if 60 / np.median(np.diff(times)) > 110 else 4
    best = (np.inf, 0, 0)
    for a in usable:
        for b in usable:
            if (b - a) % bar or times[b] - times[a] < SHORTEST * len(mono) / LOW or b + 4 >= feature.shape[1] or a < 2:
                continue
            # The beats after each end must match, as must the beats before them: the fade lays one over the other.
            after = np.linalg.norm(feature[:, a:a + 4] - feature[:, b:b + 4])
            before = np.linalg.norm(feature[:, a - 2:a] - feature[:, b - 2:b])
            score = after + .5 * before
            if score < best[0]:
                best = (score, a, b)
    _, a, b = best
    beat = float(np.median(np.diff(times)))
    return int(round(times[a] * RATE)), int(round(times[b] * RATE)), beat, best[0]


def loop(x, start, end, overlap):
    out = x[start:end].copy()
    t = np.linspace(0, np.pi / 2, overlap)[:, None]
    out[:overlap] = x[start:start + overlap] * np.sin(t) + x[end:end + overlap] * np.cos(t)
    return out


def encode(x, name):
    folder = OUT / name
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.glob('*.ogg'):
        old.unlink()
    for i, at in enumerate(range(0, len(x), PIECE)):
        pcm = (np.clip(x[at:at + PIECE], -1, 1) * 32767).astype('<i2').tobytes()
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '2', '-i', '-',
                        '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact',
                        '-c:a', 'libopus', '-b:a', '128k', '-vbr', 'on', str(folder / f'{i}.ogg')], input=pcm, check=True)


def main(folder):
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (song, file) in SONGS.items():
        x = decode(Path(folder) / file)
        start, end, beat, score = choose(x)
        # Ten-millisecond steps: the loop has a whole number of samples at 44.1 kHz too.
        end = start + (end - start) // 480 * 480
        x = loop(x, start, end, int(2 * beat * RATE))
        x *= 10 ** ((LOUDNESS - lufs(x)) / 20)
        peak = 10 ** (PEAK / 20)
        if np.abs(x).max() > peak:
            x *= peak / np.abs(x).max()
        encode(x, name)
        print(f'{name}: {start / RATE:.2f}-{end / RATE:.2f} s of Suno {song}, loop {len(x) / RATE:.2f} s, '
              f'beat {beat:.3f} s ({60 / beat:.1f} bpm), seam score {score:.2f}, {lufs(x):.1f} LUFS')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
