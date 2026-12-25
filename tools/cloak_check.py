"""Every 2 ticks over the sacrifice (once the cloak is Tavi's) and the shore: does any point of his arms, the hilt and
blade in his hand or his lantern come through the cloak's back? Exit 1 on a fault.

node build.mjs --lab && uv run --no-project --with playwright python tools/cloak_check.py

A point counts when a ray straight back from it misses the cloth and one straight ahead hits it (the lab's
clothCheck). The blown cloth of the fall has no back and is not checked; a cloak lying or held in a fist neither.
"""
import sys, time
from pathlib import Path
sys.path.insert(0, str(Path('tools').resolve())); sys.path.insert(0, str(Path('.').resolve()))
from play import REFUSE_LOCK
from check import FLAGS
from site_server import site
from playwright.sync_api import sync_playwright
faults, frames = [], 0
with site(Path('dist-lab')) as url, sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=FLAGS, headless=True); page = b.new_page(viewport={'width': 480, 'height': 270})
    page.add_init_script(REFUSE_LOCK); page.on('pageerror', lambda e: print('pageerror', e))
    page.goto(url + '?lab=1&seed=7&level=vigil&step=fall&quiet', timeout=120000, wait_until='domcontentloaded')
    for _ in range(120):
        if page.evaluate("() => typeof __lab") == 'object' and page.evaluate("() => window.__game?.state") in ('prologue', 'playing'): break
        time.sleep(1)
    page.evaluate('() => __lab.advance(980, {draw: false})')
    tick = 980
    while True:
        page.evaluate('() => __lab.advance(2)'); tick += 2; frames += 1
        f = page.evaluate('() => __lab.clothCheck()')
        faults += [(tick, x) for x in f]
        st = page.evaluate("() => [window.__game?.state, __lab.state('step')]")
        if st[0] != 'prologue' or tick > 2100: break
    print('sacrifice to tick', tick, 'state', st)
    page.keyboard.press('KeyW')
    for _ in range(90):
        if page.evaluate("() => window.__game?.state") == 'shore': break
        page.evaluate('() => __lab.advance(30)'); time.sleep(.5)
    shore = 0
    while page.evaluate("() => window.__game?.state") == 'shore' and shore < 1200:
        page.evaluate('() => __lab.advance(2)'); shore += 2; frames += 1
        faults += [('shore+' + str(shore), x) for x in page.evaluate('() => __lab.clothCheck()')]
    print('shore frames', shore // 2)
    b.close()
print('frames checked', frames, 'faults', len(faults))
from collections import Counter
print(Counter(x for _, x in faults).most_common(12))
print([f for f in faults][:20])
if shore == 0:
    print('the shore was never reached: nothing there was checked')
sys.exit(1 if faults or shore == 0 else 0)
