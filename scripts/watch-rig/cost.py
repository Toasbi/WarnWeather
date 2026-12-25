"""mise watch-cost: what a minute tick costs on each watch, where its instructions go, and how much of the
app's stack is never used. mise check-watch-cost: the same, against ceilings.py."""
import argparse
import datetime
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor

from builds import WATCHES, Fixture, build
from ceilings import CEILINGS, ceilings_for, past
from emulator import APP_RAM, Watch
from events import beginning, steps_for
from processes import exit_when_stopped, on_every_watch
from tick_trace import AppCode, TickTrace

TICK_FIXTURE = 'berlin'
STACK_FIXTURE = 'heap-heaviest'
TICKS = 3


def symbols(watch, file):
    """The names and addresses in an ELF or a library."""
    nm = watch.sdk / 'toolchain' / 'arm-none-eabi' / 'bin' / 'arm-none-eabi-nm'
    return subprocess.run([nm, '--defined-only', file], check=True, capture_output=True, text=True).stdout


def stack_left_after(watch, steps):
    """The bytes of stack the app has never used once everything in events.py has happened to it."""
    for step in steps:
        for event in step.events:
            event(watch)
        time.sleep(step.wait)
    return watch.stack_left()


def measure_ticks(model, built):
    """A few minutes of the first fixture, one Tick each, and the stack its run leaves."""
    fixture = Fixture(TICK_FIXTURE)
    now = beginning(fixture)
    with Watch(model, f'{model}-ticks', fixture.now) as watch:
        library = watch.sdk / 'sdk-core' / 'pebble' / model / 'lib' / 'libpebble.a'
        app = AppCode(symbols(watch, built / f'{model}.elf'), symbols(watch, library), APP_RAM[model][0])
        trace = TickTrace(app)
        watch.install(built / 'app.pbw')
        watch.settle()
        ticks = []
        for _ in range(TICKS):
            watch.set_clock(now - datetime.timedelta(seconds=5))
            time.sleep(2)   # the older firmware ticks when its clock is set, too: that isn't recorded
            watch.record(trace.feed, trace.done)
            ticks.append(trace.take())
            now += datetime.timedelta(minutes=1)
        if None in ticks or trace.unknown:
            raise RuntimeError(f'{model}: could not follow every tick ({trace.unknown} blocks of unknown code)')
        return ticks, stack_left_after(watch, steps_for(fixture, now))


def measure_stack(model, built):
    """The stack the heaviest setup's run leaves."""
    fixture = Fixture(STACK_FIXTURE)
    with Watch(model, f'{model}-stack', fixture.now) as watch:
        watch.install(built / 'app.pbw')
        watch.settle()
        return stack_left_after(watch, steps_for(fixture, beginning(fixture)))


def most(work, calls=None, count=6):
    """The entries of a tick's work with the most instructions, on one line."""
    return ', '.join(f'{name} {instructions / 1000:,.0f}' + (f' ({calls[name]}×)' if calls else '')
                     for name, instructions in work.most_common(count))


def main():
    exit_when_stopped()   # a stopped build takes its worktree along
    parser = argparse.ArgumentParser(prog='mise watch-cost', description=__doc__)
    parser.add_argument('ref', nargs='?', help='a commit to measure (default: the working files)')
    parser.add_argument('--watches', nargs='+', default=WATCHES, choices=WATCHES, metavar='WATCH',
                        help=f'default: {" ".join(WATCHES)}')
    parser.add_argument('--check', action='store_true', help='fail when a watch is past its ceilings (ceilings.py)')
    options = parser.parse_args()

    print(f'Building {options.ref or "the working files"} with the fixtures {TICK_FIXTURE} and {STACK_FIXTURE}…', flush=True)
    with ThreadPoolExecutor(2) as pool:
        tick_build, stack_build = pool.map(
            lambda fixture: build(options.ref, Fixture(fixture), options.watches), [TICK_FIXTURE, STACK_FIXTURE])
    print('Measuring on the emulators…', flush=True)
    ticks = dict(zip(options.watches, on_every_watch(measure_ticks, options.watches, tick_build)))
    stacks = dict(zip(options.watches, on_every_watch(measure_stack, options.watches, stack_build)))

    failed, record = False, []
    for watch in options.watches:
        minutes, stack_left = ticks[watch]
        each = [tick.instructions for tick in minutes]
        measured = {'instructions': min(each),   # a message from the phone in one of the minutes adds to that one
                    'flash_reads': min(tick.flash_reads for tick in minutes),
                    'stack_left': min(stack_left, stacks[watch])}
        print(f'{watch}: {measured["instructions"]:,} instructions a minute tick (up to {max(each):,}), '
              f'{measured["flash_reads"]} flash reads; {measured["stack_left"]} B of the stack never used')
        if options.check:
            problems = past(measured, CEILINGS[watch])
            failed |= bool(problems)
            for problem in problems:
                print(f'✖ {watch}: {problem}.', file=sys.stderr)
            if not problems:
                print(f'✓ {watch} is within its ceilings.')
        else:
            least = min(minutes, key=lambda tick: tick.instructions)
            print(f'  thousands of instructions by function: {most(least.by_function())}')
            print(f'  by SDK call: {most(least.by_sdk_call(), least.calls)}')
        record.append(f'    {watch!r}: {{' + ', '.join(
            f'{name!r}: {ceiling:_}' for name, ceiling in ceilings_for(measured).items()) + '},')
    if not options.check:
        print('To make these the ceilings, in scripts/watch-rig/ceilings.py:')
        print('\n'.join(record))
    elif failed:
        print('\n  Every minute tick costs battery all day long, and a stack that overflows stops the watchface.\n'
              '  `mise watch-cost` shows where the instructions go; ceilings.py says when to change a ceiling.',
              file=sys.stderr)
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
