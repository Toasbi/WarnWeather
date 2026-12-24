# Settings sit with the part of the watchface they change

The settings page has four tabs, Weather, Watchface, Alerts and Setup, where it had six. All of
the look is on the Watchface tab, in four panes: Screens, Status bars, Graphs and Style. Each
piece of a screen opens its settings from where the user sees it: its row in the screen editor,
and its row in the pane that lists its kind. Every setting keeps its key, its choices and its
stored value. Where ADR 0015 to 0018 name a tab, the Status bars and the Graphs tab are now panes.

## Context

- The owner, 24 Dec: "Get the whole picture how features work together, and then try to find a
  easy to understand ui, that can still offer all the customization that you want. Also don't take
  my word for it, find the correct wording for modern and easy to ui and then apply it".
- How the features fit together (`CONTEXT.md`): a watchface has up to three screens. A screen is a
  stack of pieces: the Watch bar, the Calendar, the Clock, status bars, a graph, Daily summary. The
  screens share the bars, the graphs, the clock's and the calendar's settings. Alerts show at the
  edges of the bars. The weather sources feed all of it, and a preset keeps the look of all of it.
- The page was cut by kind of setting instead. One screen's settings were on three tabs. The
  clock's and the calendar's were in the last cards of a Watchface tab over three phone screens
  long (2,457 px with three screens), and nothing in the screen editor led there. Rain radar and Health had a pane
  each with next to nothing in it.
- The rules this follows, each read at its source on 24 Dec:

| Rule | Source |
| --- | --- |
| A tab bar has 3 to 5 places, named in one word where possible | Material 3, Navigation bar; Apple HIG, Tab bars |
| Closely related views switch by a segmented control, separate parts of an app by the tab bar; about 5 segments at most on a phone, each named by a noun | Apple HIG, Segmented controls |
| Tabs within a page hold one topic's narrower parts, and fewer are better | NN/g, "Tabs, Used Right" |
| Options for a screen belong on that screen, "where they're discoverable and convenient" | Apple HIG, Settings |
| "Place frequent contextual preferences close to the feature it affects" | Android, Settings pattern |
| "Place a dependent setting below the setting on which it depends" | Android, Settings pattern |
| Titles are brief and meaningful, never vague ("General settings"); they don't start with a verb like set or enable, and don't repeat the section's title | Android Open Source Project, Settings guidelines |
| A setting two places need gets one screen of its own, with an entry from each | Android Open Source Project, Settings guidelines |
| Under a row that opens a screen, show its status, not an explanation | Android Open Source Project, Settings guidelines |
| Hide options behind an Advanced fold only when there are at least 3 of them | Android Open Source Project, Settings guidelines |
| Show the few options that matter first and the rest on request, two levels at most | NN/g, "Progressive Disclosure" |
| Text contrasts 4.5:1 or more with its ground, a target is 24 by 24 px or more, and a control's spoken name holds its visible text | WCAG 2.2, 1.4.3, 2.5.8 and 2.5.3 |
| A row of tabs is one stop for the keyboard, and the arrow keys move in it | WAI-ARIA, Tabs pattern |

## Decision

- **Tabs** (`page/settings/schema.js`): Weather, Watchface, Alerts, Setup. Watchface is what a
  preset keeps, Alerts is when the watch speaks up, Setup is where the data comes from and how the
  settings page behaves. aplite has no Alerts, so it has three.
- **Watchface's panes**: Screens (the screens, the presets, switching between screens), Status
  bars, Graphs (the forecast graphs, the rain radar, the health graph) and Style (what all screens
  have in common: theme, text, the clock, the calendar, the night). The page opens on Screens, and
  the phone's Back returns there first.
- **One dialog for each piece**, with a picture of the piece pinned at its top: the clock, the
  calendar, the rain radar and the health graph got one, as the bars, the graphs and Daily summary
  had. It opens from the piece's Edit in the screen editor and from its row in its pane. Where
  there is more than one screen, the dialog says that all screens share its settings.
- **Edit** is on every row of the screen editor whose piece has something to set.
- **A row that opens a dialog says what is set** ("Week starts on Monday · Holidays: Germany"),
  not what the dialog is for.
- **More options hides three rows or more.** One or two rows show in place.
- **A counter shows only at its limit** ("All 5 metrics in use"), when it explains why nothing can
  be added.
- **An explanation stands once, where it is needed.** Which alerts make room first is on the
  Alerts tab's first card, not in 12 dialogs. The note on an alert's default levels stands under
  its slider.
- **A reset sits in its card's header and asks first**, naming what changes and what doesn't.
- **A switch greys every row it turns off**, a slider too. A row that still does something without
  it stays live: a weather alert's levels, with the slot's Alert highlighting off.
- **Everyone can read and reach it.** A button drawn smaller than 24 px takes a tap beside it. Text
  on a color the user picks is black or white, whichever contrasts more. The pane switcher works
  with the arrow keys. Pinch zoom stays off: allowing it would make an iPhone zoom into each text
  field, whose text is under 16 px.
- **Setup's cards** are Location, Data sources, Units, Settings page and Help & support, then Privacy
  & credits and Advanced, folded. There is no Misc: how this page looks and behaves is a card of
  its own. A setting that depends on another stands under it: the Air quality scale under its
  source, the Feels-like formula in the Weather dialog.

## Considered options

- **Six tabs with better names.** The pieces of one screen would stay spread over three of them.
- **One long Watchface page without panes.** Its cards alone would be 2,770 px long with three
  screens on the Pebble Time 2, and Android's guidelines call for sub-screens from 15 settings.
- **Alerts inside Status bars.** They show there, but the Alerts tab's order is the order of
  importance on the watch across all bars, and an alert has levels, a look and days of its own.

## Consequences

- No migration: nothing stored moved. The same settings opened and saved on the page before and
  after come out identical on every watch.
- Links go to a section's or a dialog's id (`sectionLink`, a tip's `open`), never to a tab, so the
  tips and warnings of earlier versions keep working. The tab ids `watch` and `graphs` are gone.
- A new setting of one piece goes into that piece's dialog. A setting that changes several pieces
  at once goes to Style.
- `test/helpers/schema-places.js` and `clickTab('watchface:bars')` name a pane in tests, and
  `clickTab` fails for a tab the page doesn't offer.
