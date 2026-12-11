# Recorded provider answers

Real answers the days tests (`../days-fetch.test.js`) map, trimmed to the fields the adapters
read. Both are for Freiburg (47.99, 7.85), recorded 2026-12-06 at 23:47 UTC, the tests' clock.

| File | Request | Licence |
|------|---------|---------|
| `metno-freiburg-complete.json` | met.no Locationforecast 2.0 `/complete?lat=47.99&lon=7.85`: 88 time steps from 23:00 UTC, the hourly run and the 6-hourly tail | MET Norway, CC BY 4.0 |
| `bright-sky-freiburg-days.json` | Bright Sky `/weather?lat=47.99&lon=7.85&date=2026-12-06T23:00Z&last_date=2026-12-12T02:00Z`: 124 hourly records (DWD MOSMIX) | DWD data, CC BY 4.0 (Bright Sky, MIT) |

Open-Meteo refused the recording (HTTP 429), so its test and the keyed providers' (OpenWeatherMap,
Weather Underground, tomorrow.io, Yandex) build answers shaped like theirs in the test file.
