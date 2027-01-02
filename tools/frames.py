"""Frame run of the vigil's guardian fight in real Chrome, from his wake to the King's first words.
node build.mjs --lab, then (under the shared card lock):
  uv run --with playwright python tools/frames.py OUT.json [dist-lab]
Keys play the Keeper (walk in, strike, roll); the lab forces the guardian's phases. Per frame: the wall time between
pictures and the THREAD CPU of the page's own rAF work (from a Chrome trace), so a frame the machine took away (preemption) is told from one our script made long. Beside the run, the
machine's load: the busiest processes every second. Prints the summary; OUT.json keeps frames and load. One line says
when its Chrome runs below normal priority; the tool never changes the priority.
"""
import json, os, sys, threading, time
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE)); sys.path.insert(0, str(HERE / 'tools'))
from check import FLAGS
from bench import BELOW_NORMAL_LINE, chrome_below_normal
from site_server import site
from playwright.sync_api import sync_playwright

PLAY = '''() => { const k = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, bubbles: true }));
  let n = 0; __lab.live(true); k('KeyW', true);
  window.__hand = setInterval(() => { n++; k('KeyJ', true); setTimeout(() => k('KeyJ', false), 60);
    if (n % 9 === 0) { k('KeyA', true); k('KeyK', true); setTimeout(() => { k('KeyK', false); k('KeyA', false); }, 200); } }, 230);
  // the run's window in the trace: his wake, then four seconds of the King's step (his first words)
  // (a timer, not a frame callback: it must not add work to the frames it measures)
  let woke = false, kingAt = null; const look = setInterval(() => { try { const g = __game, e = g.enemies?.find(x => x.type === 'colossus');
    if (!woke && e?.state === 'wake') { woke = true; performance.mark('frames:wake'); }
    if (woke && g.step === 'king') kingAt ??= g.tick; if (kingAt != null && g.tick >= kingAt + 240) { performance.mark('frames:king'); clearInterval(look); } } catch (_) {} }, 20); }'''
# The guardian's phases, forced: [seconds to wait, lab orders]
PHASES = [(20, ['enemies.I.hp', 2700]), (8, ['enemies.I.hp', 1100]),
          (10, ['story.guardian.parts.shin_l', {'hp': 0, 'stage': 'broken', 'break': {'tick': 1}}], ['story.guardian.parts.shin_r', {'hp': 0, 'stage': 'broken', 'break': {'tick': 2}}]),
          (9, ['enemies.I.hp', 1])]
LINKS = '''(() => { const P = WebGL2RenderingContext.prototype, o = P.linkProgram; window.__linked = [];
  P.linkProgram = function (...a) { window.__linked.push([performance.now(), window.__game?.step, window.__game?.enemies?.find(x => x.type === 'colossus')?.state]); return o.apply(this, a); }; })();'''


def load_sampler(samples, stop):
    """The busiest processes each second (CPU % of one core), by GetProcessTimes deltas; Windows only."""
    if os.name != 'nt':
        return
    import ctypes as c
    from bench import windows_processes
    api = c.windll.kernel32
    def times():
        out = {}
        for pid, (_, name, _) in windows_processes().items():
            h = api.OpenProcess(0x1000, False, pid)
            if not h: continue
            a, b, k, u = (c.c_ulonglong() for _ in range(4))
            if api.GetProcessTimes(h, c.byref(a), c.byref(b), c.byref(k), c.byref(u)): out[pid] = (name, k.value + u.value)
            api.CloseHandle(h)
        return out
    last, at = times(), time.perf_counter()
    while not stop.wait(1):
        now, t = times(), time.perf_counter()
        busy = {}
        for pid, (name, cpu) in now.items():
            if pid in last: busy[name] = busy.get(name, 0) + (cpu - last[pid][1]) / 1e5 / (t - at)
        samples.append([t, sorted(([n, round(v)] for n, v in busy.items() if v >= 20), key=lambda x: -x[1])[:6]])
        last, at = now, t


def read_trace(cdp, page):
    done = {}
    cdp.on('Tracing.tracingComplete', lambda e: done.update(e))
    cdp.send('Tracing.end')
    while 'stream' not in done: page.wait_for_timeout(200)
    chunks = []
    while True:
        r = cdp.send('IO.read', {'handle': done['stream'], 'size': 1 << 22}); chunks.append(r['data'])
        if r.get('eof'): break
    return json.loads(''.join(chunks))['traceEvents']


def main(out, dist='dist-lab'):
    sys.path.insert(0, str(HERE / 'tools'))
    from build_stamp import require
    print(f'build: {require(HERE / dist)}', flush=True)       # only the build of HEAD is judged
    samples, stop = [], threading.Event()
    with site(HERE / dist) as url, sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome', headless=True, args=FLAGS)
        page = browser.new_page(viewport={'width': 1440, 'height': 810}); errors = []
        page.on('pageerror', lambda x: errors.append(str(x))); page.add_init_script(LINKS)
        page.goto(f'{url}?lab=1&seed=7&level=vigil&step=colossus', wait_until='domcontentloaded')
        page.wait_for_function("window.__lab && window.__game && __game.step === 'colossus'", timeout=60000); page.wait_for_timeout(2500)
        # A player has pressed keys and seen the HUD long before the wake.
        page.keyboard.press('Space'); page.evaluate('() => __lab.advance(1)'); page.wait_for_timeout(3000)
        cdp = page.context.new_cdp_session(page)
        cdp.send('Tracing.start', {'traceConfig': {'includedCategories': ['devtools.timeline', 'blink.user_timing'], 'recordMode': 'recordAsMuchAsPossible'}, 'transferMode': 'ReturnAsStream'})
        threading.Thread(target=load_sampler, args=(samples, stop), daemon=True).start()
        # The trace clock against perf_counter (both QueryPerformanceCounter on Windows): one mark at a known time.
        sync = time.perf_counter(); page.evaluate("() => performance.mark('frames:sync')"); sync = (sync + time.perf_counter()) / 2
        page.evaluate(PLAY)
        for wait, *orders in PHASES:
            page.wait_for_timeout(wait * 1000)
            i = page.evaluate("() => __game.enemies.findIndex(e => e.type === 'colossus')")
            for key, value in orders:
                if i >= 0: page.evaluate('([k, v]) => __lab.set(k, v)', [key.replace('I', str(i)), value])
        t0 = time.time()
        while time.time() - t0 < 70 and not page.evaluate("() => performance.getEntriesByName('frames:king').length"): page.wait_for_timeout(1000)
        page.wait_for_timeout(500)
        events = read_trace(cdp, page); stop.set()
        linked = page.evaluate('() => window.__linked')
        below = chrome_below_normal()
        woke = page.evaluate("() => performance.getEntriesByName('frames:wake')[0]?.startTime ?? Infinity")
        browser.close()
    marks = {e['name']: e['ts'] for e in events if e.get('name', '').startswith('frames:')}
    if 'frames:wake' not in marks or 'frames:king' not in marks: print('marks in the trace:', marks)
    offset = marks['frames:sync'] / 1e6 - sync
    a, z = marks.get('frames:wake', 0), marks.get('frames:king', float('inf'))
    # One picture's frame callbacks run back to back: they are one frame.
    calls = sorted((e['ts'], e['dur'], e.get('tdur', 0)) for e in events if e.get('name') == 'FireAnimationFrame' and e.get('ph') == 'X' and a <= e['ts'] <= z)
    fire = []
    for ts, d, c in calls:
        if fire and ts <= fire[-1][0] + fire[-1][1] * 1000 + 1000: fire[-1] = (fire[-1][0], (ts + d - fire[-1][0]) / 1000, fire[-1][2] + c / 1000)
        else: fire.append((ts, d / 1000, c / 1000))
    frames = [{'at': (ts - a) / 1e6, 'wall': (ts - fire[i - 1][0]) / 1000 if i else 0, 'js': d, 'cpu': c} for i, (ts, d, c) in enumerate(fire)]
    def load_at(ts):
        t = ts / 1e6 - offset
        near = min(samples, key=lambda s: abs(s[0] - t), default=None)
        return near[1] if near and abs(near[0] - t) < 1.5 else []
    long = [dict(f, load=load_at(fire[i][0])) for i, f in enumerate(frames) if f['wall'] > 50]
    cpu = sorted(f['cpu'] for f in frames)
    summary = {'frames': len(frames), 'seconds': round((z - a) / 1e6, 1) if fire else 0, 'cpu_max': round(cpu[-1], 1) if cpu else None,
               'cpu_p99': round(cpu[int(len(cpu) * .99)], 1) if cpu else None, 'wall_over_25': sum(f['wall'] > 25 for f in frames),
               'wall_over_50': len(long), 'links_in_play': sum(1 for l in linked if l[0] > woke),
               'errors': errors}
    json.dump({'summary': summary, 'frames': frames, 'long': long, 'load': samples, 'links': linked}, open(out, 'w'))
    print(json.dumps(summary))
    if below: print(BELOW_NORMAL_LINE)
    for f in long: print(f"  {f['at']:6.1f} s wall {f['wall']:5.0f} ms, our cpu {f['cpu']:4.1f} ms, load {' '.join(f'{n}={v}' for n, v in f['load'][:4])}")


if __name__ == '__main__':
    main(*sys.argv[1:])
