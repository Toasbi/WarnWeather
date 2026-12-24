// src/pkjs/page/alerts/alerts-schema.js — ES5, PKJS-parsed. The Alerts tab's part of the
// settings schema: the Your alerts card (its intro and reset, Double flick to dismiss and the
// Default view note) and the item rows under it, the dialog behind every row (Battery,
// Bluetooth, Quiet time, Battery saver, Rain, the five metric alerts and the Moon phase, each
// leading with its Shows on grid), every bar's side lists' hidden items, and the pieces the other
// tabs show: a bar's Alerts row (Status bars pane) and the Bluetooth icon's choices (aplite's
// Watch bar). A dialog says what is special about its alert; what holds for all of them (when an
// alert shows, how a full bar makes room) stands once, in the first card's intro.
// It reads the shared gates (schema-gates.js) and the level group (level-rows-schema.js),
// never schema.js, so the dependency points one way. Plain CommonJS with an unguarded
// require(), like schema.js itself: the schema is built in PKJS and reaches the page as
// data.
var STATUS_THRESHOLDS = require('../../alerts/domain/status-thresholds.js');
// On demand: the items, the side keys and their defaults (the phone's reading too).
var ON_DEMAND = require('../../status-bars/domain/on-demand.js');
var gates = require('../settings/schema-gates.js');
var ON_DEMAND_WHEN = gates.ON_DEMAND_WHEN;
var FINE_BATTERY_WHEN = gates.FINE_BATTERY_WHEN;
var sectionLink = gates.sectionLink;
var levelRowsSchema = require('./level-rows-schema.js');
// Where each weather alert's default levels come from, by its key stem.
var LEVEL_NOTES = require('./level-notes-schema.js');
// The Countdowns card and its dialogs (countdown alerts from plugins).
var countdownSchema = require('./countdown-schema.js');
var ALERT_VOICE = levelRowsSchema.ALERT_VOICE;
var nextDayMarkOptions = levelRowsSchema.nextDayMarkOptions;
var levelLead = levelRowsSchema.levelLead;
var levelLook = levelRowsSchema.levelLook;

// The rain alert's two choices, named once: the Rain sheet's rows offer them and the
// card row's hint (alerts-page.js rainAlertHint) prints the picked ones by these labels. The
// window's segmented control uses the short labels; the card row keeps the long ones.
var RAIN_WINDOW_OPTIONS = [['Within 30 min', '30'], ['Within 60 min', '60'], ['Within 2 hours', '120']];
var RAIN_WINDOW_SEGMENTS = [['30 min', '30'], ['60 min', '60'], ['2 hours', '120']];
var RAIN_LOOK_OPTIONS = [['Icon', 'icon'], ['Icon + minutes', 'minutes'], ['Text', 'text']];

/**
 * An item's Shows on card, the first of its dialog: the grid, one row per status bar the watch
 * draws, each with a Left and a Right tick for that side's list (alerts-page.js onDemandBars; a
 * checklist, config-ui lib/checklist.js), under any boxed notes on why the item may not show. A tap
 * goes to on-demand.js through the grid's writer (reset-status-defaults.js onDemandTick: tickOn /
 * untickFrom), which keeps the list in priority order and the item on one side of the bar. The grid
 * has no messageKey: it stores nothing of its own.
 * @param {string} code An on-demand.js ITEMS code.
 * @param {string} [merge] A metric alert's value as its intro names it (e.g. 'the UV
 *     index'): the card then adds the merge into the slot that shows that value
 *     (status_on_demand.c). Rain and the System info items never merge.
 * @param {Object[]} [notes] The item's own boxed notes, before the Default view's.
 * @returns {Object[]} The card's items.
 */
function showsOnRows(code, merge, notes) {
    return [{
        type: 'subheader',
        text: 'Shows on',
        intro: 'Select where it shows, one side per bar.' + (merge ? ' If the slot on that side already shows '
            + merge + ', the alert colors that slot instead.' : '')
    }].concat(notes || [], [{
        type: 'checklist',
        label: 'Shows on',
        captionsOnly: true,
        check: code,
        writeWith: 'onDemandTick',
        columns: [{label: 'Left'}, {label: 'Right'}],
        optionsFrom: {resolver: 'onDemandBars', args: {code: code}}
    }, defaultViewNote()]);
}
/**
 * Under a Shows on grid while the Default view shows no bar with Alerts on it
 * (when-resolvers.js defaultViewLacksOnDemand): where the fix is. A fresh object per call.
 * @returns {Object} The info-box staticText.
 */
function defaultViewNote() {
    return {
        type: 'staticText',
        style: 'info',
        text: 'This doesn’t show on your Default screen, which has no Watch bar. Select a bar that screen shows.',
        showWhen: {when: 'defaultViewLacksOnDemand'}
    };
}
/**
 * The when-leaf "the item shows on a status bar" (page/settings/when-resolvers.js
 * onDemandPlaced: on-demand.js placedAnywhere, the reading the wire packs).
 * @param {string} code An on-demand.js ITEMS code.
 * @returns {Object} The showWhen predicate.
 */
function onDemandPlacedWhen(code) {
    return {when: 'onDemandPlaced', args: {code: code}};
}
/**
 * The Rain dialog's box while the radar is off, above its Shows on grid: the rain alert cannot
 * show then (alerts-page.js onDemandBlocked), so the grid's rows go inert and keep their ticks,
 * and this says why. A fresh object per call, like every item.
 * @returns {Object} The info-box staticText.
 */
function rainRadarOffNote() {
    return {
        type: 'staticText',
        style: 'info',
        text: 'The rain alert needs the rain radar. Turn it on in '
            + gates.DATA_SOURCES_LINK + '.',
        showWhen: {key: 'radarEnabled', eq: false}
    };
}
/**
 * The rain alert's dialog (sheetId alertRain), opened from the Rain row in the Alerts tab's
 * Weather alerts card: its Shows on card, with the boxes on why it cannot show yet (the radar off,
 * or Rain on no bar), then its Alert card: the time window, the Look, Replace slot text and, where
 * big alerts answer a flick, After a flick. It has no switch: a tick in its Shows on grid is the
 * switch. The look's and the window's defaults are the contract's (status-thresholds.js rainAlert),
 * so the page hydrating a key and the packer reading it absent never disagree.
 * @returns {Object} Schema section (sheetOnly).
 */
function rainAlertSheet() {
    return {
        sheetOnly: true,
        sheetId: 'alertRain',
        showWhen: ON_DEMAND_WHEN,
        title: 'Rain alert',
        // The watch shows it while rain falls now, whatever the window, and hides it while
        // the radar is snoozed for the Battery saver hours (rain_countdown.c).
        intro: 'Shows when rain is due at your location, and while it rains. It stays hidden during the Battery '
            + 'saver hours.',
        items: showsOnRows('rain', null, [rainRadarOffNote(), rainNotPlacedNote()]).concat([
            {type: 'subheader', text: 'Alert'}, {
            type: 'segmented',
            messageKey: 'rainCountdownHorizon',
            label: 'Time window',
            defaultValue: String(STATUS_THRESHOLDS.rainAlert(null).horizonMin),
            options: RAIN_WINDOW_SEGMENTS,
            hint: 'How far ahead to look for rain. Radar forecasts change often, so a shorter window gives fewer '
                + 'false alarms.'
        }, {
            // How the rain alert draws. 'text' is the "Rain in 12'" the strip always
            // showed. The watch resolves the rain entry itself, so this rides the Clay
            // message (thresholds blob byte 34), not the phone's bake.
            type: 'segmented',
            messageKey: 'rainAlertDisplay',
            label: 'Look',
            defaultValue: STATUS_THRESHOLDS.rainAlert(null).look,
            options: RAIN_LOOK_OPTIONS,
            hintByValue: {
                minutes: 'For example, <b>12\'</b> until the rain starts, or <b>+20\'</b> until it stops.',
                text: 'For example, <b>Rain in 12\'</b>, or <b>Rain for 20\'</b> while it rains.'
            }
        }, {
            // Whether the rain alert takes the place of the status slot on its side while it
            // shows (on, the default) or sits beside it, the slot giving way only when the bar
            // runs out of room (the make-room ladder). Rain alone has this: the metric alerts
            // always sit beside their slot. It rides the thresholds blob's
            // alerts byte (status-wire.js RAIN_REPLACE_BIT; the watch's on_demand.h
            // od_replace_slots); the default is the contract's (status-thresholds.js rainAlert).
            // Named as a countdown's own switch (countdown-schema.js).
            type: 'toggle',
            messageKey: 'rainAlertReplacesSlot',
            label: 'Replace slot text',
            defaultValue: STATUS_THRESHOLDS.rainAlert(null).replacesSlot,
            hintByValue: {
                'true': 'While it shows, it covers the slot on its side.',
                'false': 'It sits beside the slot on its side.'
            }
        },
        // What a flick does to the rain alert while its Text look makes it a big alert
        // (docs/adr/0012-big-alerts-answer-a-flick.md). It rides the Rain item's byte in
        // CLAY_OD_EXTRA_UINT8 (status-wire.js OD_EXTRA_RAIN_FLICK_ICON_BIT); the default is the
        // contract's (status-thresholds.js rainAlert).
        gates.alertFlickRow('rainAlertFlick', STATUS_THRESHOLDS.rainAlert(null).flick,
            {key: 'rainAlertDisplay', eq: 'text'})])
    };
}
/**
 * The Rain dialog's box while the radar runs but Rain is ticked on no bar: the icon has
 * nowhere to show, and the grid right below is the fix. A fresh object per call.
 * @returns {Object} The info-box staticText.
 */
function rainNotPlacedNote() {
    return {
        type: 'staticText',
        style: 'info',
        text: 'The rain alert isn’t on any status bar yet. To show it, select a side below.',
        showWhen: {all: [{key: 'radarEnabled', ne: false}, {not: onDemandPlacedWhen('rain')}]}
    };
}
// The Days of an item that looks ahead, named once: a metric alert's sheet and the Moon phase's
// offer them, and the card rows' hints (alerts-page.js alertLevelsHint, onDemandMoonText) print
// a pick by its label. The values are the contract's (on-demand.js DAYS, pinned by a test);
// 'tomorrow' is "Today + tomorrow", never tomorrow alone: today always wins.
var DAYS_OPTIONS = [['Today', 'today'], ['Today + tomorrow', 'tomorrow']];
/**
 * A metric alert's contract code, found by its key stem (status-thresholds.js
 * ALERT_KINDS), so the sheet reads its defaults through the contract's own readers.
 * @param {string} keyStem Kind key stem, e.g. 'Uv'.
 * @returns {string} The alert's code, e.g. 'uv'.
 */
function alertCodeOf(keyStem) {
    for (var i = 0; i < STATUS_THRESHOLDS.ALERT_KINDS.length; i++) {
        if (STATUS_THRESHOLDS.ALERT_KINDS[i].key === keyStem) { return STATUS_THRESHOLDS.ALERT_KINDS[i].code; }
    }
    // Runs once at load: a stem the contract lacks fails the build/tests here rather
    // than shipping a sheet whose defaults read another alert's.
    throw new Error('alertSheet: no contract alert for ' + keyStem);
}
/**
 * "This item looks ahead to tomorrow" as a showWhen predicate that resolves exactly as the
 * contract reads its Days (status-thresholds.js alertDays, on-demand.js moonItem): with
 * "Today + tomorrow" the default, anything but a stored 'today' (absent or unknown) reads as
 * looking ahead; with 'today' the default, only a stored 'tomorrow' does.
 * @param {string} daysKey The item's Days key, e.g. 'alertUvDays'.
 * @param {string} defaultDays What the contract reads an absent or unknown Days as.
 * @returns {Object} The showWhen predicate.
 */
function looksAheadWhen(daysKey, defaultDays) {
    return defaultDays === 'tomorrow' ? {key: daysKey, ne: 'today'} : {key: daysKey, eq: 'tomorrow'};
}
/**
 * One metric alert's dialog (sheetId alert<Stem>), opened from its row in the Alerts tab's
 * Weather alerts card: its intro, its Shows on card, then the Alert levels card: the slider with
 * the note on the default levels for the unit or scale in effect, the Look, and under More options
 * the Days with the tomorrow mark, the warn look and its colours. The levels' ONE home (the slot
 * dialog points here). It has no switch: a tick in its Shows on grid is the switch. The phone bakes
 * an entry into the ALERT_ENTRIES_UINT8 tuple only for a kind placed on a bar whose day — today,
 * or with Days "Today + tomorrow" tomorrow — reaches its warn level (status-wire.js bakedAlerts),
 * so the Look, the Days and the mark ride renderSignature(), not the Clay message.
 * @param {Object} kind The kind's ALERT_KINDS entry.
 * @returns {Object} Schema section (sheetOnly).
 */
function alertSheet(kind) {
    var key = 'alert' + kind.keyStem;
    var code = alertCodeOf(kind.keyStem);
    return {
        sheetOnly: true,
        sheetId: key,
        showWhen: ON_DEMAND_WHEN,
        title: kind.title + ' alert',
        // The entry fires on the highest value left today, so the morning icon for an afternoon peak is
        // by design (status-wire.js alertReading); a kind with one level a day speaks of that level.
        intro: 'Shows the ' + kind.iconName + ' icon when ' + (kind.daySubject
            ? kind.daySubject + ' reaches your warn level.'
            : kind.subject + ' reaches your warn level now or later today.'),
        introNotes: kind.introNotes || [],
        items: showsOnRows(code, kind.subject).concat(levelLead(kind.keyStem,
            kind.graphLine ? graphLineVoice(kind.graphLine) : ALERT_VOICE,
            {resolver: 'levelNote', args: {notes: LEVEL_NOTES[kind.keyStem]}}, null), [{
            type: 'segmented',
            messageKey: key + 'Display',
            label: 'Look',
            // Icon + value by default (the owner, 2026-10-04; status-thresholds.js
            // enabledAlerts reads an absent key the same way, and migrations/
            // alert-defaults.js moves the stored 'icon' of every earlier install).
            defaultValue: 'value',
            options: [['Icon', 'icon'], ['Icon + value', 'value']]
        }, {
            // Whether tomorrow's peak may make the alert active once nothing left today
            // reaches warn (bakedAlerts: today always wins, one entry per alert, drawn at
            // tomorrow's own level). The default is the contract's reading of an absent
            // key, so the page hydrating the key and the phone reading it absent never
            // disagree.
            type: 'segmented',
            messageKey: key + 'Days',
            label: 'Days',
            defaultValue: STATUS_THRESHOLDS.alertDays(null, code),
            options: DAYS_OPTIONS,
            more: true,
            hintByValue: {
                tomorrow: 'If today stays below your warn level but tomorrow reaches it, the alert shows for '
                    + 'tomorrow, with the mark below.'
            }
        }, {
            // How a tomorrow entry marks its day: the slot's "Tomorrow's peak mark"
            // choices (nextDayMarkOptions — the contract's ALERT_NEXT_DAY_MARKS are
            // pinned to them), the watch drawing it before the value or after the
            // icon alone. Only a look-ahead alert reads it, so it shows only then.
            type: 'select',
            messageKey: key + 'NextDayMark',
            label: 'Tomorrow\'s mark',
            defaultValue: STATUS_THRESHOLDS.alertNextDayMark(null, code),
            options: nextDayMarkOptions(),
            hintByValue: {
                none: 'An alert for tomorrow looks the same as one for today.'
            },
            joinPrevious: true,
            more: true,
            showWhen: looksAheadWhen(key + 'Days', STATUS_THRESHOLDS.ALERT_DAYS_DEFAULT)
        }], levelLook(kind.keyStem, ALERT_VOICE, null, undefined, false, true))
    };
}
// The weather alerts' rows and dialogs, in the card's order: the page's presentation of the
// contract's metric alerts (status-thresholds.js ALERT_KINDS, which owns which alerts exist and
// their order; test/page/settings/config-schema.test.js pins this list to it). `title` names both of
// a kind's dialogs (its alert's here, its slot's — status-bars-schema.js alertSlotSheet); `subject` and
// `iconName` feed the alert's intro; `daySubject`, on a kind with one level a day (pollen:
// status-wire.js alertReading reads today's band), names that level; `graphLine` names the kind's
// graph line, where one can follow the levels; `introNotes` are more paragraphs of its intro.
var ALERT_KINDS = [
    {keyStem: 'Gust', label: 'Wind gusts', title: 'Wind gusts', subject: 'the gust speed', iconName: 'gust',
        icon: 'gust', graphLine: 'gust'},
    {keyStem: 'Uv', label: 'UV index', title: 'UV index', subject: 'the UV index', iconName: 'UV',
        icon: 'uv', graphLine: 'UV'},
    // AQI looks ahead only on an hourly forecast (AQI_DAY_PEAKS): WAQI — the default source, and
    // Auto whenever a station answers — has none, so alertReading judges the current reading and
    // no tomorrow entry is ever baked (wire-units dayMaxTomorrow reads null).
    {keyStem: 'Aqi', label: 'Air quality', title: 'Air quality (AQI)', subject: 'the air quality index',
        iconName: 'air quality', icon: 'aqi', introNotes: [{
            showWhen: {key: 'aqiSource', ne: 'openmeteo'},
            text: 'WAQI, which Auto mostly reads, has no forecast, so with it only the current reading counts. To '
                + 'look ahead, select Open-Meteo for Air quality in ' + gates.DATA_SOURCES_LINK + '.'
        }]},
    {keyStem: 'Pollen', label: 'Pollen', title: 'Pollen', subject: 'the pollen level', iconName: 'pollen',
        daySubject: 'today’s pollen level', icon: 'pollen'},
    {keyStem: 'Wind', label: 'Wind speed', title: 'Wind speed', subject: 'the wind speed', iconName: 'wind',
        icon: 'wind', graphLine: 'wind'}
];
/**
 * The Alert levels card's words for a kind whose graph line can follow the levels too (its Visible
 * values: Alert, forecast-lines-schema.js), with the way to the graphs.
 * @param {string} line The line's name, e.g. 'UV'.
 * @returns {Object} ALERT_VOICE with the longer intro.
 */
function graphLineVoice(line) {
    return Object.assign({}, ALERT_VOICE, {
        intro: ALERT_VOICE.intro + ' So does a graph’s ' + line + ' line with Visible values set to Alert, in '
            + sectionLink('graphStyle', 'Watchface › Graphs') + '.'
    });
}
/**
 * A bar's Alerts row, after its three slots: a nav row to the Alerts tab's list of alerts (its
 * System info, Weather alerts and Sky cards), storing nothing (the owner, 2026-10-01). Its
 * summary shows the icons of the items placed on each side ("Left" + icons, "Right" + icons;
 * alerts-page.js onDemandBarIcons), or "None". No key and no Edit button: each item's sheet on
 * the Alerts tab places it.
 * @param {string} prefix The bar's key prefix, e.g. 'statusTop'.
 * @param {?Object} barWhen The bar's gate (RADAR_BAR_WHEN …), or null.
 * @returns {Object} The row.
 */
function onDemandRow(prefix, barWhen) {
    var bar = null;
    ON_DEMAND.BARS.forEach(function (b) { if (b.prefix === prefix) { bar = b.bar; } });
    // A nav row: its summary shows the icons of the alerts placed on each side, and a tap
    // brings the list of alerts, where each alert's dialog places it, into view.
    return {
        type: 'button',
        label: 'Alerts',
        gotoTab: {section: 'onDemandItems'},
        navNote: 'Alerts',
        hintFrom: {resolver: 'onDemandBarIcons', args: {bar: bar, where: 'None'}},
        showWhen: gates.bothWhen(ON_DEMAND_WHEN, barWhen)
    };
}
/**
 * Every bar's side lists (status<Bar>OnDemand<Left|Right>Items), never drawn: the ONE item
 * per key, which hydrates and serializes it. The Shows on grids write the lists through
 * on-demand.js (showsOnRows), not through these items. In BARS order, left then right.
 * A section of their own: the engine's join look-ahead counts a hidden item as a row, so
 * hidden items between drawn rows would change their dividers.
 * @returns {Object} Schema section (sheetOnly, never opened).
 */
function onDemandListsSection() {
    var items = [];
    ON_DEMAND.BARS.forEach(function (b) {
        ON_DEMAND.SIDES.forEach(function (side) {
            var key = ON_DEMAND.itemsKey(b.bar, side);
            items.push({type: 'hidden', messageKey: key, defaultValue: ON_DEMAND.DEFAULTS[key]});
        });
    });
    return {sheetOnly: true, sheetId: 'odLists', showWhen: ON_DEMAND_WHEN, items: items};
}
/**
 * The Battery item's warn level on one platform family: a one-thumb slider in the watch's
 * charge steps (5 % on emery, which reports the charge that finely, 10 % elsewhere). The
 * two rows share the key and are gated apart; a stored 5/15/25 shows on the 10 % slider at
 * the next step up (the `single` snap-up — on-demand.js batteryLevel, what the phone sends).
 * The slider and batteryLevel agree only inside 5..30: a level outside it, which only a
 * hand-edited blob can hold, shows at the nearest bound (the slider's clamp: '31' as 30,
 * '0' on emery as 5) but is sent as 10 (batteryLevel's fallback) until the thumb moves.
 * @param {number} step 5 | 10.
 * @param {Object} showWhen The row's platform gate.
 * @returns {Object} Schema item.
 */
function batteryLevelRow(step, showWhen) {
    return {
        type: 'range',
        single: true,
        messageKey: 'batteryLowLevel',
        label: 'Warn level',
        min: step,
        max: ON_DEMAND.BATTERY_LEVEL_MAX,
        step: step,
        unit: '%',
        defaultValue: ON_DEMAND.DEFAULTS.batteryLowLevel,
        showWhen: showWhen
    };
}
/**
 * The Battery item's dialog (sheetId odBattery): its Shows on card, its warn level
 * and its Look. No colours: the icon's fill follows the charge like the Watch battery
 * slot's.
 * @returns {Object} Schema section (sheetOnly).
 */
function batterySheet() {
    return {
        sheetOnly: true,
        sheetId: 'odBattery',
        showWhen: ON_DEMAND_WHEN,
        title: 'Battery',
        // The stand-in rule (status_on_demand.c battery_slots): a bar that shows the
        // watch battery in any slot leaves the item out until the make-room order has
        // hidden that slot, whatever the item's Look.
        intro: 'Shows the battery icon while your watch’s battery is at or below the warn level. On a bar whose '
            + 'battery slot shows the charge, the icon stays hidden.',
        items: showsOnRows('battery').concat([
            {type: 'subheader', text: 'Alert'},
            batteryLevelRow(5, FINE_BATTERY_WHEN),
            batteryLevelRow(10, {not: FINE_BATTERY_WHEN}),
            {
                type: 'segmented',
                messageKey: 'batteryLowDisplay',
                label: 'Look',
                defaultValue: ON_DEMAND.DEFAULTS.batteryLowDisplay,
                options: [['Icon', 'icon'], ['Icon + value', 'value']]
            }
        ])
    };
}
/**
 * The Bluetooth item's dialog (sheetId odBluetooth): its Shows on card, when the icon shows, and
 * the vibration on disconnect. The keys are the ones aplite's Watch bar dialog holds its own
 * copies of.
 *
 * Both rows carry ON_DEMAND_WHEN on the ITEM as well as the section: the engine finds a
 * key's shown copy (findShownItem: the select modal's title, a trigger's relabel) by the
 * item's own gate alone, so without it aplite's "Show Bluetooth icon when" picker would open
 * under this dialog's label. Gated at item level, the two copies are mutually exclusive.
 * @returns {Object} Schema section (sheetOnly).
 */
function bluetoothSheet() {
    return {
        sheetOnly: true,
        sheetId: 'odBluetooth',
        showWhen: ON_DEMAND_WHEN,
        title: 'Bluetooth',
        intro: 'Shows whether your watch is connected to your phone.',
        items: showsOnRows('bt').concat([{type: 'subheader', text: 'Alert'}, {
            type: 'select',
            messageKey: 'btIcons',
            label: 'Show when',
            defaultValue: 'disconnected',
            options: BT_ICON_OPTIONS,
            hintByValue: {
                both: 'The icon is crossed out while disconnected.',
                none: 'Vibrate on disconnect still works.'
            },
            showWhen: ON_DEMAND_WHEN
        }, {
            type: 'toggle',
            messageKey: 'vibe',
            label: 'Vibrate on disconnect',
            // On out of the box, as aplite's copy: the buzz is how a lost phone link gets noticed.
            defaultValue: true,
            // The watch skips the buzz while Quiet Time is on (services/disconnect_vibe.h).
            hint: 'Stays quiet during Quiet Time.',
            joinPrevious: 'loose',
            showWhen: ON_DEMAND_WHEN
        }])
    };
}
// When the Bluetooth icon shows, shared by the Bluetooth dialog and aplite's Watch bar dialog, in the
// words of the Bluetooth row's summary (alerts-page.js BT_SHOW_TEXT).
var BT_ICON_OPTIONS = [['Disconnected', 'disconnected'], ['Connected', 'connected'], ['Always', 'both'], ['Never', 'none']];
/**
 * The dialog of an item without settings (Quiet time, Battery saver): its Shows on card alone, the
 * item's position and nothing else (the owner's call). Quiet time follows the watch's Quiet Time,
 * Battery saver the saver's hours.
 * @param {string} sheetId The sheet, e.g. 'odQuiet'.
 * @param {string} title The sheet's title, the card row's label.
 * @param {string} code The item's on-demand.js ITEMS code.
 * @param {string} intro The sheet's intro: what the item shows and when.
 * @returns {Object} Schema section (sheetOnly).
 */
function placementSheet(sheetId, title, code, intro) {
    return {
        sheetOnly: true,
        sheetId: sheetId,
        showWhen: ON_DEMAND_WHEN,
        title: title,
        intro: intro,
        items: showsOnRows(code)
    };
}
// The Moon phase's Show, named once: its sheet's row offers them and the card row's hint
// (alerts-page.js onDemandMoonText) prints the picked one by its label. The values are the
// contract's (on-demand.js MOON_SHOWS, pinned by a test).
var MOON_SHOW_OPTIONS = [['Always', 'always'], ['At full moon', 'full'], ['At new moon', 'new'],
    ['At new and full moon', 'both']];
/**
 * The Moon phase item's dialog (sheetId odMoon), opened from its row in the Alerts tab's Sky
 * card: its Shows on card, then When: the days it shows on (Show), whether the day
 * before a full or new moon shows that moon (Days) and the mark it then carries on its left
 * (Tomorrow's mark, the watch's STATUS_ALERT_MARK_* codes, drawn left of the moon whatever the
 * mark: status_on_demand.c paint_item). The phone works the moon out from the date and bakes it
 * into the levels word (moon-item.js shownMoon), so a change reaches the watch in the status
 * re-bake when the page closes (status-rebake.js resendStatus), with no fetch: these stay out of
 * renderSignature and off the Clay message. Each default is the contract's (on-demand.js
 * DEFAULTS).
 * @returns {Object} Schema section (sheetOnly).
 */
function moonSheet() {
    return {
        sheetOnly: true,
        sheetId: 'odMoon',
        showWhen: ON_DEMAND_WHEN,
        title: 'Moon phase',
        intro: 'Shows tonight’s moon phase.',
        items: showsOnRows('moon').concat([{type: 'subheader', text: 'When'}, {
            type: 'select',
            messageKey: 'moonItemShow',
            label: 'Show',
            defaultValue: ON_DEMAND.DEFAULTS.moonItemShow,
            options: MOON_SHOW_OPTIONS
        }, {
            type: 'segmented',
            messageKey: 'moonItemDays',
            label: 'Days',
            defaultValue: ON_DEMAND.DEFAULTS.moonItemDays,
            options: DAYS_OPTIONS,
            hintByValue: {
                tomorrow: 'On the day before a full or new moon, the icon shows that moon, with the mark below.'
            }
        }, {
            // The marks alone: the watch draws each left of the moon, the star too.
            type: 'select',
            messageKey: 'moonItemNextDayMark',
            label: 'Tomorrow\'s mark',
            defaultValue: ON_DEMAND.DEFAULTS.moonItemNextDayMark,
            options: nextDayMarkOptions(''),
            hintByValue: {
                none: 'Tomorrow’s moon shows without a mark.'
            },
            joinPrevious: true,
            showWhen: looksAheadWhen('moonItemDays', ON_DEMAND.DEFAULTS.moonItemDays)
        }])
    };
}
/**
 * One Alerts-tab nav row that opens a sheet: a badged `sheet` row (icon + label, the
 * item's live state under the label, its colours as dots where it has any, a chevron).
 * @param {string} sheetId The item's sheet, e.g. 'alertUv'.
 * @param {string} label Row label.
 * @param {string} icon Registered PConf.icons id (status-slot-icons.js).
 * @param {Object} hintFrom The live-state hint resolver ({resolver, args}).
 * @param {Object} editBadgeFrom The badge resolver ({resolver, args}).
 * @returns {Object} Schema item.
 */
function onDemandSheetRow(sheetId, label, icon, hintFrom, editBadgeFrom) {
    var row = {type: 'sheet', sheetId: sheetId, label: label, icon: icon, hintFrom: hintFrom};
    if (editBadgeFrom) { row.editBadgeFrom = editBadgeFrom; }
    // A row whose alert is on no bar reads dimmed (its summary says so).
    row.summaryFaintFrom = {not: onDemandPlacedWhen(ON_DEMAND_CODES[sheetId])};
    return row;
}
// Each Alerts-tab row's on-demand.js ITEMS code, by the sheet it opens.
var ON_DEMAND_CODES = {odBattery: 'battery', odBluetooth: 'bt', odQuiet: 'qt', odSleep: 'snooze',
    alertRain: 'rain', alertGust: 'gust', alertUv: 'uv', alertAqi: 'aqi', alertPollen: 'pollen',
    alertWind: 'wind', odMoon: 'moon'};
/**
 * The Alerts tab's item rows, under the Your alerts card: System info (Battery,
 * Bluetooth, Quiet time and Battery saver), Weather alerts (Rain, then the five metric alerts) and
 * Sky (the Moon phase), every row opening its item's dialog, which leads with where the item
 * shows (its Shows on grid). Every row prints its item's live state. Each sub-header opens a
 * card of its own (engine.js splits the section at it), so each group is one card.
 * @returns {Object[]} The section's items, in order.
 */
function onDemandCardItems() {
    // Every row's summary ends on where its alert shows ("Watch Status Bar, left"), or reads
    // "Not in any status bar" (dimmed) — alerts-page.js appends it to each resolver's text.
    return [
        {type: 'subheader', text: 'System info'},
        onDemandSheetRow('odBattery', 'Battery', 'battery',
            {resolver: 'onDemandBatteryText'}, null),
        onDemandSheetRow('odBluetooth', 'Bluetooth', 'bluetooth',
            {resolver: 'onDemandBluetoothText'}, null),
        // Quiet time and Battery saver have no settings of their own; their sheets place them
        // (the owner, 2026-10-02: "you need a sheet for them then too").
        onDemandSheetRow('odQuiet', 'Quiet time', 'quiet',
            {resolver: 'onDemandPlainText', args: {code: 'qt', text: 'While Quiet Time is on'}}, null),
        onDemandSheetRow('odSleep', 'Battery saver', 'snooze',
            {resolver: 'onDemandSleepText'}, null),
        {type: 'subheader', text: 'Weather alerts'},
        onDemandSheetRow('alertRain', 'Rain', 'rain',
            {resolver: 'rainAlertHint', args: {windows: RAIN_WINDOW_OPTIONS, looks: RAIN_LOOK_OPTIONS}}, null)
    ].concat(ALERT_KINDS.map(function (k) {
        return onDemandSheetRow('alert' + k.keyStem, k.label, k.icon,
            {resolver: 'alertLevelsHint', args: {keyStem: k.keyStem, days: DAYS_OPTIONS}},
            {resolver: 'alertLevelBadge', args: {keyStem: k.keyStem}});
    }), [
        {type: 'subheader', text: 'Sky'},
        onDemandSheetRow('odMoon', 'Moon phase', 'moon',
            {resolver: 'onDemandMoonText', args: {shows: MOON_SHOW_OPTIONS, days: DAYS_OPTIONS}}, null)
    ]);
}
// The Your alerts card's intro: what holds for every alert, said here once. Its last sentence is the
// watch's make-room order (on_demand.c): a crowded side's slots shorten and hide first, then its
// alerts lose their values, then its lowest-priority alert drops, and the priority order is the
// order of this tab's cards and rows (on-demand.js ITEMS).
var ON_DEMAND_INTRO = 'Alerts show at the edges of your status bars, and only while they matter. Tap one to choose '
    + 'where and when it shows. When a bar is full, its slots shorten or hide first, then the alerts lower on this '
    + 'page.';
/**
 * The Alerts tab's cards: Your alerts (its intro; the reset beside the title, which puts back the
 * items' settings and where each shows, blocks.js resetOnDemand, and asks first; Double flick to
 * dismiss on a watch whose big alerts answer a flick; the note while the Default view shows no bar
 * with Alerts on it), the Countdowns card (countdown-schema.js), then the rows (onDemandCardItems),
 * each subheader a card of its own (System info, Weather alerts, Sky). They store nothing but Double
 * flick to dismiss and the countdowns kept; the rows open the dialogs sheetSections builds.
 * @returns {Object[]} Schema sections.
 */
function cardSections() {
    return [{
        id: 'onDemand',
        title: 'Your alerts',
        showWhen: ON_DEMAND_WHEN,
        intro: ON_DEMAND_INTRO,
        labelAction: {action: 'resetOnDemand', label: 'Reset alerts to defaults'},
        items: [{
            // Whether two flicks in a row (three with Double flick to switch) dismiss a big alert,
            // the rain alert's and the countdowns' alike (docs/adr/0012-big-alerts-answer-a-
            // flick.md, the amendments of 2026-12-06): one switch for them all, so it sits on the
            // tab's first card, on the watches where After a flick shows. It rides bit 6 of the
            // Battery item's byte in CLAY_OD_EXTRA_UINT8 (status-wire.js
            // OD_EXTRA_NO_DISMISS_BIT), set while it is off; the default is the contract's
            // (status-thresholds.js flickDismisses). Its label says how many flicks: Triple flick
            // to dismiss while Double flick to switch is on (alertFlickDismissLabel). Its hint
            // says what it dismisses, in a few words (the owner, 6 Dec).
            type: 'toggle',
            messageKey: 'alertFlickDismiss',
            label: 'Double flick to dismiss',
            labelFrom: {resolver: 'alertFlickDismissLabel'},
            defaultValue: STATUS_THRESHOLDS.flickDismisses(null),
            hint: 'Dismisses a countdown or the rain alert until its next one.',
            showWhen: gates.ALERT_FLICK_WHEN
        }, {
            // The Default view the watch runs has no Watch bar and none of the bars
            // it does show carries an item, so no item is drawn there (settings/
            // when-resolvers.js defaultViewLacksOnDemand). Nothing moves the items for the
            // user: the note names the gap and the fix.
            type: 'staticText',
            style: 'info',
            text: 'Alerts don’t show on your Default screen, which has no Watch bar. Open an alert and select a bar '
                + 'that screen shows.',
            showWhen: {when: 'defaultViewLacksOnDemand'}
        }]
    }].concat(countdownSchema.cardSections(), [{
        // System info, Weather alerts, then Sky: each subheader opens a card of its own.
        id: 'onDemandItems',
        showWhen: ON_DEMAND_WHEN,
        items: onDemandCardItems()
    }]);
}
/**
 * The sections behind the card's rows, in the card's order: every bar's side lists' hidden
 * items (onDemandListsSection), then one sheet per item: Battery, Bluetooth, Quiet time,
 * Sleep, Rain, then one per metric alert kind (ALERT_KINDS) holding its Shows on grid,
 * levels, Look and Days (the levels' one home), then the Moon phase, then the countdown dialog
 * and its pickers (countdown-schema.js). schema.js ends the Alerts tab's section list with them,
 * after the cards (cardSections).
 * @returns {Object[]} Schema sections (sheetOnly).
 */
function sheetSections() {
    return [onDemandListsSection(), batterySheet(), bluetoothSheet(),
        placementSheet('odQuiet', 'Quiet time', 'qt',
            'Shows the quiet time icon while Quiet Time is on.'),
        placementSheet('odSleep', 'Battery saver', 'snooze',
            'Shows the sleep icon during the Battery saver hours, which you set in '
                + sectionLink('night', 'Watchface › Style') + '.'),
        rainAlertSheet()].concat(ALERT_KINDS.map(function (k) {
        return alertSheet(k);
    }), [moonSheet()], countdownSchema.sheetSections());
}

module.exports = {
    ALERT_KINDS: ALERT_KINDS,
    DAYS_OPTIONS: DAYS_OPTIONS,
    BT_ICON_OPTIONS: BT_ICON_OPTIONS,
    onDemandRow: onDemandRow,
    cardSections: cardSections,
    sheetSections: sheetSections
};
