"""How much of its stack an app has never used, from the watch's memory.

The firmware fills the app's stack with one value before it starts the app, and stops the app when the
lowest 32 bytes, the guard, are touched. What still holds the fill was never reached."""
import re

FILL = 0xa5a5a5a5
GUARD_WORDS = 8


def memory_words(answer):
    """The words in what QEMU's monitor answers to xp: lines of "<address>: 0x… 0x…"."""
    return [int(word, 16) for line in re.findall(r'^[0-9a-f]{16}: (.*)$', answer, re.M) for word in line.split()]


def never_used(stack):
    """The bytes above the guard that were never written, given the stack's words from its lowest one up."""
    above = stack[GUARD_WORDS:]
    return 4 * next((i for i, word in enumerate(above) if word != FILL), len(above))
