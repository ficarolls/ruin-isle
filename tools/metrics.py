"""Play the built game with a receiver of our own in PostHog's place, and check what a player's device would send.

  npm run metrics              what is sent, and that nothing is sent when it should not be
  npm run metrics -- --speed   what counting costs a frame, with and without it in turns
"""
import argparse
import base64
from contextlib import contextmanager, suppress
import gzip
from http.server import BaseHTTPRequestHandler
import json
from pathlib import Path
import statistics
import sys
import threading
import time
from urllib.parse import parse_qs

from playwright.sync_api import sync_playwright

from site_server import Server, site

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from check import SECOND_LAUNCH

HIDE = """hidden => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => hidden ? 'hidden' : 'visible' });
  document.dispatchEvent(new Event('visibilitychange'));
}"""
TIMED = """(() => {
  const ask = window.requestAnimationFrame.bind(window);
  window.__frames = [];
  window.requestAnimationFrame = callback => ask(now => {
    const start = performance.now();
    callback(now);
    window.__frames.push(performance.now() - start);
  });
})()"""


@contextmanager
def receiver():
    """Takes events the way PostHog does. `calls` has every request, `events` what was in them."""
    calls, events = [], []

    class Handler(BaseHTTPRequestHandler):
        def answer(self):
            raw = self.rfile.read(int(self.headers.get('Content-Length') or 0))
            calls.append(self.path)
            if raw:
                if raw[:2] == b'\x1f\x8b':
                    raw = gzip.decompress(raw)
                if raw.startswith(b'data='):
                    raw = base64.b64decode(parse_qs(raw.decode())['data'][0])
                body = json.loads(raw)
                events.extend(body if isinstance(body, list) else body.get('batch', [body]))
            self.send_response(200)
            self.send_header('Access-Control-Allow-Origin', self.headers.get('Origin') or '*')
            self.send_header('Access-Control-Allow-Credentials', 'true')
            self.send_header('Access-Control-Allow-Headers', 'content-type')
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            with suppress(ConnectionError):                 # a page that closed does not wait for the answer
                self.wfile.write(b'{"status":1}')

        do_GET = do_POST = do_OPTIONS = answer

        def log_message(self, *_):
            pass

    with Server(('127.0.0.1', 0), Handler) as server:  # site_server.py: one server class for the tools
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield f'http://127.0.0.1:{server.server_port}', calls, events
        finally:
            server.shutdown()


def open_game(browser, url, host, query='', second=False, on=True, **more):
    context = browser.new_context(**{'viewport': {'width': 1280, 'height': 720}, **more})
    context.route('https://*.posthog.com/**', lambda route: route.abort())       # never the real one
    if on:
        context.add_init_script('window.__metricsConfig = ' + json.dumps({'host': host, 'sites': ['127.0.0.1'], 'robots': True}))
    if second:
        context.add_init_script(SECOND_LAUNCH)
    page = context.new_page()
    page.problems = []
    page.on('pageerror', lambda error: page.problems.append(str(error)))
    page.goto(url + query, wait_until='commit')
    return page


def state(page, *names, timeout=60000):
    page.wait_for_function('names => names.includes(window.__game?.state)', arg=names, timeout=timeout)


def until(ready, seconds=8):
    end = time.monotonic() + seconds
    while not ready():
        if time.monotonic() > end:
            return False
        time.sleep(.05)
    return True


def named(events, name):
    return [e['properties'] for e in events if e['event'] == name]


def check_player(browser, url):
    """A first launch: the bridge with a pause, the skip, the shore, the meadow, and a closed tab."""
    with receiver() as (host, calls, events):
        page = open_game(browser, url, host, '?utm_source=test&secret=1&fbclid=secret#private')
        state(page, 'prologue')
        page.wait_for_timeout(1500)                       # the still picture before the first press is no play
        page.keyboard.down('KeyW')
        page.wait_for_timeout(5000)
        page.keyboard.up('KeyW')
        page.keyboard.press('Escape')
        state(page, 'paused')
        page.wait_for_timeout(3000)
        page.keyboard.press('Escape')
        state(page, 'prologue')
        page.wait_for_timeout(1000)
        page.keyboard.down('Enter')
        state(page, 'water', 'shore', 'menu')
        page.keyboard.up('Enter')
        state(page, 'menu')
        page.wait_for_timeout(800)
        page.keyboard.press('Enter')
        state(page, 'playing')
        page.wait_for_timeout(4500)
        page.evaluate(HIDE, True)
        assert until(lambda: len(named(events, 'place_played')) == 2), [(e['event'], e['properties'].get('step')) for e in events]
        print(json.dumps(named(events, 'place_played')[0], indent=1, sort_keys=True))
        bridge, grass = named(events, 'place_played')
        assert (bridge['level'], bridge['step'], bridge['end']) == ('vigil', 'bridge', 'over'), bridge
        assert 5 <= bridge['seconds'] <= 9 and bridge['longest_ms'] < 1000, bridge       # the pause is not in it
        assert (grass['level'], grass['step'], grass['end']) == ('meadow', 'grass', 'hidden'), grass
        assert bridge['control'] == 'keys' and bridge['pad'] == 'none' and bridge['touch_screen'] is False, bridge
        assert bridge['card'] and bridge['cpu_type'] and bridge['cores'], bridge
        assert 'Direct3D' not in bridge['card'] and '0x' not in bridge['card'], bridge
        if sys.platform == 'win32':
            assert bridge['os_version'] in ('10', '11'), bridge
        assert [bridge[f'{k}_setting'] for k in ('picture', 'music', 'effects', 'shake', 'camera')] == ['auto', .8, .9, 1, 1], bridge
        assert bridge['card_group'] and bridge['fps'] > 5 and bridge['cpu_avg'] > 0 and 'card_p50' in bridge, bridge
        # How the place was played: whole counts, none negative.
        assert all(isinstance(p[k], int) and p[k] >= 0 for p in (bridge, grass) for k in ('hits', 'rolls', 'run_s', 'hints')), (bridge, grass)
        loads = named(events, 'place_loaded')
        assert [(l['level'], l['first']) for l in loads] == [('vigil', True), ('meadow', False)], loads
        assert len(named(events, '$pageview')) == 1
        assert [e['properties']['order'] for e in events if not e['event'].startswith('$')] == [0, 1, 2, 3]
        text = json.dumps(events)
        assert 'secret' not in text and 'private' not in text and 'utm_source=test' in text
        assert not page.context.cookies() and page.evaluate('() => !Object.keys(localStorage).some(key => /^(ph_|__ph|dmn_)/.test(key))')
        names = {e['event'] for e in events}
        assert names == {'$pageview', 'place_loaded', 'place_played'}, names
        assert all(c.startswith('/i/v0/e') or c.startswith('/e/') for c in calls), calls       # nothing but events
        print('every field sent:', ', '.join(sorted({key for e in events for key in e['properties']})))

        page.evaluate(HIDE, False)                         # the player comes back, then says no
        page.wait_for_timeout(700)
        sent = len(events)
        if page.evaluate('() => __game.state') != 'paused':
            page.keyboard.press('Escape')
        state(page, 'paused')
        page.wait_for_timeout(600)
        page.get_by_role('button', name='Settings', exact=True).last.click()
        page.locator('#settings-form input[name=stats][value=off]').check(force=True)
        page.wait_for_timeout(500)
        page.keyboard.press('Escape')
        page.wait_for_timeout(600)
        page.keyboard.press('Escape')
        state(page, 'playing')
        page.wait_for_timeout(3500)
        page.evaluate(HIDE, True)
        page.wait_for_timeout(1000)
        assert len(events) == sent, events[sent:]
        requests = []
        page.on('request', lambda request: requests.append(request.url))
        count = len(calls)
        page.reload(wait_until='commit')
        state(page, 'playing', 'menu')
        page.wait_for_timeout(1500)
        assert len(calls) == count and not any('stats.js' in r for r in requests), 'the choice was forgotten'
        assert not page.problems, page.problems
        page.context.close()


def check_iphone(browser, url):
    """An iPhone's window, screen and name on this computer: the game says which models it may be. It is no iPhone."""
    agent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Mobile/15E148 Safari/604.1'
    with receiver() as (host, _, events):
        page = open_game(browser, url, host, second=True, viewport={'width': 430, 'height': 731}, screen={'width': 414, 'height': 896},
                         device_scale_factor=3, has_touch=True, is_mobile=True, user_agent=agent)
        state(page, 'menu')
        assert until(lambda: named(events, 'place_loaded'))
        phone = named(events, 'place_loaded')[0]
        print({key: phone.get(key) for key in ('model', 'chip', 'memory_by_model', 'memory_gb', 'os_version', 'card', 'cores')})
        assert phone['model'] == 'iPhone 15 Pro Max / 16 Plus', phone      # this computer's card has the formats of an A17 Pro
        assert (phone['chip'], phone['memory_by_model'], phone['os_version']) == ('A17 Pro / A18', '8', '27.3'), phone
        assert not page.problems, page.problems
        page.context.close()


def check_trouble(browser, url):
    with receiver() as (host, _, events):
        page = open_game(browser, url, host, second=True)
        state(page, 'menu')
        assert until(lambda: named(events, 'place_loaded'))
        page.evaluate("""() => { const error = new TypeError('Bob'); error.stack = `TypeError: Bob\\n at x (${location.origin}/main.js:1:23)`;
          for (let i = 0; i < 3; i++) dispatchEvent(new ErrorEvent('error', { error })); }""")
        page.evaluate("() => document.getElementById('world').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()")
        assert until(lambda: len(named(events, 'trouble')) == 2), named(events, 'trouble')
        script, lost = sorted(named(events, 'trouble'), key=lambda e: e['order'])
        assert (script['kind'], script['error'], script['where']) == ('script', 'TypeError', 'main.js:1:23'), script
        assert lost['kind'] == 'lost' and 'Bob' not in json.dumps(events)
        page.context.close()


def check_silence(browser, url):
    """No key to a real address, a robot, a blocked receiver: the game does not notice."""
    with receiver() as (host, calls, _):
        page = open_game(browser, url, host, second=True, on=False)
        requests = []
        page.on('request', lambda request: requests.append(request.url))
        state(page, 'menu')
        page.wait_for_timeout(1500)
        assert not calls and not any('stats.js' in r or 'posthog' in r for r in requests), requests
        page.context.close()
        page = open_game(browser, url, 'http://127.0.0.1:9', second=True)
        state(page, 'menu')
        page.wait_for_timeout(600)
        page.keyboard.press('Enter')
        state(page, 'playing')
        page.wait_for_timeout(1500)
        assert page.evaluate('() => __game.state') == 'playing' and not page.problems, page.problems
        page.context.close()


def speed(browser, url):
    rows = {True: [], False: []}
    with receiver() as (host, _, events):
        for on in (False, True, True, False, False, True):
            page = open_game(browser, url, host, '?lab=bench&short&auto', on=on)
            page.add_init_script(TIMED)
            page.reload(wait_until='commit')
            page.wait_for_function('() => window.__speed?.state === "running"', timeout=60000)
            page.evaluate('() => { __frames.length = 0; }')
            page.wait_for_function('() => __speed.state === "done"', timeout=60000)
            result, frames = page.evaluate('() => [__speed.result, __frames]')
            assert result['valid'], result
            # The game's callback and the test's own take turns: together they are one frame.
            rows[on].append((sum(frames) / (len(frames) / 2), result['fps'], result['missedShare']))
            print(f'counting {"on " if on else "off"}: {rows[on][-1][0]:.3f} ms a frame, {result["fps"]} fps, missed {result["missedShare"]:.2%}', flush=True)
            page.context.close()
            assert bool(named(events, 'place_loaded')) == on, 'counting was not what this run says'
            events.clear()
    cost = statistics.median(r[0] for r in rows[True]) - statistics.median(r[0] for r in rows[False])
    print(f'counting costs {cost:+.3f} ms a frame')
    assert cost <= .1, 'counting costs more than .1 ms a frame'


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--speed', action='store_true')
    args = parser.parse_args()
    if not (ROOT / 'dist' / 'stats.js').is_file():
        parser.error('dist/stats.js is missing. Run npm run build first.')
    code = 0
    with site(ROOT / 'dist') as url, sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome', headless=True, args=['--use-angle=d3d11'] if sys.platform == 'win32' else [])
        for case in [speed] if args.speed else [check_player, check_iphone, check_trouble, check_silence]:
            try:
                case(browser, url)
                print(f'{case.__name__}: OK', flush=True)
            except Exception as error:  # noqa: BLE001 - every case is run and reported
                print(f'{case.__name__}: {type(error).__name__}: {error}', file=sys.stderr, flush=True)
                code = 1
        browser.close()
    return code


if __name__ == '__main__':
    sys.exit(main())
