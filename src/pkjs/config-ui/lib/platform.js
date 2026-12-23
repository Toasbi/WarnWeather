// src/pkjs/config-ui/lib/platform.js — ES5. Pebble platform facts (the only platform->color/health SoT).
// One function scope: the settings page loads this file as a plain script (below), so its names
// stay out of the page's globals, and the page's minifier may shorten them.
(function () {
  var BW_PLATFORMS = { aplite: true, diorite: true, flint: true };
  // THE EMERY CLASS: the watches wscript builds with PBL_PLATFORM_EMERY defined, so they share its
  // type sizes, its buffers, its 1536 B inbox and every feature the C puts behind that macro. They
  // are emery (Pebble Time 2) and gabbro (Pebble Round 2), which has the same memory and a colour
  // screen of the same ~200 ppi, only round (ROUND_PLATFORMS). A comment below that says "the emery
  // class" means these two; one that says "emery only" means the Pebble Time 2 alone.
  var EMERY_CLASS = { emery: true, gabbro: true };
  // Platforms with a round screen: gabbro (Pebble Round 2). Its views stack their bands in an order
  // of their own, the graph in the middle (docs/adr/0019-a-round-screen-seats-the-graph-in-the-middle.md,
  // src/pkjs/layout/domain/round-screen.js). Keep in lockstep with the C `#if defined(PBL_ROUND)`
  // guards. chalk (Pebble Time Round) is round too, but is not built.
  var ROUND_PLATFORMS = { gabbro: true };
  // Platforms whose watch firmware lacks PBL_HEALTH (no health sensors). aplite
  // (Pebble Classic/Steel) is the only one; the watch compiles the health view
  // out there, so its config toggle must be hidden too. Keep in lockstep with the
  // C `#if defined(PBL_HEALTH)` guards.
  var NO_HEALTH_PLATFORMS = { aplite: true };
  // Platforms where the watch compiles the rain-radar view out (no WW_RAIN_RADAR):
  // aplite (Pebble Classic/Steel), whose 24 KB budget can't afford it — the radar
  // layer starved the boot heap. Its whole settings tab is hidden there. Keep in
  // lockstep with the C `#if defined(WW_RAIN_RADAR)` guards (wscript defines the
  // macro for every platform except aplite).
  var NO_RADAR_PLATFORMS = { aplite: true };
  // Platforms where the watch compiles the theme light polarity out (no
  // WW_THEME_POLARITY): aplite (Pebble Classic/Steel), whose image outgrew the
  // ~22 KB launch ceiling — theme_is_light() is pinned false there, so a light /
  // B&W-Inverted pick would be a silent no-op. The theme item is hidden entirely
  // (aplite renders the classic white-on-black only). diorite/flint keep both
  // polarities. Keep in lockstep with the C `#if defined(WW_THEME_POLARITY)`
  // guard in theme.h (wscript defines the macro for every platform except aplite).
  var NO_THEME_POLARITY_PLATFORMS = { aplite: true };
  // Platforms where the watch compiles status-slot threshold highlighting out (no
  // WW_THRESHOLD_HIGHLIGHT): aplite (Pebble Classic/Steel). Its status rows are
  // painted by the frozen lean twin layers/status_row_aplite.c, which cannot draw a
  // warn look or a danger fill, and the image had no room for the feature (21800 B
  // launch guard). The whole threshold card is hidden there, so aplite is never
  // offered thresholds that would silently do nothing. Keep in lockstep with the C
  // `#if defined(WW_THRESHOLD_HIGHLIGHT)` guards (wscript defines the macro for every
  // platform except aplite).
  var NO_THRESHOLD_PLATFORMS = { aplite: true };
  // Platforms where the watch compiles the per-line marker styles AND the third
  // selectable metric line out (no WW_LINE_STYLE — one flag, one feature set:
  // the fourth graph line's default rendering IS the x marker the style dispatch
  // draws, so the halves cannot ship separately): aplite (Pebble Classic/Steel),
  // the frozen-lean fork with no image headroom for either half. The
  // Third-metric picker, every line-style picker and the fourth-line
  // graph-scale contexts are hidden there. Keep in lockstep with the C
  // `#if defined(WW_LINE_STYLE)` guards (wscript defines the macro for every
  // platform except aplite).
  var NO_LINE_STYLE_PLATFORMS = { aplite: true };
  // Platforms whose graph lines (the forecast's, and the health graph's heart rate) turn their
  // vertices sharp, in straight segments, without the rounded corners (no WW_LINE_CURVE): aplite
  // (Pebble Classic/Steel), the frozen-lean fork, and basalt (Pebble Time; chalk, Pebble Time
  // Round, were it built), whose image has no room for the corners' code under its 64 KB ceiling
  // (the owner's call). The settings page's pictures of their graphs draw straight segments too.
  // Keep in lockstep with the wscript condition that defines WW_LINE_CURVE.
  var NO_ROUNDED_CORNER_PLATFORMS = { aplite: true, basalt: true, chalk: true };
  // Platforms whose hardware includes a heart-rate sensor: emery (Pebble Time 2)
  // and diorite (Pebble 2 — the non-SE model). The config UI can't tell a Pebble 2
  // from a Pebble 2 SE (both report 'diorite'), so diorite is treated as HR-capable;
  // a Pebble 2 SE renders the HR slot as "--". The Pebble Round 2 has no such sensor. Unknown
  // platforms are treated as non-HR (conservative — don't offer a permanently-empty slot on an
  // unknown watch).
  var HR_PLATFORMS = { emery: true, diorite: true };
  // Platforms whose hardware carries an RGB backlight LED the watch can tint with
  // light_set_color_rgb888(): emery (Pebble Time 2) only. PebbleOS builds the colour
  // backlight driver (CONFIG_BACKLIGHT_AW2016) for the obelix board alone, and obelix
  // is the emery platform; every other board drives a white-only backlight, where the
  // call is a documented no-op. So a tint control elsewhere would promise a colour the
  // LED can never show — including on basalt, which has a colour SCREEN but a
  // white backlight (this is NOT the `color` fact). Unknown platforms are treated as
  // white-backlight (conservative — don't offer an LED feature on an unknown watch).
  var COLOR_BACKLIGHT_PLATFORMS = { emery: true };
  // Platforms where the watch compiles On demand out (no WW_ON_DEMAND): aplite
  // (Pebble Classic/Steel), the frozen-lean fork, which keeps its fixed quiet-time /
  // Bluetooth indicators and the low-battery takeover instead. The Alerts tab, rows,
  // card and sheets are hidden there. Keep in lockstep with the C
  // `#if defined(WW_ON_DEMAND)` guards (wscript defines the macro for every platform
  // except aplite).
  var NO_ON_DEMAND_PLATFORMS = { aplite: true };
  // Platforms whose firmware reports the battery charge in 5 % steps: emery (Pebble
  // Time 2). Every other watch reports 10 % steps, where an "at or below 15 %" warn level
  // would act like 10, so the On demand Battery item's warn level steps by 5 on emery and
  // by 10 elsewhere (src/pkjs/status-bars/domain/on-demand.js batteryLevel rounds a stored 5/15/25 up there).
  // Unknown platforms read the 10 % steps (conservative, the colorBacklight precedent: a wrong
  // guess then fires at most one 5 % step early on an emery, never late elsewhere), and so does
  // gabbro until its firmware's steps are known.
  var FINE_BATTERY_PLATFORMS = { emery: true };
  // Platforms whose forecast graph offers a 12 h / 24 h / long time span (Graphs > Forecast > a
  // graph > Other > Forecast length): the emery class. Keep in lockstep with the C
  // `#if defined(PBL_PLATFORM_EMERY)` arm of src/c/appendix/forecast_span.h, which sizes the
  // watch's forecast buffers for 68 hours there and 24 everywhere else. Every other watch is
  // sent 24 hours whatever is stored: their 640 / 536 B AppMessage inboxes would drop the long
  // span's 68-hour bundle (test/repo/inbox-size.test.js). Unknown platforms get 24 h (fail closed,
  // the colorBacklight precedent: never send more hours to a watch that may drop the message).
  var FORECAST_SPAN_PLATFORMS = EMERY_CLASS;
  // Platforms whose screens each draw their own graph style (Graphs > Forecast > Your graphs;
  // src/pkjs/forecast-graphs/domain/graph-styles.js): the emery class. Keep in lockstep with the C
  // `#if defined(PBL_PLATFORM_EMERY)` arms that read the style records (src/c/appendix/
  // graph_style.h). Every other watch keeps one graph look and is never sent a record. Unknown
  // platforms have one style (fail closed, as FORECAST_SPAN_PLATFORMS: the records would cost
  // an aplite's 536 B inbox bytes it does not have).
  var GRAPH_STYLE_PLATFORMS = EMERY_CLASS;
  // Platforms with bars 4 to 6, three status bars beside the first three (Status bars > New status bar;
  // src/pkjs/layout/domain/view-cycle.js EXTRA_BARS): the emery class. Keep in lockstep with the C
  // `#if defined(PBL_PLATFORM_EMERY)` arms of src/c/appendix/status_line.h and
  // src/c/layers/status_bar.h, which give the watch the three more lines and layers. Every
  // other watch keeps three and is never sent their lines. Unknown platforms have three (fail
  // closed, as GRAPH_STYLE_PLATFORMS: the lines would cost inbox bytes a 640 B inbox lacks).
  var EXTRA_BARS_PLATFORMS = EMERY_CLASS;
  // Platforms that show countdown alerts (docs/adr/0010-countdown-alerts-show-by-the-watch-clock.md):
  // the emery class for now, and diorite and flint once the feature fits under their
  // image ceilings (the ADR's amendment). Keep in lockstep with the C `#if defined(WW_COUNTDOWNS)`
  // guards (wscript defines the macro for these platforms; test/alerts/domain/countdown-wire.test.js).
  // Every other watch compiles none of it and is never sent an entry. Unknown platforms show none
  // (fail closed, as EXTRA_BARS_PLATFORMS: a watch without the feature would store the entries for
  // nothing).
  var COUNTDOWN_PLATFORMS = EMERY_CLASS;
  // Platforms whose big alerts answer a flick (docs/adr/0012-big-alerts-answer-a-flick.md: After a
  // flick, Keep or Icon, and two flicks in a row dismiss the alert): the emery class.
  // Keep in lockstep with the C `#if defined(WW_ALERT_FLICK)` guards (wscript defines the macro for
  // these platforms; test/page/alerts/alert-flick-page.test.js). Every other watch compiles none of
  // it, and the bits it reads ride wire bytes it reads anyway, so the page only hides the rows there.
  // Unknown platforms have none (fail closed, as COUNTDOWN_PLATFORMS).
  var ALERT_FLICK_PLATFORMS = EMERY_CLASS;
  // Platforms that offer the Today's high and low status slot (status-line-catalog.js 'highLow'): the
  // emery class. The watch draws a triangle up before the high and one down before the low,
  // and only it has the image room for that drawing (the owner: no setting on a watch that can't
  // draw it in full). Keep in lockstep with the C `#if defined(WW_HIGH_LOW)` guards (wscript defines
  // the macro for these platforms; test/status-bars/domain/status-line-catalog.test.js). Every other
  // watch compiles none of it, and its slot lists leave the slot out. Unknown platforms have none
  // (fail closed, as COUNTDOWN_PLATFORMS: a watch without the drawing would draw no triangles).
  var HIGH_LOW_PLATFORMS = EMERY_CLASS;
  // Platforms whose status slots draw an Icon pick (the Icon row of a slot's dialog,
  // src/pkjs/status-bars/domain/slot-icons.js): every watch but aplite, whose frozen lean status row
  // draws each slot's own icon and whose line walk refuses a pick. Keep in lockstep with the C
  // `#if defined(WW_SLOT_ICONS)` guards (wscript defines the macro for these platforms;
  // test/status-bars/domain/slot-icons.test.js). Every other watch is sent no pick, and its dialogs
  // show no Icon row. Unknown platforms draw none (fail closed, as HIGH_LOW_PLATFORMS: a watch whose
  // walk refuses the pick would drop the whole bar).
  var SLOT_ICON_PLATFORMS = { basalt: true, diorite: true, emery: true, flint: true, gabbro: true };
  /**
   * Whether a Pebble platform is built as an emery (THE EMERY CLASS above): its type sizes, its
   * buffers and its features. Unknown platforms are not.
   * @param {string} platform Platform name (e.g. 'emery', 'gabbro').
   * @returns {boolean} True for the Pebble Time 2 and the Pebble Round 2.
   */
  function isEmeryClass(platform) { return Boolean(EMERY_CLASS[platform]); }
  /**
   * Whether a Pebble platform has a round screen. Unknown platforms are treated as rectangular.
   * @param {string} platform Platform name (e.g. 'gabbro', 'emery').
   * @returns {boolean} True for the Pebble Round 2.
   */
  function isRoundPlatform(platform) { return Boolean(ROUND_PLATFORMS[platform]); }
  /**
   * Whether a Pebble platform has a color display (false for the B/W platforms).
   * @param {string} platform Platform name (e.g. 'basalt', 'aplite').
   * @returns {boolean} True if the platform is color.
   */
  function isColorPlatform(platform) { return !BW_PLATFORMS[platform]; }
  /**
   * Whether a Pebble platform has health sensors (PBL_HEALTH). Unknown platforms
   * are treated as health-capable so a missing watchInfo never hides a real feature.
   * @param {string} platform Platform name (e.g. 'basalt', 'aplite').
   * @returns {boolean} True if the platform supports the health view.
   */
  function isHealthPlatform(platform) { return !NO_HEALTH_PLATFORMS[platform]; }
  /**
   * Whether a Pebble platform ships the rain-radar view (WW_RAIN_RADAR). Unknown
   * platforms are treated as radar-capable so a missing watchInfo never hides a
   * real feature.
   * @param {string} platform Platform name (e.g. 'basalt', 'aplite').
   * @returns {boolean} True if the platform supports the radar view.
   */
  function isRadarPlatform(platform) { return !NO_RADAR_PLATFORMS[platform]; }
  /**
   * Whether a Pebble platform ships the theme light polarity (WW_THEME_POLARITY).
   * Unknown platforms are treated as capable so a missing watchInfo never hides
   * a real feature.
   * @param {string} platform Platform name (e.g. 'basalt', 'aplite').
   * @returns {boolean} True if the platform supports the light / B&W-Inverted theme.
   */
  function isThemePolarityPlatform(platform) { return !NO_THEME_POLARITY_PLATFORMS[platform]; }
  /**
   * Whether a Pebble platform renders status-slot threshold highlighting
   * (WW_THRESHOLD_HIGHLIGHT). Unknown platforms are treated as capable so a missing
   * watchInfo never hides a real feature.
   * @param {string} platform Platform name (e.g. 'basalt', 'aplite').
   * @returns {boolean} True if the platform can draw the warn look / danger fill.
   */
  function isThresholdPlatform(platform) { return !NO_THRESHOLD_PLATFORMS[platform]; }
  /**
   * Whether a Pebble platform ships the per-line marker styles and the third
   * selectable metric line (WW_LINE_STYLE). Unknown platforms are treated as
   * capable so a missing watchInfo never hides a real feature.
   * @param {string} platform Platform name (e.g. 'basalt', 'aplite').
   * @returns {boolean} True if the platform draws the third metric line and selectable styles.
   */
  function isLineStylePlatform(platform) { return !NO_LINE_STYLE_PLATFORMS[platform]; }
  /**
   * Whether a Pebble platform draws its graph lines (the forecast's, and the health graph's
   * heart rate) with rounded corners (WW_LINE_CURVE). Unknown platforms are treated as
   * capable, as wscript builds every platform it doesn't name with the corners.
   * @param {string} platform Platform name (e.g. 'emery', 'basalt').
   * @returns {boolean} True if the platform rounds its graph lines' corners.
   */
  function isRoundedCornerPlatform(platform) { return !NO_ROUNDED_CORNER_PLATFORMS[platform]; }
  /**
   * Whether a Pebble platform includes a heart-rate sensor (emery / diorite).
   * Unknown platforms are treated as non-HR (conservative — avoids offering a
   * permanently-"--" slot on an unrecognized watch).
   * @param {string} platform Platform name (e.g. 'emery', 'basalt').
   * @returns {boolean} True if the platform can report heart rate.
   */
  function isHrPlatform(platform) { return Boolean(HR_PLATFORMS[platform]); }
  /**
   * Whether a Pebble platform can tint its backlight LED (emery only). Unknown
   * platforms are treated as white-backlight (conservative — avoids offering a
   * tint that light_set_color_rgb888() would silently ignore on an unrecognized watch).
   * @param {string} platform Platform name (e.g. 'emery', 'basalt').
   * @returns {boolean} True if the platform has an RGB backlight LED.
   */
  function isColorBacklightPlatform(platform) { return Boolean(COLOR_BACKLIGHT_PLATFORMS[platform]); }
  /**
   * Whether a Pebble platform draws On demand items (WW_ON_DEMAND). Unknown platforms
   * are treated as capable so a missing watchInfo never hides a real feature.
   * @param {string} platform Platform name (e.g. 'basalt', 'aplite').
   * @returns {boolean} True if the platform draws On demand items at the status bars' edges.
   */
  function isOnDemandPlatform(platform) { return !NO_ON_DEMAND_PLATFORMS[platform]; }
  /**
   * Whether a Pebble platform reports its battery charge in 5 % steps (emery only).
   * Unknown platforms are treated as reporting 10 % steps.
   * @param {string} platform Platform name (e.g. 'emery', 'basalt').
   * @returns {boolean} True if the battery warn level may step by 5 %.
   */
  function isFineBatteryPlatform(platform) { return Boolean(FINE_BATTERY_PLATFORMS[platform]); }
  /**
   * Whether a Pebble platform's forecast graph offers the 12 h / 24 h / long time span (the emery class).
   * Unknown platforms are treated as drawing 24 h only.
   * @param {string} platform Platform name (e.g. 'emery', 'basalt').
   * @returns {boolean} True if the platform may be sent 14, 26 or 68 forecast hours.
   */
  function isForecastSpanPlatform(platform) { return Boolean(FORECAST_SPAN_PLATFORMS[platform]); }
  /**
   * Whether each screen of a Pebble platform draws its own graph style (the emery class). Unknown
   * platforms are treated as drawing one.
   * @param {string} platform Platform name (e.g. 'emery', 'basalt').
   * @returns {boolean} True if the platform may be sent graph style records.
   */
  function isGraphStylePlatform(platform) { return Boolean(GRAPH_STYLE_PLATFORMS[platform]); }
  /**
   * Whether a Pebble platform has bars 4 to 6 (the emery class). Unknown platforms are treated as
   * having three bars.
   * @param {string} platform Platform name (e.g. 'emery', 'basalt').
   * @returns {boolean} True if the platform may be sent bars 4 to 6's lines and cells.
   */
  function isExtraBarsPlatform(platform) { return Boolean(EXTRA_BARS_PLATFORMS[platform]); }
  /**
   * Whether a Pebble platform shows countdown alerts (the emery class for now). Unknown platforms are
   * treated as showing none.
   * @param {string} platform Platform name (e.g. 'emery', 'basalt').
   * @returns {boolean} True if the platform may be sent countdown entries.
   */
  function isCountdownPlatform(platform) { return Boolean(COUNTDOWN_PLATFORMS[platform]); }
  /**
   * Whether a Pebble platform's big alerts answer a flick (the emery class). Unknown platforms are
   * treated as having none.
   * @param {string} platform Platform name (e.g. 'emery', 'basalt').
   * @returns {boolean} True if the page offers After a flick for that watch.
   */
  function isAlertFlickPlatform(platform) { return Boolean(ALERT_FLICK_PLATFORMS[platform]); }
  /**
   * Whether a Pebble platform offers the Today's high and low slot (the emery class). Unknown platforms
   * are treated as offering none.
   * @param {string} platform Platform name (e.g. 'emery', 'basalt').
   * @returns {boolean} True if the watch draws the high and low's triangles.
   */
  function isHighLowPlatform(platform) { return Boolean(HIGH_LOW_PLATFORMS[platform]); }
  /**
   * Whether a Pebble platform's status slots draw an Icon pick (every watch but aplite). Unknown
   * platforms are treated as drawing none.
   * @param {string} platform Platform name (e.g. 'emery', 'aplite').
   * @returns {boolean} True if the platform may be sent a slot's Icon pick.
   */
  function isSlotIconPlatform(platform) { return Boolean(SLOT_ICON_PLATFORMS[platform]); }
  /**
   * Derive the config-UI environment facts from a Pebble watchInfo object.
   * @param {Object} watchInfo Pebble watchInfo; its .platform names the model.
   * @returns {{color: boolean, platform: string, health: boolean, radar: boolean, themePolarity: boolean, hr: boolean, thresholds: boolean, colorBacklight: boolean, lineStyles: boolean, roundedCorners: boolean, onDemand: boolean, fineBattery: boolean, forecastSpan: boolean, graphStyles: boolean, extraBars: boolean, countdowns: boolean, alertFlick: boolean, highLow: boolean, slotIcons: boolean, round: boolean}} Env: color display, platform name, health support, radar support, theme light-polarity support, heart-rate sensor support, threshold-highlight support, RGB-backlight-LED support, third-metric-line + per-line-style support, the graph lines' rounded corners, On demand support, 5 % battery-charge steps, the 12 h / 24 h / long forecast span, a graph style per screen, bars 4 to 6, countdown alerts, big alerts that answer a flick, the Today's high and low slot, the status slots' Icon picks, and a round screen.
   */
  function computeEnv(watchInfo) {
    var p = watchInfo && watchInfo.platform ? watchInfo.platform : '';
    return { color: isColorPlatform(p), platform: p, health: isHealthPlatform(p), radar: isRadarPlatform(p), themePolarity: isThemePolarityPlatform(p), hr: isHrPlatform(p), thresholds: isThresholdPlatform(p), colorBacklight: isColorBacklightPlatform(p), lineStyles: isLineStylePlatform(p), roundedCorners: isRoundedCornerPlatform(p), onDemand: isOnDemandPlatform(p), fineBattery: isFineBatteryPlatform(p), forecastSpan: isForecastSpanPlatform(p), graphStyles: isGraphStylePlatform(p), extraBars: isExtraBarsPlatform(p), countdowns: isCountdownPlatform(p), alertFlick: isAlertFlickPlatform(p), highLow: isHighLowPlatform(p), slotIcons: isSlotIconPlatform(p), round: isRoundPlatform(p) };
  }
  var PLATFORM_API = { isEmeryClass: isEmeryClass, isRoundPlatform: isRoundPlatform, isColorPlatform: isColorPlatform, isHealthPlatform: isHealthPlatform, isRadarPlatform: isRadarPlatform, isThemePolarityPlatform: isThemePolarityPlatform, isHrPlatform: isHrPlatform, isThresholdPlatform: isThresholdPlatform, isColorBacklightPlatform: isColorBacklightPlatform, isLineStylePlatform: isLineStylePlatform, isRoundedCornerPlatform: isRoundedCornerPlatform, isOnDemandPlatform: isOnDemandPlatform, isFineBatteryPlatform: isFineBatteryPlatform, isForecastSpanPlatform: isForecastSpanPlatform, isGraphStylePlatform: isGraphStylePlatform, isExtraBarsPlatform: isExtraBarsPlatform, isCountdownPlatform: isCountdownPlatform, isAlertFlickPlatform: isAlertFlickPlatform, isHighLowPlatform: isHighLowPlatform, isSlotIconPlatform: isSlotIconPlatform, computeEnv: computeEnv };
  // PKJS and the tests require it. The settings page loads it too, as a plain script
  // (scripts/build-config-page.js APP_FILES), for the env of the watch a preset was saved on
  // (page/settings/saved-presets-look.js reads PConf.platform), where there is no module.
  if (typeof module !== 'undefined' && module.exports) { module.exports = PLATFORM_API; }
  if (typeof PConf !== 'undefined') { PConf.platform = PLATFORM_API; }
})();
