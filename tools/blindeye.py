# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow>=10", "numpy>=1.26"]
# ///
"""A blind judge of the eye: it reads pictures only, never the game's code.

  uv run tools/blindeye.py DIR_OR_PICTURES... [--sheet out.jpg]   exit 1 when a picture fails
  uv run tools/blindeye.py --test                                  its own test on three little pictures

Per picture:
  cloak  the share of cloak-red pixels. Red cloth is the hero's cloak alone (docs/decisions.md), so where the hero is in
         the picture it takes 2 to 30 in a thousand; under 1 in a thousand he is not seen.
  flat   the share of the picture in 10 px blocks (at 320x180) that hardly change: a surface pressed against the eye.
  sky    the share of open blue sky, which is flat too and is taken off `flat`.
Verdict: ok while the hero is seen; THROUGH when only his silhouette drawn through a body shows (not counted as
blind, told apart). Without him: INSIDE when the picture is flat (the eye inside a thing), HIDDEN
otherwise (something stands between, or he is under water or behind a menu).
The hearts at the top left and the talk line at the bottom are left out.
Calibrated on the third blind player's 125 pictures of the forest (27 Dec): it fails 46, all the ones he named among them.
A hero white with a dash or a hit flash can read as HIDDEN for one picture.
"""
import pathlib
import sys

import numpy as np
from PIL import Image

W, H = 320, 180
SEEN = .001       # the hero's cloak share below which he is not in the picture
FLAT = .6         # the flat share (sky taken off) above which a picture without him is the eye inside a thing
THROUGH = .0008   # the share of his drawn-through silhouette over which he counts as seen through a body


def judge_image(image):
    """(cloak, flat, sky, verdict) of one PIL image."""
    im = np.asarray(image.convert('RGB').resize((W, H), Image.BILINEAR), dtype=np.float32)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    body = np.ones((H, W), bool)
    body[:22, :70] = False          # hearts and powers
    body[int(H * .84):, :] = False  # the talk line
    # Cloak red, and the same red through the teal air of the forest: there it greys toward pink-brown (113, 72, 66),
    # but its green and blue stay level, where bark and gold have far more green than blue.
    red = (r > 70) & (r > g * 1.9) & (r > b * 1.9)
    fogged = (r > 80) & (r > g * 1.35) & (r > b * 1.35) & (np.abs(g - b) < r * .1)
    cloak = ((red | fogged) & body).sum() / body.sum()
    blocks = flat = 0
    for y in range(24, int(H * .84) - 10, 10):
        for x in range(0, W - 10, 10):
            blocks += 1
            flat += im[y:y + 10, x:x + 10].std(axis=(0, 1)).max() < 2.2
    flat /= blocks
    sky = ((b > r + 25) & (b > 120) & body).sum() / body.sum()
    # The game draws his silhouette, a flat warm cream to white (233, 222, 203 to 250, 250, 240), through what stands between: he is behind a
    # body (a foe's, a trunk), but one still sees where he is. Told apart, not counted as blind.
    full = np.asarray(image.convert('RGB'), dtype=np.int16)
    fr, fg, fb = full[..., 0], full[..., 1], full[..., 2]
    fh = full.shape[0]
    fbody = np.ones(fr.shape, bool)
    fbody[:int(fh * .12), :int(full.shape[1] * .22)] = False
    fbody[int(fh * .84):, :] = False
    cream = ((fr > 210) & (fg > 200) & (fb > 175) & (fr - fb > 5) & (fr - fb < 50) & (fg - fb >= 0) & (fg - fb < 32) & (fr >= fg) & fbody).sum() / fbody.sum()
    verdict = 'ok' if cloak >= SEEN else 'INSIDE' if flat - sky > FLAT else 'THROUGH' if cream >= THROUGH else 'HIDDEN'
    return cloak, flat, sky, verdict


def judge(path):
    return judge_image(Image.open(path))


def pictures(args):
    files = []
    for a in args:
        p = pathlib.Path(a)
        files += sorted([*p.glob('*.png'), *p.glob('*.jpg')]) if p.is_dir() else [p]
    return files


def self_test():
    """Three little pictures drawn here: the hero in a wood, the eye inside a trunk, the hero behind a wall."""
    rng = np.random.default_rng(7)
    wood = (rng.random((H, W, 3)) * 60 + np.array([20, 40, 30])).astype(np.uint8)
    seen = wood.copy()
    seen[90:110, 150:162] = [170, 30, 25]                      # his cloak, about 4 in a thousand
    inside = np.full((H, W, 3), [92, 80, 58], np.uint8)        # one surface over the whole eye
    behind = wood.copy()                                       # the same wood, no cloak in it
    cases = [('seen', seen, 'ok'), ('inside', inside, 'INSIDE'), ('behind', behind, 'HIDDEN')]
    bad = 0
    for name, pixels, want in cases:
        got = judge_image(Image.fromarray(pixels))[3]
        print(f'{name:8s} {got:7s} want {want}')
        bad += got != want
    print('ok' if not bad else f'{bad} of {len(cases)} wrong')
    return 1 if bad else 0


def main(args):
    if args == ['--test']:
        return self_test()
    sheet = None
    if '--sheet' in args:
        i = args.index('--sheet')
        sheet = args[i + 1]
        del args[i:i + 2]
    files, bad, through = pictures(args), [], 0
    for f in files:
        cloak, flat, sky, verdict = judge(f)
        print(f'{f.name:40s} cloak {cloak * 1000:6.2f}/1000 flat {flat:.2f} sky {sky:.2f} {verdict}')
        if verdict not in ('ok', 'THROUGH'):
            bad.append(f)
        through += verdict == 'THROUGH'
    print(f'{len(bad)} of {len(files)} pictures fail; {through} more show him only through a body (his silhouette)')
    if sheet and bad:
        ims = [Image.open(f).convert('RGB').resize((400, 225)) for f in bad[:24]]
        out = Image.new('RGB', (4 * 405, ((len(ims) + 3) // 4) * 230), (20, 20, 20))
        for i, im in enumerate(ims):
            out.paste(im, ((i % 4) * 405, (i // 4) * 230))
        out.save(sheet, quality=85)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
