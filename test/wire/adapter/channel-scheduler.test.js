const test = require('node:test');
const assert = require('node:assert/strict');

// House pattern: install the localStorage mock BEFORE requiring the module.
var store = {};
global.localStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) { store[k] = String(v); },
    removeItem: function (k) { delete store[k]; }
};

var createChannelScheduler = require('../../../src/pkjs/wire/adapter/channel-scheduler');
var KEYS = require('../../../src/pkjs/settings/domain/storage-keys');

function resetStore() { for (var k in store) { delete store[k]; } }

// A test harness: recording fake deps + a controllable clock + a manual timer
// queue. flushTimers() runs exactly the timers queued at call time (not ones
// they re-arm), so cadence tests advance one tick per flush.
//
// resendStatus answers at once, as the real one does with no snapshot or an
// unchanged status category, unless opts.holdResend keeps its callbacks for the
// test to answer (ackResend/nackResend), and opts.checkForUpdate runs inside the
// tick's last job. opts.countdowns gives the scheduler the countdown message, as
// index.js does: its sends wait for the test to answer (ackCountdowns/nackCountdowns),
// and setInFlight says how many sends wait for theirs. The notice line's sends wait for theirs
// too (ackNotice/nackNotice). `order` logs every channel event.
function makeHarness(opts) {
    opts = opts || {};
    var timers = [];
    var shouldFetch = false;
    var clock = { value: new Date(2026, 6, 7, 12, 0, 0) }; // month index 6 = July
    var calls = {
        sendClay: [], startFetch: [], resendStatus: [], order: [],
        refreshHolidays: 0, checkForUpdate: 0,
        clearClayCache: 0, clearWeatherCaches: 0,
        clearNoticeOnWatch: 0, noticeSends: [],
        sendCountdowns: [], clearCountdownCache: 0
    };
    var inFlight = 0;
    var deps = {
        sendClay: function (onSuccess, onFailure) {
            calls.order.push('clay');
            calls.sendClay.push({ onSuccess: onSuccess, onFailure: onFailure });
        },
        startFetch: function (force) { calls.order.push('fetch'); calls.startFetch.push(force); },
        resendStatus: function (reason, onSuccess, onFailure) {
            calls.order.push('status:' + reason);
            calls.resendStatus.push({ reason: reason, onSuccess: onSuccess, onFailure: onFailure });
            if (!opts.holdResend && typeof onSuccess === 'function') { onSuccess(); }
        },
        shouldFetchNow: function () { return shouldFetch; },
        refreshHolidays: function () { calls.refreshHolidays++; },
        checkForUpdate: function () {
            calls.checkForUpdate++;
            if (opts.checkForUpdate) { opts.checkForUpdate(); }
        },
        clearClayCache: function () { calls.clearClayCache++; },
        clearWeatherCaches: function () { calls.clearWeatherCaches++; },
        clearNoticeOnWatch: function (onSuccess, onFailure) {
            calls.order.push('clear');
            calls.clearNoticeOnWatch++;
            calls.noticeSends.push({ onSuccess: onSuccess, onFailure: onFailure });
        },
        setTimeout: function (fn, ms) { timers.push({ fn: fn, ms: ms }); return timers.length; },
        now: function () { return clock.value; }
    };
    if (opts.countdowns) {
        deps.sendCountdowns = function (onSuccess, onFailure) {
            calls.order.push('countdowns');
            calls.sendCountdowns.push({ onSuccess: onSuccess, onFailure: onFailure });
        };
        deps.clearCountdownCache = function () { calls.clearCountdownCache++; };
        deps.sendsInFlight = function () { return inFlight; };
    }
    return {
        scheduler: createChannelScheduler(deps),
        calls: calls,
        timers: timers,
        setNow: function (d) { clock.value = d; },
        setShouldFetch: function (v) { shouldFetch = v; },
        flushTimers: function () {
            var pending = timers.splice(0, timers.length);
            pending.forEach(function (t) { t.fn(); });
        },
        ackClay: function () {
            var last = calls.sendClay[calls.sendClay.length - 1];
            if (last && last.onSuccess) { last.onSuccess(); }
        },
        nackClay: function () {
            var last = calls.sendClay[calls.sendClay.length - 1];
            if (last && last.onFailure) { last.onFailure(); }
        },
        ackResend: function () {
            var last = calls.resendStatus[calls.resendStatus.length - 1];
            if (last && last.onSuccess) { last.onSuccess(); }
        },
        nackResend: function () {
            var last = calls.resendStatus[calls.resendStatus.length - 1];
            if (last && last.onFailure) { last.onFailure(); }
        },
        ackCountdowns: function () {
            var last = calls.sendCountdowns[calls.sendCountdowns.length - 1];
            if (last && last.onSuccess) { last.onSuccess(); }
        },
        nackCountdowns: function () {
            var last = calls.sendCountdowns[calls.sendCountdowns.length - 1];
            if (last && last.onFailure) { last.onFailure(); }
        },
        ackNotice: function () {
            var last = calls.noticeSends[calls.noticeSends.length - 1];
            if (last && last.onSuccess) { last.onSuccess(); }
        },
        nackNotice: function () {
            var last = calls.noticeSends[calls.noticeSends.length - 1];
            if (last && last.onFailure) { last.onFailure(); }
        },
        setInFlight: function (n) { inFlight = n; },
        // Run the queued timers of one delay only (the countdown wait's 2000 ms, the tick's
        // 60000 ms, a chain's 0 ms), leaving the others queued.
        flushTimersOf: function (ms) {
            var due = timers.filter(function (t) { return t.ms === ms; });
            for (var i = timers.length - 1; i >= 0; i--) {
                if (timers[i].ms === ms) { timers.splice(i, 1); }
            }
            due.forEach(function (t) { t.fn(); });
        },
        timersOf: function (ms) {
            return timers.filter(function (t) { return t.ms === ms; }).length;
        }
    };
}

test('scenario 1: watch has config and forecast -> no Clay send, no fetch', function () {
    resetStore();
    var h = makeHarness();
    h.scheduler.onWatchStatus({ hasConfig: true, hasForecast: true });
    h.scheduler.onReady({ migrationClayRequired: false });
    assert.equal(h.calls.sendClay.length, 0, 'no Clay send');
    assert.equal(h.calls.startFetch.length, 0, 'no fetch');
    assert.equal(h.calls.clearClayCache, 0, 'Clay cache untouched');
    assert.equal(h.calls.clearWeatherCaches, 0, 'weather caches untouched');
});

test('scenario 2: no config -> Clay cache cleared, Clay first on ready, fetch chained on ACK', function () {
    resetStore();
    var h = makeHarness();
    h.scheduler.onWatchStatus({ hasConfig: false, hasForecast: false });
    assert.equal(h.calls.clearClayCache, 1, 'Clay cache cleared');
    assert.equal(h.calls.clearWeatherCaches, 1, 'weather caches cleared (no forecast)');
    assert.equal(h.calls.sendClay.length, 0, 'nothing sent before onReady (deferred)');
    assert.equal(h.calls.startFetch.length, 0, 'no fetch before onReady');

    h.scheduler.onReady({ migrationClayRequired: false });
    assert.equal(h.calls.sendClay.length, 1, 'exactly one Clay send after ready');
    assert.equal(h.calls.startFetch.length, 0, 'fetch NOT sent alongside the Clay');

    h.ackClay();
    assert.equal(h.calls.startFetch.length, 1, 'fetch fires in the Clay ACK callback');
    assert.equal(h.calls.startFetch[0], true, 'startup fetch is forced');
});

test('scenario 2b: a NACK on the startup Clay still drains the startup fetch', function () {
    resetStore();
    var h = makeHarness();
    h.scheduler.onWatchStatus({ hasConfig: false, hasForecast: false });
    h.scheduler.onReady({ migrationClayRequired: false });
    assert.equal(h.calls.sendClay.length, 1);
    h.nackClay();
    assert.equal(h.calls.startFetch.length, 1, 'NACK must not strand the startup fetch');
    assert.equal(h.calls.startFetch[0], true);
});

test('scenario 3: no forecast -> weather caches cleared; onWatchStatus before onReady defers', function () {
    resetStore();
    var h = makeHarness();
    h.scheduler.onWatchStatus({ hasConfig: true, hasForecast: false });
    assert.equal(h.calls.clearWeatherCaches, 1, 'weather caches cleared');
    assert.equal(h.calls.clearClayCache, 0, 'config present -> Clay cache untouched');
    assert.equal(h.calls.startFetch.length, 0, 'onWatchStatus before onReady defers the fetch');
    assert.equal(h.calls.sendClay.length, 0, 'no Clay send (config present)');

    h.scheduler.onReady({ migrationClayRequired: false });
    assert.equal(h.calls.startFetch.length, 1, 'startup fetch fires on ready');
    assert.equal(h.calls.startFetch[0], true, 'startup fetch is forced');
    assert.equal(h.calls.sendClay.length, 0, 'still no Clay send');
});

test('scenario 4: migration Clay covers a pending handshake -> one Clay; onClayAck on ACK only; fetch chains', function () {
    resetStore();
    var h = makeHarness();
    var ackRuns = 0;
    h.scheduler.onWatchStatus({ hasConfig: false, hasForecast: false });
    h.scheduler.onReady({ migrationClayRequired: true, onClayAck: function () { ackRuns++; } });
    assert.equal(h.calls.sendClay.length, 1, 'exactly ONE Clay (migration covers the handshake send)');
    assert.equal(h.calls.startFetch.length, 0, 'fetch not sent alongside the Clay');
    assert.equal(ackRuns, 0, 'onClayAck has not run before ACK');

    h.ackClay();
    assert.equal(ackRuns, 1, 'onClayAck runs on ACK');
    assert.equal(h.calls.startFetch.length, 1, 'startup fetch chains on ACK');
    assert.equal(h.calls.startFetch[0], true);
});

test('scenario 4b: migration Clay NACK -> onClayAck skipped, startup fetch still drains', function () {
    resetStore();
    var h = makeHarness();
    var ackRuns = 0;
    h.scheduler.onWatchStatus({ hasConfig: false, hasForecast: false });
    h.scheduler.onReady({ migrationClayRequired: true, onClayAck: function () { ackRuns++; } });
    h.nackClay();
    assert.equal(ackRuns, 0, 'onClayAck must NOT run on NACK (migration markers retry next boot)');
    assert.equal(h.calls.startFetch.length, 1, 'startup fetch drains on NACK too');
    assert.equal(h.calls.startFetch[0], true);
});

// The deferred migration markers (onClayAck) must commit on the next scheduler Clay
// send that lands when the migration send itself NACKs: every later send carries the
// same migrated blob, and a marker left unset for the session lets the next launch
// re-run the migration over whatever the user picked in between.
test('scenario 4c: after a migration NACK, the next ACKed Clay (config close) runs onClayAck once', function () {
    resetStore();
    var h = makeHarness();
    var ackRuns = 0;
    h.scheduler.onReady({ migrationClayRequired: true, onClayAck: function () { ackRuns++; } });
    h.nackClay();
    assert.equal(ackRuns, 0);
    h.scheduler.onConfigClosed({ forceFetch: false });
    h.nackClay();
    assert.equal(ackRuns, 0, 'a NACK never commits');
    h.scheduler.onConfigClosed({ forceFetch: false });
    h.ackClay();
    assert.equal(ackRuns, 1, 'the ACKed config-close Clay commits the markers');
    h.scheduler.onConfigClosed({ forceFetch: false });
    h.ackClay();
    assert.equal(ackRuns, 1, 'exactly once');
});

test('scenario 4d: a day-change resend ACK also commits a pending migration', function () {
    resetStore();
    var h = makeHarness();
    var ackRuns = 0;
    h.setNow(new Date(2026, 6, 7, 12, 0, 0));
    h.scheduler.onReady({ migrationClayRequired: true, onClayAck: function () { ackRuns++; } });
    h.scheduler.start();                // index.js order: the NACK lands after the first tick
    h.nackClay();
    h.setNow(new Date(2026, 6, 8, 0, 1, 0));
    h.flushTimers();
    assert.equal(h.calls.sendClay.length, 2, 'the day-change resend went out');
    h.ackClay();
    assert.equal(ackRuns, 1);
});

test('scenario 4e: a storage reset drops the pending migration commit', function () {
    resetStore();
    var h = makeHarness();
    var ackRuns = 0;
    h.scheduler.onReady({ migrationClayRequired: true, onClayAck: function () { ackRuns++; } });
    h.nackClay();
    h.scheduler.onStorageReset();
    h.scheduler.onConfigClosed({ forceFetch: true });
    h.ackClay();
    assert.equal(ackRuns, 0, 'no markers written into the wiped store');
});

test('scenario 6: config close with forceFetch -> Clay sent, re-bake + fetch deferred via setTimeout(0)', function () {
    resetStore();
    var h = makeHarness();
    h.scheduler.onConfigClosed({ forceFetch: true });
    assert.equal(h.calls.sendClay.length, 1, 'Clay sent on config close');
    assert.equal(h.calls.startFetch.length, 0, 'no synchronous fetch');
    assert.equal(h.timers.length, 0, 'nothing scheduled until the Clay callback runs');

    h.ackClay();
    assert.equal(h.calls.resendStatus.length, 0, 'no synchronous re-bake inside the ACK callback');
    assert.equal(h.calls.startFetch.length, 0, 'still no synchronous fetch inside the ACK callback');
    assert.equal(h.timers.length, 1, 'ACK callback schedules the deferred re-bake');
    assert.equal(h.timers[0].ms, 0, 'deferred with setTimeout(..., 0) to clear the webview teardown');

    h.flushTimers();
    assert.equal(h.calls.resendStatus.length, 1, 'the status re-bake runs after the timer');
    assert.equal(h.calls.resendStatus[0].reason, 'config-close');
    assert.equal(h.calls.startFetch.length, 1, 'the fetch follows the settled re-bake');
    assert.equal(h.calls.startFetch[0], true, 'config-close fetch is forced');
    assert.deepEqual(h.calls.order, ['clay', 'status:config-close', 'fetch']);
});

test('scenario 6b: config close without forceFetch -> Clay sent, status re-baked, no fetch ever', function () {
    resetStore();
    var h = makeHarness();
    h.scheduler.onConfigClosed({ forceFetch: false });
    assert.equal(h.calls.sendClay.length, 1, 'Clay still sent');
    h.ackClay();
    h.flushTimers();
    assert.equal(h.calls.resendStatus.length, 1,
        'a save that forces no fetch still re-bakes (a Clay-only highlight switch, lvl-1)');
    assert.equal(h.timers.length, 0, 'nothing else scheduled');
    assert.equal(h.calls.startFetch.length, 0, 'no fetch');
});

test('scenario 6c: config close with clearNotice, no force -> Clay sent, clear deferred via setTimeout(0)', function () {
    resetStore();
    var h = makeHarness();
    h.scheduler.onConfigClosed({ forceFetch: false, clearNotice: true });
    assert.equal(h.calls.sendClay.length, 1, 'exactly one Clay sent');
    assert.equal(h.calls.clearNoticeOnWatch, 0, 'no synchronous clear');

    h.ackClay();
    assert.equal(h.calls.clearNoticeOnWatch, 0, 'still no synchronous clear inside the ACK callback');
    assert.equal(h.timers.length, 1, 'ACK callback schedules the deferred re-bake + clear');
    assert.equal(h.timers[0].ms, 0, 'deferred with setTimeout(..., 0) to clear the webview teardown');

    h.flushTimers();
    assert.equal(h.calls.clearNoticeOnWatch, 1, 'deferred clear fires after the timer');
    assert.equal(h.calls.startFetch.length, 0, 'clearNotice path never fetches');
    assert.deepEqual(h.calls.order, ['clay', 'status:config-close', 'clear'],
        'the clear waits for the re-bake');
});

test('scenario 6d: config close with forceFetch AND clearNotice -> forceFetch wins, clear never runs', function () {
    resetStore();
    var h = makeHarness();
    h.scheduler.onConfigClosed({ forceFetch: true, clearNotice: true });
    h.ackClay();
    h.flushTimers();
    assert.equal(h.calls.startFetch.length, 1, 'forced fetch fired once');
    assert.equal(h.calls.startFetch[0], true, 'fetch is forced');
    assert.equal(h.calls.clearNoticeOnWatch, 0, 'else-if means clearNotice never runs when forceFetch is set');
});

test('scenario 6e: config close with neither forceFetch nor clearNotice -> unchanged legacy behavior', function () {
    resetStore();
    var h = makeHarness();
    h.scheduler.onConfigClosed({ forceFetch: false, clearNotice: false });
    h.ackClay();
    h.flushTimers();
    assert.equal(h.calls.startFetch.length, 0, 'no fetch');
    assert.equal(h.calls.clearNoticeOnWatch, 0, 'no clear');
});

test('scenario 6f: clearNotice with no clearNoticeOnWatch dep -> does not throw', function () {
    resetStore();
    var timers = [];
    var deps = {
        sendClay: function (onSuccess, onFailure) {
            deps._last = { onSuccess: onSuccess, onFailure: onFailure };
        },
        startFetch: function () {},
        resendStatus: function (reason, onSuccess) { if (onSuccess) { onSuccess(); } },
        shouldFetchNow: function () { return false; },
        refreshHolidays: function () {},
        checkForUpdate: function () {},
        clearClayCache: function () {},
        clearWeatherCaches: function () {},
        // clearNoticeOnWatch intentionally omitted
        setTimeout: function (fn, ms) { timers.push({ fn: fn, ms: ms }); },
        now: function () { return new Date(2026, 6, 7, 12, 0, 0); }
    };
    var scheduler = createChannelScheduler(deps);
    assert.doesNotThrow(function () {
        scheduler.onConfigClosed({ clearNotice: true });
        // Guard, like sendClay's real caller would: without the dep, onConfigClosed
        // passes sendClay an undefined afterClay (the else-if never matches).
        if (typeof deps._last.onSuccess === 'function') {
            deps._last.onSuccess();
        }
        var pending = timers.splice(0, timers.length);
        pending.forEach(function (t) { t.fn(); });
    });
});

// --- the config close's status re-bake ---------------------------------------
// Alert switches, levels and Looks change only phone-baked status bytes, so the
// close re-bakes them from the last payload before the forced fetch: that fetch
// can fail and a failed fetch re-bakes nothing. Clay, re-bake and fetch share the
// half-duplex channel, so each waits for the one before to settle.

test('config close: the forced fetch waits for the re-bake to settle, never beside it', function () {
    resetStore();
    var h = makeHarness({ holdResend: true });
    h.scheduler.onConfigClosed({ forceFetch: true });
    h.ackClay();
    h.flushTimers();
    assert.equal(h.calls.resendStatus.length, 1, 're-bake in flight');
    assert.equal(h.calls.startFetch.length, 0, 'no fetch while the status send is in flight');
    h.flushTimers();
    assert.equal(h.calls.startFetch.length, 0, 'not on a later tick either');
    h.ackResend();
    assert.deepEqual(h.calls.startFetch, [true], 'the ACK starts the forced fetch');
    assert.deepEqual(h.calls.order, ['clay', 'status:config-close', 'fetch']);
});

test('config close: a NACKed re-bake still runs the forced fetch', function () {
    resetStore();
    var h = makeHarness({ holdResend: true });
    h.scheduler.onConfigClosed({ forceFetch: true });
    h.ackClay();
    h.flushTimers();
    h.nackResend();
    assert.deepEqual(h.calls.startFetch, [true], 'the fetch may still heal the watch');
});

test('config close: a NACKed Clay still re-bakes the status and fetches', function () {
    resetStore();
    var h = makeHarness({ holdResend: true });
    h.scheduler.onConfigClosed({ forceFetch: true });
    h.nackClay();
    assert.equal(h.calls.resendStatus.length, 0, 'deferred past the webview teardown');
    h.flushTimers();
    assert.equal(h.calls.resendStatus.length, 1);
    h.ackResend();
    assert.deepEqual(h.calls.order, ['clay', 'status:config-close', 'fetch']);
});

test('config close: a NACKed re-bake still runs the overlay clear', function () {
    resetStore();
    var h = makeHarness({ holdResend: true });
    h.scheduler.onConfigClosed({ forceFetch: false, clearNotice: true });
    h.ackClay();
    h.flushTimers();
    assert.equal(h.calls.clearNoticeOnWatch, 0, 'the clear waits for the re-bake');
    h.nackResend();
    assert.equal(h.calls.clearNoticeOnWatch, 1);
    assert.equal(h.calls.startFetch.length, 0);
});

// Every scheduler Clay NACK arms the same retry (sendClay): the config close's
// used to arm none, so its settings waited for the next midnight while the
// forced fetch after it still landed — alert entries against an old blob.

// A NACKed settings message is resent by the tick (the day-change resend, or the theme
// flip with Theme switching on), backing off while it keeps NACKing: after 1 and 2
// minutes, then every 4, each resend the whole bundle. Any ACK ends it. The cap stays
// short: PKJS cannot see an unreachable watch come back, so it bounds how late settings
// saved during an outage arrive.
test('a settings message that keeps NACKing is resent after 1, 2, then every 4 minutes', function () {
    resetStore();
    var h = makeHarness();
    localStorage.setItem(KEYS.LAST_HOLIDAY_DAY_KEY, '2026-6-7');
    h.scheduler.onConfigClosed({ forceFetch: false });
    h.nackClay();
    h.flushTimers();                   // the re-bake
    var resentAt = [];
    h.scheduler.start();               // minute 1
    for (var minute = 1; minute <= 30; minute += 1) {
        if (h.calls.sendClay.length > 1 + resentAt.length) {
            resentAt.push(minute);
            h.nackClay();
        }
        h.flushTimers();               // the next minute's tick
    }
    assert.deepEqual(resentAt, [1, 3, 7, 11, 15, 19, 23, 27]);
});

test('an ACK ends the backoff: the next NACK is resent a minute later again', function () {
    resetStore();
    var h = makeHarness();
    localStorage.setItem(KEYS.LAST_HOLIDAY_DAY_KEY, '2026-6-7');
    h.scheduler.onConfigClosed({ forceFetch: false });
    h.nackClay();
    h.flushTimers();
    h.scheduler.start();               // resend 1
    h.nackClay();
    h.flushTimers();                   // waits
    h.flushTimers();                   // resend 2
    assert.equal(h.calls.sendClay.length, 3);
    h.ackClay();
    h.scheduler.onConfigClosed({ forceFetch: false });
    assert.equal(h.calls.sendClay.length, 4, 'a config close sends at once, backoff or not');
    h.nackClay();
    h.flushTimers();                   // the re-bake and the next tick
    assert.equal(h.calls.sendClay.length, 5, 'the backoff starts over at one minute');
});

test('the theme flip waits out a settings backoff too, then rides the resend', function () {
    resetStore();
    var h = makeThemeHarness();
    h.stampToday();
    h.themeId.value = 'light';
    h.scheduler.start();
    h.nackClay();                      // the first tick's reconcile send
    h.tick();                          // resend 1
    assert.equal(h.calls.sendClay.length, 2);
    h.nackClay();
    h.themeId.value = 'dark';          // a sunset meanwhile
    h.tick();
    assert.equal(h.calls.sendClay.length, 2, 'the flip waits out the two-minute backoff');
    h.tick();
    assert.equal(h.calls.sendClay.length, 3, 'then one send carries it');
});

test('a NACKed config-close Clay is retried by the next tick, until one is ACKed', function () {
    resetStore();
    var h = makeHarness();
    localStorage.setItem(KEYS.LAST_HOLIDAY_DAY_KEY, '2026-6-7');   // today already sent
    h.scheduler.onConfigClosed({ forceFetch: true });
    h.nackClay();
    assert.equal(localStorage.getItem(KEYS.LAST_HOLIDAY_DAY_KEY), null, 'the NACK armed the retry');
    h.flushTimers();
    assert.deepEqual(h.calls.startFetch, [true], 'and held back neither the re-bake nor the fetch');

    h.scheduler.start();               // the next minute tick
    assert.equal(h.calls.sendClay.length, 2, 'the tick re-delivers the settings');
    h.nackClay();
    h.flushTimers();
    assert.equal(h.calls.sendClay.length, 2, 'a second NACK waits two minutes');
    h.flushTimers();
    assert.equal(h.calls.sendClay.length, 3, 'and then retries');
    h.ackClay();
    assert.equal(localStorage.getItem(KEYS.LAST_HOLIDAY_DAY_KEY), '2026-6-7');
    h.flushTimers();
    assert.equal(h.calls.sendClay.length, 3, 'an ACK ends the retries');
    assert.equal(h.calls.resendStatus.length, 1, 'the retry is a Clay send only');
});

test('a NACKed config-close Clay is retried with Theme switching on, too', function () {
    resetStore();
    var h = makeThemeHarness();
    h.stampToday();
    h.themeId.value = 'light';
    h.scheduler.start();
    h.ackClay();                       // the first tick's reconcile send
    h.scheduler.onConfigClosed({ forceFetch: false });
    h.nackClay();
    h.tick();
    assert.equal(h.calls.sendClay.length, 3, 'the next tick resends though no theme flipped');
    h.ackClay();
    h.tick();
    assert.equal(h.calls.sendClay.length, 3, 'and its ACK restores both stamps');
});

test('scenario 5: startup Clay stamps today; first tick suppresses resend; a rollover resends once', function () {
    resetStore();
    var h = makeHarness();
    h.setNow(new Date(2026, 6, 7, 12, 0, 0)); // July 7 2026, month index 6
    h.scheduler.onWatchStatus({ hasConfig: false, hasForecast: false });
    h.scheduler.onReady({ migrationClayRequired: false });
    h.ackClay();
    assert.equal(h.calls.sendClay.length, 1, 'startup handshake sent one Clay');
    assert.equal(localStorage.getItem(KEYS.LAST_HOLIDAY_DAY_KEY), '2026-6-7', 'startup Clay stamped today');

    h.scheduler.start();
    assert.equal(h.calls.sendClay.length, 1, 'first tick suppresses the day-change resend (already stamped)');
    assert.equal(h.calls.refreshHolidays, 0, 'no holiday refresh on the first tick');

    h.setNow(new Date(2026, 6, 8, 0, 30, 0)); // July 8 2026, past midnight
    h.flushTimers();
    assert.equal(h.calls.sendClay.length, 2, 'day rollover resends Clay exactly once');
    assert.equal(h.calls.refreshHolidays, 1, 'day rollover refreshes holidays');
    assert.equal(localStorage.getItem(KEYS.LAST_HOLIDAY_DAY_KEY), '2026-6-8', 're-stamped to the new day');

    h.flushTimers();
    assert.equal(h.calls.sendClay.length, 2, 'a second tick on the same day does not resend again');
});

test('scenario 7: start() runs a tick immediately and re-arms every 60s', function () {
    resetStore();
    var h = makeHarness();
    h.setNow(new Date(2026, 6, 7, 12, 0, 0));
    // Pre-stamp today so the tick's holiday resend stays quiet and we isolate cadence.
    localStorage.setItem(KEYS.LAST_HOLIDAY_DAY_KEY, '2026-6-7');

    h.scheduler.start();
    assert.equal(h.calls.checkForUpdate, 1, 'first tick runs immediately');
    assert.equal(h.timers.length, 1, 'tick re-arms a timer');
    assert.equal(h.timers[0].ms, 60 * 1000, 're-arm interval is 60s');
    assert.equal(h.calls.startFetch.length, 0, 'shouldFetchNow false -> no fetch');

    h.flushTimers();
    assert.equal(h.calls.checkForUpdate, 2, 'the re-armed timer runs the next tick');
    assert.equal(h.timers.length, 1, 'each tick re-arms exactly one timer');
});

test('scenario 7a: a tick whose job throws still re-arms, so no later minute is lost', function () {
    resetStore();
    var failing = true;
    var h = makeHarness({ checkForUpdate: function () { if (failing) { throw new Error('a job broke'); } } });
    h.setNow(new Date(2026, 6, 7, 12, 0, 0));
    localStorage.setItem(KEYS.LAST_HOLIDAY_DAY_KEY, '2026-6-7');

    assert.throws(function () { h.scheduler.start(); }, /a job broke/, 'the error still reaches the log');
    assert.equal(h.timers.length, 1, 'the next minute is armed all the same');
    assert.equal(h.timers[0].ms, 60 * 1000);
    failing = false;
    h.flushTimers();
    assert.equal(h.calls.checkForUpdate, 2, 'the next tick runs');
    assert.equal(h.timers.length, 1, 'and re-arms');
});

test('scenario 7b: a tick fetches (non-forced) only when shouldFetchNow is true', function () {
    resetStore();
    var h = makeHarness();
    h.setNow(new Date(2026, 6, 7, 12, 0, 0));
    localStorage.setItem(KEYS.LAST_HOLIDAY_DAY_KEY, '2026-6-7');
    h.setShouldFetch(true);

    h.scheduler.start();
    assert.equal(h.calls.startFetch.length, 1, 'shouldFetchNow true -> one fetch');
    assert.equal(h.calls.startFetch[0], false, 'tick fetch is non-forced');
});

// --- auto theme switch: the tick's flip resend ------------------------------
// Same harness plus the optional effectiveThemeId dep. themeId.value is the
// controllable verdict; null models "switch off".
function makeThemeHarness() {
    var timers = [];
    var themeId = { value: null };
    var clock = { value: new Date(2026, 6, 7, 12, 0, 0) };
    var calls = { sendClay: [], startFetch: [], refreshHolidays: 0, checkForUpdate: 0 };
    var deps = {
        sendClay: function (onSuccess, onFailure) {
            calls.sendClay.push({ onSuccess: onSuccess, onFailure: onFailure });
        },
        startFetch: function (force) { calls.startFetch.push(force); },
        resendStatus: function (reason, onSuccess) { if (onSuccess) { onSuccess(); } },
        shouldFetchNow: function () { return false; },
        refreshHolidays: function () { calls.refreshHolidays++; },
        checkForUpdate: function () { calls.checkForUpdate++; },
        clearClayCache: function () {},
        clearWeatherCaches: function () {},
        effectiveThemeId: function () { return themeId.value; },
        setTimeout: function (fn, ms) { timers.push({ fn: fn, ms: ms }); return timers.length; },
        now: function () { return clock.value; }
    };
    return {
        scheduler: createChannelScheduler(deps),
        calls: calls,
        themeId: themeId,
        setNow: function (d) { clock.value = d; },
        stampToday: function () {
            var d = clock.value;
            store[KEYS.LAST_HOLIDAY_DAY_KEY] = d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
        },
        tick: function () {
            var pending = timers.splice(0, timers.length);
            pending.forEach(function (t) { t.fn(); });
        },
        ackClay: function () { calls.sendClay[calls.sendClay.length - 1].onSuccess(); },
        nackClay: function () { calls.sendClay[calls.sendClay.length - 1].onFailure(); }
    };
}

test('theme flip: switch off (null id) never sends Clay from the tick', function () {
    resetStore();
    var h = makeThemeHarness();
    h.stampToday();
    h.scheduler.start();
    h.tick();
    h.tick();
    assert.equal(h.calls.sendClay.length, 0, 'no flip sends while the switch is off');
});

test('theme flip: first known id attempts one deduped send, then stays quiet until a flip', function () {
    resetStore();
    var h = makeThemeHarness();
    h.stampToday();
    h.themeId.value = 'light';
    h.scheduler.start();
    assert.equal(h.calls.sendClay.length, 1, 'first tick reconciles once (outbox dedupes a no-op)');
    h.ackClay();
    h.tick();
    h.tick();
    assert.equal(h.calls.sendClay.length, 1, 'same id: no further sends');
    h.themeId.value = 'dark';
    h.tick();
    assert.equal(h.calls.sendClay.length, 2, 'the sunset flip sends exactly once');
    h.ackClay();
    h.tick();
    assert.equal(h.calls.sendClay.length, 2, 'and stays quiet after the flip');
});

test('theme flip: a NACKed flip send retries on the next tick', function () {
    resetStore();
    var h = makeThemeHarness();
    h.stampToday();
    h.themeId.value = 'light';
    h.scheduler.start();
    h.ackClay();
    h.themeId.value = 'dark';
    h.tick();
    assert.equal(h.calls.sendClay.length, 2);
    h.nackClay();
    h.tick();
    assert.equal(h.calls.sendClay.length, 3, 'NACK forgets the stamps, the next tick retries the flip');
    h.ackClay();
    h.tick();
    assert.equal(h.calls.sendClay.length, 3, 'ACKed retry ends the loop');
});

test('theme flip: a day-change Clay resend covers the flip — one send per tick', function () {
    resetStore();
    var h = makeThemeHarness();
    h.stampToday();
    h.themeId.value = 'light';
    h.scheduler.start();
    h.ackClay();
    assert.equal(h.calls.sendClay.length, 1);
    // Midnight rollover AND a manual-window flip in the same tick: the holiday
    // resend already carries the effective theme (sendClaySettings builds from
    // effective settings), so no second Clay send may ride the same tick.
    h.setNow(new Date(2026, 6, 8, 0, 0, 0));
    h.themeId.value = 'dark';
    h.tick();
    assert.equal(h.calls.sendClay.length, 2, 'exactly one send for day change + flip');
    h.ackClay();
    h.tick();
    assert.equal(h.calls.sendClay.length, 2, 'the flip stamp was recorded by the day-change send');
});

test('theme flip: a NACKed day-change send does not swallow a coincident flip', function () {
    resetStore();
    var h = makeThemeHarness();
    h.stampToday();
    h.themeId.value = 'light';
    h.scheduler.start();
    h.ackClay();
    // Midnight: day change AND a manual-window flip land on one tick, but the
    // send NACKs (BT down). The stamp must NOT be recorded, so the flip path
    // retries next tick instead of staying silent until the next boundary.
    h.setNow(new Date(2026, 6, 8, 0, 0, 0));
    h.themeId.value = 'dark';
    h.tick();
    assert.equal(h.calls.sendClay.length, 2, 'one send for day change + flip');
    h.nackClay();
    h.tick();
    assert.equal(h.calls.sendClay.length, 3, 'the flip retries after the NACKed midnight send');
    h.ackClay();
    h.tick();
    assert.equal(h.calls.sendClay.length, 3, 'ACK ends the retry loop');
});

// --- holiday-data resend: refreshHolidays' Nager callback -------------------
// The fetch lands at an arbitrary moment (often while the config-close or startup
// Clay is still in flight), and once it has, the cache is fresh: nothing fetches
// or resends it again before the next midnight. So the resend is coalesced into
// one send, and a NACK hands it to the tick's day-change resend to retry.

test('holiday data: callbacks landing in the same turn ride ONE deferred Clay send', function () {
    resetStore();
    var h = makeHarness();
    h.scheduler.onHolidaysUpdated();
    h.scheduler.onHolidaysUpdated();   // a second callback before the queued send runs
    assert.equal(h.calls.sendClay.length, 0, 'deferred past the XHR callback');
    assert.equal(h.timers.length, 1, 'one queued send for both callbacks');
    assert.equal(h.timers[0].ms, 0);
    h.flushTimers();
    assert.equal(h.calls.sendClay.length, 1, 'exactly one Clay send');
    h.ackClay();
    h.scheduler.onHolidaysUpdated();
    h.flushTimers();
    assert.equal(h.calls.sendClay.length, 2, 'a later landing queues its own send');
});

test('holiday data: a NACKed resend is retried by the next tick, until one is ACKed', function () {
    resetStore();
    var h = makeHarness();
    h.setNow(new Date(2026, 11, 1, 10, 0, 0));
    localStorage.setItem(KEYS.LAST_HOLIDAY_DAY_KEY, '2026-11-1');   // today already sent
    h.scheduler.start();
    assert.equal(h.calls.sendClay.length, 0, 'steady state: nothing due');

    h.scheduler.onHolidaysUpdated();
    h.flushTimers();                    // the queued resend (plus the next tick, which is quiet)
    assert.equal(h.calls.sendClay.length, 1, 'the new mask goes out');
    h.nackClay();                       // collided with an in-flight send
    assert.equal(localStorage.getItem(KEYS.LAST_HOLIDAY_DAY_KEY), null,
        'a NACK forgets the day stamp so the tick retries');

    h.flushTimers();                    // next minute tick
    assert.equal(h.calls.sendClay.length, 2, 'the tick resends the mask');
    h.nackClay();                       // still no link
    h.flushTimers();
    assert.equal(h.calls.sendClay.length, 2, 'a second NACK waits two minutes');
    h.flushTimers();
    assert.equal(h.calls.sendClay.length, 3, 'and then retries');
    h.ackClay();
    assert.equal(localStorage.getItem(KEYS.LAST_HOLIDAY_DAY_KEY), '2026-11-1');
    h.flushTimers();
    h.flushTimers();
    assert.equal(h.calls.sendClay.length, 3, 'an ACK ends the retries');
});

test('holiday data: an ACKed resend keeps today stamped (no extra tick send)', function () {
    resetStore();
    var h = makeHarness();
    h.setNow(new Date(2026, 11, 1, 10, 0, 0));
    localStorage.setItem(KEYS.LAST_HOLIDAY_DAY_KEY, '2026-11-1');
    h.scheduler.start();
    h.scheduler.onHolidaysUpdated();
    h.flushTimers();
    h.ackClay();
    h.flushTimers();
    assert.equal(h.calls.sendClay.length, 1, 'no retry after an ACK');
});

// --- theme flip vs the startup Clay send ------------------------------------
// index.js calls onReady() and then start() in the same turn, and start() runs the
// first tick synchronously — before any ACK. The outbox commits its last-sent cache
// only on ACK, so it cannot dedupe the first tick's flip send against a startup
// Clay still in flight: without the startup send claiming the flip stamp, a
// Theme-switching user gets two identical Clay messages back-to-back on the
// half-duplex channel.

test('theme flip: a migration Clay at startup is not doubled by the first tick', function () {
    resetStore();
    var h = makeThemeHarness();
    h.themeId.value = 'dark';
    h.scheduler.onReady({ migrationClayRequired: true });
    h.scheduler.start();
    assert.equal(h.calls.sendClay.length, 1, 'one Clay in flight, not two');
    h.ackClay();
    h.tick();
    assert.equal(h.calls.sendClay.length, 1, 'and the ACK leaves nothing to flip-send');
    h.themeId.value = 'light';
    h.tick();
    assert.equal(h.calls.sendClay.length, 2, 'a real flip later still sends');
});

test('theme flip: a handshake Clay (watch has no config) is not doubled by the first tick', function () {
    resetStore();
    var h = makeThemeHarness();
    h.themeId.value = 'dark';
    h.scheduler.onWatchStatus({ hasConfig: false, hasForecast: true });
    h.scheduler.onReady({ migrationClayRequired: false });
    h.scheduler.start();
    assert.equal(h.calls.sendClay.length, 1, 'one Clay in flight, not two');
});

test('theme flip: a NACKed startup Clay is retried by the flip path and still drains the fetch', function () {
    resetStore();
    var h = makeThemeHarness();
    h.themeId.value = 'dark';
    h.scheduler.onWatchStatus({ hasConfig: true, hasForecast: false });
    h.scheduler.onReady({ migrationClayRequired: true });
    h.scheduler.start();
    assert.equal(h.calls.sendClay.length, 1);
    h.nackClay();
    assert.deepEqual(h.calls.startFetch, [true], 'the NACK still drains the startup fetch');
    h.tick();
    assert.equal(h.calls.sendClay.length, 2, 'the forgotten stamps let the next tick resend');
    h.ackClay();
    h.tick();
    assert.equal(h.calls.sendClay.length, 2, 'and the ACK ends it');
});

// A NACKed startup Clay must not wait for midnight when Theme switching is OFF (the
// flip path is then inert): the handshake / migration send stamped today's holiday
// day, so without forgetting it no tick resends until the local day rolls over — a
// watch that reported no config would run on its built-in defaults all day, and a
// migration would reach it (and commit its markers) only at midnight.

test('a NACKed handshake Clay is retried by the next tick with Theme switching off', function () {
    resetStore();
    var h = makeHarness();
    h.scheduler.onWatchStatus({ hasConfig: false, hasForecast: true });
    h.scheduler.onReady({ migrationClayRequired: false });
    h.scheduler.start();
    assert.equal(h.calls.sendClay.length, 1, 'the handshake Clay, and no first-tick resend beside it');
    h.nackClay();
    assert.equal(localStorage.getItem(KEYS.LAST_HOLIDAY_DAY_KEY), null,
        'a NACK forgets the day stamp the handshake claimed');
    h.flushTimers();                    // next minute tick
    assert.equal(h.calls.sendClay.length, 2, 'the tick re-delivers the config');
    h.nackClay();
    h.flushTimers();
    assert.equal(h.calls.sendClay.length, 2, 'a second NACK waits two minutes');
    h.flushTimers();
    assert.equal(h.calls.sendClay.length, 3, 'and then retries');
    h.ackClay();
    h.flushTimers();
    assert.equal(h.calls.sendClay.length, 3, 'an ACK ends the retries');
});

test('a NACKed migration Clay is retried by the next tick, whose ACK commits the markers', function () {
    resetStore();
    var h = makeHarness();
    var ackRuns = 0;
    h.scheduler.onWatchStatus({ hasConfig: true, hasForecast: false });
    h.scheduler.onReady({ migrationClayRequired: true, onClayAck: function () { ackRuns++; } });
    h.scheduler.start();
    assert.equal(h.calls.sendClay.length, 1);
    h.nackClay();
    assert.deepEqual(h.calls.startFetch, [true], 'the NACK still drains the startup fetch');
    h.flushTimers();
    assert.equal(h.calls.sendClay.length, 2, 'the tick resends the migrated settings');
    assert.equal(ackRuns, 0);
    h.ackClay();
    assert.equal(ackRuns, 1, 'that ACK commits the deferred markers');
    h.flushTimers();
    assert.equal(h.calls.sendClay.length, 2, 'and nothing more is due');
});

// ── The countdown alerts' message (docs/adr/0010) ───────────────────────────────────

var COUNTDOWN_WAIT = 2000;
var TICK = 60 * 1000;

test('countdowns: owed entries wait for the latch, then go once the channel is free', function () {
    resetStore();
    var h = makeHarness({ countdowns: true });
    h.scheduler.onCountdownsChanged();
    assert.equal(h.timersOf(COUNTDOWN_WAIT), 0, 'nothing before onReady');
    h.scheduler.onWatchStatus({ hasConfig: true, hasForecast: true });
    h.scheduler.onReady({ migrationClayRequired: false });
    assert.equal(h.timersOf(COUNTDOWN_WAIT), 1, 'a moment after the latch');
    assert.equal(h.calls.sendCountdowns.length, 0, 'not at once');
    h.flushTimersOf(COUNTDOWN_WAIT);
    assert.deepEqual(h.calls.order, ['countdowns']);
    h.ackCountdowns();
    h.scheduler.start();
    h.flushTimersOf(COUNTDOWN_WAIT);
    assert.equal(h.calls.sendCountdowns.length, 1, 'sent, so the tick owes them no more');
});

test('countdowns: reads that land together go in one send', function () {
    resetStore();
    var h = makeHarness({ countdowns: true });
    h.scheduler.onReady({ migrationClayRequired: false });
    h.scheduler.onCountdownsChanged();
    h.scheduler.onCountdownsChanged();
    h.scheduler.onCountdownsChanged();
    assert.equal(h.timersOf(COUNTDOWN_WAIT), 1, 'one timer');
    h.flushTimersOf(COUNTDOWN_WAIT);
    assert.equal(h.calls.sendCountdowns.length, 1);
});

test('countdowns: they wait out a send on the channel, then the tick sends them', function () {
    resetStore();
    var h = makeHarness({ countdowns: true });
    h.scheduler.onReady({ migrationClayRequired: false });
    h.setInFlight(1);
    h.scheduler.onCountdownsChanged();
    for (var i = 0; i < 5; i++) {
        assert.equal(h.timersOf(COUNTDOWN_WAIT), 1, 'look ' + (i + 1));
        h.flushTimersOf(COUNTDOWN_WAIT);
    }
    assert.equal(h.timersOf(COUNTDOWN_WAIT), 0, 'five looks, then they leave it to the tick');
    assert.equal(h.calls.sendCountdowns.length, 0, 'never beside the busy send');
    h.setInFlight(0);
    h.scheduler.start();
    assert.equal(h.timersOf(COUNTDOWN_WAIT), 1, 'the tick arms the wait again');
    h.flushTimersOf(COUNTDOWN_WAIT);
    assert.equal(h.calls.sendCountdowns.length, 1);
});

test('countdowns: they go as soon as the channel frees, within the five looks', function () {
    resetStore();
    var h = makeHarness({ countdowns: true });
    h.scheduler.onReady({ migrationClayRequired: false });
    h.setInFlight(1);
    h.scheduler.onCountdownsChanged();
    h.flushTimersOf(COUNTDOWN_WAIT);
    assert.equal(h.calls.sendCountdowns.length, 0);
    h.setInFlight(0);
    h.flushTimersOf(COUNTDOWN_WAIT);
    assert.equal(h.calls.sendCountdowns.length, 1);
});

test('countdowns: a NACK owes them to the tick, which backs off while NACKs come in a row', function () {
    resetStore();
    var h = makeHarness({ countdowns: true });
    h.scheduler.onReady({ migrationClayRequired: false });
    h.scheduler.onCountdownsChanged();
    h.flushTimersOf(COUNTDOWN_WAIT);
    h.nackCountdowns();
    h.scheduler.onCountdownsChanged();
    assert.equal(h.timersOf(COUNTDOWN_WAIT), 0, 'a change waits for the tick while the watch refuses');
    h.scheduler.start();                      // tick 1: after one NACK the resend waits no tick
    h.flushTimersOf(COUNTDOWN_WAIT);
    assert.equal(h.calls.sendCountdowns.length, 2);
    h.nackCountdowns();                       // the second NACK in a row: one tick off
    h.flushTimersOf(TICK);                    // tick 2
    assert.equal(h.timersOf(COUNTDOWN_WAIT), 0, 'tick 2 waits');
    h.flushTimersOf(TICK);                    // tick 3
    h.flushTimersOf(COUNTDOWN_WAIT);
    assert.equal(h.calls.sendCountdowns.length, 3);
    h.ackCountdowns();
    h.scheduler.onCountdownsChanged();
    assert.equal(h.timersOf(COUNTDOWN_WAIT), 1, 'an ACK ends the backoff');
});

test('countdowns: a settings save sends them in its chain, after the status and before the fetch', function () {
    resetStore();
    var h = makeHarness({ countdowns: true });
    h.scheduler.onReady({ migrationClayRequired: false });
    h.scheduler.onCountdownsChanged();
    h.scheduler.onConfigClosed({ forceFetch: true });
    h.ackClay();
    h.flushTimersOf(0);                       // the tick before the status re-bake
    assert.deepEqual(h.calls.order, ['clay', 'status:config-close', 'countdowns']);
    h.flushTimersOf(COUNTDOWN_WAIT);
    assert.equal(h.calls.sendCountdowns.length, 1, 'the chain sent what was owed: the wait sends nothing');
    h.ackCountdowns();
    assert.deepEqual(h.calls.order, ['clay', 'status:config-close', 'countdowns', 'fetch']);
});

test('countdowns: a NACK in a settings save\'s chain still runs the step after it, and the tick resends them', function () {
    resetStore();
    var h = makeHarness({ countdowns: true });
    h.scheduler.onReady({ migrationClayRequired: false });
    h.scheduler.onConfigClosed({ forceFetch: false, clearNotice: true });
    h.ackClay();
    h.flushTimersOf(0);
    h.nackCountdowns();
    assert.deepEqual(h.calls.order, ['clay', 'status:config-close', 'countdowns', 'clear']);
    h.scheduler.start();
    h.flushTimersOf(COUNTDOWN_WAIT);
    assert.equal(h.calls.sendCountdowns.length, 2);
});

test('countdowns: a watch with a new store forgets them and is sent them after its settings', function () {
    resetStore();
    // The status before the latch, as at a boot.
    var h = makeHarness({ countdowns: true });
    h.scheduler.onWatchStatus({ hasConfig: false, hasForecast: true });
    assert.equal(h.calls.clearCountdownCache, 1);
    assert.equal(h.timersOf(COUNTDOWN_WAIT), 0, 'nothing before onReady');
    h.scheduler.onReady({ migrationClayRequired: false });
    assert.deepEqual(h.calls.order, ['clay'], 'the settings first');
    h.setInFlight(1);                         // the settings still wait for their answer
    h.flushTimersOf(COUNTDOWN_WAIT);
    assert.equal(h.calls.sendCountdowns.length, 0);
    h.setInFlight(0);
    h.ackClay();
    h.flushTimersOf(COUNTDOWN_WAIT);
    assert.deepEqual(h.calls.order, ['clay', 'countdowns']);
    // The status after the latch.
    var late = makeHarness({ countdowns: true });
    late.scheduler.onReady({ migrationClayRequired: false });
    late.scheduler.onWatchStatus({ hasConfig: false, hasForecast: true });
    assert.equal(late.calls.clearCountdownCache, 1);
    assert.equal(late.timersOf(COUNTDOWN_WAIT), 1);
    // A watch that kept its store keeps its entries.
    var kept = makeHarness({ countdowns: true });
    kept.scheduler.onReady({ migrationClayRequired: false });
    kept.scheduler.onWatchStatus({ hasConfig: true, hasForecast: false });
    assert.equal(kept.calls.clearCountdownCache, 0);
    assert.equal(kept.timersOf(COUNTDOWN_WAIT), 0);
});

test('countdowns: without the countdown message nothing is owed, and a save\'s chain skips the step', function () {
    resetStore();
    var h = makeHarness();
    h.scheduler.onReady({ migrationClayRequired: false });
    h.scheduler.onCountdownsChanged();
    h.scheduler.onWatchStatus({ hasConfig: false, hasForecast: true });
    assert.equal(h.timersOf(COUNTDOWN_WAIT), 0);
    h.ackClay();
    h.scheduler.onConfigClosed({ forceFetch: true });
    h.ackClay();
    h.flushTimersOf(0);
    assert.deepEqual(h.calls.order, ['clay', 'clay', 'status:config-close', 'fetch']);
});

// The notice line still due after an OK over the settings page's line (onNoticeAcked) looks at
// the channel this often while another send waits for its answer.
var NOTICE_WAIT = 1000;

test('a notice OK\'d over the settings page\'s line: the line still due goes at once while the channel is free', function () {
    resetStore();
    var h = makeHarness({ countdowns: true });
    h.scheduler.onNoticeAcked();
    assert.equal(h.calls.clearNoticeOnWatch, 1, 'no config close to wait for: the page may be left with Back');
    assert.equal(h.timers.length, 0);
    assert.deepEqual(h.calls.order, ['clear']);
});

test('a notice OK\'d over the line waits out a send on the channel, five looks at most, then the tick sends it', function () {
    resetStore();
    var h = makeHarness({ countdowns: true });
    h.setInFlight(1);
    h.scheduler.onNoticeAcked();
    h.scheduler.onNoticeAcked();
    for (var i = 0; i < 4; i++) {
        assert.equal(h.timersOf(NOTICE_WAIT), 1, 'look ' + (i + 1) + ', one wait for every OK');
        assert.equal(h.calls.clearNoticeOnWatch, 0, 'never beside the busy send');
        h.flushTimersOf(NOTICE_WAIT);
    }
    assert.equal(h.calls.clearNoticeOnWatch, 0, 'nor at the fifth look: owed to the tick');
    assert.equal(h.timersOf(NOTICE_WAIT), 0);
    h.scheduler.start();
    assert.equal(h.timersOf(NOTICE_WAIT), 1, 'the tick looks again, its own Clay send on the channel');
    h.setInFlight(0);
    h.flushTimersOf(NOTICE_WAIT);
    assert.equal(h.calls.clearNoticeOnWatch, 1, 'once the channel is free');
    h.flushTimersOf(TICK);
    assert.equal(h.timersOf(NOTICE_WAIT), 0);
    assert.equal(h.calls.clearNoticeOnWatch, 1, 'sent: no longer owed');
    h.setInFlight(1);
    h.scheduler.onNoticeAcked();
    assert.equal(h.timersOf(NOTICE_WAIT), 1, 'the next OK waits again');
});

test('a notice line left owed goes at the end of the config close\'s chain, or after its forced fetch at the tick',
    function () {
        resetStore();
        /**
         * Five looks at a busy channel, which leave the notice line owed.
         * @param {Object} h The harness.
         * @returns {void}
         */
        function oweNotice(h) {
            h.setInFlight(1);
            h.scheduler.onNoticeAcked();
            for (var i = 0; i < 4; i++) { h.flushTimersOf(NOTICE_WAIT); }
            assert.equal(h.calls.clearNoticeOnWatch, 0);
            h.setInFlight(0);
        }
        var h = makeHarness({ countdowns: true });
        oweNotice(h);
        h.scheduler.onConfigClosed({ forceFetch: false, clearNotice: false });
        h.ackClay();
        h.flushTimersOf(0);
        h.ackCountdowns();
        assert.deepEqual(h.calls.order, ['clay', 'status:config-close', 'countdowns', 'clear']);
        h.scheduler.start();
        h.flushTimersOf(NOTICE_WAIT);
        assert.equal(h.calls.clearNoticeOnWatch, 1, 'sent once: no longer owed');

        resetStore();
        h = makeHarness({ countdowns: true });
        oweNotice(h);
        h.scheduler.onConfigClosed({ forceFetch: true, clearNotice: false });
        h.ackClay();
        h.flushTimersOf(0);
        h.ackCountdowns();
        assert.deepEqual(h.calls.order, ['clay', 'status:config-close', 'countdowns', 'fetch']);
        h.scheduler.start();
        assert.equal(h.calls.clearNoticeOnWatch, 1, 'the tick sends it');
    });

test('a notice OK\'d over the line goes as soon as the channel frees; without the dep, nothing', function () {
    resetStore();
    var h = makeHarness({ countdowns: true });
    h.setInFlight(1);
    h.scheduler.onNoticeAcked();
    assert.equal(h.calls.clearNoticeOnWatch, 0, 'it waits');
    h.setInFlight(0);
    h.flushTimersOf(NOTICE_WAIT);
    assert.equal(h.calls.clearNoticeOnWatch, 1);
    var bare = createChannelScheduler({ setTimeout: function () { throw new Error('no wait'); },
        now: function () { return new Date(); } });
    bare.onNoticeAcked();
});

test('a notice line the watch NACKed is owed again: the tick sends it, backing off while NACKs come in a row',
    function () {
        resetStore();
        var h = makeHarness({ countdowns: true });
        h.scheduler.onNoticeAcked();
        h.nackNotice();
        assert.equal(h.timersOf(NOTICE_WAIT), 0, 'nothing beside the NACK');
        h.scheduler.start();
        assert.equal(h.calls.clearNoticeOnWatch, 2, 'the tick sends it again');
        h.nackNotice();
        h.flushTimersOf(TICK);
        assert.equal(h.calls.clearNoticeOnWatch, 2, 'two NACKs in a row: a tick waits');
        h.flushTimersOf(TICK);
        assert.equal(h.calls.clearNoticeOnWatch, 3, 'then the tick sends it');
        h.ackNotice();
        h.flushTimersOf(TICK);
        h.flushTimersOf(TICK);
        assert.equal(h.calls.clearNoticeOnWatch, 3, 'ACKed: no longer owed');
        h.scheduler.onNoticeAcked();
        h.nackNotice();
        h.flushTimersOf(TICK);
        assert.equal(h.calls.clearNoticeOnWatch, 5, 'the ACK ended the backoff: the next OK\'s line goes at the next tick');

        resetStore();
        h = makeHarness({ countdowns: true });
        h.scheduler.onConfigClosed({ forceFetch: false, clearNotice: true });
        h.ackClay();
        h.flushTimersOf(0);
        h.ackCountdowns();
        assert.deepEqual(h.calls.order, ['clay', 'status:config-close', 'countdowns', 'clear']);
        h.nackNotice();
        h.scheduler.start();
        assert.equal(h.calls.clearNoticeOnWatch, 2, 'the config close\'s chain\'s too');
    });
