// src/pkjs/page/settings/schema-gates.js — ES5, PKJS-parsed. The gates and copy links the
// settings schema's modules share (page/<context>/*-schema.js), so that they can read them
// without requiring each other: the named
// showWhen predicates (the capability gates and the setting gates several rows repeat),
// the one-pass gateAll and its siblings that combine predicates (bothWhen, alsoWhen), the
// link that brings a card into view, the link row a reset rides and the After a flick row
// two alert dialogs offer. Plain CommonJS with an
// unguarded require(), like schema.js itself (custom-layout-schema.js's precedent): the
// schema is evaluated in PKJS and injected into the page as data, never concatenated into
// it as a flat browser file.
// The pollen sources (pollenSourceWhen below): the fetch's own module, a leaf.
var pollenDays = require('../../weather/domain/pollen-days.js');
// The readings and the providers (feedWhen below): the readings table, a leaf.
var providerReadings = require('../../weather/domain/provider-readings.js');
// A link's attribute to a place on the page (sectionLink below): the page's one writer.
var placeAttrs = require('../../config-ui/lib/html.js').placeAttrs;

// "A health item shows on a screen" — the gate for settings that are inert otherwise (the
// health threshold sub-sections): the watch has health and healthMode isn't 'off', which
// screens.js deriveModes works out from the screens at each screen edit and each Save, so the
// rows wait for the Save after a health item is picked in a slot. Not the catalog's own rule
// (HEALTH_ITEM_WHEN below), which leaves healthMode out since 2.6. Deliberately NOT
// the Health-Status-Bar pickers' {healthMode in [status, all]}: that gates the health
// BAR's existence, while 'slot' mode puts health items in the ordinary bars, where
// their thresholds are just as live.
var HEALTH_SLOT_WHEN = {all: [{env: 'health'}, {key: 'healthMode', ne: 'off'}]};
// "A slot can hold a health item" — the catalog's availability rule for the health items
// (statusLineCatalog.itemAvailable: needsHealth), whatever the screens show. The goal kinds'
// Icon rows: a pick is no threshold, so it shows from the moment the slot holds the item.
var HEALTH_ITEM_WHEN = {env: 'health'};
// "A slot can hold the heart rate" — the catalog's availability rule for the hr item
// (statusLineCatalog.itemAvailable: needsHealth AND needsHr — env.hr is false on
// health-capable watches without a heart-rate sensor). Its dialog's Icon row, the dialog's only
// row, so the dialog has it wherever the slot's Edit button opens it (blocks.js ICON_ONLY).
var HR_SLOT_WHEN = {all: [HEALTH_ITEM_WHEN, {env: 'hr'}]};
// "This watch draws a slot's Icon pick" — every slot dialog's Icon row (status-bars-schema.js slotIconRow).
// aplite's lean status row draws each slot's own icon and its line walk refuses a pick
// (platform.js SLOT_ICON_PLATFORMS, wscript WW_SLOT_ICONS), and a watch that didn't say draws none.
var SLOT_ICONS_WHEN = {env: 'slotIcons'};
// "This watch can draw a threshold highlight at all" — a section-level gate on every
// threshold edit sheet, and the gate of Bold values (Watchface › Style), since the
// watch bolds a value by the same machinery. aplite compiles the feature out (no
// WW_THRESHOLD_HIGHLIGHT: its lean status-row twin has no highlight code and its image has
// no room), so offering the settings there would be a sheet that silently does nothing. The
// statusSlotEditSheet resolver (blocks.js) applies the same env gate to the slot's
// Edit button, so the sheet is unreachable there too. Platform fact lives in
// config-ui/lib/platform.js.
var THRESHOLD_WHEN = {env: 'thresholds'};
// "This watch draws On demand items" — every On demand row, card and sheet. aplite
// compiles the feature out (no WW_ON_DEMAND) and keeps its fixed quiet-time and
// Bluetooth indicators and the low-battery takeover, whose rows its Watch Status Bar
// keeps under the opposite gate.
var ON_DEMAND_WHEN = {env: 'onDemand'};
// "This watch has screens to add, build and flick through": aplite has no flick cycle
// (WW_VIEW_CYCLE is compiled out), so it keeps one screen and a plain Layout choice.
var SCREENS_WHEN = {env: 'platform', ne: 'aplite'};
/**
 * A link in copy that brings the card its words name into view (engine.js [data-goto-section]),
 * on its tab and pane, opened where it folds: from the tab body or from inside a dialog, which
 * closes. Show the copy only where the card shows (config-section-links.test.js checks it on
 * every watch). Same markup and look as an inline text link (shell.html .txt-link).
 * @param {string} section The card's section id, e.g. 'dataSources' for Setup › Data sources.
 * @param {string} label The link's text (a constant here, printed as is).
 * @returns {string} The link's HTML.
 */
function sectionLink(section, label) {
    return '<button type="button" class="txt-link" ' + placeAttrs({section: section}) + '>' + label + '</button>';
}
// The links the copy of several modules ends on: where the radar, the air quality and the weather
// come from, and where a piece goes onto a screen.
var DATA_SOURCES_LINK = sectionLink('dataSources', 'Setup › Data sources');
var SCREENS_LINK = sectionLink('screens', 'Watchface › Screens');
/**
 * The first line of a piece's dialog (the clock's, the calendar's, a graph's), which a screen's own
 * row opens too: what changes here changes on every screen. A fresh object per call, like every item.
 * @returns {Object} Schema item.
 */
function sharedByScreens() {
    return {type: 'staticText', text: 'All your screens share these settings.', showWhen: {when: 'manyScreens'}};
}
// "This watch reports its battery charge in 5 % steps" (emery): the Battery item's warn
// level steps by 5 there and by 10 everywhere else.
var FINE_BATTERY_WHEN = {env: 'fineBattery'};
// The two capability gates the Radar/Health status bars share — named once
// (the THRESHOLD_WHEN precedent) so a bar's visibility rule lives in one
// constant instead of six inline copies across its slots and countdown rows.
// Whether the watch draws the bar at all (aplite: neither). Since 3.0 a bar no screen shows
// keeps its card in Watchface › Status bars (it says so): any bar can go onto any screen.
var RADAR_BAR_WHEN = {env: 'radar'};
var HEALTH_BAR_WHEN = {env: 'health'};
// "This watch has bars 4 to 6" (platform.js env.extraBars: the Pebble Time 2): New status bar and the
// made bars' cards. Fails closed for an unknown watch.
var EXTRA_BARS_WHEN = {env: 'extraBars'};

/**
 * A bar 4 to 6's gate: the watch has them and New status bar made this one (view-cycle.js barMade).
 * @param {string} prefix The bar's key prefix, e.g. 'statusBar4'.
 * @returns {Object} showWhen predicate
 */
function extraBarWhen(prefix) {
    return {all: [EXTRA_BARS_WHEN, {key: prefix + 'Made', eq: true}]};
}
// "The theme actually renders color choices" — inlined ~10 times before it had
// a name. (The compound "effectively B&W" check is the BW_LEGEND rows' showWhen in
// schema.js.)
var COLOR_THEME_WHEN = {key: 'theme', nin: ['bw', 'bw-light']};
// "This watch draws the third metric line and selectable styles at all" — the
// WW_LINE_STYLE mirror (platform.js), one gate for the Third- and Fourth-metric rows
// and every line-style picker (the rows under those pickers ask lineRow, which reads
// the same fact). Fails open for an unknown platform, like every feature-absence
// capability.
var LINE_STYLES_WHEN = {env: 'lineStyles'};
// "This watch is an emery" — emery-only rows whose watch code no other platform carries
// (the forecast's Left axis card, src/pkjs/forecast-graphs/domain/forecast-axis.js). Fails closed: an
// unknown platform (no watchInfo) hides them, like largeGraphFont's row.
var EMERY_WHEN = {env: 'platform', eq: 'emery'};
// "This watch has graph styles" (platform.js env.graphStyles: emery) — the Graph style card,
// its sheets and the screen editor's style picker (src/pkjs/forecast-graphs/domain/graph-styles.js). Fails closed.
var GRAPH_STYLES_WHEN = {env: 'graphStyles'};
// "This watch draws Daily summary" (layout/domain/daily-summary.js places: env.graphStyles, which
// names emery alone, ADR 0015): its editor over the screen editor. Fails closed.
var DAILY_SUMMARY_WHEN = GRAPH_STYLES_WHEN;

/**
 * Gate every item that has no showWhen of its own — the sheet and group
 * builders' one-pass idiom: an item added later cannot forget its gate line,
 * and a caller-supplied row that brings its own showWhen keeps it.
 * @param {Object[]} items Schema items (mutated).
 * @param {?Object} gate showWhen predicate, or null for no gate.
 * @returns {Object[]} The same array.
 */
function gateAll(items, gate) {
    if (gate) {
        items.forEach(function (item) {
            item.showWhen = item.showWhen || gate;
        });
    }
    return items;
}
/**
 * Two showWhen predicates as one that holds while both do. Either may be absent.
 * @param {?Object} a showWhen predicate, or null.
 * @param {?Object} b showWhen predicate, or null.
 * @returns {?Object} Both, the one there is, or null for neither.
 */
function bothWhen(a, b) {
    if (!a || !b) { return a || b || null; }
    return {all: [a, b]};
}
/**
 * Add a condition to every row: each shows only while `gate` holds and its own showWhen,
 * if it has one, does too (gateAll leaves a row with a showWhen of its own alone).
 * @param {Object[]} items Schema items (mutated).
 * @param {Object} gate showWhen predicate.
 * @returns {Object[]} The same array.
 */
function alsoWhen(items, gate) {
    items.forEach(function (item) {
        item.showWhen = bothWhen(gate, item.showWhen);
    });
    return items;
}
/**
 * A link row (a `button` drawn as a line of link text, engine.js chevronRow): a reset,
 * e.g. the About alerts card's.
 * @param {string} action A registered PConf.actions id, e.g. 'resetOnDemand'.
 * @param {string} label The link's text.
 * @returns {Object} Schema item.
 */
function linkRow(action, label) {
    return {type: 'button', style: 'link', action: action, label: label};
}

/**
 * A note above a dialog's rows: its own card in the info look (a title and its text), shown
 * while `when` holds, then the start of the rows' card, plain and untitled (the dialog's
 * title says it). The Watch battery and Plugin value dialogs open with their Muninn note so.
 * @param {string} title The note's title.
 * @param {(string|{resolver: string})} text The note's text, or the hint resolver that writes
 *   it (a staticText's textFrom): the Plugin value's 21 dialogs write theirs once, on the page.
 * @param {Object} when showWhen predicate: while the note shows.
 * @returns {Object[]} Schema items: the note's card, then the rows' card header.
 */
function noteCards(title, text, when) {
    var note = typeof text === 'string' ? {type: 'staticText', text: text, showWhen: when}
        : {type: 'staticText', textFrom: text, showWhen: when};
    return [
        {type: 'subheader', text: title, style: 'info', showWhen: when},
        note,
        {type: 'subheader', text: ''}
    ];
}

/**
 * "The Provider reads this pollen source" as a showWhen predicate: the page's rule
 * (when-resolvers.js pollenSource) asks the fetch's own (pollen-days.js sourceOf). The pollen
 * slot's and alert's dialogs describe only the source in use with it. A fresh object per call,
 * like every item.
 * @param {string} source A pollen source id (pollen-days.js SOURCES).
 * @returns {Object} The showWhen predicate.
 */
function pollenSourceWhen(source) {
    // Runs once at load: a source pollen-days.js does not know fails the build/tests here
    // rather than shipping a text that never shows.
    if (!pollenDays.isSource(source)) { throw new Error('pollenSourceWhen: no pollen source ' + source); }
    return {when: 'pollenSource', args: source};
}

/**
 * "A reading comes from this provider with the settings", '' for none, as a showWhen predicate:
 * the page's rule (weather-sources-page.js weatherFeed) asks where the fetch takes it from
 * (readingFeed). A status slot's dialog says where its reading can be missing, each note only while
 * it is. A fresh object per call, like every item.
 * @param {string} reading A provider-readings.js READINGS id, e.g. 'rainAmount'.
 * @param {string} provider A provider id (provider-readings.js PROVIDERS), or '' for none.
 * @returns {Object} The showWhen predicate.
 */
function feedWhen(reading, provider) {
    // Runs once at load: a reading or a provider the table does not know fails the build/tests
    // here rather than shipping a note that never shows.
    if (providerReadings.READING_IDS.indexOf(reading) === -1) { throw new Error('feedWhen: no reading ' + reading); }
    if (provider !== '' && !Object.prototype.hasOwnProperty.call(providerReadings.PROVIDERS, provider)) {
        throw new Error('feedWhen: no provider ' + provider);
    }
    return {when: 'weatherFeed', args: {reading: reading, provider: provider}};
}

// "This Pebble app can read plugins": what gates a setting that shows another app's
// reading (index.js passes env.plugins; plugin-reader.js available). An older Pebble app
// has no plugins, and the setting would change nothing there.
var PLUGINS_WHEN = {env: 'plugins'};
// "This watch shows countdowns, and this Pebble app reads the plugins they come from"
// (platform.js env.countdowns: emery for now, docs/adr/0010-countdown-alerts-show-by-the-watch-
// clock.md): the Alerts tab's Countdowns card and its dialogs (countdown-schema.js).
var COUNTDOWNS_WHEN = bothWhen({env: 'countdowns'}, PLUGINS_WHEN);
// "This watch's big alerts answer a flick" (platform.js env.alertFlick: emery, docs/adr/0012-big-
// alerts-answer-a-flick.md): After a flick (alertFlickRow), in the rain alert's dialog
// (alerts-schema.js) and in a countdown's (countdown-schema.js).
var ALERT_FLICK_WHEN = {env: 'alertFlick'};

/**
 * After a flick's row, in the rain alert's dialog and in a countdown's: Keep or Icon, on a watch
 * whose big alerts answer a flick, its hint by the choice and by Double flick to switch (hint
 * resolver 'alertFlickHint', alerts-page.js). A fresh object per call, like every item.
 * @param {string} messageKey Its setting.
 * @param {string} defaultValue Its default: Keep, the contract's.
 * @param {Object} bigWhen showWhen predicate: while the alert is a big alert.
 * @param {Object} [more] More fields, over the row's: a countdown's page-only mirror (uiOnly and
 *   its onChange), its greyed-out Icon and the hint resolver that adds why.
 * @returns {Object} The schema item.
 */
function alertFlickRow(messageKey, defaultValue, bigWhen, more) {
    return Object.assign({
        type: 'segmented',
        messageKey: messageKey,
        label: 'After a flick',
        defaultValue: defaultValue,
        options: [['Keep', 'keep'], ['Icon', 'icon']],
        hintFrom: {resolver: 'alertFlickHint'},
        showWhen: bothWhen(bigWhen, ALERT_FLICK_WHEN)
    }, more || {});
}

module.exports = {
    PLUGINS_WHEN: PLUGINS_WHEN,
    COUNTDOWNS_WHEN: COUNTDOWNS_WHEN,
    ALERT_FLICK_WHEN: ALERT_FLICK_WHEN,
    alertFlickRow: alertFlickRow,
    HEALTH_SLOT_WHEN: HEALTH_SLOT_WHEN,
    HEALTH_ITEM_WHEN: HEALTH_ITEM_WHEN,
    HR_SLOT_WHEN: HR_SLOT_WHEN,
    SLOT_ICONS_WHEN: SLOT_ICONS_WHEN,
    THRESHOLD_WHEN: THRESHOLD_WHEN,
    ON_DEMAND_WHEN: ON_DEMAND_WHEN,
    SCREENS_WHEN: SCREENS_WHEN,
    FINE_BATTERY_WHEN: FINE_BATTERY_WHEN,
    RADAR_BAR_WHEN: RADAR_BAR_WHEN,
    HEALTH_BAR_WHEN: HEALTH_BAR_WHEN,
    extraBarWhen: extraBarWhen,
    pollenSourceWhen: pollenSourceWhen,
    feedWhen: feedWhen,
    COLOR_THEME_WHEN: COLOR_THEME_WHEN,
    LINE_STYLES_WHEN: LINE_STYLES_WHEN,
    EMERY_WHEN: EMERY_WHEN,
    GRAPH_STYLES_WHEN: GRAPH_STYLES_WHEN,
    DAILY_SUMMARY_WHEN: DAILY_SUMMARY_WHEN,
    gateAll: gateAll,
    alsoWhen: alsoWhen,
    bothWhen: bothWhen,
    sectionLink: sectionLink,
    DATA_SOURCES_LINK: DATA_SOURCES_LINK,
    SCREENS_LINK: SCREENS_LINK,
    sharedByScreens: sharedByScreens,
    linkRow: linkRow,
    noteCards: noteCards
};
