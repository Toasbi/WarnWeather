// src/pkjs/status-bars/domain/app-slots.js
//
// The app slots: a status slot of its own for each app WarnWeather supports (status-line-catalog.js
// items with `app`), each a Plugin value slot with its app fixed (canvas round 40). It keeps the
// Plugin value's settings of the slot (status-line-catalog.js pluginValueKeys: its slot text,
// values, Look and icon), and is read and baked as a Plugin value slot is (plugin-value-source.js,
// plugin-value-text.js bakeSlot). What differs is how its dialog picks them: no plugin or values to
// pick, but the app's own rows, each of which writes the slot's text and values for the user
// (build: a Show choice, the entry it picks and its decimals), so the slot shows what a choice
// says (choiceOf reads it back).
//
// A slot that holds an app with no values of that app (just picked, or one the settings hold
// from elsewhere) shows the app's start (slotOf): its first Show, at the first entry, in the app's
// Look and icon. The settings page writes that start into the slot once it holds the app (startOf),
// so its dialog's rows show what the slot shows. A slot whose values are all the app's keeps them,
// and its text, Look and icon, whatever they are: one moved from a Plugin value slot
// (settings/domain/migrations/status-slots.js) shows as it did.
//
// How often an app's plugin is read is the plugin's Updates, one setting for every slot, as a
// Plugin value's (plugin-value-slots.js EVERY_KEY); where none is set, at its app's, in its slot and
// in a Plugin value slot alike (everyDefault, everyFor). An app whose slot has no Updates row (APPS
// updates false: the Tide) has its plugin read at its own, whatever Updates is set (fixedEvery).
//
// An app may read its item's whole list rather than each value's entry (APPS list: the Next event,
// whose slot picks its event among the Calendar's by the time and its rows, next-event.js), and draw
// what it shows from what it reads (APPS draw, drawnOf). An app's dialog may pick what the slot
// shows in two steps (APPS lead: the Tide's Next row, which tide, and the Weather station's Reading
// row; then Show, how), each pair a Show choice of its own (leadOf, showsIn, choiceIn). An app may
// read more than one plugin (APPS plugins: the Smart home's Hue and Google Home), each Show choice
// a value of one of them (APPS shows plugin, item); its slot's Updates are its plugin's
// (pluginOfSlot), and a slot starts on the first choice the phone serves (startOf).
//
// Pure. ES5 only (aplite PKJS, though aplite never shows the slots); dual context, for the
// settings page (window.AppSlots).
(function () {
    var node = typeof require !== 'undefined';
    var catalog = node ? require('./status-line-catalog.js') : window.StatusLineCatalog;
    var pluginValues = node ? require('./plugin-values.js') : window.PluginValues;
    var pluginSlots = node ? require('./plugin-value-slots.js') : window.PluginValueSlots;
    var nextEvent = node ? require('./next-event.js') : window.NextEvent;
    var tide = node ? require('./tide.js') : window.Tide;
    var station = node ? require('./station.js') : window.Station;
    var smartHome = node ? require('./smart-home.js') : window.SmartHome;
    var batteryDays = node ? require('./battery-days.js') : window.BatteryDays;

    /** The Stocks app's plugin (its manifest: finance/stock, one instance a ticker). */
    var STOCKS = '2c4b7f10-9a3d-4e6b-8f21-5d0c7e9a1b34';

    /**
     * The apps, by their slot's item code (status-line-catalog.js). Each has:
     *   plugins  The plugins it reads, each {uuid, name}: the app's name as the store lists it, and
     *            the items it reads of it (items), where the app reads more than one plugin.
     *   items    The plugins' items it reads, each 'category/item'.
     *   look     The Look a slot starts on (plugin-values.js LOOKS), and icon the icon
     *            (plugin-values.js ICON_FORMS), where it draws one.
     *   every    Its Updates where none is set (plugin-values.js EVERY_CHOICES); none for an app
     *            the Pebble app pushes by itself (its plugin is one of the Pebble app's own).
     *   updates  false where its dialog has no Updates card: its plugin is read at `every` in every
     *            slot, whatever Updates is set (fixedEvery), and again as a time it shows passes
     *            (plugin-value-reads.js passedReadAt).
     *   pickBy   Whether its dialog picks the entry the slot shows (Select by and the places).
     *   shows    Its Show choices, the first the start: each an id, its name (what the dialog's chip
     *            says while the app is not read), its slot text and its values, each a property of
     *            its item, the format it shows in (value-format.js FORMATS, '' for Auto) and the
     *            digits after the point: a choice's own, or `true` for the Decimals row's. With a
     *            lead row, each is also of one of its choices (lead) and of a kind, which a Show
     *            choice of another lead shares (choiceIn). For an app of more than one plugin, each
     *            is a value of one of them: its plugin's uuid and item (plugin, item), what one entry
     *            of the item is (noun), and whether the item has only one (single).
     *   start    Where a slot starts, where that is not its first Show choice: a Show choice's id.
     *   lead     Where its dialog picks what the slot shows before Show: the row's label and its
     *            choices, each an id, its name, the properties its values read, its hint (HTML,
     *            none for none) and, where a slot that picks it starts on a kind of its own, that
     *            kind (start).
     *   decimals The Decimals row's choices and where it starts, for the values that take it.
     *   noun     What one entry of its item is, as the dialog counts them ('stock').
     *   list     Where its slot reads its item's whole list: the properties it reads of each entry
     *            (plugin-values.js sourceOf list), one read for the slot (readsOf).
     *   draw     Where it draws what it shows from what it reads (drawnOf): fn(slot, readings,
     *            settings, nowMs) → {slot, readings}.
     *   sample   Where its dialog's Show chips show each choice with readings of their own
     *            (app-slots-page.js): fn(slot, readings, settings, nowMs) → the reading of each of the
     *            slot's values.
     * In the catalog's order (status-line-catalog.js ITEMS), which codes keeps.
     */
    var APPS = {
        station: {
            plugins: [{ uuid: station.NETATMO, name: 'Netatmo Weather' }],
            items: [station.ITEM],
            look: 'text', icon: undefined, every: '15', pickBy: false, noun: 'module',
            lead: { label: 'Reading', choices: station.READINGS },
            shows: station.SHOWS,
            start: station.START,
            decimals: { choices: ['0', '1', '2'], start: '1' }
        },
        tide: {
            plugins: [{ uuid: tide.TIDE, name: 'Tide' }],
            items: [tide.ITEM],
            look: 'both', icon: 'tide', every: '360', updates: false, pickBy: false, noun: 'tide',
            lead: { label: 'Next', choices: tide.NEXT },
            shows: tide.SHOWS,
            // The next of either tide: the one that comes first (tide.js soonerOf).
            draw: function (slot, readings, settings, nowMs) { return drawnSooner(slot, readings, nowMs); }
        },
        nextEvent: {
            plugins: [{ uuid: nextEvent.CALENDAR, name: 'Calendar' }],
            items: [nextEvent.ITEM],
            look: 'both', icon: 'calendar', every: undefined, pickBy: false, noun: 'event',
            list: nextEvent.PROPERTIES,
            // A slot of its own words (one moved from a Plugin value slot) keeps them (ownWords).
            draw: function (slot, readings, settings, nowMs) {
                return nextEvent.drawn(slot, readings[0] || null, settings, nowMs, ownWords(APPS.nextEvent, slot));
            },
            // Each choice with the event still to start, whatever its time window (next-event.js).
            sample: function (slot, readings, settings, nowMs) {
                var event = nextEvent.comingEvent(readings[0] || null, settings, nowMs);
                return event ? nextEvent.readingsFor(slot, event) : slot.values.map(function () { return null; });
            },
            shows: [
                { id: 'nameLeft', name: 'Name and time left', text: '{1} {2}',
                    values: [{ property: 'name' }, { property: 'starts_at', format: 'until' }] },
                { id: 'nameStart', name: 'Name and start time', text: '{1} {2}',
                    values: [{ property: 'name' }, { property: 'starts_at', format: 'hm' }] },
                { id: 'left', name: 'Time left', text: '{1}', values: [{ property: 'starts_at', format: 'until' }] },
                { id: 'name', name: 'Name', text: '{1}', values: [{ property: 'name' }] }
            ]
        },
        smartHome: {
            plugins: [{ uuid: smartHome.HUE, name: 'Hue', items: smartHome.HUE_ITEMS },
                { uuid: smartHome.GOOGLE_HOME, name: 'Google Home', items: smartHome.GOOGLE_HOME_ITEMS }],
            items: smartHome.HUE_ITEMS.concat(smartHome.GOOGLE_HOME_ITEMS),
            look: 'icon', icon: 'switch', every: '15', pickBy: true, noun: 'device',
            lead: { label: 'Show', choices: smartHome.READS },
            shows: smartHome.SHOWS
        },
        stock: {
            plugins: [{ uuid: STOCKS, name: 'Stocks' }],
            items: ['finance/stock'],
            look: 'text', icon: undefined, every: '15', pickBy: true, noun: 'stock',
            shows: [
                { id: 'change', name: 'Ticker and today\'s change', text: '{1} {2}',
                    values: [{ property: 'ticker' }, { property: 'day_change_percent', decimals: true }] },
                { id: 'price', name: 'Ticker and share price', text: '{1} {2}',
                    values: [{ property: 'ticker' }, { property: 'price', decimals: '0' }] },
                { id: 'priceAlone', name: 'Share price', text: '{1}',
                    values: [{ property: 'price', decimals: '0' }] },
                { id: 'changeAlone', name: 'Today\'s change', text: '{1}',
                    values: [{ property: 'day_change_percent', decimals: true }] }
            ],
            decimals: { choices: ['0', '1', '2'], start: '1' }
        }
    };

    /**
     * @param {*} code A slot's item code.
     * @returns {?Object} Its app (APPS), or null for an item that is no app's slot.
     */
    function appOf(code) {
        var item = typeof code === 'string' ? catalog.byCode(code) : null;
        return item && item.app && Object.prototype.hasOwnProperty.call(APPS, code) ? APPS[code] : null;
    }

    /**
     * @returns {string[]} The app slots' item codes, in the catalog's order.
     */
    function codes() {
        return Object.keys(APPS).filter(function (code) { return appOf(code) !== null; });
    }

    /**
     * @param {Object} app An app (APPS).
     * @param {string} uuid A plugin's uuid, in either case.
     * @returns {?{uuid: string, name: string}} The app's plugin of that uuid, or null.
     */
    function pluginIn(app, uuid) {
        var low = String(uuid).toLowerCase();
        return app.plugins.filter(function (p) { return p.uuid === low; })[0] || null;
    }

    /**
     * @param {Object} app An app (APPS).
     * @param {?Object} value A slot's value (plugin-value-slots.js SlotValue), or null.
     * @returns {boolean} Whether it is the app's: one of its plugins' values of one of the items the
     *   app reads of it.
     */
    function ownsValue(app, value) {
        var item = value && value.path ? value.path.split('/').slice(0, 2).join('/') : '';
        var plugin = value ? pluginIn(app, value.source) : null;
        return plugin !== null && (plugin.items || app.items).indexOf(item) !== -1;
    }

    /**
     * @param {Object} app An app (APPS). @param {?Object} slot A slot (slotOf), or null.
     * @returns {{uuid: string, name: string}} The app's plugin the slot reads: its first value's,
     *   where that is one of the app's; else the app's first.
     */
    function pluginOfSlot(app, slot) {
        var value = slot && slot.values ? slot.values[0] : null;
        return (value && pluginIn(app, value.source)) || app.plugins[0];
    }

    /**
     * @param {Object} app An app (APPS).
     * @param {Array<?Object>} values A slot's values.
     * @returns {boolean} Whether the slot holds values, all of them the app's (ownsValue).
     */
    function fits(app, values) {
        return values.length > 0 && values.every(function (value) { return ownsValue(app, value); });
    }

    /**
     * @param {Object} app An app (APPS). @param {*} id A Show choice's id.
     * @returns {?Object} The app's Show choice of that id, or null.
     */
    function showOf(app, id) {
        return app.shows.filter(function (show) { return show.id === id; })[0] || null;
    }

    /**
     * An entry of the app's item that a slot's values show: its place in the item's list (1 for
     * the first), or an exact item, by its id and name (plugin-value-slots.js SlotValue).
     * @typedef {Object} Place
     * @property {number} position The place, 1 for the first; 0 for an exact item.
     * @property {string} id An exact item's id; '' for a place in the list.
     * @property {string} name An exact item's name; '' for none.
     */

    /** The first entry of a list. */
    var FIRST = { position: 1, id: '', name: '' };

    /**
     * What an app slot's dialog picks (build): a Show choice, the entry its values show and the
     * digits after the point of the values that take the Decimals row's.
     * @typedef {Object} Choice
     * @property {string} show A Show choice's id ('' for one the slot's own text and values make).
     * @property {Place} place The entry.
     * @property {string} decimals The Decimals row's choice.
     */

    /**
     * @param {Object} app An app (APPS).
     * @param {function(Object): boolean} [served] Whether the phone serves a Show choice's values,
     *   where the page knows (app-slots-page.js).
     * @returns {Choice} What a slot of it starts on: its first Show (its start, where it has one),
     *   else the first the phone serves, at the first entry.
     */
    function startChoice(app, served) {
        var show = showOf(app, app.start) || app.shows[0];
        if (served && !served(show)) { show = app.shows.filter(served)[0] || show; }
        return { show: show.id, place: FIRST, decimals: app.decimals ? app.decimals.start : '' };
    }

    /**
     * @param {Object} app An app (APPS). @param {Choice} choice A choice.
     * @returns {{text: string, values: Array<Object>}} The slot text and the values that show it
     *   (plugin-value-slots.js SlotModel): the Show choice's (its first where none is picked), each
     *   value of its plugin and item (the app's first, where it names none) at the choice's entry.
     */
    function build(app, choice) {
        var show = showOf(app, choice.show) || app.shows[0];
        var place = choice.place || FIRST;
        return {
            text: show.text,
            values: show.values.map(function (v) {
                return { source: show.plugin || app.plugins[0].uuid,
                    path: (show.item || app.items[0]) + '/' + v.property,
                    position: place.position > 0 ? place.position : 0, id: place.position > 0 ? '' : place.id,
                    name: place.position > 0 ? '' : place.name, format: v.format || '',
                    decimals: v.decimals === true ? choice.decimals : v.decimals || '', pluginName: '', valueName: '' };
            })
        };
    }

    /**
     * @param {?Object} value A slot's value (plugin-value-slots.js SlotValue), or null.
     * @returns {Place} The entry it shows; the first for none.
     */
    function placeOf(value) {
        if (!value) { return FIRST; }
        return value.position > 0 ? { position: value.position, id: '', name: '' }
            : { position: 0, id: value.id, name: value.name };
    }

    /**
     * @param {Object} app An app (APPS).
     * @param {?Object} value A slot's value, or null.
     * @returns {boolean} Whether it takes the Decimals row's choice: the app's, of a property a
     *   Show choice writes with the row's digits (APPS shows, decimals `true`), in that choice's
     *   format (the Weather station's short form takes them, the reading with its unit not).
     */
    function takesDecimals(app, value) {
        var property = value && ownsValue(app, value) ? value.path.split('/')[2] : null;
        return property !== null && app.shows.some(function (show) {
            return show.values.some(function (v) {
                return v.property === property && v.decimals === true && (v.format || '') === (value.format || '');
            });
        });
    }

    /**
     * @param {Object} app An app (APPS).
     * @param {Array<?Object>} values A slot's values.
     * @returns {string} The Decimals row's choice they hold: the digits of the first that takes it
     *   ('' for As sent, which a value moved from a Plugin value slot may keep), else where the row
     *   starts.
     */
    function decimalsOf(app, values) {
        var held = values.filter(function (value) { return takesDecimals(app, value); })[0];
        return held ? held.decimals : app.decimals ? app.decimals.start : '';
    }

    /**
     * What an app slot's dialog shows picked of what the slot shows (build, the other way): the
     * Show choice its text and values make (none for its own: one moved from a Plugin value slot),
     * the entry its first value shows, and the Decimals row's choice.
     * @param {Object} app An app (APPS).
     * @param {{text: string, values: Array<?Object>}} slot What the slot shows (slotOf).
     * @returns {Choice}
     */
    function choiceOf(app, slot) {
        var place = placeOf(slot.values[0] || null);
        var decimals = decimalsOf(app, slot.values);
        /**
         * @param {Object} show One of the app's Show choices.
         * @returns {boolean} Whether the slot shows it: its text and values, at the slot's entry and
         *   with its digits, whatever names its values keep.
         */
        var same = function (show) {
            var built = build(app, { show: show.id, place: place, decimals: decimals });
            return built.text === slot.text && pluginSlots.formatValues(built.values) === pluginSlots.formatValues(
                slot.values.map(function (value) {
                    return value ? Object.assign({}, value, { pluginName: '', valueName: '' }) : value;
                }));
        };
        var show = app.shows.filter(same)[0];
        return { show: show ? show.id : '', place: place, decimals: decimals };
    }

    /**
     * @param {Object} app An app (APPS).
     * @param {{text: string, values: Array<?Object>, own: (boolean|undefined)}} slot What the slot
     *   shows (slotOf).
     * @returns {boolean} Whether its text and values are its own: kept from a Plugin value slot
     *   that moved here (own: the move marks it, and its dialog's choices clear the mark), though
     *   they read as one of the app's Show choices ("{1}", the event's name), or none of them
     *   (choiceOf). Such a slot shows them as the Plugin value slot did.
     */
    function ownWords(app, slot) {
        return slot.own === true || choiceOf(app, slot).show === '';
    }

    /**
     * @param {?Object} value A slot's value, or null.
     * @returns {string} The property of its item it shows ('' for none).
     */
    function propertyOfValue(value) {
        return value && typeof value.path === 'string' ? value.path.split('/')[2] || '' : '';
    }

    /**
     * The lead row's choice a slot shows (APPS lead): its Show choice's, else the one whose values
     * read the slot's values' properties (a slot's own text, moved from a Plugin value slot), else
     * none: values no choice reads, which the slot keeps until one is picked.
     * @param {Object} app An app (APPS).
     * @param {{text: string, values: Array<?Object>}} slot What the slot shows (slotOf).
     * @returns {string} The choice's id; '' for none, and for an app without a lead row.
     */
    function leadOf(app, slot) {
        var show;
        var properties;
        var lead;
        if (!app.lead) { return ''; }
        show = showOf(app, choiceOf(app, slot).show);
        if (show) { return show.lead; }
        properties = slot.values.map(propertyOfValue).sort().join(',');
        lead = app.lead.choices.filter(function (one) {
            return one.properties.slice().sort().join(',') === properties && (!one.item
                || slot.values.every(function (value) {
                    return Boolean(value) && value.path.indexOf(one.item + '/') === 0;
                }));
        })[0];
        return lead ? lead.id : '';
    }

    /**
     * @param {Object} app An app (APPS). @param {string} lead One of its lead row's choices.
     * @returns {Array<Object>} The Show choices the Show row offers with it: those of the choice;
     *   every one for an app without a lead row.
     */
    function showsIn(app, lead) {
        return app.lead ? app.shows.filter(function (show) { return show.lead === lead; }) : app.shows;
    }

    /**
     * @param {Object} app An app (APPS). @param {Object} show One of its Show choices.
     * @returns {string} The plugin and the item its values read, 'uuid/category/item'.
     */
    function itemOfShow(app, show) {
        return (show.plugin || app.plugins[0].uuid) + '/' + (show.item || app.items[0]);
    }

    /**
     * @param {?Object} value A slot's value, or null.
     * @returns {string} The plugin and the item it reads, as itemOfShow writes them; '' for none.
     */
    function itemOfValue(value) {
        return value && typeof value.path === 'string'
            ? String(value.source).toLowerCase() + '/' + value.path.split('/').slice(0, 2).join('/') : '';
    }

    /**
     * What a slot shows once its lead row picks a choice: the Show choice of the same kind among
     * the choice's (its first where the slot's is none of them; the choice's own start where it has
     * one: the Weather station's air pressure starts whole), with the slot's digits, at the slot's
     * entry where the new choice reads the same plugin's item, else at the first: a room's place or
     * id is no light's, nor a device's, and Any light on is one for the whole home (single).
     * @param {Object} app An app with a lead row (APPS lead).
     * @param {{text: string, values: Array<?Object>}} slot What the slot shows (slotOf).
     * @param {string} lead The choice.
     * @returns {Choice} A choice to build (build); its show '' for a lead the app does not have.
     */
    function choiceIn(app, slot, lead) {
        var choice = choiceOf(app, slot);
        var held = showOf(app, choice.show);
        var shows = showsIn(app, lead);
        var picked = app.lead.choices.filter(function (one) { return one.id === lead; })[0];
        var kind = picked && picked.start ? picked.start : held ? held.kind : null;
        var show = shows.filter(function (one) { return one.kind === kind; })[0] || shows[0];
        var keeps = Boolean(show) && !show.single && itemOfShow(app, show) === itemOfValue(slot.values[0] || null);
        return { show: show ? show.id : '', place: keeps ? choice.place : FIRST, decimals: choice.decimals };
    }

    /**
     * What a Tide slot that shows the next of either tide draws (APPS tide draw): the tide that
     * comes first (tide.js soonerOf), as its own choice of the same kind writes it ("High 2h12'"),
     * with its reading. Any other slot as it is.
     * @param {Object} slot What the slot shows (slotOf).
     * @param {Array<?Object>} readings The reading of each of its values: the high tide's and the low's.
     * @param {number} nowMs Now, in epoch ms.
     * @returns {{slot: Object, readings: Array<?Object>}}
     */
    function drawnSooner(slot, readings, nowMs) {
        var app = APPS.tide;
        var show = showOf(app, choiceOf(app, slot).show);
        var at = show && show.lead === tide.NEXT[0].id ? tide.soonerOf(readings, nowMs) : -1;
        var property = at === -1 ? '' : propertyOfValue(slot.values[at]);
        var lead = app.lead.choices.filter(function (one) {
            return one.properties.length === 1 && one.properties[0] === property;
        })[0];
        var built = lead ? build(app, choiceIn(app, slot, lead.id)) : null;
        return built ? { slot: Object.assign({}, slot, { text: built.text, values: built.values }),
            readings: [readings[at]] } : { slot: slot, readings: readings };
    }

    /**
     * What a slot that holds an app starts on: the app's start (startChoice) in its Look and icon.
     * @param {Object} app An app (APPS).
     * @param {function(Object): boolean} [served] Whether the phone serves a Show choice's values
     *   (startChoice).
     * @returns {{text: string, values: Array<Object>, look: *, icon: *}}
     */
    function startOf(app, served) {
        var built = build(app, startChoice(app, served));
        return { text: built.text, values: built.values, look: app.look, icon: app.icon };
    }

    /**
     * What a slot shows (plugin-value-slots.js SlotModel), whichever item it holds that has values:
     * an app's slot with values of its app, as they are; one without, the app's start (startOf);
     * any other slot (the Plugin value's) as its settings keep it (plugin-value-slots.js slotOf).
     * @param {?Object} settings Settings.
     * @param {string} slotKey A slot's settings key, e.g. 'statusTopMid'.
     * @returns {Object} The slot, with the app's code (app) where it holds one; none for the Plugin
     *   value's.
     */
    function slotOf(settings, slotKey) {
        var code = settings ? settings[slotKey] : null;
        var app = appOf(code);
        var stored = pluginSlots.slotOf(settings, slotKey);
        if (!app) { return stored; }
        return Object.assign(fits(app, stored.values) ? stored : startOf(app), { app: code });
    }

    /**
     * Whether a slot that holds an app shows values of its app (fits): the settings page writes the
     * app's start into one that doesn't (startOf), so its dialog's rows show what it shows.
     * @param {?Object} settings Settings.
     * @param {string} slotKey A slot's settings key.
     * @returns {boolean} Whether it needs its start: it holds an app, and no values of it.
     */
    function needsStart(settings, slotKey) {
        var app = appOf(settings ? settings[slotKey] : null);
        return app !== null && !fits(app, pluginSlots.slotOf(settings, slotKey).values);
    }

    /**
     * @param {*} uuid A plugin's uuid, in either case.
     * @returns {?Object} The app (APPS) that reads it, or null for none.
     */
    function appOfPlugin(uuid) {
        var found = codes().filter(function (code) { return pluginIn(APPS[code], uuid) !== null; })[0];
        return found ? APPS[found] : null;
    }

    /**
     * The slot of its own that a plugin's app has, which a Plugin value slot's Add value leads to in
     * place of the plugin's values (plugin-value-page.js addPlugins): the app slot of an app that
     * reads the plugin (appOfPlugin), the Watch battery for Muninn, whose estimate of the days left it
     * shows (battery-days.js isMuninn), and the Phone battery for the phone's state, whose charge it
     * shows (status-bars/adapter/phone-battery.js).
     * @param {?{uuid: string, items: Array<{category: string, item: string}>}} plugin A plugin as the
     *   phone lists it (plugin-value-list.js), or none.
     * @returns {?string} The slot's item code (status-line-catalog.js), or null for none.
     */
    function ownSlotOf(plugin) {
        var code = plugin ? codes().filter(function (one) { return pluginIn(APPS[one], plugin.uuid) !== null; })[0]
            : null;
        if (!plugin || code) { return code || null; }
        if (batteryDays.isMuninn(plugin)) { return 'battery'; }
        return plugin.items.some(function (it) { return it.category === 'phone' && it.item === 'phone_state'; })
            ? 'phoneBattery' : null;
    }

    /**
     * A plugin's Updates where none is set (plugin-value-slots.js EVERY_KEY): an app's plugin's is the
     * app's (APPS every), in its slot and in a Plugin value slot alike, as the setting is the
     * plugin's, one for every slot; any other plugin's plugin-values.js EVERY_DEFAULT.
     * @param {*} uuid A plugin's uuid, in either case.
     * @returns {string} An Updates choice (plugin-values.js EVERY_CHOICES).
     */
    function everyDefault(uuid) {
        var app = appOfPlugin(uuid);
        return app && app.every ? app.every : pluginValues.EVERY_DEFAULT;
    }

    /**
     * @param {*} uuid A plugin's uuid, in either case.
     * @returns {?string} How often its app reads it whatever Updates is set, for an app whose slot
     *   has no Updates row (APPS updates false: the Tide, every 6 hours and as a tide passes); null
     *   for a plugin read at its Updates.
     */
    function fixedEvery(uuid) {
        var app = appOfPlugin(uuid);
        return app && app.updates === false && app.every ? app.every : null;
    }

    /**
     * How often a value of a slot is read: its plugin's Updates (plugin-value-slots.js everyFor),
     * or where none is set, an app's plugin's default (everyDefault); an app's own where its slot
     * has no Updates row (fixedEvery), in any slot.
     * @param {?Object} settings Settings.
     * @param {Object} slot The slot (slotOf). @param {Object} value One of its values.
     * @returns {*} The Updates choice; undefined for none, which plugin-values.js everyMs reads as
     *   the default.
     */
    function everyFor(settings, slot, value) {
        var fixed = fixedEvery(pluginSlots.pluginOf(value));
        var every = fixed || pluginSlots.everyFor(settings, slot, value);
        var app = every === undefined ? appOfPlugin(pluginSlots.pluginOf(value)) : null;
        return app && app.every ? app.every : every;
    }

    /**
     * @param {Object} app An app that reads its item's whole list (APPS list).
     * @returns {Object} The source it reads (plugin-values.js sourceOf list): its first plugin's item,
     *   under a key of its own.
     */
    function listSourceOf(app) {
        return pluginValues.sourceOf({ plugin: app.plugins[0].uuid, id: app.items[0] + '/' + app.list[0],
            list: app.list });
    }

    /**
     * @param {*} uuid A plugin's uuid, in either case.
     * @param {string} category An item's category. @param {string} item The item.
     * @returns {boolean} Whether an app reads the plugin's item whole (APPS list: the Calendar's
     *   events), so a read of it brings its first plugin-values.js LIST_MOST entries.
     */
    function readsWhole(uuid, category, item) {
        var app = appOfPlugin(uuid);
        return Boolean(app && app.list) && app.items.indexOf(category + '/' + item) !== -1;
    }

    /**
     * What a slot reads (status-lines.js wantedPluginValues): a read for each of its values, its
     * source (plugin-value-slots.js sourceOfValue) and how often (everyFor); for an app that reads
     * its item's whole list, that list alone (listSourceOf).
     * @param {?Object} settings Settings.
     * @param {string} slotKey The slot's settings key.
     * @param {Object} slot What it shows (slotOf).
     * @returns {Array<{slotKey: string, source: ?Object, every: *}>} One for each value, in their
     *   order: a null source for one that reads nothing (drawnOf takes its reading as none).
     */
    function readsOf(settings, slotKey, slot) {
        var app = appOf(slot.app);
        if (app && app.list) { return [{ slotKey: slotKey, source: listSourceOf(app), every: app.every }]; }
        return slot.values.map(function (value) {
            var source = pluginSlots.sourceOfValue(value);
            return { slotKey: slotKey, source: source, every: source ? everyFor(settings, slot, value) : undefined };
        });
    }

    /**
     * What a slot draws of what it reads, which the bake sends (plugin-value-text.js bakeSlot): the
     * slot, and the reading each of its values shows; what its app draws of them, for an app that
     * draws its own (APPS draw: the Next event's event, picked by the time).
     * @param {Object} slot What the slot shows (slotOf).
     * @param {Array<?Object>} readings What each of its reads (readsOf) shows now (plugin-values.js
     *   shownFrom), null for none.
     * @param {?Object} settings Settings.
     * @param {number} nowMs The instant it is drawn at, in epoch ms.
     * @returns {{slot: Object, readings: Array<?Object>}}
     */
    function drawnOf(slot, readings, settings, nowMs) {
        var app = appOf(slot.app);
        return app && app.draw ? app.draw(slot, readings, settings, nowMs) : { slot: slot, readings: readings };
    }

    var api = {
        STOCKS: STOCKS,
        APPS: APPS,
        FIRST: FIRST,
        appOf: appOf,
        codes: codes,
        pluginIn: pluginIn,
        ownsValue: ownsValue,
        pluginOfSlot: pluginOfSlot,
        fits: fits,
        showOf: showOf,
        startChoice: startChoice,
        build: build,
        placeOf: placeOf,
        takesDecimals: takesDecimals,
        decimalsOf: decimalsOf,
        choiceOf: choiceOf,
        leadOf: leadOf,
        showsIn: showsIn,
        choiceIn: choiceIn,
        startOf: startOf,
        slotOf: slotOf,
        needsStart: needsStart,
        appOfPlugin: appOfPlugin,
        ownSlotOf: ownSlotOf,
        everyDefault: everyDefault,
        fixedEvery: fixedEvery,
        everyFor: everyFor,
        listSourceOf: listSourceOf,
        readsWhole: readsWhole,
        readsOf: readsOf,
        drawnOf: drawnOf
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.AppSlots = api;
    }
})();
