"""Measure the built game in the same speed page a player opens."""
import argparse
from contextlib import contextmanager
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import secrets
import shlex
import subprocess
import sys
import tarfile
import tempfile
import time

from site_server import site

HERE = Path(__file__).resolve().parents[1]
DEVICES = HERE / 'tools' / 'devices.json'
BASELINE = HERE / 'tools' / 'bench-baseline.json'
PIN = '1.66.0'
CHECK_WAIT = 600
ROUTE_SECONDS = 650  # speed.js route v5 is a whole first launch: about 270 s on a steady card, more on a slow one.
DEVICE_TIMEOUT = ROUTE_SECONDS + 180  # Load and card measurement before the route; slow on WebKit and slowed CPUs.
NOTES = ('emulated size, not a phone', 'Playwright WebKit is not Safari', 'no iPhone was measured')
# `--route horde` measures the vigil's crowd instead of the whole first launch;
# `--route border` the glide from the yard's tower over the border to the Hearth, with draws, triangles and memory.
ROUTE = {'name': 'first', 'stream': 'cold'}
PYTHON = re.compile(r'pythonw?(?:\d+(?:\.\d+)*)?', re.I)


def windows_processes():
    import ctypes as c
    from ctypes import wintypes as w

    class Entry(c.Structure):
        _fields_ = [('size', w.DWORD), ('usage', w.DWORD), ('pid', w.DWORD), ('heap', c.c_size_t),
                    ('module', w.DWORD), ('threads', w.DWORD), ('parent', w.DWORD),
                    ('priority', w.LONG), ('flags', w.DWORD), ('name', w.WCHAR * 260)]

    class CommandLine(c.Structure):
        _fields_ = [('length', w.USHORT), ('capacity', w.USHORT), ('text', c.c_void_p)]

    api = c.WinDLL('kernel32', use_last_error=True)
    api.CreateToolhelp32Snapshot.argtypes = (w.DWORD, w.DWORD)
    api.CreateToolhelp32Snapshot.restype = w.HANDLE
    for seek in (api.Process32FirstW, api.Process32NextW):
        seek.argtypes = (w.HANDLE, c.POINTER(Entry))
        seek.restype = w.BOOL
    api.CloseHandle.argtypes = (w.HANDLE,)
    api.OpenProcess.argtypes = (w.DWORD, w.BOOL, w.DWORD)
    api.OpenProcess.restype = w.HANDLE
    query = c.WinDLL('ntdll').NtQueryInformationProcess
    query.argtypes = (w.HANDLE, w.ULONG, c.c_void_p, w.ULONG, c.POINTER(w.ULONG))
    query.restype = w.LONG

    def command_line(pid):
        process = api.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
        if not process:
            return ''
        try:
            size = w.ULONG()
            query(process, 60, None, 0, c.byref(size))  # ProcessCommandLineInformation
            if not size.value:
                return ''
            data = c.create_string_buffer(size.value)
            if query(process, 60, data, size, None) != 0:
                return ''
            line = CommandLine.from_buffer(data)
            return c.wstring_at(line.text, line.length // 2) if line.length else ''
        finally:
            api.CloseHandle(process)

    snapshot = api.CreateToolhelp32Snapshot(2, 0)  # TH32CS_SNAPPROCESS
    if snapshot == c.c_void_p(-1).value:
        raise c.WinError(c.get_last_error())
    processes = {}
    try:
        entry = Entry(size=c.sizeof(Entry))
        available = api.Process32FirstW(snapshot, c.byref(entry))
        while available:
            name = entry.name.lower().removesuffix('.exe')
            args = command_line(entry.pid) if name == 'py' or PYTHON.fullmatch(name) else ''
            processes[entry.pid] = entry.parent, name, args
            available = api.Process32NextW(snapshot, c.byref(entry))
    finally:
        api.CloseHandle(snapshot)
    return processes


BELOW_NORMAL_LINE = 'Chrome runs below normal priority: wall times of this run are not a measure; thread CPU is.'


def chrome_below_normal():
    """True when a chrome.exe started by this process runs below Normal priority (Windows). Only reads the class."""
    if os.name != 'nt':
        return False
    import ctypes as c
    HANDLE = c.c_void_p
    api = c.WinDLL('kernel32', use_last_error=True)
    api.OpenProcess.argtypes = (c.c_ulong, c.c_int, c.c_ulong)
    api.OpenProcess.restype = HANDLE
    api.GetPriorityClass.argtypes = (HANDLE,)
    api.GetPriorityClass.restype = c.c_ulong
    api.CloseHandle.argtypes = (HANDLE,)
    api.CloseHandle.restype = c.c_int
    table, mine, below = windows_processes(), {os.getpid()}, False
    grew = True
    while grew:
        grew = False
        for pid, (parent, name, _) in table.items():
            if parent in mine and pid not in mine:
                mine.add(pid)
                grew = True
                if name == 'chrome':
                    process = api.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
                    if process:
                        below |= api.GetPriorityClass(process) in (0x40, 0x4000)  # IDLE, BELOW_NORMAL
                        api.CloseHandle(process)
    return below


def unix_processes():
    command = ['ps', '-axww', '-o', 'pid=', '-o', 'ppid=', '-o', 'ucomm=', '-o', 'args=']
    output = subprocess.check_output(command, text=True, errors='replace')
    processes = {}
    for line in output.splitlines():
        fields = line.split(maxsplit=3)
        if len(fields) >= 3 and fields[0].isdigit() and fields[1].isdigit():
            pid, parent, name = fields[:3]
            processes[int(pid)] = int(parent), name, fields[3] if len(fields) == 4 else ''
    return processes


def check_script(command):
    if not any(name in command.lower() for name in ('bench.py', 'check.py', 'smoke.py')):
        return None
    try:
        args = iter(shlex.split(command, posix=os.name != 'nt')[1:])
        for arg in args:
            if arg in ('-c', '-m', '-'):
                return None
            if arg == '--':
                arg = next(args, '')
            elif arg in ('-W', '-X'):
                next(args, None)
                continue
            elif arg.startswith('-'):
                continue
            name = Path(arg.strip('"')).name.lower()
            return name if name in ('bench.py', 'check.py', 'smoke.py') else None
    except ValueError:
        return None
    return None


def active_checks():
    processes = windows_processes() if os.name == 'nt' else unix_processes()

    # A Python launcher or venv redirector can carry the same command line as its child.
    own = set()
    pid = os.getpid()
    while pid in processes and pid not in own:
        own.add(pid)
        pid = processes[pid][0]
    # Any browser check on this machine counts, also of another checkout or project: they share the card.
    return {pid: f'{name} {script}' for pid, (_, name, args) in processes.items()
            if pid not in own and (name == 'py' or PYTHON.fullmatch(name)) and (script := check_script(args))}


@contextmanager
def bench_slot():
    if sys.platform != 'darwin':
        yield
        return
    # All Mac checkouts of this account share the card and the lock.
    import fcntl
    with (Path.home() / '.ruin-isle-bench.lock').open('a+b') as file:
        try:
            fcntl.flock(file, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError as error:
            raise RuntimeError('Another benchmark already owns this Mac.') from error
        yield


# bench.py and smoke.py take this one lock (a folder made at once or not at all), so two of them started together queue
# instead of each waiting ten minutes for the other. check.py takes no lock and waits for nobody: it is waited for.
CHECK_LOCK = Path(tempfile.gettempdir()) / 'ruin-isle-browser-checks.lock'
held_lock = False


FRESH_LOCK = 10   # seconds a lock may stand without its pid file: its maker is writing it


def lock_owner_runs(pid):
    """The pid in a lock still is a bench or smoke run (a pid reused by another program keeps no lock alive)."""
    processes = windows_processes() if os.name == 'nt' else unix_processes()
    if pid not in processes:
        return False
    _, name, args = processes[pid]
    script = check_script(args) if (name == 'py' or PYTHON.fullmatch(name)) else None
    return bool(script) and any(tool in script for tool in ('bench.py', 'smoke.py'))


def lock_stale():
    """The lock's pid (None if it has none yet) and whether it is left over: its run is gone, or it has had no pid
    file for FRESH_LOCK seconds (a run killed between making the folder and writing its pid)."""
    try:
        owner = int((CHECK_LOCK / 'pid').read_text(encoding='utf-8'))
    except (OSError, ValueError):
        owner = None
    if owner is None:
        try:
            return None, time.time() - CHECK_LOCK.stat().st_mtime > FRESH_LOCK
        except OSError:
            return None, False                      # gone meanwhile: the next mkdir tells
    return owner, not lock_owner_runs(owner)


def clear_stale_lock(owner):
    """Takes a left-over lock away by renaming it (only one waiter can win the rename); if what was renamed is not the
    lock judged stale (another waiter made a new one meanwhile), it is put back."""
    away = CHECK_LOCK.with_name(f'{CHECK_LOCK.name}.stale-{os.getpid()}-{secrets.token_hex(4)}')
    try:
        CHECK_LOCK.rename(away)
    except OSError:
        return                                      # another waiter took it first
    try:
        now = int((away / 'pid').read_text(encoding='utf-8'))
    except (OSError, ValueError):
        now = None
    if now != owner and now is not None and lock_owner_runs(now):
        try:
            away.rename(CHECK_LOCK)                 # a new, live lock: give it back
            return
        except OSError:
            pass
    for item in (away / 'pid', away):
        try:
            item.unlink() if item.name == 'pid' else item.rmdir()
        except OSError:
            pass


def take_check_lock(end):
    global held_lock
    if held_lock:
        return
    told = False
    while True:
        try:
            CHECK_LOCK.mkdir()
            (CHECK_LOCK / 'pid').write_text(str(os.getpid()), encoding='utf-8')
            held_lock = True
            import atexit
            atexit.register(drop_check_lock)
            return
        except FileExistsError:
            owner, stale = lock_stale()
            if stale:
                clear_stale_lock(owner)
                continue
        left = end - time.monotonic()
        if left <= 0:
            raise RuntimeError(f'Another bench or smoke still holds {CHECK_LOCK} after 10 minutes')
        if not told:
            print(f'Waiting up to 10 minutes for another bench or smoke run ({CHECK_LOCK})', file=sys.stderr, flush=True)
            told = True
        time.sleep(min(2, left))


def drop_check_lock():
    """This run's own lock only: the pid in it is ours."""
    global held_lock
    if not held_lock:
        return
    held_lock = False
    try:
        if int((CHECK_LOCK / 'pid').read_text(encoding='utf-8')) != os.getpid():
            return
    except (OSError, ValueError):
        return
    for item in (CHECK_LOCK / 'pid', CHECK_LOCK):
        try:
            item.unlink() if item.name == 'pid' else item.rmdir()
        except OSError:
            pass


def wait_for_checks():
    """The lock among bench and smoke, then no check.py of this machine still drawing (until the process ends)."""
    end = time.monotonic() + CHECK_WAIT
    take_check_lock(end)
    waiting = False
    while others := {pid: program for pid, program in active_checks().items() if 'check.py' in program}:
        left = end - time.monotonic()
        busy = '\n'.join(f'  pid {pid}: {program}' for pid, program in others.items())
        if left <= 0:
            raise RuntimeError(f'Other browser checks still run after 10 minutes:\n{busy}')
        if not waiting:
            # Say which ones, so a wait for a job of another project is not taken for a hang.
            print(f'Waiting up to 10 minutes for other browser checks on this machine:\n{busy}', file=sys.stderr, flush=True)
            waiting = True
        time.sleep(min(2, left))


TRACE_CATEGORIES = ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame',
                    'v8', 'v8.execute', 'disabled-by-default-v8.cpu_profiler', 'disabled-by-default-v8.gc', 'blink', 'loading',
                    'gpu', 'toplevel']


def run_browser(playwright, url, device, flags, result):
    kind = device['browser']
    # A cold card on every run: Chrome keeps compiled shaders in a disk cache; without it each launch compiles all of
    # them, as a new player's first launch does.
    flags = [*flags, '--disable-gpu-shader-disk-cache'] if ROUTE.get('cold_card') else flags
    browser = (playwright.chromium.launch(channel='chrome', headless=True, args=flags)
               if kind == 'chrome' else playwright.webkit.launch(headless=True))
    try:
        result['browser_version'] = browser.version
        width, height = device['width'], device['height']
        context = browser.new_context(viewport=dict(width=width, height=height), screen=dict(width=width, height=height),
                                      device_scale_factor=device['ratio'], has_touch=device['touch'], is_mobile=device['touch'])
        page = context.new_page()
        if kind == 'chrome' and device['slow'] != 1:
            cdp = context.new_cdp_session(page)
            cdp.send('Emulation.setCPUThrottlingRate', {'rate': device['slow']})
        label = 'Chrome' if kind == 'chrome' else 'Playwright WebKit'
        info = dict(emulated=True, webkit=kind == 'webkit', browser=f'{label} {browser.version}')
        page.add_init_script(f'window.__speedDevice = {json.dumps(info)};')
        # The isle streams the full picture of a part: `--stream slow` has the server send each of its files 4 s late
        # (see local_runs), `fail` refuses them.
        if ROUTE['stream'] == 'fail':
            page.route('**/isle-*.png', lambda route: route.abort())
        # --trace FILE: a Chrome trace of the whole run, from before the page loads (JS with its call stacks, collection,
        # decoding, the card's work), for chrome://tracing or the Performance panel. It costs time of its own.
        tracing = kind == 'chrome' and ROUTE.get('trace')
        if tracing:
            browser.start_tracing(page=page, path=ROUTE['trace'], categories=TRACE_CATEGORIES)
        page.goto(url + '?lab=bench' + ('' if ROUTE['name'] == 'first' else '&route=' + ROUTE['name']) + ('&why' if ROUTE.get('why') else '') + ('&fresh' if ROUTE.get('fresh') else ''),
                  wait_until='commit')
        page.wait_for_function("window.__speed?.state === 'ready'", timeout=60000)
        page.get_by_role('button', name='Measure speed', exact=True).click()
        page.wait_for_function("window.__speed?.state === 'done'", polling=500, timeout=DEVICE_TIMEOUT * 1000)
        result.update(page.evaluate('window.__speed.result'))
        result['browser'] = kind
        if tracing:
            browser.stop_tracing()
            tracing = False
        if kind == 'chrome' and not run_browser.warned and chrome_below_normal():
            run_browser.warned = True
            print(BELOW_NORMAL_LINE, file=sys.stderr, flush=True)
    finally:
        browser.close()


run_browser.warned = False


def device_report(device):
    return dict(device=device['name'], browser=device['browser'], browser_version=None, card='hidden',
                width=device['width'], height=device['height'], ratio=device['ratio'], cpu_throttle=device['slow'],
                notes=NOTES)


def local_runs(devices):
    from playwright.sync_api import Error, sync_playwright

    sys.path.insert(0, str(HERE))
    from check import FLAGS

    results = []
    late = ('isle-', 4) if ROUTE['stream'] == 'slow' else None
    with bench_slot(), site(HERE / 'dist', late) as url, sync_playwright() as playwright:
        wait_for_checks()
        for device in devices:
            result = device_report(device)
            try:
                run_browser(playwright, url, device, FLAGS, result)
            except (Error, OSError) as error:
                result.update(valid=False, error=str(error))
            results.append(result)
    return results


def mac_runs(devices):
    host = os.environ.get('RUIN_MAC_HOST')
    if not host:
        return [dict(device_report(d), valid=False, error='Set RUIN_MAC_HOST to run Mac devices.') for d in devices]
    directory = os.environ.get('RUIN_MAC_DIR') or '~/src/ruin-isle-bench/lab'
    if directory.startswith('~/'):
        directory = '"$HOME"/' + shlex.quote(directory[2:])
    else:
        directory = shlex.quote(directory)
    run_dir = f'{directory}/run-{int(time.time())}-{secrets.token_hex(8)}'
    names = ','.join(d['name'] for d in devices)
    remote = (f'cd {run_dir} && tar -xzf - && '
              f'RUIN_BENCH_REMOTE=1 uv run --no-project --with playwright=={PIN} '
              f'python tools/bench.py --device {shlex.quote(names)} --route {ROUTE["name"]} --json -')
    with tempfile.TemporaryFile() as stream:
        with tarfile.open(fileobj=stream, mode='w:gz') as archive:
            for item in ('dist', 'check.py', 'tools'):
                archive.add(HERE / item, arcname=item, filter=archive_file)
        stream.seek(0)
        subprocess.run(['ssh', '--', host, f'mkdir -p -- {directory} && mkdir -- {run_dir}'],
                       stdin=subprocess.DEVNULL, check=True, timeout=15)
        try:
            timeout = CHECK_WAIT + len(devices) * (DEVICE_TIMEOUT + 60) + 60
            response = subprocess.run(['ssh', '--', host, remote], stdin=stream, stdout=subprocess.PIPE, timeout=timeout)
        finally:
            # A failed extraction or timed-out SSH must not leave this run's files behind.
            try:
                subprocess.run(['ssh', '--', host, f'rm -rf -- {run_dir}'], stdin=subprocess.DEVNULL,
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True, timeout=15)
            except (OSError, subprocess.SubprocessError) as error:
                print(f'Warning: could not clean up Mac benchmark folder {run_dir}: {error}', file=sys.stderr)
    if response.returncode not in (0, 1) or not response.stdout:
        raise RuntimeError(f'Mac benchmark returned exit code {response.returncode} without a usable report.')
    results = json.loads(response.stdout)
    if [r['device'] for r in results] != [d['name'] for d in devices]:
        raise RuntimeError('Mac benchmark returned different device names.')
    return results


def archive_file(info):
    # Caches and local baselines are not inputs to the Mac run.
    if '__pycache__' in Path(info.name).parts or Path(info.name).name == BASELINE.name:
        return None
    return info


def baseline_key(device):
    """Each route keeps its own baselines: a horde run never replaces the first launch's."""
    return device if ROUTE['name'] == 'first' else f"{device}@{ROUTE['name']}"


def compare(result, previous):
    if not result.get('valid'):
        return False, ''
    match = (previous and result['card'] != 'hidden' and result['card'] == previous['card']
             and result['browser'] == previous['browser'])
    if not match:
        return False, 'no baseline for this card'
    if previous['routeVersion'] != result['routeVersion']:
        return False, 'route version changed'
    p95 = result['p95'] - previous['p95']
    share = result['missedShare'] - previous['missedShare']
    longest = result['longest'] - previous['longest']
    bad = ((result['p95'] > previous['p95'] + 2 and result['p95'] > previous['p95'] * 1.2)
           or result['missedShare'] > previous['missedShare'] + .02
           or (result['longest'] > 100 >= previous['longest']))
    delta = f'p95 {p95:+.2f} ms, misses {share * 100:+.2f} pp, pause {longest:+.2f} ms'
    return bad, ('REGRESSION: ' if bad else '') + delta


def keep(results, previous):
    head = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=HERE, text=True).strip()
    fields = ('browser', 'browser_version', 'card', 'routeVersion', 'fps', 'p50', 'p95', 'p99', 'missedShare',
              'longest', 'screenHz', 'coldMs', 'picture', 'slow')
    date = datetime.now(timezone.utc).date().isoformat()
    for result in results:
        previous[baseline_key(result['device'])] = dict(date=date, head=head, **{name: result[name] for name in fields})
    temporary = BASELINE.with_suffix('.tmp')
    temporary.write_text(json.dumps(previous, indent=2) + '\n', encoding='utf-8')
    temporary.replace(BASELINE)


def print_table(results, stream):
    print('Device | Browser version | Size @ DPR | CPU | Graphics card | Hz | Pictures/s | Missed | p95 | Pause | Ready | Result / baseline', file=stream)
    for r in results:
        measured = r.get('valid')
        numbers = (f"{r['screenHz']} | {r['fps']} | {r['missedShare']:.2%} | {r['p95']} ms | "
                   f"{r['longest']} ms | {r['coldMs']} ms" if measured else '- | - | - | - | - | -')
        result = r['verdict'] + ' / ' + r['baseline'] if measured else ' '.join(r['error'].splitlines())
        print(f"{r['device']} | {r['browser']} {r['browser_version'] or 'unknown'} | "
              f"{r['width']}x{r['height']} @{r['ratio']} | {r['cpu_throttle']}x | {r['card']} | {numbers} | {result}", file=stream)
    for r in results:
        for part in r.get('parts') or []:
            if part.get('calls'):
                print(f"{r['device']} · {part['name']}: most {part['calls']} draws, {part['triangles']} triangles, "
                      f"{part['megabytes']} MB; longest {part['longest']} ms", file=stream)
            for gap in part.get('long') or []:
                print(f"{r['device']} · {part['name']}: {gap['ms']} ms at {gap['at']} s ({gap['why']}, game {gap['game']} ms)", file=stream)
        if r.get('fresh'):
            print(f"{r['device']} · fresh shaders (seed {r['fresh']['seed']}): {r['fresh']['fresh']} new to the driver, "
                  f"{r['fresh']['same']} left as they were", file=stream)
    print('; '.join(NOTES) + '.', file=stream)


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--device', help='Comma-separated device names from tools/devices.json')
    parser.add_argument('--json', type=Path, metavar='FILE', help='Write JSON to FILE, or use - for stdout')
    parser.add_argument('--keep', action='store_true', help='Save the measured devices as a local baseline')
    parser.add_argument('--route', choices=('first', 'horde', 'border', 'yard', 'strike', 'isle'), default='first',
                        help='first: the whole first launch; horde: the vigil crowd; '
                             'border: the glide from the yard\'s tower to the Hearth, over the border of two parts; '
                             'yard: the worst case of the yard\'s toys, 48 cells, a falling tree, five gourds, eight foes; '
                             'strike: a chain of three strikes every second in the meadow\'s bowl, blade of light then plain steel; '
                             'isle: the isle\'s places of the hour, grass walk, court fight, stair, sunrise film, first flight, Hearth square')
    parser.add_argument('--stream', choices=('cold', 'slow', 'fail'), default='cold',
                        help='the files the isle streams: cold (fresh, as fast as they come), slow (4 s late), fail (refused)')
    parser.add_argument('--why', action='store_true', help='also say why pictures were missed (as /?lab=bench&why)')
    parser.add_argument('--cold-card', action='store_true',
                        help='Chrome without its shader disk cache: every run compiles every shader, as a first launch')
    parser.add_argument('--trace', type=Path, metavar='FILE',
                        help='write a Chrome trace of the run (one device, Chrome only) to FILE')
    parser.add_argument('--fresh', action='store_true',
                        help='every shader new to the graphics driver too (as /?lab=bench&fresh): its own cache '
                             'outlives the browser, so --cold-card alone measures a warm driver after the first run')
    args = parser.parse_args()
    ROUTE['fresh'] = args.fresh
    ROUTE['trace'] = str(args.trace) if args.trace else None
    ROUTE['name'] = args.route
    ROUTE['why'] = args.why
    ROUTE['cold_card'] = args.cold_card
    ROUTE['stream'] = args.stream
    remote = os.environ.get('RUIN_BENCH_REMOTE') == '1'
    devices = json.loads(DEVICES.read_text(encoding='utf-8'))
    by_name = {d['name']: d for d in devices}
    names = list(dict.fromkeys(args.device.split(','))) if args.device else [d['name'] for d in devices if d['where'] == 'here']
    if any(name not in by_name for name in names):
        parser.error('Choose from ' + ', '.join(by_name))
    if not (HERE / 'dist' / 'index.html').is_file():
        parser.error('dist/index.html is missing. Run npm run build first.')
    here = [by_name[name] for name in names if remote or by_name[name]['where'] == 'here']
    mac = [by_name[name] for name in names if not remote and by_name[name]['where'] == 'mac']
    rows = {}
    for run, group in ((local_runs, here), (mac_runs, mac)):
        if not group:
            continue
        try:
            rows.update((row['device'], row) for row in run(group))
        except (OSError, RuntimeError, ValueError, subprocess.SubprocessError) as error:
            rows.update((d['name'], dict(device_report(d), valid=False, error=str(error))) for d in group)
    results = [rows[name] for name in names]
    failed = any(not result.get('valid') for result in results)
    try:
        if not remote:
            previous = json.loads(BASELINE.read_text(encoding='utf-8')) if BASELINE.exists() else {}
            for result in results:
                bad, result['baseline'] = compare(result, previous.get(baseline_key(result['device'])))
                failed |= bad
            if args.keep and all(result.get('valid') for result in results):
                keep(results, previous)
                print(f'Saved {BASELINE}', file=sys.stderr)
        stdout_json = args.json == Path('-')
        if not remote:
            print_table(results, sys.stderr if stdout_json else sys.stdout)
        if args.json is not None:
            data = json.dumps(results, indent=2, ensure_ascii=True, allow_nan=False) + '\n'
            if stdout_json:
                print(data, end='')
            else:
                args.json.write_text(data, encoding='utf-8')
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        print(error, file=sys.stderr)
        return 1
    return int(failed)


if __name__ == '__main__':
    sys.exit(main())

