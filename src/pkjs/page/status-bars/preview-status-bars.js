// src/pkjs/page/status-bars/preview-status-bars.js — ES5, WebView (+ Node for tests). The status bars'
// pictures: one bar's three slots as sample values, left, middle and right (barPicture: the
// Status bars tab's Your status bars card draws each bar with it inside the row a tap on which
// opens the bar's dialog, and a bar's dialog draws its bar large), and the preview pinned above
// every slot dialog (block 'statusBarsPreview'): the bar the dialog was opened from, else every
// bar the watch draws right now, one line each. They are pictures alone: no slot takes a tap of
// its own (the owner's, 2026-11-14: a tap on a slot hid that a bar has more settings).
//
// The readings are SAMPLES (a fixed afternoon: 18°, wind 12 now / 30 at its peak, UV 3 …),
// but the TEXT is the watch's: each sample goes through the code that prints the real
// reading — slot-text.js and status-pair.js for the phone-baked kinds (Value selection,
// Order, Separator and its spacing, Show unit and whether it fits the slot's bytes, the
// unit giving way to the wind arrow), date-format.js' copy of the watch's date formats
// for the date slot (month + year where the bar's view shows a calendar, the full date
// where it doesn't), and the watch's own shapes for the kinds it renders itself (steps
// '6.2k', sleep '7h12'). Which item a slot holds is the catalog's own resolution
// (status-line-catalog.js resolveSelection — defaults and availability included), and
// which bars exist is on-demand.js barExists, the rule the Status bars tab gates its
// cards by — for the Watch and Forecast bars only where a view of the layout seats
// them, for the Radar and Health bars wherever a screen shows them. The
// watch draws an icon beside most items; the preview shows the page's copy of each
// (status-slot-icons.js) where the watch it draws for has one (slotIcon).
/* global PConf, VIEW_CYCLE */
(function () {
    var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
        : (typeof window !== 'undefined' && window.PConf) ? window.PConf
        : null;
    var NODE = typeof require !== 'undefined';
    var catalog = NODE ? require('../../status-bars/domain/status-line-catalog.js') : window.StatusLineCatalog;
    // A bar's name (screens.js barName), read when a row is drawn: screens.js loads after this
    // file's dependencies and before the page draws.
    var screens = NODE ? require('../../layout/domain/screens.js') : window.Screens;
    var onDemand = NODE ? require('../../status-bars/domain/on-demand.js') : window.OnDemand;
    var esc = NODE ? require('../../config-ui/lib/html.js').esc : PConf.html.esc;
    var previewInk = (NODE ? require('../settings/preview-svg.js') : window.PreviewSvg).previewInk;
    var slotText = NODE ? require('../../status-bars/domain/slot-text.js') : window.SlotText;
    // Today's high and low's short form, its high alone (status-pair.js highAloneForm), and its
    // steps before it (highLowSteps).
    var statusPair = NODE ? require('../../status-bars/domain/status-pair.js') : window.StatusPair;
    // Whether a slot's text holds one of the pair's marks (watch-text.js hasMark).
    var watchText = NODE ? require('../layout/watch-text.js') : window.WatchText;
    // Whether the watch prints a slot's value in bold: Bold values (status-thresholds.js
    // boldAll), for an item with a bold cell (itemKindId).
    var statusThresholds = NODE ? require('../../alerts/domain/status-thresholds.js') : window.StatusThresholds;
    var batteryDays = NODE ? require('../../status-bars/domain/battery-days.js') : window.BatteryDays;
    var condition = NODE ? require('../../weather/domain/condition.js') : window.Condition;
    var utf8 = NODE ? require('../../lib/utf8.js') : window.Utf8;
    var dateFormat = NODE ? require('../../calendar/domain/date-format.js') : window.DateFormat;
    var VC = NODE ? require('../../layout/domain/view-cycle.js') : VIEW_CYCLE;
    // The Plugin value slot's text and icon: the value read last (plugin-value-page.js barText,
    // barIcon).
    var pluginValuePage = NODE ? require('./plugin-value-page.js') : window.PluginValuePage;
    // A status icon id's outline on the page (status-slot-icons.js outlineOfIcon) and the watch's
    // drawing of it (pixel-icon.js keyOfIcon).
    var slotIcons = NODE ? require('./status-slot-icons.js') : window.StatusSlotIcons;
    var pixelIcon = NODE ? require('../weather/pixel-icon.js') : window.PixelIcon;
    // The drawing an item's Icon pick puts in place of its own (slot-icons.js pickOf).
    var iconPicks = NODE ? require('../../status-bars/domain/slot-icons.js') : window.SlotIcons;

    // The bars in the page's order, each with the view-cycle status source a screen's row
    // seats it by (view-cycle.js barOfSource, read back); the Watch bar is the top strip
    // (src: null).
    var SRC_OF_BAR = {};
    for (var src = 1; VC.barOfSource(src); src++) { SRC_OF_BAR[VC.barOfSource(src)] = src; }
    var BARS = onDemand.PAGE_BARS.map(function (b) {
        return {bar: b.bar, src: b.bar === 'top' ? null : SRC_OF_BAR[b.bar]};
    });
    // The sample readings, in the units the payload carries them in: temperatures in °F
    // (18° / feels 16° / dew 9° C, today's high and low 21° and 11° C), the day-max kinds as
    // [now, today's peak] in each wind unit's whole numbers (kph 12/30, the same wind in mph and
    // knots).
    var SAMPLE = {
        tempF: 64.4,
        feelsF: 60.8,
        dewF: 48.2,
        highF: 69.8,
        lowF: 51.8,
        // The humidity now and this hour's precipitation amount in tenths of a mm (0.2 mm): a dry,
        // partly cloudy afternoon.
        humidity: 56,
        rainAmount: 2,
        // A partly cloudy afternoon.
        condition: condition.names('partly', false),
        // The days the watch battery has left, as another app estimates them.
        batteryDays: 5,
        uv: [3, 7],
        aqi: [42, 58],
        wind: {kph: [12, 30], mph: [7, 19], knots: [6, 16]},
        gust: {kph: [20, 45], mph: [12, 28], knots: [11, 24]},
        // The sun and moon slots: the next sunrise or sunset, a sunset (also the next of the four,
        // Sunrise/sunset's Shows: Both), the dusk after it (its Shows: Dawn and dusk), a day of
        // 12 h 38 min, and a waning gibbous moon (slot-text.js MOON_PHASES' 5), 89 % lit, three days
        // after the full moon and 26 days before the next.
        sunset: [19, 14],
        dusk: [19, 52],
        dayLength: 12 * 60 + 38,
        moon: {phase: 5, lit: 0.89, fullInDays: 26}
    };

    /**
     * The sample's moon as slot-text.js moonText reads it: the next full moon `fullInDays` days
     * after today.
     * @param {Date} now Today.
     * @returns {{phase: number, lit: number, fullDay: Date}}
     */
    function sampleMoon(now) {
        var m = SAMPLE.moon;
        return {phase: m.phase, lit: m.lit,
            fullDay: new Date(now.getFullYear(), now.getMonth(), now.getDate() + m.fullInDays)};
    }

    /**
     * The icon Sunrise/sunset's sample packs by the slot's Shows, as the bake picks it (sky-slots.js
     * iconOf): for the default, the sun the watch points at the next sunrise or sunset; else the
     * Shows' evening turn, the dusk or the sun pointed down at the sunset (slot-text.js sunEvening).
     * @param {string} shows The slot's Shows (slot-text.js sunShows).
     * @returns {number} A catalog ICONS id.
     */
    function sunSampleIcon(shows) {
        return shows === 'sun' ? catalog.ICONS.DRAWN_SUN : slotText.sunTurnIcon(slotText.sunEvening(shows));
    }

    /**
     * The status icon id a slot's sample draws, as the bake picks it: the Plugin value's the form its
     * icon takes for the value read last (plugin-value-page.js barIcon), the Moon phase's the
     * sample's moon in the slot's Look, as the north sees it (slot-text.js moonIcon), Sunrise/sunset's
     * the one its Shows shows, an item's with an Icon pick the pick (slot-icons.js pickOf), every
     * other slot's its catalog item's (status-line-catalog.js byCode).
     * @param {string} code The slot's item.
     * @param {Object} S Settings.
     * @param {string} [slotKey] The slot's settings key: the Plugin value's icon and Sunrise/sunset's
     *     Shows are the slot's.
     * @param {Object} [env] Platform env: aplite's Sunrise/sunset has no Shows.
     * @returns {number} A catalog ICONS id.
     */
    function sampleIcon(code, S, slotKey, env) {
        var item;
        if (catalog.holdsValues(code)) { return pluginValuePage.barIcon(S, slotKey); }
        if (code === 'moon') { return slotText.moonIcon(SAMPLE.moon.phase, S); }
        if (code === 'sun') { return sunSampleIcon(slotText.sunShows(S, slotKey, env)); }
        var pick = iconPicks.pickOf(code, S, env);
        if (pick !== null) { return pick; }
        item = catalog.byCode(code);
        return item ? item.icon : catalog.ICONS.NONE;
    }

    /**
     * A day-max kind's sample numbers as wire-units' dayMaxShown would pick them for
     * the kind's Value selection: the reading (Now, the default), the day's peak alone
     * (Day max) or both (Both). The sample's peak is today's, so it carries no mark.
     * @param {string} code 'uv' | 'wind' | 'gust' | 'aqi'.
     * @param {Object} S Settings.
     * @returns {{now: ?number, peak: ?number, nextDay: boolean}} The picked numbers.
     */
    function dayMaxShown(code, S) {
        var nums = SAMPLE[code];
        if (code === 'wind' || code === 'gust') {
            nums = nums[S.windUnits === 'mph' ? 'mph' : S.windUnits === 'knots' ? 'knots' : 'kph'];
        }
        var mode = S[code + 'SlotDisplay'];
        var shown = {now: nums[0], peak: null, nextDay: false};
        if (mode === 'max' || mode === 'both') { shown.peak = nums[1]; }
        if (mode === 'max') { shown.now = null; }
        return shown;
    }

    /**
     * Whether a wind or gust slot draws its direction arrow (status-lines.js
     * arrowSector, the sample having a bearing): its Show wind direction toggle is on,
     * the slot shows the current reading (Day max alone prints the peak, not the wind
     * the arrow describes), and the watch has the arrow at all (not aplite). The slot's
     * unit leaves the arrow its byte; packLine then appends it only into a free one.
     * @param {string} code The slot's item.
     * @param {Object} S Settings.
     * @param {Object} [env] Platform env.
     * @returns {boolean}
     */
    function arrowDue(code, S, env) {
        if (code !== 'wind' && code !== 'gust') { return false; }
        if (env && env.platform === 'aplite') { return false; }
        return Boolean(S[code + 'SlotDirection']) && dayMaxShown(code, S).now !== null;
    }

    /**
     * Whether the slot shows the arrow after its text: due, and a byte still free
     * (status-lines.js packLine: a text that fills the cap leaves it out).
     * @param {string} code The slot's item.
     * @param {string} text The slot's text (sample).
     * @param {Object} S Settings.
     * @param {Object} [env] Platform env.
     * @param {number} cap The slot's byte cap.
     * @returns {boolean}
     */
    function arrowShown(code, text, S, env, cap) {
        return arrowDue(code, S, env) && utf8.byteLength(text) < cap;
    }

    /**
     * Whether a view puts a calendar on screen — the watch's layout_full_date rule
     * (appendix/view_spec.h) turned round: a calendar top band with rows to show (a 2- or
     * 3-row tier). Without one the date slot carries the full date.
     * @param {?Object} spec One view-cycle ViewSpec.
     * @returns {boolean}
     */
    function calendarShown(spec) {
        return Boolean(spec) && spec.top === VC.TOP_CAL
            && (spec.tier === VC.TIER_COMPACT || spec.tier === VC.TIER_FULL);
    }

    /**
     * The first view of the cycle that seats a bar — the Watch bar any view whose top
     * strip shows, a status bar a view with it in a status row.
     * @param {Array<?Object>} views The view cycle (view-cycle.js resolveViewCycle).
     * @param {{src: ?number}} b A BARS entry.
     * @returns {?Object} The ViewSpec, or null when no view shows the bar.
     */
    function barView(views, b) {
        for (var i = 0; i < views.length; i++) {
            var v = views[i];
            if (!v) { continue; }
            if (b.src === null ? !v.stripOff : (v.statusUpper === b.src || v.statusLower === b.src)) {
                return v;
            }
        }
        return null;
    }

    /**
     * The date slot's text as the watch prints it (status_row.c format_status_date):
     * month + year while a calendar is on screen, the full date otherwise, each in its
     * format picker's choice, day and month in the Holiday region's order. Aplite's
     * lean twin keeps the original two formats whatever is picked.
     * @param {Object} S Settings.
     * @param {Object} [env] Platform env.
     * @param {Date} now Today.
     * @param {boolean} fullDate Whether the bar's view shows no calendar.
     * @returns {string} e.g. 'Oct 2026', '03.10.26'
     */
    function dateText(S, env, now, fullDate) {
        var aplite = Boolean(env && env.platform === 'aplite');
        if (!fullDate) { return dateFormat.formatMonthYear(now, aplite ? 'auto' : S.dateSlotMonthFormat); }
        return dateFormat.formatFullDate(now, aplite ? 'auto' : S.dateSlotFullFormat,
            dateFormat.dateMonthFirst(S));
    }

    /**
     * The date slot's short form, as the watch formats it with the date (status_row.c
     * format_status_date): the date in the shorter format its format falls back to where the
     * slot cannot show it whole (date-format.js MONTH_SHORT / FULL_SHORT). None on aplite,
     * whose lean twin cuts the date as before.
     * @param {Object} S Settings.
     * @param {Object} [env] Platform env.
     * @param {Date} now Today.
     * @param {boolean} fullDate Whether the bar's view shows no calendar.
     * @returns {string} e.g. 'Oct', '3.10.'; '' for none.
     */
    function dateShortText(S, env, now, fullDate) {
        if (env && env.platform === 'aplite') { return ''; }
        if (!fullDate) { return dateFormat.formatMonthYearShort(now, S.dateSlotMonthFormat); }
        return dateFormat.formatFullDateShort(now, S.dateSlotFullFormat, dateFormat.dateMonthFirst(S));
    }

    /**
     * What the bake carries in the watch battery's text for the sample's days
     * (battery-days.js slotText): none for the percentage alone, the days, or the pair
     * around the place of the percentage. At an edge slot's cap in every slot, as the bake
     * carries it (status-lines.js).
     * @param {Object} S Settings.
     * @returns {string}
     */
    function batteryCarried(S) {
        return batteryDays.slotText(SAMPLE.batteryDays, S, catalog.CAPS.EDGE_TEXT_MAX);
    }

    /**
     * One slot's sample text, exactly as the watch would print the sample reading.
     * @param {string} code The catalog item the slot shows.
     * @param {Object} S Settings.
     * @param {{cap: number, env: Object, now: Date, fullDate: boolean, slotKey: string}}
     *     [ctx] The slot's byte cap (absent = an edge slot's), the platform, today (absent
     *     = the clock's), whether its bar's view shows no calendar, and its settings key
     *     (the countdown's target date).
     * @returns {string} Plain text ('' for an empty slot or the battery glyph).
     */
    function sample(code, S, ctx) {
        var c = ctx || {};
        var cap = typeof c.cap === 'number' ? c.cap : catalog.CAPS.EDGE_TEXT_MAX;
        var now = c.now || new Date();
        // Another app's value, a Plugin value slot's or an app slot's: no sample would fit every
        // plugin, so the value read last where the watch still shows it, else what the watch shows
        // without one ('--').
        if (catalog.holdsValues(code)) { return pluginValuePage.barText(S, cap, c.slotKey); }
        switch (code) {
        case 'temp':
            return slotText.tempText(slotText.formatTemp(SAMPLE.tempF, S),
                slotText.formatTemp(SAMPLE.feelsF, S), S, cap);
        case 'wind':
        case 'gust':
        case 'uv':
        case 'aqi':
            return slotText.dayMaxText(code, dayMaxShown(code, S), null, S, cap, arrowDue(code, S, c.env));
        case 'pollen': return '1';
        case 'pressure':
            return slotText.withUnit('1013', slotText.unitEnabled(S, 'pressureSlotUnit') ? 'hPa' : '', cap);
        case 'dew':
            return slotText.withUnit(slotText.formatTemp(SAMPLE.dewF, S),
                slotText.unitEnabled(S, 'dewSlotUnit') ? slotText.DEGREE : '', cap);
        // The three from the Provider's other readings, as status-lines.js formatValue prints them.
        case 'highLow':
            return slotText.highLowText(slotText.formatTemp(SAMPLE.highF, S), slotText.formatTemp(SAMPLE.lowF, S), S,
                cap);
        case 'humidity': return slotText.percentText(SAMPLE.humidity);
        case 'rainAmount': return slotText.rainAmountText(SAMPLE.rainAmount);
        // By the slot's Shows, its evening's turn: the sunset, or the dusk after it (slot-text.js
        // sunEvening), today.
        case 'sun':
            var evening = SAMPLE[slotText.sunEvening(slotText.sunShows(S, c.slotKey, c.env))];
            return slotText.sunTurnText(new Date(now.getFullYear(), now.getMonth(), now.getDate(), evening[0],
                evening[1]), now.getTime(), S, cap);
        case 'dayLength': return slotText.dayLengthText(SAMPLE.dayLength);
        case 'moon': return slotText.moonText(sampleMoon(now), S, cap, now.getTime());
        case 'date': return dateText(S, c.env, now, Boolean(c.fullDate));
        case 'week': return 'W' + slotText.isoWeek(now);
        case 'city': return 'Berlin';
        // As the bake prints it: no text in the Icon look; the name, with its short form
        // after catalog.ALT_SEP where the slot has the bytes (barSlots splits them).
        case 'condition':
            if (slotText.conditionLook(S, c.env) === 'icon') { return ''; }
            return slotText.conditionText(SAMPLE.condition, cap, c.env, slotText.conditionName(S));
        case 'countdown':
            return slotText.formatCountdown(c.slotKey ? S[catalog.countdownKey(c.slotKey)] : undefined, now,
                slotText.unitEnabled(S, 'countdownSlotUnit'), cap);
        // The watch-rendered kinds, in status_row.c format_live_value's shapes.
        case 'steps': return '6.2k';
        case 'distance': return S.distanceUnits === 'imperial' ? '2.6mi' : '4.2km';
        case 'hr': return '64';
        case 'sleep': return '7h12';
        case 'phoneBattery': return '72%';
        // The watch battery: in its Icon look the glyph alone, except on aplite, whose lean
        // twin prints the charge (status_row_aplite.c format_live_value); in its Text and
        // Icon + text looks the percentage, the days the watch has left or both, as the
        // watch draws what the bake carries (battery-days.js; the watch prints its
        // percentage alone while there is no estimate).
        case 'battery':
            if (c.env && c.env.platform === 'aplite') { return '80%'; }
            if (slotText.batteryLook(S, c.env) === 'icon') { return ''; }
            return batteryDays.drawn(batteryCarried(S), '80%');
        default: return '';
        }
    }

    // The items aplite's lean status row draws a glyph for: its bitmap masks
    // (status_row_aplite.c status_mask_for) and the drawn sun arrow. No dew drops,
    // and its battery slot prints the charge as text.
    var APLITE_GLYPHS = {temp: true, wind: true, gust: true, uv: true, aqi: true, pollen: true,
        countdown: true, sun: true};

    /**
     * The glyph a slot's text follows on this watch: the page's copy of the watch's icon
     * (status-slot-icons.js), where the watch draws one. The Status bars tab's rows and the
     * watch pictures (preview-watch.js) both ask here.
     * @param {string} code The slot's item.
     * @param {Object} [env] Platform env.
     * @param {Object} [S] Settings: the weather condition and the two batteries in their
     *     Text look draw none.
     * @param {string} [slotKey] The slot's settings key: the phone battery's Look, the Plugin
     *     value and Sunrise/sunset's Shows are the slot's.
     * @returns {?string} The glyph's <svg>, or null for none.
     */
    function slotIcon(code, env, S, slotKey) {
        if (env && env.platform === 'aplite' && !APLITE_GLYPHS[code]) { return null; }
        if (code === 'condition' && slotText.conditionLook(S, env) === 'text') { return null; }
        if (code === 'phoneBattery' && slotText.phoneBatteryLook(S, slotKey) === 'text') { return null; }
        // The watch battery's Text look is its text alone; its Icon look the battery itself,
        // its Icon + text look the battery before the text.
        if (code === 'battery' && slotText.batteryLook(S, env) === 'text') { return null; }
        // The city draws the current weather's icon before its name (citySlotIcon); the
        // sample's weather is the condition slot's, partly cloudy.
        if (code === 'city') {
            return slotText.cityIcon(S, env) && PConf && PConf.icons && PConf.icons.get
                ? PConf.icons.get('condition') || null : null;
        }
        // The Plugin value's icon is the one picked for it, in the form the value takes; the Moon
        // phase's the sample's moon, or the full moon beside its day, by its Look; Sunrise/sunset's
        // the one its Shows shows; an item's Icon pick the drawing picked: each the outline of the
        // icon its sample draws (sampleIcon).
        if (catalog.holdsValues(code) || code === 'moon' || code === 'sun'
                || iconPicks.pickOf(code, S, env) !== null) {
            return slotIcons.outlineOfIcon(sampleIcon(code, S, slotKey, env));
        }
        return (PConf && PConf.icons && PConf.icons.get && PConf.icons.get(code)) || null;
    }

    // The weather condition slot's glyph on the watch (status-pixels.generated.js keys): the
    // sample's, a partly cloudy afternoon, as the city's weather icon is.
    var CONDITION_DRAWING = 'SUN_CLOUD';

    /**
     * The drawing of a slot's glyph on the watch, by its key (status-pixels.generated.js), for a
     * slot slotIcon draws one in: the watch pictures (preview-watch.js) draw it at the bar's box and
     * seat. It is the drawing of the icon the slot's sample packs (sampleIcon; pixel-icon.js
     * keyOfIcon), the weather's the sample's condition. None for a glyph the watch draws in code
     * (the battery, the sun arrow).
     * @param {string} code The slot's item.
     * @param {Object} S Settings.
     * @param {string} slotKey The slot's settings key: the Plugin value's icon and Sunrise/sunset's
     *     Shows are the slot's.
     * @param {Object} [env] Platform env (sampleIcon's).
     * @returns {?string} The drawing's key, or null for none.
     */
    function slotDrawing(code, S, slotKey, env) {
        if (code === 'condition' || code === 'city') { return CONDITION_DRAWING; }
        return pixelIcon.keyOfIcon(sampleIcon(code, S, slotKey, env));
    }

    /**
     * The item each of one bar's three slots holds, the catalog's resolution (defaults and
     * availability included), without the text barSlots draws for it. screens-page.js
     * fillNewBars reads a bar's slots here to tell one that shows nothing.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {string} bar 'top' | 'forecast' | 'health' | 'radar', or a bar 4 to 6.
     * @returns {Array<{pos: string, key: string, code: string}>} The left, middle and right
     *     slots (pos from status-line-catalog.js SLOT_POSITIONS, key the slot's setting, e.g.
     *     'statusTopLeft'); [] for an unknown bar.
     */
    function barCodes(S, env, bar) {
        var st = S || {}, line = catalog.lineById(bar);
        if (!line) { return []; }
        return line.slots.map(function (key, p) {
            var pos = catalog.SLOT_POSITIONS[p];
            return {pos: pos, key: key, code: catalog.resolveSelection(st[key], st, env, {slotKey: key, position: pos})};
        });
    }

    /**
     * The short form a slot brings for the row to swap in, and whether it takes it only where its
     * own text would be cut, as the watch settles them (status_text_marks.h
     * status_slot_swap_form, LOCKSTEP: scripts/check-row-swap-lockstep.js holds the two to the
     * same answers, test/c/row_swap_dump.c's forms). What the slot brought stays; a text slot that
     * brought none brings its high alone where its text is Today's high and low (status-pair.js
     * highAloneForm). The date and a text with a mark take theirs only where their own text is
     * cut (preview-watch.js swapShortForms), so the pair keeps its low wherever its own text fits.
     * @param {number} kind The slot's kind on the watch (catalog.KINDS, slot-text.js wireKind).
     * @param {string} text Its text.
     * @param {string} brought The short form it brought, '' for none: the one the phone bakes
     *     after catalog.ALT_SEP (the weather condition's short form), or the date's shorter format.
     * @returns {{alt: string, own: boolean}} Its short form, '' for none, and its own bit.
     */
    function swapForm(kind, text, brought) {
        var alt = brought || (kind === catalog.KINDS.TEXT ? statusPair.highAloneForm(text) : '');
        return {alt: alt, own: kind === catalog.KINDS.LIVE_DATE || watchText.hasMark(text)};
    }

    /**
     * One bar's three slots as the watch prints them: the item each holds (barCodes), its
     * sample text and whether the wind arrow follows it. The Status bars tab's rows and the
     * Watchface tab's watch (preview-watch.js) both read their slots here.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {string} bar 'top' | 'forecast' | 'health' | 'radar'.
     * @param {boolean} fullDate Whether the view drawing the bar shows no calendar (the
     *     date slot prints the full date there).
     * @param {Date} [now] Today (absent = the clock's).
     * @returns {Array<{pos: string, key: string, code: string, text: string, alt: string,
     *     own: boolean, steps: !Array<string>, bold: boolean, arrow: boolean, icon: ?string,
     *     drawing: ?string, batteryGlyph: boolean}>}
     *     The left, middle and right slots (pos 'left' | 'mid' | 'right', key the slot's
     *     setting, e.g. 'statusTopLeft'; alt the short form the text brought after
     *     catalog.ALT_SEP, the date's shorter format (dateShortText) or Today's high and low's
     *     high alone (status-pair.js highAloneForm), '' for none; own whether the slot takes it
     *     only where its own text is cut, as the date and Today's high and low do (swapForm
     *     settles both); steps what Today's high and low tries before its
     *     high alone, widest first (status-pair.js highLowSteps), [] for every other slot;
     *     bold whether the watch prints its text in bold, as
     *     every value with Bold values on, except on aplite, which draws no bold;
     *     icon its glyph's <svg>, slotIcon; drawing the watch's drawing of it, slotDrawing;
     *     batteryGlyph whether the watch draws its battery glyph there, drawsBatteryGlyph); [] for
     *     an unknown bar.
     */
    function barSlots(S, env, bar, fullDate, now) {
        var st = S || {}, when = now || new Date();
        var codes = barCodes(st, env, bar);
        var boldAll = statusThresholds.boldAll(st) && !(env && env.platform === 'aplite');
        var slotSample = function (c, cap) {
            return sample(c.code, st, {cap: cap, env: env, now: when, fullDate: fullDate, slotKey: c.key});
        };
        // Each slot's byte cap, as the bake gives it (catalog.textCapAt): the middle slot holds 19
        // bytes, the weather condition's there 20, the edges 8 — the room the unit and pair fit
        // rules measure.
        var caps = codes.map(function (c, p) { return catalog.textCapAt(p, c.code); });
        var texts = codes.map(function (c, p) { return slotSample(c, caps[p]); });
        // An edge slot's weather condition takes the middle slot's room where the whole line
        // still fits, decided as the bake decides it (catalog.widenEdges).
        var bytes = codes.map(function (c, p) { return wireBytes(c.code, texts[p], st, env, caps[p]); });
        var wide = codes.map(function (c, p) {
            return p !== 1 && c.code === 'condition' && !(env && env.platform === 'aplite')
                ? slotSample(c, catalog.CAPS.COND_TEXT_MAX) : null;
        });
        var take = catalog.widenEdges(bytes, wide.map(function (w, p) {
            return w === null ? null : wireBytes(codes[p].code, w, st, env, catalog.CAPS.COND_TEXT_MAX);
        }));
        take.forEach(function (t, p) { if (t) { texts[p] = wide[p]; } });
        return codes.map(function (c, p) {
            var forms = texts[p].split(catalog.ALT_SEP);
            var item = catalog.byCode(c.code);
            var kind = item ? slotText.wireKind(c.code, item, st, env) : catalog.KINDS.EMPTY;
            var form = swapForm(kind, forms[0], c.code === 'date' ? dateShortText(st, env, when, fullDate) : forms[1] || '');
            var icon = slotIcon(c.code, env, st, c.key);
            return {pos: c.pos, key: c.key, code: c.code, text: forms[0], alt: form.alt, own: form.own,
                // What the pair tries before its high alone, as the watch's row measures them
                // (status_row.c swap_in_short_forms): a marked text's, where it brought a short form.
                steps: form.alt && watchText.hasMark(forms[0]) ? statusPair.highLowSteps(forms[0]) : [],
                bold: boldAll && statusThresholds.itemKindId(c.code) >= 0,
                arrow: arrowShown(c.code, forms[0], st, env, caps[p]), icon: icon,
                drawing: icon ? slotDrawing(c.code, st, c.key, env) : null,
                batteryGlyph: drawsBatteryGlyph(c.code, env, st)};
        });
    }

    /**
     * Whether the watch draws its battery glyph in a slot (status_line.h
     * status_slot_draws_battery): the watch battery in its Icon look, or before its text in
     * its Icon + text look. Never on aplite, whose lean row prints the charge.
     * @param {string} code The slot's item.
     * @param {Object} [env] Platform env.
     * @param {Object} [S] Settings.
     * @returns {boolean}
     */
    function drawsBatteryGlyph(code, env, S) {
        return code === 'battery' && !(env && env.platform === 'aplite') && slotText.batteryLook(S, env) !== 'text';
    }

    /**
     * A slot's bytes on the wire as the bake packs them (status-lines.js packLine): its three
     * header bytes, and a text slot's value and wind arrow byte.
     * @param {string} code The catalog item. @param {string} text Its sample (sample()).
     * @param {Object} S Settings. @param {Object} env Platform env. @param {number} cap Its cap.
     * @returns {number}
     */
    function wireBytes(code, text, S, env, cap) {
        var item = catalog.byCode(code);
        // A kind the watch draws from its own readings carries no bytes.
        if (!item || !catalog.kindHasText(slotText.wireKind(code, item, S, env))) { return 3; }
        // The watch battery's value is what the bake carries (the days, with the one-byte
        // place of the percentage in a pair), not the text the watch draws from it.
        var value = code === 'battery' ? batteryCarried(S) : (text || '');
        return 3 + utf8.byteLength(value) + (arrowShown(code, text, S, env, cap) ? 1 : 0);
    }

    /**
     * Whether a slot's glyph is one of the weather condition's (status_line.h
     * status_icon_is_weather_glyph): the condition's own, the city's weather icon, and the glyph
     * an item draws from them (the catalog's icon: the precipitation amount's rain cloud).
     * @param {string} code The slot's item.
     * @returns {boolean}
     */
    function weatherIcon(code) {
        if (code === 'condition' || code === 'city') { return true; }
        var item = catalog.byCode(code);
        return Boolean(item) && item.icon >= catalog.ICONS.COND_SUN && item.icon <= catalog.ICONS.COND_WIND;
    }

    // Today's high and low's marks (the catalog's MARK_HIGH and MARK_LOW): the watch draws a
    // triangle in each one's place, pointing up before the high and down before the low, as flat
    // as these, a third of the digits' height (status_text_marks.h).
    var MARK_PATHS = {};
    MARK_PATHS[catalog.MARK_HIGH] = 'M4.5 0 9 5H0z';
    MARK_PATHS[catalog.MARK_LOW] = 'M0 0h9L4.5 5z';

    /**
     * A slot's text as HTML: escaped, with its marks drawn as the watch draws them (MARK_PATHS).
     * @param {string} text The text the watch shows.
     * @returns {string} HTML.
     */
    function textHtml(text) {
        var out = '', run = '', i, ch;
        for (i = 0; i < text.length; i++) {
            ch = text.charAt(i);
            if (Object.prototype.hasOwnProperty.call(MARK_PATHS, ch)) {
                out += esc(run) + '<svg class="sbp-mk" viewBox="0 0 9 5" aria-hidden="true"><path d="' + MARK_PATHS[ch]
                    + '"></path></svg>';
                run = '';
            } else {
                run += ch;
            }
        }
        return out + esc(run);
    }

    /**
     * One slot of a row, as the watch prints it: its icon, its text and the wind arrow; an
     * empty slot is blank, as on the watch.
     * @param {{pos: string, key: string, code: string, text: string, arrow: boolean}} c The
     *     slot (barSlots).
     * @returns {string} HTML.
     */
    function slotCell(c) {
        // (c.text is the text the watch shows: watchSlots swapped in the short forms.)
        var arrow = c.arrow ? '<span class="sbp-arr" aria-hidden="true">↗</span>' : '';
        // The weather icons (the condition's, the city's, and the condition's rain cloud the
        // precipitation amount draws) are detailed: a size up from the other glyphs, so they read
        // as well beside their text.
        var wx = weatherIcon(c.code);
        var lead = c.icon ? '<span class="sbp-ico' + (wx ? ' sbp-wx' : '') + '" aria-hidden="true">' + c.icon
            + '</span>' : '';
        var body = c.code === 'empty' ? '' : lead + textHtml(c.text) + arrow;
        return '<span class="sbp-v sbp-' + c.pos + '">' + body + '</span>';
    }

    /**
     * The pictures' frame: the watch's screen in its theme's ink. The watch draws the bars in
     * its theme's ink (status_row.c: theme_fg() on the theme's background), so a light theme
     * previews black on white, except on a watch without the light polarity (aplite), which
     * always draws white on black. Spans throughout, so a picture may sit inside a button (the
     * Your status bars card's rows).
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {string} cls Its classes.
     * @param {string} label Its accessible name.
     * @param {string} inner Its rows.
     * @returns {string} HTML
     */
    function frame(S, env, cls, label, inner) {
        var ink = previewInk(env && env.themePolarity === false ? 'dark' : S.theme);
        ensureStyle();
        return '<span class="' + cls + '" role="img" aria-label="' + esc(label)
            + '" style="--sbp-bg:' + ink.bg + ';--sbp-fg:' + ink.fg + ';--sbp-dim:' + ink.rgba('0.5') + ';--sbp-line:'
            + ink.rgba('0.12') + '">' + inner + '</span>';
    }

    /**
     * One bar's picture: its three slots as the watch prints them (barSlots), the date slot as
     * the first view showing the bar shows it. The Your status bars card draws each bar with it,
     * dimmed while no screen shows the bar (opts.dim); a bar's dialog draws its bar large
     * (opts.big).
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {string} bar An on-demand.js BARS bar.
     * @param {{big: boolean, dim: boolean}} [opts] How it is drawn.
     * @returns {string} HTML ('' for an unknown bar)
     */
    /**
     * A bar's slots with the text the watch shows in each: the short forms swapped in where
     * the watch's row would cut a text (preview-watch.js barLabels, the watch pictures' own
     * layout), so a picture never prints a name the watch has shortened.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {string} bar The bar.
     * @param {?Object} view The first screen showing the bar (barView). @param {Date} now Today.
     * @returns {Array<Object>} The slots (barSlots), each text as the watch shows it.
     */
    function watchSlots(S, env, bar, view, now) {
        var slots = barSlots(S, env, bar, !calendarShown(view), now);
        var watch = NODE ? require('../layout/preview-watch.js') : window.PreviewWatch;
        if (!watch || typeof watch.barLabels !== 'function') { return slots; }
        var labels = watch.barLabels(S, env, bar, view, slots);
        return slots.map(function (c) {
            return c.pos in labels && c.code !== 'empty' && c.text ? Object.assign({}, c, {text: labels[c.pos]}) : c;
        });
    }

    function barPicture(S, env, bar, opts) {
        var st = S || {}, o = opts || {}, b = null;
        BARS.forEach(function (x) { if (x.bar === bar) { b = x; } });
        if (!b) { return ''; }
        var view = barView(VC.resolveViewCycle(st, env), b);
        var cells = watchSlots(st, env, bar, view, new Date()).map(slotCell).join('');
        return frame(st, env, 'sbp one' + (o.big ? ' big' : '') + (o.dim ? ' dim' : ''), screens.barName(st, bar),
            '<span class="sbp-row">' + cells + '</span>');
    }

    /**
     * The block pinned above a slot's dialog: the bar it was opened from (opts.from, that bar's
     * dialog), else one row per bar the watch draws now, its name and three sample slots.
     * @param {Object} S Live settings state.
     * @param {Object} env Platform env.
     * @param {Object} [userData] Page userData (unused).
     * @param {{dialog: boolean, from: ?string}} [opts] dialog: pinned above a dialog; from: the
     *     sheet id of the dialog it was opened from (engine renderEditModal).
     * @returns {string} HTML ('' when no bar exists).
     */
    function statusBarsPreview(S, env, userData, opts) {
        var st = S || {}, rows = '';
        var from = screens.barOfSheet(opts && opts.from);
        if (from) { return barPicture(st, env, from, {big: true}); }
        var views = VC.resolveViewCycle(st, env);
        var now = new Date();
        BARS.forEach(function (b) {
            var optional = b.bar !== 'top' && b.bar !== 'forecast';
            if (optional && !onDemand.barExists(st, b.bar, env)) { return; }
            // The Radar and Health bars (and a made bar 4 to 6) show while a screen shows
            // them, as their cards on the tab do (on-demand.js barExists). The Watch and Forecast bars show only
            // where a view seats them (Weather only without health has no top strip
            // anywhere).
            var view = barView(views, b);
            if (!view && !optional) { return; }
            // Each row by its bar's name (screens.js barName), the label column without the
            // trailing " bar" every default name has ("Forecast", a "Wind bar" as "Wind").
            var name = screens.barName(st, b.bar);
            var cells = watchSlots(st, env, b.bar, view, now).map(slotCell).join('');
            rows += '<span class="sbp-row"><span class="sbp-n">' + esc(name.replace(/ bar$/i, '')) + '</span>' + cells
                + '</span>';
        });
        if (!rows) { return ''; }
        return frame(st, env, 'sbp', 'Status bars preview', rows);
    }

    // The preview's look, injected once: the watch's screen in its theme's ink (the
    // --sbp-* properties the block sets inline; the dark theme's as the fallback), rows
    // split by a hairline. The side slots take their text's width and the middle one the
    // rest, centred, as on the watch (whose middle slot holds 19 bytes to the sides' 8).
    // A slot's glyph sits on the text's line at the text's size.
    // It sits in a pinned frame that carries a preview's padding (shell.html .pin-blk),
    // which the negative margins cancel, as a preview SVG's do (preview-svg.js svgFrame).
    var CSS = '.sbp{display:block;background:#000;background:var(--sbp-bg,#000);padding:4px 12px;margin:-12px -16px -14px}'
        + '.sbp-row{display:grid;grid-template-columns:58px auto minmax(0,1fr) auto;column-gap:6px;'
        + 'align-items:center;'
        + 'padding:7px 0;border-top:1px solid #1C1C1E;border-top-color:var(--sbp-line,#1C1C1E)}'
        + '.sbp-row:first-child{border-top:none}'
        + '.sbp-n{font:700 10px Inter,sans-serif;letter-spacing:.05em;text-transform:uppercase;color:#7C808A;'
        + 'color:var(--sbp-dim,#7C808A)}'
        + '.sbp-v{font:700 13px Inter,sans-serif;letter-spacing:-.01em;color:#FFFFFF;color:var(--sbp-fg,#FFFFFF);white-space:nowrap;'
        + 'overflow:hidden;text-overflow:ellipsis;min-width:0}'
        + '.sbp-left{text-align:left}.sbp-mid{text-align:center}.sbp-right{text-align:right}'
        + '.sbp-ico{display:inline-block;width:12px;height:12px;margin-right:2px;vertical-align:-1px}'
        + '.sbp-ico svg{display:block;width:100%;height:100%}'
        + '.sbp-ico.sbp-wx{width:16px;height:16px;margin-right:3px;vertical-align:-3px}'
        + '.sbp-arr{margin-left:1px}'
        // Today's high and low's triangles: their middle on the digits' (the cap's centre, about
        // .36em up), a blank column's worth each side.
        + '.sbp-mk{display:inline-block;width:.5em;height:.28em;margin:0 .07em;vertical-align:.22em;fill:currentColor}'
        // One bar's picture (barPicture): its own rounded strip, no name column; large in its
        // dialog; dimmed while no screen shows it.
        + '.sbp.one{margin:0;padding:0 10px;border-radius:9px}'
        + '.sbp.one .sbp-row{grid-template-columns:auto minmax(0,1fr) auto}'
        + '.sbp.big{padding:6px 14px;border-radius:12px}'
        + '.sbp.big .sbp-v{font-size:17px}'
        + '.sbp.big .sbp-ico{width:15px;height:15px}'
        + '.sbp.big .sbp-ico.sbp-wx{width:20px;height:20px;vertical-align:-4px}'
        + '.sbp.dim{opacity:.55}';
    /**
     * Inject the preview's stylesheet (id 'sbp-style') once; nothing outside a DOM or when
     * it is already there.
     * @returns {void}
     */
    function ensureStyle() {
        if (typeof document === 'undefined' || !document.getElementById || document.getElementById('sbp-style')) { return; }
        var el = document.createElement('style');
        el.id = 'sbp-style';
        el.textContent = CSS;
        document.head.appendChild(el);
    }

    if (PConf && PConf.blocks) { PConf.blocks.register('statusBarsPreview', statusBarsPreview); }
    var api = {statusBarsPreview: statusBarsPreview, barPicture: barPicture, sample: sample, arrowDue: arrowDue,
        arrowShown: arrowShown, calendarShown: calendarShown, barCodes: barCodes, barSlots: barSlots,
        swapForm: swapForm, slotIcon: slotIcon, drawsBatteryGlyph: drawsBatteryGlyph};
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    // The page: the Watchface tab's watch reads the slots too (preview-watch.js).
    if (typeof window !== 'undefined') { window.PreviewStatusBars = api; }
})();
