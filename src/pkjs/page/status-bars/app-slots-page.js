// src/pkjs/page/status-bars/app-slots-page.js — ES5. The app slots' dialogs on the settings page
// (app-slots-schema.js): a slot of its own for each app WarnWeather supports (status-bars/domain/
// app-slots.js), each a Plugin value slot with its app fixed. Its Look and Icon are the
// Plugin value's rows (plugin-value-page.js); this file draws the app's card (appCard) and keeps the
// slot's settings in step with it.
//
// The card has no plugin or values to pick. Its rows write the slot's text and values for the
// user (app-slots.js build): for an app whose item lists several entries, Select by and a row for
// each place, with the entry there now and the slot as it shows it there; then Show, a chip for each
// of the app's choices, each the slot as the watch writes it at its bytes (status-line-catalog.js
// textCapOf), else by its name until the app is read; and Decimals for a choice whose value takes
// them. As the card is first drawn, the page reads the app's item on the phone (plugin-value-page.js
// readItem), and its places and chips show what the read brings. While the phone lists its plugins
// without the app's, the card says where to get it, and the dialog's other rows go
// (when resolver 'appSlotMissing').
//
// A slot that holds an app with no values of it (just picked) takes the app's start (app-slots.js
// startOf) at the next render, so its rows show what it shows (settle). Its Updates row, page-only,
// shows the app's plugin's choice, one for every slot (plugin-value-slots.js EVERY_KEY), the app's
// where none is set (app-slots.js everyDefault). So do the Next event's rows (Time window, While
// it's on, Calendars, All-day events), each one setting for every Next event slot (next-event.js
// KEYS). An app the Pebble app has built in (the Calendar) is always there; one that reads its
// item's whole list is read whole (app-slots.js listSourceOf), and its chips show each choice with
// the readings the app picks for them (app-slots.js APPS sample: the event still to start). An app
// whose dialog picks what the slot shows in two steps (app-slots.js APPS lead: the Tide's Next) has
// its lead row before Show, page-only: it shows the slot's choice (app-slots.js leadOf), or Custom
// for values no choice reads, the Show row offers that choice's (showsIn), and a pick of it writes
// the slot's text and values (leadPicked). Each chip is the slot as the watch draws it
// (app-slots.js drawnOf: the Tide's next of either tide shows the one that comes first). A lead row
// whose choices each make one Show choice (the Smart home's Show) has no Show chips after it.
//
// An app of more than one plugin (the Smart home: Hue and Google Home) offers the lead choices of
// the plugins the phone lists, a slot starting on the first of them (servedBy; a slot that started
// before the list came starts again once it comes, where it still holds its start: settle), and its
// card, read line and Updates are for the plugin the slot reads (app-slots.js pluginOfSlot). A lead
// choice that starts on a Look of its own (known-values.js startOf: an on or off value on the Icon
// look) takes it, where the one before started on another (lookFor).
//
// The words of every app's card are here, written once with the app's name for APP: they ride the
// page's URL (test/settings/adapter/settings-url-budget.test.js). Another app's data (an entry's
// name, a reading) is drawn escaped and never logged.
//
// Dual-context: a CommonJS module in the tests, a plain concatenated <script> in the settings
// page (scripts/build-config-page.js APP_FILES, after plugin-value-page.js, which it binds while
// its body runs; window.AppSlotsPage).
(function () {
    var node = typeof require !== 'undefined';
    var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
        : (typeof window !== 'undefined' && window.PConf) ? window.PConf
        : null;
    var catalog = node ? require('../../status-bars/domain/status-line-catalog.js') : window.StatusLineCatalog;
    var pluginValues = node ? require('../../status-bars/domain/plugin-values.js') : window.PluginValues;
    var pluginSlots = node ? require('../../status-bars/domain/plugin-value-slots.js') : window.PluginValueSlots;
    var pluginText = node ? require('../../status-bars/domain/plugin-value-text.js') : window.PluginValueText;
    var valueFormat = node ? require('../../status-bars/domain/value-format.js') : window.ValueFormat;
    var appSlots = node ? require('../../status-bars/domain/app-slots.js') : window.AppSlots;
    var nextEvent = node ? require('../../status-bars/domain/next-event.js') : window.NextEvent;
    var knownValues = node ? require('../../status-bars/domain/known-values.js') : window.KnownValues;
    var valueCards = node ? require('./value-cards.js') : window.ValueCards;
    var pvPage = node ? require('./plugin-value-page.js') : window.PluginValuePage;
    var html = node ? require('../../config-ui/lib/html.js') : PConf.html;

    // Each slot's page-only Updates row ('statusTopMidAppSlotUpdates') and lead row
    // ('statusTopMidAppSlotLead'; app-slots-schema.js writes the same parts).
    var UPDATES_PART = 'AppSlotUpdates';
    var LEAD_PART = 'AppSlotLead';
    // The actions the card's taps run, each with the slot, '/' and what it picks (value-cards.js
    // actAttrs).
    var ACTS = { pickBy: 'appSlotPickBy', read: 'appSlotRead', place: 'appSlotPlace', show: 'appSlotShow',
        decimals: 'appSlotDecimals' };
    // The app's name in the words below.
    var APP = '{app}';
    // The Show row's hint: with each chip the slot as the watch writes it, with the chips by their
    // names until the app is read, and for a slot whose own text no choice writes (one moved from a
    // Plugin value slot, settings/domain/migrations/status-slots.js) what it keeps.
    var SHOW_HINT = 'Each choice as your watch shows it.';
    var SHOW_WAITS = 'Each choice as your watch shows it, once ' + APP + ' is read.';
    var SHOW_OWN = ' The slot keeps its own text until you select one.';
    // The lead row's entry for such a slot whose values no choice reads (leadOptions), with
    // SHOW_OWN as its hint.
    var LEAD_OWN = 'Custom';
    // The read line and the line under the card while the phone reads the app, and the read line
    // once it is read (readPart).
    var READING = 'Reading ' + APP + ' on your phone…';
    var READING_FOOT = 'Your phone reads ' + APP + ', usually within a few seconds. If it asks you to allow ' + APP
        + ', answer there.';
    var READ_ON_PHONE = ', read on your phone ';
    // The line under the card of an app whose item lists several entries: what a place shows
    // (List position), and what an exact item does.
    var LIST_FOOT = '1st shows whichever {noun} is first in your list in ' + APP + '. To keep one {noun} wherever it '
        + 'moves in the list, select Exact item.';
    var EXACT_FOOT = 'The slot shows {name} wherever it moves in your list in ' + APP + '.';
    var UPDATES_HINT = 'How often WarnWeather reads ' + APP + ' on your phone.';
    var DECIMALS_HINT = 'Digits after the point.';
    // The card while the phone lists its plugins without the app's (missing): where to get it.
    var MISSING = APP + ' isn\'t on your phone. {purpose}, install ' + APP + ' from the appstore in the Pebble app, '
        + 'then open these settings again.';

    /**
     * Each app's own words, by its slot's item code: what its slot is for, as the note without
     * the app says it (purpose), a sentence after its Updates hint (updates, '' for none), the
     * value the Decimals hint names (decimals), or the Decimals hint whole where it names none
     * (decimalsHint: '' for none), a sentence after the Show row's hint (show), the Show row's hint
     * while nothing it reads gives its chips a reading (none: the next event's), the line under its
     * card, HTML (end: '' for none), and for an app of more than one plugin, its card while the phone
     * lists none of them (missing).
     * @type {Object<string, {purpose: string, updates: string, decimals: string, decimalsHint: string,
     *   show: string, none: string, end: string, missing: (string|undefined)}>}
     */
    var WORDS = {
        station: { purpose: 'To show your weather station\'s readings here', updates: '', decimals: '',
            decimalsHint: 'Digits after the point, for the short form.', show: '', none: '',
            end: 'From 1,000 up a number can show short, the way the Steps slot writes 7.2k: <b>1.2k</b>, '
                + '<b>12.3k</b>, <b>5k</b>. Air pressure reads better whole, like 1013 hPa, so it starts whole.' },
        tide: { purpose: 'To show the next tide here', updates: '', decimals: '', decimalsHint: '', show: '', none: '',
            end: 'Time until counts down on your watch each minute: <b>2h12\'</b>, <b>25\'</b>, <b>now</b>, then the '
                + 'next tide. Tide works its times out from your spot and the date, so they\'re estimates.' },
        nextEvent: { purpose: 'To show your next event here', updates: '', decimals: '', decimalsHint: '',
            show: ' A long name is cut, so the time stays whole as it counts down.',
            none: 'Each choice as your watch shows it, once an event is coming up.', end: '' },
        smartHome: { purpose: 'To show your lights and devices here', updates: '', decimals: '', decimalsHint: '',
            show: '', none: '', end: '',
            missing: 'Hue and Google Home aren\'t on your phone. To show your lights and devices here, install Hue or '
                + 'Google Home from the appstore in the Pebble app, then open these settings again.' },
        stock: { purpose: 'To show share prices here', updates: 'A price shows as of the last read.',
            decimals: 'today\'s change', decimalsHint: '', show: '', none: '', end: '' }
    };

    // The Next event's rows (app-slots-schema.js nextEventRows; next-event.js): their choices by
    // their names, and their hints, HTML. Calendars lists All, then the calendars the Calendar's
    // events come from (calendarOptions).
    var EVENT_CHOICES = {
        window: [['30 minutes', '30'], ['1 hour', '60'], ['2 hours', '120'], ['3 hours', '180'], ['6 hours', '360'],
            ['12 hours', '720'], ['Today', 'today', { desc: 'Events that start before midnight' }],
            ['24 hours', '1440'],
            ['2 days', '2880'], ['1 week', '10080'], ['Any time', 'any', { desc: 'Your next event, however far off' }]],
        whileOn: [['Time left', 'left'], ['End time', 'end'], ['Next event', 'next']],
        allDay: [['Skip', 'skip'], ['Show', 'show']]
    };
    var EVENT_HINTS = {
        window: 'Events that start later than this don\'t show, and the slot stays empty until one does.',
        whileOn: 'Time left shows <b>Dentist 12\' left</b>. Next event skips to the one after it.',
        calendars: 'To show only one calendar\'s events, select it.',
        allDay: 'Select Show to fill the slot with an all-day event\'s name on its day, while no other event is in '
            + 'the time window.'
    };

    /**
     * @param {string} text Words with APP (and {noun}, {name}, {purpose}) in them.
     * @param {Object<string, string>} parts What each mark stands for, by its name ('app', 'noun').
     * @returns {string} The words with each mark filled in.
     */
    function fill(text, parts) {
        return Object.keys(parts).reduce(function (out, name) {
            return out.split('{' + name + '}').join(parts[name]);
        }, text);
    }

    /**
     * @param {Object} app An app (app-slots.js APPS). @param {?Object} slot Its slot (app-slots.js
     *   slotOf), or null.
     * @returns {string} The name of its plugin the slot reads (app-slots.js pluginOfSlot), as the store
     *   lists it ('Stocks', 'Hue').
     */
    function nameOf(app, slot) {
        return appSlots.pluginOfSlot(app, slot).name;
    }

    /**
     * @param {Object} app An app (app-slots.js APPS). @param {Object} slot Its slot.
     * @returns {?Object} The Show choice the slot shows (app-slots.js choiceOf), or null for its own.
     */
    function shownChoice(app, slot) {
        return appSlots.showOf(app, appSlots.choiceOf(app, slot).show);
    }

    /**
     * @param {Object} app An app (app-slots.js APPS). @param {Object} slot Its slot.
     * @returns {string} What one entry of the item the slot reads is ('stock', 'room'): its Show
     *   choice's, else the app's.
     */
    function nounOf(app, slot) {
        var show = shownChoice(app, slot);
        return show && show.noun ? show.noun : app.noun;
    }

    /**
     * Whether the phone serves a Show choice's values (app-slots.js startChoice): the plugin it
     * lists lists each of them (plugin-value-page.js listedValueOf); any, where the phone has listed
     * no plugins, and for an app the Pebble app has built in.
     * @param {Object} app An app (app-slots.js APPS).
     * @returns {function(Object): boolean}
     */
    function servedBy(app) {
        return function (show) {
            if (!Array.isArray(pvPage.userData().plugins) || builtIn(app)) { return true; }
            return appSlots.build(app, { show: show.id, place: appSlots.FIRST, decimals: '' }).values
                .every(function (value) { return pvPage.listedValueOf(value) !== null; });
        };
    }

    /**
     * @param {string} code An app slot's item code.
     * @returns {{purpose: string, updates: string, decimals: string}} Its own words (WORDS).
     */
    function wordsOf(code) {
        return Object.prototype.hasOwnProperty.call(WORDS, code) ? WORDS[code]
            : { purpose: 'To show its values here', updates: '', decimals: 'the value', decimalsHint: '', show: '',
                none: '', end: '' };
    }

    /**
     * @param {Object} app An app (app-slots.js APPS).
     * @returns {boolean} Whether the Pebble app has it built in (plugin-values.js isBuiltIn: the
     *   Calendar), so it is always on the phone.
     */
    function builtIn(app) {
        return app.plugins.some(function (plugin) { return pluginValues.isBuiltIn(plugin.uuid); });
    }

    /**
     * @param {Object} app An app (app-slots.js APPS). @param {Object} slot Its slot (app-slots.js slotOf).
     * @returns {?Object} The source the page reads its item by: the whole list for an app that reads
     *   it (app-slots.js listSourceOf), else the slot's first value's.
     */
    function sourceOfApp(app, slot) {
        return app.list ? appSlots.listSourceOf(app) : pluginSlots.sourceOfValue(slot.values[0]);
    }

    /**
     * @param {Object} app An app (app-slots.js APPS).
     * @returns {boolean} Whether the phone lists one of its plugins (plugin-value-page.js pluginOf).
     */
    function listedHere(app) {
        return app.plugins.some(function (plugin) { return pvPage.pluginOf(plugin.uuid) !== null; });
    }

    /**
     * @param {Object} app An app (app-slots.js APPS).
     * @returns {boolean} Whether its card says where to get it: the phone lists its plugins (the
     *   page asked as it opened, plugin-value-page.js loadPlugins), none of them the app's.
     */
    function missing(app) {
        return Array.isArray(pvPage.userData().plugins) && !listedHere(app) && !builtIn(app);
    }

    /**
     * Whether a slot's dialog says where to get its app, which hides its other rows (when resolver
     * 'appSlotMissing').
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {boolean}
     */
    function missingWhen(S, env, args) {
        var app = appSlots.appOf(S[args.slotKey]);
        return Boolean(app) && missing(app);
    }

    /**
     * @param {*} map An object, or anything else. @param {string} key A key.
     * @returns {*} Its own value under the key, null for none.
     */
    function ownValue(map, key) {
        return map && typeof map === 'object' && Object.prototype.hasOwnProperty.call(map, key) && map[key] != null
            ? map[key] : null;
    }

    /**
     * @param {Object} slot A slot (app-slots.js slotOf).
     * @param {?{values: Object}} one An entry of the page's read of its item, or null.
     * @returns {Array<?Object>} The reading each of the slot's values shows of the entry.
     */
    function entryReadings(slot, one) {
        return slot.values.map(function (value) {
            var source = pluginSlots.sourceOfValue(value);
            return source && one ? ownValue(one.values, source.property) : null;
        });
    }

    /**
     * @param {Object} S Settings. @param {Object} slot A slot, or one like it.
     * @param {Array<?Object>} readings The reading each of its values shows.
     * @param {number} cap The bytes the watch fits it to. @param {number} now Now, in epoch ms.
     * @returns {string} What the watch writes in the slot (plugin-value-text.js bakeSlot), its
     *   countdowns as the watch writes them; '' where none of its values has a reading.
     */
    function slotText(S, slot, readings, cap, now) {
        return readings.some(Boolean)
            ? pluginText.expandMarks(pluginText.bakeSlot(slot, readings, cap, S, now).text, now) : '';
    }

    /**
     * @param {Object} S Settings. @param {Object} value A value. @param {Object} change Fields it
     *   takes. @param {Object} reading Its reading. @param {number} now Now, in epoch ms.
     * @returns {string} The value alone with those fields, as a middle slot writes it.
     */
    function valueText(S, value, change, reading, now) {
        var alone = { text: '{1}', values: [Object.assign({}, value, change)], look: pluginValues.LOOK_DEFAULT };
        return slotText(S, alone, [reading], catalog.CAPS.MID_TEXT_MAX, now);
    }

    /**
     * The places Select by picks among (value-cards.js ScreenModel places): by list position, each
     * place up to the item's last entry or the slot's own (MAX_POSITION at most), with the entry it
     * reads there now (at the first, the first that brings its values, as the phone reads it:
     * plugin-value-page.js entryAt); by the exact item, each entry it may pick (plugin-values.js
     * keptInstance), and the one the slot picks where the list has it no more. Each with the slot as
     * it shows it there, as text (a slot in the Icon look as the Text look writes it: 'On'): from
     * the page's read of the item, else on its own place from the values read last.
     * @param {Object} S Settings. @param {Object} slot The slot (app-slots.js slotOf).
     * @param {Object} source Its first value's source. @param {?Object} read The page's read of the
     *   item with its entries (plugin-value-page.js pageRead), or null.
     * @param {number} cap The slot's bytes. @param {number} now Now, in epoch ms.
     * @returns {Array<Object>}
     */
    function placesOf(S, slot, source, read, cap, now) {
        var entries = read ? read.instances : (pvPage.entriesOf(source) || []);
        var kept = entries.filter(pluginValues.keptInstance);
        var names = pvPage.namesOf(kept);
        var held = pvPage.drawnNow(S, slot, now).readings;
        var count = Math.min(pluginValues.MAX_POSITION, Math.max(entries.length, source.position));
        var asText = Object.assign({}, slot, { look: pluginValues.LOOK_DEFAULT });
        var out = [];
        var entry;
        var p;
        /**
         * @param {?Object} one An entry. @param {boolean} taken Whether the slot shows it now.
         * @returns {string} The slot as it shows it there, as text ('' for not known).
         */
        function shown(one, taken) {
            return read ? slotText(S, asText, entryReadings(slot, one), cap, now)
                : taken ? slotText(S, asText, held, cap, now) : '';
        }
        /**
         * @param {number} place A place in the list, 1 up.
         * @returns {?Object} The entry the slot reads there: at the first, the first that brings all
         *   its values, else the first.
         */
        function entryAt(place) {
            if (place !== 1) { return entries[place - 1] || null; }
            return entries.filter(function (one) { return entryReadings(slot, one).every(Boolean); })[0]
                || entries[0] || null;
        }
        if (!source.instance) {
            for (p = 1; p <= count; p++) {
                entry = entryAt(p);
                out.push({ name: pvPage.ordinal(p), now: entry && entry.name ? 'now ' + entry.name : '',
                    shown: shown(entry, p === source.position), on: p === source.position, pick: 'p' + p });
            }
            return out;
        }
        out = kept.map(function (one, i) {
            var on = one.id === source.instance;
            return { name: names[i], now: '', shown: shown(one, on), on: on, pick: 'i' + one.id };
        });
        if (!kept.some(function (one) { return one.id === source.instance; })) {
            out.push({ name: slot.values[0].name || source.instance, now: '', shown: shown(null, true), on: true,
                pick: 'i' + source.instance });
        }
        return out;
    }

    /**
     * The line about the page's read of the app's item (value-cards.js readHtml): read on the phone
     * now (with a spinner), how many entries it brought and when, or why it brought none, each but
     * the first with Refresh.
     * @param {Object} app An app. @param {Object} slot Its slot. @param {Object} source The slot's
     *   first value's source. @param {number} now Now, in epoch ms.
     * @returns {?{text: string, again: boolean, wait: boolean}} null where the page has no read of
     *   the item, nor a line to ask for one.
     */
    function readPart(app, slot, source, now) {
        var read = pvPage.pageRead(source);
        var noun = nounOf(app, slot);
        var count;
        if (!read) { return null; }
        if (read.reading) { return { text: fill(READING, { app: nameOf(app, slot) }), again: false, wait: true }; }
        if (!read.instances) { return pvPage.readLine(source, nameOf(app, slot), now); }
        count = read.instances.length;
        return { text: count + ' ' + (count === 1 ? noun : pvPage.pluralOf(noun)) + READ_ON_PHONE
            + pvPage.agoText(read.at, now), again: true, wait: false };
    }

    /**
     * The Show row (value-cards.js chipsHtml): a chip for each of the app's choices (those of the
     * lead row's choice the slot shows, for an app with one: app-slots.js showsIn), each the slot as
     * the watch draws and writes it with that choice (app-slots.js drawnOf), at the slot's entry and
     * Decimals; by its name while the app's item is read, and where a value of it has no reading.
     * @param {Object} S Settings. @param {Object} slot The slot. @param {Object} app Its app.
     * @param {Object} choice What the slot shows picked (app-slots.js choiceOf).
     * @param {boolean} waits Whether the item is read now. @param {number} cap The slot's bytes.
     * @param {number} now Now, in epoch ms.
     * @returns {{hint: string, chips: Array<{label: string, on: boolean, pick: string}>}}
     */
    function showPart(S, slot, app, choice, waits, cap, now) {
        var named = 0;
        var list = app.list ? pvPage.listReading(appSlots.listSourceOf(app), now) : null;
        var words = wordsOf(slot.app);
        var chips = appSlots.showsIn(app, appSlots.leadOf(app, slot)).map(function (show) {
            var like = Object.assign({}, slot, appSlots.build(app, { show: show.id, place: choice.place,
                decimals: choice.decimals }));
            var readings = app.sample ? app.sample(like, [list], S, now)
                : like.values.map(function (value) { return pvPage.readingOf(S, like, value, now); });
            var drawn = app.sample ? { slot: like, readings: readings } : appSlots.drawnOf(like, readings, S, now);
            var text = !waits && readings.every(Boolean) ? slotText(S, drawn.slot, drawn.readings, cap, now) : '';
            if (!text) { named += 1; }
            return { label: text || show.name, on: show.id === choice.show, pick: show.id };
        });
        var hint = named < chips.length ? SHOW_HINT + words.show
            : !waits && list && words.none ? words.none : fill(SHOW_WAITS, { app: nameOf(app, slot) });
        return { hint: hint + (choice.show ? '' : SHOW_OWN), chips: chips };
    }

    /**
     * The Decimals row, for a slot whose value takes it (app-slots.js takesDecimals) and has a number
     * to write now: a chip for each of the app's choices, each the value written so, and the hint
     * with how the app sends it. None while the app is read, nor before it was: the digits would
     * show on nothing.
     * @param {Object} S Settings. @param {Object} slot The slot. @param {Object} app Its app.
     * @param {boolean} waits Whether the item is read now. @param {number} now Now, in epoch ms.
     * @returns {?{hint: string, chips: Array<{label: string, on: boolean, pick: string}>}} null for none.
     */
    function decimalsPart(S, slot, app, waits, now) {
        var value = slot.values.filter(function (one) { return appSlots.takesDecimals(app, one); })[0];
        var reading = value && !waits ? pvPage.readingOf(S, slot, value, now) : null;
        if (!reading || !app.decimals || !valueFormat.takesDecimals(reading)) { return null; }
        return {
            hint: wordsOf(slot.app).decimalsHint || DECIMALS_HINT + ' ' + nameOf(app, slot) + ' sends '
                + wordsOf(slot.app).decimals + ' as ' + valueText(S, value, { decimals: '' }, reading, now) + '.',
            chips: app.decimals.choices.map(function (d) {
                return { label: valueText(S, value, { decimals: d }, reading, now), on: value.decimals === d, pick: d };
            })
        };
    }

    /**
     * The line under the card, HTML: while the app is read, that the phone reads it; for an app
     * whose item lists several entries, what a place shows, or that the slot keeps its exact item;
     * else the app's own words (WORDS end: the Tide's).
     * @param {Object} slot The slot. @param {Object} app Its app. @param {?Object} source Its first
     *   value's source. @param {boolean} waits Whether the item is read now.
     * @returns {string}
     */
    function footOf(slot, app, source, waits) {
        var name = nameOf(app, slot);
        if (waits) { return html.esc(fill(READING_FOOT, { app: name })); }
        if (!picks(app, slot, source)) { return wordsOf(slot.app).end; }
        if (source.instance) {
            return fill(EXACT_FOOT, { app: html.esc(name), name: html.esc(slot.values[0].name || source.instance) });
        }
        return html.esc(fill(LIST_FOOT, { app: name, noun: nounOf(app, slot) }));
    }

    /**
     * @param {Object} app An app. @param {Object} slot Its slot. @param {?Object} source Its first
     *   value's source.
     * @returns {boolean} Whether its card picks the entry the slot shows (Select by and the places):
     *   for an app that does (APPS pickBy), of a plugin's own item that lists several (not the Smart
     *   home's Any light on: smart-home.js single).
     */
    function picks(app, slot, source) {
        var show = shownChoice(app, slot);
        return Boolean(app.pickBy && source && source.complication === null && !(show && show.single));
    }

    /**
     * An app slot's card, HTML: the note where the phone lists its plugins without the app's; else
     * Select by, the read line and the places (for an app whose item lists several entries), the Show
     * and Decimals rows, and the line under them.
     * @param {Object} S Settings. @param {string} slotKey The slot's settings key.
     * @param {number} now Now, in epoch ms.
     * @returns {string} '' for a slot that holds no app.
     */
    function cardHtml(S, slotKey, now) {
        var slot = appSlots.slotOf(S, slotKey);
        var app = appSlots.appOf(slot.app);
        var cap = catalog.textCapOf(slotKey);
        var source;
        var read;
        var waits;
        var exact;
        var places = [];
        var line = null;
        var out = '';
        var decimals;
        if (!app) { return ''; }
        if (missing(app)) {
            return '<div class="static">' + html.esc(wordsOf(slot.app).missing
                || fill(MISSING, { app: nameOf(app, slot), purpose: wordsOf(slot.app).purpose })) + '</div>';
        }
        source = sourceOfApp(app, slot);
        read = source ? pvPage.pageRead(source) : null;
        waits = Boolean(read && read.reading);
        if (picks(app, slot, source)) {
            exact = source.instance ? null : pvPage.exactEntry(source, pvPage.entriesOf(source) || []);
            if (pluginValues.whichMayOffer(source)) {
                out += valueCards.pickByHtml(ACTS.pickBy, slotKey, { exact: Boolean(source.instance),
                    off: !source.instance && !exact });
            }
            line = readPart(app, slot, source, now);
            places = waits ? [] : placesOf(S, slot, source, read && read.instances ? read : null, cap, now);
            if (line) { out += valueCards.readHtml(ACTS.read, slotKey, line, places.length > 0); }
            out += valueCards.placesHtml(ACTS.place, slotKey, places);
        } else if (source && read && read.error) {
            // Why the read brought nothing, with Refresh: a Calendar not allowed, say.
            line = readPart(app, slot, source, now);
            if (line) { out += valueCards.readHtml(ACTS.read, slotKey, line, false); }
        }
        decimals = decimalsPart(S, slot, app, waits, now);
        if (appSlots.showsIn(app, appSlots.leadOf(app, slot)).length > 1 || decimals) {
            out += '<div class="row stack vfmt">' + (appSlots.showsIn(app, appSlots.leadOf(app, slot)).length > 1
                ? valueCards.chipsHtml('Show', showPart(S, slot, app, appSlots.choiceOf(app, slot), waits, cap, now),
                    ACTS.show, slotKey) : '')
                + (decimals ? valueCards.chipsHtml('Decimals', decimals, ACTS.decimals, slotKey) : '') + '</div>';
        }
        line = footOf(slot, app, source, waits);
        return out + (line ? '<div class="static hinted">' + line + '</div>' : '');
    }

    /**
     * An app slot's card (PConf.blocks 'appSlotCard'). Its first draw reads the app's item on the
     * phone (plugin-value-page.js readItem), where the phone lists the app's plugin and the page has
     * a line.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {Object} ud userData.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {string} HTML.
     */
    function appCard(S, env, ud, args) {
        var slot = appSlots.slotOf(S, args.slotKey);
        var app = appSlots.appOf(slot.app);
        var source = app ? sourceOfApp(app, slot) : null;
        if (source && source.complication === null && (pvPage.pluginOf(source.plugin) !== null || builtIn(app))
                && !pvPage.pageRead(source)) {
            pvPage.readItem(source);
        }
        return cardHtml(S, args.slotKey, Date.now());
    }

    /**
     * @param {Object} S Settings. @param {*} arg A tap's argument: a slot's settings key, '/' and
     *   what it picks.
     * @returns {?{slotKey: string, pick: string, slot: Object, app: Object, source: ?Object}} The
     *   slot, its app and its first value's source; null for a slot that holds no app.
     */
    function tappedIn(S, arg) {
        var text = typeof arg === 'string' ? arg : '';
        var at = text.indexOf('/');
        var slotKey = at === -1 ? text : text.slice(0, at);
        var slot;
        var app;
        if (catalog.everySlotKey().indexOf(slotKey) === -1) { return null; }
        slot = appSlots.slotOf(S, slotKey);
        app = appSlots.appOf(slot.app);
        return app ? { slotKey: slotKey, pick: at === -1 ? '' : text.slice(at + 1), slot: slot, app: app,
            source: sourceOfApp(app, slot) } : null;
    }

    /**
     * Store a slot's text and values, where the values fit the settings (plugin-value-slots.js
     * fitValues): the dialog's, so no longer the words a moved slot kept (app-slots.js ownWords).
     * @param {Object} S Settings (mutated). @param {string} slotKey The slot's settings key.
     * @param {string} text Its slot text. @param {Array<?Object>} values Its values.
     * @returns {boolean} Whether they were stored.
     */
    function store(S, slotKey, text, values) {
        var keys = catalog.pluginValueKeys(slotKey);
        var fit = pluginSlots.fitValues(values);
        if (!fit) { return false; }
        S[keys.text] = text;
        S[keys.values] = pluginSlots.formatValues(fit);
        delete S[keys.own];
        return true;
    }

    /**
     * @param {Object} S Settings (mutated). @param {Object} at The slot (tappedIn).
     * @param {Object} place The fields of the entry every value of it shows (app-slots.js Place).
     * @returns {boolean} Whether the slot was stored with them.
     */
    function placeAll(S, at, place) {
        return store(S, at.slotKey, at.slot.text, at.slot.values.map(function (value) {
            return value ? Object.assign({}, value, place) : value;
        }));
    }

    /**
     * Select by (action 'appSlotPickBy'): 'list' takes the list position of the entry the slot
     * shows now (else the first); 'item' the entry at its list position, where it may pick it
     * (plugin-values.js keptInstance), else the first that it may.
     * @param {string} arg The slot, '/' and 'list' or 'item'. @param {Object} S Settings.
     * @returns {boolean} Whether the slot changed.
     */
    function pickByPicked(arg, S) {
        var at = tappedIn(S, arg);
        var entries = at && at.source ? pvPage.entriesOf(at.source) || [] : [];
        var entry;
        var p;
        if (!at || !at.source || at.source.complication !== null) { return false; }
        if (at.pick === 'list' && at.source.instance) {
            p = entries.map(function (one) { return one.id; }).indexOf(at.source.instance) + 1;
            return placeAll(S, at, { position: Math.min(Math.max(p, 1), pluginValues.MAX_POSITION), id: '', name: '' });
        }
        if (at.pick !== 'item' || at.source.instance || !pluginValues.whichMayOffer(at.source)) { return false; }
        entry = pvPage.exactEntry(at.source, entries);
        return entry ? placeAll(S, at, pvPage.exactOf(entry)) : false;
    }

    /**
     * A place picked (action 'appSlotPlace'): 'p<n>' the list position n; 'i<id>' the entry with
     * that id.
     * @param {string} arg The slot, '/' and the place's pick. @param {Object} S Settings.
     * @returns {boolean} Whether the slot changed.
     */
    function placePicked(arg, S) {
        var at = tappedIn(S, arg);
        var p = at ? Number(at.pick.slice(1)) : 0;
        var id = at ? at.pick.slice(1) : '';
        var entry;
        if (!at || !at.source || at.source.complication !== null) { return false; }
        if (at.pick.charAt(0) === 'p' && p >= 1 && p <= pluginValues.MAX_POSITION && p % 1 === 0) {
            return placeAll(S, at, { position: p, id: '', name: '' });
        }
        if (at.pick.charAt(0) !== 'i' || !pluginValues.whichMayOffer(at.source)) { return false; }
        entry = (pvPage.entriesOf(at.source) || []).filter(function (one) {
            return one.id === id && pluginValues.keptInstance(one);
        })[0];
        return entry ? placeAll(S, at, pvPage.exactOf(entry)) : false;
    }

    /**
     * Refresh (action 'appSlotRead'): the app's item read on the phone (plugin-value-page.js readItem).
     * @param {string} arg The slot. @param {Object} S Settings.
     * @returns {boolean} true: the card says it reads.
     */
    function readAgain(arg, S) {
        var at = tappedIn(S, arg);
        if (!at || !at.source || at.source.complication !== null) { return false; }
        pvPage.readItem(at.source);
        return true;
    }

    /**
     * A Show chip (action 'appSlotShow'): the slot's text and values that choice writes, at the
     * slot's entry and Decimals (app-slots.js build), its Look and icon fitted to them
     * (plugin-value-page.js fitSlot).
     * @param {string} arg The slot, '/' and the choice's id. @param {Object} S Settings (mutated).
     * @returns {boolean} Whether the slot changed.
     */
    function showPicked(arg, S) {
        var at = tappedIn(S, arg);
        var show = at ? appSlots.showOf(at.app, at.pick) : null;
        var choice;
        var built;
        if (!show) { return false; }
        choice = appSlots.choiceOf(at.app, at.slot);
        built = appSlots.build(at.app, { show: show.id, place: choice.place, decimals: choice.decimals });
        if (!store(S, at.slotKey, built.text, built.values)) { return false; }
        pvPage.fitSlot(S, at.slotKey);
        return true;
    }

    /**
     * A Decimals chip (action 'appSlotDecimals'): the digits of each of the slot's values that takes
     * them (app-slots.js takesDecimals).
     * @param {string} arg The slot, '/' and one of the app's Decimals choices. @param {Object} S Settings.
     * @returns {boolean} Whether the slot changed.
     */
    function decimalsPicked(arg, S) {
        var at = tappedIn(S, arg);
        if (!at || !at.app.decimals || at.app.decimals.choices.indexOf(at.pick) === -1) { return false; }
        return store(S, at.slotKey, at.slot.text, at.slot.values.map(function (value) {
            return appSlots.takesDecimals(at.app, value) ? Object.assign({}, value, { decimals: at.pick }) : value;
        }));
    }

    /**
     * @param {Object} S Settings. @param {Object} app An app. @param {Object} slot Its slot.
     * @returns {string} The Updates choice of its plugin the slot reads (plugin-value-slots.js
     *   EVERY_KEY; app-slots.js pluginOfSlot), the app's where none is set (app-slots.js everyDefault).
     */
    function everyOf(S, app, slot) {
        var uuid = appSlots.pluginOfSlot(app, slot).uuid;
        return pluginSlots.everiesOf(S[pluginSlots.EVERY_KEY])[uuid] || appSlots.everyDefault(uuid);
    }

    // The starts settle wrote before the phone listed its plugins, when servedBy took any value,
    // for the page's userData: by slot, the app and the text and values written. Once the list is
    // in, a slot that still holds its start takes the start of the plugins the phone lists (the
    // Smart home's Device on, where it lists Google Home alone).
    var blindStarts = { ud: null, slots: {} };

    /**
     * @param {Object} S Settings. @param {string} slotKey A slot.
     * @returns {{code: *, text: *, values: *}} Its item and the text and values it holds, as
     *   blindStarts keeps them.
     */
    function startHeld(S, slotKey) {
        var keys = catalog.pluginValueKeys(slotKey);
        return { code: S[slotKey], text: S[keys.text], values: S[keys.values] };
    }

    /**
     * @param {Object} S Settings. @param {string} slotKey A slot.
     * @param {boolean} listed Whether the phone has listed its plugins (userData.plugins).
     * @returns {boolean} Whether the slot holds the start settle wrote into it before the list came,
     *   untouched, and the list is in now. Once the list is in, that start is forgotten either way.
     */
    function startsAgain(S, slotKey, listed) {
        var was = Object.prototype.hasOwnProperty.call(blindStarts.slots, slotKey)
            ? blindStarts.slots[slotKey] : null;
        var now = startHeld(S, slotKey);
        if (!was || !listed) { return false; }
        delete blindStarts.slots[slotKey];
        return was.code === now.code && was.text === now.text && was.values === now.values;
    }

    /**
     * At every render (PConf.hooks.onRender): a slot that holds an app with no values of it takes
     * the app's start (app-slots.js startOf: its text, values, Look and icon), so its rows show what
     * it shows and the settings keep it; one that took it before the phone listed its plugins takes
     * it again once they are listed, where it still holds it (blindStarts), its Look and icon those
     * its new value starts on where they differ (lookFor); and each app slot's page-only Updates row
     * shows its app's plugin's choice (everyOf), which another slot's dialog may set, as each Next
     * event slot's rows show the Next event's settings (next-event.js prefsOf, PARTS), and an app's
     * lead row the choice the slot shows (app-slots.js leadOf).
     * @param {{S: Object}} ctx The render's context.
     * @returns {void}
     */
    function settle(ctx) {
        var S = ctx.S;
        var prefs = null;
        var ud = pvPage.userData();
        var listed = Array.isArray(ud.plugins);
        if (blindStarts.ud !== ud) { blindStarts = { ud: ud, slots: {} }; }
        catalog.everySlotKey().forEach(function (slotKey) {
            var app = appSlots.appOf(S[slotKey]);
            var keys = catalog.pluginValueKeys(slotKey);
            var again = startsAgain(S, slotKey, listed);
            var before;
            var start;
            if (!app) { return; }
            if (appSlots.needsStart(S, slotKey)) {
                start = appSlots.startOf(app, servedBy(app));
                S[keys.text] = start.text;
                S[keys.values] = pluginSlots.formatValues(start.values);
                S[keys.look] = start.look || pluginValues.LOOK_DEFAULT;
                S[keys.icon] = start.icon || pluginValues.ICON_DEFAULT;
                delete S[keys.own];
                if (!listed) { blindStarts.slots[slotKey] = startHeld(S, slotKey); }
            } else if (again) {
                before = appSlots.slotOf(S, slotKey).values[0] || null;
                start = appSlots.startOf(app, servedBy(app));
                S[keys.text] = start.text;
                S[keys.values] = pluginSlots.formatValues(start.values);
                lookFor(S, slotKey, before, start.values[0] || null);
            }
            if (app.every && app.updates !== false) {
                S[slotKey + UPDATES_PART] = everyOf(S, app, appSlots.slotOf(S, slotKey));
            }
            if (app.lead) { S[slotKey + LEAD_PART] = appSlots.leadOf(app, appSlots.slotOf(S, slotKey)); }
            if (S[slotKey] === 'nextEvent') {
                prefs = prefs || nextEvent.prefsOf(S);
                Object.keys(nextEvent.PARTS).forEach(function (part) {
                    S[slotKey + nextEvent.PARTS[part]] = prefs[part];
                });
            }
        });
    }

    /**
     * @param {Object} S Settings. @param {{slotKey: string}} args The dialog's slot.
     * @returns {?Object} The app its slot holds, where the app has a lead row (app-slots.js APPS
     *   lead); else null.
     */
    function leadApp(S, args) {
        var app = appSlots.appOf(S[args.slotKey]);
        return app && app.lead ? app : null;
    }

    /**
     * The lead row's list (options resolver 'appSlotLeadOptions'): the app's choices by their names,
     * those whose Show choices the phone serves (servedBy: the Smart home's of the plugins it lists),
     * and the one the slot shows. A slot whose values no choice reads (app-slots.js leadOf '': its
     * own, moved from a Plugin value slot) shows Custom first, which can't be picked, so the row
     * shows none of the choices and the engine keeps its value.
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {Array<Array>} [label, value, meta?] options.
     */
    function leadOptions(S, env, args) {
        var app = leadApp(S, args);
        var served = app ? servedBy(app) : null;
        var held = app ? appSlots.leadOf(app, appSlots.slotOf(S, args.slotKey)) : '';
        var options = app ? app.lead.choices.filter(function (choice) {
            return choice.id === held || appSlots.showsIn(app, choice.id).some(served);
        }).map(function (choice) { return [choice.name, choice.id]; }) : [];
        return app && held === '' ? [[LEAD_OWN, '', { disabled: true }]].concat(options) : options;
    }

    /**
     * The lead row's hint (hint resolver 'appSlotLeadHint'): the hint of the choice the slot shows,
     * HTML; what the slot keeps where it shows none (leadOptions); none where it has none.
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {?string}
     */
    function leadHint(S, env, args) {
        var app = leadApp(S, args);
        var lead = app ? appSlots.leadOf(app, appSlots.slotOf(S, args.slotKey)) : '';
        var choice = app ? app.lead.choices.filter(function (one) { return one.id === lead; })[0] : null;
        if (app && lead === '') { return html.esc(SHOW_OWN.slice(1)); }
        return choice && choice.hint ? choice.hint : null;
    }

    /**
     * @param {?Object} value A slot's value, or null.
     * @returns {{look: string, icon: string}} The Look and the icon a slot starts on for it
     *   (known-values.js startOf), where any slot starts for a value WarnWeather has none for.
     */
    function startLookOf(value) {
        var source = pluginSlots.sourceOfValue(value);
        var start = source ? knownValues.startOf(source.category, source.item, source.property) : null;
        return { look: (start && start.look) || pluginValues.LOOK_DEFAULT,
            icon: (start && start.icon) || pluginValues.ICON_DEFAULT };
    }

    /**
     * A slot's Look and icon as its value changes (leadPicked): the ones the new value starts on,
     * where they differ from the old one's (the Smart home's Room temperature, on Text, to Room
     * lights on, on the Icon look with the Switch); else as the user left them.
     * @param {Object} S Settings (mutated). @param {string} slotKey The slot.
     * @param {?Object} before Its first value before. @param {?Object} after Its first value now.
     * @returns {void}
     */
    function lookFor(S, slotKey, before, after) {
        var was = startLookOf(before);
        var now = startLookOf(after);
        var keys = catalog.pluginValueKeys(slotKey);
        if (was.look === now.look && was.icon === now.icon) { return; }
        S[keys.look] = now.look;
        S[keys.icon] = now.icon;
    }

    /**
     * onChange of the lead row: the slot shows the choice's Show choice of the same kind (app-slots.js
     * choiceIn), its text and values written, in the Look the new value starts on where it differs
     * (lookFor), and fit to the slot.
     * @param {Object} S Settings (mutated).
     * @param {string} oldV The choice before. @param {string} newV The choice now.
     * @param {Object} env Platform env. @param {string} key The row's key.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {void}
     */
    function leadPicked(S, oldV, newV, env, key, args) {
        var app = leadApp(S, args);
        var slot = app ? appSlots.slotOf(S, args.slotKey) : null;
        var choice = app ? appSlots.choiceIn(app, slot, newV) : null;
        var built = choice && choice.show ? appSlots.build(app, choice) : null;
        if (!built || !store(S, args.slotKey, built.text, built.values)) { return; }
        lookFor(S, args.slotKey, slot.values[0] || null, built.values[0] || null);
        pvPage.fitSlot(S, args.slotKey);
    }

    /**
     * Calendars' list: All, then the calendars the Calendar's events come from (next-event.js
     * calendarsOf), as the page's read of it or the phone's last brings them, and the one the slot
     * shows where they don't name it. The user's own names, drawn escaped and never logged.
     * @param {Object} S Settings.
     * @param {number} now Now, in epoch ms.
     * @returns {Array<Array>} [label, value] options.
     */
    function calendarOptions(S, now) {
        var names = nextEvent.calendarsOf(pvPage.listReading(appSlots.listSourceOf(appSlots.APPS.nextEvent), now));
        var held = nextEvent.prefsOf(S).calendars;
        if (held && names.indexOf(held) === -1) { names = names.concat([held]); }
        return [['All', '']].concat(names.map(function (name) { return [name, name]; }));
    }

    /**
     * A Next event row's list (options resolver 'nextEventOptions'): its choices by their names.
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{part: string}} args The row (next-event.js KEYS).
     * @returns {Array<Array>} [label, value, meta?] options.
     */
    function eventOptions(S, env, args) {
        if (args.part === 'calendars') { return calendarOptions(S, Date.now()); }
        return Object.prototype.hasOwnProperty.call(EVENT_CHOICES, args.part) ? EVENT_CHOICES[args.part] : [];
    }

    /**
     * A Next event row's hint (hint resolver 'nextEventHint').
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{part: string}} args The row.
     * @returns {?string} HTML, or null for none.
     */
    function eventHint(S, env, args) {
        return Object.prototype.hasOwnProperty.call(EVENT_HINTS, args.part) ? EVENT_HINTS[args.part] : null;
    }

    /**
     * onChange of a Next event row: its setting, one for every Next event slot (next-event.js KEYS).
     * @param {Object} S Settings (mutated).
     * @param {string} oldV The choice before. @param {string} newV The choice now.
     * @param {Object} env Platform env. @param {string} key The row's key.
     * @param {{part: string}} args The row (its onChangeArgs).
     * @returns {void}
     */
    function eventPicked(S, oldV, newV, env, key, args) {
        if (Object.prototype.hasOwnProperty.call(nextEvent.KEYS, args.part)) { S[nextEvent.KEYS[args.part]] = newV; }
    }

    /**
     * The Updates row's hint (hint resolver 'appSlotUpdatesHint'): how often WarnWeather reads the
     * app, and what that means for it.
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {?string} HTML, or null for none.
     */
    function updatesHint(S, env, args) {
        var app = appSlots.appOf(S[args.slotKey]);
        var more = app ? wordsOf(S[args.slotKey]).updates : '';
        return app ? html.esc(fill(UPDATES_HINT, { app: nameOf(app, appSlots.slotOf(S, args.slotKey)) })
            + (more ? ' ' + more : '')) : null;
    }

    /**
     * onChange of the Updates row: the app's plugin's choice for every slot (plugin-value-slots.js
     * EVERY_KEY), its default (app-slots.js everyDefault) kept as none.
     * @param {Object} S Settings (mutated).
     * @param {string} oldV The choice before. @param {string} newV The choice now.
     * @param {Object} env Platform env. @param {string} key The row's key.
     * @param {{slotKey: string}} args The row's slot (its onChangeArgs).
     * @returns {void}
     */
    function updatesPicked(S, oldV, newV, env, key, args) {
        var app = appSlots.appOf(S[args.slotKey]);
        var uuid = app ? appSlots.pluginOfSlot(app, appSlots.slotOf(S, args.slotKey)).uuid : null;
        var everies;
        if (!uuid) { return; }
        everies = pluginSlots.everiesOf(S[pluginSlots.EVERY_KEY]);
        if (newV === appSlots.everyDefault(uuid) || pluginValues.EVERY_CHOICES.indexOf(newV) === -1) {
            delete everies[uuid];
        } else {
            everies[uuid] = newV;
        }
        S[pluginSlots.EVERY_KEY] = pluginSlots.formatEveries(everies);
    }

    if (PConf && PConf.whenResolvers) {
        PConf.whenResolvers.register('appSlotMissing', missingWhen);
        PConf.hintResolvers.register('appSlotUpdatesHint', updatesHint);
        PConf.onChange.register('appSlotUpdatesPicked', updatesPicked);
        PConf.optionsResolvers.register('nextEventOptions', eventOptions);
        PConf.hintResolvers.register('nextEventHint', eventHint);
        PConf.onChange.register('nextEventPicked', eventPicked);
        PConf.optionsResolvers.register('appSlotLeadOptions', leadOptions);
        PConf.hintResolvers.register('appSlotLeadHint', leadHint);
        PConf.onChange.register('appSlotLeadPicked', leadPicked);
    }
    if (PConf && PConf.blocks) {
        PConf.blocks.register('appSlotCard', appCard);
    }
    if (PConf && PConf.actions) {
        PConf.actions[ACTS.pickBy] = pickByPicked;
        PConf.actions[ACTS.read] = readAgain;
        PConf.actions[ACTS.place] = placePicked;
        PConf.actions[ACTS.show] = showPicked;
        PConf.actions[ACTS.decimals] = decimalsPicked;
    }
    if (PConf && PConf.hooks) {
        PConf.hooks.onRender(settle);
    }

    var api = { ACTS: ACTS, UPDATES_PART: UPDATES_PART, LEAD_PART: LEAD_PART, WORDS: WORDS, missingWhen: missingWhen,
        cardHtml: cardHtml, leadOptions: leadOptions, leadHint: leadHint, leadPicked: leadPicked,
        appCard: appCard, pickByPicked: pickByPicked, placePicked: placePicked, readAgain: readAgain,
        showPicked: showPicked, decimalsPicked: decimalsPicked, settle: settle, updatesHint: updatesHint,
        updatesPicked: updatesPicked, EVENT_CHOICES: EVENT_CHOICES, EVENT_HINTS: EVENT_HINTS,
        eventOptions: eventOptions, eventHint: eventHint, eventPicked: eventPicked };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.AppSlotsPage = api; }
})();
