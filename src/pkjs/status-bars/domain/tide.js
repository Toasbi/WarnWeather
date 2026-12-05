// src/pkjs/status-bars/domain/tide.js
//
// The Tide slot (app-slots.js APPS tide): the Tide app's next high and low tide, which its plugin
// works out itself from the user's spot and the date (tide/spot, one instance: next_high and
// next_low, each a moment). The slot's Next row picks which tide it shows (NEXT): the next of
// either, or only high or only low tides; its Show row how (KINDS): the tide and the time until it
// ("High 2h12'"), the tide and its time ("High 16:42"), or the time alone, until or at (canvas
// round 45, the Tide board). Each pair writes the slot's text and values (SHOWS), so a slot's
// settings say it all, as the Stock slot's do.
//
// The next of either reads both tides, and its slot shows the one that comes first (soonerOf),
// as the high or low tide's own choice of the same kind writes it: as each tide passes, the next
// shows (app-slots.js drawnOf). The time until counts down on the watch (plugin-value-text.js
// momentMark), and the plugin is read again a minute after the tide (plugin-value-reads.js
// passedReadAt).
//
// Pure. ES5 only (aplite PKJS, though aplite never shows the slot); dual context, for the settings
// page (window.Tide).
(function () {
    var MINUTE_MS = 60 * 1000;

    /** The Tide app's plugin (its manifest: tide/spot, one instance, the user's spot). */
    var TIDE = 'a3b7c9d1-4e5f-6a8b-9c0d-1e2f3a4b5c6d';

    /** Its item. */
    var ITEM = 'tide/spot';

    /**
     * The Next row's choices: which tide the slot shows, by its name, and the properties it reads,
     * the high tide's first. The next of either is where a slot starts.
     */
    var NEXT = [
        { id: 'either', name: 'High or low tide', properties: ['next_high', 'next_low'] },
        { id: 'high', name: 'High tide', properties: ['next_high'] },
        { id: 'low', name: 'Low tide', properties: ['next_low'] }
    ];

    /** The word the slot writes before a tide's time, by its property. */
    var WORDS = { next_high: 'High', next_low: 'Low' };

    /**
     * The Show row's choices, by their names while Tide is not read: each the format a tide's time
     * shows in (value-format.js FORMATS) and whether its word goes before it.
     */
    var KINDS = [
        { id: 'wordLeft', name: 'Tide and time left', format: 'until', word: true },
        { id: 'wordTime', name: 'Tide and time', format: 'hm', word: true },
        { id: 'left', name: 'Time left', format: 'until', word: false },
        { id: 'time', name: 'Time', format: 'hm', word: false }
    ];

    /**
     * @param {Object} next A Next choice. @param {Object} kind A Show choice.
     * @returns {Object} The pair as an app's Show choice (app-slots.js APPS shows): its id
     *   ('highWordLeft'; the next of either's without the prefix), its name, its slot text and its
     *   values, and the Next row's choice it is of (lead) and its kind. The next of either writes
     *   both tides ('High {1} Low {2}'), which the slot shows the sooner of (soonerOf).
     */
    function showOf(next, kind) {
        var words = next.properties.map(function (property, at) {
            var token = '{' + (at + 1) + '}';
            return kind.word ? WORDS[property] + ' ' + token : token;
        });
        return {
            id: next.id === 'either' ? kind.id : next.id + kind.id.charAt(0).toUpperCase() + kind.id.slice(1),
            name: kind.name,
            text: words.join(' '),
            values: next.properties.map(function (property) { return { property: property, format: kind.format }; }),
            lead: next.id,
            kind: kind.id
        };
    }

    /** Every pair, the next of either's first: where a slot starts is its first. */
    var SHOWS = [];
    NEXT.forEach(function (next) {
        KINDS.forEach(function (kind) { SHOWS.push(showOf(next, kind)); });
    });

    /**
     * Which of the next of either's two tides the slot shows: the one that comes first, through
     * its own minute (the watch writes "now" in it); where both have passed, the later; where only
     * one is read, that one.
     * @param {Array<?Object>} readings The high tide's reading and the low tide's (each a moment's:
     *   time, in epoch ms), null for none.
     * @param {number} nowMs Now, in epoch ms.
     * @returns {number} Its place in readings: 0 or 1; -1 where neither has a time.
     */
    function soonerOf(readings, nowMs) {
        var best = -1;
        var bestTime = null;
        var coming = false;
        readings.forEach(function (reading, at) {
            var time = reading && typeof reading.time === 'number' ? reading.time : null;
            var ahead = time !== null && time + MINUTE_MS > nowMs;
            if (time === null) { return; }
            if (best === -1 || (ahead && (!coming || time < bestTime)) || (!ahead && !coming && time > bestTime)) {
                best = at;
                bestTime = time;
                coming = ahead;
            }
        });
        return best;
    }

    var api = {
        TIDE: TIDE,
        ITEM: ITEM,
        NEXT: NEXT,
        KINDS: KINDS,
        SHOWS: SHOWS,
        soonerOf: soonerOf
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.Tide = api;
    }
})();
