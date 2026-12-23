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

### Feature tip (feature releases only)

The settings page opens on a card, "New in this update", that names what is new and says how
to switch it on, with a Show me button that opens the dialog it is set in, or its tab with the
card it is set in brought into view. It is for a feature the user only gets by changing a
setting, such as the watch battery's days left. What changes on its own needs no tip: the toast
and the news row say that.

The card is kept for feature releases (`x.y.0`). A patch release brings no tip, even for a
switch it adds; its changelog and news row name it (the owner, 12 Dec 2026: "this is reserved
for big features").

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
- `open` is the dialog (`sheet`) Show me opens, or the card (`section`) the feature sits in, by
  its section's `id` in `src/pkjs/page/settings/schema.js`: Show me brings that card into view, on
  its tab and pane, and opens it where it folds. Name a card every watch and phone the tip is for
  shows.
- `when(env)` limits the tip to the watches and phones that can use the feature.

An install sees the tips it has not seen yet, three at most at a time, until its Got it is
saved. A fresh install sees none. `test/notices/domain/feature-tips.test.js` fails on a tip
whose dialog the page does not have, whose card does not show on a watch the tip is for, or
whose text runs long. `PREVIEW_TIPS=1 mise preview-config` shows the card on a desktop. Drop a
tip a few feature releases after its own, or fold it into a newer one that says the same (3.5.0's
Plugin value tip took in 3.4.0's).
A dropped tip that a release shipped goes into `RETIRED_IDS`, so its `id` is never used again.

### The app's presets (3.7.0)

From 3.7.0 the presets tip, `README.md` and `STORE_LISTING.md` promise presets that come with the
app, which the settings page's Discover presets shows, each watch its own
(`src/pkjs/settings/domain/app-presets.js` forWatch):

- First the owner's own marked `first: true` in `ENTRIES` of `app-presets.js`, on the watch each was
  saved on: WarnWeather creator's daily, on the Pebble Time 2.
- Then those made for each watch: the look of the owner's Keep it simple with screens from Add a
  screen's cards, then a few of them again with the Bitham clock and Bold values off (Elegant), in
  `src/pkjs/settings/domain/app-presets.generated.js`, which `node scripts/gen-app-presets.js`
  writes from the settings page itself; never edit it by hand. Run the script after a change to Add
  a screen's cards, to Keep it simple or to a look setting's default:
  `test/settings/domain/app-presets-generated.test.js` fails while the module is stale. aplite gets
  none, and its Presets card no Discover presets row.
- Then the owner's others, in `ENTRIES` of `app-presets.js`, each its text as a preset's Copy gives
  it, shown on the watch it was saved on (all five are the Pebble Time 2's).

Each watch's presets pack within `saved-presets.js` `APP_ROOM`
(`test/settings/domain/app-presets.test.js`), which the settings URL budget counts them at; they
ride apart from the user's list, whose room is its own on every watch. To add more than that holds,
raise `APP_ROOM` within the URL budget (`test/settings/adapter/settings-url-budget.test.js`). The
*Release Notification Required* workflow also runs `scripts/check-app-presets.js`, which fails a
release at or past the presets tip's `since` while no watch has app's presets and one of the three
still promises them. Before that release the version is the last one's, so the branch passes
(`test/scripts/check-app-presets.test.js` runs the check in `mise test` too) while the presets are
still to come. To pass, make the presets or add the owner's to `ENTRIES`, or take the promise out of
the three texts.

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

`CHANGELOG.md` holds every release's notes, newest first, and is the style to follow (the
owner, 6 Dec 2026: "check how the previous changelogs are written.. adhere to that style").
Write the next entry like the ones there, and add it at the top in the same change that
prepares the release.

- The list is for the user: what they notice on the watch or the settings page, not the
  commit log.
- Groups, in this order and only those that apply: `Added`, `Changed`, `Fixed`.
- Each item is a short phrase of a few words, as the appstore's own notes word them (the owner,
  11 Dec 2026, pointing at the store's changelog page: "use that reference"), with no full stop
  and no area prefix: `Fewer weather calls on start-up and save`, `Redrawn status bar icons`,
  `Watch battery in any status slot`, `Clock cut off in Quick View`. Name a setting or slot as
  the page labels it. No marketing words, exclamation marks, settings path or how-to. Say what
  a feature is, not what it does or how (the owner, 14 Dec 2026, of a presets line that said
  what you can do with them: "way too detailed still"): `Presets for your watch's look`.
- `Changed` and `Fixed` name only what the release users had already had. A feature new in
  this release is one `Added` item, and a bug in something that never shipped is no `Fixed`
  item. Small fixes and settings-page polish are one last `Minor fixes` line (the owner, 14 Dec
  2026: "smaller Bugfixes can be omitted"), and a release with nothing else to fix still ends
  `Fixed` with it.
- An item not on Pebble Classic or Steel ends with `*`, one only the Pebble Time 2 and the Pebble
  Round 2 have with `**`, and the list ends with a blank line and only the footnotes it used:
  `* Not on Pebble Classic or Steel` and `** Pebble Time 2 and Round 2 only` (a lone `*` or `**`
  prints as is). Other limits stay in parentheses: `(color watches)`, `(Android)`,
  `(Pebble Time 2)`.

The news body has the headings in bold (`**Added**`), with a blank line between the groups:
`news.js` renders `**bold**`, `*italic*`, `[text](https://…)` links and `- ` bullets only, so
no `#` headings and no sub-bullets. The appstore takes the same list with plain-line headings.

Keep the tone factual and short: no filler reassurances ("nothing you need to change on your
end") and no generic sign-offs ("more on the way", "message me anytime"). A polish-only patch
gets the one `Minor fixes` line, not an itemized list of cosmetic tweaks.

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
   banner is `resources/banner-<platform>.png` (720 × 320, one per platform; the Pebble Round 2's,
   `banner-gabbro.png`, is still to be made).
3. Composite the README hero shots from the store captures with `mise composite <version>`
   ([DEV.md](DEV.md#readme-hero-shots), which also says where the device frames come from).
4. When the UI or the scene set changed, refresh the README showcase GIF: run
   `scripts/capture-showcase.sh <version>`, then `scripts/assemble-showcase-gif.sh <version> <platform>`
   per platform ([DEV.md](DEV.md#showcase-gif-readme-hero)). Point the README's three
   `screenshot/<version>/showcase/*-showcase.gif` links at the new version and commit the GIFs.
