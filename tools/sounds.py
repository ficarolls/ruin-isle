"""Make the recorded footsteps in public/sound/ from Kenney's Impact Sounds (CC0).

    uv run --no-project python tools/sounds.py PATH/kenney_impact-sounds

PATH is the unpacked pack from https://kenney.nl/assets/impact-sounds. Needs ffmpeg.
Each take becomes mono 48 kHz WAV: the silence before the step is cut, the room hiss
after it fades out, and every take of a surface has the same peak.
"""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'sound'
# Surface in the game: (take in the pack, seconds kept, peak dBFS, extra filter).
# The pack has no sand: snow is the same dry crunch, darker and softer.
SURFACES = {
    'Grass': ('footstep_grass', .20, -10, ''),
    'Stone': ('footstep_concrete', .12, -12, ''),
    'Sand': ('footstep_snow', .22, -17, ',lowpass=f=4500,highpass=f=120'),
}


def peak(path):
    run = subprocess.run(['ffmpeg', '-hide_banner', '-i', str(path), '-af', 'astats=measure_perchannel=0', '-f', 'null', '-'],
                         capture_output=True, text=True, check=True)
    line = next(l for l in run.stderr.splitlines() if 'Peak level dB' in l)
    return float(line.rsplit(':', 1)[1])


def make(source, target, keep, level, extra):
    shape = (f'aresample=48000,pan=mono|c0=0.5*c0+0.5*c1,'
             'silenceremove=start_periods=1:start_threshold=-36dB:start_silence=0.002'
             f'{extra},atrim=end={keep},afade=t=out:st={keep * .55:.3f}:d={keep * .45:.3f}')
    work = target.with_suffix('.tmp.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(source), '-af', shape, '-c:a', 'pcm_f32le', str(work)], check=True)
    gain = level - peak(work)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(work), '-af', f'volume={gain:.2f}dB',
                    '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact',
                    '-c:a', 'pcm_s16le', str(target)], check=True)
    work.unlink()


def main(pack):
    audio = Path(pack) / 'Audio'
    OUT.mkdir(parents=True, exist_ok=True)
    for surface, (stem, keep, level, extra) in SURFACES.items():
        takes = sorted(audio.glob(f'{stem}_*.ogg'))
        if not takes:
            raise SystemExit(f'No {stem} takes in {audio}')
        for i, source in enumerate(takes):
            make(source, OUT / f'step{surface}{i}.wav', keep, level, extra)
        print(f'step{surface}: {len(takes)} takes')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
