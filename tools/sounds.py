"""Make the recorded sounds in public/sound/ from CC0 recordings. Needs ffmpeg.

    uv run --no-project --with numpy --with scipy python tools/sounds.py steps PATH/kenney_impact-sounds
    uv run --no-project --with numpy --with scipy python tools/sounds.py freesound DIR
    uv run --no-project --with numpy --with scipy python tools/sounds.py shadow DIR
    uv run --no-project --with numpy --with scipy python tools/sounds.py keeper DIR
    uv run --no-project --with numpy --with scipy python tools/sounds.py voices DIR
    uv run --no-project --with numpy --with scipy python tools/sounds.py folk DIR

steps: the unpacked pack from https://kenney.nl/assets/impact-sounds.
shadow: the voice of the Shadow, laid together from the recordings named in SHADOW, `<id>.mp3` in the folder.
keeper: the Keeper's blows, laid together the same way from the recordings named in KEEPER.
voices: the takes of each speaker's small wordless voice under the words, the same way from VOICES.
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
# The Shadow's voice. Sound: (loudness in LUFS, seconds of fade at the end, layers); a layer is
# (Freesound id, from second, seconds, speed: slower is deeper, dB, starts at second).
SHADOW = {
    # A beast stirs under the stone, before it stands.
    'shadowRise': (-24, 1.2, [(609786, 8.25, 2.4, .70, 0, 0), (547826, 18.3, 1.5, .55, -7, .3)]),
    'shadowRoar': (-17, .9, [(670510, 19.05, 2.05, .78, 0, 0), (609786, 8.30, 2.6, .82, -2, .04), (145729, .72, 1.4, .72, -9, .06)]),
    # One warning for each kind of blow, so the ear knows it before the eye.
    'shadowTell0': (-23, .22, [(609786, .30, .75, .92, 0, 0)]),                                        # claws: a snarl
    'shadowTell1': (-22, .25, [(675497, 1.55, .95, .95, 0, 0), (609786, 3.6, .8, .75, -5, 0)]),        # leap, fists: a heave
    'shadowTell2': (-23, .18, [(547826, 13.9, .7, .82, 0, 0), (391552, 17.8, .6, .62, -9, .1)]),       # smoke: a hiss drawn in
    'shadowTell3': (-22, .15, [(547826, 18.3, .9, .80, 0, 0), (770004, 1.3, 1.0, 1.0, -8, 0)]),        # fire: a long breath in
    'shadowTell4': (-21, .5, [(670510, 10.70, 1.1, .85, 0, 0), (675497, 33.0, .9, .7, -4, .05)]),     # pillars: a low bellow
    'shadowFire': (-20, .5, [(323496, .18, 1.15, .78, 0, 0), (770004, 3.9, 1.3, .9, -2, 0)]),
    'shadowPillar': (-23, .4, [(770004, 5.0, .9, .72, 0, 0), (721601, .66, .5, .62, -3, 0)]),
    'shadowStep0': (-29, .2, [(721601, .70, .42, .74, 0, 0)]),
    'shadowStep1': (-29, .2, [(721601, .70, .42, .66, 0, 0)]),
    'shadowHurt0': (-23, .2, [(391552, 42.95, .6, .80, 0, 0), (609786, 4.6, .5, .85, -6, 0)]),
    'shadowHurt1': (-23, .25, [(391552, 37.7, .75, .74, 0, 0), (675497, 23.0, .6, .85, -6, 0)]),
    'shadowTired': (-26, .3, [(547826, 16.0, .85, .66, 0, 0)]),
    'shadowDie': (-18, 1.4, [(391552, 55.45, 2.4, .72, 0, 0), (670510, 15.1, 1.9, .62, -2, .25), (609786, 8.3, 1.7, .6, -5, .7)]),
}
# The Keeper's blows (src/arsenal.js), in the same form as SHADOW. Each reads as one blow with its picture.
KEEPER = {
    # Sword: a swish with a ring of steel in it; the back cut a little lower.
    'swordSlash': (-29, .2, [(840716, .05, .5, 1.0, 0, 0), (240640, 0, .35, 1.0, -6, .03)]),
    'swordBack': (-29, .2, [(840717, .05, .5, 1.0, 0, 0), (240640, 0, .35, .88, -8, .03)]),
    'swordHit': (-27, .15, [(443762, 0, .5, 1.0, 0, 0)]),
    # Spear: a whoosh that spins round once; the lunge a long hard thrust.
    'spearWhirl': (-25, .15, [(877983, .55, .85, 1.75, 0, 0), (463766, .1, .3, 1.15, -4, .2)]),
    'spearLunge': (-26.5, .2, [(507466, .18, .6, 1.0, 0, 0)]),
    'spearHit': (-27, .15, [(443762, 0, .5, .8, 0, 0)]),
    # Hammer: a heavy whoosh as it winds up, then the ground cracks under a deep boom.
    'hammerSwing': (-24, .2, [(475135, 0, .6, .9, 0, 0)]),
    'hammerBoom': (-17, .6, [(617043, 0, 1.4, .85, 0, .01), (319229, .28, .5, .8, -4, 0), (703247, .1, 1.2, .9, -8, .02)]),
    # Plunge: a whistle falling, then the slam of the body and hammer together.
    'plungeFall': (-27, .1, [(268914, 1.2, .5, 1.4, 0, 0)]),
    'plungeSlam': (-19, .3, [(879268, 0, .8, .9, 0, 0)]),
    # Dawn: light drawn in, then a bright burst of it; a warm chime says it is ready.
    'dawnSwell': (-24, .04, [(685256, 1.7, 1.1, 2.5, 0, 0)]),
    'dawnBurst': (-18, .7, [(880771, 0, 1.4, 1.0, 0, 0), (214455, .15, 1.3, 1.0, -3, 0)]),
    'dawnReady': (-26, .6, [(876169, 0, 1.2, 1.0, 0, 0)]),
}
# The meadow's folk and the film of the first fire on the isle (isle-meadow), laid together the same way from CC0 recordings: the swarm out of the
# hive, the hive itself, the goat's bleat and the knock of its head, Nib's hand over the grass and his going, the
# Hearth's bell in the wind, gulls.
FOLK = {
    'bees': (-30, .5, [(788025, 144.0, .8, 1.0, 0, 0)]),
    'hive': (-32, .4, [(467223, 16.6, .7, 1.0, 0, 0)]),
    'goatBleat': (-25, .2, [(581240, .2, .75, 1.0, 0, 0)]),
    'goatButt': (-23, .15, [(799644, 57.9, .45, 1.0, 0, 0)]),
    'bell': (-27, 1.0, [(553299, 4.9, 1.1, 1.0, 0, 0)]),
    # The goat's own small bell as it lowers its head: the Hearth's bell, cut short and an octave and more up.
    'goatBell': (-29, .15, [(553299, 4.9, .55, 2.3, 0, 0), (553299, 4.9, .55, 2.3, -5, .16)]),
    'gulls': (-29, .15, [(263786, 0, .4, 1.0, 0, 0), (263786, 0, .4, .9, -3, .38), (263786, 0, .4, 1.1, -7, .42)]),
    'nibWave': (-33, .2, [(435290, 20.6, .6, 1.0, 0, 0)]),
    'nibGone': (-32, .4, [(521052, 2.0, .55, .8, 0, 0)]),
    # The film of the first fire: a breath of flame, the column taking (a deep drum under the bell), the wave's wind.
    'fireBreath': (-28, .4, [(260555, .05, .8, 1.0, 0, 0)]),
    'fireTake': (-22, 1.0, [(876700, 32.86, .95, 1.0, 0, 0), (553299, 4.9, .95, 1.0, -6, .05)]),
    'waveWind': (-27, .5, [(109485, 64.6, .65, 1.0, 0, 0)]),
}
# The speakers' voices under their words (story.md: no voice acting), in the same form as SHADOW. A take is one
# wordless sound of .3-.5 s; the game plays one of them, never the one just heard, under each line.
VOICES = {
    # Flick: an imp's giggle and a creature's chirp sped up over a pop of a real fire.
    'voiceFlick0': (-27, .08, [(616816, .04, .45, 1.7, 0, 0), (563766, 34.38, .3, 1.0, -8, 0)]),
    'voiceFlick1': (-27, .08, [(205751, .04, .42, 1.45, 0, 0), (563766, 16.6, .3, 1.0, -8, 0)]),
    'voiceFlick2': (-27, .08, [(684864, .04, .32, 1.15, 0, 0), (563766, 25.48, .3, 1.0, -8, 0)]),
    'voiceFlick3': (-27, .07, [(616816, .04, .3, 2.0, 0, 0), (684864, .1, .2, 1.4, -6, .06), (563766, 43.28, .3, 1.0, -8, 0)]),
    'voiceFlick4': (-27, .07, [(205751, .04, .26, 1.7, 0, 0), (563766, 7.7, .3, 1.0, -7, 0)]),
    # Tavi: a young man's short hm, a surprised sound without words and a breath of a laugh, a little higher.
    'voiceTavi0': (-27, .1, [(772691, 1.98, .41, 1.06, 0, 0)]),
    'voiceTavi1': (-27, .1, [(170766, 2.82, .42, 1.06, 0, 0)]),
    'voiceTavi2': (-27, .1, [(720133, 1.06, .46, 1.08, 0, 0)]),
    'voiceTavi3': (-27, .1, [(170766, 22.98, .4, 1.06, 0, 0)]),
    'voiceTavi4': (-27, .08, [(772691, 3.47, .32, 1.12, 0, 0)]),
    # Halden: an older man's closed-mouth mm, a hum that says no, a dry ahem.
    'voiceHalden0': (-27, .1, [(557374, 9.56, .35, .96, 0, 0)]),
    'voiceHalden1': (-27, .1, [(557374, 6.91, .32, .96, 0, 0)]),
    'voiceHalden2': (-27, .12, [(469606, .62, .46, .97, 0, 0)]),
    'voiceHalden3': (-27, .1, [(742315, .56, .44, .98, 0, 0)]),
    'voiceHalden4': (-27, .12, [(557373, 12.22, .4, .96, 0, 0)]),
    # Orrin: Flick's own giggles at half his speed, an octave lower, under an old man's low chuckle and a slower fire.
    'voiceOrrin0': (-27, .12, [(790713, .16, .35, .95, 0, 0), (616816, .04, .35, .85, -7, 0), (563766, 34.38, .35, .8, -12, 0)]),
    'voiceOrrin1': (-27, .1, [(458101, .15, .3, .95, 0, 0), (205751, .04, .32, .8, -8, 0), (563766, 16.6, .35, .8, -12, 0)]),
    'voiceOrrin2': (-27, .12, [(616816, .04, .38, .9, 0, 0), (563766, 25.48, .4, .8, -9, 0)]),
    'voiceOrrin3': (-27, .12, [(205751, .04, .38, .85, 0, 0), (823548, 6.01, .3, .95, -5, .02), (563766, 43.28, .4, .8, -12, 0)]),
    # The King: the Shadow's own breath and growl slowed further, with the edge of a fire breathed out.
    'voiceKing0': (-25, .15, [(547826, .06, .32, .62, 0, 0), (770004, 3.9, .3, .75, -7, .03)]),
    'voiceKing1': (-25, .15, [(609786, 8.30, .3, .6, 0, 0), (547826, 3.83, .3, .62, -4, 0)]),
    'voiceKing2': (-25, .15, [(670510, 10.75, .3, .62, 0, 0), (770004, 1.3, .3, .8, -8, 0)]),
    'voiceKing3': (-25, .15, [(676477, .03, .3, .6, 0, 0), (770004, 5.0, .3, .75, -6, .02)]),
    # Granny Odd: a woman's short hm, a tut-tut, a humph, a tut and a hm.
    'voiceOdd0': (-27, .1, [(699008, .08, .42, 1.1, 0, 0)]),
    'voiceOdd1': (-27, .05, [(691913, 0, .12, 1.0, 0, 0), (691913, 0, .12, 1.06, -2, .14)]),
    'voiceOdd2': (-27, .1, [(727359, .41, .34, 1.0, 0, 0)]),
    'voiceOdd3': (-27, .1, [(196402, .91, .26, 1.0, 0, 0)]),
    'voiceOdd4': (-27, .1, [(691913, 0, .1, 1.0, 0, 0), (697497, .06, .32, 1.25, -1, .09)]),
    # The Hearth's child: the same women's hms, quicker and higher, a small girl's.
    'voiceChild0': (-27, .08, [(699008, .08, .42, 1.45, 0, 0)]),
    'voiceChild1': (-27, .08, [(727359, .41, .34, 1.4, 0, 0)]),
    'voiceChild2': (-27, .08, [(697497, .06, .32, 1.55, 0, 0)]),
    # The tall one: the same hms, slower and lower, calm.
    'voiceHeart0': (-27, .12, [(727359, .41, .34, .88, 0, 0)]),
    'voiceHeart1': (-27, .12, [(699008, .08, .42, .9, 0, 0)]),
    'voiceHeart2': (-27, .12, [(697497, .06, .32, .92, 0, 0)]),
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


def layered(table, folder):
    recorded = {}
    for name, (loudness, last, layers) in table.items():
        parts = []
        for number, at, seconds, speed, gain, begin in layers:
            if number not in recorded:
                recorded[number] = decode(Path(folder) / f'{number}.mp3')
            x = recorded[number][int(at * RATE):int((at + seconds) * RATE)]
            x = np.interp(np.arange(0, len(x) - 1, speed), np.arange(len(x)), x)
            x[:int(.004 * RATE)] *= np.linspace(0, 1, int(.004 * RATE))
            x = fade(x / (np.sqrt(np.mean(x ** 2)) + 1e-9), min(.25, seconds * .3)) * 10 ** (gain / 20)
            parts.append((int(begin * RATE), x))
        mix = np.zeros(max(at + len(x) for at, x in parts))
        for at, x in parts:
            mix[at:at + len(x)] += x
        # Slowed recordings carry a rumble no speaker plays: it would only eat the loudness.
        b = np.exp(-2 * np.pi * 38 / RATE)
        for _ in range(2):
            mix = lfilter([(1 + b) / 2, -(1 + b) / 2], [1, -b], mix)
        x = level(fade(start(mix, .14), last), loudness)
        top = np.abs(x).max()
        if top > .7:
            x = np.tanh(x / top * 1.35) / np.tanh(1.35) * min(.85, top)    # the loudest peaks round off, as a throat does
        write(x, OUT / f'{name}.ogg')
        print(f'{name}: {len(x) / RATE:.2f} s, {lufs(x):.1f} LUFS, peak {np.abs(x).max():.2f}')


def shadow(folder):
    layered(SHADOW, folder)


def keeper(folder):
    layered(KEEPER, folder)


def folk(folder):
    layered(FOLK, folder)


def voices(folder):
    layered(VOICES, folder)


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
    groups = {'steps': steps, 'freesound': freesound, 'shadow': shadow, 'keeper': keeper, 'voices': voices, 'folk': folk}
    if len(sys.argv) != 3 or sys.argv[1] not in groups:
        raise SystemExit(__doc__)
    OUT.mkdir(parents=True, exist_ok=True)
    groups[sys.argv[1]](sys.argv[2])
