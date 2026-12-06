// src/pkjs/weather/domain/keys/key-result.js — watch runtime (PKJS) + settings webview. ES5 only (aplite PKJS
// bundles this file too, and the settings page loads it as window.KeyResult).
//
// The last answer each keyed source gave the user's own API key: the one record behind
// the settings page's key status (page/weather/keys/key-status.js: "Key ••••1234 · ✓ works",
// "✗ rejected: invalid key (401)", the tab's dot and the Save dialog).
//
// ONE map, stored by weather/adapter/key-results-store.js (storage-keys.js KEY_RESULTS_KEY),
// by source id:
//   {<id>: {keyHash, status, at}}
// — the source the phone asked (a weather provider's id, or a radar source's:
// 'rainbowkey' for "Rainbow (own key)"), the fingerprint of the key the request carried
// (key-fingerprint.js, never the key itself), the HTTP status that answered it, and when that
// answer first came (epoch ms: the settings page's warnings date a refused key by it, and a
// later one, another key's, makes the warning new again).
// Tomorrow.io's key serves the forecast and the radar under the one id 'tomorrowio', so
// the newest answer either of them got is that key's verdict. Who writes it:
//   fetch-cycle.js   a weather update, for each keyed provider its sources asked
//                    (fetch-sources.js answers: the Provider, and the provider of
//                    each reading pick): 200 once its forecast reached the watch, a 401/403
//                    when the provider refused the key (when the forecast's own failure is
//                    one, it arms auth-backoff.js);
//   radar-fetch.js   a keyed radar request (fetchRadarJson's opts.keyResult): 200 for an
//                    answer it could parse, the status of one that failed.
// Only an answer that says something about the key is kept (classify): a 2xx (stored as
// 200) or a 429 (the key is known, over its allowance) for a working key, a 401/403 for a
// refused one. Anything else — no connection, a timeout, a 5xx, an out-of-coverage 404 —
// leaves the last verdict standing. The map is not the auth backoff (the "stop fetching"
// gate a forced fetch clears), so a forced fetch that then fails for another reason keeps
// a refused key refused. Written only when an entry changes; never logged, never sent.
//
// The page reads the map through verdictOf, classify reads its Test button's answers
// too, and auth-backoff.js asks classify about a failure's code (statusOfCode) before it
// stops fetching, so what a status says about a key is decided here only.
(function () {
    var keyFingerprint = (typeof require !== 'undefined') ? require('./key-fingerprint.js') : null;

    /**
     * What an HTTP status says about the KEY: 'ok' when the source served it (2xx) or
     * knows it but is rate-limiting it (429), 'rejected' for a 401/403, null for anything
     * that says nothing about the key (no answer, a timeout, a server error, an
     * unexpected status).
     * @param {number} status The HTTP status.
     * @returns {?string} 'ok', 'rejected' or null.
     */
    function classify(status) {
        if ((status >= 200 && status < 300) || status === 429) { return 'ok'; }
        if (status === 401 || status === 403) { return 'rejected'; }
        return null;
    }

    /**
     * The HTTP status a failure code carries: a transport error's 'status_401' or a
     * provider's 'owm_status_401' -> 401; 0 for a code that carries none ('timeout').
     * @param {*} code The failure code.
     * @returns {number} The status, or 0.
     */
    function statusOfCode(code) {
        var m = /(^|_)status_(\d+)$/.exec(typeof code === 'string' ? code : '');
        return m ? parseInt(m[2], 10) : 0;
    }

    /**
     * The map, parsed from its stored JSON. Never throws.
     * @param {*} raw The map as stored (a JSON string), or absent.
     * @returns {Object} The map; {} when absent, unreadable or not a map.
     */
    function parseMap(raw) {
        try {
            var map = JSON.parse(raw);
            return (map && typeof map === 'object' && !Array.isArray(map)) ? map : {};
        } catch (e) {
            return {};
        }
    }

    /**
     * The map with a source's answer to the key a request carried, when the answer says
     * something about the key (classify) and differs from the source's entry.
     * @param {Object} map The current map (not changed).
     * @param {string} id The source id ('openweathermap', 'tomorrowio', 'rainbowkey', ...).
     * @param {*} apiKey The key the request carried (fingerprinted, never stored); a
     *   keyless source's blank or absent key records nothing.
     * @param {number} status The HTTP status that answered it.
     * @param {number} [at] When it answered, in epoch milliseconds; kept while the answer stays
     *   the same (no write), so it is when the source first said it of this key.
     * @returns {?Object} The new map, or null when nothing changes.
     */
    function withAnswer(map, id, apiKey, status, at) {
        if (!classify(status) || typeof id !== 'string' || !id || !keyFingerprint) { return null; }
        var keyHash = keyFingerprint.fingerprint(apiKey);
        if (!keyHash) { return null; }
        var code = (status >= 200 && status < 300) ? 200 : status;
        var last = Object.prototype.hasOwnProperty.call(map, id) ? map[id] : null;
        if (last && last.keyHash === keyHash && last.status === code) { return null; }
        var next = Object.assign({}, map);
        next[id] = { keyHash: keyHash, status: code };
        if (typeof at === 'number' && isFinite(at)) { next[id].at = at; }
        return next;
    }

    /**
     * The phone's verdict on one source's key, from the map as the page received it
     * (userData.keyResults): the source's entry, when it is about this exact key and says
     * something about it.
     * @param {*} raw The map as stored (a JSON string), or absent.
     * @param {string} id The source id.
     * @param {string} keyHash The fingerprint of the key in the settings.
     * @returns {?{state: string, status: number, at: (number|undefined)}} state 'ok' or
     *   'rejected', the status behind it and, where the record keeps it, when it came; null when
     *   the record says nothing about this key.
     */
    function verdictOf(raw, id, keyHash) {
        if (typeof raw !== 'string' || !raw || typeof id !== 'string' || !keyHash) { return null; }
        var map = parseMap(raw);
        var entry = Object.prototype.hasOwnProperty.call(map, id) ? map[id] : null;
        var state = (entry && entry.keyHash === keyHash) ? classify(entry.status) : null;
        var out = state ? { state: state, status: entry.status } : null;
        if (out && typeof entry.at === 'number' && isFinite(entry.at)) { out.at = entry.at; }
        return out;
    }

    var api = {
        classify: classify,
        statusOfCode: statusOfCode,
        parseMap: parseMap,
        withAnswer: withAnswer,
        verdictOf: verdictOf
    };

    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.KeyResult = api; }
})();
