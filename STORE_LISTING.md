# WarnWeather Pebble appstore listing

## Full description (plain text, paste as is)

```
WarnWeather is a weather watchface for Pebble, inspired by ForecasWatch2.
Up to three screens, switched with a wrist flick. Highly customizable, with a settings page that previews your watch.

FORECAST
- Hourly forecast graph: temperature plus up to four lines*
- Rain, clouds, UV, wind, gusts, pressure, feels-like, dew point
- 12, 24 or up to 66 hours ahead, or 3 or 5 days*, with day/night shading
- Fully customizable lines and colors*
- Grid lines for the temperature*
- Daily summary: each day's weather and high and low, side by side or stacked, lined up with the graph*
- Multiple weather providers and models, regional and worldwide
- Pollen across Europe

ALERTS*
Icons that show only when something needs your attention:
- Rain on its way, with a countdown
- Countdowns to your next calendar event or timer, a flight, train, match or parcel
- Wind, gusts, UV, air quality, pollen, moon phase
- Low battery, Bluetooth lost, quiet time
- Your own warn levels and colors
- Shrink or dismiss a big alert with a flick

RAIN RADAR*
- Rain for the next 2 hours
- Clouds, sun and lightning

STATUS BARS
- Weather: condition, temperature, high and low, humidity, wind, UV, air quality, pollen
- Sun and moon: sunrise and sunset, dawn and dusk, day length, moon phase
- Date, week, city, countdown to a date
- Steps, sleep, distance, heart rate*
- Watch and phone battery*
- Values from your phone's apps: tides, Netatmo, Hue, Google Home, stocks or any plugin*

HEALTH*
- Steps, sleep and heart rate for the last 24 hours

CALENDAR
- Two or three weeks, with holidays for 150+ countries

WATCH
- Rectangular and round screens: on the Pebble Round 2 the graph sits in the middle
- Dark, light and black & white themes, with a night theme
- 12h/24h, clock color
- Battery saver hours, night backlight*

SETTINGS
- Live preview of your watch
- Presets: save how your watch looks, switch between looks, and share them as text; try ones that come with the app, made for your watch*
- 5-day forecast for your saved places
- Warnings when something needs fixing

* Depends on your watch model.

If you like this watchface, press the ❤️ button. You can support its development at
https://www.buymeacoffee.com/toaster2.
```

## Screenshots

The store needs at least one screenshot per supported platform, so all five configs are
captured on every platform (aplite, basalt, diorite, emery, flint, gabbro): 30 files, grouped per
platform for upload.

Each config is a fixture bundling its own settings + weather/radar data:

| Label | Config | Fixture |
| ----- | ------ | ------- |
| `1-calendar` | Calendar view, white rain bars, precipitation line, fill off | `store-calendar` |
| `2-radar-multicolor` | Radar view, multicolor radar + rain bars | `berlin` |
| `3-wind-gust` | Wind speed line with dotted gust line | `windy` |
| `4-radar-white-wind` | Radar view (white radar) + yellow wind line with dotted gust | `store-wind-radar` |
| `5-precip-uv` | Precipitation line (filled) with dotted UV index line, multicolor rain bars | `precip-uv` |

`berlin` and `store-wind-radar` auto-tap into the radar view; the others stay on the
calendar/forecast view. On the black-and-white platforms (aplite, diorite, flint) the
multicolor and yellow settings render in black and white.

Capture everything in one go:

```
scripts/capture-store-shots.sh v1.0.0
```

Output goes to `screenshot/v1.0.0/store/<platform>/<label>.png`, for example
`store/emery/1-calendar.png`. Upload each platform's five files to that platform in the
store listing.
