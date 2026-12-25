"""What a minute tick costs, read from QEMU's log of the code a watch runs."""
import bisect
import re
import time
from collections import Counter

HANDLER = 'minute_handler'       # the app's tick handler (src/c/windows/main_window.c)
JUMP = 'jump_to_pbl_function'    # what each SDK function's stub in the app goes through into the firmware

# One block of code, run once: "Trace 0: 0x7f… [<cs base>/<address>/<flags>/<cflags>] <symbol>". A block
# that was stopped before it ran, or started again at a hardware access, as the next line says, is left out.
RAN = re.compile(rb'/0{8}(.{8})/.*\n(?!Stopped|cpu_io_recompile)')
# The block's code, logged when it first runs: "0x<address>:", then lines of "OBJD-T: <its bytes>".
CODE = re.compile(rb'^0x([0-9a-f]{8}): *\n((?:OBJD-T: .*\n)+)', re.M)

FLASH_READS = re.compile(r'persist_(?!write|delete)|resource_load|gbitmap_create_with_resource|fonts_load')


def instructions(code):
    """How many Thumb instructions some code is: 4 bytes for one whose top five bits are 0b11101 or more."""
    count = at = 0
    while at < len(code):
        at += 4 if code[at + 1] >> 3 >= 0b11101 else 2
        count += 1
    return count


class AppCode:
    """The app's functions at the addresses the watch runs them at."""

    def __init__(self, symbols, sdk_symbols, load):
        """symbols, sdk_symbols: what nm prints for the app's ELF and the SDK's libpebble.a; load: where
        the firmware loads the app."""
        self.sdk = {name for _, name in functions(sdk_symbols)}
        named = {}
        for address, name in functions(symbols):
            named.setdefault(load + address, name)
        self.starts = sorted(named)
        self.names = [named[start] for start in self.starts]
        self.end = load + 0x20000   # past the app RAM of every watch
        if HANDLER not in self.names:
            raise ValueError(f'the app has no {HANDLER}: its tick handler was renamed; correct HANDLER in {__file__}')

    def at(self, address):
        """(function, whether it starts there) for an address in the app; None for the firmware's."""
        if not self.starts[0] <= address < self.end:
            return None
        found = bisect.bisect_right(self.starts, address) - 1
        return self.names[found], self.starts[found] == address


def functions(symbols):
    """(address, name) of each function in nm's output, without what the link-time optimizer adds to a name."""
    for line in symbols.splitlines():
        fields = line.split()
        if len(fields) == 3 and fields[1] in 'tTwW':
            yield int(fields[0], 16) & ~1, fields[2].split('.')[0]


class Tick:
    """What one call of the minute handler led to: instructions by (the app's function, the SDK function
    it called or None), and how often each SDK function was called."""

    def __init__(self):
        self.work = Counter()
        self.calls = Counter()

    @property
    def instructions(self):
        return sum(self.work.values())

    @property
    def flash_reads(self):
        return sum(count for name, count in self.calls.items() if FLASH_READS.match(name))

    def by_function(self):
        """Instructions by the app's function, with the firmware's work it asked for."""
        total = Counter()
        for (function, _), count in self.work.items():
            total[function] += count
        return total

    def by_sdk_call(self):
        """Instructions by the SDK function called."""
        total = Counter()
        for (_, call), count in self.work.items():
            if call:
                total[call] += count
        return total


class Blocks(dict):
    """Address (as the log writes it) -> (instructions, the app's function or None for the firmware's, whether
    the block starts it)."""

    unknown = 0   # blocks that ran though the log never showed their code

    def __missing__(self, address):
        self.unknown += 1
        return 0, None, False


class TickTrace:
    """Reads the log of one or more minute ticks, piece by piece.

    A tick runs from the call of the app's minute handler to the last of the app's code before the next
    call: its handler, then the drawing. What the firmware does after that, showing the frame, isn't in it."""

    def __init__(self, app):
        self._app = app
        self._unread = b''
        self._blocks = Blocks()
        self._ticks = []
        self._function = self._call = None   # the app's function that ran last, and the SDK's it called
        self._waiting = 0                    # the firmware's instructions since the app's code last ran
        self._app_ran = 0.0

    def feed(self, log):
        """Reads the next piece of the log."""
        log = self._unread + log
        end = log.rfind(b'\nTrace ') + 1   # the last block's next line may still be to come
        self._unread = log[end:]
        log = log[:end]
        blocks = self._blocks
        for address, dump in CODE.findall(log):
            code = bytes.fromhex(dump.replace(b'OBJD-T:', b'').decode())
            function, starts = self._app.at(int(address, 16)) or (None, False)
            blocks[address] = instructions(code), function, starts
        waiting = self._waiting
        for address in RAN.findall(log):   # a million times a second: the firmware's part is kept short
            size, function, starts = blocks[address]
            if function is None:
                waiting += size
            else:
                self._app_block(size, function, starts, waiting)
                waiting = 0
        self._waiting = waiting

    def _app_block(self, size, function, starts, waiting):
        """Counts one block of the app's, after `waiting` instructions of the firmware's."""
        if starts and function == HANDLER:
            self._ticks.append(Tick())
            self._function, self._call, waiting = HANDLER, None, 0
        if not self._ticks:
            return
        self._app_ran = time.monotonic()
        tick = self._ticks[-1]
        if waiting:
            tick.work[self._function, self._call] += waiting
        if function not in self._app.sdk:
            self._function, self._call = function, None
        elif starts and function != JUMP:
            self._call = function
            tick.calls[function] += 1
        tick.work[self._function, self._call] += size

    @property
    def unknown(self):
        """How many blocks ran without the log ever showing their code; 0 unless QEMU's log has changed."""
        return self._blocks.unknown

    def done(self):
        """Whether a tick was read: the app has done nothing more for a while, or its handler was called a
        third time. The older firmware (basalt, diorite) also calls it between minutes."""
        return len(self._ticks) > 2 or bool(self._ticks) and time.monotonic() - self._app_ran > 1.5

    def take(self):
        """The tick read since the last take(): of the handler's first two calls, the one that led to more."""
        ticks, self._ticks = self._ticks[:2], []
        return max(ticks, key=lambda tick: tick.instructions, default=None)
