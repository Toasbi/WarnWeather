// src/pkjs/page/layout/preview-watch.js — ES5, WebView (+ Node for tests). The Watchface tab's
// pinned preview (block 'watchPreview'): each view of the cycle — Default, then the flicks —
// drawn as the watch shows it, on its screen's own grid (144×168, emery 200×228, the Pebble
// Round 2 a circle 260 across) with every band on the seat the watch gives it (view-cycle.js
// stackSeats: the walk layout.c's layout_compute_spec makes, presets in their tier's legacy
// order), in the theme's colours.
// What fills the bands: the top bar and the status bars with the Status bars tab's sample
// slots (preview-status-bars.js barSlots), the calendar around today in its weekday and
// today colours, the clock at the samples' 15:00 in the watch's own digits, and the
// forecast, radar and health graphs as the
// Graphs tab's previews draw them, laid into the band, and on the Pebble Time 2 Daily summary
// over the clock, or over or under the forecast graph in its band, each day where the watch
// draws it (dailyBand). It is a picture of the layout and
// the look, not a pixel copy: the watch's Gothic text is the page's sans. Holidays are the
// ones the phone has cached for the picked country (userData.holidays). The Time card's
// Clock font picker draws each face's clock the same way (picture resolver
// 'timeFontPicture').
/* global VIEW_CYCLE */
(function () {
    var NODE = typeof require !== 'undefined';
    var PConf = (typeof global !== 'undefined' && global.PConf && global.PConf.blocks) ? global.PConf
        : (typeof window !== 'undefined' && window.PConf) ? window.PConf
        : null;
    var VC = NODE ? require('../../layout/domain/view-cycle.js') : VIEW_CYCLE;
    var WL = NODE ? require('./watch-layout.js') : window.WatchLayout;
    // The round screen's geometry (the Pebble Round 2).
    var RS = NODE ? require('../../layout/domain/round-screen.js') : window.RoundScreen;
    var svgLib = NODE ? require('../settings/preview-svg.js') : window.PreviewSvg;
    var resolveInk = NODE ? require('../../theme/domain/resolve-ink.js') : window.ResolveInk;
    var statusBars = NODE ? require('../status-bars/preview-status-bars.js') : window.PreviewStatusBars;
    var previewForecast = NODE ? require('../forecast-graphs/preview-forecast.js') : window.PreviewForecast;
    var forecastSample = NODE ? require('../forecast-graphs/forecast-sample.js') : window.ForecastSample;
    var spanHours = NODE ? require('../../weather/domain/forecast-span-hours.js') : window.ForecastSpanHours;
    // Graph styles (Pebble Time 2): a screen's forecast graph draws its own style's settings
    // (graph-styles-page.js screenSettings).
    var graphStylesPage = NODE ? require('../forecast-graphs/graph-styles-page.js') : window.GraphStylesPage;
    // The watch's own clock digits (scripts/gen-clock-glyphs-page.js): Roboto and Bitham.
    var clockGlyphs = NODE ? require('./clock-glyphs.generated.js') : window.ClockGlyphs;
    var WT = NODE ? require('./watch-text.js') : window.WatchText;
    // The watch's own status icon drawings (status-pixels.generated.js), at a bar's box.
    var PixelIcon = NODE ? require('../weather/pixel-icon.js') : window.PixelIcon;
    var dateFormat = NODE ? require('../../calendar/domain/date-format.js') : window.DateFormat;
    var esc = NODE ? require('../../config-ui/lib/html.js').esc : PConf.html.esc;
    // The page's shared parts (config-ui/lib/ui.js): the block's styles go on the page through it.
    var kit = NODE ? require('../../config-ui/lib/ui.js') : PConf.ui;
    // The frame every screen picture sits in: the screen on its own ground, with a margin of it.
    var screenFrame = NODE ? require('./screen-frame.js') : window.ScreenFrame;
    // Daily summary (Pebble Time 2): the watch's rules for its look (daily_summary.h, mirrored),
    // its weather icons' ids, and the day lines' colour, the graph style's night colours'.
    var DSL = NODE ? require('../../layout/domain/daily-summary-look.js') : window.DailySummaryLook;
    var catalog = NODE ? require('../../status-bars/domain/status-line-catalog.js') : window.StatusLineCatalog;
    var lineStyle = NODE ? require('../../forecast-graphs/domain/line-style.js') : window.LineStyle;

    /**
     * The radar and health previews, which register as blocks only.
     * @param {string} id 'radarPreview' | 'healthPreview'.
     * @returns {?function} The block function.
     */
    function previewBlock(id) {
        if (NODE) {
            return id === 'radarPreview' ? require('../weather/preview-radar.js').radarPreview
                : require('../health/preview-health.js').healthPreview;
        }
        return PConf && PConf.blocks ? PConf.blocks.get(id) : null;
    }

    // Each screen family's grid (view-cycle.js familyOf: the 144 px watches, emery, the round
    // Pebble Round 2). A round watch draws with emery's fonts, glyphs and drawings, so what is
    // only of the two sizes of watch is indexed by `f ? 1 : 0`, a draw context's `f`.
    var ROUND = VC.FAMILY_ROUND;
    var SCREEN = [
        { w: 144, h: 168 },
        { w: 200, h: 228 },
        { w: RS.D, h: RS.D }
    ];
    // The columns emery keeps clear at each side of its text bands (layout.c LAYOUT_PAD_X). On a
    // round screen the circle leaves each band its own.
    var PAD_X = [0, 2];
    // The Gothic size of the Watch bar, and of the other bars: the large one and the squeezed one
    // of a full screen (layout.c status_tier_for).
    var STRIP_FONT = [18, 24, RS.STRIP.font];
    var ROW_FONT = [{ row: 18, rowFull: 14 }, { row: 24, rowFull: 18 }, RS.ROW_FONT];
    // A screen's name (screens.js nameOf), the caption under its picture.
    var screens = NODE ? require('../../layout/domain/screens.js') : window.Screens;
    // The watch's text in the page: a narrow system sans stands in for the watch's Gothic.
    var FONT = "Roboto, 'Helvetica Neue', Arial, sans-serif";
    // The clock's three faces, by weight and spacing (the watch's own glyphs are bitmaps).
    var CLOCK_FACE = {
        roboto: { family: FONT, weight: 700, spacing: 0 },
        leco: { family: FONT, weight: 300, spacing: 1 },
        bitham: { family: "'Arial Black', 'Helvetica Neue', Arial, sans-serif", weight: 900, spacing: 0 }
    };
    // The samples' time: the forecast and the status bars' readings are a fixed afternoon.
    var CLOCK_TEXT = '15:00';
    // What a band is called in a screen's spoken description (a status bar by its name,
    // screens.js barName).
    var GRAPH_NAME = { forecast: 'Forecast', radar: 'Radar', health: 'Health graph' };

    /**
     * A Pebble colour setting as CSS: the stored 0xRRGGBB int, or a hex string as is.
     * @param {*} v The stored value.
     * @param {string} fallback The colour when it is unset.
     * @returns {string} '#RRGGBB'.
     */
    function hex(v, fallback) {
        if (typeof v === 'number' && isFinite(v)) { return '#' + ('000000' + (v >>> 0).toString(16)).slice(-6).toUpperCase(); }
        if (typeof v === 'string' && /^#?[0-9a-f]{6}$/i.test(v)) { return (v.charAt(0) === '#' ? v : '#' + v).toUpperCase(); }
        return fallback;
    }

    /**
     * Black or white, whichever reads over a fill (the watch's gcolor_legible_over).
     * @param {string} fill '#RRGGBB'.
     * @returns {string} '#000000' | '#FFFFFF'.
     */
    function legibleOver(fill) {
        var n = parseInt(fill.slice(1), 16);
        var lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
        return lum > 140 ? '#000000' : '#FFFFFF';
    }

    /**
     * One line of the watch's text.
     * @param {number} x Anchor x.
     * @param {number} y Baseline.
     * @param {number} size Font size.
     * @param {string} fill Colour.
     * @param {string} anchor 'start' | 'middle' | 'end'.
     * @param {number} weight Font weight.
     * @param {string} s The text (escaped here).
     * @param {Object} [face] A CLOCK_FACE entry (family, letter spacing).
     * @returns {string} SVG markup.
     */
    function text(x, y, size, fill, anchor, weight, s, face) {
        var fam = face ? face.family : FONT;
        return '<text x="' + r1(x) + '" y="' + r1(y) + '" font-size="' + size + '" fill="' + fill
            + '" text-anchor="' + anchor + '" font-weight="' + weight + '" font-family="' + esc(fam) + '"'
            + (face && face.spacing ? ' letter-spacing="' + face.spacing + '"' : '') + '>' + esc(s) + '</text>';
    }

    function r1(v) { return Math.round(v * 10) / 10; }

    /**
     * The theme the watch draws: the picked one, or dark on a watch without the light
     * polarity (aplite), as the Status bars preview reads it.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @returns {string} 'dark' | 'light' | 'bw' | 'bw-light'.
     */
    function themeOf(S, env) {
        return env && env.themePolarity === false ? 'dark' : (S.theme || 'dark');
    }

    /**
     * The screen family of the watch the page is open for.
     * @param {?Object} env Platform env.
     * @returns {number} An index of SCREEN.
     */
    function familyOf(env) { return VC.familyOf(env && env.platform); }

    /**
     * A view's bands where the watch places them (watch-layout.js).
     * @param {!Object} spec The view. @param {number} f Screen family.
     * @param {{centreOff: number, inkH: number}} ink The time font's ink.
     * @returns {!Object} stackLayout's answer, a round screen's roundLayout's
     */
    function placedOn(spec, f, ink) {
        return f === ROUND ? WL.roundLayout(spec, ink) : WL.stackLayout(spec, f, ink);
    }

    /**
     * Where each band of one view sits on its screen: where the watch places it
     * (watch-layout.js stackLayout and roundLayout, layout.c layout_compute_spec, kept in lockstep
     * with it), the clock's ink centred between its neighbours' for the time font drawn. On a
     * rectangular screen a band spans it, emery's rows and calendar less their side pads, and one
     * that fills the stack and ends it runs on to the screen's bottom edge (emery's floor keeps 4
     * rows the forecast's hour labels end in: graphBand's foot). On a round one each band takes the
     * columns the circle leaves its rows.
     * @param {!Object} spec One ViewSpec of the cycle.
     * @param {number} f Screen family (an index of SCREEN).
     * @param {{centreOff: number, inkH: number}} [ink] The time font's ink (clockInk), Roboto's
     *     by default.
     * @returns {{strip: number, bar: {x: number, y: number, w: number, h: number}, tier: number,
     *     bands: !Array<{band: string, x: number, y: number, w: number, h: number}>}}
     *     The top bar's height (0 without one) and its row's box, the status rows' tier and each
     *     band's box.
     */
    function layoutView(spec, f, ink) {
        var lay = placedOn(spec, f, ink || clockInk(null, f, false));
        if (f === ROUND) { return { strip: lay.strip.h, bar: lay.strip, tier: lay.tier, bands: lay.bands }; }
        var last = lay.bands[lay.bands.length - 1];
        if (last && last.band === lay.fill) { last.h = SCREEN[f].h - last.y; }
        return { strip: spec.stripOff ? 0 : STRIP[f].h, bar: barRowBox('top', f, STRIP[f].y, STRIP[f].h),
            tier: lay.tier, bands: lay.bands.map(function (b) {
                var text = b.band === 'A' || b.band === 'B' || (b.band === 'T' && spec.top === VC.TOP_CAL);
                var pad = text ? PAD_X[f] : 0;
                return { band: b.band, x: pad, y: b.y, w: SCREEN[f].w - 2 * pad, h: b.h };
            }) };
    }

    /**
     * The time font's ink as the watch seats its clock with it (clock_ink.c): its centre's
     * offset in the band and the digits' ink height (clockSet's).
     * @param {?Object} S Settings (timeFont), null for Roboto.
     * @param {number} f Screen family.
     * @param {boolean} bw A black-and-white watch or theme (the 1-bit faces).
     * @returns {{centreOff: number, inkH: number}}
     */
    function clockInk(S, f, bw) {
        var font = S && (S.timeFont === 'leco' || S.timeFont === 'bitham') ? S.timeFont : 'roboto', size = f ? 1 : 0;
        var row = clockGlyphs ? clockGlyphs.ink[size][font] : null, set = clockSet(font, { f: size, bw: bw });
        return { centreOff: row ? row.centreOff : 0, inkH: set ? set.inkH : (f ? 46 : 35) };
    }

    /**
     * Whether the watch marks a day as a holiday: Holiday highlight on, and the phone's
     * cached holidays (userData.holidays, nager-source.js forPage) are those of the country
     * the page has picked, with a nationwide entry that day or one for the picked region
     * (nager-source.js isHoliday). A country the phone holds nothing for marks no day.
     * @param {Object} S Settings.
     * @param {?{country: string, years: Object}} holidays userData.holidays.
     * @param {Date} d The day.
     * @returns {boolean}
     */
    function isHoliday(S, holidays, d) {
        if (S.holidaysEnabled === false || !holidays || !holidays.years) { return false; }
        if (dateFormat.effectiveHolidayCountry(S) !== holidays.country) { return false; }
        var list = holidays.years[d.getFullYear()] || [], region = S.holidayRegion || 'all', i;
        var md = ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
        for (i = 0; i < list.length; i++) {
            if (list[i][0] !== md) { continue; }
            if (list[i][1] === null) { return true; }
            if (region !== 'all' && list[i][1] && list[i][1].indexOf(region) !== -1) { return true; }
        }
        return false;
    }

    /**
     * C's integer division (truncating toward zero), for the watch's own arithmetic.
     * @param {number} a Dividend.
     * @param {number} b Divisor.
     * @returns {number}
     */
    function cdiv(a, b) {
        var q = a / b;
        return q < 0 ? Math.ceil(q) : Math.floor(q);
    }

    /**
     * The calendar: its rows of seven days around today (the previous week first on a
     * three-row calendar that starts there), today on a rounded cell in the today colour
     * (Auto: its day's), holidays in the holiday colour and Saturdays and Sundays in theirs
     * — all in the ink on a black-and-white watch or theme — and bold: today, a holiday,
     * and a weekend day whose colour differs from the ink (calendar_layer.c). Cells and the
     * digits' seat are the watch's (calendar_cell_rect, watch-layout.js calendarTextTop): Gothic
     * 18, 24 on emery, each date centred in its cell, on emery and a round screen a two-digit date
     * starting with 1 a column left.
     * @param {Object} S Settings.
     * @param {{x: number, y: number, w: number, h: number}} box The band.
     * @param {number} rows 2 | 3.
     * @param {{fg: string, color: boolean, f: number, family: number, now: Date, holidays: ?Object}} cx
     *     Draw context.
     * @returns {string} SVG markup.
     */
    function calendarBand(S, box, rows, cx) {
        var cw = cdiv(box.w, 7), rh = cdiv(box.h, rows), e = '', i;
        var startMon = S.weekStartDay !== 'sun';
        var col = startMon ? (cx.now.getDay() + 6) % 7 : cx.now.getDay();
        var todayAt = col + (rows === 3 && S.firstWeek !== 'curr' ? 7 : 0);
        var sun = hex(S.colorSunday, '#FF0055'), sat = hex(S.colorSaturday, '#FF0055');
        var holidayInk = hex(S.colorUSFederal, '#0055FF');
        var size = cx.f && cx.family !== ROUND ? 24 : RS.CAL.font;
        /** @param {number} dow @param {boolean} holiday @returns {string} */
        function dayColor(dow, holiday) {
            if (!cx.color) { return cx.fg; }
            return holiday ? holidayInk : dow === 0 ? sun : dow === 6 ? sat : cx.fg;
        }
        for (i = 0; i < rows * 7; i++) {
            var d = new Date(cx.now.getFullYear(), cx.now.getMonth(), cx.now.getDate() + (i - todayAt));
            var dow = d.getDay(), x = box.x + cdiv((i % 7) * box.w, 7), y = box.y + cdiv(Math.floor(i / 7) * box.h, rows);
            var holiday = isHoliday(S, cx.holidays, d);
            var ink = dayColor(dow, holiday);
            var bold = holiday || (dow === 0 && sun !== cx.fg) || (dow === 6 && sat !== cx.fg);
            if (i === todayAt) {
                // Black is the Auto sentinel: today's cell takes its weekday's colour.
                var pick = hex(S.colorToday, '#000000');
                var fill = !cx.color ? cx.fg : (pick === '#000000' ? ink : pick);
                e += '<rect x="' + x + '" y="' + y + '" width="' + cw + '" height="' + rh + '" rx="1" fill="' + fill + '"></rect>';
                ink = legibleOver(fill);
                bold = true;
            }
            var day = String(d.getDate());
            var top = WL.calendarTextTop(y, rh, size, cx.family);
            var shift = cx.f && day.length === 2 && day.charAt(0) === '1' ? 1 : 0;
            e += WT.inBox(size, bold, { x: x - shift, y: top, w: cw }, 'center', ink, day);
        }
        return e;
    }

    // The system font each time font draws from where the watch has no anti-aliased glyphs
    // (clock_ink.h's table): LECO on every watch, and all three faces on the 144 px
    // black-and-white ones.
    var SYSTEM_CLOCK_FONT = {
        0: { leco: 'LECO_42_NUMBERS' },
        1: { leco: 'LECO_60_NUMBERS_AM_PM' },
        bw: { roboto: 'ROBOTO_BOLD_SUBSET_49', leco: 'LECO_42_NUMBERS', bitham: 'BITHAM_42_MEDIUM_NUMBERS' }
    };

    /**
     * The clock's digits for a time font on this watch: the anti-aliased glyph images where the
     * watch has them, else its system font's 1-bit digits, in one shape — each glyph [width,
     * height, left bearing, top (rows below the set's line top), advance, PNG base64], and the
     * digits' union ink rows (inkTop, inkH: the ink height the band seats, clock_ink.c's).
     * @param {string} font 'roboto' | 'leco' | 'bitham'.
     * @param {{bw: boolean, f: number}} cx Draw context.
     * @returns {?{glyphs: !Array, inkTop: number, inkH: number}}
     */
    function clockSet(font, cx) {
        if (!clockGlyphs) { return null; }
        var name = (cx.bw ? SYSTEM_CLOCK_FONT.bw : SYSTEM_CLOCK_FONT[cx.f])[font];
        if (name) { return clockGlyphs.system[name] || null; }
        var aa = clockGlyphs.faces[cx.f] ? clockGlyphs.faces[cx.f][font] : null;
        return aa ? { inkTop: 0, inkH: aa.inkH, glyphs: aa.glyphs.map(function (g) {
            return [g[0], aa.inkH, g[1], 0, g[2], g[3]];
        }) } : null;
    }

    /**
     * The clock: the samples' time in the time colour (the ink on a black-and-white watch or
     * theme), in the watch's own digits (clockSet), seated as time_layer.c seats them: the
     * digits centred on the band by their advances (appendix/clock_seat.h clock_seat_x), their first inked
     * row where the band's ClockInk puts it (clock_ink_top_in_band), each glyph at its pen plus
     * its left bearing. A filter tints them, the time colour flooded through each glyph's
     * alpha, as the watch recolours the glyphs' palettes; a black-and-white theme or watch
     * takes them crisp, every alpha cut at half coverage (clock_glyphs.c).
     * @param {Object} S Settings.
     * @param {{x: number, y: number, w: number, h: number}} box The band.
     * @param {{fg: string, color: boolean, bw: boolean, f: number}} cx Draw context.
     * @param {string} tag The band's id suffix.
     * @returns {string} SVG markup.
     */
    function clockBand(S, box, cx, tag) {
        var font = S.timeFont === 'leco' || S.timeFont === 'bitham' ? S.timeFont : 'roboto';
        var fill = cx.color ? hex(S.colorTime, cx.fg) : cx.fg;
        var set = clockSet(font, cx);
        if (!set) {
            var face = CLOCK_FACE[font], size = cx.f ? 60 : 45;
            return text(box.x + box.w / 2, box.y + box.h / 2 + size * 0.36, size, fill, 'middle', face.weight,
                CLOCK_TEXT, face);
        }
        var ink = clockGlyphs.ink[cx.f][font], advance = 0, i;
        var idx = CLOCK_TEXT.split('').map(function (c) { return c === ':' ? 10 : c.charCodeAt(0) - 48; });
        for (i = 0; i < idx.length; i++) { advance += set.glyphs[idx[i]][4]; }
        var pen = box.x + Math.floor(box.w / 2) - Math.floor(advance / 2);
        var top = box.y + Math.floor(box.h / 2) + ink.centreOff - Math.floor(set.inkH / 2);
        var id = 'ck-' + tag, imgs = '';
        for (i = 0; i < idx.length; i++) {
            var g = set.glyphs[idx[i]], uri = 'data:image/png;base64,' + g[5];
            imgs += '<image x="' + (pen + g[2]) + '" y="' + (top + g[3] - set.inkTop) + '" width="' + g[0]
                + '" height="' + g[1] + '" preserveAspectRatio="none" href="' + uri + '" xlink:href="' + uri + '"></image>';
            pen += g[4];
        }
        var alpha = cx.color ? 'SourceAlpha' : 'cut';
        return '<filter id="' + id + '" color-interpolation-filters="sRGB">'
            + (cx.color ? '' : '<feComponentTransfer in="SourceAlpha" result="cut">'
                + '<feFuncA type="discrete" tableValues="0 0 1 1"></feFuncA></feComponentTransfer>')
            + '<feFlood flood-color="' + fill + '"></feFlood><feComposite in2="' + alpha + '" operator="in"></feComposite>'
            + '</filter><g filter="url(#' + id + ')">' + imgs + '</g>';
    }

    // A status row as status_row.c lays it out (status_row_layout.c, status_metrics.h): a slot
    // is its icon, STATUS_ROW_ICON_TEXT_GAP, its text and, for a wind reading, the direction
    // arrow after another gap; the edge slots take their full width first, from
    // STATUS_ROW_MARGIN in and STATUS_ROW_GROUP_GAP apart, and the middle one is centred on
    // the row in what they leave, STATUS_ROW_GROUP_GAP from each and STATUS_ROW_MIDDLE_GAP
    // where the row has the room. Icons are 6/9 of the line's height (the top strip's 5/9).
    var ROW_MARGIN = 2, ICON_GAP = 3, GROUP_GAP = 6, MIDDLE_GAP = 12;
    // The top strip's band (layout.c L.top_status): from the window's top pad, as tall as a
    // clamp-free line of its font (STATUS_LARGE_BAND_H, status_min_band_h) — taller than the
    // rows it reserves above the next band, so its line's tails run on into them. calY: where a
    // top area leading under it starts, on the strip's ink (strip_calendar_seat: the pad, the
    // band less STATUS_TOP_STRIP_LIFT, and emery's STATUS_STRIP_CAL_GAP).
    var STRIP = [{ y: 0, h: 17, calY: 15 }, { y: 2, h: 21, calY: 23 }];
    // The Watch bar's row sits inset in its strip (top_status_layer.c content_rect): PADDING
    // columns at the left, and at the right on the 144 px watches, where a flush right slot
    // would clip the battery's nub; emery's right is flush. The other bars' rows span their
    // band (status_bar.c), so only the Watch bar has these. test/page/layout/
    // watch-bar-geometry.test.js reads both from the C.
    var STRIP_INSET = [{ left: 4, right: 4 }, { left: 4, right: 0 }];
    // The Watch battery glyph (battery_glyph.h): the charging bolt's lane (empty while the
    // watch is not charging), a 17 × 10 body, a 2-column nub.
    var BATTERY = { w: 29, h: 10, lane: 10, nub: 2 };

    // status_metrics.h's seat of a line in a band (view-cycle.js, the placement's own copy).
    var seatY = WL.statusSeatY, glyphBelow = WL.statusGlyphBelow;

    /**
     * The Watch battery glyph at the sample's 80 % charge: its body outlined, the charge filled,
     * the nub past its right edge, the bolt's lane empty.
     * @param {number} x The glyph's left edge (its lane's).
     * @param {number} mid The row's cap centre.
     * @param {string} fg Ink.
     * @returns {string} SVG markup.
     */
    function batteryGlyph(x, mid, fg) {
        var bx = x + BATTERY.lane, bw = BATTERY.w - BATTERY.lane - BATTERY.nub, y = mid - BATTERY.h / 2;
        return '<rect x="' + (bx + 0.5) + '" y="' + (y + 0.5) + '" width="' + (bw - 1) + '" height="' + (BATTERY.h - 1)
            + '" fill="none" stroke="' + fg + '" stroke-width="1"></rect>'
            + '<rect x="' + (bx + bw) + '" y="' + (y + 3) + '" width="' + BATTERY.nub + '" height="' + (BATTERY.h - 6)
            + '" fill="' + fg + '"></rect>'
            + '<rect x="' + (bx + 2) + '" y="' + (y + 2) + '" width="' + Math.round((bw - 4) * 0.8) + '" height="'
            + (BATTERY.h - 4) + '" fill="' + fg + '"></rect>';
    }

    /**
     * The drawing the watch draws a slot's icon with in a row whose icon height is `iconH`: the
     * family's drawing for the box that height paints (or the next smaller box's), the Pebble
     * Classic and Steel's bit mask on aplite.
     * @param {?string} key The drawing's key (preview-status-bars.js slotDrawing).
     * @param {number} iconH The row's icon height.
     * @param {string} fam 'basalt' (the 144 px watches), 'emery' or 'aplite'.
     * @returns {?{w: number, rows: !Array<number>}} The drawing; null for none.
     */
    function drawingAt(key, iconH, fam) {
        if (!key) { return null; }
        if (fam === 'aplite') {
            var sizes = PixelIcon.pixels.icons[key];
            return sizes && sizes.A ? sizes.A : null;
        }
        return PixelIcon.forBox(key, fam, iconH & 1 ? iconH + 2 : iconH + 1);
    }

    /**
     * A slot's drawing on the row, its lit pixels as the watch lights them: its box's middle row
     * on the cap centre, its seat drawn into the box (status_icon_size.h status_icon_top_y); a
     * bit mask its row n / 2 one below (status_row_aplite.c status_mask_draw).
     * @param {{w: number, rows: !Array<number>}} p The drawing.
     * @param {number} x Its left edge. @param {number} mid The row's cap centre.
     * @param {string} fg Ink. @param {boolean} mask A bit mask.
     * @returns {string} SVG markup.
     */
    function drawingOnRow(p, x, mid, fg, mask) {
        var n = p.rows.length;
        var top = mask ? mid + 1 - Math.floor(n / 2) : mid - Math.floor((n - 1) / 2);
        return '<path transform="translate(' + r1(x) + ' ' + r1(top) + ')" fill="' + fg + '" d="' + PixelIcon.path(p)
            + '" shape-rendering="crispEdges"></path>';
    }

    /**
     * A slot's icon (status-slot-icons.js' copy of the watch's), placed on the row.
     * @param {?string} svg The glyph (preview-status-bars.js slotIcon), null for none.
     * @param {number} x Left edge.
     * @param {number} mid The row's cap centre.
     * @param {number} size Icon size.
     * @param {string} fg Ink.
     * @returns {string} SVG markup, '' for an item without one.
     */
    function iconAt(svg, x, mid, size, fg) {
        if (!svg || svg.indexOf('<svg ') !== 0) { return ''; }
        return '<svg x="' + r1(x) + '" y="' + r1(mid - size / 2) + '" width="' + r1(size) + '" height="' + r1(size)
            + '" color="' + fg + '" ' + svg.slice(5);
    }

    /**
     * The wind reading's direction arrow (status_row.c's turned sun arrow), up and to the right.
     * @param {number} x Left edge.
     * @param {number} mid The row's cap centre.
     * @param {number} w Its width (ARROW_W).
     * @param {string} fg Ink.
     * @returns {string} SVG markup.
     */
    function arrowAt(x, mid, w, fg) {
        var c = x + w / 2, r = w / 2;
        return '<path d="M' + r1(c - r) + ' ' + r1(mid + r) + 'L' + r1(c + r) + ' ' + r1(mid - r) + 'M' + r1(c) + ' '
            + r1(mid - r) + 'H' + r1(c + r) + 'V' + r1(mid) + '" fill="none" stroke="' + fg
            + '" stroke-width="1.2" stroke-linecap="square"></path>';
    }

    /**
     * A slot's width with a text this wide (status_row_layout.c status_group_w).
     * @param {number} iw Icon width.
     * @param {number} tw Text width.
     * @param {number} sw Suffix (arrow) width.
     * @returns {number}
     */
    function groupW(iw, tw, sw) {
        return iw + (tw > 0 ? (iw > 0 ? ICON_GAP : 0) + tw : 0) + (sw > 0 ? sw + (tw > 0 ? ICON_GAP : 0) : 0);
    }

    /**
     * A slot fitted into a width (status_row_layout.c fit_group): its text shrinks first, the
     * icon and arrow kept; nothing when they alone do not fit.
     * @param {?{iw: number, tw: number, sw: number}} m The slot's measures.
     * @param {number} maxW The room.
     * @returns {?{tw: number, w: number}} The text's width and the slot's, or null.
     */
    function fitSlot(m, maxW) {
        if (!m || maxW <= 0 || m.iw + m.sw > maxW) { return null; }
        var tw = m.tw;
        var room = maxW - m.iw - (m.iw > 0 && tw > 0 ? ICON_GAP : 0) - (m.sw > 0 ? m.sw + (tw > 0 ? ICON_GAP : 0) : 0);
        if (tw > room) { tw = Math.max(0, room); }
        if (m.iw === 0 && tw === 0) { return null; }
        return { tw: tw, w: groupW(m.iw, tw, m.sw) };
    }

    /**
     * Where a row's three slots go (status_row_layout.c status_row_layout).
     * @param {number} cw The row's content width.
     * @param {!Array<?Object>} m Left, middle and right slots' measures (null: empty).
     * @returns {!Array<?{x: number, tw: number}>} Each slot's left edge and text width.
     */
    function placeSlots(cw, m) {
        /** @param {?Object} q @returns {number} */
        function desired(q) { return q && (q.iw > 0 || q.tw > 0) ? groupW(q.iw, q.tw, q.sw) : 0; }
        var d0 = desired(m[0]), d2 = desired(m[2]), b0, b2;
        if (d0 > 0 && d2 > 0) {
            var room = cw - GROUP_GAP;
            if (d0 + d2 <= room) { b0 = d0; b2 = d2; }
            else {
                var half = room >> 1;
                if (d0 <= d2) { b0 = d0 < half ? d0 : half; b2 = room - b0; }
                else { b2 = d2 < half ? d2 : half; b0 = room - b2; }
            }
        } else { b0 = d0 > 0 ? cw : 0; b2 = d2 > 0 ? cw : 0; }
        var left = fitSlot(m[0], b0), right = fitSlot(m[2], b2);
        var x0 = left ? left.w + GROUP_GAP : 0, x1 = right ? cw - right.w - GROUP_GAP : cw;
        var mid = fitSlot(m[1], x1 - x0), midX = 0;
        if (mid) {
            // MIDDLE_GAP from each neighbour where the row has the room, else the air past
            // GROUP_GAP split evenly between them (all of it to the one, when one is present).
            var lo = x0, hi = x1 - mid.w;
            var ease = Math.min(left && right ? (hi - lo) >> 1 : hi - lo, MIDDLE_GAP - GROUP_GAP);
            if (left) { lo += ease; }
            if (right) { hi -= ease; }
            midX = Math.min(Math.max((cw - mid.w) >> 1, lo), hi);
        }
        return [left ? { x: 0, tw: left.tw } : null, mid ? { x: midX, tw: mid.tw } : null,
            right ? { x: cw - right.w, tw: right.tw } : null];
    }

    /**
     * @param {boolean} top The Watch bar's strip on a rectangular screen (a round one's keeps the
     *     rows' ratio: status_row.c icon_target_h).
     * @param {number} ch The row's Gothic size. @param {number} h The band's height.
     * @returns {number} The row's icon height.
     */
    function rowIconH(top, ch, h) {
        return Math.min(cdiv(ch * (top ? 5 : 6), 9), h - 2);
    }

    // The most steps a slot tries before its short form (status_row_layout.h STATUS_ROW_STEPS):
    // Today's high and low's two (status-pair.js highLowSteps).
    var ROW_STEPS = 2;

    /**
     * Where a row's three slots go once the short forms they brought are swapped in, as the
     * watch does it (status_row_layout.c status_row_swap_short_forms, which
     * scripts/check-row-swap-lockstep.js holds this to): a slot that brought one draws it
     * where the plain row would cut or hide a text, an edge's whole name giving way whenever
     * any text is cut (an `own` slot's, the date's, only where its own text is cut), the wider
     * name first, then the middle where its own is cut, each swap laid out again. A slot that
     * swaps takes its short form's width as its `tw`. A slot with `steps` (Today's high and
     * low's) tries them first at its turn, widest first, each laid out again, and takes the
     * first its room holds, its short form only where none does.
     * @param {number} cw The row's content width.
     * @param {!Array<?{iw: number, tw: number, sw: number, aw: number, own: boolean,
     *     steps: (Array<number>|undefined)}>} m Left, middle and right slots' measures (null:
     *     empty); `aw` the short form's text width, negative when the slot brought none; `own`
     *     whether it gives way only where its own text is cut; `steps` the text widths of the
     *     steps it tries before its short form, widest first (none: absent or []).
     * @returns {{swapped: number, took: !Array<number>, placed: !Array<?{x: number, tw: number}>}}
     *     The slots that swapped, bit i for slot i; the step each slot took (1 its first, 0
     *     none), whose width is then its `tw`; and where each goes (placeSlots).
     */
    function swapShortForms(cw, m) {
        var placed = placeSlots(cw, m), swapped = 0, took = [0, 0, 0];
        var left = m.map(function (it) { return Boolean(it) && it.aw >= 0; });
        var cut = function (it, p) { return Boolean(it) && it.tw > 0 && !(p && p.tw >= it.tw); };
        for (var round = 0; round < 3 && left.some(Boolean); round++) {
            if (!m.some(function (it, i) { return cut(it, placed[i]); })) { break; }
            var pick = -1;
            [0, 2].forEach(function (i) {
                var may = left[i] && (!m[i].own || cut(m[i], placed[i]));
                if (may && (pick < 0 || m[i].tw > m[pick].tw)) { pick = i; }
            });
            if (pick < 0 && left[1] && cut(m[1], placed[1])) { pick = 1; }
            if (pick < 0) { break; }
            left[pick] = false;
            var steps = m[pick].steps || [], held = false;
            for (var s = 0; s < ROW_STEPS && s < steps.length && steps[s] >= 0 && !held; s++) {
                m[pick].tw = steps[s];
                placed = placeSlots(cw, m);
                took[pick] = s + 1;
                held = !cut(m[pick], placed[pick]);
            }
            if (held) { continue; }
            took[pick] = 0;
            swapped |= 1 << pick;
            m[pick].tw = m[pick].aw;
            placed = placeSlots(cw, m);
        }
        return { swapped: swapped, took: took, placed: placed };
    }

    /**
     * A row's three slots measured in the watch's Gothic and laid out as the watch does both,
     * the short forms they brought swapped in where the watch swaps them, and the step of
     * Today's high and low it takes before its high alone (swapShortForms).
     * @param {Array<Object>} bars The bar's slots (preview-status-bars.js barSlots).
     * @param {number} cw The row's content width. @param {number} ch Its Gothic size.
     * @param {number} iconH Its icon height. @param {number} f Screen family.
     * @param {string} fam The watch's drawings: 'basalt', 'emery' or 'aplite' (pixel-icon.js family).
     * @returns {{slots: Array<?Object>, placed: Array<?Object>}} Left, middle and right: each
     *     slot's measures and final label, and where it goes (placeSlots).
     */
    function rowLayout(bars, cw, ch, iconH, f, fam) {
        var arrowW = f ? 8 : 6;
        var slots = [null, null, null], at = { left: 0, mid: 1, right: 2 };
        bars.forEach(function (c) {
            if (c.code === 'empty' || !(c.pos in at)) { return; }
            // The watch battery's glyph, alone (its Icon look) or before its text (Icon + text).
            var glyph = Boolean(c.batteryGlyph);
            var icon = glyph ? null : c.icon;
            // A glyph the watch draws from a drawing takes the drawing's width, as the watch
            // measures it (its bounds); one it draws in code the row's icon height. The
            // battery's glyph is BATTERY.w with its bolt lane, which is empty while the watch is
            // not charging, as in every picture: before its text the watch then reserves the
            // glyph without it (status_row_layout.h status_slot_icon_w).
            var drawing = glyph ? null : drawingAt(c.drawing, iconH, fam);
            var batteryW = c.text ? BATTERY.w - BATTERY.lane : BATTERY.w;
            // A bold slot measures in the bold face, as the watch measures it in the font it draws
            // it in (status_row.c measure_slot).
            var bold = Boolean(c.bold);
            var stepTexts = c.steps || [];
            slots[at[c.pos]] = { label: c.text || '', alt: c.alt, stepTexts: stepTexts, bold: bold, glyph: glyph, icon: icon,
                drawing: drawing, iw: glyph ? batteryW : (drawing ? drawing.w : (icon ? iconH : 0)),
                tw: c.text ? WT.width(ch, bold, c.text) : 0, sw: c.arrow ? arrowW : 0,
                aw: c.alt ? WT.width(ch, bold, c.alt) : -1, own: Boolean(c.own),
                steps: stepTexts.map(function (t) { return WT.width(ch, bold, t); }) };
        });
        var swap = swapShortForms(cw, slots);
        slots.forEach(function (it, i) {
            if (swap.took[i]) { it.label = it.stepTexts[swap.took[i] - 1]; }
            if (swap.swapped & (1 << i)) {
                it.label = it.alt;
                it.alt = '';
            }
        });
        return { slots: slots, placed: swap.placed };
    }

    /**
     * The box a bar's row is laid out in on a rectangular screen, as the watch hands it to its row
     * (status_row_apply): the band less emery's LAYOUT_PAD_X columns at each side, and for the
     * Watch bar its strip's inset too (STRIP_INSET). The row keeps ROW_MARGIN inside it.
     * @param {string} bar 'top' (the Watch bar) or another bar.
     * @param {number} f Screen family (0: 144 px, 1: emery).
     * @param {number} y The band's top. @param {number} h Its height.
     * @returns {{x: number, y: number, w: number, h: number}}
     */
    function barRowBox(bar, f, y, h) {
        var pad = PAD_X[f], inset = bar === 'top' ? STRIP_INSET[f] : { left: 0, right: 0 };
        return { x: pad + inset.left, y: y, w: SCREEN[f].w - 2 * pad - inset.left - inset.right, h: h };
    }

    /**
     * The Gothic size a status bar other than the Watch bar draws in: the squeezed one where the
     * rows' tier is the full one (layout.c status_tier_for), and on a round screen where the circle
     * leaves its band fewer columns than the Pebble Time 2's bars have (view_spec.h layout_row_tier).
     * @param {number} tier The rows' tier (view-cycle.js TIER_*). @param {number} f Screen family.
     * @param {number} w Its band's width.
     * @returns {number} px
     */
    function rowFont(tier, f, w) {
        return tier === VC.TIER_FULL || (f === ROUND && w < RS.ROW_LARGE_W) ? ROW_FONT[f].rowFull : ROW_FONT[f].row;
    }

    /**
     * The width of the box a bar's row is laid out in on a round screen: the Watch bar's own, and
     * another bar's what the circle leaves its band on the screen showing it, the widest a band
     * gets where no screen does.
     * @param {string} bar The bar.
     * @param {?Object} spec The screen showing it (null: none).
     * @param {?{bands: !Array}} lay That screen laid out (layoutView).
     * @returns {number}
     */
    function roundRowW(bar, spec, lay) {
        if (bar === 'top') { return WL.roundStrip().w; }
        var band = lay && lay.bands.filter(function (b) {
            return (b.band === 'A' && VC.barOfSource(spec.statusUpper) === bar)
                || (b.band === 'B' && VC.barOfSource(spec.statusLower) === bar);
        })[0];
        return band ? band.w : RS.D - 2 * RS.GRAPH.x;
    }

    /**
     * The text each slot of a bar shows on the watch, short forms swapped in where the watch
     * swaps them: on the first screen showing the bar (spec), in its row's font and width.
     * The status bar pictures on the Status bars tab print these, in the page's own type,
     * which cuts a text too long for its cell with its own ellipsis; a text with Today's high
     * and low's marks comes cut where the watch cuts it (watch-text.js fit), which never cuts
     * a triangle.
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {string} bar The bar. @param {?Object} spec The screen showing it (null: none).
     * @param {Array<Object>} bars Its slots (preview-status-bars.js barSlots).
     * @returns {{left: string, mid: string, right: string}} Each slot's text.
     */
    function barLabels(S, env, bar, spec, bars) {
        var f = familyOf(env), top = bar === 'top';
        var lay = spec && !top ? layoutView(spec, f, clockInk(S, f, Boolean(env && env.color === false))) : null;
        var w = f === ROUND ? roundRowW(bar, spec, lay) : barRowBox(bar, f, 0, 0).w;
        var ch = top ? STRIP_FONT[f] : rowFont(lay ? lay.tier : VC.TIER_NONE, f, w);
        var row = rowLayout(bars, w - 2 * ROW_MARGIN, ch, rowIconH(top && f !== ROUND, ch, Infinity), f ? 1 : 0,
            PixelIcon.family(env));
        var out = { left: '', mid: '', right: '' };
        ['left', 'mid', 'right'].forEach(function (pos, i) {
            var it = row.slots[i], p = row.placed[i];
            if (!it) { return; }
            out[pos] = p && WT.hasMark(it.label) ? WT.fit(ch, it.bold, it.label, Math.max(p.tw, 0)) : it.label;
        });
        return out;
    }

    /**
     * One bar's row: its three slots' sample text (preview-status-bars.js barSlots) in the
     * watch's Gothic, each after its icon where the page has one, the battery item as its
     * glyph; seated (status_seat_y, the top strip 2 rows higher) and laid out as the watch
     * does both.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {string} bar 'top' | 'forecast' | 'health' | 'radar'.
     * @param {{x: number, y: number, w: number, h: number}} box The band.
     * @param {number} ch The row's Gothic size (14 | 18 | 24).
     * @param {{fg: string, f: number, family: number, now: Date, fullDate: boolean}} cx Draw context.
     * @returns {string} SVG markup.
     */
    function rowBand(S, env, bar, box, ch, cx) {
        var top = bar === 'top', e = '';
        var lineTop = box.y + seatY(box.h, ch) - (top ? 2 : 0);
        var mid = lineTop + ch - glyphBelow(ch);
        var iconH = rowIconH(top && cx.family !== ROUND, ch, box.h);
        var fam = PixelIcon.family(env);
        var row = rowLayout(statusBars.barSlots(S, env, bar, cx.fullDate, cx.now), box.w - 2 * ROW_MARGIN,
            ch, iconH, cx.f, fam);
        var slots = row.slots, placed = row.placed, x0 = box.x + ROW_MARGIN;
        placed.forEach(function (p, i) {
            if (!p) { return; }
            var it = slots[i], x = x0 + p.x;
            // A glyph measured without its lane draws that much further left, so its body
            // lands where the slot was placed (status_row.c).
            if (it.glyph) { e += batteryGlyph(x - (BATTERY.w - it.iw), mid, cx.fg); }
            else if (it.drawing) { e += drawingOnRow(it.drawing, x, mid, cx.fg, fam === 'aplite'); }
            else if (it.icon) { e += iconAt(it.icon, x, mid, iconH, cx.fg); }
            var tx = x + it.iw + (it.iw > 0 && p.tw > 0 ? ICON_GAP : 0);
            if (p.tw > 0) { e += WT.line(ch, it.bold, tx, lineTop, cx.fg, WT.fit(ch, it.bold, it.label, p.tw)); }
            if (it.sw > 0 && p.tw > 0) { e += arrowAt(tx + p.tw + ICON_GAP, mid, it.sw, cx.fg); }
        });
        return e;
    }

    /**
     * A graph band: the Graphs tab's own preview of the forecast (drawn over the hours the
     * watch shows, its plot as tall as the band), the radar or the health graph, laid
     * into the band. Its ids take the band's suffix, so two graphs on the page never
     * share a pattern or a clip.
     * @param {string} kind 'forecast' | 'radar' | 'health'.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {Object} userData Page userData (the palette).
     * @param {{x: number, y: number, w: number, h: number}} box The band.
     * @param {string} tag The band's id suffix.
     * @param {number} f Screen family.
     * @param {boolean} [ticksOnly] A days graph right over or right under Daily summary of its
     *     days that keeps its ticks alone (dailyOf ticks: the summary draws its weekdays, or the
     *     screen's Weekdays are off): its ticks without its weekdays, its zero row
     *     DAILY_GRAPH_TICKS over its foot (forecast_layer.c).
     * @returns {string} SVG markup.
     */
    function graphBand(kind, S, env, userData, box, tag, f, ticksOnly) {
        var frame;
        if (kind === 'forecast') {
            var hours = spanHours.shownHours(S, env, box.w);
            // The band at the watch's own scale (forecastPreview opts.watch): u frame units a
            // watch pixel, its hour axis BOTTOM_VIEW_AXIS_H over the band's foot (emery's 10 more
            // for its labels, BOTTOM_VIEW_BOTTOM_PAD, over the window's bottom pad). A round
            // screen's band is the watch's frame, its labels where the circle leaves them room.
            var round = f === ROUND, unit = 200 / box.w;
            var foot = round ? box.h : Math.min(box.y + box.h, SCREEN[f].h - (f ? 4 : 0)) - box.y;
            var under = !f ? 10 : ticksOnly ? DSL.GRAPH_TICKS : DSL.GRAPH_FOOT;
            var axisRow = Math.max(12, foot - under), span = round ? WL.roundSpan(box, axisRow + 10) : {};
            frame = previewForecast.forecastPreview(S, env, userData, {
                sample: forecastSample.sample(hours + 1, S.temperatureUnits),
                bare: true, axisY: axisRow * unit, bleed: false, ticksOnly: Boolean(ticksOnly),
                watch: { u: unit, f: f ? 1 : 0, w: box.w, h: box.h * unit, pad: round ? 0 : PAD_X[f],
                    large: Boolean(f) && S.largeGraphFont !== false, left: span.left, right: span.right } });
        } else {
            var fn = previewBlock(kind === 'radar' ? 'radarPreview' : 'healthPreview');
            frame = fn ? fn(S, env, userData, { bare: true }) : '';
        }
        var u = svgLib.unframe(frame);
        if (!u) { return ''; }
        var inner = svgLib.tagIds(u.inner, tag);
        return '<svg x="' + r1(box.x) + '" y="' + r1(box.y) + '" width="' + r1(box.w) + '" height="' + r1(box.h)
            + '" viewBox="0 0 200 ' + u.h + '" preserveAspectRatio="none">' + inner + '</svg>';
    }

    // ── Daily summary (Pebble Time 2, docs/adr/0015) ─────────────────────────────────────────
    // The status icon id of the first weather icon, the place Daily summary's days count theirs
    // from (status_line.h STATUS_ICON_COND_SUN).
    var COND_SUN = catalog.ICONS.COND_SUN;

    /**
     * A temperature the phone baked in one unit, in another: as daily-summary-wire.js tempByte
     * rounds °F to °C, or the reverse.
     * @param {number} v The temperature. @param {boolean} fromC Baked in °C.
     * @param {boolean} toC Wanted in °C.
     * @returns {number}
     */
    function unitOf(v, fromC, toC) {
        if (fromC === toC) { return v; }
        return Math.round(toC ? (v - 32) * 5 / 9 : v * 9 / 5 + 32);
    }

    /**
     * Daily summary's days from the days the watch last took (userData.dailySummary:
     * daily-summary-wire.js forPage), picked as daily_summary_layer.c days_shown picks them: none
     * before today, each in its column, the first column's day today's beside a days graph of its
     * days (as the graph draws it), else the first day shown's; each named by its noon
     * (forecast_days.h forecast_days_weekday, in the sample's English), its high and low in the
     * page's unit (a pick of the other unit converted as the phone will bake it). Null unless they
     * fill every column of the look: the sample's days stand in then (none sent yet, a screen set to
     * more days than the phone sends until Save, or days gone by).
     * @param {?{start: number, celsius: boolean, days: !Array}} sent userData.dailySummary.
     * @param {number} days The look's days, 3 or 5.
     * @param {boolean} shared Right over or under a days graph of its days.
     * @param {string} units The page's temperatureUnits: 'c' or 'f'.
     * @param {Date} now Today.
     * @returns {?Array<{weekday: string, cond: number, high: number, low: number}>}
     */
    function sentDays(sent, days, shared, units, now) {
        if (!sent || typeof sent.start !== 'number' || !Array.isArray(sent.days)) { return null; }
        var today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 1000;
        var n = sent.days.length, past = DSL.past(sent.start, n, today), toC = units === 'c';
        var origin = shared ? today : sent.start + past * DSL.DAY_S, out = [], i, d, noon;
        for (i = past; i < n && out.length < days; i++) {
            if (DSL.column(sent.start, i, origin) !== out.length) { continue; }
            d = sent.days[i];
            noon = new Date((sent.start + i * DSL.DAY_S + DSL.NOON_S) * 1000);
            out.push({ weekday: forecastSample.WEEKDAYS[noon.getDay()], cond: d.cond,
                high: unitOf(d.high, Boolean(sent.celsius), toC), low: unitOf(d.low, Boolean(sent.celsius), toC) });
        }
        return out.length === days ? out : null;
    }

    /**
     * Daily summary on a view as the watch sets it out (main_window.c render_active_view and
     * daily_summary_layer.c): how it meets the forecast graph (view-cycle.js dailyJoin), the days
     * of the graph it joins (0 for an hourly graph or none: it stands alone, in its own columns),
     * the days it shows, the watch's own where the phone has them for every column (sentDays),
     * else the sample's (forecast-sample.js days: from today, so none is past and day i stands in
     * column i), with their texts and what they measure in Gothic 24 (bold with the
     * screen's Bold values: daily-summary-look.js bold), a negative number's minus apart (its
     * digits stand over the other number's: daily_summary.h THE DIGITS), and their icons at 17, 15
     * and 13 px, and the look they fit in (daily-summary-look.js fit, over the screen's width: its
     * gap with it), and whether the days graph it joins keeps its ticks alone (daily-summary-look.js
     * ticksOnly, from the screen's look and the fitted one, as main_window.c reads it). On a round
     * screen the days fit the columns the circle leaves their band, which follow the band's height
     * and so the look: laid out with the look as set, then with the one that fits (main_window.c).
     * @param {!Object} spec The view (its daily slot, its dailyLook: the screen's days, icons,
     *     weekdays, Bold values and Stack high and low, each high over its low).
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {Object} graphS The settings the view's forecast graph draws (its graph style's at the
     *     screen's Forecast length: graph-styles-page.js screenSettings, docs/adr/0016).
     * @param {Date} now Today.
     * @param {Object} [userData] Page userData: dailySummary, the days the watch last took.
     * @returns {?{join: number, look: number, graphDays: number, bold: boolean, ticks: boolean,
     *     shown: !Array}} null for a view without it
     */
    function dailyOf(spec, S, env, graphS, now, userData) {
        if (!spec.daily) { return null; }
        var set = VC.dailyLook(spec), days = DSL.days(set), join = VC.dailyJoin(spec);
        var graphDays = join !== DSL.JOIN.NONE ? spanHours.storedDays(graphS, env) : 0;
        var bold = DSL.bold(set), minus = WT.width(DSL.FONT_H, bold, '-');
        var list = sentDays(userData && userData.dailySummary, days, graphDays === days, S.temperatureUnits, now)
            || forecastSample.days(days, S.temperatureUnits, now).daily.slice(0, days);
        var shown = list.map(function (d) {
            var key = PixelIcon.keyOfIcon(COND_SUN + d.cond);
            var big = PixelIcon.forBox(key, 'emery', DSL.ICON_PX), small = PixelIcon.forBox(key, 'emery', DSL.ICON_SMALL_PX);
            var smallest = PixelIcon.forBox(key, 'emery', DSL.ICON_SMALLEST_PX);
            var t = { wd: d.weekday, hi: String(d.high), lo: String(d.low) };
            return { t: t, big: big, small: small, smallest: smallest, w: { wd: WT.width(DSL.FONT_H, bold, t.wd),
                hi: WT.width(DSL.FONT_H, bold, t.hi), bar: WT.width(DSL.FONT_H, bold, '|'), lo: WT.width(DSL.FONT_H, bold, t.lo),
                icon: big ? big.w : 0, iconSmall: small ? small.w : 0, iconSmallest: smallest ? smallest.w : 0,
                hiMinus: t.hi.charAt(0) === '-' ? minus : 0, loMinus: t.lo.charAt(0) === '-' ? minus : 0 } };
        });
        var f = familyOf(env), ink = clockInk(S, f, Boolean(env && env.color === false));
        var widths = shown.map(function (d) { return d.w; }), look = set;
        for (var pass = 0; pass < (f === ROUND ? 2 : 1); pass++) {
            look = DSL.fit(set, widths, DSL.colW(days, f === ROUND ? dailyW(spec, look, ink) : SCREEN[1].w, graphDays));
        }
        return { join: join, look: look, graphDays: graphDays, bold: bold, ticks: DSL.ticksOnly(set, look, join, graphDays),
            shown: shown };
    }

    /**
     * The columns a round screen leaves Daily summary drawn in a look.
     * @param {!Object} spec The view. @param {number} look The look.
     * @param {{centreOff: number, inkH: number}} ink The clock's ink.
     * @returns {number}
     */
    function dailyW(spec, look, ink) {
        return placedOn(Object.assign(VC.cloneSpec(spec), { dailyLook: look }), ROUND, ink).bands
            .filter(function (b) { return b.band === 'D'; })[0].w;
    }

    /**
     * Daily summary in its band, as daily_summary_layer.c draws it: right under a forecast graph
     * its content DAILY_GRAPH_GAP rows down; the lines between the days (the graph style's
     * midnight line's colour; LightGray on a black-and-white theme, DarkGray on its light one),
     * right over or under a days graph of its columns (joined) the band's whole height, else 1 px
     * in from its content; then each day in its column (daily-summary-look.js colW, x and rows):
     * the weekday and the high in the ink, the '|' and the low LightGray, black on a light theme
     * (daily_summary_layer.h daily_summary_low_color; the owner, 11 Dec: "black it is then") and
     * the ink on a black-and-white one, each line's cap on its row, and its weather icon, the
     * watch's own drawing in the box the day takes (daily-summary-look.js x: a box smaller where it
     * doesn't fit beside its numbers), centred on the look's icon row.
     * @param {!Object} dp Daily summary on the view (dailyOf).
     * @param {{x: number, y: number, w: number, h: number}} box Its band.
     * @param {{fg: string, color: boolean, light: boolean, dayLine: string}} cx Draw context.
     * @returns {string} SVG markup.
     */
    function dailyBand(dp, box, cx) {
        var look = dp.look, days = DSL.days(look), joined = dp.graphDays === days;
        var lead = dp.join === DSL.JOIN.UNDER ? DSL.GRAPH_GAP : 0;
        var cw = DSL.colW(days, box.w, dp.graphDays), e = '', c;
        var grey = cx.light ? '#555555' : '#AAAAAA';
        var y0 = joined ? 0 : lead + 1, y1 = box.h - (joined ? 1 : 2);
        for (c = 1; c < days && y1 >= y0; c++) {
            e += '<rect x="' + (box.x + c * cw) + '" y="' + (box.y + y0) + '" width="1" height="' + (y1 - y0 + 1)
                + '" fill="' + (cx.color ? cx.dayLine : grey) + '"></rect>';
        }
        var rows = DSL.rows(look), ip = DSL.iconPx(look), top = box.y + lead;
        var low = cx.color && !cx.light ? '#AAAAAA' : cx.fg;
        /** @param {string} t @param {number} x @param {number} row @param {string} fill @returns {string} */
        function line(t, x, row, fill) {
            return WT.line(DSL.FONT_H, dp.bold, box.x + x, top + row - DSL.INK_TOP, fill, t);
        }
        dp.shown.forEach(function (d, col) {
            var x = DSL.x(d.w, look, col * cw, cw);
            if (rows.wd >= 0) { e += line(d.t.wd, x.wd, rows.wd, cx.fg); }
            e += line(d.t.hi, x.hi, rows.hi, cx.fg);
            if (x.bar >= 0) {
                e += line('|', x.bar, rows.hi, low) + line(d.t.lo, x.lo, rows.hi, low);
            } else {
                e += line(d.t.lo, x.lo, rows.lo, low);
            }
            var p = rows.icon < 0 ? null : x.iconPx === DSL.ICON_PX ? d.big
                : x.iconPx === DSL.ICON_SMALL_PX ? d.small : d.smallest;
            if (p) {
                var boxTop = top + rows.icon + cdiv(ip - p.rows.length, 2);
                e += '<path transform="translate(' + (box.x + x.icon) + ' ' + boxTop + ')" fill="' + cx.fg + '" d="'
                    + PixelIcon.path(p) + '" shape-rendering="crispEdges"></path>';
            }
        });
        return e;
    }

    /**
     * Daily summary's look beside the forecast graph it joins, as main_window.c lays it out: the
     * 15 px icons where the 17 px ones would leave the graph's lines under 20 rows
     * (daily-summary-look.js plotLook), the stack laid out again with them. Sets dp.look.
     * @param {!Object} dp Daily summary on the view (dailyOf).
     * @param {!Object} spec The view.
     * @param {number} f Screen family.
     * @param {{centreOff: number, inkH: number}} ink The clock's ink.
     * @returns {!Object} the view as laid out, its dailyLook the look drawn
     */
    function dailyLaid(dp, spec, f, ink) {
        var laid = Object.assign(VC.cloneSpec(spec), { dailyLook: dp.look });
        if (dp.join === DSL.JOIN.NONE) { return laid; }
        var fc = placedOn(laid, f, ink).bands.filter(function (b) {
            return (b.band === 'T' || b.band === 'G') && graphKind(spec, b.band) === 'forecast';
        })[0];
        dp.look = DSL.plotLook(dp.look, fc ? fc.h : 0, dp.ticks);
        laid.dailyLook = dp.look;
        return laid;
    }

    /**
     * The graph a top area or body draws, if it is one.
     * @param {!Object} spec The view.
     * @param {string} band 'T' | 'G'.
     * @returns {?string} 'forecast' | 'radar' | 'health', or null (a calendar or nothing).
     */
    function graphKind(spec, band) {
        if (band === 'T') {
            if (spec.top === VC.TOP_RADAR) { return 'radar'; }
            if (spec.top === VC.TOP_GRAPH) { return spec.topKind === VC.TOP_KIND_HEALTH ? 'health' : 'forecast'; }
            return null;
        }
        return spec.body === VC.BODY_RADAR ? 'radar' : spec.body === VC.BODY_GRAPH ? 'health'
            : spec.body === VC.BODY_NONE ? null : 'forecast';
    }

    /**
     * The graphs a view draws, top to bottom (its layout's bands): what a legend of it lists
     * (screen-legend.js).
     * @param {?Object} spec The view.
     * @param {number} f Screen family.
     * @returns {string[]} 'forecast' | 'radar' | 'health' each
     */
    function graphKinds(spec, f) {
        var out = [];
        if (!spec) { return out; }
        layoutView(spec, f).bands.forEach(function (b) {
            var kind = b.band === 'T' || b.band === 'G' ? graphKind(spec, b.band) : null;
            if (kind) { out.push(kind); }
        });
        return out;
    }

    /**
     * A view's bands, top to bottom, as a screen reader hears the picture: a status bar by its
     * name (screens.js barName).
     * @param {!Object} spec The view.
     * @param {{strip: number, bands: !Array}} lay Its layout (layoutView).
     * @param {Object} S Settings (the bars' names).
     * @returns {string} e.g. 'Watch bar, Calendar (2 rows), Clock, Forecast bar, Forecast'.
     */
    function describe(spec, lay, S) {
        var out = lay.strip ? [screens.barName(S, 'top')] : [];
        lay.bands.forEach(function (b) {
            if (b.band === 'C') { out.push('Clock'); return; }
            if (b.band === 'D') { out.push(screens.KINDS.daily.name); return; }
            if (b.band === 'A' || b.band === 'B') {
                var bar = VC.barOfSource(b.band === 'A' ? spec.statusUpper : spec.statusLower);
                if (bar) { out.push(screens.barName(S, bar)); }
                return;
            }
            var kind = graphKind(spec, b.band);
            if (kind) { out.push(GRAPH_NAME[kind]); }
            else if (b.band === 'T' && spec.top === VC.TOP_CAL) {
                out.push(spec.tier === VC.TIER_FULL ? 'Calendar (3 rows)' : 'Calendar (2 rows)');
            }
        });
        return out.join(', ');
    }

    /**
     * A screen picture's <svg>: the screen's grid in the frame every screen picture shares
     * (screen-frame.js), the watch's ground all round it, so the card's round corners clip only
     * that margin.
     * @param {number} w The drawing's width (the screen's).
     * @param {number} h Its height (the screen's, or a band's).
     * @param {string} bg The watch's background.
     * @param {string} inner What is drawn on it, in the screen's coordinates.
     * @param {boolean} [round] A round screen.
     * @returns {string} SVG markup.
     */
    function framedSvg(w, h, bg, inner, round) {
        return screenFrame.svg(w, h, bg, inner, 'wpv-scr', round);
    }

    /**
     * One view's screen.
     * @param {!Object} spec Its ViewSpec.
     * @param {number} vi Its place in the cycle.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {Object} userData Page userData.
     * @param {number} f Screen family.
     * @param {Date} now Today.
     * @param {string} [idPrefix] What its graphs' ids start with ('w' + vi by default), so
     *     two screens on the page never share one.
     * @returns {{svg: string, label: string, bg: string}} The <svg> (framed: framedSvg), its bands
     *     as spoken (describe), and the watch's background it is drawn on.
     */
    function screenSvg(spec, vi, S, env, userData, f, now, idPrefix) {
        var sc = SCREEN[f], theme = themeOf(S, env), ink = svgLib.previewInk(theme);
        var cx = { fg: ink.fg, color: resolveInk.drawsColor(env, theme), bw: Boolean(env && env.color === false),
                   f: f ? 1 : 0, family: f, now: now, fullDate: !statusBars.calendarShown(spec),
                   holidays: (userData && userData.holidays) || null };
        // The forecast graph draws the screen's graph style, as the watch does (the view's
        // style, where the watch has styles and the style exists); every other band the
        // settings as they are.
        var graphS = graphStylesPage.screenSettings(S, env, spec);
        // A round screen cuts a days graph's band to its days (watch-layout.js roundLayout).
        if (f === ROUND) { spec = Object.assign({}, spec, { graphDays: spanHours.storedDays(graphS, env) }); }
        // Daily summary (Pebble Time 2, Round 2): its fitted look sizes its band, as on the watch; its day
        // lines take the graph style's midnight line's colour. Right over or right under a days
        // graph of its days the graph keeps its ticks alone while the band draws its weekdays or
        // the screen's Weekdays are off (dailyOf ticks), and its own where the fit dropped them.
        var dp = f ? dailyOf(spec, S, env, graphS, now, userData) : null, clock = clockInk(S, f, cx.bw);
        if (dp) {
            cx.light = theme === 'light' || theme === 'bw-light';
            cx.dayLine = hex(lineStyle.resolveGraphColors(graphS, { color: true, themePolarity: true, lineStyles: true })
                .night.dayLine, '#555555');
        }
        var laid = dp ? dailyLaid(dp, spec, f, clock) : spec;
        var ticksOnly = Boolean(dp) && dp.ticks;
        var lay = layoutView(laid, f, clock), e = '';
        if (lay.strip) { e += rowBand(S, env, 'top', lay.bar, STRIP_FONT[f], cx); }
        lay.bands.forEach(function (box, bi) {
            var tag = (idPrefix || 'w' + vi) + bi;
            if (box.band === 'C') {
                e += clockBand(S, box, cx, tag);
            } else if (box.band === 'A' || box.band === 'B') {
                var bar = VC.barOfSource(box.band === 'A' ? spec.statusUpper : spec.statusLower);
                if (bar) { e += rowBand(S, env, bar, box, rowFont(lay.tier, f, box.w), cx); }
            } else if (box.band === 'D') {
                e += dailyBand(dp, box, cx);
            } else {
                var kind = graphKind(spec, box.band);
                if (kind === 'forecast') { e += graphBand(kind, graphS, env, userData, box, tag, f, ticksOnly); }
                else if (kind) { e += graphBand(kind, S, env, userData, box, tag, f); }
                else if (box.band === 'T' && spec.top === VC.TOP_CAL) {
                    e += calendarBand(S, box, spec.tier === VC.TIER_FULL ? 3 : 2, cx);
                }
            }
        });
        return { svg: framedSvg(sc.w, sc.h, ink.bg, e, f === ROUND), label: describe(spec, lay, S), bg: ink.bg };
    }

    // One card per view, on the page (the tab pins the block bare, schema pinBare): the card is
    // its screen on the screen's own background, black or white throughout, so no grey shows
    // round it; the screen keeps a margin of that ground (framedSvg), so the card's round
    // corners clip nothing on it. Its name under it.
    // The card's edge is a ring outside it (box-shadow: 1 px, 2 px focused), and the pin sits at
    // the very top of the page's scroll box, which clips all above it: the row keeps that room at
    // its top, on the pin's ground, or the ring's top edge is cut (on Black, the card's only edge).
    var CSS = '.wpv{display:flex;justify-content:center;align-items:flex-start;padding-top:2px}'
        + '.wpv-v{flex:1 1 0;min-width:0;max-width:150px;text-align:center}'
        + '.wpv-v+.wpv-v{margin-left:10px}'
        + '.wpv-card{display:block;border-radius:12px;overflow:hidden;'
        + 'box-shadow:0 6px 16px rgba(0,0,0,.35),0 0 0 1px var(--card-line)}'
        + 'body.light .wpv-card{box-shadow:0 4px 12px rgba(0,0,0,.16),0 0 0 1px var(--card-line)}'
        // A round watch's card is round (engine.js body.round), and a little wider than a tall one.
        + 'body.round .wpv-v{max-width:172px}body.round .wpv-card{border-radius:50%}'
        + '.wpv-scr{display:block;width:100%;height:auto}'
        + '.wpv-cap{display:block;margin-top:7px;font:700 11.5px Inter,-apple-system,system-ui,sans-serif;color:var(--muted)}'
        // A screen is a button that opens its editor (screens-page.js), on every watch but aplite.
        + '.wpv-btn{border:none;background:none;padding:0;margin:0;cursor:pointer;font:inherit;color:inherit}'
        + '.wpv-btn:focus-visible .wpv-card{box-shadow:0 0 0 2px var(--link)}'
        + '.wpv-tap{display:block;margin-top:8px;text-align:center;font:500 11px Inter,-apple-system,system-ui,sans-serif;color:var(--faint)}';

    /**
     * Whether a swipe on the watch changes the preset for the settings now: the presets' switcher has
     * somewhere to go (when-resolver 'presetSwipes', saved-presets-page.js; never where it isn't
     * loaded).
     * @param {Object} S Live settings.
     * @param {Object} env Platform env.
     * @returns {boolean}
     */
    function presetSwipes(S, env) {
        var swipes = PConf && PConf.whenResolvers ? PConf.whenResolvers.get('presetSwipes') : null;
        return Boolean(swipes && swipes(S, env));
    }

    /**
     * The hint under the watch: a tap on a screen opens its editor (every watch but aplite), and a
     * swipe changes the preset (presetSwipes), each where it does.
     * @param {boolean} editable Whether a tap on a screen opens its editor.
     * @param {boolean} swipes Whether a swipe changes the preset.
     * @returns {string} The hint, '' for none.
     */
    function hintText(editable, swipes) {
        if (editable) {
            return swipes ? 'Tap a screen to edit it, or swipe to change the preset.' : 'Tap a screen to edit it.';
        }
        return swipes ? 'Swipe to change the preset.' : '';
    }

    /**
     * The block: every screen as the watch draws it, side by side and named, and the hint under
     * them (hintText). On every watch but aplite each is a button that opens its editor
     * (screens-page.js openScreen), a screen with nothing on it too (its bare screen: the watch
     * skips it); aplite draws its one screen.
     * @param {Object} S Live settings.
     * @param {Object} env Platform env.
     * @param {Object} [userData] Page userData.
     * @returns {string} HTML.
     */
    function watchPreview(S, env, userData) {
        var st = S || {};
        var views = VC.resolveViewCycle(st, env);
        var editable = !(env && env.platform === 'aplite');
        var f = familyOf(env), now = new Date();
        var bg = svgLib.previewInk(themeOf(st, env)).bg;
        var n = 0, figs = '', hint;
        views.forEach(function (spec, i) {
            if (!spec && !editable) { return; }
            var name = screens.nameOf(i);
            var scr = spec ? screenSvg(spec, i, st, env, userData || {}, f, now) : viewScreen(st, env, i, userData);
            var inner = '<div class="wpv-card" style="background:' + bg + '">' + scr.svg + '</div>'
                + '<span class="wpv-cap" aria-hidden="true">' + esc(name) + '</span>';
            n += 1;
            figs += editable
                ? '<button type="button" class="wpv-v wpv-btn" data-action="openScreen" data-action-arg="' + i
                    + '" aria-label="' + esc('Edit ' + name + ': ' + scr.label) + '">' + inner + '</button>'
                : '<div class="wpv-v" role="img" aria-label="' + esc(name + ': ' + scr.label) + '">' + inner + '</div>';
        });
        if (!figs) { return ''; }
        kit.style('wpv-style', CSS);
        hint = hintText(editable, presetSwipes(st, env));
        return '<div class="wpv n' + n + '" role="group" aria-label="Your watch">' + figs + '</div>'
            + (hint ? '<span class="wpv-tap">' + hint + '</span>' : '');
    }

    /**
     * One view of the cycle on its own, drawn as the pinned preview draws it (the screen
     * editor's picture of a screen with nothing on it, screens-page.js). A view with
     * nothing left on it (a disabled slot, which the watch skips) is its bare screen with a
     * note.
     * @param {Object} S Live settings.
     * @param {Object} env Platform env.
     * @param {number} i The view's place in the cycle (0 = Default).
     * @param {Object} [userData] Page userData (the palette).
     * @returns {{svg: string, label: string, bg: string}} The <svg>, its bands as spoken, and the
     *     watch's background.
     */
    function viewScreen(S, env, i, userData) {
        var st = S || {}, f = familyOf(env), sc = SCREEN[f];
        var spec = VC.resolveViewCycle(st, env)[i] || null;
        if (spec) { return screenSvg(spec, i, st, env, userData || {}, f, new Date(), 've' + i + '-'); }
        var ink = svgLib.previewInk(themeOf(st, env));
        return { svg: framedSvg(sc.w, sc.h, ink.bg,
            text(sc.w / 2, sc.h / 2 + 4, f ? 15 : 12, ink.rgba('0.6'), 'middle', 600, 'Nothing to show'), f === ROUND),
            bg: ink.bg,
            label: 'Nothing to show' };
    }

    /**
     * The Time card's Clock font picker's picture of one face (picture resolver
     * 'timeFontPicture'): the clock band alone, the samples' time in that face as the watch
     * draws it (clockBand), on the watch's ground in the time colour — so a face shows where
     * it is picked, below the pinned preview's reach. A round watch's digits are emery's, and so is
     * their band's picture.
     * @param {Object} S Live settings.
     * @param {Object} env Platform env.
     * @param {{value: string}} args The option's face.
     * @returns {string} The <svg>.
     */
    function fontPicture(S, env, args) {
        var st = Object.assign({}, S || {}, { timeFont: args.value });
        var theme = themeOf(st, env), ink = svgLib.previewInk(theme);
        var f = familyOf(env) ? 1 : 0, w = SCREEN[f].w, h = f ? 64 : 49;
        var cx = { fg: ink.fg, color: resolveInk.drawsColor(env, theme), bw: Boolean(env && env.color === false), f: f };
        return framedSvg(w, h, ink.bg,
            clockBand(st, { x: 0, y: 0, w: w, h: h }, cx, 'tf' + String(args.value).replace(/[^A-Za-z0-9]/g, '') + '-'));
    }

    if (PConf && PConf.blocks) { PConf.blocks.register('watchPreview', watchPreview); }
    if (PConf && PConf.pictureResolvers) { PConf.pictureResolvers.register('timeFontPicture', fontPicture); }
    var api = { watchPreview: watchPreview, layoutView: layoutView, clockInk: clockInk, screenSvg: screenSvg,
        barLabels: barLabels, swapShortForms: swapShortForms, ROW_STEPS: ROW_STEPS,
        graphKinds: graphKinds, dailyOf: dailyOf, dailyBand: dailyBand, familyOf: familyOf,
                fontPicture: fontPicture, viewScreen: viewScreen, SCREEN: SCREEN, CSS: CSS,
        _drawingAt: drawingAt, _drawingOnRow: drawingOnRow, _barRowBox: barRowBox, ROW_MARGIN: ROW_MARGIN };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.PreviewWatch = api; }
})();
