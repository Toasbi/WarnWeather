// src/pkjs/telemetry/application/telemetry-settings.js — ES5, watch runtime (PKJS) + Node tests. The settings
// snapshot telemetry reports: buildSettingsSnapshot, the allowlist of settings fields the
// batch header carries, and the helpers that resolve them. telemetry.js (the queue, the
// batch and the POST) takes the snapshot from here and re-exports it.
//
// LOCKSTEP: every field buildSettingsSnapshot emits is a field of the Deno .strip()
// schema in supabase/functions/telemetry-ingest/handler.ts, and vice versa. A field
// missing there is silently dropped; a type mismatch fails safeParse and 400s the whole
// batch. test/telemetry/adapter/telemetry.test.js holds the two key sets and their types equal. Deploy the
// ingest BEFORE the app that sends a new field ships. Removing a field is safe in either
// order: the strip step drops what older apps still send, and every field is optional.
//
// From 3.5.0, a feature's own settings go out only while a bar the watch is sent shows the
// feature (status-lines.js sendsItem, sendsOnDemandItem and wantedPluginValues; shownCountdowns
// below), so an install that doesn't use it sends none of them and the header stays small. A
// field of its own says whether the feature is used (pluginValue, countdowns, the status slots'
// fields, the onDemand code). Whether the Pebble app runs plugins is not known here, so a Plugin
// value or a countdown reports while a bar shows it, even where the Pebble app runs none. The
// fields from before 3.5.0 report whether shown or not, as they always have, so the series the
// dashboard already draws keep their meaning.
//
// One field is no setting: warnings, how many warnings of each kind the settings page would list
// now (warningsCode), from the list the caller hands over (telemetry.js, from warnings-store.js
// listNow). Kinds and counts only.
//
// A field earns its place by telling watches apart. Settings that read the same on every
// 2.6 watch were dropped (the UV and temperature pairs' presentation, the AQI slot's
// mode, the wind slot's direction, three Show unit toggles, the six Draw from / Bars
// from picks, the settings page's own theme), and so was provider: every event already
// carries the weather provider it fetched from.

// unitEnabled — a Show unit toggle, read like the bake prints the slot.
var slotText = require('../../status-bars/domain/slot-text.js');
var batteryDays = require('../../status-bars/domain/battery-days.js');
// wantedPluginValues: the values the Plugin value slots shown read.
var statusLines = require('../../status-bars/domain/status-lines.js');
// SUN_SHOWS: the Shows a Sunrise/sunset slot can hold, in its row's order.
var catalog = require('../../status-bars/domain/status-line-catalog.js');
// LOOKS, lookOf, drawsIcon, ICON_FORMS, iconName: the Looks those slots take and the icons they
// draw.
var pluginValues = require('../../status-bars/domain/plugin-values.js');
// sourceOfValue, pluginOf: the values those slots read, and the plugins they read them from.
var pluginValueSlots = require('../../status-bars/domain/plugin-value-slots.js');
// FORMATS: the format codes a value keeps.
var valueFormat = require('../../status-bars/domain/value-format.js');
var platforms = require('../../config-ui/lib/platform.js');
var color = require('../../lib/color.js');
// renderContextFor / graphColorKey / graphColorIsDefault — the module that resolves the
// graph colours for the WIRE, so this snapshot reports what the watch actually paints
// instead of a second opinion about it.
var lineStyle = require('../../forecast-graphs/domain/line-style.js');
var viewCycle = require('../../layout/domain/view-cycle.js');
// Daily summary's screens as the watch draws them (ADR 0015).
var dailySummary = require('../../layout/domain/daily-summary.js');
// enabledAlerts, rainAlert and warnLookFor — the bake's and the packer's own reading
// of the weather alerts and the warn looks, so the report and the watch cannot
// disagree on what is on or how it looks.
var statusThresholds = require('../../alerts/domain/status-thresholds.js');
// telemetryCode — where each On demand item is ticked, read like the bake reads it.
var onDemand = require('../../status-bars/domain/on-demand.js');
// showOf — a graph line's Show choice, read like the bake reads it.
var lineAlert = require('../../alerts/domain/line-alert.js');
// The forecast's time span option this watch draws (12/24/48 on emery, 24 elsewhere).
var forecastSpan = require('../../weather/domain/forecast-span.js');
// The forecast's left axis options (emery only), read as the wire reads them.
var forecastAxis = require('../../forecast-graphs/domain/forecast-axis.js');
// Graph styles (emery): how many exist, and the length of each one a screen shows.
var graphStyles = require('../../forecast-graphs/domain/graph-styles.js');
// A screen's graph display (emery, docs/adr/0017): what its forecast graph shows, as the watch
// reads it.
var graphDisplay = require('../../forecast-graphs/domain/graph-display.js');
// SLOT_KEYS / parseSlot — the Weather tab's saved places, read like the tab reads them.
var weatherTabModel = require('../../weather/domain/weather-tab-model.js');
// The reading picks (Setup › Data sources): their setting keys and stored values.
var sourcePlan = require('../../weather/domain/source-plan.js');
// Open-Meteo's weather model, while it is the Provider (openMeteoModel below).
var openMeteoModels = require('../../weather/domain/open-meteo-models.js');
// countdownsOf / wanted — the countdown alerts the user keeps, and those the phone reads and
// sends (on, with a slot ticked), read as the phone reads them; SECONDS — Show seconds' values.
var countdownSettings = require('../../alerts/domain/countdown-settings.js');
// OWN_CALENDAR and CHECKS — the Pebble app's own calendar, the one kind reported, and Check
// when's modes.
var countdownPlugins = require('../../alerts/domain/countdown-plugins.js');
// FLICKS — After a flick's values, in its row's order (docs/adr/0012-big-alerts-answer-a-flick.md).
var countdownWire = require('../../alerts/domain/countdown-wire.js');

// The format codes a Plugin value keeps but Auto (''), each once, in value-format.js FORMATS'
// order (a time's 'd' and a day's are one code): this app's own choices.
var PLUGIN_VALUE_FORMATS = Object.keys(valueFormat.FORMATS).reduce(function (codes, shape) {
    return codes.concat(valueFormat.FORMATS[shape].filter(function (code) {
        return code !== '' && codes.indexOf(code) === -1;
    }));
}, []);

// Show seconds' values but Never, in the row's order (countdown-settings.js SECONDS): the ones
// that count in seconds, this app's own words.
var COUNTDOWN_SECONDS = Object.keys(countdownSettings.SECONDS).map(function (code) {
    return countdownSettings.SECONDS[code];
}).filter(function (seconds) {
    return seconds !== 'never';
});

// The Show unit toggles worth a field (status-line-catalog.js UNIT_TOGGLES has four more:
// pressure, rain countdown and dew point read the same on every 2.6 watch, and Today's high and
// low's is the Pebble Time 2's alone).
var REPORTED_UNIT_TOGGLES = ['windSlotUnit', 'gustSlotUnit', 'tempSlotUnit'];

// radarProvider while Setup's Rain radar is Off: the value apps before 1.10 stored for an
// Off radar, so the one field reads Off the same way on every version that reported it.
var RADAR_OFF = 'disabled';

var DAY_MS = 24 * 60 * 60 * 1000;
// The settings page stamps weatherTabSeenAt with its Date.now() (epoch ms,
// page/weather/weather-tab/weather-tab.js) whenever it draws the Weather tab's graphs. The stamp shipped
// with app 1.23.0 (2026-09), so an older time is no stamp of that page's: a phone clock
// that was wrong when the page stamped, or a value in another unit.
var WEATHER_TAB_STAMP_FLOOR_MS = Date.UTC(2026, 8, 1);

/**
 * Parse a value as a base-10 integer for telemetry, omitting invalid input.
 *
 * @param {*} value Raw setting value (Clay selects arrive as strings).
 * @returns {number|undefined} Parsed integer or undefined when not parseable.
 */
function toIntOrUndefined(value) {
    var parsed = parseInt(value, 10);
    return isFinite(parsed) ? parsed : undefined;
}

/**
 * Read a boolean setting that ships ON (backlightDim), reporting the shipped state when
 * the key is absent: `Boolean(undefined)` would read as a deliberate "off" — a whole
 * fleet of installs looking like they turned it off. seedDefaults backfills the key at
 * boot, so the absent case should never reach here; this keeps the column honest if it
 * ever does.
 *
 * @param {*} value Raw setting value.
 * @returns {boolean} The stored boolean, or true when the setting is absent.
 */
function boolDefaultOn(value) {
    return value === undefined || value === null ? true : Boolean(value);
}

/**
 * Format one graph colour for telemetry: the user's pick as '#RRGGBB', or the literal
 * 'default' while the colour is still the built-in.
 *
 * Every key now holds a CONCRETE colour (seedDefaults backfills the built-in), so there is
 * no '' sentinel left to mean "untouched" — and mining these for better defaults needs
 * exactly that distinction. The judgement is line-style.graphColorIsPicked's, not a hex
 * comparison here: it is the same predicate the wire's night-fill flag uses, so telemetry
 * cannot call a value chosen that the wire is still resolving for the user. Two colours
 * read as untouched despite holding a concrete value: gust's dark line, where EITHER
 * built-in (White, LightGray) counts because the painted one follows rainBarColor, and a
 * metric's night tint while it is still the fill colour the settings page carried into it.
 *
 * A STRING either way: the ingest schema types these z.string(), and a number or a null
 * against a z.number() would fail safeParse and 400 the WHOLE event, taking the fetch
 * outcome with it, with no retry. '#RRGGBB' rather than an int because a query reads these
 * through ->> as they are; the int-encoded colorTime family needs a to_hex() in the query
 * and has no 'default' sentinel, so an untouched one cannot be told from a picked one.
 *
 * @param {Object} settings Clay settings blob (the gc* keys, plus rainBarColor for gust).
 * @param {string} scope A metric id (line-style's GRAPH_METRICS), 'night' for the band or 'temp'
 *   for the temperature's line.
 * @param {string} role 'Line'|'Fill'|'Night' for a metric; 'Hatch'|'Boundary' for 'night';
 *   'Line'|'Cold'|'Hot' for 'temp'.
 * @param {string} suffix Polarity to read, 'Dark' or 'Light' (renderContextFor's `suffix`).
 * @returns {string} '#RRGGBB' for a colour moved off the built-in, else 'default'.
 */
function graphColorReport(settings, scope, role, suffix) {
    // graphColorIsPicked answers FALSE for an absent or unparseable value as well as for
    // one still equal to the built-in, so the other arm always has a real int to format.
    if (!lineStyle.graphColorIsPicked(settings, scope, role, suffix)) {
        return 'default';
    }
    return color.intToHex(
        lineStyle.colorPick(settings[lineStyle.graphColorKey(scope, role, suffix)]));
}

/**
 * The metric alerts, two letters per alert in the bake's order (status-thresholds
 * ALERT_KINDS: gust, uv, aqi, pollen, wind). The first is its look: o not placed on
 * any bar, i icon, v icon + value — upper case while its Days is "Today + tomorrow".
 * The second is the tomorrow mark in effect, the initial of its ALERT_NEXT_DAY_MARKS
 * key (r », g >, p +, s *, n none), while the alert looks ahead, else '-' (an alert
 * that is not placed or judges today only reads no mark — the "value in effect"
 * rule). So 'VrVrVro-Vr' is an untouched install (gust, UV, AQI and wind placed on the
 * Watch Status Bar, looking ahead with the »; pollen off), and 'o-Vro-o-i-' UV
 * printing its value and looking ahead, wind as an icon on today only. Placement is
 * read for THIS watch (env): a known aplite has no On demand, so nothing is placed
 * there. Everything is read off the alert bake's own list (enabledAlerts), so the
 * report and the watch cannot disagree. Ten characters, never lists: the ingest
 * copies the settings header into every row a batch writes, and this one code
 * replaced two comma lists (alertKinds, alertValueKinds) that cost about 60 B more
 * per row at their heaviest. The mark initials are pinned unique in
 * test/telemetry/adapter/telemetry.test.js.
 * @param {Object} safe Settings blob (never null).
 * @param {Object} env Platform env (config-ui computeEnv).
 * @returns {string} e.g. 'VrVrVro-Vr' on an untouched install.
 */
function alertsReport(safe, env) {
    var kinds = statusThresholds.ALERT_KINDS;
    var on = {};
    var enabled = statusThresholds.enabledAlerts(safe, env);
    for (var e = 0; e < enabled.length; e++) { on[enabled[e].code] = enabled[e]; }
    var out = '';
    for (var i = 0; i < kinds.length; i++) {
        var entry = on[kinds[i].code];
        if (!entry) {
            out += 'o-';
            continue;
        }
        var look = entry.showValue ? 'v' : 'i';
        out += entry.days === 'tomorrow' ? look.toUpperCase() + entry.mark.charAt(0) : look + '-';
    }
    return out;
}

/**
 * Each paired threshold kind's warn look, one letter per kind in the wire order
 * (status-thresholds KINDS: aqi, pollen, wind, gust, steps, sleep, distance, uv) —
 * n none, o outline, f fill. RESOLVED, the platform default included
 * (warnLookFor), so it reports the box the watch draws: 'ffffooof' is an untouched
 * colour watch, 'oooooooo' an untouched B&W one. Eight characters, not a list, for
 * alertsReport's reason; WARN_LOOKS' initials are pinned unique the same way.
 * @param {Object} safe Settings blob (never null).
 * @param {boolean} isColor Whether the watch has a colour display.
 * @returns {string} e.g. 'ffffooof'.
 */
function warnLooksReport(safe, isColor) {
    var out = '';
    var kinds = statusThresholds.KINDS;
    for (var i = 0; i < kinds.length; i++) {
        if (kinds[i].boldOnly) { continue; }
        out += statusThresholds.warnLookFor(safe, kinds[i].key, isColor).charAt(0);
    }
    return out;
}

/**
 * Whole days since the settings page last drew the Weather tab's graphs, from its
 * weatherTabSeenAt stamp (epoch ms; a Save brings it to the phone). Absent while there is
 * no sane stamp: never stamped (0 or absent), or not a past time since the stamp shipped.
 * @param {*} stamp Stored weatherTabSeenAt.
 * @param {number} nowMs Reference time (epoch ms).
 * @returns {number|undefined} Days, an integer >= 0; undefined without a sane stamp.
 */
function weatherTabSeenDays(stamp, nowMs) {
    // Number(), like weather-tab-cache.js tabInUse reads the same stamp.
    var seen = Number(stamp);
    if (!isFinite(seen) || seen < WEATHER_TAB_STAMP_FLOOR_MS || seen > nowMs) {
        return undefined;
    }
    return Math.floor((nowMs - seen) / DAY_MS);
}

/**
 * How many places the Weather tab has saved (savedLocation1..3), read like the tab reads
 * its slots: an empty or corrupt slot is no place. A count only, never a place itself.
 * @param {Object} safe Settings blob (never null).
 * @returns {number} 0..3.
 */
function weatherTabPlaces(safe) {
    var keys = weatherTabModel.SLOT_KEYS;
    var count = 0;
    for (var i = 0; i < keys.length; i++) {
        if (weatherTabModel.parseSlot(safe[keys[i]])) { count += 1; }
    }
    return count;
}

// The letter of each kind of warning in the warnings field (warningsCode), in the order of the
// kinds in notices/domain/warning-texts.js KINDS. Never changed or reused, since the dashboard reads
// them: a new kind takes a letter of its own.
var WARNING_LETTERS = [
    ['location', 'l'], ['coverage', 'c'], ['noAnswer', 'n'], ['rateLimit', 'r'], ['auth', 'a'],
    ['keyMissing', 'k'], ['keyRejected', 'j'], ['placeNotFound', 'p'], ['pluginsOff', 'o'],
    ['pluginGone', 'g'], ['itemGone', 'i'], ['pluginRefused', 'f'], ['countdownGone', 'd'],
    ['countdownPermission', 'w'], ['notifications', 's']
];

/**
 * The warnings field: how many warnings of each kind the settings page lists now, the hidden ones
 * aside. Each kind with one is its letter (WARNING_LETTERS), in their order, followed by how many
 * where that is more than one: 'lg3' is a location warning and three of a plugin gone. Kinds and
 * counts only, never a warning's slot, plugin, entry, key or place. At most one character a
 * warning, so never longer than the page's list (warnings.js MAX_SHOWN).
 * @param {*} list The warnings the page would list now (warnings-store.js listNow), each with its
 *   kind and, where the user hid it, hidden; null where the phone can't tell them.
 * @returns {(string|undefined)} '' for none; undefined without a list.
 */
function warningsCode(list) {
    var counts = {};
    if (!Array.isArray(list)) { return undefined; }
    list.forEach(function (warning) {
        if (warning && typeof warning.kind === 'string' && warning.hidden !== true) {
            counts[warning.kind] = (Object.prototype.hasOwnProperty.call(counts, warning.kind)
                ? counts[warning.kind] : 0) + 1;
        }
    });
    return WARNING_LETTERS.map(function (pair) {
        var count = Object.prototype.hasOwnProperty.call(counts, pair[0]) ? counts[pair[0]] : 0;
        return count === 0 ? '' : pair[1] + (count > 1 ? String(count) : '');
    }).join('');
}

// The most a batch's settings header may weigh, as JSON.stringify measures it: the ingest's own
// MAX_SETTINGS_BYTES (supabase/functions/telemetry-ingest/handler.ts). The ingest writes the header
// into every row of the batch, and answers a batch over it with a 413 that nothing retries, so the
// fetches the batch reports would be lost. 4096 until Daily summary's fields (4608 since): an ingest
// still on 4096 answers the heaviest headers with that 413, so handler.ts deploys first.
var MAX_SETTINGS_BYTES = 4608;

/**
 * Fit a snapshot under MAX_SETTINGS_BYTES. Past it, its text fields go, the longest first, until it
 * fits, and settingsTrimmed says some went: an install whose settings outgrow the cap still
 * reports its fetches. The heaviest realistic header fits whole
 * (test/telemetry/adapter/telemetry.test.js), so this is for what no test foresaw.
 * @param {Object} snapshot A settings snapshot (buildSettingsSnapshot). Changed in place: a field
 *   that goes is set to undefined, so its key stays.
 * @returns {Object} The same snapshot.
 */
function fitHeader(snapshot) {
    var texts;
    if (JSON.stringify(snapshot).length <= MAX_SETTINGS_BYTES) { return snapshot; }
    snapshot.settingsTrimmed = true;
    texts = Object.keys(snapshot).filter(function (key) { return typeof snapshot[key] === 'string'; })
        .sort(function (a, b) { return snapshot[b].length - snapshot[a].length || (a < b ? -1 : 1); });
    for (var i = 0; i < texts.length && JSON.stringify(snapshot).length > MAX_SETTINGS_BYTES; i++) {
        snapshot[texts[i]] = undefined;
    }
    return snapshot;
}

/**
 * A graph's length as telemetry reports it, categorical: forecast-span.js option (12 / 24 / 48,
 * 48 the long span whatever its label), or a days graph's 72 or 120 (3 days, 5 days: forecast-span.js
 * storedDays, on a known emery), which option reads as the 24 h its hour axis would draw.
 * @param {?Object} settings The settings a screen's forecast graph draws (graph-styles.js
 *     graphSettings: its style's at the screen's length).
 * @param {?Object} env platform.js computeEnv() result.
 * @returns {number} 12, 24, 48, 72 or 120
 */
function spanOption(settings, env) {
    var days = forecastSpan.storedDays(settings, env);
    return days ? days * 24 : forecastSpan.option(settings, env);
}

// Grid line values' choices as the grid field counts them (gridCode): 1 + the index.
var GRID_CODES = ['auto', 'left', 'right', 'both', 'off'];

/**
 * Grid lines as telemetry reports them, as chosen (forecast-axis.js readers): 0 while they are
 * off, else 1 + the Grid line values choice's index in GRID_CODES: 1 Auto, 2 Left, 3 Right,
 * 4 Both, 5 Off.
 * @param {Object} settings Clay settings.
 * @returns {number} 0 to 5
 */
function gridCode(settings) {
    return forecastAxis.gridLines(settings) ? 1 + GRID_CODES.indexOf(forecastAxis.gridChoice(settings)) : 0;
}

/**
 * What a screen's forecast graph shows (docs/adr/0017: its own High and low, Grid lines, Grid line
 * values and Day / night shading, else its graph's), as chosen, in one number: High and low (1 On
 * axis, 2 On graph, 3 Off: forecast-axis.js NUMBERS) times 100, plus the grid (gridCode: 0 off,
 * else 1 + Grid line values' choice) times 10, plus 1 with Day / night shading (graph-display.js
 * drawn, as the watch reads it). A stored On axis on a days graph reports On axis, as chosen.
 * @param {Object} settings The settings a screen's forecast graph draws (graph-styles.js
 *     viewGraphs: its graph's, the screen's own display over them).
 * @returns {number} 100 to 351
 */
function displayCode(settings) {
    var shown = graphDisplay.drawn(settings);
    return (1 + forecastAxis.NUMBERS.indexOf(shown[forecastAxis.KEYS.numbers])) * 100 + gridCode(settings) * 10
        + (shown.dayNightShading ? 1 : 0);
}

/**
 * The reading picks as telemetry reports them: 'reading:provider' for each reading set to
 * a provider of its own, comma separated in the readings' order.
 * @param {Object} settings Clay settings.
 * @returns {string} '' with none.
 */
function weatherSourcesOf(settings) {
    var picks = sourcePlan.choicesOf(settings);
    return Object.keys(picks).map(function (id) { return id + ':' + picks[id]; }).join(',');
}

/**
 * @param {string[]} choices A row's choices, in its order.
 * @param {string[]} taken The choices slots take.
 * @returns {string} Those taken, each once, in the row's order, joined by commas ('' for none):
 *   this app's own choices, never a text of the user's.
 */
function takenInOrder(choices, taken) {
    return choices.filter(function (name) { return taken.indexOf(name) !== -1; }).join(',');
}

/**
 * @param {Object} settings Settings.
 * @param {Array<{slotKey: string}>} reads The values the slots that hold values read
 *   (status-lines.js wantedPluginValues).
 * @returns {Array<{pick: Object}>} Each Plugin value slot that reads one, once, with its Look, icon
 *   and slot text (plugin-value-slots.js slotOf), in the reads' order. Not an app slot's
 *   (app-slots.js), whose slot code says it is used.
 */
function readingSlots(settings, reads) {
    var keys = [];
    reads.forEach(function (read) {
        if (settings[read.slotKey] === 'pluginValue' && keys.indexOf(read.slotKey) === -1) { keys.push(read.slotKey); }
    });
    return keys.map(function (slotKey) { return { pick: pluginValueSlots.slotOf(settings, slotKey) }; });
}

/**
 * @param {{text: string, look: *}} slot A Plugin value slot (plugin-value-slots.js slotOf).
 * @returns {boolean} Whether it prints words of the user's: its Look prints its slot text
 *   (plugin-values.js printsText), which holds more than blanks between its values.
 */
function hasOwnWords(slot) {
    return pluginValues.printsText(slot) && pluginValueSlots.piecesOf(slot.text).some(function (piece) {
        return typeof piece.words === 'string' && piece.words.trim() !== '';
    });
}

/**
 * The Looks Plugin value slots take (each slot's Look row: plugin-values.js lookOf).
 * @param {Array<{pick: Object}>} slots The slots (readingSlots).
 * @returns {string} takenInOrder's.
 */
function pluginValueLooks(slots) {
    return takenInOrder(pluginValues.LOOKS, slots.map(function (slot) { return pluginValues.lookOf(slot.pick); }));
}

/**
 * The icons Plugin value slots draw (each slot's Icon row: plugin-values.js iconName), in the
 * Looks with one: a slot in the Text look draws none.
 * @param {Array<{pick: Object}>} slots The slots (readingSlots).
 * @returns {string} takenInOrder's.
 */
function pluginValueIcons(slots) {
    var drawn = slots.filter(function (slot) { return pluginValues.drawsIcon(slot.pick); });
    return takenInOrder(Object.keys(pluginValues.ICON_FORMS),
        drawn.map(function (slot) { return pluginValues.iconName(slot.pick); }));
}

/**
 * The values Plugin value slots read: each well-formed one with a source, as the bake reads them
 * (status-lines.js readsOfSlot).
 * @param {Array<{pick: Object}>} slots The slots (readingSlots).
 * @returns {Array<Object>} Their values (plugin-value-slots.js SlotValue), in the slots' order.
 */
function readValues(slots) {
    return slots.reduce(function (values, slot) {
        return values.concat(slot.pick.values.filter(function (value) {
            return Boolean(pluginValueSlots.sourceOfValue(value));
        }));
    }, []);
}

/**
 * @param {Array<Object>} values Values the slots read (readValues).
 * @returns {number} How many plugins they are read from (plugin-value-slots.js pluginOf): the
 *   user's complications all from one, the Complications entry, as its Updates row counts them.
 */
function pluginCount(values) {
    var plugins = [];
    values.forEach(function (value) {
        var plugin = pluginValueSlots.pluginOf(value).toLowerCase();
        if (plugins.indexOf(plugin) === -1) { plugins.push(plugin); }
    });
    return plugins.length;
}

/**
 * The countdown alerts the watch is sent, on a watch that shows them: each the user keeps that is
 * on with a slot ticked (countdown-settings.js wanted), as the phone reads them
 * (countdown-source.js wanted). The settings alone, whatever the Pebble app can read.
 * @param {Object} settings Settings.
 * @param {{countdowns: boolean}} env What the watch can show (platform.js computeEnv).
 * @returns {?Array<Object>} The countdowns (countdown-settings.js Countdown), in the Alerts tab's
 *   order; null on a watch that shows none.
 */
function shownCountdowns(settings, env) {
    return env.countdowns ? countdownSettings.countdownsOf(settings).filter(countdownSettings.wanted) : null;
}

/**
 * @param {Object} countdown A countdown.
 * @returns {boolean} Whether it is the Calendar countdown: the Pebble app's own calendar, which
 *   names no other app.
 */
function isOwnCalendar(countdown) {
    return countdown.kind.plugin === countdownPlugins.OWN_CALENDAR;
}

/**
 * The Looks the countdowns take (each text card's Look row: plugin-values.js lookOf).
 * @param {Array<Object>} countdowns The countdowns (shownCountdowns).
 * @returns {string} takenInOrder's.
 */
function countdownLooks(countdowns) {
    return takenInOrder(pluginValues.LOOKS, countdowns.map(function (countdown) {
        return pluginValues.lookOf(countdown.text);
    }));
}

/**
 * The Show seconds the countdowns count in seconds with (COUNTDOWN_SECONDS: all but Never).
 * @param {Array<Object>} countdowns The countdowns (shownCountdowns).
 * @returns {string} takenInOrder's.
 */
function countdownSeconds(countdowns) {
    return takenInOrder(COUNTDOWN_SECONDS, countdowns.map(function (countdown) { return countdown.seconds; }));
}

/**
 * The After a flick the countdowns that are big alerts take, each once, as the watch gets it
 * (countdown-settings.js flickOf): Keep for Icon on a card that draws no icon.
 * @param {Array<Object>} countdowns The countdowns (shownCountdowns).
 * @returns {(string|undefined)} takenInOrder's; undefined while none is a big alert.
 */
function countdownFlicks(countdowns) {
    var flicks = countdowns.map(function (countdown) { return countdownSettings.flickOf(countdown); })
        .filter(function (flick) { return flick !== null; });
    return flicks.length ? takenInOrder(Object.keys(countdownWire.FLICKS), flicks) : undefined;
}

/**
 * The Check when the countdowns that have one take (countdown-plugins.js CHECKS): not the
 * timers', which always check by themselves, nor the Calendar's, which the Pebble app pushes.
 * @param {Array<Object>} countdowns The countdowns (shownCountdowns).
 * @returns {string} takenInOrder's.
 */
function countdownChecks(countdowns) {
    return takenInOrder(countdownPlugins.CHECKS, countdowns.filter(function (countdown) {
        return countdown.kind.updates;
    }).map(function (countdown) { return countdown.check; }));
}

/**
 * Build a compact, allowlisted settings snapshot for telemetry.
 *
 * @param {Object} settings Clay settings object.
 * @param {Object} [watchInfo] Pebble.getActiveWatchInfo() result — only its platform is
 *   read: what the watch can show, and the graph colours resolved the way the renderer
 *   does (line-style.renderContextFor: the theme fold and the colour-display check).
 *   Absent = an unknown watch, which answers like basalt: colour, no LED.
 * @param {number} nowMs Reference time for the Weather tab's seen age (the caller's clock).
 * @param {?Array<Object>} [warnings] The warnings the settings page would list now
 *   (warnings-store.js listNow), which the warnings field counts by kind; absent where the phone
 *   can't tell them, and the field with it.
 * @returns {Object} Telemetry-safe settings snapshot.
 */
function buildSettingsSnapshot(settings, watchInfo, nowMs, warnings) {
    var safe = settings || {};
    var now = nowMs;
    // What this watch can show (the config page's own facts): no On demand on aplite.
    // An unknown watch (watchInfo absent) answers like basalt: colour, no LED.
    var env = platforms.computeEnv(watchInfo);
    var cx = lineStyle.renderContextFor(safe, env);
    // What only a known aplite reads: its fixed quiet-time and low-battery indicators
    // (every other watch has On demand, the onDemand code below) and its one-screen Layout
    // radio (every other watch keeps its screens as a custom layout, the customView fields
    // below). Elsewhere these three are leftovers, or a constant 'custom'.
    var isAplite = env.platform === 'aplite';
    // The Plugin value slots a bar the watch is sent shows with a value read
    // (status-lines.js wantedPluginValues), on every watch but aplite, which has no such slot.
    var pluginSlots = isAplite ? null : readingSlots(safe, statusLines.wantedPluginValues(safe, watchInfo));
    // 3.5.0's features report their own settings only while a bar the watch is sent shows them
    // (the LOCKSTEP header).
    var pluginShown = Boolean(pluginSlots && pluginSlots.length);
    var pluginRead = pluginShown ? readValues(pluginSlots) : null;
    // The countdown alerts the watch is sent, on a watch that shows them (platform.js
    // isCountdownPlatform: emery for now); null on every other.
    var countdowns = shownCountdowns(safe, env);
    var countdownsShown = Boolean(countdowns && countdowns.length);
    // The rain alert's After a flick, while a bar the watch is sent shows the rain alert in its
    // Text look, the one that answers a flick, on a watch whose big alerts answer one (platform.js
    // env.alertFlick: emery).
    var rainAlert = statusThresholds.rainAlert(safe);
    var rainFlick = env.alertFlick && rainAlert.flick !== null && statusLines.sendsOnDemandItem(safe, env, 'rain')
        ? rainAlert.flick : undefined;
    // The After a flick of the countdowns that are big alerts, on a watch whose big alerts answer a
    // flick; undefined while none is one.
    var countdownFlick = countdownsShown && env.alertFlick ? countdownFlicks(countdowns) : undefined;
    // Double flick to dismiss off (status-thresholds.js flickDismisses) while the watch is sent a big
    // alert, the one time the switch changes something: one of the two After a flick fields is there.
    var dismissOff = (rainFlick !== undefined || countdownFlick !== undefined)
        && !statusThresholds.flickDismisses(safe);
    // The On demand items' code (undefined on a watch without On demand), which the
    // settings that only On demand reads follow.
    var onDemandCode = onDemand.telemetryCode(safe, env);
    var moonItem = statusLines.sendsOnDemandItem(safe, env, 'moon') ? onDemand.moonItem(safe) : null;
    var moonSlotShown = statusLines.sendsItem(safe, env, 'moon');
    // The Sunrise/sunset slots the watch is sent, each with its own Shows; aplite has no Shows.
    var sunSlots = isAplite ? [] : statusLines.sentSlotsShowing(safe, env, 'sun');
    // Custom-layout usage: the three packed CLAY_VIEW values fully describe what a
    // custom user built (elements, seats, order, clock/strip omissions) in 3 ints.
    // null (-> absent fields) unless custom is active, so preset rows stay unchanged.
    var customCycle = safe.layoutPreset === 'custom' ? viewCycle.buildCustomCycle(safe) : null;
    var customPacked = customCycle ? customCycle.map(viewCycle.packSpec) : null;
    // The v2 fields (sizes, top-graph kind, Position) ride their own ADDITIVE fields
    // (packExt, 0..0x7FFF) rather than widening customView*: an ingest that predates
    // them strips unknown keys, but a known field failing validation 400s the batch.
    // The graph styles in the watch's slots (graph-styles.js wireCycle), as the watch is sent them.
    var customExt = customCycle
        ? graphStyles.wireCycle(safe, env, customCycle).map(function (v) { return viewCycle.packExt(v); })
        : null;
    // Daily summary (ADR 0015) on each screen as the watch draws it (daily-summary.js
    // telemetryCodes), while a screen shows it: only a known emery's custom screens do.
    var dailyCodes = dailySummary.shown(safe, env) ? dailySummary.telemetryCodes(safe, env) : null;
    // --- the Nighttime card's gates, resolved once for the fields below ---------
    // Dim backlight is HARDWARE-gated, not only setting-gated: the red tint is
    // light_set_color_rgb888() and emery is the only watch with the LED
    // (config-ui/lib/platform.js, the platform->capability SoT). The toggle ships ON,
    // so an ungated Boolean() would report a fleet of basalt watches "using" a
    // feature their hardware cannot perform. Same convention as the graph colours on
    // a B&W watch: no capability, no fields. An unknown watch answers false, the safe
    // direction.
    var hasColorBacklight = env.colorBacklight;
    var dimOn = Boolean(hasColorBacklight && boolDefaultOn(safe.backlightDim));
    // The left axis options' watch (forecast-axis.js isEmery: a KNOWN emery), which is
    // also the one watch with Larger graph fonts.
    var isEmery = forecastAxis.isEmery(env);
    // Each screen's Forecast length as its forecast graph draws it (docs/adr/0016: the screen's own,
    // else its graph style's stored one; graph-styles.js viewGraphs), on the one watch that offers a
    // length (env.forecastSpan: emery); null elsewhere.
    var screenGraphs = env.forecastSpan ? graphStyles.viewGraphs(safe, env) : null;
    /**
     * Screen i's Forecast length option (spanOption), 0 for a screen without the forecast graph.
     * @param {number} i View slot.
     * @returns {(number|undefined)} 12 / 24 / 48 / 72 / 120, 0, or undefined off emery
     */
    function screenLength(i) {
        if (!screenGraphs) { return undefined; }
        return screenGraphs[i] ? spanOption(screenGraphs[i], env) : 0;
    }
    // Each screen's graph display (docs/adr/0017), on the one watch whose screens have one of their
    // own (env.graphStyles: emery), off the same settings; null elsewhere.
    var displayGraphs = env.graphStyles ? (screenGraphs || graphStyles.viewGraphs(safe, env)) : null;
    /**
     * Screen i's graph display (displayCode), 0 for a screen without the forecast graph.
     * @param {number} i View slot.
     * @returns {(number|undefined)} 100 to 351, 0, or undefined off emery
     */
    function screenDisplay(i) {
        if (!displayGraphs) { return undefined; }
        return displayGraphs[i] ? displayCode(displayGraphs[i]) : 0;
    }
    var snapshot = {
        temperatureUnits: safe.temperatureUnits,
        tempSlotDisplay: safe.tempSlotDisplay,
        // The Units tab's feels-like formula ('provider' | 'steadman'), raw like
        // tempSlotDisplay: an absent key reads as the default ('provider').
        feelsFormula: safe.feelsFormula,
        // The UV, wind and gust slots' display mode ('current' | 'max' | 'both'), raw
        // like tempSlotDisplay. The two-value slots' presentation (separator, spacing,
        // order, next-day mark) is not reported; the custom separator text never would
        // be: it is free text a user typed.
        uvSlotDisplay: safe.uvSlotDisplay,
        windSlotDisplay: safe.windSlotDisplay,
        gustSlotDisplay: safe.gustSlotDisplay,
        // The date slot's two format picks (edit sheet), raw like tempSlotDisplay.
        // dateSlotFullFormat is wizard-seeded per country ('slash' for US installs,
        // 'auto' elsewhere), so a present value does NOT mean the user opened the
        // sheet — and a stored 'auto' is indistinguishable from untouched. Only
        // dateSlotMonthFormat stays absent until the sheet is first saved.
        dateSlotMonthFormat: safe.dateSlotMonthFormat,
        dateSlotFullFormat: safe.dateSlotFullFormat,
        aqiScale: safe.aqiScale,
        aqiSource: safe.aqiSource,
        // The reading picks, the readings set to a provider of their own, in the table's
        // order ('uv:openmeteo,wind:dwd'); '' with none.
        weatherSources: weatherSourcesOf(safe),
        // Open-Meteo's weather model (Setup › Data sources › Weather › Model), the one the fetch
        // answers with ('ecmwf_ifs025' for a stored id the table no longer holds); none while
        // another provider is the Provider, which every event names.
        openMeteoModel: safe.provider === openMeteoModels.PROVIDER ? openMeteoModels.modelOf(safe) : undefined,
        windUnits: safe.windUnits,
        distanceUnits: safe.distanceUnits,
        gustSlotDirection: Boolean(safe.gustSlotDirection),
        // Bold values (Watchface › Screens): every value the status bars and the alerts
        // print shows in bold, and the forecast graph's high and low (true), or only a value at
        // its warn or danger level (false, the default), read as the phone packs it
        // (status-thresholds.js boldAll, forecast-axis.js numbersBold). It took the place
        // of the two Bold rows the snapshot reported (the phone battery's and the weather
        // condition's), which the ingest still takes from older apps. Absent on aplite, which
        // bolds no value. Lockstep with handler.ts -- deploy it first.
        statusBoldAll: isAplite ? undefined : statusThresholds.boldAll(safe),
        // The one graph's Day / night shading. On emery each screen's (graphDisplay0..2 below,
        // docs/adr/0017), so the first graph's stored one says nothing there.
        dayNightShading: displayGraphs ? undefined : !!safe.dayNightShading,
        healthMode: safe.healthMode || 'off',
        fetchIntervalMin: toIntOrUndefined(safe.fetchIntervalMin),
        rainCountdownHorizon: toIntOrUndefined(safe.rainCountdownHorizon),
        // The weather alerts: each metric alert's look, Days and tomorrow mark (see
        // alertsReport), and the rain alert's look ('text' | 'icon' | 'minutes')
        // RESOLVED like the blob byte the watch reads, so an absent or unknown look
        // reports 'text'. Both are z.string() in the ingest schema, never an enum, so
        // a new alert kind or look cannot 400 an old ingest's batch.
        alerts: alertsReport(safe, env),
        rainAlertDisplay: rainAlert.look,
        // The warn box per paired kind (see warnLooksReport). The platform decides the
        // default, and an unknown watch reads as colour, as for the colours.
        warnLooks: warnLooksReport(safe, env.color),
        // The battery saver's window — the saver's OWN pair, as it has always been;
        // the Nighttime card groups it with two other features but shares no hours
        // with them. Present only while the saver is on ("value in effect"), so a
        // row's `settings_json ? 'sleepStartHour'` reads "battery saver on".
        sleepStartHour: safe.sleepNightEnabled ? toIntOrUndefined(safe.sleepStartHour) : undefined,
        sleepEndHour: safe.sleepNightEnabled ? toIntOrUndefined(safe.sleepEndHour) : undefined,
        // Dim backlight (emery only — see hasColorBacklight above). Sub-settings only
        // while it is on: the same "value in effect" rule, and the themeAuto block
        // below one card apart. Its hours are unconditional under the switch — there
        // is no mode to be in, so an "on" row always has a window to report.
        backlightDim: hasColorBacklight ? boolDefaultOn(safe.backlightDim) : undefined,
        backlightDimStartHour: dimOn ? toIntOrUndefined(safe.backlightDimStartHour) : undefined,
        backlightDimEndHour: dimOn ? toIntOrUndefined(safe.backlightDimEndHour) : undefined,
        // The LED colour, in its stored 'r,g,b' form rather than the '#RRGGBB' the
        // graph colours use: those are screen colours resolved through line-style for
        // the polarity the watch paints, with 'default' as a sentinel, and this is
        // three LED channel levels with neither. It is reported at all because the
        // shipped default (40,10,0) is a guess at "dim red", and what people dial in
        // is the only way to find out whether the guess was right.
        backlightDimColor: dimOn ? safe.backlightDimColor : undefined,
        // The automatic day/night theme switch. Sub-settings only while the
        // switch is on, and the manual hours only in manual mode — the
        // sleepStartHour "value in effect" rule, twice over.
        themeAuto: Boolean(safe.themeAuto),
        themeNight: safe.themeAuto ? safe.themeNight : undefined,
        themeAutoMode: safe.themeAuto ? (safe.themeAutoMode || 'sun') : undefined,
        themeAutoStartHour: (safe.themeAuto && safe.themeAutoMode === 'manual')
            ? toIntOrUndefined(safe.themeAutoStartHour) : undefined,
        themeAutoEndHour: (safe.themeAuto && safe.themeAutoMode === 'manual')
            ? toIntOrUndefined(safe.themeAutoEndHour) : undefined,
        axisTimeFormat: safe.axisTimeFormat,
        timeFont: safe.timeFont,
        timeLeadingZero: !!safe.timeLeadingZero,
        timeShowAmPm: !!safe.timeShowAmPm,
        weekStartDay: safe.weekStartDay,
        firstWeek: safe.firstWeek,
        // aplite only (isAplite above): its quiet-time icon and low-battery-only toggles.
        showQt: isAplite ? Boolean(safe.showQt) : undefined,
        batteryLowOnly: isAplite ? Boolean(safe.batteryLowOnly) : undefined,
        // On demand: 40 letters, the first ten items of each bar (top, forecast, radar, health)
        // in the On demand order — L/R ticked on a side of a bar that shows, l/r ticked on a bar
        // the layout leaves out, '-' not ticked. The dashboard reads the code only at that length.
        // Absent on a known aplite, which has no On demand: showQt and batteryLowOnly
        // above are what aplite reads, and only aplite reports them.
        onDemand: onDemandCode,
        // The items On demand gained after those ten, the Moon phase for now, each with its four
        // bars in the onDemand code's letters (on-demand.js telemetryMoreCode). Absent while none
        // of them is ticked, and where onDemand is. Lockstep with handler.ts -- deploy it first.
        onDemandMore: onDemand.telemetryMoreCode(safe, env),
        // The Rain alert dialog's "Replaces the slot" (true, the default, takes the place of
        // the slot on its side; false sits beside it), read like the thresholds blob packs it
        // (status-thresholds.js rainAlert). Absent where onDemand is: aplite has no On
        // demand. Lockstep with handler.ts -- deploy it first.
        rainReplacesSlot: onDemandCode === undefined ? undefined
            : rainAlert.replacesSlot,
        // The rain alert's After a flick ('keep' or 'icon', docs/adr/0012-big-alerts-answer-a-
        // flick.md), read like the Clay message packs it (status-thresholds.js rainAlert), while
        // a bar shows it in its Text look on emery (rainFlick above). Lockstep with handler.ts --
        // deploy it first.
        rainAlertFlick: rainFlick,
        // The On demand Moon phase item's Show ('always', 'full', 'new', 'both'), Days ('today',
        // 'tomorrow') and Tomorrow's mark (an on-demand.js NEXT_DAY_MARKS key), read as the bake
        // reads them (on-demand.js moonItem), while a bar the watch is sent shows the item
        // (status-lines.js sendsOnDemandItem); onDemandMore says where it is ticked. Absent where
        // onDemand is.
        // Lockstep with handler.ts -- deploy it first.
        moonItemShow: moonItem ? moonItem.show : undefined,
        moonItemDays: moonItem ? moonItem.days : undefined,
        moonItemNextDayMark: moonItem ? moonItem.mark : undefined,
        // The weather condition slot's Look ('both' icon and text, 'text', 'icon'; absent or
        // junk reads 'both'), on the watches that draw its glyph: aplite prints text whatever
        // is stored. Lockstep with handler.ts -- deploy it first.
        conditionSlotLook: isAplite ? undefined : slotText.conditionLook(safe),
        conditionSlotName: isAplite ? undefined : slotText.conditionName(safe),
        citySlotIcon: isAplite ? undefined : slotText.cityIcon(safe),
        // The Moon phase slot's Look ('both', 'text', 'icon'), what its text shows ('phase',
        // 'lit', 'full': the day of the next full moon) and the phase's Name ('short', 'full'),
        // read as the bake reads them (slot-text.js moonLook, moonShows, moonName), while a bar
        // the watch is sent shows the slot (moonSlotShown), which the status slots' fields name.
        // Absent on aplite, which has no such slot. Lockstep with handler.ts -- deploy it first.
        moonSlotLook: moonSlotShown ? slotText.moonLook(safe) : undefined,
        moonSlotShows: moonSlotShown ? slotText.moonShows(safe) : undefined,
        moonSlotName: moonSlotShown ? slotText.moonName(safe) : undefined,
        // The Shows the Sunrise/sunset slots take ('sun' the forecast's sunrise and sunset, the
        // default, 'twilight' the dawn and dusk, 'both' all four in turn), each once, in the row's
        // order, read as the bake reads each slot's (slot-text.js sunShows), while a bar the watch
        // is sent shows the slot. Absent on aplite, which has no Shows. Lockstep with handler.ts --
        // deploy it first.
        sunSlotShows: sunSlots.length ? takenInOrder(catalog.SUN_SHOWS, sunSlots.map(function (slotKey) {
            return slotText.sunShows(safe, slotKey, env);
        })) : undefined,
        // The watch battery's Look ('icon' the drawn battery, 'text', 'both' the battery and
        // its text) and what its text shows ('percent', 'days' left from another app's
        // estimate, 'both'). Absent on
        // aplite, which draws its one battery slot its own way. (The phone battery's Look
        // is each slot's own and not reported.) Lockstep with handler.ts -- deploy it first.
        batterySlotLook: isAplite ? undefined : slotText.batteryLook(safe),
        batterySlotDisplay: isAplite ? undefined : batteryDays.display(safe),
        // The Plugin value slots: whether a bar the watch is sent shows one with a source picked
        // (pluginSlots), how many do, their Looks, the icons they draw and whether one prints
        // words of the user's in its slot text (hasOwnWords). Then how many values they read
        // (pluginRead), from how many plugins (pluginCount) and the formats those keep but Auto
        // (PLUGIN_VALUE_FORMATS). The settings alone, as with the days left, whatever value was
        // read: counted too on a Pebble app that cannot read plugins, which draws no such slot.
        // Counts and this app's own codes only: never a plugin, a value, its path, an entry or a
        // name, which are another app's and never leave the phone, and never the words, which
        // are free text. Absent on aplite, which has no such slot, and all but pluginValue while
        // no slot shows one (pluginShown).
        // Lockstep with handler.ts -- deploy it first.
        pluginValue: pluginSlots ? pluginShown : undefined,
        pluginValueSlots: pluginShown ? pluginSlots.length : undefined,
        pluginValueLooks: pluginShown ? pluginValueLooks(pluginSlots) : undefined,
        pluginValueIcons: pluginShown ? pluginValueIcons(pluginSlots) : undefined,
        pluginValueLabel: pluginShown ? pluginSlots.some(function (slot) { return hasOwnWords(slot.pick); })
            : undefined,
        pluginValueValues: pluginRead ? pluginRead.length : undefined,
        pluginValuePlugins: pluginRead ? pluginCount(pluginRead) : undefined,
        pluginValueFormats: pluginRead
            ? takenInOrder(PLUGIN_VALUE_FORMATS, pluginRead.map(function (value) { return value.format; }))
            : undefined,
        // The countdown alerts the watch is sent (shownCountdowns: on, with a slot ticked): how
        // many, whether the Calendar countdown is one (the Pebble app's own calendar, the one kind
        // reported), and the Looks they take, the Show seconds they count in seconds with and the
        // Check when of those that have one, each once. The settings alone, as with the Plugin
        // value slots. Counts and this app's own codes only: never another kind, since which apps
        // a user has is theirs, nor a plugin, a value, an entry, an event's name or the words of a
        // text card. Absent on a watch that shows no countdowns (all but emery for now), and all
        // but the count while it is 0 (countdownsShown).
        // Lockstep with handler.ts -- deploy it first.
        countdowns: countdowns ? countdowns.length : undefined,
        countdownCalendar: countdownsShown ? countdowns.some(isOwnCalendar) : undefined,
        countdownLooks: countdownsShown ? countdownLooks(countdowns) : undefined,
        countdownSeconds: countdownsShown ? countdownSeconds(countdowns) : undefined,
        countdownChecks: countdownsShown ? countdownChecks(countdowns) : undefined,
        // And the After a flick of those that are big alerts ('keep', 'icon'), each once, on a watch
        // whose big alerts answer a flick (platform.js env.alertFlick: emery); absent while none is
        // one (countdownFlick above). Lockstep with handler.ts -- deploy it first.
        countdownFlicks: countdownFlick,
        // Double flick to dismiss, the About alerts card's switch (on as it ships): false while it
        // is off and the watch is sent a big alert (dismissOff above), absent otherwise. Lockstep
        // with handler.ts -- deploy it first.
        alertFlickDismiss: dismissOff ? false : undefined,
        // The Battery item's warn level as STORED (5-30 in 5s from an emery page,
        // 10/20/30 elsewhere), not the level the watch rounds it to; and its look.
        batteryLowLevel: toIntOrUndefined(safe.batteryLowLevel),
        batteryLowDisplay: safe.batteryLowDisplay,
        // aplite only: the preset its Layout radio stores, raw.
        layoutPreset: isAplite ? safe.layoutPreset : undefined,
        // Lockstep with the Deno telemetry-ingest .strip() schema — deploy the
        // function BEFORE the app ships, or these fields are silently dropped.
        customView0: customPacked ? customPacked[0] : undefined,
        customView1: customPacked ? (customPacked[1] || 0) : undefined,
        customView2: customPacked ? (customPacked[2] || 0) : undefined,
        customViewExt0: customExt ? customExt[0] : undefined,
        customViewExt1: customExt ? (customExt[1] || 0) : undefined,
        customViewExt2: customExt ? (customExt[2] || 0) : undefined,
        // Daily summary (ADR 0015), each screen's while a screen shows it, absent while none does:
        // 0 for a screen without it, else 100000 with Stack high and low, 10000 with Bold values,
        // its place (1 + the bands above it) times 1000, its days times 100, 10 with Weather icons
        // and 1 with Weekdays (2511: 5 days under one band, with both; 12511 the same in bold,
        // 112511 bold and stacked). Lockstep with handler.ts -- deploy it first.
        dailySummary0: dailyCodes ? dailyCodes[0] : undefined,
        dailySummary1: dailyCodes ? (dailyCodes[1] || 0) : undefined,
        dailySummary2: dailyCodes ? (dailyCodes[2] || 0) : undefined,
        viewResetMin: toIntOrUndefined(safe.viewResetMin),
        // The Screen switching card's Double flick switch. Lockstep with the Deno telemetry-ingest
        // .strip() schema (handler.ts); ships OFF, so aplite's constant false is the default.
        doubleFlick: Boolean(safe.doubleFlick),
        // Set only when the header outgrew MAX_SETTINGS_BYTES and lost its longest text fields
        // (fitHeader). Lockstep with handler.ts -- deploy it first.
        settingsTrimmed: undefined,
        // emery only: the one watch with the toggle (screens-schema.js shows the row there alone).
        largeGraphFont: isEmery ? Boolean(safe.largeGraphFont) : undefined,
        // Each screen's Forecast length (docs/adr/0016), the option its forecast graph draws: 12 /
        // 24 / 48 (48 = the long span, whatever its label), or 72 / 120 for 3 days and 5 days, 0 for
        // a screen without the forecast graph (or none: the Default only), on the one watch that
        // offers a length (env.forecastSpan: emery); every other watch is sent 24 whatever is
        // stored, so it reports nothing. Categorical, not the hours sent (spanOption). They replace
        // forecastHours and graphStyle2Hours / graphStyle3Hours, a graph style's stored length,
        // which no longer says what a screen draws: the ingest keeps those for older apps.
        // Lockstep with handler.ts -- deploy it first.
        graphLength0: screenLength(0),
        graphLength1: screenLength(1),
        graphLength2: screenLength(2),
        // Each screen's graph display (docs/adr/0017), what its forecast graph shows in one number
        // (displayCode: High and low, the grid lines and their values, Day / night shading), 0 for a
        // screen without the forecast graph, on the one watch whose screens have one of their own
        // (env.graphStyles: emery). They replace forecastAxisNumbers and grid, the first graph's
        // stored values, which no longer say what a screen shows (and on emery dayNightShading):
        // the ingest keeps those for older apps. Lockstep with handler.ts -- deploy it first.
        graphDisplay0: screenDisplay(0),
        graphDisplay1: screenDisplay(1),
        graphDisplay2: screenDisplay(2),
        // Graph styles (3.0.0, emery only): how many exist (1-6). Lockstep with handler.ts.
        graphStyleCount: env.graphStyles ? graphStyles.count(safe) : undefined,
        // High/low includes feels-like & dew point, emery only (the one watch that offers it), one
        // setting for every screen and graph (graph-styles.js SHARED), as chosen (forecast-axis.js
        // scale: absent or junk reads the default): whether it applies at all is each screen's High
        // and low (graphDisplay0..2) and the line fields. Lockstep with handler.ts -- deploy it first.
        forecastAxisScale: isEmery ? forecastAxis.scale(safe) : undefined,
        vibe: !!safe.vibe,
        btIcons: safe.btIcons,
        secondaryLine: safe.secondaryLine,
        secondaryLineFill: Boolean(safe.secondaryLineFill),
        // Color by temperature, the first graph's as chosen (line-style.js colorByTemp: on unless
        // switched off), on the color watches, the ones with the switch; the colors are below.
        // Lockstep with handler.ts -- deploy it first.
        colorByTemp: env.color ? lineStyle.colorByTemp(safe) : undefined,
        windScale: safe.windScale,
        // The wind, gust and UV lines' Show, 'all' or 'alert' (line-alert.js showOf:
        // absent or junk reads 'all'), as chosen: whether that metric is on a line at
        // all is the four line fields here.
        windLineShow: lineAlert.showOf(safe, 'wind'),
        gustLineShow: lineAlert.showOf(safe, 'gust'),
        uvLineShow: lineAlert.showOf(safe, 'uv'),
        pressureScale: safe.pressureScale,
        thirdLine: safe.thirdLine,
        fourthLine: safe.fourthLine,
        fifthLine: safe.fifthLine,
        // Styles report the value IN EFFECT (the stored value or the line's
        // built-in — lineStyleValue is the same resolution the wire packs), the
        // radarMode || 'graph' precedent.
        secondaryLineStyle: lineStyle.lineStyleValue(safe, 'secondaryLineStyle'),
        thirdLineStyle: lineStyle.lineStyleValue(safe, 'thirdLineStyle'),
        fourthLineStyle: lineStyle.lineStyleValue(safe, 'fourthLineStyle'),
        fifthLineStyle: lineStyle.lineStyleValue(safe, 'fifthLineStyle'),
        barSource: safe.barSource,
        rainBarColor: safe.rainBarColor,
        // The rain radar's source, or RADAR_OFF while Setup's Rain radar is Off (2.6 keeps
        // the source apart from the switch, radarEnabled: on by default, so only a stored
        // false is Off). "Rainbow (own key)" reports 'rainbowkey', so the own-key share
        // stays countable without a field of its own (the Deno schema takes any string).
        radarProvider: safe.radarEnabled === false ? RADAR_OFF : safe.radarProvider,
        radarMode: safe.radarMode || 'graph',
        radarColor: safe.radarColor,
        radarSky: safe.radarSky !== false,   // on by default: a missing key is on
        devStatsEnabled: Boolean(safe.devStatsEnabled),
        theme: safe.theme,
        statusForecastLeft: safe.statusForecastLeft,
        statusForecastMid: safe.statusForecastMid,
        statusForecastRight: safe.statusForecastRight,
        statusRadarLeft: safe.statusRadarLeft,
        statusRadarMid: safe.statusRadarMid,
        statusRadarRight: safe.statusRadarRight,
        statusTopLeft: safe.statusTopLeft,
        statusTopMid: safe.statusTopMid,
        statusTopRight: safe.statusTopRight,
        statusHealthLeft: safe.statusHealthLeft,
        statusHealthMid: safe.statusHealthMid,
        statusHealthRight: safe.statusHealthRight,
        colorTime: safe.colorTime,
        colorToday: safe.colorToday,
        colorSunday: safe.colorSunday,
        colorSaturday: safe.colorSaturday,
        colorUSFederal: safe.colorUSFederal,
        // The settings page's Weather tab, which the watch never sees: whether the page
        // opens on it (Setup > Misc, read like the page's openWhen: only true is on), how
        // long ago the page last drew its graphs, and how many places it has saved.
        startOnWeatherTab: safe.startOnWeatherTab === true,
        weatherTabSeenDays: weatherTabSeenDays(safe.weatherTabSeenAt, now),
        weatherTabPlaces: weatherTabPlaces(safe),
        // The settings page's warnings (3.5.0): how many of each kind it would list now, hidden
        // ones aside, by the kind's letter (warningsCode). '' for none.
        warnings: warningsCode(warnings)
    };
    // The reported "Show unit" toggles, each read the way the bake prints the slot
    // (slot-text.js unitEnabled, its absent value from the catalog's UNIT_TOGGLES, the
    // table page/settings/schema.js defaults from), so a flipped default can never
    // desynchronize what telemetry reports from what the watch renders: an absent key
    // reports what it renders (the look from before the toggle existed), not a fresh
    // install's default. Pinned by test/telemetry/adapter/telemetry.test.js. A new key here must also join
    // the Deno .strip() schema or it is silently dropped
    // (supabase/functions/telemetry-ingest/handler.ts).
    for (var i = 0; i < REPORTED_UNIT_TOGGLES.length; i++) {
        snapshot[REPORTED_UNIT_TOGGLES[i]] = slotText.unitEnabled(safe, REPORTED_UNIT_TOGGLES[i]);
    }
    // The graph colours, one field per painted ELEMENT, carrying the value for the polarity
    // this watch ACTUALLY RENDERS. Every platform/theme judgement comes from line-style's
    // renderContextFor (cx above) — the same call resolveGraphColors opens with — rather than
    // being re-derived here, which is how the two drifted before: this file had copied the
    // theme fold but not the colour-display check, and reported picks on a B&W watch that
    // the wire was already resolving away to the theme foreground.
    // cx.isColor is that missing half: a watch painting no colour reports nothing,
    // whether the reason is a Black & White theme or B&W hardware (aplite/diorite/flint).
    // cx.suffix is the polarity to read. It is folded (aplite has the light polarity
    // compiled out) but that fold changes nothing HERE, since aplite is also the one
    // no-polarity platform and cx.isColor has already excluded it — it is load-bearing on
    // the wire, not in this snapshot; taking it from the same place is what keeps the two
    // from disagreeing if that ever stops being true.
    // Precedent for reporting only the value in effect: sleepStartHour above.
    //
    // The colours are stored PER METRIC now (gcWindLineDark, …), but these six field names
    // and their z.string() type are unchanged — the watch/zod lockstep is satisfied by NOT
    // touching supabase/functions/telemetry-ingest/handler.ts, and the dashboards keep their
    // history. Each names an ELEMENT of the graph, and the metric it belongs to is the
    // secondaryLine / thirdLine already in this same snapshot, so a query slices by metric
    // (`where secondaryLine = 'wind'`) rather than needing twenty more columns.
    //
    // Assign undefined, never delete: the key must still EXIST for the lockstep
    // set-equality test (test/telemetry/adapter/telemetry.test.js). JSON.stringify drops it, and its
    // ABSENCE is then the "this watch paints no colour at all" flag (the
    // `settings_json ? 'sleepStartHour'` idiom).
    var secMetric = safe.secondaryLine;
    snapshot.graphMainColor = cx.isColor
        ? graphColorReport(safe, secMetric, 'Line', cx.suffix) : undefined;
    snapshot.graphFillColor = cx.isColor
        ? graphColorReport(safe, secMetric, 'Fill', cx.suffix) : undefined;
    // The third line has an 'off' state, and no third line means no colour in effect —
    // sleepStartHour's rule again, and it keeps 'off' installs out of the ranking's sample.
    snapshot.graphSecondColor = (cx.isColor && safe.thirdLine !== 'off')
        ? graphColorReport(safe, safe.thirdLine, 'Line', cx.suffix) : undefined;
    // Same rule for the third-metric line (settings.fourthLine), which is 'off'
    // by default and absent on aplite installs.
    snapshot.graphThirdColor = (cx.isColor && Boolean(safe.fourthLine) && safe.fourthLine !== 'off')
        ? graphColorReport(safe, safe.fourthLine, 'Line', cx.suffix) : undefined;
    // And the fourth-metric line (settings.fifthLine), likewise 'off' by default.
    snapshot.graphFourthColor = (cx.isColor && Boolean(safe.fifthLine) && safe.fifthLine !== 'off')
        ? graphColorReport(safe, safe.fifthLine, 'Line', cx.suffix) : undefined;
    // The night tint belongs to the secondary metric (it is the base of that metric's night
    // area); the hatch and the day line are the band's own, under the 'night' scope.
    snapshot.nightFillColor = cx.isColor
        ? graphColorReport(safe, secMetric, 'Night', cx.suffix) : undefined;
    snapshot.nightHatchColor = cx.isColor
        ? graphColorReport(safe, 'night', 'Hatch', cx.suffix) : undefined;
    snapshot.nightDayLineColor = cx.isColor
        ? graphColorReport(safe, 'night', 'Boundary', cx.suffix) : undefined;
    // The temperature line's: its own, and the two it takes while Color by temperature is on.
    var tempSteps = cx.isColor && lineStyle.colorByTemp(safe);
    snapshot.tempLineColor = cx.isColor
        ? graphColorReport(safe, 'temp', 'Line', cx.suffix) : undefined;
    snapshot.tempColdColor = tempSteps
        ? graphColorReport(safe, 'temp', 'Cold', cx.suffix) : undefined;
    snapshot.tempHotColor = tempSteps
        ? graphColorReport(safe, 'temp', 'Hot', cx.suffix) : undefined;
    return fitHeader(snapshot);
}

module.exports = {
    buildSettingsSnapshot: buildSettingsSnapshot,
    fitHeader: fitHeader,
    warningsCode: warningsCode,
    WARNING_LETTERS: WARNING_LETTERS,
    MAX_SETTINGS_BYTES: MAX_SETTINGS_BYTES
};
