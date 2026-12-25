"""The parts of scripts/watch-rig/ that need no emulator. Run by watch-rig.test.js."""
import os
import signal
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / 'scripts' / 'watch-rig'))

import builds
import ceilings
import compare
import processes
import stack
import tick_trace

LOAD = 0x20018800
APP = '''\
000000a8 t jump_to_pbl_function
00000100 t minute_handler
00000200 t draw_proc.lto_priv.0
00000300 T persist_read_int
00000310 T graphics_fill_rect
00000400 D not_code
'''
SDK = '00000000 T persist_read_int\n00000000 T graphics_fill_rect\n00000000 t jump_to_pbl_function\n'
SHORT = '1488'         # a 2-byte instruction
LONG = '80f30988'      # a 4-byte one


def code(address, dump):
    """What QEMU logs when a block of code runs for the first time."""
    return f'----------------\nIN: name\n{address:#010x}:  \nOBJD-T: {dump}\n\n'


def ran(address):
    """What it logs each time the block runs."""
    return f'Trace 0: 0x7f815531ddc0 [00800409/{address:016x}/00000110/ff020200] name\n'


HANDLER, HANDLER_END = LOAD + 0x100, LOAD + 0x120
DRAW, DRAW_END = LOAD + 0x200, LOAD + 0x220
READ, FILL_RECT, JUMP = LOAD + 0x300, LOAD + 0x310, LOAD + 0xa8
FIRMWARE = 0x0804fbce
CODE = (code(HANDLER, SHORT * 2) + code(HANDLER_END, SHORT) + code(DRAW, SHORT * 4) + code(DRAW_END, SHORT)
        + code(READ, SHORT) + code(FILL_RECT, SHORT) + code(JUMP, LONG * 3) + code(FIRMWARE, SHORT * 100))
TICK = [FIRMWARE, HANDLER, READ, JUMP, FIRMWARE, HANDLER_END, FIRMWARE,
        DRAW, FILL_RECT, JUMP, FIRMWARE, FIRMWARE, DRAW_END, FIRMWARE, FIRMWARE, FIRMWARE]


def trace(log, piece=1 << 16):
    """The trace of a log read in pieces of that size."""
    reader = tick_trace.TickTrace(tick_trace.AppCode(APP, SDK, LOAD))
    log = (log + 'Trace 0: ').encode()   # the next line has begun
    for at in range(0, len(log), piece):
        reader.feed(log[at:at + piece])
    return reader


class TraceTest(unittest.TestCase):
    def test_counts_thumb_instructions_of_both_lengths(self):
        self.assertEqual(tick_trace.instructions(bytes.fromhex(LONG)), 1)
        self.assertEqual(tick_trace.instructions(bytes.fromhex('c4f34004ffb264f386178df807701c692cb3')), 6)

    def test_a_tick_runs_from_the_handler_to_the_apps_last_code(self):
        tick = trace(CODE + ''.join(map(ran, TICK))).take()
        # The handler 2, its read 1 + 3 + 100, its end 1; the firmware 100 on the way to the drawing 4; its
        # rectangle 1 + 3 + 200, its end 1. Neither the firmware before nor what it does with the frame.
        self.assertEqual(tick.instructions, 107 + 100 + 209)
        self.assertEqual(tick.by_function(), {'minute_handler': 207, 'draw_proc': 209})
        self.assertEqual(tick.by_sdk_call(), {'persist_read_int': 104, 'graphics_fill_rect': 204})
        self.assertEqual(tick.calls, {'persist_read_int': 1, 'graphics_fill_rect': 1})
        self.assertEqual(tick.flash_reads, 1)

    def test_the_pieces_the_log_comes_in_change_nothing(self):
        log = CODE + ''.join(map(ran, TICK))
        self.assertEqual(trace(log, 37).take().work, trace(log).take().work)

    def test_a_block_that_did_not_run_to_its_end_is_not_counted(self):
        for note in ('Stopped execution of TB chain before 0x7f8155327340 [000000000804fbce] name\n',
                     'cpu_io_recompile: rewound execution of TB to 000000000804fbce\n'):
            log = CODE + ran(HANDLER) + ran(FIRMWARE) + note + ran(HANDLER_END)
            self.assertEqual(trace(log).take().instructions, 3)

    def test_the_tick_is_the_call_with_the_most_work(self):
        idle = [HANDLER, HANDLER_END]
        reader = trace(CODE + ''.join(map(ran, idle + TICK + idle)))
        self.assertEqual(reader.take().instructions, 416)
        self.assertIsNone(reader.take(), 'each tick is taken once')

    def test_a_third_call_of_the_handler_ends_the_reading_and_is_not_the_tick(self):
        one = trace(CODE + ''.join(map(ran, TICK))).take()
        self.assertFalse(trace(CODE + ''.join(map(ran, TICK * 2))).done(), 'the second may still be drawing')
        reader = trace(CODE + ''.join(map(ran, TICK * 2 + [HANDLER] + [DRAW] * 500)))
        self.assertTrue(reader.done())
        self.assertEqual(reader.take().work, one.work)

    def test_code_the_log_never_showed_is_reported(self):
        self.assertEqual(trace(CODE + ran(HANDLER)).unknown, 0)
        self.assertEqual(trace(CODE + ran(HANDLER) + ran(0x08000000)).unknown, 1)

    def test_the_apps_tick_handler_still_has_the_name_the_trace_looks_for(self):
        source = (REPO / 'src' / 'c' / 'windows' / 'main_window.c').read_text()
        self.assertRegex(source, rf'tick_timer_service_subscribe\([^;]*\b{tick_trace.HANDLER}\)')
        with self.assertRaises(ValueError):
            tick_trace.AppCode(APP.replace('minute_handler', 'on_tick'), SDK, LOAD)


class CompareTest(unittest.TestCase):
    def test_finds_the_pixels_that_differ_and_the_box_around_them(self):
        old = [bytes(12) for _ in range(5)]   # 4 by 5 black pixels
        new = list(old)
        new[1] = bytes(3) + b'\xff' + bytes(8)
        new[3] = bytes(11) + b'\x55'
        self.assertEqual(compare.differing(old, old), [])
        self.assertEqual(compare.differing(old, new), [(1, 1), (3, 3)])
        self.assertEqual(compare.describe([(1, 1), (3, 3)]), '2 pixels, x 1-3, y 1-3')


class StackTest(unittest.TestCase):
    def test_reads_the_monitors_answer(self):
        answer = 'xp /6xw 0x20018000\x1b[K\n0000000020018000: 0xa5a5a5a5 0x00000001\n0000000020018010: 0x20012ef0\n(qemu) '
        self.assertEqual(stack.memory_words(answer), [0xa5a5a5a5, 1, 0x20012ef0])

    def test_counts_what_was_never_written_above_the_guard(self):
        guard = [0xdeadbeef] * stack.GUARD_WORDS
        self.assertEqual(stack.never_used(guard + [stack.FILL] * 5 + [7, stack.FILL, 8]), 20)
        self.assertEqual(stack.never_used(guard + [stack.FILL] * 5), 20)
        self.assertEqual(stack.never_used(guard + [7]), 0)


class CeilingsTest(unittest.TestCase):
    MEASURED = {'instructions': 5_891_234, 'flash_reads': 9, 'stack_left': 264}

    def test_a_watch_is_past_each_ceiling_alone(self):
        self.assertEqual(ceilings.past(self.MEASURED, self.MEASURED), [])
        for name, worse in (('instructions', 5_891_235), ('flash_reads', 10), ('stack_left', 263)):
            self.assertEqual(len(ceilings.past(dict(self.MEASURED, **{name: worse}), self.MEASURED)), 1, name)

    def test_the_ceilings_to_record_leave_their_margins(self):
        recorded = ceilings.ceilings_for(self.MEASURED)
        self.assertEqual(ceilings.past(self.MEASURED, recorded), [])
        self.assertGreaterEqual(recorded['instructions'], self.MEASURED['instructions'] * (1 + ceilings.INSTRUCTIONS_MARGIN))
        self.assertEqual(recorded['stack_left'], self.MEASURED['stack_left'] - ceilings.STACK_MARGIN)


def hold(watch, folder):
    """Work that never ends by itself, and leaves a file once its `finally` has run."""
    try:
        (Path(folder) / f'{watch}-started').touch()
        time.sleep(60)
    finally:
        (Path(folder) / f'{watch}-cleaned-up').touch()


class ProcessesTest(unittest.TestCase):
    def test_a_stopped_run_cleans_up_and_leaves_no_process(self):
        with tempfile.TemporaryDirectory() as folder:
            run = subprocess.Popen([sys.executable, '-B', __file__, 'hold', folder], stderr=subprocess.DEVNULL,
                                   start_new_session=True)
            deadline = time.monotonic() + 20
            while len(list(Path(folder).glob('*-started'))) < 2 and time.monotonic() < deadline:
                time.sleep(0.05)
            os.killpg(run.pid, signal.SIGTERM)   # as `timeout` and a closed terminal do
            run.wait(20)
            self.assertEqual(sorted(each.name for each in Path(folder).glob('*-cleaned-up')),
                             ['basalt-cleaned-up', 'emery-cleaned-up'])
            with self.assertRaises(ProcessLookupError):   # until the last process of the run is gone
                for _ in range(100):
                    os.killpg(run.pid, 0)
                    time.sleep(0.1)


class BuildsTest(unittest.TestCase):
    def test_every_watch_has_its_ceilings(self):
        self.assertEqual(sorted(ceilings.CEILINGS), sorted(builds.WATCHES))

    def test_the_rigs_builds_run_the_fixtures_clock(self):
        with tempfile.TemporaryDirectory() as tree:
            wscript = Path(tree) / 'wscript'
            wscript.write_text((REPO / 'wscript').read_text())
            builds.run_the_clock(Path(tree))
            changed = wscript.read_text()
            compile(changed, 'wscript', 'exec')
            self.assertNotIn('WW_FIXTURE_NOW_', changed)
            self.assertIn('WW_FIXTURE_BATTERY_PERCENT', changed)
            with self.assertRaises(RuntimeError):
                builds.run_the_clock(Path(tree))

    def test_knows_a_fixtures_time_and_screens(self):
        self.assertEqual(builds.Fixture('berlin').now.isoformat(), '2026-06-09T15:24:00')
        self.assertEqual([builds.Fixture(name).screens for name in ('berlin', 'heap-heaviest')], [1, 3])


if __name__ == '__main__':
    if sys.argv[1:2] == ['hold']:   # the run that ProcessesTest stops
        list(processes.on_every_watch(hold, ['basalt', 'emery'], sys.argv[2]))
    unittest.main()
