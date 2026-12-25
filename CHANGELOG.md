# Changelog

What each WarnWeather release brings, newest first, as users read it: each entry is the
release's `public.news` row body (the settings page's News popup) and, with plain-line
headings, its appstore release notes. Write the next entry like these (RELEASE.md, Changelog
style). The weather plugins keep changelogs of their own (`plugins/*/CHANGELOG.md`).

## 3.9.1 (2026-12-25)

```
**Changed**
- Lower battery use*
- No more update notices on the watch

**Fixed**
- Minor fixes

* Not on Pebble Classic or Steel
```

## 3.9.0 (2026-12-25)

```
**Added**
- Edit button for each screen's clock, calendar and rain radar*

**Changed**
- Fewer tabs on the settings page, with Status bars and Graphs under Watchface
- Shorter texts on the settings page

**Fixed**
- Minor fixes

* Not on Pebble Classic or Steel
```

## 3.8.0 (2026-12-23)

```
**Added**
- Temperature line with its own colors below freezing and in the heat (color watches)

**Changed**
- Clearer text and screen reader support on the settings page

**Fixed**
- Wrong high, low and grid lines when another screen shows feels-like**
- Minor fixes

** Pebble Time 2 only
```

## 3.7.4 (2026-12-19)

```
**Fixed**
- Daily summary icon moving above the stacked high and low**
- Grid line values on one side of 3- and 5-day graphs**
- Minor fixes

** Pebble Time 2 only
```

## 3.7.3 (2026-12-18)

```
**Fixed**
- Updated onboarding**
- Minor fixes

** Pebble Time 2 only
```

## 3.7.2 (2026-12-15)

```
**Fixed**
- Forecast graph showing one grid line where two fit**
- Minor fixes

** Pebble Time 2 only
```

## 3.7.1 (2026-12-14)

```
**Fixed**
- Forecast graph squeezed to the bottom with grid lines**
- Minor fixes

** Pebble Time 2 only
```

## 3.7.0 (2026-12-13)

```
**Added**
- Presets for your watch's look

**Changed**
- Smoother graph lines and clearer rain bars
- Screens named Default, Flick 1 and Flick 2*

**Fixed**
- Minor fixes

* Not on Pebble Classic or Steel
```

## 3.6.1 (2026-12-12)

```
**Fixed**
- Daily summary dropping its weekdays at 5 days**
- Settings picture of Daily summary not matching the watch**
- Minor fixes

** Pebble Time 2 only
```

## 3.6.0 (2026-12-11)

```
**Added**
- 3-day and 5-day forecast graphs**
- Daily summary with each day's weather icon, high and low**
- Grid lines with their values on the forecast graph**

**Changed**
- Many more ready-made screens in Add screen*
- Graph settings split up for easier use: each screen sets its own length, high and low, and day/night shading**
- Updated short forms for the weather condition

**Fixed**
- Minor fixes

* Not on Pebble Classic or Steel
** Pebble Time 2 only
```

## 3.5.0 (2026-12-06)

```
**Added**
- Countdowns to a flight, a train, a match, the next tide, a parcel, or a timer**
- Your next calendar event counts down in the Watch bar**
- A flick can shrink a big alert to its icon, and two flicks in a row dismiss it**
- The moon's phase at the edge of a status bar, at full and new moon or every day*
- Tide, Stock, Weather station, and Smart home slots show what your apps read*
- Moon phase and Day length slots, and dawn and dusk in the Sunrise/sunset slot*
- Humidity and Precipitation amount slots*
- A Today's high and low slot**
- Slots with a fixed icon, such as temperature, wind, or steps, can show an icon of your choice or none*
- A choice of Open-Meteo's weather models
- The settings warn you when something keeps the watch from showing what you set up

**Changed**
- A Plugin value slot shows up to 4 values, with your own text and an icon*
- The Plugin value slot can show your complications from the Pebble app*
- A Plugin value slot whose values come from an app with its own slot moves to that slot*
- One Bold values switch replaces each slot's and alert's Bold row, and it also bolds the forecast graph's high and low*
- The Pollen slot works with every weather provider
- The pollen alert works with every weather provider*

**Fixed**
- Minor fixes

* Not on Pebble Classic or Steel
** Pebble Time 2 only
```

## 3.4.1 (2026-11-25)

```
**Fixed**
- The phone's Back in the settings closes just the dialog or list on top and keeps what you changed in it
- With nothing open, Back goes back to the tab the settings opened on, then asks before leaving changes not saved
- Minor fixes
```

## 3.4.0 (2026-11-23)

```
**Added**
- A status slot can show a plugin value, such as your phone's network type from the Pebble app*

**Changed**
- The Watch battery can now go in any slot of any status bar*

**Fixed**
- The phone's logs, which can end up in bug reports, no longer show your location or the places you typed
- Minor fixes

* Not on Pebble Classic or Steel
```

## 3.3.0 (2026-11-23)

```
**Added**
- Each weather value, such as feels-like or wind speed, can come from a provider of its own
- The settings show how many weather calls a day your choices make
- The Watch battery slot can show how many days the watch has left, with the Muninn app*
- An Icon + text look shows the watch battery's icon and percentage side by side*
- The Phone battery slot now works on iPhone, through the Pebble app
- The settings page can be black, to match the Pebble app's Black theme
- After an update, the settings page opens on a card of new features, each with a Show me button

**Changed**
- The City slot shows the current weather's icon by default*
- Readings your provider lacks, like Yandex's cloud cover and air pressure, now come from Open-Meteo
- Each battery is one slot, and its Look picks the icon, the text or both*
- A date that does not fit its slot takes a shorter format before it is cut*
- Starting the watchface or saving the settings makes fewer weather calls

**Fixed**
- Minor fixes

* Not on Pebble Classic or Steel
```
