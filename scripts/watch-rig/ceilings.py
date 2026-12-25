"""The most a minute tick may cost on each watch, and the least of the app's stack that may stay unused.

`mise check-watch-cost` fails past them. Everything that runs every minute drains the battery on every
minute of the day, and a stack that overflows stops the watchface; no other test notices either.

Measured by `mise watch-cost` (scripts/watch-rig/cost.py), on the emulators of SDK 4.44:
- instructions: the cheapest of three minute ticks in a row of the fixture berlin, from the call of the
  tick handler to the last of the app's code that draws the frame, the firmware's work for it included.
- flash_reads: the SDK calls in such a tick that read flash: persist reads, resource and bitmap loads.
- stack_left: what the deepest call never reached, the less of two runs through the steps in events.py
  (ticks, flicks, Quick View, battery, a notification): of the fixture berlin, and of heap-heaviest
  (three screens, every graph and bar, health and radar).

To record new ceilings, run `mise watch-cost` and copy the lines it ends with: they are the measured
values with the margins below, for how much runs of the same build differ. Lower them when a change
makes the tick cheaper; raise one only for something worth its battery, and say why in the commit.
"""
import math

# Of the measured instructions. Two runs of one build differed by 2% on flint, 5% on emery, 8% on basalt and 27%
# on diorite: a tick that draws the clock alone is so little work that the digits it draws show. One that draws
# a bar as well takes at least twice as much, so the check still sees it.
INSTRUCTIONS_MARGIN = 0.30
STACK_MARGIN = 32            # bytes: an interrupt at the deepest moment takes up to about that much more

CEILINGS = {
    'basalt': {'instructions': 420_000, 'flash_reads': 1, 'stack_left': 184},
    'diorite': {'instructions': 410_000, 'flash_reads': 0, 'stack_left': 184},
    'flint': {'instructions': 190_000, 'flash_reads': 0, 'stack_left': 104},
    'emery': {'instructions': 460_000, 'flash_reads': 1, 'stack_left': 1_880},
}


def ceilings_for(measured):
    """The ceilings to record for a watch's measured values."""
    return {
        'instructions': math.ceil(measured['instructions'] * (1 + INSTRUCTIONS_MARGIN) / 10_000) * 10_000,
        'flash_reads': measured['flash_reads'],
        'stack_left': max(0, measured['stack_left'] - STACK_MARGIN),
    }


def past(measured, ceilings):
    """What of a watch's measured values is past its ceilings, as sentences."""
    problems = []
    if measured['instructions'] > ceilings['instructions']:
        problems.append(f'a minute tick takes {measured["instructions"]:,} instructions, '
                        f'{measured["instructions"] - ceilings["instructions"]:,} over its ceiling')
    if measured['flash_reads'] > ceilings['flash_reads']:
        problems.append(f'a minute tick reads flash {measured["flash_reads"]} times, '
                        f'{measured["flash_reads"] - ceilings["flash_reads"]} more than its ceiling')
    if measured['stack_left'] < ceilings['stack_left']:
        problems.append(f'the deepest call leaves {measured["stack_left"]} B of the stack, '
                        f'{ceilings["stack_left"] - measured["stack_left"]} B less than it must')
    return problems
