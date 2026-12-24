// src/pkjs/notices/domain/warning-texts.js — ES5. The settings page's warnings: what each kind
// says, from the warning the phone hands over (notices/domain/warnings.js derives them) and the
// settings the page holds: what's wrong, what it means on the watch, and its fix. A warning
// carries codes and references only (which slot and which of its values, which countdown, which
// key, which provider), never another app's names or values: "Apple Inc. isn’t in Stocks
// anymore" comes from the slot's own settings, as the page has them.
//
// Each kind has a tone (err: the watch misses something; amber: it can wait) and may offer
// Don't show again (hide) only where living with it is fair: an optional permission, an old
// Pebble app. Never for a setting that leaves -- on the watch.
//
// What the page tells the phone of the warnings (OK, Don't show again, Show) rides the Save
// return as the hidden setting warningsAck, written and read here (formatAck, parseAck), and
// from Pebble app 2.0.0 the page's line to the phone too, as each is tapped
// (page/notices/warnings-panel.js): the line isn't there on older ones, and OK should stick
// wherever the page opens.
//
// present() also says whether a warning still holds under the settings the page has now: a key
// typed in, another provider picked, another value in the slot, the countdown removed. One that
// no longer holds leaves the page's list at once; the phone drops it at its next open.
//
// A slot's warning is of the slot as the page has it: the Plugin value's, or an app slot's
// (status-bars/domain/app-slots.js: the Stock, the Tide, the Weather station, the Smart home),
// which it names as the slot list does ("The Watch bar’s Stock slot"), with its app's name for the
// plugin's, and whose own dialog it opens. It is of a plugin (gone, refused; the Pebble app's own
// Calendar can only be refused) or of an entry (gone), whichever of the slot's values read it
// (aboutOf): an app slot's Show choice writes two values of one stock, and the warning holds while
// any value reads it. A slot's refusal that a countdown's permission warning is about already is
// said there, once (warnings.js foldRefusals: slotsToo), with no Don't show again, and as the
// slots' own once the countdown is off (slotsRefused).
//
// Dual-context: a CommonJS module on the phone (warnings.js reads the kinds, the ids and the
// acks) and in the tests, a plain concatenated <script> in the settings page
// (scripts/build-config-page.js APP_FILES; window.WarningTexts), after the modules it binds while
// its body runs: StatusLineCatalog, PluginValues, PluginValueSlots, AppSlots, CountdownPlugins,
// CountdownSettings, Screens, KeyFingerprint and KeyResult.
(function () {
    var node = typeof require !== 'undefined';
    var catalog = node ? require('../../status-bars/domain/status-line-catalog.js') : window.StatusLineCatalog;
    var pluginValues = node ? require('../../status-bars/domain/plugin-values.js') : window.PluginValues;
    var slots = node ? require('../../status-bars/domain/plugin-value-slots.js') : window.PluginValueSlots;
    var appSlots = node ? require('../../status-bars/domain/app-slots.js') : window.AppSlots;
    var countdownPlugins = node ? require('../../alerts/domain/countdown-plugins.js') : window.CountdownPlugins;
    var countdownSettings = node ? require('../../alerts/domain/countdown-settings.js') : window.CountdownSettings;
    var screens = node ? require('../../layout/domain/screens.js') : window.Screens;
    var keyFingerprint = node ? require('../../weather/domain/keys/key-fingerprint.js') : window.KeyFingerprint;
    var keyResult = node ? require('../../weather/domain/keys/key-result.js') : window.KeyResult;

    /**
     * The kinds: each one's tone, and whether it offers Don't show again.
     *   location             no location: refused, off, or none found in time (a notice)
     *   coverage             the weather provider has no data for the place (a notice)
     *   noAnswer             the weather provider isn't answering (a notice: server, unavailable)
     *   rateLimit            the weather provider limits the requests (a notice)
     *   auth                 the weather provider refused the request, no key to blame (a notice)
     *   keyMissing           a keyed source picked, with no key
     *   keyRejected          a keyed source refused the key
     *   placeNotFound        the place typed in can't be found
     *   pluginsOff           the Pebble app can't read plugins
     *   pluginGone           a plugin a slot reads (the Plugin value's, an app slot's) isn't on the phone
     *   itemGone             the entry such a slot picks isn't in its plugin's list
     *   pluginRefused        a plugin such a slot reads may not be read (PERMISSION_DENIED)
     *   countdownGone        a countdown's plugin isn't on the phone
     *   countdownPermission  a countdown's source may not be read: not answered yet, or refused
     *   notifications        notifications refused
     */
    var KINDS = {
        location: { tone: 'err' },
        coverage: { tone: 'err' },
        noAnswer: { tone: 'amber' },
        rateLimit: { tone: 'amber' },
        auth: { tone: 'err' },
        keyMissing: { tone: 'err' },
        keyRejected: { tone: 'err' },
        placeNotFound: { tone: 'err' },
        pluginsOff: { tone: 'amber', hide: true },
        pluginGone: { tone: 'err' },
        itemGone: { tone: 'err' },
        pluginRefused: { tone: 'err' },
        countdownGone: { tone: 'err' },
        countdownPermission: { tone: 'err', hide: true },
        notifications: { tone: 'amber', hide: true }
    };

    /** Where a body draws the Pebble app's shield (the page puts its picture there). */
    var SHIELD = '{shield}';

    /** What the page tells the phone of a warning, as warningsAck keeps it, by its letter. */
    var ACKS = { s: 'seen', h: 'hidden', u: 'shown' };
    var ACK_SEP = '~';
    var ACK_PAIR = '=';
    /** A warning's id: its kind, then its references, ':' between them (idOf). */
    var ID = /^[A-Za-z][A-Za-z0-9:._-]*$/;

    var MINUTE_MS = 60 * 1000;
    var DAY_MS = 24 * 60 * MINUTE_MS;
    /** How long a warning reads as Just now. */
    var JUST_NOW_MS = 2 * MINUTE_MS;

    var POSITIONS = ['left', 'middle', 'right'];

    /**
     * @param {string} kind A kind (KINDS). @param {...(string|number)} parts Its references.
     * @returns {string} The warning's id: 'itemGone:statusTopMid:0'.
     */
    function idOf(kind) {
        return Array.prototype.slice.call(arguments).join(':');
    }

    /**
     * @param {*} id A warning's id.
     * @returns {?string} Its kind, or null for none of KINDS.
     */
    function kindOfId(id) {
        var kind = typeof id === 'string' ? id.split(':')[0] : '';
        return Object.prototype.hasOwnProperty.call(KINDS, kind) ? kind : null;
    }

    /**
     * @param {*} id A warning's id.
     * @returns {boolean} Whether its kind offers Don't show again.
     */
    function hideable(id) {
        var kind = kindOfId(id);
        return Boolean(kind && KINDS[kind].hide);
    }

    /**
     * @param {*} text warningsAck as stored: 'id=s~id=h'.
     * @returns {Object<string, string>} Each warning's last word by its id ('s' OK, 'h' Don't show
     *   again, 'u' Show), well-formed ones only.
     */
    function parseAck(text) {
        var out = {};
        (typeof text === 'string' && text ? text.split(ACK_SEP) : []).forEach(function (pair) {
            var at = pair.lastIndexOf(ACK_PAIR);
            var id = at > 0 ? pair.slice(0, at) : '';
            var what = pair.slice(at + 1);
            if (ID.test(id) && Object.prototype.hasOwnProperty.call(ACKS, what)) { out[id] = what; }
        });
        return out;
    }

    /**
     * @param {Object<string, string>} acks Each warning's word by its id (parseAck's).
     * @returns {string} warningsAck: 'id=s~id=h', in the ids' order; '' for none.
     */
    function formatAck(acks) {
        return Object.keys(acks).filter(function (id) {
            return ID.test(id) && Object.prototype.hasOwnProperty.call(ACKS, acks[id]);
        }).sort().map(function (id) { return id + ACK_PAIR + acks[id]; }).join(ACK_SEP);
    }

    /**
     * A warning as the page shows it after what the user did on it at this visit (the acks), over
     * what the phone knew (seen, hidden).
     * @param {{id: string, seen: (boolean|undefined), hidden: (boolean|undefined)}} warning It.
     * @param {Object<string, string>} acks parseAck's.
     * @returns {{seen: boolean, hidden: boolean}} OK'd (or seen before), and Don't show again.
     */
    function stateOf(warning, acks) {
        var ack = Object.prototype.hasOwnProperty.call(acks, warning.id) ? acks[warning.id] : null;
        var hidden = ack === 'h' || (warning.hidden === true && ack !== 'u');
        return { seen: hidden || warning.seen === true || ack === 's' || ack === 'u', hidden: hidden };
    }

    /**
     * @param {*} text A text. @returns {string} It, safe in HTML.
     */
    function esc(text) {
        return String(text === null || text === undefined ? '' : text).replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    /**
     * @param {*} text A text. @returns {string} It trimmed, '' for none.
     */
    function trimmed(text) {
        return typeof text === 'string' ? text.trim() : '';
    }

    /**
     * @param {number} n 0..59. @returns {string} Two digits.
     */
    function pad2(n) {
        return (n < 10 ? '0' : '') + n;
    }

    /**
     * @param {number} ms An instant. @returns {number} The local midnight it falls after.
     */
    function midnightOf(ms) {
        var at = new Date(ms);
        return new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
    }

    /**
     * A time of day in the user's clock format (the clock's Time format: 12h or 24h).
     * @param {number} h 0..23. @param {number} m 0..59. @param {?Object} S Settings.
     * @returns {string} '08:10', or '8:10 AM'.
     */
    function clockText(h, m, S) {
        if (S && S.axisTimeFormat === '12h') { return (h % 12 || 12) + ':' + pad2(m) + (h < 12 ? ' AM' : ' PM'); }
        return pad2(h) + ':' + pad2(m);
    }

    /**
     * When a warning came, as its card says it.
     * @param {*} since When it came, in epoch milliseconds.
     * @param {number} nowMs Now. @param {?Object} S Settings: the clock format.
     * @returns {string} 'Just now', 'Today 08:10', 'Yesterday' or '2 days ago', by the calendar.
     */
    function whenText(since, nowMs, S) {
        var days;
        var at;
        if (typeof since !== 'number' || !isFinite(since) || nowMs - since < JUST_NOW_MS) { return 'Just now'; }
        days = Math.round((midnightOf(nowMs) - midnightOf(since)) / DAY_MS);
        if (days <= 0) {
            at = new Date(since);
            return 'Today ' + clockText(at.getHours(), at.getMinutes(), S);
        }
        return days === 1 ? 'Yesterday' : days + ' days ago';
    }

    /**
     * A keyed source's key as the phone's answers have it: missing (blank), rejected or ok (the
     * source's last answer to this exact key, key-result.js, with when it came where the answers
     * keep it), else untested.
     * @param {{keyField: string}} source The source (page/weather/keys/key-sources.js).
     * @param {string} id Its id: the picker's value, which the phone keeps its answers by.
     * @param {?Object} S Settings. @param {?string} keyResults The answers as stored.
     * @returns {{state: string, at: (number|undefined)}} state 'missing', 'rejected', 'ok' or
     *   'untested'; at, epoch milliseconds.
     */
    function keyVerdict(source, id, S, keyResults) {
        var key = trimmed((S || {})[source.keyField]);
        var verdict;
        if (!key) { return { state: 'missing' }; }
        verdict = keyResult.verdictOf(keyResults, id, keyFingerprint.fingerprint(key));
        if (!verdict) { return { state: 'untested' }; }
        return typeof verdict.at === 'number' ? { state: verdict.state, at: verdict.at } : { state: verdict.state };
    }

    /**
     * The state of a keyed source's key (keyVerdict).
     * @param {{keyField: string}} source The source (page/weather/keys/key-sources.js).
     * @param {string} id Its id: the picker's value, which the phone keeps its answers by.
     * @param {?Object} S Settings. @param {?string} keyResults The answers as stored.
     * @returns {string} 'missing', 'rejected', 'ok' or 'untested'.
     */
    function keyState(source, id, S, keyResults) {
        return keyVerdict(source, id, S, keyResults).state;
    }

    /**
     * @param {Object} source A keyed source ({sheetId, sharedSheet?}). @param {?Object} S Settings.
     * @returns {string} The dialog that holds its key now (key-status.js sheetOf).
     */
    function keySheetOf(source, S) {
        var shared = source.sharedSheet;
        return shared && (S || {})[shared.key] === shared.eq ? shared.sheetId : source.sheetId;
    }

    /**
     * @param {?Object} tables page/weather/keys/key-sources.js. @param {string} picker 'provider'.
     * @param {*} id A picker value.
     * @returns {?{table: Object, source: Object}} The keyed source it picks, or null.
     */
    function keyedSource(tables, picker, id) {
        var table = tables && Object.prototype.hasOwnProperty.call(tables, picker) ? tables[picker] : null;
        var source = table && typeof id === 'string' && Object.prototype.hasOwnProperty.call(table.sources, id)
            ? table.sources[id] : null;
        return source ? { table: table, source: source } : null;
    }

    /**
     * @param {?Object} S Settings.
     * @returns {boolean} Whether the radar is on: its picker not Off, and a call made (radarMode).
     */
    function radarOn(S) {
        return Boolean(S) && S.radarEnabled !== false && (S.radarMode || 'graph') !== 'off';
    }

    /**
     * @param {?Object} S Settings. @param {string} slotKey A slot.
     * @returns {Array<?Object>} Its values (plugin-value-slots.js SlotValue) as the slot reads them
     *   (app-slots.js slotOf: an app slot without values of its app reads its start), while it holds
     *   values (status-line-catalog.js holdsValues: the Plugin value, an app slot); none otherwise.
     */
    function slotValues(S, slotKey) {
        return S && catalog.holdsValues(S[slotKey]) ? appSlots.slotOf(S, slotKey).values : [];
    }

    /**
     * What a slot's warning of a kind is about, from a source a value of the slot reads: its plugin,
     * and for an entry gone (itemGone) that entry of its plugin's item too. A slot warns once of
     * each, however many of its values read it (warnings.js), and the warning holds while one of
     * them still does (slotHolds).
     * @param {?Object} source A source (plugin-values.js sourceOf), or null.
     * @param {string} kind A slot's kind: pluginGone, itemGone or pluginRefused.
     * @returns {string} 'uuid' or 'uuid/category/item/instance', the uuid in lower case; '' for none,
     *   and for a complication's.
     */
    function aboutOf(source, kind) {
        if (!source || source.complication !== null) { return ''; }
        return source.plugin.toLowerCase()
            + (kind === 'itemGone' ? '/' + source.category + '/' + source.item + '/' + source.instance : '');
    }

    /**
     * @param {?Object} S Settings. @param {string} slotKey A slot, 'statusTopMid'.
     * @returns {string} Where it is, as a sentence starts: 'The Watch bar’s middle slot'; an app slot
     *   by its name in the slot list, its place only where its bar holds two of it: 'The Watch bar’s
     *   Stock slot', 'The Watch bar’s left Stock slot'.
     */
    function placeOf(S, slotKey) {
        var line = catalog.lineOf(slotKey);
        var at = line ? line.slots.indexOf(slotKey) : -1;
        var bar = 'The ' + esc((line && screens.barName(S, line.id)) || 'status bar') + '’s ';
        var code = S ? S[slotKey] : null;
        var twin;
        if (!appSlots.appOf(code)) { return bar + (POSITIONS[at] || '') + ' slot'; }
        twin = Boolean(line) && line.slots.filter(function (key) { return S[key] === code; }).length > 1;
        return bar + (twin && POSITIONS[at] ? POSITIONS[at] + ' ' : '') + esc(catalog.byCode(code).label) + ' slot';
    }

    /**
     * @param {?Object} S Settings. @param {string} slotKey A slot. @param {Object} value One of its values.
     * @returns {string} Its plugin's name: an app slot's app's, as the slot list names it
     *   (app-slots.js APPS plugins: 'Stocks'), else the name the value keeps, else the one a
     *   countdown gives its plugin (countdownPluginName); '' for none.
     */
    function pluginNameOf(S, slotKey, value) {
        var app = appSlots.appOf(S[slotKey]);
        var plugin = app ? appSlots.pluginIn(app, value.source) : null;
        return plugin ? plugin.name : value.pluginName || countdownPluginName(value.source);
    }

    /**
     * A value kept from 3.4.1 keeps no plugin name (status-slots.js oldValueOf): one of a plugin
     * a countdown kind reads (the Calendar's, the Flights', ...) is named as that countdown is
     * named on the settings page.
     * @param {*} source A value's plugin's uuid.
     * @returns {string} The name of the countdown kind that reads that plugin
     *   (countdown-plugins.js kindOfPlugin: 'Calendar', 'Flights'); '' where none does.
     */
    function countdownPluginName(source) {
        var kind = countdownPlugins.kindOfPlugin(source);
        return kind ? kind.name : '';
    }

    /**
     * @param {Object} app An app (app-slots.js APPS). @param {Object} value A value of its slot.
     * @returns {?Object} Its Show choice of the value's item (app-slots.js APPS shows: the Smart
     *   home's light, room or device), or null.
     */
    function showOfItem(app, value) {
        var item = String(value.path || '').split('/').slice(0, 2).join('/');
        return app.shows.filter(function (show) { return (show.item || app.items[0]) === item; })[0] || null;
    }

    /**
     * @param {string} path A value's path, 'finance/stock/price'.
     * @returns {string} The item's noun, as a sentence has it: 'stock'.
     */
    function nounOf(path) {
        var item = String(path || '').split('/')[1] || '';
        var words = item ? pluginValues.wordsOf(item) : [];
        return words.length ? words.map(function (w) {
            return w.length > 1 && w === w.toUpperCase() ? w : w.toLowerCase();
        }).join(' ') : 'item';
    }

    /**
     * The slots a countdown's permission warning speaks for too (warnings.js foldRefusals), those
     * of them whose values still read the countdown's plugin.
     * @param {Object} w The warning: its slots, the slots' keys. @param {?Object} S Settings.
     * @param {string} plugin The countdown's plugin's uuid.
     * @returns {Array<{slot: string, value: Object}>} Each slot with its first value that reads it.
     */
    function foldedSlots(w, S, plugin) {
        var out = [];
        (Array.isArray(w.slots) ? w.slots : []).forEach(function (slotKey) {
            var value = slotValues(S, slotKey).filter(function (one) {
                var source = slots.sourceOfValue(one);
                return Boolean(source) && source.complication === null
                    && source.plugin.toLowerCase() === plugin.toLowerCase();
            })[0];
            if (value) { out.push({ slot: slotKey, value: value }); }
        });
        return out;
    }

    /**
     * @param {?Object} S Settings. @param {Array<{slot: string}>} held foldedSlots'.
     * @returns {string} Where they are, as a sentence goes on, and that they show --: 'the Watch
     *   bar’s middle slot shows <b>--</b>'; '' for none.
     */
    function showDashes(S, held) {
        var places = held.map(function (one) { return 'the' + placeOf(S, one.slot).slice(3); });
        var last = places.length - 1;
        if (last < 0) { return ''; }
        return (last ? places.slice(0, last).join(', ') + (last > 1 ? ',' : '') + ' and ' + places[last] : places[0])
            + (last ? ' show' : ' shows') + ' <b>--</b>';
    }

    /**
     * @param {Object} w A countdown's permission warning. @param {?Object} S Settings.
     * @param {string} plugin The countdown's plugin's uuid.
     * @returns {string} ', and the Watch bar’s middle slot shows <b>--</b>' for the slots it
     *   speaks for too (foldedSlots); '' for none.
     */
    function slotsToo(w, S, plugin) {
        var held = foldedSlots(w, S, plugin);
        return held.length ? ', and ' + showDashes(S, held) : '';
    }

    /**
     * A countdown's permission warning that speaks for slots too, once the countdown is off or
     * removed on the page: the slots still show --, so it stays, as their own refusal (pluginRefused
     * says it of one), at the first one's dialog.
     * @param {Object} w The warning. @param {?Object} S Settings.
     * @param {string} plugin The countdown's plugin's uuid.
     * @returns {?Object} Its text; null where none of its slots reads the plugin now.
     */
    function slotsRefused(w, S, plugin) {
        var held = foldedSlots(w, S, plugin);
        var first = held[0];
        if (!first) { return null; }
        return { title: 'WarnWeather can’t read ' + esc(pluginNameOf(S, first.slot, first.value) || 'this plugin'),
            body: 'T' + showDashes(S, held).slice(1) + '. ' + shieldFix('it'), fix: null, hide: false,
            at: { sheet: catalog.editSheet(S[first.slot], first.slot) } };
    }

    /**
     * @param {?Object} S Settings. @param {string} id A countdown's kind.
     * @returns {?Object} The countdown, while the user keeps it and it may show
     *   (countdown-settings.js wanted); null otherwise.
     */
    function keptCountdown(S, id) {
        return countdownSettings.countdownsOf(S || {}).filter(function (countdown) {
            return countdown.kind.id === id && countdownSettings.wanted(countdown);
        })[0] || null;
    }

    /**
     * @param {{watch: (string|undefined), stale: (boolean|undefined)}} warning A notice's warning.
     * @param {string} [instead] What to say where the watch shows no line.
     * @returns {string} What the watch shows: its line, in bold, once its forecast is too old
     *   where the line waits for that (stale); else `instead`, or ''.
     */
    function watchLine(warning, instead) {
        if (!warning.watch) { return instead || ''; }
        return (warning.stale ? 'Your watch keeps its last forecast, and then shows <b>'
            : 'Your watch shows <b>') + esc(warning.watch) + '</b>.';
    }

    /**
     * @param {string} what What to allow ('it', 'them').
     * @returns {string} Where to allow a permission: the Pebble app's shield above this page.
     */
    function shieldFix(what) {
        return 'To allow ' + what + ', tap ' + SHIELD + ' at the top of this screen, and then select Allow.';
    }

    /**
     * @param {?Object} S Settings. @param {?Object} opened The settings as the page opened.
     * @returns {boolean} Whether the weather provider is the one the page opened with.
     */
    function sameProvider(S, opened) {
        return !opened || (S || {}).provider === opened.provider;
    }

    /** How a slot's warning says what the watch shows, in the slot's own dialog (present: here). */
    var THIS_SLOT = 'This slot shows <b>--</b> on your watch';

    // Setup's Location card, where the place is entered (page/settings/setup-schema.js LOCATION).
    var PLACE_FIX = { label: 'Enter a place', section: 'location' };
    var PROVIDER_FIX = { label: 'Select another provider', sheet: 'weatherSources' };

    // What each kind says (TEXTS), under the settings the page has now: null where it no longer
    // holds. Each is handed the warning, the settings, and the context (present).
    var LOCATION = {
        refused: { title: 'Location isn’t allowed', fix: shieldFix('it') + ' Also, in your phone’s settings, set '
            + 'the Pebble app’s location access to Allow all the time. Or enter a place instead.' },
        off: { title: 'Your phone has no location', fix: 'Turn on location, and in your phone’s settings, set the '
            + 'Pebble app’s location access to Allow all the time. Or enter a place instead.' },
        timeout: { title: 'Your phone couldn’t find its location', fix: 'WarnWeather tries again at the next '
            + 'update. If this keeps happening, check that location is on, or enter a place instead.' }
    };

    var TEXTS = {
        location: function (w, S) {
            var text = LOCATION[Object.prototype.hasOwnProperty.call(LOCATION, w.reason) ? w.reason : 'off'];
            if (S && S.locationMode === 'manual' && trimmed(S.location)) { return null; }
            return { title: text.title, body: 'The weather can’t update. ' + watchLine(w) + (w.watch ? ' ' : '')
                + text.fix, fix: PLACE_FIX };
        },
        coverage: function (w, S, c) {
            if (!sameProvider(S, c.opened)) { return null; }
            return { title: esc(w.provider || 'Your weather provider') + ' has no weather data here',
                body: 'Your watch gets no forecast' + (w.watch ? ' and shows <b>' + esc(w.watch) + '</b>' : '')
                    + '. To get one, select another weather provider.', fix: PROVIDER_FIX };
        },
        noAnswer: function (w, S, c) {
            if (!sameProvider(S, c.opened)) { return null; }
            return { title: esc(w.provider || 'Your weather provider') + ' isn’t answering',
                body: watchLine(w, 'Your watch keeps its last forecast.') + ' WarnWeather tries again later.',
                fix: PROVIDER_FIX };
        },
        rateLimit: function (w, S, c) {
            if (!sameProvider(S, c.opened)) { return null; }
            return { title: esc(w.provider || 'Your weather provider') + ' is limiting requests',
                body: 'Your watch keeps its last forecast, and updates may be late until the limit resets.', fix: null };
        },
        auth: function (w, S, c) {
            var keyed = keyedSource(c.keySources, 'provider', (S || {}).provider);
            if (!sameProvider(S, c.opened)) { return null; }
            return { title: esc(w.provider || 'Your weather provider') + ' refused the request',
                body: 'Your watch gets no forecast' + (w.watch ? ' and shows <b>' + esc(w.watch) + '</b>' : '')
                    + '. To fix it, check the API key, or select another weather provider.',
                fix: keyed ? { label: 'Edit key', sheet: keySheetOf(keyed.source, S) } : PROVIDER_FIX };
        },
        keyMissing: function (w, S, c) {
            return keyText(w, S, c, 'missing');
        },
        keyRejected: function (w, S, c) {
            return keyText(w, S, c, 'rejected');
        },
        placeNotFound: function (w, S, c) {
            var place = trimmed((c.opened || S || {}).location);
            if (!place || trimmed((S || {}).location) !== place || (S && S.locationMode === 'gps')) { return null; }
            return { title: 'WarnWeather can’t find “' + esc(place) + '”', body: 'The weather can’t update until you '
                + 'enter a place it can find, for example a city and its country.',
                fix: { label: 'Edit location', section: 'location' } };
        },
        pluginsOff: function () {
            return { title: 'Your Pebble app can’t read plugins', body: 'Slots with plugin values show <b>--</b>, and '
                + 'countdowns don’t show. To use them, update the Pebble app.', fix: null };
        },
        pluginGone: function (w, S, c) {
            var value = slotHolds(w, S, c);
            var title;
            var sheet;
            if (!value) { return null; }
            title = esc(pluginNameOf(S, w.slot, value) || 'The plugin') + ' isn’t on your phone anymore';
            sheet = catalog.editSheet(S[w.slot], w.slot);
            // An app slot's dialog can't bring its app back: it says where to get it
            // (app-slots-page.js MISSING), so the warning offers no fix there.
            if (appSlots.appOf(S[w.slot])) {
                return { title: title, body: placeOf(S, w.slot) + ' shows <b>--</b> until you install it again.',
                    fix: null, at: { sheet: sheet } };
            }
            return { title: title,
                body: placeOf(S, w.slot) + ' shows <b>--</b> until you install it again or remove its value.',
                here: THIS_SLOT + ' until you install it again or remove its value.',
                fix: { label: 'Edit slot', sheet: sheet } };
        },
        itemGone: function (w, S, c) {
            var value = slotHolds(w, S, c);
            var app;
            var show;
            var noun;
            var name;
            var title;
            var sheet;
            if (!value) { return null; }
            app = appSlots.appOf(S[w.slot]);
            show = app ? showOfItem(app, value) : null;
            noun = app ? (show && show.noun) || app.noun : nounOf(value.path);
            name = esc(pluginNameOf(S, w.slot, value) || 'its plugin');
            title = (value.name ? esc(value.name) : 'The ' + esc(noun) + ' you selected') + ' isn’t in ' + name
                + ' anymore';
            sheet = catalog.editSheet(S[w.slot], w.slot);
            // An app slot whose dialog doesn't pick the entry (app-slots.js APPS pickBy: the Tide reads
            // the first spot) can't change one it kept from a Plugin value slot that moved there.
            if (app && (!app.pickBy || (show && show.single))) {
                return { title: title, body: placeOf(S, w.slot) + ' shows <b>--</b> until it’s back in ' + name + '.',
                    fix: null, at: { sheet: sheet } };
            }
            return { title: title,
                body: placeOf(S, w.slot) + ' shows <b>--</b> until you select another ' + esc(noun) + '.',
                here: THIS_SLOT + ' until you select another ' + esc(noun) + '.',
                fix: { label: 'Select another ' + esc(noun), sheet: sheet } };
        },
        pluginRefused: function (w, S, c) {
            var value = slotHolds(w, S, c);
            if (!value) { return null; }
            return { title: 'WarnWeather can’t read ' + esc(pluginNameOf(S, w.slot, value) || 'this plugin'),
                body: placeOf(S, w.slot) + ' shows <b>--</b>. ' + shieldFix('it'), fix: null,
                at: { sheet: catalog.editSheet(S[w.slot], w.slot) } };
        },
        countdownGone: function (w, S) {
            var countdown = keptCountdown(S, w.countdown);
            if (!countdown) { return null; }
            return { title: esc(countdown.kind.name) + ' isn’t on your phone',
                body: 'The ' + esc(countdown.kind.name) + ' countdown doesn’t show until you install its app again, '
                    + 'or remove the countdown.', fix: countdownFix(countdown) };
        },
        // One that speaks for slots too (slots: warnings.js foldRefusals) offers no Don't show again
        // while it names one, and stays as their refusal once the countdown is off (slotsRefused).
        countdownPermission: function (w, S, c) {
            var countdown = keptCountdown(S, w.countdown);
            var kind = countdown ? countdown.kind : countdownPlugins.kindOf(w.countdown);
            var state = kind && c.calendar ? c.calendar(w.countdown) || w.state : w.state;
            var calendar = Boolean(kind) && kind.permission === 'Calendar';
            var askable = calendar && state === 'prompt' && c.canAsk === true;
            var hide = !(Array.isArray(w.slots) && w.slots.length);
            var at;
            var also;
            var lead;
            if (!kind || state === 'granted') { return null; }
            if (!countdown) { return hide ? null : slotsRefused(w, S, kind.plugin); }
            at = { sheet: countdownSheet(countdown) };
            also = slotsToo(w, S, kind.plugin);
            if (!calendar) {
                return { title: 'WarnWeather can’t read ' + esc(kind.name), body: 'The ' + esc(kind.name)
                    + ' countdown doesn’t show' + also + '. ' + shieldFix('it'), fix: null, hide: hide, at: at };
            }
            lead = 'The Calendar countdown can’t read your events, so it doesn’t show' + also + '. ';
            if (askable) {
                return { title: 'Calendar isn’t allowed yet', body: lead + 'To allow it, tap Allow now. The Pebble app '
                    + 'then asks you at the bottom of this screen.', fix: null, allow: true, hide: hide, at: at };
            }
            return { title: 'Calendar isn’t allowed', body: lead + (state === 'denied' ? 'You said no before. ' : '')
                + 'To allow it, tap ' + SHIELD + ' at the top of this screen, select Allow next to Read your calendar, '
                + 'and then tap Save.', fix: null, hide: hide, at: at };
        },
        notifications: function () {
            return { title: 'Notifications aren’t allowed', body: 'News about an update can’t show on your watch. You '
                + 'said no before. ' + shieldFix('them'), fix: null };
        }
    };

    /**
     * A key's warning, while the source is still picked, the radar on for the radar's, and its key
     * in the state the warning is of.
     * @param {Object} w The warning ({picker, source, watch?}). @param {?Object} S Settings.
     * @param {Object} c The context (present). @param {string} state 'missing' or 'rejected'.
     * @returns {?Object} Its text, or null where it no longer holds.
     */
    function keyText(w, S, c, state) {
        var keyed = keyUser(w, S, c);
        var now;
        if (!keyed) { return null; }
        now = c.keyState ? c.keyState(keyed.source, keyed.id, S) : keyState(keyed.source, keyed.id, S, c.keyResults);
        if (now !== state) { return null; }
        if (state === 'missing') {
            return { title: esc(keyed.source.name) + ' has no API key', body: 'Without one, ' + keyed.table.outcome + '.'
                + (w.watch ? ' ' + watchLine(w) : ''), fix: { label: 'Add key', sheet: keySheetOf(keyed.source, S) } };
        }
        return { title: esc(keyed.source.name) + ' rejected the API key', body: 'Until it accepts a key, '
            + keyed.table.outcome + '.' + (w.watch ? ' ' + watchLine(w) : ''),
            fix: { label: 'Edit key', sheet: keySheetOf(keyed.source, S) } };
    }

    /**
     * The keyed source that uses a key's warning's key under the settings now: the warning's own
     * picker's while it still picks a source with that key, else the other picker's (Tomorrow.io's
     * key serves the forecast and the radar), the radar's only while it is on.
     * @param {{picker: string, source: string}} w A key's warning. @param {?Object} S Settings.
     * @param {Object} c The context: keySources (page/weather/keys/key-sources.js).
     * @returns {?{id: string, table: Object, source: Object}} The source, its id (the picker's
     *   value) and its picker's table; null where no picker uses the key now.
     */
    function keyUser(w, S, c) {
        var own = keyedSource(c.keySources, w.picker, w.source);
        var found = null;
        if (!own) { return null; }
        [w.picker, w.picker === 'provider' ? 'radarProvider' : 'provider'].forEach(function (picker) {
            var id = (S || {})[picker];
            var keyed = found ? null : keyedSource(c.keySources, picker, id);
            if (keyed && keyed.source.keyField === own.source.keyField && (picker !== 'radarProvider' || radarOn(S))) {
                found = { id: id, table: keyed.table, source: keyed.source };
            }
        });
        return found;
    }

    /**
     * @param {Object} w A slot's warning ({kind, slot, value}). @param {?Object} S Settings.
     * @param {Object} c The context: the settings as the page opened (opened).
     * @returns {?Object} The slot's first value now of what the warning is about (aboutOf): the
     *   plugin, or the entry, its value read as the page opened; null where none is.
     */
    function slotHolds(w, S, c) {
        var was = typeof w.value === 'number' ? slotValues(c.opened || S, w.slot)[w.value] : null;
        var about = was ? aboutOf(slots.sourceOfValue(was), w.kind) : '';
        return about ? slotValues(S, w.slot).filter(function (value) {
            return aboutOf(slots.sourceOfValue(value), w.kind) === about;
        })[0] || null : null;
    }

    /**
     * @param {Object} countdown A countdown. @returns {string} Its dialog's sheet id.
     */
    function countdownSheet(countdown) {
        return 'countdown:' + countdownSettings.keyOf(countdown.kind.id);
    }

    /**
     * @param {Object} countdown A countdown. @returns {Object} Its fix: its dialog.
     */
    function countdownFix(countdown) {
        return { label: 'Edit countdown', sheet: countdownSheet(countdown) };
    }

    /**
     * What a warning says, under the settings the page has now.
     * @param {Object} warning As the phone hands it over (warnings.js track).
     * @param {?Object} S Settings now.
     * @param {Object} [ctx] The context: opened (the settings as the page opened), keySources
     *   (page/weather/keys/key-sources.js), keyResults (the phone's answers to the keys, as stored),
     *   keyState (a key's state as the page knows it, in place of keyState's), calendar (a
     *   countdown's permission as the page knows it now: 'granted', 'prompt', 'denied' or null),
     *   canAsk (whether Allow now can have the Pebble app ask: the page has a line to the phone).
     * @returns {?{title: string, body: string, here: string, tone: string, hide: boolean,
     *   fix: ?Object, allow: boolean, at: ?Object}} The title and the body (HTML; bold for what the
     *   watch shows, SHIELD where the Pebble app's shield goes), the body as the dialog its fix
     *   opens says it (here: a slot's speaks of this slot), the tone, whether it offers Don't show
     *   again (where its kind does, but while it names a slot that shows --), its fix ({label,
     *   sheet} a dialog or {label, section} a tab's card), Allow now, and where the page sets up
     *   what it is about (at: {sheet} or {section}): its fix's dialog or card, else the
     *   dialog of the slot or the countdown it is of; null where the page has nothing of it (a
     *   permission of the Pebble app's, a limit). Null for a warning that no longer holds, and for
     *   a kind this page doesn't know.
     */
    function present(warning, S, ctx) {
        var kind = warning ? kindOfId(warning.id) : null;
        var text = kind && warning.kind === kind ? TEXTS[kind](warning, S, ctx || {}) : null;
        var fix;
        if (!text) { return null; }
        fix = text.fix || null;
        return { title: text.title, body: text.body, here: text.here || text.body, tone: KINDS[kind].tone,
            hide: Boolean(KINDS[kind].hide) && text.hide !== false, fix: fix, allow: text.allow === true,
            at: text.at || (fix && fix.sheet ? { sheet: fix.sheet } : fix && fix.section ? { section: fix.section }
                : null) };
    }

    var api = {
        KINDS: KINDS,
        SHIELD: SHIELD,
        idOf: idOf,
        aboutOf: aboutOf,
        kindOfId: kindOfId,
        hideable: hideable,
        parseAck: parseAck,
        formatAck: formatAck,
        stateOf: stateOf,
        whenText: whenText,
        keyState: keyState,
        keyVerdict: keyVerdict,
        present: present
    };

    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.WarningTexts = api; }
})();
