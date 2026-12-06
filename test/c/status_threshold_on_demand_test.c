#include <stdio.h>
#include <string.h>
#include "status_threshold_fixtures.h"

// Host test for the On demand bytes of the thresholds blob
// (appendix/status_threshold.c): the item cells, one byte per item with a side per
// bar; the defaults a blob without them reads (the Watch Status Bar's, nothing
// elsewhere); and the Battery byte, its warn level and Look. The rest of the blob is
// status_threshold_test.c's; the fixtures both share are status_threshold_fixtures.h.

// The On demand cells [38 + item]: one byte per OdItem, 2 bits per bar at bits
// 2 * bar (top 0-1, forecast 2-3, radar 4-5, health 6-7), 0 none / 1 left / 2 right
// / 3 reserved (none). A 49-B blob honours every cell, an explicit none too.
static void on_demand_cell_tests(void) {
    uint8_t blob[THRESH_SETTINGS_BYTES];
    memset(blob, 0, sizeof(blob));
    int n = sizeof(blob);
    expect("cells.offset_pinned", THRESH_ON_DEMAND_OFFSET, 38);
    expect("cells.bars", THRESH_BAR_COUNT, 4);
    expect("cells.items", OD_ITEM_COUNT, 11);
    expect("cells.moon_last", OD_MOON, OD_ITEM_COUNT - 1);
    expect("cells.side_values", OD_SIDE_NONE * 100 + OD_SIDE_LEFT * 10 + OD_SIDE_RIGHT, 12);
    // All zero: nothing anywhere, the Watch Status Bar too.
    for (int bar = 0; bar < THRESH_BAR_COUNT; bar++) {
        for (int item = 0; item < OD_ITEM_COUNT; item++) {
            expect("cells.zero_none", side_of(blob, n, bar, item), OD_SIDE_NONE);
        }
    }
    // Rain: top right, forecast left, radar the reserved 3, health right.
    blob[THRESH_ON_DEMAND_OFFSET + OD_RAIN] = (uint8_t)(OD_SIDE_RIGHT
        | (OD_SIDE_LEFT << 2) | (3 << 4) | (OD_SIDE_RIGHT << 6));
    expect("cells.rain_top", side_of(blob, n, THRESH_BAR_TOP, OD_RAIN), OD_SIDE_RIGHT);
    expect("cells.rain_forecast", side_of(blob, n, THRESH_BAR_FORECAST, OD_RAIN), OD_SIDE_LEFT);
    expect("cells.rain_radar_reserved", side_of(blob, n, THRESH_BAR_RADAR, OD_RAIN), OD_SIDE_NONE);
    expect("cells.rain_health", side_of(blob, n, THRESH_BAR_HEALTH, OD_RAIN), OD_SIDE_RIGHT);
    // Each item reads its own byte: its neighbours stay none.
    expect("cells.sleep_untouched", side_of(blob, n, THRESH_BAR_TOP, OD_SLEEP), OD_SIDE_NONE);
    expect("cells.gust_untouched", side_of(blob, n, THRESH_BAR_TOP, OD_GUST), OD_SIDE_NONE);
    // The first and the last cell byte, and the one before the last.
    blob[THRESH_ON_DEMAND_OFFSET + OD_BATTERY] = OD_SIDE_LEFT;
    blob[THRESH_ON_DEMAND_OFFSET + OD_WIND] = (uint8_t)(OD_SIDE_LEFT << 6);
    blob[THRESH_ON_DEMAND_OFFSET + OD_MOON] = (uint8_t)(OD_SIDE_RIGHT << 2);
    expect("cells.battery_top_left", side_of(blob, n, THRESH_BAR_TOP, OD_BATTERY), OD_SIDE_LEFT);
    expect("cells.wind_health_left", side_of(blob, n, THRESH_BAR_HEALTH, OD_WIND), OD_SIDE_LEFT);
    expect("cells.wind_top_none", side_of(blob, n, THRESH_BAR_TOP, OD_WIND), OD_SIDE_NONE);
    expect("cells.moon_forecast_right", side_of(blob, n, THRESH_BAR_FORECAST, OD_MOON),
           OD_SIDE_RIGHT);
    expect("cells.moon_last_byte", THRESH_ON_DEMAND_OFFSET + OD_MOON, THRESH_SETTINGS_BYTES - 1);
    // A pre-moon blob has no cell byte for it: the moon sits on no bar, the others as
    // stored.
    expect("cells.pre_moon_none", side_of(blob, THRESH_SETTINGS_BYTES_PRE_MOON,
                                          THRESH_BAR_FORECAST, OD_MOON), OD_SIDE_NONE);
    expect("cells.pre_moon_wind_kept", side_of(blob, THRESH_SETTINGS_BYTES_PRE_MOON,
                                               THRESH_BAR_HEALTH, OD_WIND), OD_SIDE_LEFT);
    // Out of range: none, never a read past the end.
    expect("cells.oob_bar_neg", side_of(blob, n, -1, OD_RAIN), OD_SIDE_NONE);
#if defined(PBL_PLATFORM_EMERY)
    // emery: bars 4 to 6 follow the blob's four (extra_cell_tests below).
    expect("cells.oob_bar", side_of(blob, n, THRESH_BAR_4 + THRESH_EXTRA_BAR_COUNT, OD_RAIN),
           OD_SIDE_NONE);
#else
    expect("cells.oob_bar", side_of(blob, n, THRESH_BAR_COUNT, OD_RAIN), OD_SIDE_NONE);
#endif
    expect("cells.oob_item_neg", side_of(blob, n, THRESH_BAR_TOP, -1), OD_SIDE_NONE);
    expect("cells.oob_item", side_of(blob, n, THRESH_BAR_TOP, OD_ITEM_COUNT), OD_SIDE_NONE);
    // The warn-look and Battery bytes never leak into the cells, nor they into them.
    memset(blob, 0, sizeof(blob));
    blob[THRESH_WARN_LOOK_OFFSET + 1] = 0xFF;
    blob[THRESH_BATTERY_OFFSET] = 0xFF;
    expect("cells.no_alias_from_look", side_of(blob, n, THRESH_BAR_TOP, OD_BATTERY), OD_SIDE_NONE);
    memset(blob, 0, sizeof(blob));
    memset(blob + THRESH_ON_DEMAND_OFFSET, 0xFF, OD_ITEM_COUNT);
    expect("cells.no_alias_into_look", warn_look_of(blob, n, THRESH_UV), THRESH_WARN_LOOK_NONE);
    expect("cells.no_alias_into_battery", battery_level_of(blob, n), THRESH_BATTERY_LEVEL_DEFAULT);
    expect("cells.all_reserved_none", side_of(blob, n, THRESH_BAR_RADAR, OD_UV), OD_SIDE_NONE);
}

// A blob without the cells — the 1.23.2 shapes 34/33/29, an invalid length (the
// never-shipped 38 among them), none stored — reads the compiled defaults: the
// phone's defaults for the Watch Status Bar, and nothing on any other bar.
static void on_demand_default_tests(void) {
    static const int TOP[OD_ITEM_COUNT] = {
        [OD_BATTERY] = OD_SIDE_RIGHT, [OD_BLUETOOTH] = OD_SIDE_LEFT,
        [OD_QUIET_TIME] = OD_SIDE_LEFT, [OD_SLEEP] = OD_SIDE_LEFT,
        [OD_RAIN] = OD_SIDE_LEFT, [OD_GUST] = OD_SIDE_RIGHT, [OD_UV] = OD_SIDE_RIGHT,
        [OD_AQI] = OD_SIDE_RIGHT, [OD_POLLEN] = OD_SIDE_NONE, [OD_WIND] = OD_SIDE_RIGHT,
    };
    uint8_t blob[THRESH_SETTINGS_BYTES];
    memset(blob, 0, sizeof(blob));
    // Byte 35 as a 48-B blob would read it: 21 %, Icon + value. No other length
    // holds it.
    blob[THRESH_BATTERY_OFFSET] = 0x55;
    expect("defaults.full_reads_level", battery_level_of(blob, THRESH_SETTINGS_BYTES), 21);
    expect("defaults.full_reads_value", battery_value_of(blob, THRESH_SETTINGS_BYTES), 1);
    // The bold bits as a full blob holds them; a shorter one prints both plain, though
    // load() fills the scratch with 0xA5, bit 7 set, before each pass.
    blob[THRESH_BATTERY_OFFSET] |= THRESH_BATTERY_BOLD_BIT;
    blob[THRESH_ALERTS_OFFSET] = THRESH_RAIN_BOLD_BIT;
    expect("defaults.full_reads_battery_bold", battery_bold_of(blob, THRESH_SETTINGS_BYTES), 1);
    expect("defaults.full_reads_rain_bold", rain_bold_of(blob, THRESH_SETTINGS_BYTES), 1);
    blob[THRESH_BATTERY_OFFSET] = 0x55;
    blob[THRESH_ALERTS_OFFSET] = 0;
    int lens[] = { THRESH_SETTINGS_BYTES_PRE_ALERTS, THRESH_SETTINGS_BYTES_PRE_KIND16,
                   THRESH_SETTINGS_BYTES_PRE_BOLD, 47, 38, 35, 27, 0, -1 };
    for (size_t i = 0; i < sizeof(lens) / sizeof(lens[0]); i++) {
        for (int item = 0; item < OD_ITEM_COUNT; item++) {
            expect("defaults.top", side_of(blob, lens[i], THRESH_BAR_TOP, item), TOP[item]);
            for (int bar = THRESH_BAR_FORECAST; bar < THRESH_BAR_COUNT; bar++) {
                expect("defaults.others_none", side_of(blob, lens[i], bar, item), OD_SIDE_NONE);
            }
        }
        expect("defaults.battery_level", battery_level_of(blob, lens[i]),
               THRESH_BATTERY_LEVEL_DEFAULT);
        expect("defaults.battery_icon", battery_value_of(blob, lens[i]), 0);
        // Each of these lengths leaves bytes 34 and 35 to normalize, which writes them plain.
        expect("defaults.battery_plain", battery_bold_of(blob, lens[i]), 0);
        expect("defaults.rain_plain", rain_bold_of(blob, lens[i]), 0);
    }
}

// The Battery byte [35]: bits 0-5 the warn level, bit 6 the Look, bit 7 its value's bold.
// The watch uses a level in 5..30 verbatim — the phone already put it on the
// platform's step — and reads 0 and anything out of range as 10.
static void battery_byte_tests(void) {
    uint8_t blob[THRESH_SETTINGS_BYTES];
    memset(blob, 0, sizeof(blob));
    int n = sizeof(blob);
    expect("battery.offset_pinned", THRESH_BATTERY_OFFSET, 35);
    expect("battery.default_pinned", THRESH_BATTERY_LEVEL_DEFAULT, 10);
    expect("battery.zero", battery_level_of(blob, n), 10);
    expect("battery.zero_icon", battery_value_of(blob, n), 0);
    for (int level = 5; level <= 30; level++) {
        blob[THRESH_BATTERY_OFFSET] = (uint8_t)level;
        expect("battery.verbatim", battery_level_of(blob, n), level);
    }
    blob[THRESH_BATTERY_OFFSET] = 15;
    expect("battery.never_rounds", battery_level_of(blob, n), 15);
    int bad[] = { 1, 4, 31, 45, 63 };
    for (size_t i = 0; i < sizeof(bad) / sizeof(bad[0]); i++) {
        blob[THRESH_BATTERY_OFFSET] = (uint8_t)bad[i];
        expect("battery.out_of_range", battery_level_of(blob, n), 10);
    }
    // The Look bit and the bold bit stay out of the level and out of each other.
    expect("battery.bold_pinned", THRESH_BATTERY_BOLD_BIT, 0x80);
    expect("battery.zero_plain", battery_bold_of(blob, n), 0);
    blob[THRESH_BATTERY_OFFSET] = (uint8_t)(THRESH_BATTERY_VALUE_BIT | 20);
    expect("battery.value_level", battery_level_of(blob, n), 20);
    expect("battery.value", battery_value_of(blob, n), 1);
    expect("battery.value_plain", battery_bold_of(blob, n), 0);
    blob[THRESH_BATTERY_OFFSET] = (uint8_t)(THRESH_BATTERY_BOLD_BIT | 25);
    expect("battery.bold_level", battery_level_of(blob, n), 25);
    expect("battery.bold_icon", battery_value_of(blob, n), 0);
    expect("battery.bold", battery_bold_of(blob, n), 1);
    blob[THRESH_BATTERY_OFFSET] = (uint8_t)(THRESH_BATTERY_BOLD_BIT | THRESH_BATTERY_VALUE_BIT | 5);
    expect("battery.bold_value_level", battery_level_of(blob, n), 5);
    expect("battery.bold_value", battery_value_of(blob, n), 1);
    expect("battery.bold_with_value", battery_bold_of(blob, n), 1);
    // The rain byte next door never leaks in, its bold bit included.
    blob[THRESH_BATTERY_OFFSET] = 30;
    blob[THRESH_ALERTS_OFFSET] = 0xFF;
    expect("battery.rain_no_alias", battery_level_of(blob, n), 30);
    expect("battery.rain_bold_no_alias", battery_bold_of(blob, n), 0);
    // The item is active AT the level, not only below it.
    expect("battery.low_below", status_threshold_battery_low(9, 10), 1);
    expect("battery.low_at", status_threshold_battery_low(10, 10), 1);
    expect("battery.low_above", status_threshold_battery_low(11, 10), 0);
    expect("battery.low_at_30", status_threshold_battery_low(30, 30), 1);
    expect("battery.low_empty", status_threshold_battery_low(0, 5), 1);
}

// The alerts byte [34]: bits 0-1 the rain look, bit 2 the Rain alert's "Replaces the slot",
// bits 3-6 two kinds' bold cells, bit 7 the rain text's bold. Neither reads the other's
// bits, and a blob from before the bit (0 there) keeps the make-room ladder.
static void rain_replaces_tests(void) {
    uint8_t blob[THRESH_SETTINGS_BYTES];
    memset(blob, 0, sizeof(blob));
    expect("replace.bit_pinned", THRESH_RAIN_REPLACE_BIT, 4);
    expect("replace.default_off", status_threshold_rain_replaces(blob), 0);
    for (int look = 0; look < 4; look++) {
        blob[THRESH_ALERTS_OFFSET] = (uint8_t)look;
        expect("replace.rain_look_no_alias", status_threshold_rain_replaces(blob), 0);
        blob[THRESH_ALERTS_OFFSET] = (uint8_t)(THRESH_RAIN_REPLACE_BIT | look);
        expect("replace.on", status_threshold_rain_replaces(blob), 1);
        expect("replace.keeps_rain_look", status_threshold_rain_display(blob),
               look == 3 ? THRESH_RAIN_DISPLAY_TEXT : look);
    }
    // The other bits and the Battery byte next door never turn it on.
    blob[THRESH_ALERTS_OFFSET] = (uint8_t)(0xFF & ~THRESH_RAIN_REPLACE_BIT);
    blob[THRESH_BATTERY_OFFSET] = 0xFF;
    expect("replace.reserved_no_alias", status_threshold_rain_replaces(blob), 0);
}

// Bit 7 of the alerts byte: the rain text prints bold. It reads alone, the look, the
// replace bit and the two bold cells beside it never turn it on or off, and the Battery
// byte's own bit 7 is the Battery's.
static void rain_bold_tests(void) {
    uint8_t blob[THRESH_SETTINGS_BYTES];
    memset(blob, 0, sizeof(blob));
    expect("rain_bold.bit_pinned", THRESH_RAIN_BOLD_BIT, 0x80);
    expect("rain_bold.default_plain", status_threshold_rain_bold(blob), 0);
    blob[THRESH_ALERTS_OFFSET] = THRESH_RAIN_BOLD_BIT;
    expect("rain_bold.on", status_threshold_rain_bold(blob), 1);
    expect("rain_bold.keeps_text", status_threshold_rain_display(blob), THRESH_RAIN_DISPLAY_TEXT);
    expect("rain_bold.keeps_replace_off", status_threshold_rain_replaces(blob), 0);
    blob[THRESH_ALERTS_OFFSET] = (uint8_t)(~THRESH_RAIN_BOLD_BIT & 0xFF);
    expect("rain_bold.neighbours_plain", status_threshold_rain_bold(blob), 0);
    blob[THRESH_ALERTS_OFFSET] =
        (uint8_t)(THRESH_RAIN_BOLD_BIT | THRESH_RAIN_REPLACE_BIT | THRESH_RAIN_DISPLAY_MINUTES);
    expect("rain_bold.with_neighbours", status_threshold_rain_bold(blob), 1);
    expect("rain_bold.keeps_minutes", status_threshold_rain_display(blob),
           THRESH_RAIN_DISPLAY_MINUTES);
    expect("rain_bold.keeps_replace", status_threshold_rain_replaces(blob), 1);
    blob[THRESH_ALERTS_OFFSET] = 0;
    blob[THRESH_BATTERY_OFFSET] = 0xFF;
    expect("rain_bold.battery_no_alias", status_threshold_rain_bold(blob), 0);
}

#if defined(PBL_PLATFORM_EMERY)
// emery: bars 4 to 6's cells (CLAY_OD_EXTRA_UINT8) ride behind the blob in the row's scratch:
// one byte per OdItem, 2 bits per bar at bits 2 * (bar - 4), the same values. They and the
// blob's own cells never read each other's bytes, and bits 6-7 are reserved.
static void extra_cell_tests(void) {
    uint8_t blob[THRESH_SETTINGS_BYTES];
    uint8_t extra[THRESH_OD_EXTRA_BYTES];
    memset(blob, 0, sizeof(blob));
    memset(extra, 0, sizeof(extra));
    expect("extra.bars", THRESH_BAR_4 * 100 + THRESH_EXTRA_BAR_COUNT, 403);
    expect("extra.bytes", THRESH_OD_EXTRA_BYTES, OD_ITEM_COUNT);
    expect("extra.scratch", THRESH_SCRATCH_BYTES, THRESH_SETTINGS_BYTES + OD_ITEM_COUNT);
    for (int bar = THRESH_BAR_4; bar <= THRESH_BAR_6; bar++) {
        for (int item = 0; item < OD_ITEM_COUNT; item++) {
            expect("extra.zero_none", extra_side_of(blob, extra, bar, item), OD_SIDE_NONE);
        }
    }
    // Rain: bar 4 right, bar 5 left, bar 6 the reserved 3.
    extra[OD_RAIN] = (uint8_t)(OD_SIDE_RIGHT | (OD_SIDE_LEFT << 2) | (3 << 4));
    expect("extra.rain_bar4", extra_side_of(blob, extra, THRESH_BAR_4, OD_RAIN), OD_SIDE_RIGHT);
    expect("extra.rain_bar5", extra_side_of(blob, extra, THRESH_BAR_5, OD_RAIN), OD_SIDE_LEFT);
    expect("extra.rain_bar6_reserved", extra_side_of(blob, extra, THRESH_BAR_6, OD_RAIN),
           OD_SIDE_NONE);
    expect("extra.uv_untouched", extra_side_of(blob, extra, THRESH_BAR_4, OD_UV), OD_SIDE_NONE);
    // The first and the last byte; bits 6-7 are no bar's.
    memset(extra, 0, sizeof(extra));
    extra[OD_BATTERY] = (uint8_t)(OD_SIDE_LEFT << 4);
    extra[OD_WIND] = (uint8_t)(OD_SIDE_RIGHT | 0xC0);
    expect("extra.battery_bar6", extra_side_of(blob, extra, THRESH_BAR_6, OD_BATTERY), OD_SIDE_LEFT);
    expect("extra.wind_bar4", extra_side_of(blob, extra, THRESH_BAR_4, OD_WIND), OD_SIDE_RIGHT);
    expect("extra.wind_bar6_high_bits", extra_side_of(blob, extra, THRESH_BAR_6, OD_WIND),
           OD_SIDE_NONE);
    extra[OD_MOON] = (uint8_t)(OD_SIDE_LEFT << 2);
    expect("extra.moon_bar5", extra_side_of(blob, extra, THRESH_BAR_5, OD_MOON), OD_SIDE_LEFT);
    expect("extra.moon_bar4_none", extra_side_of(blob, extra, THRESH_BAR_4, OD_MOON), OD_SIDE_NONE);
    // Neither array reads the other's bytes.
    memset(blob + THRESH_ON_DEMAND_OFFSET, OD_SIDE_LEFT * 0x55, OD_ITEM_COUNT);   // every bar left
    memset(extra, 0, sizeof(extra));
    expect("extra.not_from_blob", extra_side_of(blob, extra, THRESH_BAR_4, OD_RAIN), OD_SIDE_NONE);
    memset(blob, 0, sizeof(blob));
    memset(extra, OD_SIDE_RIGHT * 0x15, sizeof(extra));   // bars 4 to 6 right
    expect("extra.into_blob_top", extra_side_of(blob, extra, THRESH_BAR_TOP, OD_RAIN),
           OD_SIDE_NONE);
    expect("extra.into_blob_health", extra_side_of(blob, extra, THRESH_BAR_HEALTH, OD_WIND),
           OD_SIDE_NONE);
    expect("extra.all_right", extra_side_of(blob, extra, THRESH_BAR_5, OD_WIND), OD_SIDE_RIGHT);
    expect("extra.oob_bar", extra_side_of(blob, extra, THRESH_BAR_6 + 1, OD_RAIN), OD_SIDE_NONE);
    expect("extra.oob_item", extra_side_of(blob, extra, THRESH_BAR_4, OD_ITEM_COUNT), OD_SIDE_NONE);
    // The line ids map onto them.
    expect("extra.line_bar4", status_threshold_bar_of_line(STATUS_LINE_BAR4), THRESH_BAR_4);
    expect("extra.line_bar5", status_threshold_bar_of_line(STATUS_LINE_BAR5), THRESH_BAR_5);
    expect("extra.line_bar6", status_threshold_bar_of_line(STATUS_LINE_BAR6), THRESH_BAR_6);
}

// emery: bit 6 of the Rain item's extra byte is the rain alert's After a flick, Icon when
// set. It and the bars' cells never read each other's bits, and no other bit turns it on.
static void rain_flick_tests(void) {
    uint8_t blob[THRESH_SETTINGS_BYTES];
    uint8_t extra[THRESH_OD_EXTRA_BYTES];
    memset(blob, 0, sizeof(blob));
    memset(extra, 0, sizeof(extra));
    expect("flick.bit_pinned", THRESH_OD_EXTRA_RAIN_FLICK_ICON_BIT, 0x40);
    expect("flick.default_keep", extra_rain_flick_of(blob, extra), 0);
    extra[OD_RAIN] = THRESH_OD_EXTRA_RAIN_FLICK_ICON_BIT;
    expect("flick.icon", extra_rain_flick_of(blob, extra), 1);
    for (int bar = THRESH_BAR_4; bar <= THRESH_BAR_6; bar++) {
        expect("flick.no_cell", extra_side_of(blob, extra, bar, OD_RAIN), OD_SIDE_NONE);
    }
    // Every cell of bars 4 to 6 on, both sides: the bit stays clear of them, and they of it.
    extra[OD_RAIN] = (uint8_t)(OD_SIDE_RIGHT | (OD_SIDE_LEFT << 2) | (OD_SIDE_RIGHT << 4));
    expect("flick.cells_keep", extra_rain_flick_of(blob, extra), 0);
    extra[OD_RAIN] |= THRESH_OD_EXTRA_RAIN_FLICK_ICON_BIT;
    expect("flick.cells_icon", extra_rain_flick_of(blob, extra), 1);
    expect("flick.cell_bar4", extra_side_of(blob, extra, THRESH_BAR_4, OD_RAIN), OD_SIDE_RIGHT);
    expect("flick.cell_bar5", extra_side_of(blob, extra, THRESH_BAR_5, OD_RAIN), OD_SIDE_LEFT);
    expect("flick.cell_bar6", extra_side_of(blob, extra, THRESH_BAR_6, OD_RAIN), OD_SIDE_RIGHT);
    // Bit 7, another item's bit 6 and the blob's own bytes never turn it on.
    memset(extra, 0, sizeof(extra));
    extra[OD_RAIN] = 0x80;
    expect("flick.bit7", extra_rain_flick_of(blob, extra), 0);
    for (int item = 0; item < OD_ITEM_COUNT; item++) {
        if (item == OD_RAIN) { continue; }
        memset(extra, 0, sizeof(extra));
        extra[item] = 0xFF;
        expect("flick.other_item", extra_rain_flick_of(blob, extra), 0);
    }
    memset(extra, 0, sizeof(extra));
    memset(blob, 0xFF, sizeof(blob));
    expect("flick.not_from_blob", extra_rain_flick_of(blob, extra), 0);
}

// emery: bit 6 of the first extra byte, the Battery item's, is Double flick to dismiss off: set, no
// flick dismisses a big alert. Clear (a phone that never sets it, or no cells stored, all zeros)
// leaves it on. It and the bars' cells and the rain alert's After a flick never read each other's
// bits.
static void no_dismiss_tests(void) {
    uint8_t blob[THRESH_SETTINGS_BYTES];
    uint8_t extra[THRESH_OD_EXTRA_BYTES];
    memset(blob, 0, sizeof(blob));
    memset(extra, 0, sizeof(extra));
    expect("dismiss.bit_pinned", THRESH_OD_EXTRA_NO_DISMISS_BIT, 0x40);
    expect("dismiss.battery_first", OD_BATTERY, 0);
    expect("dismiss.default_on", status_threshold_flick_dismisses(extra), 1);
    extra[OD_BATTERY] = THRESH_OD_EXTRA_NO_DISMISS_BIT;
    expect("dismiss.off", status_threshold_flick_dismisses(extra), 0);
    // A row reads it off its scratch, behind the blob, as the bars do: the fixtures load the
    // scratch so for a side, which the bit doesn't give the Battery item.
    expect("dismiss.no_side", extra_side_of(blob, extra, THRESH_BAR_4, OD_BATTERY), OD_SIDE_NONE);
    expect("dismiss.off_from_scratch",
           status_threshold_flick_dismisses(s_scratch + THRESH_SETTINGS_BYTES), 0);
    for (int bar = THRESH_BAR_4; bar <= THRESH_BAR_6; bar++) {
        expect("dismiss.no_cell", extra_side_of(blob, extra, bar, OD_BATTERY), OD_SIDE_NONE);
    }
    // The Battery item's cells on bars 4 to 6, both sides: the bit stays clear of them, and they
    // of it.
    extra[OD_BATTERY] = (uint8_t)(OD_SIDE_RIGHT | (OD_SIDE_LEFT << 2) | (OD_SIDE_RIGHT << 4));
    expect("dismiss.cells_on", status_threshold_flick_dismisses(extra), 1);
    extra[OD_BATTERY] |= THRESH_OD_EXTRA_NO_DISMISS_BIT;
    expect("dismiss.cells_off", status_threshold_flick_dismisses(extra), 0);
    expect("dismiss.cell_bar4", extra_side_of(blob, extra, THRESH_BAR_4, OD_BATTERY),
           OD_SIDE_RIGHT);
    expect("dismiss.cell_bar5", extra_side_of(blob, extra, THRESH_BAR_5, OD_BATTERY),
           OD_SIDE_LEFT);
    expect("dismiss.cell_bar6", extra_side_of(blob, extra, THRESH_BAR_6, OD_BATTERY),
           OD_SIDE_RIGHT);
    // Bit 7 and every other item's byte, the Rain item's After a flick too, leave it on; its bit
    // leaves the rain alert's After a flick alone.
    memset(extra, 0, sizeof(extra));
    extra[OD_BATTERY] = 0x80;
    expect("dismiss.bit7_on", status_threshold_flick_dismisses(extra), 1);
    for (int item = 0; item < OD_ITEM_COUNT; item++) {
        if (item == OD_BATTERY) { continue; }
        memset(extra, 0, sizeof(extra));
        extra[item] = 0xFF;
        expect("dismiss.other_item_on", status_threshold_flick_dismisses(extra), 1);
    }
    memset(extra, 0, sizeof(extra));
    extra[OD_BATTERY] = THRESH_OD_EXTRA_NO_DISMISS_BIT;
    expect("dismiss.rain_flick_alone", extra_rain_flick_of(blob, extra), 0);
}
#endif

int main(void) {
    on_demand_cell_tests();
#if defined(PBL_PLATFORM_EMERY)
    extra_cell_tests();
    rain_flick_tests();
    no_dismiss_tests();
#endif
    on_demand_default_tests();
    battery_byte_tests();
    rain_replaces_tests();
    rain_bold_tests();
    if (s_failures) { printf("%d failure(s)\n", s_failures); return 1; }
    printf("status_threshold_on_demand_test OK\n");
    return 0;
}
