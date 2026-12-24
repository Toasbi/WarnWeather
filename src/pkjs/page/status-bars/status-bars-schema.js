// src/pkjs/page/status-bars/status-bars-schema.js — ES5, PKJS-parsed. The status bars: the list of
// your bars, one dialog per bar and one per kind of slot.
// The per-kind "Show unit" defaults come from the catalog's UNIT_TOGGLES
// table (shared with the baker, the reset, and renderSignature).
var STATUS_LINE_CATALOG = require('../../status-bars/domain/status-line-catalog.js');
// The two-value slots' presentation vocabulary: the separator presets, the UV next-day
// marks and the custom separator's length, from the module that PRINTS them into the
// slot text — so every option label is exactly what the watch will show.
var STATUS_PAIR = require('../../status-bars/domain/status-pair.js');
// The status slots' Icon picks: the Icon row's Default.
var SLOT_ICONS = require('../../status-bars/domain/slot-icons.js');
var ON_DEMAND = require('../../status-bars/domain/on-demand.js');
// The longest name a bar or a graph keeps (screens.js cleanName).
var SCREENS = require('../../layout/domain/screens.js');
var NAME_MAX = SCREENS.NAME_MAX;
// The gates and copy links the schema's modules share.
var gates = require('../settings/schema-gates.js');
var HEALTH_SLOT_WHEN = gates.HEALTH_SLOT_WHEN;
var HEALTH_ITEM_WHEN = gates.HEALTH_ITEM_WHEN;
var HR_SLOT_WHEN = gates.HR_SLOT_WHEN;
var SLOT_ICONS_WHEN = gates.SLOT_ICONS_WHEN;
var PLUGINS_WHEN = gates.PLUGINS_WHEN;
var THRESHOLD_WHEN = gates.THRESHOLD_WHEN;
var pollenSourceWhen = gates.pollenSourceWhen;
var feedWhen = gates.feedWhen;
var ON_DEMAND_WHEN = gates.ON_DEMAND_WHEN;
var RADAR_BAR_WHEN = gates.RADAR_BAR_WHEN;
var HEALTH_BAR_WHEN = gates.HEALTH_BAR_WHEN;
var extraBarWhen = gates.extraBarWhen;
var gateAll = gates.gateAll;
var alsoWhen = gates.alsoWhen;
var bothWhen = gates.bothWhen;
var DATA_SOURCES_LINK = gates.DATA_SOURCES_LINK;
// A kind's level group (its Alert levels or Goals: the header, the slider, the warn look
// and the colours), the group's two voices and the next-day mark options
// (page/alerts/level-rows-schema.js), shared with the Alerts tab's alert sheets.
var levelRowsSchema = require('../alerts/level-rows-schema.js');
var GOAL_VOICE = levelRowsSchema.GOAL_VOICE;
var nextDayMarkOptions = levelRowsSchema.nextDayMarkOptions;
var levelRows = levelRowsSchema.levelRows;
// The Alerts tab's schema (page/alerts/alerts-schema.js): its card and sheets, plus what the
// other tabs show of it (a bar's Alerts row, the rain alert's note, the Bluetooth icon's
// choices) and what the alert slot sheets read (the kinds, their codes, the placement
// leaf).
var alertsSchema = require('../alerts/alerts-schema.js');
var ALERT_KINDS = alertsSchema.ALERT_KINDS;
var DAYS_OPTIONS = alertsSchema.DAYS_OPTIONS;
var BT_ICON_OPTIONS = alertsSchema.BT_ICON_OPTIONS;
var onDemandRow = alertsSchema.onDemandRow;
// The Plugin value slots' dialog, one that each slot opens for itself (its rows' lists and texts
// are plugin-value-page.js').
var pluginValueSchema = require('./plugin-value-schema.js');
var appSlotsSchema = require('./app-slots-schema.js');

/**
 * The shared sheet envelope every slot-sheet builder returns: a sheetOnly
 * section reachable only through a slot's Edit button, keyed thresh<Stem>, gated on
 * the thresholds capability (aplite compiles the machinery out).
 * @param {string} keyStem Kind key stem, e.g. 'City'.
 * @param {string} title Catalog label of the slot kind.
 * @param {Object[]} items The sheet's rows.
 * @param {string} [sheetId] The id of an item's own dialog rather than the kind's
 *     (status-line-catalog.js editSheet: the Moon phase's, a phone battery slot's);
 *     thresh<Stem> without it.
 * @returns {Object} Schema section.
 */
function sheetOf(keyStem, title, items, sheetId) {
    return {
        sheetOnly: true,
        sheetId: sheetId || 'thresh' + keyStem,
        showWhen: THRESHOLD_WHEN,
        title: title + ' slot',
        items: items
    };
}

/**
 * A slot item's Icon row (status-line-catalog.js iconPick, slot-icons.js): the drawing every slot
 * set to the item draws in place of its own. Default first, then None, no icon (the owner, 6 Dec:
 * "I want to be able to show no icon in a status slot"), then the Plugin value's icons with one
 * form in their groups, a grid of pictures (slot-icon-page.js). Its hint fits every choice, None
 * too. Under its card's More options (the owner, 5 Dec: "visible when click show more option"), in
 * view where it is its card's only row. No item with the row has a Look row that could drop its
 * icon too: the items with a Look (the weather condition, the Moon phase, the batteries, the slots
 * that hold values) take no pick. Only on a watch that draws a pick (SLOT_ICONS_WHEN: every watch
 * but aplite). The phone bakes the pick into the slot's line, so a change reaches the watch when
 * the page closes (status-rebake.js resendStatus).
 * @param {string} code The item's code, e.g. 'temp'.
 * @param {string} name The item as the dialog's title names it, e.g. 'Temperature'.
 * @param {boolean} inView Whether the row is its card's only one, so in view.
 * @param {Object} [gate] A showWhen the row needs besides SLOT_ICONS_WHEN.
 * @returns {Object} The row.
 */
function slotIconRow(code, name, inView, gate) {
    var row = {
        type: 'select',
        messageKey: STATUS_LINE_CATALOG.slotIconKey(code),
        label: 'Icon',
        hint: 'Your choice applies to every slot set to ' + name + '.',
        defaultValue: SLOT_ICONS.DEFAULT,
        sticky: false,
        optionsFrom: {resolver: 'slotIcons'},
        pictureFrom: {resolver: 'slotIconPicture', glyph: true, args: {code: code}},
        pickGrid: true,
        showWhen: gate ? {all: [SLOT_ICONS_WHEN, gate]} : SLOT_ICONS_WHEN
    };
    if (!inView) { row.more = true; }
    return row;
}
// The wind/gust slots' direction arrow. The arrow flies DOWNWIND (the way the wind is
// blowing), not the meteorological "comes from" bearing the providers report — the
// phone flips it before baking — so the copy has to say which way it points, or half
// the readers will read it backwards. Shared by both slots: one arrow, two kinds.
var WIND_DIRECTION_HINT = 'Draws an arrow after the speed that points the way the ' +
    'wind is blowing now. No arrow is drawn while Day max shows a peak on its own.';
// The two-value slots — Temperature and the day-max kinds in their "Both" mode — print a
// pair in one slot (12|10, 3/7). How the pair reads is chosen per kind, on the rows
// orderRow() and separatorRows() build below that kind's Value selection. The phone
// bakes the text (status-pair.js, through status-lines.js formatValue) and sanitises the
// custom separator there, authoritatively, so the page stores what was typed and needs
// no hook. An absent key reads as the kind's default (status-pair.js defaultSeparator:
// the bar for temperature, the slash for the day-max kinds).
//
// The formatter's fit rule: a pair wider than its slot's byte cap drops its spaces, and
// one still too wide prints with the kind's default separator; a day-max pair still too
// wide shows the reading alone. The default separator is the fit rule's last step, so
// its own hint would read differently: the Separator row explains every value but the
// default (pairFallbackHints).
/**
 * The Separator row's hints: the fit rule, for every value but the kind's default.
 * @param {string} prefix Key prefix: 'temp' | 'uv' | 'wind' | 'gust' | 'aqi'.
 * @param {string} first Sample of the value that leads by default, e.g. '12'.
 * @param {string} second Sample of the other value, e.g. '10'.
 * @param {Array<string>} values Every value the row offers.
 * @returns {Object} hintByValue: value → hint, the default absent.
 */
function pairFallbackHints(prefix, first, second, values) {
    var def = STATUS_PAIR.defaultSeparator(prefix);
    var preset = STATUS_PAIR.SEPARATORS[def];
    // Only a day-max pair can still be too wide in its default form (a mark and two
    // three-digit numbers: '152/»178'); then the slot shows the reading alone.
    var tail = prefix === 'temp' ? '.' : ', and then shows the reading alone.';
    var hint = 'If the pair doesn\'t fit, the slot drops the spaces first, then switches to ' +
        first + preset.mid + second + preset.end + tail;
    var out = {};
    values.forEach(function (value) {
        if (value !== def) { out[value] = hint; }
    });
    return out;
}
// The watch draws slot text in its Gothic system fonts, which cover printable ASCII and
// Latin-1 (the slots already print '°' and '»' from them); the formatter keeps
// only those, then the first two. Spaces are kept, not trimmed: ', ' is a real separator.
/**
 * The Custom separator row's hint. Empty falls back to the kind's default separator.
 * @param {string} prefix Key prefix: 'temp' | 'battery' | 'highLow' | 'uv' | 'wind' | 'gust' | 'aqi'.
 * @param {string} first Sample of the value that leads by default, e.g. '12'.
 * @param {string} second Sample of the other value, e.g. '10'.
 * @returns {string} The hint.
 */
function pairCustomHint(prefix, first, second) {
    var def = STATUS_PAIR.defaultSeparator(prefix);
    var preset = STATUS_PAIR.SEPARATORS[def];
    var empty = def === 'slash' ? 'Leave it empty to use the slash'
        : 'Leave it empty to print ' + first + preset.mid + second + preset.end;
    return 'Up to ' + STATUS_PAIR.CUSTOM_MAX_CHARS + ' characters, spaces included. ' +
        empty + '. The watch keeps only the characters its font can draw ' +
        '(printable ASCII and Latin-1).';
}
/**
 * A two-value slot's Order row: which value leads the pair. Shown only in the kind's
 * "Both" mode — the one mode that prints a pair — and joined tight to the row above,
 * the way every group of rows revealed by a control joins that control.
 * @param {string} prefix Key prefix: 'temp' | 'battery' | 'uv' | 'wind' | 'gust' | 'aqi'.
 * @param {Array<Array<string>>} orderOptions The order pills as [label, value]; the
 *     first one is the default (the order the slot has always printed).
 * @returns {Object} The Order row.
 */
function orderRow(prefix, orderOptions) {
    return {
        type: 'segmented',
        messageKey: prefix + 'SlotOrder',
        label: 'Order',
        defaultValue: orderOptions[0][1],
        options: orderOptions,
        joinPrevious: true,
        more: true,
        showWhen: {key: prefix + 'SlotDisplay', eq: 'both'}
    };
}
/**
 * Build the rows that shape a two-value slot's separator: the separator dropdown, the
 * custom separator it can reveal, and whether spaces flank the separator. All three
 * show only in the kind's "Both" mode and join tight, like the Order row above them.
 *
 * The presets are labelled by EXAMPLE, built on the kind's own sample numbers from the
 * formatter's table: "12(10)" says what a name like "Brackets" would leave the reader
 * to picture, and it cannot disagree with what the slot prints tight. The labels show
 * the tight forms, the table's own; spacing is the toggle below, over every preset
 * alike, so the dropdown stays one entry per separator instead of doubling (with the
 * toggle on, the slot prints the label's spaced form).
 *
 * @param {string} prefix Key prefix: 'temp' | 'battery' | 'highLow' | 'uv' | 'wind' | 'gust' | 'aqi'.
 * @param {string} first Sample of the value that leads by default, e.g. '12'.
 * @param {string} second Sample of the other value, e.g. '10'.
 * @param {Object} [fitHints] The Separator row's hints for a kind whose pair fits its slot
 *     by a rule of its own (the watch battery's: BATTERY_FIT_HINTS); without them, the fit
 *     rule's (pairFallbackHints).
 * @param {boolean} [always] The kind prints its pair in every mode (Today's high and low): its
 *     rows show in view, the custom field while Custom is selected.
 * @returns {Object[]} The separator select, the custom-separator text field, the spacing
 *     toggle.
 */
function separatorRows(prefix, first, second, fitHints, always) {
    var bothWhen = {key: prefix + 'SlotDisplay', eq: 'both'};
    var presets = STATUS_PAIR.SEPARATORS;
    var def = STATUS_PAIR.defaultSeparator(prefix);
    var separators = Object.keys(presets).map(function (value) {
        return [first + presets[value].mid + second + presets[value].end, value];
    }).concat([['Custom', 'custom']]);
    var rows = [{
        // A dropdown, not pills: five choices would be a wide pill row, and the owner
        // asked for a drop-down of presets.
        type: 'select',
        messageKey: prefix + 'SlotSeparator',
        label: 'Separator',
        defaultValue: def,
        hintByValue: fitHints || pairFallbackHints(prefix, first, second,
            separators.map(function (option) { return option[1]; })),
        options: separators,
        joinPrevious: true,
        more: true,
        showWhen: bothWhen
    }, {
        // maxlength is the soft UI cap (the browser counts UTF-16 units); the formatter
        // re-applies the limit after dropping what the font can't draw.
        type: 'text',
        messageKey: prefix + 'SlotSeparatorCustom',
        label: 'Custom separator',
        defaultValue: '',
        attributes: {maxlength: STATUS_PAIR.CUSTOM_MAX_CHARS},
        hint: pairCustomHint(prefix, first, second),
        joinPrevious: true,
        more: true,
        showWhen: {all: [bothWhen, {key: prefix + 'SlotSeparator', eq: 'custom'}]}
    }, {
        // Spacing is orthogonal to the separator — the owner asked for 8/8 or 8 / 8
        // "for all of them" — so it is one toggle, not a spaced twin of every preset.
        // Off by default: an absent key keeps the pair tight. The hint (shown while
        // the toggle is on) gives the spaced form of two separators, the kind's
        // default first, built through the formatter's own spaceAround on the kind's
        // samples, so it says plainly that the toggle covers every separator and
        // cannot drift from what the slot prints.
        type: 'toggle',
        messageKey: prefix + 'SlotSeparatorSpaced',
        label: 'Spaces around separator',
        defaultValue: false,
        hintByValue: {
            'true': 'Adds spaces to any separator: ' +
                [presets[def], presets.brackets].map(function (preset) {
                    var spaced = STATUS_PAIR.spaceAround(preset);
                    return first + spaced.mid + second + spaced.end;
                }).join(', ') + '.'
        },
        joinPrevious: true,
        more: true,
        showWhen: bothWhen
    }];
    if (always) {
        // No mode to wait for and nothing folded away: the separator is the slot's look.
        rows.forEach(function (row) {
            delete row.more;
            delete row.showWhen;
        });
        delete rows[0].joinPrevious;
        rows[1].showWhen = {key: prefix + 'SlotSeparator', eq: 'custom'};
    }
    return rows;
}
/**
 * A day-max slot kind's display rows (UV, wind, gusts, AQI), the sheet's first group
 * (no header, rows joined): the Value selection pills [Now | Day max | Both], the
 * Order and separator rows Both reveals (orderRow, separatorRows), and the mark on a
 * max that has rolled on to tomorrow's peak. In Day max mode the group collapses to
 * Value selection and Tomorrow's peak mark. Global per kind, baked phone-side
 * (status-lines.js formatValue; the numbers are wire-units' dayMaxShown) and on
 * renderSignature(), so a change re-bakes without waiting for the next fetch. The
 * highlight follows the numbers, never their presentation (status-wire.js
 * displayValue).
 *
 * The pills' hint explains the SELECTED mode only — Now gets none (dayMaxHints).
 * Now is the default except where the kind's copy names another: wind and gusts
 * ship on Both (fresh installs and a reset; a stored pick is never rewritten, and
 * clay-settings.js upgradeBackfill gives an upgrader without the key Now). AQI closes
 * the Day max and Both hints on its source's note when that source has no forecast
 * to take a peak from: blocks.js dayMaxHint answers the whole hint then, from the
 * row's own hintByValue entry (the engine's args.staticHint).
 * @param {string} prefix Key prefix: 'uv' | 'wind' | 'gust' | 'aqi'.
 * @param {{noun: string, notes: ?Object, display: ?string}} copy What the kind
 *     measures, without an article ('UV index'), (AQI only) the source notes:
 *     dayMaxHint closes on byValue[S[key] || fallback] (a leading space; no entry, no
 *     note), null for none, and the Value selection default ('current' when absent).
 * @param {string} now Sample current reading for the separator labels, e.g. '3'.
 * @param {string} max Sample peak, e.g. '7'.
 * @returns {Object[]} The rows, in sheet order.
 */
function dayMaxRows(prefix, copy, now, max) {
    var hints = dayMaxHints(copy.noun, now + '/' + max);
    var selection = {
        type: 'segmented',
        messageKey: prefix + 'SlotDisplay',
        label: 'Value selection',
        hintByValue: hints,
        defaultValue: copy.display || 'current',
        options: [['Now', 'current'], ['Day max', 'max'], ['Both', 'both']]
    };
    if (copy.notes) {
        selection.hintFrom = {resolver: 'dayMaxHint', args: {notes: copy.notes}};
    }
    return [selection, orderRow(prefix, [['Now first', 'now'], ['Max first', 'max']])]
        .concat(separatorRows(prefix, now, max), [{
            // The mark on a max that has rolled on to tomorrow's peak — in Day max AND
            // Both, the two modes that print a max. 'raquo' is the '»' the UV slot
            // printed before this row existed, so it stays the default.
            type: 'select',
            messageKey: prefix + 'SlotNextDayMark',
            label: 'Tomorrow\'s peak mark',
            defaultValue: 'raquo',
            hintByValue: {none: 'Tomorrow\'s peak then looks the same as today\'s.'},
            options: nextDayMarkOptions(),
            joinPrevious: true,
            more: true,
            showWhen: {key: prefix + 'SlotDisplay', in: ['max', 'both']}
        }]);
}
/**
 * A day-max kind's Day max and Both hints. Each claim is wire-units dayMaxShown's:
 * today's peak (the rest of today, the current hour included) shows while it is still
 * ahead or happening now; then tomorrow's peak, carrying Tomorrow's peak mark, or —
 * unknown or never above 0 — the reading alone. The Both hint never says which number
 * of the pair the peak is: the Order row below it can put the max first. The closing
 * sentence is status-wire displayValue's: the slot's Alert highlighting judges
 * today's numbers only.
 * @param {string} noun What the kind measures, without an article, e.g. 'UV index'.
 * @param {string} sample The kind's sample pair, e.g. '3/7'.
 * @returns {{max: string, both: string}} The two hints.
 */
function dayMaxHints(noun, sample) {
    var never = ' Tomorrow\'s peak never triggers Alert highlighting.';
    return {
        max: 'Shows the highest ' + noun + ' left today while that peak is still ahead or happening '
            + 'now. After it, the slot shows tomorrow\'s peak with Tomorrow\'s peak mark, or the '
            + 'current reading if tomorrow\'s isn\'t known.' + never,
        both: 'Shows the ' + noun + ' now and the highest left today, like ' + sample + ', while that '
            + 'peak is still ahead or happening now. After it, tomorrow\'s peak takes its place '
            + 'with Tomorrow\'s peak mark, or the current reading shows alone if tomorrow\'s isn\'t '
            + 'known.' + never
    };
}
/**
 * Build a slot kind's "Show unit" row — whether its status slot prints the unit after
 * the number. Only the kinds the PHONE bakes can offer it (status-lines.js formats the
 * text); the watch-formatted kinds — distance, heart rate, sleep, battery % — would
 * need the flag on the wire, so they have no such row.
 *
 * The defaults are per kind and deliberately NOT uniform: a kind that prints its unit
 * today ships ON and one that never did ships OFF, so an upgrade changes nothing on
 * screen until someone flips a switch. Every key rides renderSignature() (render-signature.js),
 * so a flip re-bakes instead of waiting for the next fetch.
 *
 * @param {string} key messageKey, e.g. 'windSlotUnit'.
 * @param {string} withUnit How the slot reads with the unit, e.g. '12kph'.
 * @param {string} without How the same slot reads without it, e.g. '12'.
 * @returns {Object} Toggle item for the kind's edit sheet.
 */
function unitRow(key, withUnit, without) {
    var defaultOn = STATUS_LINE_CATALOG.unitToggleDefault(key);
    return {
        type: 'toggle',
        messageKey: key,
        label: 'Show unit',
        defaultValue: defaultOn,
        // Naming both renderings is the whole hint: "show the unit" alone leaves the
        // reader guessing what the slot ends up looking like, and these slots are
        // narrow enough that the difference is the reason to care. Pass withUnit
        // null for a kind whose unit Setup › Units can change (wind, gusts): naming
        // kph there would read as though this toggle also PICKS the unit, and the
        // engine's only value-dependent hint keys off the item's own value, so the
        // example cannot follow windUnits.
        hint: withUnit
            ? 'Prints the unit after the value: ' + withUnit + ' instead of ' +
                without + '.'
            // Wind and gusts: withUnit drops the unit when it doesn't fit, after the
            // direction arrow's byte is reserved (status-lines.js) — so say when.
            : 'Prints the unit after the value when it fits. In a narrow left or right slot, a pair plus the direction arrow leaves no room for it.'
    };
}
// A goal kind's level edit sheet (sheetOnly — opened from a status slot's Edit button,
// never rendered as a card): its Goals group. sheetOf
// carries the section-level THRESHOLD_WHEN gate: on a watch that can't render
// highlighting the sheet must not exist (belt-and-braces behind the resolver's env
// gate).
/**
 * @param {string} title Catalog label of the slot kind, e.g. 'Steps'.
 * @param {string} keyStem Kind key stem, e.g. 'Steps' (thresh<Stem>Warn/...).
 * @param {string} hint Per-kind unit/scale hint for the slider (HTML allowed).
 * @param {?Object} gate Extra showWhen for the Goals group, or null. Not the Icon row's.
 * @returns {Object} Schema section (sheetOnly).
 */
function goalSlotSheet(title, keyStem, hint, gate) {
    // The Goals switch is the kind's one source of a level: the group's
    // highlight-only rows go inert with it.
    var offWhen = {not: {key: 'thresh' + keyStem + 'On'}};
    // The dialog opens on its Goals, its one card, whose More options end with the slot's Icon
    // row, after the colours: the Icon applies whether the switch is on or off. A pick is no goal,
    // so the row shows wherever a slot can hold the item (HEALTH_ITEM_WHEN), not only where the
    // Goals do (gate: healthMode, which waits for the Save). While the gate hides the Goals, the
    // Icon row is the card's only row, so in view: it folds only while the Goals show.
    var icon = slotIconRow(keyStem.toLowerCase(), title, false, HEALTH_ITEM_WHEN);
    icon.more = gate || true;
    return sheetOf(keyStem, title, levelRows(keyStem, GOAL_VOICE, hint, gate, offWhen).concat([icon]));
}
// An alert kind's slot edit sheet, in two groups. First the kind's own display rows (the
// day-max kinds' Value selection group, the wind slots' direction arrow and unit). Then the
// highlight group under its header: the 'Alert highlighting' switch and the pointer to the
// kind's alert sheet on the Alerts tab, where the levels and colors it uses live. Titled from
// ALERT_KINDS, like that sheet. No gate: an alert kind's slot exists wherever the thresholds do (sheetOf's
// THRESHOLD_WHEN).
/**
 * @param {string} keyStem Alert kind key stem (an ALERT_KINDS entry), e.g. 'Uv'.
 * @param {Object[]} [extraItems] Kind-specific display rows, the sheet's first group,
 *     e.g. the day-max rows and the wind slots' direction arrow. They configure the
 *     SLOT's text, not the highlight — the level-less kinds' dialogs hold such rows
 *     alone.
 * @returns {Object} Schema section (sheetOnly).
 */
function alertSlotSheet(keyStem, extraItems) {
    var title = null, i;
    for (i = 0; i < ALERT_KINDS.length; i++) {
        if (ALERT_KINDS[i].keyStem === keyStem) { title = ALERT_KINDS[i].title; }
    }
    // Runs once at load: a caller naming a kind ALERT_KINDS lacks fails the build/tests
    // here rather than shipping a sheet titled 'null slot'.
    if (title === null) { throw new Error('alertSlotSheet: no ALERT_KINDS entry for ' + keyStem); }
    // Two cards: the slot's own rows (the kind's display rows, then its Icon row under More
    // options, in view where it is the card's only row: Pollen's), then Alert highlighting — its
    // switch, and the row that opens the kind's alert dialog, where the levels and colours the
    // highlight uses are set.
    var own = extraItems || [];
    return sheetOf(keyStem, title, own.concat([slotIconRow(keyStem.toLowerCase(), title, own.length === 0),
        {type: 'subheader', text: 'Alert highlighting'},
        highlightToggle(keyStem), alertLevelsRow(keyStem)]));
}
// A weather kind's slot highlight switch — the watch's enable bit for the kind
// (kindConfig), which styles its STATUS SLOTS only: the alert icon shows on the bars the
// alert's Shows on grid picks and draws its warn look and danger fill whether or not
// this is on. It lives in the slot sheet because that is what it styles; the levels
// and colors it uses live in the kind's alert sheet (the Alerts tab). Like the goal
// header's switch, it writes no numbers: a blank pair already means the kind's seed.
/**
 * @param {string} keyStem Kind key stem, e.g. 'Uv' (thresh<Stem>On).
 * @returns {Object} The slot sheet's 'Alert highlighting' toggle.
 */
function highlightToggle(keyStem) {
    return {
        type: 'toggle',
        messageKey: 'thresh' + keyStem + 'On',
        label: 'Alert highlighting',
        // Fill at danger always; at warn the alert sheet's warn look (none /
        // outline / fill — status_threshold_look). Explains the ON value only; where
        // the levels are set is the info box right below. A toggle's value keys its
        // hint as the string 'true', quoted: a bare reserved word as a key is not ES3.
        hintByValue: {
            'true': 'Fills this slot when the value reaches the danger level, and draws the warn look when it reaches the warn level.'
        },
        defaultValue: false
    };
}
// The five alert kinds' slot dialogs carry this row instead of the levels group, right
// under the 'Alert highlighting' switch: the levels and colors live in ONE place, the
// kind's alert dialog on the Alerts tab, and the row opens it on top of the slot dialog
// (‹ comes back). Its summary is the levels the dialog opens on (blocks.js
// alertLevelsHint, as on the Alerts tab's row). Only where the Alerts exist (aplite has
// neither them nor slot dialogs). A fresh object per call, like every item.
/**
 * @param {string} keyStem Alert kind key stem, e.g. 'Uv'.
 * @returns {Object} The nav row in an alert kind's slot dialog.
 */
function alertLevelsRow(keyStem) {
    return {
        type: 'sheet',
        sheetId: 'alert' + keyStem,
        label: 'Alert levels and colors',
        navNote: 'Alerts',
        hintFrom: {resolver: 'alertLevelsHint', args: {keyStem: keyStem, days: DAYS_OPTIONS, levelsOnly: true}},
        showWhen: ON_DEMAND_WHEN
    };
}
/**
 * @param {string} code The item's code, e.g. 'humidity'.
 * @param {string} intro What the slot shows (HTML).
 * @param {Array<{text: string, showWhen: (Object|undefined)}>} [notes] Its introNotes.
 * @param {Object[]} [rows] Its own rows.
 * @returns {Object} The item's sheet (sheetOnly).
 */
function sharingSlotSheet(code, intro, notes, rows) {
    var item = STATUS_LINE_CATALOG.byCode(code);
    var dialog = Object.assign(sheetOf(item.sheet, item.label, rows || [], STATUS_LINE_CATALOG.editSheet(code)),
        {intro: intro});
    if (notes) { dialog.introNotes = notes; }
    return dialog;
}
// Today's high and low's sample pair, its marks as the triangles the watch draws before the
// high and the low (status-pair.js formatHighLow): the labels and hints of its rows.
var HIGH_LOW_SAMPLE = ['▲21', '▼11'];
/**
 * Today's high and low's rows (the owner: "let the user select. by default its |", and "the
 * normal settings which allow showing unit or not"): its separator, in view, as the pair always
 * shows it (separatorRows), and its own Show unit. Its pair narrows by a rule of its own, the
 * same for every separator, which the Separator row's hint says whichever is selected: where the
 * bar would cut it, the watch drops its spaces, then the low's unit, and then shows its high
 * alone (status_short_text.h status_short_step, status-pair.js highLowSteps); and a left or right
 * slot, whose few bytes never hold the units, drops the separator of long values
 * (status-pair.js formatHighLow).
 * @returns {Object[]} The rows, in sheet order.
 */
function highLowRows() {
    var high = HIGH_LOW_SAMPLE[0], low = HIGH_LOW_SAMPLE[1];
    var bar = STATUS_PAIR.SEPARATORS[STATUS_PAIR.defaultSeparator('highLow')].mid;
    var fit = {};
    Object.keys(STATUS_PAIR.SEPARATORS).concat(['custom']).forEach(function (value) {
        fit[value] = 'If the pair doesn\'t fit, the slot drops the spaces first, then the low\'s unit, and then '
            + 'shows the high alone. A left or right slot can also drop the separator, as in '
            + high.charAt(0) + '-12' + low.charAt(0) + '-20.';
    });
    var withUnit = high + '°' + bar + low + '°', without = high + bar + low;
    return separatorRows('highLow', high, low, fit, true).concat([
        Object.assign(unitRow('highLowSlotUnit', withUnit, without), {
            hint: 'Prints the unit after each value: ' + withUnit + ' instead of ' + without
                + '. Only the middle slot has room for it.'
        })]);
}
/**
 * @returns {Object[]} The three sheets, in the slot list's order.
 */
function sharingSlotSheets() {
    return [
        // The owner: "just say its daily high low, nothing more is needed".
        sharingSlotSheet('highLow', 'Shows today\'s high and low temperature.', null,
            highLowRows().concat([slotIconRow('highLow', 'Today\'s high and low', false)])),
        // The Icon row is the humidity's and the precipitation amount's only row, so in view.
        sharingSlotSheet('humidity', 'Shows the relative humidity now, like <b>56%</b>.', null,
            [slotIconRow('humidity', 'Humidity', true)]),
        sharingSlotSheet('rainAmount', 'Shows the precipitation forecast for this hour, in millimeters, like '
            + '<b>0.2mm</b>.', [{
            showWhen: feedWhen('rainAmount', ''),
            text: 'The Open-Meteo weather model you selected doesn\'t send the precipitation amount, so the slot '
                + 'shows <b>--</b>. To show it, select a source for Precipitation amount in ' + DATA_SOURCES_LINK
                + '.'
        }], [slotIconRow('rainAmount', 'Precipitation amount', true)])
    ];
}

// The Sun slot's dialog, which Edit opens beside Sunrise/sunset and Day length (blocks.js
// statusSlotEditSheet), each slot for itself (sheetArgs; the catalog's editSheet): what the two
// show, Sunrise/sunset's Shows with a note that it is the slot's own, and Day length's Icon row.
// Shows is each slot's own (the catalog's sunShowsKey, slot-text.js sunShows), so it shows only
// while the slot holds Sunrise/sunset, and it stores nothing while it is on its default (sticky:
// false). The phone bakes what it picks, so a change reaches the watch when the page closes
// (status-rebake.js resendStatus).
var SUN_SHOWS_WHEN = {key: '@', eq: 'sun'};
// Day length's Icon row, its only row in the dialog (slotIconRow), while the slot holds Day length.
var DAY_LENGTH_WHEN = {key: '@', eq: 'dayLength'};
// The Shows row's labels, its options in the catalog's order (SUN_SHOWS).
var SUN_SHOWS_LABELS = {sun: 'Sunrise and sunset', twilight: 'Dawn and dusk', both: 'Both'};
/**
 * @returns {Object} The Sun slot's sheet (sheetOnly), with every slot as its argument.
 */
function sunSlotSheet() {
    var dialog = Object.assign(sheetOf('Sun', 'Sun', [{
        // Its three names are too wide for one line on a phone: each wraps in its own segment.
        type: 'segmented',
        full: true,
        messageKey: STATUS_LINE_CATALOG.sunShowsKey('@'),
        label: 'Shows',
        showWhen: SUN_SHOWS_WHEN,
        hintByValue: {
            sun: 'The next sunrise or sunset.',
            twilight: 'The next dawn or dusk: when it gets light in the morning and dark in the evening.',
            both: 'Dawn, sunrise, sunset, and dusk in turn, each until it passes.'
        },
        defaultValue: STATUS_LINE_CATALOG.SUN_SHOWS_DEFAULT,
        sticky: false,
        options: STATUS_LINE_CATALOG.SUN_SHOWS.map(function (shows) { return [SUN_SHOWS_LABELS[shows], shows]; })
    }, {
        type: 'staticText',
        hinted: true,
        showWhen: SUN_SHOWS_WHEN,
        text: 'Each slot has its own Shows, so 2 slots can show different times.'
    }, slotIconRow('dayLength', 'Day length', true, DAY_LENGTH_WHEN)], STATUS_LINE_CATALOG.editSheet('sun')), {
        intro: 'Sunrise/sunset shows the next sunrise or sunset, dawn or dusk, or all 4 in turn, as you select '
            + 'under Shows. Day length shows how long the sun is up today. Your phone works them out from your '
            + 'location.'
    });
    dialog.sheetArgs = STATUS_LINE_CATALOG.everySlotKey();
    return dialog;
}

// The Moon phase slot's dialog (the catalog's editSheet('moon'), which Edit opens beside it:
// blocks.js statusSlotEditSheet). Its Look leads, with the weather condition's options in its order: the
// moon as it looks tonight with the text Shows picks (Icon + text), the text alone (Text) or the
// moon alone (Icon; slot-text.js moonLook). Shows (moonShows) and Name (moonName, the phase's
// name only) show while the Look prints text. Every Moon phase slot shows them alike, and the
// phone bakes them (sky-slots.js), so a change reaches the watch when the page closes
// (status-rebake.js resendStatus). Then the Moon phases card: every phase with its picture and both
// names (blocks.js moonPhaseList), and under them, as a hint, where the moon comes from.
var MOON_TEXT_WHEN = {key: 'moonSlotLook', ne: 'icon'};
/**
 * @returns {Object} The Moon phase slot's sheet (sheetOnly).
 */
function moonSlotSheet() {
    return sheetOf('Moon', 'Moon phase', [{
        type: 'segmented',
        messageKey: 'moonSlotLook',
        label: 'Look',
        hintByValue: {
            both: 'Shows the moon as it looks tonight and the text you pick under Shows.',
            text: 'Shows the text alone.',
            icon: 'Shows the moon alone.'
        },
        defaultValue: 'both',
        options: [['Icon + text', 'both'], ['Text', 'text'], ['Icon', 'icon']]
    }, {
        type: 'segmented',
        messageKey: 'moonSlotShows',
        label: 'Shows',
        showWhen: MOON_TEXT_WHEN,
        hintByValue: {
            phase: 'The phase’s name, like Wan gib for waning gibbous.',
            lit: 'How much of the moon is lit, like 89%.',
            full: 'The day of the next full moon, like Thu or 24 Dec.'
        },
        defaultValue: 'phase',
        options: [['Phase', 'phase'], ['Lit', 'lit'], ['Full moon', 'full']]
    }, {
        type: 'segmented',
        messageKey: 'moonSlotName',
        label: 'Name',
        showWhen: {all: [MOON_TEXT_WHEN, {key: 'moonSlotShows', nin: ['lit', 'full']}]},
        hintByValue: {
            'short': 'Short names, like Wan gib, in every slot. Full shows Waning gibbous in the middle slot.',
            full: 'Full names, like Waning gibbous, in the middle slot. A side slot shows Wan gib.'
        },
        defaultValue: 'short',
        options: [['Short', 'short'], ['Full', 'full']]
    }, {type: 'subheader', text: 'Moon phases'}, {
        type: 'staticText',
        textFrom: {resolver: 'moonPhaseList'}
    }, {
        type: 'staticText',
        hinted: true,
        text: 'Worked out on your phone from the date, with no internet. South of the equator the picture is '
            + 'mirrored, as you see the moon there.'
    }], STATUS_LINE_CATALOG.editSheet('moon'));
}

// The watch battery's dialog (its slot's Edit button opens it in every look: blocks.js
// statusSlotEditSheet). Its Look leads, with the weather condition's options in its order:
// the battery the watch draws and its charge as text after it (Icon + text), the text alone
// (Text) or the battery alone (Icon; slot-text.js batteryLook). The item's setting: every slot
// that holds the watch battery shows it alike. Every other row shows while text prints, in Text and Icon +
// text: the drawn battery alone has no text to set. The text shows the
// percentage, which the watch reads itself, the days it has left, which the Muninn app
// estimates and the phone bakes in (battery-days.js), or both as a pair shaped like the
// temperature slot's (the Order and Separator rows, status-pair.js formatBatteryPair). The
// days need a Pebble app that can read another app's plugin, so Value selection and the
// pair's rows show only there (PLUGINS_WHEN).
//
// The hints under Days left and Both: when the percentage shows instead (battery-days.js
// daysLeft, status_row.c shows_battery_days; after a charge the days from before it stay
// hidden until other days arrive) and, set apart on a line of its own, where the days
// come from. A plain <br> would run that line on as the same paragraph; the gap above it
// keeps it apart. What each mode shows is in the picture of the bar above the rows, so the
// hints leave it out.
var batteryDays = require('../../status-bars/domain/battery-days.js');
var DAYS_SOURCE_LINE = '<span style="display:block;margin-top:6px">The days are an estimate from the ' +
    batteryDays.MUNINN_LINK + ', which has to be on your watch.</span>';
var BATTERY_FALLBACK = ' while the watch charges, your phone is out of reach, or there is no new estimate.';
var BATTERY_DAYS_HINT = 'Shows the percentage instead' + BATTERY_FALLBACK + DAYS_SOURCE_LINE;
var BATTERY_BOTH_HINT = 'Shows the percentage alone' + BATTERY_FALLBACK + DAYS_SOURCE_LINE;
// The watch battery's pair is short (the place of the percentage and at most '99d'): every
// preset fits its slot, spaced too, and only a custom separator of two wide characters can
// outgrow it with its spaces, which it then drops. So that is all its Separator row says
// (test/status-bars/domain/battery-days.test.js walks every form).
var BATTERY_FIT_HINTS = {custom: 'If the pair doesn\'t fit, the slot drops the spaces.'};
// The watch battery's text rows show while its Look prints text: Icon + text and Text (the
// values slot-text.js batteryLook reads as such; anything else is the Icon look).
var BATTERY_TEXT_WHEN = {key: 'batterySlotLook', in: ['both', 'text']};
// While the slot does not show the days (the drawn battery alone, or the percentage), a note
// above the rows names the Muninn plugin they come from and how to show them, ending on the
// steps every how-to for the days ends on (battery-days.js DAYS_STEPS). Once the days show,
// the hint under Days left or Both names Muninn (DAYS_SOURCE_LINE). Only where the days can
// be read (PLUGINS_WHEN). The owner's, 2026-11-23.
var BATTERY_MUNINN_WHEN = bothWhen(PLUGINS_WHEN,
    {any: [{not: BATTERY_TEXT_WHEN}, {key: 'batterySlotDisplay', nin: ['days', 'both']}]});
var BATTERY_MUNINN_NOTE = 'The slot can show how many days your watch has left. The estimate comes from the '
    + 'Muninn plugin, part of the ' + batteryDays.MUNINN_LINK + ', which has to be on your watch. To show the days, '
    + batteryDays.DAYS_STEPS;
/**
 * The watch battery slot's dialog: the Muninn note while the days do not show, then its Look
 * and the rows of the looks that print text (what the text shows, the pair's rows), which
 * follow the Look.
 * @returns {Object} The watch battery slot's sheet (sheetOnly).
 */
function batterySlotSheet() {
    var note = gates.noteCards('Days left from Muninn', BATTERY_MUNINN_NOTE, BATTERY_MUNINN_WHEN);
    var look = {
        // No hint: the picture of the bar above the rows shows what each look draws.
        type: 'segmented',
        messageKey: 'batterySlotLook',
        label: 'Look',
        defaultValue: 'icon',
        options: [['Icon + text', 'both'], ['Text', 'text'], ['Icon', 'icon']]
    };
    var textRows = alsoWhen([{
        // Global, like the temperature slot's: every slot that holds the watch battery
        // shows it alike. The phone bakes the days and the pair's separator (status-lines.js packLine) and it
        // rides renderSignature(), so a change re-bakes without waiting for the next fetch.
        type: 'segmented',
        messageKey: 'batterySlotDisplay',
        label: 'Value selection',
        // The selected mode only; the percentage (the default) needs none.
        hintByValue: {days: BATTERY_DAYS_HINT, both: BATTERY_BOTH_HINT},
        defaultValue: 'percent',
        options: [['Percentage', 'percent'], ['Days left', 'days'], ['Both', 'both']]
    }, orderRow('battery', [['Percentage first', 'percent'], ['Days left first', 'days']])]
        .concat(separatorRows('battery', '80%', '5d', BATTERY_FIT_HINTS)),
        bothWhen(BATTERY_TEXT_WHEN, PLUGINS_WHEN));
    return sheetOf('BatteryPct', 'Watch battery', note.concat([look], textRows));
}

/**
 * One slot's Phone battery dialog: the slot's Look (slot-text.js phoneBatteryLook), the
 * phone's icon before its charge or the charge alone. The Look is the slot's own
 * setting, like its countdown date, so one slot can show the phone's icon and another the
 * charge alone. The engine hands a dialog no word of the slot that opened it, so each slot has
 * a dialog of its own (status-line-catalog.js editSheet), which its Edit button names
 * (blocks.js statusSlotEditSheet). Only where the phone can tell its charge on the slot side;
 * the dialog needs no extra gate, because a slot that can't be chosen never opens it.
 * @param {string} slotKey The slot's settings key, e.g. 'statusForecastLeft'.
 * @returns {Object} Schema section (sheetOnly).
 */
function phoneBatterySlotSheet(slotKey) {
    return sheetOf('PhoneBattery', 'Phone battery', [{
        type: 'segmented',
        messageKey: STATUS_LINE_CATALOG.phoneBatteryLookKey(slotKey),
        label: 'Look',
        // Each slot's own, where most of a slot's settings are every slot's that holds the item.
        hint: 'For this slot only.',
        // 'both': the value a new or deleted bar's slot starts on too (screens.js makeBar).
        defaultValue: STATUS_LINE_CATALOG.PHONE_BATTERY_LOOK_DEFAULT,
        options: [['Icon + text', 'both'], ['Text', 'text']]
    }], STATUS_LINE_CATALOG.editSheet('phoneBattery', slotKey));
}

/**
 * Every slot's Phone battery dialog (phoneBatterySlotSheet), the four bars' and bars 4 to
 * 6's, in the catalog's line order.
 * @returns {Object[]} Schema sections (sheetOnly).
 */
function phoneBatterySheets() {
    return STATUS_LINE_CATALOG.everySlotKey().map(phoneBatterySlotSheet);
}

/**
 * Per-slot phone-only target date, shown only while its owning slot is Countdown.
 * @param {string} slotKey Owning status-slot message key.
 * @param {Object} [barWhen] Existing Radar/Health bar visibility predicate.
 * @returns {Object} Date-control schema item.
 */
function countdownDateItem(slotKey, barWhen) {
    return {
        type: 'date',
        messageKey: STATUS_LINE_CATALOG.countdownKey(slotKey),
        label: 'Countdown date',
        defaultFrom: {resolver: 'todayDate'},
        joinPrevious: true,
        showWhen: bothWhen(barWhen, {key: slotKey, eq: 'countdown'})
    };
}

/**
 * One status-bar slot select: the identical five-resolver wiring every slot
 * carries (platform-aware default, row dedupe on pick, edit sheet, Edit-button
 * badge, catalog options) — hand-copied twelve times before this helper.
 * @param {string} slotKey Slot messageKey, e.g. 'statusForecastLeft'.
 * @param {string} position 'left' | 'mid' | 'right'.
 * @param {?Object} barWhen The bar's shared visibility gate (null = always).
 * @param {boolean} joins Whether the row joins the previous one (no divider).
 * @returns {Object} Select item.
 */
function slotItem(slotKey, position, barWhen, joins) {
    var labels = {left: 'Left slot', mid: 'Middle slot', right: 'Right slot'};
    var prefix = slotKey.replace(/(Left|Mid|Right)$/, '');
    var bar = ON_DEMAND.PAGE_BARS.filter(function (b) { return b.prefix === prefix; })[0];
    var item = {
        type: 'select',
        messageKey: slotKey,
        label: labels[position],
        // The picker names the bar too, by its name (screens.js barName).
        sheetTitle: bar.name + ' · ' + labels[position],
        sheetTitleBy: {resolver: 'barSlotTitle', args: {bar: bar.bar, label: labels[position]}},
        defaultFrom: {resolver: 'statusSlotDefault', args: {slotKey: slotKey}},
        onChange: 'dedupeStatusSlot',
        editSheetFrom: {resolver: 'statusSlotEditSheet'},
        editBadgeFrom: {resolver: 'thresholdPenState'},
        optionsFrom: {resolver: 'statusSlot', args: {slotKey: slotKey, position: position}}
    };
    if (barWhen) { item.showWhen = barWhen; }
    if (joins) { item.joinPrevious = true; }
    return item;
}

/**
 * A status bar's seven items: left/mid/right selects, each followed by its countdown
 * companion date row (the slot's own day, shown while the slot holds Date countdown; every
 * other setting of a slot's item is in the dialog its Edit button opens), then its read-only
 * Alerts row (onDemandRow), all sharing the bar's gate. Mid and right join the row above and
 * the Alerts row stands apart; the left slot joins only when the bar opens with its own intro
 * row.
 * @param {string} prefix Slot-key prefix, e.g. 'statusForecast'.
 * @param {?Object} barWhen The bar's shared visibility gate (null = always).
 * @param {boolean} [leftJoins] The left slot joins the previous row too.
 * @returns {Object[]} Seven schema items in render order.
 */
function barSlots(prefix, barWhen, leftJoins) {
    return [
        slotItem(prefix + 'Left', 'left', barWhen, Boolean(leftJoins)),
        countdownDateItem(prefix + 'Left', barWhen),
        slotItem(prefix + 'Mid', 'mid', barWhen, true),
        countdownDateItem(prefix + 'Mid', barWhen),
        slotItem(prefix + 'Right', 'right', barWhen, true),
        countdownDateItem(prefix + 'Right', barWhen),
        onDemandRow(prefix, barWhen)
    ];
}
/**
 * A status bar's dialog (the owner's pick, 2026-11-09): the Status bars tab's Your status bars card
 * lists the bars (screens-page.js barsCard) and a tap on a name opens the bar's dialog
 * (screens.js barSheet). Titled by the bar's name (titleBy: screens.js barName), which the
 * title renames (rename: an OK button stores it; the Watch bar keeps its name); the bar's
 * picture pinned on top with where it shows (block 'barPicture'); then the Slots card, the three
 * slots and the Alerts row, all behind the bar's gate.
 * @param {Object} b The bar's on-demand.js BARS entry.
 * @param {?Object} when The bar's gate (null = always).
 * @param {Array<Object>} [tail] Items after the Alerts row: aplite's Watch bar its icons card, a bar 4
 *   to 6 its Delete status bar (drawn under the Slots card).
 * @returns {Object} Schema section (sheetOnly).
 */
function barDialog(b, when, tail) {
    var sheet = SCREENS.barSheet(b.bar);
    var sec = {
        sheetOnly: true,
        sheetId: sheet,
        id: sheet,
        title: b.name,
        titleBy: {resolver: 'barName', args: {bar: b.bar}},
        pinBlock: 'barPicture',
        items: [{type: 'subheader', text: 'Slots'}].concat(barSlots(b.prefix, when), tail || [])
    };
    // Each bar's name (screens.js THE NAMES): '' for its own, NAME_MAX characters at most, a
    // hidden item of the tab's (barKeysSection). Page-only: never compiled or sent.
    if (b.bar !== 'top') { sec.rename = {key: b.prefix + 'Name', label: 'Status bar name', placeholder: b.name, maxlength: NAME_MAX}; }
    if (when) { sec.showWhen = when; }
    return sec;
}

/**
 * A bar 4 to 6's dialog (Pebble Time 2, made by New status bar): the other bars' dialog, then Delete status bar
 * under its card, as the screen editor's Delete screen (style 'delete', engine buildCards;
 * screens-page.js deleteBar: every screen that shows it drops the row; the Your status bars card's
 * Undo puts it back).
 * @param {Object} b Its on-demand.js BARS entry.
 * @returns {Object} Schema section (sheetOnly).
 */
function extraBarDialog(b) {
    return barDialog(b, extraBarWhen(b.prefix), [{
        type: 'button', style: 'delete', action: 'deleteBar', actionArg: b.bar, label: 'Delete status bar'
    }]);
}

/**
 * The bars' keys with no row of their own: the made flags of bars 4 to 6 (<prefix>Made: New status bar
 * sets one, Delete status bar clears it; the phone reads them, view-cycle.js barMade) and every bar's
 * name but the Watch bar's (<prefix>Name, which a bar's dialog's title renames: screens-page.js
 * barRenamed cleans it). Blob-only: sheetOnly keeps it off the tab.
 * @returns {Object} Schema section (sheetOnly, never opened).
 */
function barKeysSection() {
    return {
        sheetOnly: true,
        sheetId: 'barKeys',
        items: ON_DEMAND.EXTRA_BARS.map(function (b) {
            return {type: 'hidden', messageKey: b.prefix + 'Made', defaultValue: false};
        }).concat(ON_DEMAND.PAGE_BARS.filter(function (b) { return b.bar !== 'top'; }).map(function (b) {
            return {type: 'hidden', messageKey: b.prefix + 'Name', defaultValue: '', onChange: 'barRenamed'};
        }))
    };
}
// The owner's text (2026-11-06), the tap rewritten (2026-11-14): a tap anywhere on a bar opens
// all its settings, its slots among them (screens-page.js barsCard).
var STATUS_INTRO = 'Each status bar has a left, middle, and right slot. Tap a bar to change its slots and the rest of '
    + 'its settings.';

/** The bars' card, then the dialogs of the bars and of their slots. */
var SECTIONS = [{
        // Your status bars (screens-page.js barsCard, the owner's pick, 2026-11-09): every bar the
        // watch has, a bar no screen shows too, so any bar can go onto any screen. Each is
        // its name, the screens that show it and its picture, a tap anywhere on it opening the
        // bar's dialog (barDialog below); then New status bar. The reset beside the title puts
        // every slot back (blocks.js resetStatusSlots, which asks first): in view, on every
        // watch, aplite too, which has slots.
        id: 'yourBars',
        title: 'Your status bars',
        intro: STATUS_INTRO,
        labelAction: {action: 'resetStatusSlots', label: 'Reset status bars to defaults'},
        block: 'barsList',
        items: []
    },
    // The bars' dialogs in the page's order (on-demand.js PAGE_BARS): Watch, Forecast,
    // Health, Radar, then bars 4 to 6 (Pebble Time 2) once New status bar made them; on-demand.js
    // BARS, the wire and the keys keep theirs.
    // aplite has no On demand (ON_DEMAND_WHEN): the Watch bar's dialog keeps its fixed
    // battery, quiet-time and Bluetooth rows there, and only there. Everywhere else the
    // Battery, Quiet time and Bluetooth items live on the Alerts tab, and vibe/btIcons in the
    // Bluetooth dialog (the same keys, gated apart).
    barDialog(ON_DEMAND.PAGE_BARS[0], null, gateAll([{type: 'subheader', text: 'Icons and vibration'}, 
            {
                type: 'toggle', messageKey: 'batteryLowOnly', label: 'Show battery below 10%',
                defaultValue: true,
                hint: 'Replaces the top-right slot when your battery drops below 10%.'
            },
            {type: 'toggle', messageKey: 'showQt', label: 'Show quiet time icon', defaultValue: true},
            {
                // ON out of the box (2.2.0): a lost phone link is the moment the
                // watch stops updating, and the buzz is the only way to notice it
                // without looking. Mirrors the Alerts › Bluetooth sheet's copy.
                type: 'toggle', messageKey: 'vibe', label: 'Vibrate on bluetooth disconnect',
                defaultValue: true
            },
            {
                // joinPrevious groups the bluetooth icon select with the vibrate-on-disconnect
                // toggle above it (no divider between the two bluetooth settings).
                type: 'select',
                messageKey: 'btIcons',
                label: 'Show icon for bluetooth',
                defaultValue: 'disconnected',
                joinPrevious: 'loose',
                options: BT_ICON_OPTIONS
            }
        ], {not: ON_DEMAND_WHEN})),
    barDialog(ON_DEMAND.PAGE_BARS[1], null),
    barDialog(ON_DEMAND.PAGE_BARS[2], HEALTH_BAR_WHEN),
    barDialog(ON_DEMAND.PAGE_BARS[3], RADAR_BAR_WHEN),
    extraBarDialog(ON_DEMAND.PAGE_BARS[4]),
    extraBarDialog(ON_DEMAND.PAGE_BARS[5]),
    extraBarDialog(ON_DEMAND.PAGE_BARS[6]),
    barKeysSection(),
    // Slot dialogs (sheetOnly): reachable only through the Edit button next to a
    // status slot whose selected value has a dialog — never rendered as cards here.
    // Each keeps the bars pinned above it.
    // The AQI day max needs an hourly forecast, which only the Open-Meteo source
    // has: on WAQI's current reading every mode prints that reading alone. The
    // note closes the Day max and Both hints for the source that cannot give a
    // peak — WAQI (the default, so an absent key reads as it), and Auto, which
    // reads WAQI whenever a station answers; Open-Meteo gets none.
    alertSlotSheet('Aqi', dayMaxRows('aqi', {
        noun: 'air quality index',
        notes: {
            key: 'aqiSource',
            fallback: 'waqi',
            byValue: {
                waqi: ' Your AQI provider (WAQI) has no forecast, so the current reading shows.',
                auto: ' Auto mostly reads WAQI, which has no forecast, so the current reading shows.'
            }
        }
    }, '42', '58')),
    // The pollen slot's dialog says what the slot shows, from the pollen source the Provider
    // reads, and names only that one (schema-gates.js pollenSourceWhen): its intro, then
    // the source's note in the same card (engine.js dialogIntroHtml).
    Object.assign(alertSlotSheet('Pollen'), {
        intro: 'Today’s highest pollen level, from 0 (none) to 3 (high).',
        introNotes: [{
            showWhen: pollenSourceWhen('dwd'),
            text: 'It comes from the DWD’s pollen index, with half levels like 1-2. It covers Germany; '
                + 'elsewhere the slot shows --.'
        }, {
            showWhen: pollenSourceWhen('cams'),
            text: 'It comes from the CAMS forecast (Open-Meteo). It covers Europe; elsewhere the slot shows --.'
        }]
    }),
    // Wind and gust each carry their own direction arrow: the two slots often sit
    // side by side, and one arrow drawn twice is noise — so the choice is per kind,
    // not global. The phone bakes the arrow into the slot text (status-lines.js
    // appends a trailing sentinel byte), and both keys ride renderSignature(), so
    // flipping one re-bakes without waiting for the next fetch.
    // Wind, gusts and AQI carry UV's display modes (dayMaxRows), each kind its own.
    // The arrow and the unit follow the Value selection group as rows of their
    // own (with dividers): they answer to every mode, not to Both's pair rows.
    // Wind and gusts ship on Both (now / the day's peak) with no unit: the pair
    // answers the question at a glance and the unit would not leave it room.
    alertSlotSheet('Wind', dayMaxRows('wind', {noun: 'wind', display: 'both'}, '12', '30').concat([{
        type: 'toggle',
        messageKey: 'windSlotDirection',
        label: 'Show wind direction',
        // ON by default, unlike its gust twin below: a wind speed on its own
        // answers half the question, and the arrow costs no wire bytes. Gusts
        // stay off because the two slots sit side by side in the Radar row's
        // defaults and share one bearing — the same arrow twice on one line.
        // Fresh installs only; an existing watch stores an explicit value and
        // is not rearranged under its owner.
        defaultValue: true,
        hint: WIND_DIRECTION_HINT
    }, unitRow('windSlotUnit', null, null)])),
    alertSlotSheet('Gust', dayMaxRows('gust', {noun: 'gusts', display: 'both'}, '20', '45').concat([{
        type: 'toggle',
        messageKey: 'gustSlotDirection',
        label: 'Show wind direction',
        defaultValue: false,
        hint: WIND_DIRECTION_HINT
    }, unitRow('gustSlotUnit', null, null)])),
    // The UV slot's display mode — the temp slot's tempSlotDisplay pattern: global
    // per-kind, baked phone-side (status-lines.js formatValue), and on
    // renderSignature() so a change re-bakes without waiting for the next fetch.
    // What each mode prints is wire-units' dayMaxShown.
    alertSlotSheet('Uv', dayMaxRows('uv', {noun: 'UV index'}, '3', '7')),
    goalSlotSheet('Steps', 'Steps', 'Steps per day.', HEALTH_SLOT_WHEN),
    goalSlotSheet('Sleep', 'Sleep', 'Hours of sleep, e.g. 7.5.', HEALTH_SLOT_WHEN),
    goalSlotSheet('Walked distance', 'Distance', 'Distance walked per day.', HEALTH_SLOT_WHEN),
    // The level-less slot kinds' dialogs: their display rows (Temp's mode and pair, the
    // units, the date formats; the batteries lead with their Look). Order and labels mirror
    // the contract's KINDS appendix (wire ids 8..20), and the phone battery has one dialog
    // per slot (phoneBatterySheets). Calendar week has nothing to set, so no dialog (blocks.js
    // statusSlotEditSheet offers none). Each item with one fixed drawing has an Icon row
    // (slotIconRow).
    // "Temperature slot", not the catalog's "Temperature (actual/feels like)": the
    // parenthetical exists to advertise the choice from the dropdown, and repeating
    // it on the dialog that MAKES the choice is noise.
    sheetOf('Temp', 'Temperature', [{
        // Global per-kind: one choice covers every slot
        // showing temp. The phone bakes the slot text from it (status-lines.js
        // formatValue) and it rides renderSignature(), so a change re-bakes
        // without waiting for the next fetch. 'both' prints the pair the rows
        // below shape — 12|10, actual first, until someone picks otherwise; a
        // missing feels-like value falls back to the actual temp alone.
        type: 'segmented',
        messageKey: 'tempSlotDisplay',
        label: 'Value selection',
        // The selected mode only; the measured temperature (the default) needs
        // none. The sample pair is printed with the default separator.
        hintByValue: {
            feels: 'Shows the feels-like temperature, using the formula set under Setup › Units.',
            both: 'Shows the temperature and the feels-like temperature, like 12' +
                STATUS_PAIR.SEPARATORS[STATUS_PAIR.defaultSeparator('temp')].mid +
                '10. Order and Separator set how the pair looks.'
        },
        defaultValue: 'actual',
        options: [['Temp', 'actual'], ['Feels like', 'feels'], ['Both', 'both']]
    }, orderRow('temp', [['Temp first', 'actual'], ['Feels like first', 'feels']])]
        .concat(separatorRows('temp', '12', '10'), [
        // The degree sign alone, never °C/°F: the unit is already Setup › Units'
        // temperatureUnits choice, and restating it in a three-character slot
        // spends the width on something the user picked once. Off by default —
        // temp slots have never printed a degree sign. Independent of Value
        // selection (the owner, 2026-10-03): Both puts it on both readings while
        // the pair fits the slot (slot-text.js tempText), so its hint says when.
        Object.assign(unitRow('tempSlotUnit', '12°', '12'), {
            hint: 'Prints the unit after the value: 12° instead of 12. With Both, '
                + 'each value gets one, like 12°' + STATUS_PAIR.SEPARATORS[
                    STATUS_PAIR.defaultSeparator('temp')].mid + '10°, if the pair '
                + 'fits the slot. It always fits in the middle slot. In a left or right '
                + 'slot, only short pairs like 8°' + STATUS_PAIR.SEPARATORS[
                    STATUS_PAIR.defaultSeparator('temp')].mid + '6° fit.'
        }), slotIconRow('temp', 'Temperature', false)])),
    // Air pressure draws no icon of its own: its Icon row's Default is none.
    sheetOf('Pressure', 'Air pressure (hPa)',
        [unitRow('pressureSlotUnit', '1013hPa', '1013'), slotIconRow('pressure', 'Air pressure (hPa)', false)]),
    // The sun and moon slots' dialogs: the Sun's for Sunrise/sunset and Day length, each
    // slot's own, the Moon phase's its own (sunSlotSheet, moonSlotSheet).
    sunSlotSheet(),
    moonSlotSheet(),
    // The date slot renders TWO different strings, and which one is on screen
    // is the calendar's call, not the slot's (status_row.c format_status_date:
    // calendar views show the day in the grid, so the slot compresses to
    // month + year; no-calendar views carry the full date). One picker per
    // string, each labelled with when it applies. Watch-rendered
    // (SLOT_LIVE_DATE), so the choices ride the Clay message
    // (CLAY_DATE_FORMAT_UINT8) instead of a phone re-bake — no
    // renderSignature entry. Option labels are fixed samples (7 Sep 2026),
    // not today's date: they are format examples, and static strings keep the
    // lists deterministic under test.
    sheetOf('Date', 'Date', [{
        type: 'radio',
        messageKey: 'dateSlotMonthFormat',
        label: 'Date format with calendar',
        hint: 'Used when a calendar is on screen.',
        defaultValue: 'auto',
        options: [
            ['Sep 2026', 'auto'],
            ['Sep', 'noyear'],
            ['September 2026', 'name'],
            ['09.2026', 'dots'],
            ['09.26', 'dotsyy'],
            ['09/2026', 'slash'],
            ['2026-09', 'iso']
        ]
    }, {
        type: 'radio',
        messageKey: 'dateSlotFullFormat',
        label: 'Date format without calendar',
        hint: 'Used when no calendar is on screen.',
        defaultValue: 'auto',
        // Sample labels are rendered in the user's effective order, so the
        // list shows exactly what the watch will print (blocks.js).
        optionsFrom: {resolver: 'dateFullFormatOptions'}
    }]),
    // The city's own row: the current weather's icon before its name (slot-text.js
    // cityIcon), on by default.
    sheetOf('City', 'City', [{
        type: 'toggle',
        messageKey: 'citySlotIcon',
        label: 'Weather icon',
        defaultValue: true,
        hintByValue: {'true': 'Shows the current weather\'s icon before the city name.'}
    }]),
    // 'd' is a unit like any other here — the countdown reads '5d' today, and
    // dropping it buys a character back on a crowded bar.
    sheetOf('Countdown', 'Date countdown',
        [unitRow('countdownSlotUnit', '5d', '5')]),
    // Heart rate's dialog holds its Icon row alone, in view: only on a watch that draws a pick
    // (blocks.js statusSlotEditSheet gives the slot no Edit button elsewhere).
    sheetOf('Hr', 'Heart rate', [slotIconRow('hr', 'Heart rate', true, HR_SLOT_WHEN)]),
    // The watch battery's dialog: its Look, then what its text shows and how
    // (batterySlotSheet).
    batterySlotSheet(),
    // Dew point shares temperature's degree sign and its reasoning.
    sheetOf('Dew', 'Dew point', [unitRow('dewSlotUnit', '12°', '12'), slotIconRow('dew', 'Dew point', false)])
    // The phone battery's dialogs, one per slot, in the place of the one dialog per item
    // the other kinds have: its Look is each slot's own (phoneBatterySlotSheet).
    ].concat(phoneBatterySheets(), [
    // The weather condition slot's dialog: its Look (slot-text.js conditionLook) and the
    // length of its Name (conditionName, hidden while the Look shows no name), which every
    // condition slot shares, then the Every condition card. Opened by the slot's Edit button
    // (blocks.js statusSlotEditSheet), not on aplite, which has no slot dialogs.
    sheetOf('Condition', 'Weather condition', [{
        type: 'segmented',
        messageKey: 'conditionSlotLook',
        label: 'Look',
        hintByValue: {
            both: 'Shows the weather symbol and its name.',
            text: 'Shows the name alone.',
            icon: 'Shows the weather symbol alone.'
        },
        defaultValue: 'both',
        options: [['Icon + text', 'both'], ['Text', 'text'], ['Icon', 'icon']]
    }, {
        type: 'segmented',
        messageKey: 'conditionSlotName',
        label: 'Name',
        showWhen: {key: 'conditionSlotLook', ne: 'icon'},
        hintByValue: {
            auto: 'Shows the full name, like Partly cloudy, and switches to P.cldy where the bar is short of room, so the other slots stay whole.',
            full: 'Shows the full name, like Partly cloudy, even where it crowds the other slots. A side slot beside a long item shows P.cldy.',
            'short': 'Always shows the short name, like P.cldy.'
        },
        defaultValue: 'auto',
        options: [['Auto', 'auto'], ['Full', 'full'], ['Short', 'short']]
    }, {type: 'subheader', text: 'Every condition'}, {
        // Every condition the slot shows, with its icon, full name and short form, as a
        // reference card under the settings (blocks.js conditionList draws it).
        type: 'staticText',
        textFrom: {resolver: 'conditionList'}
    }])
    // The three weather slots that draw the Temperature's, the Dew point's or the Weather
    // condition's glyph, each with a dialog of its own (sharingSlotSheets).
    ], sharingSlotSheets(),
    // The Plugin value's dialog, which each slot opens for itself (sheetArgs): the plugin,
    // its value, its Look, its icon and how often it is read (plugin-value-schema.js).
    // Last, as its kind is (status-thresholds.js KINDS). Then the app slots' dialogs, each a
    // Plugin value slot with its app fixed, which each slot opens for itself too
    // (app-slots-schema.js).
    pluginValueSchema.dialogSections(sheetOf), appSlotsSchema.dialogSections(sheetOf)).map(function (sec) {
        // Every slot dialog keeps the bars pinned above its rows: the bar it was opened
        // from, a bar's dialog (preview-status-bars.js statusBarsPreview). The bars' own
        // dialogs pin their bar (barDialog).
        if (sec.sheetOnly && !sec.pinBlock) { sec.pinBlock = 'statusBarsPreview'; }
        return sec;
    });

module.exports = {SECTIONS: SECTIONS};
