"""One emulated watch and its phone, with a flash image and ports of their own: several run side by
side, and beside the emulator of `mise install-emulator`, whose record in $TMPDIR they stay out of."""
import bz2
import calendar
import datetime
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
from pathlib import Path

from libpebble2.communication import PebbleConnection
from libpebble2.communication.transports.qemu.protocol import QemuPacket
from libpebble2.communication.transports.websocket import MessageTargetPhone, WebsocketTransport
from libpebble2.communication.transports.websocket.protocol import WebSocketRelayQemu
from libpebble2.exceptions import ConnectionError as PhoneGone, PebbleError
from libpebble2.protocol.system import GetTimeRequest, SetUTC, TimeMessage
from libpebble2.services.screenshot import Screenshot
from pebble_tool.sdk import sdk_manager
from websocket import WebSocketException

from stack import memory_words, never_used

REPO = Path(__file__).resolve().parents[2]
RUNS = REPO / 'build' / 'watch-rig' / 'run'

# How pebble-tool starts each watch's QEMU (its sdk/emulator.py); {flash} is the flash image.
MTD_FLASH = ['-drive', 'if=mtd,format=raw,file={flash}', '-audio', 'driver=none,id=audio0']
MACHINES = {
    'aplite': ['-machine', 'pebble-bb2', '-cpu', 'cortex-m3', '-mtdblock', '{flash}'],
    'basalt': ['-machine', 'pebble-snowy-bb', '-cpu', 'cortex-m4',
               '-drive', 'if=none,id=spi-flash,file={flash},format=raw'],
    'diorite': ['-machine', 'pebble-silk-bb', '-cpu', 'cortex-m4', '-mtdblock', '{flash}'],
    'flint': ['-machine', 'pebble-flint', '-cpu', 'cortex-m4'] + MTD_FLASH,
    'emery': ['-machine', 'pebble-emery', '-cpu', 'cortex-m33'] + MTD_FLASH,
}

# Where each firmware loads the app, and the bytes of stack it gives it, just below that.
APP_RAM = {
    'basalt': (0x20018800, 2048),
    'diorite': (0x20028800, 2048),
    'flint': (0x20028800, 2048),
    'emery': (0x20050400, 4096),
}
APP_HEADER = [0x414c4250, 0x00005050]   # "PBLAPP", which every app's image starts with

BOOTED = (b'<SDK Home>', b'<Launcher>', b'Ready for communication')


def free_ports(count):
    """Different TCP ports that nothing listens on."""
    sockets = [socket.create_server(('127.0.0.1', 0)) for _ in range(count)]
    ports = [each.getsockname()[1] for each in sockets]
    for each in sockets:
        each.close()
    return ports


def read_until(connection, *ends):
    """What a socket sends, up to and with the first of ends."""
    received = b''
    while not any(end in received for end in ends):
        data = connection.recv(65536)
        if not data:
            raise ConnectionError('the emulator closed the connection')
        received += data
    return received


class PhoneConnection(WebsocketTransport):
    """The websocket to the phone, whose reading ends without a traceback when the phone is stopped."""

    def read_packet(self):
        try:
            return super().read_packet()
        except (WebSocketException, OSError) as gone:
            raise PhoneGone(str(gone))


class Watch:
    """Use it in a `with`, which starts the watch and the phone, and stops them."""

    def __init__(self, model, name, now):
        """model: basalt, …; name: what to call its folder; now: the time (UTC) to start it at."""
        self.model, self.now = model, now
        self.folder = RUNS / name
        self.sdk = Path(sdk_manager.root_path_for_sdk((REPO / 'pebble-sdk-version').read_text().strip()))
        self.files = self.sdk / 'sdk-core' / 'pebble' / model / 'qemu'
        self.ports = dict(zip(['protocol', 'console', 'monitor', 'phone'], free_ports(4)))
        self.processes = []
        self.pebble = None

    def __enter__(self):
        try:
            shutil.rmtree(self.folder, ignore_errors=True)
            (self.folder / 'phone').mkdir(parents=True)
            self._start_watch()
            self._start_phone()
            self.set_clock(self.now)
            return self
        except BaseException:
            self.__exit__()
            raise

    def __exit__(self, *_):
        for process in reversed(self.processes):
            process.terminate()
        for process in self.processes:
            try:
                process.wait(10)
            except subprocess.TimeoutExpired:
                process.kill()
        (self.folder / 'flash.bin').unlink(missing_ok=True)

    def _run(self, name, command):
        """Starts a process of this watch's, its output in <folder>/<name>.log."""
        environment = dict(os.environ, TZ='UTC')
        if sys.platform == 'darwin':   # where QEMU finds its libraries on a Mac, as pebble-tool sets it
            environment['DYLD_LIBRARY_PATH'] = str(self.sdk / 'toolchain' / 'lib')
        with open(self.folder / f'{name}.log', 'w') as log:
            self.processes.append(subprocess.Popen(command, stdout=log, stderr=log, env=environment))

    def _connect(self, port, timeout):
        """A connection to one of the ports, once something listens there."""
        deadline = time.monotonic() + timeout
        while True:
            for process in self.processes:
                if process.poll() is not None:
                    raise RuntimeError(f'{self.model}: a process stopped at once; see the logs in {self.folder}')
            try:
                return socket.create_connection(('localhost', self.ports[port]), timeout=timeout)
            except OSError:
                if time.monotonic() > deadline:
                    raise
                time.sleep(0.2)

    def _start_watch(self):
        flash = self.folder / 'flash.bin'
        flash.write_bytes(bz2.decompress((self.files / 'qemu_spi_flash.bin.bz2').read_bytes()))
        listen = 'tcp:127.0.0.1:{},server=on,wait=off'
        self._run('qemu', [
            os.environ.get('PEBBLE_QEMU_PATH', str(self.sdk / 'toolchain' / 'bin' / 'qemu-pebble')),
            '-rtc', self.now.strftime('base=%Y-%m-%dT%H:%M:%S'),
            '-serial', 'null',
            '-serial', listen.format(self.ports['protocol']),
            '-serial', listen.format(self.ports['console']),
            '-monitor', listen.format(self.ports['monitor']),
            '-kernel', str(self.files / 'qemu_micro_flash.bin'),
            '-display', 'none',
        ] + [part.format(flash=flash) for part in MACHINES[self.model]])
        with self._connect('console', 120) as console:
            console.settimeout(30)
            try:
                read_until(console, *BOOTED)
            except TimeoutError:
                pass   # it may have booted before we listened, on a busy computer: the install finds out

    def _start_phone(self):
        self._run('phone', [
            sys.executable, '-m', 'pypkjs', '--qemu', f'127.0.0.1:{self.ports["protocol"]}',
            '--port', str(self.ports['phone']), '--persist', str(self.folder / 'phone'),
            '--layout', str(self.files / 'layouts.json'), '--debug',
        ])
        self._connect('phone', 60).close()
        self.pebble = PebbleConnection(PhoneConnection(f'ws://localhost:{self.ports["phone"]}/'))
        self.pebble.connect()
        self.pebble.run_async()

    def install(self, pbw):
        """Installs an app through the phone, which also runs its phone side."""
        pebble = Path(sys.executable).with_name('pebble')
        # A PEBBLE_EMULATOR from .env would send the app to the developer's own emulator, whatever --phone says.
        environment = {name: value for name, value in os.environ.items() if not name.startswith('PEBBLE_')}
        for attempt in range(3):   # a watch that has only just booted may not answer yet
            result = subprocess.run([pebble, 'install', '--phone', f'localhost:{self.ports["phone"]}', pbw],
                                    env=environment, capture_output=True, text=True)
            if result.returncode == 0:
                return
            time.sleep(2)
        raise RuntimeError(f'{self.model}: could not install {pbw}:\n{result.stdout}{result.stderr}')

    def settle(self):
        """Waits until the app has started, got its data from the phone and stopped changing the screen."""
        time.sleep(4)
        last, picture = None, self.picture()
        deadline = time.monotonic() + 30
        while (picture is None or picture != last) and time.monotonic() < deadline:
            time.sleep(2)
            last, picture = picture, self.picture()

    def set_clock(self, when):
        """Sets the watch's clock, which runs on UTC here."""
        self.pebble.send_packet(TimeMessage(message=SetUTC(
            unix_time=calendar.timegm(when.timetuple()), utc_offset=0, tz_name='UTC')))

    def clock(self):
        """The time the watch says it is."""
        answer = self.pebble.send_and_read(TimeMessage(message=GetTimeRequest()), TimeMessage)
        return datetime.datetime.fromtimestamp(answer.message.time, datetime.timezone.utc).replace(tzinfo=None)

    def send(self, event):
        """Sends QEMU an event for the watch: one of libpebble2's Qemu… packets."""
        packet = QemuPacket(data=event)
        packet.serialise()   # fills in the event's protocol number
        self.pebble.transport.send_packet(
            WebSocketRelayQemu(protocol=packet.protocol, data=event.serialise()), target=MessageTargetPhone())

    def picture(self):
        """The screen as rows of RGB bytes, or None when the watch doesn't answer."""
        try:
            return [bytes(row) for row in Screenshot(self.pebble).grab_image()]
        except PebbleError:
            return None

    def monitor(self, command):
        """What QEMU's monitor answers to a command."""
        with self._connect('monitor', 60) as connection:
            read_until(connection, b'(qemu) ')
            connection.sendall(command.encode() + b'\n')
            return read_until(connection, b'\n(qemu) ').decode('latin1').replace('\r', '')

    def record(self, read, done, timeout=60):
        """Hands read() what QEMU logs of the code the watch runs, piece by piece, until done() says so."""
        pipe = self.folder / 'trace'
        os.mkfifo(pipe)

        def follow():
            with open(pipe, 'rb', buffering=0) as log:
                while data := log.read(1 << 16):
                    read(data)
                    time.sleep(0.001)   # QEMU writes line by line: let some lines gather, or reading is too slow

        reader = threading.Thread(target=follow, daemon=True)
        reader.start()
        self.monitor(f'logfile {pipe}')
        self.monitor('log in_asm,exec,nochain')
        deadline = time.monotonic() + timeout
        while not done() and time.monotonic() < deadline:
            time.sleep(0.1)
        self.monitor('log none')
        self.monitor(f'logfile {os.devnull}')
        reader.join()
        pipe.unlink()

    def words(self, address, count):
        """Words of the watch's memory."""
        return memory_words(self.monitor(f'xp /{count}xw {address:#x}'))

    def stack_left(self):
        """The bytes of the app's stack it has never used since it started."""
        load, size = APP_RAM[self.model]
        if self.words(load, 2) != APP_HEADER:
            raise RuntimeError(f'{self.model}: the app is not at {load:#x}; correct APP_RAM in {__file__}')
        return never_used(self.words(load - size, size // 4))
