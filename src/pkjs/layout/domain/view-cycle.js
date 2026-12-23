// src/pkjs/layout/domain/view-cycle.js
// Single source of truth for the layout-preset matrix and the packed per-slot
// ViewSpec wire byte. ES5 only (required from clay-payload.js at watch runtime).
// Also read by the config UI's previews (page/layout/preview-watch.js and others, and
// page/layout/watch-layout.js, which places a view's bands on the fit engine's seats) and the
// node tests.

// The round screen's geometry (round-screen.js): what a view's bands take on the Pebble Round 2.
var ROUND_SCREEN = typeof require !== 'undefined' ? require('./round-screen.js') : window.RoundScreen;

var TIER_OFF = 0, TIER_NONE = 1, TIER_COMPACT = 2, TIER_FULL = 3;
// TOP_GRAPH (custom layouts only): a forecast or health graph in the top band; which
// one rides the ext word's topKind (packExt). The watch decodes it to TOP_BAND_GRAPH.
var TOP_EMPTY = 0, TOP_CAL = 1, TOP_RADAR = 2, TOP_GRAPH = 3;
var TOP_KIND_FORECAST = 0, TOP_KIND_HEALTH = 1;
// Unlike `top` above (deliberately renumbered and translated by view_spec_unpack()),
// these numberings must stay bit-for-bit identical to BodyContent/StatusRowContent in
// src/c/appendix/view_spec.h — the packed wire byte passes them through untranslated.
// RADAR_STATUS retired — radar flavor now lives in a status row (statusUpper/statusLower).
// BODY_NONE (custom layouts only): the view has no graph band at all.
var BODY_FC = 0, BODY_GRAPH = 1, BODY_RADAR = 2, BODY_NONE = 3;
// Positional status sources: which content feeds the upper/lower status row.
var STATUS_SRC_NONE = 0, STATUS_SRC_FORECAST = 1, STATUS_SRC_RADAR = 2, STATUS_SRC_HEALTH = 3;
// Bars 4 to 6 (Pebble Time 2, 3.0.0's New status bar; src/c/appendix/view_spec.h StatusSource): the
// packed value's 2-bit row fields are full, so a row names one as FORECAST / RADAR / HEALTH
// there plus an ext bit that adds 3 (packExt: bit 11 the upper row, bit 12 the lower).
var STATUS_SRC_BAR4 = 4, STATUS_SRC_BAR5 = 5, STATUS_SRC_BAR6 = 6;
var EXT_UPPER_BAR_HI = 1 << 11, EXT_LOWER_BAR_HI = 1 << 12;
// Each of them: the value a screen's row names it by (viewUpper / viewLower), its source and
// its settings keys' prefix (statusBar4Left, statusBar4Name, statusBar4Made, ...;
// on-demand.js BARS and status-line-catalog.js EXTRA_LINES take them from here). A bar
// exists once New status bar made it (<prefix>Made true), on a watch that has them (env.extraBars).
var EXTRA_BARS = [
  { bar: 'bar4', src: STATUS_SRC_BAR4, prefix: 'statusBar4' },
  { bar: 'bar5', src: STATUS_SRC_BAR5, prefix: 'statusBar5' },
  { bar: 'bar6', src: STATUS_SRC_BAR6, prefix: 'statusBar6' }
];
// Each status source's bar (on-demand.js BARS' ids), by its STATUS_SRC_* value: THE table every
// reader of a view's rows names its bars by (barsIn, the page's previews and gates).
var BAR_OF_SRC = ['', 'forecast', 'radar', 'health'];
EXTRA_BARS.forEach(function (b) { BAR_OF_SRC[b.src] = b.bar; });

// Band size codes (the ext word's topSize / bodySize fields — one vocabulary for both
// seats, mirroring BandSize in src/c/appendix/view_spec.h). 0 = the seat's default: 3 rows
// for a radar/graph top, fill for the graph body. The settings keys store '2'|'3'|'4'|'fill'.
var SIZE_DEFAULT = 0, SIZE_2 = 1, SIZE_3 = 2, SIZE_4 = 3, SIZE_FILL = 4;
var SIZE_CODE = { '2': SIZE_2, '3': SIZE_3, '4': SIZE_4, fill: SIZE_FILL };
// Position of a stack that nothing fills (the ext word's align field; BandAlign in C).
// 0 = the clock's ink centred on the screen midline (Middle when the view has no clock).
var ALIGN_CLOCK = 0, ALIGN_TOP = 1, ALIGN_CENTER = 2, ALIGN_BOTTOM = 3;
var ALIGN_CODE = { clock: ALIGN_CLOCK, top: ALIGN_TOP, center: ALIGN_CENTER, bottom: ALIGN_BOTTOM };
// A screen's graph style (the viewStyle key: '1' to '6', Pebble Time 2,
// src/pkjs/forecast-graphs/domain/graph-styles.js MAX_STYLES) → the spec's graphStyle field, the style's index: '1',
// the first style, is none. A screen added from a template draws the template's own graph
// instead, one of three after the six (graph-styles.js TEMPLATE GRAPHS): 't1' to 't3', indices
// 6 to 8. The view word carries the watch's slot for it instead (0..2, ext bits 9-10), which
// graph-styles.js wireCycle writes into the specs the watch is sent.
var GRAPH_STYLES = 6;
var GRAPH_TEMPLATES = 3;
var GRAPH_STYLE_CODE = {};
(function () {
  for (var k = 1; k < GRAPH_STYLES; k++) { GRAPH_STYLE_CODE[String(k + 1)] = k; }
  for (var n = 0; n < GRAPH_TEMPLATES; n++) { GRAPH_STYLE_CODE['t' + (n + 1)] = GRAPH_STYLES + n; }
})();

/**
 * A graph style's viewStyle value (GRAPH_STYLE_CODE's inverse): '1' to '6' for the styles,
 * 't1' to 't3' for the template graphs.
 * @param {number} k A style index (0 or absent: the first).
 * @returns {string}
 */
function styleCode(k) {
  return k >= GRAPH_STYLES ? 't' + (k - GRAPH_STYLES + 1) : String((k || 0) + 1);
}
// The view word's codes for the watch's style slots (layout.h view_ext_graph_style: code 3
// reads as the first).
var GRAPH_STYLE_SLOTS = 3;
// A screen's Forecast length (Pebble Time 2, docs/adr/0016): the per-view key viewLength<i>, one of
// GRAPH_LENGTHS (forecast-span-hours.js CHOICES and DAYS_CHOICES: 12 h, 24 h, the long span's '48',
// 3 days and 5 days; test/layout/domain/view-cycle.test.js pins the two lists equal), which
// buildCustomCycle puts on a view with a forecast graph as `graphLength`. A screen without one (''
// or absent: stored before the length was the screen's, or a preset's) draws the length its graph
// style stores (graph-styles.js lengthOf). Never on the wire: the watch reads the length off the
// record of the screen's slot (graph-styles.js wireCycle), so packExt sends nothing of it.
var GRAPH_LENGTH_KEY = 'viewLength';
var GRAPH_LENGTHS = ['12', '24', '48', '72', '120'];
// A screen's graph display (Pebble Time 2, docs/adr/0017, the owner's, 2026-12-11): how the
// screen's forecast graph shows its graph, the length's siblings. Each entry is a setting of the
// graph (`key`: forecast-axis.js KEYS and the shading, which graph-styles.js GOVERNED still holds
// as each graph's stored value), its per-view key (`view` + i: viewHighLow, viewGridLines,
// viewGridValues, viewShading) and the values one stores (`values`: forecast-axis.js NUMBERS,
// booleans, GRID_AUTO and GRID_PLACES; test/layout/domain/view-cycle.test.js pins them equal). The
// screen editor's forecast graph sheet sets them (screens-page.js). buildCustomCycle puts what a
// screen stores of them on its view as `graphDisplay` ({key: value}, the valid values alone, on a
// view with a forecast graph); a value it does not store ('' or absent: stored before the display
// was the screen's, or a preset's) reads its graph's (forecast-graphs/domain/graph-display.js
// over), so no watch changes. Never on the wire: the watch reads them off the record of the
// screen's slot (graph-styles.js graphsIn), as it does the length.
var GRAPH_DISPLAY = [
  { key: 'forecastAxisNumbers', view: 'viewHighLow', values: ['axis', 'graph', 'off'] },
  { key: 'gridLines', view: 'viewGridLines', values: [true, false] },
  { key: 'gridValues', view: 'viewGridValues', values: ['auto', 'left', 'right', 'both', 'off'] },
  { key: 'dayNightShading', view: 'viewShading', values: [true, false] }
];
// Daily summary (Pebble Time 2, docs/adr/0015; src/c/appendix/daily_summary.h): a band of the
// screen's stack, as the calendar is. A spec that shows it carries `daily`, the walk slot it stands
// before plus 1 (layout.c view_spec_place_daily: STACK_ORDERS[order]'s four letters, then the body;
// 6 is after the body), and `dailyLook`, the screen's days, Weather icons, Weekdays, Bold values and
// Stack high and low (placeDaily). CLAY_DAILY_SUMMARY (daily_summary.h THE SETTING) gives each
// screen 4 bits: its place (0 none, else 1 + how many of its bands, in the order the watch stacks
// them, stand above it: dailyPlace) and its 3 days; bit 13 + i is screen i's Weather icons off, bit
// 16 + i its Weekdays off, bit 19 + i its Bold values on, bit 22 + i its Stack high and low on (bit
// 12, the first builds' Weather icons for every screen, is never sent).
var DAILY_WIRE = { BITS: 4, PLACE: 0x07, THREE_DAYS: 0x08, ICONS_OFF: 0x2000, WD_OFF: 0x10000, BOLD: 0x80000,
                   STACKED: 0x400000 };
// How the band meets a forecast graph beside it (daily_summary.h DailyJoin, dailyJoin): right over
// it, right under it, or neither.
var DAILY_JOIN_NONE = 0, DAILY_JOIN_OVER = 1, DAILY_JOIN_UNDER = 2;
// Daily summary's look (daily_summary.h DAILY_LOOK_*): a screen's days (bits 0-2, 3 or 5), Weather
// icons (bit 3), Weekdays (NO_WD, bit 6, set for off), Bold values (BOLD, bit 8) and Stack high and
// low (STACKED, bit 5: every high over its low), and the watch's own bits: those its fit sets from
// the texts' widths, every high over its low, no weekdays where the numbers don't fit even without
// the icons, the icon beside its high over its low at 5 days (BESIDE) and the band's gap (bits
// 9-10), and the 15 px icons beside a forecast graph the 17 px ones would leave too short (SMALL).
// The spec's dailyLook; the fit check budgets a spec without one at DAILY_LOOK_DEFAULT: 5 days with
// icons and weekdays.
var DAILY_LOOK_DAYS = 0x07, DAILY_LOOK_ICONS = 0x08, DAILY_LOOK_SMALL = 0x10;
var DAILY_LOOK_STACKED = 0x20, DAILY_LOOK_NO_WD = 0x40, DAILY_LOOK_BESIDE = 0x80, DAILY_LOOK_BOLD = 0x100;
var DAILY_LOOK_DEFAULT = 5 | DAILY_LOOK_ICONS;
// Its rows (daily_summary.h): the pad over and under it, a Gothic 24 line's cap, the rows between
// two parts, the icon at 17 or 15 px, and right under a forecast graph the rows between the two.
var DAILY_PX = { pad: 2, cap: 14, gap: 3, icon: 17, iconSmall: 15, graphGap: 4 };
// Its settings (layout/domain/daily-summary.js reads them through these): for each screen, how many
// of its rows stand above it, the Watch bar aside, viewDaily<i> ('none', '0' to '5'; 'clock',
// 'over' and 'under', the places of the first dev builds, still read), its days, viewDailyDays<i>
// ('3' | '5'), its Weather icons, viewDailyIcons<i>, and its Weekdays, viewDailyWeekdays<i>
// (booleans, on unless stored false), its Bold values, viewDailyBold<i> (a boolean), and its Stack
// high and low, viewDailyStack<i> (a boolean, off unless stored true: dailyStackOf). A screen whose
// icons were never set takes the first builds' Weather icons for every screen, dailySummaryIcons
// (dailyIconsOf); one whose Bold values was never set, the Bold values switch (dailyBoldOf).
var DAILY_KEYS = { place: 'viewDaily', days: 'viewDailyDays', icons: 'viewDailyIcons',
                   weekdays: 'viewDailyWeekdays', bold: 'viewDailyBold', stack: 'viewDailyStack',
                   oldIcons: 'dailySummaryIcons' };
var DAILY_OLD_PLACES = ['clock', 'over', 'under'];

// The Bold values switch (status-thresholds.js boldAll, forecast-axis.js numbersBold): what a
// screen's Daily summary takes as its own Bold values at first read (dailyBoldOf).
var BOLD_VALUES_KEY = 'statusBoldAll';

/**
 * Whether a screen's Daily summary draws its Weather icons: viewDailyIcons<i> where it is stored,
 * else the first builds' Weather icons for every screen (dailySummaryIcons), on unless stored off.
 * @param {?Object} S settings state
 * @param {number} i the screen, 0 to 2
 * @returns {boolean}
 */
function dailyIconsOf(S, i) {
  var v = S ? S[DAILY_KEYS.icons + i] : undefined;
  if (typeof v === 'boolean') { return v; }
  return !(S && S[DAILY_KEYS.oldIcons] === false);
}

/**
 * Whether a screen's Daily summary prints its weekdays, highs and lows bold: viewDailyBold<i>
 * where it is stored, else, at first read, the Bold values switch (statusBoldAll, on only when
 * stored true), so a summary bold before it had a switch of its own stays bold. The settings page
 * stores each screen's at its first visit (screens-page.js keepDailyBold).
 * @param {?Object} S settings state
 * @param {number} i the screen, 0 to 2
 * @returns {boolean}
 */
function dailyBoldOf(S, i) {
  var v = S ? S[DAILY_KEYS.bold + i] : undefined;
  if (typeof v === 'boolean') { return v; }
  return Boolean(S) && S[BOLD_VALUES_KEY] === true;
}

/**
 * Whether a screen's Daily summary prints each day's high over its low, its Stack high and low:
 * viewDailyStack<i>, on only when stored true, so every summary stored before it keeps its
 * high|low on one line.
 * @param {?Object} S settings state
 * @param {number} i the screen, 0 to 2
 * @returns {boolean}
 */
function dailyStackOf(S, i) {
  return Boolean(S) && S[DAILY_KEYS.stack + i] === true;
}

/**
 * A screen's Daily summary look in a settings state, the height the fit check counts and the
 * watch never draws taller (daily_summary.h daily_wire_look): its days (viewDailyDays<i>: 3 for a
 * stored 3, else 5), DAILY_LOOK_ICONS with its Weather icons (dailyIconsOf), DAILY_LOOK_NO_WD
 * with its Weekdays stored off, DAILY_LOOK_BOLD with its Bold values (dailyBoldOf), which counts
 * the room the icon beside its high over its low needs (dailySummaryH), and DAILY_LOOK_STACKED with
 * its Stack high and low (dailyStackOf), each high over its low.
 * @param {?Object} S settings state
 * @param {number} i the screen, 0 to 2
 * @returns {number} DAILY_LOOK_DAYS | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_BOLD |
 *   DAILY_LOOK_STACKED bits
 */
function dailyLookOf(S, i) {
  var days = parseInt(S ? S[DAILY_KEYS.days + i] : undefined, 10) === 3 ? 3 : 5;
  var look = days | (dailyIconsOf(S, i) ? DAILY_LOOK_ICONS : 0) | (dailyBoldOf(S, i) ? DAILY_LOOK_BOLD : 0)
    | (dailyStackOf(S, i) ? DAILY_LOOK_STACKED : 0);
  return S && S[DAILY_KEYS.weekdays + i] === false ? look | DAILY_LOOK_NO_WD : look;
}

/**
 * The rows a Daily summary look draws (daily_summary.h daily_look_h): its pads, the weekday's
 * line, and the icon over the numbers, or beside them (3 days with the icons, or BESIDE).
 * @param {number} look DAILY_LOOK_* bits
 * @returns {number} px
 */
function dailyRowsH(look) {
  var wdH = (look & DAILY_LOOK_NO_WD) ? 0 : DAILY_PX.cap + DAILY_PX.gap;
  var numH = (look & DAILY_LOOK_STACKED) ? 2 * DAILY_PX.cap + DAILY_PX.gap : DAILY_PX.cap;
  var iconPx = !(look & DAILY_LOOK_ICONS) ? 0 : (look & DAILY_LOOK_SMALL) ? DAILY_PX.iconSmall : DAILY_PX.icon;
  var side = iconPx > 0 && ((look & DAILY_LOOK_DAYS) === 3 || Boolean(look & DAILY_LOOK_BESIDE));
  var under = side ? Math.max(iconPx, numH) : (iconPx ? iconPx + DAILY_PX.gap : 0) + numH;
  return 2 * DAILY_PX.pad + wdH + under;
}

/**
 * Daily summary's height in a look (daily_summary.h daily_summary_h): the rows it draws
 * (dailyRowsH); with Bold values or Stack high and low, and the icons (a screen's setting: a fitted
 * look keeps no Bold), the taller of the icon beside its high over its low (BESIDE at 5 days), which
 * that setting draws, and the icon over its high|low, as tall as the icon over each high over its
 * low without the weekdays, which its fallbacks may take.
 * @param {number} look DAILY_LOOK_* bits
 * @returns {number} px
 */
function dailySummaryH(look) {
  if (!((look & (DAILY_LOOK_BOLD | DAILY_LOOK_STACKED)) && (look & DAILY_LOOK_ICONS))) { return dailyRowsH(look); }
  var flat = look & ~DAILY_LOOK_STACKED;
  var tall = flat | DAILY_LOOK_STACKED | ((flat & DAILY_LOOK_DAYS) === 3 ? 0 : DAILY_LOOK_BESIDE);
  return Math.max(dailyRowsH(flat), dailyRowsH(tall));
}

// A ROUND SCREEN (the Pebble Round 2: env.round, docs/adr/0019). The view word is the same on every
// watch; what differs is the order its bands stack in, since a round screen has its graph in the
// middle (roundWalk). So a view compiled for one carries `round`, which every reader of its order
// (walkOf), its heights (stackNeed) and its place on the screen (page/layout/watch-layout.js
// roundLayout) follows. Never on the wire: the watch knows its own shape.

/**
 * Build a view spec object.
 * @param {number} tier TIER_* value.
 * @param {number} top TOP_* value.
 * @param {number} body BODY_* value.
 * @param {number} statusUpper STATUS_SRC_* value for the upper status row.
 * @param {number} statusLower STATUS_SRC_* value for the lower status row.
 * @returns {{tier:number,top:number,body:number,statusUpper:number,statusLower:number}}
 */
function spec(tier, top, body, statusUpper, statusLower) {
  return { tier: tier, top: top, body: body,
           statusUpper: statusUpper, statusLower: statusLower };
}

/**
 * Clone a spec, preserving the custom-layout fields (clockOff/stripOff/order and the
 * ext word's topKind/topSize/bodySize/align/graphStyle) that the 5-arg spec() builder does not
 * carry. Every cycle transform MUST clone through this helper — cloning via spec()
 * silently drops them (pinned by a test).
 * Canonical form: the fields are attached only when set (absent === off/0), so the
 * calendar presets stay flag-free and pack byte-identically to pre-custom builds (Weather
 * only sets stripOff + order 1 on its Default view).
 * @param {{tier:number,top:number,body:number,statusUpper:number,statusLower:number,
 *          clockOff:(boolean|undefined),stripOff:(boolean|undefined),order:(number|undefined),
 *          topKind:(number|undefined),topSize:(number|undefined),bodySize:(number|undefined),
 *          align:(number|undefined),graphStyle:(number|undefined),graphLength:(string|undefined),
 *          graphDisplay:(Object|undefined),daily:(number|undefined),dailyLook:(number|undefined),
 *          round:(boolean|undefined),graphDays:(number|undefined)}} s
 * @returns {!Object} an independent copy with the same canonical fields
 */
function cloneSpec(s) {
  var out = spec(s.tier, s.top, s.body, s.statusUpper, s.statusLower);
  if (s.clockOff) { out.clockOff = true; }
  if (s.stripOff) { out.stripOff = true; }
  if (s.order) { out.order = s.order; }
  if (s.topKind) { out.topKind = s.topKind; }
  if (s.topSize) { out.topSize = s.topSize; }
  if (s.bodySize) { out.bodySize = s.bodySize; }
  if (s.align) { out.align = s.align; }
  if (s.graphStyle) { out.graphStyle = s.graphStyle; }
  if (s.graphLength) { out.graphLength = s.graphLength; }
  if (s.graphDisplay) { out.graphDisplay = Object.assign({}, s.graphDisplay); }
  if (s.daily) { out.daily = s.daily; }
  if (s.dailyLook) { out.dailyLook = s.dailyLook; }
  if (s.round) { out.round = true; }
  if (s.graphDays) { out.graphDays = s.graphDays; }
  return out;
}

/**
 * @param {string} bar A bar id.
 * @returns {?{bar: string, src: number, prefix: string}} its EXTRA_BARS entry, null for any
 *   other bar
 */
function extraBar(bar) {
  for (var i = 0; i < EXTRA_BARS.length; i++) {
    if (EXTRA_BARS[i].bar === bar) { return EXTRA_BARS[i]; }
  }
  return null;
}

/**
 * Whether New status bar made a bar 4 to 6 (its <prefix>Made is true). THE reading of "the bar is one
 * of yours", whatever the watch: the compiler (rowSource), the bake (status-lines.js) and the
 * page ask it.
 * @param {?Object} S Settings.
 * @param {string} bar 'bar4' | 'bar5' | 'bar6'
 * @returns {boolean} false for any other bar
 */
function barMade(S, bar) {
  var b = extraBar(bar);
  return Boolean(b && S && S[b.prefix + 'Made'] === true);
}

/**
 * Whether a bar 4 to 6 is on the watch: made, on a watch that has them (env.extraBars; an
 * unknown watch has three bars, platform.js). An omitted env is capable, as on-demand.js
 * facts reads one (the render signature's and the tests' reading); every wire path passes
 * the watch's.
 * @param {?Object} S Settings.
 * @param {string} bar 'bar4' | 'bar5' | 'bar6'
 * @param {?Object} [env] Platform env (omitted = capable).
 * @returns {boolean}
 */
function extraBarOn(S, bar, env) {
  return (!env || env.extraBars === true) && barMade(S, bar);
}

/**
 * The bar a status row draws.
 * @param {number} src STATUS_SRC_* value.
 * @returns {?string} 'forecast' | 'radar' | 'health' | 'bar4' | 'bar5' | 'bar6', null for an
 *   off row
 */
function barOfSource(src) {
  return BAR_OF_SRC[src] || null;
}

/**
 * A row's status source in the packed value's 2-bit field: a bar 4 to 6 rides as the first
 * three's plus 3 (EXT_*_BAR_HI carries the rest).
 * @param {number} src STATUS_SRC_* value.
 * @returns {number} 0..3
 */
function srcBits(src) {
  return (src > STATUS_SRC_HEALTH ? src - 3 : src) & 3;
}

/**
 * Pack a view spec into one 16-bit wire value. Null (disabled slot) → 0.
 * Bit layout (LSB→MSB): statusLower(0-1) | statusUpper(2-3) | body(4-5) |
 * top(6-7) | tier(8-9) | clockOff(10) | stripOff(11) | order(12-15).
 * Bits 10-15 are the custom-layout fields: the calendar presets never carry them, so they
 * pack to the same 10-bit value as pre-custom builds (pinned by a test); Weather only's
 * Default view sets stripOff + order 1.
 * Values with bit 15 set exceed 0x7FFF and ride the AppMessage int16 as negative;
 * the watch recovers all 16 bits via its (uint16_t) cast (config_wire.c). A bar 4 to 6
 * packs as the first three's source (srcBits); its ext bit is packExt's.
 * @param {?{tier:number,top:number,body:number,statusUpper:number,statusLower:number,
 *           clockOff:(boolean|undefined),stripOff:(boolean|undefined),order:(number|undefined)}} s
 * @returns {number} uint16
 */
function packSpec(s) {
  if (!s) { return 0; }
  return ((s.tier & 3) << 8) | ((s.top & 3) << 6) | ((s.body & 3) << 4)
       | (srcBits(s.statusUpper) << 2) | srcBits(s.statusLower)
       | ((s.clockOff ? 1 : 0) << 10) | ((s.stripOff ? 1 : 0) << 11)
       | ((s.order & 15) << 12);
}

/**
 * Decode a packed wire value to a spec. 0 → null (disabled slot).
 * Custom-layout fields come back in canonical form: attached only when set.
 * @param {number} v uint16
 * @returns {?{tier:number,top:number,body:number,statusUpper:number,statusLower:number,
 *             clockOff:(boolean|undefined),stripOff:(boolean|undefined),order:(number|undefined)}}
 */
function unpackSpec(v) {
  if (!v) { return null; }
  var s = spec((v >> 8) & 3, (v >> 6) & 3, (v >> 4) & 3, (v >> 2) & 3, v & 3);
  if ((v >> 10) & 1) { s.clockOff = true; }
  if ((v >> 11) & 1) { s.stripOff = true; }
  if ((v >> 12) & 15) { s.order = (v >> 12) & 15; }
  return s;
}

/**
 * The ext fields of a spec in the watch's NORMALISED form — the exact rules
 * view_spec_apply_ext + view_spec_resolve apply in src/c/windows/layout.c, so the phone
 * packs, previews and dispatches on the same values the watch renders: out-of-range
 * sizes → 0; explicit fill on the body and 3 rows on the top → 0 (their seat defaults);
 * sizes only on a radar/graph top and on a present body; topKind only on a graph top;
 * one fill per view (both → the body fills, the top takes its 3-row default); align only
 * while no band fills; a graph style (Pebble Time 2, src/pkjs/forecast-graphs/domain/graph-styles.js) only on a view
 * with a forecast graph, the style's index 1 to 5 (0 = the first style), or once wireCycle has
 * put the watch's slot there, 1 or 2 (packExt sends a slot only).
 * @param {!Object} s view spec
 * @returns {{topKind:number,topSize:number,bodySize:number,align:number,graphStyle:number,
 *            fill:boolean}}
 */
function extFields(s) {
  var topKind = (s.topKind || 0) & 1;
  var topSize = s.topSize || 0;
  var bodySize = s.bodySize || 0;
  var align = (s.align || 0) & 3;
  var sizedTop = (s.top === TOP_RADAR || s.top === TOP_GRAPH);
  if (topSize > SIZE_FILL || topSize === SIZE_3 || !sizedTop) { topSize = SIZE_DEFAULT; }
  if (bodySize > SIZE_FILL || bodySize === SIZE_FILL || s.body === BODY_NONE) { bodySize = SIZE_DEFAULT; }
  if (s.top !== TOP_GRAPH) { topKind = TOP_KIND_FORECAST; }
  var bodyFills = (s.body !== BODY_NONE && bodySize === SIZE_DEFAULT);
  if (bodyFills && topSize === SIZE_FILL) { topSize = SIZE_DEFAULT; }
  var fill = bodyFills || topSize === SIZE_FILL;
  if (fill) { align = ALIGN_CLOCK; }
  var graphStyle = s.graphStyle || 0;
  if (!(graphStyle > 0 && graphStyle < GRAPH_STYLES + GRAPH_TEMPLATES) || !hasForecastGraph(s)) { graphStyle = 0; }
  return { topKind: topKind, topSize: topSize, bodySize: bodySize, align: align,
           graphStyle: graphStyle, fill: fill };
}

/**
 * Whether a view draws the forecast graph: as its body, or as the top area's graph.
 * @param {?Object} s view spec
 * @returns {boolean}
 */
function hasForecastGraph(s) {
  return Boolean(s) && (s.body === BODY_FC || (s.top === TOP_GRAPH && ((s.topKind || 0) & 1) === TOP_KIND_FORECAST));
}

/**
 * What screen i stores of its graph display (GRAPH_DISPLAY: docs/adr/0017), off its per-view keys:
 * each value it stores that its setting takes, by the graph's key; a value '' or absent, or one the
 * setting does not take, it stores none of.
 * @param {?Object} S settings state
 * @param {number} i the screen, 0 to 2
 * @returns {?Object} graph key -> value, null while it stores none
 */
function graphDisplayOf(S, i) {
  var out = null;
  GRAPH_DISPLAY.forEach(function (d) {
    var v = S ? S[d.view + i] : undefined;
    if (d.values.indexOf(v) === -1) { return; }
    out = out || {};
    out[d.key] = v;
  });
  return out;
}

/**
 * Pack a spec's ext fields into the 16-bit ext word — the HIGH half of the 32-bit
 * CLAY_VIEW_n tuple (the watch's config_wire.c reads it off the int32; aplite ignores
 * it). Bit layout (LSB→MSB): bodySize(0-2) | topSize(3-5) | topKind(6) | align(7-8) |
 * graphStyle(9-10, Pebble Time 2: layout.h view_ext_graph_style, the watch's slot: a spec
 * still naming a style past the slots packs the first, graph-styles.js wireCycle maps them)
 * | the upper row a bar 4 to
 * 6 (11) | the lower row one (12) (Pebble Time 2: layout.h VIEW_EXT_UPPER_BAR_HI); 13-15 clear
 * (15 keeps the whole wire word a positive int32; Daily summary rides CLAY_DAILY_SUMMARY).
 * Every field is 0 in its seat's default, so a preset (no fields) packs to 0.
 * @param {?Object} s view spec (null = disabled slot)
 * @returns {number} 0..0x7FFF
 */
function packExt(s) {
  if (!s) { return 0; }
  var e = extFields(s);
  return (e.bodySize & 7) | ((e.topSize & 7) << 3) | ((e.topKind & 1) << 6) | ((e.align & 3) << 7)
       | ((e.graphStyle < GRAPH_STYLE_SLOTS ? e.graphStyle : 0) << 9)
       | (s.statusUpper > STATUS_SRC_HEALTH ? EXT_UPPER_BAR_HI : 0)
       | (s.statusLower > STATUS_SRC_HEALTH ? EXT_LOWER_BAR_HI : 0);
}

/**
 * Pack a spec into the full 32-bit wire word the CLAY_VIEW_n tuples carry:
 * packSpec in the low 16 bits, packExt in the high 16. packExt is 0 for every preset,
 * so a preset's wire word is exactly its 16-bit packSpec (the upgrade no-op).
 * @param {?Object} s view spec (null = disabled slot → 0)
 * @returns {number} non-negative integer below 2^31
 */
function packWire(s) {
  return packSpec(s) + packExt(s) * 65536;
}

/**
 * Decode a 32-bit wire word (packWire's inverse, in canonical form). A zero low half
 * is a disabled slot → null, whatever the high half says (the watch keys slot
 * availability on the wire tier the same way).
 * @param {number} v wire word
 * @returns {?Object} view spec
 */
function unpackWire(v) {
  var s = unpackSpec(v & 0xFFFF);
  if (!s) { return null; }
  var ext = Math.floor(v / 65536) & 0x7FFF;
  if (ext & 7) { s.bodySize = ext & 7; }
  if ((ext >> 3) & 7) { s.topSize = (ext >> 3) & 7; }
  if ((ext >> 6) & 1) { s.topKind = 1; }
  if ((ext >> 7) & 3) { s.align = (ext >> 7) & 3; }
  var graphStyle = (ext >> 9) & 3;
  if (graphStyle === 1 || graphStyle === 2) { s.graphStyle = graphStyle; }
  // A bar 4 to 6: the row's source plus 3 (a row that is off stays off), as the watch reads it.
  if ((ext & EXT_UPPER_BAR_HI) && s.statusUpper !== STATUS_SRC_NONE) { s.statusUpper += 3; }
  if ((ext & EXT_LOWER_BAR_HI) && s.statusLower !== STATUS_SRC_NONE) { s.statusLower += 3; }
  return s;
}

/**
 * Rewrite a spec's ext fields in their canonical form (extFields — the watch's
 * normalisation): a field equal to its seat default is removed, one that does not apply
 * is removed, both-fill leaves the body filling. The compiler's specs then carry exactly
 * what packExt sends.
 * @param {!Object} s view spec (mutated)
 * @returns {!Object} s
 */
function canonicalExt(s) {
  var e = extFields(s);
  var names = ['topKind', 'topSize', 'bodySize', 'align', 'graphStyle'], j;
  for (j = 0; j < names.length; j++) {
    if (e[names[j]]) { s[names[j]] = e[names[j]]; } else { delete s[names[j]]; }
  }
  return s;
}

/**
 * Does a band of this view fill the space left over (the graph body at its default
 * size, or a radar/graph top sized 'fill')? Without one, the stack is shorter than the
 * screen and the view's Position (align) places it.
 * @param {!Object} s view spec
 * @returns {boolean}
 */
function hasFill(s) {
  return extFields(s).fill;
}

// ── Screen families ─────────────────────────────────────────────────────────
// The screens a view is laid out on: 144×168 (0), the Pebble Time 2's 200×228 (1) and the Pebble
// Round 2's 260 px circle (2). Every per-family table of the page is indexed by them.
var FAMILY_ROUND = 2;

/**
 * A watch's screen family.
 * @param {?string} platform platform name
 * @returns {number} 0 (a 144×168 watch, and an unknown one), 1 (emery) or 2 (gabbro)
 */
function familyOf(platform) {
  return platform === 'emery' ? 1 : platform === 'gabbro' ? FAMILY_ROUND : 0;
}

// ── Fit check (the editor's size pickers) ───────────────────────────────────
// The watch's band arithmetic in pixels, per screen family (index 0: the 144 px watches,
// 1: emery) — the SEATS src/c/windows/layout.c layout_compute_spec gives each band, as the
// device renders them (the emery FULL-squeezed status band is 20 px on the watch; the C
// host goldens use a 24 px stand-in). Kept in lockstep with the C engine by
// scripts/check-fit-lockstep.js (run from scripts/test-c.sh). `avail*` = floor minus the
// cursor start (with / without the top bar). A FILL band is counted at its floor, 2 rows; the
// forecast graph's `fcFill` rows: 3 on the 144 px watches (its high and low collide below that),
// 2 on the Pebble Time 2, which draws it cleanly there (temp_axis_pad.h SHORT GRAPHS; the owner,
// 12 Dec: "The forecast can't just get smaller?"), but for the choices the page makes by itself,
// which keep its 3 (stackFits' fullGraph: docs/adr/0015, its 2026-12-12 amendment).
var FIT_PX = {
  row: [15, 20], clock: [45, 60], statusLarge: [17, 21], statusFull: [20, 20], gap: [3, 1],
  reserve: [14, 14], noneRow: [22, 30], slide: [2, 1], stripInk: [2, 0],
  cal2: [30, 40], cal3: [45, 60], availStrip: [155, 202], availNoStrip: [168, 222], fcFill: [3, 2]
};
// The rows a filling forecast graph counts at where it keeps its full size (fullGraph).
var FC_FULL_ROWS = 3;

// The numbers of layout.c's row seats the fit and the placement share (rowSeat), kept in
// lockstep with the C engine by scripts/check-fit-lockstep.js: the ink lifts of a lone and a
// dense row in the freed seat above the clock (COMPACT_{LONE,DENSE}_ROW_INK_LIFT) and
// COMPACT_SINGLE_STATUS_NUDGE. The rest of the placement's numbers are the settings page's
// (page/layout/watch-layout.js PLACE_PX).
var SEAT_PX = { loneLift: [0, 0], denseLift: [-1, 1], nudge: 3 };

/**
 * Rows a sized seat takes (layout.c band_rows): 2 / 3 / 4, 0 for FILL, else the seat's own
 * default; a sized forecast never takes fewer than 3 (its high and low don't both fit below
 * that; a filling one counts at FIT_PX.fcFill).
 * @param {number} code SIZE_* code
 * @param {number} dflt the seat's default rows (0 = fill)
 * @param {boolean} fc a forecast seat
 * @returns {number} rows, 0 = fill
 */
function sizeRows(code, dflt, fc) {
  var r = code === SIZE_2 ? 2 : code === SIZE_3 ? 3 : code === SIZE_4 ? 4 : code === SIZE_FILL ? 0 : dflt;
  return (fc && r === 2) ? 3 : r;
}

/**
 * The top area (layout.c spec_top_rows): a calendar's rows by its tier, a radar or graph's
 * by its size (3 by default; a filling one counts the 3 it folds back to).
 * @param {!Object} s view spec
 * @param {!Object} e its ext fields (extFields)
 * @returns {{rows: number, fill: boolean, sized: boolean, fc: boolean}} its rows, whether it
 *     fills, whether it is a radar or graph (sized), and whether it is the forecast graph
 */
function topShape(s, e) {
  var sized = s.top === TOP_RADAR || s.top === TOP_GRAPH;
  var fc = s.top === TOP_GRAPH && e.topKind === TOP_KIND_FORECAST;
  var rows = 0, fill = false;
  if (s.top === TOP_CAL) {
    rows = s.tier === TIER_FULL ? 3 : s.tier === TIER_COMPACT ? 2 : 0;
  } else if (sized) {
    rows = sizeRows(e.topSize, 3, fc);
    if (!rows) { fill = true; rows = 3; }
  }
  return { rows: rows, fill: fill, sized: sized, fc: fc };
}

/**
 * The tier a view's status rows render at (layout.c status_tier_for): 3+ top rows FULL, 2
 * COMPACT (a dual squeezes to FULL), none NONE; a removed clock, top bar or graph keeps the
 * large font. Beside Daily summary (the Pebble Time 2's) the rows take a 2-row calendar's
 * tier at least (docs/adr/0015).
 * @param {!Object} s view spec
 * @param {number} topRows the top area's rows (topShape)
 * @param {boolean} [daily] the screen draws Daily summary (family 1 alone)
 * @returns {number} TIER_*
 */
function rowTier(s, topRows, daily) {
  if (daily && topRows < 2) { topRows = 2; }
  var dual = s.statusUpper !== STATUS_SRC_NONE && s.statusLower !== STATUS_SRC_NONE;
  var tier = topRows >= 3 ? TIER_FULL : topRows === 2 ? (dual ? TIER_FULL : TIER_COMPACT) : TIER_NONE;
  if (tier === TIER_FULL && (s.clockOff || s.stripOff || s.body === BODY_NONE)) { tier = TIER_COMPACT; }
  return tier;
}

/**
 * A status row's seat (layout.c row_seat) from its neighbours: the freed row above the
 * clock (its band a fixed COMPACT_STATUS_TOP_ABOVE_CLOCK over the clock, less the row's
 * ink lift), the reserve under the clock (the band on the reserve's floor; the next row
 * stacks flush), else a plain band.
 * @param {?string} prev the band above ('T', 'C', 'A', 'B'), null for none
 * @param {?string} next the band below ('T', 'C', 'A', 'B', 'G', 'D'), null for none
 * @param {boolean} prevUnder the row above is itself seated under the clock
 * @param {number} f family index (0 = 144 px, 1 = emery)
 * @param {number} tier the rows' tier (rowTier)
 * @returns {{pitch: number, bandH: number, off: number, gap: number, under: boolean}} the
 *     rows its slot takes, its band's height and top relative to the slot, the clearance it
 *     owes the next band, and whether it is seated under the clock
 */
function rowSeat(prev, next, prevUnder, f, tier) {
  var row = FIT_PX.row[f], full = tier === TIER_FULL;
  var r = { pitch: 0, bandH: full ? FIT_PX.statusFull[f] : FIT_PX.statusLarge[f], off: 0, gap: 0, under: false };
  if (prev === 'T' && next === 'C') {
    if (full) { r.bandH = row; }
    r.pitch = row;
    r.off = row - (FIT_PX.statusLarge[f] - SEAT_PX.nudge)
      - (full ? SEAT_PX.denseLift[f] : SEAT_PX.loneLift[f]);
  } else if (prev === 'C' || prevUnder) {
    r.under = true;
    if (tier === TIER_NONE) { r.bandH = FIT_PX.noneRow[f]; }
    r.pitch = (prev === 'C' && tier !== TIER_NONE) ? (full ? FIT_PX.reserve[f] : row) : r.bandH;
    r.off = r.pitch - r.bandH;
    // A top area or Daily summary below gets the large band's clearance (layout.c IS_TOPLIKE).
    if ((next === 'T' || next === 'D') && tier === TIER_COMPACT) { r.gap = FIT_PX.gap[f]; }
  } else {
    r.pitch = r.bandH;
    r.gap = full ? 0 : FIT_PX.gap[f];
  }
  return r;
}

/**
 * The seats a stack's bands take on one screen family, in the watch's walk order: the
 * bands the compiled spec shows (STACK_ORDERS[order] + the body, Daily summary in its slot on
 * the Pebble Time 2), each on its SEAT (layout_compute_spec's row_seat rules), with the
 * clearance a band owes the next one. The status rows' tier follows the top area's row count,
 * like the watch (layout.c status_tier_for). A FILL band is counted at its floor: 2 rows, or the
 * forecast graph's FIT_PX.fcFill (3 with `fullGraph`). The walk stackNeed sums.
 * @param {!Object} s view spec as the watch lays it out (resolveForFit for a data state)
 * @param {number} f family index (0 = 144 px, 1 = emery)
 * @param {boolean} [fullGraph] a filling forecast graph counts at its full 3 rows on every watch
 * @returns {{seats: !Array<{band: string, pitch: number, gap: number, fill: boolean}>,
 *     lead: number, tier: number, need: number, avail: number}} each present band
 *     ('T' top, 'C' clock, 'A'/'B' status rows, 'G' body, 'D' Daily summary) with the rows it
 *     takes and the clearance after it; `lead` the rows a row or graph leading under the top
 *     bar starts below it; `tier` the rows' tier; `need` the whole stack, `avail` the screen's
 *     rows
 */
function stackSeats(s, f, fullGraph) {
  var e = extFields(s);
  var row = FIT_PX.row[f], slide = FIT_PX.slide[f], bodyFill = false;
  var fcFill = fullGraph ? FC_FULL_ROWS : FIT_PX.fcFill[f];
  var top = topShape(s, e);
  // Daily summary in its slot (only the Pebble Time 2, family 1, draws it), the rows beside it at
  // a 2-row calendar's tier.
  var daily = f === 1 && Boolean(s.daily), join = daily ? dailyJoin(s) : DAILY_JOIN_NONE;
  var tier = rowTier(s, top.rows, daily), gap = FIT_PX.gap[f];
  // Present bands in the watch's walk order.
  var seq = dailySeq((STACK_ORDERS[s.order || 0] || STACK_ORDERS[0]) + 'G', daily ? s.daily : 0), list = [], j, b;
  var present = { T: s.top !== TOP_EMPTY && top.rows > 0, C: !s.clockOff,
                  A: s.statusUpper !== STATUS_SRC_NONE, B: s.statusLower !== STATUS_SRC_NONE,
                  G: s.body !== BODY_NONE, D: daily };
  for (j = 0; j < seq.length; j++) { if (present[seq.charAt(j)]) { list.push(seq.charAt(j)); } }
  var need = 0, under = {}, seats = [], lead = 0;
  var isRow = { A: true, B: true };
  // A status row or the graph leading under the top bar starts on the first row the bar
  // does not paint (2 rows past the reserve on the 144 px watches).
  if (!s.stripOff && list.length && (list[0] === 'G' || isRow[list[0]])) { lead = FIT_PX.stripInk[f]; need += lead; }
  for (j = 0; j < list.length; j++) {
    b = list[j];
    var prev = j > 0 ? list[j - 1] : null, next = j + 1 < list.length ? list[j + 1] : null;
    var pitch = 0, g = 0;
    var leads = j === 0 && !s.stripOff;
    if (b === 'T') {
      // A filling top at its floor; one leading under the bar loses the slide to it.
      pitch = top.fill ? (top.fc ? fcFill : 2) * row + (leads ? slide : 0) : top.rows * row;
      var freedNext = Boolean(isRow[next]) && list[j + 2] === 'C';
      g = (next === 'C' || freedNext) ? 0 : gap;
      // A forecast graph top ends where Daily summary right under it starts.
      if (next === 'D' && join === DAILY_JOIN_UNDER) { g = 0; }
      // A top leading under the bar is seated on the bar's ink, `slide` rows below its
      // slot: when nothing follows that overhang is the block's end, and a radar/graph
      // top (inking to its edge) pays its clearance from there, or Daily summary's rows.
      if (leads && !top.fill && (!next || (top.sized && (g > 0 || next === 'D')))) { pitch += slide; }
    } else if (b === 'C') {
      pitch = FIT_PX.clock[f] + (leads ? 1 : 0);
    } else if (b === 'G') {
      var br = sizeRows(e.bodySize, 0, s.body === BODY_FC);
      pitch = br ? br * row : (s.body === BODY_FC ? fcFill : 2) * row;
      bodyFill = !br;
      // Daily summary under a graph it does not join keeps the clearance a calendar would.
      if (next === 'D' && join !== DAILY_JOIN_UNDER) { g = gap; }
    } else if (b === 'D') {
      // Its own height, and right under a forecast graph the rows between the two; leading under
      // the bar, seated on the bar's ink as a calendar is, nothing overlaps it.
      pitch = dailySummaryH(dailyLook(s)) + (join === DAILY_JOIN_UNDER ? DAILY_PX.graphGap : 0)
        + (leads ? slide : 0);
      g = (next === 'C' || join === DAILY_JOIN_OVER) ? 0 : gap;
    } else {
      var rs = rowSeat(prev, next, Boolean(isRow[prev]) && Boolean(under[prev]), f, tier);
      if (rs.under) { under[b] = true; }
      pitch = rs.pitch;
      g = rs.gap;
    }
    need += pitch;
    if (next) { need += g; }
    seats.push({ band: b, pitch: pitch, gap: next ? g : 0,
                 fill: (b === 'T' && top.fill) || (b === 'G' && bodyFill) });
  }
  return { seats: seats, lead: lead, tier: tier, need: need,
           avail: s.stripOff ? FIT_PX.availNoStrip[f] : FIT_PX.availStrip[f] };
}

/**
 * The look Daily summary is laid out in: the spec's own (the watch fits it to its days), else
 * 5 days with icons.
 * @param {!Object} s view spec
 * @returns {number} DAILY_LOOK_* bits
 */
function dailyLook(s) {
  return s.dailyLook || DAILY_LOOK_DEFAULT;
}

/**
 * A walk's letters with Daily summary in its slot (layout.c layout_compute_spec's seq): 'D' before
 * slot `daily` - 1 (after the last band for 6).
 * @param {string} walk five letters (walkOf)
 * @param {number} daily the spec's daily field, 0 for none
 * @returns {string}
 */
function dailySeq(walk, daily) {
  if (!daily) { return walk; }
  var at = Math.min(daily - 1, 5);
  return walk.slice(0, at) + 'D' + walk.slice(at);
}

/**
 * The walk a round watch stacks a spec's bands in (layout.c stack_walk): the graph body in the
 * middle, two bands of its order over it and two under it. Order 0, every preset's and an untouched
 * view's, is the automatic one: the clock and its bar, the graph, the second bar and the top area.
 * A lone bar stands under the clock whichever row it sits in, and a radar or graph top without a
 * body takes the graph's place.
 * @param {!Object} s view spec
 * @returns {string} five letters
 */
function roundWalk(s) {
  if (s.order) {
    var ord = orderName(s.order);
    return ord.length === 5 ? ord : ord.slice(0, 2) + 'G' + ord.slice(2);
  }
  var loneB = s.statusUpper === STATUS_SRC_NONE;
  var topGraph = s.body === BODY_NONE && (s.top === TOP_RADAR || s.top === TOP_GRAPH);
  return 'C' + (loneB ? 'B' : 'A') + (topGraph ? 'T' : 'G') + (loneB ? 'A' : 'B') + (topGraph ? 'G' : 'T');
}

/**
 * The walk the watch stacks a spec's bands in, Daily summary aside: STACK_ORDERS[order] when it
 * is stacked, else its tier's legacy order (a compact calendar's T A C B, every other T C A B),
 * then the body; a round watch's its own (roundWalk).
 * @param {!Object} s view spec
 * @returns {string} five letters
 */
function walkOf(s) {
  if (s.round) { return roundWalk(s); }
  var order = isStacked(s) ? (s.order || 0) : (s.tier === TIER_COMPACT ? 0 : 1);
  return (STACK_ORDERS[order] || STACK_ORDERS[0]) + 'G';
}

/**
 * Which bands a spec shows, Daily summary aside (layout.c spec_present): a top area with rows,
 * the clock, each status row and the body.
 * @param {!Object} s view spec
 * @returns {{T: boolean, C: boolean, A: boolean, B: boolean, G: boolean}}
 */
function bandsShown(s) {
  return { T: s.top !== TOP_EMPTY && topShape(s, extFields(s)).rows > 0, C: !s.clockOff,
           A: s.statusUpper !== STATUS_SRC_NONE, B: s.statusLower !== STATUS_SRC_NONE,
           G: s.body !== BODY_NONE };
}

/**
 * Whether band `b` of a spec is its forecast graph, the body's or a top graph's.
 * @param {!Object} s view spec
 * @param {string} b a band letter
 * @returns {boolean}
 */
function isForecastBand(s, b) {
  return (b === 'G' && s.body === BODY_FC)
    || (b === 'T' && s.top === TOP_GRAPH && (s.topKind || 0) === TOP_KIND_FORECAST);
}

/**
 * Daily summary on a compiled view (layout.c view_spec_place_daily) at place `place` (0 none, else
 * 1 + how many of its bands, in its walk, stand above it), in `look`: fixed as the walk slot it
 * stands before (daily), so a data fold that drops a band leaves it between the same neighbours. A
 * view that shows it is stacked (isStacked); an unstacked one takes its legacy order as its order,
 * so its bands stay where they were (a round watch's order 0 is one walk either way).
 * @param {!Object} s view spec (mutated)
 * @param {number} place 0 to 6
 * @param {number} look DAILY_LOOK_* bits: the screen's days, icons, weekdays, Bold values and Stack
 *   high and low
 * @returns {!Object} s
 */
function placeDaily(s, place, look) {
  var walk = walkOf(s), shown = bandsShown(s), above = place - 1, k = 0;
  delete s.daily;
  delete s.dailyLook;
  if (!(place > 0)) { return s; }
  if (!s.round && !isStacked(s) && s.tier !== TIER_COMPACT) { s.order = 1; }
  for (; k < 5; k++) {
    if (!shown[walk.charAt(k)]) { continue; }
    if (above === 0) { break; }
    above--;
  }
  s.daily = k + 1;
  s.dailyLook = look;
  return s;
}

/**
 * A view's Daily summary place as CLAY_DAILY_SUMMARY sends it (daily_summary.h THE SETTING): 1 +
 * how many of its bands stand above it, 0 without it. placeDaily's inverse.
 * @param {?Object} s view spec
 * @returns {number} 0 to 6
 */
function dailyPlace(s) {
  if (!s || !s.daily) { return 0; }
  var walk = walkOf(s), shown = bandsShown(s), p = 1;
  for (var k = 0; k < Math.min(s.daily - 1, 5); k++) { if (shown[walk.charAt(k)]) { p++; } }
  return p;
}

/**
 * How a view's Daily summary meets its forecast graph (layout.c layout_daily_join): right over it
 * (the first band after it is the graph), right under it (the last band before it is), or
 * neither, as without Daily summary. On a round watch it joins the graph right under it alone, and
 * only below the clock, where the circle is as wide as the graph.
 * @param {?Object} s view spec
 * @returns {number} DAILY_JOIN_*
 */
function dailyJoin(s) {
  if (!s || !s.daily) { return DAILY_JOIN_NONE; }
  var walk = walkOf(s), shown = bandsShown(s), at = Math.min(s.daily - 1, 5), k;
  var clock = walk.indexOf('C');
  if (s.round && !(shown.C && clock < at)) { return DAILY_JOIN_NONE; }
  for (k = at; k < 5; k++) {
    if (shown[walk.charAt(k)]) {
      if (isForecastBand(s, walk.charAt(k))) { return DAILY_JOIN_OVER; }
      break;
    }
  }
  if (s.round) { return DAILY_JOIN_NONE; }
  for (k = at - 1; k >= 0; k--) {
    if (shown[walk.charAt(k)]) {
      return isForecastBand(s, walk.charAt(k)) ? DAILY_JOIN_UNDER : DAILY_JOIN_NONE;
    }
  }
  return DAILY_JOIN_NONE;
}

/**
 * A screen's stored Daily summary place for its compiled view `s` (placeDaily's place):
 * viewDaily<i> '0' to '5', the rows above it; the first dev builds' 'clock' (in the top area's
 * slot, on a screen without one), 'over' and 'under' (right over or under the forecast graph) read
 * as the same places; else 0.
 * @param {?Object} S settings state
 * @param {number} i the screen, 0 to 2
 * @param {!Object} s its compiled view
 * @returns {number} 0 to 6
 */
function storedDailyPlace(S, i, s) {
  var v = S ? S[DAILY_KEYS.place + i] : undefined;
  if (DAILY_OLD_PLACES.indexOf(v) < 0) {
    var n = parseInt(v, 10);
    return n >= 0 && n <= 5 ? n + 1 : 0;
  }
  var walk = walkOf(s), shown = bandsShown(s), slot = -1, p = 1, k;
  var fc = isForecastBand(s, 'T') ? 'T' : s.body === BODY_FC ? 'G' : '';
  if (v === 'clock' && !shown.T) { slot = walk.indexOf('T'); }
  if (v !== 'clock' && fc) { slot = walk.indexOf(fc) + (v === 'under' ? 1 : 0); }
  if (slot < 0) { return 0; }
  for (k = 0; k < slot; k++) { if (shown[walk.charAt(k)]) { p++; } }
  return p;
}

/**
 * A round screen's stack (layout_round.c stack_round): the view's bands in the order the watch
 * stacks them, each at its own height, and the rows the circle leaves them. A band after which
 * nothing follows, and Daily summary over the clock or over the graph it joins, owes no clear rows.
 * @param {!Object} s view spec as the watch lays it out, compiled for a round one (`round`)
 * @returns {{bands: !Array<!Object>, fill: string, tier: number, start: number, floor: number,
 *     used: number}} each band (round-screen.js band), a filling graph's `h` 0 and its letter
 *     `fill` ('' for none); `tier` the status rows'; the rows the stack starts on and must end
 *     before; and what its bands take but the filling one
 */
function roundStack(s) {
  var e = extFields(s), top = topShape(s, e), tier = rowTier(s, top.rows, Boolean(s.daily));
  var shown = bandsShown(s), join = dailyJoin(s), graphRow = ROUND_SCREEN.GRAPH.row, fill = '', used = 0;
  shown.D = Boolean(s.daily);
  var list = dailySeq(walkOf(s), s.daily || 0).split('').filter(function (b) { return shown[b]; });
  var bands = list.map(function (b) {
    if (b === 'C') { return ROUND_SCREEN.band(b, 'clock'); }
    if (b === 'A' || b === 'B') { return ROUND_SCREEN.band(b, tier === TIER_FULL ? 'rowFull' : 'row'); }
    if (b === 'D') { return ROUND_SCREEN.band(b, 'daily', dailySummaryH(dailyLook(s))); }
    if (b === 'T' && s.top === TOP_CAL) { return ROUND_SCREEN.band(b, 'cal', top.rows * ROUND_SCREEN.CAL.row); }
    var radar = b === 'T' ? s.top === TOP_RADAR : s.body === BODY_RADAR;
    var rows = b === 'T' ? (top.fill ? 0 : top.rows) : sizeRows(e.bodySize, 0, s.body === BODY_FC);
    if (!rows) { fill = b; }
    return ROUND_SCREEN.band(b, radar ? 'radar' : 'plot', rows * graphRow);
  });
  bands.forEach(function (r, i) {
    var next = list[i + 1];
    if (!next || (r.band === 'D' && (next === 'C' || join === DAILY_JOIN_OVER))) { r.gap = 0; }
    used += r.h + r.gap;
  });
  var at = ROUND_SCREEN.bounds(bands, !s.stripOff);
  return { bands: bands, fill: fill, tier: tier, start: at.start, floor: at.floor, used: used };
}

/**
 * Pixels a stack needs on one screen family (stackSeats, summed; on a round one roundStack's, a
 * filling graph at its floor), against the rows the screen has.
 * @param {!Object} s view spec as the watch lays it out (resolveForFit for a data state)
 * @param {number} f family index (0 = 144 px, 1 = emery, 2 = the round one)
 * @param {boolean} [fullGraph] a filling forecast graph counts at its full 3 rows (stackSeats)
 * @returns {{need: number, avail: number}}
 */
function stackNeed(s, f, fullGraph) {
  if (f === FAMILY_ROUND) {
    var r = roundStack(s), rows = !r.fill ? 0 : fullGraph && isForecastBand(s, r.fill) ? FC_FULL_ROWS : 2;
    return { need: r.used + rows * ROUND_SCREEN.GRAPH.row, avail: r.floor - r.start };
  }
  var st = stackSeats(s, f, fullGraph);
  return { need: st.need, avail: st.avail };
}

/**
 * The view the watch lays out for one data state — the capability folds of layout.c
 * view_spec_resolve, mirrored: without health a health top empties and a health body falls
 * back to the forecast (or empties under a forecast top); without radar a radar top becomes
 * the calendar of its rows (2 → 2-row, else 3-row) and a radar body the forecast; a graph
 * never shows twice. The status rows always stay: the Radar bar and the Health bar are status
 * bars like the others and stay without radar or health data (only the GRAPHS need their
 * data). The order rule stays the configured view's (the watch keeps it): a view the
 * watch stacks keeps its order after a fold, marked `stacked` (layout.c's sticky
 * ViewSpec.stacked), which isStacked honours.
 * @param {!Object} s compiled view spec
 * @param {boolean} hasRadar
 * @param {boolean} hasHealth
 * @returns {!Object} the resolved spec
 */
function resolveForFit(s, hasRadar, hasHealth) {
  var r = cloneSpec(s);
  if (isStacked(s)) { r.stacked = true; }
  var topSize = extFields(s).topSize;
  if (r.top === TOP_GRAPH && r.topKind === TOP_KIND_HEALTH && !hasHealth) { r.top = TOP_EMPTY; }
  if (r.body === BODY_GRAPH && !hasHealth) { r.body = BODY_FC; }
  if (r.top === TOP_RADAR && !hasRadar) {
    r.top = TOP_CAL;
    r.tier = topSize === SIZE_2 ? TIER_COMPACT : TIER_FULL;
  }
  if (r.body === BODY_RADAR && !hasRadar) { r.body = BODY_FC; }
  if (r.top === TOP_GRAPH && ((!r.topKind && r.body === BODY_FC)
                              || (r.topKind === TOP_KIND_HEALTH && r.body === BODY_GRAPH))) {
    r.body = BODY_NONE;
  }
  return canonicalExt(r);
}

/**
 * Does this compiled view fit the watch it is edited for? `family` is the watch's
 * platform name (its screen: familyOf); an unknown platform ('') must fit both rectangular
 * ones. `over` is how many pixels the tallest miss needs.
 * The budget covers the watch's no-data fallbacks too (every data state, resolveForFit), so
 * a view that fits keeps fitting before the first radar frame or without health data. On the
 * Pebble Time 2 and Round 2 a filling forecast graph may shrink to 2 rows for what the user picks; with
 * `fullGraph` it keeps its 3, the room every choice the page makes by itself keeps (Add a
 * screen's cards, Daily summary's add chain, the clock a screen moved to the top takes), so those
 * make the screens they always made.
 * @param {?Object} s compiled view spec (null = a disabled slot: fits)
 * @param {string} family platform name or ''
 * @param {boolean} [fullGraph] a filling forecast graph counts at its full 3 rows (stackSeats)
 * @returns {{fits: boolean, over: number}}
 */
function stackFits(s, family, fullGraph) {
  // A disabled slot, or a preset-shaped view (legacy order, full chrome, a filling graph:
  // the presets' own seats, the graph takes what is left, nothing is ever cut), always fits.
  if (!s || !isStacked(s)) { return { fits: true, over: 0 }; }
  var fams = family ? [familyOf(family)] : [0, 1];
  // Every data state the watch can meet — radar and health present or missing — laid out
  // the way it folds them (resolveForFit: only the graphs fold, the status bars stay): the
  // view must fit in the worst one.
  var states = [[true, true], [false, true], [true, false], [false, false]];
  var over = 0, j, k, n;
  for (j = 0; j < fams.length; j++) {
    for (k = 0; k < states.length; k++) {
      n = stackNeed(resolveForFit(s, states[k][0], states[k][1]), fams[j], fullGraph);
      if (n.need - n.avail > over) { over = n.need - n.avail; }
    }
  }
  return { fits: over <= 0, over: over };
}

// Named views (see the design doc's view vocabulary). Positional status:
// tier, top, body, statusUpper, statusLower.
var CAL3_FC_W    = spec(TIER_FULL,    TOP_CAL,   BODY_FC,    STATUS_SRC_FORECAST, STATUS_SRC_NONE);
var CAL3_RDR_W   = spec(TIER_FULL,    TOP_CAL,   BODY_RADAR, STATUS_SRC_RADAR,    STATUS_SRC_NONE);
var CAL2_FC_W    = spec(TIER_COMPACT, TOP_CAL,   BODY_FC,    STATUS_SRC_FORECAST, STATUS_SRC_NONE);
var CAL2_FC_H    = spec(TIER_COMPACT, TOP_CAL,   BODY_FC,    STATUS_SRC_HEALTH,   STATUS_SRC_NONE);
var CAL2_HF_D    = spec(TIER_COMPACT, TOP_CAL,   BODY_FC,    STATUS_SRC_HEALTH,   STATUS_SRC_FORECAST);
var CAL2_RF_D    = spec(TIER_COMPACT, TOP_CAL,   BODY_FC,    STATUS_SRC_RADAR,    STATUS_SRC_FORECAST);
var CAL2_RDR_W   = spec(TIER_COMPACT, TOP_CAL,   BODY_RADAR, STATUS_SRC_RADAR,    STATUS_SRC_NONE);
var CAL2_GRAPH_D = spec(TIER_COMPACT, TOP_CAL,   BODY_GRAPH, STATUS_SRC_HEALTH,   STATUS_SRC_FORECAST);
// compactDense radar flicks: the dense preset stays DENSE on the radar view too
// (radarMode='status' demotes the chart to the forecast graph via demoteRadarBody,
// keeping both rows). With a health bar: health upper + radar lower over the chart.
// Without one (health off/slot): the default's radar-upper + forecast-lower pair
// carries over onto the chart. CAL2_HR_D also serves as fullCal's radar flick when
// health=status — once that cycle's health flick drops to the 2-row calendar, the
// radar flick keeps the same tier instead of bouncing back to 3 rows.
var CAL2_HR_D    = spec(TIER_COMPACT, TOP_CAL,   BODY_RADAR, STATUS_SRC_HEALTH,   STATUS_SRC_RADAR);
var CAL2_RDR_D   = spec(TIER_COMPACT, TOP_CAL,   BODY_RADAR, STATUS_SRC_RADAR,    STATUS_SRC_FORECAST);
var NONE_FC_W    = spec(TIER_NONE,    TOP_EMPTY, BODY_FC,    STATUS_SRC_FORECAST, STATUS_SRC_NONE);
var NONE_FC_H    = spec(TIER_NONE,    TOP_EMPTY, BODY_FC,    STATUS_SRC_HEALTH,   STATUS_SRC_NONE);
var NONE_GRAPH_H = spec(TIER_NONE,    TOP_EMPTY, BODY_GRAPH, STATUS_SRC_HEALTH,   STATUS_SRC_NONE);
var NONE_RDR_W   = spec(TIER_NONE,    TOP_EMPTY, BODY_RADAR, STATUS_SRC_RADAR,    STATUS_SRC_NONE);

/**
 * A "Weather only" Default view: no top bar, then (top to bottom) the band `top`, the
 * clock, the status rows and the filling forecast graph — drawn in that literal order
 * (order code 1, T C A B), like a custom view that dropped its top bar.
 * @param {number} tier @param {number} top @param {number} upper @param {number} lower
 * @returns {Object} spec
 */
function weatherOnlyView(tier, top, upper, lower) {
  var s = spec(tier, top, BODY_FC, upper, lower);
  s.stripOff = true;
  s.order = 1;
  return s;
}
// With the radar graph: the rain radar on top, 3 rows (tier full), clock, weather row, graph.
var WO_RADAR   = weatherOnlyView(TIER_FULL, TOP_RADAR, STATUS_SRC_FORECAST, STATUS_SRC_NONE);
// Radar as a status row only: clock, weather row, radar row, graph.
var WO_RADAR_S = weatherOnlyView(TIER_NONE, TOP_EMPTY, STATUS_SRC_FORECAST, STATUS_SRC_RADAR);
// No radar view: clock, weather row, graph.
var WO_PLAIN   = weatherOnlyView(TIER_NONE, TOP_EMPTY, STATUS_SRC_FORECAST, STATUS_SRC_NONE);

// preset -> healthMode-bucket -> radar-key ('n'|'r') -> cycle. 'r' is the radar-enabled
// (graph-flavor) cycle; radarMode='status' demotes its BODY_RADAR slot to BODY_FC below
// (see demoteRadarBody) while keeping the RADAR status row, so the forecast graph stays
// and only the status line turns radar — radarMode='graph' keeps the chart.
var MATRIX = {
  fullCal: {
    off:    { n: [CAL3_FC_W],              r: [CAL3_FC_W, CAL3_RDR_W] },
    // status: the health flick drops to the 2-row dense view, so the radar flick rides
    // the SAME 2-row tier (dense health+radar) — flicks never bounce back to 3 rows.
    status: { n: [CAL3_FC_W, CAL2_HF_D],   r: [CAL3_FC_W, CAL2_HF_D, CAL2_HR_D] },
    all:    { n: [CAL3_FC_W, NONE_GRAPH_H],r: [CAL3_FC_W, NONE_GRAPH_H, NONE_RDR_W] }
  },
  compactCal: {
    off:    { n: [CAL2_FC_W],              r: [CAL2_FC_W, CAL2_RDR_W] },
    status: { n: [CAL2_FC_W, CAL2_FC_H],   r: [CAL2_FC_W, CAL2_FC_H, CAL2_RDR_W] },
    all:    { n: [CAL2_FC_W, NONE_GRAPH_H],r: [CAL2_FC_W, NONE_GRAPH_H, NONE_RDR_W] }
  },
  compactDense: {
    // off/slot + radar: dense still shows up — radar upper + weather lower (the same
    // default the radarMode='status' special case below builds), and the radar flick
    // keeps that dense pair over the chart; health-and-radar-less dense has only ONE
    // weather status line, so it degrades to the single-row view.
    off:    { n: [CAL2_FC_W],              r: [CAL2_RF_D, CAL2_RDR_D] },
    status: { n: [CAL2_HF_D],              r: [CAL2_HF_D, CAL2_HR_D] },
    all:    { n: [CAL2_HF_D, CAL2_GRAPH_D],r: [CAL2_HF_D, CAL2_GRAPH_D, CAL2_HR_D] }
  },
  noCal: {
    off:    { n: [NONE_FC_W],              r: [NONE_FC_W, NONE_RDR_W] },
    status: { n: [NONE_FC_W, NONE_FC_H],   r: [NONE_FC_W, NONE_FC_H, NONE_RDR_W] },
    all:    { n: [NONE_FC_W, NONE_GRAPH_H],r: [NONE_FC_W, NONE_GRAPH_H, NONE_RDR_W] }
  }
};

/**
 * Move a single upper status row to the lower band (compactCal only — the one preset
 * with a movable single row above the clock; see the "Swap clock and status row" toggle).
 * A no-op when there's no single upper-only row to move (e.g. a dual view, or NONE).
 * @param {{tier:number,top:number,body:number,statusUpper:number,statusLower:number}} s
 * @returns {{tier:number,top:number,body:number,statusUpper:number,statusLower:number}}
 */
function swapUpperToLower(s) {
  if (s.statusUpper !== STATUS_SRC_NONE && s.statusLower === STATUS_SRC_NONE) {
    var out = cloneSpec(s);
    out.statusUpper = STATUS_SRC_NONE;
    out.statusLower = s.statusUpper;
    return out;
  }
  return s;
}

/**
 * Demote a radar-chart body to plain forecast for radarMode='status': the MATRIX's 'r'
 * cycle is built radar-graph-flavored (BODY_RADAR, chart), so a genuine radarMode='status'
 * ("Adds the Radar Status Bar while retaining the forecast graph" — schema.js) needs the
 * chart body downgraded to BODY_FC. The STATUS_SRC_RADAR row already on that slot is left
 * untouched — it's already correct, so no BODY_RADAR_STATUS-style enum value is needed.
 * @param {{tier:number,top:number,body:number,statusUpper:number,statusLower:number}} s
 * @returns {{tier:number,top:number,body:number,statusUpper:number,statusLower:number}}
 */
function demoteRadarBody(s) {
  if (s.body !== BODY_RADAR) { return s; }
  var out = cloneSpec(s);
  out.body = BODY_FC;
  return out;
}

/**
 * Compile a preset + health mode + radar mode (+ optional swap) to the 1–3 view cycle.
 * 'status'/'graph' both include a radar flick view; 'off'/'countdown' do not. Only radar
 * specs are ever cloned (demoteRadarBody/swapUpperToLower), so the shared MATRIX/named-view
 * constants are never mutated.
 * @param {string} presetKey 'fullCal'|'compactCal'|'compactDense'|'noCal'|'weatherOnly'
 * @param {string} healthMode 'off'|'slot'|'status'|'all'
 * @param {string} radarMode 'off'|'countdown'|'status'|'graph'
 * @param {boolean} [swapClockStatus] Move a single upper status row to the lower band
 *   (compactCal only). Defaults to false.
 * @returns {Array<{tier:number,top:number,body:number,statusUpper:number,statusLower:number}>}
 */
function buildViewCycle(presetKey, healthMode, radarMode, swapClockStatus) {
  // 'slot' shows health only in the regular status bars — it adds no dedicated
  // Health view, so its flick cycle is identical to 'off'.
  var mode = (healthMode === 'slot') ? 'off' : healthMode;
  var radarShowsView = (radarMode === 'status' || radarMode === 'graph');
  // "Weather only": the radar is part of the Default view (no radar flick), which has
  // no top bar; the health flicks are No calendar's. In countdown mode the Default view
  // keeps its top bar: the rain alert is drawn there by default (the strip's Alerts
  // placement is Left; another bar draws it only when its own placement is set).
  if (presetKey === 'weatherOnly') {
    var def = (radarMode === 'graph') ? WO_RADAR : (radarMode === 'status') ? WO_RADAR_S
      : (radarMode === 'countdown') ? NONE_FC_W : WO_PLAIN;
    var woHealth = MATRIX.noCal[mode] || MATRIX.noCal.off;
    return [def].concat(woHealth.n.slice(1));
  }
  // A compactDense that neither a health status row nor a radar view makes dense is
  // DORMANT: the settings page hides the option and shows "Compact calendar" (and its
  // swap toggle) in its place. Its cycle is already compactCal's, so compile it AS
  // compactCal — swap included — or the watch would ignore the swap the page offers.
  // Keep in step with schema.js's swapClockStatus gate (aplite's Layout card, the one
  // place a preset is still picked).
  if (presetKey === 'compactDense' && mode === 'off' && !radarShowsView) {
    presetKey = 'compactCal';
  }
  var byPreset = MATRIX[presetKey] || MATRIX.compactCal;
  var byHealth = byPreset[mode] || byPreset.off;
  var cycle = byHealth[radarShowsView ? 'r' : 'n'];

  // compactDense + radar='status' + health has no bar (off/slot): fold radar into the
  // single dense default (radar upper, forecast lower); drop the radar flick.
  if (presetKey === 'compactDense' && radarMode === 'status' && mode === 'off') {
    return [CAL2_RF_D];
  }
  if (radarMode === 'status') {
    cycle = cycle.map(demoteRadarBody);
  }
  if (swapClockStatus && presetKey === 'compactCal') {
    cycle = cycle.map(swapUpperToLower);
  }
  return cycle;
}

// The 12 canonical band orderings of {T=top band, C=clock, A=status upper, B=status
// lower} with A rendered above B (the compiler assigns the visually-upper source to
// the wire's upper slot). Index == the wire order code (spec bits 12-15). Code 0 is
// the legacy order the presets ride (a preset-shaped view renders its tier's order);
// 1-11 are drawn literally. MIRRORS STACK_ORDER in src/c/windows/layout.c — keep in
// lockstep (both sides pin this exact list in their tests).
var STACK_ORDERS = [
  'TACB', 'TCAB', 'TABC', 'CTAB', 'CATB', 'CABT',
  'ATCB', 'ATBC', 'ACTB', 'ACBT', 'ABTC', 'ABCT'
];
// A round watch's 13th, code 12: code 0's letters drawn as they stand, since 0 itself is its
// automatic order (roundWalk). Its name spells the graph's place too, so any other watch reads it
// as an unknown order, its legacy one.
var ROUND_ORDER = 'TAGCB', ROUND_ORDER_CODE = 12;

/**
 * An order code's sequence, as the per-view key viewOrder<i> stores it.
 * @param {number} code 0 to 11, or a round watch's 12
 * @returns {string}
 */
function orderName(code) {
  return code === ROUND_ORDER_CODE ? ROUND_ORDER : (STACK_ORDERS[code || 0] || STACK_ORDERS[0]);
}

/**
 * Does the watch draw this spec's bands LITERALLY in STACK_ORDERS[order] ('TACB' for code
 * 0) rather than in its tier's legacy order (compact: T A C B; full / none: T C A B)? THE
 * one copy of the watch's order rule (layout.c spec_is_stacked): an explicit band order
 * (1-11), a removed chrome band (clock / top strip), no graph body, a graph in the top
 * band, or a non-default band size (read normalised, as the watch does). One layout engine
 * draws both; this decides only the ORDER. The settings preview and the editor's band
 * list both read it, so neither can drift from the watch. The calendar presets never carry
 * these → false; Weather only's Default view (no top bar) → true. Daily summary (Pebble Time 2)
 * is one more: a view that shows it stacks its walk literally (placeDaily). A view
 * resolveForFit folded keeps its configured answer (`stacked`).
 * @param {?Object} s view spec (packSpec's shape)
 * @returns {boolean}
 */
function isStacked(s) {
  if (!s) { return false; }
  if (s.stacked || s.daily) { return true; }
  if ((s.order >= 1) || Boolean(s.clockOff) || Boolean(s.stripOff)) { return true; }
  if (s.body === BODY_NONE || s.top === TOP_GRAPH) { return true; }
  var e = extFields(s);
  return e.topSize !== SIZE_DEFAULT || e.bodySize !== SIZE_DEFAULT;
}

/**
 * Wire order code for a band sequence (e.g. 'CTAB'). Unknown sequences (including
 * a B-before-A non-canonical spelling) return 0 — the legacy order.
 * @param {string} seq 4-char permutation of T/C/A/B
 * @param {boolean} [round] a round watch's, which has ROUND_ORDER too
 * @returns {number} 0-11 (round: 0-12)
 */
function orderCode(seq, round) {
  if (round && seq === ROUND_ORDER) { return ROUND_ORDER_CODE; }
  var i = STACK_ORDERS.indexOf(seq);
  return i < 0 ? 0 : i;
}

// ── Custom layout compiler ──────────────────────────────────────────────────
// The second producer beside the preset MATRIX: compiles the per-view settings keys
// (viewCount, viewTop{i}, viewBody{i}, viewUpper{i}, viewLower{i}, viewOrder{i},
// viewClockOff{i}, viewStripOff{i}, viewTopSize{i}, viewBodySize{i}, viewAlign{i})
// into the same spec objects packWire ships.
// The key vocabulary is the screens' contract — page/layout/custom-layout-schema.js
// stores these exact strings and screens.js compileKeys / listFromSpec speak them.

// A graph in the top band compiles at tier NONE: no calendar rows, so the watch shows
// the strip's full date. The status rows' font follows the top area's ROW count on the
// watch (layout.c status_tier_for), not this wire tier: a 3-row graph top squeezes its
// row like fullCal's 3-row calendar, a 2-row one keeps compactCal's large row.
var CUSTOM_TOP = {
  cal3:     { tier: TIER_FULL,    top: TOP_CAL },
  cal2:     { tier: TIER_COMPACT, top: TOP_CAL },
  radar:    { tier: TIER_FULL,    top: TOP_RADAR },
  forecast: { tier: TIER_NONE,    top: TOP_GRAPH, kind: TOP_KIND_FORECAST },
  health:   { tier: TIER_NONE,    top: TOP_GRAPH, kind: TOP_KIND_HEALTH },
  none:     { tier: TIER_NONE,    top: TOP_EMPTY }
};
var CUSTOM_BODY = { forecast: BODY_FC, health: BODY_GRAPH, radar: BODY_RADAR, none: BODY_NONE };
var CUSTOM_SRC = {
  off: STATUS_SRC_NONE, weather: STATUS_SRC_FORECAST,
  radar: STATUS_SRC_RADAR, health: STATUS_SRC_HEALTH
};
EXTRA_BARS.forEach(function (b) { CUSTOM_SRC[b.bar] = b.src; });
// And back: a status source's row value (specToKeys).
var SRC_NAME = [];
Object.keys(CUSTOM_SRC).forEach(function (value) { SRC_NAME[CUSTOM_SRC[value]] = value; });

/**
 * A row's status source (CUSTOM_SRC): a bar 4 to 6 only while it is on the watch
 * (extraBarOn), else the row is off, as is an unknown value.
 * @param {Object} S settings state
 * @param {*} value the row's viewUpper / viewLower value
 * @param {?Object} [env] platform env
 * @returns {number} STATUS_SRC_* value
 */
function rowSource(S, value, env) {
  var src = CUSTOM_SRC[value];
  if (src === undefined) { return STATUS_SRC_NONE; }
  return (src > STATUS_SRC_HEALTH && !extraBarOn(S, value, env)) ? STATUS_SRC_NONE : src;
}

// Capability gates, single-sourced: which radarMode/healthMode values unlock each
// seat kind. THE one copy — buildCustomCycle folds by them, and the modes the page
// writes are worked out from the screens (screens.js deriveModes), so a seat a screen
// holds is always unlocked once saved. Mirrors the watch's
// view_spec_resolve: radar CHART seats (top strip / body) need radarMode 'graph';
// a health graph body needs healthMode 'all'. The status SOURCES need no mode: the Radar
// bar and the Health bar are status bars like the others (they hold what their slots
// hold, 3.0.0's named bars), and the watch draws them without radar or health data, so a
// custom view keeps them whatever the modes say, and capabilities() has no seat for them.
// RADAR_ROW_MODES and HEALTH_ROW_MODES stay the PRESETS' facts — the modes whose preset
// cycles draw the Radar bar (MATRIX's 'r' cycles) and the Health bar (its 'status'/'all'
// buckets) — read by the 2.6 migration's 2.5 compile (settings/domain/migrations/screens.js legacyCycle,
// which folds the two bars outside them as 2.5 did).
var RADAR_CHART_MODES = ['graph'];
var RADAR_ROW_MODES = ['status', 'graph'];
var HEALTH_ROW_MODES = ['status', 'all'];
var HEALTH_BODY_MODES = ['all'];

/**
 * The capability booleans for a settings state — one per seat kind that folds, derived
 * from the mode lists above (reads S.radarMode / S.healthMode). The status bars have none:
 * custom views keep them in every mode.
 * @param {Object} S settings state
 * @returns {{radarChart:boolean,healthBody:boolean}}
 */
function capabilities(S) {
  S = S || {};
  return {
    radarChart: RADAR_CHART_MODES.indexOf(S.radarMode) >= 0,
    healthBody: HEALTH_BODY_MODES.indexOf(S.healthMode) >= 0
  };
}

// Every seat kind on: how the screens show a custom layout (screensCycle), whatever the
// modes say, since 2.6 works the modes out from the screens.
var ALL_CAPABLE = { radarChart: true, healthBody: true };

/**
 * Compile the custom per-view keys into a 1-3 slot cycle. Seats fold by
 * capabilities(S) — the shared gate table above — so the previews and the wire
 * agree with the watch's view_spec_resolve; the status bars never fold (the watch
 * draws them without radar or health data). A flick view left with NOTHING on
 * it (no clock, top band, graph or status row) compiles to null: a disabled slot the
 * watch skips, instead of a blank screen the flick would stop on.
 * A row naming a bar 4 to 6 keeps it only while the bar is on the watch (rowSource).
 * @param {Object} S settings state
 * @param {Object} [cap] the seats to keep, in place of capabilities(S) (screensCycle's
 *   ALL_CAPABLE)
 * @param {?Object} [env] platform env (bars 4 to 6 need env.extraBars; omitted = capable;
 *   Daily summary env.graphStyles, the Pebble Time 2's and Round 2's: omitted = none; env.round
 *   marks the specs `round`)
 * @returns {Array<?Object>} specs for packWire (length == viewCount, 1-3; null = disabled)
 */
function buildCustomCycle(S, cap, env) {
  var count = parseInt(S.viewCount, 10);
  if (!(count >= 1 && count <= 3)) { count = 1; }
  cap = cap || capabilities(S);
  var cycle = [];
  for (var i = 0; i < count; i++) {
    // 'cal' is the calendar with its rows in viewTopSize ('2' → 2 rows, else 3); the
    // older 'cal2' / 'cal3' spellings (stored before the calendar took a size) still
    // compile — the editor rewrites them to 'cal' + a size when it opens.
    var topKey = S['viewTop' + i];
    var t = (topKey === 'cal')
      ? ((S['viewTopSize' + i] === '2') ? CUSTOM_TOP.cal2 : CUSTOM_TOP.cal3)
      : (CUSTOM_TOP[topKey] || CUSTOM_TOP.cal2);
    var body = CUSTOM_BODY[S['viewBody' + i]];
    if (body === undefined) { body = BODY_FC; }
    var su = rowSource(S, S['viewUpper' + i], env);
    var sl = rowSource(S, S['viewLower' + i], env);

    // A radar top without the radar chart falls back to a calendar — the 2-row one for a
    // 2-row radar top (the same height, like the watch's no-data fold), else 3 rows.
    if (t.top === TOP_RADAR && !cap.radarChart) {
      t = (S['viewTopSize' + i] === '2') ? CUSTOM_TOP.cal2 : CUSTOM_TOP.cal3;
    }
    if (t.top === TOP_GRAPH && t.kind === TOP_KIND_HEALTH && !cap.healthBody) { t = CUSTOM_TOP.none; }
    if (body === BODY_RADAR && !cap.radarChart) { body = BODY_FC; }
    if (body === BODY_GRAPH && !cap.healthBody) { body = BODY_FC; }
    // One seat per graph kind (each graph layer is a single instance): a body showing —
    // or just folded to — the top band's graph goes empty; the top keeps it. Mirrors the
    // watch's view_spec_resolve dedupe.
    if (t.top === TOP_GRAPH && ((t.kind === TOP_KIND_FORECAST && body === BODY_FC)
                                || (t.kind === TOP_KIND_HEALTH && body === BODY_GRAPH))) {
      body = BODY_NONE;
    }
    var round = Boolean(env && env.round), code = orderCode(S['viewOrder' + i] || 'TACB', round);
    var s = spec(t.tier, t.top, body, su, sl);
    if (round) { s.round = true; }
    if (t.kind) { s.topKind = t.kind; }
    // The Default view always keeps its clock; any view may drop its top bar.
    if (i > 0 && S['viewClockOff' + i]) { s.clockOff = true; }
    if (S['viewStripOff' + i]) { s.stripOff = true; }
    if (code) { s.order = code; }
    // Sizes: a radar/graph top and a present body take '2'|'3'|'4'|'fill' rows. A
    // forecast seat is never sized 2 rows (its labels collide) — '2' compiles to 3 rows, the
    // watch's band_rows clamp, so the fit check and the watch agree. Read with defaults,
    // so a blob that predates the keys compiles to ext 0.
    var fcTop = (t.top === TOP_GRAPH && t.kind === TOP_KIND_FORECAST);
    var ts = S['viewTopSize' + i] || '3', bs = S['viewBodySize' + i] || 'fill';   // (calendar rows: above)
    if (fcTop && ts === '2') { ts = '3'; }
    if (body === BODY_FC && bs === '2') { bs = '3'; }
    if (SIZE_CODE[ts]) { s.topSize = SIZE_CODE[ts]; }
    if (SIZE_CODE[bs]) { s.bodySize = SIZE_CODE[bs]; }
    // The forecast graph's style; canonicalExt drops it on a view without one. Whether the
    // watch draws styles at all, and whether the style exists, graph-styles.js wireCycle says.
    if (GRAPH_STYLE_CODE[S['viewStyle' + i]]) { s.graphStyle = GRAPH_STYLE_CODE[S['viewStyle' + i]]; }
    canonicalExt(s);
    // The screen's Forecast length (docs/adr/0016), on a view with a forecast graph alone; none
    // stored, its graph style's (graph-styles.js lengthOf).
    var len = String(S[GRAPH_LENGTH_KEY + i]);
    if (GRAPH_LENGTHS.indexOf(len) !== -1 && hasForecastGraph(s)) { s.graphLength = len; }
    // Its graph display (docs/adr/0017), on a view with a forecast graph alone; a value none
    // stores, its graph's (graph-display.js over).
    var shown = graphDisplayOf(S, i);
    if (shown && hasForecastGraph(s)) { s.graphDisplay = shown; }
    // Daily summary (Pebble Time 2: env.graphStyles names emery alone, so an unknown watch gets
    // none) at its place among the view's bands, in the screen's days, Weather icons, Weekdays,
    // Bold values and Stack high and low.
    if (env && env.graphStyles) { placeDaily(s, storedDailyPlace(S, i, s), dailyLookOf(S, i)); }
    // Alignment: only while no band fills (the watch zeroes it otherwise), and read
    // with its default so a blob that predates the key compiles to ext 0.
    var align = ALIGN_CODE[S['viewAlign' + i] || 'clock'] || ALIGN_CLOCK;
    if (align && !hasFill(s)) { s.align = align; }
    if (s.clockOff && s.top === TOP_EMPTY && s.body === BODY_NONE
        && s.statusUpper === STATUS_SRC_NONE && s.statusLower === STATUS_SRC_NONE) {
      s = null;   // nothing left to show (only a flick can drop its clock)
    }
    cycle.push(s);
  }
  return cycle;
}

// Size code → key value per seat (SIZE_CODE's inverse): code 0 is the seat default ('3'
// rows for a top, 'fill' for the body), so both columns differ only in row 0.
var TOP_SIZE_NAME = ['3', '2', '3', '4', 'fill'];
var BODY_SIZE_NAME = ['fill', '2', '3', '4', 'fill'];

/**
 * Invert a compiled cycle into the custom per-view keys — how a preset becomes a custom
 * layout (the 2.6 migration, the settings page's first edit), built so the keys compile
 * back to BYTE-IDENTICAL packed values (the zero-transmit upgrade proof, pinned by tests).
 * @param {Array<Object>} cycle specs from buildViewCycle (post-transform)
 * @returns {Object} key/value map to merge into the settings state
 */
function specToKeys(cycle) {
  var keys = { viewCount: String(cycle.length) };
  var alignName = ['clock', 'top', 'center', 'bottom'];
  for (var i = 0; i < cycle.length; i++) {
    var s = cycle[i];
    keys['viewTop' + i] = (s.top === TOP_RADAR) ? 'radar'
      : (s.top === TOP_CAL) ? 'cal'
      : (s.top === TOP_GRAPH) ? ((s.topKind === TOP_KIND_HEALTH) ? 'health' : 'forecast')
      : 'none';
    keys['viewBody' + i] = (s.body === BODY_GRAPH) ? 'health'
      : (s.body === BODY_RADAR) ? 'radar'
      : (s.body === BODY_NONE) ? 'none' : 'forecast';
    keys['viewUpper' + i] = SRC_NAME[s.statusUpper] || 'off';
    keys['viewLower' + i] = SRC_NAME[s.statusLower] || 'off';
    keys['viewOrder' + i] = orderName(s.order);
    if (i > 0) { keys['viewClockOff' + i] = Boolean(s.clockOff); }
    keys['viewStripOff' + i] = Boolean(s.stripOff);
    // A calendar's size is its rows (the tier); a radar/graph top's is its ext code.
    keys['viewTopSize' + i] = (s.top === TOP_CAL) ? ((s.tier === TIER_FULL) ? '3' : '2')
      : (TOP_SIZE_NAME[s.topSize || 0] || '3');
    keys['viewBodySize' + i] = BODY_SIZE_NAME[s.bodySize || 0] || 'fill';
    keys['viewAlign' + i] = alignName[s.align || 0] || 'clock';
    keys['viewStyle' + i] = styleCode(s.graphStyle);
    // The screen's Forecast length ('' for none of its own: a preset's screen draws its graph's),
    // and its graph display the same way, a value at a time (GRAPH_DISPLAY).
    keys[GRAPH_LENGTH_KEY + i] = s.graphLength || '';
    GRAPH_DISPLAY.forEach(function (d) {
      keys[d.view + i] = (s.graphDisplay && d.values.indexOf(s.graphDisplay[d.key]) !== -1) ? s.graphDisplay[d.key] : '';
    });
    // Daily summary (Pebble Time 2): the rows above it, its days, Weather icons, Weekdays, Bold
    // values and Stack high and low.
    keys[DAILY_KEYS.place + i] = s.daily ? String(dailyPlace(s) - 1) : 'none';
    if (s.daily) {
      keys[DAILY_KEYS.days + i] = String(dailyLook(s) & DAILY_LOOK_DAYS);
      keys[DAILY_KEYS.icons + i] = Boolean(dailyLook(s) & DAILY_LOOK_ICONS);
      keys[DAILY_KEYS.weekdays + i] = !(dailyLook(s) & DAILY_LOOK_NO_WD);
      keys[DAILY_KEYS.bold + i] = Boolean(dailyLook(s) & DAILY_LOOK_BOLD);
      keys[DAILY_KEYS.stack + i] = Boolean(dailyLook(s) & DAILY_LOOK_STACKED);
    }
  }
  return keys;
}

var NEW_KEYS = { fullCal: 1, compactCal: 1, compactDense: 1, noCal: 1, weatherOnly: 1 };
// legacy layoutPreset -> new. fullCal is unchanged (key kept, new semantics).
var LEGACY_PRESET = {
  classic: 'compactCal', radarLast: 'compactCal', healthFirst: 'compactCal',
  forecast: 'noCal', fullCal: 'fullCal'
};

/**
 * Resolve the effective preset key from a settings object, migrating legacy values.
 * @param {Object} state Clay settings (or config-UI state).
 * @returns {string} one of fullCal|compactCal|compactDense|noCal|weatherOnly
 */
/**
 * The preset a watch actually runs: resolvePresetKey, with the presets a platform can't
 * draw folded to the one its settings radio shows instead (the dormant value's
 * fallback, compactCal). aplite has no radar and no view without top bar, so a stored
 * Weather only runs — and previews — as Compact calendar there. The one fold the
 * payload (clay-payload.js) and the settings page's watch preview (preview-watch.js) share.
 * @param {Object} state settings state
 * @param {?{platform: string}} env platform facts ('' / missing = capable)
 * @returns {string} preset key
 */
function presetKeyFor(state, env) {
  var key = resolvePresetKey(state);
  if (key === 'weatherOnly' && env && env.platform === 'aplite') { return 'compactCal'; }
  return key;
}

function resolvePresetKey(state) {
  state = state || {};
  var p = state.layoutPreset;
  // 'custom' folds to an EXPLICIT preset for the preset-path consumers (an aplite
  // watch's payload, the wizard's nearest-highlight, preview fallbacks). Never let
  // it reach the topViewMode fall-through below — a legacy value there could
  // redirect a custom user to fullCal/noCal and break display == wire.
  if (p === 'custom') { return 'compactCal'; }
  if (p && NEW_KEYS[p]) { return p; }
  if (p && LEGACY_PRESET[p]) { return LEGACY_PRESET[p]; }
  if (state.topViewMode === 'full') { return 'fullCal'; }
  if (state.topViewMode === 'none') { return 'noCal'; }
  return 'compactCal';
}

/**
 * The view cycle a watch runs for a settings state: THE one reading, for the Clay payload
 * (clay-payload.js), the settings page's watch preview (page/layout/preview-watch.js) and the Alerts tab's
 * About alerts Default-view note (page/settings/when-resolvers.js). layoutPreset 'custom' compiles the
 * per-view keys (buildCustomCycle), except on an APLITE watch, which folds custom to the
 * explicit compactCal preset: aplite is frozen-lean, its settings screen never offers
 * Custom, and resolvePresetKey pins the fold so a legacy topViewMode value can't redirect
 * it. A preset the watch can't draw runs as the one the settings radio shows
 * (presetKeyFor). An unknown platform ('' or no env) is custom-capable.
 * @param {Object} settings settings state
 * @param {?{platform: string}} [env] platform facts (config-ui platform.js computeEnv)
 * @returns {Array<?Object>} the view cycle (slot 0 is the Default view)
 */
function resolveViewCycle(settings, env) {
  var s = settings || {};
  if (s.layoutPreset === 'custom' && !(env && env.platform === 'aplite')) {
    return buildCustomCycle(s, null, env);
  }
  var cycle = buildViewCycle(presetKeyFor(s, env), s.healthMode || 'off', s.radarMode || 'graph',
    Boolean(s.swapClockStatus));
  return !(env && env.round) ? cycle : cycle.map(function (v) {
    var r = cloneSpec(v);   // the presets' specs are shared
    r.round = true;
    return r;
  });
}

/**
 * The views the screens show, before the watch's data folds (2.6: the modes follow the
 * screens, layout/domain/screens.js deriveModes): a custom layout compiled with every seat kind on,
 * so its stored rows and graphs all count; a preset as its cycle; and on aplite, which folds
 * a custom layout to a preset, what aplite runs (resolveViewCycle).
 * @param {Object} settings settings state
 * @param {?{platform: string}} [env] platform facts
 * @returns {Array<?Object>} the views (null = a screen with nothing on it, which the watch skips)
 */
function screensCycle(settings, env) {
  var s = settings || {};
  if (s.layoutPreset === 'custom' && !(env && env.platform === 'aplite')) {
    return buildCustomCycle(s, ALL_CAPABLE, env);
  }
  return resolveViewCycle(s, env);
}

/**
 * The status bars the screens show (screensCycle): the Watch bar on a screen the watch stops
 * on that keeps it, and each source's bar wherever a view seats its row. THE one reading of
 * "the bar is on the watch" for the Status bars tab, On demand (on-demand.js barExists) and
 * the modes the screens need (screens.js deriveModes, which has the cycle compiled already:
 * barsIn).
 * @param {Object} settings settings state
 * @param {?{platform: string}} [env] platform facts
 * @returns {{top: boolean, forecast: boolean, radar: boolean, health: boolean, bar4: boolean,
 *     bar5: boolean, bar6: boolean}}
 */
function barsShown(settings, env) {
  return barsIn(screensCycle(settings, env));
}

/**
 * barsShown over a cycle already compiled by screensCycle.
 * @param {Array<?Object>} cycle the views (null = a screen the watch skips)
 * @returns {{top: boolean, forecast: boolean, radar: boolean, health: boolean, bar4: boolean,
 *     bar5: boolean, bar6: boolean}}
 */
function barsIn(cycle) {
  var out = { top: false };
  BAR_OF_SRC.forEach(function (bar) { if (bar) { out[bar] = false; } });
  for (var i = 0; i < cycle.length; i++) {
    var v = cycle[i];
    if (!v) { continue; }
    if (!v.stripOff) { out.top = true; }
    if (barOfSource(v.statusUpper)) { out[barOfSource(v.statusUpper)] = true; }
    if (barOfSource(v.statusLower)) { out[barOfSource(v.statusLower)] = true; }
  }
  return out;
}

/**
 * The graphs a cycle's views show, over every screen the watch stops on (a null view is
 * skipped): the rain radar's, in the top area or the body, and the health graph's, as a
 * health-kind graph top or the graph body. Their bars are barsIn's.
 * @param {Array<?Object>} cycle the views (screensCycle, or the watch's resolveViewCycle)
 * @returns {{radar: boolean, health: boolean}}
 */
function graphsIn(cycle) {
  var out = { radar: false, health: false };
  for (var i = 0; i < cycle.length; i++) {
    var v = cycle[i];
    if (!v) { continue; }
    if (v.top === TOP_RADAR || v.body === BODY_RADAR) { out.radar = true; }
    if ((v.top === TOP_GRAPH && v.topKind === TOP_KIND_HEALTH) || v.body === BODY_GRAPH) { out.health = true; }
  }
  return out;
}

// Single public API object, defined once. As a CommonJS module (watch runtime, tests)
// this is module.exports. When this file is instead concatenated as a plain <script> into
// the config-UI webview (see scripts/build-config-page.js, which has no `module`),
// page/layout/preview-watch.js reads this same VIEW_CYCLE object from the shared top-level scope
// rather than require()-ing it — one export list, no hand-copied duplicate to drift.
var VIEW_CYCLE = {
  TIER_OFF: TIER_OFF, TIER_NONE: TIER_NONE, TIER_COMPACT: TIER_COMPACT, TIER_FULL: TIER_FULL,
  TOP_EMPTY: TOP_EMPTY, TOP_CAL: TOP_CAL, TOP_RADAR: TOP_RADAR, TOP_GRAPH: TOP_GRAPH,
  TOP_KIND_FORECAST: TOP_KIND_FORECAST, TOP_KIND_HEALTH: TOP_KIND_HEALTH,
  BODY_FC: BODY_FC, BODY_GRAPH: BODY_GRAPH, BODY_RADAR: BODY_RADAR, BODY_NONE: BODY_NONE,
  SIZE_DEFAULT: SIZE_DEFAULT, SIZE_2: SIZE_2, SIZE_3: SIZE_3, SIZE_4: SIZE_4, SIZE_FILL: SIZE_FILL,
  SIZE_CODE: SIZE_CODE, TOP_SIZE_NAME: TOP_SIZE_NAME, BODY_SIZE_NAME: BODY_SIZE_NAME,
  GRAPH_STYLE_CODE: GRAPH_STYLE_CODE, GRAPH_STYLES: GRAPH_STYLES, GRAPH_TEMPLATES: GRAPH_TEMPLATES,
  GRAPH_STYLE_SLOTS: GRAPH_STYLE_SLOTS, styleCode: styleCode,
  GRAPH_LENGTH_KEY: GRAPH_LENGTH_KEY, GRAPH_LENGTHS: GRAPH_LENGTHS, hasForecastGraph: hasForecastGraph,
  GRAPH_DISPLAY: GRAPH_DISPLAY, graphDisplayOf: graphDisplayOf,
  DAILY_WIRE: DAILY_WIRE, DAILY_JOIN_NONE: DAILY_JOIN_NONE, DAILY_JOIN_OVER: DAILY_JOIN_OVER,
  DAILY_JOIN_UNDER: DAILY_JOIN_UNDER, DAILY_LOOK_DAYS: DAILY_LOOK_DAYS, DAILY_LOOK_ICONS: DAILY_LOOK_ICONS,
  DAILY_LOOK_SMALL: DAILY_LOOK_SMALL, DAILY_LOOK_STACKED: DAILY_LOOK_STACKED,
  DAILY_LOOK_NO_WD: DAILY_LOOK_NO_WD, DAILY_LOOK_BESIDE: DAILY_LOOK_BESIDE, DAILY_LOOK_BOLD: DAILY_LOOK_BOLD,
  DAILY_LOOK_DEFAULT: DAILY_LOOK_DEFAULT, DAILY_PX: DAILY_PX,
  dailySummaryH: dailySummaryH, dailyLook: dailyLook, DAILY_KEYS: DAILY_KEYS,
  DAILY_OLD_PLACES: DAILY_OLD_PLACES, BOLD_VALUES_KEY: BOLD_VALUES_KEY, dailyLookOf: dailyLookOf,
  dailyIconsOf: dailyIconsOf, dailyBoldOf: dailyBoldOf, dailyStackOf: dailyStackOf,
  dailySeq: dailySeq, walkOf: walkOf,
  bandsShown: bandsShown, placeDaily: placeDaily, dailyPlace: dailyPlace, dailyJoin: dailyJoin,
  storedDailyPlace: storedDailyPlace,
  ALIGN_CLOCK: ALIGN_CLOCK, ALIGN_TOP: ALIGN_TOP, ALIGN_CENTER: ALIGN_CENTER,
  ALIGN_BOTTOM: ALIGN_BOTTOM, ALIGN_CODE: ALIGN_CODE,
  STATUS_SRC_NONE: STATUS_SRC_NONE, STATUS_SRC_FORECAST: STATUS_SRC_FORECAST,
  STATUS_SRC_RADAR: STATUS_SRC_RADAR, STATUS_SRC_HEALTH: STATUS_SRC_HEALTH,
  STATUS_SRC_BAR4: STATUS_SRC_BAR4, STATUS_SRC_BAR5: STATUS_SRC_BAR5, STATUS_SRC_BAR6: STATUS_SRC_BAR6,
  EXT_UPPER_BAR_HI: EXT_UPPER_BAR_HI, EXT_LOWER_BAR_HI: EXT_LOWER_BAR_HI,
  EXTRA_BARS: EXTRA_BARS, extraBar: extraBar, barMade: barMade, extraBarOn: extraBarOn,
  rowSource: rowSource, barOfSource: barOfSource,
  spec: spec, cloneSpec: cloneSpec, packSpec: packSpec, unpackSpec: unpackSpec,
  packExt: packExt, packWire: packWire, unpackWire: unpackWire, hasFill: hasFill,
  FAMILY_ROUND: FAMILY_ROUND, familyOf: familyOf, roundStack: roundStack,
  stackFits: stackFits, stackNeed: stackNeed, stackSeats: stackSeats, resolveForFit: resolveForFit, FIT_PX: FIT_PX,
  extFields: extFields, sizeRows: sizeRows, topShape: topShape, rowTier: rowTier, rowSeat: rowSeat,
  swapUpperToLower: swapUpperToLower, demoteRadarBody: demoteRadarBody,
  STACK_ORDERS: STACK_ORDERS, ROUND_ORDER: ROUND_ORDER, orderCode: orderCode, orderName: orderName,
  isStacked: isStacked,
  RADAR_CHART_MODES: RADAR_CHART_MODES, RADAR_ROW_MODES: RADAR_ROW_MODES,
  HEALTH_ROW_MODES: HEALTH_ROW_MODES, HEALTH_BODY_MODES: HEALTH_BODY_MODES,
  capabilities: capabilities,
  buildCustomCycle: buildCustomCycle, specToKeys: specToKeys,
  buildViewCycle: buildViewCycle, resolvePresetKey: resolvePresetKey, presetKeyFor: presetKeyFor,
  resolveViewCycle: resolveViewCycle, screensCycle: screensCycle, barsShown: barsShown, barsIn: barsIn,
  graphsIn: graphsIn
};
if (typeof module !== 'undefined' && module.exports) {
  module.exports = VIEW_CYCLE;
}
