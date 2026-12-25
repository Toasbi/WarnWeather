"""The builds the rig runs: a fixture's, made in a temporary worktree, so that neither the working files
nor their build/ change.

A fixture build's clock stands still at the fixture's time. The rig's runs, on a watch set to that time,
so minutes, hours and days pass as they do on a wrist."""
import datetime
import json
import os
import shutil
import subprocess
import tempfile
from contextlib import contextmanager
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
BUILDS = REPO / 'build' / 'watch-rig' / 'builds'
WATCHES = ['basalt', 'diorite', 'flint', 'emery']   # aplite is frozen (ADR 0001): compared when named only
# What .env may point a build at: the rig's watches report to nobody and fetch nothing.
SERVICES = ['TELEMETRY_ENDPOINT', 'RAINBOW_PROXY_ENDPOINT', 'NEWS_ENDPOINT', 'AQICN_TOKEN']


class Fixture:
    """One of fixtures/*.json: its time, and how many screens a flick goes through."""

    def __init__(self, name):
        self.name = name
        self.file = REPO / 'fixtures' / f'{name}.json'
        if not self.file.exists():
            raise SystemExit(f'No such fixture: {self.file}')
        content = json.loads(self.file.read_text())
        self.now = datetime.datetime(**content['watch']['now'])
        self.screens = int(content.get('claySettings', {}).get('viewCount', 1))


def git(*arguments):
    """What a git command on the repo prints."""
    result = subprocess.run(['git', '-C', str(REPO), *arguments], capture_output=True, text=True)
    if result.returncode:
        raise SystemExit(f'git {arguments[0]}: {result.stderr.strip()}')
    return result.stdout.strip()


@contextmanager
def checkout(ref):
    """A temporary worktree at ref, or, for None, with the working files as they are, new ones included."""
    tree = Path(tempfile.mkdtemp(prefix='warnweather-')).resolve()
    git('worktree', 'add', '--detach', str(tree), ref or 'HEAD')
    try:
        if ref is None:
            for name in filter(None, git('ls-files', '-co', '--exclude-standard', '-z').split('\0')):
                if (REPO / name).is_file():
                    (tree / name).parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(REPO / name, tree / name)
                else:
                    (tree / name).unlink(missing_ok=True)
        yield tree
    finally:
        git('worktree', 'remove', '--force', str(tree))


def run_the_clock(tree):
    """Takes out what stops a fixture build's clock: wscript's WW_FIXTURE_NOW_… defines."""
    wscript = tree / 'wscript'
    lines = wscript.read_text().splitlines(keepends=True)
    kept = [line for line in lines if "'-DWW_FIXTURE_NOW_" not in line]
    if len(kept) == len(lines):
        raise RuntimeError(f'{wscript} no longer defines WW_FIXTURE_NOW_…: correct {__file__}')
    wscript.write_text(''.join(kept))


def build(ref, fixture, watches):
    """Builds the app at ref, or the working files for None, with a fixture. Returns the folder that then
    holds app.pbw and each watch's ELF. A commit's build is kept and used again."""
    out = BUILDS / f'{git("rev-parse", "--short", ref) if ref else "working-files"}-{fixture.name}'
    used = out / 'fixture.json'
    if ref and used.exists() and used.read_bytes() == fixture.file.read_bytes() \
            and all((out / f'{watch}.elf').exists() for watch in watches):
        return out
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    with checkout(ref) as tree:
        # The same tools and the same fixture for an old ref as for the working files.
        for name in ['mise.toml', 'mise.lock', f'fixtures/{fixture.name}.json']:
            shutil.copy2(REPO / name, tree / name)
        if (REPO / 'node_modules').is_dir():   # saves downloading them
            shutil.copytree(REPO / 'node_modules', tree / 'node_modules', symlinks=True)
        run_the_clock(tree)
        environment = dict(os.environ, FIXTURE=fixture.name, WW_SKIP_TESTS='1', WW_BUILD_PLATFORMS=' '.join(watches),
                           TZ='UTC', MISE_TRUSTED_CONFIG_PATHS=str(tree), **dict.fromkeys(SERVICES, ''))
        with open(out / 'build.log', 'w') as log:
            if subprocess.run(['scripts/build.sh', 'dev'], cwd=tree, env=environment, stdout=log, stderr=log).returncode:
                raise SystemExit(f'The build of {ref or "the working files"} failed; see {log.name}')
        shutil.copy2(tree / 'build' / 'warnweather.pbw', out / 'app.pbw')
        for watch in watches:
            shutil.copy2(tree / 'build' / watch / 'pebble-app.elf', out / f'{watch}.elf')
    shutil.copy2(fixture.file, used)
    return out
