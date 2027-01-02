"""Plays the built game in a real browser with real inputs only.

npm run build, then: uv run --no-project --with playwright python check.py [--out DIR] [part ...]
Parts: keys pad touch camera focus vigil vigil_touch ftue begin skip second menu pause lost reloads power shaders streams.
forest (asked by name only) lets the lab's walker play the forest live to its fire, up to 8 minutes, and leaves a strip of
the walk: a picture every FOREST_EVERY seconds of game time (default 10) in FOREST_FRAMES, else --out/forest-walk, else
.local/check/forest-walk, with an index.html that lays them out.
antler (asked by name only) lets the careful bot fight Old Antler live and measures the eye, up to 7 minutes.
hour (asked by name only) lets the hour's bot play the whole isle and the temple live, about half an hour: no error, no stop
for a shader.
lean (asked by name only) presses the hero against giants, roots and rims of the forest, the eye turned all round.
wander (asked by name only) lets the wanderer roam every room and deck of the forest 6 minutes, the eye turning, and
judges the blind picture.
power builds the lab page (dist-lab) and plays it on its own loopback port.
Without a part all of them run. Starts and stops its own server.
"""
import argparse
from contextlib import suppress
import json
import math
import os
import pathlib
import socket
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeout

HERE = pathlib.Path(__file__).resolve().parent
# A browser that lets no sound play before a press, as a fresh Chrome or Safari usually does (Playwright's headless Chrome
# lets it): the context stays suspended until a trusted key, click or tap. Every page gets it unless it asks for free sound.
AUDIO_LOCK = '''(() => {
  const Base = window.AudioContext; if (!Base) return;
  let free = false;
  for (const name of ['keydown', 'pointerup', 'touchend']) addEventListener(name, e => { if (e.isTrusted) free = true; }, true);
  window.AudioContext = class extends Base {
    get state() { return free ? super.state : 'suspended'; }
    resume() { return free ? super.resume() : new Promise(() => {}); }
  };
})();'''
FLAGS = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] if os.name == 'nt' else ['--enable-gpu', '--mute-audio']
# Every shader program the page links, named by three's SHADER_TYPE / SHADER_NAME lines, with its defines, its own
# uniforms and how it writes colour (the variant), the game's state when it was linked and when it was first used, and
# how long the link and the first use took. window.__links. A program used before the card has finished it stops the
# picture (row.stall): check_shaders allows none in play.
LINKS = '''(() => {
  const P = WebGL2RenderingContext.prototype, source = new WeakMap(), parts = new WeakMap(), named = new WeakMap();
  const links = window.__links = [];
  let parallel = false;
  const read = text => {
    const pick = re => (text.match(re) || [])[1] || '';
    return { type: pick(/#define SHADER_TYPE (\\S+)/), name: pick(/#define SHADER_NAME ([^\\n]*)/).trim(),
      defines: [...text.matchAll(/^#define (\\w+)(?: ([^\\n]*))?$/gm)].map(m => m[2] ? `${m[1]}=${m[2]}` : m[1]).filter(d => !/^SHADER_/.test(d)),
      uniforms: [...new Set([...text.matchAll(/uniform \\w+ (u[A-Z]\\w*)/g)].map(m => m[1]))],
      output: pick(/vec4 linearToOutputTexel\\( vec4 value \\) \\{\\s*return (\\w+)/), tone: pick(/vec3 toneMapping\\( vec3 color \\) \\{\\s*return (\\w+)/) };
  };
  const game = () => {
    try { const g = window.__game; return { state: g.state, step: g.step, tick: g.tick, scene: g.scene,
      foe: (g.enemies || []).filter(e => e.state !== 'dead').map(e => `${e.type}:${e.state}:${e.stateTick}${e.move ? ':' + e.move : ''}`).slice(0, 3).join(' ') }; } catch { return {}; }
  };
  const shaderSource = P.shaderSource, attachShader = P.attachShader, linkProgram = P.linkProgram, getProgramParameter = P.getProgramParameter;
  const getExtension = P.getExtension;
  P.getExtension = function (name) { const e = getExtension.call(this, name); if (name === 'KHR_parallel_shader_compile' && e) parallel = true; return e; };
  P.shaderSource = function (shader, text) { source.set(shader, text); return shaderSource.call(this, shader, text); };
  P.attachShader = function (program, shader) { (parts.get(program) || parts.set(program, []).get(program)).push(shader); return attachShader.call(this, program, shader); };
  P.linkProgram = function (program) {
    const [vertex, fragment] = (parts.get(program) || []).map(s => read(source.get(s) || ''));
    const row = { at: Math.round(performance.now()), type: vertex?.type, name: vertex?.name, ...game(),
      defines: [...new Set([...(vertex?.defines || []), ...(fragment?.defines || [])])].sort(), uniforms: fragment?.uniforms || [], output: fragment?.output, tone: fragment?.tone, link: 0, wait: 0, stall: false, use: null };
    named.set(program, row);
    links.push(row);
    const t = performance.now(), result = linkProgram.call(this, program);
    row.link = performance.now() - t;
    return result;
  };
  // The first call that needs the link's result is the program's first use: if the card has not finished it then
  // (COMPLETION_STATUS_KHR, asked right before, says no), that call waits and the picture stops. Without the
  // extension every first use counts as a stop. compileAsync asks the completion status first and waits.
  const first = (gl, program, t) => {
    const row = program && named.get(program);
    if (!row || row.use) return null;
    if (!row.done && parallel && getProgramParameter.call(gl, program, 0x91B1)) row.done = true;
    row.use = { at: Math.round(t), ...game() };
    row.stall = !row.done;
    return row;
  };
  const blocking = ['getProgramInfoLog', 'getActiveUniform', 'getActiveAttrib', 'getUniformLocation', 'getAttribLocation', 'getUniformBlockIndex', 'useProgram'];
  for (const key of blocking) {
    const call = P[key];
    P[key] = function (program) {
      const t = performance.now(), row = first(this, program, t), result = call.apply(this, arguments);
      if (row) row.wait += performance.now() - t;
      return result;
    };
  }
  P.getProgramParameter = function (program, what) {
    const t = performance.now();
    if (what === 0x91B1) {
      const result = getProgramParameter.call(this, program, what), row = named.get(program);
      if (row && result) row.done = true;
      return result;
    }
    const row = first(this, program, t), result = getProgramParameter.call(this, program, what);
    if (row) row.wait += performance.now() - t;
    return result;
  };
})();'''
PATH = [(-12, 86), (-8, 74), (2, 63), (7, 52), (3, 41), (-2.6, 29)]
KEYS = {'up': 'KeyW', 'down': 'KeyS', 'left': 'KeyA', 'right': 'KeyD'}

PAD = """(() => {
  const pad = { id: 'Simulated', index: 0, connected: false, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  window.__pad = pad;
  navigator.getGamepads = () => pad.connected ? [pad] : [];
})()"""

SECOND_LAUNCH = """(() => {
  // about:blank has no storage of its own; only the game's page is seeded.
  try {
    if (!localStorage.getItem('ruin-isle.save')) {
      localStorage.setItem('ruin-isle.save', JSON.stringify({v: 1, ftue: 'seen'}));
    }
  } catch {}
})()"""

STATE_TRACE = """(() => {
  window.__states = [];
  window.__waterVisible = false;
  const sample = () => {
    const state = window.__game?.state ?? document.body?.dataset.state;
    if (state && state !== __states.at(-1)) __states.push(state);
    if (state === 'water') {
      const water = document.querySelector('#water');
      if (water && !water.hidden && water.getClientRects().length) __waterVisible = true;
    }
  };
  // Catch the loading markup even if the game boots before the first interval.
  const initial = new MutationObserver(() => {
    if (document.body) { sample(); initial.disconnect(); }
  });
  initial.observe(document, {childList: true, subtree: true});
  setInterval(sample, 50);
})()"""


class Player:
    """Reads `window.__game`, acts only through keys, a pad or fingers."""

    def __init__(self, page, how='keys', out=None):
        self.page, self.how, self.out, self.held = page, how, out, set()
        self.worst = {}
        self.shots = set()
        if how == 'touch':
            self.cdp = page.context.new_cdp_session(page)
            self.finger = False

    def game(self):
        return self.page.evaluate('() => window.__game')

    def shot(self, name):
        if self.out and name not in self.shots:
            self.shots.add(name)
            self.page.screenshot(path=str(self.out / f'{self.how}-{name}.png'))

    # ---- inputs
    def go(self, g, x, z):
        """Walk along the world direction (x, z)."""
        l = math.hypot(x, z)
        if l < 1e-3:
            return self.halt()
        x, z, yaw = x / l, z / l, g['camera']['yaw']
        fx, fz = math.sin(yaw), math.cos(yaw)
        ahead, right = x * fx + z * fz, -x * fz + z * fx
        if self.how == 'keys':
            want = {k for k, on in (('up', ahead > .38), ('down', ahead < -.38), ('left', right < -.38), ('right', right > .38)) if on}
            for k in self.held - want:
                self.page.keyboard.up(KEYS[k])
            for k in want - self.held:
                self.page.keyboard.down(KEYS[k])
            self.held = want
        elif self.how == 'pad':
            self.page.evaluate('([x, y]) => { __pad.axes[0] = x; __pad.axes[1] = y; }', [right, -ahead])
        else:
            if not self.finger:
                self.touch('touchStart', [(90, 640)])
                self.finger = True
            self.touch('touchMove', [(90 + right * 44, 640 - ahead * 44)])

    def halt(self):
        if self.how == 'keys':
            for k in self.held:
                self.page.keyboard.up(KEYS[k])
            self.held = set()
        elif self.how == 'pad':
            self.page.evaluate('() => { __pad.axes[0] = __pad.axes[1] = 0; }')
        elif self.finger:
            self.touch('touchEnd', [])
            self.finger = False

    def touch(self, kind, points):
        self.cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(points)]})

    def press(self, name):
        if self.how == 'keys':
            self.page.keyboard.press({'strike': 'KeyJ', 'dash': 'KeyK', 'jump': 'Space', 'confirm': 'Enter', 'right': 'KeyD', 'left': 'KeyA'}[name])
        elif self.how == 'pad':
            i = {'strike': 2, 'dash': 1, 'jump': 0, 'confirm': 0, 'down': 13, 'right': 15, 'left': 14}[name]
            self.page.evaluate('i => { __pad.buttons[i] = { pressed: true, value: 1 }; }', i)
            self.page.wait_for_timeout(45)
            self.page.evaluate('i => { __pad.buttons[i] = { pressed: false, value: 0 }; }', i)
            self.page.wait_for_timeout(25)
        elif name in ('strike', 'dash', 'jump'):
            # A second finger while the first one stays on the stick.
            self.page.evaluate("""n => { const b = document.getElementById(n), r = b.getBoundingClientRect(), o = { bubbles: true, pointerType: 'touch', pointerId: 77, clientX: r.x + 20, clientY: r.y + 20, button: 0 };
              b.dispatchEvent(new PointerEvent('pointerdown', o)); b.dispatchEvent(new PointerEvent('pointerup', o)); }""", name)

    # ---- what a careful player does
    def note(self, g):
        f = g.get('frame')
        if f:
            w = self.worst.setdefault(g['step'], {'p95': 0, 'p99': 0, 'calls': 0, 'triangles': 0, 'level': 9})
            for k in ('p95', 'p99', 'calls', 'triangles'):
                w[k] = max(w[k], f[k])
            w['level'] = min(w['level'], f['level'])

    def choose(self):
        """A held strike must not pick a card; then pick the second one."""
        before = self.game()
        self.page.wait_for_timeout(500)
        self.shot(f"cards-{len(before['cards']) + 1}")
        assert len(set(before['offer']) & set(before['cards'])) == 0, 'an owned card is offered'
        if self.how == 'touch':
            box = self.page.locator('.card').nth(1).bounding_box()
            self.page.touchscreen.tap(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
        else:
            self.press('right')
            self.page.wait_for_timeout(120)
            assert self.game()['focus'] == 1, 'the right card has no focus'
            self.press('confirm')
        self.page.wait_for_function("window.__game.state === 'playing'", timeout=3000)
        got = self.game()['cards']
        assert len(got) == len(before['cards']) + 1, 'no card was added'

    def fight(self, g):
        h, foes = g['hero'], [e for e in g['enemies'] if e['state'] not in ('dead', 'wake', 'spawn')]
        danger = None
        for m in g['marks']:
            left = m['total'] - m['t']
            dx, dz = h['x'] - m['x'], h['z'] - m['z']
            d = math.hypot(dx, dz)
            if m['kind'] == 'line':
                along, side = dx * m['fx'] + dz * m['fz'], dx * -m['fz'] + dz * m['fx']
                if -1 < along < m['length'] + 1 and abs(side) < m['width'] + .7:
                    s = 1 if side >= 0 else -1
                    danger = (left, -m['fz'] * s, m['fx'] * s)
            elif d < m['r'] + .6 and not (m['kind'] == 'sector' and dx * m['fx'] + dz * m['fz'] < -.3):
                danger = (left, dx or .1, dz or .1)
            if danger:
                break
        if danger:
            left, x, z = danger
            # Near the wall run along it instead of into it.
            cx, cz = h['x'], h['z'] + 23
            if g['step'] in ('court', 'warden') and math.hypot(cx, cz) > 10.5 and x * cx + z * cz > 0:
                x, z = (-cz, cx) if -cz * x + cx * z > 0 else (cz, -cx)
            self.go(g, x, z)
            if left < 17 and h['dashCooldown'] == 0:
                self.press('dash')
            return
        if not foes:
            return self.halt()
        e = min(foes, key=lambda e: math.hypot(e['x'] - h['x'], e['z'] - h['z']) - (2 if e['state'] in ('tired', 'recover', 'dizzy') else 0))
        dx, dz = e['x'] - h['x'], e['z'] - h['z']
        d = math.hypot(dx, dz)
        if d > e['radius'] + 1.45:
            self.go(g, dx, dz)
        else:
            self.halt()
            self.press('strike')

    def play(self, limit=420, die=False, until=None):
        """From the first step to the result, or stop at a named step."""
        line, at, spot, start, died = [], '', 0, time.time(), False
        jumped = False
        while time.time() - start < limit:
            g = self.game()
            self.note(g)
            if g['step'] != at:
                at = g['step']
                line.append((at, round(time.time() - start, 1)))
                print(f'  {self.how}: {at} at {line[-1][1]} s, hearts {g["hearts"]}', flush=True)
            if at == until:
                self.halt()
                return g
            if g['state'] == 'result':
                self.halt()
                self.page.wait_for_timeout(900)
                self.shot('result')
                return {'line': line, 'seconds': round(time.time() - start), 'stats': g['stats'], 'cards': g['cards'], 'frames': self.worst, 'solved': g['solved']}
            if g['state'] == 'choosing':
                self.halt()
                self.choose()
                continue
            if g['scene'] == 'ending':
                self.halt()
                self.page.wait_for_timeout(400)
                continue
            h = g['hero']
            if g['status'] == 'down':
                died = True
                self.halt()
                self.page.wait_for_timeout(200)
                continue
            if die and not died and g['step'] == 'court' and g['wave']:
                self.halt()                                  # stand still and fall once
                self.page.wait_for_timeout(100)
                continue
            near = [e for e in g['enemies'] if e['state'] != 'dead' and math.hypot(e['x'] - h['x'], e['z'] - h['z']) < 9]
            if near or g['marks']:
                self.fight(g)
                if len(near) > 2:
                    self.shot(f"fight-{g['step']}")
            elif g['step'] == 'grass':
                while spot < len(PATH) and math.hypot(PATH[spot][0] - h['x'], PATH[spot][1] - h['z']) < 2:
                    spot += 1
                x, z = PATH[min(spot, len(PATH) - 1)]
                self.go(g, x - h['x'], z - h['z'] - (3 if spot >= len(PATH) else 0))
                if spot == 2 and not jumped:
                    self.halt()
                    self.shot('grass')
                    self.press('jump')
                    self.page.wait_for_function("window.__game.hero.air > 0", timeout=500)
                    self.page.wait_for_function("window.__game.hero.air === 0", timeout=1500)
                    jumped = True
                    self.press('strike')
            elif g['step'] == 'puzzle' and not g['solved']:
                self.puzzle(g)
            elif g['step'] == 'puzzle':
                self.shot('solved')
                if g['chests']['small'] == 'shut':
                    self.walk(g, [(0, 4.2), (0, -3)])
                else:
                    self.walk(g, [(2.4, -4.6), (0, -9), (0, -16)] if h['z'] > -5 else [(0, -16)])
            elif g['chests']['big'] == 'shut':
                self.shot('bigchest')
                self.walk(g, [(0, -20.6)])
            else:
                self.halt()
            self.page.wait_for_timeout(30)
        raise AssertionError(f'stuck: {json.dumps({k: g[k] for k in ("state", "step", "hero", "wave", "gates", "chests", "mirrors")})}')

    def walk(self, g, spots):
        h = g['hero']
        for x, z in spots:
            if z < h['z'] - .6 or abs(x - h['x']) > .7 and z < h['z'] + .4:
                return self.go(g, x - h['x'], z - h['z'])
        self.go(g, spots[-1][0] - h['x'], spots[-1][1] - h['z'])

    def puzzle(self, g):
        h = g['hero']
        fed = g['beam']['fed']
        # The first mirror until its light reaches the second, then the second until it reaches the eye.
        x, z = (8, 11.5) if not fed.get('B') else (0, 11.5)
        dx, dz = x - h['x'], z - h['z']
        if math.hypot(dx, dz) > 1.75:
            return self.go(g, dx, dz)
        self.go(g, dx, dz)
        self.page.wait_for_timeout(60)
        self.halt()
        self.shot('mirror')
        self.press('strike')
        self.page.wait_for_timeout(650)


def wait_state(page, *states, timeout=40000):
    page.wait_for_function('states => states.includes(window.__game?.state)', arg=states, timeout=timeout)


# RUIN_FORCE_PAGE_ERROR=1 throws in every page two seconds in: shows that a page error fails the check.
FORCED_ERROR = "setTimeout(() => { throw new Error('forced page error (RUIN_FORCE_PAGE_ERROR)'); }, 2000);"


def open_page(browser, url, size=(1440, 900), touch=False, pad=False, second=False, trace=False, states=('playing',), saved=None, resume=None, sound_free=False, init=None, **more):
    context = browser.new_context(viewport={'width': size[0], 'height': size[1]}, has_touch=touch, is_mobile=touch, device_scale_factor=2 if touch else 1, **more)
    page = context.new_page()
    page.problems = []
    if not sound_free:
        page.add_init_script(AUDIO_LOCK)
    page.on('console', lambda m: page.problems.append(m.text) if m.type in ('error', 'warning') else None)
    page.on('pageerror', lambda e: page.problems.append(str(e)))
    if os.environ.get('RUIN_FORCE_PAGE_ERROR'):
        page.add_init_script(FORCED_ERROR)
    # RUIN_FORCE_LOAD_ERROR=1 throws as the page opens, before the game's own script: proves a load error ends the check
    # at once with its message.
    if os.environ.get('RUIN_FORCE_LOAD_ERROR'):
        page.add_init_script("window.addEventListener('DOMContentLoaded', () => { throw new Error('forced load error (RUIN_FORCE_LOAD_ERROR)'); });")
    if pad:
        page.add_init_script(PAD)
    if init:
        page.add_init_script(init)
    if saved is not None:
        page.add_init_script(f"try {{ if (!localStorage.getItem('ruin-isle.save')) localStorage.setItem('ruin-isle.save', {json.dumps(json.dumps(saved))}); }} catch {{}}")
    elif second:
        page.add_init_script(SECOND_LAUNCH)
    if resume is not None:
        page.add_init_script(f"sessionStorage.setItem('ruin-isle.resume', {json.dumps(resume)})")
    if trace:
        page.add_init_script(STATE_TRACE)
    # What a page that never opens was doing (the driver, 27 Dec: three forest runs died on a 40 s load): every console
    # line with its time, the files still loading, and when loading last moved.
    page.log, page.pending, page.moved, page.thrown = [], {}, [time.monotonic()], []
    began = time.monotonic()
    page.on('pageerror', lambda e: page.thrown.append(f'{time.monotonic() - began:.1f}s {e}'))
    page.on('console', lambda m: page.log.append(f'{time.monotonic() - began:6.1f}s {m.type}: {m.text[:200]}'))
    page.on('request', lambda r: (page.pending.__setitem__(r.url, time.monotonic() - began), page.moved.__setitem__(0, time.monotonic())))
    def finished(r):
        page.pending.pop(r.url, None)
        page.moved[0] = time.monotonic()
    page.on('requestfinished', finished)
    page.on('requestfailed', lambda r: (page.log.append(f'{time.monotonic() - began:6.1f}s failed: {r.url} {r.failure}'), finished(r)))
    page.goto(url)
    try:
        # A page error while it loads ends the check at once, with its message (the build of a place threw: the game
        # shows "The island could not be loaded" and would wait out the 40 s for nothing).
        while True:
            errors = page.thrown + [line for line in page.log if ' error: ' in line]
            if errors:
                raise AssertionError(f'page error while loading, {time.monotonic() - began:.1f} s in: {errors[:3]}')
            try:
                wait_state(page, *states, timeout=500)
                break
            except PlaywrightTimeout:
                if time.monotonic() - began > 40:
                    raise
    except Exception:
        state = page.evaluate('() => ({ state: window.__game?.state ?? null, ready: document.readyState, step: window.__game?.loading ?? null })')
        print(f'LOAD TIMEOUT after {time.monotonic() - began:.1f} s: {state}; last file movement {time.monotonic() - page.moved[0]:.1f} s ago; '
              f'still loading {[(u.split("/")[-1], round(t, 1)) for u, t in page.pending.items()][:12]}; problems {page.problems[:8]}', flush=True)
        print('LOAD console:\n  ' + '\n  '.join(page.log[-25:]), flush=True)
        raise
    page.load_seconds = round(time.monotonic() - began, 1)
    print(f'page open in {page.load_seconds} s ({url.split("/")[-1][:60]})', flush=True)
    page.wait_for_timeout(1000)
    return page


def done(page, name, **facts):
    assert not page.problems, f'{name}: console {page.problems[:5]}'
    page.context.close()
    print(f'PASS {name} {json.dumps(facts)} [build {BUILD}]', flush=True)



def sprint_keys(page):
    wait = page.wait_for_function
    for shift in ('ShiftLeft', 'ShiftRight'):
        page.keyboard.down(shift)
        page.keyboard.down('KeyW')
        wait("() => __game.hero.haste === 1")
        assert page.evaluate("() => __game.hero.state === 'move' && !__game.hero.dashCooldown")
        page.keyboard.up(shift)
        wait("() => __game.hero.haste === 0")
        page.keyboard.up('KeyW')
    page.keyboard.down('ShiftLeft')
    page.keyboard.press('Escape')
    wait_state(page, 'paused')
    # The pause ignores presses for its first moment, by the game's clock: a slow runner (software drawing on CI) may
    # need longer than any fixed wait, so the press is made again until the game plays (up to 20 s).
    page.wait_for_timeout(2500)
    for _ in range(8):
        page.keyboard.press('Escape')
        try:
            wait_state(page, 'playing', timeout=2500)
            break
        except Exception:  # noqa: BLE001 - still paused: the press came inside the pause's first moment
            if page.evaluate('() => __game.state') != 'paused':
                raise
    wait_state(page, 'playing')
    page.keyboard.down('KeyS')
    wait("() => __game.hero.haste === 1")
    page.keyboard.press('KeyK')
    wait("() => __game.hero.state === 'dash' && __game.hero.roll && __game.hero.haste === 0")
    wait("() => __game.hero.haste === 1")
    page.keyboard.up('KeyS')
    page.keyboard.up('ShiftLeft')
    wait("() => __game.hero.dashCooldown === 0")
    for modifier in ('ctrlKey', 'altKey', 'metaKey'):
        for code in ('KeyK', 'KeyJ', 'KeyW', 'Space', 'ShiftLeft', 'ShiftRight'):
            moving = code.startswith('Shift')
            if moving:
                page.keyboard.down('KeyW')
                wait("() => __game.hero.ramp === 5")
            before = page.evaluate('() => __game')
            assert page.evaluate("""([modifier, code]) => {
                const e = new KeyboardEvent('keydown', { code, [modifier]: true, shiftKey: code.startsWith('Shift'), cancelable: true, bubbles: true });
                document.body.dispatchEvent(e);
                return !e.defaultPrevented;
            }""", [modifier, code])
            wait('tick => __game.tick >= tick + 10', arg=before['tick'])
            after = page.evaluate('() => __game')
            page.evaluate("code => document.body.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }))", code)
            if moving:
                page.keyboard.up('KeyW')
            hero = after['hero']
            # These counters are incremented by actual simulation events in happen().
            for action in ('dash', 'strike', 'jump', 'mirror'):
                assert after['taught'][action] == before['taught'][action], (modifier, code, action)
            for stat in ('strikes', 'hitsTaken', 'deaths'):
                assert after['stats'][stat] == before['stats'][stat], (modifier, code, stat)
            assert hero['state'] == 'move' and not hero['dashCooldown'] and not hero['air'], (modifier, code, 'action')
            if moving:
                # No run: haste stays 0 and the speed is at most a walk (a slope or a wall can make it less).
                assert hero['haste'] == 0 and math.hypot(hero['vx'], hero['vz']) <= 5.5 + 1e-6, (modifier, code, 'walk speed')
                assert after['taught']['move'] > before['taught']['move'], (modifier, code, 'movement')
            else:
                assert math.hypot(hero['x'] - before['hero']['x'], hero['z'] - before['hero']['z']) < 1e-6, (modifier, code, 'movement')
            assert hero['haste'] == 0, (modifier, code, 'haste')


def touch_ring(page, player):
    player.touch('touchStart', [(90, 640)])
    player.touch('touchMove', [(90, 570)])
    page.wait_for_function("() => __game.hero.haste === 1 && document.querySelector('#stick').hasAttribute('data-run')")
    player.touch('touchMove', [(90, 594)])
    page.wait_for_function("() => __game.hero.haste === 0 && !document.querySelector('#stick').hasAttribute('data-run')")
    player.touch('touchEnd', [])


def right_rolls(page):
    if page.evaluate('() => __game.locked'):
        page.evaluate('() => document.exitPointerLock()')
        wait_state(page, 'paused')
        # The pause ignores presses for its first moment, by the game's clock: give a slow runner time.
        page.wait_for_timeout(2500)
        page.evaluate("() => { HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error('denied')); }")
        page.locator('#resume').click()
        wait_state(page, 'playing')
    page.evaluate("() => { HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error('denied')); }")
    box = page.locator('#world').bounding_box()
    x, y = box['x'] + box['width'] * .5, box['y'] + box['height'] * .5
    for left in (False, True):
        page.mouse.move(x, y)
        if left:
            page.mouse.down()
        page.mouse.down(button='right')
        page.wait_for_function("() => __game.hero.state === 'dash' && __game.hero.roll")
        if left:
            page.mouse.up()
        yaw = page.evaluate("() => __game.camera.yaw")
        page.mouse.move(x + box['width'] * .15, y)
        page.mouse.up(button='right')
        page.wait_for_function("() => __game.hero.dashCooldown === 0")
        assert abs(page.evaluate("() => __game.camera.yaw") - yaw) < .01


def check_sprint(browser, url, out):
    page = open_page(browser, url + '?level=meadow&step=grass&seed=7')
    sprint_keys(page)
    right_rolls(page)
    done(page, 'sprint and right click')


def check_keys(browser, url, out):
    """Whole slice by keyboard alone, with one fall; Play again."""
    page = open_page(browser, url + '?level=meadow&step=grass&seed=7')
    player = Player(page, 'keys', out)
    facts = player.play(die=True)
    assert facts['stats']['deaths'] >= 1, 'the fall did not count'
    assert page.locator('#again').evaluate('el => el === document.activeElement')
    page.keyboard.press('Enter')
    page.wait_for_function("window.__game.state === 'playing' && window.__game.step === 'grass' && window.__game.cards.length === 0", timeout=3000)
    # Reach the result again from the last step to exercise its other button.
    page.goto(url + '?level=meadow&step=end&seed=7')
    wait_state(page, 'result', timeout=40000)
    page.wait_for_timeout(1000)
    page.keyboard.press('ArrowDown')
    assert page.locator('#result-menu').evaluate('el => el === document.activeElement')
    page.keyboard.press('Enter')
    wait_state(page, 'menu', timeout=3000)
    done(page, 'keys', **facts)


def check_pad(browser, url, out):
    page = open_page(browser, url + '?level=meadow&step=grass&seed=11', pad=True)
    page.evaluate('() => { __pad.connected = true; }')
    player = Player(page, 'pad', out)
    page.wait_for_timeout(400)
    facts = player.play()
    done(page, 'pad', **facts)


def check_touch(browser, url, out):
    page = open_page(browser, url + '?level=meadow&step=grass&seed=5', size=(390, 844), touch=True)
    player = Player(page, 'touch', out)
    touch_ring(page, player)
    facts = player.play()
    done(page, 'touch', **facts)


def check_camera(browser, url, out):
    """Mouse with and without pointer lock, Q and E, the right stick, a finger; a drag never strikes, a click does."""
    page = open_page(browser, url + '?level=meadow&step=grass')
    game = lambda: page.evaluate('() => window.__game')
    page.locator('#world').click()
    page.wait_for_timeout(600)
    assert game()['state'] == 'playing'
    locked, before = game()['locked'], game()['camera']['yaw']
    page.mouse.move(700, 400)
    page.mouse.move(900, 400, steps=8)
    page.wait_for_timeout(200)
    if locked:
        assert abs(game()['camera']['yaw'] - before) > .1, 'the locked mouse does not turn'
        page.mouse.click(900, 400, button='right')
        page.wait_for_function("() => __game.hero.state === 'dash' && __game.hero.roll")
        page.evaluate('() => document.exitPointerLock()')
        page.wait_for_function("window.__game.state === 'paused'", timeout=3000)
        page.evaluate("() => { HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error('denied')); }")
        page.wait_for_timeout(500)
        page.locator('#resume').click()
        page.wait_for_timeout(400)
    else:
        page.evaluate("() => { HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error('denied')); }")
    g = game()
    assert g['state'] == 'playing' and not g['locked'], 'denied lock must still play'
    swings = lambda: page.evaluate("() => window.__game.hero.state")
    page.mouse.move(700, 500)
    page.mouse.down()
    page.mouse.move(860, 500, steps=10)
    page.mouse.up()
    page.wait_for_timeout(50)
    assert abs(game()['camera']['yaw'] - g['camera']['yaw']) > .1, 'a drag does not turn'
    assert swings() != 'strike', 'a drag fired a strike'
    page.mouse.down()
    page.mouse.up()
    page.wait_for_function("window.__game.hero.state === 'strike'", timeout=1000)
    page.wait_for_timeout(600)
    yaw = game()['camera']['yaw']
    page.keyboard.down('KeyE')
    page.wait_for_timeout(300)
    page.keyboard.up('KeyE')
    assert abs(game()['camera']['yaw'] - yaw) > .2, 'E does not turn'
    done(page, 'camera mouse', pointerLockGranted=locked)

    page = open_page(browser, url + '?level=meadow&step=grass', pad=True)
    page.evaluate('() => { __pad.connected = true; __pad.buttons[0] = { pressed: false, value: 0 }; }')
    player = Player(page, 'pad')
    page.wait_for_timeout(300)
    yaw = player.game()['camera']['yaw']
    page.evaluate('() => { __pad.axes[2] = 1; }')
    page.wait_for_timeout(300)
    page.evaluate('() => { __pad.axes[2] = 0; __pad.axes[1] = -1; }')
    assert abs(player.game()['camera']['yaw'] - yaw) > .2, 'the right stick does not turn'
    page.wait_for_timeout(200)
    page.evaluate("() => { __pad.connected = false; const e = new Event('gamepaddisconnected'); e.gamepad = __pad; dispatchEvent(e); }")
    page.wait_for_timeout(200)
    assert player.game()['state'] == 'paused', 'a lost controller must pause'
    done(page, 'camera pad and lost controller')

    page = open_page(browser, url + '?level=meadow&step=grass', size=(390, 844), touch=True)
    player = Player(page, 'touch')
    yaw = player.game()['camera']['yaw']
    player.touch('touchStart', [(300, 400)])
    for i in range(8):
        player.touch('touchMove', [(300 - i * 14, 400)])
        page.wait_for_timeout(16)
    player.touch('touchEnd', [])
    page.wait_for_timeout(100)
    assert abs(player.game()['camera']['yaw'] - yaw) > .15, 'a finger does not turn'
    done(page, 'camera touch')


def check_focus(browser, url, out):
    """Blur, hidden tab, held keys across pause and cards."""
    page = open_page(browser, url + '?level=meadow&step=grass')
    game = lambda: page.evaluate('() => window.__game')
    page.keyboard.down('KeyW')
    page.wait_for_timeout(300)
    page.evaluate("() => dispatchEvent(new Event('blur'))")
    page.wait_for_timeout(100)
    assert game()['state'] == 'paused', 'blur must pause'
    tick = game()['tick']
    page.wait_for_timeout(600)
    assert game()['tick'] == tick, 'time runs while paused'
    assert page.locator('#paused button:visible').all_text_contents() == ['Resume', 'Settings', 'Main Menu']
    for name in ['resume', 'to-settings', 'to-menu']:
        assert page.locator('#' + name).evaluate('el => el === document.activeElement'), f'pause focus: {name}'
        page.keyboard.press('Tab')
    assert page.locator('#resume').evaluate('el => el === document.activeElement')
    page.keyboard.press('Shift+Tab')
    assert page.locator('#to-menu').evaluate('el => el === document.activeElement')
    page.keyboard.press('Escape')
    page.wait_for_timeout(500)
    g = game()
    assert g['state'] == 'playing', f'Escape did not resume play: {g["state"]}'
    assert g['tick'] - tick < 45, f'time was made up after the pause: {g["tick"] - tick} ticks'
    assert math.hypot(g['hero']['vx'], g['hero']['vz']) < .05, 'an old key still moves the hero'
    page.keyboard.up('KeyW')
    # A hidden tab: the page is told so, as the browser does it.
    page.evaluate("() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }")
    page.wait_for_timeout(100)
    assert game()['state'] == 'paused', 'a hidden tab must pause'
    done(page, 'focus and hidden tab')

    # Walk into the small chest with strike and jump held down.
    page = open_page(browser, url + '?seed=3&step=puzzle')
    player = Player(page, 'keys')
    end = time.time() + 90
    while time.time() < end:
        g = player.game()
        if g['state'] == 'choosing':
            break
        if not g['solved']:
            player.puzzle(g)
        else:
            page.keyboard.down('ShiftRight')
            page.keyboard.down('Space')
            page.keyboard.down('KeyJ')
            player.walk(g, [(0, 4.2), (0, -3)])
        page.wait_for_timeout(30)
    assert player.game()['state'] == 'choosing', 'the chest did not open'
    page.wait_for_timeout(1200)
    assert player.game()['state'] == 'choosing', 'a held key picked a card'
    page.keyboard.up('Space')
    page.keyboard.up('KeyJ')
    player.halt()
    page.keyboard.press('Space')
    page.wait_for_timeout(300)
    g = player.game()
    assert g['state'] == 'playing' and len(g['cards']) == 1, 'a fresh press must pick'
    assert g['hero']['air'] == 0, 'the press that picked a card also jumped'
    page.keyboard.down('KeyW')
    page.wait_for_function('() => __game.hero.haste === 1')
    page.keyboard.up('KeyW')
    page.keyboard.up('ShiftRight')
    done(page, 'held keys and cards')


def still_until_first_press(page, text='Click to begin'):
    """Sound locked: the opening waits for a press, its picture alive, and one line says how; no other hint, no skip."""
    tick = page.evaluate('() => __game.tick')
    page.wait_for_timeout(1500)
    g = page.evaluate('() => __game')
    assert g['tick'] == tick and g['waiting'] and g['sceneT'] == 0, f'the prologue ran before the first press: {g["tick"]} {g["sceneT"]}'
    assert page.locator('#begin').is_visible(), 'no line says how to begin'
    assert page.locator('#begin').inner_text() == text, page.locator('#begin').inner_text()
    assert not page.locator('#hint').is_visible(), 'a hint beside the begin line'
    assert not page.locator('#skip').is_visible(), 'Skip intro beside the begin line'


def play_prologue(page, out=None, how='keys'):
    """Play the five beats through real keyboard or touch input."""
    player = Player(page, how, out)
    if how == 'touch':
        page.touchscreen.tap(300, 200)
    else:
        page.keyboard.press('KeyW')
    expected = ['bridge', 'horde', 'colossus', 'king', 'fall']
    played = []
    deadline = time.monotonic() + 600
    while time.monotonic() < deadline:
        g = player.game()
        if g['state'] in ('water', 'shore'):
            player.halt()
            assert played == expected, played
            return g
        assert g['state'] == 'prologue', g['state']
        assert g['status'] != 'down', g
        assert g['cards'] == [], g['cards']
        if not played or played[-1] != g['step']:
            played.append(g['step'])
            player.shot('vigil-' + g['step'])
        if g['step'] == 'bridge':
            player.go(g, -g['hero']['x'], -1)
        elif g['step'] in ('horde', 'colossus', 'king'):
            player.fight(g)
        else:
            player.halt()
        page.wait_for_timeout(100)
    player.halt()
    raise AssertionError(f'prologue stalled: {played}, {player.game()}')


def check_ftue(browser, url, out):
    """Fresh storage, the whole shore scene, then Continue and walk."""
    page = open_page(browser, url, trace=True, states=('prologue',))
    still_until_first_press(page)
    page.keyboard.press('KeyW')
    page.wait_for_timeout(600)
    g = page.evaluate('() => __game')
    assert not g['waiting'] and g['sceneT'] > 0, 'a key did not begin the opening'
    assert not page.locator('#begin').is_visible(), 'the begin line stayed after the start'
    play_prologue(page, out)
    wait_state(page, 'shore')
    wait_state(page, 'menu')
    page.wait_for_timeout(1000)
    states = page.evaluate('() => __states')
    assert states == ['loading', 'prologue', 'water', 'shore', 'menu'], states
    assert page.evaluate('() => __waterVisible'), 'the water veil was never visible'
    assert page.evaluate("() => JSON.parse(localStorage.getItem('ruin-isle.save'))") == {'v': 1, 'ftue': 'seen'}
    page.reload()
    wait_state(page, 'menu')
    page.wait_for_function("__states.at(-1) === 'menu'")
    assert page.evaluate('() => __states') == ['loading', 'menu']
    assert page.locator('#menu [data-on]').inner_text() == 'Continue'
    # The menu takes presses 350 ms of game time after it opens; the meadow's first pictures after a reload can hold the
    # clock: let 30 pictures pass first.
    page.evaluate('() => new Promise(done => { let n = 0; const next = () => ++n > 30 ? done() : requestAnimationFrame(next); requestAnimationFrame(next); })')
    page.keyboard.press('Enter')
    wait_state(page, 'playing', timeout=3000)
    before = page.evaluate('() => __game.hero')
    assert before['z'] > 95, before
    page.keyboard.down('KeyW')
    page.wait_for_timeout(1000)
    page.keyboard.up('KeyW')
    after = page.evaluate('() => __game.hero')
    assert math.hypot(after['x'] - before['x'], after['z'] - before['z']) > .5, 'the hero did not walk'
    done(page, 'ftue', states=states)


def begins_on(page, press, what):
    press()
    page.wait_for_timeout(700)
    g = page.evaluate('() => __game')
    assert not g['waiting'] and g['sceneT'] > 0, f'{what} did not begin the opening'
    assert not page.locator('#begin').is_visible(), f'the begin line stayed after {what}'


def check_begin(browser, url, out):
    """A first launch with sound locked waits for any press, with one line by device; with sound free it begins alone."""
    page = open_page(browser, url, states=('prologue',))
    still_until_first_press(page, 'Click to begin')
    if out:
        page.screenshot(path=str(out / 'begin-pc.png'))
    # A minute of waiting: the eye drifts toward the temple and comes to rest within 3 m, the two heroes still near.
    # (AUDIO_LOCK unlocks only on a trusted press, so reading the game here does not start the sound.)
    first = page.evaluate('() => __game')
    page.wait_for_timeout(60000)
    last = page.evaluate('() => __game')
    a, b = first['camera'], last['camera']
    moved = math.dist((a['x'], a['y'], a['z']), (b['x'], b['y'], b['z']))
    near = math.dist((b['x'], b['z']), (last['hero']['x'], last['hero']['z']))
    assert last['waiting'] and moved <= 3.05, f'the waiting eye went {moved:.2f} m'
    assert near < 25, f'the waiting eye stands {near:.1f} m from the Keeper'
    if out:
        page.screenshot(path=str(out / 'begin-pc-60s.png'))
    begins_on(page, lambda: page.locator('#begin').click(), 'a click on the line')
    page.context.close()
    for size, name in (((390, 844), 'phone'), ((844, 390), 'phone-wide')):
        page = open_page(browser, url, size=size, touch=True, states=('prologue',))
        still_until_first_press(page, 'Tap to begin')
        if out:
            page.screenshot(path=str(out / f'begin-{name}.png'))
        begins_on(page, lambda: page.touchscreen.tap(size[0] / 2, size[1] / 3), 'a tap')
        page.context.close()
    # A pad: once it is in use the line names its button, and any button begins.
    page = open_page(browser, url, pad=True, states=('prologue',))
    page.evaluate('() => { __pad.connected = true; window.dispatchEvent(new Event("gamepadconnected")); }')
    page.wait_for_timeout(500)
    text = page.locator('#begin').inner_text()
    assert text == 'Press A to begin', text
    def press_pad():
        page.evaluate('() => { __pad.buttons[0].pressed = true; __pad.buttons[0].value = 1; }')
        page.wait_for_timeout(200)
        page.evaluate('() => { __pad.buttons[0].pressed = false; __pad.buttons[0].value = 0; }')
    begins_on(page, press_pad, 'a pad button')
    page.context.close()
    # Sound free: no line, the opening begins by itself about .6 s after loading, with sound running.
    page = open_page(browser, url, states=('prologue',), sound_free=True)
    page.wait_for_timeout(1500)
    g = page.evaluate('() => __game')
    assert not g['waiting'] and g['sceneT'] > 0 and g['sound'] == 'running', f'sound free, the opening did not begin: {g["waiting"]} {g["sceneT"]} {g["sound"]}'
    assert not page.locator('#begin').is_visible(), 'a begin line with sound free'
    done(page, 'begin', pad=text, drift=round(moved, 2))


def check_skip(browser, url, out):
    """Hold Enter one second in the prologue: water, then the menu. On the shore a single press ends the scene."""
    page = open_page(browser, url, trace=True, states=('prologue',))
    page.mouse.click(700, 400)                  # the first press begins the opening; its skip pill shows then
    page.wait_for_timeout(400)
    assert page.locator('#skip').is_visible(), 'no skip pill in the prologue'
    assert page.locator('#skip-text').inner_text() == 'Skip intro', page.locator('#skip-text').inner_text()
    page.keyboard.down('Enter')
    page.wait_for_timeout(500)
    assert page.evaluate('() => __game.state') == 'prologue', 'half a hold skipped the intro'
    # The hold counts game time, which runs slower than the wall clock on a slow machine: hold until it ends.
    wait_state(page, 'water', 'menu', timeout=30000)
    page.keyboard.up('Enter')
    wait_state(page, 'menu')
    page.wait_for_timeout(300)                          # the trace samples every 50 ms
    states = page.evaluate('() => __states')
    assert states == ['loading', 'prologue', 'water', 'menu'], states
    assert page.evaluate("() => JSON.parse(localStorage.getItem('ruin-isle.save')).ftue") == 'seen'
    page.reload()
    wait_state(page, 'menu')
    assert not page.problems, f'skip: console {page.problems[:5]}'
    page.context.close()
    # The King can be skipped with the same hold.
    page = open_page(browser, url + '?level=vigil&step=king&seed=7', states=('prologue',))
    page.keyboard.down('Enter')
    wait_state(page, 'water', 'menu', timeout=30000)
    page.keyboard.up('Enter')
    wait_state(page, 'menu')
    assert not page.problems, f'king skip: console {page.problems[:5]}'
    page.context.close()
    # The last beat of the prologue leads to the shore; any key ends its scene.
    page = open_page(browser, url + '?level=vigil&step=fall&seed=7', states=('prologue',))
    page.keyboard.press('KeyW')                         # the first press: the still opening starts
    wait_state(page, 'shore', timeout=60000)
    assert page.locator('#skip-text').inner_text() == 'Skip', page.locator('#skip-text').inner_text()
    page.wait_for_timeout(500)
    page.keyboard.press('Space')
    wait_state(page, 'menu', timeout=1000)
    done(page, 'skip')


def check_second(browser, url, out):
    """Returning player, confirmation, saved settings and credits."""
    page = open_page(browser, url, second=True, trace=True, states=('menu',))
    states = page.evaluate('() => __states')
    assert states == ['loading', 'menu'], states
    page.get_by_role('button', name='New Game', exact=True).click()
    wait_state(page, 'confirm', timeout=3000)
    # The safe answer has the focus: Enter must not wipe a save by accident.
    assert page.locator('#confirm-no').evaluate('el => el === document.activeElement')
    page.wait_for_timeout(500)
    page.keyboard.press('Escape')
    wait_state(page, 'menu', timeout=3000)
    page.wait_for_timeout(500)
    page.get_by_role('button', name='Settings', exact=True).click()
    wait_state(page, 'settings', timeout=3000)
    music = page.locator('#settings input[name=music]')
    assert float(music.input_value()) == .8
    music.focus()
    page.keyboard.press('ArrowLeft')
    page.keyboard.press('ArrowLeft')
    assert float(music.input_value()) == .6
    page.wait_for_timeout(500)
    page.locator('#settings .back').click()
    wait_state(page, 'menu', timeout=3000)
    # Back gives the focus to the button that opened the panel.
    assert page.locator('#menu [data-choice="settings"]').evaluate('el => el === document.activeElement')
    page.reload()
    wait_state(page, 'menu')
    page.wait_for_timeout(1000)
    page.get_by_role('button', name='Settings', exact=True).click()
    wait_state(page, 'settings', timeout=3000)
    assert float(music.input_value()) == .6, 'music setting was not saved'
    page.wait_for_timeout(500)
    page.locator('#settings .back').click()
    wait_state(page, 'menu', timeout=3000)
    page.wait_for_timeout(500)
    page.get_by_role('button', name='Credits', exact=True).click()
    wait_state(page, 'credits', timeout=3000)
    page.wait_for_timeout(500)
    page.locator('#credits .back').click()
    wait_state(page, 'menu', timeout=3000)
    done(page, 'second', states=states, music=.6)


def check_menu(browser, url, out):
    page = open_page(browser, url, second=True, pad=True, states=('menu',))
    mark = page.locator('#menu [data-on]')
    assert page.locator('#menu button').all_text_contents() == ['Continue', 'New Game', 'Settings', 'Credits']
    assert mark.inner_text() == 'Continue'
    for name in ['New Game', 'Settings', 'Credits', 'Continue']:
        page.keyboard.press('ArrowDown')
        assert mark.inner_text() == name, f'expected the mark on {name}'
    page.evaluate('() => { __pad.connected = true; }')
    page.wait_for_timeout(400)
    player = Player(page, 'pad')
    for name in ['New Game', 'Settings']:
        player.press('down')
        assert mark.inner_text() == name, f'pad: expected the mark on {name}'
    player.press('confirm')
    wait_state(page, 'settings', timeout=3000)
    done(page, 'menu keys and pad')

    for size in [(390, 844), (844, 390)]:
        page = open_page(browser, url, second=True, states=('menu',), size=size, touch=True)
        buttons = page.locator('#menu button')
        assert buttons.count() == 4
        for button in buttons.all():
            box = button.bounding_box()
            assert box and box['height'] >= 44 and box['x'] >= 0 and box['y'] >= 0 \
                and box['x'] + box['width'] <= size[0] and box['y'] + box['height'] <= size[1], (size, button.inner_text(), box)
        if out:
            page.screenshot(path=str(out / f'menu-{size[0]}x{size[1]}.png'))
        page.get_by_role('button', name='Continue', exact=True).tap()
        wait_state(page, 'playing', timeout=3000)
        done(page, f'menu touch {size[0]}x{size[1]}')


OLD_SAVE = {'v': 1, 'ftue': 'seen', 'checkpoint': {
    'v': 1, 'level': 'meadow', 'seed': 7, 'step': 'puzzle', 'cards': [],
    'solved': False, 'chests': {'small': 'shut', 'big': 'hidden'},
}}
ISLE_KEY = 'ruin-isle.isle-trial'


def on_isle(page, timeout=20000):
    """An old meadow save's player: the menu, Continue, the isle's shore; Flick found there writes the isle's save."""
    page.keyboard.press('Enter')
    wait_state(page, 'playing', timeout=5000)
    page.wait_for_function(f"() => !!JSON.parse(localStorage.getItem('{ISLE_KEY}') || '{{}}').game", timeout=timeout)


def check_pause(browser, url, out):
    page = open_page(browser, url, saved=OLD_SAVE, states=('menu',))
    on_isle(page)
    player = Player(page)
    before = player.game()
    page.keyboard.press('Escape')
    wait_state(page, 'paused', timeout=3000)
    page.wait_for_timeout(500)
    page.locator('#to-settings').click()
    wait_state(page, 'settings', timeout=3000)
    page.wait_for_timeout(500)
    page.keyboard.press('Escape')
    wait_state(page, 'paused', timeout=3000)
    page.wait_for_timeout(500)
    assert player.game()['state'] == 'paused'
    # The isle's pause holds the map, the Book of Falls and New Game; no main menu (a reload goes back: check_reloads).
    assert page.locator('#paused button:visible').all_text_contents() == ['Resume', 'Settings', 'Map', 'Book of Falls', 'New Game']
    page.get_by_role('button', name='Resume', exact=True).click()
    wait_state(page, 'playing', timeout=5000)
    after = player.game()
    assert after['step'] == before['step'], (before['step'], after['step'])
    done(page, 'pause', step=after['step'])


def check_reloads(browser, url, out):
    """A plain reload goes back to where the game was: the prologue, the shore, the isle where it saved."""
    # (a) In the prologue of a New Game (the first launch was seen): the night starts again, not the menu.
    page = open_page(browser, url, second=True, states=('menu',))
    page.wait_for_timeout(500)
    page.get_by_role('button', name='New Game', exact=True).click()
    wait_state(page, 'confirm', timeout=3000)
    page.wait_for_timeout(500)
    page.get_by_role('button', name='Start a new game', exact=True).click()
    wait_state(page, 'prologue')
    page.keyboard.down('KeyW')
    page.wait_for_function("__game.step === 'horde'", timeout=90000)
    page.keyboard.up('KeyW')
    assert page.evaluate("sessionStorage.getItem('ruin-isle.resume')") == 'temple'
    page.reload()
    wait_state(page, 'prologue', 'menu')
    assert page.evaluate('() => [__game.state, __game.step]') == ['prologue', 'bridge']
    page.context.close()
    page = open_page(browser, url, states=('prologue',))
    # (b) On the shore: the whole night by keyboard, then a reload while the shore scene plays.
    play_prologue(page, out)
    wait_state(page, 'shore', timeout=60000)
    page.reload()
    wait_state(page, 'shore', 'menu', timeout=60000)
    assert page.evaluate('() => __game.state') == 'shore', f"reload on the shore opened {page.evaluate('() => __game.state')}"
    page.context.close()
    # An old tab has the resume word of the earlier build, even when its first launch was seen.
    page = open_page(browser, url, second=True, resume='temple', states=('prologue',))
    assert page.evaluate('() => __game.step') == 'bridge'
    page.context.close()
    # (c) On the isle after its save: back where it saved.
    page = open_page(browser, url, saved=OLD_SAVE, states=('menu',))
    on_isle(page)
    step = page.evaluate('() => __game.step')
    page.reload()
    wait_state(page, 'playing', 'menu')
    g = page.evaluate('() => [__game.state, __game.step]')
    assert g == ['playing', step], f'reload on the isle opened {g}'
    done(page, 'reloads')


def check_lost(browser, url, out):
    page = open_page(browser, url, saved=OLD_SAVE, states=('menu',))
    on_isle(page)
    step = page.evaluate('() => __game.step')
    navigations = []
    page.on('framenavigated', lambda frame: navigations.append(frame.url) if frame == page.main_frame else None)
    page.evaluate("""() => {
      const gl = document.querySelector('#world').getContext('webgl2');
      gl.getExtension('WEBGL_lose_context').loseContext();
    }""")
    page.wait_for_function("() => performance.getEntriesByType('navigation')[0]?.type === 'reload'", timeout=40000)
    page.wait_for_function(f"window.__game?.state === 'playing' && __game.step === '{step}'", timeout=45000)
    assert len(navigations) == 1, navigations
    page.wait_for_timeout(1000)
    page.problems = [problem for problem in page.problems if 'WebGL: CONTEXT_LOST_WEBGL' not in problem]
    done(page, 'lost', state=page.evaluate('() => __game.state'), step=step, reloads=len(navigations))


POWER_PRESS = {
    # A real press of the power on each device: the F key, RB (standard button 5), the Dawn thumb.
    'keys': lambda page: page.keyboard.press('KeyF'),
    'pad': lambda page: page.evaluate('() => { __pad.buttons[5] = { pressed: true, value: 1 }; }'),
    'touch': None,
}
POWER_CAP = {'keys': 'F', 'pad': 'RB'}


def check_power(browser, url, out):
    """The Dawn on three devices, in the lab page of the vigil: a debug link that never writes saves or metrics.

    The thumb (touch) or key cap (keys F, pad RB) stays hidden until the Dawn is full, and an early press is forgotten.
    Then the lab fills the Dawn (__lab.fillDawn, as the third wave does), the power shows, one real press of the device
    lets the Dawn go: the hero's blow is `dawn`, a `power` event names it, the charge is spent and the power hides."""
    built = subprocess.run(['node', 'build.mjs', '--lab'], cwd=HERE, capture_output=True, text=True, timeout=180)
    assert built.returncode == 0, f'lab build failed: {(built.stderr or built.stdout)[-400:]}'
    sys.path.insert(0, str(HERE / 'tools'))
    from site_server import site
    from http.server import ThreadingHTTPServer
    ThreadingHTTPServer.handle_error = lambda *_: None      # a page closed mid-download is no fault of the game

    with site(HERE / 'dist-lab') as lab:
        for how in ('keys', 'pad', 'touch'):
            start = time.monotonic()
            touch = how == 'touch'
            page = open_page(browser, lab + '?lab=1&level=vigil&seed=7', size=(390, 844) if touch else (1280, 800),
                             touch=touch, pad=how == 'pad', states=('playing', 'prologue'))
            advance = lambda n=1: page.evaluate('n => __lab.advance(n)', n)
            state = lambda path: page.evaluate('p => __lab.state(p)', path)
            if how == 'pad':
                page.evaluate('() => { __pad.connected = true; }')
            advance(0)                      # the HUD takes the device's look in the game's frame
            assert state('level') == 'vigil' and state('hero').get('keeper') is not None, f'{how}: the vigil is no place of the Keeper'
            # The Dawn's sign (src/app/fires.js): with keys or a pad the fourth fire with its key cap, on touch the Dawn's own
            # thumb, always there while he owns it, dim (class empty) until full.
            button = page.locator('#power')
            fire = page.locator('#fires')
            def full_shown():
                if touch:
                    return page.evaluate("() => { const b = document.getElementById('power'); return !b.hidden && !b.inert && !b.classList.contains('empty'); }")
                return fire.is_visible() and fire.get_attribute('data-dawn') == 'full'
            assert not full_shown(), f'{how}: the sign shows a full Dawn before it is full'

            # An early press is forgotten: no Dawn now, and none later.
            press_power(page, how)
            advance(2)
            release_power(page, how)
            advance(28)
            assert state('hero.move.name') != 'dawn', f'{how}: an early press let the Dawn go'
            assert state('buttons.power') is False, f'{how}: the power stayed pressed'
            assert not full_shown(), f'{how}: an early press filled the sign'

            # Full: the power shows in the device's own look.
            assert page.evaluate('() => __lab.fillDawn()') == 1, f'{how}: the lab could not fill the Dawn'
            advance(1)
            assert state('hero.keeper') and state('story.charge') == 1, f'{how}: the Dawn is not full'
            assert full_shown(), f'{how}: the full Dawn does not show on its sign'
            if touch:
                box = button.bounding_box()
                assert box and box['width'] >= 44 and box['height'] >= 44, f'touch: the Dawn thumb is too small: {box}'
                seen = 'thumb'
            else:
                cap = page.locator(f'#fires .fire[data-fire="dawn"] kbd[data-for="{how}"]')
                other = page.locator(f'#fires .fire[data-fire="dawn"] kbd[data-for="{"pad" if how == "keys" else "keys"}"]')
                assert cap.is_visible() and cap.inner_text().strip() == POWER_CAP[how], f'{how}: the power shows no {POWER_CAP[how]}'
                assert not other.is_visible(), f'{how}: the power shows the other device\'s key'
                seen = f'cap {POWER_CAP[how]}'
            if out:
                page.screenshot(path=str(out / f'{how}-power-full.png'))

            # One real press lets the Dawn go.
            since = page.evaluate('() => __lab.eventId()')
            press_power(page, how)
            moves, events = set(), []
            for tick in range(90):
                advance(1)
                if tick == 2:
                    release_power(page, how)
                move = state('hero.move.name') if state('hero.state') == 'strike' else None
                moves.add(move)
                events = page.evaluate('s => __lab.events(500, s)', since)
                if any(e['type'] == 'power' and e.get('name') == 'dawn' for e in events):
                    break
            swing = [e for e in events if e['type'] == 'swing' and e.get('move') == 'dawn']
            assert 'dawn' in moves, f'{how}: the press did not start the Dawn (moves {sorted(map(str, moves))})'
            assert swing and any(e['type'] == 'power' and e.get('name') == 'dawn' for e in events), \
                f'{how}: the Dawn struck no light: {[e["type"] for e in events][:12]}'
            # The light spends the whole Dawn when it breaks out; what it burns gives none back.
            spent = state('story.charge')
            assert spent == 0, f'{how}: the Dawn left charge {spent} when it struck'
            advance(1)
            assert not full_shown(), f'{how}: the sign still shows a full Dawn after it'
            done(page, f'power {how}', seconds=round(time.monotonic() - start, 1),
                 note=f'early press forgotten; full Dawn shows the {seen}; one press gave the Dawn, charge 0, sign empty again')


def release_power(page, how):
    if how == 'pad':
        page.evaluate('() => { __pad.buttons[5] = { pressed: false, value: 0 }; }')


def press_power(page, how):
    if how != 'touch':
        return POWER_PRESS[how](page)
    box = page.locator('#power').bounding_box()
    if box is None:
        return None                 # a hidden thumb cannot be pressed
    cdp = page.context.new_cdp_session(page)
    point = [{'x': box['x'] + box['width'] / 2, 'y': box['y'] + box['height'] / 2, 'id': 3}]
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': point})
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    return None

MOVES_CAP = {'keys': 'J', 'pad': 'X'}
SPEAR_ROWS = ['thrusts', 'throw', 'volley', 'storm', 'lunge', 'dive', 'whirl']


def check_moves(browser, url, out):
    """The Moves page of the pause, in the lab page of the vigil (a debug link: no saves, no metrics).

    Keys: Esc pauses, M opens the Moves, M closes them; a pad: Start, Y, Start; touch: the pause thumb, the Moves entry,
    Back. Each time: ten rows, in one screen without scrolling, the press drawn in the device's own look (J, X, the
    thumb's icon). The lab takes the spear (__lab.takePower, as the Hollow King does): exactly its four rows turn grey."""
    lab_site = lab_build()
    with lab_site as lab:
        for how, size in (('keys', (1280, 720)), ('pad', (1280, 720)), ('touch', (390, 844)), ('touch', (844, 390))):
            touch = how == 'touch'
            name = f'{how} {size[0]}x{size[1]}'
            page = open_page(browser, lab + '?lab=1&level=vigil&seed=7', size=size, touch=touch, pad=how == 'pad', states=('playing', 'prologue'))
            advance = lambda n=1: page.evaluate('n => __lab.advance(n)', n)
            state = lambda: page.evaluate('() => __game.state')
            pad = lambda button, down: page.evaluate('([b, d]) => { __pad.buttons[b] = { pressed: d, value: d ? 1 : 0 }; }', [button, down])
            def press_pad(button):
                pad(button, True)
                advance(1)
                pad(button, False)
                advance(1)
            if how == 'pad':
                page.evaluate('() => { __pad.connected = true; }')
            advance(1)

            def pause():
                if how == 'keys':
                    page.keyboard.press('Escape')
                elif how == 'pad':
                    press_pad(9)
                else:
                    page.locator('#pause').tap()
                advance(1)
                assert state() == 'paused', f'{name}: no pause ({state()})'
                device = page.evaluate('() => document.body.dataset.device')
                assert device == how, f'{name}: the device is {device}'
                page.evaluate('() => __lab.menuWait()')
                entry = page.locator('#to-moves')
                assert entry.is_visible(), f'{name}: no Moves in the pause'
                if not touch:
                    cap = entry.locator(f'kbd[data-for="{how}"]')
                    assert cap.is_visible() and cap.inner_text() == ('M' if how == 'keys' else 'Y'), f'{name}: the entry shows no key'

            def open_moves():
                if how == 'keys':
                    page.keyboard.press('KeyM')
                elif how == 'pad':
                    press_pad(3)
                else:
                    page.locator('#to-moves').tap()
                advance(1)
                assert state() == 'moves', f'{name}: the Moves did not open ({state()})'
                page.evaluate('() => __lab.menuWait()')
                rows = page.evaluate("""() => [...document.querySelectorAll('#moves-list li[data-move]')].map(li => {
                  const r = li.getBoundingClientRect();
                  return { id: li.dataset.move, taken: li.classList.contains('taken'), box: [r.left, r.top, r.right, r.bottom],
                    caps: [...li.querySelectorAll('kbd')].map(k => k.textContent), signs: li.querySelectorAll('.sign').length };
                })""")
                assert len(rows) == 20, f'{name}: {len(rows)} rows'
                for row in rows:
                    x0, y0, x1, y1 = row['box']
                    assert x0 >= 0 and y0 >= 0 and x1 <= size[0] + .5 and y1 <= size[1] + .5, f'{name}: {row["id"]} off the screen {row["box"]}'
                    if touch:
                        assert not row['caps'] and row['signs'], f'{name}: {row["id"]} shows keys on touch'
                    elif row['id'] != 'dawn':
                        assert MOVES_CAP[how] in row['caps'] or row['id'] in ('sweep', 'lunge', 'rise', 'whirl', 'ram', 'upswing'), f'{name}: {row["id"]} caps {row["caps"]}'
                back = page.locator('#moves .back').bounding_box()
                assert back and back['y'] + back['height'] <= size[1], f'{name}: Back off the screen {back}'
                scroll = page.evaluate("() => { const m = document.getElementById('moves'); return m.scrollHeight - m.clientHeight; }")
                assert scroll <= 1, f'{name}: the page scrolls by {scroll}px'
                loaded = page.evaluate("""() => new Promise(done => { const i = new Image(); i.onload = () => done(i.naturalWidth); i.onerror = () => done(0);
                  i.src = getComputedStyle(document.getElementById('moves-list')).getPropertyValue('--sprite').trim().slice(5, -2); })""")
                assert loaded > 0, f'{name}: the poses did not load'
                return rows

            def close_moves():
                if how == 'keys':
                    page.keyboard.press('KeyM')
                elif how == 'pad':
                    press_pad(9)
                else:
                    page.locator('#moves .back').tap()
                advance(1)
                assert state() == 'paused', f'{name}: the Moves did not close to the pause ({state()})'
                page.evaluate('() => __lab.menuWait()')

            pause()
            rows = open_moves()
            assert not any(r['taken'] for r in rows), f'{name}: a row is grey with every power'
            if out:
                page.screenshot(path=str(out / f'moves-{how}-{size[0]}x{size[1]}.png'))
            close_moves()
            assert page.evaluate("() => __lab.takePower('spear')") == ['spear']
            rows = open_moves()
            grey = [r['id'] for r in rows if r['taken']]
            assert grey == SPEAR_ROWS, f'{name}: without the spear grey rows {grey}'
            if out:
                page.screenshot(path=str(out / f'moves-{how}-{size[0]}x{size[1]}-taken.png'))
            close_moves()
            done(page, f'moves {name}', rows=len(rows), grey=grey)


def lab_build():
    built = subprocess.run(['node', 'build.mjs', '--lab'], cwd=HERE, capture_output=True, text=True, timeout=180)
    assert built.returncode == 0, f'lab build failed: {(built.stderr or built.stdout)[-400:]}'
    sys.path.insert(0, str(HERE / 'tools'))
    from site_server import site
    from http.server import ThreadingHTTPServer
    ThreadingHTTPServer.handle_error = lambda *_: None      # a page closed mid-download is no fault of the game
    return site(HERE / 'dist-lab')



def check_vigil(browser, url, out):
    start = time.monotonic()
    page = open_page(browser, url + '?level=vigil&seed=7', states=('prologue',))
    play_prologue(page, out)
    wait_state(page, 'shore')
    wait_state(page, 'menu')
    done(page, 'vigil', seconds=round(time.monotonic() - start, 1))


def played_links(page, states=('prologue', 'shore', 'playing', 'result')):
    """The programs that stopped a picture of play: first used in play (not behind the loading picture or the water,
    which covers the loading of the next place) before the card had finished them, wherever they were linked. A late
    file readied in parallel stops none."""
    return [l for l in page.evaluate('() => __links') if (l.get('use') or {}).get('state') in states and l.get('stall')]


def link_line(l):
    u = l.get('use') or {}
    return f"{l['type']} {l['name'] or '-'} linked at {l.get('step')} {l.get('state')} tick {l.get('tick')}, " \
           f"used at {u.get('step')} {u.get('state')} tick {u.get('tick')} {u.get('foe') or ''} " \
           f"(link {round(l.get('link', 0))} ms, use {round(l['wait'])} ms; {', '.join(l['uniforms'][:6])})"


def check_shaders(browser, url, out):
    """The whole vigil, then the meadow, by keys: no shader program is linked after the loading picture."""
    start = time.monotonic()
    page = open_page(browser, url + '?level=vigil&seed=7', size=(1440, 810), states=('prologue',), init=LINKS)
    loaded = len(page.evaluate('() => __links'))
    play_prologue(page, out)
    wait_state(page, 'shore')
    wait_state(page, 'menu', timeout=120000)
    late = played_links(page)
    assert not late, f'{len(late)} programs stopped play of the vigil: ' + '; '.join(map(link_line, late[:8]))
    assert not page.problems, f'shaders vigil: console {page.problems[:5]}'
    page.context.close()
    # The old meadow by name: a bare step opens HOME, the isle, whose court ends at the spear (no big chest to walk to).
    page = open_page(browser, url + '?level=meadow&step=grass&seed=7', size=(1440, 810), init=LINKS)
    meadow = len(page.evaluate('() => __links'))
    Player(page, 'keys').play(limit=300)
    late = played_links(page)
    assert not late, f'{len(late)} programs stopped play of the meadow: ' + '; '.join(map(link_line, late[:8]))
    done(page, 'shaders', vigil=loaded, meadow=meadow, seconds=round(time.monotonic() - start, 1))


def check_streams(browser, url, out):
    """The full pictures that come in during play: from the meadow to the Hearth's square and back, each given ten seconds,
    then over the bridge into the temple.
    No console error, and no picture waits for the card to make a shader."""
    with lab_build() as lab:
        page = open_page(browser, lab + '?lab=1&level=isle&seed=7', size=(1280, 720), states=('playing', 'menu', 'shore'), init=LINKS)
        for _ in range(60):
            if page.evaluate('() => __game.state') not in ('water', 'shore'):
                break
            page.evaluate('() => __lab.advance(15, { draw: false })')
        if page.evaluate('() => __game.state') == 'menu':
            page.keyboard.press('Enter')
            page.evaluate('() => __lab.advance(5)')
        home = page.evaluate("() => ['x', 'z'].map(k => __lab.state('hero.' + k))")
        parts = []
        for x, z in ((0, -170), home):
            page.evaluate("([x, z]) => { __lab.live(false); __lab.stand({ at: { x, z }, face: { fx: 0, fz: -1 }, powers: ['spear'] }); __lab.live(true); }", [x, z])
            page.wait_for_timeout(10000)
            parts.append(page.evaluate("() => __lab.state('part')"))
            if out:
                page.screenshot(path=str(out / f'streams-{parts[-1]}.png'))
            assert not page.problems, f'errors in the {parts[-1]}: {page.problems[:5]}'
        assert parts == ['hearth', 'meadow'], f'the hero did not get there: {parts}'
        # Over the bridge into the temple, after a walk's time on the road to it.
        page.evaluate("() => { __lab.live(false); __lab.court('summit'); __lab.live(true); }")
        page.wait_for_timeout(15000)
        page.evaluate("() => __lab.drive('summitWalker')")
        page.wait_for_timeout(20000)
        level = page.evaluate("() => __lab.state('level')")
        assert level == 'summit', f'he did not cross to the temple: {level}'
        assert not page.problems, f'errors in the temple: {page.problems[:5]}'
        # (one that the card made within two pictures' time stops nothing a person sees)
        late = [l for l in played_links(page, states=('playing',)) if l['wait'] > 33]
        assert not late, f'{len(late)} programs stopped play: ' + '; '.join(map(link_line, late[:8]))
        made = page.evaluate("() => __links.filter(l => l.state === 'playing').length")
        assert made, 'nothing streamed in: no program was made in play'
        done(page, 'streams', made=made)


def check_hour(browser, url, out):
    """The whole isle played live in the page by the hour's bot (src/lab/hour.js), from its shore through the four fires
    and the temple to the free play after the credits: no console error, the tick never stands still for 15 s, and no
    picture of play waits for the card to make a shader. Told, not judged: every picture over 200 ms, by leg.
    HOUR_ORDER: the order of the last three fires (default forest,cave,shore)."""
    site = lab_build()
    with site as lab:
        page = open_page(browser, lab + '?lab=1&level=isle&seed=1', size=(1280, 720), states=('playing', 'menu', 'shore'), init=LINKS)
        for _ in range(60):
            if page.evaluate('() => __game.state') not in ('water', 'shore'):
                break
            page.evaluate('() => __lab.advance(15, { draw: false })')
        if page.evaluate('() => __game.state') == 'menu':
            page.keyboard.press('Enter')
            page.evaluate('() => __lab.advance(5)')
        page.evaluate("""() => { const w = window.__slow = []; let was = performance.now();
          const loop = now => { requestAnimationFrame(loop); const ms = now - was; was = now;
            if (ms > 200) w.push({ ms: Math.round(ms), leg: __lab.leg(), state: __game.state, step: __game.step, tick: __game.tick, scene: __game.scene }); };
          requestAnimationFrame(loop); }""")
        page.evaluate('name => __lab.drive(name)', 'hour:' + os.environ.get('HOUR_ORDER', 'forest,cave,shore'))
        page.evaluate('() => __lab.live(true)')
        began = time.monotonic()
        legs, last, still, over, shots, told = [], None, began, None, 0, 0
        while time.monotonic() - began < 75 * 60:
            page.wait_for_timeout(1000)
            now = page.evaluate("""() => ({ tick: __game.tick, state: __game.state, step: __game.step, leg: __lab.leg(), level: __lab.state('level'),
              status: __lab.state('status'), hero: ['x', 'y', 'z'].map(k => +__lab.state('hero.' + k).toFixed(1)), over: !!__lab.state('tale')?.over, downs: __lab.state('stats.deaths') })""")
            seconds = time.monotonic() - began
            if (now['tick'], now['state']) != last:
                last, still = (now['tick'], now['state']), time.monotonic()
            assert not page.problems, f'errors at {now}: {page.problems[:5]}'
            # A choice, a fall or a card waits for the player's key, as it would for a person.
            if now['state'] != 'playing' and time.monotonic() - still > 2:
                page.keyboard.press('Enter')
            assert time.monotonic() - still < 15, f'the game stood still for 15 s: {now}'
            if not legs or legs[-1][0] != now['leg']:
                legs.append((now['leg'], round(seconds)))
                print(f"  hour: {now['leg']} at {seconds / 60:.1f} min, {now}", flush=True)
            assert seconds - legs[-1][1] < 15 * 60, f'15 minutes on one leg: {now}, {page.evaluate("() => __lab.eyeWhy()")}'
            if out and seconds // 20 > shots:
                shots = seconds // 20
                (out / 'hour').mkdir(exist_ok=True)
                page.screenshot(path=str(out / 'hour' / f"{int(seconds):05d}-{now['leg']}-{now['step']}.jpg"), type='jpeg', quality=80)
            if now['over']:
                over = over or time.monotonic()
                if time.monotonic() - over > 20:
                    break
        slow = page.evaluate('() => __slow')
        # (a stop as long as the pictures told here as slow; shorter ones fall at a change of place, `streams` is stricter)
        late = [l for l in played_links(page, states=('playing',)) if l['wait'] > 200]
        for s in slow:
            print(f'  slow: {s}', flush=True)
        for l in late:
            print('  stopped: ' + link_line(l), flush=True)
        assert over, f'the game did not end in {round((time.monotonic() - began) / 60)} min: {now}, legs {legs}'
        assert not late, f'{len(late)} programs stopped play'
        done(page, 'hour', minutes=round((time.monotonic() - began) / 60, 1), legs=legs, slow=len(slow))


def check_vigil_touch(browser, url, out):
    start = time.monotonic()
    page = open_page(browser, url + '?level=vigil&seed=7', size=(390, 844), touch=True, states=('prologue',))
    play_prologue(page, out, how='touch')
    wait_state(page, 'shore')
    wait_state(page, 'menu')
    done(page, 'vigil_touch', seconds=round(time.monotonic() - start, 1))


def check_glide(browser, url, out):
    """The first flight, the hour's greatest moment, in the isle's lab page: from the bowl on the crag's top Tavi leaps,
    the cloak opens, he glides to the Hearth and lands. It passes when no page error came on the way (a body that throws
    its shadow wrongly fails every shadow pass, as one did in the glide alone), Tavi and his cloak throw a shadow while
    he flies, and he stands on the Hearth's land."""
    built = subprocess.run(['node', 'build.mjs', '--lab'], cwd=HERE, capture_output=True, text=True, timeout=180)
    assert built.returncode == 0, f'lab build failed: {(built.stderr or built.stdout)[-400:]}'
    sys.path.insert(0, str(HERE / 'tools'))
    from site_server import site
    with site(HERE / 'dist-lab') as lab:
        def at_bowl():
            page = open_page(browser, lab + '?lab=1&level=isle&seed=7', size=(1280, 720), states=('playing', 'menu', 'shore'))
            for _ in range(60):
                if page.evaluate('() => __game.state') not in ('water', 'shore'):
                    break
                page.evaluate('() => __lab.advance(15, { draw: false })')
            if page.evaluate('() => __game.state') == 'menu':
                page.keyboard.press('Enter')
                page.evaluate('() => __lab.advance(5)')
            page.evaluate("() => __lab.court('flight')")
            # Its lighter shadow bodies come from a worker: they are there a second after the place shows.
            page.evaluate('() => __lab.advance(60)')
            page.wait_for_timeout(2500)
            return page

        page = at_bowl()
        # The lab's glider flies as a player does: the leap, the cloak held open, steering for the square, letting go
        # over it. Between its steps a picture is drawn, and what the shadow pass drew then is kept.
        opened, shadows, landed = False, set(), None
        for _ in range(120):
            page.evaluate("() => __lab.bot('glider', null, 20)")
            hero = page.evaluate("() => __lab.state('hero')")
            opened = opened or hero.get('cloak', 0) > 0
            if hero.get('cloak', 0) > 0:
                for path in page.evaluate("() => __lab.draws().filter(d => d.pass === 'shadow' && d.triangles > 0).map(d => d.path)"):
                    shadows.add(path)
            if opened and not hero.get('air'):
                landed = hero if page.evaluate("() => __lab.state('part')") == 'hearth' else None
                break
        assert opened, 'the cloak never opened'
        body = [p for p in shadows if 'Armature' in p]
        assert body, f'Tavi threw no shadow while he glided: {sorted(shadows)[:8]}'
        # Both through their lighter twins (src/view/shadows.js), apart: the body's and the cloak's.
        twins = {p.split('<')[0] for p in body if p.split('<')[0].endswith(' shadow')}
        assert any(t.startswith('Cape') for t in twins), f'his cloak threw no shadow of its own twin: {sorted(body)[:8]}'
        assert any(not t.startswith('Cape') for t in twins), f'his body threw no shadow of its own twin: {sorted(body)[:8]}'
        assert landed, 'he did not land on the Hearth in 40 s'
        # As a player with keys: forward and right held 5 s in the glide bend the flight, they do not circle it (the
        # eye follows a flier slowly, so the held keys keep their way).
        first = page
        page = at_bowl()
        for _ in range(120):
            page.evaluate("() => __lab.bot('glider', null, 10)")
            if page.evaluate("() => __lab.state('hero')").get('cloak', 0) > 0:
                break
        hero = page.evaluate("() => __lab.state('hero')")
        assert hero.get('cloak', 0) > 0, 'the cloak never opened for the keys'
        heading, turned = math.atan2(hero['fx'], hero['fz']), 0.0
        # The cloak stays open while jump is held: Space with the keys, as a player holds it.
        page.keyboard.down(' ')
        page.keyboard.down('w')
        page.keyboard.down('d')
        steps = 0
        try:
            for _ in range(10):
                page.evaluate('() => __lab.advance(30)')
                hero = page.evaluate("() => __lab.state('hero')")
                if not hero.get('cloak'):
                    break
                now = math.atan2(hero['fx'], hero['fz'])
                turned += math.atan2(math.sin(now - heading), math.cos(now - heading))
                heading = now
                steps += 1
        finally:
            page.keyboard.up('d')
            page.keyboard.up('w')
            page.keyboard.up(' ')
        assert steps >= 8, f'the glide with keys ended after {steps / 2} s'
        turned = round(abs(math.degrees(turned)))
        assert 15 < turned < 180, f'held W and D turned the glide {turned} degrees in 5 s (a bend is about 90)'
        first.close()
        done(page, 'glide', landed=[round(landed['x'], 1), round(landed['z'], 1)], twins=sorted(twins), keys_turned=turned)


def check_ground(browser, url, out):
    """No walk on air and no walk through stone: under every place of the isle meadow and the Hearth the rules let one
    walk and a player is led over (tools/ground-points.mjs: the court, the breach, the ledge, the meadow's trodden way;
    the Hearth's square, its ways, the glide's landing, its edge to the sea; the forest's rooms and ways, and where its
    rules close them something must be drawn at body height) the picture draws a surface within 15 cm
    under the feet, and no drawn stone stands at body height (.6 to 1.8 m) over it (__lab.surfaces: stone, decks and rock
    as drawn, the land where its shader lifts it). test/drawn-walls.test.js holds the ruins' own stone the same way."""
    built = subprocess.run(['node', 'build.mjs', '--lab'], cwd=HERE, capture_output=True, text=True, timeout=180)
    assert built.returncode == 0, f'lab build failed: {(built.stderr or built.stdout)[-400:]}'
    places = {}
    for area in ('meadow', 'hearth', 'forest', 'forest-blocked', 'cave'):
        made = subprocess.run(['node', 'tools/ground-points.mjs', area], cwd=HERE, capture_output=True, text=True, timeout=120)
        assert made.returncode == 0, made.stderr[-400:]
        if made.stderr.strip():
            print(made.stderr.strip(), flush=True)
        places[area] = json.loads(made.stdout)
    sys.path.insert(0, str(HERE / 'tools'))
    from site_server import site
    found = {}
    with site(HERE / 'dist-lab') as lab:
        page = open_page(browser, lab + '?lab=1&level=isle&seed=7', size=(1280, 720), states=('playing', 'menu', 'shore'))
        for _ in range(60):
            if page.evaluate('() => __game.state') not in ('water', 'shore'):
                break
            page.evaluate('() => __lab.advance(15, { draw: false })')
        if page.evaluate('() => __game.state') == 'menu':
            page.keyboard.press('Enter')
            page.evaluate('() => __lab.advance(5)')
        # After the Watcher: the wall down, the heap swept, the breach open, as the course leaves them; 3 s for the
        # opened doors to sink into the floor (the court's had 1.7 m of it still up after half a second).
        page.evaluate("() => __lab.court('flight')")
        page.evaluate('() => __lab.advance(180)')
        for area, points in places.items():
            if area == 'forest':
                # The forest's picture comes with the hero in it (its hall).
                page.evaluate("() => __lab.forest('hall')")
                page.evaluate('() => __lab.advance(120)')
                page.wait_for_timeout(3000)
                # GROUND_HIDE=name,... (the probe's own control): those drawings taken out, so it must find them missing.
                for name in filter(None, os.environ.get('GROUND_HIDE', '').split(',')):
                    print(f'ground: {name} taken out of the picture: {page.evaluate("n => __lab.unshow(n)", name)} objects', flush=True)
                page.evaluate('() => __lab.advance(2)')
            if area == 'hearth':
                # The Hearth's picture comes with the hero near it.
                page.evaluate("() => __lab.stand({ at: { x: 0, z: -162 }, face: { fx: 0, fz: -1 } })")
                page.evaluate('() => __lab.advance(120)')
                page.wait_for_timeout(2000)
                page.evaluate('() => __lab.advance(2)')
            if area == 'cave':
                # The cave's blocks are drawn whole always (its plain picture); the hero on its shore all the same.
                page.evaluate("() => __lab.stand({ at: { x: 146, z: -259 }, face: { fx: 0, fz: -1 } })")
                page.evaluate('() => __lab.advance(60)')
            # Judged once the picture stands still: measured again every half second until two measures agree
            # (a door still sinking, a slice still streaming in, a body still fading), not after a fixed time.
            seen, settled = None, False
            for _ in range(20):
                under = page.evaluate('p => __lab.surfaces(p)', points)
                body = page.evaluate('p => __lab.surfaces(p, { from: 1.8, far: 1.2 })', points)
                now = tuple(None if d is None else round(d / .02) for d in under + body)    # to 2 cm: water may breathe
                if now == seen:
                    settled = True
                    break
                seen = now
                page.evaluate('() => __lab.advance(30)')
            assert settled, f'{area}: the picture never stood still for two measures (10 s)'
            if area == 'forest-blocked':
                # The other way round: where the rules close a room (a trunk, a root), something must be drawn at body
                # height (the third blind player met open-looking ground that was rock).
                # WOULD HE FIT (the driver's question, the player's own): a closed place is a fault only where a body of
                # his radius (.35 m, knee to head) could stand in the drawing without touching a closed body; between
                # roots narrower than he is he sees why he cannot go in (__lab.drawnAt fit; inside a body counts too).
                inside = drawn_at(page, points, open=list(OPEN), fit=.35)
                phantom = [(x, z, y, 0) for (x, z, y), d, held in zip(points, body, inside) if (d is None or d <= y + .6) and not held]
                found[area] = (len(points), [], [], phantom)
                continue
            air = [(x, z, y, d) for (x, z, y), d in zip(points, under) if d is None or d < y - .15]
            if area == 'forest' and air:
                # The sleeping board breathes. Check its actual moss after the static surfaces have settled.
                tops = page.evaluate('p => __lab.boardSurfaces(p)', [p[:3] for p in air])
                air = [p for p, top in zip(air, tops, strict=True) if top is None or top < p[2] - .15]
            stone = [(x, z, y, d) for (x, z, y), d in zip(points, body) if d is not None and d > y + .6]
            # Inside a drawn trunk a ray from above sees nothing: a walked point inside a drawn solid is stone too.
            inside = drawn_at(page, points, near=0, open=list(OPEN)) if area.startswith('forest') else [None] * len(points)
            walled = [(x, z, y, y + 1, held[0]) for (x, z, y), held in zip(points, inside) if held and held[0] not in SOFT]
            # Inside by fewer than three of the four ways: a mesh meant to be closed that may be open (isle-wood's).
            doubt = sorted({held[0] for held in inside if held and held[1] < 3 and held[0] not in SOFT})
            if doubt:
                print(f'ground {area}: inside by fewer than three ways (closed meshes that may be open): {doubt}', flush=True)
            if stone:
                # What the picture draws there, by mesh name, so a fault says where to look.
                named = page.evaluate('p => __lab.surfaces(p, { from: 1.8, far: 1.2, names: true })', [[x, z, y] for x, z, y, _ in stone])
                stone = [(x, z, y, d, n[1]) for (x, z, y, d), n in zip(stone, named) if n[1] not in SOFT]
            seen_at = {(x, z) for x, z, *_ in stone}
            stone += [p for p in walled if (p[0], p[1]) not in seen_at]
            found[area] = (len(points), air, stone, [])
    def report(places, what):
        where = {}
        for x, z, y, d, *name in places:
            where.setdefault(f'{round(x / 4) * 4},{round(z / 4) * 4}', []).append(f'{what(y, d)} at {x:g},{z:g}' + (f' ({name[0]})' if name else ''))
        return '; '.join(f'near {k}: {len(v)} ({v[0]})' for k, v in sorted(where.items(), key=lambda kv: -len(kv[1])))
    lines = []
    for area, (count, air, stone, phantom) in found.items():
        if phantom:
            lines.append(f'{area}: {len(phantom)} of {count} closed by the rules with nothing drawn at body height: {report(phantom, lambda y, d: "nothing drawn")}')
        # The ledge beyond the breach's outer face (x < -14.4) is drawn by the rock's lane with its stair foot
        # (game/isle-stair): named apart until that lands, never let through.
        ledge = [p for p in air if area == 'meadow' and p[0] < -14.4 and p[2] < 3]
        other = [p for p in air if p not in ledge]
        if ledge:
            lines.append(f'{area}: {len(ledge)} on the ledge (the rock lane, game/isle-stair): {report(ledge, lambda y, d: "nothing" if d is None else f"{y - d:.2f} m")}')
        if other:
            lines.append(f'{area}: {len(other)} of {count} over no drawn surface: {report(other, lambda y, d: "nothing" if d is None else f"{y - d:.2f} m down")}')
        if stone:
            lines.append(f'{area}: {len(stone)} of {count} under drawn stone: {report(stone, lambda y, d: f"stone {d - y:.2f} m up")}')
    assert not lines, ' | '.join(lines)
    done(page, 'ground', places={a: f[0] for a, f in found.items()})

def check_cave(browser, url, out):
    """The cave played live (isle-cave), by name only: from the Hearth's east road the lab's cave walker (src/lab/cave.js)
    steers the real page (__lab.drive) up the trail, through the bore and the gallery, to the hammer, through the stone,
    the beam's two prisms and the dull crystal, the seal, into the Listener's hall, the spear only. No page or console
    error, the tick never stands still 2 s while playing, the hall reached within 6 minutes. A strip of the walk: a
    picture every CAVE_EVERY seconds of game time (default 12) in CAVE_FRAMES, else --out's cave-walk, else
    .local/check/cave-walk, with an index.html that lays them out."""
    built = subprocess.run(['node', 'build.mjs', '--lab'], cwd=HERE, capture_output=True, text=True, timeout=180)
    assert built.returncode == 0, f'lab build failed: {(built.stderr or built.stdout)[-400:]}'
    sys.path.insert(0, str(HERE / 'tools'))
    from site_server import site
    with site(HERE / 'dist-lab') as lab:
        page = open_page(browser, lab + '?lab=1&level=isle&seed=7', size=(1280, 720), states=('playing', 'menu', 'shore'))
        for _ in range(60):
            if page.evaluate('() => __game.state') not in ('water', 'shore'):
                break
            page.evaluate('() => __lab.advance(15, { draw: false })')
        if page.evaluate('() => __game.state') == 'menu':
            page.keyboard.press('Enter')
            page.evaluate('() => __lab.advance(5)')
        page.evaluate("() => __lab.cave('road')")
        page.evaluate('() => __lab.advance(60)')
        page.evaluate('() => __lab.live(true)')
        page.evaluate("() => __lab.drive('cave')")
        began = time.monotonic()
        last_tick, still_since, longest_still = None, began, 0.0
        trail, reached = [], False
        frames_dir = os.environ.get('CAVE_FRAMES') or str((out or HERE / '.local' / 'check') / 'cave-walk')
        every, shot_at, shots = float(os.environ.get('CAVE_EVERY', '12')), -1, []
        pathlib.Path(frames_dir).mkdir(parents=True, exist_ok=True)
        for old in pathlib.Path(frames_dir).glob('walk-*.png'):
            old.unlink()
        while time.monotonic() - began < 360:
            asked = time.monotonic()
            now = page.evaluate("""() => { const r = k => __lab.state(k), h = r('hero'); return { tick: r('tick'), state: r('state'),
              status: r('status'), part: r('part'), hero: [h.x, h.z].map(n => Math.round(n * 10) / 10) }; }""")
            answered = time.monotonic()
            if now['tick'] != last_tick:
                last_tick, still_since = now['tick'], answered
            elif now['state'] == 'playing':
                longest_still = max(longest_still, answered - still_since)
                assert answered - still_since <= 2, f'froze: tick {last_tick} stood still while playing at {now["hero"]} ({now["part"]})'
            if not trail or answered - trail[-1][0] >= 30:
                trail.append((answered, now['tick'], now['part'], now['hero']))
            if now['tick'] // round(every * 60) > shot_at:
                shot_at = now['tick'] // round(every * 60)
                name = f"walk-{now['tick']:06d}-{now['hero'][0]:.0f}_{now['hero'][1]:.0f}.png"
                page.screenshot(path=str(pathlib.Path(frames_dir) / name))
                shots.append((name, now['tick']))
            assert not page.problems, f'errors at tick {now["tick"]}: {page.problems[:5]}'
            if now['part'] == 'cave' and math.hypot(now['hero'][0] - 131, now['hero'][1] + 305) < 2:
                reached = True
                break
            page.wait_for_timeout(250)
        played = round(time.monotonic() - began)
        page.evaluate("() => __lab.drive(null)")
        (pathlib.Path(frames_dir) / 'index.html').write_text('<!doctype html><meta charset="utf-8"><title>cave walk</title>'
            '<style>body{margin:0;background:#111;color:#ccc;font:12px sans-serif;display:grid;grid-template-columns:repeat(4,1fr);gap:4px}'
            'figure{margin:0}img{width:100%;display:block}</style>' + ''.join(
                f'<figure><img src="{n}"><figcaption>{t / 60:.0f} s</figcaption></figure>' for n, t in shots), encoding='utf-8')
        end = page.evaluate("""() => { const r = k => __lab.state(k), h = r('hero'), s = r('story'); return { part: r('part'),
          hero: [h.x, h.y, h.z].map(n => Math.round(n * 10) / 10), hearts: h.hearts, hammer: s?.hammer, seal: s?.seal }; }""")
        assert reached, f'the hall not reached after {played} s: {end}; trail {[(t, p, h) for _, t, p, h in trail]}'
        done(page, 'cave', played_s=played, tick=last_tick, still_s=round(longest_still, 2), frames=len(shots), end=end)
def drawn_at(page, points, **options):
    """__lab.drawnAt in pieces of 400 points (one call over thousands of rays through the merged forest ran the page
    out)."""
    out = []
    for k in range(0, len(points), 400):
        out += page.evaluate('([p, o]) => __lab.drawnAt(p, o)', [points[k:k + 400], {**options, 'fresh': k == 0}])
    return out


# Drawn meshes that are open shells, by name with the reason: never asked "am I inside you?" (__lab.drawnAt), only
# whether they pass within .3 m. Seen from behind, a sheet is no body.
OPEN = {
    # isle-wood's list (27 Dec). Every other forest mesh is closed round, open only where it is sunk into the moss.
    'forest-land': 'one sheet',
    'forest-water': 'one sheet',
    'forest-hill': 'one sheet, drawn only from outside',
    'forest-small': 'cards and open blades (its stones are closed and under .6 m)',
    'forest-gold': 'leaf cards are open planes (its gold puffs hang 4.7 m and more up)',
    'forest-shafts': 'light, not solid',
    'forest-glowing': 'light, not solid',
}

# Drawn things a body walks through by design, by mesh name, each with its reason: never counted as stone.
SOFT = {
    # isle-wood's floor plants in one draw: leaf clumps (up to ~.9 m), reeds, ferns, grass tufts, vines. Its small
    # stones in the same draw stay under .6 m, so they never stand at body height.
    'forest-small': 'plants walked through',
}

def isle_init(where):
    made = subprocess.run(['node', 'tools/save-at.mjs', where], cwd=HERE, capture_output=True, text=True, timeout=60)
    assert made.returncode == 0, made.stderr[-400:]
    save = json.loads(made.stdout)
    return "try { localStorage.setItem('ruin-isle.isle-trial', %s); localStorage.setItem('ruin-isle.save', %s); } catch {}" % (
        json.dumps(save['ruin-isle.isle-trial']), json.dumps(save['ruin-isle.save']))


def watch_first_supper(page):
    """Observe the first playing world pass. A later screenshot can hide a one-frame cut."""
    page.evaluate("""() => {
      const player = __faces.live.tavi;
      let scene = player.mesh;
      while (scene.parent) scene = scene.parent;
      const room = scene.getObjectByName('Evening square');
      const undo = [], draws = new Map();
      function observe(object, key, sample) {
        const original = object[key];
        object[key] = function(...args) {
          original.apply(this, args);
          sample(...args);
        };
        undo.push(() => { object[key] = original; });
      }
      for (const who of ['keeper', 'tavi']) {
        const face = room.getObjectByName(who + ' face');
        let calls;
        observe(face, 'onBeforeRender', r => { calls = r.info.render.calls; });
        observe(face, 'onAfterRender', (r, world, camera, geometry, material) => {
          if (material === face.material && r.info.render.calls > calls)
            draws.set(who, { camera, frame: r.info.render.frame });
        });
      }
      // Finish even when neither face was drawn. Do not re-render for the test.
      observe(scene, 'onAfterRender', (r, world, camera) => {
        if (__game.state !== 'playing' || !camera.isPerspectiveCamera ||
            (camera.layers.mask >>> 0) === 0x80000000 || scene.overrideMaterial) return;
        for (const restore of undo) restore();
        const seen = who => draws.get(who)?.camera === camera && draws.get(who).frame === r.info.render.frame;
        window.firstSupper = {
          keeper: seen('keeper'), tavi: seen('tavi'), player: __faces.live.tavi === player,
          lens: camera.fov, cue: document.querySelector('#caption.on:not([data-warm])')?.dataset.cue
        };
      });
    }""")


def watch_dawn(page):
    """Observe actual world draws on the regular build, including the first one after Continue."""
    page.evaluate("""() => {
      let scene = __faces.live.tavi.mesh;
      while (scene.parent) scene = scene.parent;
      const roof = scene.getObjectByName('Summit dawn');
      const tiles = roof.getObjectByName('Summit landing tiles');
      const orrin = roof.getObjectByName('Summit orrin');
      const bay = roof.getObjectByName('Four fires at dawn');
      const state = window.dawnDraw = { cues: [], missed: 0 };
      const before = tiles.onBeforeRender, after = tiles.onAfterRender, end = scene.onAfterRender;
      let calls, triangles, drawn, eye;
      tiles.onBeforeRender = function(r, ...args) {
        before.call(this, r, ...args);
        calls = r.info.render.calls;
        triangles = r.info.render.triangles;
      };
      tiles.onAfterRender = function(r, world, camera, g, m, ...args) {
        after.call(this, r, world, camera, g, m, ...args);
        if (m === this.material && r.info.render.calls === calls + 1 && this.count === 210 &&
            r.info.render.triangles - triangles === 3780) {
          drawn = r.info.render.frame;
          eye = camera;
        }
      };
      scene.onAfterRender = function(r, world, camera, ...args) {
        end.call(this, r, world, camera, ...args);
        if (!camera.isPerspectiveCamera || (camera.layers.mask >>> 0) === 0x80000000 || scene.overrideMaterial ||
            (state.first ? document.body.dataset.state : __game.state) !== 'playing') return;
        if (!roof.visible || !roof.parent.visible) {
          if (!state.first) state.missed++;
          else {
            tiles.onBeforeRender = before;
            tiles.onAfterRender = after;
            scene.onAfterRender = end;
            state.left = true;
          }
          return;
        }
        const cue = document.querySelector('#caption.on:not([data-warm])')?.dataset.cue;
        if (cue && state.cues.at(-1) !== cue) state.cues.push(cue);
        if (drawn !== r.info.render.frame || camera !== eye) state.missed++;
        state.first ??= { cue, orrin: orrin.visible };
        state.shot = { aspect: camera.aspect, orrin: orrin.visible, island: bay.uuid,
                       matrix: bay.matrixWorld.toArray(), pose: camera.position.toArray() };
        // Read the actual sword batch just once on the fully open answering shot.
        if (!orrin.visible && cue === 'dawnLantern' && !state.reply) {
          const p = roof.position.clone(), mat = roof.matrix.clone(), colour = tiles.material.color.clone();
          let bottom = 0;
          for (const mesh of roof.children) {
            if (!mesh.isInstancedMesh || !mesh.instanceColor) continue;
            for (let i = 0; i < mesh.count; i++) {
              mesh.getColorAt(i, colour);
              if (![0xeaa246, 0x713e27, 0xffbb47, 0xf4e3cc, 0x796c88].includes(colour.getHex())) continue;
              mesh.getMatrixAt(i, mat);
              const a = mesh.geometry.attributes.position;
              for (let j = 0; j < a.count; j++) {
                p.fromBufferAttribute(a, j).applyMatrix4(mat).applyMatrix4(mesh.matrixWorld).project(camera);
                bottom = Math.max(bottom, (1 - p.y) * innerHeight / 2);
              }
            }
          }
          state.reply = { bottom };
        }
      };
    }""")


def check_dawn_skip(page):
    # On the island __game.step belongs to the Hearth, not the film. Observe
    # the actual change of set and the visible credit card before pressing again.
    page.evaluate("""() => {
      let scene = __faces.live.tavi.mesh;
      while (scene.parent) scene = scene.parent;
      const supper = scene.getObjectByName('Summit epilogue');
      const room = supper.getObjectByName('Evening square');
      window.dawnPhase = () => {
        const { state, step } = __game;
        const card = document.querySelector('#summit-prompt.roll-card:not([hidden])');
        const opacity = card ? Number(getComputedStyle(card).opacity) : 0;
        const cue = document.querySelector('#caption.on:not([data-warm])')?.dataset.cue;
        const left = !!dawnDraw.left;
        const table = supper.visible && room.visible;
        let phase;
        if (!left) phase = 'dawn';
        else if (table && !card) phase = 'epilogue';
        else if (!supper.visible && opacity > .5 && card.textContent.trim()) phase = 'credits';
        else if (!supper.visible && !card && step === 'free' && !document.querySelector('#hud.evening')) phase = 'free';
        return { phase, state, step, left, table, cue, opacity, title: card?.textContent.trim() };
      };
    }""")
    initial = page.evaluate('dawnPhase()')
    print('summit Skip', initial, flush=True)
    assert initial['phase'] == 'dawn' and initial['state'] == 'playing', initial
    for target in ('epilogue', 'credits', 'free'):
        page.keyboard.down('KeyF')
        try:
            reached = page.wait_for_function("""target => {
              const view = dawnPhase();
              return view.state === 'playing' && view.phase === target && view;
            }""", arg=target, timeout=6000).json_value()
        finally:
            page.keyboard.up('KeyF')
            print('summit Skip to', target, page.evaluate('dawnPhase()'), flush=True)
        if target == 'epilogue':
            assert reached['step'] == 'play', reached
        if target != 'free':
            # Films advance story.age, not run.tick. Leave F up across real
            # animation frames so even a high-refresh display processes release.
            page.evaluate('window.releaseGap = { start: performance.now(), frames: 0 }')
            page.wait_for_function("""() => document.body.dataset.state === 'playing' &&
                ++releaseGap.frames >= 3 && performance.now() - releaseGap.start >= 50""", timeout=4000)
    assert page.evaluate("""() => ['hearts','fires'].every(id =>
        getComputedStyle(document.getElementById(id)).visibility === 'visible')""")


def check_dawn_cut(page, cue, out):
    page.wait_for_function('dawnDraw.reply && !dawnDraw.shot.orrin', timeout=10000)
    view = page.evaluate("""() => {
      const rect = id => document.getElementById(id).getBoundingClientRect();
      const power = document.getElementById('power');
      return { ...dawnDraw, name: rect('caption-who').top, words: rect('caption-said').bottom,
               caption: document.querySelector('#caption.on')?.dataset.cue,
               skip: power.getAttribute('aria-label'), top: rect('power').top,
               hidden: ['hearts','fires'].every(id => getComputedStyle(document.getElementById(id)).visibility === 'hidden') };
    }""")
    assert view['first']['cue'] == cue and view['first']['orrin'], view
    assert view['cues'] == (['dawnFunny', 'dawnLantern'] if cue == 'dawnFunny' else ['dawnLantern']), view
    assert view['hidden'] and view['skip'] == 'Skip' and view['caption'] == 'dawnLantern', view
    assert 0 < view['reply']['bottom'] < view['name'] < view['words'] < view['top'], view
    if cue == 'dawnFunny':
        if out:
            page.screenshot(path=out / 'summit-reply.png')
        for w, h in [(390, 844), (1280, 720)]:
            page.set_viewport_size(dict(width=w, height=h))
            page.wait_for_function('a => Math.abs(dawnDraw.shot.aspect - a) < .001', arg=w / h, timeout=4000)
            shot = page.evaluate('dawnDraw.shot')
            assert shot['island'] == view['shot']['island'] and not shot['orrin'], shot
            if w == 1280:
                assert shot == view['shot'], shot
            elif out:
                page.screenshot(path=out / 'summit-turned.png')
    else:
        check_dawn_skip(page)
    assert page.evaluate('dawnDraw.missed') == 0, 'missing landing draw'


def check_summit_caption(browser, url, out):
    """The first restored line must survive the three warm-up frames on a real Continue."""
    for cue, text in [('dawnFunny', 'I used to be funny, you know.'), ('dawnLantern', 'I know. I had you in a lantern.'),
                      ('dawnTurns', 'We take turns.')]:
        page = open_page(browser, url, size=(1280, 720), states=('menu',), init=isle_init(cue))
        if cue == 'dawnTurns':
            watch_first_supper(page)
        else:
            watch_dawn(page)
        # Sample the same line through the screenshot. A slow first frame can swallow
        # the entire container transition, and the words have their own animation.
        page.evaluate("""([cue, text]) => {
          const c = document.querySelector('#caption'), said = document.querySelector('#caption-said');
          let began = false, since, frames = 0;
          const check = window.firstCaption = {};
          function sample() {
            const on = c.matches('.on:not([data-warm])');
            if (!on && !began) return;
            began = true;
            const opacity = +getComputedStyle(c).opacity, words = +getComputedStyle(said).opacity;
            const rect = said.getBoundingClientRect();
            const visible = opacity * words > .98 && getComputedStyle(said).visibility === 'visible' &&
              rect.width > 0 && rect.height > 0 && rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight;
            if (!on || c.dataset.cue !== cue || said.textContent !== text || !document.querySelector('#hint').hidden || (frames && !visible))
              check.error = { on, cue: c.dataset.cue, text: said.textContent, opacity, words, hint: !document.querySelector('#hint').hidden };
            if (visible && !check.error) {
              since ??= performance.now();
              check.stable = ++frames >= 3 && performance.now() - since >= 100;
            }
          }
          check.read = sample;
          requestAnimationFrame(function frame() { sample(); if (!check.error) requestAnimationFrame(frame); });
        }""", [cue, text])
        page.keyboard.press('Enter')
        wait_state(page, 'playing', timeout=60000)
        page.wait_for_function("firstCaption.error || firstCaption.stable", timeout=8000)
        if cue == 'dawnTurns':
            first = page.evaluate('window.firstSupper')
            assert first == dict(keeper=True, tavi=True, player=True, lens=31, cue=cue), first
        before = page.evaluate("() => (firstCaption.read(), firstCaption.error)")
        if out:
            page.screenshot(path=out / f'summit-{cue}.png')
        after = page.evaluate("() => (firstCaption.read(), firstCaption.error)")
        assert not before and not after, (before, after)
        if cue != 'dawnTurns':
            check_dawn_cut(page, cue, out)
        done(page, 'summit_caption', cue=cue, text=text)


def check_day(browser, url, out):
    """The isle's hour after the start of a run: Continue at the crag's top and in the Hearth after the first fire. In
    each the air's sun comes to the hour the run wants (a start laid
    the stage's base light over the sky and the hour never came back: a violet haze over the whole first flight). The
    shore's way into play is not here: before the first fire its hour is the base light itself."""
    seen = {}
    for where in ['bowl', 'hearth']:
        page = open_page(browser, url, size=(1280, 720), states=('menu', 'playing'), init=isle_init(where))
        if page.evaluate('() => __game.state') == 'menu':
            page.keyboard.press('Enter')
        wait_state(page, 'playing', timeout=60000)
        # The hour comes in over a few seconds of blending.
        page.wait_for_function("(() => { const d = __game.day; return d && d.want && d.sun.every((v, i) => Math.abs(v - d.want[i]) < .02); })()", timeout=20000)
        seen[where] = [round(v, 3) for v in page.evaluate('() => __game.day.sun')]
        if where == 'hearth':
            done(page, 'day', **seen)
        else:
            assert not page.problems, f'{where}: console {page.problems[:4]}'
            page.context.close()


def check_isle(browser, url, out):
    """The isle behind ?level=isle: a fall into the sea five times is a death; its card shows, the hero is back in under
    3 s with full hearts, the Book of Falls has its page, and the debug link writes no save at all."""
    page = open_page(browser, url + '?level=isle&seed=7', size=(1280, 720))
    page.keyboard.down('s')
    page.wait_for_function("window.__game?.status === 'down'", timeout=60000)
    fell = time.monotonic()
    page.keyboard.up('s')
    page.wait_for_function("!!document.querySelector('#fall-card.in')", timeout=3000)
    name = page.eval_on_selector('#fall-name', 'el => el.textContent')
    page.wait_for_function("window.__game?.status === 'play'", timeout=5000)
    back = round(time.monotonic() - fell, 2)
    assert back < 3, f'back after {back} s'
    g = page.evaluate('window.__game')
    assert g['hearts'] == g['hero']['maxHearts'], g['hearts']
    page.wait_for_function("document.querySelector('#fall-card').hidden", timeout=4000)
    page.wait_for_timeout(1300)
    # A debug link writes nothing: neither the isle's save nor the player's.
    stored = page.evaluate("[localStorage.getItem('ruin-isle.isle-trial'), localStorage.getItem('ruin-isle.save')]")
    assert stored == [None, None], f'a debug link wrote a save: {stored}'
    # The Book of Falls keeps the page for this run.
    page.keyboard.press('Escape')
    page.wait_for_timeout(500)
    page.click('#to-book')
    page.wait_for_selector('#book:not([hidden])')
    count = page.eval_on_selector('#book-count', 'el => el.textContent')
    assert count.startswith('1 of'), count
    done(page, 'isle', card=name, back_s=back, book=count)


def depth_strip(depth):
    """isle-wood's judge by the depth test (__lab.heroSeen at each picture: the world's depth, then the hero in one key
    colour over it; no colour can lie): seen (6 pixels of 160x90 or more), through (drawn, but behind something), off
    (not in the picture at all); the unseen share and the longest run of them."""
    kinds = ['seen' if d and d['seen'] >= 6 else 'through' if d and d['whole'] >= 6 else 'off' for _, d in depth]
    run = longest = 0
    for k in kinds:
        run = run + 1 if k != 'seen' else 0
        longest = max(longest, run)
    total = len(kinds)
    return {'frames': total, 'seen': kinds.count('seen'), 'through': kinds.count('through'), 'off': kinds.count('off'),
            'unseen_share': round((total - kinds.count('seen')) / max(1, total), 3), 'in_a_row': longest}


def blind_strip(folder, limit=.02):
    """isle-wood's picture judge (tools/blindeye.py, pictures only) over a strip: the frames where the hero is not seen
    (HIDDEN, INSIDE; THROUGH, his silhouette drawn through a body, counts as seen), their share, and the longest run of
    them; the driver's bar: at most `limit` of the frames, never two in a row."""
    got = subprocess.run(['uv', 'run', '--quiet', str(HERE / 'tools' / 'blindeye.py'), str(folder)], cwd=HERE, capture_output=True, text=True, timeout=600)
    verdicts = [line.split()[-1] for line in got.stdout.splitlines() if line.strip().endswith(('ok', 'THROUGH', 'HIDDEN', 'INSIDE'))]
    bad = [v in ('HIDDEN', 'INSIDE') for v in verdicts]
    run = longest = 0
    for b in bad:
        run = run + 1 if b else 0
        longest = max(longest, run)
    total = len(verdicts)
    facts = {'frames': total, 'blind': sum(bad), 'inside': verdicts.count('INSIDE'), 'hidden': verdicts.count('HIDDEN'),
             'share': round(sum(bad) / max(1, total), 3), 'in_a_row': longest}
    return facts, total > 0 and sum(bad) <= limit * total and longest < 2


# The picture's own turn per tick, for the watches of the walk and of Old Antler's fight (they name w, s, dt, wayWas). Timed
# by the rig's own frame, as WANDER_WATCH is: the page's callbacks run a little early or late and made false jumps.
TURNS = """// The picture's turn in one tick, outside the hand's own turns and a settle (isle-wood's jump gate: never over 4°).
    const v = __lab.viewWay();
    if (wayWas && v.seen.frame === wayWas.seen.frame + 1 && v.seen.dt > 0 && v.turns === wayWas.turns && !v.settle) {
      const dot = v.d[0] * wayWas.d[0] + v.d[1] * wayWas.d[1] + v.d[2] * wayWas.d[2], t = Math.acos(Math.min(1, Math.max(-1, dot))) * 180 / Math.PI / (v.seen.dt * 60);
      w.turnsTimed++;
      // A scene's own shot may cut (the scene of the power): told apart, not gated here.
      if (v.shot > 0 || wayWas.shot > 0) { if (t > 4) w.shotCuts++; }
      else {
        w.turnMax = Math.max(w.turnMax, t);
        if (t > 4) { w.turnsOver++; if (w.turnAt.length < 40) w.turnAt.push({ tick: s.tick, deg: Math.round(t * 10) / 10, dt: v.seen.dt, eye: s.eye, hero: s.hero, yaw: v.yaw, was: wayWas.yaw, seen: v.seen }); }
      }
    }
    if (!wayWas || v.seen.frame !== wayWas.seen.frame) wayWas = v;"""


# Counted in the page every frame while the walker drives: the eye inside the forest's own eye rule, the hero hidden
# from it by a trunk or the drawn land (__lab.sight), the longest such stretch, and where each first happened.
SIGHT_WATCH = """(() => {
  const w = window.__sight = { frames: 0, ticks: 0, inside: 0, hidden: 0, run: 0, longest: 0, longestAt: null, insideAt: [], last: null, turnMax: 0, turnsOver: 0, turnsTimed: 0, turnAt: [], shotCuts: 0 };
  let wayWas = null;
  const loop = () => {
    requestAnimationFrame(loop);
    const s = __lab.sight();
    if (!s) return;
    w.frames++;
    const dt = w.last === null ? 0 : Math.max(0, s.tick - w.last);
    w.last = s.tick;
    if (s.state !== 'playing' || s.status !== 'play' || s.film || s.part !== 'forest') { w.run = 0; wayWas = null; return; }
    TURNS
    w.ticks += dt;
    if (s.inside) { w.inside += dt; if (w.insideAt.length < 5 && dt) w.insideAt.push({ eye: s.eye, hero: s.hero, tick: s.tick }); }
    if (s.hidden) {
      w.hidden += dt; w.run += dt;
      if (w.run > w.longest) { w.longest = w.run; w.longestAt = { eye: s.eye, hero: s.hero, tick: s.tick }; }
    } else w.run = 0;
  };
  requestAnimationFrame(loop);
})()""".replace('TURNS', TURNS)


def check_forest(browser, url, out):
    """The forest played live: from its way in the lab's walker steers the real page (__lab.drive) to the lit forest
    fire, as test/isle-forest.test.js plays it in node. No page or console error, the tick never stands still for 2 s
    while playing, the fire lit within 8 minutes. The eye is measured and told, not yet judged: ticks with the camera
    where the forest's eye rule forbids it, ticks with the hero hidden behind a trunk or under the drawn land, the
    longest such stretch."""
    built = subprocess.run(['node', 'build.mjs', '--lab'], cwd=HERE, capture_output=True, text=True, timeout=180)
    assert built.returncode == 0, f'lab build failed: {(built.stderr or built.stdout)[-400:]}'
    sys.path.insert(0, str(HERE / 'tools'))
    from site_server import site
    with site(HERE / 'dist-lab') as lab:
        page = open_page(browser, lab + '?lab=1&level=isle&seed=7', size=(1280, 720), states=('playing', 'menu', 'shore'))
        for _ in range(60):
            if page.evaluate('() => __game.state') not in ('water', 'shore'):
                break
            page.evaluate('() => __lab.advance(15, { draw: false })')
        if page.evaluate('() => __game.state') == 'menu':
            page.keyboard.press('Enter')
            page.evaluate('() => __lab.advance(5)')
        page.evaluate("() => __lab.forest('entry')")
        page.evaluate('() => __lab.advance(60)')
        page.evaluate(SIGHT_WATCH)
        page.evaluate('() => __lab.live(true)')
        page.evaluate("() => __lab.drive('walker')")
        began = time.monotonic()
        last_tick, still_since, longest_still, slowest_answer = None, began, 0.0, 0.0
        states, trail, lit = set(), [], False
        # A strip of the live walk, always: a picture every FOREST_EVERY seconds of game time (default 10) in FOREST_FRAMES,
        # else in --out's forest-walk, else in .local/check/forest-walk; with a page that lays them out in a row (index.html).
        frames_dir = os.environ.get('FOREST_FRAMES') or str((out or HERE / '.local' / 'check') / 'forest-walk')
        every, shot_at, shots = float(os.environ.get('FOREST_EVERY', '2')), -1, []
        pathlib.Path(frames_dir).mkdir(parents=True, exist_ok=True)
        for old in pathlib.Path(frames_dir).glob('walk-*.png'):
            old.unlink()
        while time.monotonic() - began < 480:
            asked = time.monotonic()
            now = page.evaluate("""() => { const r = k => __lab.state(k), h = r('hero'); return { tick: r('tick'), state: r('state'),
              status: r('status'), part: r('part'), lit: r('lit') ?? [], hero: [h.x, h.z].map(n => Math.round(n * 10) / 10) }; }""")
            answered = time.monotonic()
            slowest_answer = max(slowest_answer, answered - asked)
            states.add(now['state'])
            if now['tick'] != last_tick:
                last_tick, still_since = now['tick'], answered
            elif now['state'] == 'playing':
                longest_still = max(longest_still, answered - still_since)
                assert answered - still_since <= 2, f'froze: tick {last_tick} stood still {answered - still_since:.1f} s while playing at {now["hero"]} ({now["part"]})'
            assert answered - asked <= 2, f'froze: the page took {answered - asked:.1f} s to answer at tick {now["tick"]}'
            if not trail or answered - trail[-1][0] >= 30:
                trail.append((answered, now['tick'], now['part'], now['hero']))
            if now['tick'] // round(every * 60) > shot_at:
                shot_at = now['tick'] // round(every * 60)
                name = f"walk-{now['tick']:06d}-{now['hero'][0]:.0f}_{now['hero'][1]:.0f}.png"
                page.screenshot(path=str(pathlib.Path(frames_dir) / name))
                shots.append((name, now['tick']))
            assert not page.problems, f'errors at tick {now["tick"]}: {page.problems[:5]}'
            if 'forest' in now['lit']:
                lit = True
                break
            page.wait_for_timeout(250)
        played = round(time.monotonic() - began)
        page.evaluate("() => __lab.drive(null)")
        (pathlib.Path(frames_dir) / 'index.html').write_text('<!doctype html><meta charset="utf-8"><title>forest walk</title>'
            '<style>body{margin:0;background:#111;color:#ccc;font:12px sans-serif;display:grid;grid-template-columns:repeat(4,1fr);gap:4px}'
            'figure{margin:0}img{width:100%;display:block}</style>' + ''.join(
                f'<figure><img src="{n}"><figcaption>{t / 60:.0f} s</figcaption></figure>' for n, t in shots), encoding='utf-8')
        w = page.evaluate('() => window.__sight')
        story = page.evaluate("""() => { const r = k => __lab.state(k), s = r('story'), h = r('hero'); return { part: r('part'),
          status: r('status'), step: r('step'), hero: [h.x, h.y, h.z].map(n => Math.round(n * 10) / 10), hearts: h.hearts, ring: s.ring,
          flame: s.flame, antler: s.antler?.mode, torches: s.torches, roots: s.roots }; }""")
        facts = {'lit': lit, 'played_s': played, 'tick': last_tick, 'still_s': round(longest_still, 2), 'slowest_answer_s': round(slowest_answer, 2),
                 'states': sorted(states), 'frames': w['frames'], 'forest_ticks': w['ticks'],
                 'eye_inside_ticks': w['inside'], 'eye_inside_first': w['insideAt'],
                 'hero_hidden_ticks': w['hidden'], 'hero_hidden_longest_s': round(w['longest'] / 60, 2), 'hero_hidden_longest_at': w['longestAt']}
        print(f'forest eye: inside {w["inside"]} of {w["ticks"]} ticks; hero hidden {w["hidden"]} ticks, longest {w["longest"] / 60:.2f} s at {w["longestAt"]}', flush=True)
        assert lit, f'the forest fire not lit after {played} s: {story}; trail {[(t, p, h) for _, t, p, h in trail]}; facts {facts}'
        facts['end'] = story
        eye, fine = blind_strip(frames_dir)
        facts['blindeye'] = eye
        print(f'forest blindeye: {eye}', flush=True)
        assert fine, f'the picture judge found the hero unseen too often: {eye}'
        print(f'turns: {w["turnsTimed"]} pictures timed, at most {w["turnMax"]:.1f}° in a tick, {w["turnsOver"]} over 4°', flush=True)
        assert w['turnsTimed'] > w['frames'] * .5, f'too few pictures timed to judge the turns: {w["turnsTimed"]} of {w["frames"]}'
        assert w['turnsOver'] == 0, f'the picture jumped (more than 4° in a tick by itself): {w["turnAt"]}'
        done(page, 'forest', **facts)



# Counted in the page every frame of Old Antler's live fight: the hero hidden behind a trunk or the drawn land, his chest
# out of the frame, the ground under his feet unseen (the marks under him land there); the same within 6 m of his body.
ANTLER_WATCH = """(() => {
  const w = window.__eye = { frames: 0, ticks: 0, hidden: 0, unframed: 0, feet: 0, nearTicks: 0, nearFeet: 0, nearHidden: 0, dither: 0, ditherWide: 0, between: 0, gap: [], at: [], turnMax: 0, turnsOver: 0, turnsTimed: 0, turnAt: [], shotCuts: 0 };
  let last = null, wayWas = null;
  const loop = () => {
    requestAnimationFrame(loop);
    const s = __lab.sight();
    if (!s) return;
    w.frames++;
    const dt = last === null ? 0 : Math.max(0, s.tick - last);
    last = s.tick;
    if (s.state !== 'playing' || s.status !== 'play' || s.film || !s.foe || s.foe.state === 'shift') { wayWas = null; return; }
    TURNS
    w.ticks += dt;
    const close = s.foe.gap < 6, miss = s.hidden || !s.framed || !s.feetSeen;
    if (s.hidden) w.hidden += dt;
    if (!s.framed) w.unframed += dt;
    if (!s.feetSeen) w.feet += dt;
    if (close) { w.nearTicks += dt; if (!s.feetSeen) w.nearFeet += dt; if (s.hidden) w.nearHidden += dt; }
    if (s.through > 0) w.dither += dt;
    if (s.between) w.between += dt;
    if (s.through > .1) w.ditherWide += dt;
    if (dt && w.frames % 30 === 0) w.gap.push([Math.round(s.foe.gap), Math.round(Math.hypot(s.eye[0] - s.hero[0], s.eye[2] - s.hero[2])), Math.round(s.eye[1] - s.hero[1])]);
    if (miss && dt && w.at.length < 8) w.at.push({ tick: s.tick, eye: s.eye, hero: s.hero, foe: s.foe, hidden: s.hidden, framed: s.framed, feet: s.feetSeen, near: s.near });
  };
  requestAnimationFrame(loop);
})()""".replace('TURNS', TURNS)


def check_antler(browser, url, out):
    """Old Antler's fight played live by the careful bot from his rise: no page or console error, and the eye measured in
    every tick of the fight (not his part changes, not a film): the hero hidden, his chest out of the frame, the ground
    under his feet unseen; the driver's bar is hidden 0 and the feet seen in every tick. Judged: no error, the hero never
    hidden, the feet seen in every tick within 6 m of him."""
    built = subprocess.run(['node', 'build.mjs', '--lab'], cwd=HERE, capture_output=True, text=True, timeout=180)
    assert built.returncode == 0, f'lab build failed: {(built.stderr or built.stdout)[-400:]}'
    sys.path.insert(0, str(HERE / 'tools'))
    from site_server import site
    with site(HERE / 'dist-lab') as lab:
        page = open_page(browser, lab + '?lab=1&level=isle&seed=7', size=(1280, 720), states=('playing', 'menu', 'shore'))
        for _ in range(60):
            if page.evaluate('() => __game.state') not in ('water', 'shore'):
                break
            page.evaluate('() => __lab.advance(15, { draw: false })')
        if page.evaluate('() => __game.state') == 'menu':
            page.keyboard.press('Enter')
            page.evaluate('() => __lab.advance(5)')
        page.evaluate("() => __lab.forest('fight')")
        page.evaluate('() => __lab.advance(30)')
        page.evaluate(ANTLER_WATCH)
        page.evaluate('() => __lab.live(true)')
        page.evaluate("() => __lab.drive('careful')")
        began, won = time.monotonic(), False
        # A picture every 8 s of the fight (--out's antler-fight, else .local/check/antler-fight).
        frames_dir, shot_at = (out or HERE / '.local' / 'check') / 'antler-fight', -1
        frames_dir.mkdir(parents=True, exist_ok=True)
        for old in frames_dir.glob('fight-*.png'):
            old.unlink()
        while time.monotonic() - began < 420:
            now = page.evaluate("() => { const s = __lab.state('story'); return { won: !!s.fight?.won, mode: s.antler?.mode, tick: __lab.state('tick') }; }")
            assert not page.problems, f'errors at tick {now["tick"]}: {page.problems[:5]}'
            if now['tick'] // 120 > shot_at:
                shot_at = now['tick'] // 120
                page.screenshot(path=str(frames_dir / f"fight-{now['tick']:06d}.png"))
            if now['won']:
                won = True
                break
            page.wait_for_timeout(500)
        page.evaluate("() => __lab.drive(null)")
        w = page.evaluate('() => window.__eye')
        near = [g for g in w['gap'] if g[0] < 12]
        far = sorted(g[1] for g in near) if near else [0]
        up = sorted(g[2] for g in near) if near else [0]
        facts = {'won': won, 'played_s': round(time.monotonic() - began), **{k: w[k] for k in ('frames', 'ticks', 'hidden', 'unframed', 'feet', 'nearTicks', 'nearFeet', 'nearHidden', 'dither', 'ditherWide', 'between', 'turnMax', 'turnsOver')},
                 'eye_off_median_m': far[len(far) // 2], 'eye_up_median_m': up[len(up) // 2], 'misses': w['at']}
        print(f'antler eye: {w["ticks"]} fight ticks; hidden {w["hidden"]}, unframed {w["unframed"]}, feet unseen {w["feet"]}; '
              f'within 6 m {w["nearTicks"]}: feet unseen {w["nearFeet"]}, hidden {w["nearHidden"]}; seen through {w["dither"]} ticks '
              f'({100 * w["dither"] / max(1, w["ticks"]):.1f} %), over 10 % of the picture {w["ditherWide"]}; his body between the eye and the hero {w["between"]} ({100 * w["between"] / max(1, w["ticks"]):.1f} %); within 12 m the eye {facts["eye_off_median_m"]} m off, {facts["eye_up_median_m"]} m up (medians)', flush=True)
        assert w['ticks'] > 600, f'too little of his fight seen: {facts}'
        assert w['hidden'] == 0 and w['nearFeet'] == 0, f'the eye lost the hero or the ground under him: {facts}'
        assert w['dither'] <= w['ticks'] * .1 and w['ditherWide'] <= w['ticks'] * .05, f'too much of him seen through: {facts}'
        # The limit is 6 % (the driver accepted the measured 5.1 % on 27 Dec); the wish is 2 % (docs/testing.md).
        assert w['between'] <= w['ticks'] * .06, f'his body stood between the eye and the hero too often: {facts}'
        # A second opinion: the eye's own measure above already holds `hidden` at 0. By its colours the judge misses him now
        # and then in the window through a leg or a crown (looked at by eye: seen), so three of 65 frames may be so.
        eye, fine = blind_strip(frames_dir, .05)
        facts['blindeye'] = eye
        print(f'antler blindeye: {eye}', flush=True)
        assert fine, f'the picture judge found the hero unseen too often: {eye}'
        print(f'turns: {w["turnsTimed"]} pictures timed, at most {w["turnMax"]:.1f}° in a tick, {w["turnsOver"]} over 4°', flush=True)
        assert w['turnsTimed'] > w['frames'] * .5, f'too few pictures timed to judge the turns: {w["turnsTimed"]} of {w["frames"]}'
        assert w['turnsOver'] == 0, f'the picture jumped (more than 4° in a tick by itself): {w["turnAt"]}'
        done(page, 'antler', **facts)


# The wanderer's watch, every frame: the picture's own turns, the eye nearer than 1.2 m to something drawn (told), and
# every SEEN_EVERY ticks the DEPTH TEST of the hero (__lab.heroSeen, isle-wood's: the world's depth, then the hero in one
# key colour; not colours of the picture): seen, THROUGH (in the picture but behind something) or BLIND (not in it).
# Each stretch is timed in ticks. (The old "flat" count, 60 % of a small copy without an edge, is gone: it measured the
# forest's soft look, not whether the hero is seen.)
SEEN_EVERY = 6
SEEN_PIXELS = 6
WANDER_WATCH = """(() => {
  const start = { still: __lab.viewWay().seen.frame, live: null };
  const tally = () => ({ ticks: 0, close: 0, run: 0, longest: 0, at: null });
  const w = window.__wander = { frames: 0, ticks: 0, hidden: 0, near: 0, turnMax: 0, turnsOver: 0, handTurns: 0, shotCuts: 0, frameSaves: 0, turnAt: [],
    start, savesAt: [], raw: tally(), play: tally(), flame: tally(), closeAt: [], turns: [], badIntervals: 0,
    sampled: 0, blind: 0, through: 0, blindRun: 0, throughRun: 0, blindLongest: 0, throughLongest: 0, blindAt: [], throughAt: [], probes: [] };
  let wayWas = null, last = null, seenAt = 0, sampleAt = -1e9;
  // The page's own reasons where a CLOSE or THROUGH run begins and where a CLOSE run passes its bar (.7 s): the refusing
  // test of the eye's place and line (eyeWhy), the free length round his chest (around), what the eye-to-chest line
  // passes through, and the eye's numbers. Node's grid lacks the page's small things (isle-wood, 28 Dec).
  const probe = (kind, s) => {
    if (w.probes.length >= 96) return;
    const h = s.hero, chest = { x: h[0], y: h[1] + 1.1, z: h[2] }, e = { x: s.eye[0], y: s.eye[1], z: s.eye[2] };
    w.probes.push({ kind, flameShot: s.flameShot, tick: s.tick, why: __lab.eyeWhy(), around: __lab.around(chest.x, chest.y, chest.z), hit: __lab.hit(e, chest), seen: { ...__lab.viewWay().seen } });
  };
  const loop = () => {
    requestAnimationFrame(loop);
    const s = __lab.sight();
    if (!s) { wayWas = last = null; w.raw.run = w.play.run = w.flame.run = 0; return; }
    const v = __lab.viewWay();
    if (!start.live) {
      const { frame, dt } = v.seen;
      if (Number.isInteger(frame) && frame === start.still) return;
      start.live = { frame, dt, tick: s.tick };
      if (!Number.isInteger(start.still) || frame !== start.still + 1) w.badIntervals++;
    }
    w.frames++;
    // The turn is judged per time, as a person feels it and the eye limits it (3.8° × dt × 60): a picture that took two
    // ticks' time may turn twice as far (the driver, 28 Dec).
    const nowMs = performance.now(), frame = w.lastMs === undefined ? 1 / 60 : (nowMs - w.lastMs) / 1000;
    w.lastMs = nowMs;
    const dt = last === null ? 0 : Math.max(0, s.tick - last);
    last = s.tick;
    if (s.state !== 'playing' || s.status !== 'play' || s.film || s.part !== 'forest') { w.blindRun = w.throughRun = w.raw.run = w.play.run = w.flame.run = 0; wayWas = null; return; }
    // The picture's turn in one tick, outside the hand's own turns and a settle (isle-wood's jump gate: never over 4°).
    // Only a new rig update has a new picture. A missing or skipped interval cannot prove the turn limit.
    if (wayWas) {
      const hand = v.turns !== wayWas.turns;
      const dot = v.d[0] * wayWas.d[0] + v.d[1] * wayWas.d[1] + v.d[2] * wayWas.d[2];
      const angle = Math.acos(Math.min(1, Math.max(-1, dot))) * 180 / Math.PI;
      const prev = wayWas.seen.frame, next = v.seen.frame, seconds = v.seen.dt;
      const shot = v.shot > 0 || wayWas.shot > 0;
      const held = Number.isInteger(prev) && next === prev && angle < .00001 && dt === 0;
      const valid = Number.isInteger(prev) && next === prev + 1 && Number.isFinite(seconds) && seconds > 0;
      // A settle can cut the angle, but still needs a consecutive, timed picture.
      if (!held && (!v.settle || !valid)) {
        const deg = valid ? angle / (seconds * 60) : null;
        const oldDeg = angle / Math.min(3, Math.max(.5, frame * 60));
        const pair = { tick: s.tick, prev, next, angle, seconds, deg, callback: frame, oldDeg, shot, hand };
        w.turns.push(pair);
        if (!valid) w.badIntervals++;
        else if (hand) w.handTurns++;
        else if (shot) { if (deg > 4) w.shotCuts++; }
        else {
          w.turnMax = Math.max(w.turnMax, deg);
          if (deg > 4) w.turnsOver++;
        }
        if ((!valid || (!hand && !shot && deg > 4)) && w.turnAt.length < 40)
          w.turnAt.push({ ...pair, eye: s.eye, hero: s.hero, yaw: v.yaw, was: wayWas.yaw, seen: v.seen });
      }
    }
    if (v.seen.saves > w.frameSaves) {
      w.frameSaves = v.seen.saves;
      w.savesAt.push({ tick: s.tick, frame: v.seen.frame, saves: w.frameSaves });
    }
    // While a screenshot holds this picture, turnView can queue a turn for
    // the next one. Keep the input count that belonged to the rendered frame.
    if (!wayWas || v.seen.frame !== wayWas.seen.frame) wayWas = v;
    w.ticks += dt;
    if (s.hidden) w.hidden += dt;
    if (__lab.eyeNear(1.2)) w.near += dt;
    // CLOSE: the eye nearer than 2 m to his chest (the driver, 28 Dec: the eye in his hood, three times in one walk by
    // hand, while heroSeen said seen; he fills the picture).
    const chest = Math.hypot(s.eye[0] - s.hero[0], s.eye[1] - s.hero[1] - 1.2, s.eye[2] - s.hero[2]);
    // Keep the uncut trace. Only the locked flame scene with its own lens belongs to the second tally.
    const active = s.flameShot ? w.flame : w.play;
    (s.flameShot ? w.play : w.flame).run = 0;
    for (const count of [w.raw, active]) {
      count.ticks += dt;
      if (chest >= 2) { count.run = 0; continue; }
      count.close += dt;
      count.run += dt;
      if (count.run > count.longest) {
        count.longest = count.run;
        count.at = { tick: s.tick, hero: s.hero };
      }
    }
    if (dt && active.run === dt) {
      if (w.closeAt.length < 24) w.closeAt.push({ tick: s.tick, eye: s.eye, hero: s.hero, chest, flameShot: s.flameShot });
      probe('close', s);
    } else if (active.run - dt <= 42 && active.run > 42) probe('close-long', s);
    if (s.tick - sampleAt >= EVERY) {
      const step = Math.min(s.tick - sampleAt, EVERY);
      sampleAt = s.tick;
      const k = __lab.heroSeen();
      if (k) {
        w.sampled += step;
        const blind = k.whole < PIXELS, through = !blind && k.seen < PIXELS;
        if (blind) { w.blind += step; w.blindRun += step; if (w.blindRun > w.blindLongest) { w.blindLongest = w.blindRun; } if (w.blindAt.length < 12 && w.blindRun === step) w.blindAt.push({ tick: s.tick, eye: s.eye, hero: s.hero }); } else w.blindRun = 0;
        if (through) { w.through += step; w.throughRun += step; if (w.throughRun > w.throughLongest) w.throughLongest = w.throughRun; if (w.throughAt.length < 12 && w.throughRun === step) w.throughAt.push({ tick: s.tick, eye: s.eye, hero: s.hero }); if (w.throughRun === step) probe('through', s); } else w.throughRun = 0;
      }
    }
    if (s.tick - seenAt > 60) { seenAt = s.tick; __lab.fillHearts(); }
  };
  __lab.live(true);
  requestAnimationFrame(loop);
})()""".replace('EVERY', str(SEEN_EVERY)).replace('PIXELS', str(SEEN_PIXELS))


def seen_bar(w):
    """The driver's bar on the depth test: blind at most 5 % of the ticks and never over 1 s at once; THROUGH at most
    8 % and never over 2 s."""
    n = max(1, w['sampled'])
    facts = {'sampled': w['sampled'], 'blind': round(w['blind'] / n, 3), 'blind_longest_s': round(w['blindLongest'] / 60, 2),
             'through': round(w['through'] / n, 3), 'through_longest_s': round(w['throughLongest'] / 60, 2)}
    fine = w['sampled'] > 0 and w['blind'] <= .05 * n and w['blindLongest'] <= 60 and w['through'] <= .08 * n and w['throughLongest'] <= 120
    if 'raw' in w:
        raw, play, flame = w['raw'], w['play'], w['flame']
        assert raw['ticks'] == w['ticks'] == play['ticks'] + flame['ticks']
        assert raw['close'] == play['close'] + flame['close']
        for name, count in [('raw', raw), ('play', play), ('flame', flame)]:
            facts[name] = dict(ticks=count['ticks'], close=count['close'], share=round(count['close'] / max(1, count['ticks']), 4),
                               longest_s=round(count['longest'] / 60, 2), at=count['at'])
        fine = fine and play['ticks'] > 0 and play['close'] <= .03 * play['ticks'] and play['longest'] <= 42
    return facts, fine


def seen_verdict(k):
    """One picture by the depth test: ok, THROUGH or BLIND."""
    return 'BLIND' if not k or k['whole'] < SEEN_PIXELS else 'THROUGH' if k['seen'] < SEEN_PIXELS else 'ok'


def disagree(folder, depth):
    """Where blindeye (pictures' colours, the second opinion) and the depth test differ: {picture: (blindeye, depth)}."""
    got = subprocess.run(['uv', 'run', '--quiet', str(HERE / 'tools' / 'blindeye.py'), str(folder)], cwd=HERE, capture_output=True, text=True, timeout=600)
    eye = {line.split()[0]: line.split()[-1] for line in got.stdout.splitlines() if line.strip().endswith(('ok', 'THROUGH', 'HIDDEN', 'INSIDE'))}
    norm = lambda v: 'ok' if v == 'ok' else 'THROUGH' if v == 'THROUGH' else 'BLIND'
    return {name: (eye.get(name), d) for name, d in depth.items() if name in eye and norm(eye[name]) != d}


def start_wander(page):
    # Load the bot while held. Take the baseline on the first animation frame after the
    # pace restart, so the zero-time redraw at startup is never compared with a lab still.
    page.evaluate("() => __lab.drive('wanderer')")
    page.evaluate(WANDER_WATCH)
    # A screenshot hold before the first live redraw would use the lab still as the baseline.
    page.wait_for_function('() => !!window.__wander.start.live', timeout=15000)
    start = page.evaluate('() => window.__wander.start')
    print(f'forest wander start: {start}', flush=True)
    assert isinstance(start.get('still'), int) and start['live'].get('frame') == start['still'] + 1, f'missing first rig update: {start}'


def check_wander(browser, url, out):
    """The forest's WANDERER (the driver's order after the third blind player): not the walker on the road but a bot that
    roams every room and the way above for 6 minutes while the eye turns round now and then, as a person's hand does.
    Judged by the depth test (__lab.heroSeen, seen_bar: blind at most 5 % and never over 1 s, THROUGH at most 8 % and
    never over 2 s), no page error, and the picture never turning more than 4° in a tick by itself. FOREST_SEED (7) is the
    run's seed. Its strip: a picture every 2 s in --out's forest-wander/HEAD-seedN, else .local/check/..., judged again
    by blindeye (colours, the second opinion) with every picture where the two disagree."""
    built = subprocess.run(['node', 'build.mjs', '--lab'], cwd=HERE, capture_output=True, text=True, timeout=180)
    assert built.returncode == 0, f'lab build failed: {(built.stderr or built.stdout)[-400:]}'
    sys.path.insert(0, str(HERE / 'tools'))
    from site_server import site
    seed = int(os.environ.get('FOREST_SEED', '7'))
    head = subprocess.run(['git', 'rev-parse', '--short=8', 'HEAD'], cwd=HERE, capture_output=True, text=True).stdout.strip() or 'head'
    frames_dir = (out or HERE / '.local' / 'check') / 'forest-wander' / f'{head}-seed{seed}'
    frames_dir.mkdir(parents=True, exist_ok=True)
    for old in frames_dir.glob('wander-*.png'):
        old.unlink()
    with site(HERE / 'dist-lab') as lab:
        page = open_page(browser, lab + f'?lab=1&level=isle&seed={seed}', size=(1280, 720), states=('playing', 'menu', 'shore'))
        for _ in range(60):
            if page.evaluate('() => __game.state') not in ('water', 'shore'):
                break
            page.evaluate('() => __lab.advance(15, { draw: false })')
        if page.evaluate('() => __game.state') == 'menu':
            page.keyboard.press('Enter')
            page.evaluate('() => __lab.advance(5)')
        page.evaluate("() => __lab.forest('hall')")
        page.evaluate('() => __lab.advance(30)')
        start_wander(page)
        began, shot_at, turn_at, k, depth, samples = time.monotonic(), -1, 0.0, 0, {}, {}
        while time.monotonic() - began < 360:
            tick = page.evaluate("() => __lab.state('tick')")
            assert not page.problems, f'errors at tick {tick}: {page.problems[:5]}'
            now = time.monotonic() - began
            if now - turn_at > 2.5:
                turn_at, k = now, k + 1
                page.evaluate(f'() => __lab.turnView({[.9, -1.3, .5, -.6, 1.6, -.4][k % 6]}, {[.05, -.08, .1, 0, -.05, .06][k % 6]})')
            if tick // 120 > shot_at:
                shot_at = tick // 120
                # Hold one rendered frame. The screenshot can take several live ticks, especially
                # near a turn. Its name, silhouette and depth must all belong to that same frame.
                page.evaluate('() => __lab.holdFrame(true)')
                try:
                    tick, frame, pixels = page.evaluate('() => [__lab.state("tick"), __lab.viewWay().seen.frame, __lab.heroSeen()]')
                    name = f'wander-{tick:06d}.png'
                    page.screenshot(path=str(frames_dir / name))
                    assert page.evaluate('() => __lab.viewWay().seen.frame') == frame, f'frame changed during {name}'
                    samples[name] = dict(tick=tick, frame=frame, pixels=pixels)
                    depth[name] = seen_verdict(pixels)
                finally:
                    page.evaluate('() => __lab.holdFrame(false)')
            page.wait_for_timeout(250)
        page.evaluate("() => __lab.drive(null)")
        w = page.evaluate('() => window.__wander')
        (frames_dir / 'turns.json').write_text(json.dumps(w['turns']), encoding='utf-8')
        (frames_dir / 'watch.json').write_text(json.dumps({k: v for k, v in w.items() if k not in ('turns', 'probes')}), encoding='utf-8')
        pairs = [p for p in w['turns'] if not p['shot'] and not p['hand'] and p['deg'] is not None]
        if pairs:
            print(f"forest wander seed {seed}: {len(pairs)} measured turns, {w['handTurns']} by hand, {w['badIntervals']} unverified; "
                  f"first {pairs[0]}, largest callback estimate {max(pairs, key=lambda p: p['oldDeg'])}, "
                  f"largest measured {max(pairs, key=lambda p: p['deg'])}", flush=True)
        (frames_dir / 'probes.json').write_text(json.dumps(w.get('probes', []), indent=1), encoding='utf-8')
        print(f'forest wander seed {seed}: {len(w.get("probes", []))} probes of the eye where CLOSE or THROUGH began, in {frames_dir / "probes.json"}', flush=True)
        seen, fine = seen_bar(w)
        facts = {'seed': seed, 'ticks': w['ticks'], 'hidden': w['hidden'], 'near': w['near'], 'turnMax': round(w['turnMax'], 1), 'turnsOver': w['turnsOver'], 'shotCuts': w['shotCuts'], 'frameSaves': w['frameSaves'], **seen}
        facts['blindAt'], facts['throughAt'], facts['turnAt'], facts['closeAt'] = w['blindAt'], w['throughAt'], w['turnAt'], w['closeAt']
        eye, _ = blind_strip(frames_dir)
        differ = disagree(frames_dir, depth)
        facts['blindeye'], facts['disagree'] = eye, differ
        (frames_dir / 'depth-samples.json').write_text(json.dumps(samples), encoding='utf-8')
        (frames_dir / 'depth.json').write_text(json.dumps(depth), encoding='utf-8')
        print(f'forest wander seed {seed}: {w["ticks"]} ticks; depth test {seen}; picture turned at most {w["turnMax"]:.1f}° in a tick by itself, {w["turnsOver"]} ticks over 4° (and {w["shotCuts"]} in the shots of a scene, not gated); the frame rule turned past the limit {w["frameSaves"]} times: {json.dumps(w["turnAt"])}', flush=True)
        print(f'forest wander seed {seed}: blindeye (second opinion) {eye}; strip by depth {sum(v != "ok" for v in depth.values())} of {len(depth)} not ok; they disagree on {len(differ)}: {differ}', flush=True)
        print(f'forest wander seed {seed}: blind first at {w["blindAt"][:4]}; THROUGH first at {w["throughAt"][:4]}; CLOSE first at {w["closeAt"][:6]}', flush=True)
        assert w['ticks'] > 60 * 200, f'too little wandered: {facts}'
        assert pairs and not w['badIntervals'], f"unverified rig intervals: {w['badIntervals']}, see {frames_dir / 'turns.json'}"
        assert w['turnsOver'] == 0, f'the picture jumped (more than 4° in a tick by itself): {w["turnAt"]}'
        assert fine, f'the depth test found the hero unseen, or the eye in his hood, too often: {seen}'
        done(page, 'wander', **facts)


# The Listener's duel watch (isle-cave): every SEEN_EVERY ticks the depth test, with her see-through counted apart:
# ok, FOE (hidden by her alone: the player sees him through her dither), THROUGH (behind the world) or BLIND.
LISTENER_WATCH = """(() => {
  const w = window.__duel = { sampled: 0, ok: 0, foe: 0, through: 0, blind: 0, runs: { foe: 0, through: 0, blind: 0 }, longest: { foe: 0, through: 0, blind: 0 }, at: [] };
  let sampleAt = -1e9;
  const loop = () => {
    requestAnimationFrame(loop);
    const s = __lab.sight();
    if (!s || s.state !== 'playing' || s.status !== 'play' || s.part !== 'cave') return;
    if (s.tick - sampleAt < EVERY) return;
    const step = Math.min(s.tick - sampleAt, EVERY);
    sampleAt = s.tick;
    const k = __lab.heroSeen();
    if (!k) return;
    w.sampled += step;
    const kind = k.whole < PIXELS ? 'blind' : k.seen >= PIXELS ? 'ok' : k.seen + (k.foe ?? 0) >= PIXELS ? 'foe' : 'through';
    w[kind] += step;
    for (const n of ['foe', 'through', 'blind']) {
      w.runs[n] = kind === n ? w.runs[n] + step : 0;
      if (w.runs[n] === step) w.from = w.from ?? {}, w.from[n] = { tick: s.tick, eye: s.eye, hero: s.hero };
      if (w.runs[n] > w.longest[n]) { w.longest[n] = w.runs[n]; (w.worst ??= {})[n] = { ...w.from[n], to: s.tick, eyeTo: s.eye, heroTo: s.hero }; }
    }
    if (kind !== 'ok' && w.at.length < 20) w.at.push({ tick: s.tick, kind, eye: s.eye, hero: s.hero });
  };
  requestAnimationFrame(loop);
})()""".replace('EVERY', str(SEEN_EVERY)).replace('PIXELS', str(SEEN_PIXELS))


def check_listener(browser, url, out):
    """The Listener's duel eye (isle-cave): the `skilled` bot plays her first part for LISTENER_SECONDS of game time (60)
    from a quiet pocket of her hall. The depth test every SEEN_EVERY ticks (__lab.heroSeen, her see-through counted apart
    as FOE); blind at most 5 % and never over 1 s, FOE at most 20 % and never over 1.5 s.
    A picture every second in --out's listener-duel (else .local/check/...), judged again by blindeye (second opinion)."""
    built = subprocess.run(['node', 'build.mjs', '--lab'], cwd=HERE, capture_output=True, text=True, timeout=180)
    assert built.returncode == 0, f'lab build failed: {(built.stderr or built.stdout)[-400:]}'
    sys.path.insert(0, str(HERE / 'tools'))
    from site_server import site
    seconds = float(os.environ.get('LISTENER_SECONDS', '60'))
    frames_dir = (out or HERE / '.local' / 'check') / 'listener-duel'
    frames_dir.mkdir(parents=True, exist_ok=True)
    for old in frames_dir.glob('duel-*.png'):
        old.unlink()
    with site(HERE / 'dist-lab') as lab:
        page = open_page(browser, lab + '?lab=1&level=isle&seed=7', size=(1280, 720), states=('playing', 'menu', 'shore'))
        for _ in range(60):
            if page.evaluate('() => __game.state') not in ('water', 'shore'):
                break
            page.evaluate('() => __lab.advance(15, { draw: false })')
        if page.evaluate('() => __game.state') == 'menu':
            page.keyboard.press('Enter')
            page.evaluate('() => __lab.advance(5)')
        page.evaluate("() => __lab.cave('pocket')")
        page.evaluate('() => __lab.advance(30)')
        # Load the bot while paused. A slow import after live() used to give her a head start
        # and change the route even with a fixed seed.
        page.evaluate("() => __lab.drive('skilled')")
        page.evaluate(LISTENER_WATCH)
        start = page.evaluate("() => { __lab.live(true); return __lab.state('tick'); }")
        began, shot_at, depth = time.monotonic(), -1, {}
        while time.monotonic() - began < 300:
            tick = page.evaluate("() => __lab.state('tick')")
            assert not page.problems, f'errors at tick {tick}: {page.problems[:5]}'
            if tick - start > seconds * 60 or page.evaluate("() => __lab.state('status')") != 'play':
                break
            if tick // 60 > shot_at:
                shot_at = tick // 60
                name = f'duel-{tick:06d}.png'
                page.screenshot(path=str(frames_dir / name))
                k = page.evaluate('() => __lab.heroSeen()')
                depth[name] = 'BLIND' if not k or k['whole'] < SEEN_PIXELS else 'ok' if k['seen'] >= SEEN_PIXELS else 'FOE' if k['seen'] + k.get('foe', 0) >= SEEN_PIXELS else 'THROUGH'
            page.wait_for_timeout(200)
        page.evaluate("() => __lab.drive(null)")
        w = page.evaluate('() => window.__duel')
        n = max(1, w['sampled'])
        facts = {'sampled': w['sampled'], **{k: round(w[k] / n, 3) for k in ('ok', 'foe', 'through', 'blind')},
                 **{f'{k}_longest_s': round(w['longest'][k] / 60, 2) for k in ('foe', 'through', 'blind')}, 'worst': w.get('worst'), 'at': w['at'][:8]}
        eye, _ = blind_strip(frames_dir)
        norm = {'ok': 'ok', 'FOE': 'THROUGH', 'THROUGH': 'THROUGH', 'BLIND': 'BLIND'}
        differ = disagree(frames_dir, {k: norm[v] for k, v in depth.items()})
        (frames_dir / 'depth.json').write_text(json.dumps(depth), encoding='utf-8')
        print(f'listener duel: depth test {facts}', flush=True)
        print(f'listener duel: strip by depth {dict((v, list(depth.values()).count(v)) for v in ("ok", "FOE", "THROUGH", "BLIND"))}; blindeye (second opinion) {eye}; they disagree on {len(differ)}: {differ}', flush=True)
        assert w['sampled'] > 60 * 30, f'too little played: {facts}'
        assert w['blind'] <= .05 * n and w['longest']['blind'] <= 60, f'the hero unseen too often: {facts}'
        assert w['foe'] <= .2 * n and w['longest']['foe'] <= 90, f'the Listener blocks the hero too often: {facts}'
        done(page, 'listener', **facts, blindeye=eye)


def check_outside(browser, url, out):
    """The cave seen from outside (the driver's rule: seen from outside, a place is closed): pictures from the Hearth's
    east road, the shore's east end, the mountain's east shoulder and high in the air south of it, each with its draws
    (__lab.draws): no draw of the cave's inside (her hall's columns, rings, door, her body) while he is out of it. The
    pictures in --out's cave-outside (else .local/check/...), to be looked at."""
    built = subprocess.run(['node', 'build.mjs', '--lab'], cwd=HERE, capture_output=True, text=True, timeout=180)
    assert built.returncode == 0, f'lab build failed: {(built.stderr or built.stdout)[-400:]}'
    sys.path.insert(0, str(HERE / 'tools'))
    from site_server import site
    frames_dir = (out or HERE / '.local' / 'check') / 'cave-outside'
    frames_dir.mkdir(parents=True, exist_ok=True)
    views = {'hearth-road': (60, -200, None, 1, -.15), 'shore-east': (170, -352, 12, -.1, 1), 'shoulder': (210, -300, None, -1, 0),
             'glide-south': (140, -390, 60, 0, 1)}
    inner = ('cave-column', 'cave-rings', 'cave-hall-door', 'folk-listener')
    found = {}
    with site(HERE / 'dist-lab') as lab:
        page = open_page(browser, lab + '?lab=1&level=isle&seed=7', size=(1280, 720), states=('playing', 'menu', 'shore'))
        for _ in range(60):
            if page.evaluate('() => __game.state') not in ('water', 'shore'):
                break
            page.evaluate('() => __lab.advance(15, { draw: false })')
        if page.evaluate('() => __game.state') == 'menu':
            page.keyboard.press('Enter')
            page.evaluate('() => __lab.advance(5)')
        page.evaluate("() => __lab.cave('mouth')")
        page.evaluate('() => __lab.advance(10)')
        for name, (x, z, y, fx, fz) in views.items():
            at = {'x': x, 'z': z, **({'y': y} if y is not None else {})}
            page.evaluate('([at, face]) => __lab.stand({ at, face })', [at, {'fx': fx, 'fz': fz}])
            page.evaluate('() => __lab.advance(3)')
            page.screenshot(path=str(frames_dir / f'{name}.png'))
            draws = page.evaluate('() => __lab.draws()')
            text = json.dumps(draws)
            found[name] = [k for k in inner if k in text]
        # Keep the four player positions above, even when a close camera spoils the view.
        # A fixed eye sees both the west rock face and the seam where it meets the shore.
        for name, eye in {'west-rock': [75, 32, -313], 'south-west': [87, 32, -332], 'south-high': [140, 78, -332]}.items():
            page.evaluate('eye => __lab.eye(eye, [122, 23, -315])', eye)
            actual = page.evaluate('() => __lab.sight().eye')
            assert all(abs(a - b) < .05 for a, b in zip(actual, eye)), (name, eye, actual)
            page.screenshot(path=str(frames_dir / f'{name}.png'))
            text = json.dumps(page.evaluate('() => __lab.draws()'))
            found[name] = [k for k in inner if k in text]
        assert not page.problems, f'errors: {page.problems[:5]}'
    print(f'cave outside: inner draws seen from outside {found}; pictures in {frames_dir}', flush=True)
    assert not any(found.values()), f'the inside of the cave is drawn from outside: {found}'
    done(page, 'outside', found=found)


# The eye's distance to his chest (1.2 m over his feet), m: CLOSE under 2.
CHEST = '() => { const s = __lab.sight(); return Math.round(Math.hypot(s.eye[0] - s.hero[0], s.eye[1] - s.hero[1] - 1.2, s.eye[2] - s.hero[2]) * 100) / 100; }'


def check_lean(browser, url, out):
    """The eye when the hero LEANS on what stands in the forest: pressed against three giants, two roots and three rooms'
    rims (tools/lean-points.mjs), the eye turned all round in eight steps at each. Judged by the picture alone
    (tools/blindeye.py), in two strips apart (the driver's rule: the hand wins while it turns the eye, the eye turns aside
    about .3 s after it rests):
      rest  turned, let go, .8 s later: the hero seen in every picture by the depth test (__lab.heroSeen: 0 BLIND,
            0 THROUGH). The gate.
      turn  .1 s after the hand turned it: the eye may come close but never stands inside a thing (blindeye's INSIDE 0,
            the depth test cannot tell inside from behind); the rest told.
    blindeye is the second opinion on both strips; every picture where it and the depth test disagree is listed.
    The raw pictures stay in --out's forest-lean/HEAD (else .local/check/forest-lean/HEAD), to be judged again later."""
    built = subprocess.run(['node', 'build.mjs', '--lab'], cwd=HERE, capture_output=True, text=True, timeout=180)
    assert built.returncode == 0, f'lab build failed: {(built.stderr or built.stdout)[-400:]}'
    made = subprocess.run(['node', 'tools/lean-points.mjs'], cwd=HERE, capture_output=True, text=True, timeout=120)
    assert made.returncode == 0, made.stderr[-400:]
    points = json.loads(made.stdout)
    head = subprocess.run(['git', 'rev-parse', '--short=8', 'HEAD'], cwd=HERE, capture_output=True, text=True).stdout.strip() or 'head'
    sys.path.insert(0, str(HERE / 'tools'))
    from site_server import site
    base = (out or HERE / '.local' / 'check') / 'forest-lean' / head
    strips = {name: base / name for name in ('rest', 'turn')}
    for folder in strips.values():
        folder.mkdir(parents=True, exist_ok=True)
        for old in folder.glob('lean-*.png'):
            old.unlink()
    with site(HERE / 'dist-lab') as lab:
        page = open_page(browser, lab + '?lab=1&level=isle&seed=7', size=(1280, 720), states=('playing', 'menu', 'shore'))
        for _ in range(60):
            if page.evaluate('() => __game.state') not in ('water', 'shore'):
                break
            page.evaluate('() => __lab.advance(15, { draw: false })')
        if page.evaluate('() => __game.state') == 'menu':
            page.keyboard.press('Enter')
            page.evaluate('() => __lab.advance(5)')
        page.evaluate("() => __lab.forest('hall')")
        page.evaluate('() => __lab.advance(60)')
        page.wait_for_timeout(2000)
        depth, close = {'rest': {}, 'turn': {}}, {'rest': {}, 'turn': {}}
        for k, p in enumerate(points):
            page.evaluate('p => __lab.stand({ at: { x: p.x, z: p.z }, face: { fx: p.fx, fz: p.fz } })', p)
            # Pressed into it: a moment of walking at it.
            page.evaluate('() => __lab.advance(90)')
            for turn in range(8):
                name = f'lean-{k:02d}-{p["what"]}-{turn}.png'
                page.evaluate('() => __lab.turnView(Math.PI / 4, 0)')
                page.evaluate('() => __lab.advance(6)')
                page.screenshot(path=str(strips['turn'] / name))
                depth['turn'][name] = seen_verdict(page.evaluate('() => __lab.heroSeen()'))
                close['turn'][name] = page.evaluate(CHEST)
                page.evaluate('() => __lab.advance(42)')
                page.screenshot(path=str(strips['rest'] / name))
                depth['rest'][name] = seen_verdict(page.evaluate('() => __lab.heroSeen()'))
                close['rest'][name] = page.evaluate(CHEST)
            assert not page.problems, f'errors: {page.problems[:5]}'
        rest, _ = blind_strip(strips['rest'])
        turning, _ = blind_strip(strips['turn'])
        count = lambda d: {v: list(d.values()).count(v) for v in ('ok', 'THROUGH', 'BLIND')}
        by_depth = {name: count(depth[name]) for name in depth}
        differ = {name: disagree(strips[name], depth[name]) for name in strips}
        bad_rest = sorted(n for n, v in depth['rest'].items() if v != 'ok')
        print(f'forest lean on {head}: {len(points)} places; depth test at rest {by_depth["rest"]}, while turning {by_depth["turn"]}; pictures in {base}', flush=True)
        print(f'forest lean: blindeye (second opinion) at rest {rest}; while turning {turning}', flush=True)
        print(f'forest lean: not seen at rest by depth: {bad_rest}; blindeye and depth disagree: {differ}', flush=True)
        near = {name: sorted((n, d) for n, d in close[name].items() if d < 2) for name in close}
        print(f'forest lean: CLOSE (the eye within 2 m of his chest): at rest {near["rest"]}; while turning {near["turn"]}', flush=True)
        assert by_depth['rest']['ok'] == len(depth['rest']), f'at rest the depth test does not see the hero in {bad_rest}'
        assert len(near['rest']) <= .03 * len(close['rest']), f'at rest the eye stands in his hood: {near["rest"]}'
        assert turning['frames'] and not turning['inside'], f'while turning the eye stands inside a thing in {turning["inside"]} pictures: {turning}'
        done(page, 'lean', places=len(points), head=head, depth=by_depth, rest=rest, turning=turning, disagree=differ)

# Chrome's own log for the whole run, cut by part: a part that falls keeps its slice in .local/check/<part>/chrome.log,
# a part that passes keeps nothing. On a crash of the page its last lines and the memory of this Chrome are printed, so a
# rare "Target crashed" is read the first time it comes.
CHECK_LOGS = HERE / '.local' / 'check'


def chrome_memory(log):
    """This run's Chrome: its main process (the one with our log file in its command line) and the processes it started
    (page, GPU, utility): type, pid, private and working MB."""
    if os.name != 'nt':
        found = subprocess.run(['ps', '-eo', 'pid,ppid,rss,args'], capture_output=True, text=True).stdout.splitlines()
        main = {line.split()[0] for line in found if str(log) in line}
        return [line for line in found if line.split()[0] in main or line.split()[1:2] and line.split()[1] in main][:16]
    script = ("$all = Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\"; "
              "$main = @($all | Where-Object { $_.CommandLine -like '*" + str(log) + "*' } | ForEach-Object { $_.ProcessId }); "
              "$all | Where-Object { $main -contains $_.ProcessId -or $main -contains $_.ParentProcessId } | ForEach-Object { "
              "$t = if ($_.CommandLine -match '--type=([a-z-]+)') { $Matches[1] } else { 'browser' }; "
              "'{0} {1} private {2} MB, working {3} MB' -f $t, $_.ProcessId, [math]::Round($_.PrivatePageCount/1MB), [math]::Round($_.WorkingSetSize/1MB) }")
    try:
        found = subprocess.run(['powershell', '-NoProfile', '-Command', script], capture_output=True, text=True, timeout=60)
    except (OSError, subprocess.SubprocessError) as error:
        return [f'(could not ask: {error})']
    return found.stdout.splitlines()

BUILD = 'unknown build'                                  # the build the parts judge (main sets it), named in each PASS


def main():
    global BUILD
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', type=pathlib.Path)
    parser.add_argument('parts', nargs='*')
    args = parser.parse_args()
    # Only the build of HEAD is judged: a stale dist/ stops the check here, before anything runs.
    sys.path.insert(0, str(HERE / 'tools'))
    from build_stamp import require
    BUILD = require(HERE / 'dist')
    if args.out:
        args.out.mkdir(parents=True, exist_ok=True)
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        port = s.getsockname()[1]
    server = subprocess.Popen(['node', str(HERE / 'serve.mjs')], env={**os.environ, 'PORT': str(port), 'HOST': '127.0.0.1'}, stdout=subprocess.DEVNULL)
    failed = 0
    CHECK_LOGS.mkdir(parents=True, exist_ok=True)
    log = CHECK_LOGS / f'chrome-{os.getpid()}.log'
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(channel='chrome', headless=True, args=[*FLAGS, '--enable-logging', '--v=0', f'--log-file={log}'])
            for name in args.parts or ['keys', 'sprint', 'pad', 'touch', 'camera', 'focus', 'vigil', 'vigil_touch', 'ftue', 'begin', 'skip', 'second', 'menu', 'pause', 'lost', 'reloads', 'power', 'moves', 'shaders', 'streams', 'isle', 'glide', 'ground', 'day', 'summit_caption']:
                start = time.monotonic()
                offset = log.stat().st_size if log.exists() else 0
                for old in (CHECK_LOGS / name).glob('*'):
                    old.unlink()                                  # a part that passes keeps no log of an earlier fall
                try:
                    globals()[f'check_{name}'](browser, f'http://127.0.0.1:{port}/', args.out)
                except Exception as error:  # noqa: BLE001 - every part reports, the exit code tells
                    failed += 1
                    elapsed = f' after {time.monotonic() - start:.1f} s' if name in ('vigil', 'vigil_touch') else ''
                    print(f'FAIL {name}{elapsed}: {error}', flush=True)
                    # A crash of the page reads "Target crashed"; one that takes Chrome with it, "connection closed".
                    crashed = any(word in str(error).lower() for word in ('crashed', 'connection closed', 'target closed'))
                    memory = chrome_memory(log) if crashed else []
                    with open(log, 'rb') as file:
                        file.seek(offset)
                        lines = file.read().decode('utf-8', 'replace').splitlines()
                    kept = CHECK_LOGS / name
                    kept.mkdir(parents=True, exist_ok=True)
                    (kept / 'chrome.log').write_text('\n'.join(lines) + '\n', encoding='utf-8')
                    print(f'  Chrome\'s log of this part: {kept / "chrome.log"}', flush=True)
                    if crashed:
                        print('  last lines of it:\n    ' + '\n    '.join(lines[-20:]), flush=True)
                        print('  this Chrome now:\n    ' + ('\n    '.join(memory) or 'no process of it is left'), flush=True)
                finally:
                    for context in browser.contexts:
                        with suppress(Exception):                 # a crashed Chrome has no context left to close
                            context.close()
            with suppress(Exception):
                browser.close()
    finally:
        server.terminate()
        with suppress(OSError):                                   # a Chrome that fell may still hold its log a moment
            log.unlink(missing_ok=True)
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
