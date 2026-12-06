# WarnWeather Pebble appstore listing

## Full description (plain text, paste as is)

```
WarnWeather is a weather watchface for Pebble, inspired by ForecasWatch2.

FORECAST
- Hourly forecast graph: temperature plus up to four lines*
- Rain chance and amount, clouds, UV, wind, gusts, pressure, feels-like, dew point
- Lines, stripes, dots or bars, with your own colors*
- 12 to 66 hours ahead* and up to six graphs*
- Day/night shading
- Weather from one provider, or a provider of its own for any reading
- Open-Meteo with the weather model you pick, such as your country's own
- Pollen with every provider: across Europe, or in Germany with DWD

ALERTS*
Icons that appear only when something needs your attention:
- Rain on its way, with a countdown
- A flick can shrink a big alert to its icon, two dismiss it (Pebble Time 2)
- Wind, gusts, UV, air quality, pollen
- Low battery, Bluetooth lost, quiet time
- The moon's phase, at full and new moon or every day
- Your own warn and danger levels and colors

RAIN RADAR*
- Rain for the next 2 hours, in 5-minute steps
- Clouds, sun and lightning

STATUS BARS
- Weather condition, temperature, air quality, wind, UV, sunrise and sunset, pollen
- Today's high and low (Pebble Time 2), humidity, precipitation amount*
- Moon phase, dawn and dusk or all four turns of the sun in the sunrise slot, day length*
- Date, week, city with weather icon, countdown
- Steps, sleep, distance, heart rate*
- Watch battery as icon, text or both, with days left from the Muninn app*
- Phone battery as text, with or without its icon*
- Slots for your apps: your next event, the next tide, your Netatmo station, your Hue lights or Google Home devices, a share price*
- Plugin values for any other app, like your phone's Wi-Fi or a complication you set in the Pebble app: up to four in a slot, in your own words, a time as a countdown if you like, as text or with one of 48 icons, in as many slots as you like*
- Countdowns from plugins on your phone: your next event, flight, train or metro, a date in the Countdowns app, La Liga kick-off, high or low water, cheapest or greenest electricity, a parcel's last hours in its locker, your timer, or a focus or break (Pebble Time 2 for now)
- Your own icon or none for temperature, wind, steps and the other slots with a fixed icon*
- Name your own bars and place them on any screen*

HEALTH*
- Steps, sleep and heart rate chart for the last 24 hours

CALENDAR
- Two or three weeks, with holidays for 150+ countries

WATCH
- Up to three screens, switched with a wrist flick*
- Dark, light and black & white themes, with a night theme
- 12h/24h, clock color, smooth digits*
- Battery saver hours, night backlight*

SETTINGS
- Live preview of your watch
- 5-day forecast for your saved places
- Light, dark or black theme
- What's new after an update
- Warnings when something needs fixing, like a missing API key or no location

* Depends on your watch model.

If you like this watchface, press the ❤️ button. You can support its development at
https://www.buymeacoffee.com/toaster2.
```

## Screenshots

The store needs at least one screenshot per supported platform, so all five configs are
captured on every platform (aplite, basalt, diorite, emery, flint): 25 files, grouped per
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
