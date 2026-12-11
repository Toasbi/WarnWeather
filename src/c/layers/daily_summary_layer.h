#pragma once

#include <pebble.h>

// Daily summary (emery only; docs/adr/0015-daily-summary-is-a-piece-of-the-screen.md): each day's
// weekday, weather icon and high|low, a band of the screen's stack. One layer, framed by
// main_window on the band the layout gives it (MainLayout.daily). Its rules are daily_summary.h's.
// Every other watch builds none of it (--gc-sections).
#if defined(PBL_PLATFORM_EMERY)
#include "c/appendix/daily_summary.h"   // emery: DailyLook
#include "c/appendix/theme.h"           // emery: the low's colour, by the theme

// emery: the colour a day's low and the '|' before it print in (docs/adr/0015; the weekday and the
// high take the ink): light grey on the dark theme; black on the light one, as dark as the ink (the
// owner, 11 Dec: "Grey min temp needs darker color on the light themes", then, the darkest grey
// being dark grey, "black it is then"); the ink on a black-and-white theme.
static inline GColor daily_summary_low_color(void) {
    return theme_pick(theme_is_light() ? GColorBlack : GColorLightGray, theme_fg());
}

// emery: the system font a look's weekday, high, '|' and low print in (daily_summary.h THE FONT):
// Gothic 24 at 3 days, Gothic 18 at 5, the size daily_look_font_h lays its rows out for; bold with
// the screen's Bold values (daily_summary_bold).
static inline const char *daily_summary_font_key(DailyLook look, bool bold) {
    if (daily_look_font_h(look) == DAILY_FONT_H_5DAYS) {
        return bold ? FONT_KEY_GOTHIC_18_BOLD : FONT_KEY_GOTHIC_18;
    }
    return bold ? FONT_KEY_GOTHIC_24_BOLD : FONT_KEY_GOTHIC_24;
}

void daily_summary_layer_create(Layer *parent_layer);

void daily_summary_layer_destroy(void);

// emery: repaint (the days, the font or the colours changed).
void daily_summary_layer_refresh(void);

// emery: the look the stored days fit in (daily_summary.h daily_summary_fit) from `base` (a
// screen's days, icons, weekdays and Bold values: daily_wire_look), measured in the font they
// draw in: on a screen `w` px wide beside a days graph of `graph_days` days (0 for none or an
// hourly graph). The fitted look keeps no Bold (daily_summary_bold reads it from `base`); without
// days stored, the look the band tries first (daily_look_first), whose rows it keeps.
DailyLook daily_summary_layer_fit(DailyLook base, int graph_days, int w);

// emery: show the band in `frame` (the window's coordinates, the screen's width) in `look` (the
// fitted one), its weekdays, highs and lows bold with `bold` (its screen's Bold values), on a
// screen whose forecast graph draws `graph_days` days (0 for an hourly graph or none), meeting
// it as `join` says (daily_summary.h DailyJoin); `shown` false hides it.
void daily_summary_layer_place(GRect frame, bool shown, DailyLook look, bool bold, uint8_t join,
                               int graph_days);
#endif
