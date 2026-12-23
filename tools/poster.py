"""Make public/poster*.webp: the first picture of the prologue, shown with the first paint while the vigil loads.

  uv run --no-project --with playwright --with pillow python tools/poster.py [--root DIR]

One picture for each shape of screen (wide, as a desk, tall), each the game's own first frame at that shape, so the
canvas fades in over the same picture. public/index.html picks one by the screen's aspect, with the same bounds as
SHAPES. --root builds and serves another checkout (dist/ inside it). Each file stays under 60 KB, so it does not slow the
first paint. Take the GPU lock (.local/gpu.lock in the main checkout) while it runs.
"""
import argparse
import io
import os
import socket
import subprocess
import sys
import time
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parents[1]
LIMIT = 60 * 1024
# name, viewport, widths to try: a phone held flat (wider than 19:10), a desk (16:9, the most common), a phone held up
# (taller than 3:4).
SHAPES = [('poster-wide', (2160, 1000), (1400, 1200, 1000, 860)), ('poster', (1600, 900), (1280, 1120, 960, 800)),
          ('poster-tall', (860, 1860), (640, 560, 480, 400))]
HIDE = '#hud, #skip, #sound-hint, #loading-screen, .hint, #label { visibility: hidden !important; } canvas { opacity: 1 !important; transition: none !important; }'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--root', type=Path, default=HERE)
    parser.add_argument('--out', type=Path, default=HERE / 'public')
    args = parser.parse_args()
    root = args.root.resolve()
    subprocess.run(['node', 'build.mjs'], cwd=root, check=True, shell=os.name == 'nt')
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        port = s.getsockname()[1]
    server = subprocess.Popen(['node', str(root / 'serve.mjs')], env={**os.environ, 'PORT': str(port)}, stdout=subprocess.DEVNULL)
    shots = {}
    try:
        time.sleep(.5)
        with sync_playwright() as p:
            browser = p.chromium.launch(channel='chrome', headless=True, args=['--use-angle=d3d11'] if os.name == 'nt' else [])
            for name, (width, height), _ in SHAPES:
                page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
                page.goto(f'http://127.0.0.1:{port}/?level=vigil&step=bridge&seed=1&quality=3')
                page.wait_for_function("['ready', 'playing', 'prologue'].includes(window.__game?.state)", timeout=90000)
                if page.evaluate('() => __game.state') == 'ready':    # an older checkout still has a Play button
                    page.wait_for_timeout(1000)
                    page.get_by_role('button', name='Play', exact=True).click()
                    page.wait_for_function("window.__game.state === 'playing'")
                # The game's own first moments, as the canvas fades in over the poster (900 ms): its middle.
                page.add_style_tag(content=HIDE)
                page.wait_for_timeout(300)
                shots[name] = Image.open(io.BytesIO(page.locator('#world').screenshot())).convert('RGB')
                page.close()
            browser.close()
    finally:
        server.terminate()
    # The posters are blurred by their small size on purpose: they only hold the colours until the canvas fades in.
    for name, _, widths in SHAPES:
        save(shots[name], widths, args.out / f'{name}.webp')


def save(shot, widths, out):
    for width in widths:
        image = shot.resize((width, round(shot.height * width / shot.width)), Image.LANCZOS)
        for quality in (72, 64, 56, 48, 40):
            data = io.BytesIO()
            image.save(data, 'WEBP', quality=quality, method=6)
            if data.tell() <= LIMIT:
                out.write_bytes(data.getvalue())
                print(f'{out} {width}px q{quality} {data.tell() // 1024} KB')
                return
    sys.exit(f'poster: could not get {out.name} under 60 KB')


if __name__ == '__main__':
    main()
