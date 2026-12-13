// src/pkjs/settings/domain/migrations/registry.js
//
// THE migration ledger: every one-time fixup that moves an installed Clay blob onto a
// newer shape, in RUN order. clay-migrations.js runs it; the bodies live next door,
// one file per release or feature. A new migration is one entry here (append it) plus
// one body.
//
// An entry is { key, markOn, markOnReset, run }, with presets where it says so:
//   key          Its marker (storage-keys.js). APPEND-ONLY: a shipped marker string is
//                the on-flash record that the entry ran, so it is never reused, renamed
//                or renumbered.
//   markOn       'now': the marker is set right after this boot's save, whether or not
//                the entry asked for a send.
//                'ack': when the entry asks for a send, the marker waits for the Clay
//                ACK (the runner's commitDeferredMarkers, which index.js hands the
//                scheduler as onClayAck), so a session in which no Clay send lands
//                re-runs the entry on the next boot. With no send it is set now.
//   markOnReset  "Reset watchface" marks it done (clay-settings.js resetAll, handed
//                clay-migrations.js RESET_SAFE_MARKERS): the entry would misread a blob
//                the page saves between the reset and the next boot.
//   run          (blob, ctx) -> {changed, send}. Mutates the parsed blob in place and
//                never touches storage; ctx is described on clay-migrations.js
//                runMigrations.
//   presets      true on an entry whose body re-tunes look values a saved preset holds
//                too (a built-in colour moved, say): the settings page runs it over the
//                values of a preset saved before its release as it applies or imports one,
//                so the preset can't bring the old values back (migrations/saved-presets.js,
//                which lists these entries with their release; its test holds the two
//                lists together). Such a body reads no ctx and changes only the look's
//                values, in the form it finds them. Absent on every other entry.
//
// The ORDER is load-bearing where an entry says so. Entries later in the list see the
// blob as the earlier ones left it, exactly as when each one saved before the next read.

var KEYS = require('../storage-keys');
var onboarding = require('./onboarding.js');
var holidays = require('./holidays.js');
var statusSlots = require('./status-slots.js');
var radar = require('./radar.js');
var graphColors = require('./graph-colors.js');
var lightTheme = require('./light-theme.js');
var lineStyles = require('./line-styles.js');
var v124 = require('./v1_24.js');
var alertDefaults = require('./alert-defaults.js');
var screens = require('./screens.js');
var bold = require('./bold.js');
var precipColors = require('./precip-colors.js');

module.exports = [
    // 1.20.0. Marks on every boot that finds it unset, fresh installs included (see the
    // body). resetAll clears it with the blob, so the next boot is fresh and the wizard
    // reopens.
    { key: KEYS.ONBOARDING_EXISTING_INSTALL_MIGRATION_KEY, markOn: 'now', markOnReset: false,
      run: onboarding.migrateExistingInstallOnboarded },
    // Ahead of the white-to-toggle move: an all-white set is the old DEFAULT, not
    // "holidays off". This move takes the holiday colour off white first, so the next
    // one leaves holidays on.
    { key: KEYS.WEEKEND_HOLIDAY_COLOR_MIGRATION_KEY, markOn: 'ack', markOnReset: false,
      run: holidays.migrateWeekendHolidayColors },
    { key: KEYS.HOLIDAY_WHITE_TO_TOGGLE_MIGRATION_KEY, markOn: 'ack', markOnReset: false,
      run: holidays.migrateHolidayWhiteToToggle },
    { key: KEYS.HOLIDAY_REGION_KEY_MIGRATION_KEY, markOn: 'now', markOnReset: false,
      run: holidays.migrateHolidayRegionKeys },
    { key: KEYS.STATUS_LINE_HEALTH_DEFAULTS_MIGRATION_KEY, markOn: 'now', markOnReset: false,
      run: statusSlots.migrateStatusLineHealthDefaults },
    { key: KEYS.STATUS_TOP_RIGHT_BATTERY_MIGRATION_KEY, markOn: 'now', markOnReset: false,
      run: statusSlots.migrateStatusTopRightBattery },
    { key: KEYS.RADAR_VIEW_MODE_MIGRATION_KEY, markOn: 'now', markOnReset: false,
      run: radar.migrateRadarProviderToMode },
    // Marks now though it can ask for a send (see clay-migrations.js on the scheduler).
    // Reset-safe: it turns a stored '' into the default because '' used to mean
    // "default"; after a reset the next blob is seeded with the default, so a '' saved
    // before the next boot is a deliberate clear it must not undo.
    { key: KEYS.NORAIN_DEFAULT_TEXT_MIGRATION_KEY, markOn: 'now', markOnReset: true,
      run: radar.migrateEmptyNoRainText },
    { key: KEYS.CARRIED_GRAPH_NIGHT_TINT_MIGRATION_KEY, markOn: 'now', markOnReset: false,
      run: graphColors.migrateCarriedGraphNightTints },
    // MUST run after the carried-tint release above, and the reason is not the obvious
    // one. A carried tint holds the FILL's colour, so the release detects it by
    // `night === fill`. The re-tune rewrites the Fill cell (it holds a superseded value)
    // but NOT the Night cell (which holds the fill's colour, not the Night's superseded
    // one) — breaking that equality. Run second, the release can no longer see the carry
    // and the stale colour survives as a fake pick. Verified for wind with a fill picked
    // to Inchworm, the old light default: carried-first lands Night on the built-in
    // (FFAA55), re-tune-first strands it on AAFF55 reading as a deliberate choice.
    { key: KEYS.LIGHT_GRAPH_COLOR_RETUNE_MIGRATION_KEY, markOn: 'ack', markOnReset: false,
      run: lightTheme.migrateLightGraphColorRetune },
    { key: KEYS.LIGHT_SOLID_BARS_MIGRATION_KEY, markOn: 'ack', markOnReset: false,
      run: lightTheme.migrateLightThemeSolidBars },
    { key: KEYS.GRAPH_NIGHT_COLORS_MIGRATION_KEY, markOn: 'ack', markOnReset: false,
      run: graphColors.migrateGraphNightColorsResend },
    // Asks for no send: it only rewrites the style of a line that is off, which the
    // watch never draws (and whose wire byte already resolves to the new default —
    // line-style.js lineStyleValue). A line that IS drawn and now resolves differently is
    // the stripe-rule resend's job, below. Reset-safe: the next blob is seeded with the
    // new default 'x', so a 'stripeTop' saved before the next boot was picked.
    { key: KEYS.FIFTH_LINE_STYLE_DEFAULT_MIGRATION_KEY, markOn: 'now', markOnReset: true,
      run: lineStyles.migrateFifthLineStyleDefault },
    { key: KEYS.STRIPE_METRIC_RULE_RESEND_MIGRATION_KEY, markOn: 'ack', markOnReset: false,
      run: lineStyles.migrateStripeMetricRuleResend },
    // 1.24.0: the alert levels (the highlight toggles, the warn look, the rain window's
    // Off, the seed pairs, the temperature separator; v1_24.js ALERT_LEVELS_STEPS).
    // After the radar provider -> mode move: its rain-window step reads radarMode. Marks
    // now though it asks for a send on every existing install (see clay-migrations.js on
    // the scheduler). Reset-safe: the next blob is seeded with the 1.24.0 defaults, and
    // what the page saves before the next boot reads like the 1.23 shapes these steps
    // convert: a highlight switched OFF with its pair kept would come back ON, a
    // seed-equal pair dragged there would go blank, a blank warn colour (auto) would read
    // as the old no-outline state, a picked 'slash' would become the bar.
    { key: KEYS.ALERT_LEVELS_MIGRATION_KEY, markOn: 'now', markOnReset: true,
      run: v124.migrateAlertLevels },
    // 1.24.0: the status bars move onto On demand (the ticks carried over from the
    // 1.23.2 battery and quiet-time switches, Rain placed for 'Rain alert only', the dev
    // branch's alert keys deleted). Marks now though it asks for a send on every
    // existing install (see clay-migrations.js on the scheduler). Reset-safe: the next
    // blob is seeded with the On demand defaults, and a list or a side saved before the
    // next boot is the 1.24.0 page's own pick.
    { key: KEYS.ON_DEMAND_MIGRATION_KEY, markOn: 'now', markOnReset: true,
      run: v124.migrateOnDemand },
    // 1.24.0: "Rainbow (own key)" stored as radarProvider 'rainbowkey', the 1.23.1 pair
    // ('rainbow' + rainbowOwnKey) folded in and rainbowOwnKey deleted. After the radar
    // provider -> mode move, which can write radarProvider; nothing else here reads
    // either key. Asks for no send: neither key is on the wire. Reset-safe: the seeded
    // blob holds no rainbowOwnKey and the page no longer saves one, so there is nothing
    // left for it to move.
    { key: KEYS.RAINBOW_OWN_KEY_SOURCE_MIGRATION_KEY, markOn: 'now', markOnReset: true,
      run: radar.migrateRainbowOwnKeySource },
    // 2.0.1: the alert defaults (a weather warn look filled, an alert's Look Icon + value)
    // on every install. After the 1.24.0 warn-look move, whose stored 'outline' it takes
    // back. Marks now though it can ask for a send (see clay-migrations.js on the
    // scheduler). Reset-safe: the next blob is seeded with these defaults, and a look the
    // page saves before the next boot is a pick.
    { key: KEYS.ALERT_DEFAULTS_MIGRATION_KEY, markOn: 'now', markOnReset: true,
      run: alertDefaults.migrateAlertDefaults },
    // 2.6.0: screens (the custom layout's keys, the modes worked out from them,
    // radarEnabled). After the On demand and alert-default moves: the modes it works out
    // read the rain alert's ticks. Marks now though it can ask for a send (see
    // clay-migrations.js on the scheduler). Not reset-safe: the blob a reset seeds holds a
    // preset, which the next boot moves like any other.
    { key: KEYS.SCREENS_MIGRATION_KEY, markOn: 'now', markOnReset: false,
      run: screens.migrateToScreens },
    // 3.0.0: an existing install keeps the Forecast bar's and the top row's slots it
    // showed when their defaults changed. Asks for no send (the watch already shows
    // them). Reset-safe: after a reset the next boot is a fresh install, whose slots take
    // the new defaults, and a blob the page saves before it holds the slots already.
    { key: KEYS.SLOT_DEFAULTS_2_7_MIGRATION_KEY, markOn: 'now', markOnReset: true,
      run: statusSlots.keepSlotDefaults27 },
    // 3.3.0: the city slot's weather icon on for every install (an existing one stores an
    // explicit false, seeded by the old default). Once: a later switch-off stays. Asks for
    // no send (citySlotIcon rides the weather bake, which the next fetch runs). Reset-safe:
    // the next blob is seeded with the new default, and a false saved before the next boot
    // is a pick.
    { key: KEYS.CITY_SLOT_ICON_MIGRATION_KEY, markOn: 'now', markOnReset: true,
      run: statusSlots.migrateCitySlotIconOn },
    // 3.3.0: each battery's two slot items are one with a Look. A slot holding an old item
    // ('batteryPct', 'phoneBatteryPlain') takes the merged one in its Text look, the phone
    // battery's per slot. Asks for no send: the line bakes as it did. Reset-safe: no blob
    // saved after a reset can hold an old item, since the page no longer offers one.
    { key: KEYS.BATTERY_SLOTS_MERGE_MIGRATION_KEY, markOn: 'now', markOnReset: true,
      run: statusSlots.mergeBatterySlots },
    // 3.5.0: the Plugin value's settings are each slot's own. Each slot holding the item takes
    // the one set every such slot showed. Asks for no send: the lines bake as they did.
    // Reset-safe: the blob a reset seeds holds no shared set, and the page no longer saves
    // one. Before plugin-value-source.js init, which moves the value read for that set into
    // the slots' own reads.
    { key: KEYS.PLUGIN_VALUE_SLOTS_MIGRATION_KEY, markOn: 'now', markOnReset: true,
      run: statusSlots.movePluginValueIntoSlots },
    // 3.5.0 too: a Plugin value slot's values and slot text. Each slot that kept the settings before
    // them takes its pick as its one value and its label as its words where it printed it (by the
    // value the phone kept, ctx pluginValues), and each plugin the shortest Updates of its slots. After the move into slots above, which writes the slots'
    // settings this one reads. Asks for no send: the lines bake as they did. Reset-safe: the blob a reset seeds
    // holds none of the old settings, and the page no longer saves them.
    { key: KEYS.PLUGIN_VALUE_TEXT_MIGRATION_KEY, markOn: 'now', markOnReset: true,
      run: statusSlots.movePluginValueOntoValues },
    // 3.5.0 too: a Plugin value slot whose values all come from one app WarnWeather gives a slot of
    // its own moves to that slot (the owner's Q4), keeping what it showed: its values, text, Look
    // and icon, read as often. A calendar slot stays: the Calendar has no slot of its own. Tide's
    // Updates goes: the Tide slot reads Tide every 6 hours, which no row sets. After the move onto
    // values above, whose values it reads. Asks for no send: an app slot bakes as the Plugin value
    // slot did. Reset-safe: the blob a reset seeds holds no Plugin value slot, and one the page
    // saves before the next boot is the user's pick.
    { key: KEYS.APP_SLOTS_MIGRATION_KEY, markOn: 'now', markOnReset: true,
      run: statusSlots.moveAppValuesIntoAppSlots },
    // 3.5.0 too: a slot that holds the Chance of precipitation, the Cloud cover or the Next event,
    // which the release's test builds offered, is Empty. Asks for no send: the next bake packs it
    // Empty. Reset-safe: the blob a reset seeds holds none of them, and the page no longer offers
    // them. A test build that ran it before the Next event went keeps that code, which the bake packs
    // Empty all the same and the page replaces with the slot's default once the slot's row shows.
    { key: KEYS.RETIRED_SLOTS_MIGRATION_KEY, markOn: 'now', markOnReset: true,
      run: statusSlots.emptyRetiredSlots },
    // 3.5.0 too: Bold is one setting. The Bold card's All turns the Bold values switch on, anything else
    // off, and every slot's, alert's and countdown's own Bold goes. Marks now though it can ask
    // for a send (see clay-migrations.js on the scheduler). Reset-safe: the blob a reset seeds
    // holds none of the old settings, and the page no longer saves them.
    { key: KEYS.BOLD_ALL_VALUES_MIGRATION_KEY, markOn: 'now', markOnReset: true,
      run: bold.migrateToBoldAllValues },
    // 3.7.0: Chance of rain's dark colours re-tuned (the owner, 12 Dec: "everybody"). Each of the
    // three still on its old built-in takes the new one, in the flat keys and in every graph; a
    // colour the user picked stays. After the carried-tint release, as the light re-tune is, and
    // for its reason: a carried old fill would strand its night cell as a pick. Always a send,
    // marked on the ACK (light-theme.js's header). Reset-safe: the next blob is seeded with the
    // new colours, so an old one the page saves before the next boot is a pick. A saved preset
    // from before 3.7.0 (a dev build's, or a text made then) holds the old colours: it takes the
    // re-tune as it is applied or imported (presets).
    { key: KEYS.DARK_PRECIP_COLORS_MIGRATION_KEY, markOn: 'ack', markOnReset: true, presets: true,
      run: precipColors.migrateDarkPrecipColors }
];
