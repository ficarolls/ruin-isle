"""What the phone tier draws in the isle's heaviest views: triangles and draws, world and shadow apart.

Builds nothing: run `node build.mjs --lab` first. Opens dist-lab/ at 430x932 @3 with ?quality=0 (the phone tier) as a
phone (touch, a coarse pointer: the phone's build of the land and grass), puts Tavi in each view, and counts every draw
that reaches the card (__lab.draws(), at detail 1). A walk or a fight is sampled every half second; each limit is held
against its own worst picture. Exit 1 when an isle view is above the line.

The line is what the one real phone measured carried: the author's iPhone ran the build of main 911bb9d (2026-12-21)
steadily at tier 0. Measured alike (`--root` that build's dist-lab, these views), its worst view, the old meadow's
grass walk, draws 457 788 triangles and 68 draws. Triangles: that and 5 %, 480 000. Draws: 84, the driver's caution of
16 over the 68 (the spec's own bound is 120; a draw costs a phone more than its pixels). 450 000 and 74 stay the aim.
An emulated phone size is not a phone; the author's own phone bench decides in the end.
"""
import argparse
import functools
import http.server
import json
import os
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from check import FLAGS, FORCED_ERROR  # noqa: E402
sys.path.insert(0, str(Path(__file__).resolve().parent))
from site_server import Server

LINE = {'triangles': 480_000, 'draws': 84}
# Named deviations, accepted by the run's driver until the author's own phone has run the bench: the view may stand
# above the line up to these numbers, and is reported so; above them it fails as any other.
DEVIATION = {}
ERRORS = []  # errors of the pages: a view that throws is no view to count
AIM = {'triangles': 450_000, 'draws': 74}

# (name, link, what the lab does there, how long a bot plays it; None: a still picture after 2.5 s)
VIEWS = [
    ('old meadow grass walk', 'level=meadow&step=grass', None, ('walker', 6)),
    ('old meadow court fight', 'level=meadow&step=court', None, ('walker', 12)),
    ('isle grass walk', 'level=isle', "__lab.stand({ at: { x: -6, z: 40 }, face: { fx: 0, fz: -1 } })", None),
    ('isle court fight', 'level=isle', "__lab.court('watcher')", ('careful', 12)),
    ('isle bowl', 'level=isle', "__lab.court('flight'); __lab.tavi(0)", None),
    # The Hearth: the square with every fire lit (all windows, bunting, the living circle to the shore) at noon, at
    # sunset and at night (the pillars), and the landing at its first look.
    ('hearth landing, morning', 'level=isle', "__lab.court('hearth'); __lab.lit(['meadow']); __lab.hour(1)", None),
    ('hearth square, noon', 'level=isle', "__lab.court('hearth'); __lab.lit(['meadow', 'forest']); __lab.hour(2); __lab.stand({ at: { x: 2, z: -170 }, face: { fx: 0, fz: -1 } })", None),
    ('hearth square, sunset', 'level=isle', "__lab.court('hearth'); __lab.lit(['meadow', 'forest', 'cave']); __lab.hour(3); __lab.stand({ at: { x: 2, z: -170 }, face: { fx: 0, fz: -1 } })", None),
    ('hearth square, night', 'level=isle', "__lab.court('hearth'); __lab.lit(['meadow', 'forest', 'cave', 'shore']); __lab.hour(4); __lab.stand({ at: { x: 2, z: -170 }, face: { fx: 0, fz: -1 } })", None),
    # The forest after its fire (isle-wood): the riddle's bank (06), the hall of lanterns, the brook under the Elder.
    ('forest bank', 'level=isle', "__lab.forest('bank'); __lab.lit(['meadow', 'forest'])", None),
    ('forest hall', 'level=isle', "__lab.forest('lit')", None),
    ('forest river', 'level=isle', "__lab.forest('river'); __lab.lit(['meadow', 'forest'])", None),
]

COUNT = """() => {
  const all = __lab.draws().filter(d => d.triangles > 0), o = { triangles: 0, draws: all.length, world: 0, shadow: 0, worldDraws: 0, shadowDraws: 0 };
  const by = {};
  for (const d of all) {
    o.triangles += d.triangles;
    if (d.pass === 'world' || d.pass === 'shadow') { o[d.pass] += d.triangles; o[d.pass + 'Draws']++; }
    const name = `${d.pass} ${d.name || d.path.split('<').slice(0, 3).join('<')}`;
    by[name] = (by[name] ?? 0) + d.triangles;
  }
  o.largest = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 8);
  return o;
}"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


@functools.cache
def server(root):
    handler = functools.partial(Quiet, directory=str(root))
    srv = Server(('127.0.0.1', 0), handler)           # site_server.py: a queue a page's burst of fetches does not overflow
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{srv.server_address[1]}/'


def measure(browser, url, link, setup, play):
    # A phone as the page sees one: a coarse pointer (touch) picks the phone's build of the land and the grass
    # (src/view/view.js), which a narrow desktop window alone does not.
    page = browser.new_page(viewport={'width': 430, 'height': 932}, device_scale_factor=3, is_mobile=True, has_touch=True)
    page.on('pageerror', lambda error: ERRORS.append(f'{link}: {error}'))
    # A failed load names its address (message.location), so the fault says what was asked for.
    page.on('console', lambda message: ERRORS.append(f'{link}: console {message.text} {message.location.get("url", "")}'.rstrip()) if message.type == 'error' else None)
    if os.environ.get('RUIN_FORCE_PAGE_ERROR'):
        page.add_init_script(FORCED_ERROR)
    try:
        page.goto(f'{url}?{link}&lab&seed=7&quality=0')
        page.wait_for_function("window.__lab && ['menu', 'prologue', 'playing', 'water', 'shore'].includes(__game.state)", timeout=120000)
        for _ in range(60):
            if page.evaluate('() => __game.state') not in ('water', 'shore'):
                break
            page.evaluate('() => __lab.advance(15, { draw: false })')
        if page.evaluate('() => __game.state') == 'menu':
            page.keyboard.press('Enter')
            page.evaluate('() => __lab.advance(5)')
        if setup:
            page.evaluate(f'() => {{ {setup}; }}')
        # The lighter shadow bodies are made in a worker after the place shows (src/view/shadows.js): wait for them,
        # as a player's picture has them a second after it starts.
        page.evaluate('() => __lab.advance(60)')
        page.wait_for_timeout(2500)
        page.evaluate('() => __lab.advance(2)')
        if not play:
            page.evaluate('() => __lab.advance(150)')
            page.wait_for_timeout(2500)
            return page.evaluate(COUNT)
        # Each limit against its own worst picture: the most triangles and the most draws may come at different moments.
        bot, seconds = play
        worst = most = None
        for sample in range(seconds * 2):
            page.evaluate(f"() => __lab.bot('{bot}', null, 30)")
            now = page.evaluate(COUNT)
            if not worst or now['triangles'] > worst['triangles']:
                worst = dict(now, at=sample)
            if not most or now['draws'] > most['draws']:
                most = dict(now, at=sample)
        return dict(worst, draws=most['draws'], worldDraws=most['worldDraws'], shadowDraws=most['shadowDraws'],
                    drawsAt=most['at'])
    finally:
        page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--json', type=Path, metavar='FILE', help='also write every count to FILE')
    parser.add_argument('--root', type=Path, default=ROOT / 'dist-lab', metavar='DIR',
                        help='the lab build to measure (another build, such as the one a phone carried, to compare like with like)')
    parser.add_argument('--only', metavar='TEXT', help='only the views whose name holds TEXT')
    args = parser.parse_args()
    if not (args.root / 'index.html').is_file():
        parser.error(f'{args.root}/index.html is missing. Run node build.mjs --lab first.')
    from build_stamp import describe, require
    # The lab build of HEAD, unless another build is measured on purpose (--root): then its own commit is named.
    print(f'build: {require(args.root) if args.root.resolve() == (ROOT / "dist-lab").resolve() else describe(args.root) + " (measured on purpose)"}', flush=True)
    url, results, over = server(args.root), [], []
    views = [v for v in VIEWS if not args.only or args.only in v[0]]
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel='chrome', headless=True, args=FLAGS)
        try:
            for name, link, setup, play in views:
                count = measure(browser, url, link, setup, play)
                count['view'] = name
                results.append(count)
                isle = name.startswith('isle')
                allowed = DEVIATION.get(name, LINE)
                marks = [key for key in ('triangles', 'draws') if isle and count[key] > allowed[key]]
                named = [key for key in ('triangles', 'draws') if isle and not marks and count[key] > LINE[key]]
                aims = [key for key in ('triangles', 'draws') if isle and not marks and count[key] > AIM[key]]
                over += [f'{name}: {key} {count[key]} > {allowed[key]}' for key in marks]
                state = ('OVER ' + ', '.join(marks) if marks
                         else f"named deviation ({', '.join(f'{k} up to {allowed[k]}' for k in named)}: {allowed['why']})" if named
                         else 'above the aim: ' + ', '.join(aims) if aims else 'ok' if isle else 'reference')
                when = f" (most triangles at sample {count['at']}, most draws at {count['drawsAt']})" if 'drawsAt' in count else ''
                print(f"{name}: {count['triangles']} triangles, {count['draws']} draws{when} "
                      f"(world {count['world']} / {count['worldDraws']}, shadow {count['shadow']} / {count['shadowDraws']}): {state}", flush=True)
                for what, triangles in count['largest'][:5]:
                    print(f'    {triangles} {what}', flush=True)
        finally:
            browser.close()
    print(f"Line: {LINE['triangles']} triangles, {LINE['draws']} draws; aim {AIM['triangles']}, {AIM['draws']}. "
          'Emulated phone size on this computer\'s card, not a phone.')
    if args.json:
        args.json.write_text(json.dumps(results, indent=1) + '\n', encoding='utf-8')
    if ERRORS:
        print(f'{len(ERRORS)} page errors, the first:\n  ' + '\n  '.join(sorted(set(ERRORS))[:5]))
    if over or ERRORS:
        if over:
            print('Over the line:\n  ' + '\n  '.join(over))
        sys.exit(1)


if __name__ == '__main__':
    main()
