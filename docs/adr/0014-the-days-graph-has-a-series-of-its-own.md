# The days graph has a series of its own

On the Pebble Time 2, Forecast length gains 3 days and 5 days: a days graph in 3-hour steps. It
reads a weather series of its own, `DAYS_SERIES_UINT8`, beside the hourly one. The graph style's
hours byte says which series a style draws. Every weather provider gets it: its own forecast as
far as it reaches, Open-Meteo for the rest. Emery's inbox grows to 1536 B. This amends ADR 0004
(the forecast span is the data).

## Context

- The owner, on the settings canvas (row 8, versions 70 to 85) and in the plan doc (6 Dec): 3 days
  and 5 days; "most forecasts don't have hourly forecast longer than 3 days. so we will use the
  next bigger unit ..probably 3 hours"; the rain bars "need to be perfectly spaced.. never
  different pitch"; 3 days "It's okay if it doesn't match perfectly at the end"; "I'd prefer if
  everybody can get the daily summary and we fill it up with open meteo data"; emery's inbox to
  1536 B: "yes".
- The watch picks the hourly graph's grid from the hour count alone (`forecast_span.h`: 2..14,
  15..26, 27..68). 3 days in 3-hour steps is 25 values, 5 days 41: both land in an hourly class.
  ADR 0004 rejected a watch-side span setting, so the step needs a signal of its own.
- Every graph style shares the one hourly series. A screen can show a days graph while another
  shows today's 24 hours, so the 3-hour steps can't replace the hours.
- The hourly step is written into the watch as 3600 s in several places: `slot_x.h`
  `SLOT_X_STEP_S`, `forecast_grid.c` `forecast_grid_fill_axis_span`, the `forecast_end`
  calculation and `day_lines_draw`.
- Emery's heaviest weather bundle is 1097 B of a 1280 B inbox (`test/repo/inbox-size.test.js`).
- Hourly reach: Open-Meteo, DWD, Bright Sky, met.no (6-hourly after about 2.5 days), tomorrow.io
  and Yandex reach 5 days.
- OpenWeatherMap's One Call hourly list stops at 48 hours (`provider-readings.js` `hours: 48`).
  The same key's free 5 day / 3 hour forecast reaches 5 days in 3-hour steps; the Weather tab
  already merges it (`weather-tab-data.js` `fetchOwm`). One Call's response carries 8 days of
  daily forecast too.
- Weather Underground's adapter asks for 48 hours (`wunderground.js`, v1 `hourly/48hour`;
  `hours: 49`). The key it uses, the one wunderground.com's own pages carry (`scrapeApiKey`),
  reaches much further: asked on 6 Dec for a test place, it answered v1 `hourly/240hour` (240
  hours), v3 `hourly/2day`, `10day` and `15day`, and v3 `daily/5day` and `daily/10day`. The daily
  forecast's `temperatureMax` for today reads null in the evening; `calendarDayTemperatureMax`
  doesn't.

## Decision

### The graph style says it is a days graph

- A style's record byte [0] (`GS_HOURS`) holds 72 for 3 days and 120 for 5 days. Any value over
  68 (`FORECAST_MAX_ENTRIES`) makes the style a days graph of hours / 24 days, drawn from the days
  series. The stored Forecast length options are `'72'` and `'120'` beside `'12'`, `'24'` and
  `'48'` (`forecast-span-hours.js`); they show on emery only.
- A days graph draws High and low On graph or Off. The setting doesn't offer On axis at 3 days or
  5 days, and the phone packs a stored On axis as On graph there.

### The days series on the wire

One tuple, `DAYS_SERIES_UINT8`, in a weather category of its own, `days` (`weather-categories.js`,
its last-sent cache in `storage-keys.js`). The phone sends it only while a screen shows a days
graph, and only when its bytes change; an empty tuple clears it.

| Bytes | What |
| --- | --- |
| [0] | n, the values per trend, 2 to 41 |
| [1] | the step in hours: 3 |
| [2] | the trends sent, one bit each, in this order: bit 0 the temperature, 1 SECOND, 2 THIRD, 3 FOURTH, 4 FIFTH, 5 the spare trend, 6 the rain bars |
| [3..6] | the first value's time: today's local midnight, uint32 LE epoch seconds |
| [7..8] | the lowest temperature over the series, int16 LE, °F (as `TEMP_MIN`) |
| [9..10] | the highest, int16 LE, °F (as `TEMP_MAX`) |
| [11..] | n bytes for each trend sent, in bit order, 0..250 as the hourly trends (`FORECAST_TREND_FULL_SCALE`) |

- The trends follow the hourly series' slots: a days style's record map [3..6] reads them as it
  reads the hourly ones. The phone sends the union of the shown days styles' lines.
- n is the days' steps plus the steps that reach the right edge, plus the vertex past it (below):
  26 for 3 days, 41 for 5 days. A longer days style serves a shorter one.
- The largest tuple: 11 + 7 × 41 = 298 B, 305 B with its header.

### What the phone sends

- A domain module (`weather/domain/days-series.js`, no runtime calls) builds the steps from the
  hourly buckets. Value i of a line (the temperature and the other trends) is its value at
  start + 3i hours, the vertex the watch draws there, as an hourly graph's value i is its hour's.
  The rain bar between vertex i and i + 1 holds the highest rain chance and the summed rain of
  those three hours. Today's hours before now come from the day record the status bars already
  keep.
- OpenWeatherMap's series past One Call's 48 hours comes from its own 5 day / 3 hour forecast,
  one request more while a screen shows a days graph.
- Weather Underground asks v3 `hourly/10day` (45 KB; v1 `hourly/240hour` is 166 KB) and v3
  `daily/5day` in place of v1 `hourly/48hour` while a screen shows a days graph or Daily summary.
- So every provider but two reaches 5 days with its own forecast: tomorrow.io's free plan ends
  118 hours from now and OpenWeatherMap's 3-hourly forecast 120, a few hours short of the fifth
  day's end. Where an answer stops short of the days' end, whatever the provider, the source plan
  (`source-plan.js` `daysStep`, the fetch's last step) fills the rest with one Open-Meteo request
  for the same place, as it fills DWD's UV; its answer serves 3 hours, as the UV fill's does. The
  fill is kept apart (`daysFill`) and joined only into what the days read: the hourly payload,
  the day records and the status bars keep the provider's own hours. Each series joins where its
  own values end, and only one that reaches the temperature's last hour. Setup › Data sources
  lists it under Other sources ("End of day 5"), and the calls a day count it by each provider's
  declared reach. Open-Meteo is declared already for air quality.
- The filled temperature, feels-like and dew point are eased over the 12 hours after the join, by
  the difference at the join (`days-fill.js` `join`), so the curve shows no step. Rain, chance,
  wind, conditions, cloud and pressure are taken as sent. A failed fill is never fatal: the days
  end where the forecast does.
- met.no's 6-hour tail is spread into hours past 68 as `metno.js` `hourlyTail` does up to 68.

### What the watch draws

- A days mode inside `forecast_layer.c`, not a new layer: it reuses the dataset, the temperature
  fit, night shading, the bars and the clip. The step becomes an argument where the hourly code
  writes 3600 s; host tests pin today's hourly grid before that change, so today's graphs stay
  pixel-identical.
- Columns: a whole number of pixels a step, the most that fit 8 steps a day into the plot's
  width W: pitch = floor(W / (days × 8)). 5 days: 5 px, 40 px a day, 200 px. 3 days: 8 px, 64 px
  a day, 192 px. The days start at the plot's left edge, and the graph runs on to the right edge
  into the next day, as the 24 h graph runs past its last hour. The rule lives in a pure header
  beside `forecast_span.h`, host-tested, with a JS mirror for the preview.
- Every gap is the 24 h graph's: a 1 px tick column with a 1 px pad each side, so each tick and
  each midnight line stands in the middle of its gap, and the bar takes the rest: 2 px at 5 px a
  step, 5 px at 8 px (the owner, 7 Dec, on 3 px bars with 2 between, whose ticks stood at one
  side of the gap: "Ticks, gaps between bars, and bars should always be perfectly equally").
- Under the zero row: a 7 px tick at each midnight and a 5 px tick every 6 hours. Under them, each
  whole day's weekday, Gothic 18 (bold with Bold values, amendment of 2026-12-12), centered in its
  day, where an hourly graph has its hours.
- The nights are hatched and each midnight gets a line, as on the hourly graph. Each night repeats
  today's sunset and sunrise (`SUN_EVENTS`), which move under 2 minutes a day.
- Hours before now are drawn in the past color, as the hourly graph does.

### The inbox

- Emery's inbox grows from 1280 B to 1536 B (`app_message.c`), at the owner's word: the days
  series is a feature-sized tuple with no home on the settings message, and emery has 128 KB of
  app RAM. Every other watch keeps its inbox and never receives the tuple.
- `test/repo/inbox-size.test.js` reserves the days series' and Daily summary's largest tuples
  (ADR 0015) beside today's heaviest bundle until their code exists, then adds them to
  `buildHeaviestBundle`.

## Rejected

- A step signal in `NUM_ENTRIES` or in a Clay bit: one series can't serve an hourly and a days
  graph on two screens.
- Days data in the hourly series past 68 hours: 120 hours of hourly bytes per trend is three
  times the 3-hourly 41.
- Offering 3 days and 5 days only with providers that reach them: the owner wants every user to
  get them.

## Consequences

- A screen set with a days graph sends up to 305 B more weather, only when the days change; a
  refresh that changes only today's graph leaves the days category out.
- An OpenWeatherMap user with a days graph makes one request more a fetch, and a Weather
  Underground user one more (the daily forecast), its hourly answer growing from 48 hours to 10
  days. A tomorrow.io or OpenWeatherMap user's fill asks Open-Meteo about once or twice a day.
- Emery's inbox takes 256 B more heap.

## Amendment, 2026-12-07: 3 days and 5 days are a screen's length (ADR 0016)

3 days and 5 days are lengths a screen sets on its forecast graph's row in the screen editor, not
a graph style's. A days graph is a style at 3 or 5 days on a screen, and its record (a style at a
length) carries 72 or 120 in byte [0]. The days series serves the days graphs the screens show
(`graph-styles.js` `daysShown`), so one style can draw 24 hours on one screen and 5 days on
another. A style's High and low On axis draws On graph on a screen at 3 or 5 days and On axis on an
hourly one; the graph's dialog offers On axis by the length of the screen it was opened from.

## Amendment, 2026-12-12: the weekdays follow Bold values

The owner, 12 Dec: "when I have bold values generally enabled, then the day names below a 3 or 5
forecast are not bold". While Bold values is on, the weekdays under a days graph print in Gothic 18
Bold, as the graph's high and low and its grid lines' numbers do (`forecast_layer.c`
`days_labels_draw`, `s_numbers_bold`; the settings page's pictures through `preview-forecast.js`
`drawDaysAxis`). Every name the watch prints (strftime's `%a`, English: the app sets no locale)
stays inside its day: the widest, Mon and Wed, are 28 px in Gothic 18 Bold, and a day at 5 days is
40 px, since a days graph has no axis strip. An hourly graph's hour labels keep their regular face.
