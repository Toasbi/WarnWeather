// src/pkjs/notices/domain/feature-tips.js — ES5, watch runtime.
//
// The new features the settings page offers to try. After an update, a card at the top of
// the page names what is new on this watch and phone and says how to switch it on, with a
// button that opens the place it is set in (page/notices/feature-tips-panel.js). The card
// stays until the user taps Got it.
//
// A tip is for something the user has to switch on to get. What changes on its own needs
// none: the release's toast and its news row say that (RELEASE.md).
//
// Which tips an install has not seen is kept by id (adapter/feature-tips-seen.js), not by
// version: a fresh install has seen them all, since nothing is new to it, and an install
// from before the tips has seen none. So a build shows its tips whatever its version says,
// a dev build too.

var batteryDays = require('../../status-bars/domain/battery-days.js');
var statusLineCatalog = require('../../status-bars/domain/status-line-catalog.js');
var platformLib = require('../../config-ui/lib/platform.js');

/**
 * @typedef {Object} FeatureTip
 * @property {string} id Its name in storage. Never reused and never renamed: a stored id
 *   is how an install remembers it has seen the tip.
 * @property {string} since The release that brought the feature, e.g. '3.3.0': what says
 *   when a tip is old enough to drop.
 * @property {string} title What is new, as the card's line names it.
 * @property {string} html How to switch it on. Markup written here, trusted like a
 *   notice's (notices.js).
 * @property {{sheet: (string|undefined), tab: (string|undefined)}} open What Show me
 *   opens: a dialog by its sheet id, or a tab by its id.
 * @property {function(Object): boolean} [when] Whether this watch and phone can use the
 *   feature, from the page's env; absent for one every watch can.
 */

/**
 * Where the status lists offer the Plugin value slot (status-line-catalog.js 'pluginValue'): a
 * Pebble app that reads plugins, and not on aplite, whose feature set is frozen.
 * @param {?Object} env The page's env.
 * @returns {boolean}
 */
function pluginValueOffered(env) {
    return statusLineCatalog.itemAvailable(statusLineCatalog.byCode('pluginValue'), null, env);
}

/**
 * Where the status lists offer the sun and moon slots worked out on the phone (status-line-catalog.js
 * 'dayLength' and 'moon'), Sunrise/sunset's Shows and the weather slots from the Provider's
 * other readings ('humidity' and 'rainAmount'), whose rule is the same: every watch but aplite.
 * Today's high and low ('highLow') is the Pebble Time 2's alone, so the tip leaves it out.
 * @param {?Object} env The page's env.
 * @returns {boolean}
 */
function skySlotsOffered(env) {
    return Boolean(env) && statusLineCatalog.itemAvailable(statusLineCatalog.byCode('moon'), null, env);
}

/**
 * Where the slots' dialogs have their Icon row (schema-gates.js SLOT_ICONS_WHEN): a watch that draws
 * a slot's Icon pick (platform.js isSlotIconPlatform), every one the app is built for but aplite,
 * and not one the page cannot name.
 * @param {?Object} env The tips' env.
 * @returns {boolean}
 */
function slotIconsOffered(env) {
    return Boolean(env) && platformLib.isSlotIconPlatform(env.platform);
}

/**
 * Where the Alerts tab has its Countdowns card (schema-gates.js COUNTDOWNS_WHEN): a watch that
 * shows countdowns (platform.js isCountdownPlatform: emery for now) and a Pebble app that reads
 * plugins. Read off the platform, since the tips' env names only the platform and the plugins
 * (index.js offerEnv); a watch the page cannot name shows none, as on the page.
 * @param {?Object} env The tips' env.
 * @returns {boolean}
 */
function countdownsOffered(env) {
    return Boolean(env) && platformLib.isCountdownPlatform(env.platform) && Boolean(env.plugins);
}

/**
 * Where the graph's dialog has its Axis values card with Grid lines (schema.js graphDialog,
 * EMERY_WHEN): a known Pebble Time 2.
 * @param {?Object} env The tips' env.
 * @returns {boolean}
 */
function gridLinesOffered(env) {
    return Boolean(env) && env.platform === 'emery';
}

/**
 * Where the screen editor offers Daily summary and its editor (schema-gates.js DAILY_SUMMARY_WHEN,
 * screens.js capable: env.graphStyles, which names emery alone) and a Forecast length on the
 * forecast graph's row that offers 3 days and 5 days (screens-page.js lengthOpt,
 * env.forecastSpan, emery alone too): a known Pebble Time 2. Read off the platform, as the tips'
 * env names only it.
 * @param {?Object} env The tips' env.
 * @returns {boolean}
 */
function dailySummaryOffered(env) {
    return Boolean(env) && platformLib.computeEnv({ platform: env.platform }).graphStyles === true;
}

// In the card's order: a new release's tips go on top.
/** @type {FeatureTip[]} */
var TIPS = [
    {
        id: 'dailySummary',
        since: '3.6.0',
        title: 'Daily summary and 3 or 5 days on graphs',
        // Daily summary (docs/adr/0015-daily-summary-is-a-piece-of-the-screen.md) and the days graph
        // (docs/adr/0014-the-days-graph-has-a-series-of-its-own.md), the Pebble Time 2's alone, in
        // one place: a screen's editor (screens-page.js), opened by a tap on the screen. It adds
        // Daily summary by its chip (screens.js KINDS), whose row's Edit opens its own editor
        // (custom-layout-schema.js dailySection) with the screen's Days, Weather icons, Weekdays and
        // Bold values (the last a screen's own from the switch it had: the tip leaves it out), and
        // the forecast graph's row has the screen's Forecast length, its dropdown showing the hours
        // (docs/adr/0016), whose picker offers 3 days and 5 days. Show me opens the Watchface tab.
        html: 'Your screens can show each day\'s weather, and their graphs 3 or 5 days. On the Watchface tab, ' +
            'tap a screen and tap Daily summary, then Edit on its row to set Days, Weather icons, and Weekdays. ' +
            'For 3 or 5 days, tap the hours on the forecast graph\'s row.',
        open: { tab: 'watchface' },
        when: dailySummaryOffered
    },
    {
        id: 'gridLines',
        // The release after 3.5.0 (the version the package names): a feature release, so 3.6.0;
        // the release's commit confirms it.
        since: '3.6.0',
        title: 'Grid lines on graphs',
        // Grid lines (docs/adr/0013-grid-lines-ride-the-graph-style.md), the Pebble Time 2's alone,
        // each graph its own: the graph's dialog (schema.js graphDialog), opened from the Graphs
        // tab's list of graphs, its Axis values card: the Grid lines switch and the Grid line
        // values row. The days graph, set in the screen editor since the Forecast length is each
        // screen's (docs/adr/0016), went to the Daily summary tip, the Watchface tab's. Show me
        // opens the Graphs tab.
        html: 'Your forecast graphs can draw lines for the temperature. On the Graphs tab, tap a graph and ' +
            'turn on Grid lines under Axis values.',
        open: { tab: 'graphs' },
        when: gridLinesOffered
    },
    {
        id: 'countdowns',
        since: '3.5.0',
        title: 'Countdowns in your status bars',
        // The countdown alerts (docs/adr/0010-countdown-alerts-show-by-the-watch-clock.md), on the
        // Alerts tab's Countdowns card (page/alerts/countdown-schema.js): a row for each countdown
        // kept, whose dialog's Show in picks the slots it shows in, and Add a plugin countdown,
        // which lists the plugins they come from. The Calendar countdown starts on, also on an
        // update from 3.4.1 (alerts/domain/countdown-plugins.js startingIds: a list never set
        // reads it), so the tip says it counts down already. Show me opens the Alerts tab, the
        // card near its top.
        html: 'Your next calendar event already counts down in the Watch bar. To add a countdown for a ' +
            'flight, train, match, tide, parcel, or timer, on the Alerts tab, tap Add a plugin countdown. ' +
            'To choose its slots, tap it under Countdowns and select them under Show in.',
        open: { tab: 'alerts' },
        when: countdownsOffered
    },
    {
        id: 'skySlots',
        since: '3.5.0',
        title: 'New weather, sun, and moon slots',
        // The weather slots from the Provider's other readings, in the slot lists' Weather
        // group: Humidity and Precipitation amount (status-line-catalog.js), not Today's high and
        // low, the Pebble Time 2's alone. The slots the phone works out from the clock and the
        // place (status-bars/domain/sky-slots.js), in the slot lists' Sun and moon group: Moon
        // phase, Day length, and Sunrise/sunset in its Shows Dawn and dusk or Both. And the On demand
        // Moon phase item (status-bars/domain/moon-item.js), on no bar until the user places it from
        // the Alerts tab's Sky card (page/alerts/alerts-schema.js odMoon). The item is wherever the
        // Alerts tab is, which is where the slots are: every watch but aplite (platform.js
        // isOnDemandPlatform). With them, the Icon row of each slot's dialog with a fixed icon
        // (status-bars/domain/slot-icons.js), in view or under its More options (schema.js
        // slotIconRow), so the step stops at the Edit button, and says many slots: Moon phase and
        // Sunrise/sunset have no Icon row, nor do City, the weather condition and the app slots, and a
        // pick changes every slot set to that item (the row's hint says so). The rows are where the watch draws
        // a pick (slotIconsOffered), which is where the slots are but on a watch the page cannot name:
        // the tip shows where both are (RELEASE.md: features share a tip where they reach the same
        // watches). Show me opens the Status bars tab.
        html: 'Status bars can show humidity, precipitation amount, moon phase, and day length. For dawn ' +
            'and dusk, set a slot to Sunrise/sunset and tap Edit, and to pick the icon of many slots, tap Edit ' +
            'too. For the moon at a bar\'s edge, open Moon phase on the Alerts tab.',
        open: { tab: 'watch' },
        when: function (env) { return skySlotsOffered(env) && slotIconsOffered(env); }
    },
    {
        id: 'pluginValueSlots',
        since: '3.5.0',
        title: 'Your apps in your status bars',
        // The app slots (status-bars/domain/app-slots.js), each by its name in the slot lists
        // (status-line-catalog.js app), and the Plugin value slot as 3.5.0 has it for every other app,
        // for an install that saw 3.4.0's tip or none (that tip is retired: RETIRED_IDS): its dialog's
        // Add value (page/status-bars/plugin-value-page.js addPlugins), which also leads an app with
        // a slot of its own to that slot. Both are offered where the Plugin value is. Show me opens
        // the Status bars tab: any bar.
        html: 'Status bars have slots of their own for your apps: Tide, Stock, Weather station, and Smart ' +
            'home. For any other app, set a slot to Plugin value, tap Edit, and then tap Add value.',
        open: { tab: 'watch' },
        when: pluginValueOffered
    },
    {
        id: 'pollenAndModels',
        since: '3.5.0',
        title: 'Pollen and Open-Meteo\'s weather models',
        // The Pollen slot (status-line-catalog.js 'pollen'), offered with every Provider now: its
        // level comes from the pollen source the Provider reads (weather/domain/pollen-days.js
        // sourceOf), so the tip names no source or area, which the slot's dialog does. And the
        // Weather dialog's Model row, under the Provider while it is Open-Meteo
        // (page/weather/weather-sources-schema.js), whose list marks a model that brings no
        // precipitation amount, which the dialog asks a source for (weather-sources-page.js
        // missingAmount). Every watch: the phone fetches. Show me opens the Weather dialog.
        html: 'To show pollen with any weather provider, set a status bar slot to Pollen. With Open-Meteo ' +
            'as the Provider, you can also select its weather model, such as your country\'s own. On the ' +
            'Setup tab, open Weather under Data sources and select one under Model.',
        open: { sheet: 'weatherSources' }
    },
    {
        id: 'weatherFrom',
        since: '3.3.0',
        title: 'Weather from more than one provider',
        // In the page's words: the Weather dialog (Setup › Data sources › Weather), its Other
        // sources list (page/weather/weather-sources-page.js). Every watch: the phone mixes the
        // readings, and the watch gets the same messages.
        html: 'Each value can come from a provider of its own. On the Setup tab, open Weather under ' +
            'Data sources and tap Use another source.',
        open: { sheet: 'weatherSources' }
    },
    {
        id: 'batteryIconText',
        since: '3.3.0',
        title: 'Icon and text for your watch battery',
        html: 'The Watch battery slot can show the battery icon and the percentage side by side. ' +
            'In the Watch bar, set the right slot to Watch battery and tap Edit. Set Look to Icon + text.',
        open: { sheet: 'bar-top' },
        // Every watch but aplite, whose battery slot has no Look. The percentage is the watch's
        // own reading, so unlike the days below it needs no plugin.
        when: function (env) { return Boolean(env) && env.platform !== 'aplite'; }
    },
    {
        id: 'batteryDays',
        since: '3.3.0',
        title: 'Days left on your watch battery',
        // The tip above says how to put the Watch battery in its slot; this one starts from the
        // slot's Edit button, so the two don't say it twice. Days left shows in either text look.
        html: 'With the ' + batteryDays.MUNINN_LINK + ' on your watch, the Watch battery slot ' +
            'can show how many days the watch has left. Tap its Edit button in the Watch bar, ' +
            batteryDays.DAYS_STEPS,
        open: { sheet: 'bar-top' },
        // The days are read from another app's plugin, and aplite's battery slot has no text look.
        when: function (env) { return Boolean(env) && env.plugins === true && env.platform !== 'aplite'; }
    },
    {
        id: 'blackTheme',
        since: '3.3.0',
        title: 'A black settings page',
        html: 'This page can match the Pebble app\'s Black theme. On the Setup tab, open Advanced ' +
            'and set Settings Theme to Black.',
        open: { tab: 'setup' }
    }
];

// The ids of tips a release shipped and a later one dropped: an install keeps them in its list of
// seen ids, so a new tip under one of them would never show there. 3.5.0 folded 3.4.0's
// Plugin value tip into its own (pluginValueSlots).
var RETIRED_IDS = ['pluginValue'];

// The most tips the card shows at once. An install that skipped several releases gets the
// newest ones first and the next ones on a later open, once these are seen.
var MAX_SHOWN = 3;

/**
 * @returns {string[]} Every tip's id: what a fresh install has seen from the start.
 */
function allIds() {
    return TIPS.map(function (tip) { return tip.id; });
}

/**
 * The tips the card shows an install: the ones it has not seen and can use, in the list's
 * order, MAX_SHOWN at most.
 * @param {?Array<string>} seen The ids it has seen (feature-tips-seen.js); null reads as none.
 * @param {?Object} env The page's env: the watch's platform and what the phone can do
 *   (platform.js computeEnv, plus index.js' plugins).
 * @returns {FeatureTip[]}
 */
function pending(seen, env) {
    var known = seen || [];
    return TIPS.filter(function (tip) {
        return known.indexOf(tip.id) === -1 && (!tip.when || tip.when(env));
    }).slice(0, MAX_SHOWN);
}

/**
 * Tips as the settings page gets them (userData.featureTips): plain data, the rule of who
 * can use one already applied.
 * @param {FeatureTip[]} tips Tips (pending).
 * @returns {?Array<{id: string, title: string, html: string, sheet: ?string, tab: ?string}>}
 *   null for none, so nothing rides the page's URL then.
 */
function forPage(tips) {
    if (!tips || !tips.length) { return null; }
    return tips.map(function (tip) {
        return { id: tip.id, title: tip.title, html: tip.html,
            sheet: tip.open.sheet || null, tab: tip.open.tab || null };
    });
}

module.exports = {
    TIPS: TIPS,
    MAX_SHOWN: MAX_SHOWN,
    RETIRED_IDS: RETIRED_IDS,
    allIds: allIds,
    pending: pending,
    forPage: forPage
};
