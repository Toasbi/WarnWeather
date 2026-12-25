// src/pkjs/page/alerts/alerts-page.js — ES5, WebView. The Alerts tab's resolvers, split out of
// blocks.js: what the Alerts tab's rows print (their live summaries and badges), the rows
// of every item's Shows on grid (onDemandBars, a checklist's options), the note on an alert's
// default levels (levelNote), and the icons a
// bar's Alerts row on the Status bars pane shows (onDemandBarIcons). The tab's reset
// (resetOnDemand) stays among blocks.js's reset actions, beside the Status bars reset,
// which restores the same side lists.
//
// It reads two helpers of blocks.js's threshold machinery, which blocks.js publishes as
// PConf.thresholdLevels: a kind's slider geometry (rangeOf, the unit a metric alert's
// levels print in) and its badge dots (levelDots, which the slot's Edit button draws too),
// plus its option-label lookup (PConf.optionLabel, which the line summaries share). So it
// loads AFTER blocks.js in both contexts: under Node blocks.js requires this file at the
// end of its own body, so requiring blocks.js registers these resolvers too; the webview
// concatenates it right after blocks.js (scripts/build-config-page.js APP_FILES, pinned by
// test/page/settings/config-page-bundle.test.js).
/* global PConf */
var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
    : (typeof window !== 'undefined' && window.PConf) ? window.PConf
    : (typeof PConf !== 'undefined' && PConf) ? PConf
    : { blocks: { register: function () {}, get: function () {} } };
(function () {
    // Dual-context pattern (see line-style.js): CommonJS under Node, the concatenated
    // <script> globals in the webview, all of which precede this file.
    var statusLineCatalog = (typeof require !== 'undefined')
        ? require('../../status-bars/domain/status-line-catalog.js') : window.StatusLineCatalog;
    // The threshold contract (status-thresholds.js): the metric alerts, their pairs, Days
    // and the rain alert's look and window.
    var thresholds = (typeof require !== 'undefined')
        ? require('../../alerts/domain/status-thresholds.js') : window.StatusThresholds;
    // The On demand contract (on-demand.js): which bar shows which item, and the Battery
    // item's warn level — the phone's own reading.
    var onDemand = (typeof require !== 'undefined')
        ? require('../../status-bars/domain/on-demand.js') : window.OnDemand;
    // The bars' names (screens.js barName: the user's, else the kind's).
    var screens = (typeof require !== 'undefined') ? require('../../layout/domain/screens.js') : window.Screens;
    var rangeOf = PConf.thresholdLevels.rangeOf;
    var levelDots = PConf.thresholdLevels.levelDots;

    /**
     * The contract's metric alert behind an Alerts-tab row, found by the row's key
     * stem (the schema builds each row's sheet and keys from it).
     * @param {*} keyStem Kind key stem, e.g. 'Uv'.
     * @returns {?{code: string, key: string}} Its ALERT_KINDS entry, or null for a
     *     stem with no metric alert.
     */
    function alertKindOf(keyStem) {
        for (var i = 0; i < thresholds.ALERT_KINDS.length; i++) {
            if (thresholds.ALERT_KINDS[i].key === keyStem) { return thresholds.ALERT_KINDS[i]; }
        }
        return null;
    }

    // What every Alerts-tab row reads while its item is ticked on no side of a bar that
    // exists (on-demand.js placedAnywhere): the item cannot show anywhere.
    var NOT_PLACED = 'Not in any status bar';
    /**
     * Where an alert shows, for its Alerts-tab row: each bar edge it sits on, in the
     * page's bar order, by the bar's name — "Watch bar, left", "Watch bar, left · Forecast
     * bar, right" — read the way the watch places it (on-demand.js sideOf: a tick on a bar
     * that exists). The names are the user's, so they are escaped: the engine prints a hint
     * as raw HTML.
     * @param {Object} S Live settings state.
     * @param {string} code An on-demand.js ITEMS code.
     * @param {Object} env Platform env.
     * @returns {string} The placement, or '' when it shows nowhere.
     */
    function placementText(S, code, env) {
        var out = [];
        onDemand.PAGE_BARS.forEach(function (b) {
            var side = onDemand.sideOf(S || {}, b.bar, code, env);
            if (side) { out.push(PConf.engine.esc(screens.barName(S, b.bar)) + ', ' + side); }
        });
        return out.join(' · ');
    }

    /**
     * A row's live text followed by where its alert shows.
     * @param {string} text The row's own text.
     * @param {Object} S Live settings state.
     * @param {string} code The item's code.
     * @param {Object} env Platform env.
     * @returns {string} "<text> · <placement>".
     */
    function withPlacement(text, S, code, env) {
        var where = placementText(S, code, env);
        return where ? text + ' · ' + where : text;
    }

    /**
     * The Alerts-tab row's badge for a metric alert (editBadgeFrom, args.keyStem):
     * the colours the watch draws that alert in, while its item is placed on a bar (no
     * dots at all otherwise) — the warn pip in the kind's warn look (no pip for 'none', a
     * ring for 'outline', a dot for 'fill' — warnPip, shared with the slot's Edit-button
     * badge) and a dot in the danger colour (the filled box). Only the colours: Bold values
     * (Watchface › Style) says how its value prints. The
     * placement decides, not the slot's Highlight switch: the entries take the kind's colours
     * either way.
     * @param {Object} S Live settings state.
     * @param {Object} env Platform env.
     * @param {{keyStem: string}} args The row's alert, by its kind's key stem.
     * @returns {?Object} Badge state, or null where the alert cannot exist (aplite,
     *     a stem with no metric alert).
     */
    function alertLevelBadge(S, env, args) {
        if (!env || !env.thresholds) { return null; }
        var metric = alertKindOf(args && args.keyStem);
        if (!metric) { return null; }
        var st = S || {};
        if (!onDemand.placedAnywhere(st, metric.code, env)) {
            return {label: 'Edit', ariaNote: 'not in any status bar', dots: []};
        }
        return {label: 'Edit', ariaNote: '', dots: levelDots(st, env, metric.key)};
    }
    PConf.badgeResolvers.register('alertLevelBadge', alertLevelBadge);

    /**
     * The Alerts-tab row's summary for a metric alert: "Not in any status bar" while its
     * item is ticked on no bar, else the kind's levels and where it shows, e.g. "Warn 40
     * kph · Danger 60 kph · Forecast bar, right" (args.levelsOnly: the levels alone, for
     * a slot dialog's row). The pair is the resolved one (the stored pair, else the seed — what the
     * watch judges with), in the unit the kind's slider shows, so the row reads the
     * numbers its sheet opens on. A Days other than the default follows by the label its
     * sheet offers it under ("Warn 6 · Danger 8 · Today"); the default adds nothing. The
     * Days is the contract's reading (alertDays), so an unknown value reads as the
     * default the phone bakes with. Only numbers, the range table's unit label and the
     * schema's option label are interpolated (the engine prints hints as raw HTML).
     * @param {Object} S Live settings state.
     * @param {Object} env Platform env.
     * @param {{keyStem: string, days: Array<Array<string>>}} args The row's kind key
     *     stem, e.g. 'Wind', and the Days options (alerts-schema.js DAYS_OPTIONS).
     * @returns {?string} The hint, or null where the levels do not exist (aplite,
     *     a stem with no metric alert) — the engine then falls back to the static hint.
     */
    function alertLevelsHint(S, env, args) {
        if (!env || !env.thresholds) { return null; }
        var metric = alertKindOf(args && args.keyStem);
        if (!metric) { return null; }
        var st = S || {};
        var levelsOnly = Boolean(args && args.levelsOnly);
        if (!levelsOnly && !onDemand.placedAnywhere(st, metric.code, env)) { return NOT_PLACED; }
        var pair = thresholds.resolvedPair(metric.key, st);
        var unit = rangeOf(metric.key, st).unit;
        var suffix = unit ? ' ' + unit : '';
        var text = 'Warn ' + pair.warn + suffix + ' · Danger ' + pair.danger + suffix;
        // A slot dialog's "Alert levels and colors" row (levelsOnly) says the levels
        // alone: they drive the slot's highlight wherever the alert is placed.
        if (levelsOnly) { return text; }
        var days = thresholds.alertDays(st, metric.code);
        var daysLabel = days === thresholds.alertDays(null, metric.code) ? null : optionLabel(args.days, days);
        return withPlacement(daysLabel ? text + ' · ' + daysLabel : text, st, metric.code, env);
    }
    PConf.hintResolvers.register('alertLevelsHint', alertLevelsHint);

    /**
     * The note under an alert's level slider: where the default levels for the unit, AQI scale, or
     * pollen source in effect come from (level-notes-schema.js, whose gates let exactly one hold).
     * @param {Object} S Live settings state.
     * @param {Object} env Platform env.
     * @param {{notes: Array<{text: string, showWhen: (Object|undefined)}>}} args The kind's notes.
     * @returns {?string} The note, or null where none holds.
     */
    function levelNote(S, env, args) {
        var ctx = Object.assign({}, S, {env: env});
        for (var i = 0; i < args.notes.length; i++) {
            if (PConf.showWhen.isVisible(args.notes[i], ctx)) { return args.notes[i].text; }
        }
        return null;
    }
    PConf.hintResolvers.register('levelNote', levelNote);

    // The label of a stored value in a [label, value] option list, or null when the list
    // has no such value (blocks.js publishes it; the graph dialog's line summaries use it too).
    var optionLabel = PConf.optionLabel;

    /**
     * Whether the rain radar is off (Setup › Data sources, radarEnabled): the rain alert then
     * cannot show. Not radarMode: since 2.6 it follows the screens and the ticks (screens.js
     * deriveModes), so it reads 'off' too while Rain is merely on no bar.
     * @param {Object} S Live settings state.
     * @returns {boolean}
     */
    function radarOff(S) {
        return Boolean(S) && S.radarEnabled === false;
    }

    /**
     * The Alerts tab's Rain row hint: "Turn on the rain radar (Setup › Data sources)" while the
     * radar is off (that comes first: no tick helps then), "Not in any status bar" while
     * Rain is ticked on no bar, else its time window and look by the labels its sheet
     * offers them under, e.g. "Within 60 min · Text". The lists come from the schema
     * through args (one copy of each); the look and the defaults come from the contract
     * (rainAlert), so a window outside the list (a legacy '0') reads as the default
     * window and an unknown look as the look the watch then draws.
     * @param {Object} S Live settings state.
     * @param {Object} env Platform env.
     * @param {{windows: Array<Array<string>>, looks: Array<Array<string>>}} args The
     *     sheet's option lists (alerts-schema.js RAIN_WINDOW_OPTIONS, RAIN_LOOK_OPTIONS).
     * @returns {string} The hint.
     */
    function rainAlertHint(S, env, args) {
        var st = S || {};
        if (radarOff(st)) { return 'Turn on the rain radar (Setup › Data sources)'; }
        if (!onDemand.placedAnywhere(st, 'rain', env)) { return NOT_PLACED; }
        var rain = thresholds.rainAlert(st);
        var a = args || {};
        // The window by its long label — the stored pick, not its parse — and the
        // contract's default window for one outside the list.
        return withPlacement((optionLabel(a.windows, st.rainCountdownHorizon)
                || optionLabel(a.windows, thresholds.rainAlert(null).horizonMin))
            + ' · ' + optionLabel(a.looks, rain.look), st, 'rain', env);
    }
    PConf.hintResolvers.register('rainAlertHint', rainAlertHint);

    // After a flick's hints (alertFlickHint), by the choice: what the flick, or Double flick's
    // pair, that would switch screens does (the owner's words, 2026-12-05), on a watchface of
    // several screens and of one, where it switches nothing; then how many flicks in a row
    // dismiss the alert (dismissFlicks).
    var ALERT_FLICK_HINTS = {
        many: {
            keep: 'A flick switches screens, and the alert keeps its text.',
            icon: 'A flick shrinks the alert to its icon until the next one, and a later flick switches screens.'
        },
        one: {
            keep: 'The alert keeps its text after a flick.',
            icon: 'A flick shrinks the alert to its icon until the next one.'
        }
    };
    var ALERT_FLICK_DOUBLE_HINTS = {
        many: {
            keep: 'A double flick switches screens, and the alert keeps its text.',
            icon: 'A double flick shrinks the alert to its icon until the next one, and a later double flick '
                + 'switches screens.'
        },
        one: {
            keep: 'The alert keeps its text after a double flick.',
            icon: 'A double flick shrinks the alert to its icon until the next one.'
        }
    };

    /**
     * How many flicks in a row dismiss a big alert (docs/adr/0012-big-alerts-answer-a-flick.md):
     * two, or three while Double flick to switch is on (doubleFlick), when the watch takes a pair's
     * second flick as the action and the third as the dismissal. The watch follows that switch
     * whether or not the page shows its row. After a flick's hints (alertFlickHint) and Double flick
     * to dismiss's label (alertFlickDismissLabel) both say this count.
     * @param {Object} S Live settings state.
     * @returns {number} 2 or 3.
     */
    function dismissFlicks(S) {
        return S.doubleFlick ? 3 : 2;
    }

    /**
     * After a flick's hint, in the rain alert's dialog and in a countdown's (hint resolver
     * 'alertFlickHint'; docs/adr/0012-big-alerts-answer-a-flick.md): what a flick does to the big
     * alert with the choice the row shows, by Double flick to switch (doubleFlick), which the
     * watch follows whether or not the page shows its row, and by the watchface's screens
     * (when-resolver 'manyScreens', screens-page.js; several where it isn't loaded). How many
     * flicks in a row dismiss it (dismissFlicks) follows, only while Double flick to dismiss is on
     * (flickDismisses).
     * @param {Object} S Live settings state.
     * @param {Object} env Platform env.
     * @param {{value: string}} args The row's shown value: 'keep' or 'icon'.
     * @returns {string} The hint.
     */
    function alertFlickHint(S, env, args) {
        var manyScreens = PConf.whenResolvers.get('manyScreens');
        var hints = (S.doubleFlick ? ALERT_FLICK_DOUBLE_HINTS : ALERT_FLICK_HINTS)[
            !manyScreens || manyScreens(S, env) ? 'many' : 'one'];
        var hint = args && args.value === 'icon' ? hints.icon : hints.keep;
        if (!thresholds.flickDismisses(S)) { return hint; }
        return hint + ' To dismiss it until the next one, flick ' + dismissFlicks(S) + ' times in a row.';
    }
    PConf.hintResolvers.register('alertFlickHint', alertFlickHint);

    /**
     * Double flick to dismiss's label, on the Your alerts card (label resolver
     * 'alertFlickDismissLabel'; docs/adr/0012-big-alerts-answer-a-flick.md, the amendments of
     * 2026-12-06): the flicks in a row that dismiss a big alert (dismissFlicks).
     * @param {Object} S Live settings state.
     * @returns {string} The label.
     */
    function alertFlickDismissLabel(S) {
        return dismissFlicks(S) === 3 ? 'Triple flick to dismiss' : 'Double flick to dismiss';
    }
    PConf.hintResolvers.register('alertFlickDismissLabel', alertFlickDismissLabel);

    /**
     * Whether a placed item cannot show, wherever it is placed: Rain while the radar is off.
     * @param {Object} S Live settings state.
     * @param {string} code An on-demand.js ITEMS code.
     * @returns {boolean} True when it cannot show (alerts-schema.js rainRadarOffNote says why).
     */
    function onDemandBlocked(S, code) {
        return code === 'rain' && radarOff(S);
    }

    /**
     * The rows of an item's Shows on grid (alerts-schema.js showsOnRows; a checklist): one per
     * status bar the watch draws (on-demand.js barExists, the rule the Status bars pane's
     * bar gates RADAR_BAR_WHEN / HEALTH_BAR_WHEN state), in the page's order. Each row
     * names its two side lists in meta.keys (Left, Right), the lists its ticks read and
     * write (reset-status-defaults.js onDemandTick). A bar no screen shows keeps an inert
     * row that says so. While the item
     * cannot show at all (onDemandBlocked: Rain with the radar off) the rows go inert and
     * keep their ticks; the Rain sheet's box says why.
     * @param {Object} S Live settings state.
     * @param {Object} env Platform env.
     * @param {{code: string}} args The item.
     * @returns {Array<Array>} [label, value, meta] options.
     */
    function onDemandBars(S, env, args) {
        var inert = onDemandBlocked(S, args.code);
        var out = [];
        onDemand.PAGE_BARS.forEach(function (b) {
            var bar = b.bar;
            var reason = null;
            if (!onDemand.barExists(S, bar, env)) {
                // A bar this watch can never draw (no radar or health on aplite-class
                // hardware) has no row; one whose view is merely off is shown inert, with
                // the reason, so the grid always lists the same bars.
                reason = barOffReason(S, bar, env);
                if (reason === null) { return; }
            }
            var meta = {keys: onDemand.SIDES.map(function (side) { return onDemand.itemsKey(bar, side); })};
            if (inert || reason) { meta.disabled = true; }
            if (reason) { meta.desc = reason; }
            out.push([screens.barName(S, bar), bar, meta]);
        });
        return out;
    }

    /**
     * Why a bar is not drawn, for its inert Shows on row: no screen shows it, by its name. null
     * for a bar this watch cannot draw at all, and a bar 4 to 6 not made (no row then: screens.js
     * offered).
     * @param {Object} S Live settings state.
     * @param {string} bar An on-demand.js BARS bar.
     * @param {Object} env Platform env.
     * @returns {?string} The reason.
     */
    function barOffReason(S, bar, env) {
        var kind = screens.KIND_OF_BAR[bar];
        return kind && screens.offered(kind, S, env) ? 'No screen shows ' + screens.barName(S, bar) : null;
    }
    PConf.optionsResolvers.register('onDemandBars', onDemandBars);

    /**
     * A bar's Alerts nav row on the Status bars pane (its summary; a tap opens the Alerts
     * tab): per side, the icons of the placed items that can show, in priority order (the
     * Alerts tab's), each side one unbreakable run ("Left" + icons, "Right" + icons;
     * shell.html .ico-run), so a narrow phone wraps between the sides, never inside one.
     * Each icon carries its item's name (role img), so a screen reader reads "Left
     * Bluetooth Rain Right Battery".
     * Blocked items (Rain with the radar off) are left out, as the watch
     * leaves them out; when every placed item is blocked the row says so. With nothing
     * placed, args.where alone ("None"). The names are on-demand.js ITEMS constants, never
     * settings: the engine prints a hint as raw HTML.
     * @param {Object} S Live settings state.
     * @param {Object} env Platform env (unused).
     * @param {{bar: string, where: string}} args The bar (an on-demand.js BARS bar) and the
     *     schema's text for a bar with nothing placed.
     * @returns {string} The hint HTML.
     */
    function onDemandBarIcons(S, env, args) {
        var runs = [], placed = false;
        onDemand.SIDES.forEach(function (side) {
            var icons = '';
            onDemand.parse((S || {})[onDemand.itemsKey(args.bar, side)]).forEach(function (code) {
                placed = true;
                if (onDemandBlocked(S, code)) { return; }
                var item = onDemand.ITEMS[onDemand.itemIndex(code)];
                var svg = PConf.icons ? PConf.icons.get(item.icon) : null;
                if (svg) {
                    icons += '<span class="lbl-ico" role="img" aria-label="' + item.label + '">' + svg + '</span>';
                }
            });
            if (icons) { runs.push('<span class="ico-run">' + (side === 'left' ? 'Left ' : 'Right ') + icons + '</span>'); }
        });
        if (!placed) { return args.where; }
        return runs.length ? runs.join(' ') : 'None of the alerts placed here can show.';
    }
    PConf.hintResolvers.register('onDemandBarIcons', onDemandBarIcons);

    /**
     * Whether a bar that shows the Battery item also shows the watch battery in a slot
     * (the Watch battery glyph or its percentage, any position): the watch then leaves the
     * item out while that slot stays visible (status_on_demand.c battery_slots), whatever
     * the item's Look.
     * @param {Object} S Live settings state.
     * @param {Object} env Platform env.
     * @returns {boolean}
     */
    function batteryBesideSlot(S, env) {
        var positions = [['Left', 'left'], ['Mid', 'mid'], ['Right', 'right']];
        for (var b = 0; b < onDemand.BARS.length; b++) {
            var bar = onDemand.BARS[b];
            if (onDemand.sideOf(S, bar.bar, 'battery', env) === null) { continue; }
            for (var p = 0; p < positions.length; p++) {
                var slotKey = bar.prefix + positions[p][0];
                var code = statusLineCatalog.resolveSelection(S[slotKey], S, env,
                    {slotKey: slotKey, position: positions[p][1]});
                if (code === 'battery') { return true; }
            }
        }
        return false;
    }

    /**
     * The Battery row's live text: "At 10% or below" (the warn level the watch is sent,
     * on its charge step — on-demand.js batteryLevel), " · Icon + value" for that Look,
     * and " · Hidden while a battery slot shows the charge" while a bar it is ticked on
     * shows the watch battery in a slot. The item stays ticked either way.
     * @param {Object} S Live settings state.
     * @param {Object} env Platform env.
     * @returns {string} The hint.
     */
    function onDemandBatteryText(S, env) {
        var st = S || {};
        if (!onDemand.placedAnywhere(st, 'battery', env)) { return NOT_PLACED; }
        var text = 'At ' + onDemand.batteryLevel(st, env) + '% or below';
        if (onDemand.batteryShowsValue(st)) { text += ' · Icon + value'; }
        if (batteryBesideSlot(st, env)) { text += ' · Hidden while a battery slot shows the charge'; }
        return withPlacement(text, st, 'battery', env);
    }
    PConf.hintResolvers.register('onDemandBatteryText', onDemandBatteryText);

    // The Bluetooth row's rule per btIcons value (its dialog's Show when).
    var BT_SHOW_TEXT = {disconnected: 'When disconnected', connected: 'When connected',
        both: 'Always', none: 'Never'};

    /**
     * The Bluetooth row's live text: when the icon shows (by btIcons), plus
     * " · Vibrates on disconnect" while vibe is on — also while the item is ticked on no
     * bar, because the vibration does not depend on the tick.
     * @param {Object} S Live settings state.
     * @param {Object} env Platform env.
     * @returns {string} The hint.
     */
    function onDemandBluetoothText(S, env) {
        var st = S || {};
        var vibe = st.vibe === true ? ' · Vibrates on disconnect' : '';
        if (!onDemand.placedAnywhere(st, 'bt', env)) { return NOT_PLACED + vibe; }
        return withPlacement((BT_SHOW_TEXT[st.btIcons] || BT_SHOW_TEXT.disconnected) + vibe, st, 'bt', env);
    }
    PConf.hintResolvers.register('onDemandBluetoothText', onDemandBluetoothText);

    /**
     * A settings-less item's live text (Quiet time): its rule, or "Not in any status
     * bar".
     * @param {Object} S Live settings state.
     * @param {Object} env Platform env.
     * @param {{code: string, text: string}} args The item and its rule.
     * @returns {string} The hint.
     */
    function onDemandPlainText(S, env, args) {
        return onDemand.placedAnywhere(S, args.code, env) ? withPlacement(args.text, S, args.code, env) : NOT_PLACED;
    }
    PConf.hintResolvers.register('onDemandPlainText', onDemandPlainText);

    /**
     * @param {*} hour A stored hour ('0'..'23').
     * @param {number} fallback The hour for an unparseable value.
     * @returns {string} e.g. '7:00'
     */
    function hourText(hour, fallback) {
        var h = parseInt(hour, 10);
        return (isNaN(h) ? fallback : h) + ':00';
    }

    /**
     * The Sleep row's live text: the Battery saver's hours (the phone's IS_SLEEPING
     * window, which the Z's follow), or where to switch the saver on.
     * @param {Object} S Live settings state.
     * @param {Object} env Platform env.
     * @returns {string} The hint.
     */
    function onDemandSleepText(S, env) {
        var st = S || {};
        if (!onDemand.placedAnywhere(st, 'snooze', env)) { return NOT_PLACED; }
        if (st.sleepNightEnabled === false) { return 'Battery saver is off (Watchface › Style)'; }
        return withPlacement('During the Battery saver hours, ' + hourText(st.sleepStartHour, 0) + '–'
            + hourText(st.sleepEndHour, 7), st, 'snooze', env);
    }
    PConf.hintResolvers.register('onDemandSleepText', onDemandSleepText);

    /**
     * The Moon phase row's live text: the days it shows on by the Show label its sheet offers
     * ("At full moon"), then " · Today + tomorrow" by its Days label when the day before such a
     * moon shows it too (the default, Today, adds nothing), then where it shows. The settings are
     * the contract's reading (on-demand.js moonItem), so an unknown value reads as the default
     * the phone bakes with; only the schema's option labels are interpolated (the engine prints
     * hints as raw HTML).
     * @param {Object} S Live settings state.
     * @param {Object} env Platform env.
     * @param {{shows: Array<Array<string>>, days: Array<Array<string>>}} args The sheet's option
     *     lists (alerts-schema.js MOON_SHOW_OPTIONS, DAYS_OPTIONS).
     * @returns {string} The hint.
     */
    function onDemandMoonText(S, env, args) {
        var st = S || {};
        if (!onDemand.placedAnywhere(st, 'moon', env)) { return NOT_PLACED; }
        var moon = onDemand.moonItem(st);
        var text = optionLabel(args.shows, moon.show);
        if (moon.days !== onDemand.DEFAULTS.moonItemDays) { text += ' · ' + optionLabel(args.days, moon.days); }
        return withPlacement(text, st, 'moon', env);
    }
    PConf.hintResolvers.register('onDemandMoonText', onDemandMoonText);
})();
