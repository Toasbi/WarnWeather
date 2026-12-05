# Releasing

RELEASE.md is the release checklist for WarnWeather that covers how a release is cut, what each release needs besides the code, and how to refresh the store assets.

## Automatic GitHub releases (Release Please)

`.github/workflows/release-please.yml` manages releases:

1. Merge conventional commits into `main`.
2. Release Please opens or updates a release PR that bumps the version in
   `package.template.json` (`$.version`).
3. Merge the release PR. That tags the release.
4. The workflow creates a GitHub release and uploads `build/warnweather.pbw`.

The commit prefixes decide the version bump, so they matter. The weather plugins are
versioned on their own: release-please skips commits that touch only `plugins/` (see
`plugins/README.md`).

If the `.pbw` build fails after the tag is cut, the release is published without its `.pbw`,
and running the failed job again builds nothing, because release-please has already tagged it. Merge the
fix to `main`, then run *Release Please* by hand on `main` (Actions → Release Please → Run
workflow) with the release's tag, e.g. `v2.6.0`. That run builds `main`, uploads its `.pbw` to
that release, and stops if `main` is at another version.

Supabase goes out before the app. The app POSTs to the rainbow-nowcast proxy, so any `supabase/`
change a release depends on must be merged and deployed (the *Deploy Supabase* run on `main` green)
before the `.pbw` is uploaded, whether by merging the release PR or to the appstore.

## Release notification requirements

### Boot toast (feature releases only)

A feature release needs a `release-notifications.json` entry keyed by the exact new version
string (e.g. `"1.4.0"`), with a non-empty `title` and `body`. It is the upgrade "what's new"
toast. The toast interrupts the user on first launch after
an upgrade, so it is kept for releases that give them something to do, and kept short (the
owner, 5 Dec 2026: "keep it short"): a title that names the main features, and a body of one or
two sentences, about 160 characters, that names the watches a feature is not on and ends on
"Open the settings to see what's new." when the release brings tips:

| Release | Version shape | Toast entry |
|---------|---------------|-------------|
| Feature (`feat:`) | `x.y.0` | **Required**: the release PR fails CI without one |
| Fix-only (`fix:`) | `x.y.z`, z > 0 | **Optional**: omit it and nothing shows |

The *Release Notification Required* workflow
(`.github/workflows/release-notification-required.yml`, running
`scripts/check-release-notification.js`) enforces this. It validates an entry that is
present at any version: a half-filled one fails, because `prepare-package.sh` throws on it.

Leaving the entry out of a patch is safe: `prepare-package.sh` injects
`pkg.releaseNotification` only when the manifest holds the version being built, and
the watch shows the newest *unseen* entry at or below the running version. So
1.13.1 → 1.13.2 shows nothing, while 1.13.0 → 1.13.2 still shows the 1.13.1 toast
that user never saw.

Watch for `Release-As:` pinning a feature to a patch version. The check reads the version,
not the commits, so it does not ask for a toast on that release, which needs one most. Add
the entry by hand then.

A `Release-As: x.y.z` trailer pins the next version. Its commit has to change a file outside
`plugins/`: release-please skipped an empty one (`git commit --allow-empty`, 3.2.4's first
try) and kept proposing the feature bump.

Preview the copy locally with `forceShowReleaseNotificationOnBoot` in `src/pkjs/dev-config.js`
([DEV.md](DEV.md#debug-flags-srcpkjsdev-configjs)).

### Feature tip (a feature the user has to switch on)

The settings page opens on a card, "New in this update", that names what is new and says how
to switch it on, with a Show me button that opens the dialog or the tab it is set in. It is
for a feature the user only gets by changing a setting, such as the watch battery's days
left. What changes on its own needs no tip: the toast and the news row say that.

Few tips, each a group (the owner, 5 Dec 2026: "less is more.. We don't want to spam them.. Bundle
and group most things"): a release adds one tip per place the user goes to, such as its new
status bar slots or the Weather dialog, not one per feature, and three or four at most. Features
share a tip only where they reach the same watches (its `when`), so one place can need two tips.
A feature too small for a tip of its own joins another and keeps its own step, as 3.5.0's Pollen
slot joined the weather models. Add them to `TIPS` in `src/pkjs/notices/domain/feature-tips.js`,
on top of the list:

- `id` names the tip in each install's storage. Never reuse or rename one.
- `since` is the release that brings the feature.
- `title` fits one line. `html` says in two or three sentences where the setting is and what
  to pick, in the page's own words for its tabs, rows and options: each feature of a group gets
  its step.
- `open` is the dialog (`sheet`) or the tab (`tab`) Show me opens.
- `when(env)` limits the tip to the watches and phones that can use the feature.

An install sees the tips it has not seen yet, three at most at a time, until its Got it is
saved. A fresh install sees none. `test/notices/domain/feature-tips.test.js` fails on a tip
whose dialog or tab the page does not have, or whose text runs long. `PREVIEW_TIPS=1 mise
preview-config` shows the card on a desktop. Drop a tip a few feature releases after its
own, or fold it into a newer one that says the same (3.5.0's Plugin value tip took in 3.4.0's).
A dropped tip that a release shipped goes into `RETIRED_IDS`, so its `id` is never used again.

### News row (every release)

Every release needs a row in the `public.news` Supabase table, the hosted news backend behind
the News popup (the bell) of the settings screen. It is separate from the boot toast and has no
feature/patch exemption: patches need the row too, and **nothing in CI enforces it**, so check
it yourself at release time.

Leave `target_version` `NULL`. `NULL` shows the row to every watch whatever version it runs,
so release news is also the nudge to update. An exact version string like `'1.9.2'` limits a
row to watches on that build; use it only for version-specific notices, e.g. "this build
broke X, update".

The toast is one or two sentences of about 160 characters; the news `body_md` is the release's
changelog list (the changelog style below). Title it `"What's new in <version>"` and use only the supported
markdown subset (`**bold**` section headers, `- ` bullets, `*italic*`, `[text](https://…)`
links; see `src/pkjs/page/notices/news.js`). The schema is in `supabase/schemas/news.sql`.

To add it (Supabase project `uorytkglrxbafryiugpu`): insert one row per release with
`execute_sql`, title `What's new in <version>`, `target_version` NULL, and the body in dollar
quotes (`$b$…$b$`) with plain `\n` line breaks. Select the row back to check it. The body
is that version's appstore changelog with bold headings, as the changelog style below describes.

### Changelog style

The appstore changelog and the news body are one short list, in the shape Red Hat's open source
projects give their release notes (the owner, 5 Dec 2026: "keep it short. Use redhat open source
projects as template how to show a changelog list"), summarized here so every session works
from it. Podman's `RELEASE_NOTES.md` groups a release's notes by type, Cockpit's release notes
name each change by the area it is in, and the Red Hat supplementary style guide
(https://redhat-documentation.github.io/supplementary-style-guide/) sets the order of the types.

- The list is for the user: what they notice, not the commit log, newest release first.
- Groups, in this order and only those that apply: `New features`, `Changes`, `Deprecated`,
  `Removed`, `Known issues` and `Bug fixes`.
- Each item is the area the user knows, a colon, and what is new or what changed, in a few
  words, with no full stop (Cockpit's form): `Status bars: countdowns to your next event`. The
  area is a part of the watch or of the settings page as it is named there: Status bars, Alerts,
  Weather, Graphs, Clock, Radar, Settings. One item per feature, present tense, and no "you can
  now", "new", "added" or "improved" (the group says it), no marketing words, exclamation marks,
  settings path, how-to or second sentence.
- `Bug fixes` items say what works again or no longer goes wrong (`Rain alert: shows again
  after the phone reconnects`); small fixes and settings-page polish are one last `Minor fixes`
  line. `Known issues` items say what goes wrong and the way around it.
- Changes count against the release users had: `Changes`, `Removed` and `Bug fixes` name only
  what that release already had. A feature new in this release is one `New features` item with
  everything about it (its icons turning to the moon at sunset are part of the new slot, not a
  `Changes` item), and a bug in something that never shipped is no `Bug fixes` item. When a
  release replaces one that users barely had (3.2.1 for 3.2.0), its notes cover everything
  since the release before and leave the skipped one out.
- An item not on Pebble Classic or Steel ends with `*`, a Pebble Time 2 only item with `**`, and
  the list ends with a blank line and only the footnotes it used: `* Not on Pebble Classic or
  Steel` and `** Pebble Time 2 only` (a lone `*` or `**` prints as is). Other limits stay in
  parentheses: `(color watches)`, `(Android)`.

The appstore changelog has plain-line headings. The news body has the same items under bold
headings, with a blank line between the groups: `news.js` renders `**bold**`, `*italic*`,
`[text](https://…)` links and `- ` bullets only, so no `#` headings and no sub-bullets. The
shape to match (the news body):

```
**New features**
- Status bars: countdowns to your next calendar event**
- Status bars: Moon phase and Day length slots*

**Changes**
- Status bars: the Pollen slot works with every weather provider

**Bug fixes**
- Minor fixes

* Not on Pebble Classic or Steel
** Pebble Time 2 only
```

Write the changelog and the toast for users, not from the diff. List
individually only what a user can act on: a feature they can use, or a bug that affected the
watchface itself. Group everything else (settings-screen polish, internal refactors, small
fixes) into one `Minor fixes` line, or leave it out. A polish-only patch gets that one line,
not an itemized list of cosmetic tweaks. Keep the tone factual and short: no filler
reassurances ("nothing you need to change on your end") and no generic sign-offs ("more on
the way", "message me anytime").

## Developer portals

- [Rebble Developer Portal](https://dev-portal.rebble.io/
)
- [Pebble Developer Dashboard (RePebble)](https://developer.repebble.com/dashboard)

## Screenshots and store assets

The store listing copy is in [STORE_LISTING.md](STORE_LISTING.md). The commands, their
arguments and the scene set are in [DEV.md](DEV.md#store-screenshots).

1. Capture the five chosen store configs on every platform with
   `scripts/capture-store-shots.sh <version>` ([DEV.md](DEV.md#store-screenshots)).
2. Upload each platform's five raw PNGs from `screenshot/<version>/store/<platform>/` to that
   platform in the appstore, which wants at least one screenshot per supported platform. Its
   banner is `resources/banner-<platform>.png` (720 × 320, one per platform).
3. Composite the README hero shots from the store captures with `mise composite <version>`
   ([DEV.md](DEV.md#readme-hero-shots), which also says where the device frames come from).
4. When the UI or the scene set changed, refresh the README showcase GIF: run
   `scripts/capture-showcase.sh <version>`, then `scripts/assemble-showcase-gif.sh <version> <platform>`
   per platform ([DEV.md](DEV.md#showcase-gif-readme-hero)). Point the README's three
   `screenshot/<version>/showcase/*-showcase.gif` links at the new version and commit the GIFs.
