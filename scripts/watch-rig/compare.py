"""mise compare-watch: does the watchface still draw the same? Runs an older build and the working files'
side by side on the emulators, sends both the same events, and compares every picture pixel by pixel."""
import argparse
import re
import shutil
import sys
import time
from concurrent.futures import ThreadPoolExecutor

from builds import REPO, WATCHES, Fixture, build, git
from processes import exit_when_stopped, on_every_watch

PICTURES = REPO / 'build' / 'compare-watch'


def differing(old, new):
    """The pixels, as (x, y), that differ between two pictures: rows of RGB bytes."""
    return [(x, y) for y, (before, after) in enumerate(zip(old, new)) if before != after
            for x in range(len(before) // 3) if before[3 * x:3 * x + 3] != after[3 * x:3 * x + 3]]


def describe(pixels):
    """How many pixels, and the box around them."""
    columns, rows = [x for x, _ in pixels], [y for _, y in pixels]
    return f'{len(pixels)} pixels, x {min(columns)}-{max(columns)}, y {min(rows)}-{max(rows)}'


def save(picture, path, marked=()):
    """Writes a picture as a PNG; with marked pixels, those in red on a darker picture."""
    from PIL import Image   # pebble-tool's, as above
    image = Image.frombytes('RGB', (len(picture[0]) // 3, len(picture)), b''.join(picture))
    if marked:
        image = image.point(lambda value: value // 3)
        for pixel in marked:
            image.putpixel(pixel, (255, 0, 0))
    image.save(path)


def look(both, watches):
    """The two screens now. They get a few chances to agree: one may be a moment behind the other."""
    for attempt in range(4):
        time.sleep(0.6 if attempt else 0)
        old, new = both.map(lambda watch: watch.picture(), watches)
        if old == new and old is not None:
            break
    return old, new


def run(watch, builds, fixture_name):
    """Runs one watch model's two builds side by side. Returns (how many steps differ, what to print)."""
    from emulator import Watch   # here: these need pebble-tool's libraries, which the tests do without
    from events import beginning, steps_for
    fixture = Fixture(fixture_name)
    pictures = changes = 0
    problems, shown, stack = [], None, ''
    with Watch(watch, f'{watch}-old', fixture.now) as old, Watch(watch, f'{watch}-new', fixture.now) as new, \
            ThreadPoolExecutor(2) as both:
        watches = [old, new]
        list(both.map(lambda each, build: each.install(build / 'app.pbw'), watches, builds))
        list(both.map(lambda each: each.settle(), watches))
        for number, step in enumerate(steps_for(fixture, beginning(fixture)), 1):
            for event in step.events:
                list(both.map(event, watches))
            time.sleep(step.wait)
            if watch in step.no_picture_of:
                continue
            pictures += 1
            before, after = look(both, watches)
            if before is None or after is None:
                problems.append(f'  {step.name}: the {"old" if before is None else "new"} build sent no picture')
                continue
            path = PICTURES / fixture_name / f'{watch}-{number:02}-{re.sub("[^a-z0-9]+", "-", step.name.lower())}'
            save(before, f'{path}-old.png')
            save(after, f'{path}-new.png')
            pixels = differing(before, after)
            if pixels:
                save(after, f'{path}-differs.png', pixels)
                problems.append(f'  {step.name}: {describe(pixels)}: {path.relative_to(REPO)}-differs.png')
            changes += before != shown
            shown = before
        if watch != 'aplite':
            stack = f'; stack never used: {old.stack_left()} B in the old build, {new.stack_left()} B in the new'
    summary = f'{len(problems)} of {pictures} pictures differ' if problems else f'all {pictures} pictures are the same'
    return len(problems), '\n'.join([f'{watch}: {summary} ({changes} steps changed the screen){stack}'] + problems)


def main():
    exit_when_stopped()   # a stopped build takes its worktree along
    parser = argparse.ArgumentParser(prog='mise compare-watch', description=__doc__)
    parser.add_argument('old', nargs='?', help='the ref to compare the working files with '
                                               '(default: where this branch left origin/main)')
    parser.add_argument('--fixture', default='berlin', help='what to show, one of fixtures/ (default: berlin). '
                                                           'heap-heaviest has three screens to flick through')
    parser.add_argument('--watches', nargs='+', default=WATCHES, choices=[*WATCHES, 'aplite'], metavar='WATCH',
                        help=f'default: {" ".join(WATCHES)}')
    options = parser.parse_args()

    watches = options.watches
    old = git('rev-parse', options.old or git('merge-base', 'HEAD', 'origin/main'))
    fixture = Fixture(options.fixture)
    shutil.rmtree(PICTURES / fixture.name, ignore_errors=True)
    (PICTURES / fixture.name).mkdir(parents=True)

    print(f'Building {old[:8]} and the working files with the fixture {fixture.name}…', flush=True)
    with ThreadPoolExecutor(2) as pool:
        builds = list(pool.map(lambda ref: build(ref, fixture, watches), [old, None]))
    print(f'Running both on {", ".join(watches)}…', flush=True)
    problems = 0
    for count, report in on_every_watch(run, watches, builds, fixture.name):
        problems += count
        print(report, flush=True)
    print(f'The pictures are in {(PICTURES / fixture.name).relative_to(REPO)}/.')
    sys.exit(1 if problems else 0)


if __name__ == '__main__':
    main()
