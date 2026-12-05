// src/pkjs/page/status-bars/status-slot-icons.js — ES5, WebView. The settings page's
// status-slot glyphs: one 24×24 inline-SVG fragment per id, registered into the
// config-ui icon registry (PConf.icons) so a schema row can lead its label with
// the same picture the watch draws in that slot (item.icon: id).
//
// Hand-drawn page copies of 3.1.1's PDC glyphs (the watch's status icons before
// the pixel drawings, named below), NOT generated from the watch's drawings, so
// a redraw on one side has to be carried to the other by hand (the weather ones,
// the rain alert's and the condition slot's, are condition-icons.js', below):
//   uv     -> STATUS_UV.pdc      (sun: octagon core, eight 2 px rays)
//   wind   -> STATUS_WIND.pdc    (three curled wind lines)
//   gust   -> STATUS_GUST.pdc    (windsock — the watch's gust glyph, which is
//             what the row should match, rather than a second wind curl)
//   aqi    -> STATUS_AQI.pdc     (leaf)
//   pollen -> STATUS_POLLEN.pdc  (four-petal flower on a curved stem)
// and the Alert settings card's System info rows (these and the Sky card's moon also draw
// the Status slots tab's read-only Alerts rows, by on-demand.js ITEMS icon):
//   battery   -> battery_item.c (a battery body with its nub and a low charge bar;
//                the watch draws it procedurally, filled by the charge)
//   bluetooth -> STATUS_BT.pdc      (the Bluetooth rune)
//   quiet     -> STATUS_QUIET.pdc   (a muted speaker, struck through)
//   snooze    -> snooze_draw        (two Z's, the Battery saver hours' glyph)
//   moon      -> condition-icons.js' moon (Tabler's crescent: the Moon phase item, whose
//                                    watch drawing is the phase of the day, STATUS_ICON_MOON_*)
// and the rest of the slot items the watch draws a glyph for, so the Status bars tab's
// preview shows every one of them. The pictures of the watch (preview-watch.js) draw the
// watch's own drawings instead (pixel-icon.js), at each bar's box and seat. These
// are the PDCs' own polylines, points rounded to 0.1 px (the 25-unit health glyphs
// fitted to the family's 20-unit ink, 22 wide at most, centred in the 24 frame):
//   temp         -> STATUS_TEMP.pdc          (thermometer)
//   dew          -> STATUS_DEW.pdc           (two drops)
//   countdown    -> STATUS_COUNTDOWN.pdc     (a calendar page with day dots)
//   phoneBattery -> STATUS_PHONE_BATTERY.pdc (a phone with a bolt)
//   distance     -> STATUS_DISTANCE.pdc      (a route between two stops)
//   steps        -> HEALTH_STEPS.pdc         (a shoe)
//   sleep        -> HEALTH_SLEEP.pdc         (a pillow with a Z)
//   hr           -> HEALTH_HEART.pdc         (the plain heart)
//   sun          -> status_row.c ARROW_PATH_INFO (the drawn sunrise/sunset arrow, a stem
//                   and a filled head, pointing down: the samples read a sunset)
// and the sun and moon slots (sky-slots.js iconOf), which the watch draws from drawings made for
// them (scripts/pixel-icons/THIRD_PARTY.md):
//   dusk         -> Lucide's sunset (DUSK: a half sun over the horizon, an arrow down; the
//                   samples read a dusk)
//   dawn         -> Lucide's sunrise (DAWN, the watch's before a dawn: the arrow up; the Plugin
//                   value's Dawn icon)
//   dayLength    -> condition-icons.js' Clear sun (DAY_LENGTH draws the Clear sun's drawing)
//   moonNew .. moonWanCres -> the Moon phase's eight phases as the north sees them (MOON_NEW ..
//                   MOON_WAN_CRES), drawn as the watch draws them: the moon's outline with its lit
//                   part filled, the new moon a dotted ring
// and the Plugin value's icons in each form the slot draws them in (plugin-value-page.js reads
// them here: the Icon row's pictures and the Status bars tab's rows), each from the icon the
// watch's drawings of it started from (scripts/pixel-icons/THIRD_PARTY.md); its Bluetooth on,
// Phone and Calendar are bluetooth, phoneBattery and countdown above:
//   switchOn, switchOff -> Tabler's toggle-right and toggle-left (SWITCH, SWITCH_OFF)
//   wifi, wifiOff       -> Tabler's wifi and wifi-off (WIFI, WIFI_OFF)
//   bluetoothOff        -> Tabler's bluetooth-off: the rune above, struck through (BT_OFF)
//   plug                -> Lucide's plug (PLUG): Lucide (https://lucide.dev), ISC License,
//                          Copyright (c) 2026 Lucide Icons and Contributors (and dusk's
//                          sunset and dawn's sunrise above, and train's tram-front below)
//   tide                -> drawn: an arrow up and an arrow down over a wave (TIDE)
//   timer, timerPaused  -> Tabler's stopwatch, its button on a stem; paused, two bars in place
//                          of the hand (TIMER, TIMER_PAUSED)
//   pomodoro            -> drawn: a tomato, its stalk and two leaves (POMODORO)
//   flag                -> Tabler's flag-3 (FLAG)
//   plane               -> Tabler's plane (PLANE)
//   train               -> Lucide's tram-front, without its middle bar (TRAIN)
//   ball                -> Tabler's ball-football (BALL)
//   parcel              -> Tabler's package (PARCEL)
// The Countdowns card's rows on the Alerts tab draw these by the Plugin value's icon names
// (countdown-plugins.js icon; calendar is the countdown above).
// The other outlines follow Tabler Icons (https://tabler.io/icons), MIT License,
// Copyright (c) 2020-2024 Paweł Kuna — the same family the watch glyphs were
// converted from. Everything is drawn in
// currentColor, so the .lbl-ico rule colours the glyph and the theme flip follows.
//
// Page-only on purpose: status-line-catalog.js also ships in the watch-runtime
// PKJS bundle and schema.js travels as JSON, so the SVG strings live here and the
// schema only names an id.
//
// Dual-context: required under Node, window.StatusSlotIcons on the page (scripts/build-config-page.js
// APP_FILES: after status-line-catalog.js and condition-icons.js, which it binds while its body
// runs, ahead of plugin-value-page.js, preview-status-bars.js and blocks.js, which bind it while
// theirs run).
/* global PConf */
(function () {
    'use strict';

    // The shared outline attributes (Tabler's look at our 1.8 stroke — the weather
    // tab's glyph weight, legible at the 16 px the label icon renders at).
    var OUTLINE = ' fill="none" stroke="currentColor" stroke-width="1.8"'
        + ' stroke-linecap="round" stroke-linejoin="round"';

    /**
     * One registry-ready fragment: a 24×24 svg around the given body.
     * @param {string} attrs Attributes for the root svg (fill/stroke defaults).
     * @param {string} body The shapes inside it.
     * @returns {string} Inline SVG markup.
     */
    function svg24(attrs, body) {
        return '<svg viewBox="0 0 24 24"' + attrs + '>' + body + '</svg>';
    }

    // The weather icons: the condition slot's (condition-icons.js, Tabler's weather in this
    // family; the owner's ask, 2026-11-15: proper SVGs, the watch's own pixel drawings another
    // time).
    var CONDITION = (typeof require !== 'undefined') ? require('../weather/condition-icons.js')
        : window.ConditionIcons;
    // The status icons' ids (status-line-catalog.js ICONS), as a bake packs them.
    var STATUS_ICONS = ((typeof require !== 'undefined') ? require('../../status-bars/domain/status-line-catalog.js')
        : window.StatusLineCatalog).ICONS;

    // The Moon phase's pictures: the moon's outline, and its lit part filled.
    var MOON_RIM = '<circle cx="12" cy="12" r="8.5"/>';

    /**
     * One phase's picture: the moon's outline with the lit part, `d`, filled.
     * @param {string} d The lit part's path, inside the outline.
     * @returns {string} Inline SVG markup.
     */
    function moonLit(d) {
        return svg24(OUTLINE, MOON_RIM + '<path d="' + d + '" fill="currentColor" stroke="none"/>');
    }

    // The stopwatch's button on its stem and its side button, which the Timer's two forms share.
    var STOPWATCH_TOP = '<path d="M10 2.5h4"/><path d="M12 2.5v3.5"/><path d="M18.2 6.8l1.4-1.4"/>';

    var ICONS = {
        // The rain alert's icon: the watch draws the rain cloud of the weather condition
        // slot (its Drizzle, Rain or Heavy rain drawing), in the foreground like every
        // other icon. The rows show the Rain one.
        rain: CONDITION.svg('RAIN'),
        uv: svg24(OUTLINE,
            '<circle cx="12" cy="12" r="4"/>'
            + '<path d="M12 2v2M12 20v2M2 12h2M20 12h2'
            + 'M4.9 4.9l1.5 1.5M17.6 17.6l1.5 1.5M19.1 4.9l-1.5 1.5M6.4 17.6l-1.5 1.5"/>'),
        wind: svg24(OUTLINE,
            '<path d="M5 8h8.5a2.5 2.5 0 1 0 -2.34 -3.24"/>'
            + '<path d="M3 12h15.5a2.5 2.5 0 1 1 -2.34 3.24"/>'
            + '<path d="M4 16h5.5a2.5 2.5 0 1 1 -2.34 3.24"/>'),
        gust: svg24(OUTLINE,
            '<path d="M6 3v18M4 21h4"/>'
            + '<path d="M6 11l12 -1v-4l-12 -1"/>'
            + '<path d="M10 5.5v5M14 6v4"/>'),
        aqi: svg24(OUTLINE,
            '<path d="M5 21c.5 -4.5 2.5 -8 7 -10"/>'
            + '<path d="M9 18c6.2 0 10.5 -3.3 11 -12v-2h-4c-9 0 -12 4 -12 9c0 1 0 3 2 5h3z"/>'),
        // The old watch glyph's own polyline (STATUS_POLLEN.pdc, points rounded to 0.1 px):
        // four petals around the stem's top, then the stem curving off to the lower left.
        pollen: svg24(OUTLINE,
            '<path d="M12.5 18.5L14.5 20.1L17.1 19.8L18.6 17.8L18.3 15.3L17.6 14.4'
            + 'L18.8 14.5L21.1 13.5L22 11.1L21.1 8.8L18.6 7.9L17.6 7.9L18.1 7.1L18.5 4.5'
            + 'L17 2.5L14.5 2.1L12.4 3.8L11.9 4.6L11.5 3.8L9.5 2L7 2.4L5.4 4.5L5.9 7'
            + 'L6.4 7.9L5.4 7.8L2.9 8.8L2 11.1L2.9 13.5L5.4 14.4"/>'
            + '<path d="M3.3 22L5.8 20.1L7.8 18.3L9.3 16.4L10.6 14.3L12 12"/>'),
        battery: svg24(OUTLINE,
            '<path d="M6 7h11a2 2 0 0 1 2 2v1h1v4h-1v1a2 2 0 0 1 -2 2h-11a2 2 0 0 1 -2 -2v-6a2 2 0 0 1 2 -2"/>'
            + '<path d="M7.5 10v4"/>'),
        // The watch rune's own outline (docs/superpowers/svg/bluetooth.svg).
        bluetooth: svg24(OUTLINE,
            '<path d="M7 8l10 8l-5 4v-16l5 4l-10 8"/>'),
        // The watch glyph's speaker and slash (docs/superpowers/svg/mute.svg).
        quiet: svg24(OUTLINE,
            '<path d="M4 9h4l5 -5v16l-5 -5h-4z"/>'
            + '<path d="M4 4l16 16"/>'),
        snooze: svg24(OUTLINE,
            '<path d="M4 12h6l-6 8h6"/>'
            + '<path d="M14 4h6l-6 8h6"/>'),
        moon: CONDITION.svg('MOON'),
        // The slot glyphs the watch draws from its PDCs (see the header): their own
        // polylines, so a slot in the preview shows the picture the watch puts there.
        temp: svg24(OUTLINE,
            '<path d="M10.5 2L13.5 2L15.1 3.5L15.1 14.2L16.6 15.9L16.6 20.5L15.1 22L8.9 22L7.4 20.5L7.4 15.9L8.9 14.2L8.9 3.5Z"/>'
            + '<path d="M12 5.1L12 18.9"/>'
            + '<path d="M10.5 15.9L10.5 18.9"/>'
            + '<path d="M13.5 15.9L13.5 18.9"/>'),
        dew: svg24(OUTLINE,
            '<path d="M6.8 16L8.9 15.4L10.4 13.9L11 11.8L10.5 10L9.1 8.4L7.6 6.6L6.8 4.4L5.9 6.6L4.4 8.4L3 10L2.5 11.8L3.1 13.9L4.6 15.4L6.8 16Z"/>'
            + '<path d="M12.6 5.8L13.5 4L14.1 2L15 4.6L16.4 6.9L18.4 8.9L20.1 10.6L21.1 12.6L21.5 14.6L21.1 17.1L19.9 19.2L18.1 20.9L15.8 21.9L13.4 22L11 21.4L8.9 19.9"/>'),
        countdown: svg24(OUTLINE,
            '<path d="M3.1 6.5L3.8 4.9L5.4 4.2L18.6 4.2L20.2 4.9L20.9 6.5L20.9 19.8L20.2 21.4L18.6 22L5.4 22L3.8 21.4L3.1 19.8L3.1 6.5"/>'
            + '<path d="M16.5 2L16.5 6.5"/>'
            + '<path d="M7.5 2L7.5 6.5"/>'
            + '<path d="M3.1 10.9L20.9 10.9"/>'
            + '<path d="M6.5 14.2h0"/>'
            + '<path d="M9.8 14.2h0"/>'
            + '<path d="M13.1 14.2h0"/>'
            + '<path d="M16.5 14.2h0"/>'
            + '<path d="M13.1 17.5h0"/>'
            + '<path d="M6.5 17.5h0"/>'
            + '<path d="M9.8 17.5h0"/>'),
        phoneBattery: svg24(OUTLINE,
            '<path d="M5.4 4.2L6 2.6L7.5 2L16.5 2L18 2.6L18.6 4.2L18.6 19.8L18 21.4L16.5 22L7.5 22L6 21.4L5.4 19.8L5.4 4.2"/>'
            + '<path d="M10.9 3.1L13.1 3.1"/>'
            + '<path d="M12 9.2L10.9 12L13.1 12L12 14.8"/>'),
        distance: svg24(OUTLINE,
            '<path d="M2 20L3.1 22L5.4 22L6.5 20L5.4 18.1L3.1 18.1L2 20"/>'
            + '<path d="M20 6.5L22 5.4L22 3.1L20 2L18.1 3.1L18.1 5.4L20 6.5"/>'
            + '<path d="M11 20L17.2 20L20 18.9L21.1 16.1L20 13.2L17.2 12.1L8.2 12.1L5.4 11L4.2 8.2L5.4 5.4L8.2 4.2L13.2 4.2"/>'),
        steps: svg24(OUTLINE,
            '<path d="M1 18.5L1 6.5L6 8.5L10 5.5L15 10.5L23 14.5L23 18.5Z"/>'
            + '<path d="M10 10.5L12 8.5"/>'
            + '<path d="M13 12.5L15 10.5"/>'
            + '<path d="M1 14.5L15 15.5"/>'
            + '<path d="M15 18.5L17 11.5"/>'),
        sleep: svg24(OUTLINE,
            '<path d="M3.9 22L3.9 18.2L2.6 17L2.6 5.8L6.4 2L17.6 2L21.4 5.8L21.4 17L17.6 20.8L6.4 20.8Z"/>'
            + '<path d="M16.4 15.8L7.6 15.8"/>'
            + '<path d="M16.4 7L7.6 7"/>'
            + '<path d="M7.6 15.8L16.4 7"/>'),
        hr: svg24(OUTLINE,
            '<path d="M12 22L21.5 12.5L21.5 6.8L16.8 2L12 6.8L7.2 2L2.5 6.8L2.5 12.5L12 22Z"/>'),
        // The drawn sunrise/sunset arrow (status_row.c ARROW_PATH_INFO, 8 px tall: a
        // stem, a head 3 px tall and 2 px either side, outline and fill), at 2.5x.
        sun: svg24(OUTLINE,
            '<path d="M12 2v12.5"/>'
            + '<path d="M7 14.5L12 22L17 14.5Z" fill="currentColor"/>'),
        // The weather condition slot's sample, a partly cloudy afternoon (the city's weather
        // icon too).
        condition: CONDITION.svg('SUN_CLOUD'),
        // The sun and moon slots (see the header): the next dusk, the Clear sun, and the moon's
        // eight phases (OUTLINE_OF_ICON names each one's status icon).
        dusk: svg24(OUTLINE,
            '<path d="M12 10V2"/><path d="m4.93 10.93 1.41 1.41"/><path d="M2 18h2"/><path d="M20 18h2"/>'
            + '<path d="m19.07 10.93-1.41 1.41"/><path d="M22 22H2"/><path d="m16 6-4 4-4-4"/>'
            + '<path d="M16 18a4 4 0 0 0-8 0"/>'),
        dawn: svg24(OUTLINE,
            '<path d="M12 2v8"/><path d="m4.93 10.93 1.41 1.41"/><path d="M2 18h2"/><path d="M20 18h2"/>'
            + '<path d="m19.07 10.93-1.41 1.41"/><path d="M22 22H2"/><path d="m8 6 4-4 4 4"/>'
            + '<path d="M16 18a4 4 0 0 0-8 0"/>'),
        dayLength: CONDITION.svg('SUN'),
        moonNew: svg24(OUTLINE, '<circle cx="12" cy="12" r="8.5" stroke-dasharray="1.6 2.4"/>'),
        moonWaxCres: moonLit('M12 3.5A8.5 8.5 0 0 1 12 20.5A4.25 8.5 0 0 0 12 3.5Z'),
        moonFirstQtr: moonLit('M12 3.5A8.5 8.5 0 0 1 12 20.5Z'),
        moonWaxGib: moonLit('M12 3.5A8.5 8.5 0 0 1 12 20.5A4.25 8.5 0 0 1 12 3.5Z'),
        moonFull: svg24(OUTLINE, '<circle cx="12" cy="12" r="8.5" fill="currentColor"/>'),
        moonWanGib: moonLit('M12 3.5A8.5 8.5 0 0 0 12 20.5A4.25 8.5 0 0 0 12 3.5Z'),
        moonLastQtr: moonLit('M12 3.5A8.5 8.5 0 0 0 12 20.5Z'),
        moonWanCres: moonLit('M12 3.5A8.5 8.5 0 0 0 12 20.5A4.25 8.5 0 0 1 12 3.5Z'),
        // The Plugin value's icons (see the header), each turning one on before off.
        switchOn: svg24(OUTLINE,
            '<path d="M14 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/>'
            + '<path d="M2 12a6 6 0 0 1 6 -6h8a6 6 0 0 1 6 6a6 6 0 0 1 -6 6h-8a6 6 0 0 1 -6 -6"/>'),
        switchOff: svg24(OUTLINE,
            '<path d="M6 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/>'
            + '<path d="M2 12a6 6 0 0 1 6 -6h8a6 6 0 0 1 6 6a6 6 0 0 1 -6 6h-8a6 6 0 0 1 -6 -6"/>'),
        wifi: svg24(OUTLINE,
            '<path d="M12 18l.01 0"/>'
            + '<path d="M9.172 15.172a4 4 0 0 1 5.656 0"/>'
            + '<path d="M6.343 12.343a8 8 0 0 1 11.314 0"/>'
            + '<path d="M3.515 9.515c4.686 -4.687 12.284 -4.687 17 0"/>'),
        wifiOff: svg24(OUTLINE,
            '<path d="M12 18l.01 0"/>'
            + '<path d="M9.172 15.172a4 4 0 0 1 5.656 0"/>'
            + '<path d="M6.343 12.343a7.963 7.963 0 0 1 3.864 -2.14m4.163 .155a7.965 7.965 0 0 1 3.287 2"/>'
            + '<path d="M3.515 9.515a12 12 0 0 1 3.544 -2.455m3.101 -.92a12 12 0 0 1 10.325 3.374"/>'
            + '<path d="M3 3l18 18"/>'),
        bluetoothOff: svg24(OUTLINE,
            '<path d="M3 3l18 18"/>'
            + '<path d="M16.438 16.45l-4.438 3.55v-8m0 -4v-4l5 4l-2.776 2.22m-2.222 1.779l-5 4"/>'),
        plug: svg24(OUTLINE,
            '<path d="M12 22v-5"/>'
            + '<path d="M15 8V2"/>'
            + '<path d="M17 8a1 1 0 0 1 1 1v4a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1z"/>'
            + '<path d="M9 8V2"/>'),
        // The outline the watch's drawings were made from: the rising tide's arrow up on the
        // left, the falling tide's arrow down on the right, and a wave under both.
        tide: svg24(OUTLINE,
            '<path d="M7 3v11"/><path d="M4 6l3-3l3 3"/>'
            + '<path d="M17 3v11"/><path d="M14 11l3 3l3-3"/>'
            + '<path d="M2 19c2 0 2.5-2.5 5-2.5s3 2.5 5 2.5s2.5-2.5 5-2.5s3 2.5 5 2.5"/>'),
        timer: svg24(OUTLINE,
            '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5l2.9-2.9"/>' + STOPWATCH_TOP),
        timerPaused: svg24(OUTLINE,
            '<circle cx="12" cy="13.5" r="7.5"/><path d="M10.2 11v5"/><path d="M13.8 11v5"/>' + STOPWATCH_TOP),
        pomodoro: svg24(OUTLINE,
            '<path d="M12 7.5c-4.4 0-8 2.9-8 6.8S7.6 21 12 21s8-2.8 8-6.7s-3.6-6.8-8-6.8"/>'
            + '<path d="M12 7.5V3.5"/><path d="M12 7.5c-1.2-1.7-2.8-2.3-4.5-2"/><path d="M12 7.5c1.2-1.7 2.8-2.3 4.5-2"/>'),
        flag: svg24(OUTLINE, '<path d="M5.5 21V3.5"/><path d="M5.5 4h12l-2.5 4.5l2.5 4.5h-12"/>'),
        plane: svg24(OUTLINE,
            '<path d="M16 10h4a2 2 0 0 1 0 4h-4l-4 7h-3l2-7h-4l-2 2h-3l2-4l-2-4h3l2 2h4l-2-7h3z"/>'),
        train: svg24(OUTLINE,
            '<path d="M7 3.5h10a2 2 0 0 1 2 2v9.5a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 15V5.5a2 2 0 0 1 2-2"/>'
            + '<path d="M5 10.5h14"/><path d="M8.5 14h.01"/><path d="M15.5 14h.01"/><path d="M8 17.5l-2 3.5"/>'
            + '<path d="M16 17.5l2 3.5"/>'),
        ball: svg24(OUTLINE,
            '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5l4 3l-1.5 4.5h-5L8 10.5z"/><path d="M12 3.5v4"/>'
            + '<path d="M16 10.5l4-1.5"/><path d="M14.5 15l2.5 3.5"/><path d="M9.5 15L7 18.5"/><path d="M8 10.5L4 9"/>'),
        parcel: svg24(OUTLINE,
            '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5l8-4.5"/><path d="M12 12v9"/>'
            + '<path d="M8 5.2l8 4.6"/>')
    };

    // The outline of each status icon a slot draws by the id its bake packs, by the icon's name
    // (status-line-catalog.js ICONS): the Moon phase's phases (slot-text.js moonIcon), the Plugin
    // value's icons (plugin-values.js iconId), its own forms and the other slots' drawings it can
    // take, and Sunrise/sunset's in each Shows (sky-slots.js iconOf; the sun's arrow pointed down,
    // as the samples read a sunset). The same by the id, as the bake packs it, with the weather
    // condition's glyphs (condition-icons.js, the COND_ ids).
    var OUTLINE_NAMES = {MOON_NEW: 'moonNew', MOON_WAX_CRES: 'moonWaxCres', MOON_FIRST_QTR: 'moonFirstQtr',
        MOON_WAX_GIB: 'moonWaxGib', MOON_FULL: 'moonFull', MOON_WAN_GIB: 'moonWanGib', MOON_LAST_QTR: 'moonLastQtr',
        MOON_WAN_CRES: 'moonWanCres', PV_SWITCH: 'switchOn', PV_SWITCH_OFF: 'switchOff', PV_WIFI: 'wifi',
        PV_WIFI_OFF: 'wifiOff', PV_BT: 'bluetooth', PV_BT_OFF: 'bluetoothOff', PV_PLUG: 'plug', PV_PHONE: 'phoneBattery',
        PV_CALENDAR: 'countdown', PV_TIDE: 'tide', PV_TIMER: 'timer', PV_TIMER_PAUSED: 'timerPaused',
        PV_POMODORO: 'pomodoro', PV_FLAG: 'flag', PV_PLANE: 'plane', PV_TRAIN: 'train', PV_BALL: 'ball',
        PV_PARCEL: 'parcel', TEMP: 'temp', DEWPOINT: 'dew', UV: 'uv', WIND: 'wind', GUST: 'gust',
        AQI: 'aqi', POLLEN: 'pollen', DAWN: 'dawn', DUSK: 'dusk', STEPS: 'steps', DISTANCE: 'distance',
        SLEEP: 'sleep', HR: 'hr', DRAWN_SUN: 'sun', DRAWN_SUNSET: 'sun'};
    var OUTLINE_OF_ICON = {};
    Object.keys(OUTLINE_NAMES).forEach(function (name) { OUTLINE_OF_ICON[STATUS_ICONS[name]] = ICONS[OUTLINE_NAMES[name]]; });
    CONDITION.KEYS.forEach(function (key) {
        var id = STATUS_ICONS['COND_' + key];
        if (id !== undefined) { OUTLINE_OF_ICON[id] = CONDITION.svg(key); }
    });

    /**
     * The page's outline of a status icon a slot draws by the id its bake packs (OUTLINE_OF_ICON):
     * the Moon phase slot's and the Plugin value's.
     * @param {number} id A status icon id (status-line-catalog.js ICONS).
     * @returns {?string} Its <svg>; null for an id with none here (a text-only look's).
     */
    function outlineOfIcon(id) {
        return OUTLINE_OF_ICON[id] || null;
    }

    // Register into the engine's icon registry when it is there: always on the page
    // (engine.js is a lib file, concatenated ahead of every app file), and under Node
    // only once a test has loaded the engine — a bare require just exports the map.
    var P = (typeof global !== 'undefined' && global.PConf && global.PConf.icons) ? global.PConf
        : (typeof window !== 'undefined' && window.PConf && window.PConf.icons) ? window.PConf
        : (typeof PConf !== 'undefined' && PConf && PConf.icons) ? PConf
        : null;
    if (P) {
        P.icons.register('rain', ICONS.rain);
        P.icons.register('uv', ICONS.uv);
        P.icons.register('wind', ICONS.wind);
        P.icons.register('gust', ICONS.gust);
        P.icons.register('aqi', ICONS.aqi);
        P.icons.register('pollen', ICONS.pollen);
        P.icons.register('battery', ICONS.battery);
        P.icons.register('bluetooth', ICONS.bluetooth);
        P.icons.register('quiet', ICONS.quiet);
        P.icons.register('snooze', ICONS.snooze);
        P.icons.register('moon', ICONS.moon);
        P.icons.register('temp', ICONS.temp);
        P.icons.register('dew', ICONS.dew);
        // The five weather slots draw the glyph of the item whose Bold they take
        // (status-line-catalog.js boldKind): the thermometer, the droplets, the rain alert's
        // rain cloud for the precipitation's chance and amount, and the cloud.
        P.icons.register('highLow', ICONS.temp);
        P.icons.register('humidity', ICONS.dew);
        P.icons.register('rainChance', ICONS.rain);
        P.icons.register('rainAmount', ICONS.rain);
        P.icons.register('cloud', CONDITION.svg('CLOUD'));
        P.icons.register('countdown', ICONS.countdown);
        P.icons.register('phoneBattery', ICONS.phoneBattery);
        P.icons.register('distance', ICONS.distance);
        P.icons.register('steps', ICONS.steps);
        P.icons.register('sleep', ICONS.sleep);
        P.icons.register('hr', ICONS.hr);
        P.icons.register('sun', ICONS.sun);
        P.icons.register('condition', ICONS.condition);
        P.icons.register('switchOn', ICONS.switchOn);
        P.icons.register('switchOff', ICONS.switchOff);
        P.icons.register('wifi', ICONS.wifi);
        P.icons.register('wifiOff', ICONS.wifiOff);
        P.icons.register('bluetoothOff', ICONS.bluetoothOff);
        P.icons.register('plug', ICONS.plug);
        P.icons.register('tide', ICONS.tide);
        P.icons.register('timer', ICONS.timer);
        P.icons.register('timerPaused', ICONS.timerPaused);
        P.icons.register('pomodoro', ICONS.pomodoro);
        P.icons.register('flag', ICONS.flag);
        P.icons.register('plane', ICONS.plane);
        P.icons.register('train', ICONS.train);
        P.icons.register('ball', ICONS.ball);
        P.icons.register('parcel', ICONS.parcel);
        P.icons.register('calendar', ICONS.countdown);
        P.icons.register('dusk', ICONS.dusk);
        P.icons.register('dawn', ICONS.dawn);
        P.icons.register('dayLength', ICONS.dayLength);
        P.icons.register('moonNew', ICONS.moonNew);
        P.icons.register('moonWaxCres', ICONS.moonWaxCres);
        P.icons.register('moonFirstQtr', ICONS.moonFirstQtr);
        P.icons.register('moonWaxGib', ICONS.moonWaxGib);
        P.icons.register('moonFull', ICONS.moonFull);
        P.icons.register('moonWanGib', ICONS.moonWanGib);
        P.icons.register('moonLastQtr', ICONS.moonLastQtr);
        P.icons.register('moonWanCres', ICONS.moonWanCres);
    }

    var api = {ICONS: ICONS, outlineOfIcon: outlineOfIcon};
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.StatusSlotIcons = api; }
})();
