// The telemetry-ingest function: the phone's per-fetch telemetry, posted in batches (app
// >= 1.16). index.ts only wires the environment in; everything testable lives here,
// including the settings .strip() schema the watch-side snapshot is in lockstep with.
//
// Privacy: the API gateway logs the full URL of every request the function makes to
// PostgREST, so the account-token hash never rides a URL or a query filter. The hourly rate
// check is an RPC (supabase/schemas/telemetry.sql: POST /rest/v1/rpc/<fn>, arguments in the
// body), and the insert carries both hashes in its row bodies. Both queries live in
// supabase-store.ts, which the handler takes as a dependency; logs go through log.ts only.
//
// The answers the phone acts on (it reads only the status): 202 for an accepted batch, a
// 4xx for a request to drop, 429 or 500 for one to retry. The single-event shape the apps
// before 1.16 post is no longer accepted: it gets 400 invalid_payload, which those apps drop
// like any 4xx. 500 {error: 'internal_error'} answers a deploy missing its secrets, or
// anything thrown.
import { z } from "zod";
import { logEvent } from "./log.ts";

// The settings header's own bound: the ingest copies the header into every row a batch writes.
// 4096 until Daily summary's fields (ADR 0015): deploy this before the app that sends them, or
// the heaviest headers get a 413 that the phone never retries.
const MAX_SETTINGS_BYTES = 4608;
// The phone queues slim per-fetch records and posts them as ONE request every ~12 h
// instead of one invocation per fetch — the cap covers 50 worst-case events (512 B
// errors) plus the shared settings header.
const MAX_BATCH_BODY_BYTES = 65536;
const MAX_BATCH_EVENTS = 50;
// How far back a batched event's client timestamp may claim to be: the phone
// drops events older than this before sending, so anything older here is clock
// skew or forgery — clamped, not rejected, like every other soft field.
const MAX_BATCH_EVENT_AGE_MS = 72 * 60 * 60 * 1000;
const MAX_EVENTS_PER_HOUR = 60;
const HOUR_MS = 60 * 60 * 1000;
// The duration_ms column is int4 (supabase/schemas/telemetry.sql).
const INT4_MAX = 2147483647;

const providerSchema = z.enum([
  "wunderground",
  "openweathermap",
  "mock",
  "dwd",
  "openmeteo",
  "metno",
  "yandex",
  "tomorrowio",
]);
const locationModeSchema = z.enum(["gps", "manual_coordinates", "manual_address"]);

const firmwareSchema = z.object({
  major: z.number().int().nonnegative().optional(),
  minor: z.number().int().nonnegative().optional(),
  patch: z.number().int().nonnegative().optional(),
  suffix: z.string().optional(),
}).strip();

const watchInfoSchema = z.object({
  platform: z.string().nullable().optional(),
  model: z.string().nullable().optional(),
  language: z.string().nullable().optional(),
  firmware: firmwareSchema.optional(),
}).strip();

const settingsSchema = z
  .object({
    temperatureUnits: z.string().optional(),
    tempSlotDisplay: z.string().optional(),
    // The Units tab's feels-like formula ('provider' | 'steadman'), lockstep with
    // buildSettingsSnapshot in src/pkjs/telemetry/application/telemetry-settings.js. z.string() like windUnits
    // so an unexpected value never fails the whole payload.
    feelsFormula: z.string().optional(),
    // The UV, wind and gust slots' day-max display mode, lockstep with
    // buildSettingsSnapshot (their pair presentation is not reported).
    uvSlotDisplay: z.string().optional(),
    windSlotDisplay: z.string().optional(),
    gustSlotDisplay: z.string().optional(),
    dateSlotMonthFormat: z.string().optional(),
    dateSlotFullFormat: z.string().optional(),
    aqiScale: z.enum(['european', 'us']).optional(),
    aqiSource: z.enum(['waqi', 'auto', 'openmeteo']).optional(),
    // The reading picks (Setup › Data sources), 'reading:provider' pairs
    // ('uv:openmeteo,wind:dwd'), lockstep with buildSettingsSnapshot.
    weatherSources: z.string().optional(),
    // Open-Meteo's weather model while it is the Provider (an open-meteo-models.js id),
    // lockstep with buildSettingsSnapshot; absent with any other Provider.
    openMeteoModel: z.string().optional(),
    windUnits: z.string().optional(),
    distanceUnits: z.string().optional(),
    gustSlotDirection: z.boolean().optional(),
    windSlotUnit: z.boolean().optional(),
    gustSlotUnit: z.boolean().optional(),
    tempSlotUnit: z.boolean().optional(),
    // Lockstep with buildSettingsSnapshot in src/pkjs/telemetry/application/telemetry-settings.js (a field
    // missing here is stripped and silently lost). z.string(), not z.enum: an old or migrated
    // blob can hold a bold mode this build's picker no longer offers, and a stricter
    // type would reject the whole event over one cosmetic setting.
    // The phone battery slot's Bold and the weather condition slot's (kind 20): only the apps
    // before 3.5.0 send them. The Bold values switch took their place (statusBoldAll below), and the
    // ingest keeps them so those apps' rows still carry them.
    threshPhoneBatteryBoldMode: z.string().optional(),
    threshConditionBoldMode: z.string().optional(),
    // Bold values (3.5.0): every value the status bars and the alerts print shows in bold, and
    // the forecast graph's high and low, or only a value at its warn or danger level. Absent on
    // aplite. DEPLOY-ORDERING: ship this function before the app release that sends it, or the
    // strip step drops it silently.
    statusBoldAll: z.boolean().optional(),
    // Day / night shading. On emery each screen's since docs/adr/0017 (graphDisplay0..2 below), so
    // the apps from then on send it from every other watch only.
    dayNightShading: z.boolean().optional(),
    healthMode: z.enum(['off', 'status', 'all', 'slot']).optional(),
    fetchIntervalMin: z.number().int().positive().optional(),
    rainCountdownHorizon: z.number().int().min(0).optional(),
    // The weather alerts (src/pkjs/telemetry/application/telemetry-settings.js): the metric alerts, two letters
    // each in the On demand order (gust, uv, aqi, pollen, wind) — the look, o not placed on
    // any status bar / i icon / v icon + value, upper case while the alert looks ahead
    // to tomorrow; then the tomorrow mark in effect, r » / g > / p + / s * / n none,
    // '-' while not placed or today only (e.g. 'IrIrIro-Ir', an untouched install); and
    // the rain look, resolved as the watch draws it ('text' when unset). z.string(), not
    // z.enum: a future alert kind or look must not 400 the batch.
    alerts: z.string().optional(),
    rainAlertDisplay: z.string().optional(),
    // The warn look per paired threshold kind, one letter each in wire order (aqi,
    // pollen, wind, gust, steps, sleep, distance, uv): n none / o outline / f fill,
    // resolved with the platform default, e.g. 'ffffooof'.
    warnLooks: z.string().optional(),
    // The battery saver's night window — its own pair, present only while the saver
    // is on, so a row's `settings_json ? 'sleepStartHour'` reads "battery saver on".
    sleepStartHour: z.number().int().min(0).max(23).optional(),
    sleepEndHour: z.number().int().min(0).max(23).optional(),
    // Dim backlight (emery only — the watch-side snapshot omits the whole group on a
    // watch without the LED). backlightDimColor is the stored 'r,g,b' channel triple,
    // not a '#RRGGBB' screen colour, so z.string() per threshPhoneBatteryBoldMode's
    // rule above. DEPLOY-ORDERING: ship this function before the app release that
    // sends these, or the strip step drops them silently.
    backlightDim: z.boolean().optional(),
    backlightDimStartHour: z.number().int().min(0).max(23).optional(),
    backlightDimEndHour: z.number().int().min(0).max(23).optional(),
    backlightDimColor: z.string().optional(),
    // The automatic day/night theme switch. z.string() for the theme id and
    // mode (threshPhoneBatteryBoldMode's rule: an old blob may hold a value a
    // newer picker no longer offers, and one cosmetic field must not reject
    // the whole event). DEPLOY-ORDERING: ship this function before the app
    // release that sends these, or the strip step drops them silently.
    themeAuto: z.boolean().optional(),
    themeNight: z.string().optional(),
    themeAutoMode: z.string().optional(),
    themeAutoStartHour: z.number().int().min(0).max(23).optional(),
    themeAutoEndHour: z.number().int().min(0).max(23).optional(),
    axisTimeFormat: z.string().optional(),
    timeFont: z.string().optional(),
    timeLeadingZero: z.boolean().optional(),
    timeShowAmPm: z.boolean().optional(),
    weekStartDay: z.string().optional(),
    firstWeek: z.string().optional(),
    // aplite only (the watch-side snapshot sends them nowhere else): its quiet-time icon and
    // low-battery-only toggles, which every other watch replaced with On demand below.
    showQt: z.boolean().optional(),
    batteryLowOnly: z.boolean().optional(),
    // On demand (src/pkjs/status-bars/domain/on-demand.js telemetryCode): 40 letters, the ten items of
    // each bar (top, forecast, radar, health) in the On demand order (battery, bt, qt,
    // snooze, rain, gust, uv, aqi, pollen, wind) — L/R ticked on a side of a bar that shows,
    // l/r ticked on a hidden bar, '-' not ticked (e.g. 'RLLLLRRR-R' + 30 '-', an untouched
    // install). Always 40 letters, which is the only length the dashboard reads. Absent on
    // aplite, whose showQt/batteryLowOnly above say what it draws. z.string() with no length
    // bound, like alerts and warnLooks. DEPLOY-ORDERING: ship this function before the app
    // release that sends these, or the strip step drops them silently.
    onDemand: z.string().optional(),
    // The items On demand gained after the onDemand code's ten (3.5.0: the Moon phase), each
    // with its four bars in the onDemand code's letters ('-R--': the Forecast bar's right).
    // Absent while none of them is ticked, and on aplite. z.string() with no length bound: a
    // later item lengthens it by four. DEPLOY-ORDERING: ship this function before the app
    // release that sends it.
    onDemandMore: z.string().optional(),
    // The Rain alert dialog's "Replaces the slot": true (the default) when the rain alert
    // takes the place of the status slot on its side, false when it sits beside it. Absent
    // on aplite, like onDemand. DEPLOY-ORDERING: ship this function before the app release
    // that sends it, or the strip step drops it silently.
    rainReplacesSlot: z.boolean().optional(),
    // The rain alert's After a flick ('keep' or 'icon'), sent only on emery while a bar shows the
    // rain alert in its Text look (docs/adr/0012-big-alerts-answer-a-flick.md). z.string() per
    // threshPhoneBatteryBoldMode's rule above. DEPLOY-ORDERING: ship this function before the app
    // release that sends it, or the strip step drops it silently.
    rainAlertFlick: z.string().optional(),
    // The On demand Moon phase item's Show ('always', 'full', 'new' or 'both'), Days ('today' or
    // 'tomorrow') and Tomorrow's mark (a mark's name, like 'raquo'), sent only while a bar shows
    // the item; onDemandMore says where it is ticked. Absent on aplite, like onDemand. z.string() per
    // threshPhoneBatteryBoldMode's rule above. DEPLOY-ORDERING: ship this function before the app
    // release that sends them.
    moonItemShow: z.string().optional(),
    moonItemDays: z.string().optional(),
    moonItemNextDayMark: z.string().optional(),
    // The weather condition slot's Look: 'both', 'text' or 'icon'. Absent on aplite. z.string()
    // per threshPhoneBatteryBoldMode's rule above. DEPLOY-ORDERING: ship this function before
    // the app release that sends it, or the strip step drops it silently.
    conditionSlotLook: z.string().optional(),
    // The weather condition slot's Name: 'auto', 'full' or 'short'. Absent on aplite.
    // DEPLOY-ORDERING: ship this function before the app release that sends it.
    conditionSlotName: z.string().optional(),
    // Whether the city slot draws the current weather's icon. Absent on aplite.
    // DEPLOY-ORDERING: ship this function before the app release that sends it.
    citySlotIcon: z.boolean().optional(),
    // The Moon phase slot's Look ('both', 'text' or 'icon'), what its text shows ('phase', 'lit'
    // or 'full', the day of the next full moon) and the phase's Name ('short' or 'full'), sent
    // only while a bar the watch is sent shows the slot (the status slots' fields name it). Absent
    // on aplite. z.string() per threshPhoneBatteryBoldMode's rule above.
    // DEPLOY-ORDERING: ship this function before the app release that sends them.
    moonSlotLook: z.string().optional(),
    moonSlotShows: z.string().optional(),
    moonSlotName: z.string().optional(),
    // The Shows the Sunrise/sunset slots take, each once in the row's order, comma-joined ('sun',
    // 'twilight', 'both'), sent only while a bar the watch is sent shows the slot. Absent on aplite.
    // DEPLOY-ORDERING: ship this function before the app release that sends it.
    sunSlotShows: z.string().optional(),
    // The watch battery's Look ('icon', 'text' or 'both') and what its text shows
    // ('percent', 'days' or 'both'). Absent on aplite. z.string() per
    // threshPhoneBatteryBoldMode's rule above, so a look added later passes as it is.
    // DEPLOY-ORDERING: ship this function before the app release that sends them.
    batterySlotLook: z.string().optional(),
    batterySlotDisplay: z.string().optional(),
    // Whether a bar the watch is sent shows a Plugin value slot with a source picked, how many
    // slots do, the Looks they take ('both', 'text', 'icon') and the icons they draw in the Looks
    // with one ('switch', 'wifi', ...), each once, comma separated: the app's own choices, and
    // whether one prints words of the user's in its slot text (never the words: they are free
    // text). Then how many values those slots read (at most four a slot), from how many plugins
    // (the user's complications count as one, the Complications entry) and the formats the
    // values keep but Auto ('bare', 'short', 'hm', 'dhm', 'd', 'dmhm', 'until'), each once,
    // comma separated: the app's own codes.
    // Never which plugin, value, entry or name: those are another app's. Absent on aplite, and
    // all but pluginValue while no slot shows one.
    // z.string() per threshPhoneBatteryBoldMode's rule above, so a Look, an icon or a format
    // added later passes. 21 slots: seven bars of three; 84 values: four in each; as many
    // plugins at most as values.
    // DEPLOY-ORDERING: ship this function before the app release that sends them.
    pluginValue: z.boolean().optional(),
    pluginValueSlots: z.number().int().min(0).max(21).optional(),
    pluginValueLooks: z.string().optional(),
    pluginValueIcons: z.string().optional(),
    pluginValueLabel: z.boolean().optional(),
    pluginValueValues: z.number().int().min(0).max(84).optional(),
    pluginValuePlugins: z.number().int().min(0).max(84).optional(),
    pluginValueFormats: z.string().optional(),
    // The countdown alerts the watch is sent (3.5.0, src/pkjs/alerts/domain/countdown-settings.js):
    // how many are on with a slot ticked (one of each kind at most: 11, and 12 passes so Calendar
    // Enhanced can come back without a deploy), whether the Calendar countdown is one (the Pebble
    // app's own calendar, the one kind named), and the Looks they take ('both', 'text', 'icon'),
    // the Show seconds they count in seconds with ('lastMinute', 'always') and the Check when of
    // those that have one ('auto', 'schedule', 'always'), each once, comma separated: the app's
    // own codes. Never another kind, plugin, value, entry or name: which apps a user has is
    // theirs. Absent on every watch but emery for now, and all but the count while it is 0.
    // z.string() per threshPhoneBatteryBoldMode's rule above, so a code added later passes.
    // DEPLOY-ORDERING: ship this function before the app release that sends them, or the strip
    // step drops them silently.
    countdowns: z.number().int().min(0).max(12).optional(),
    countdownCalendar: z.boolean().optional(),
    countdownLooks: z.string().optional(),
    countdownSeconds: z.string().optional(),
    countdownChecks: z.string().optional(),
    // The After a flick of those that are big alerts ('keep', 'icon'), each once, comma separated,
    // on emery; absent while none is one. z.string() per threshPhoneBatteryBoldMode's rule above.
    // DEPLOY-ORDERING: ship this function before the app release that sends it.
    countdownFlicks: z.string().optional(),
    // Double flick to dismiss, the About alerts card's switch (on as it ships; the ADR's amendment
    // of 2026-12-06): false while it is off and the watch is sent a big alert, the rain alert's or
    // a countdown's (rainAlertFlick or countdownFlicks is there); absent otherwise. DEPLOY-ORDERING:
    // ship this function before the app release that sends it, or the strip step drops it silently.
    alertFlickDismiss: z.boolean().optional(),
    // The Battery item's warn level as stored (a percentage) and its look ('icon' /
    // 'value'); z.string() per threshPhoneBatteryBoldMode's rule above.
    batteryLowLevel: z.number().int().min(0).max(100).optional(),
    batteryLowDisplay: z.string().optional(),
    // aplite only: the preset its Layout radio stores (every other watch keeps its screens
    // as a custom layout, the customView fields below). DEPLOY ORDERING: a value missing
    // from this enum fails the WHOLE batch (400), so a new preset (1.23.0: 'weatherOnly')
    // must be deployed here BEFORE the watch build that can send it ships.
    layoutPreset: z.enum(['classic', 'radarLast', 'forecast', 'fullCal', 'healthFirst', 'compactCal', 'compactDense', 'noCal', 'weatherOnly', 'custom']).optional(),
    // Custom-layout usage: the three packed per-view wire values (uint16; elements,
    // seats, order, clock/top-bar omissions). Present only while layoutPreset is
    // 'custom'. DEPLOY-ORDERING: this function must ship BEFORE the app release
    // that sends them, or the schema's strip step silently drops the fields.
    customView0: z.number().int().min(0).max(0xFFFF).optional(),
    customView1: z.number().int().min(0).max(0xFFFF).optional(),
    customView2: z.number().int().min(0).max(0xFFFF).optional(),
    // Custom layout v2: each view's ext word (graph size, top-area size, top-graph kind,
    // Position; bit 15 always clear). ADDITIVE on purpose — widening customView* would
    // make an older deploy reject the whole batch. Same deploy-ordering rule as above.
    customViewExt0: z.number().int().min(0).max(0x7FFF).optional(),
    customViewExt1: z.number().int().min(0).max(0x7FFF).optional(),
    customViewExt2: z.number().int().min(0).max(0x7FFF).optional(),
    // Daily summary (ADR 0015, src/pkjs/layout/domain/daily-summary.js telemetryCodes), each
    // screen's while a screen shows it (emery only): 0 for a screen without it, else 100000 with
    // Stack high and low + 10000 with Bold values + its place (1 + the bands above it) * 1000 + its
    // days (3 or 5) * 100 + 10 with Weather icons + 1 with Weekdays. DEPLOY-ORDERING: ship this
    // function before the app release that sends them, or the strip step silently drops them.
    // Open-ended ints: a place or a look a later release adds cannot 400 the batch (Bold values'
    // 10000 and Stack high and low's 100000 need no deploy of their own).
    dailySummary0: z.number().int().min(0).optional(),
    dailySummary1: z.number().int().min(0).optional(),
    dailySummary2: z.number().int().min(0).optional(),
    viewResetMin: z.number().int().min(0).optional(),
    // The Layout card's Double flick switch (2.1.0). DEPLOY-ORDERING: ship this function
    // before the app release that sends it, or the strip step silently drops it.
    doubleFlick: z.boolean().optional(),
    // true when the phone's header outgrew MAX_SETTINGS_BYTES and left out its longest text
    // fields to fit (src/pkjs/telemetry/application/telemetry-settings.js fitHeader), so a batch
    // is never refused for its header; absent otherwise. DEPLOY-ORDERING: ship this function
    // before the app release that sends it.
    settingsTrimmed: z.boolean().optional(),
    // emery only, like forecastHours: the one watch with the toggle.
    largeGraphFont: z.boolean().optional(),
    // The forecast graph's time span option the watch draws, in hours (2.2.0): 12/24/48, and
    // 72/120 for 3 days and 5 days (3.6.0), sent by an emery only (every other watch draws
    // 24). Since the length is each screen's (docs/adr/0016) the app sends graphLength0..2
    // instead; kept for the apps before it, which still send it.
    // An open-ended int (no max, like viewResetMin), not an enum: a longer span a later
    // release adds cannot 400 the batch.
    forecastHours: z.number().int().min(1).optional(),
    // Graph styles (3.0.0, src/pkjs/forecast-graphs/domain/graph-styles.js), emery only: how many exist, and the
    // length option of styles 2 and 3 while a screen shows them (as forecastHours: 12 to 120;
    // like it, sent by the apps before graphLength0..2 only). DEPLOY-ORDERING: ship this function
    // before the app release that sends them, or the strip step silently drops them.
    // Open-ended ints, like forecastHours.
    graphStyleCount: z.number().int().min(1).optional(),
    graphStyle2Hours: z.number().int().min(1).optional(),
    graphStyle3Hours: z.number().int().min(1).optional(),
    // Each screen's Forecast length (docs/adr/0016, src/pkjs/telemetry/application/telemetry-settings.js
    // screenLength), emery only: the option its forecast graph draws, as forecastHours (12, 24,
    // 48, 72, 120), 0 for a screen without the forecast graph. DEPLOY-ORDERING: ship this function
    // before the app release that sends them, or the strip step silently drops them. Open-ended
    // ints, like forecastHours.
    graphLength0: z.number().int().min(0).optional(),
    graphLength1: z.number().int().min(0).optional(),
    graphLength2: z.number().int().min(0).optional(),
    // Each screen's graph display (docs/adr/0017, src/pkjs/telemetry/application/telemetry-settings.js
    // displayCode), emery only: what its forecast graph shows in one number, High and low (1 On axis,
    // 2 On graph, 3 Off) * 100 + the grid lines (0 off, else 1 + Grid line values' choice: Auto,
    // Left, Right, Both, Off) * 10 + 1 with Day / night shading; 0 for a screen without the forecast
    // graph. They replace forecastAxisNumbers and grid below, the first graph's stored values.
    // DEPLOY-ORDERING: ship this function before the app release that sends them, or the strip step
    // silently drops them. Open-ended ints: a value a later release adds cannot 400 the batch.
    graphDisplay0: z.number().int().min(0).optional(),
    graphDisplay1: z.number().int().min(0).optional(),
    graphDisplay2: z.number().int().min(0).optional(),
    // The forecast graph's left axis options (2.2.0, BETA, src/pkjs/forecast-graphs/domain/forecast-axis.js),
    // emery only, as chosen. DEPLOY-ORDERING: ship this function before the app release
    // that sends them, or the strip step silently drops them. The numbers' place as a
    // plain string ('axis' | 'graph' | 'off'), not an enum: a value a later release adds
    // cannot 400 the batch. The betas' forecastAxisLine / forecastAxisOutline are gone (both
    // implied by the numbers' place): the strip step drops them from an older dev phone.
    // The numbers' place is each screen's since docs/adr/0017 (graphDisplay0..2 above): only the
    // apps before it send forecastAxisNumbers, the first graph's, and the ingest keeps it for them.
    forecastAxisNumbers: z.string().optional(),
    forecastAxisScale: z.boolean().optional(),
    // Grid lines (ADR 0013, src/pkjs/forecast-graphs/domain/forecast-axis.js), emery only, the
    // first graph's, as chosen, in one number (telemetry-settings.js gridCode): 0 off, else on
    // with Grid line values 1 Auto, 2 Left, 3 Right, 4 Both, 5 Off. Each screen's since
    // docs/adr/0017 (graphDisplay0..2 above): only the apps before it send this, and the ingest
    // keeps it for them. An open-ended int: a metric or a place a later release adds cannot 400 the
    // batch.
    grid: z.number().int().min(0).optional(),
    vibe: z.boolean().optional(),
    btIcons: z.string().optional(),
    secondaryLine: z.string().optional(),
    secondaryLineFill: z.boolean().optional(),
    // Color by temperature (src/pkjs/forecast-graphs/domain/line-style.js colorByTemp): the first
    // graph's temperature line in colors of its own below 0 °C and from 30 °C up (true, the
    // default), or in one color. Absent on a black and white watch, which has no such switch.
    // The colors are tempLineColor, tempColdColor and tempHotColor below. DEPLOY-ORDERING: ship
    // this function before the app release that sends them, or the strip step drops them silently.
    colorByTemp: z.boolean().optional(),
    windScale: z.string().optional(),
    // The wind, gust and UV lines' Show, 'all' or 'alert' (1.24.0, src/pkjs/alerts/domain/line-alert.js
    // showOf). DEPLOY-ORDERING: ship this function before the app release that sends
    // them, or the strip step drops them silently. z.string(), not z.enum: a future
    // Show value must not 400 the batch.
    windLineShow: z.string().optional(),
    gustLineShow: z.string().optional(),
    uvLineShow: z.string().optional(),
    pressureScale: z.string().optional(),
    thirdLine: z.string().optional(),
    fourthLine: z.string().optional(),
    fifthLine: z.string().optional(),
    secondaryLineStyle: z.string().optional(),
    thirdLineStyle: z.string().optional(),
    fourthLineStyle: z.string().optional(),
    fifthLineStyle: z.string().optional(),
    barSource: z.string().optional(),
    rainBarColor: z.string().optional(),
    // The rain radar's source, or RADAR_OFF ('disabled') while it is off (foldRadarOff
    // below turns app 2.6.0's and 2.6.1's radarEnabled false into that). z.string(), not an
    // enum: a new source must not 400 the batch.
    radarProvider: z.string().optional(),
    radarMode: z.enum(['off', 'countdown', 'status', 'graph']).optional(),
    radarColor: z.string().optional(),
    radarSky: z.boolean().optional(),
    devStatsEnabled: z.boolean().optional(),
    theme: z.string().optional(),
    statusForecastLeft: z.string().optional(),
    statusForecastMid: z.string().optional(),
    statusForecastRight: z.string().optional(),
    statusRadarLeft: z.string().optional(),
    statusRadarMid: z.string().optional(),
    statusRadarRight: z.string().optional(),
    statusTopLeft: z.string().optional(),
    statusTopMid: z.string().optional(),
    statusTopRight: z.string().optional(),
    statusHealthLeft: z.string().optional(),
    statusHealthMid: z.string().optional(),
    statusHealthRight: z.string().optional(),
    colorTime: z.number().optional(),
    colorToday: z.number().optional(),
    colorSunday: z.number().optional(),
    colorSaturday: z.number().optional(),
    colorUSFederal: z.number().optional(),
    // The six graph colours, one per painted ELEMENT of the graph, already resolved
    // phone-side to the polarity the watch renders. The colours are stored per METRIC on
    // the phone; which metric each of these belongs to is the secondaryLine / thirdLine in
    // the same snapshot. z.string(), NOT z.number() like the colorTime family above: the
    // watch sends '#RRGGBB' for a colour the user moved and the literal 'default' while it
    // is still the built-in, so a number-typed field would fail safeParse on essentially
    // every event and 400 the WHOLE payload — the fetch outcome with it, and nothing
    // retries a 400. And not a z.enum of the 64 Pebble swatches either: a stricter type
    // would reject an entire event over one cosmetic setting. Lockstep with
    // buildSettingsSnapshot in src/pkjs/telemetry/application/telemetry-settings.js — a field missing here is
    // stripped and silently lost.
    graphMainColor: z.string().optional(),
    graphFillColor: z.string().optional(),
    graphSecondColor: z.string().optional(),
    graphThirdColor: z.string().optional(),
    graphFourthColor: z.string().optional(),
    nightHatchColor: z.string().optional(),
    nightDayLineColor: z.string().optional(),
    nightFillColor: z.string().optional(),
    // The temperature line's, in the same form: its own color, below freezing and from 30 °C up
    // (the last two only while colorByTemp is on).
    tempLineColor: z.string().optional(),
    tempColdColor: z.string().optional(),
    tempHotColor: z.string().optional(),
    // The settings page's Weather tab: whether the page opens on it, whole days since the
    // page last drew its graphs (absent without a stamp), and how many places it has saved
    // (a count; a place never leaves the phone). Open-ended ints (no max, like
    // viewResetMin): a page that saves more places cannot 400 the batch. DEPLOY-ORDERING:
    // ship this function before the app release that sends them, or the strip step drops
    // them silently.
    startOnWeatherTab: z.boolean().optional(),
    weatherTabSeenDays: z.number().int().min(0).optional(),
    weatherTabPlaces: z.number().int().min(0).optional(),
    // The settings page's warnings (3.5.0): how many of each kind it would list now, the hidden
    // ones aside. Each kind with one is its letter, followed by how many where that is more than
    // one ('lg3': one location warning, three of a plugin gone); '' for none. l location,
    // c coverage, n noAnswer, r rateLimit, a auth, k keyMissing, j keyRejected, p placeNotFound,
    // o pluginsOff, g pluginGone, i itemGone, f pluginRefused, d countdownGone,
    // w countdownPermission, s notifications (telemetry-settings.js WARNING_LETTERS). Kinds and
    // counts only: never a slot, a plugin, an entry, a key or a place. At most 20 characters, the
    // page's 20 warnings. z.string() per threshPhoneBatteryBoldMode's rule above, so a kind added
    // later passes. DEPLOY-ORDERING: ship this function before the app release that sends it, or
    // the strip step drops it silently.
    warnings: z.string().optional(),
  })
  .strip();

// radarProvider while the rain radar is off: what apps before 1.10 sent, and what the apps
// after 2.6.1 send again.
const RADAR_OFF = "disabled";

/**
 * The z.preprocess step the settings header goes through before the schema: app 2.6.0 and
 * 2.6.1 report an Off rain radar as radarEnabled false beside the source they keep, and
 * radarEnabled is no field of settingsSchema, so its strip step would drop the one sign of
 * the Off. Folded into radarProvider first, every stored row names an Off radar one way
 * (the nightly rollup folds the rows stored before this). Anything else passes as posted.
 * @param settings The settings header as posted.
 * @returns The header, with radarProvider RADAR_OFF when radarEnabled is false.
 */
function foldRadarOff(settings: unknown): unknown {
  if (typeof settings !== "object" || settings === null) return settings;
  const header = settings as Record<string, unknown>;
  return header.radarEnabled === false ? { ...header, radarProvider: RADAR_OFF } : settings;
}

// A fetch's wall-clock duration — a SOFT field: out of range means null, never a
// rejected event. The phone measures Date.now() - fetchStart, so a clock step
// mid-fetch yields a negative or huge value. Rejecting a negative one 400'd the
// whole batch (the phone drops a 400, taking up to 49 good neighbours with it);
// accepting a huge one overflowed the int4 column, and that insert_failed 500 is
// retried hourly, wedging the phone's queue head for the full 72 h window. The
// phone now nulls it too (telemetry.js normalizeDurationMs); this covers the
// builds already in the field.
export const durationMsSchema = z.number().nullable().optional().transform((v) =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= INT4_MAX ? v : null
);

// One slim record of a batch: one fetch's outcome, with a client timestamp `t` (epoch ms)
// that becomes the row's received_at. The success/error contract is per event.
export const batchEventSchema = z.object({
  t: z.number().int().positive(),
  provider: providerSchema,
  success: z.boolean(),
  error: z.string().trim().min(1).max(512).nullable(),
  countryCode: z.string().nullable(),
  usedGpsCache: z.boolean().default(false),
  gpsErrorCode: z.number().int().nonnegative().nullable().optional(),
  locationMode: locationModeSchema.nullable().optional(),
  durationMs: durationMsSchema,
  attempt: z.number().int().positive().nullable().optional(),
}).superRefine((ev, ctx) => {
  if (ev.success && ev.error !== null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "error_must_be_null_on_success",
      path: ["error"],
    });
  }
  if (!ev.success && ev.error === null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "error_required_on_failure",
      path: ["error"],
    });
  }
});

// The batch envelope: tokens/version/watchInfo/settings once (the rollup only
// ever reads the NEWEST settings per watch, so per-event snapshots bought
// nothing), then up to MAX_BATCH_EVENTS slim records. The settings go through
// foldRadarOff, then settingsSchema, the object the watch-side lockstep test
// (test/telemetry/adapter/telemetry.test.js) reads.
export const batchPayloadSchema = z.object({
  eventType: z.literal("weather_fetch_batch"),
  accountToken: z.string().trim().min(1, {
    message: "invalid_account_token",
  }),
  watchToken: z.string().nullable().optional(),
  appVersion: z.string().trim().min(1, { message: "invalid_app_version" }),
  buildProfile: z.string().trim().min(1, {
    message: "invalid_build_profile",
  }),
  watchInfo: watchInfoSchema.default({}),
  settings: z.preprocess(foldRadarOff, settingsSchema).default({}),
  events: z.array(batchEventSchema).min(1).max(MAX_BATCH_EVENTS),
});

type BatchPayload = z.infer<typeof batchPayloadSchema>;

function encodeUtf8(value: string) {
  return new TextEncoder().encode(value);
}

/**
 * JSON.parse reviver dropping U+0000 from every string value. Postgres text and jsonb cannot
 * hold it: the insert fails (22P05) and Postgres logs a CONTEXT line quoting the request JSON
 * before the NUL (free text, or a token hash). Applied at the parse, so validation sees what
 * gets stored. Keys are left alone: the schemas strip unknown ones.
 * @param _key The property name (unused).
 * @param value The parsed value.
 * @returns The value, any string without its NULs.
 */
export function dropNul(_key: string, value: unknown): unknown {
  return typeof value === "string" && value.includes("\u0000") ? value.replaceAll("\u0000", "") : value;
}

/**
 * Hex HMAC-SHA-256: the account- and watch-token hashes the telemetry rows are keyed by (the
 * news tables key by the same account hash).
 * @param secret The hashing secret (TELEMETRY_HASH_SECRET); must not be empty.
 * @param message The token.
 * @returns 64 hex characters.
 */
export async function hmacSha256Hex(secret: string, message: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    encodeUtf8(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const signature = await crypto.subtle.sign("HMAC", key, encodeUtf8(message));
  const bytes = new Uint8Array(signature);
  let out = "";
  for (const byte of bytes) {
    out += byte.toString(16).padStart(2, "0");
  }
  return out;
}

/** One telemetry_weather_fetch row, both hashes included (supabase/schemas/telemetry.sql). */
export type FetchRow = { account_token_hash: string; watch_token_hash: string | null } & Record<string, unknown>;

/**
 * Persistence seam: implemented over Postgres in supabase-store.ts. Each method logs its own
 * failure (by tag and code) and answers null or false for it.
 */
export interface IngestStore {
  /**
   * The caller's rows that ARRIVED since `since` (inserted_at, not received_at: batched rows
   * carry historical received_at and would slide past an event-time window, making the limit
   * void for a back-dated flood); null on a failure.
   */
  countRecentInserts(hash: string, since: string): Promise<number | null>;
  /** Insert a batch's rows; false on a failure. */
  insertFetches(rows: FetchRow[]): Promise<boolean>;
}

/** The store and the token-hashing secret. */
export type IngestBackend = { store: IngestStore; hashSecret: string };

export type IngestDeps = {
  /** null when the deploy lacks SUPABASE_URL, the service-role key or the hashing secret. */
  backend: IngestBackend | null;
  now: () => Date;
};

/**
 * One request, start to finish (createIngestHandler wraps it in the last line of defence).
 * @param req The phone's request.
 * @param deps Backend (or null when unconfigured) and clock.
 * @returns 202 {status: 'accepted', events}; 4xx for a request to drop; 429/500 to retry.
 */
async function handle(req: Request, deps: IngestDeps): Promise<Response> {
  if (req.method !== "POST") {
    return Response.json({ error: "method_not_allowed" }, { status: 405 });
  }

  const contentLength = parseInt(req.headers.get("content-length") || "0", 10);
  if (contentLength > MAX_BATCH_BODY_BYTES) {
    return Response.json({ error: "payload_too_large" }, { status: 413 });
  }

  const rawBody = await req.text();
  if (encodeUtf8(rawBody).length > MAX_BATCH_BODY_BYTES) {
    return Response.json({ error: "payload_too_large" }, { status: 413 });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody, dropNul);
  } catch (_error) {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }

  // A batch, or nothing: the single event an app before 1.16 posts fails here like any
  // other invalid payload.
  const batchResult = batchPayloadSchema.safeParse(parsed);
  if (!batchResult.success) {
    return Response.json({
      error: "invalid_payload",
      detail: batchResult.error.issues[0]?.message || "invalid_payload",
    }, { status: 400 });
  }
  const batch: BatchPayload = batchResult.data;
  // The header is duplicated into EVERY row of the batch, so its size is a 50x write
  // amplifier: it keeps a bound of its own. The heaviest realistic one the phone sends measures
  // ~3.9 KB (test/telemetry/adapter/telemetry.test.js), and a heavier one leaves out its longest
  // text fields to fit (telemetry-settings.js fitHeader, settingsTrimmed).
  if (JSON.stringify(batch.settings).length > MAX_SETTINGS_BYTES ||
    JSON.stringify(batch.watchInfo).length > 1024) {
    return Response.json({ error: "payload_too_large" }, { status: 413 });
  }

  const now = deps.now().getTime();
  const floor = now - MAX_BATCH_EVENT_AGE_MS;
  const rows = batch.events.map((ev) => ({
    // The client timestamp, clamped into [now - 72 h, now]: the phone drops
    // older events before sending, so an out-of-range t is skew or forgery —
    // and an unclamped future/ancient received_at would corrupt the
    // day-aligned DAU rollup and dodge the 7-day prune.
    received_at: new Date(Math.min(Math.max(ev.t, floor), now)).toISOString(),
    provider: ev.provider,
    success: ev.success,
    error: ev.error,
    country_code: ev.countryCode,
    settings_json: batch.settings,
    app_version: batch.appVersion,
    build_profile: batch.buildProfile,
    watch_info: batch.watchInfo,
    used_gps_cache: ev.usedGpsCache,
    gps_error_code: ev.gpsErrorCode ?? null,
    location_mode: ev.locationMode ?? null,
    duration_ms: ev.durationMs ?? null,
    attempt: ev.attempt ?? null,
  }));

  const backend = deps.backend;
  if (!backend) {
    logEvent("not_configured");
    return Response.json({ error: "internal_error" }, { status: 500 });
  }
  const { store, hashSecret } = backend;

  const accountTokenHash = await hmacSha256Hex(hashSecret, batch.accountToken);
  const watchTokenHash = batch.watchToken && batch.watchToken.trim() !== ""
    ? await hmacSha256Hex(hashSecret, batch.watchToken)
    : null;

  // Per-account hourly ARRIVAL count: bounds physical writes per account per hour — a
  // legit watch flushes ~2 batches per DAY.
  const recent = await store.countRecentInserts(accountTokenHash, new Date(now - HOUR_MS).toISOString());
  if (recent === null) {
    return Response.json({ error: "rate_check_failed" }, { status: 500 });
  }

  if (recent >= MAX_EVENTS_PER_HOUR) {
    return Response.json({ error: "rate_limit_exceeded" }, { status: 429 });
  }

  const inserted = await store.insertFetches(
    rows.map((row) => ({
      account_token_hash: accountTokenHash,
      watch_token_hash: watchTokenHash,
      ...row,
    })),
  );

  if (!inserted) {
    return Response.json({ error: "insert_failed" }, { status: 500 });
  }

  return Response.json({ status: "accepted", events: rows.length }, { status: 202 });
}

/**
 * The telemetry-ingest request handler. Nothing it throws reaches the Deno runtime (which
 * would log the error's message and stack): a throw is logged as 'unhandled' with no detail
 * and answered 500 internal_error, which the phone retries like any 5xx.
 * @param deps Backend (or null when unconfigured) and clock.
 * @returns The handler Deno.serve gets.
 */
export function createIngestHandler(deps: IngestDeps): (req: Request) => Promise<Response> {
  return async (req) => {
    try {
      return await handle(req, deps);
    } catch (_error) {
      // Its message may carry request data: the tag alone.
      logEvent("unhandled");
      return Response.json({ error: "internal_error" }, { status: 500 });
    }
  };
}
