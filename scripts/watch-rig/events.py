"""What happens to a watch in a run: the moments the watchface redraws at, or could go wrong at."""
import datetime
import time
from dataclasses import dataclass

from libpebble2.communication.transports.qemu.protocol import (
    QemuBattery, QemuBluetoothConnection, QemuButton, QemuTap, QemuTimelinePeek)
from libpebble2.services.notifications import Notifications


@dataclass
class Step:
    """Some events, each a function of the watch, then a wait until the screen shows what they led to."""
    name: str
    events: list
    wait: float
    no_picture_of: tuple = ()   # watches that can't send their screen then


def flick(watch):
    watch.send(QemuTap(axis=QemuTap.Axis.X, direction=1))


def back(watch):
    watch.send(QemuButton(state=QemuButton.Button.Back))
    time.sleep(0.12)
    watch.send(QemuButton(state=0))


def notify(watch):
    Notifications(watch.pebble).send_notification('Test', 'Hello', 'WarnWeather')


def clock(when):
    return lambda watch: watch.set_clock(when)


def pause(seconds):
    return lambda watch: time.sleep(seconds)


def quick_view(on):
    return lambda watch: watch.send(QemuTimelinePeek(enabled=on))


def battery(percent, charging=False):
    return lambda watch: watch.send(QemuBattery(percent=percent, charging=charging))


def bluetooth(on):
    return lambda watch: watch.send(QemuBluetoothConnection(connected=on))


def tick(name, minute):
    """The tick at a full minute: the watch's clock is set to just before it."""
    return Step(name, [clock(minute - datetime.timedelta(seconds=2))], 3.2)


def one_screen(now):
    """A day of a watchface with one screen."""
    def after(minutes):
        return now + datetime.timedelta(minutes=minutes)

    hour = after(13).replace(minute=0) + datetime.timedelta(hours=1)
    midnight = now.replace(hour=0, minute=0) + datetime.timedelta(days=1)
    return [
        tick('start', after(0)),
        tick('minute tick', after(1)),
        tick('second minute tick', after(2)),
        Step('flick', [flick], 1.4),
        tick('minute tick after the flick', after(3)),
        tick('back from the flick', after(13)),
        tick('hour change', hour),
        tick('day change', midnight),
        Step('Quick View on', [quick_view(True)], 1.8),
        tick('minute tick with Quick View', midnight + datetime.timedelta(minutes=31)),
        Step('Quick View off', [quick_view(False)], 1.8),
        Step('battery 30', [battery(30)], 1.2),
        Step('charging', [battery(30, charging=True)], 1.2),
        Step('battery 80', [battery(80)], 1.2),
        Step('Bluetooth off', [bluetooth(False)], 1.2, no_picture_of=('basalt', 'diorite')),
        Step('Bluetooth on', [bluetooth(True)], 1.5),
        Step('notification', [notify], 3),
        Step('notification closed', [back], 2.2),
        tick('minute tick after it', midnight + datetime.timedelta(minutes=46)),
    ]


def several_screens(now):
    """Flicks through a watchface's screens, with what may come between."""
    def after(minutes, seconds=0):
        return now + datetime.timedelta(minutes=minutes, seconds=seconds)

    def flick_at(name, minutes):
        # Half a minute from the ticks around it, and so from the automatic return, 2 minutes after a flick.
        return Step(name, [clock(after(minutes, 30)), pause(0.5), flick], 1.4)

    return [
        tick('start', after(0)),
        tick('minute tick', after(1)),
        flick_at('flick', 1),
        tick('minute tick after the flick', after(2)),
        tick('second minute tick after it', after(3)),
        flick_at('second flick', 3),
        tick('minute tick after the second flick', after(4)),
        Step('Quick View on', [quick_view(True)], 1.8),
        tick('minute tick with Quick View', after(5)),
        Step('Quick View off', [quick_view(False)], 1.8),
        flick_at('third flick', 5),
        Step('flick and notification', [clock(after(6, 30)), pause(0.5), flick, pause(1.4), notify], 3),
        Step('notification closed', [back], 2.2),
        tick('back from the flick', after(33)),
        tick('minute tick after it', after(34)),
    ]


def beginning(fixture):
    """When a run begins: once the app has started, which takes some of the fixture's first minutes."""
    return fixture.now.replace(second=0) + datetime.timedelta(minutes=2)


def steps_for(fixture, now):
    """The run for a fixture: with flicks through its screens where it has several."""
    return (several_screens if fixture.screens > 1 else one_screen)(now)
