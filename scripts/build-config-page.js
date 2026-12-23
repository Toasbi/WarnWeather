// scripts/build-config-page.js — repo-root wrapper: builds WarnWeather's config page.
// Calls the generic library builder with WarnWeather's app files + out path.
'use strict';
var path = require('path');
var build = require('../src/pkjs/config-ui/scripts/build-page.js');

var ROOT = path.join(__dirname, '..');
var OUT  = path.join(ROOT, 'src/pkjs/settings/page.generated.js');
var APP_FILES = [
  // The watches' facts (PConf.platform, platform.js): it reads nothing at load, and forecast-axis.js
  // and page/settings/saved-presets-look.js bind it while their bodies run, so it comes first.
  path.join(ROOT, 'src/pkjs/config-ui/lib/platform.js'),
  // view-cycle.js must precede preview-watch.js and status-line-catalog.js must
  // precede blocks.js: their VC / statusLineCatalog fallbacks (used when this page is a
  // flat concatenated <script>, not a Node module) read their declarations directly from
  // this shared top-level scope.
  // country-defaults.js is the same shape (COUNTRY_DEFAULTS global) and must precede its
  // consumers blocks.js (recommend resolvers) and wizard.js (fresh-install derivation).
  path.join(ROOT, 'src/pkjs/settings/domain/country-defaults.js'),
  // Open-Meteo's weather models (window.OpenMeteoModels), what each weather provider sends
  // (window.ProviderReadings) and the source plan (window.SourcePlan): the table and the plan
  // bind the models while their bodies run, the plan binds ProviderReadings while its body
  // runs, and the budgets below, forecast-span-hours.js and the weather sources' page files bind
  // the plan while theirs run, so all three sit here, ahead of all of those.
  path.join(ROOT, 'src/pkjs/weather/domain/open-meteo-models.js'),
  path.join(ROOT, 'src/pkjs/weather/domain/provider-readings.js'),
  path.join(ROOT, 'src/pkjs/weather/domain/source-plan.js'),
  // The round screen's geometry (window.RoundScreen, the Pebble Round 2): it reads nothing at load;
  // view-cycle.js, watch-layout.js and preview-watch.js bind it while their bodies run, so it
  // precedes all three.
  path.join(ROOT, 'src/pkjs/layout/domain/round-screen.js'),
  path.join(ROOT, 'src/pkjs/layout/domain/view-cycle.js'),
  // Daily summary's places (window.DailySummary): it reads VIEW_CYCLE while its body runs, so it
  // follows view-cycle.js; the weather sources' page reads it when it counts the days.
  path.join(ROOT, 'src/pkjs/layout/domain/daily-summary.js'),
  path.join(ROOT, 'src/pkjs/status-bars/domain/status-line-catalog.js'),
  // The On demand contract (window.OnDemand). It reads window.VIEW_CYCLE (the radar and
  // health row modes) while its own body runs, and status-thresholds.js binds it while
  // THAT body runs, so it sits after view-cycle.js and before status-thresholds.js —
  // test/page/settings/config-page-bundle.test.js pins the order.
  path.join(ROOT, 'src/pkjs/status-bars/domain/on-demand.js'),
  // The screens as lists (window.Screens): reads VIEW_CYCLE, window.StatusLineCatalog and
  // window.OnDemand while its body runs, so it follows all three.
  path.join(ROOT, 'src/pkjs/layout/domain/screens.js'),
  // The screens Add screen offers after Blank (window.ScreenPresets). It reads nothing at load;
  // screens-page.js and wizard-screens.js bind it while their bodies run, so it precedes both —
  // test/page/settings/config-page-bundle.test.js pins the order.
  path.join(ROOT, 'src/pkjs/page/layout/screen-presets.js'),
  path.join(ROOT, 'src/pkjs/page/weather/budgets/tomorrowio-budget.js'),
  // rainbow-budget.js reads PConf.tomorrowioBudget (ladder + night-pause rule) at load, and
  // interval-budget.js reads both; blocks.js reads all three at load — keep this order.
  path.join(ROOT, 'src/pkjs/page/weather/budgets/rainbow-budget.js'),
  path.join(ROOT, 'src/pkjs/page/weather/budgets/interval-budget.js'),
  // The key status under a keyed provider (page/weather/keys/key-status.js), the keyed sources it
  // reads by the row's picker (window.KeySources, key-sources.js: each picker's table; the
  // rows' args carry none), the key fingerprint it compares
  // (window.KeyFingerprint) and the reader of the phone's answers to each key
  // (window.KeyResult, key-result.js: what a status says about a key, and the
  // userData.keyResults record), all three read while key-status.js's own body runs, so
  // they come first. blocks.js registers tomorrow.io's usage line into PConf.keyStatus
  // while ITS body runs, so all four precede it; key-test.js reads PConf.keyStatus only
  // when a test answers. Every Node test takes the require() branch, so neither a dropped
  // file (no key row, key summary, missing-key note, tab dot or Save dialog — or,
  // without the tables, the fingerprint or the key results, a throw at the first keyed
  // provider's render) nor a wrong order shows there: test/page/settings/config-page-bundle.test.js pins
  // all four into the generated page.
  path.join(ROOT, 'src/pkjs/page/weather/keys/key-sources.js'),
  path.join(ROOT, 'src/pkjs/weather/domain/keys/key-fingerprint.js'),
  path.join(ROOT, 'src/pkjs/weather/domain/keys/key-result.js'),
  path.join(ROOT, 'src/pkjs/page/weather/keys/key-status.js'),
  // The regional radar sources' areas (window.RadarCoverage): blocks.js's note under the
  // Radar provider row reads it when it renders, after the missing-key note above.
  path.join(ROOT, 'src/pkjs/weather/domain/radar/radar-coverage.js'),
  // The graph-colour resolver the forecast preview draws from, plus its two deps.
  // ORDER IS LOAD-BEARING and stricter than the globals above: each of these reads the
  // previous one's window global while its OWN top-level body runs (resolve-ink needs
  // window.PebbleColors for the white-flip constant, line-style builds LINE_COLORS /
  // FILL_COLORS from both at load), so a wrong order throws at page boot rather than
  // degrading. Omitting any of them instead leaves window.LineStyle undefined, which
  // preview-forecast.js would hit only when the forecast preview renders — on a real
  // phone, while every Node test still passes through the require() branch.
  // test/page/settings/config-page-bundle.test.js pins all three into the generated page.
  path.join(ROOT, 'src/pkjs/theme/domain/pebble-colors.js'),
  path.join(ROOT, 'src/pkjs/theme/domain/resolve-ink.js'),
  // The threshold contract (window.StatusThresholds). Same load-bearing order on both
  // sides: it reads window.ResolveInk (the text colour's polarity) while its own
  // top-level body runs, and preview-radar.js, blocks.js and onbuild.js each bind it
  // while THEIRS run, so it sits between resolve-ink.js and all three. Out of order a
  // binding is undefined and the first sheet, badge or preview that reads it throws on
  // a real phone while every Node test still passes through require() —
  // test/page/settings/config-page-bundle.test.js pins the order.
  path.join(ROOT, 'src/pkjs/alerts/domain/status-thresholds.js'),
  // theme-flip.js publishes window.ThemeFlip (the polarity-flip rules);
  // theme-convert.js reads it at IIFE time to register the onChange hooks. It reads
  // window.GraphStyles (graph-styles.js, later) only when a theme converts.
  path.join(ROOT, 'src/pkjs/theme/domain/theme-flip.js'),
  path.join(ROOT, 'src/pkjs/forecast-graphs/domain/line-style.js'),
  // The wind, gust and UV lines' Show [All | Alert] (window.LineAlert): the band the
  // bake scales such a line over, for forecast-hints.js' hints and the forecast preview. It
  // binds window.StatusThresholds and window.LineStyle while its own body runs, so it
  // follows both, and its two readers bind it while theirs run, so it precedes them —
  // test/page/settings/config-page-bundle.test.js pins the order.
  path.join(ROOT, 'src/pkjs/alerts/domain/line-alert.js'),
  // Draw from / Bars from [Bottom | Top] (window.DrawFrom): which lines and bars hang
  // from the top, for forecast-hints.js' hints and the forecast and radar previews. It binds
  // window.LineStyle while its own body runs, so it follows line-style.js, and its
  // readers bind it while theirs run, so it precedes them —
  // test/page/settings/config-page-bundle.test.js pins the order.
  path.join(ROOT, 'src/pkjs/forecast-graphs/domain/draw-from.js'),
  // The forecast's left axis options (window.ForecastAxis): the numbers' place and the
  // scale option, for the forecast preview and the Left axis card's when-resolver. It binds
  // window.LineStyle while its own body runs, so it follows line-style.js, and
  // preview-forecast.js and when-resolvers.js bind it while theirs run, so it precedes them —
  // test/page/settings/config-page-bundle.test.js pins the order.
  path.join(ROOT, 'src/pkjs/forecast-graphs/domain/forecast-axis.js'),
  // The long Forecast length's whole hours (window.ForecastSpanHours): its label in the screen
  // editor (screens-page.js) and on the Your graphs card, and the span option the forecast
  // preview's hour axis reads (preview-axis.js). It binds window.ForecastAxis while its own
  // body runs, so it follows forecast-axis.js, and forecast-hints.js and preview-axis.js bind
  // it while theirs run, so it precedes them — test/page/settings/config-page-bundle.test.js pins the order.
  path.join(ROOT, 'src/pkjs/weather/domain/forecast-span-hours.js'),
  // A screen's graph display (window.GraphDisplay, docs/adr/0017): it binds VIEW_CYCLE, ForecastAxis
  // and ForecastSpanHours while its own body runs, so it follows forecast-span-hours.js, and
  // graph-styles.js binds it while its body runs, so it precedes that —
  // test/page/settings/config-page-bundle.test.js pins the order.
  path.join(ROOT, 'src/pkjs/forecast-graphs/domain/graph-display.js'),
  // Graph styles (window.GraphStyles, the model) reads VIEW_CYCLE, LineStyle, LineAlert, DrawFrom,
  // ForecastAxis and GraphDisplay while its body runs; its page module (window.GraphStylesPage) reads it,
  // window.Screens and window.ForecastSpanHours, and forecast-hints.js and screens-page.js bind
  // the page module while THEIRS run, so both sit here, ahead of all of those.
  path.join(ROOT, 'src/pkjs/forecast-graphs/domain/graph-styles.js'),
  // The graphs' item's other forms (window.GraphStyleForms: a preset's, a visit's): it binds
  // GraphStyles while its body runs, and graph-styles-page.js (its heal) and saved-presets-look.js
  // bind it while theirs run — test/forecast-graphs/domain/graph-style-forms.test.js pins the order.
  path.join(ROOT, 'src/pkjs/forecast-graphs/domain/graph-style-forms.js'),
  // Where the weather comes from (Setup › Data sources): what the watch draws
  // (window.DrawnReadings: reads LineStyle, GraphStyles, StatusLineCatalog and StatusThresholds,
  // all above) and the words the page names the weather with (window.WeatherWords), then the
  // Weather dialog's page side: the notes under its Provider, its Other sources list and the
  // calls line (weather-sources-page.js binds the plan, ProviderReadings, DrawnReadings and
  // WeatherWords while its body runs).
  path.join(ROOT, 'src/pkjs/weather/domain/drawn-readings.js'),
  path.join(ROOT, 'src/pkjs/page/weather/weather-words.js'),
  path.join(ROOT, 'src/pkjs/page/weather/weather-sources-page.js'),
  // The forecast metrics' names (window.ForecastMetrics: a metric as its pickers name it and as
  // a sentence does). It reads nothing at load; graph-styles-page.js, forecast-hints.js,
  // blocks.js and wizard-forecast.js bind it while their bodies run, so it precedes all four.
  path.join(ROOT, 'src/pkjs/page/forecast-graphs/forecast-metrics.js'),
  path.join(ROOT, 'src/pkjs/page/forecast-graphs/graph-styles-page.js'),
  // A stripe cell's level on its metric's own scale (window.StripeLevels): the table the
  // bake shades every stripe by, which the forecast and radar previews shade their cells
  // by and forecast-hints.js' stripe hints are written from. It reads nothing at load, and its
  // three readers bind it while their own bodies run, so it precedes them —
  // test/page/settings/config-page-bundle.test.js pins the order.
  path.join(ROOT, 'src/pkjs/forecast-graphs/domain/stripe-levels.js'),
  // The five preview blocks, split by concern. Same load-bearing order rule as the
  // three above: preview-svg.js publishes window.PreviewSvg and preview-rain.js
  // window.PreviewRain, and the four block files read them while their OWN top-level
  // bodies run, so the two libraries come first. Dropping any one of these silently
  // unregisters its block on a real phone (an unregistered id renders nothing and only
  // warns) while every Node test still passes through the require() branch —
  // test/page/settings/config-page-bundle.test.js pins each of them into the generated page.
  path.join(ROOT, 'src/pkjs/page/settings/preview-svg.js'),
  // The screen pictures' shared frame: ahead of preview-watch.js and wizard.js, which bind
  // window.ScreenFrame while their bodies run.
  path.join(ROOT, 'src/pkjs/page/layout/screen-frame.js'),
  // The watch's Gothic text fonts (window.WatchFonts, generated by
  // scripts/gen-watch-fonts-page.js) and the line drawer over them (window.WatchText), which
  // the screen pictures draw their text with: ahead of preview-forecast.js and
  // preview-watch.js, which bind window.WatchText while their bodies run.
  path.join(ROOT, 'src/pkjs/page/layout/watch-fonts.generated.js'),
  path.join(ROOT, 'src/pkjs/page/layout/watch-text.js'),
  path.join(ROOT, 'src/pkjs/page/forecast-graphs/preview-rain.js'),
  // preview-stripe.js publishes window.PreviewStripe (the stripe cell look), read by
  // the forecast and radar previews below.
  path.join(ROOT, 'src/pkjs/page/forecast-graphs/preview-stripe.js'),
  // preview-axis.js publishes window.PreviewAxis (the watch's temperature axis and hour
  // marks, mirrored), read by the forecast preview below. It binds window.ForecastSpanHours
  // while its own body runs, so it follows forecast-span-hours.js —
  // test/page/settings/config-page-bundle.test.js pins the order.
  path.join(ROOT, 'src/pkjs/page/forecast-graphs/preview-axis.js'),
  // The setup wizard's sample weather (window.ForecastSample, a leaf): the hours its forecast
  // previews draw (forecastPreview's `sample`). wizard.js reads it when that step renders.
  path.join(ROOT, 'src/pkjs/page/forecast-graphs/forecast-sample.js'),
  // The grid lines' rules (window.TempGrid, the watch's temp_grid.h mirrored, a leaf): the
  // forecast preview binds it while its body runs, so it precedes it.
  path.join(ROOT, 'src/pkjs/forecast-graphs/domain/temp-grid.js'),
  // A days graph's columns, bars, ticks and weekdays (window.DaysGraph, the watch's
  // forecast_days.h mirrored, a leaf): the forecast preview binds it while its body runs, so it
  // precedes it.
  path.join(ROOT, 'src/pkjs/forecast-graphs/domain/days-graph.js'),
  // The rounded corners of the forecast's lines and the heart rate line (window.ChartCurve, the
  // watch's chart_corner.h mirrored, a leaf): the forecast preview binds it while its body runs, so
  // it precedes it, and the health preview after it reads it too.
  path.join(ROOT, 'src/pkjs/forecast-graphs/domain/chart-curve.js'),
  // Daily summary's look (window.DailySummaryLook, the watch's daily_summary.h mirrored): it binds
  // DaysGraph while its body runs, and preview-watch.js binds it while its own does.
  path.join(ROOT, 'src/pkjs/layout/domain/daily-summary-look.js'),
  path.join(ROOT, 'src/pkjs/page/forecast-graphs/preview-forecast.js'),
  path.join(ROOT, 'src/pkjs/page/weather/preview-radar.js'),
  path.join(ROOT, 'src/pkjs/page/telemetry/preview-diagnostics.js'),
  // The slot-text chain the watch-runtime bake prints every phone-baked slot through
  // (window.Utf8 -> window.StatusPair -> window.SlotText, each reading the ones before
  // it, and StatusLineCatalog, at IIFE time) and the date slot's formats
  // (window.DateFormat), so the Status bars tab's preview prints its samples exactly
  // as the watch prints the real readings.
  path.join(ROOT, 'src/pkjs/lib/utf8.js'),
  path.join(ROOT, 'src/pkjs/status-bars/domain/status-pair.js'),
  path.join(ROOT, 'src/pkjs/status-bars/domain/slot-text.js'),
  // What the watch battery's text prints (window.BatteryDays): the percentage, the days
  // left or both. It binds window.StatusPair while its own body runs (the pair's separator),
  // so it follows status-pair.js; the Status bars tab's sample binds it while its body runs,
  // and blocks.js reads window.SlotText for the battery's Edit badge, so both follow —
  // test/page/settings/config-page-bundle.test.js pins the order.
  path.join(ROOT, 'src/pkjs/status-bars/domain/battery-days.js'),
  // The Plugin value slot's rules (window.PluginValues): the text the slot prints, how long a
  // value shows and a value's name. It binds window.SlotText while its body runs, so it follows
  // slot-text.js. What only the phone needs (plugin-value-list.js, plugin-value-reads.js) stays
  // off the page, whose URL every byte rides.
  path.join(ROOT, 'src/pkjs/status-bars/domain/plugin-values.js'),
  // The status slots' Icon picks (window.SlotIcons): the drawing every slot of an item draws. It
  // binds StatusLineCatalog and PluginValues while its body runs, so it follows plugin-values.js;
  // plugin-value-page.js (its None), slot-icon-page.js and preview-status-bars.js bind it while
  // theirs run.
  path.join(ROOT, 'src/pkjs/status-bars/domain/slot-icons.js'),
  // How a Plugin value slot writes its values (window.ValueFormat: their Formats and Decimals),
  // what it shows (window.PluginValueSlots: its values and slot text) and what it sends the watch
  // (window.PluginValueText: its text, with the countdowns' marks, and its icon), each binding the
  // ones before it while its body runs; plugin-value-page.js binds the last two while its runs.
  path.join(ROOT, 'src/pkjs/status-bars/domain/value-format.js'),
  path.join(ROOT, 'src/pkjs/status-bars/domain/plugin-value-slots.js'),
  path.join(ROOT, 'src/pkjs/status-bars/domain/plugin-value-text.js'),
  // The Tide slot's tides (window.Tide), the Weather station slot's readings (window.Station) and
  // the Smart home slot's values (window.SmartHome, leaves all three), then the app slots
  // (window.AppSlots: what a slot of an app WarnWeather supports shows), which binds
  // StatusLineCatalog, PluginValues, PluginValueSlots, Tide, Station and SmartHome while its body
  // runs; plugin-value-page.js and blocks.js bind it while theirs run.
  path.join(ROOT, 'src/pkjs/status-bars/domain/tide.js'),
  path.join(ROOT, 'src/pkjs/status-bars/domain/station.js'),
  path.join(ROOT, 'src/pkjs/status-bars/domain/smart-home.js'),
  path.join(ROOT, 'src/pkjs/status-bars/domain/app-slots.js'),
  // The countdown alerts' catalog (window.CountdownPlugins, a leaf), Check when's waits and the
  // checks they make (window.CountdownChecks, a leaf), the room their text has on the watch and
  // an event's text while it's on (window.CountdownText, which binds ValueFormat, PluginValueText
  // and the catalog while its body runs) and the countdowns the user keeps
  // (window.CountdownSettings), which binds the catalog, StatusLineCatalog, PluginValueSlots and
  // PluginValues while its body runs, so all of them follow plugin-value-text.js;
  // countdown-page.js binds them while its body runs.
  path.join(ROOT, 'src/pkjs/alerts/domain/countdown-plugins.js'),
  path.join(ROOT, 'src/pkjs/alerts/domain/countdown-checks.js'),
  path.join(ROOT, 'src/pkjs/alerts/domain/countdown-text.js'),
  path.join(ROOT, 'src/pkjs/alerts/domain/countdown-settings.js'),
  path.join(ROOT, 'src/pkjs/calendar/domain/date-format.js'),
  // The weather condition slot's vocabulary (window.Condition, a leaf): the Status bars tab's
  // sample reads it while preview-status-bars.js' body runs, and blocks.js' list of every
  // condition at render, so it precedes both — test/page/settings/config-page-bundle.test.js
  // pins the order.
  path.join(ROOT, 'src/pkjs/weather/domain/condition.js'),
  // The status icons as the watch draws them (window.StatusPixels, from
  // scripts/pixel-icons/gen_watch_icons.js), and the SVG they draw as and each icon id's drawing
  // (window.PixelIcon, which binds StatusPixels and StatusLineCatalog while its body runs):
  // plugin-value-page.js, preview-status-bars.js and preview-watch.js read PixelIcon while
  // theirs run.
  path.join(ROOT, 'src/pkjs/settings/status-pixels.generated.js'),
  path.join(ROOT, 'src/pkjs/page/weather/pixel-icon.js'),
  // The status-slot row glyphs (window.StatusSlotIcons), registered into PConf.icons at IIFE
  // time (engine.js, a lib file, already ran), with each icon id's outline (outlineOfIcon):
  // plugin-value-page.js, preview-status-bars.js and blocks.js bind it while their bodies run.
  // Dropping it would leave the rows bare and throw nothing (an unregistered icon id just prints
  // no glyph), so test/page/settings/config-page-bundle.test.js pins its register() calls into the
  // page. The weather condition icons (window.ConditionIcons): status-slot-icons.js reads them
  // while its body runs; blocks.js's conditionList and the rain alert's preview draw with them at
  // render time.
  path.join(ROOT, 'src/pkjs/page/weather/condition-icons.js'),
  path.join(ROOT, 'src/pkjs/page/status-bars/status-slot-icons.js'),
  // The plugin values WarnWeather knows (window.KnownValues, a leaf): their names. The text card
  // of a dialog that writes a text with values in it (window.ValueCards, which binds
  // PluginValueSlots while its body runs). The page's line to the phone side
  // (window.PhoneMessages, a leaf), which a value's screen reads its plugin over. The Plugin value
  // slot's dialog (window.PluginValuePage), its rows' lists and texts, binds the three, and
  // PluginValues, ValueFormat, StatusLineCatalog, SlotIcons and StatusSlotIcons, while its body
  // runs, and preview-status-bars.js binds that.
  path.join(ROOT, 'src/pkjs/status-bars/domain/known-values.js'),
  path.join(ROOT, 'src/pkjs/page/status-bars/value-cards.js'),
  path.join(ROOT, 'src/pkjs/page/settings/phone-messages.js'),
  path.join(ROOT, 'src/pkjs/page/status-bars/plugin-value-page.js'),
  // The status slots' Icon rows (window.SlotIconPage): their list and pictures, which bind
  // SlotIcons and PluginValuePage while its body runs.
  path.join(ROOT, 'src/pkjs/page/status-bars/slot-icon-page.js'),
  // The app slots' dialogs (window.AppSlotsPage), which bind PluginValuePage, ValueCards, AppSlots,
  // KnownValues and the Plugin value's domain files while their body runs.
  path.join(ROOT, 'src/pkjs/page/status-bars/app-slots-page.js'),
  // The Status bars tab's pinned preview (binds PixelIcon, StatusSlotIcons and PluginValuePage
  // while its body runs; reads StatusLineCatalog, OnDemand, VIEW_CYCLE, PreviewSvg and the
  // slot-text chain above at render).
  path.join(ROOT, 'src/pkjs/page/status-bars/preview-status-bars.js'),
  // The Graphs tab's Health pane preview (reads PreviewSvg and ResolveInk).
  path.join(ROOT, 'src/pkjs/page/health/preview-health.js'),
  // The tab bar's glyphs (tab.icon), into the same registry.
  path.join(ROOT, 'src/pkjs/page/settings/tab-icons.js'),
  // The Watchface tab's watch: every view as the watch draws it, from the layout's seats
  // (view-cycle.js), the status bars' slots and the graph previews above.
  // The watch's clock digits (window.ClockGlyphs, generated by scripts/gen-clock-glyphs-page.js),
  // which preview-watch.js draws its clocks with.
  path.join(ROOT, 'src/pkjs/page/layout/clock-glyphs.generated.js'),
  // Where the watch places each band of a view (window.WatchLayout), on view-cycle.js' seats:
  // it binds VIEW_CYCLE while its body runs, and preview-watch.js binds it while its own does,
  // so it sits between the two — test/page/settings/config-page-bundle.test.js pins the order.
  path.join(ROOT, 'src/pkjs/page/layout/watch-layout.js'),
  path.join(ROOT, 'src/pkjs/page/layout/preview-watch.js'),
  // Add a screen's legend of what a screen's graphs draw: it binds window.PreviewWatch,
  // GraphStylesPage, PreviewForecast, PreviewHealth, PreviewRadar, ForecastMetrics and PreviewSvg
  // while its body runs, so it follows them all, and screens-page.js binds window.ScreenLegend
  // while its own runs, so it precedes that.
  path.join(ROOT, 'src/pkjs/page/layout/screen-legend.js'),
  // The pollen source a Provider reads (window.PollenDays, sourceOf), which the pollen
  // dialogs describe. It reads nothing at load; when-resolvers.js binds it while its body
  // runs, so it precedes that file — test/page/settings/config-page-bundle.test.js pins the order.
  path.join(ROOT, 'src/pkjs/weather/domain/pollen-days.js'),
  // The schema's when resolvers (PConf.whenResolvers: lineRow, onDemandPlaced,
  // defaultViewLacksOnDemand, tempAxisLineDrawn, pollenSource). They bind window.LineStyle,
  // window.DrawFrom, window.OnDemand, window.ForecastAxis, window.PollenDays and VIEW_CYCLE
  // while their own body runs, so they follow all six;
  // they register while it runs and are asked at render time. Dropping the file throws
  // nothing: an unregistered when-leaf reads false, so every Draw from, Visible values and
  // graph-scale row would silently never show on a real phone (and the Alerts notes
  // would read every item as placed nowhere) while every
  // Node test passed through blocks.js' require() — test/page/settings/config-page-bundle.test.js pins
  // its register() calls into the page.
  path.join(ROOT, 'src/pkjs/page/settings/when-resolvers.js'),
  // The Forecast tab's line resolvers (the metric and style pickers' options, and the
  // hints of the scale, Visible values, Wind graph scale and Draw from rows). They bind
  // window.LineStyle, window.LineAlert, window.DrawFrom and window.StripeLevels while
  // their own body runs (the stripe hints are written at load), so they follow all four;
  // they read nothing of blocks.js. Dropped, nothing throws: the metric and style pickers
  // silently offer no options and those rows lose their hints on a real phone, while every
  // Node test passes through blocks.js' require() — test/page/settings/config-page-bundle.test.js pins
  // the order and its registrations into the page.
  path.join(ROOT, 'src/pkjs/page/forecast-graphs/forecast-hints.js'),
  path.join(ROOT, 'src/pkjs/page/settings/blocks.js'),
  // The Alerts tab's resolvers (its rows' summaries and badges, the Shows on
  // grids' rows, a bar's Alerts row). They bind PConf.thresholdLevels, which blocks.js
  // publishes while ITS body runs, so they follow it; before it, the page throws at boot.
  // Dropped, nothing throws: the card's rows and the grids silently lose everything these
  // resolvers answer, while every Node test passes through blocks.js' require() —
  // test/page/settings/config-page-bundle.test.js pins the file after blocks.js and its registrations
  // into the page.
  path.join(ROOT, 'src/pkjs/page/alerts/alerts-page.js'),
  // The Alerts tab's Countdowns (window.CountdownPage: the card's rows, Add a plugin countdown and
  // each countdown's dialog). It binds CountdownPlugins, CountdownSettings, OnDemand, Screens,
  // PhoneMessages, PluginValuePage and the kit while its body runs, all above.
  path.join(ROOT, 'src/pkjs/page/alerts/countdown-page.js'),
  // The Watchface tab's shared Night hours (its resolvers, onChange hooks and onSubmit).
  path.join(ROOT, 'src/pkjs/page/theme/night-hours.js'),
  // defaults-policy.js assigns window.DefaultsPolicy, which wizard-finish.js binds while its
  // own body runs, so it comes first. test/page/settings/config-page-bundle.test.js pins every rule id into
  // the generated page: a Node test takes the require() branch and would not notice it missing.
  path.join(ROOT, 'src/pkjs/page/settings/defaults-policy.js'),
  // The Watchface tab's screens (the Screens card, the screen editor overlay, Setup's Rain
  // radar picker, the modes worked out on Save). After screens.js and preview-watch.js
  // (reads window.Screens and window.PreviewWatch at load), and ahead of the wizard, which
  // writes its screens through it (window.ScreensPage) and shares its overlay pattern.
  path.join(ROOT, 'src/pkjs/page/layout/screens-page.js'),
  // The setup wizard's parts, each publishing a window global that wizard.js binds while its own
  // body runs (test/page/settings/config-page-bundle.test.js pins them ahead of it): its styles, the Screens
  // step's data (reads window.Screens), the forecast step (reads the line, Draw from, axis, ink,
  // theme-flip, span and sample modules and preview-forecast.js, all above), the finishing
  // defaults (reads DefaultsPolicy and StatusLineCatalog) and the Tomorrow.io card (reads
  // COUNTRY_DEFAULTS).
  path.join(ROOT, 'src/pkjs/page/settings/wizard/wizard-css.js'),
  path.join(ROOT, 'src/pkjs/page/settings/wizard/wizard-screens.js'),
  path.join(ROOT, 'src/pkjs/page/settings/wizard/wizard-forecast.js'),
  path.join(ROOT, 'src/pkjs/page/settings/wizard/wizard-finish.js'),
  path.join(ROOT, 'src/pkjs/page/settings/wizard/wizard-upsell.js'),
  path.join(ROOT, 'src/pkjs/page/settings/wizard/wizard.js'),
  path.join(ROOT, 'src/pkjs/page/settings/onbuild.js'),
  // key-test.js must precede its three consumers (window.KeyTest factory).
  path.join(ROOT, 'src/pkjs/page/weather/keys/key-test.js'),
  path.join(ROOT, 'src/pkjs/page/weather/keys/owm-key-test.js'),
  path.join(ROOT, 'src/pkjs/page/weather/keys/tomorrowio-key-test.js'),
  path.join(ROOT, 'src/pkjs/page/weather/keys/rainbow-key-test.js'),
  path.join(ROOT, 'src/pkjs/notices/domain/news-protocol.js'),
  path.join(ROOT, 'src/pkjs/page/notices/news.js'),
  // support.js must FOLLOW news.js: it appends its header button into the
  // .news-hdr-left group news.js builds.
  path.join(ROOT, 'src/pkjs/page/settings/support.js'),
  path.join(ROOT, 'src/pkjs/page/theme/theme-convert.js'),
  path.join(ROOT, 'src/pkjs/page/status-bars/reset-status-defaults.js'),
  // The warnings: what each one says (window.WarningTexts, which binds the status bars',
  // the countdowns' and the keys' modules above while its body runs), then their icon in
  // the header and their list (warnings-panel.js), which reads WarningTexts at load and
  // KeySources, CountdownPage, PhoneMessages and PConf.keyStatus as it draws. The icon
  // goes in at onReady, after the bell and the mug news.js and support.js put in at load.
  path.join(ROOT, 'src/pkjs/notices/domain/warning-texts.js'),
  path.join(ROOT, 'src/pkjs/page/notices/warnings-panel.js'),
  // The card of new features to try (block 'featureTips', the Watchface tab's first card,
  // above the pinned watch). It reads nothing at load. Dropped, nothing throws: the block is unregistered
  // and the card never shows — test/page/settings/config-page-bundle.test.js pins its
  // registration into the page.
  path.join(ROOT, 'src/pkjs/page/notices/feature-tips-panel.js'),
  // The Weather tab kit (live graphs / 5-day / saved locations), ten
  // files. Order is load-bearing within the group for all but
  // vendor-suncalc.js (window.SunCalc is read lazily at render time, so it
  // only has to be somewhere in the bundle): each of the others publishes a
  // window global its dependents read at IIFE time — weather-tab-model.js →
  // WeatherTabModel (read by data/readouts/charts); weather-tab-icons.js and
  // weather-tab-readouts.js → read by charts; weather-tab-interact.js →
  // WeatherTabInteract, whose settle curve weather-tab-css.js bakes into its
  // stylesheet string; and weather-tab.js reads five of them (Model, Data,
  // Charts, Css, Interact) while its own top-level body runs.
  path.join(ROOT, 'src/pkjs/page/theme/vendor-suncalc.js'),
  // The day's condition rule, which weather-tab-model.js reads at load (window.DailyCondition).
  path.join(ROOT, 'src/pkjs/weather/domain/daily-condition.js'),
  path.join(ROOT, 'src/pkjs/weather/domain/weather-tab-model.js'),
  path.join(ROOT, 'src/pkjs/weather/adapter/weather-tab-data.js'),
  path.join(ROOT, 'src/pkjs/page/weather/weather-tab/weather-tab-icons.js'),
  path.join(ROOT, 'src/pkjs/page/weather/weather-tab/weather-tab-readouts.js'),
  path.join(ROOT, 'src/pkjs/page/weather/weather-tab/weather-tab-charts.js'),
  path.join(ROOT, 'src/pkjs/page/weather/weather-tab/weather-tab-interact.js'),
  path.join(ROOT, 'src/pkjs/page/weather/weather-tab/weather-tab-css.js'),
  path.join(ROOT, 'src/pkjs/page/weather/weather-tab/weather-tab.js'),
  // The Watchface tab's presets (page/settings/saved-presets-page.js: the switcher, block
  // 'presetSwitcher', the Presets card's New preset, block 'presetsNew', and the My presets and
  // Discover presets windows, blocks 'myPresets' and 'discoverPresets', saved-presets-window.js).
  // The private settings (window.PrivateSettings) bind StatusLineCatalog, PluginValueSlots,
  // WeatherTabModel, CountdownPlugins and CountdownSettings while their body runs, so they follow
  // all five; the packer the presets come in and leave in (window.TextPack, lib/text-pack.js),
  // which reads nothing at load; the saved presets' shape (window.SavedPresets), which binds
  // PrivateSettings, PluginValues and TextPack (the list and a preset's text, packed) while its body
  // runs; the dark Chance of rain re-tune (window.PrecipColors, migrations/precip-colors.js), which
  // binds LineStyle and GraphStyles,
  // from further up, while its body runs; the migrations a preset's values take as it is applied
  // or imported (window.SavedPresetMigrations, migrations/saved-presets.js), which binds
  // PrecipColors, the body it runs, while its own body runs; what a preset holds
  // (window.SavedPresetsLook, saved-presets-look.js), which binds SavedPresets,
  // SavedPresetMigrations, PrivateSettings and PConf.platform while its body runs (with the status
  // bars' catalog, the goals' kinds and the graphs' forms, window.StatusLineCatalog, StatusThresholds and
  // GraphStyleForms, from further up); which preset is on (window.SavedPresetsOn,
  // saved-presets-on.js), which binds SavedPresets, PrivateSettings and SavedPresetsLook while its
  // body runs; the window (window.SavedPresetsWindow, saved-presets-window.js), which binds
  // SavedPresets and the screens' VIEW_CYCLE, Screens, ScreenFrame and ScreensPage, from further
  // up, while its body runs; and then the presets' page, which binds SavedPresetsOn,
  // SavedPresetsWindow, SavedPresetsLook, SavedPresets, PrivateSettings and ScreensPage while its
  // body runs.
  // Without the presets' page nothing throws: the blocks are unregistered and the switcher never
  // shows. Without a file it binds, it throws as it loads or the switcher as it draws; without a
  // migration's, Apply and Import throw, or the page does as it loads.
  // The app's presets (settings/domain/app-presets.js) stay on the phone, which hands the page
  // every one of them, packed apart from the list (userData.appPresets: saved-presets.js packList).
  // test/page/settings/saved-presets-page.test.js pins them all into the page, in this order,
  // and applies and imports a preset there.
  path.join(ROOT, 'src/pkjs/settings/domain/private-settings.js'),
  path.join(ROOT, 'src/pkjs/lib/text-pack.js'),
  path.join(ROOT, 'src/pkjs/settings/domain/saved-presets.js'),
  path.join(ROOT, 'src/pkjs/settings/domain/migrations/precip-colors.js'),
  path.join(ROOT, 'src/pkjs/settings/domain/migrations/saved-presets.js'),
  path.join(ROOT, 'src/pkjs/page/settings/saved-presets-look.js'),
  path.join(ROOT, 'src/pkjs/page/settings/saved-presets-on.js'),
  path.join(ROOT, 'src/pkjs/page/settings/saved-presets-window.js'),
  path.join(ROOT, 'src/pkjs/page/settings/saved-presets-page.js')
];

function run() {
  return build.writeGenerated({ out: OUT, appFiles: APP_FILES });
}

if (require.main === module) {
  console.log('wrote ' + run() + (build.minifies() ? '' : ' (PCONF_MINIFY=0: the page\'s script is not minified)'));
}

module.exports = { run: run, APP_FILES: APP_FILES };
