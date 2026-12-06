// src/pkjs/page/settings/phone-messages.js — ES5. The settings page's line to the phone side
// (settings/adapter/page-messages.js), where the Pebble app gives the page one: from Pebble app
// 2.0.0, and in 1.16 to 1.18 with the plugins preview on, the page's Pebble object has
// sendMessage(target, message), whose promise brings the phone side's answer. Elsewhere (an
// older Pebble app, the emulator, a desktop browser) the page has no line, and every question
// is answered {error: 'NO_LINE'} at once: the page gets by with what the phone put in its URL.
//
// The Pebble app tells the page that PKJS is ready as soon as it has started it, before
// WarnWeather's script has run, and a message sent then is refused or lost: the Pebble app
// answers "did not answer" only after 30 s. So the line pings first, every PROBE_MS until one
// ping is answered, and asks nothing before; it gives up after CONNECT_MS. A question asked
// meanwhile waits, and goes out once a ping is answered, or is answered {error: 'NO_ANSWER'}
// when the line gives up; a question after that pings again. Once answered, the line stays so
// for the page's life: the phone side listens for as long as PKJS runs, and a question it does
// not answer gets the Pebble app's "did not answer".
//
// Every answer reaches the asker as it came, or as {error: code}: the phone side's own code
// (settings/adapter/page-messages.js, and each handler's), else NO_ANSWER (the Pebble app's
// error, whose words are not this app's, or a promise that failed).
//
// Dual-context: a CommonJS module in the tests, a plain concatenated <script> in the settings
// page (scripts/build-config-page.js APP_FILES; window.PhoneMessages, whose shared() is the
// page's one line). The Pebble object is read at each question, as the Pebble app may hand it
// over after the page's scripts ran; the timers are injected, each host function wrapped.
(function () {
    /** How often the line pings until a ping is answered, in ms. */
    var PROBE_MS = 1000;
    /** How long it pings before it gives up, in ms. */
    var CONNECT_MS = 24000;
    /** The phone side's error codes: words of capitals and underscores (page-messages.js). */
    var CODE = /^[A-Z][A-Z_]*$/;

    /**
     * @param {*} reply An answer, as the Pebble app hands it over.
     * @returns {boolean} Whether it is the phone side's answer: an object without an error.
     */
    function isAnswer(reply) {
        return Boolean(reply) && typeof reply === 'object' && !reply.error;
    }

    /**
     * @param {*} reply An answer that is none (isAnswer).
     * @returns {{error: string}} Its error, as the asker gets it: the phone side's code, else
     *   NO_ANSWER.
     */
    function failed(reply) {
        var code = reply && typeof reply === 'object' ? reply.error : null;
        return { error: typeof code === 'string' && CODE.test(code) ? code : 'NO_ANSWER' };
    }

    /**
     * A line to the phone side.
     * @param {Object} deps The page's environment.
     * @param {function(): ?Object} deps.pebble The page's Pebble object, or null.
     * @param {function(function(): void, number): *} deps.setInterval A timer.
     * @param {function(*): void} deps.clearInterval Ends one.
     * @returns {{available: function(): boolean, connect: function(): void,
     *   ask: function(Object, function(Object): void): void, state: function(): string}}
     *   The line: whether the page has one, the pings started now, a question, and where it is
     *   ('idle', 'probing', 'answering', or 'gone' once it gave up).
     */
    function create(deps) {
        var state = 'idle';
        var waiting = [];
        var timer = null;
        var waited = 0;

        /** @returns {?Object} The Pebble object, where it can send to the phone side; else null. */
        function pebble() {
            var p = deps.pebble();
            return p && typeof p.sendMessage === 'function' ? p : null;
        }

        /**
         * Send one message, and hand its answer on (isAnswer, failed).
         * @param {Object} message The message.
         * @param {function(Object): void} done Handed the answer.
         * @returns {void}
         */
        function send(message, done) {
            var answer = null;
            try {
                answer = pebble().sendMessage('pkjs', message);
            }
            catch (ex) {
                answer = null;
            }
            if (!answer || typeof answer.then !== 'function') {
                done({ error: 'NO_ANSWER' });
                return;
            }
            answer.then(function (reply) {
                done(isAnswer(reply) ? reply : failed(reply));
            }, function () {
                done({ error: 'NO_ANSWER' });
            });
        }

        /**
         * The pings end: answered, the questions waiting go out; else each is answered NO_ANSWER.
         * @param {boolean} answered Whether a ping was answered.
         * @returns {void}
         */
        function settle(answered) {
            var list = waiting;
            if (timer !== null) {
                deps.clearInterval(timer);
                timer = null;
            }
            state = answered ? 'answering' : 'gone';
            waiting = [];
            list.forEach(function (q) {
                if (answered) { send(q.message, q.done); } else { q.done({ error: 'NO_ANSWER' }); }
            });
        }

        /** One ping, whose answer ends the pings (settle). @returns {void} */
        function ping() {
            send({ type: 'ping' }, function (reply) {
                if (state === 'probing' && isAnswer(reply)) { settle(true); }
            });
        }

        /**
         * Start pinging, where the page has a line that is not answering or pinging already: a
         * ping now, then every PROBE_MS until one is answered, CONNECT_MS at most. None waits for
         * another's answer: one sent before the phone side listened may never get one.
         * @returns {void}
         */
        function connect() {
            if (state === 'probing' || state === 'answering' || !pebble()) { return; }
            state = 'probing';
            waited = 0;
            timer = deps.setInterval(function () {
                waited += PROBE_MS;
                if (waited >= CONNECT_MS) {
                    settle(false);
                    return;
                }
                ping();
            }, PROBE_MS);
            ping();
        }

        /**
         * Ask the phone side something.
         * @param {Object} message {type, ...} (page-messages.js).
         * @param {function(Object): void} done Handed the answer, or {error: code}: NO_LINE at
         *   once where the page has no line.
         * @returns {void}
         */
        function ask(message, done) {
            if (!pebble()) {
                done({ error: 'NO_LINE' });
                return;
            }
            if (state === 'answering') {
                send(message, done);
                return;
            }
            waiting.push({ message: message, done: done });
            connect();
        }

        return {
            available: function () { return Boolean(pebble()); },
            connect: connect,
            ask: ask,
            state: function () { return state; }
        };
    }

    var sharedLine = null;

    /**
     * @returns {Object} The page's one line (create), on the page's Pebble object and timers.
     */
    function shared() {
        if (!sharedLine) {
            sharedLine = create({
                pebble: function () { return typeof window !== 'undefined' && window.Pebble ? window.Pebble : null; },
                setInterval: function (fn, ms) { return setInterval(fn, ms); },
                clearInterval: function (id) { clearInterval(id); }
            });
        }
        return sharedLine;
    }

    var api = { PROBE_MS: PROBE_MS, CONNECT_MS: CONNECT_MS, isAnswer: isAnswer, create: create, shared: shared };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.PhoneMessages = api; }
})();
