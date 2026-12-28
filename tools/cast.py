"""The island's cast in the game's own light, before any place uses them.

  uv run --no-project --with playwright --with pillow python tools/cast.py smoke          # every model, every clip: exit 1 on a fault
  uv run --no-project --with playwright --with pillow python tools/cast.py sheet watcher  # turntable and strips in .local/cast/watcher/

Builds the lab (dist-lab/), opens the meadow's court, and stands each model of src/lab/cast.js in front of the camera
with `__lab.cast`, posed at one moment of one motion. A sheet is taken at 1280x720 and at 390x844 (an emulated phone
size, not a phone), cropped round the model, each tile named by clip and share.
"""
import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / 'tools'))
from check import FLAGS  # noqa: E402
from site_server import site  # noqa: E402

MODELS = ['watcher', 'granny', 'orrin', 'nib', 'slasher', 'tusker', 'blot', 'goat', 'flick', 'lantern', 'antler', 'thornling', 'mimic', 'pip',
          'whiteflame', 'listener', 'dorn', 'ringer', 'digger', 'tide', 'crab', 'drowned', 'mirel', 'villager-heart',
          'villager-warmer', 'villager-child']
# Where the model stands in each size, for the crop (left, top, right, bottom).
CROP = {(1280, 720): (360, 0, 920, 400), (390, 844): (0, 120, 390, 560)}
# Where a model stands for its sheet (metres ahead of the camera's hero, to the side) and the crop round it, by size.
STAND = {'watcher': (10, 0, CROP)}
PEOPLE = (3, 1.0, {(1280, 720): (420, 220, 700, 470), (390, 844): (0, 300, 390, 640)})


PROPS = {('orrin', 'Teach'): 'OrrinSword', **{('slasher', c): 'SlasherSickle' for c in ('Idle', 'Walk', 'Slash', 'Bash', 'Hurt', 'Thrown', 'Death')}}


def held(model, clip, share, blows):
    """Whether the model holds its prop at this moment."""
    if model != 'watcher':
        return False
    return clip.startswith('Club') or clip == 'TearColumn' and share >= blows['TearColumn']['hit']


def moments(clip, blows):
    if clip in blows:
        b = blows[clip]
        return sorted({0, round(max(0, b['hit'] - .2), 2), round(max(0, b['hit'] - .08), 2), b['hit'], round((b['hit'] + b['done']) / 2, 2), b['done'], b['end']})
    return [0, .33, .66]


def open_lab(playwright, size):
    w, h = size
    touch = w < h
    browser = playwright.chromium.launch(channel='chrome', args=FLAGS, headless=True)
    page = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2 if touch else 1,
                               has_touch=touch, is_mobile=touch).new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    return browser, page, errors


def start(page, url):
    page.goto(url + '?lab=1&seed=7&level=meadow&step=court', wait_until='domcontentloaded', timeout=30000)
    page.wait_for_function("window.__lab && __game.state === 'playing'", timeout=60000)
    page.evaluate('() => __lab.advance(30)')


def shoot(page, spec, path):
    info = page.evaluate('s => __lab.cast(s)', spec)
    for _ in range(3):                                    # textures and programs settle over a few frames
        page.wait_for_timeout(250)
        page.evaluate('() => __lab.advance(0)')
    page.screenshot(path=str(path))
    return info


def tiles(files, out, size, cols=6, crop=CROP):
    shots = []
    for f in files:
        im = Image.open(f).convert('RGB')
        scale = im.width / size[0]                        # a phone shot has two pixels to a CSS pixel
        im = im.crop(tuple(round(v * scale) for v in crop[size]))
        ImageDraw.Draw(im).text((8, 6), Path(f).stem, fill=(255, 255, 255))
        shots.append(im)
    w, h = shots[0].size
    cols = min(cols, len(shots))
    sheet = Image.new('RGB', (w * cols, h * ((len(shots) + cols - 1) // cols)), (20, 20, 20))
    for i, im in enumerate(shots):
        sheet.paste(im, ((i % cols) * w, (i // cols) * h))
    sheet.save(out, quality=86)


def smoke():
    faults = []
    with site(ROOT / 'dist-lab') as url, sync_playwright() as p:
        browser, page, errors = open_lab(p, (1280, 720))
        start(page, url)
        out = ROOT / '.local' / 'cast' / 'smoke'
        out.mkdir(parents=True, exist_ok=True)
        for model in MODELS:
            info = shoot(page, {'model': model}, out / f'{model}.png')
            for clip in info['clips']:
                for share in (0, .5):
                    page.evaluate('s => __lab.cast(s)', {'model': model, 'clip': clip, 'share': share})
            print(f'{model}: {len(info["clips"])} clips shown', flush=True)
            if Image.open(out / f'{model}.png').getbbox() is None:
                faults.append(f'{model}: empty picture')
        faults += errors
        browser.close()
    for f in faults:
        print('FAULT', f, file=sys.stderr)
    return 1 if faults else 0


def gpu_lock():
    """One heavy capture at a time on this machine: other runs share its graphics card (.local/gpu.lock in the main
    checkout, or this checkout's .local/ when there is none)."""
    import time
    from contextlib import contextmanager
    lock = Path(os.environ.get('GPU_LOCK', ROOT / '.local' / 'gpu.lock'))

    @contextmanager
    def held():
        for _ in range(1800):
            try:
                lock.mkdir(parents=True)
                break
            except FileExistsError:
                time.sleep(1)
        else:
            raise SystemExit(f'{lock} stayed taken for 30 minutes')
        try:
            yield
        finally:
            lock.rmdir()
    return held()


def sheet(model):
    ahead, side, crop = STAND.get(model, PEOPLE)
    out = ROOT / '.local' / 'cast' / model
    with site(ROOT / 'dist-lab') as url, sync_playwright() as p:
        for size in CROP:
            browser, page, errors = open_lab(p, size)
            start(page, url)
            folder = out / f'{size[0]}x{size[1]}'
            folder.mkdir(parents=True, exist_ok=True)
            info = shoot(page, {'model': model, 'ahead': ahead, 'side': side}, folder / 'rest.png')
            blows = info['extras'].get(model, {}).get('blows', {})
            turns = []
            for turn in range(0, 360, 45):
                turns.append(folder / f'turn-{turn:03d}.png')
                shoot(page, {'model': model, 'turn': turn, 'ahead': ahead, 'side': side}, turns[-1])
            tiles(turns, out / f'turntable-{size[0]}x{size[1]}.jpg', size, cols=8 if size[0] > size[1] else 4, crop=crop)
            for clip in info['clips']:
                frames = []
                for share in moments(clip, blows):
                    sick = 0 if clip in ('Sit', 'Sitting') or clip == 'Healed' and share >= .48 else 1
                    frames.append(folder / f'{clip}-{share}.png')
                    shoot(page, {'model': model, 'clip': clip, 'share': share, 'turn': 40, 'ahead': ahead, 'side': side, 'sick': sick, 'prop': PROPS.get((model, clip)),
                                 'column': held(model, clip, share, blows)}, frames[-1])
                tiles(frames, out / f'{clip}-{size[0]}x{size[1]}.jpg', size, cols=7, crop=crop)
            print(f'{size}: {len(info["clips"])} clips, errors {errors[:3]}', flush=True)
            browser.close()
    print('SHEETS', out)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('what', choices=['smoke', 'sheet'])
    parser.add_argument('model', nargs='?', default='watcher')
    parser.add_argument('--no-build', action='store_true')
    args = parser.parse_args()
    if not args.no_build:
        subprocess.run(['node', 'build.mjs', '--lab'], cwd=ROOT, check=True, capture_output=True)
    if args.what == 'smoke':
        sys.exit(smoke())
    with gpu_lock():
        sheet(args.model)


if __name__ == '__main__':
    main()
