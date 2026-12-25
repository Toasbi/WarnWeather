// src/pkjs/wire/adapter/channel-scheduler.js
//
// Channel scheduler: decides WHEN Clay settings and weather fetches ride the
// half-duplex AppMessage channel so the two never collide. Every side effect
// (sending, fetching, timers, clock, cache-clears) is injected via deps, so the
// ordering invariants run under Node's test runner instead of only inside the
// Pebble runtime. Extracted verbatim from index.js's inline handshake/tick/
// day-stamp logic — every path maps 1:1 to the original, with one
// intentional exception: in fixture mode the readiness latch never sets, so
// startup drains are suppressed (previously a fixture run could drain a real
// startup fetch).

var storageKeys = require('../../settings/domain/storage-keys.js');
var nackBackoff = require('../domain/nack-backoff.js');

/**
 * How long the countdown entries the watch is owed wait (onCountdownsChanged): a moment, so the
 * answers of reads that land together go in one send, and while another send waits for its
 * answer, that long again, COUNTDOWN_SOON_TRIES times in all; then the tick sends them.
 */
var COUNTDOWN_SOON_MS = 2000;
var COUNTDOWN_SOON_TRIES = 5;

/**
 * How long the notice line still due waits after an OK over the settings page's line
 * (onNoticeAcked) while another send waits for its answer, NOTICE_SOON_TRIES looks at most; then
 * the tick, or the config close's chain, sends it.
 */
var NOTICE_SOON_MS = 1000;
var NOTICE_SOON_TRIES = 5;

/**
 * Create a channel scheduler.
 *
 * @param {Object} deps Injected behavior + environment.
 * @param {function(Function=, Function=):void} deps.sendClay Deduping Clay send; calls onSuccess after ACK (or immediately when unchanged), onFailure on NACK.
 * @param {function(boolean):void} deps.startFetch Run a weather fetch; the boolean is the force flag.
 * @param {function(string, Function=, Function=):void} deps.resendStatus Re-bake the status category from the last bake's payload against the live settings and send it (status-rebake.js); calls onSuccess after ACK (or immediately when unchanged or there is nothing to re-bake), onFailure on NACK.
 * @param {function():boolean} deps.shouldFetchNow True when a non-forced refresh is due.
 * @param {function():void} deps.refreshHolidays Ensure holiday data is cached; new data comes back through onHolidaysUpdated.
 * @param {function():void} deps.onTick The app's own jobs of the minute, run at the end of every tick.
 * @param {function():void} deps.clearClayCache Forget the last-sent Clay so the next send goes through.
 * @param {function():void} deps.clearWeatherCaches Forget the last-sent weather categories.
 * @param {function(Function=, Function=):void} [deps.clearNoticeOnWatch] Push the NOTICE_TEXT still due once a pure OK on a notice's warning took its line off ('' clears the watch overlay): at the config close, or over the settings page's line (onNoticeAcked); calls onSuccess after ACK (or immediately when unchanged), onFailure on NACK.
 * @param {function():?string} [deps.effectiveThemeId] The auto-switch theme in effect right now, or null while the switch is off (theme-schedule.js via index.js).
 * @param {function(Function=, Function=):void} [deps.sendCountdowns] Deduping send of the countdown alerts' entries the watch should hold now (outbox.js sendCountdowns); calls onSuccess after ACK (or immediately when unchanged, or for a watch that shows no countdowns), onFailure on NACK. Absent: the channel carries no countdowns.
 * @param {function():void} [deps.clearCountdownCache] Forget the last-sent countdown entries.
 * @param {function():number} [deps.sendsInFlight] How many sends wait for the watch's answer (outbox.js sendsInFlight), which the countdown entries wait out; absent = none.
 * @param {function(Function, number):*} deps.setTimeout Timer function (injected so tests drive a fake queue).
 * @param {function():Date} deps.now Current-time supplier (injected for a fake clock).
 * @returns {{onWatchStatus: Function, onReady: Function, onConfigClosed: Function, onHolidaysUpdated: Function, onCountdownsChanged: Function, onNoticeAcked: Function, onStorageReset: Function, start: Function}} The scheduler.
 */
function createChannelScheduler(deps) {
    // Readiness latch: replaces index.js's `app.settings && app.provider` peek.
    var ready = false;
    // Watch reported no persisted config (replaces app.pendingClaySend).
    var pendingClaySend = false;
    // Watch reported no/stale forecast (replaces app.pendingStartupFetch).
    var pendingStartupFetch = false;
    // The auto theme id the watch was last sent (or is being sent); null means
    // unknown (fresh PKJS session, or a Clay send NACKed), so the next tick
    // attempts one flip send — the content-deduping outbox turns it
    // into a no-op unless the watch really is behind (e.g. PKJS restarted across
    // a sunset). A startup Clay send claims it BEFORE sending (claimThemeStamp):
    // the outbox only knows a payload once it is ACKed, so it cannot dedupe the
    // first tick's send against one still in flight.
    var lastEffectiveTheme = null;
    // The boot's deferred migration-marker commit (onReady's onClayAck), held
    // until ANY scheduler Clay send is ACKed, not only the boot one: every later
    // send carries the same migrated blob. Were only the boot send allowed to run
    // it, a NACK there would leave the markers unset for the whole session, and
    // the next launch would re-run the migration over whatever the user chose in
    // between (it cannot tell a post-migration pick from the old seeded value).
    var pendingClayAck = null;
    // The tick's resend of a NACKed settings message backs off while it keeps NACKing
    // (nack-backoff.js: 1, 2, then every 4 minute ticks). Each resend is the whole bundle
    // (the outbox forgot it before the NACKed send). A settings ACK ends it; settings saved
    // while the watch was out of reach arrive at most 4 minutes after it answers again.
    var clayRetry = nackBackoff.createNackBackoff();
    // The countdown alerts' entries ride a message of their own (docs/adr/0010). Owed when they
    // may have changed (onCountdownsChanged) or the watch's store is new (onWatchStatus), and
    // sent once the channel is free (payCountdownsSoon): never beside another send, which the
    // half-duplex channel would collide. A settings save sends them in its chain
    // (onConfigClosed). A NACK owes them again, to the tick, whose resends back off while NACKs
    // come in a row, as the settings message's do.
    var countdownsOwed = false;
    var countdownTimer = null;
    var countdownRetry = nackBackoff.createNackBackoff();
    // The notice line still due after an OK over the settings page's line, waiting for the
    // channel (onNoticeAcked): its timer, or null; and whether it is owed, once every look found
    // the channel busy, to the tick or the config close's chain (pushNotice), or once the watch
    // NACKed it, to the tick, whose resends back off while NACKs come in a row (noticeRefused).
    var noticeTimer = null;
    var noticeOwed = false;
    var noticeRetry = nackBackoff.createNackBackoff();

    /**
     * Today's local-day stamp (year-month-date) for detecting a day rollover.
     *
     * @returns {string} A stable key for the current local day.
     */
    function localDayStamp() {
        var d = deps.now();
        return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
    }

    /**
     * Record that the watch already holds today's HOLIDAYS mask so the next
     * day-change tick suppresses an identical (colliding) Clay send.
     *
     * @returns {void}
     */
    function markHolidayDaySent() {
        localStorage.setItem(storageKeys.LAST_HOLIDAY_DAY_KEY, localDayStamp());
    }

    /**
     * Forget the day stamp after a NACKed Clay send (every one carries the
     * HOLIDAYS mask), so the tick's day-change resend retries it (and keeps
     * retrying, backing off, until one is ACKed).
     *
     * @returns {void}
     */
    function forgetHolidayDaySent() {
        localStorage.removeItem(storageKeys.LAST_HOLIDAY_DAY_KEY);
    }

    /**
     * Every scheduler Clay send goes through here. Success — an ACK, or the
     * outbox's deduped no-op, which means the watch already holds those bytes —
     * first runs the pending deferred migration commit, once.
     *
     * A NACK of ANY of them — the startup handshake, a migration, a config
     * close, the day-change or holiday-data resend, a theme flip — arms one
     * retry policy before onFailure runs: forget the theme stamp and today's
     * holiday day stamp, so the tick's day-change resend re-delivers the
     * settings the watch never got until one is ACKed, whether
     * or not Theme switching is on (that ACK also commits a pending migration's
     * markers; the outbox dedupes it when a later send already landed). One
     * policy here, so no send can miss it: a config-close Clay left to wait for
     * midnight would have the forced fetch after it land new alert entries
     * against the old thresholds blob. While NACKs come in a row, that resend
     * backs off (clayRetry); an ACK or the outbox's no-op ends it.
     *
     * @param {Function} [onSuccess] Called after ACK, or immediately when unchanged.
     * @param {Function} [onFailure] Called on NACK, after the retry is armed.
     * @returns {void}
     */
    function sendClay(onSuccess, onFailure) {
        deps.sendClay(function () {
            var commit = pendingClayAck;
            pendingClayAck = null;
            clayRetry.ack();
            if (commit) {
                commit();
            }
            if (typeof onSuccess === 'function') {
                onSuccess();
            }
        }, function (e) {
            lastEffectiveTheme = null;
            forgetHolidayDaySent();
            clayRetry.nack();
            if (typeof onFailure === 'function') {
                onFailure(e);
            }
        });
    }

    /**
     * Owe the watch the countdown entries, where the channel carries them.
     *
     * @returns {void}
     */
    function oweCountdowns() {
        if (typeof deps.sendCountdowns === 'function') {
            countdownsOwed = true;
        }
    }

    /**
     * Send the countdown entries the watch should hold, deduped by the outbox, then run `next`
     * whatever the answer. A NACK owes them again, to the tick.
     *
     * @param {?Function} next What the channel carries after them, or null.
     * @returns {void}
     */
    function sendCountdowns(next) {
        var then = function () {
            if (typeof next === 'function') {
                next();
            }
        };
        if (typeof deps.sendCountdowns !== 'function') {
            then();
            return;
        }
        countdownsOwed = false;
        deps.sendCountdowns(function () {
            countdownRetry.ack();
            then();
        }, function () {
            countdownsOwed = true;
            countdownRetry.nack();
            then();
        });
    }

    /**
     * Send the owed countdown entries COUNTDOWN_SOON_MS from now, or, while another send waits
     * for its answer then, COUNTDOWN_SOON_MS later again, `tries` times in all, and after that
     * at the tick. One timer at a time; nothing once the entries are no longer owed (a chain
     * sent them).
     *
     * @param {number} tries How many times it looks at the channel.
     * @returns {void}
     */
    function payCountdownsSoon(tries) {
        if (countdownTimer !== null) {
            return;
        }
        countdownTimer = deps.setTimeout(function () {
            countdownTimer = null;
            if (!countdownsOwed) {
                return;
            }
            if (typeof deps.sendsInFlight === 'function' && deps.sendsInFlight() > 0) {
                if (tries > 1) {
                    payCountdownsSoon(tries - 1);
                }
                return;
            }
            sendCountdowns(null);
        }, COUNTDOWN_SOON_MS);
    }

    /**
     * The countdown entries the watch should hold may have changed (a read of a countdown's
     * plugin): send them once the channel is free (payCountdownsSoon). Before onReady they wait
     * for it; while the watch refuses sends (a NACK in a row) they wait for the tick's backoff,
     * which an early send would cut short.
     *
     * @returns {void}
     */
    function onCountdownsChanged() {
        oweCountdowns();
        if (ready && countdownsOwed && countdownRetry.nacksInARow() === 0) {
            payCountdownsSoon(COUNTDOWN_SOON_TRIES);
        }
    }

    /**
     * Push the notice line still due (clearNoticeOnWatch) now, or, while another send waits for
     * its answer, NOTICE_SOON_MS later, `tries` looks in all. Never beside another send, which
     * the half-duplex channel would collide: after the last look it is owed to the tick, or to
     * the config close's chain.
     *
     * @param {number} tries How many times it looks at the channel.
     * @returns {void}
     */
    function pushNotice(tries) {
        if (typeof deps.sendsInFlight === 'function' && deps.sendsInFlight() > 0) {
            if (tries > 1) {
                noticeTimer = deps.setTimeout(function () {
                    noticeTimer = null;
                    pushNotice(tries - 1);
                }, NOTICE_SOON_MS);
            } else {
                noticeOwed = true;
            }
            return;
        }
        sendNotice();
    }

    /**
     * Send the notice line still due (clearNoticeOnWatch): no longer owed, unless the watch NACKs
     * it (noticeRefused).
     *
     * @returns {void}
     */
    function sendNotice() {
        noticeOwed = false;
        deps.clearNoticeOnWatch(function () {
            noticeRetry.ack();
        }, noticeRefused);
    }

    /**
     * The watch NACKed the notice line, so it still shows the line before: owed again, to the
     * tick, whose resends back off while NACKs come in a row (noticeRetry), as the settings
     * message's do.
     *
     * @returns {void}
     */
    function noticeRefused() {
        noticeOwed = true;
        noticeRetry.nack();
    }

    /**
     * OK on a notice's warning took its line off while the settings page is open, over the page's
     * line to the phone (warnings-store.js pageAckHandler): the watch gets the line still due in a
     * send of its own once the channel is free (pushNotice), as the config close's chain would
     * send it. One wait at a time: the line is read as it goes, so it covers every OK before it.
     *
     * @returns {void}
     */
    function onNoticeAcked() {
        if (typeof deps.clearNoticeOnWatch === 'function' && noticeTimer === null) {
            pushNotice(NOTICE_SOON_TRIES);
        }
    }

    /**
     * Record the auto theme a startup Clay send carries (sendClaySettings builds
     * from the effective settings at call time), right before that send. The
     * first tick runs synchronously after onReady, before any ACK can arrive, so
     * an ACK-time stamp would come too late and the flip path would push an
     * identical Clay back-to-back with the in-flight one.
     *
     * @returns {void}
     */
    function claimThemeStamp() {
        lastEffectiveTheme = (typeof deps.effectiveThemeId === 'function')
            ? deps.effectiveThemeId() : null;
    }

    /**
     * Run the weather fetch queued by the watch's startup state, if any.
     *
     * @returns {void}
     */
    function drainPendingStartupFetch() {
        if (pendingStartupFetch) {
            pendingStartupFetch = false;
            deps.startFetch(true);
        }
    }

    /**
     * Send whatever the startup handshake asked for: Clay first (the channel is
     * half-duplex, so the fetch chains into the Clay callbacks instead of going
     * back-to-back), then the weather fetch — on a NACK too, which sendClay has
     * already turned into a retry. No-op until onReady set the readiness latch.
     *
     * @returns {void}
     */
    function drainPendingStartupSends() {
        if (!ready) {
            return;
        }
        if (pendingClaySend) {
            pendingClaySend = false;
            // This handshake Clay carries today's HOLIDAYS mask and the auto
            // theme, so stamp both to stop the first tick's day-change and flip
            // resends from colliding with it.
            markHolidayDaySent();
            claimThemeStamp();
            sendClay(drainPendingStartupFetch, drainPendingStartupFetch);
            return;
        }
        drainPendingStartupFetch();
    }

    /**
     * Handle the watch's startup status AppMessage.
     *
     * @param {{hasConfig: boolean, hasForecast: boolean}} status Watch startup flags.
     * @returns {void}
     */
    function onWatchStatus(status) {
        if (!status.hasConfig) {
            // Fresh install or wiped persist: forget the last-sent Clay and push
            // the user's settings without requiring a settings-page visit.
            console.log('Watch reported no persisted config at startup.');
            deps.clearClayCache();
            pendingClaySend = true;
            // The new store holds no countdown entries either.
            if (typeof deps.clearCountdownCache === 'function') {
                deps.clearCountdownCache();
            }
            onCountdownsChanged();
        }
        if (status.hasForecast) {
            console.log('Watch reported valid forecast data at startup.');
            pendingStartupFetch = false;
        } else {
            // The watch renders from its own persist; if that's missing/stale the
            // last-sent caches no longer describe what the watch shows.
            console.log('Watch reported no forecast data at startup.');
            deps.clearWeatherCaches();
            pendingStartupFetch = true;
        }
        drainPendingStartupSends();
    }

    /**
     * Handle PebbleKit 'ready': set the readiness latch, then either let a
     * required migration Clay send cover the handshake send, or drain normally.
     * opts.onClayAck (the deferred migration-marker commit) runs once, on the
     * first scheduler Clay send of this session that succeeds — the migration
     * send itself, or a later one if that NACKs — and never on a NACK.
     *
     * @param {{migrationClayRequired: boolean, onClayAck: Function=}} opts Ready options.
     * @returns {void}
     */
    function onReady(opts) {
        ready = true;
        // What was owed before the latch (a read, or the handshake) goes once the channel is free.
        if (countdownsOwed) {
            payCountdownsSoon(COUNTDOWN_SOON_TRIES);
        }
        if (opts.migrationClayRequired) {
            // The migration Clay send covers any Clay queued by the handshake;
            // chain the startup fetch to keep the channel half-duplex. This Clay
            // also carries today's HOLIDAYS mask and the auto theme, so stamp both.
            pendingClaySend = false;
            markHolidayDaySent();
            claimThemeStamp();
            pendingClayAck = (typeof opts.onClayAck === 'function') ? opts.onClayAck : null;
            sendClay(drainPendingStartupFetch, drainPendingStartupFetch);
            return;
        }
        drainPendingStartupSends();
    }

    /**
     * Handle a config-webview close. Four sends, each chained into both
     * callbacks of the one before it so none rides the half-duplex channel
     * alongside another:
     *
     *   1. Clay.
     *   2. One tick later, the status re-bake (deps.resendStatus). The status
     *      category — the slot text, the highlight levels, the weather alerts'
     *      entries — is baked phone-side from the last fetch's payload, so a
     *      status-only edit (an alert unticked, a level moved, a Look, a
     *      highlight switched on over a level word an older build packed)
     *      reaches the watch here, without waiting on the network: the forced
     *      fetch below can fail (offline, a provider error, an auth backoff),
     *      and a failed fetch re-bakes nothing. It runs on EVERY close — the
     *      outbox's change detector turns it into a no-op when the status bytes
     *      are unchanged, and it still sends when index.js just dropped the
     *      weather caches (needsRefetch). The forced fetch then bakes fresher
     *      data over it when it succeeds.
     *   3. The countdown alerts' entries (deps.sendCountdowns), on every close
     *      too, deduped by the outbox: a countdown the save added, changed or
     *      removed reaches the watch with it.
     *   4. Then (when forceFetch) the forced fetch, or (when clearNotice, or a
     *      notice line an OK over the page's line left owed, and no forced fetch)
     *      the notice line still due; after a forced fetch the tick sends an owed one.
     *
     * The tick before step 2 clears the webview teardown: the AppMessage
     * channel is briefly unavailable then, so being inside the Clay callback is
     * necessary but not sufficient.
     *
     * @param {{forceFetch: boolean, clearNotice: boolean=}} opts Config-close options.
     * @returns {void}
     */
    function onConfigClosed(opts) {
        var last = null;
        var afterStatus = function () {
            sendCountdowns(last);
        };
        var afterClay = function () {
            deps.setTimeout(function () {
                deps.resendStatus('config-close', afterStatus, afterStatus);
            }, 0);
        };
        if (opts.forceFetch) {
            last = function () {
                console.log('Force fetch!');
                deps.startFetch(true);
            };
        } else if ((opts.clearNotice || noticeOwed) && deps.clearNoticeOnWatch) {
            last = sendNotice;
        }
        sendClay(afterClay, afterClay);
    }

    /**
     * Resend Clay (which carries the HOLIDAYS mask) once per local-day change so
     * a week rollover refreshes the mask without opening settings. The Clay
     * outbox dedupes by content, so only week boundaries actually transmit.
     * The send also carries the auto theme in effect (sendClaySettings builds
     * from the effective settings), so its ACK records the flip stamp. A NACK
     * forgets both stamps (sendClay), so this resend retries, after the NACK
     * backoff, instead of leaving the mask stale, or swallowing a coincident
     * theme flip (BT down at midnight), until the next boundary. It is also the
     * retry of every other NACKed scheduler Clay send.
     *
     * @returns {boolean} True when this tick sent a Clay message.
     */
    function maybeResendHolidaysOnDayChange() {
        var today = localDayStamp();
        if (localStorage.getItem(storageKeys.LAST_HOLIDAY_DAY_KEY) === today) {
            return false;
        }
        localStorage.setItem(storageKeys.LAST_HOLIDAY_DAY_KEY, today);
        sendClay(function () {
            if (typeof deps.effectiveThemeId === 'function') {
                lastEffectiveTheme = deps.effectiveThemeId();
            }
        });
        deps.refreshHolidays();
        return true;
    }

    // One holiday-data resend queued for the next turn: every onUpdated call that
    // lands before it goes out rides that one send. A year-boundary ensure()
    // fetches two years, and answers that land in separate turns (separate XHR
    // loads, the usual case) each queue their own send; when the second collides
    // with the first and NACKs, the tick's day-change resend retries it.
    var holidayResendQueued = false;

    /**
     * Put freshly fetched holiday data on the watch (refreshHolidays' Nager
     * callback): one Clay send, which carries the rebuilt HOLIDAYS mask. It lands
     * at an arbitrary moment — often while the config-close or startup Clay is
     * still in flight — so it can NACK; the cache is fresh by then and nothing
     * would fetch (or send) it again before the next midnight, so it relies on
     * sendClay's retry: a NACK forgets the day stamp and the next tick's
     * day-change resend retries it.
     *
     * @returns {void}
     */
    function onHolidaysUpdated() {
        if (holidayResendQueued) {
            return;
        }
        holidayResendQueued = true;
        deps.setTimeout(function () {
            holidayResendQueued = false;
            sendClay();
        }, 0);
    }

    /**
     * Resend Clay when the automatic theme switch crosses a day/night boundary.
     * sendClaySettings builds its payload from the effective settings, so the
     * resend carries the flipped CLAY_THEME plus every colour re-resolved for
     * it. Boundary detection compares deps.effectiveThemeId() across ticks;
     * a NACK forgets the stamps (sendClay), so the next tick's day-change
     * resend retries the flip.
     *
     * @returns {void}
     */
    function maybeResendThemeOnFlip() {
        if (typeof deps.effectiveThemeId !== 'function') {
            return;
        }
        var themeId = deps.effectiveThemeId();
        if (themeId === null || themeId === lastEffectiveTheme) {
            return;
        }
        lastEffectiveTheme = themeId;
        sendClay();
    }

    /**
     * Per-minute scheduler body: resend holidays on a day change, resend Clay
     * on an auto-theme day/night flip (skipped when the day-change resend
     * already carried the flipped theme this tick — one Clay send per tick
     * keeps the half-duplex channel clean), send countdown entries and a notice
     * line still owed once the channel is free, attempt a non-forced weather
     * fetch when due and run the app's own jobs, re-armed one minute out.
     *
     * @returns {void}
     */
    function tick() {
        // Armed first: a job that throws (its error still reaches the log) must not stop the
        // minute for good, and with it the fetches and every send the watch is owed.
        deps.setTimeout(tick, 60 * 1000); // 60 * 1000 milsec = 1 minute
        console.log('Tick from PKJS!');
        // One Clay send per tick keeps the half-duplex channel clean: when the
        // day-change resend fires it also carries the effective theme, and its
        // ACK/NACK callbacks own the flip stamp. Both are the resend of a NACKed
        // settings message, so both wait out its backoff.
        if (!clayRetry.waitTick() && !maybeResendHolidaysOnDayChange()) {
            maybeResendThemeOnFlip();
        }
        // Countdown entries a NACK left owed, or that waited out a busy channel: through the
        // timer, which waits out a Clay send this tick made. Their own backoff counts the ticks.
        if (countdownsOwed && !countdownRetry.waitTick()) {
            payCountdownsSoon(COUNTDOWN_SOON_TRIES);
        }
        // The notice line an OK left owed: looked at again, its looks waiting out a send this
        // tick made. Its own backoff counts the ticks after a NACK.
        if (noticeOwed && noticeTimer === null && !noticeRetry.waitTick()) {
            pushNotice(NOTICE_SOON_TRIES);
        }
        if (deps.shouldFetchNow()) {
            deps.startFetch(false);
        }
        deps.onTick();
    }

    /**
     * The phone storage was just wiped ("Reset watchface"): drop the pending
     * migration commit, so the Clay send that follows the reset cannot write
     * migration markers back into the emptied store — the next launch boots as a
     * fresh install and runs every migration against fresh defaults.
     *
     * @returns {void}
     */
    function onStorageReset() {
        pendingClayAck = null;
    }

    /**
     * Start the self-rearming 60 s tick. Runs the first tick synchronously.
     * Must be called only after onReady (index.js honors this; the fixture path
     * never calls start()).
     *
     * @returns {void}
     */
    function start() {
        tick();
    }

    return {
        onWatchStatus: onWatchStatus,
        onReady: onReady,
        onConfigClosed: onConfigClosed,
        onHolidaysUpdated: onHolidaysUpdated,
        onCountdownsChanged: onCountdownsChanged,
        onNoticeAcked: onNoticeAcked,
        onStorageReset: onStorageReset,
        start: start
    };
}

module.exports = createChannelScheduler;
