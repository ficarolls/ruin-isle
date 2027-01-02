# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow>=11", "numpy>=2", "scipy>=1.14"]
# ///
"""The pictures of Tavi's journal, from the painted vignettes to what the game loads.

    uv run tools/journal.py SOURCE_DIR [MAP_PNG]

SOURCE_DIR holds one painted vignette per page of the Book of Falls (NN-name.png, 4:3, on plain cream paper), made
for this game. For each it writes, into public/falls/:
  <id>.webp      the vignette, 480 x 360, its paper turned to the journal's own paper colour (PAPER), so it sits on
                 the page; the page's mask softens its edge;
  <id>-ink.webp  its silhouette for a page not found yet, 256 x 192: the painted silhouette in SOURCE_DIR/../ink/ when
                 there is one (dark ink shapes of the figures, a hint one can guess), else its own ink lines.
It also writes public/falls/paper.webp, a seamless tile of the journal's paper. MAP_PNG, Tavi's map drawn whole
in ink and watercolour (no text), gives public/journal/map-colour.webp and its pencil layer map-pencil.webp, taken
from its own lines, both on the journal's paper, so the map can bring first the pencil, then the colour.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'falls'
# Source name -> page id of src/app/book.js.
IDS = {
    '01-gravity': 'gravity', '02-gravity-again': 'gravityAgain', '03-goat': 'goat', '04-timber': 'timber',
    '05-structural': 'structural', '06-warm-personality': 'warm', '07-gourd-luck': 'gourd', '08-chain': 'chain',
    '09-bees': 'bees', '10-cannonball': 'cannonball', '11-tide': 'tide', '12-ring': 'ring', '13-mushroom': 'mushroom',
    '14-butter-knife': 'butterKnife', '15-shallow': 'shallow', '16-glide': 'glide', '17-tree': 'tree',
    '18-lantern': 'lantern', '19-cart': 'cart', '20-roll': 'roll', '21-hand': 'hand', '22-teacher': 'teacher',
    '23-king': 'king', '24-again': 'again', 'outnumbered': 'outnumbered',
}


def paper_of(rgb):
    """The paper's colour: the median of a band round the edge, where the vignette has faded out."""
    h, w, _ = rgb.shape
    band = np.concatenate([rgb[: h // 20].reshape(-1, 3), rgb[-h // 20:].reshape(-1, 3),
                           rgb[:, : w // 20].reshape(-1, 3), rgb[:, -w // 20:].reshape(-1, 3)])
    return np.median(band, axis=0)


PAPER = np.array([238, 226, 200], dtype=np.float32) / 255


def onto_paper(img):
    """The vignette with its paper turned to the journal's paper colour, channel by channel."""
    rgb = np.asarray(img.convert('RGB'), dtype=np.float32) / 255
    rgb = np.clip(rgb * (PAPER / np.maximum(paper_of(rgb), 1e-3)), 0, 1)
    return Image.fromarray((rgb * 255).astype(np.uint8), 'RGB')


def clear(img):
    """The vignette with its paper made clear: alpha grows with the distance from the paper's colour."""
    rgb = np.asarray(img.convert('RGB'), dtype=np.float32) / 255
    paper = paper_of(rgb)
    dist = np.sqrt(((rgb - paper) ** 2).sum(axis=2))
    alpha = np.clip((dist - .035) / .16, 0, 1)
    alpha = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8)), dtype=np.float32) / 255
    # The colour without the paper under it, so it sits on any paper as it sat on its own.
    a = np.maximum(alpha[..., None], 1e-3)
    colour = np.clip((rgb - paper * (1 - a)) / a, 0, 1)
    out = np.dstack([colour, alpha])
    return Image.fromarray((out * 255).astype(np.uint8), 'RGBA')


def ink(img):
    """The page not found yet: only the ink lines of the vignette, as a faint pencil sketch one can almost read."""
    rgb = np.asarray(img.convert('RGB'), dtype=np.float32) / 255
    lum = rgb @ np.array([.299, .587, .114])
    line = np.clip((.42 - lum) / .2, 0, 1)
    mask = Image.fromarray((line * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
    out = Image.new('RGBA', img.size, (70, 56, 44, 0))
    out.putalpha(mask.point(lambda v: min(255, int(v * .8))))
    return out


def paper_tile(size=512, seed=7):
    """A seamless tile of warm rag paper: soft mottling, fine fibres; seamless by building it from wrapped noise."""
    rng = np.random.default_rng(seed)
    base = PAPER * 255
    def wrapped(scale, amount):
        n = rng.normal(0, 1, (size // scale, size // scale)).astype(np.float32)
        img = Image.fromarray(((n - n.min()) / (np.ptp(n) or 1) * 255).astype(np.uint8))
        big = np.tile(np.asarray(img, dtype=np.float32), (3, 3))
        big = np.asarray(Image.fromarray(big.astype(np.uint8)).resize((size * 3, size * 3), Image.BICUBIC), dtype=np.float32)
        return (big[size:2 * size, size:2 * size] / 255 - .5) * amount
    tone = wrapped(64, 18) + wrapped(16, 8) + wrapped(4, 5)
    fibres = np.zeros((size, size), dtype=np.float32)
    for _ in range(900):
        x, y, length, angle = rng.integers(0, size), rng.integers(0, size), rng.integers(6, 22), rng.uniform(0, np.pi)
        for t in range(length):
            fibres[int(y + t * np.sin(angle)) % size, int(x + t * np.cos(angle)) % size] -= rng.uniform(4, 10)
    rgb = base[None, None, :] + (tone + fibres)[..., None] * np.array([1, .96, .9])
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), 'RGB')


def map_layers(path):
    """The map in colour and in pencil: the same drawing, so the two lie on each other exactly."""
    out = ROOT / 'public' / 'journal'
    out.mkdir(parents=True, exist_ok=True)
    src = Image.open(path).convert('RGB')
    w = 1600
    src = src.resize((w, round(src.height * w / src.width)), Image.LANCZOS)
    rgb = np.asarray(src, dtype=np.float32) / 255
    col = np.clip(rgb * (PAPER / np.maximum(paper_of(rgb), 1e-3)), 0, 1)
    Image.fromarray((col * 255).astype(np.uint8)).save(out / 'map-colour.webp', 'WEBP', quality=62, method=6)
    lum = col @ np.array([.299, .587, .114])
    line = np.clip((.5 - lum) / .26, 0, 1) ** .9
    line = np.asarray(Image.fromarray((line * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.7)), dtype=np.float32) / 255
    graphite = np.array([88, 76, 66]) / 255
    pen = PAPER * (1 - line[..., None] * .85) + graphite * line[..., None] * .85
    Image.fromarray((np.clip(pen, 0, 1) * 255).astype(np.uint8)).save(out / 'map-pencil.webp', 'WEBP', quality=55, method=6)


def main():
    source = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    made = 0
    for path in sorted(source.glob('*.png')):
        page = IDS.get(path.stem)
        if not page:
            continue
        img = Image.open(path).convert('RGB').resize((1024, 768), Image.LANCZOS)
        onto_paper(img).resize((480, 360), Image.LANCZOS).save(OUT / f'{page}.webp', 'WEBP', quality=48, method=6)
        shadow = source.parent / 'ink' / path.name
        ghost = onto_paper(Image.open(shadow).convert('RGB').resize((1024, 768), Image.LANCZOS)) if shadow.exists() else ink(img)
        ghost.resize((256, 192), Image.LANCZOS).save(OUT / f'{page}-ink.webp', 'WEBP', quality=55, alpha_quality=45, method=6)
        made += 1
    paper_tile().save(OUT / 'paper.webp', 'WEBP', quality=72, method=6)
    if len(sys.argv) > 2:
        map_layers(sys.argv[2])
    # The empty journal the book's pages lie on: its leather, stitches, clasp, ribbon and Flick in the corners.
    blank = source.parent / 'book-blank.png'
    if blank.exists():
        (ROOT / 'public' / 'journal').mkdir(parents=True, exist_ok=True)
        book = Image.open(blank).convert('RGB').resize((1600, 900), Image.LANCZOS)
        # The dark table round the cover is cut away: what is dark and touches the picture's edge becomes clear.
        rgb = np.asarray(book, dtype=np.float32) / 255
        from scipy import ndimage
        dark = (rgb @ np.array([.299, .587, .114])) < .13
        lab, _ = ndimage.label(dark)
        edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
        outside = np.isin(lab, list(edge))
        alpha = Image.fromarray(((~outside) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
        book.putalpha(alpha)
        book.save(ROOT / 'public' / 'journal' / 'book.webp', 'WEBP', quality=62, alpha_quality=80, method=6)
    total = sum(p.stat().st_size for p in OUT.glob('*.webp'))
    print(f'{made} pages, {total // 1024} KB in public/falls/')


if __name__ == '__main__':
    main()
