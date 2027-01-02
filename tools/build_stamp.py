"""What a build is of (build.mjs writes dist/build.json and dist-lab/build.json) and whether a check may judge it.

A check judges only the build of the commit it runs at: `require(directory)` stops at once when the build has no stamp,
names another commit than HEAD, or the game's files (src/, public/, build.mjs) changed after it was made. It gives the
short label of the build, for the PASS lines. `describe(directory)` gives the label of a build measured on purpose
(views --root an old build).
"""
import json
import os
import subprocess
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GAME = ('src', 'public', 'build.mjs')


def _git(*args):
    try:
        return subprocess.run(['git', *args], cwd=ROOT, capture_output=True, text=True, check=True).stdout.rstrip()
    except (OSError, subprocess.CalledProcessError):
        return ''


def _stamp(directory):
    try:
        return json.loads((Path(directory) / 'build.json').read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return None


def describe(directory):
    """The label of a build: its commit, short, and '+changes' when it was made from a tree with changes."""
    stamp = _stamp(directory)
    if not stamp:
        return 'unknown build'
    return stamp['commit'][:8] + ('+changes' if stamp.get('changed') else '')


def problem(directory):
    """Why this build may not be judged at HEAD, in one sentence, or None."""
    directory = Path(directory)
    stamp, head = _stamp(directory), _git('rev-parse', 'HEAD')
    name = directory.name
    if not stamp:
        return f'{name}/ has no build stamp (build.json), HEAD is {head[:8]}: build first'
    if head and stamp.get('commit') != head:
        return f'{name}/ is of {stamp.get("commit", "?")[:8]}, HEAD is {head[:8]}: build first'
    made = datetime.fromisoformat(stamp['at'].replace('Z', '+00:00')).timestamp()
    for line in _git('status', '--porcelain', '--', *GAME).splitlines():
        path = ROOT / line[3:].strip().strip('"')
        files = [path] if path.is_file() else [f for f in path.rglob('*') if f.is_file()] if path.is_dir() else []
        if any(f.stat().st_mtime > made for f in files):
            return f'{name}/ is of {stamp["commit"][:8]}, but {line[3:].strip()} changed after it was built: build first'
    return None


def require(directory):
    """Stop the check at once unless the build may be judged at HEAD; else give its label."""
    why = problem(directory)
    if why:
        print(why, flush=True)
        sys.exit(2)
    return describe(directory)
