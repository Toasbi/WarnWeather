"""One process per watch, all at the same time, that end properly when the run is stopped."""
import signal
import sys
from concurrent.futures import ProcessPoolExecutor


def exit_when_stopped():
    """Makes a stop signal an ordinary exit, so that every `with` still stops its emulators."""
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(1))


def on_every_watch(work, watches, *arguments):
    """What work(watch, *arguments) returns for each watch, in their order, as it comes."""
    exit_when_stopped()   # here too: without this process its workers would wait for more work forever
    with ProcessPoolExecutor(len(watches), initializer=exit_when_stopped) as pool:
        yield from pool.map(work, watches, *([argument] * len(watches) for argument in arguments))
